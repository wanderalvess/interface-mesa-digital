"""API FastAPI e servidor de WebSocket para celulares e tablets.

Implementação das Etapas 4 e 5 do plano de desenvolvimento com autenticação por PIN:
- Servidor web e API REST / WebSocket para controle da mesa pelos navegadores.
- Mantém o único cliente conectado à mesa (ClienteMesa), distribuindo o estado em memória.
- Sincronização bidirecional em tempo real entre todos os celulares/tablets conectados.
- Nomes dos canais editáveis e persistidos em canais.json.
- Módulo de gerenciamento de Cenas (Presets) com rampa suave de faders.
- Autenticação por PIN de 6 dígitos com bloqueio temporário por tentativas incorretas (HTTP 429).
- Servimento de arquivos estáticos da interface web e da seção de ajuda (HTML, CSS, JS puro, offline).
"""

from __future__ import annotations

import asyncio
import copy
import json
import logging
import os
import re
import socket
import sys
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional, Set

from fastapi import Body, Depends, FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect, status
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from painel.servidor.auth import (
    DURACAO_SESSAO_LEMBRADA,
    DURACAO_SESSAO_PADRAO,
    DURACAO_SESSAO_SEGUNDOS,
    PERMISSOES_PADRAO,
    TAMANHO_MAX_SENHA,
    GerenciadorAutenticacao,
    obter_ip_cliente,
    obter_token_requisicao,
    obter_token_websocket,
)
from painel.servidor.seguranca import MAX_CORPO_PADRAO, MAX_MENSAGEM_WS, LimitadorDeTaxa, MiddlewareSeguranca
from painel.servidor.cenas import MAX_NOME_CENA, Cena48vConfirmacaoError, GerenciadorCenas
from painel.servidor.mesa import MOTIVO_FIRMWARE_ANTIGO, CanalEmMedicaoError, ClienteMesa, MesaDesconectadaError
from painel.servidor import descoberta
from painel.servidor.monitor import ErroMonitor, GerenciadorMonitor
from painel.servidor.presets import (
    AjustesCanal,
    GerenciadorPresets,
    PresetNovo,
    de_parametros,
    ids_do_canal,
    para_parametros,
    validar_parametros,
)
from painel.servidor import backup as backup_mod
from painel.servidor import macros as macros_mod
from painel.servidor import auditoria as auditoria_mod
from painel.servidor import visual_canais as visual_mod
from painel.servidor import medicao
from painel.servidor import atualizador
from painel.servidor.versao import VERSAO
from painel.servidor.simulador import SimuladorMesa
from painel.servidor.protocolo import (
    BYTE_SATURADO,
    BYTE_SEM_SINAL,
    BYTE_ZERO_DB,
    FIRMWARE_ANTIGO,
    COMANDOS_MEDIA,
    ID_MASTER_FADER_L,
    ID_MASTER_MUTE_L,
    ID_MASTER_MUTE_R,
    ID_MASTER_FADER_R,
    ID_MEDIDOR_MASTER,
    NUM_AUX,
    NUM_DCAS,
    NUM_MUTE_GROUPS,
    TOTAL_CANAIS,
    eh_id_permitido,
    fader_para_porcentagem,
    obter_id,
    obter_id_dca,
    obter_id_mute_group,
    obter_parametro,
    obter_todos_ids,
    porcentagem_para_fader,
    validar_parametro,
)

logger = logging.getLogger("api_painel")

# Caminhos de diretórios e arquivos
if getattr(sys, "frozen", False):
    DIR_BASE_APP = Path(sys.executable).resolve().parent
    if hasattr(sys, "_MEIPASS"):
        _web_meipass = Path(sys._MEIPASS) / "painel" / "web"
        DIR_WEB = _web_meipass if _web_meipass.exists() else DIR_BASE_APP / "painel" / "web"
    else:
        DIR_WEB = DIR_BASE_APP / "painel" / "web"
    DIR_PAINEL = DIR_BASE_APP / "painel"
    if not DIR_PAINEL.exists():
        DIR_PAINEL = DIR_BASE_APP
else:
    DIR_PAINEL = Path(__file__).resolve().parent.parent
    DIR_WEB = DIR_PAINEL / "web"

ARQ_CONFIG = DIR_PAINEL / "config.json"
ARQ_CANAIS = DIR_PAINEL / "canais.json"
DIR_AJUDA = DIR_WEB / "ajuda"


