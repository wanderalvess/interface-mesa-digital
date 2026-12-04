"""Monitor pessoal: o músico pede acesso pelo celular e o operador aprova e escolhe o AUX dele.

Fluxo:
  1. O operador vê um código de 4 dígitos na tela (troca quando quiser).
  2. O músico abre o painel, escolhe "Sou músico", digita o nome e o código: vira um PEDIDO.
  3. O operador aprova (escolhendo o AUX) ou recusa. Aprovado, o músico recebe uma sessão de
     convidado que só mexe naquele AUX (envios dos canais para o AUX e volume dele).
  4. O operador pode encerrar o acesso de qualquer músico a qualquer momento.

O músico não precisa de conta. O pedido traz um "segredo" que só quem pediu conhece: sem ele
ninguém pega o acesso aprovado de outra pessoa.
"""

from __future__ import annotations

import copy
import hmac
import json
import logging
import secrets
import threading
import time
from pathlib import Path
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from painel.servidor.auth import PERMISSOES_PADRAO, GerenciadorAutenticacao, InfoSessao, _gravar_json_atomico

log = logging.getLogger(__name__)

TOTAL_AUX = 8
DURACAO_ACESSO = 12 * 3600  # um culto ou ensaio inteiro
VALIDADE_PEDIDO = 5 * 60  # pedido não atendido some depois de 5 minutos
MAX_PEDIDOS_PENDENTES = 10
MAX_PEDIDOS_POR_IP_POR_MINUTO = 5
MAX_ERROS_CODIGO_POR_IP = 5  # depois disso o IP espera um minuto


class ErroMonitor(Exception):
    """Erro com mensagem para mostrar ao usuário e o status HTTP sugerido."""

    def __init__(self, mensagem: str, status: int = 400):
        super().__init__(mensagem)
        self.status = status


@dataclass
class Pedido:
    id: str
    segredo: str
    nome: str
    ip: str
    criado_em: float
    status: str = "pendente"  # pendente | aprovado | recusado
    aux: Optional[int] = None
    token: Optional[str] = None  # entregue uma única vez a quem pediu

    def publico(self) -> dict:
        return {"id": self.id, "nome": self.nome, "ip": self.ip, "criado_em": self.criado_em}


@dataclass
class Musico:
    id: str
    nome: str
    aux: int
    ip: str
    desde: float
    token: str = field(repr=False)

    def publico(self) -> dict:
        return {"id": self.id, "nome": self.nome, "aux": self.aux, "ip": self.ip, "desde": self.desde}


def _novo_codigo() -> str:
    return f"{secrets.randbelow(10000):04d}"


