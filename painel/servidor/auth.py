"""Módulo de autenticação por PIN/Senha e gestão de usuários com controle de permissões (RBAC).

Implementação da segurança de acesso ao painel de controle da mesa AXIOS 24S:
- Armazenamento seguro de usuários em usuarios.json com PBKDF2-HMAC-SHA256 e salt.
- Suporte a múltiplos perfis: Administrador, Operador, Básico, Músico (Retorno AUX) e Leitura.
- Permissões granulares por canal de entrada (1..24), auxiliares (AUX 1..8), Master, EQ, dinâmica, ganho e cenas.
- Suporte a login por Usuário/Senha e por PIN rápido de 4 a 6 dígitos.
- Suporte a "Lembrar de mim" (sessão estendida de 30 dias para tablets/celulares habituais).
- Limite de taxa: 5 tentativas incorretas bloqueiam o IP por 60 segundos (HTTP 429).
- Suporte a autenticação via Cookie HttpOnly, cabeçalhos Authorization/X-Session-Token
  e parâmetro de consulta para conexões WebSocket.
"""

from __future__ import annotations

import copy
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import HTTPException, Request, WebSocket, status

logger = logging.getLogger("auth_painel")

DURACAO_SESSAO_PADRAO = 12 * 3600  # 12 horas
DURACAO_SESSAO_SEGUNDOS = DURACAO_SESSAO_PADRAO  # compatibilidade retroativa
DURACAO_SESSAO_LEMBRADA = 30 * 24 * 3600  # 30 dias
MAX_TENTATIVAS_FALHAS = 5
TEMPO_BLOQUEIO_SEGUNDOS = 60.0

# Permissões padrão para cada papel (Role)
PERMISSOES_PADRAO: Dict[str, Dict[str, Any]] = {
    "admin": {
        "master": True,
        "canais": "*",
        "retornos": "*",
        "equalizador": True,
        "dinamica": True,
        "preamp": True,
        "mute_groups": True,
        "cenas_salvar": True,
        "cenas_carregar": True,
        "ajustes_canal": True,
        "admin": True,
    },
    "operador": {
        "master": True,
        "canais": "*",
        "retornos": "*",
        "equalizador": True,
        "dinamica": True,
        "preamp": True,
        "mute_groups": True,
        "cenas_salvar": True,
        "cenas_carregar": True,
        "ajustes_canal": True,
        "admin": False,
    },
    "basico": {
        "master": False,
        "canais": "*",
        "retornos": [],
        "equalizador": False,
        "dinamica": False,
        "preamp": False,
        "mute_groups": False,
        "cenas_salvar": False,
        "cenas_carregar": False,
        "ajustes_canal": False,
        "admin": False,
    },
    "musico": {
        "master": False,
        "canais": [],  # músico só mexe no próprio retorno (sem volume dos canais do FOH)
        "retornos": [1],  # por padrão controla envio para AUX 1
        "equalizador": False,
        "dinamica": False,
        "preamp": False,
        "mute_groups": False,
        "cenas_salvar": False,
        "cenas_carregar": False,
        "ajustes_canal": False,
        "admin": False,
    },
    "leitura": {
        "master": False,
        "canais": [],
        "retornos": [],
        "equalizador": False,
        "dinamica": False,
        "preamp": False,
        "mute_groups": False,
        "cenas_salvar": False,
        "cenas_carregar": False,
        "ajustes_canal": False,
        "admin": False,
    },
}


CAPACIDADES_EDITAVEIS = (
    "master", "equalizador", "dinamica", "preamp",
    "mute_groups", "cenas_carregar", "cenas_salvar", "ajustes_canal",
)
CANAIS_VALIDOS = range(1, 25)    # canais de entrada 1..24
RETORNOS_VALIDOS = range(1, 9)   # envios AUX 1..8
PERFIS_EDITAVEIS = tuple(p for p in PERMISSOES_PADRAO if p != "admin")


def _gravar_json_atomico(caminho: Path, dados: Any) -> None:
    """Grava em arquivo temporário e troca de uma vez (não deixa arquivo pela metade)."""
    tmp = caminho.with_name(caminho.name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, caminho)


def _erro_perfil(msg: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)


def _validar_lista_numeros(nome: str, valor: Any, validos: range) -> Any:
    """Aceita "*" ou lista de inteiros únicos dentro de `validos`."""
    if valor == "*" and isinstance(valor, str):
        return "*"
    if not isinstance(valor, list):
        raise _erro_perfil(f"'{nome}' deve ser \"*\" (todos) ou uma lista de números.")
    saida: List[int] = []
    for n in valor:
        if isinstance(n, bool) or not isinstance(n, int) or n not in validos:
            raise _erro_perfil(
                f"'{nome}' só aceita números de {validos.start} a {validos.stop - 1}."
            )
        if n not in saida:
            saida.append(n)
    return sorted(saida)