def carregar_config() -> dict:
    """Carrega as configurações de rede de config.json ou usa padrões seguros."""
    if ARQ_CONFIG.exists():
        try:
            with open(ARQ_CONFIG, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Erro ao ler config.json: {e}")
    return {
        "mesa": {"ip": "192.168.1.1", "porta": 8088},
        "servidor_web": {"host": "0.0.0.0", "porta": 8000},
    }


def salvar_config(cfg: dict) -> None:
    """Salva configurações em config.json."""
    try:
        with open(ARQ_CONFIG, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
    except Exception as e:
        logger.error(f"Erro ao salvar config.json: {e}")


def carregar_nomes_canais() -> Dict[str, str]:
    """Carrega nomes customizados dos canais de canais.json ou gera padrões."""
    if ARQ_CANAIS.exists():
        try:
            with open(ARQ_CANAIS, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Erro ao carregar canais.json: {e}")

    # Nomes padrão caso não exista
    nomes = {str(c): f"Canal {c}" for c in range(1, TOTAL_CANAIS + 1)}
    salvar_nomes_canais(nomes)
    return nomes


def salvar_nomes_canais(nomes: Dict[str, str]) -> None:
    """Salva os nomes dos canais em canais.json de forma segura."""
    try:
        with open(ARQ_CANAIS, "w", encoding="utf-8") as f:
            json.dump(nomes, f, ensure_ascii=False, indent=2)
    except Exception as e:
        logger.error(f"Erro ao salvar canais.json: {e}")


# Só começa a contar quando a fila do aparelho já encheu (vários segundos sem sinal).
ESPERA_POR_APARELHO = 1.0


class GerenciadorWebSockets:
    """Gerencia conexões WebSocket ativas com os navegadores (celulares/tablets)."""

    def __init__(self):
        self.conexoes: Set[WebSocket] = set()
        self.ouvintes_mixer: Set[WebSocket] = set()
        self.ouvintes_rta: Set[WebSocket] = set()  # quem pediu o RTA da mesa (firmware 1.0.3)
        self.ouvintes_gr: Set[WebSocket] = set()   # quem pediu o medidor de redução do gate e do compressor
        self.canal_medido: Dict[WebSocket, int] = {}  # canal que cada um pediu para medir (RTA ou redução)
        self.info_conexoes: Dict[WebSocket, dict] = {}
        # Token da sessão de cada conexão (fica fora de info_conexoes, que é mostrado na tela).
        self.token_de: Dict[WebSocket, str] = {}
        # Aparelhos que estão só olhando (seguindo outro operador): não podem mandar comando de escrita.
        self.espelhos: Set[WebSocket] = set()
        self._fechando: Set[asyncio.Task] = set()
        self._lock = asyncio.Lock()

    async def conectar(self, websocket: WebSocket, no_mixer: bool = True, info: Optional[dict] = None, token: Optional[str] = None) -> None:
        await websocket.accept()
        async with self._lock:
            if token:
                self.token_de[websocket] = token
            self.conexoes.add(websocket)
            if no_mixer:
                self.ouvintes_mixer.add(websocket)
            registro = {"id": uuid.uuid4().hex[:8], "usuario": "", "papel": "", "ip": "", "tela": "mixer", "canal": 1, "desde": datetime.now().isoformat(timespec="seconds")}
            registro.update(info or {})
            self.info_conexoes[websocket] = registro

    async def desconectar(self, websocket: WebSocket) -> None:
        async with self._lock:
            self.conexoes.discard(websocket)
            self.ouvintes_mixer.discard(websocket)
            self.ouvintes_rta.discard(websocket)
            self.ouvintes_gr.discard(websocket)
            self.canal_medido.pop(websocket, None)
            self.info_conexoes.pop(websocket, None)
            self.token_de.pop(websocket, None)
            self.espelhos.discard(websocket)

    async def fechar_sessao(self, token: str, motivo: str = "Acesso encerrado") -> int:
        """Fecha as conexões abertas com este token (ex.: o operador encerrou o acesso de um músico)."""
        async with self._lock:
            alvos = [ws for ws, t in self.token_de.items() if t == token]
        for ws in alvos:
            try:
                await ws.close(code=1008, reason=motivo)
            except Exception:
                pass
            await self.desconectar(ws)
        return len(alvos)

    def operadores(self) -> list:
        """Quem pode ser seguido: id, nome, perfil e tela de cada aparelho (sem IP)."""
        return [
            {"id": v["id"], "usuario": v.get("usuario", ""), "papel": v.get("papel", ""), "tela": v.get("tela", ""), "canal": v.get("canal", 1)}
            for v in self.info_conexoes.values()
        ]

    def conexao_por_id(self, conexao_id: str) -> Optional[WebSocket]:
        for ws, v in self.info_conexoes.items():
            if v.get("id") == conexao_id:
                return ws
        return None

    def listar_conectados(self) -> list:
        """Aparelhos conectados agora (sem dados sensíveis: só nome, perfil, IP e tela)."""
        return [dict(v) for v in self.info_conexoes.values()]

    def definir_ouvinte_mixer(self, websocket: WebSocket, ativo: bool) -> None:
        """Marca se o navegador está atualmente com a tela Mixer aberta."""
        if ativo:
            self.ouvintes_mixer.add(websocket)
        else:
            self.ouvintes_mixer.discard(websocket)

    async def _entregar(self, alvos: Set[WebSocket], mensagem: dict) -> None:
        """Envia a todos ao mesmo tempo. Quem não recebe a tempo (celular sem sinal) é desligado: um aparelho não congela os outros."""
        if not alvos:
            return
        dados_json = json.dumps(mensagem, ensure_ascii=False)
        envios = {asyncio.create_task(ws.send_text(dados_json)): ws for ws in list(alvos)}
        await asyncio.wait(envios, timeout=ESPERA_POR_APARELHO)
        for envio, ws in envios.items():
            if envio.done() and not envio.cancelled() and envio.exception() is None:
                continue
            envio.cancel()
            for lista in (self.conexoes, self.ouvintes_mixer, self.ouvintes_rta, self.ouvintes_gr):
                lista.discard(ws)
            # Fecha sem esperar; o resto do registro sai em `desconectar`, quando a conexão termina de verdade.
            # Se o sinal voltar, o aparelho reconecta e relê tudo; aberto, ficaria com a tela desatualizada.
            tarefa = asyncio.create_task(self._fechar_travado(ws))
            self._fechando.add(tarefa)
            tarefa.add_done_callback(self._fechando.discard)

    @staticmethod
    async def _fechar_travado(ws: WebSocket) -> None:
        try:
            await ws.close(code=1013, reason="Aparelho sem resposta")
        except Exception:
            pass

    async def broadcast(self, mensagem: dict) -> None:
        """Envia mensagem JSON para todos os clientes conectados."""
        async with self._lock:
            await self._entregar(self.conexoes, mensagem)

    async def broadcast_rta(self, mensagem: dict) -> None:
        """Envia o RTA da mesa só para quem o pediu."""
        await self._entregar(self.ouvintes_rta, mensagem)

    async def broadcast_gr(self, mensagem: dict) -> None:
        """Envia a redução do gate e do compressor só para quem a pediu."""
        await self._entregar(self.ouvintes_gr, mensagem)

    def outro_mede(self, websocket: WebSocket, canal: int) -> bool:
        """Outro aparelho está medindo este canal agora?"""
        return any(ws is not websocket and self.canal_medido.get(ws) == canal for ws in self.ouvintes_rta | self.ouvintes_gr)

    async def broadcast_medidores(self, mensagem: dict) -> None:
        """Envia mensagem de medidores apenas para quem estiver com a tela Mixer aberta."""
        async with self._lock:
            await self._entregar(self.ouvintes_mixer, mensagem)


# Modelos Pydantic para endpoints REST. Todo texto que vem de fora tem tamanho máximo:
# sem isso, uma "senha" de vários megabytes faria o painel gastar segundos de processador a cada tentativa.
class ComandoLogin(BaseModel):
    pin: Optional[str] = Field(default=None, max_length=16)
    usuario: Optional[str] = Field(default=None, max_length=64)
    senha: Optional[str] = Field(default=None, max_length=TAMANHO_MAX_SENHA)
    lembrar: Optional[bool] = False


class ComandoCriarUsuario(BaseModel):
    id: str = Field(max_length=32)
    nome: str = Field(max_length=60)
    papel: str = Field(max_length=20)
    senha: Optional[str] = Field(default=None, max_length=TAMANHO_MAX_SENHA)
    pin: Optional[str] = Field(default=None, max_length=16)
    permissoes: Optional[Dict[str, Any]] = Field(default=None, max_length=32)
    ativo: Optional[bool] = True


class ComandoAtualizarUsuario(BaseModel):
    nome: Optional[str] = Field(default=None, max_length=60)
    papel: Optional[str] = Field(default=None, max_length=20)
    senha: Optional[str] = Field(default=None, max_length=TAMANHO_MAX_SENHA)
    pin: Optional[str] = Field(default=None, max_length=16)
    permissoes: Optional[Dict[str, Any]] = Field(default=None, max_length=32)
    ativo: Optional[bool] = None


class ComandoRedefinirSenha(BaseModel):
    nova_senha: Optional[str] = Field(default=None, max_length=TAMANHO_MAX_SENHA)
    novo_pin: Optional[str] = Field(default=None, max_length=16)


class ComandoAutoStart(BaseModel):
    ativar: bool


class ComandoDefinir(BaseModel):
    id: int
    valor: int


class ComandoRenomearCanal(BaseModel):
    canal: int
    nome: str = Field(max_length=200)


class ComandoRenomearAux(BaseModel):
    aux: int
    nome: str = Field(max_length=200)


class ComandoRenomearGrupo(BaseModel):
    tipo: Literal["dca", "mute"]
    grupo: int
    nome: str = Field(max_length=200)


class ComandoRenomearMaster(BaseModel):
    """Nomes da saída principal e de cada lado. Vazio volta ao padrão."""
    master: str = Field(default="", max_length=200)
    master_l: str = Field(default="", max_length=200)
    master_r: str = Field(default="", max_length=200)


class Comando48V(BaseModel):
    canal: int
    ligar: bool
    confirmacao: Optional[bool] = False


class ComandoAlternarCanalGrupo(BaseModel):
    canal: int
    incluir: Optional[bool] = None


class ComandoFaderDCA(BaseModel):
    valor: int


class ComandoLigaDCA(BaseModel):
    ligado: bool


class ComandoAtivarMuteGroup(BaseModel):
    ativo: bool


class ComandoSalvarCena(BaseModel):
    nome: str = Field(max_length=200)


class ArquivoDeCena(BaseModel):
    """Cena num arquivo .json, para levar a outro painel (pen drive, WhatsApp)."""

    nome: str = Field(min_length=1, max_length=60)
    valores: Dict[str, int] = Field(max_length=5000)
    nomes_canais: Dict[str, str] = Field(default_factory=dict, max_length=64)
    substituir: bool = False


class ComandoCarregarCena(BaseModel):
    confirmar_48v: bool = False


class ComandoRenomearCena(BaseModel):
    novo_nome: str = Field(max_length=200)


class ComandoConectarMesa(BaseModel):
    ip: str = Field(max_length=64)
    porta: Optional[int] = 8088
    apenas_testar: Optional[bool] = False


class ComandoModoDemo(BaseModel):
    ativo: bool


def niveis_demo(t: float) -> Dict[int, int]:
    """Nível (0..240) dos canais 1 a 16 no instante `t` (s), no ritmo da música de treino (96 BPM).

    Bumbo, caixa, chimbal e baixo batem no tempo; teclado e vozes ficam mais constantes.
    Serve para os medidores da demonstração andarem sem o som do navegador ligado.
    """
    import math
    passo = int(t / (60 / 96 / 4)) % 16
    frac = (t / (60 / 96 / 4)) % 1.0
    queda = math.exp(-3.0 * frac)  # cada batida cai depressa

    def batida(passos: tuple, base: int = 40, topo: int = 190) -> int:
        return int(base + (topo - base) * queda) if passo in passos else base

    suave = lambda f, fase=0.0, base=90, amp=40: int(base + amp * math.sin(t * f + fase))
    n = {
        1: batida((0, 6, 10)), 2: batida((4, 12), 40, 200), 3: batida((13,), 30, 170), 4: batida((14, 15), 30, 170),
        5: batida((0,), 30, 150), 6: batida((0,), 30, 150), 7: batida((0, 2, 4, 6, 8, 10, 12, 14), 30, 140),
        8: batida((0, 3, 6, 10), 50, 170), 9: batida((0, 3, 6, 10), 50, 160),
        10: batida((0, 4, 8, 12), 50, 150), 11: batida((2, 6, 10, 14), 40, 140), 12: batida((0, 8), 50, 140),
        13: suave(1.1, 0.0, 100, 25), 14: suave(1.1, 0.7, 95, 25),
        15: suave(2.3, 1.0, 110, 45), 16: suave(1.7, 2.0, 85, 30),
    }
    return {c: max(0, min(240, v)) for c, v in n.items()}


def byte_do_nivel_demo(valor: float) -> int:
    """Converte o nível da demonstração (0..240) no byte do medidor da mesa.

    O byte da mesa é dB + 252 e até 181 conta como "sem sinal". Antes o nível de 0 a 240 ia direto
    como byte: quase tudo ficava abaixo do piso e os medidores da demonstração pareciam quebrados.
    Aqui 0 vira −34 dB (barra vazia), 190 (batida forte) fica perto de −2 dB e 240 em +6 dB.
    """
    db = -34.0 + 40.0 * max(0.0, min(240.0, float(valor))) / 240.0
    return max(BYTE_SEM_SINAL, min(BYTE_SATURADO - 1, int(round(BYTE_ZERO_DB + db))))


class GerenciadorModoDemo:
    """Gerencia a ativação do Modo Demonstração com simulador embutido."""

    def __init__(self, porta_simulador: int = 38089):
        self.ativo: bool = False
        self.porta_simulador = porta_simulador
        self.simulador: Optional[SimuladorMesa] = None
        self.tarefa_animacao: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

    async def ativar(self, mesa_cli: Optional[ClienteMesa], ws_manager: GerenciadorWebSockets) -> bool:
        async with self._lock:
            if self.ativo:
                return True
            logger.info("Ativando Modo Demonstração com simulador local...")

            if self.simulador is None:
                # A porta padrão pode estar ocupada por outro programa (ex.: um Java): usa uma livre.
                self.porta_simulador = self._escolher_porta_livre()
                self.simulador = SimuladorMesa(
                    host="127.0.0.1",
                    porta=self.porta_simulador,
                    timeout_batimento=None,
                    verbose=False,
                )
                self._preparar_estado_demo()
                try:
                    await self.simulador.iniciar()
                except OSError as e:
                    self.simulador = None
                    logger.error(f"Não foi possível iniciar a mesa virtual: {e}")
                    raise HTTPException(
                        status_code=503,
                        detail="Não foi possível iniciar a mesa virtual (porta ocupada). Tente de novo.",
                    )

            self.ativo = True

            if self.tarefa_animacao is None or self.tarefa_animacao.done():
                self.tarefa_animacao = asyncio.create_task(self._loop_animacao_medidores())

            if mesa_cli is not None:
                mesa_cli.ip = "127.0.0.1"
                mesa_cli.porta = self.porta_simulador
                mesa_cli.forcar_reconectar()

            await ws_manager.broadcast({"tipo": "modo_demo", "ativo": True})
            return True

    @staticmethod
    def _escolher_porta_livre(preferida: int = 38089) -> int:
        """Devolve a porta preferida se estiver livre; senão, qualquer porta livre do sistema."""
        for porta in (preferida, 0):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                try:
                    s.bind(("127.0.0.1", porta))
                    return s.getsockname()[1]
                except OSError:
                    continue
        return preferida

    def _preparar_estado_demo(self) -> None:
        if not self.simulador:
            return
        for ch in range(1, 25):
            fid = obter_id(ch, "fader")
            if fid:
                # Canais 1 a 16 tocam na demonstração com som (-10 dB); o resto fica em -inf.
                self.simulador.estado[fid] = 1100 if ch <= 16 else 0
            mid = obter_id(ch, "mute")
            if mid and ch <= 16:
                self.simulador.estado[mid] = 1  # na mesa, mute 1 = com som (0 = mutado)
        self.simulador.estado[ID_MASTER_FADER_L] = 1200
        self.simulador.estado[ID_MASTER_FADER_R] = 1200
        self.simulador.estado[ID_MASTER_MUTE_L] = 1
        self.simulador.estado[ID_MASTER_MUTE_R] = 1

    def _aplicar_niveis(self, niveis: Dict[int, int]) -> None:
        """Escreve os níveis nos medidores da mesa virtual: canais, DIGI e Master (soma dos canais que não estão mutados)."""
        sim = self.simulador
        if sim is None:
            return
        for canal, valor in niveis.items():
            sim.definir_nivel_canal(canal, byte_do_nivel_demo(valor))
        media = byte_do_nivel_demo(sum(niveis.values()) / max(1, len(niveis)))
        sim.definir_nivel_digi(media, media)
        abertos = [v for c, v in niveis.items() if sim.estado.get(obter_id(c, "mute"), 1) != 0]
        # A soma de vários canais fica um pouco acima do mais alto deles.
        mestre = byte_do_nivel_demo(max(abertos) + 20) if abertos else BYTE_SEM_SINAL
        sim.definir_medidor_bruto(ID_MEDIDOR_MASTER, (mestre << 8) | mestre)

    async def _loop_animacao_medidores(self) -> None:
        t = 0.0
        try:
            while self.ativo and self.simulador:
                await asyncio.sleep(0.1)
                t += 0.1
                niveis = niveis_demo(t)
                self._aplicar_niveis(niveis)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.debug(f"Animação demo encerrada: {e}")

    async def desativar(self, mesa_cli: Optional[ClienteMesa], ws_manager: GerenciadorWebSockets) -> bool:
        async with self._lock:
            if not self.ativo:
                return False
            logger.info("Desativando Modo Demonstração...")
            self.ativo = False

            if self.tarefa_animacao is not None:
                self.tarefa_animacao.cancel()
                try:
                    await self.tarefa_animacao
                except asyncio.CancelledError:
                    pass
                self.tarefa_animacao = None

            if self.simulador is not None:
                try:
                    await self.simulador.parar()
                except Exception as e:
                    logger.warning(f"Erro ao parar simulador demo: {e}")
                self.simulador = None

            cfg = carregar_config()
            mesa_cfg = cfg.get("mesa", {})
            ip_real = mesa_cfg.get("ip", "192.168.1.1")
            porta_real = mesa_cfg.get("porta", 8088)

            if mesa_cli is not None:
                mesa_cli.ip = ip_real
                mesa_cli.porta = porta_real
                mesa_cli.forcar_reconectar()

            await ws_manager.broadcast({"tipo": "modo_demo", "ativo": False})
            return True


# Instâncias globais da aplicação
manager = GerenciadorWebSockets()
mesa_cliente: Optional[ClienteMesa] = None
gerenciador_cenas = GerenciadorCenas()
gerenciador_presets = GerenciadorPresets(DIR_PAINEL / "presets.json")
gerenciador_auth = GerenciadorAutenticacao(arq_config=ARQ_CONFIG)
gerenciador_monitor = GerenciadorMonitor(gerenciador_auth, DIR_PAINEL / "monitor_sessoes.json")
gerenciador_macros = macros_mod.GerenciadorMacros(DIR_PAINEL / "macros.json")
gerenciador_auditoria = auditoria_mod.GerenciadorAuditoria(DIR_PAINEL / "auditoria.json")


def _auditar(token: Optional[str], acao: str, chave: Optional[str] = None) -> None:
    """Anota no registro de alterações quem fez o quê. Nunca derruba o comando que está sendo anotado."""
    try:
        sessao = gerenciador_auth.obter_sessao(token)
        quem = sessao.nome if sessao else "Sem sessão"
        if gerenciador_modo_demo.ativo:
            acao += " (demonstração)"
        gerenciador_auditoria.registrar(quem, acao, chave)
    except Exception as e:
        logger.warning("Registro de alterações: %s", e)


def _auditar_parametro(token: Optional[str], pid: int, valor: int) -> None:
    _auditar(token, auditoria_mod.descrever_parametro(pid, valor, nomes_canais), f"p{pid}")


def _auditar_tentativa(ip: str) -> None:
    """PIN ou senha errados ficam no registro de alterações, com o IP do aparelho (o administrador vê quem está tentando).

    Erros seguidos do mesmo aparelho viram uma linha só; o limite de tentativas já impede que isto encha o registro.
    """
    try:
        gerenciador_auditoria.registrar(f"Aparelho {ip}", "Tentou entrar com PIN ou senha errados", "login-recusado")
    except Exception as e:
        logger.warning("Registro de alterações: %s", e)
gerenciador_visual = visual_mod.GerenciadorVisual(DIR_PAINEL / "canais_visual.json")
# Backup: lê os gerenciadores pelo nome na hora de usar (os testes trocam os arquivos por pastas temporárias).
gerenciador_backup = backup_mod.GerenciadorBackup(
    [
        backup_mod.ItemCenas(lambda: gerenciador_cenas.dir_cenas),
        backup_mod.ItemPresets(gerenciador_presets),
        backup_mod.ItemNomes(lambda: nomes_canais, lambda n: salvar_nomes_canais(n)),
        backup_mod.ItemPerfis(gerenciador_auth),
        backup_mod.ItemMacros(lambda: gerenciador_macros),
    ],
    versao_painel=VERSAO,
)
gerenciador_modo_demo = GerenciadorModoDemo()
nomes_canais: Dict[str, str] = {}


def exigir_autenticacao(request: Request) -> str:
    """Dependência FastAPI que garante token de sessão válido."""
    token = obter_token_requisicao(request)
    if not token or not gerenciador_auth.validar_token(token):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação necessária. Forneça um token de sessão válido.",
        )
    return token


def exigir_admin(_token: str = Depends(exigir_autenticacao)) -> str:
    """Garante que a requisição seja de um usuário com permissão de Administrador."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. Apenas administradores podem executar esta operação.",
        )
    return _token


def _negar_sem_permissao() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Seu perfil não tem permissão para esta ação.",
    )


def _mensagem_segura(e: Exception, padrao: str) -> str:
    """Texto de erro que pode ir para a tela: só o que o próprio painel escreve (mesa desconectada, valor fora
    da faixa). Qualquer outro erro vira a mensagem padrão; o detalhe fica no log do computador do painel."""
    if isinstance(e, (MesaDesconectadaError, CanalEmMedicaoError, ValueError)) and str(e):
        return str(e)[:300]
    return padrao


def _erro_da_mesa(e: Exception, padrao: str) -> HTTPException:
    """Resposta HTTP para um erro ao falar com a mesa, sem repassar detalhe interno."""
    if isinstance(e, HTTPException):
        return e
    if isinstance(e, MesaDesconectadaError):
        return HTTPException(status_code=503, detail=str(e))
    if isinstance(e, ValueError):
        return HTTPException(status_code=400, detail=_mensagem_segura(e, padrao))
    logger.error("%s %s: %s", padrao, e.__class__.__name__, e)
    return HTTPException(status_code=500, detail=padrao)


def _exigir_dca(token: str) -> None:
    if not (gerenciador_auth.verificar_permissao(token, "admin") or gerenciador_auth.verificar_permissao(token, "master")):
        raise _negar_sem_permissao()


def _exigir_mute_groups(token: str) -> None:
    if not gerenciador_auth.verificar_permissao(token, "mute_groups"):
        raise _negar_sem_permissao()


def _inteiro(v: Any) -> int:
    try:
        return int(v)
    except (TypeError, ValueError, OverflowError):
        return 0


def _ws_negado(token: str, tipo: Any, msg: dict) -> Optional[str]:
    """Mensagem de recusa se o perfil não pode dar este comando pelo WebSocket; None se pode.

    As mesmas regras dos endpoints REST equivalentes. Os comandos "definir" têm a conferência por parâmetro no próprio ramo.
    """
    pode = gerenciador_auth.verificar_permissao
    canal = _inteiro(msg.get("canal"))
    if tipo in ("silenciar_tudo", "desmutar_tudo") and not pode(token, "mute_groups"):
        return "Você não tem permissão para silenciar ou desmutar tudo."
    if tipo == "48v" and not (pode(token, "canal", canal) and pode(token, "preamp", canal)):
        return "Você não tem permissão para alterar o Phantom Power 48V deste canal."
    if tipo == "eq_zerar_ganhos" and not (pode(token, "equalizador") and pode(token, "master")):
        return "Você não tem permissão para alterar o Equalizador Master."
    if tipo == "eq_canal_zerar_ganhos" and not (pode(token, "canal", canal) and pode(token, "equalizador", canal)):
        return "Você não tem permissão para alterar o equalizador deste canal."
    if tipo in ("dca_alternar_canal", "dca_limpar", "dca_liga") and not (pode(token, "admin") or pode(token, "master")):
        return "Você não tem permissão para alterar os DCAs."
    if tipo in ("mute_group_alternar_canal", "mute_group_ativar", "mute_group_limpar") and not pode(token, "mute_groups"):
        return "Você não tem permissão para alterar os grupos de mute."
    if tipo == "carregar_cena" and not pode(token, "cenas_carregar"):
        return "Você não tem permissão para carregar cenas."
    if tipo == "salvar_cena" and not pode(token, "cenas_salvar"):
        return "Você não tem permissão para salvar cenas."
    if tipo == "renomear_canal" and not pode(token, "admin"):
        return "Apenas administradores podem renomear canais."
    if tipo == "comando_media" and not pode(token, "master"):
        return "Você não tem permissão para controlar a mídia."
    # Ligar a demonstração tira o painel da mesa de verdade: só o administrador (igual ao endpoint REST).
    if tipo == "modo_demo" and not pode(token, "admin"):
        return "Apenas administradores podem ligar ou desligar a demonstração."
    if tipo == "rta_mesa" and not (pode(token, "canal", canal) and pode(token, "equalizador", canal)):
        return "Você não tem permissão para ver o RTA deste canal."
    # Medir grava o canal selecionado na mesa: quem só vê o gate e o compressor não pode pedir.
    if tipo == "gr_mesa" and not (pode(token, "canal", canal) and pode(token, "dinamica", canal)):
        return "Você não tem permissão para medir o gate e o compressor deste canal."
    return None


def _rotulo_canal(c: int) -> str:
    """"CH 3 (Tom 1)", para o registro de alterações."""
    return auditoria_mod.com_nome(f"CH {c}", str(c), nomes_canais)


def _rotulo_grupo(tipo: str, k: int) -> str:
    """"DCA 1 (Bateria)" ou "Grupo de mute 1 (Banda)", para o registro de alterações."""
    return auditoria_mod.com_nome(f"{'DCA' if tipo == 'dca' else 'Grupo de mute'} {k}", f"{tipo}{k}", nomes_canais)


def _ws_descricao(tipo: Any, msg: dict) -> Optional[str]:
    """Texto para o registro de alterações (None = comando que não muda nada ou é anotado no próprio ramo)."""
    canal, dca, grupo = _inteiro(msg.get("canal")), _inteiro(msg.get("dca")), _inteiro(msg.get("grupo"))
    nome = str(msg.get("nome") or "").strip()[:60]
    if tipo == "silenciar_tudo":
        return "Silenciar tudo"
    if tipo == "desmutar_tudo":
        return "Desmutar tudo"
    if tipo == "48v" and canal:
        return f"{_rotulo_canal(canal)} 48 V {'ligado' if msg.get('ligar') else 'desligado'}"
    if tipo == "eq_zerar_ganhos":
        return "EQ da saída: ganhos zerados"
    if tipo == "eq_canal_zerar_ganhos" and canal:
        return f"{_rotulo_canal(canal)} EQ: ganhos zerados"
    if tipo == "dca_alternar_canal" and dca and canal:
        return f"{_rotulo_grupo('dca', dca)}: {_rotulo_canal(canal)} adicionado/retirado"
    if tipo == "dca_limpar" and dca:
        return f"{_rotulo_grupo('dca', dca)} esvaziado"
    if tipo == "dca_liga" and dca:
        return f"{_rotulo_grupo('dca', dca)} {'ligado' if msg.get('ligado', True) else 'desligado'}"
    if tipo == "mute_group_alternar_canal" and grupo and canal:
        return f"{_rotulo_grupo('mute', grupo)}: {_rotulo_canal(canal)} adicionado/retirado"
    if tipo == "mute_group_ativar" and grupo:
        return f"{_rotulo_grupo('mute', grupo)} {'ativado' if msg.get('ativo', True) else 'desativado'}"
    if tipo == "mute_group_limpar" and grupo:
        return f"{_rotulo_grupo('mute', grupo)} esvaziado"
    if tipo == "carregar_cena" and nome:
        return f'Cena "{nome}" carregada'
    if tipo == "salvar_cena" and nome:
        return f'Cena "{nome}" salva'
    if tipo == "renomear_canal" and canal:
        return f'CH {canal} renomeado para "{nome}"'
    if tipo == "comando_media" and msg.get("comando"):
        return f"Mídia: {str(msg.get('comando'))[:30]}"
    return None


TETO_SIMPLES = 1260  # +6 dB: teto do fader para o perfil simples (Voluntário), igual ao do front


def _perfil_simples(token: str) -> bool:
    """Mesmo critério do front (dominio/permissoes.ts): só volume e mute de canais, mais nada."""
    sessao = gerenciador_auth.obter_sessao(token)
    if not sessao or sessao.papel == "admin":
        return False
    p = sessao.permissoes
    if p.get("admin") is True:
        return False
    tem = lambda l: l == "*" or (isinstance(l, list) and len(l) > 0)  # noqa: E731
    capacidades = ("master", "mute_groups", "cenas_carregar", "cenas_salvar",
                   "equalizador", "dinamica", "preamp", "ajustes_canal")
    return tem(p.get("canais")) and not tem(p.get("retornos")) and not any(p.get(c) is True for c in capacidades)


def limitar_pelo_perfil(token: str, param_id: int, valor: int) -> int:
    """Voluntário não sobe fader de canal acima de +6 dB, venha o pedido da tela que vier.

    Se o fader já está acima do teto (alguém com mais permissão o deixou lá), ele pode ficar
    onde está ou descer, mas não subir mais.
    """
    if valor <= TETO_SIMPLES:
        return valor
    pinfo = obter_parametro(param_id)
    if not pinfo or pinfo.tipo != "fader" or not isinstance(pinfo.canal, int):
        return valor
    if not _perfil_simples(token):
        return valor
    atual = int(mesa_cliente.estado.get(param_id, 0)) if mesa_cliente is not None else 0
    return min(valor, max(TETO_SIMPLES, atual))


def firmware_atual() -> Optional[str]:
    """Família do firmware vista no handshake da conexão atual: "novo" (1.0.3+), "antigo" ou None (não identificado)."""
    if mesa_cliente is None or not mesa_cliente.conectado:
        return None
    return getattr(mesa_cliente, "firmware", None)


def motivo_so_leitura_atual() -> Optional[str]:
    """Por que o painel só olha a mesa agora (firmware anterior ao 1.0.3 ou mesa de outro modelo), ou None se pode escrever."""
    if mesa_cliente is None or not mesa_cliente.conectado:
        return None
    if getattr(mesa_cliente, "firmware", None) == FIRMWARE_ANTIGO:
        return MOTIVO_FIRMWARE_ANTIGO  # o administrador não libera: o mapa inteiro do painel é do 1.0.3
    if getattr(mesa_cliente, "modelo_liberado", False):
        return None
    return getattr(mesa_cliente, "motivo_so_leitura", None)


def validar_permissao_parametro(token: str, param_id: int) -> bool:
    """Verifica se o token possui permissão para modificar o parâmetro param_id."""
    pinfo = obter_parametro(param_id)
    if not pinfo:
        return False

    canal = pinfo.canal
    tipo = pinfo.tipo

    # 1. Master / Main
    if canal in ("master", "main_l", "main_r", "master_l", "master_r"):
        if tipo.startswith("eq_") or tipo.startswith("geq_"):
            return (
                gerenciador_auth.verificar_permissao(token, "equalizador")
                and gerenciador_auth.verificar_permissao(token, "master")
            )
        return gerenciador_auth.verificar_permissao(token, "master")

    # 1b. Fader master de cada AUX: mesmo direito do retorno daquele AUX
    if isinstance(canal, str) and canal.startswith("auxm"):
        return gerenciador_auth.verificar_permissao(token, "retorno", int(canal[4:]))

    # 1b'. Par de AUX linkado (balance dos envios e PAN do par, firmware 1.0.3): vale nos dois AUX do par
    if isinstance(canal, str) and canal.startswith("auxpar"):
        par = int(canal[6:])
        return all(gerenciador_auth.verificar_permissao(token, "retorno", k) for k in (2 * par - 1, 2 * par))

    # 1b''. GEQ de insert (qual canal usa o GEQ A/B e os ganhos): mexe no som do canal, mesmo direito do Master
    if isinstance(canal, str) and canal == "geq_insert":
        return gerenciador_auth.verificar_permissao(token, "master")

    # 1a. Roteamento de entradas e saídas (muda o caminho do sinal): só o administrador
    if isinstance(canal, str) and canal in ("rot_entrada", "rot_saida", "rec_in", "rec_out"):
        return gerenciador_auth.verificar_permissao(token, "admin")

    # 1c. DIGI e retornos FX: mesmo direito do Master
    if isinstance(canal, str) and canal in ("digi", "fx1", "fx2"):
        return gerenciador_auth.verificar_permissao(token, "master")

    # 2. Mute Groups / DCA
    if isinstance(canal, str) and (canal.startswith("mg") or tipo.startswith("mute_group")):
        return gerenciador_auth.verificar_permissao(token, "mute_groups")
    if isinstance(canal, str) and canal.startswith("dca"):
        return (
            gerenciador_auth.verificar_permissao(token, "admin")
            or gerenciador_auth.verificar_permissao(token, "master")
        )

    # 3. Auxiliares (Envios AUX 1 a 8)
    if tipo.startswith("aux"):
        try:
            num_aux = int(tipo.replace("aux", ""))
            return gerenciador_auth.verificar_permissao(token, "retorno", num_aux)
        except ValueError:
            pass

    # 4. Parâmetros de canais 1 a 24
    if isinstance(canal, int):
        if not gerenciador_auth.verificar_permissao(token, "canal", canal):
            return False

        if tipo in ("pan", "atraso", "main_l", "main_r") or tipo in ("fx1", "fx2"):
            return gerenciador_auth.verificar_permissao(token, "ajustes_canal", canal)
        if tipo in ("48v", "ganho", "fase", "hiz", "origem"):
            return gerenciador_auth.verificar_permissao(token, "preamp", canal)
        elif tipo.startswith("eq_") or tipo in ("hp_freq", "lp_freq", "hp_modo", "lp_modo"):
            return gerenciador_auth.verificar_permissao(token, "equalizador", canal)
        elif tipo.startswith("comp_") or tipo.startswith("gate") or tipo in ("compressor", "gate"):
            return gerenciador_auth.verificar_permissao(token, "dinamica", canal)

        return True

    # REVISÃO (Claude): categorias não previstas (ex.: mídia) não ficam liberadas por padrão.
    return gerenciador_auth.verificar_permissao(token, "master")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Ciclo de vida da aplicação FastAPI: inicia cliente da mesa e encerra limpo."""
    global mesa_cliente, nomes_canais
    config = carregar_config()
    nomes_canais = carregar_nomes_canais()

    # Garante o PIN geral (só o resumo fica no config.json) e grava os PINs convertidos de texto para resumo
    gerenciador_auth.arq_config = ARQ_CONFIG
    gerenciador_auth.garantir_pin_global()
    gerenciador_auth.gravar_migracao_pendente()

    mesa_cfg = config.get("mesa", {})
    ip = mesa_cfg.get("ip", "192.168.1.1")
    porta = mesa_cfg.get("porta", 8088)

    mesa_cliente = ClienteMesa(
        ip=ip,
        porta=porta,
        intervalo_batimento=mesa_cfg.get("intervalo_batimento_segundos", 1.0),
        reconexao_inicial=mesa_cfg.get("reconexao_inicial_segundos", 1.0),
        reconexao_max=mesa_cfg.get("reconexao_max_segundos", 10.0),
        taxa_max_msgs_por_segundo=mesa_cfg.get("taxa_max_msgs_por_segundo", 20.0),
    )

    loop = asyncio.get_running_loop()

    def ao_mudar_parametro(pid: int, valor: int):
        asyncio.run_coroutine_threadsafe(
            manager.broadcast({"tipo": "mudanca", "id": pid, "valor": valor}),
            loop,
        )
        if mesa_cliente and mesa_cliente.estado_lido():
            ja_notificado = getattr(mesa_cliente, "_estado_lido_broadcast_feito", False)
            if not ja_notificado:
                mesa_cliente._estado_lido_broadcast_feito = True
                asyncio.run_coroutine_threadsafe(
                    manager.broadcast({
                        "tipo": "estado_lido",
                        "estado_lido": True,
                    }),
                    loop,
                )

    def ao_mudar_conexao(conectado: bool):
        if not conectado and mesa_cliente:
            mesa_cliente._estado_lido_broadcast_feito = False
        asyncio.run_coroutine_threadsafe(
            manager.broadcast({
                "tipo": "status_conexao",
                "conectado": conectado,
                "estado_lido": mesa_cliente.estado_lido() if mesa_cliente else False,
                # Endereço em uso: sem ele, os outros aparelhos não sabem que o painel passou para outra mesa.
                "ip_mesa": mesa_cliente.ip if mesa_cliente else None,
                # Por que caiu, quando a mesa disse (ex.: outro aparelho no controle). None = sem motivo conhecido.
                "motivo": None if conectado or not mesa_cliente else getattr(mesa_cliente, "motivo_desconexao", None),
                # Firmware anterior ao 1.0.3 ou mesa de outro modelo: o painel só olha. None = pode escrever.
                "so_leitura": motivo_so_leitura_atual(),
                # Família do firmware vista no handshake ("novo" = 1.0.3+, "antigo"); None = não identificado.
                "firmware": firmware_atual(),
            }),
            loop,
        )

    def ao_rta(canal, bandas):
        asyncio.run_coroutine_threadsafe(manager.broadcast_rta({"tipo": "rta_mesa", "canal": canal, "bandas": bandas}), loop)

    def ao_gr(canal, gate, comp):
        asyncio.run_coroutine_threadsafe(manager.broadcast_gr({"tipo": "gr_mesa", "canal": canal, "gate": gate, "comp": comp}), loop)

    mesa_cliente.registrar_callback_mudanca(ao_mudar_parametro)
    mesa_cliente.registrar_callback_conexao(ao_mudar_conexao)
    if hasattr(mesa_cliente, "registrar_callback_rta"):
        mesa_cliente.registrar_callback_rta(ao_rta)
    if hasattr(mesa_cliente, "registrar_callback_gr"):
        mesa_cliente.registrar_callback_gr(ao_gr)

    # Loop em segundo plano para envio de medidores (~10 Hz)
    async def _loop_envio_medidores_ws():
        """Transmite medidores a ~10 Hz apenas quando há navegador aberto na tela Mixer."""
        try:
            while True:
                await asyncio.sleep(0.1)  # 10 Hz
                if manager.ouvintes_mixer and mesa_cliente is not None:
                    dados = {
                        "tipo": "medidores",
                        **mesa_cliente.obter_medidores_normalizados(),
                    }
                    await manager.broadcast_medidores(dados)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error(f"Erro no loop de envio de medidores WS: {e}")

    tarefa_medidores_ws = asyncio.create_task(_loop_envio_medidores_ws())

    # Inicia conexão da mesa em segundo plano
    await mesa_cliente.iniciar()

    yield

    # Encerramento limpo
    gerenciador_auditoria.gravar_pendente()
    if tarefa_medidores_ws is not None:
        tarefa_medidores_ws.cancel()
        try:
            await tarefa_medidores_ws
        except asyncio.CancelledError:
            pass

    if gerenciador_modo_demo.ativo:
        await gerenciador_modo_demo.desativar(mesa_cliente, manager)

    if mesa_cliente is not None:
        await mesa_cliente.parar()


app = FastAPI(
    title="Painel de Controle AXIOS 24S",
    description="Servidor de controle web para mesa Duonn AXIOS 24S",
    lifespan=lifespan,
    # A documentação automática (/docs, /redoc, /openapi.json) mostrava a API inteira para qualquer aparelho
    # da rede, sem login. O contrato para o front é gerado por scripts/gerar_para_front.py (app.openapi()).
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

# REVISÃO (Claude): SEM CORS. A interface é servida por este mesmo servidor (mesma origem),
# então não é preciso liberar outros sites. A versão anterior liberava qualquer origem COM
# cookies: uma página maliciosa aberta no celular do operador poderia mandar comandos à mesa.


def _limite_do_corpo(caminho: str) -> int:
    """Só o backup (.zip) pode passar de 1 MB."""
    return backup_mod.MAX_ZIP_BYTES + 64 * 1024 if caminho.startswith("/api/backup/") else MAX_CORPO_PADRAO


def _hosts_extras() -> list:
    """Nomes de domínio aceitos além de IP, localhost e nomes de rede local (config: servidor_web.hosts_permitidos)."""
    extras = carregar_config().get("servidor_web", {}).get("hosts_permitidos", [])
    return [str(e) for e in extras] if isinstance(extras, list) else []


# Confere endereço, origem e tamanho de todo pedido e põe os cabeçalhos de segurança em toda resposta.
app.add_middleware(
    MiddlewareSeguranca,
    hosts_extras=_hosts_extras,
    limite_do_corpo=_limite_do_corpo,
    pagina_principal=DIR_WEB / "novo" / "index.html",
)


@app.exception_handler(Exception)
async def erro_nao_previsto(request: Request, exc: Exception):
    """Erro que nenhuma rota tratou: o detalhe vai só para o log do computador do painel, nunca para a tela
    (mensagem de erro interna dá pista de arquivos, bibliotecas e caminhos a quem está procurando brecha)."""
    logger.error("Erro não previsto em %s %s: %s: %s", request.method, request.url.path, exc.__class__.__name__, exc)
    return JSONResponse(status_code=500, content={"detail": "Erro interno do painel. Tente de novo."})


async def _fechar_sessoes_revogadas() -> None:
    """Fecha na hora as conexões de quem teve a sessão encerrada (senha ou PIN trocado, usuário desativado ou excluído)."""
    for token in gerenciador_auth.drenar_sessoes_revogadas():
        await manager.fechar_sessao(token, "Seu acesso foi alterado. Entre de novo.")


# ---------------------------------------------------------------------------
# Endpoints Públicos (Autenticação e Diagnóstico)
# ---------------------------------------------------------------------------

def _requisicao_local(request: Request) -> bool:
    """True só para quem está no próprio computador do painel (localhost)."""
    host = request.client.host if request.client else ""
    return host in ("127.0.0.1", "::1", "localhost")


class ComandoConfiguracaoInicial(BaseModel):
    pin: str = Field(max_length=16)


@app.get("/api/setup/status")
async def status_configuracao_inicial(request: Request):
    """Público: diz se falta o primeiro acesso (definir o PIN) e se esta requisição pode fazê-lo."""
    pendente = gerenciador_auth.precisa_configurar()
    return {"configurado": not pendente, "local": _requisicao_local(request), "sem_pin": gerenciador_auth.sem_pin_ativo()}


@app.post("/api/setup")
async def configuracao_inicial(cmd: ComandoConfiguracaoInicial, request: Request, response: Response):
    """Primeiro acesso: define o PIN do administrador e já entra. Só aceita o próprio computador do painel
    (senão qualquer aparelho do Wi-Fi poderia tomar o painel antes do dono)."""
    if not gerenciador_auth.precisa_configurar():
        raise HTTPException(status_code=409, detail="O painel já foi configurado.")
    if not _requisicao_local(request):
        raise HTTPException(status_code=403, detail="A configuração inicial só pode ser feita no computador onde o programa está instalado.")
    gerenciador_auth.concluir_configuracao_inicial(cmd.pin)
    return await login_endpoint(ComandoLogin(pin=cmd.pin, lembrar=True), request, response)


@app.post("/api/login")
async def login_endpoint(cmd: ComandoLogin, request: Request, response: Response):
    """Autentica por PIN ou por Usuário/Senha com suporte a 'lembrar de mim'."""
    if gerenciador_auth.precisa_configurar():
        raise HTTPException(status_code=409, detail="Primeiro acesso: defina o PIN no computador onde o programa está instalado.")
    ip = obter_ip_cliente(request)
    lembrar = bool(cmd.lembrar)

    # A conta do hash (PBKDF2) leva décimos de segundo: roda fora do laço principal para não
    # engasgar os medidores e os faders de quem já está usando o painel.
    try:
        if cmd.usuario and (cmd.senha or cmd.pin):
            senha_ou_pin = cmd.senha or cmd.pin or ""
            token, usuario = await asyncio.to_thread(
                gerenciador_auth.autenticar_credenciais, cmd.usuario, senha_ou_pin, ip, lembrar
            )
        elif cmd.pin:
            token, usuario = await asyncio.to_thread(gerenciador_auth.autenticar_pin, cmd.pin, ip, lembrar)
        elif gerenciador_auth.sem_pin_ativo():
            token, usuario = gerenciador_auth.autenticar_sem_pin(lembrar=lembrar)
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Forneça um PIN numérico ou o par usuário e senha para login.",
            )
    except HTTPException as e:
        if e.status_code == status.HTTP_401_UNAUTHORIZED:
            _auditar_tentativa(ip)
        raise

    _auditar(token, "Entrou no painel")
    sessao = gerenciador_auth.obter_sessao(token)
    duracao = DURACAO_SESSAO_LEMBRADA if lembrar else DURACAO_SESSAO_PADRAO
    response.set_cookie(
        key="session_token",
        value=token,
        max_age=duracao,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https",  # com certificado configurado, o cookie só viaja por HTTPS
        path="/",
    )
    return {
        "sucesso": True,
        "token": token,
        "usuario": {
            "id": usuario.get("id"),
            "nome": usuario.get("nome"),
            "papel": usuario.get("papel"),
            # As permissões que valem de verdade na sessão (perfil editado pelo administrador incluído).
            "permissoes": sessao.permissoes if sessao else usuario.get("permissoes"),
        },
        "expira_em_segundos": duracao,
        "lembrado": lembrar,
    }


@app.post("/api/logout")
async def logout_endpoint(request: Request, response: Response):
    """Encerra a sessão ativa do usuário e remove o cookie."""
    token = obter_token_requisicao(request)
    if token:
        gerenciador_auth.encerrar_sessao(token)
    response.delete_cookie(key="session_token", path="/")
    return {"sucesso": True, "mensagem": "Sessão encerrada com sucesso."}


@app.get("/api/auth/status")
async def status_auth_endpoint(request: Request):
    """Verifica se a requisição atual possui token de sessão válido e devolve dados do usuário."""
    token = obter_token_requisicao(request)
    sessao = gerenciador_auth.obter_sessao(token) if token else None
    if sessao:
        return {
            "autenticado": True,
            "usuario": {
                "id": sessao.usuario_id,
                "nome": sessao.nome,
                "papel": sessao.papel,
                "permissoes": sessao.permissoes,
            },
        }
    return {"autenticado": False}


@app.get("/api/auth/me")
async def obter_usuario_logado(_token: str = Depends(exigir_autenticacao)):
    """Retorna os dados completos do usuário autenticado."""
    sessao = gerenciador_auth.obter_sessao(_token)
    if not sessao:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sessão inválida.")
    return {
        "id": sessao.usuario_id,
        "nome": sessao.nome,
        "papel": sessao.papel,
        "permissoes": sessao.permissoes,
        "expira_em": sessao.expira_em,
        "tempo_restante_segundos": max(0, int(sessao.expira_em - time.time())),
        "lembrada": sessao.lembrada,
    }


class ComandoSemPin(BaseModel):
    ativo: bool


@app.get("/api/auth/sem-pin")
async def ver_sem_pin(_token: str = Depends(exigir_admin)):
    """Só administrador: o painel está sem PIN (qualquer aparelho da rede entra como administrador)?"""
    return {"ativo": gerenciador_auth.sem_pin_ativo()}


@app.put("/api/auth/sem-pin")
async def mudar_sem_pin(cmd: ComandoSemPin, _token: str = Depends(exigir_admin)):
    """Só administrador: liga ou desliga a exigência de PIN para entrar no painel."""
    gerenciador_auth.definir_sem_pin(cmd.ativo)
    _auditar(_token, "Entrada sem PIN LIGADA (qualquer aparelho da rede entra como administrador)" if cmd.ativo else "Entrada sem PIN desligada")
    return {"ativo": gerenciador_auth.sem_pin_ativo()}


@app.get("/api/auth/perfis")
async def listar_perfis_disponiveis(_token: str = Depends(exigir_autenticacao)):
    """Retorna os perfis com as permissões que valem hoje (padrão + ajustes do administrador)."""
    return {
        "perfis": gerenciador_auth.perfis_efetivos(),
        "padroes": copy.deepcopy(PERMISSOES_PADRAO),
        "personalizados": sorted(gerenciador_auth.perfis_personalizados),
    }


@app.put("/api/auth/perfis/{papel}")
async def editar_perfil_api(papel: str, dados: Any = Body(...), _token: str = Depends(exigir_admin)):
    """Administrador ajusta o que um perfil pode fazer (o perfil admin é fixo)."""
    perfil = gerenciador_auth.salvar_perfil(papel, dados)
    return {"sucesso": True, "papel": papel, "permissoes": perfil}


@app.delete("/api/auth/perfis/{papel}")
async def restaurar_perfil_api(papel: str, _token: str = Depends(exigir_admin)):
    """Volta o perfil para o padrão de fábrica."""
    perfil = gerenciador_auth.restaurar_perfil(papel)
    return {"sucesso": True, "papel": papel, "permissoes": perfil}


# ---------------------------------------------------------------------------
# Gestão de Usuários (RBAC - Somente Administradores)
# ---------------------------------------------------------------------------

@app.get("/api/usuarios")
async def listar_usuarios_api(_token: str = Depends(exigir_admin)):
    """Lista todos os usuários cadastrados."""
    return {"usuarios": gerenciador_auth.listar_usuarios()}


@app.post("/api/usuarios")
async def criar_usuario_api(cmd: ComandoCriarUsuario, _token: str = Depends(exigir_admin)):
    """Cria um novo usuário com papel e permissões."""
    novo = await asyncio.to_thread(gerenciador_auth.criar_usuario, cmd.model_dump())
    _auditar(_token, f'Usuário "{novo["id"]}" criado (perfil {novo["papel"]})')
    return {"sucesso": True, "usuario": novo}


@app.get("/api/usuarios/{usuario_id}")
async def obter_usuario_api(usuario_id: str, _token: str = Depends(exigir_admin)):
    """Obtém detalhes seguros de um usuário."""
    u = gerenciador_auth.obter_usuario(usuario_id)
    if not u:
        raise HTTPException(status_code=404, detail="Usuário não encontrado.")
    return {"usuario": u}


@app.put("/api/usuarios/{usuario_id}")
async def atualizar_usuario_api(
    usuario_id: str, cmd: ComandoAtualizarUsuario, _token: str = Depends(exigir_admin)
):
    """Atualiza dados, papel ou permissões de um usuário."""
    dados = {k: v for k, v in cmd.model_dump().items() if v is not None}
    atualizado = await asyncio.to_thread(gerenciador_auth.atualizar_usuario, usuario_id, dados, _token)
    await _fechar_sessoes_revogadas()
    mudou = [rotulo for campo, rotulo in (("papel", "perfil"), ("permissoes", "permissões"), ("senha", "senha"), ("pin", "PIN"), ("ativo", "ativo"), ("nome", "nome")) if campo in dados]
    _auditar(_token, f'Usuário "{usuario_id}" alterado ({", ".join(mudou) or "sem mudança"})')
    return {"sucesso": True, "usuario": atualizado}


@app.delete("/api/usuarios/{usuario_id}")
async def excluir_usuario_api(usuario_id: str, _token: str = Depends(exigir_admin)):
    """Exclui um usuário do sistema."""
    gerenciador_auth.excluir_usuario(usuario_id)
    await _fechar_sessoes_revogadas()
    _auditar(_token, f'Usuário "{usuario_id}" excluído')
    return {"sucesso": True, "mensagem": f"Usuário '{usuario_id}' excluído."}


@app.post("/api/usuarios/{usuario_id}/redefinir-senha")
async def redefinir_senha_api(
    usuario_id: str, cmd: ComandoRedefinirSenha, _token: str = Depends(exigir_admin)
):
    """Redefine a senha e/ou o PIN de um usuário. As outras sessões abertas dele são encerradas."""
    await asyncio.to_thread(gerenciador_auth.redefinir_senha, usuario_id, cmd.nova_senha, cmd.novo_pin, _token)
    await _fechar_sessoes_revogadas()
    _auditar(_token, f'Senha ou PIN do usuário "{usuario_id}" redefinidos')
    return {"sucesso": True, "mensagem": "Credenciais atualizadas com sucesso."}


@app.get("/api/atualizacao")
async def verificar_atualizacao(forcar: bool = False, _token: str = Depends(exigir_autenticacao)):
    """Há versão nova? Consulta a última Release pública (com cache de 6 h; sem internet devolve `erro`)."""
    return await asyncio.to_thread(atualizador.consultar, forcar)


@app.post("/api/atualizacao/instalar")
async def instalar_atualizacao(_token: str = Depends(exigir_autenticacao)):
    """Só o administrador. Baixa a versão nova, confere o hash e roda o instalador (o programa fecha e reabre sozinho)."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise _negar_sem_permissao()
    try:
        return await asyncio.to_thread(atualizador.preparar_e_iniciar)
    except atualizador.ErroAtualizacao as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:  # rede caiu no meio do download, disco cheio…
        logger.exception("Falha ao atualizar")
        raise HTTPException(status_code=502, detail=f"Não foi possível baixar a atualização agora ({e.__class__.__name__}). Nada foi alterado.")


@app.get("/api/info")
async def obter_info(request: Request):
    """Endpoint público para diagnóstico (Ajuda). O IP da mesa só aparece para quem tem sessão."""
    atraso = getattr(mesa_cliente, "atraso_ultima_leitura_ms", None) if mesa_cliente else None
    token = obter_token_requisicao(request)
    logado = bool(token and gerenciador_auth.validar_token(token))
    info = {
        "versao_painel": VERSAO,
        "conectado": mesa_cliente.conectado if mesa_cliente else False,
        "estado_lido": mesa_cliente.estado_lido() if mesa_cliente else False,
        "atraso_leitura_ms": atraso,
        "motivo_desconexao": getattr(mesa_cliente, "motivo_desconexao", None) if mesa_cliente and not mesa_cliente.conectado else None,
        "modelo_da_mesa": getattr(mesa_cliente, "modelo_da_mesa", None) if mesa_cliente else None,
        "so_leitura": motivo_so_leitura_atual(),
        "firmware": firmware_atual(),
    }
    if logado and mesa_cliente:
        info["ip_mesa"] = mesa_cliente.ip
        info["porta_mesa"] = mesa_cliente.porta
    return info


def _arquivo_changelog() -> Path:
    """CHANGELOG.md: na raiz do projeto ou, no executável, junto dos arquivos empacotados."""
    candidatos = []
    if hasattr(sys, "_MEIPASS"):
        candidatos.append(Path(sys._MEIPASS) / "CHANGELOG.md")
    candidatos += [DIR_PAINEL.parent / "CHANGELOG.md", DIR_PAINEL / "CHANGELOG.md"]
    for c in candidatos:
        if c.exists():
            return c
    return candidatos[-1]


@app.get("/api/novidades")
async def obter_novidades():
    """Notas de versão (público, aparece no "Sobre" da tela de login)."""
    arq = _arquivo_changelog()
    texto = arq.read_text(encoding="utf-8") if arq.exists() else ""
    return {"versao_painel": VERSAO, "texto": texto[:20000]}


@app.get("/api/conectados")
async def obter_conectados(_token: str = Depends(exigir_admin)):
    """Aparelhos conectados ao painel agora (somente administrador)."""
    return {"total": len(manager.info_conexoes), "limite": 15, "aparelhos": manager.listar_conectados()}


@app.get("/api/operadores")
async def obter_operadores(_token: str = Depends(exigir_autenticacao)):
    """Aparelhos que podem ser seguidos (nome e tela; nunca o IP)."""
    return {"operadores": manager.operadores()}


@app.get("/api/sistema/autostart")
async def obter_status_autostart(_token: str = Depends(exigir_autenticacao)):
    """Retorna o status de inicialização com o Windows e os IPs locais para acesso de celulares."""
    from painel.servidor.autostart import esta_configurado_iniciar_com_windows, obter_ips_locais_rede
    return {
        "iniciar_com_windows": esta_configurado_iniciar_com_windows(),
        "ips_locais": obter_ips_locais_rede(),
        "porta": 8000,
    }


@app.post("/api/sistema/autostart")
async def definir_status_autostart(cmd: ComandoAutoStart, _token: str = Depends(exigir_admin)):
    """Ativa ou desativa a inicialização automática com o Windows."""
    from painel.servidor.autostart import (
        definir_iniciar_com_windows,
        esta_configurado_iniciar_com_windows,
        obter_ips_locais_rede,
    )
    sucesso = definir_iniciar_com_windows(cmd.ativar)
    return {
        "sucesso": sucesso,
        "iniciar_com_windows": esta_configurado_iniciar_com_windows(),
        "ips_locais": obter_ips_locais_rede(),
        "porta": 8000,
    }


# ---------------------------------------------------------------------------
# Endpoints REST Protegidos (Exigem Autenticação)
# ---------------------------------------------------------------------------

@app.get("/api/estado")
async def obter_estado(_token: str = Depends(exigir_autenticacao)):
    """Retorna o estado completo em memória da mesa, canais e cena ativa."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    return {
        "conectado": mesa_cliente.conectado,
        "estado_lido": mesa_cliente.estado_lido(),
        "ids_nao_lidos": len(mesa_cliente.ids_nao_lidos()),
        "estado": {str(pid): val for pid, val in mesa_cliente.obter_estado_completo().items()},
        "nomes": nomes_canais,
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "ip_mesa": mesa_cliente.ip,
        "porta_mesa": mesa_cliente.porta,
    }


@app.get("/api/canais/visual")
async def obter_visual_canais(_token: str = Depends(exigir_autenticacao)):
    """Cor e ícone de cada canal (só do painel)."""
    return {"visual": gerenciador_visual.ler(), "icones": list(visual_mod.ICONES)}


@app.put("/api/canais/visual")
async def definir_visual_canais(dados: Dict[str, Any] = Body(...), _token: str = Depends(exigir_admin)):
    try:
        return {"sucesso": True, "visual": gerenciador_visual.gravar(dados.get("visual", {}))}
    except visual_mod.ErroVisual as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/canais")
async def obter_canais(_token: str = Depends(exigir_autenticacao)):
    """Retorna o dicionário de nomes de canais."""
    return nomes_canais


@app.post("/api/canal/nome")
async def renomear_canal(cmd: ComandoRenomearCanal, _token: str = Depends(exigir_autenticacao)):
    """Atualiza o nome de um canal e notifica todos os clientes conectados."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise _negar_sem_permissao()
    if not (1 <= cmd.canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail="Número de canal inválido (1..24).")

    nome_limpo = cmd.nome.strip()[:30] or f"Canal {cmd.canal}"
    nomes_canais[str(cmd.canal)] = nome_limpo
    salvar_nomes_canais(nomes_canais)

    await manager.broadcast({
        "tipo": "canal_renomeado",
        "canal": cmd.canal,
        "nome": nome_limpo,
    })
    return {"sucesso": True, "canal": cmd.canal, "nome": nome_limpo}


@app.post("/api/aux/nome")
async def renomear_aux(cmd: ComandoRenomearAux, _token: str = Depends(exigir_autenticacao)):
    """Nome de um retorno (AUX 1..8), guardado no painel junto dos nomes de canal. Vazio volta ao padrão."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise _negar_sem_permissao()
    if not (1 <= cmd.aux <= NUM_AUX):
        raise HTTPException(status_code=400, detail=f"Número de AUX inválido (1..{NUM_AUX}).")

    nome_limpo = cmd.nome.strip()[:30]
    chave = f"aux{cmd.aux}"
    if nome_limpo:
        nomes_canais[chave] = nome_limpo
    else:
        nomes_canais.pop(chave, None)
    salvar_nomes_canais(nomes_canais)

    await manager.broadcast({"tipo": "aux_renomeado", "aux": cmd.aux, "nome": nome_limpo})
    return {"sucesso": True, "aux": cmd.aux, "nome": nome_limpo}


@app.post("/api/grupo/nome")
async def renomear_grupo(cmd: ComandoRenomearGrupo, _token: str = Depends(exigir_autenticacao)):
    """Nome de um DCA ou grupo de mute (1..4), guardado no painel junto dos nomes de canal. Vazio volta ao padrão."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise _negar_sem_permissao()
    if not (1 <= cmd.grupo <= 4):
        raise HTTPException(status_code=400, detail="Número de grupo inválido (1..4).")

    nome_limpo = cmd.nome.strip()[:30]
    chave = f"{cmd.tipo}{cmd.grupo}"
    if nome_limpo:
        nomes_canais[chave] = nome_limpo
    else:
        nomes_canais.pop(chave, None)
    salvar_nomes_canais(nomes_canais)

    await manager.broadcast({"tipo": "grupo_renomeado", "grupo_tipo": cmd.tipo, "grupo": cmd.grupo, "nome": nome_limpo})
    return {"sucesso": True, "grupo_tipo": cmd.tipo, "grupo": cmd.grupo, "nome": nome_limpo}


@app.post("/api/master/nome")
async def renomear_master(cmd: ComandoRenomearMaster, _token: str = Depends(exigir_autenticacao)):
    """Nomes da saída principal (Master) e dos lados L e R, guardados no painel junto dos nomes de canal. Vazio volta ao padrão."""
    if not gerenciador_auth.verificar_permissao(_token, "admin"):
        raise _negar_sem_permissao()

    novos = {chave: nome.strip()[:30] for chave, nome in cmd.model_dump().items()}
    for chave, nome in novos.items():
        if nome:
            nomes_canais[chave] = nome
        else:
            nomes_canais.pop(chave, None)
    salvar_nomes_canais(nomes_canais)

    await manager.broadcast({"tipo": "master_renomeado", "nomes": novos})
    return {"sucesso": True, "nomes": novos}


@app.post("/api/canal/48v")
async def controlar_48v(cmd: Comando48V, _token: str = Depends(exigir_autenticacao)):
    """Executa a sequência segura de acionamento ou desligamento do 48V no canal."""
    if 1 <= cmd.canal <= TOTAL_CANAIS and not validar_permissao_parametro(_token, obter_id(cmd.canal, "48v")):
        raise _negar_sem_permissao()
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= cmd.canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {cmd.canal} inválido (1..{TOTAL_CANAIS}).")
    if cmd.ligar and not cmd.confirmacao:
        raise HTTPException(
            status_code=400,
            detail="Confirmação obrigatória: confirme que o microfone é condensador.",
        )
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.alternar_48v(cmd.canal, cmd.ligar, bool(cmd.confirmacao))
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    _auditar(_token, f"{_rotulo_canal(cmd.canal)} 48 V {'ligado' if cmd.ligar else 'desligado'}")
    return {"sucesso": True, "canal": cmd.canal, "ligar": cmd.ligar}


# ---------------------------------------------------------------------------
# Monitor pessoal: músico pede acesso com o código; operador aprova e escolhe o AUX
# ---------------------------------------------------------------------------

class ComandoPedirMonitor(BaseModel):
    nome: str = Field(min_length=1, max_length=60)
    codigo: str = Field(min_length=1, max_length=10)


class ComandoAprovarMonitor(BaseModel):
    aux: int


def _erro_monitor(e: ErroMonitor) -> HTTPException:
    return HTTPException(status_code=e.status, detail=str(e))


def _exigir_operador_monitor(token: str) -> None:
    """Quem aprova músicos é quem cuida do Master (operador e administrador)."""
    if not gerenciador_auth.verificar_permissao(token, "master"):
        raise _negar_sem_permissao()


async def _avisar_monitor() -> None:
    await manager.broadcast({"tipo": "monitor_atualizado", "pendentes": gerenciador_monitor.pendentes()})


@app.post("/api/monitor/pedir")
async def pedir_monitor(cmd: ComandoPedirMonitor, request: Request):
    """Público: o músico pede acesso ao próprio retorno com o código mostrado ao operador."""
    try:
        pedido = gerenciador_monitor.pedir(cmd.nome, cmd.codigo, obter_ip_cliente(request))
    except ErroMonitor as e:
        raise _erro_monitor(e)
    await _avisar_monitor()
    return {"id": pedido.id, "segredo": pedido.segredo}


@app.get("/api/monitor/pedido/{pedido_id}")
async def consultar_pedido_monitor(pedido_id: str, segredo: str):
    """Público: quem pediu consulta se já foi aprovado (precisa do segredo do pedido)."""
    return gerenciador_monitor.consultar(pedido_id, segredo)


@app.get("/api/monitor")
async def painel_monitor(_token: str = Depends(exigir_autenticacao)):
    """Operador: código atual, pedidos esperando e músicos conectados."""
    _exigir_operador_monitor(_token)
    return gerenciador_monitor.listar()


@app.post("/api/monitor/codigo/trocar")
async def trocar_codigo_monitor(_token: str = Depends(exigir_autenticacao)):
    _exigir_operador_monitor(_token)
    return {"codigo": gerenciador_monitor.trocar_codigo()}


@app.post("/api/monitor/pedidos/{pedido_id}/aprovar")
async def aprovar_pedido_monitor(pedido_id: str, cmd: ComandoAprovarMonitor, _token: str = Depends(exigir_autenticacao)):
    _exigir_operador_monitor(_token)
    try:
        musico = gerenciador_monitor.aprovar(pedido_id, cmd.aux)
    except ErroMonitor as e:
        raise _erro_monitor(e)
    await _avisar_monitor()
    return {"sucesso": True, "musico": musico.publico()}


@app.post("/api/monitor/pedidos/{pedido_id}/recusar")
async def recusar_pedido_monitor(pedido_id: str, _token: str = Depends(exigir_autenticacao)):
    _exigir_operador_monitor(_token)
    try:
        gerenciador_monitor.recusar(pedido_id)
    except ErroMonitor as e:
        raise _erro_monitor(e)
    await _avisar_monitor()
    return {"sucesso": True}


@app.post("/api/monitor/musicos/{musico_id}/encerrar")
async def encerrar_musico_monitor(musico_id: str, _token: str = Depends(exigir_autenticacao)):
    """Operador: encerra o acesso do músico e fecha a conexão dele na hora."""
    _exigir_operador_monitor(_token)
    try:
        token_musico = gerenciador_monitor.encerrar(musico_id)
    except ErroMonitor as e:
        raise _erro_monitor(e)
    await manager.fechar_sessao(token_musico, "O operador encerrou o seu acesso")
    await _avisar_monitor()
    return {"sucesso": True}


# ---------------------------------------------------------------------------
# Presets de canal (EQ, gate e compressor prontos; nunca ganho, fader, mute, 48 V nem envios)
# ---------------------------------------------------------------------------

class ComandoAjustesCanal(BaseModel):
    ajustes: AjustesCanal


def _canal_valido(canal: int) -> None:
    if not (1 <= canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")


def _ajustes_lidos(canal: int) -> bool:
    """Os parâmetros que um preset mexe neste canal já foram lidos da mesa (não são só o valor padrão)?"""
    if mesa_cliente is None:
        return False
    if mesa_cliente.permitir_estado_local:
        return True
    return all(pid in mesa_cliente.conhecidos for pid in ids_do_canal(canal))


def _pode_mexer_em_presets(token: str) -> bool:
    return gerenciador_auth.verificar_permissao(token, "equalizador") and gerenciador_auth.verificar_permissao(token, "dinamica")


# --- Macros (H2) -------------------------------------------------------------------------------------

def _pode_mute_groups(token: str) -> bool:
    return gerenciador_auth.verificar_permissao(token, "mute_groups")


def _erro_de_macro(e: "macros_mod.ErroMacro") -> HTTPException:
    return HTTPException(status_code=403 if e.permissao else 400, detail=str(e))


def _macro_para_dict(m: "macros_mod.Macro") -> dict:
    return m.model_dump(exclude_none=True)


@app.get("/api/macros")
async def listar_macros(_token: str = Depends(exigir_autenticacao)):
    """Macros guardadas e se há uma execução que pode ser desfeita."""
    ultimo = gerenciador_macros.ultimo_desfazer
    return {
        "macros": [_macro_para_dict(m) for m in gerenciador_macros.listar()],
        "desfazer": ultimo["nome"] if ultimo else None,
    }


@app.post("/api/macros")
async def criar_macro(nova: macros_mod.MacroNova, _token: str = Depends(exigir_admin)):
    try:
        return {"sucesso": True, "macro": _macro_para_dict(gerenciador_macros.salvar(nova))}
    except macros_mod.ErroMacro as e:
        raise _erro_de_macro(e)


@app.put("/api/macros/{macro_id}")
async def editar_macro(macro_id: str, nova: macros_mod.MacroNova, _token: str = Depends(exigir_admin)):
    try:
        macro = gerenciador_macros.atualizar(macro_id, nova)
    except macros_mod.ErroMacro as e:
        raise _erro_de_macro(e)
    if macro is None:
        raise HTTPException(status_code=404, detail="Macro não encontrada.")
    return {"sucesso": True, "macro": _macro_para_dict(macro)}


@app.delete("/api/macros/{macro_id}")
async def excluir_macro(macro_id: str, _token: str = Depends(exigir_admin)):
    if not gerenciador_macros.excluir(macro_id):
        raise HTTPException(status_code=404, detail="Macro não encontrada.")
    return {"sucesso": True}


def _previa_da_cena_para_macro(nome: str) -> Dict[int, int]:
    """O que a cena vai escrever. Recusa (antes de tocar na mesa) cena que não existe ou que muda o 48 V."""
    dados = gerenciador_cenas.obter_cena(nome)
    if not dados:
        raise macros_mod.ErroMacro(f"A cena '{nome}' não existe mais. Edite a macro e escolha outra.")
    if mesa_cliente is None or not mesa_cliente.estado_lido():
        raise macros_mod.ErroMacro("A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.")
    protegidos = set(gerenciador_cenas.protegidos())
    valores: Dict[int, int] = {}
    for k, v in dados.get("valores", {}).items():
        pid, valor = int(k), int(v)
        pinfo = obter_parametro(pid)
        if pinfo is None or (isinstance(pinfo.canal, int) and pinfo.canal in protegidos):
            continue
        try:
            validar_parametro(pid, valor)
        except ValueError:
            continue
        if pinfo.tipo == "48v":
            if mesa_cliente.estado.get(pid) != (1 if valor else 0):
                raise macros_mod.ErroMacro(
                    f"A cena '{nome}' muda o 48 V do canal {pinfo.canal}. Macros não mexem em 48 V: carregue esta cena pela tela Cenas."
                )
            continue
        valores[pid] = valor
    return valores


async def _carregar_cena_para_macro(nome: str) -> None:
    res = await gerenciador_cenas.carregar_cena(nome, mesa_cliente, duracao_fader_ms=3000, confirmar_48v=False)
    await _depois_de_carregar_cena(nome, res)


_cenas_para_macros = macros_mod.ServicoCenas(
    pode=lambda token: gerenciador_auth.verificar_permissao(token, "cenas_carregar"),
    previa=_previa_da_cena_para_macro,
    carregar=_carregar_cena_para_macro,
)


def _exigir_mesa_para_macro() -> "ClienteMesa":
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")
    return mesa_cliente


@app.post("/api/macros/desfazer")
async def desfazer_macro(_token: str = Depends(exigir_autenticacao)):
    """Devolve a mesa ao que era antes da última macro executada."""
    mesa = _exigir_mesa_para_macro()
    try:
        desfeita = await gerenciador_macros.desfazer(mesa, _token, validar_permissao_parametro, _pode_mute_groups, _cenas_para_macros)
        _auditar(_token, f'Macro "{desfeita["desfeita"]}" desfeita')
        return {"sucesso": True, **desfeita}
    except macros_mod.ErroMacro as e:
        raise _erro_de_macro(e)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))


@app.post("/api/macros/{macro_id}/executar")
async def executar_macro(macro_id: str, _token: str = Depends(exigir_autenticacao)):
    """Executa a macro com as permissões de quem pediu. Um passo recusado cancela tudo antes de mexer na mesa."""
    macro = gerenciador_macros.obter(macro_id)
    if macro is None:
        raise HTTPException(status_code=404, detail="Macro não encontrada.")
    mesa = _exigir_mesa_para_macro()
    try:
        resultado = await gerenciador_macros.executar(macro, mesa, _token, validar_permissao_parametro, _pode_mute_groups, _cenas_para_macros)
    except macros_mod.ErroMacro as e:
        raise _erro_de_macro(e)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    logger.info("Macro '%s' executada (%s comandos).", macro.nome, resultado["comandos"])
    _auditar(_token, f'Macro "{macro.nome}" executada ({resultado["comandos"]} comando{"" if resultado["comandos"] == 1 else "s"})')
    return {"sucesso": True, **resultado}


# --- Registro de alterações ---------------------------------------------------------------------------

@app.get("/api/auditoria")
async def listar_auditoria(quem: Optional[str] = None, dia: Optional[str] = None, _token: str = Depends(exigir_admin)):
    """Quem mexeu em quê e quando (só o administrador). `dia` = AAAA-MM-DD, `quem` = nome exato."""
    if dia is not None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", dia):
        raise HTTPException(status_code=400, detail="Dia inválido: use AAAA-MM-DD.")
    return {
        "registros": gerenciador_auditoria.listar(quem or None, dia or None),
        "pessoas": gerenciador_auditoria.pessoas(),
        "limite": gerenciador_auditoria.limite,
    }


@app.delete("/api/auditoria")
async def limpar_auditoria(_token: str = Depends(exigir_admin)):
    gerenciador_auditoria.limpar()
    _auditar(_token, "Registro de alterações limpo")
    return {"sucesso": True}


# --- Backup completo (H3) ---------------------------------------------------------------------------

async def _corpo_do_backup(request: Request) -> backup_mod.Pacote:
    """Lê o .zip enviado no corpo da requisição (limite de tamanho antes de carregar na memória)."""
    tamanho = request.headers.get("content-length")
    if tamanho and tamanho.isdigit() and int(tamanho) > backup_mod.MAX_ZIP_BYTES:
        raise HTTPException(status_code=413, detail="O arquivo é grande demais para ser um backup do painel.")
    corpo = await request.body()
    try:
        return gerenciador_backup.ler_zip(corpo)
    except backup_mod.ErroBackup as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/backup/exportar")
async def exportar_backup(_token: str = Depends(exigir_admin)):
    """Baixa um .zip com cenas, presets, nomes e perfis. Nunca leva PIN nem senhas."""
    return Response(
        content=gerenciador_backup.exportar_zip(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{backup_mod.nome_do_arquivo()}"'},
    )


@app.post("/api/backup/previa")
async def previa_backup(request: Request, _token: str = Depends(exigir_admin)):
    """Mostra o que há no arquivo (e o que há hoje no painel) sem gravar nada."""
    return gerenciador_backup.previa(await _corpo_do_backup(request))


@app.post("/api/backup/restaurar")
async def restaurar_backup(request: Request, itens: str = "", _token: str = Depends(exigir_admin)):
    """Restaura os itens escolhidos. `itens` = lista `id:modo` separada por vírgula (modo: substituir ou somar)."""
    escolhas: Dict[str, str] = {}
    for parte in itens.split(","):
        if parte.strip():
            id_item, _, modo = parte.partition(":")
            escolhas[id_item.strip()] = (modo or "somar").strip()
    pacote = await _corpo_do_backup(request)
    try:
        feito = gerenciador_backup.restaurar(pacote, escolhas)
    except backup_mod.ErroBackup as e:
        raise HTTPException(status_code=400, detail=str(e))
    logger.info("Backup restaurado: %s", feito)
    return {"sucesso": True, "restaurados": feito}


@app.get("/api/presets")
async def listar_presets(_token: str = Depends(exigir_autenticacao)):
    """Presets de fábrica e os salvos pelo usuário."""
    todos = gerenciador_presets.listar()
    return {"fabrica": [p.model_dump() for p in todos["fabrica"]], "meus": [p.model_dump() for p in todos["meus"]]}


@app.post("/api/presets")
async def salvar_preset(novo: PresetNovo, _token: str = Depends(exigir_autenticacao)):
    """Guarda um preset do usuário (vindo do canal atual ou de um arquivo importado)."""
    if not _pode_mexer_em_presets(_token):
        raise _negar_sem_permissao()
    try:
        preset = gerenciador_presets.salvar(novo)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"sucesso": True, "preset": preset.model_dump()}


@app.delete("/api/presets/{preset_id}")
async def excluir_preset(preset_id: str, _token: str = Depends(exigir_autenticacao)):
    """Exclui um preset do usuário. Os de fábrica não podem ser excluídos."""
    if not _pode_mexer_em_presets(_token):
        raise _negar_sem_permissao()
    if preset_id.startswith("fabrica-"):
        raise HTTPException(status_code=400, detail="Presets de fábrica não podem ser excluídos.")
    if not gerenciador_presets.excluir(preset_id):
        raise HTTPException(status_code=404, detail="Preset não encontrado.")
    return {"sucesso": True}


@app.get("/api/canal/{canal}/ajustes")
async def obter_ajustes_canal(canal: int, _token: str = Depends(exigir_autenticacao)):
    """EQ, gate e compressor atuais do canal, no formato de preset (para salvar como preset)."""
    _canal_valido(canal)
    if not gerenciador_auth.verificar_permissao(_token, "canal", canal):
        raise _negar_sem_permissao()
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not _ajustes_lidos(canal):
        raise HTTPException(status_code=409, detail="O painel ainda não leu o EQ, o gate e o compressor deste canal. Abra a tela do canal e espere a leitura.")
    return {"canal": canal, "ajustes": de_parametros(canal, mesa_cliente.obter_estado_completo()).model_dump()}


@app.post("/api/canal/{canal}/ajustes")
async def aplicar_ajustes_canal(canal: int, cmd: ComandoAjustesCanal, _token: str = Depends(exigir_autenticacao)):
    """Aplica um preset (EQ, gate e compressor) no canal. Devolve os ajustes anteriores para Desfazer."""
    _canal_valido(canal)
    pares = para_parametros(canal, cmd.ajustes)
    if not all(validar_permissao_parametro(_token, pid) for pid, _ in pares):
        raise HTTPException(status_code=403, detail="Seu perfil não pode mudar o equalizador e a dinâmica deste canal.")
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")
    try:
        validar_parametros(pares)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    anterior = de_parametros(canal, mesa_cliente.obter_estado_completo()).model_dump() if _ajustes_lidos(canal) else None
    escritos = 0
    try:
        for pid, valor in pares:
            await mesa_cliente.definir(pid, valor)
            escritos += 1
    except MesaDesconectadaError as e:
        raise HTTPException(
            status_code=503,
            detail=f"A mesa caiu no meio: {escritos} de {len(pares)} ajustes foram aplicados. {e}",
        )
    _auditar(_token, f"{_rotulo_canal(canal)} preset ou cópia aplicada ({escritos} valores)")
    return {"sucesso": True, "canal": canal, "escritos": escritos, "anterior": anterior}


@app.get("/api/eq/master")
async def obter_eq_master_api(_token: str = Depends(exigir_autenticacao)):
    """Retorna os dados atuais do Equalizador da Saída Master (L & R)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    return mesa_cliente.obter_eq_master()


@app.post("/api/eq/master/zerar-ganhos")
async def zerar_ganhos_eq_master_api(lado: Literal["lr", "l", "r"] = "lr", _token: str = Depends(exigir_autenticacao)):
    """Restaura o ganho das 7 bandas do Equalizador Master para 0.0 dB (500), nos dois lados ou só em um."""
    if not (gerenciador_auth.verificar_permissao(_token, "equalizador") and gerenciador_auth.verificar_permissao(_token, "master")):
        raise _negar_sem_permissao()
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.zerar_ganhos_eq_master(lado)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))

    return {"sucesso": True, "mensagem": "Ganhos do EQ Master zerados para 0 dB."}