class GerenciadorMonitor:
    def __init__(self, auth: GerenciadorAutenticacao, arquivo: Optional[Path] = None):
        self.auth = auth
        self.arquivo = arquivo  # None = não guarda nada em disco (testes)
        self.codigo = _novo_codigo()
        self.pedidos: Dict[str, Pedido] = {}
        self.musicos: Dict[str, Musico] = {}
        self._pedidos_por_ip: Dict[str, List[float]] = {}
        self._erros_por_ip: Dict[str, List[float]] = {}
        self._trava = threading.Lock()
        self._carregar()

    # --- persistência -----------------------------------------------------------------------
    # Só os músicos já aprovados sobrevivem ao reinício do painel (com a sessão deles, para o
    # celular continuar valendo). Pedidos pendentes valem 5 minutos e não são guardados.
    def _salvar(self) -> None:
        if self.arquivo is None:
            return
        itens = []
        for m in self.musicos.values():
            sessao = self.auth.sessoes.get(m.token)
            if sessao is None:
                continue
            itens.append({"musico": {"id": m.id, "nome": m.nome, "aux": m.aux, "ip": m.ip, "desde": m.desde}, "sessao": sessao.para_dict()})
        try:
            _gravar_json_atomico(self.arquivo, {"musicos": itens})
        except OSError as e:
            log.warning("Não foi possível guardar os músicos do monitor: %s", e)

    def _carregar(self) -> None:
        if self.arquivo is None or not self.arquivo.exists():
            return
        try:
            dados = json.loads(self.arquivo.read_text(encoding="utf-8"))
            agora = time.time()
            for item in dados.get("musicos", []):
                m, s = item["musico"], item["sessao"]
                aux = int(m["aux"])
                if not (1 <= aux <= TOTAL_AUX) or float(s["expira_em"]) <= agora:
                    continue
                # Permissões sempre recalculadas: o arquivo não pode dar mais do que o operador aprovou.
                perms = copy.deepcopy(PERMISSOES_PADRAO["musico"])
                perms.update({"retornos": [aux], "canais": [], "master": False, "admin": False})
                self.auth.sessoes[s["token"]] = InfoSessao(
                    token=s["token"], usuario_id=str(m["id"]), nome=str(m["nome"])[:30], papel="musico",
                    permissoes=perms, expira_em=float(s["expira_em"]), lembrada=False,
                )
                self.musicos[str(m["id"])] = Musico(
                    id=str(m["id"]), nome=str(m["nome"])[:30], aux=aux, ip=str(m.get("ip", "")), desde=float(m["desde"]), token=s["token"],
                )
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
            log.warning("Arquivo de músicos do monitor ignorado (%s)", e)
            self.musicos.clear()

    # --- código -----------------------------------------------------------------------------
    def trocar_codigo(self) -> str:
        with self._trava:
            novo = _novo_codigo()
            while novo == self.codigo:
                novo = _novo_codigo()
            self.codigo = novo
            return novo

    # --- limpeza ----------------------------------------------------------------------------
    def _limpar(self, agora: float) -> None:
        for pid in [p.id for p in self.pedidos.values() if agora - p.criado_em > VALIDADE_PEDIDO]:
            self.pedidos.pop(pid, None)
        # Músico cuja sessão acabou (expirou ou foi encerrada por fora) sai da lista.
        expirados = [m.id for m in self.musicos.values() if not self.auth.validar_token(m.token)]
        for mid in expirados:
            self.musicos.pop(mid, None)
        if expirados:
            self._salvar()
        for mapa in (self._pedidos_por_ip, self._erros_por_ip):
            for ip in list(mapa):
                mapa[ip] = [t for t in mapa[ip] if agora - t < 60]
                if not mapa[ip]:
                    mapa.pop(ip)

    # --- músico -----------------------------------------------------------------------------
    def pedir(self, nome: str, codigo: str, ip: str) -> Pedido:
        agora = time.time()
        with self._trava:
            self._limpar(agora)
            if len(self._erros_por_ip.get(ip, [])) >= MAX_ERROS_CODIGO_POR_IP:
                raise ErroMonitor("Muitas tentativas com código errado. Espere um minuto.", 429)
            if len(self._pedidos_por_ip.get(ip, [])) >= MAX_PEDIDOS_POR_IP_POR_MINUTO:
                raise ErroMonitor("Muitos pedidos deste aparelho. Espere um minuto.", 429)
            if not hmac.compare_digest(codigo.strip(), self.codigo):
                self._erros_por_ip.setdefault(ip, []).append(agora)
                raise ErroMonitor("Código errado. Confira o código na tela do operador.", 400)
            nome_limpo = " ".join(nome.split())[:30]
            if not nome_limpo:
                raise ErroMonitor("Digite o seu nome.", 400)
            if sum(1 for p in self.pedidos.values() if p.status == "pendente") >= MAX_PEDIDOS_PENDENTES:
                raise ErroMonitor("Muitos pedidos esperando o operador. Tente daqui a pouco.", 429)
            self._pedidos_por_ip.setdefault(ip, []).append(agora)
            pedido = Pedido(id=secrets.token_hex(6), segredo=secrets.token_urlsafe(24), nome=nome_limpo, ip=ip, criado_em=agora)
            self.pedidos[pedido.id] = pedido
            return pedido

    def consultar(self, pedido_id: str, segredo: str) -> dict:
        """Situação do pedido para quem pediu. O acesso aprovado é entregue uma única vez."""
        with self._trava:
            self._limpar(time.time())
            p = self.pedidos.get(pedido_id)
            if p is None or not hmac.compare_digest(segredo, p.segredo):
                return {"status": "expirado"}
            if p.status == "pendente":
                return {"status": "pendente"}
            self.pedidos.pop(pedido_id, None)
            if p.status == "recusado":
                return {"status": "recusado"}
            sessao = self.auth.obter_sessao(p.token)
            if sessao is None:
                return {"status": "expirado"}
            return {
                "status": "aprovado",
                "token": p.token,
                "aux": p.aux,
                "usuario": {"id": sessao.usuario_id, "nome": sessao.nome, "papel": sessao.papel, "permissoes": sessao.permissoes},
            }

    # --- operador ---------------------------------------------------------------------------
    def listar(self) -> dict:
        with self._trava:
            self._limpar(time.time())
            return {
                "codigo": self.codigo,
                "pedidos": [p.publico() for p in self.pedidos.values() if p.status == "pendente"],
                "musicos": [m.publico() for m in sorted(self.musicos.values(), key=lambda m: (m.aux, m.desde))],
            }

    def pendentes(self) -> int:
        with self._trava:
            self._limpar(time.time())
            return sum(1 for p in self.pedidos.values() if p.status == "pendente")

    def aprovar(self, pedido_id: str, aux: int) -> Musico:
        if not (1 <= aux <= TOTAL_AUX):
            raise ErroMonitor(f"AUX inválido (1 a {TOTAL_AUX}).", 400)
        with self._trava:
            self._limpar(time.time())
            p = self.pedidos.get(pedido_id)
            if p is None or p.status != "pendente":
                raise ErroMonitor("Esse pedido não está mais esperando (expirou ou já foi respondido).", 404)
            perms = copy.deepcopy(PERMISSOES_PADRAO["musico"])
            perms.update({"retornos": [aux], "canais": [], "master": False, "admin": False})
            mid = f"monitor-{p.id}"
            token = self.auth.criar_sessao_convidado(mid, p.nome, perms, DURACAO_ACESSO)
            p.status, p.aux, p.token = "aprovado", aux, token
            musico = Musico(id=mid, nome=p.nome, aux=aux, ip=p.ip, desde=time.time(), token=token)
            self.musicos[mid] = musico
            self._salvar()
            return musico

    def recusar(self, pedido_id: str) -> None:
        with self._trava:
            p = self.pedidos.get(pedido_id)
            if p is None or p.status != "pendente":
                raise ErroMonitor("Esse pedido não está mais esperando.", 404)
            p.status = "recusado"

    def encerrar(self, musico_id: str) -> str:
        """Encerra o acesso de um músico. Devolve o token, para fechar a conexão dele."""
        with self._trava:
            m = self.musicos.pop(musico_id, None)
            if m is None:
                raise ErroMonitor("Esse músico não está mais conectado.", 404)
            self.auth.encerrar_sessao(m.token)
            self._salvar()
            return m.token