def validar_edicao_perfil(dados: Any) -> Dict[str, Any]:
    """Validação estrita do que o administrador pode editar num perfil.

    Só chaves conhecidas; booleanos de verdade; canais 1..24; retornos 1..8.
    Qualquer outra coisa (inclusive "admin") é rejeitada.
    """
    if not isinstance(dados, dict):
        raise _erro_perfil("Envie um objeto com as permissões do perfil.")
    conhecidas = set(CAPACIDADES_EDITAVEIS) | {"canais", "retornos"}
    desconhecidas = sorted(str(k) for k in dados if k not in conhecidas)
    if desconhecidas:
        raise _erro_perfil(f"Campos não permitidos: {', '.join(desconhecidas)}.")
    if not dados:
        raise _erro_perfil("Nenhuma permissão informada.")
    limpo: Dict[str, Any] = {}
    for chave, valor in dados.items():
        if chave in CAPACIDADES_EDITAVEIS:
            if not isinstance(valor, bool):
                raise _erro_perfil(f"'{chave}' deve ser verdadeiro ou falso.")
            limpo[chave] = valor
        elif chave == "canais":
            limpo[chave] = _validar_lista_numeros("canais", valor, CANAIS_VALIDOS)
        else:
            limpo[chave] = _validar_lista_numeros("retornos", valor, RETORNOS_VALIDOS)
    return limpo


def gerar_hash_senha(senha: str, salt: Optional[str] = None) -> str:
    """Gera hash seguro PBKDF2-HMAC-SHA256 com salt aleatório de 16 bytes."""
    if not salt:
        salt = secrets.token_hex(16)
    hash_obj = hashlib.pbkdf2_hmac(
        "sha256",
        senha.encode("utf-8"),
        bytes.fromhex(salt),
        iterations=100_000,
    )
    return f"{salt}:{hash_obj.hex()}"


def verificar_hash_senha(senha: str, hash_armazenado: str) -> bool:
    """Verifica se a senha confere com o hash armazenado de forma constante no tempo."""
    try:
        partes = hash_armazenado.split(":")
        if len(partes) != 2:
            return False
        salt, hash_hex = partes
        hash_calc = hashlib.pbkdf2_hmac(
            "sha256",
            senha.encode("utf-8"),
            bytes.fromhex(salt),
            iterations=100_000,
        )
        return hmac.compare_digest(hash_calc.hex(), hash_hex)
    except Exception as e:
        logger.error(f"Erro ao verificar hash de senha: {e}")
        return False


SENHA_PADRAO_INSEGURA = "admin123"


def gerar_senha_aleatoria() -> str:
    """Gera uma senha legível de 10 caracteres (sem 0/O/1/l para evitar confusão)."""
    alfabeto = "abcdefghjkmnpqrstuvwxyz23456789"
    return "".join(secrets.choice(alfabeto) for _ in range(10))


ARQUIVO_ACESSO_INICIAL = "ACESSO_INICIAL.txt"
ROTULO_PIN = "PIN de acesso (administrador)"
ROTULO_SENHA_ADMIN = "Senha do usuário admin"


def gerar_pin_aleatorio() -> str:
    """Gera um PIN numérico aleatório de 6 dígitos formatado com zeros à esquerda."""
    return f"{secrets.randbelow(1_000_000):06d}"


@dataclass
class InfoSessao:
    token: str
    usuario_id: str
    nome: str
    papel: str
    permissoes: Dict[str, Any]
    expira_em: float
    lembrada: bool = False

    def para_dict(self) -> dict:
        return {
            "token": self.token,
            "usuario_id": self.usuario_id,
            "nome": self.nome,
            "papel": self.papel,
            "permissoes": self.permissoes,
            "expira_em": self.expira_em,
            "lembrada": self.lembrada,
        }