@app.get("/api/canal/{canal}/eq")
async def obter_eq_canal_api(canal: int, _token: str = Depends(exigir_autenticacao)):
    """Retorna os dados atuais do Equalizador do canal especificado (1..24)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
    try:
        return mesa_cliente.obter_eq_canal(canal)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/canal/{canal}/eq/zerar-ganhos")
async def zerar_ganhos_eq_canal_api(canal: int, _token: str = Depends(exigir_autenticacao)):
    """Restaura o ganho das 5 bandas do EQ do canal para 0.0 dB (500)."""
    if 1 <= canal <= TOTAL_CANAIS and not (gerenciador_auth.verificar_permissao(_token, "canal", canal) and gerenciador_auth.verificar_permissao(_token, "equalizador", canal)):
        raise _negar_sem_permissao()
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.zerar_ganhos_eq_canal(canal)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))

    return {"sucesso": True, "canal": canal, "mensagem": f"Ganhos do EQ do Canal {canal} zerados para 0 dB."}


@app.get("/api/canal/{canal}/compressor")
async def obter_compressor_canal_api(canal: int, _token: str = Depends(exigir_autenticacao)):
    """Retorna os dados do compressor do canal especificado (1..24)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
    try:
        return mesa_cliente.obter_compressor_canal(canal)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/canal/{canal}/gate")
