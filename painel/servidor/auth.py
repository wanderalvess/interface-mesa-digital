"""Módulo de autenticação por PIN/Senha e gestão de usuários com controle de permissões (RBAC).

Implementação da segurança de acesso ao painel de controle da mesa AXIOS 24S:
- Armazenamento seguro de usuários em usuarios.json com PBKDF2-HMAC-SHA256 e salt.
- Suporte a múltiplos perfis: Administrador, Operador, Básico, Músico (Retorno AUX) e Leitura.
- Permissões granulares por canal de entrada (1..24), auxiliares (AUX 1..8), Master, EQ, dinâmica, ganho e cenas.
- Suporte a login por Usuário/Senha e por PIN rápido de 4 a 6 dígitos.
- Suporte a "Lembrar de mim" (sessão estendida de 30 dias para tablets/celulares habituais).
- Limite de taxa: 5 tentativas incorretas em 15 minutos bloqueiam o IP (HTTP 429). O bloqueio cresce a cada
  repetição (1 min, 5 min, 15 min, 1 h) e acertar um PIN não zera os erros (senão quem tem um PIN válido
  poderia tentar adivinhar o do administrador sem parar). Muitos erros vindos de vários aparelhos ao mesmo
  tempo travam a entrada pela rede por alguns minutos (o computador do painel continua entrando).
- PINs e senhas nunca ficam em texto nos arquivos: só o resumo (PBKDF2-HMAC-SHA256 com sal).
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
import re
import secrets
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import HTTPException, Request, WebSocket, status

logger = logging.getLogger("auth_painel")

DURACAO_SESSAO_PADRAO = 12 * 3600  # 12 horas
DURACAO_SESSAO_SEGUNDOS = DURACAO_SESSAO_PADRAO  # compatibilidade retroativa
DURACAO_SESSAO_LEMBRADA = 30 * 24 * 3600  # 30 dias
MAX_SESSOES = 2000  # teto de sessões abertas (evita encher a memória criando sessões sem parar)

MAX_TENTATIVAS_FALHAS = 5
JANELA_FALHAS_SEGUNDOS = 15 * 60.0
BLOQUEIOS_SEGUNDOS = (60.0, 300.0, 900.0, 3600.0)  # 1º, 2º, 3º e demais bloqueios seguidos do mesmo IP
TEMPO_BLOQUEIO_SEGUNDOS = BLOQUEIOS_SEGUNDOS[0]  # compatibilidade retroativa
ESQUECER_BLOQUEIOS_SEGUNDOS = 24 * 3600.0  # um dia sem bloqueio novo e o IP volta ao 1º degrau
# Ataque espalhado por vários aparelhos: muitos erros na rede em pouco tempo travam a entrada de fora.
MAX_FALHAS_REDE = 40
JANELA_FALHAS_REDE_SEGUNDOS = 10 * 60.0
BLOQUEIO_REDE_SEGUNDOS = 5 * 60.0
MAX_IPS_VIGIADOS = 5000

TAMANHO_MAX_SENHA = 128
TAMANHO_MIN_SENHA = 8
IPS_LOCAIS = frozenset({"127.0.0.1", "::1", "localhost"})

# PINs que já foram públicos (o PIN fixo das primeiras versões ficou no histórico do repositório).
# Não podem ser escolhidos e, de outro aparelho da rede, não entram.
PINS_PUBLICOS = frozenset({"756041"})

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


ITERACOES_SENHA = 600_000   # recomendação atual para PBKDF2-HMAC-SHA256
ITERACOES_ANTIGAS = 100_000  # hashes gravados no formato antigo "sal:hash"
ITERACOES_PIN = 100_000     # um PIN tem no máximo 1 milhão de combinações: mais voltas não o protegem
ITERACOES_MAX = 5_000_000   # um arquivo adulterado não consegue travar o painel pedindo bilhões de voltas
PREFIXO_HASH = "pbkdf2"


def _derivar(texto: str, salt_hex: str, iteracoes: int) -> str:
    return hashlib.pbkdf2_hmac("sha256", texto.encode("utf-8"), bytes.fromhex(salt_hex), iterations=iteracoes).hex()


def gerar_hash_senha(senha: str, salt: Optional[str] = None, iteracoes: Optional[int] = None) -> str:
    """Resumo PBKDF2-HMAC-SHA256 com sal aleatório de 16 bytes: `pbkdf2$voltas$sal$resumo`."""
    salt = salt or secrets.token_hex(16)
    voltas = int(iteracoes or ITERACOES_SENHA)
    return f"{PREFIXO_HASH}${voltas}${salt}${_derivar(senha, salt, voltas)}"


def _partes_do_hash(hash_armazenado: Any) -> Optional[Tuple[int, str, str]]:
    """(voltas, sal, resumo) do formato novo ou do antigo `sal:resumo` (100 mil voltas). None se não for um hash."""
    if not isinstance(hash_armazenado, str) or not hash_armazenado:
        return None
    try:
        if hash_armazenado.startswith(PREFIXO_HASH + "$"):
            _, voltas_txt, salt, resumo = hash_armazenado.split("$")
            voltas = int(voltas_txt)
        else:
            salt, resumo = hash_armazenado.split(":")
            voltas = ITERACOES_ANTIGAS
        bytes.fromhex(salt)
        bytes.fromhex(resumo)
    except ValueError:
        return None
    if not (1 <= voltas <= ITERACOES_MAX) or not salt or not resumo:
        return None
    return voltas, salt, resumo


def verificar_hash_senha(senha: str, hash_armazenado: str, _cache: Optional[Dict[Tuple[int, str], str]] = None) -> bool:
    """Confere a senha (ou o PIN) com o resumo guardado, em tempo constante.

    `_cache` evita refazer a conta quando vários resumos usam o mesmo sal (os PINs de uma instalação).
    """
    partes = _partes_do_hash(hash_armazenado)
    if partes is None:
        return False
    voltas, salt, resumo = partes
    try:
        if _cache is not None:
            if (voltas, salt) not in _cache:
                _cache[(voltas, salt)] = _derivar(senha, salt, voltas)
            calculado = _cache[(voltas, salt)]
        else:
            calculado = _derivar(senha, salt, voltas)
        return hmac.compare_digest(calculado, resumo)
    except Exception as e:
        logger.error(f"Erro ao verificar hash de senha: {e}")
        return False


def hash_precisa_atualizar(hash_armazenado: str) -> bool:
    """True para senha gravada com menos voltas do que o padrão de hoje (regrava no próximo login certo)."""
    partes = _partes_do_hash(hash_armazenado)
    return partes is not None and partes[0] < ITERACOES_SENHA


def motivo_pin_fraco(pin: str) -> Optional[str]:
    """Por que este PIN não pode ser escolhido (None = pode). Não confere o tamanho."""
    if pin in PINS_PUBLICOS:
        return "Este PIN era o de fábrica das primeiras versões e é conhecido publicamente. Escolha outro."
    if len(set(pin)) == 1:
        return "PIN fácil demais (todos os números iguais). Escolha outro."
    passos = {(int(b) - int(a)) % 10 for a, b in zip(pin, pin[1:])}
    if passos in ({1}, {9}):
        return "PIN fácil demais (números em sequência). Escolha outro."
    return None


def validar_pin_novo(pin: str) -> str:
    """PIN que alguém está definindo: 4 a 6 números e não pode ser óbvio. Devolve o PIN limpo."""
    pin = (pin or "").strip()
    if not pin.isdigit() or not (4 <= len(pin) <= 6):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="O PIN deve conter entre 4 e 6 dígitos numéricos.")
    motivo = motivo_pin_fraco(pin)
    if motivo:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=motivo)
    return pin


def validar_senha_nova(senha: str) -> str:
    """Senha que alguém está definindo: de 8 a 128 caracteres."""
    senha = (senha or "").strip()
    if len(senha) < TAMANHO_MIN_SENHA:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"A senha precisa ter pelo menos {TAMANHO_MIN_SENHA} caracteres.")
    if len(senha) > TAMANHO_MAX_SENHA:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"A senha pode ter no máximo {TAMANHO_MAX_SENHA} caracteres.")
    return senha


def ip_local(ip: str) -> bool:
    """O pedido veio do próprio computador do painel?"""
    return ip in IPS_LOCAIS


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
        self.falhas_ip: Dict[str, List[float]] = {}   # ip -> horários dos erros recentes (não zera ao acertar)
        self.bloqueio_ip: Dict[str, float] = {}       # ip -> timestamp do fim do bloqueio
        self.degrau_ip: Dict[str, Tuple[int, float]] = {}  # ip -> (bloqueios seguidos, horário do último)
        self.falhas_rede: List[float] = []            # erros vindos de fora do computador do painel
        self.bloqueio_rede: float = 0.0               # fim do bloqueio da entrada pela rede
        self.sessoes_revogadas: List[str] = []        # tokens encerrados à força (a API fecha as conexões deles)
        self._migracao_pendente = False               # PINs convertidos na memória, ainda não gravados
        self._trava = threading.RLock()               # o login roda fora do laço principal (a conta do hash é pesada)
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
                    self._migrar_pins_em_texto()
                    self._trocar_senha_padrao_insegura()
                    return
            except Exception as e:
                logger.error(f"Erro ao carregar usuarios.json: {e}")

        # Se não existe ou está vazio, cria o usuário padrão "admin"
        pin_hash_inicial = self.garantir_pin_global()
        senha_inicial = gerar_senha_aleatoria()
        self._avisar_nova_senha_admin(senha_inicial)
        self.usuarios = {
            "admin": {
                "id": "admin",
                "nome": "Administrador",
                "papel": "admin",
                "senha_hash": gerar_hash_senha(senha_inicial),
                "pin_hash": pin_hash_inicial,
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
        motivo = motivo_pin_fraco(pin)
        if motivo:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=motivo)
        admin = self.usuarios["admin"]
        admin.pop("pin", None)
        admin["pin_hash"] = self._hash_de_pin(pin)
        admin.pop("provisorio", None)
        self.salvar_usuarios()
        if self.arq_config:
            try:
                cfg = self._ler_config()
                cfg.pop("pin", None)
                cfg["pin_hash"] = admin["pin_hash"]
                _gravar_json_atomico(Path(self.arq_config), cfg)
            except Exception as e:
                logger.error(f"Erro ao gravar o PIN em config.json: {e}")
            try:
                (Path(self.arq_config).parent / ARQUIVO_ACESSO_INICIAL).unlink(missing_ok=True)
            except Exception:
                pass

    # -------------------------------------------------------------------------
    # PINs guardados só como resumo
    # -------------------------------------------------------------------------

    def _sal_dos_pins(self) -> Optional[str]:
        """Os PINs de uma instalação usam o mesmo sal: conferir um PIN digitado custa uma conta só,
        não uma por usuário (um PIN tem tão poucas combinações que um sal por usuário não o protegeria mais)."""
        for u in self.usuarios.values():
            partes = _partes_do_hash(u.get("pin_hash"))
            if partes:
                return partes[1]
        partes = _partes_do_hash(self._ler_config().get("pin_hash"))
        return partes[1] if partes else None

    def _hash_de_pin(self, pin: str) -> str:
        return gerar_hash_senha(pin, self._sal_dos_pins(), ITERACOES_PIN)

    def _migrar_pins_em_texto(self) -> None:
        """Versões anteriores guardavam o PIN em texto no usuarios.json: troca pelo resumo.

        Só converte na memória; o arquivo é regravado quando o servidor sobe (gravar_migracao_pendente)
        ou na próxima alteração de usuário.
        """
        for u in self.usuarios.values():
            if not isinstance(u, dict) or "pin" not in u:
                continue
            pin = str(u.pop("pin") or "").strip()
            if pin.isdigit() and 4 <= len(pin) <= 6 and not u.get("pin_hash"):
                u["pin_hash"] = self._hash_de_pin(pin)
            else:
                u.setdefault("pin_hash", "")
            self._migracao_pendente = True

    def gravar_migracao_pendente(self) -> None:
        if self._migracao_pendente:
            self.salvar_usuarios()
            logger.info("PINs do usuarios.json convertidos de texto para resumo.")

    def _pin_em_uso(self, pin: str, exceto_id: Optional[str] = None) -> bool:
        """Outro usuário já usa este PIN? (o PIN identifica quem está entrando: não pode repetir)"""
        cache: Dict[Tuple[int, str], str] = {}
        return any(
            uid != exceto_id and verificar_hash_senha(pin, u.get("pin_hash", ""), cache)
            for uid, u in self.usuarios.items()
        )

    def _exigir_pin_livre(self, pin: str, exceto_id: Optional[str] = None) -> None:
        if self._pin_em_uso(pin, exceto_id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Este PIN já é de outro usuário. Escolha outro.")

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
            # A senha padrão é do tempo do formato antigo de hash: os gravados no formato novo não precisam da conta.
            if h and not h.startswith(PREFIXO_HASH) and verificar_hash_senha(SENHA_PADRAO_INSEGURA, h):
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
            self._migracao_pendente = False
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
        permissoes = self._permissoes_sem_conferir_admin(usuario, papel)
        # Só o perfil Administrador é administrador: um "admin: true" perdido nas permissões guardadas
        # de outro perfil (arquivo antigo ou editado à mão) não vale.
        permissoes["admin"] = False
        return permissoes

    def _permissoes_sem_conferir_admin(self, usuario: dict, papel: str) -> Dict[str, Any]:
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

    def garantir_pin_global(self) -> str:
        """Garante que o config.json tem o PIN geral (o que entra como administrador) e devolve o RESUMO dele.

        - Config com `"pin"` em texto (versões anteriores, ou alguém escreveu um PIN novo à mão para
          recuperar o acesso): troca pelo resumo `"pin_hash"` e apaga o texto.
        - Config sem PIN nenhum: sorteia um, mostra no console e no ACESSO_INICIAL.txt (uma única vez)
          e guarda só o resumo.
        """
        if not self.arq_config:  # sem arquivo (testes): o PIN geral vive só na memória
            if not getattr(self, "_pin_hash_memoria", ""):
                self._pin_hash_memoria = self._hash_de_pin(gerar_pin_aleatorio())
            return self._pin_hash_memoria
        cfg = self._ler_config()
        em_texto = str(cfg.get("pin", "") or "").strip()
        if _partes_do_hash(cfg.get("pin_hash")) and "pin" not in cfg:
            return cfg["pin_hash"]

        if len(em_texto) == 6 and em_texto.isdigit():
            pin, novo = em_texto, False
        elif _partes_do_hash(cfg.get("pin_hash")):
            pin, novo = None, False  # sobrou um "pin" inválido ao lado de um resumo bom: só limpa
        else:
            pin, novo = gerar_pin_aleatorio(), True
            while motivo_pin_fraco(pin):
                pin = gerar_pin_aleatorio()

        if pin is not None:
            cfg["pin_hash"] = self._hash_de_pin(pin)
        cfg.pop("pin", None)
        if self.arq_config:
            try:
                _gravar_json_atomico(Path(self.arq_config), cfg)
            except Exception as e:
                logger.error(f"Erro ao gravar o PIN em config.json: {e}")

        if novo:
            self._registrar_acesso_inicial(ROTULO_PIN, pin)
            print("\n" + "=" * 54)
            print(f"  NOVO PIN DE ACESSO GERADO: {pin}")
            print("  Use este PIN de 6 dígitos para acessar o painel.")
            print("=" * 54 + "\n")
            logger.info("Novo PIN gerado; o config.json guarda só o resumo dele.")

        return cfg["pin_hash"]

    def _pin_global_confere(self, pin: str, cache: Optional[Dict[Tuple[int, str], str]] = None) -> bool:
        """O PIN digitado é o PIN geral do config.json?"""
        return verificar_hash_senha(pin, self.garantir_pin_global(), cache)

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
        """Verifica se o IP (ou a entrada pela rede inteira) está temporariamente bloqueado por excesso de erros."""
        agora = time.time()
        fim_bloqueio = self.bloqueio_ip.get(ip, 0.0)
        if agora < fim_bloqueio:
            restante = int(fim_bloqueio - agora) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Muitas tentativas incorretas. IP bloqueado por {restante} segundos.",
                headers={"Retry-After": str(restante)},
            )
        if agora < self.bloqueio_rede and not ip_local(ip):
            restante = int(self.bloqueio_rede - agora) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Muitas tentativas incorretas na rede. Espere {restante} segundos ou entre pelo computador do painel.",
                headers={"Retry-After": str(restante)},
            )

    def registrar_falha_ip(self, ip: str) -> None:
        """Registra falha de autenticação do IP e aplica bloqueio temporário se atingir o limite."""
        agora = time.time()
        recentes = [t for t in self.falhas_ip.get(ip, []) if agora - t < JANELA_FALHAS_SEGUNDOS]
        recentes.append(agora)
        self.falhas_ip[ip] = recentes

        if len(recentes) >= MAX_TENTATIVAS_FALHAS:
            degrau, ultimo = self.degrau_ip.get(ip, (0, 0.0))
            if agora - ultimo > ESQUECER_BLOQUEIOS_SEGUNDOS:
                degrau = 0
            duracao = BLOQUEIOS_SEGUNDOS[min(degrau, len(BLOQUEIOS_SEGUNDOS) - 1)]
            self.bloqueio_ip[ip] = agora + duracao
            self.degrau_ip[ip] = (degrau + 1, agora)
            self.falhas_ip.pop(ip, None)
            logger.warning(f"IP {ip} bloqueado por {int(duracao)}s após {MAX_TENTATIVAS_FALHAS} erros.")

        if not ip_local(ip):
            self.falhas_rede = [t for t in self.falhas_rede if agora - t < JANELA_FALHAS_REDE_SEGUNDOS]
            self.falhas_rede.append(agora)
            if len(self.falhas_rede) >= MAX_FALHAS_REDE:
                self.bloqueio_rede = agora + BLOQUEIO_REDE_SEGUNDOS
                self.falhas_rede.clear()
                logger.warning(
                    f"Entrada pela rede bloqueada por {int(BLOQUEIO_REDE_SEGUNDOS)}s: {MAX_FALHAS_REDE} erros de PIN ou senha em pouco tempo."
                )
        self._podar_vigia(agora)

    def _podar_vigia(self, agora: float) -> None:
        """Não deixa as tabelas de IPs crescerem sem fim (alguém trocando de IP a cada tentativa)."""
        if len(self.falhas_ip) + len(self.bloqueio_ip) + len(self.degrau_ip) <= MAX_IPS_VIGIADOS:
            return
        self.falhas_ip = {ip: ts for ip, ts in self.falhas_ip.items() if ts and agora - ts[-1] < JANELA_FALHAS_SEGUNDOS}
        self.bloqueio_ip = {ip: fim for ip, fim in self.bloqueio_ip.items() if fim > agora}
        self.degrau_ip = {ip: d for ip, d in self.degrau_ip.items() if agora - d[1] < ESQUECER_BLOQUEIOS_SEGUNDOS and ip in self.bloqueio_ip}

    def limpar_falhas_ip(self, ip: str) -> None:
        """Login certo: tira só um bloqueio já vencido. Os erros recentes continuam contando até
        saírem da janela, senão quem tem um PIN válido zeraria a conta e tentaria adivinhar outro sem parar."""
        if self.bloqueio_ip.get(ip, 0.0) <= time.time():
            self.bloqueio_ip.pop(ip, None)

    # -------------------------------------------------------------------------
    # Autenticação (PIN e Credenciais)
    # -------------------------------------------------------------------------

    def _recusar_login(self, ip: str, detalhe: str) -> HTTPException:
        self.registrar_falha_ip(ip)
        return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detalhe)

    def _recusar_pin_publico(self, pin: str, ip: str) -> None:
        """O PIN de fábrica das primeiras versões é público: de outro aparelho ele não entra."""
        if pin in PINS_PUBLICOS and not ip_local(ip):
            logger.warning(f"IP {ip} tentou entrar com um PIN que é público.")
            raise self._recusar_login(
                ip,
                "Este PIN era o de fábrica das primeiras versões e é conhecido publicamente: pela rede ele não entra. "
                "Entre pelo computador do painel e troque o PIN em Sistema > Usuários.",
            )

    def autenticar_pin(self, pin_digitado: str, ip: str, lembrar: bool = False) -> Tuple[str, dict]:
        """Autentica por PIN numérico, identifica o usuário correspondente e cria sessão."""
        with self._trava:
            self.verificar_bloqueio_ip(ip)
            pin_limpo = str(pin_digitado or "").strip()
            if not pin_limpo.isdigit() or not (4 <= len(pin_limpo) <= 6):
                raise self._recusar_login(ip, "PIN incorreto.")
            self._recusar_pin_publico(pin_limpo, ip)

            # 1. Procura usuário com esse PIN (uma conta de hash por sal: os PINs da instalação usam o mesmo)
            cache: Dict[Tuple[int, str], str] = {}
            usuario_encontrado = None
            for u in self.usuarios.values():
                if u.get("ativo", True) and verificar_hash_senha(pin_limpo, u.get("pin_hash", ""), cache):
                    usuario_encontrado = u
                    break

            # 2. Se não encontrou, compara com o PIN geral do config.json (recuperação de acesso)
            if not usuario_encontrado and len(pin_limpo) == 6 and self._pin_global_confere(pin_limpo, cache):
                usuario_encontrado = self.usuarios.get("admin") or {
                    "id": "admin",
                    "nome": "Administrador",
                    "papel": "admin",
                    "permissoes": copy.deepcopy(PERMISSOES_PADRAO["admin"]),
                }
                if not usuario_encontrado.get("ativo", True):
                    usuario_encontrado = None

            if not usuario_encontrado:
                raise self._recusar_login(ip, "PIN incorreto.")

            self.limpar_falhas_ip(ip)
            token = self.criar_sessao(usuario_encontrado, lembrar=lembrar)
            return token, usuario_encontrado

    _HASH_DE_MENTIRA: Optional[str] = None

    def _gastar_tempo_de_hash(self, senha: str) -> None:
        """Usuário que não existe leva o mesmo tempo de um que existe (não dá para descobrir nomes pelo relógio)."""
        if GerenciadorAutenticacao._HASH_DE_MENTIRA is None:
            GerenciadorAutenticacao._HASH_DE_MENTIRA = gerar_hash_senha(secrets.token_hex(8))
        verificar_hash_senha(senha, GerenciadorAutenticacao._HASH_DE_MENTIRA)

    def autenticar_credenciais(
        self, usuario_login: str, senha_digitada: str, ip: str, lembrar: bool = False
    ) -> Tuple[str, dict]:
        """Autentica por Usuário e Senha, validando PBKDF2-HMAC-SHA256."""
        with self._trava:
            self.verificar_bloqueio_ip(ip)
            login_limpo = str(usuario_login or "").strip().lower()
            senha_digitada = str(senha_digitada or "")
            if len(senha_digitada) > TAMANHO_MAX_SENHA or len(login_limpo) > 64:
                raise self._recusar_login(ip, "Usuário ou senha incorretos.")

            usuario_encontrado = None
            for u in self.usuarios.values():
                if u.get("id", "").lower() == login_limpo or u.get("nome", "").lower() == login_limpo:
                    if u.get("ativo", True):
                        usuario_encontrado = u
                    break

            if not usuario_encontrado:
                self._gastar_tempo_de_hash(senha_digitada)
                raise self._recusar_login(ip, "Usuário ou senha incorretos.")

            senha_hash = usuario_encontrado.get("senha_hash", "")
            senha_valida = bool(senha_hash) and verificar_hash_senha(senha_digitada, senha_hash)
            if senha_valida and hash_precisa_atualizar(senha_hash):
                # Senha gravada com menos voltas do que o padrão de hoje: regrava mais forte, sem a pessoa notar.
                usuario_encontrado["senha_hash"] = gerar_hash_senha(senha_digitada)
                self.salvar_usuarios()
            if not senha_valida:
                # Permite usar o PIN também no campo senha caso o usuário digite seu PIN
                pin_limpo = senha_digitada.strip()
                if pin_limpo.isdigit() and 4 <= len(pin_limpo) <= 6:
                    self._recusar_pin_publico(pin_limpo, ip)
                    senha_valida = verificar_hash_senha(pin_limpo, usuario_encontrado.get("pin_hash", ""))

            if not senha_valida:
                raise self._recusar_login(ip, "Usuário ou senha incorretos.")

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
        self._abrir_vaga_de_sessao()
        self.sessoes[token] = info
        return token

    def _abrir_vaga_de_sessao(self) -> None:
        """Tira as sessões vencidas e, se ainda assim passar do teto, as que vencem primeiro."""
        if len(self.sessoes) < MAX_SESSOES:
            return
        agora = time.time()
        for t in [t for t, s in self.sessoes.items() if s.expira_em <= agora]:
            self.sessoes.pop(t, None)
        sobra = len(self.sessoes) - MAX_SESSOES + 1
        if sobra > 0:
            for t, _ in sorted(self.sessoes.items(), key=lambda par: par[1].expira_em)[:sobra]:
                self.sessoes.pop(t, None)

    def encerrar_sessoes_do_usuario(self, usuario_id: str, manter_token: Optional[str] = None) -> List[str]:
        """Encerra as sessões abertas de um usuário (senha ou PIN trocado, usuário desativado ou excluído).

        `manter_token` é a sessão de quem está fazendo a troca (o administrador não derruba a si mesmo).
        Os tokens encerrados ficam em `sessoes_revogadas` para a API fechar as conexões deles.
        """
        tokens = [t for t, s in self.sessoes.items() if s.usuario_id == usuario_id and t != manter_token]
        for t in tokens:
            self.sessoes.pop(t, None)
        self.sessoes_revogadas.extend(tokens)
        return tokens

    def drenar_sessoes_revogadas(self) -> List[str]:
        tokens, self.sessoes_revogadas = self.sessoes_revogadas, []
        return tokens

    def _atualizar_sessoes_do_usuario(self, usuario_id: str) -> None:
        """Nome, perfil e permissões novos passam a valer nas sessões já abertas do usuário."""
        u = self.usuarios.get(usuario_id)
        if not u:
            return
        for sessao in self.sessoes.values():
            if sessao.usuario_id == usuario_id:
                sessao.nome = u.get("nome", sessao.nome)
                sessao.papel = u.get("papel", sessao.papel)
                sessao.permissoes = self.permissoes_do_usuario(u)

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
            self.falhas_ip.pop(ip, None)
            self.bloqueio_ip.pop(ip, None)
            self.degrau_ip.pop(ip, None)
        else:
            self.falhas_ip.clear()
            self.bloqueio_ip.clear()
            self.degrau_ip.clear()
            self.falhas_rede.clear()
            self.bloqueio_rede = 0.0
            self.sessoes.clear()
            self.sessoes_revogadas.clear()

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

    @staticmethod
    def _copia_segura(u: dict) -> dict:
        """O que a tela de Usuários pode ver: nunca o resumo da senha nem o do PIN."""
        copia = copy.deepcopy(u)
        copia.pop("senha_hash", None)
        copia.pop("pin", None)
        copia["tem_pin"] = bool(copia.pop("pin_hash", ""))
        copia["tem_senha"] = bool(u.get("senha_hash"))
        return copia

    def listar_usuarios(self) -> List[dict]:
        """Retorna lista segura de usuários (sem resumo de senha nem de PIN)."""
        return [self._copia_segura(u) for u in self.usuarios.values()]

    def obter_usuario(self, usuario_id: str) -> Optional[dict]:
        """Obtém dados seguros de um usuário específico."""
        u = self.usuarios.get(usuario_id)
        return self._copia_segura(u) if u else None

    @staticmethod
    def _permissoes_informadas(dados: Any) -> Dict[str, Any]:
        """Permissões individuais vindas da tela: só as chaves conhecidas, com os tipos conferidos.

        "admin" nunca vem daqui (quem decide é o perfil) e chaves desconhecidas são ignoradas.
        """
        if not isinstance(dados, dict):
            return {}
        conhecidas = set(CAPACIDADES_EDITAVEIS) | {"canais", "retornos"}
        filtrado = {k: v for k, v in dados.items() if k in conhecidas}
        return validar_edicao_perfil(filtrado) if filtrado else {}

    def criar_usuario(self, dados: dict) -> dict:
        """Cria um novo usuário com validação de ID único e papel."""
        uid = str(dados.get("id") or "").strip().lower()
        if not re.fullmatch(r"[\w.-]{3,32}", uid):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Identificador de usuário inválido (3 a 32 letras ou números, sem espaços).",
            )
        if uid in self.usuarios:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Usuário '{uid}' já existe.",
            )

        nome = str(dados.get("nome") or "").strip()[:60] or uid.capitalize()
        papel = str(dados.get("papel") or "operador").strip().lower()
        if papel not in PERMISSOES_PADRAO:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Perfil desconhecido.")

        senha = str(dados.get("senha") or "").strip()
        pin = str(dados.get("pin") or "").strip()
        if not senha and not pin:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Forneça ao menos uma senha ou um PIN para o usuário.",
            )
        if senha:
            senha = validar_senha_nova(senha)
        if pin:
            pin = validar_pin_novo(pin)
            self._exigir_pin_livre(pin)

        # Monta permissões com base no papel ou customizadas
        permissoes_base = copy.deepcopy(PERMISSOES_PADRAO[papel])
        permissoes_base.update(self._permissoes_informadas(dados.get("permissoes")))
        permissoes_base["admin"] = papel == "admin"

        novo = {
            "id": uid,
            "nome": nome,
            "papel": papel,
            "senha_hash": gerar_hash_senha(senha) if senha else "",
            "pin_hash": self._hash_de_pin(pin) if pin else "",
            "permissoes": permissoes_base,
            "ativo": bool(dados.get("ativo", True)),
            "criado_em": time.time(),
        }
        self.usuarios[uid] = novo
        self.salvar_usuarios()
        logger.info(f"Usuário '{uid}' criado com sucesso (papel={papel}).")
        return self.obter_usuario(uid)  # type: ignore

    def atualizar_usuario(self, usuario_id: str, dados: dict, manter_token: Optional[str] = None) -> dict:
        """Atualiza informações, papel ou permissões de um usuário existente.

        Trocar a senha ou o PIN, ou desativar o usuário, encerra as sessões abertas dele (menos `manter_token`,
        a de quem está fazendo a troca). Nome, perfil e permissões novos passam a valer na hora nas sessões abertas.
        """
        if usuario_id not in self.usuarios:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

        u = self.usuarios[usuario_id]
        credencial_mudou = False

        # Confere tudo antes de mexer: um campo inválido não deixa o usuário alterado pela metade.
        novo_papel = None
        if dados.get("papel") is not None:
            novo_papel = str(dados["papel"]).strip().lower()
            if novo_papel not in PERMISSOES_PADRAO:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Perfil desconhecido.")
            # Proteção: não rebaixa o último admin
            if u["papel"] == "admin" and novo_papel != "admin":
                total_admins = sum(1 for usr in self.usuarios.values() if usr.get("papel") == "admin")
                if total_admins <= 1:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Não é permitido alterar o papel do único Administrador do sistema.",
                    )
        novas_permissoes = self._permissoes_informadas(dados.get("permissoes")) if "permissoes" in dados else None
        if dados.get("ativo") is not None and usuario_id == "admin" and not dados["ativo"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Não é permitido desativar o Administrador principal.",
            )
        nova_senha = str(dados["senha"]).strip() if dados.get("senha") is not None else ""
        if nova_senha:
            nova_senha = validar_senha_nova(nova_senha)
        novo_pin = str(dados["pin"]).strip() if dados.get("pin") is not None else None
        if novo_pin:
            novo_pin = validar_pin_novo(novo_pin)
            self._exigir_pin_livre(novo_pin, exceto_id=usuario_id)

        if dados.get("nome") is not None:
            u["nome"] = str(dados["nome"]).strip()[:60] or u["nome"]
        if novo_papel is not None:
            u["papel"] = novo_papel
        if novas_permissoes is not None:
            u.setdefault("permissoes", {}).update(novas_permissoes)
        u.setdefault("permissoes", {})["admin"] = u["papel"] == "admin"
        if dados.get("ativo") is not None:
            u["ativo"] = bool(dados["ativo"])
        if nova_senha:
            u["senha_hash"] = gerar_hash_senha(nova_senha)
            credencial_mudou = True
        if novo_pin is not None:
            u.pop("pin", None)
            u["pin_hash"] = self._hash_de_pin(novo_pin) if novo_pin else ""
            if novo_pin and usuario_id == "admin":
                self._sincronizar_pin_global(u["pin_hash"])
            credencial_mudou = True

        self.salvar_usuarios()
        if credencial_mudou or not u.get("ativo", True):
            self.encerrar_sessoes_do_usuario(usuario_id, manter_token)
        self._atualizar_sessoes_do_usuario(usuario_id)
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
        self.encerrar_sessoes_do_usuario(usuario_id)

        logger.info(f"Usuário '{usuario_id}' excluído com sucesso.")

    def _sincronizar_pin_global(self, pin_hash: str) -> None:
        """O PIN geral do config.json acompanha o PIN novo do administrador principal.

        Sem isto, depois de trocar o PIN do administrador o PIN antigo (ainda no config.json) continuaria entrando.
        """
        if not self.arq_config or not pin_hash:
            return
        try:
            cfg = self._ler_config()
            cfg.pop("pin", None)
            cfg["pin_hash"] = pin_hash
            _gravar_json_atomico(Path(self.arq_config), cfg)
        except Exception as e:
            logger.error(f"Erro ao gravar o PIN em config.json: {e}")

    def redefinir_senha(
        self,
        usuario_id: str,
        nova_senha: Optional[str] = None,
        novo_pin: Optional[str] = None,
        manter_token: Optional[str] = None,
    ) -> None:
        """Redefine senha e/ou PIN de um usuário e encerra as sessões abertas dele (menos `manter_token`)."""
        if usuario_id not in self.usuarios:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

        u = self.usuarios[usuario_id]
        alterado = False

        # Confere os dois antes de gravar qualquer um.
        senha = validar_senha_nova(nova_senha) if nova_senha and nova_senha.strip() else ""
        pin = novo_pin.strip() if novo_pin is not None else None
        if pin:
            pin = validar_pin_novo(pin)
            self._exigir_pin_livre(pin, exceto_id=usuario_id)

        if senha:
            u["senha_hash"] = gerar_hash_senha(senha)
            u.pop("provisorio", None)  # quem define a senha do admin já assumiu o painel
            alterado = True

        if pin is not None:
            u.pop("pin", None)
            u["pin_hash"] = self._hash_de_pin(pin) if pin else ""
            if pin and usuario_id == "admin":
                self._sincronizar_pin_global(u["pin_hash"])
            alterado = True

        if alterado:
            self.salvar_usuarios()
            self.encerrar_sessoes_do_usuario(usuario_id, manter_token)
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