class GerenciadorAutenticacao:
    """Gerencia autenticação (PIN/Senha), ciclo de vida de sessões e controle de acesso (RBAC)."""

    def __init__(self, arq_config: Optional[Path] = None, arq_usuarios: Optional[Path] = None):
        self.arq_config = arq_config
        self.arq_usuarios = arq_usuarios or (
            arq_config.parent / "usuarios.json" if arq_config else Path("painel/usuarios.json")
        )
        self.sessoes: Dict[str, InfoSessao] = {}  # token -> InfoSessao
        self.erros_ip: Dict[str, int] = {}       # ip -> contagem de erros consecutivos
        self.bloqueio_ip: Dict[str, float] = {}  # ip -> timestamp do fim do bloqueio
        self.usuarios: Dict[str, dict] = {}
        self.carregar_usuarios()

    # -------------------------------------------------------------------------
    # Persistência de Usuários
    # -------------------------------------------------------------------------

    def carregar_usuarios(self) -> None:
        """Carrega usuários do arquivo usuarios.json ou inicializa com admin padrão."""
        self.carregar_perfis()
        if self.arq_usuarios and self.arq_usuarios.exists():
            try:
                with open(self.arq_usuarios, "r", encoding="utf-8") as f:
                    self.usuarios = json.load(f)
                if self.usuarios:
                    self._trocar_senha_padrao_insegura()
                    return
            except Exception as e:
                logger.error(f"Erro ao carregar usuarios.json: {e}")

        # Se não existe ou está vazio, cria o usuário padrão "admin"
        pin_inicial = self.obter_pin()
        senha_inicial = gerar_senha_aleatoria()
        self._avisar_nova_senha_admin(senha_inicial)
        self.usuarios = {
            "admin": {
                "id": "admin",
                "nome": "Administrador",
                "papel": "admin",
                "senha_hash": gerar_hash_senha(senha_inicial),
                "pin": pin_inicial,
                "permissoes": copy.deepcopy(PERMISSOES_PADRAO["admin"]),
                "ativo": True,
                "provisorio": True,  # PIN e senha são sorteados e desconhecidos: a pessoa define o PIN no primeiro acesso
                "criado_em": time.time(),
            }
        }
        self.salvar_usuarios()

    def precisa_configurar(self) -> bool:
        """True enquanto o administrador ainda é o provisório (primeiro acesso: falta definir o PIN)."""
        return bool((self.usuarios.get("admin") or {}).get("provisorio"))

    def concluir_configuracao_inicial(self, pin: str) -> None:
        """Primeiro acesso: grava o PIN escolhido pela pessoa e libera o login. Só funciona uma vez."""
        if not self.precisa_configurar():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="O painel já foi configurado.")
        pin = (pin or "").strip()
        if len(pin) != 6 or not pin.isdigit():
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="O PIN precisa ter 6 números.")
        if len(set(pin)) == 1 or pin in ("123456", "654321", "012345"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="PIN fácil demais. Escolha outro.")
        admin = self.usuarios["admin"]
        admin["pin"] = pin
        admin.pop("provisorio", None)
        self.salvar_usuarios()
        if self.arq_config:
            try:
                cfg = {}
                if Path(self.arq_config).exists():
                    cfg = json.loads(Path(self.arq_config).read_text(encoding="utf-8"))
                cfg["pin"] = pin
                _gravar_json_atomico(Path(self.arq_config), cfg)
            except Exception as e:
                logger.error(f"Erro ao gravar o PIN em config.json: {e}")
            try:
                (Path(self.arq_config).parent / ARQUIVO_ACESSO_INICIAL).unlink(missing_ok=True)
            except Exception:
                pass

    def _registrar_acesso_inicial(self, rotulo: str, valor: str) -> None:
        """No .exe não há console para mostrar o PIN e a senha iniciais: guarda num arquivo ao lado do
        config.json. A janela do programa mostra o conteúdo e o arquivo deve ser apagado depois de anotar."""
        if not self.arq_config:
            return
        try:
            arq = Path(self.arq_config).parent / ARQUIVO_ACESSO_INICIAL
            antigas = arq.read_text(encoding="utf-8").splitlines() if arq.exists() else []
            linhas = [x for x in antigas if x.strip() and not x.startswith(rotulo)]
            linhas.append(f"{rotulo}: {valor}")
            arq.write_text("\n".join(linhas) + "\n", encoding="utf-8")
        except Exception as e:
            logger.error(f"Não foi possível gravar {ARQUIVO_ACESSO_INICIAL}: {e}")

    def _avisar_nova_senha_admin(self, senha: str) -> None:
        print("\n" + "=" * 54)
        print(f"  SENHA INICIAL DO USUÁRIO 'admin': {senha}")
        print("  Anote e troque pela tela de Usuários.")
        print("=" * 54 + "\n")
        self._registrar_acesso_inicial(ROTULO_SENHA_ADMIN, senha)

    def _trocar_senha_padrao_insegura(self) -> None:
        """REVISÃO (Claude): a senha 'admin123' é conhecida; troca por uma aleatória."""
        alterou = False
        for u in self.usuarios.values():
            h = u.get("senha_hash", "")
            if h and verificar_hash_senha(SENHA_PADRAO_INSEGURA, h):
                nova = gerar_senha_aleatoria()
                u["senha_hash"] = gerar_hash_senha(nova)
                print(f"\n  AVISO: o usuário '{u.get('id')}' usava a senha padrão 'admin123'.")
                self._avisar_nova_senha_admin(nova)
                alterou = True
        if alterou:
            self.salvar_usuarios()

    def salvar_usuarios(self) -> None:
        """Grava usuários em usuarios.json com formatação legível."""
        if not self.arq_usuarios:
            return
        try:
            _gravar_json_atomico(self.arq_usuarios, self.usuarios)
        except Exception as e:
            logger.error(f"Erro ao salvar usuarios.json: {e}")

    # -------------------------------------------------------------------------
    # Perfis editáveis (perfis.json, ao lado de usuarios.json)
    # -------------------------------------------------------------------------

    @property
    def arq_perfis(self) -> Optional[Path]:
        return self.arq_usuarios.with_name("perfis.json") if self.arq_usuarios else None

    def carregar_perfis(self) -> None:
        """Lê só o que for válido; qualquer sujeira no arquivo é ignorada."""
        self.perfis_personalizados: Dict[str, Dict[str, Any]] = {}
        arq = self.arq_perfis
        if not arq or not arq.exists():
            return
        try:
            with open(arq, "r", encoding="utf-8") as f:
                bruto = json.load(f)
            if not isinstance(bruto, dict):
                return
            for papel, dados in bruto.items():
                if papel in PERFIS_EDITAVEIS:
                    try:
                        self.perfis_personalizados[papel] = validar_edicao_perfil(dados)
                    except HTTPException:
                        logger.warning(f"Perfil '{papel}' inválido em perfis.json; usando o padrão.")
        except Exception as e:
            logger.error(f"Erro ao carregar perfis.json: {e}")

    def _salvar_perfis(self) -> None:
        arq = self.arq_perfis
        if arq:
            _gravar_json_atomico(arq, self.perfis_personalizados)

    def perfil_efetivo(self, papel: str) -> Dict[str, Any]:
        """Permissões do perfil: padrão + o que o administrador personalizou."""
        base = copy.deepcopy(PERMISSOES_PADRAO.get(papel, PERMISSOES_PADRAO["basico"]))
        if papel in PERFIS_EDITAVEIS:
            base.update(copy.deepcopy(self.perfis_personalizados.get(papel, {})))
        base["admin"] = bool(PERMISSOES_PADRAO.get(papel, {}).get("admin", False))
        return base

    def perfis_efetivos(self) -> Dict[str, Dict[str, Any]]:
        return {p: self.perfil_efetivo(p) for p in PERMISSOES_PADRAO}

    def salvar_perfil(self, papel: str, dados: Any) -> Dict[str, Any]:
        if papel == "admin":
            raise _erro_perfil("O perfil Administrador é fixo e não pode ser alterado.")
        if papel not in PERFIS_EDITAVEIS:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Perfil não encontrado.")
        limpo = validar_edicao_perfil(dados)
        novo = dict(self.perfis_personalizados.get(papel, {}))
        novo.update(limpo)
        anterior = self.perfis_personalizados.get(papel)
        self.perfis_personalizados[papel] = novo
        try:
            self._salvar_perfis()
        except Exception as e:
            if anterior is None:
                self.perfis_personalizados.pop(papel, None)
            else:
                self.perfis_personalizados[papel] = anterior
            logger.error(f"Erro ao salvar perfis.json: {e}")
            raise HTTPException(status_code=500, detail="Não foi possível gravar o perfil.")
        self._atualizar_sessoes_abertas()
        return self.perfil_efetivo(papel)

    def restaurar_perfil(self, papel: str) -> Dict[str, Any]:
        if papel == "admin":
            raise _erro_perfil("O perfil Administrador é fixo e não pode ser alterado.")
        if papel not in PERFIS_EDITAVEIS:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Perfil não encontrado.")
        anterior = self.perfis_personalizados.pop(papel, None)
        try:
            self._salvar_perfis()
        except Exception as e:
            if anterior is not None:
                self.perfis_personalizados[papel] = anterior
            logger.error(f"Erro ao salvar perfis.json: {e}")
            raise HTTPException(status_code=500, detail="Não foi possível gravar o perfil.")
        self._atualizar_sessoes_abertas()
        return self.perfil_efetivo(papel)

    def permissoes_do_usuario(self, usuario: dict) -> Dict[str, Any]:
        """Permissões que valem de verdade para o usuário.

        Administrador: sempre tudo. Usuário sem ajuste individual (permissões iguais
        ao padrão do perfil, ou ausentes): segue o perfil editado. Com ajuste
        individual: vale o ajuste.
        """
        papel = usuario.get("papel", "operador")
        if papel == "admin":
            return copy.deepcopy(PERMISSOES_PADRAO["admin"])
        guardadas = usuario.get("permissoes")
        padrao = PERMISSOES_PADRAO.get(papel, PERMISSOES_PADRAO["basico"])
        if not guardadas or guardadas == padrao:
            return self.perfil_efetivo(papel)
        # Usuário criado antes da capacidade "ajustes_canal" (e, no Voluntário, antes de
        # "retornos" vazio): se não tinha ajuste individual, segue o perfil de hoje.
        sem_chave = {k: v for k, v in guardadas.items() if k != "ajustes_canal"}
        if "ajustes_canal" not in guardadas:
            padrao_antigo = {k: v for k, v in padrao.items() if k != "ajustes_canal"}
            antigo_padrao = sem_chave == padrao_antigo or (
                papel == "basico" and sem_chave == {**padrao_antigo, "retornos": "*"}
            )
            if antigo_padrao:
                return self.perfil_efetivo(papel)
            completo = copy.deepcopy(guardadas)
            completo["ajustes_canal"] = bool(padrao.get("ajustes_canal", False))
            return completo
        return copy.deepcopy(guardadas)

    def _atualizar_sessoes_abertas(self) -> None:
        """Sessões já abertas passam a valer com o perfil novo (sem precisar sair)."""
        for sessao in self.sessoes.values():
            u = self.usuarios.get(sessao.usuario_id)
            if u and u.get("papel") == sessao.papel and sessao.papel != "admin":
                sessao.permissoes = self.permissoes_do_usuario(u)

    # -------------------------------------------------------------------------
    # Compatibilidade com PIN legado
    # -------------------------------------------------------------------------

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

            self._registrar_acesso_inicial(ROTULO_PIN, pin)
            print("\n" + "=" * 54)
            print(f"  NOVO PIN DE ACESSO GERADO: {pin}")
            print("  Use este PIN de 6 dígitos para acessar o painel.")
            print("=" * 54 + "\n")
            logger.info("Novo PIN gerado e gravado em config.json.")

        return pin

    # -------------------------------------------------------------------------
    # Modo "sem PIN" (opcional, desligado por padrão)
    # -------------------------------------------------------------------------

    def _ler_config(self) -> dict:
        if self.arq_config and Path(self.arq_config).exists():
            try:
                return json.loads(Path(self.arq_config).read_text(encoding="utf-8"))
            except Exception as e:
                logger.error(f"Erro ao ler config.json: {e}")
        return {}

    def sem_pin_ativo(self) -> bool:
        """True se o administrador desligou a exigência de PIN (chave "sem_pin" no config.json)."""
        return self._ler_config().get("sem_pin") is True

    def definir_sem_pin(self, ativo: bool) -> None:
        """Liga/desliga o modo sem PIN. Com ele ligado, QUALQUER aparelho que alcance o painel entra como administrador."""
        if not self.arq_config:
            raise HTTPException(status_code=500, detail="Sem arquivo de configuração para gravar.")
        cfg = self._ler_config()
        if ativo:
            cfg["sem_pin"] = True
        else:
            cfg.pop("sem_pin", None)
        try:
            _gravar_json_atomico(Path(self.arq_config), cfg)
        except Exception as e:
            logger.error(f"Erro ao gravar config.json: {e}")
            raise HTTPException(status_code=500, detail="Não foi possível gravar a configuração.")
        logger.warning("Modo sem PIN %s.", "LIGADO" if ativo else "desligado")

    def autenticar_sem_pin(self, lembrar: bool = False) -> Tuple[str, dict]:
        """Cria sessão de administrador sem PIN. Só vale com o modo sem PIN ligado."""
        if not self.sem_pin_ativo():
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="O painel exige PIN.")
        admin = self.usuarios.get("admin")
        if not admin or not admin.get("ativo", True):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="O painel exige PIN.")
        return self.criar_sessao(admin, lembrar=lembrar), admin

    # -------------------------------------------------------------------------
    # Controle de Limite de Tentativas (Rate Limiting)
    # -------------------------------------------------------------------------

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

    def registrar_falha_ip(self, ip: str) -> None:
        """Registra falha de autenticação do IP e aplica bloqueio temporário se atingir o limite."""
        erros = self.erros_ip.get(ip, 0) + 1
        self.erros_ip[ip] = erros

        if erros >= MAX_TENTATIVAS_FALHAS:
            agora = time.time()
            self.bloqueio_ip[ip] = agora + TEMPO_BLOQUEIO_SEGUNDOS
            self.erros_ip[ip] = 0
            logger.warning(
                f"IP {ip} bloqueado por {TEMPO_BLOQUEIO_SEGUNDOS}s após {MAX_TENTATIVAS_FALHAS} erros."
            )

    def limpar_falhas_ip(self, ip: str) -> None:
        """Limpa contadores de falha e bloqueio para um IP com sucesso."""
        self.erros_ip.pop(ip, None)
        self.bloqueio_ip.pop(ip, None)

    # -------------------------------------------------------------------------
    # Autenticação (PIN e Credenciais)
    # -------------------------------------------------------------------------

    def autenticar_pin(self, pin_digitado: str, ip: str, lembrar: bool = False) -> Tuple[str, dict]:
        """Autentica por PIN numérico, identifica o usuário correspondente e cria sessão."""
        self.verificar_bloqueio_ip(ip)
        pin_limpo = pin_digitado.strip()

        # 1. Procura usuário com esse PIN
        usuario_encontrado = None
        for u in self.usuarios.values():
            if not u.get("ativo", True):
                continue
            u_pin = str(u.get("pin", "")).strip()
            if u_pin and hmac.compare_digest(pin_limpo.encode("utf-8"), u_pin.encode("utf-8")):
                usuario_encontrado = u
                break

        # 2. Se não encontrou, compara com o PIN global do config.json (compatibilidade retroativa)
        if not usuario_encontrado:
            pin_correto = self.obter_pin()
            if hmac.compare_digest(pin_limpo.encode("utf-8"), pin_correto.encode("utf-8")):
                usuario_encontrado = self.usuarios.get("admin") or {
                    "id": "admin",
                    "nome": "Administrador",
                    "papel": "admin",
                    "permissoes": copy.deepcopy(PERMISSOES_PADRAO["admin"]),
                }

        if not usuario_encontrado:
            self.registrar_falha_ip(ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="PIN incorreto.",
            )

        self.limpar_falhas_ip(ip)
        token = self.criar_sessao(usuario_encontrado, lembrar=lembrar)
        return token, usuario_encontrado

    def autenticar_credenciais(
        self, usuario_login: str, senha_digitada: str, ip: str, lembrar: bool = False
    ) -> Tuple[str, dict]:
        """Autentica por Usuário e Senha, validando PBKDF2-HMAC-SHA256."""
        self.verificar_bloqueio_ip(ip)
        login_limpo = usuario_login.strip().lower()

        usuario_encontrado = None
        for u in self.usuarios.values():
            if u.get("id", "").lower() == login_limpo or u.get("nome", "").lower() == login_limpo:
                if u.get("ativo", True):
                    usuario_encontrado = u
                break

        if not usuario_encontrado:
            self.registrar_falha_ip(ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Usuário ou senha incorretos.",
            )

        senha_hash = usuario_encontrado.get("senha_hash", "")
        # Suporte a validação por hash ou PIN direto caso não tenha hash ainda
        senha_valida = False
        if senha_hash:
            senha_valida = verificar_hash_senha(senha_digitada, senha_hash)
        if not senha_valida and usuario_encontrado.get("pin"):
            # Permite usar o PIN também no campo senha caso o usuário digite seu PIN
            senha_valida = hmac.compare_digest(
                senha_digitada.strip().encode("utf-8"),
                str(usuario_encontrado["pin"]).strip().encode("utf-8"),
            )

        if not senha_valida:
            self.registrar_falha_ip(ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Usuário ou senha incorretos.",
            )

        self.limpar_falhas_ip(ip)
        token = self.criar_sessao(usuario_encontrado, lembrar=lembrar)
        return token, usuario_encontrado

    # -------------------------------------------------------------------------
    # Gerenciamento de Sessões
    # -------------------------------------------------------------------------

    def criar_sessao(self, usuario: dict, lembrar: bool = False) -> str:
        """Cria e registra um token seguro de sessão com tempo de vida padrão ou lembrado."""
        token = secrets.token_urlsafe(32)
        duracao = DURACAO_SESSAO_LEMBRADA if lembrar else DURACAO_SESSAO_PADRAO
        expira_em = time.time() + duracao

        # Clona permissões para isolar da edição em tempo real
        papel = usuario.get("papel", "operador")
        permissoes_usuario = self.permissoes_do_usuario(usuario)

        info = InfoSessao(
            token=token,
            usuario_id=usuario.get("id", "usuario"),
            nome=usuario.get("nome", "Usuário"),
            papel=papel,
            permissoes=copy.deepcopy(permissoes_usuario),
            expira_em=expira_em,
            lembrada=lembrar,
        )
        self.sessoes[token] = info
        return token

    def criar_sessao_convidado(self, usuario_id: str, nome: str, permissoes: Dict[str, Any], duracao: float) -> str:
        """Sessão de quem não tem conta (músico do monitor pessoal) com permissões EXATAS.

        Não passa por permissoes_do_usuario: o perfil "músico" personalizado pelo administrador
        não pode dar a um convidado mais retornos do que o operador aprovou.
        """
        token = secrets.token_urlsafe(32)
        self.sessoes[token] = InfoSessao(
            token=token,
            usuario_id=usuario_id,
            nome=nome,
            papel="musico",
            permissoes=copy.deepcopy(permissoes),
            expira_em=time.time() + duracao,
            lembrada=False,
        )
        return token

    def obter_sessao(self, token: Optional[str]) -> Optional[InfoSessao]:
        """Retorna as informações da sessão se o token for válido e ativo."""
        if not token:
            return None
        info = self.sessoes.get(token)
        if not info:
            return None
        if time.time() > info.expira_em:
            self.sessoes.pop(token, None)
            return None
        return info

    def validar_token(self, token: Optional[str]) -> bool:
        """Retorna True se o token for válido e não tiver expirado."""
        return self.obter_sessao(token) is not None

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

    # -------------------------------------------------------------------------
    # Validação Granular de Permissões (RBAC)
    # -------------------------------------------------------------------------

    def verificar_permissao(
        self,
        token: Optional[str],
        tipo_acao: str,
        recurso: Optional[Any] = None,
    ) -> bool:
        """Verifica se a sessão atual tem permissão para executar determinada ação.

        Args:
            token: Token de sessão do usuário.
            tipo_acao: Categoria ("master", "canal", "retorno", "equalizador",
                       "dinamica", "preamp", "mute_groups", "cenas_salvar",
                       "cenas_carregar", "admin").
            recurso: Identificador específico (ex: número do canal 1..24, número do AUX 1..8).
        """
        sessao = self.obter_sessao(token)
        if not sessao:
            return False

        # Se for admin, acesso irrestrito
        if sessao.papel == "admin" or sessao.permissoes.get("admin") is True:
            return True

        perms = sessao.permissoes

        if tipo_acao == "admin":
            return bool(perms.get("admin", False))

        if tipo_acao == "master":
            return bool(perms.get("master", False))

        if tipo_acao == "cenas_salvar":
            return bool(perms.get("cenas_salvar", False))

        if tipo_acao == "cenas_carregar":
            return bool(perms.get("cenas_carregar", False))

        if tipo_acao == "mute_groups":
            return bool(perms.get("mute_groups", False))

        if tipo_acao == "ajustes_canal":
            # Pan, atraso do canal, envios MAIN/FX do canal. Sem a chave = negado.
            if not perms.get("ajustes_canal", False):
                return False
            if recurso is not None:
                return self.verificar_permissao(token, "canal", recurso)
            return True

        if tipo_acao in ("equalizador", "dinamica", "preamp"):
            # Exige a permissão do recurso E permissão sobre o canal onde o recurso reside
            if not perms.get(tipo_acao, False):
                return False
            if recurso is not None:
                return self.verificar_permissao(token, "canal", recurso)
            return True

        if tipo_acao == "canal":
            permitidos = perms.get("canais", "*")
            if permitidos == "*":
                return True
            if isinstance(permitidos, list) and recurso is not None:
                try:
                    return int(recurso) in [int(c) for c in permitidos]
                except (ValueError, TypeError):
                    return False
            return False

        if tipo_acao == "retorno":
            permitidos = perms.get("retornos", "*")
            if permitidos == "*":
                return True
            if isinstance(permitidos, list) and recurso is not None:
                try:
                    return int(recurso) in [int(r) for r in permitidos]
                except (ValueError, TypeError):
                    return False
            return False

        return False

    # -------------------------------------------------------------------------
    # CRUD de Usuários
    # -------------------------------------------------------------------------

    def listar_usuarios(self) -> List[dict]:
        """Retorna lista segura de usuários (sem expor hash de senha nem PIN completo)."""
        lista = []
        for u in self.usuarios.values():
            copia = copy.deepcopy(u)
            copia.pop("senha_hash", None)
            # Mascara PIN para segurança, indicando se possui PIN
            pin = str(copia.get("pin", "")).strip()
            copia["tem_pin"] = bool(pin)
            copia["pin_mascarado"] = ("*" * (len(pin) - 2) + pin[-2:]) if len(pin) >= 2 else ("*" * len(pin))
            copia.pop("pin", None)
            lista.append(copia)
        return lista

    def obter_usuario(self, usuario_id: str) -> Optional[dict]:
        """Obtém dados seguros de um usuário específico."""
        u = self.usuarios.get(usuario_id)
        if not u:
            return None
        copia = copy.deepcopy(u)
        copia.pop("senha_hash", None)
        pin = str(copia.get("pin", "") or "").strip()
        copia["tem_pin"] = bool(pin)
        copia["pin_mascarado"] = ("*" * (len(pin) - 2) + pin[-2:]) if len(pin) >= 2 else ("*" * len(pin))
        copia.pop("pin", None)
        return copia

    def criar_usuario(self, dados: dict) -> dict:
        """Cria um novo usuário com validação de ID único e papel."""
        uid = str(dados.get("id") or "").strip().lower()
        if not uid or len(uid) < 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Identificador de usuário inválido (mínimo 3 caracteres, sem espaços).",
            )
        if uid in self.usuarios:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Usuário '{uid}' já existe.",
            )

        nome = str(dados.get("nome") or "").strip() or uid.capitalize()
        papel = str(dados.get("papel") or "operador").strip().lower()
        if papel not in PERMISSOES_PADRAO:
            papel = "operador"

        senha = str(dados.get("senha") or "").strip()
        pin = str(dados.get("pin") or "").strip()
        if not senha and not pin:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Forneça ao menos uma senha ou um PIN para o usuário.",
            )

        if pin and (not pin.isdigit() or len(pin) < 4 or len(pin) > 6):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O PIN deve conter entre 4 e 6 dígitos numéricos.",
            )

        # Monta permissões com base no papel ou customizadas
        permissoes_base = copy.deepcopy(PERMISSOES_PADRAO.get(papel, PERMISSOES_PADRAO["operador"]))
        if "permissoes" in dados and isinstance(dados["permissoes"], dict):
            permissoes_base.update(dados["permissoes"])

        novo = {
            "id": uid,
            "nome": nome,
            "papel": papel,
            "senha_hash": gerar_hash_senha(senha) if senha else "",
            "pin": pin,
            "permissoes": permissoes_base,
            "ativo": bool(dados.get("ativo", True)),
            "criado_em": time.time(),
        }
        self.usuarios[uid] = novo
        self.salvar_usuarios()
        logger.info(f"Usuário '{uid}' criado com sucesso (papel={papel}).")
        return self.obter_usuario(uid)  # type: ignore

    def atualizar_usuario(self, usuario_id: str, dados: dict) -> dict:
        """Atualiza informações, papel ou permissões de um usuário existente."""
        if usuario_id not in self.usuarios:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

        u = self.usuarios[usuario_id]

        if "nome" in dados and dados["nome"] is not None:
            u["nome"] = str(dados["nome"]).strip() or u["nome"]

        if "papel" in dados and dados["papel"] is not None:
            novo_papel = str(dados["papel"]).strip().lower()
            if novo_papel in PERMISSOES_PADRAO:
                # Proteção: não rebaixa o último admin
                if u["papel"] == "admin" and novo_papel != "admin":
                    total_admins = sum(1 for usr in self.usuarios.values() if usr.get("papel") == "admin")
                    if total_admins <= 1:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Não é permitido alterar o papel do único Administrador do sistema.",
                        )
                u["papel"] = novo_papel

        if "permissoes" in dados and isinstance(dados["permissoes"], dict):
            # Se for admin, garante admin: true
            if u["papel"] == "admin":
                dados["permissoes"]["admin"] = True
            u["permissoes"].update(dados["permissoes"])

        if "ativo" in dados and dados["ativo"] is not None:
            if usuario_id == "admin" and not dados["ativo"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Não é permitido desativar o Administrador principal.",
                )
            u["ativo"] = bool(dados["ativo"])

        if "senha" in dados and dados["senha"] is not None:
            senha_str = str(dados["senha"]).strip()
            if senha_str:
                u["senha_hash"] = gerar_hash_senha(senha_str)

        if "pin" in dados and dados["pin"] is not None:
            pin = str(dados["pin"]).strip()
            if pin:
                if not pin.isdigit() or len(pin) < 4 or len(pin) > 6:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="O PIN deve conter entre 4 e 6 dígitos numéricos.",
                    )
                u["pin"] = pin
            else:
                u["pin"] = ""

        self.salvar_usuarios()
        logger.info(f"Usuário '{usuario_id}' atualizado com sucesso.")
        return self.obter_usuario(usuario_id)  # type: ignore

    def excluir_usuario(self, usuario_id: str) -> None:
        """Exclui um usuário, impedindo a exclusão do último admin."""
        if usuario_id not in self.usuarios:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

        if self.usuarios[usuario_id].get("papel") == "admin":
            total_admins = sum(1 for usr in self.usuarios.values() if usr.get("papel") == "admin")
            if total_admins <= 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Não é permitido excluir o único Administrador do sistema.",
                )

        del self.usuarios[usuario_id]
        self.salvar_usuarios()

        # Invalida sessões ativas do usuário excluído
        tokens_remover = [
            t for t, s in self.sessoes.items() if s.usuario_id == usuario_id
        ]
        for t in tokens_remover:
            self.sessoes.pop(t, None)

        logger.info(f"Usuário '{usuario_id}' excluído com sucesso.")

    def redefinir_senha(
        self, usuario_id: str, nova_senha: Optional[str] = None, novo_pin: Optional[str] = None
    ) -> None:
        """Redefine senha e/ou PIN de um usuário."""
        if usuario_id not in self.usuarios:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

        u = self.usuarios[usuario_id]
        alterado = False

        if nova_senha and nova_senha.strip():
            u["senha_hash"] = gerar_hash_senha(nova_senha.strip())
            u.pop("provisorio", None)  # quem define a senha do admin já assumiu o painel
            alterado = True

        if novo_pin is not None:
            pin = novo_pin.strip()
            if pin:
                if not pin.isdigit() or len(pin) < 4 or len(pin) > 6:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="O PIN deve conter entre 4 e 6 dígitos numéricos.",
                    )
                u["pin"] = pin
            else:
                u["pin"] = ""
            alterado = True

        if alterado:
            self.salvar_usuarios()
            logger.info(f"Credenciais do usuário '{usuario_id}' redefinidas.")