async def obter_gate_canal_api(canal: int, _token: str = Depends(exigir_autenticacao)):
    """Retorna os dados do gate de ruído do canal especificado (1..24)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
    try:
        return mesa_cliente.obter_gate_canal(canal)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/dcas")
async def obter_dcas_api(_token: str = Depends(exigir_autenticacao)):
    """Retorna os dados dos 4 Grupos DCA (fader, máscaras e canais associados)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    return mesa_cliente.obter_todos_dcas()


@app.post("/api/dca/{k}/fader")
async def definir_fader_dca_api(k: int, cmd: ComandoFaderDCA, _token: str = Depends(exigir_autenticacao)):
    """Define o fader do Grupo DCA k (0..1300)."""
    _exigir_dca(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_DCAS):
        raise HTTPException(status_code=400, detail=f"DCA {k} inválido (1..{NUM_DCAS}).")
    id_f = obter_id_dca(k, "fader")
    try:
        validar_parametro(id_f, cmd.valor)
        await mesa_cliente.definir(id_f, cmd.valor)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "dca": k, "valor": cmd.valor}


@app.post("/api/dca/{k}/alternar-canal")
async def alternar_canal_dca_api(k: int, cmd: ComandoAlternarCanalGrupo, _token: str = Depends(exigir_autenticacao)):
    """Adiciona ou remove canal do Grupo DCA k via read-modify-write."""
    _exigir_dca(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_DCAS):
        raise HTTPException(status_code=400, detail=f"DCA {k} inválido (1..{NUM_DCAS}).")
    if not (1 <= cmd.canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {cmd.canal} inválido (1..{TOTAL_CANAIS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        pertence = await mesa_cliente.alternar_canal_dca(k, cmd.canal, cmd.incluir)
        return {"sucesso": True, "dca": k, "canal": cmd.canal, "pertence": pertence}
    except Exception as e:
        raise _erro_da_mesa(e, "Não foi possível alterar o DCA.")


@app.post("/api/dca/{k}/limpar")
async def limpar_canais_dca_api(k: int, _token: str = Depends(exigir_autenticacao)):
    """Desmarca todos os canais associados ao Grupo DCA k."""
    _exigir_dca(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_DCAS):
        raise HTTPException(status_code=400, detail=f"DCA {k} inválido (1..{NUM_DCAS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    await mesa_cliente.limpar_canais_dca(k)
    return {"sucesso": True, "dca": k, "mensagem": f"Canais do DCA {k} limpos."}


@app.post("/api/dca/{k}/liga")
async def definir_liga_dca_api(k: int, cmd: ComandoLigaDCA, _token: str = Depends(exigir_autenticacao)):
    """Liga ou desliga o Grupo DCA k (0=desligado/OFF, 1=ligado/ON)."""
    _exigir_dca(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_DCAS):
        raise HTTPException(status_code=400, detail=f"DCA {k} inválido (1..{NUM_DCAS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.definir_liga_dca(k, cmd.ligado)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "dca": k, "ligado": cmd.ligado}


@app.get("/api/mute-groups")
async def obter_mute_groups_api(_token: str = Depends(exigir_autenticacao)):
    """Retorna os dados dos 4 Grupos de Mute (máscaras e canais associados)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    return mesa_cliente.obter_todos_mute_groups()


@app.post("/api/mute-group/{k}/alternar-canal")
async def alternar_canal_mute_group_api(k: int, cmd: ComandoAlternarCanalGrupo, _token: str = Depends(exigir_autenticacao)):
    """Adiciona ou remove canal do Grupo de Mute k via read-modify-write."""
    _exigir_mute_groups(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_MUTE_GROUPS):
        raise HTTPException(status_code=400, detail=f"Grupo de Mute {k} inválido (1..{NUM_MUTE_GROUPS}).")
    if not (1 <= cmd.canal <= TOTAL_CANAIS):
        raise HTTPException(status_code=400, detail=f"Canal {cmd.canal} inválido (1..{TOTAL_CANAIS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        pertence = await mesa_cliente.alternar_canal_mute_group(k, cmd.canal, cmd.incluir)
        return {"sucesso": True, "grupo": k, "canal": cmd.canal, "pertence": pertence}
    except Exception as e:
        raise _erro_da_mesa(e, "Não foi possível alterar o grupo de mute.")


@app.post("/api/mute-group/{k}/limpar")
async def limpar_canais_mute_group_api(k: int, _token: str = Depends(exigir_autenticacao)):
    """Desmarca todos os canais associados ao Grupo de Mute k."""
    _exigir_mute_groups(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_MUTE_GROUPS):
        raise HTTPException(status_code=400, detail=f"Grupo de Mute {k} inválido (1..{NUM_MUTE_GROUPS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    await mesa_cliente.limpar_canais_mute_group(k)
    return {"sucesso": True, "grupo": k, "mensagem": f"Canais do Grupo de Mute {k} limpos."}


@app.post("/api/mute-group/{k}/ativar")
async def definir_ativar_mute_group_api(k: int, cmd: ComandoAtivarMuteGroup, _token: str = Depends(exigir_autenticacao)):
    """Ativa ou desativa o Grupo de Mute k (0=inativo, 1=ativo/mutado)."""
    _exigir_mute_groups(_token)
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (1 <= k <= NUM_MUTE_GROUPS):
        raise HTTPException(status_code=400, detail=f"Grupo de Mute {k} inválido (1..{NUM_MUTE_GROUPS}).")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.definir_ativar_mute_group(k, cmd.ativo)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "grupo": k, "ativo": cmd.ativo}


@app.post("/api/definir")
async def definir_parametro(cmd: ComandoDefinir, _token: str = Depends(exigir_autenticacao)):
    """Define o valor de um parâmetro respeitando lista permitida, taxas e permissões."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        validar_parametro(cmd.id, cmd.valor)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not validar_permissao_parametro(_token, cmd.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para alterar este parâmetro.",
        )

    valor = limitar_pelo_perfil(_token, cmd.id, cmd.valor)
    try:
        await mesa_cliente.definir(cmd.id, valor)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    _auditar_parametro(_token, cmd.id, valor)
    return {"sucesso": True, "id": cmd.id, "valor": valor}


@app.post("/api/silenciar-tudo")
async def silenciar_tudo(_token: str = Depends(exigir_autenticacao)):
    """Aciona mute em todos os 24 canais e no Master L/R (botão de emergência)."""
    if not gerenciador_auth.verificar_permissao(_token, "mute_groups"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para usar silenciar tudo.",
        )
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        await mesa_cliente.silenciar_tudo()
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    _auditar(_token, "Silenciar tudo")
    return {"sucesso": True, "mensagem": "Silenciar tudo acionado"}


@app.post("/api/desmutar-tudo")
async def desmutar_tudo(_token: str = Depends(exigir_autenticacao)):
    """Desativa mute em todos os 24 canais e no Master L/R."""
    if not gerenciador_auth.verificar_permissao(_token, "mute_groups"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para desmutar tudo.",
        )
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        await mesa_cliente.desmutar_tudo()
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    _auditar(_token, "Desmutar tudo")
    return {"sucesso": True, "mensagem": "Mute geral desativado"}


class ComandoMediaRequisicao(BaseModel):
    comando: str


_ultimo_comando_media = 0.0


def _limite_media_ok() -> bool:
    """No máximo 1 comando de mídia a cada 0,3 s (evita cliques repetidos virarem rajada)."""
    global _ultimo_comando_media
    agora = time.monotonic()
    if agora - _ultimo_comando_media < 0.3:
        return False
    _ultimo_comando_media = agora
    return True


@app.post("/api/media/comando")
async def api_enviar_comando_media(req: ComandoMediaRequisicao, _token: str = Depends(exigir_autenticacao)):
    """Envia comando de transporte de mídia (tipo 0xF2) para a mesa."""
    if not gerenciador_auth.verificar_permissao(_token, "master"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não tem permissão para controlar a mídia.")
    if req.comando.lower().strip() not in COMANDOS_MEDIA:
        raise HTTPException(status_code=400, detail=f"Comando de mídia desconhecido: '{req.comando}'.")
    if not _limite_media_ok():
        raise HTTPException(status_code=429, detail="Comandos de mídia rápidos demais. Aguarde um instante.")
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    try:
        quadro = await mesa_cliente.enviar_comando_media(req.comando)
        await manager.broadcast({
            "tipo": "comando_media_executado",
            "comando": req.comando,
        })
        return {"sucesso": True, "comando": req.comando, "quadro": quadro.hex()}
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise _erro_da_mesa(e, "Não foi possível enviar o comando de mídia.")


# ---------------------------------------------------------------------------
# Endpoints REST de Cenas (Etapa 5)
# ---------------------------------------------------------------------------

@app.get("/api/cenas")
async def listar_cenas(_token: str = Depends(exigir_autenticacao)):
    """Lista todas as cenas existentes com status ativo e metadados."""
    return {
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    }


@app.get("/api/cenas/protecao")
async def obter_protecao_cenas(_token: str = Depends(exigir_autenticacao)):
    """Canais com cadeado: carregar cena não mexe neles."""
    return {"canais": gerenciador_cenas.protegidos()}


class ComandoProtecaoCenas(BaseModel):
    canais: List[int]


@app.put("/api/cenas/protecao")
async def definir_protecao_cenas(cmd: ComandoProtecaoCenas, _token: str = Depends(exigir_admin)):
    try:
        return {"sucesso": True, "canais": gerenciador_cenas.definir_protegidos(cmd.canais)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/cenas/{nome}")
async def obter_detalhes_cena(nome: str, _token: str = Depends(exigir_autenticacao)):
    """Retorna os dados completos de uma cena salva."""
    cena = gerenciador_cenas.obter_cena(nome)
    if not cena:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    return cena


@app.post("/api/cenas")
async def salvar_cena_atual(cmd: ComandoSalvarCena, _token: str = Depends(exigir_autenticacao)):
    """Salva o estado atual da mesa e nomes de canais como uma nova cena."""
    if not gerenciador_auth.verificar_permissao(_token, "cenas_salvar"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para salvar cenas.",
        )
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    nome = cmd.nome.strip()
    if not nome:
        raise HTTPException(status_code=400, detail="Nome da cena não pode ser vazio.")

    # Exige mesa conectada e estado_lido
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")
    if not mesa_cliente.estado_lido():
        raise HTTPException(
            status_code=409,
            detail="A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.",
        )

    valores = mesa_cliente.obter_estado_completo()
    res = gerenciador_cenas.salvar_cena(nome, valores, nomes_canais)
    _auditar(_token, f'Cena "{nome}" salva')

    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return res


async def _depois_de_carregar_cena(nome: str, res: dict) -> None:
    """Nomes dos canais e aviso a todos os aparelhos (igual para a tela Cenas e para as macros)."""
    global nomes_canais
    # Atualiza nomes de canais se a cena continha novos nomes
    nomes_da_cena = res.get("nomes_canais", {})
    if nomes_da_cena:
        nomes_canais.update(nomes_da_cena)
        salvar_nomes_canais(nomes_canais)

    await manager.broadcast({
        "tipo": "cena_carregada",
        "nome": nome,
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
        "nomes": nomes_canais,
        "canais_preservados": res.get("canais_preservados", []),
    })


@app.get("/api/cenas/{nome}/exportar")
async def exportar_cena_endpoint(nome: str, _token: str = Depends(exigir_autenticacao)):
    """A cena como arquivo, para levar a outro painel. Não leva usuários, PIN nem nada além da própria cena."""
    if not gerenciador_auth.verificar_permissao(_token, "cenas_salvar"):
        raise HTTPException(status_code=403, detail="Você não tem permissão para exportar cenas.")
    dados = gerenciador_cenas.obter_cena(nome)
    if not dados:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    return {
        "tipo": "cena-mesa-axios24s",
        "nome": dados.get("nome", nome),
        "valores": dados.get("valores", {}),
        "nomes_canais": dados.get("nomes_canais", {}),
    }


@app.post("/api/cenas/importar")
async def importar_cena_endpoint(cmd: ArquivoDeCena, _token: str = Depends(exigir_autenticacao)):
    """Guarda uma cena vinda de arquivo. Não mexe na mesa nem vira a cena em uso: carregar continua sendo um passo à parte.

    Só entram parâmetros que este painel conhece e com valor dentro da faixa; o resto é descartado e contado.
    """
    if not gerenciador_auth.verificar_permissao(_token, "cenas_salvar"):
        raise HTTPException(status_code=403, detail="Você não tem permissão para importar cenas.")
    nome = cmd.nome.strip()
    if not nome:
        raise HTTPException(status_code=400, detail="A cena do arquivo não tem nome.")
    valores: Dict[int, int] = {}
    descartados = 0
    for k, v in cmd.valores.items():
        try:
            pid = int(k)
            validar_parametro(pid, int(v))
        except (TypeError, ValueError):
            descartados += 1
            continue
        valores[pid] = int(v)
    if not valores:
        raise HTTPException(status_code=400, detail="Este arquivo não tem nenhum ajuste que este painel reconheça.")
    if gerenciador_cenas.obter_cena(nome) is not None and not cmd.substituir:
        raise HTTPException(status_code=409, detail=f"Já existe uma cena chamada '{nome}'.")
    nomes = {str(k)[:8]: str(v)[:30] for k, v in cmd.nomes_canais.items()}
    em_uso = gerenciador_cenas.cena_ativa
    res = gerenciador_cenas.salvar_cena(nome, valores, nomes)
    gerenciador_cenas._salvar_cena_ativa(em_uso)  # importar não troca a cena em uso
    _auditar(_token, f'Cena "{nome}" importada de arquivo')
    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return {"sucesso": True, "nome": res["nome"], "ajustes": len(valores), "descartados": descartados}


@app.post("/api/cenas/{nome}/carregar")
async def carregar_cena_endpoint(
    nome: str,
    cmd: Optional[ComandoCarregarCena] = None,
    _token: str = Depends(exigir_autenticacao),
):
    """Carrega uma cena aplicando rampa suave de faders (~3s)."""
    if not gerenciador_auth.verificar_permissao(_token, "cenas_carregar"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para carregar cenas.",
        )
    global nomes_canais
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    # Exige mesa conectada e estado_lido
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")
    if not mesa_cliente.estado_lido():
        raise HTTPException(
            status_code=409,
            detail="A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.",
        )

    confirmar_48v = bool(cmd.confirmar_48v) if cmd else False
    try:
        ligar_48v = gerenciador_cenas.canais_48v_a_ligar(nome, mesa_cliente)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    # Ligar 48 V exige preamp em TODOS os canais afetados (nada é aplicado se faltar).
    sem_preamp = [c for c in ligar_48v if not gerenciador_auth.verificar_permissao(_token, "preamp", c)]
    if sem_preamp:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Esta cena liga o 48 V nos canais {', '.join(map(str, sem_preamp))} e você não tem permissão de pré-amplificador neles. Nada foi aplicado.",
        )

    try:
        res = await gerenciador_cenas.carregar_cena(
            nome, mesa_cliente, duracao_fader_ms=3000, confirmar_48v=confirmar_48v
        )
    except Cena48vConfirmacaoError as e:
        return JSONResponse(status_code=409, content={
            "detalhe": f"Esta cena liga o 48 V nos canais {', '.join(map(str, e.canais))}. Confirme que são microfones condensador.",
            "canais_48v_ligar": e.canais,
        })
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    except Exception as e:
        raise _erro_da_mesa(e, "Não foi possível carregar a cena.")

    await _depois_de_carregar_cena(nome, res)
    _auditar(_token, f'Cena "{nome}" carregada')
    return res


@app.post("/api/cenas/{nome}/renomear")
async def renomear_cena_endpoint(nome: str, cmd: ComandoRenomearCena, _token: str = Depends(exigir_autenticacao)):
    """Renomeia uma cena existente."""
    if not gerenciador_auth.verificar_permissao(_token, "cenas_salvar"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para alterar cenas.",
        )
    novo_nome = cmd.novo_nome.strip()
    if not novo_nome:
        raise HTTPException(status_code=400, detail="Novo nome inválido.")

    try:
        res = gerenciador_cenas.renomear_cena(nome, novo_nome)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    except FileExistsError as e:
        raise HTTPException(status_code=400, detail=str(e))

    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return res


@app.delete("/api/cenas/{nome}")
async def excluir_cena_endpoint(nome: str, _token: str = Depends(exigir_autenticacao)):
    """Exclui uma cena salva."""
    if not gerenciador_auth.verificar_permissao(_token, "cenas_salvar"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para excluir cenas.",
        )
    sucesso = gerenciador_cenas.excluir_cena(nome)
    if not sucesso:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    _auditar(_token, f'Cena "{nome}" excluída')

    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return {"sucesso": True, "nome": nome}


# ---------------------------------------------------------------------------
# Endpoint de Conexão com a Mesa (Conectar.dc.html)
# ---------------------------------------------------------------------------

_trava_busca_mesa = asyncio.Lock()


@app.post("/api/mesa/procurar")
async def procurar_mesa_endpoint(_token: str = Depends(exigir_admin)):
    """Procura a mesa na rede local (só administrador). Não troca nada: quem escolhe é a pessoa.

    Só abre conexão TCP simples na porta da mesa e pede a página dela por HTTP; nunca abre
    WebSocket (a mesa aceita um controle por vez). A mesa que o painel já usa não é tocada.
    """
    if _trava_busca_mesa.locked():
        raise HTTPException(status_code=409, detail="Já estou procurando. Espere terminar.")
    async with _trava_busca_mesa:
        cfg_mesa = carregar_config().get("mesa", {})
        porta = int(mesa_cliente.porta if mesa_cliente is not None else cfg_mesa.get("porta", descoberta.PORTA_MESA))
        ip_conectado = mesa_cliente.ip if (mesa_cliente is not None and mesa_cliente.conectado) else None
        placas = await asyncio.to_thread(descoberta.ips_locais)
        t0 = time.time()
        achados = await descoberta.procurar(
            placas,
            porta=porta,
            ip_conectado=ip_conectado,
            ip_configurado=cfg_mesa.get("ip"),
            conhecidos=descoberta.ENDERECOS_CONHECIDOS,
        )
        return {
            "achados": [a.para_dict() for a in achados],
            "redes": descoberta.redes_varridas(placas),
            "porta": porta,
            "tempo_s": round(time.time() - t0, 1),
        }


@app.post("/api/mesa/conectar")
async def conectar_mesa_endpoint(cmd: ComandoConectarMesa, _token: str = Depends(exigir_admin)):
    """Testa a conectividade com a mesa e/ou atualiza o IP em config.json."""
    ip = cmd.ip.strip()
    porta = cmd.porta or 8088

    # REVISÃO (Claude): só aceita endereço IPv4 válido e porta de 1 a 65535.
    import ipaddress
    try:
        if not isinstance(ipaddress.ip_address(ip), ipaddress.IPv4Address):
            raise ValueError
    except ValueError:
        raise HTTPException(status_code=400, detail="Endereço inválido. Use um IP como 192.168.1.1.")
    if not (1 <= int(porta) <= 65535):
        raise HTTPException(status_code=400, detail="Porta inválida.")

    respondendo = False
    rtt_ms: Optional[float] = None
    t0 = time.time()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(1.5)
        res = s.connect_ex((ip, porta))
        s.close()
        rtt_ms = round((time.time() - t0) * 1000.0, 1)
        respondendo = (res == 0)
    except Exception:
        respondendo = False

    # Se não for apenas teste, salva em config.json e reconfigura o cliente
    if not cmd.apenas_testar:
        if gerenciador_modo_demo.ativo:
            await gerenciador_modo_demo.desativar(mesa_cliente, manager)

        cfg = carregar_config()
        cfg.setdefault("mesa", {})
        cfg["mesa"]["ip"] = ip
        cfg["mesa"]["porta"] = porta
        salvar_config(cfg)

        if mesa_cliente is not None and (mesa_cliente.ip != ip or mesa_cliente.porta != porta):
            mesa_cliente.ip = ip
            mesa_cliente.porta = porta
            mesa_cliente.forcar_reconectar()
            logger.info(f"Endereço da mesa alterado para ws://{ip}:{porta}/")

    return {
        "sucesso": True,
        "mesa_encontrada": respondendo,
        "ip": ip,
        "porta": porta,
        "porta_aberta": respondendo,
        "tempo_resposta_ms": rtt_ms if respondendo else None,
        "modelo": "Duonn AXIOS 24S",
        # Só se sabe o firmware conectando (pelo handshake): o teste de porta não descobre. None = não identificado.
        "firmware": firmware_atual() if mesa_cliente is not None and mesa_cliente.ip == ip else None,
        "conectado": mesa_cliente.conectado if mesa_cliente else False,
        "modo_demo": gerenciador_modo_demo.ativo,
        "mensagem": f"Mesa encontrada em {ip}:{porta} ({rtt_ms} ms)" if respondendo else f"Não foi possível conectar a {ip}:{porta}",
    }


# ---------------------------------------------------------------------------
# Endpoints do Modo Demonstração (Mesa Virtual Simulada)
# ---------------------------------------------------------------------------

@app.get("/api/mesa/modo-demo")
async def obter_status_modo_demo():
    """Retorna se o modo demonstração está ativo."""
    return {
        "modo_demo": gerenciador_modo_demo.ativo,
        "porta_simulador": gerenciador_modo_demo.porta_simulador if gerenciador_modo_demo.ativo else None,
    }


@app.post("/api/mesa/modo-demo")
async def definir_modo_demo(cmd: ComandoModoDemo, _token: str = Depends(exigir_admin)):
    """Ativa ou desativa o Modo Demonstração com simulador embutido."""
    if cmd.ativo:
        await gerenciador_modo_demo.ativar(mesa_cliente, manager)
    else:
        await gerenciador_modo_demo.desativar(mesa_cliente, manager)
    return {
        "sucesso": True,
        "modo_demo": gerenciador_modo_demo.ativo,
        "mensagem": "Modo Demonstração ativado" if gerenciador_modo_demo.ativo else "Modo Demonstração desativado",
    }


@app.post("/api/mesa/liberar-modelo")
async def liberar_modelo_da_mesa(_token: str = Depends(exigir_admin)):
    """O administrador confirma que o painel pode escrever numa mesa que respondeu como outro modelo (até reiniciar o painel)."""
    if mesa_cliente is None or not mesa_cliente.conectado:
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")
    if getattr(mesa_cliente, "firmware", None) == FIRMWARE_ANTIGO:
        raise HTTPException(status_code=409, detail="Com firmware anterior ao 1.0.3 a escrita não pode ser liberada: atualize a mesa para o 1.0.3.")
    mesa_cliente.liberar_modelo()
    logger.warning("Administrador liberou a escrita numa mesa de modelo %s.", getattr(mesa_cliente, "modelo_da_mesa", None))
    return {"sucesso": True}


# ---------------------------------------------------------------------------
# WebSocket para Celulares e Tablets (Protegido por Token)
# ---------------------------------------------------------------------------

# Mensagens que um aparelho "seguindo" ainda pode mandar (só olham ou dizem onde estão).
# "Parar" a medição também vale: só solta o que este aparelho já tinha pedido.
TIPOS_DE_LEITURA = frozenset({"mixer_ativo", "escutar_medidores", "tela_ativa", "posicao", "espelhar", "rta_mesa_parar", "gr_mesa_parar"})

# Limite de mensagens por conexão do WebSocket (a mesa já limita o que chega nela; isto protege o próprio painel).
# Bem acima do uso real (dez dedos arrastando faders ficam longe disso): só segura quem está inundando o painel.
WS_MENSAGENS_POR_SEGUNDO = 300.0
WS_RAJADA = 1000.0
WS_DESCARTES_ATE_FECHAR = 2000
DURACAO_MAX_RAMPA_MS = 10_000


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """Canal WebSocket bidirecional em tempo real para os navegadores."""
    global nomes_canais

    # REVISÃO (Claude): recusa conexões vindas de OUTRO site (Origin diferente do Host).
    origem = websocket.headers.get("origin")
    host = websocket.headers.get("host")
    if origem and host and origem.split("://", 1)[-1] != host:
        await websocket.close(code=1008, reason="Origem não permitida")
        return

    # Validação do token de sessão (Task 1)
    token = obter_token_websocket(websocket)
    if not token or not gerenciador_auth.validar_token(token):
        await websocket.close(code=1008, reason="Não autorizado")
        return

    sessao_usuario = gerenciador_auth.obter_sessao(token)
    await manager.conectar(websocket, info={
        "usuario": sessao_usuario.nome if sessao_usuario else "Administrador",
        "papel": sessao_usuario.papel if sessao_usuario else "admin",
        "ip": websocket.client.host if websocket.client else "",
    }, token=token)

    # 1. Ao conectar, envia imediatamente o estado inicial completo
    usuario_info = {
        "id": sessao_usuario.usuario_id if sessao_usuario else "admin",
        "nome": sessao_usuario.nome if sessao_usuario else "Administrador",
        "papel": sessao_usuario.papel if sessao_usuario else "admin",
        "permissoes": sessao_usuario.permissoes if sessao_usuario else copy.deepcopy(PERMISSOES_PADRAO["admin"]),
    }

    if mesa_cliente is not None:
        estado_dict = {str(pid): val for pid, val in mesa_cliente.obter_estado_completo().items()}
        await websocket.send_text(json.dumps({
            "tipo": "estado_inicial",
            "conectado": mesa_cliente.conectado,
            "estado_lido": mesa_cliente.estado_lido(),
            "estado": estado_dict,
            "nomes": nomes_canais,
            "cena_ativa": gerenciador_cenas.cena_ativa,
            "cenas": gerenciador_cenas.listar_cenas(),
            "ip_mesa": mesa_cliente.ip,
            "so_leitura": motivo_so_leitura_atual(),
            "firmware": firmware_atual(),
            "modo_demo": gerenciador_modo_demo.ativo,
            "usuario": usuario_info,
            "monitor_pendentes": gerenciador_monitor.pendentes(),
            "conexao_id": manager.info_conexoes.get(websocket, {}).get("id", ""),
        }, ensure_ascii=False))

    # Um aparelho normal manda no máximo algumas dezenas de mensagens por segundo (arrastando um fader).
    # Acima disso as mensagens são descartadas; insistindo, a conexão é fechada.
    limite_ws = LimitadorDeTaxa(por_segundo=WS_MENSAGENS_POR_SEGUNDO, rajada=WS_RAJADA)
    descartadas = 0

    try:
        while True:
            texto = await websocket.receive_text()
            if len(texto) > MAX_MENSAGEM_WS:
                await websocket.close(code=1009, reason="Mensagem grande demais")
                raise WebSocketDisconnect(code=1009)
            if not limite_ws.permitir():
                descartadas += 1
                if descartadas > WS_DESCARTES_ATE_FECHAR:
                    logger.warning("Conexão de %s fechada: mensagens demais por segundo.", websocket.client.host if websocket.client else "?")
                    await websocket.close(code=1008, reason="Mensagens demais")
                    raise WebSocketDisconnect(code=1008)
                continue
            # Sessão que venceu ou foi encerrada (senha trocada, usuário desativado) não continua pelo WebSocket.
            if not gerenciador_auth.validar_token(token):
                await websocket.close(code=1008, reason="Sessão encerrada")
                raise WebSocketDisconnect(code=1008)
            try:
                msg = json.loads(texto)
            except Exception:
                continue
            if not isinstance(msg, dict):
                continue

            tipo_msg = msg.get("tipo")

            # Quem está só seguindo outro operador não escreve: tudo que não for olhar é recusado aqui no servidor.
            if websocket in manager.espelhos and tipo_msg not in TIPOS_DE_LEITURA:
                await websocket.send_text(json.dumps({
                    "tipo": "erro_permissao",
                    "mensagem": "Você está seguindo outro aparelho: só dá para olhar. Pare de seguir para mexer.",
                }, ensure_ascii=False))
                continue

            # Permissão dos comandos que não são "definir" (conferida aqui, antes de qualquer ramo) e registro de quem fez.
            negado = _ws_negado(token, tipo_msg, msg)
            if negado:
                await websocket.send_text(json.dumps({"tipo": "erro_permissao", "mensagem": negado}, ensure_ascii=False))
                continue
            descricao_ws = _ws_descricao(tipo_msg, msg)
            if descricao_ws and mesa_cliente is not None:
                _auditar(token, descricao_ws)

            # Ação: tela/view ativa para controle de medidores
            if tipo_msg in ("mixer_ativo", "escutar_medidores"):
                ativo = bool(msg.get("ativo", True))
                manager.definir_ouvinte_mixer(websocket, ativo)
            elif tipo_msg == "posicao":
                # O aparelho diz em que tela e canal está; quem o segue recebe e navega junto.
                info = manager.info_conexoes.get(websocket)
                if info is not None:
                    info["tela"] = str(msg.get("tela", ""))[:30].lower()
                    try:
                        canal = int(msg.get("canal", 1))
                    except (TypeError, ValueError):
                        canal = 1
                    info["canal"] = canal if 1 <= canal <= TOTAL_CANAIS else 1
                    await manager.broadcast({
                        "tipo": "posicao_operador", "id": info["id"], "usuario": info.get("usuario", ""),
                        "tela": info["tela"], "canal": info["canal"],
                    })
            elif tipo_msg == "espelhar":
                if bool(msg.get("ativo", False)):
                    alvo = manager.conexao_por_id(str(msg.get("id", "")))
                    if alvo is None or alvo is websocket:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": "Esse aparelho não está mais conectado."}, ensure_ascii=False))
                    else:
                        manager.espelhos.add(websocket)
                        # Quem passa a só olhar deixa de medir (medir grava o canal selecionado na mesa).
                        manager.ouvintes_rta.discard(websocket)
                        manager.ouvintes_gr.discard(websocket)
                        await _parar_medicoes_se_ninguem_ouve()
                        alvo_info = manager.info_conexoes[alvo]
                        await websocket.send_text(json.dumps({
                            "tipo": "posicao_operador", "id": alvo_info["id"], "usuario": alvo_info.get("usuario", ""),
                            "tela": alvo_info.get("tela", ""), "canal": alvo_info.get("canal", 1),
                        }, ensure_ascii=False))
                else:
                    manager.espelhos.discard(websocket)
            elif tipo_msg in ("rta_mesa", "gr_mesa"):
                # RTA e redução do gate/compressor (firmware 1.0.3): liga e renova o pedido (o front repete a cada ~2 s;
                # sem renovar, desliga sozinho).
                await _medir_na_mesa(websocket, tipo_msg, _inteiro(msg.get("canal")))
            elif tipo_msg in ("rta_mesa_parar", "gr_mesa_parar"):
                (manager.ouvintes_rta if tipo_msg == "rta_mesa_parar" else manager.ouvintes_gr).discard(websocket)
                await _parar_medicoes_se_ninguem_ouve()
            elif tipo_msg == "tela_ativa":
                tela = str(msg.get("tela", "")).lower()
                manager.definir_ouvinte_mixer(websocket, tela == "mixer")
                if websocket in manager.info_conexoes:
                    manager.info_conexoes[websocket]["tela"] = tela[:30]

            # Ação: definir parâmetro
            elif tipo_msg == "definir":
                pid = msg.get("id")
                valor = msg.get("valor")
                if pid is not None and valor is not None and mesa_cliente is not None:
                    try:
                        pid, valor = int(pid), int(valor)
                    except (TypeError, ValueError, OverflowError):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro", "mensagem": "Parâmetro ou valor inválido.",
                        }, ensure_ascii=False))
                        continue
                    if not validar_permissao_parametro(token, pid):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro_permissao",
                            "mensagem": "Você não tem permissão para alterar este controle.",
                        }, ensure_ascii=False))
                        continue
                    try:
                        validar_parametro(pid, valor)
                        valor = limitar_pelo_perfil(token, pid, valor)
                        pre_raw = msg.get("pre")
                        pre = int(pre_raw) if pre_raw is not None else None
                        await mesa_cliente.definir(pid, valor, pre=pre)
                        _auditar_parametro(token, pid, valor)
                    except ValueError as e:
                        logger.warning(f"Comando rejeitado por segurança: {e}")
                    except MesaDesconectadaError as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: definir fader com rampa suave
            elif tipo_msg == "definir_suave":
                pid = msg.get("id")
                valor = msg.get("valor")
                duracao = msg.get("duracao_ms", 500)
                if pid is not None and valor is not None and mesa_cliente is not None:
                    try:
                        pid, valor = int(pid), int(valor)
                    except (TypeError, ValueError, OverflowError):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro", "mensagem": "Parâmetro ou valor inválido.",
                        }, ensure_ascii=False))
                        continue
                    if not validar_permissao_parametro(token, pid):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro_permissao",
                            "mensagem": "Você não tem permissão para alterar este controle.",
                        }, ensure_ascii=False))
                        continue
                    try:
                        # A duração vem do aparelho: tem de ser número e não passa de 10 s (senão a conexão ficaria presa na rampa).
                        duracao = max(0, min(DURACAO_MAX_RAMPA_MS, int(duracao)))
                    except (TypeError, ValueError, OverflowError):
                        duracao = 500
                    try:
                        validar_parametro(pid, valor)
                        valor = limitar_pelo_perfil(token, pid, valor)
                        await mesa_cliente.definir_suave(pid, valor, duracao_ms=duracao)
                        _auditar_parametro(token, pid, valor)
                    except ValueError as e:
                        logger.warning(f"Comando suave rejeitado por segurança: {e}")
                    except MesaDesconectadaError as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: renomear canal
            elif tipo_msg == "renomear_canal":
                try:
                    canal = int(msg.get("canal"))
                except (TypeError, ValueError, OverflowError):
                    canal = 0
                nome = str(msg.get("nome") or "").strip()[:30]
                if 1 <= canal <= TOTAL_CANAIS:
                    if not gerenciador_auth.verificar_permissao(token, "admin"):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro_permissao",
                            "mensagem": "Apenas administradores podem renomear canais.",
                        }, ensure_ascii=False))
                        continue
                    nomes_canais[str(canal)] = nome or f"Canal {canal}"
                    salvar_nomes_canais(nomes_canais)
                    await manager.broadcast({
                        "tipo": "canal_renomeado",
                        "canal": int(canal),
                        "nome": nomes_canais[str(canal)],
                    })

            # Ação: silenciar tudo (botão de emergência - só exige conexão)
            elif tipo_msg == "silenciar_tudo" and mesa_cliente is not None:
                if not gerenciador_auth.verificar_permissao(token, "mute_groups"):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro_permissao",
                        "mensagem": "Você não tem permissão para acionar silenciar tudo.",
                    }, ensure_ascii=False))
                    continue
                try:
                    await mesa_cliente.silenciar_tudo()
                except MesaDesconectadaError as e:
                    await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: desmutar tudo
            elif tipo_msg == "desmutar_tudo" and mesa_cliente is not None:
                if not gerenciador_auth.verificar_permissao(token, "mute_groups"):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro_permissao",
                        "mensagem": "Você não tem permissão para desmutar tudo.",
                    }, ensure_ascii=False))
                    continue
                try:
                    await mesa_cliente.desmutar_tudo()
                except MesaDesconectadaError as e:
                    await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: sequencia 48V
            elif tipo_msg == "48v" and mesa_cliente is not None:
                canal = msg.get("canal")
                ligar = bool(msg.get("ligar", False))
                confirmacao = bool(msg.get("confirmacao", False))
                if canal and 1 <= int(canal) <= TOTAL_CANAIS:
                    if not (gerenciador_auth.verificar_permissao(token, "canal", int(canal)) and gerenciador_auth.verificar_permissao(token, "preamp", int(canal))):
                        await websocket.send_text(json.dumps({
                            "tipo": "erro_permissao",
                            "mensagem": "Você não tem permissão para alterar o Phantom Power 48V deste canal.",
                        }, ensure_ascii=False))
                        continue
                    try:
                        await mesa_cliente.alternar_48v(int(canal), ligar, confirmacao)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: zerar ganhos do EQ Master
            elif tipo_msg == "eq_zerar_ganhos" and mesa_cliente is not None:
                if not (gerenciador_auth.verificar_permissao(token, "equalizador") and gerenciador_auth.verificar_permissao(token, "master")):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro_permissao",
                        "mensagem": "Você não tem permissão para alterar o Equalizador Master.",
                    }, ensure_ascii=False))
                    continue
                try:
                    await mesa_cliente.zerar_ganhos_eq_master()
                except MesaDesconectadaError as e:
                    await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: zerar ganhos do EQ do Canal
            elif tipo_msg == "eq_canal_zerar_ganhos" and mesa_cliente is not None:
                canal = msg.get("canal")
                if canal and 1 <= int(canal) <= TOTAL_CANAIS:
                    try:
                        await mesa_cliente.zerar_ganhos_eq_canal(int(canal))
                    except MesaDesconectadaError as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: alternar canal no DCA
            elif tipo_msg == "dca_alternar_canal" and mesa_cliente is not None:
                dca = msg.get("dca")
                canal = msg.get("canal")
                incluir = msg.get("incluir")
                if dca and canal and (1 <= int(dca) <= NUM_DCAS) and (1 <= int(canal) <= TOTAL_CANAIS):
                    try:
                        await mesa_cliente.alternar_canal_dca(int(dca), int(canal), incluir)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: limpar canais do DCA
            elif tipo_msg == "dca_limpar" and mesa_cliente is not None:
                dca = msg.get("dca")
                if dca and (1 <= int(dca) <= NUM_DCAS):
                    try:
                        await mesa_cliente.limpar_canais_dca(int(dca))
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: liga/desliga do DCA
            elif tipo_msg == "dca_liga" and mesa_cliente is not None:
                dca = msg.get("dca")
                ligado = bool(msg.get("ligado", True))
                if dca and (1 <= int(dca) <= NUM_DCAS):
                    try:
                        await mesa_cliente.definir_liga_dca(int(dca), ligado)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: alternar canal no Grupo de Mute
            elif tipo_msg == "mute_group_alternar_canal" and mesa_cliente is not None:
                grupo = msg.get("grupo")
                canal = msg.get("canal")
                incluir = msg.get("incluir")
                if grupo and canal and (1 <= int(grupo) <= NUM_MUTE_GROUPS) and (1 <= int(canal) <= TOTAL_CANAIS):
                    try:
                        await mesa_cliente.alternar_canal_mute_group(int(grupo), int(canal), incluir)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: ativar/desativar Grupo de Mute
            elif tipo_msg == "mute_group_ativar" and mesa_cliente is not None:
                grupo = msg.get("grupo")
                ativo = bool(msg.get("ativo", True))
                if grupo and (1 <= int(grupo) <= NUM_MUTE_GROUPS):
                    try:
                        await mesa_cliente.definir_ativar_mute_group(int(grupo), ativo)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: limpar canais do Grupo de Mute
            elif tipo_msg == "mute_group_limpar" and mesa_cliente is not None:
                grupo = msg.get("grupo")
                if grupo and (1 <= int(grupo) <= NUM_MUTE_GROUPS):
                    try:
                        await mesa_cliente.limpar_canais_mute_group(int(grupo))
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: carregar cena via WebSocket (exige conectado E estado_lido)
            elif tipo_msg == "carregar_cena" and mesa_cliente is not None:
                nome_cena = str(msg.get("nome") or "").strip()[:MAX_NOME_CENA]
                if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro",
                        "mensagem": "Não é possível carregar cena: mesa desconectada.",
                    }, ensure_ascii=False))
                    continue
                if not mesa_cliente.estado_lido():
                    await websocket.send_text(json.dumps({
                        "tipo": "erro",
                        "mensagem": "Não é possível carregar cena: leitura da mesa ainda incompleta.",
                    }, ensure_ascii=False))
                    continue

                if not gerenciador_auth.verificar_permissao(token, "cenas_carregar"):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro_permissao",
                        "mensagem": "Você não tem permissão para carregar cenas.",
                    }, ensure_ascii=False))
                    continue

                if nome_cena:
                    try:
                        try:
                            ligar_48v = gerenciador_cenas.canais_48v_a_ligar(nome_cena, mesa_cliente)
                        except FileNotFoundError:
                            ligar_48v = []
                        sem_preamp = [c for c in ligar_48v if not gerenciador_auth.verificar_permissao(token, "preamp", c)]
                        if sem_preamp:
                            await websocket.send_text(json.dumps({
                                "tipo": "erro_permissao",
                                "mensagem": f"Esta cena liga o 48 V nos canais {', '.join(map(str, sem_preamp))} e você não tem permissão neles. Nada foi aplicado.",
                            }, ensure_ascii=False))
                            continue
                        res = await gerenciador_cenas.carregar_cena(
                            nome_cena, mesa_cliente, confirmar_48v=bool(msg.get("confirmar_48v", False))
                        )
                        if res.get("nomes_canais"):
                            nomes_canais.update(res["nomes_canais"])
                            salvar_nomes_canais(nomes_canais)
                        await manager.broadcast({
                            "tipo": "cena_carregada",
                            "nome": nome_cena,
                            "cena_ativa": gerenciador_cenas.cena_ativa,
                            "cenas": gerenciador_cenas.listar_cenas(),
                            "nomes": nomes_canais,
                            "canais_preservados": res.get("canais_preservados", []),
                        })
                    except Cena48vConfirmacaoError as e:
                        await websocket.send_text(json.dumps({
                            "tipo": "cena_48v_confirmar",
                            "nome": nome_cena,
                            "canais_48v_ligar": e.canais,
                            "mensagem": f"Esta cena liga o 48 V nos canais {', '.join(map(str, e.canais))}. Confirme que são microfones condensador.",
                        }, ensure_ascii=False))
                    except Exception as e:
                        logger.error(f"Erro ao carregar cena via WS: {e}")
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": _mensagem_segura(e, "Não foi possível carregar a cena.")}, ensure_ascii=False))

            # Ação: salvar cena via WebSocket (exige conectado E estado_lido)
            elif tipo_msg == "salvar_cena" and mesa_cliente is not None:
                nome_cena = str(msg.get("nome") or "").strip()[:MAX_NOME_CENA]
                if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro",
                        "mensagem": "Não é possível salvar cena: mesa desconectada.",
                    }, ensure_ascii=False))
                    continue
                if not mesa_cliente.estado_lido():
                    await websocket.send_text(json.dumps({
                        "tipo": "erro",
                        "mensagem": "Não é possível salvar cena: leitura da mesa ainda incompleta.",
                    }, ensure_ascii=False))
                    continue

                if nome_cena:
                    valores = mesa_cliente.obter_estado_completo()
                    gerenciador_cenas.salvar_cena(nome_cena, valores, nomes_canais)
                    await manager.broadcast({
                        "tipo": "cenas_atualizadas",
                        "cena_ativa": gerenciador_cenas.cena_ativa,
                        "cenas": gerenciador_cenas.listar_cenas(),
                    })

            # Ação: ativar/desativar modo demonstração
            elif tipo_msg == "modo_demo":
                ativo_solicitado = bool(msg.get("ativo", True))
                if ativo_solicitado:
                    await gerenciador_modo_demo.ativar(mesa_cliente, manager)
                else:
                    await gerenciador_modo_demo.desativar(mesa_cliente, manager)

            # Ação: comando de transporte de mídia (tipo 0xF2)
            elif tipo_msg == "comando_media" and mesa_cliente is not None:
                cmd = msg.get("comando")
                if cmd and not gerenciador_auth.verificar_permissao(token, "master"):
                    await websocket.send_text(json.dumps({
                        "tipo": "erro_permissao",
                        "mensagem": "Você não tem permissão para controlar a mídia.",
                    }, ensure_ascii=False))
                    continue
                if cmd and not _limite_media_ok():
                    continue
                if cmd:
                    try:
                        await mesa_cliente.enviar_comando_media(str(cmd))
                        await manager.broadcast({
                            "tipo": "comando_media_executado",
                            "comando": str(cmd),
                        })
                    except Exception as e:
                        logger.warning(f"Erro ao executar comando de mídia: {e}")
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": _mensagem_segura(e, "Não foi possível enviar o comando de mídia.")}, ensure_ascii=False))

    except WebSocketDisconnect:
        saiu = manager.info_conexoes.get(websocket, {}).get("id")
        await manager.desconectar(websocket)
        await _parar_medicoes_se_ninguem_ouve()
        if saiu:
            await manager.broadcast({"tipo": "operador_saiu", "id": saiu})
    except Exception as e:
        logger.error(f"Erro na conexão WebSocket: {e}")
        saiu = manager.info_conexoes.get(websocket, {}).get("id")
        await manager.desconectar(websocket)
        await _parar_medicoes_se_ninguem_ouve()
        if saiu:
            await manager.broadcast({"tipo": "operador_saiu", "id": saiu})


