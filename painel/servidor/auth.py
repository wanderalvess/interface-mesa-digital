"""Módulo de autenticação por PIN de 6 dígitos e controle de sessões.

Implementação da segurança de acesso ao painel de controle da mesa AXIOS 24S:
- Geração e leitura do PIN de 6 dígitos em config.json.
- Comparação de PIN em tempo constante (hmac.compare_digest).
- Limite de taxa: 5 tentativas incorretas bloqueiam o IP por 60 segundos (HTTP 429).
- Sessões emitidas como tokens seguros válidos por 12 horas.
- Suporte a autenticação via Cookie HttpOnly, cabeçalhos Authorization/X-Session-Token
  e parâmetro de consulta para conexões WebSocket.
"""

from __future__ import annotations

import hmac
import json
import logging
import secrets
import time
from pathlib import Path
from typing import Dict, Optional

from fastapi import HTTPException, Request, WebSocket, status

logger = logging.getLogger("auth_painel")

DURACAO_SESSAO_SEGUNDOS = 12 * 3600  # 12 horas
MAX_TENTATIVAS_FALHAS = 5
TEMPO_BLOQUEIO_SEGUNDOS = 60.0


def gerar_pin_aleatorio() -> str:
    """Gera um PIN numérico aleatório de 6 dígitos formatado com zeros à esquerda."""
    return f"{secrets.randbelow(1_000_000):06d}"


class GerenciadorAutenticacao:
    """Gerencia a validação de PIN, bloqueio de IPs e ciclo de vida de sessões."""

    def __init__(self, arq_config: Optional[Path] = None):
        self.arq_config = arq_config
        self.sessoes: Dict[str, float] = {}  # token -> timestamp de expiração
        self.erros_ip: Dict[str, int] = {}   # ip -> contagem de erros consecutivos
        self.bloqueio_ip: Dict[str, float] = {}  # ip -> timestamp do fim do bloqueio

    def obter_pin(self) -> str:
        """Obtém o PIN configurado em config.json ou gera um novo aleatório."""
        cfg = {}
        if self.arq_config and self.arq_config.exists():
            try:
                with open(self.arq_config, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
            except Exception as e:
                logger.error(f"Erro ao ler config.json para PIN: {e}")

        pin = str(cfg.get("pin", "")).strip()
        if not pin or len(pin) != 6 or not pin.isdigit():
            pin = gerar_pin_aleatorio()
            cfg["pin"] = pin
            if self.arq_config:
                try:
                    with open(self.arq_config, "w", encoding="utf-8") as f:
                        json.dump(cfg, f, ensure_ascii=False, indent=2)
                except Exception as e:
                    logger.error(f"Erro ao gravar novo PIN em config.json: {e}")

            print("\n" + "=" * 54)
            print(f"  NOVO PIN DE ACESSO GERADO: {pin}")
            print("  Use este PIN de 6 dígitos para acessar o painel.")
            print("=" * 54 + "\n")
            logger.info("Novo PIN gerado e gravado em config.json (não registrado no log).")

        return pin

    def verificar_bloqueio_ip(self, ip: str) -> None:
        """Verifica se o IP está temporariamente bloqueado por excesso de erros."""
        agora = time.time()
        fim_bloqueio = self.bloqueio_ip.get(ip, 0.0)
        if agora < fim_bloqueio:
            restante = int(fim_bloqueio - agora) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Muitas tentativas incorretas. IP bloqueado por {restante} segundos.",
            )

    def autenticar_pin(self, pin_digitado: str, ip: str) -> str:
        """Valida o PIN digitado em tempo constante e emite um token de sessão.

        Lança HTTP 429 se o IP estiver bloqueado.
        Lança HTTP 401 se o PIN for inválido (e bloqueia após 5 erros).
        """
        self.verificar_bloqueio_ip(ip)

        pin_correto = self.obter_pin()
        pin_valido = hmac.compare_digest(
            pin_digitado.strip().encode("utf-8"),
            pin_correto.encode("utf-8"),
        )

        if not pin_valido:
            erros = self.erros_ip.get(ip, 0) + 1
            self.erros_ip[ip] = erros

            if erros >= MAX_TENTATIVAS_FALHAS:
                agora = time.time()
                self.bloqueio_ip[ip] = agora + TEMPO_BLOQUEIO_SEGUNDOS
                self.erros_ip[ip] = 0
                logger.warning(f"IP {ip} bloqueado por {TEMPO_BLOQUEIO_SEGUNDOS}s após {MAX_TENTATIVAS_FALHAS} erros de PIN.")

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="PIN incorreto.",
            )

        # Sucesso: limpa histórico de erros do IP
        self.erros_ip.pop(ip, None)
        self.bloqueio_ip.pop(ip, None)
        return self.criar_sessao()

    def criar_sessao(self) -> str:
        """Cria e registra um token seguro de sessão válido por 12 horas."""
        token = secrets.token_urlsafe(32)
        expira_em = time.time() + DURACAO_SESSAO_SEGUNDOS
        self.sessoes[token] = expira_em
        return token

    def validar_token(self, token: Optional[str]) -> bool:
        """Retorna True se o token for válido e não tiver expirado."""
        if not token:
            return False
        expira_em = self.sessoes.get(token)
        if expira_em is None:
            return False
        if time.time() > expira_em:
            self.sessoes.pop(token, None)
            return False
        return True

    def encerrar_sessao(self, token: str) -> None:
        """Revoga um token de sessão ativo."""
        self.sessoes.pop(token, None)

    def limpar_tentativas(self, ip: Optional[str] = None) -> None:
        """Limpa registros de tentativas (útil em testes automatizados)."""
        if ip:
            self.erros_ip.pop(ip, None)
            self.bloqueio_ip.pop(ip, None)
        else:
            self.erros_ip.clear()
            self.bloqueio_ip.clear()
            self.sessoes.clear()


def obter_ip_cliente(request: Request) -> str:
    """Extrai o IP remoto do cliente da requisição HTTP."""
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def obter_token_requisicao(request: Request) -> Optional[str]:
    """Extrai o token de sessão de cookie, header Authorization ou X-Session-Token."""
    # 1. Cookie HttpOnly
    token = request.cookies.get("session_token")
    if token:
        return token

    # 2. Cabeçalho Authorization: Bearer <token>
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[7:].strip()

    # 3. Cabeçalho customizado X-Session-Token
    x_token = request.headers.get("X-Session-Token")
    if x_token:
        return x_token.strip()

    return None


def obter_token_websocket(websocket: WebSocket) -> Optional[str]:
    """Extrai o token de sessão da conexão WebSocket (cookie, query ou header)."""
    # 1. Cookie
    token = websocket.cookies.get("session_token")
    if token:
        return token

    # 2. Parâmetro de query: ?token=<token>
    token = websocket.query_params.get("token")
    if token:
        return token

    # 3. Cabeçalho Authorization ou X-Session-Token
    auth_header = websocket.headers.get("authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[7:].strip()

    x_token = websocket.headers.get("x-session-token")
    if x_token:
        return x_token.strip()

    return None