# -----------------------------------------------------------------------------
# Extração de IP e Tokens da Requisição
# -----------------------------------------------------------------------------

def obter_ip_cliente(request: Request) -> str:
    """Extrai o IP remoto do cliente da requisição HTTP."""
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def obter_token_requisicao(request: Request) -> Optional[str]:
    """Extrai o token de sessão de header Authorization, X-Session-Token ou cookie."""
    # 1. Cabeçalho Authorization: Bearer <token> (prioridade máxima quando especificado)
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[7:].strip()

    # 2. Cabeçalho customizado X-Session-Token
    x_token = request.headers.get("X-Session-Token")
    if x_token:
        return x_token.strip()

    # 3. Cookie HttpOnly da sessão
    token = request.cookies.get("session_token")
    if token:
        return token

    return None


def obter_token_websocket(websocket: WebSocket) -> Optional[str]:
    """Extrai o token de sessão da conexão WebSocket (query, header ou cookie)."""
    # 1. Parâmetro de query: ?token=<token>
    token = websocket.query_params.get("token")
    if token:
        return token

    # 2. Cabeçalho Authorization ou X-Session-Token
    auth_header = websocket.headers.get("authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header[7:].strip()

    x_token = websocket.headers.get("x-session-token")
    if x_token:
        return x_token.strip()

    # 3. Cookie HttpOnly
    token = websocket.cookies.get("session_token")
    if token:
        return token

    return None