async def _medir_na_mesa(websocket: WebSocket, tipo: str, canal: int) -> None:
    """Liga (ou renova) o RTA ou o medidor de redução para este aparelho.

    A mesa mede um canal por vez: se outro aparelho já mede outro canal, este recebe `ocupado` e nada é gravado.
    """
    rta = tipo == "rta_mesa"
    metodo = "rta_pedir" if rta else "gr_pedir"
    nome = "O RTA da mesa" if rta else "O medidor de redução"
    ouvintes = manager.ouvintes_rta if rta else manager.ouvintes_gr
    vazio = {"bandas": None} if rta else {"gate": None, "comp": None}

    async def responder(dados: dict) -> None:
        await websocket.send_text(json.dumps(dados, ensure_ascii=False))

    if mesa_cliente is None or not hasattr(mesa_cliente, metodo):
        await responder({"tipo": "erro", "mensagem": f"{nome} não está disponível neste modo."})
        return
    if not 1 <= canal <= 25:
        await responder({"tipo": "erro", "mensagem": "Canal inválido para medir."})
        return
    ocupado = getattr(mesa_cliente, "canal_em_medicao", None)
    try:
        if ocupado is not None and ocupado != canal and manager.outro_mede(websocket, ocupado):
            raise CanalEmMedicaoError(ocupado)
        await getattr(mesa_cliente, metodo)(canal)
        ouvintes.add(websocket)
        manager.canal_medido[websocket] = canal
    except CanalEmMedicaoError as e:
        ouvintes.discard(websocket)
        await responder({"tipo": tipo, "canal": None, **vazio, "ocupado": e.canal})
    except Exception as e:
        if not isinstance(e, (MesaDesconectadaError, ValueError)):
            logger.error(f"Erro ao medir na mesa ({metodo}): {e}")
        await responder({"tipo": "erro", "mensagem": _mensagem_segura(e, f"{nome} não respondeu. Tente de novo.")})


async def _parar_medicoes_se_ninguem_ouve() -> None:
    """Se o último aparelho que olhava o RTA (ou a redução) saiu, para e devolve o canal selecionado."""
    if mesa_cliente is None:
        return
    for ouvintes, metodo in ((manager.ouvintes_rta, "rta_parar"), (manager.ouvintes_gr, "gr_parar")):
        if not ouvintes and hasattr(mesa_cliente, metodo):
            try:
                await getattr(mesa_cliente, metodo)()
            except Exception as e:
                logger.error(f"Erro ao parar a medição da mesa ({metodo}): {e}")


# ---------------------------------------------------------------------------
# Medição acústica (Fase 1): RTA, resposta por sweep e RT60
# ---------------------------------------------------------------------------
# Só administrador. Nada aqui manda comando para a mesa: o teste toca um sinal pela
# saída de áudio escolhida (ex.: USB da mesa) e grava pelo microfone.

class ComandoRTA(BaseModel):
    dispositivo: Optional[int] = None
    simulado: bool = False


class ComandoSweep(BaseModel):
    entrada: Optional[int] = None
    saida: Optional[int] = None
    nivel_db: float = medicao.NIVEL_PADRAO_DB
    simulado: bool = False
    confirmar_volume: bool = False


def _erro_medicao(e: medicao.ErroMedicao) -> HTTPException:
    return HTTPException(status_code=400, detail=str(e))


@app.get("/api/medicao/dispositivos")
async def medicao_dispositivos(_token: str = Depends(exigir_admin)):
    return await asyncio.to_thread(medicao.listar_dispositivos)


@app.post("/api/medicao/rta/iniciar")
async def medicao_rta_iniciar(cmd: ComandoRTA, _token: str = Depends(exigir_admin)):
    try:
        await asyncio.to_thread(medicao.rta.iniciar, cmd.dispositivo, cmd.simulado)
    except medicao.ErroMedicao as e:
        raise _erro_medicao(e)
    return {"ok": True, "simulado": cmd.simulado}


@app.get("/api/medicao/rta")
async def medicao_rta_ler(_token: str = Depends(exigir_admin)):
    try:
        return await asyncio.to_thread(medicao.rta.ler)
    except medicao.ErroMedicao as e:
        raise _erro_medicao(e)


@app.post("/api/medicao/rta/parar")
async def medicao_rta_parar(_token: str = Depends(exigir_admin)):
    await asyncio.to_thread(medicao.rta.parar)
    return {"ok": True}


@app.post("/api/medicao/sweep")
async def medicao_sweep(cmd: ComandoSweep, _token: str = Depends(exigir_admin)):
    """Toca o sinal de teste (sweep) e mede a sala. Em modo real exige confirmação de volume."""
    if not cmd.simulado and not cmd.confirmar_volume:
        raise HTTPException(
            status_code=400,
            detail="Confirme o aviso de volume antes de tocar o teste: o sinal vai sair pelas caixas.",
        )
    try:
        return await asyncio.to_thread(
            medicao.medir_sweep, cmd.entrada, cmd.saida, cmd.nivel_db, cmd.simulado
        )
    except medicao.ErroMedicao as e:
        raise _erro_medicao(e)


class ComandoAlinhamento(BaseModel):
    chegada_a_ms: float
    chegada_b_ms: float
    nome_a: str = "Caixa A"
    nome_b: str = "Caixa B"


@app.post("/api/medicao/alinhamento")
async def medicao_alinhamento(cmd: ComandoAlinhamento, _token: str = Depends(exigir_admin)):
    """Compara o tempo de chegada de duas caixas medidas (campo chegada_ms do sweep) e sugere o atraso."""
    try:
        return medicao.comparar_chegadas(cmd.chegada_a_ms, cmd.chegada_b_ms, cmd.nome_a[:40], cmd.nome_b[:40])
    except medicao.ErroMedicao as e:
        raise _erro_medicao(e)


# ---------------------------------------------------------------------------
# Servimento dos Arquivos Estáticos da Interface Web e Ajuda
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Cache do navegador
# ---------------------------------------------------------------------------
# Sem isto o navegador "adivinha" a validade das páginas e pode mostrar uma versão velha
# do painel por minutos depois de uma atualização. As páginas e os arquivos sem hash no nome
# revalidam sempre (com ETag a resposta é um 304 rápido); os arquivos do build novo têm hash
# no nome (/novo/assets/index-abc123.js), então podem ficar guardados para sempre.

CACHE_REVALIDAR = "no-cache"
CACHE_PARA_SEMPRE = "public, max-age=31536000, immutable"


@app.middleware("http")
async def cabecalhos_de_cache(request: Request, call_next):
    resposta = await call_next(request)
    caminho = request.url.path
    if caminho.startswith("/api/") or "cache-control" in resposta.headers:
        return resposta
    if caminho.startswith("/novo/assets/") and resposta.status_code == 200:
        resposta.headers["Cache-Control"] = CACHE_PARA_SEMPRE
    else:
        resposta.headers["Cache-Control"] = CACHE_REVALIDAR
    return resposta


# ---------------------------------------------------------------------------
# Endereço principal e atalhos antigos
# ---------------------------------------------------------------------------
# O painel mora em /novo/. O front antigo (index.html, app.js e estilo.css na raiz) foi removido
# na versão 1.13.0; o endereço principal e os atalhos das abas levam para /novo/. A chave "front"
# do config.json não é mais lida (instalações antigas podem tê-la: é ignorada).

TELA_DO_ATALHO = {
    "player": "media",
    "media": "media",
    "midia": "media",
    "mixer": "mixer",
    "sistema": "sistema",
    "cenas": "cenas",
    "retornos": "retornos",
    "grupos": "grupos",
}


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
async def rota_raiz():
    """Endereço principal: leva ao painel."""
    return RedirectResponse("/novo/", status_code=307)


@app.get("/player", include_in_schema=False)
@app.get("/media", include_in_schema=False)
@app.get("/midia", include_in_schema=False)
@app.get("/mixer", include_in_schema=False)
@app.get("/sistema", include_in_schema=False)
@app.get("/cenas", include_in_schema=False)
@app.get("/retornos", include_in_schema=False)
@app.get("/grupos", include_in_schema=False)
async def rota_atalho(request: Request):
    """Atalhos antigos por URL: abrem a tela equivalente do painel."""
    tela = TELA_DO_ATALHO.get(request.url.path.strip("/"), "mixer")
    return RedirectResponse(f"/novo/#/{tela}", status_code=307)


# Ajuda é pública e montada explicitamente
if DIR_AJUDA.exists():
    app.mount("/ajuda", StaticFiles(directory=str(DIR_AJUDA), html=True), name="ajuda")

# Interface Web principal (login e painel SPA)
if DIR_WEB.exists():
    app.mount("/", StaticFiles(directory=str(DIR_WEB), html=True), name="web")
