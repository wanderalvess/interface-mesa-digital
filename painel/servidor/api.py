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
import json
import logging
import os
import socket
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from fastapi import Depends, FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect, status
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from painel.servidor.auth import (
    DURACAO_SESSAO_SEGUNDOS,
    GerenciadorAutenticacao,
    obter_ip_cliente,
    obter_token_requisicao,
    obter_token_websocket,
)
from painel.servidor.cenas import GerenciadorCenas
from painel.servidor.mesa import ClienteMesa, MesaDesconectadaError
from painel.servidor.simulador import SimuladorMesa
from painel.servidor.protocolo import (
    ID_MASTER_FADER_L,
    ID_MASTER_FADER_R,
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
DIR_PAINEL = Path(__file__).resolve().parent.parent
ARQ_CONFIG = DIR_PAINEL / "config.json"
ARQ_CANAIS = DIR_PAINEL / "canais.json"
DIR_WEB = DIR_PAINEL / "web"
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


class GerenciadorWebSockets:
    """Gerencia conexões WebSocket ativas com os navegadores (celulares/tablets)."""

    def __init__(self):
        self.conexoes: Set[WebSocket] = set()
        self.ouvintes_mixer: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def conectar(self, websocket: WebSocket, no_mixer: bool = True) -> None:
        await websocket.accept()
        async with self._lock:
            self.conexoes.add(websocket)
            if no_mixer:
                self.ouvintes_mixer.add(websocket)

    async def desconectar(self, websocket: WebSocket) -> None:
        async with self._lock:
            self.conexoes.discard(websocket)
            self.ouvintes_mixer.discard(websocket)

    def definir_ouvinte_mixer(self, websocket: WebSocket, ativo: bool) -> None:
        """Marca se o navegador está atualmente com a tela Mixer aberta."""
        if ativo:
            self.ouvintes_mixer.add(websocket)
        else:
            self.ouvintes_mixer.discard(websocket)

    async def broadcast(self, mensagem: dict) -> None:
        """Envia mensagem JSON para todos os clientes conectados."""
        if not self.conexoes:
            return
        dados_json = json.dumps(mensagem, ensure_ascii=False)
        desconectados = []
        async with self._lock:
            for ws in list(self.conexoes):
                try:
                    await ws.send_text(dados_json)
                except Exception:
                    desconectados.append(ws)
            for ws in desconectados:
                self.conexoes.discard(ws)
                self.ouvintes_mixer.discard(ws)

    async def broadcast_medidores(self, mensagem: dict) -> None:
        """Envia mensagem de medidores apenas para quem estiver com a tela Mixer aberta."""
        if not self.ouvintes_mixer:
            return
        dados_json = json.dumps(mensagem, ensure_ascii=False)
        desconectados = []
        async with self._lock:
            for ws in list(self.ouvintes_mixer):
                try:
                    await ws.send_text(dados_json)
                except Exception:
                    desconectados.append(ws)
            for ws in desconectados:
                self.ouvintes_mixer.discard(ws)
                self.conexoes.discard(ws)


# Modelos Pydantic para endpoints REST
class ComandoLogin(BaseModel):
    pin: str


class ComandoDefinir(BaseModel):
    id: int
    valor: int


class ComandoRenomearCanal(BaseModel):
    canal: int
    nome: str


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
    nome: str


class ComandoRenomearCena(BaseModel):
    novo_nome: str


class ComandoConectarMesa(BaseModel):
    ip: str
    porta: Optional[int] = 8088
    apenas_testar: Optional[bool] = False


class ComandoModoDemo(BaseModel):
    ativo: bool


class GerenciadorModoDemo:
    """Gerencia a ativação do Modo Demonstração com simulador embutido."""

    def __init__(self, porta_simulador: int = 8089):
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
                self.simulador = SimuladorMesa(
                    host="127.0.0.1",
                    porta=self.porta_simulador,
                    timeout_batimento=None,
                    verbose=False,
                )
                self._preparar_estado_demo()
                await self.simulador.iniciar()

            self.ativo = True

            if self.tarefa_animacao is None or self.tarefa_animacao.done():
                self.tarefa_animacao = asyncio.create_task(self._loop_animacao_medidores())

            if mesa_cli is not None:
                mesa_cli.ip = "127.0.0.1"
                mesa_cli.porta = self.porta_simulador
                mesa_cli.forcar_reconectar()

            await ws_manager.broadcast({"tipo": "modo_demo", "ativo": True})
            return True

    def _preparar_estado_demo(self) -> None:
        if not self.simulador:
            return
        for ch in range(1, 25):
            fid = obter_id(ch, "fader")
            if fid:
                self.simulador.estado[fid] = 800 if ch <= 6 else 0
        self.simulador.estado[ID_MASTER_FADER_L] = 850
        self.simulador.estado[ID_MASTER_FADER_R] = 850

    async def _loop_animacao_medidores(self) -> None:
        import math
        t = 0.0
        try:
            while self.ativo and self.simulador:
                await asyncio.sleep(0.1)
                t += 0.1
                v1 = int(70 + 40 * math.sin(t * 2.5) + 20 * math.sin(t * 5.1))
                v2 = int(90 + 35 * math.sin(t * 3.7 + 1.0))
                v3 = int(60 + 30 * math.sin(t * 1.2))
                v4 = int(110 + 50 * abs(math.sin(t * 4.0)))
                vm = min(230, max(40, int((v1 + v2 + v3 + v4) / 3.0)))

                self.simulador.definir_nivel_canal(1, max(0, min(240, v1)))
                self.simulador.definir_nivel_canal(2, max(0, min(240, v2)))
                self.simulador.definir_nivel_canal(3, max(0, min(240, v3)))
                self.simulador.definir_nivel_canal(4, max(0, min(240, v4)))
                self.simulador.definir_nivel_digi(vm, vm)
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
gerenciador_auth = GerenciadorAutenticacao(arq_config=ARQ_CONFIG)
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


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Ciclo de vida da aplicação FastAPI: inicia cliente da mesa e encerra limpo."""
    global mesa_cliente, nomes_canais
    config = carregar_config()
    nomes_canais = carregar_nomes_canais()

    # Garante inicialização do PIN
    gerenciador_auth.arq_config = ARQ_CONFIG
    _ = gerenciador_auth.obter_pin()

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
            }),
            loop,
        )

    mesa_cliente.registrar_callback_mudanca(ao_mudar_parametro)
    mesa_cliente.registrar_callback_conexao(ao_mudar_conexao)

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
)

# REVISÃO (Claude): SEM CORS. A interface é servida por este mesmo servidor (mesma origem),
# então não é preciso liberar outros sites. A versão anterior liberava qualquer origem COM
# cookies: uma página maliciosa aberta no celular do operador poderia mandar comandos à mesa.


# ---------------------------------------------------------------------------
# Endpoints Públicos (Autenticação e Diagnóstico)
# ---------------------------------------------------------------------------

@app.post("/api/login")
async def login_endpoint(cmd: ComandoLogin, request: Request, response: Response):
    """Autentica com o PIN de 6 dígitos e devolve token de sessão de 12 horas."""
    ip = obter_ip_cliente(request)
    token = gerenciador_auth.autenticar_pin(cmd.pin, ip)
    response.set_cookie(
        key="session_token",
        value=token,
        max_age=DURACAO_SESSAO_SEGUNDOS,
        httponly=True,
        samesite="strict",
        path="/",
    )
    return {
        "sucesso": True,
        "token": token,
        "expira_em_segundos": DURACAO_SESSAO_SEGUNDOS,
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
    """Verifica se a requisição atual possui token de sessão válido."""
    token = obter_token_requisicao(request)
    autenticado = bool(token and gerenciador_auth.validar_token(token))
    return {"autenticado": autenticado}


@app.get("/api/info")
async def obter_info(request: Request):
    """Endpoint público para diagnóstico (Ajuda). O IP da mesa só aparece para quem tem sessão."""
    atraso = getattr(mesa_cliente, "atraso_ultima_leitura_ms", None) if mesa_cliente else None
    token = obter_token_requisicao(request)
    logado = bool(token and gerenciador_auth.validar_token(token))
    info = {
        "versao_painel": "1.0.0",
        "conectado": mesa_cliente.conectado if mesa_cliente else False,
        "estado_lido": mesa_cliente.estado_lido() if mesa_cliente else False,
        "atraso_leitura_ms": atraso,
    }
    if logado and mesa_cliente:
        info["ip_mesa"] = mesa_cliente.ip
        info["porta_mesa"] = mesa_cliente.porta
    return info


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


@app.get("/api/canais")
async def obter_canais(_token: str = Depends(exigir_autenticacao)):
    """Retorna o dicionário de nomes de canais."""
    return nomes_canais


@app.post("/api/canal/nome")
async def renomear_canal(cmd: ComandoRenomearCanal, _token: str = Depends(exigir_autenticacao)):
    """Atualiza o nome de um canal e notifica todos os clientes conectados."""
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


@app.post("/api/canal/48v")
async def controlar_48v(cmd: Comando48V, _token: str = Depends(exigir_autenticacao)):
    """Executa a sequência segura de acionamento ou desligamento do 48V no canal."""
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

    return {"sucesso": True, "canal": cmd.canal, "ligar": cmd.ligar}


@app.get("/api/eq/master")
async def obter_eq_master_api(_token: str = Depends(exigir_autenticacao)):
    """Retorna os dados atuais do Equalizador da Saída Master (L & R)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    return mesa_cliente.obter_eq_master()


@app.post("/api/eq/master/zerar-ganhos")
async def zerar_ganhos_eq_master_api(_token: str = Depends(exigir_autenticacao)):
    """Restaura o ganho das 7 bandas do Equalizador Master para 0.0 dB (500)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")
    if not (mesa_cliente.conectado or mesa_cliente.permitir_estado_local):
        raise HTTPException(status_code=503, detail="A mesa está desconectada.")

    try:
        await mesa_cliente.zerar_ganhos_eq_master()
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
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/dca/{k}/limpar")
async def limpar_canais_dca_api(k: int, _token: str = Depends(exigir_autenticacao)):
    """Desmarca todos os canais associados ao Grupo DCA k."""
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
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/mute-group/{k}/limpar")
async def limpar_canais_mute_group_api(k: int, _token: str = Depends(exigir_autenticacao)):
    """Desmarca todos os canais associados ao Grupo de Mute k."""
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
    """Define o valor de um parâmetro respeitando lista permitida e taxas."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        validar_parametro(cmd.id, cmd.valor)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    try:
        await mesa_cliente.definir(cmd.id, cmd.valor)
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "id": cmd.id, "valor": cmd.valor}


@app.post("/api/silenciar-tudo")
async def silenciar_tudo(_token: str = Depends(exigir_autenticacao)):
    """Aciona mute em todos os 24 canais e no Master L/R (botão de emergência)."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        await mesa_cliente.silenciar_tudo()
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "mensagem": "Silenciar tudo acionado"}


@app.post("/api/desmutar-tudo")
async def desmutar_tudo(_token: str = Depends(exigir_autenticacao)):
    """Desativa mute em todos os 24 canais e no Master L/R."""
    if mesa_cliente is None:
        raise HTTPException(status_code=503, detail="Serviço da mesa não iniciado.")

    try:
        await mesa_cliente.desmutar_tudo()
    except MesaDesconectadaError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return {"sucesso": True, "mensagem": "Mute geral desativado"}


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

    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return res


@app.post("/api/cenas/{nome}/carregar")
async def carregar_cena_endpoint(nome: str, _token: str = Depends(exigir_autenticacao)):
    """Carrega uma cena aplicando rampa suave de faders (~3s)."""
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

    try:
        res = await gerenciador_cenas.carregar_cena(nome, mesa_cliente, duracao_fader_ms=3000)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro ao carregar cena: {e}")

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
    })
    return res


@app.post("/api/cenas/{nome}/renomear")
async def renomear_cena_endpoint(nome: str, cmd: ComandoRenomearCena, _token: str = Depends(exigir_autenticacao)):
    """Renomeia uma cena existente."""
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
    sucesso = gerenciador_cenas.excluir_cena(nome)
    if not sucesso:
        raise HTTPException(status_code=404, detail=f"Cena '{nome}' não encontrada.")

    await manager.broadcast({
        "tipo": "cenas_atualizadas",
        "cena_ativa": gerenciador_cenas.cena_ativa,
        "cenas": gerenciador_cenas.listar_cenas(),
    })
    return {"sucesso": True, "nome": nome}


# ---------------------------------------------------------------------------
# Endpoint de Conexão com a Mesa (Conectar.dc.html)
# ---------------------------------------------------------------------------

@app.post("/api/mesa/conectar")
async def conectar_mesa_endpoint(cmd: ComandoConectarMesa, _token: str = Depends(exigir_autenticacao)):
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
        "firmware": "25.09.12",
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
async def definir_modo_demo(cmd: ComandoModoDemo, _token: str = Depends(exigir_autenticacao)):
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


# ---------------------------------------------------------------------------
# WebSocket para Celulares e Tablets (Protegido por Token)
# ---------------------------------------------------------------------------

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

    await manager.conectar(websocket)

    # 1. Ao conectar, envia imediatamente o estado inicial completo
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
            "modo_demo": gerenciador_modo_demo.ativo,
        }, ensure_ascii=False))

    try:
        while True:
            texto = await websocket.receive_text()
            try:
                msg = json.loads(texto)
            except Exception:
                continue

            tipo_msg = msg.get("tipo")

            # Ação: tela/view ativa para controle de medidores
            if tipo_msg in ("mixer_ativo", "escutar_medidores"):
                ativo = bool(msg.get("ativo", True))
                manager.definir_ouvinte_mixer(websocket, ativo)
            elif tipo_msg == "tela_ativa":
                tela = str(msg.get("tela", "")).lower()
                manager.definir_ouvinte_mixer(websocket, tela == "mixer")

            # Ação: definir parâmetro
            elif tipo_msg == "definir":
                pid = msg.get("id")
                valor = msg.get("valor")
                if pid is not None and valor is not None and mesa_cliente is not None:
                    try:
                        validar_parametro(int(pid), int(valor))
                        await mesa_cliente.definir(int(pid), int(valor))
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
                        validar_parametro(int(pid), int(valor))
                        await mesa_cliente.definir_suave(int(pid), int(valor), duracao_ms=duracao)
                    except ValueError as e:
                        logger.warning(f"Comando suave rejeitado por segurança: {e}")
                    except MesaDesconectadaError as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: renomear canal
            elif tipo_msg == "renomear_canal":
                canal = msg.get("canal")
                nome = msg.get("nome", "").strip()[:30]
                if canal and 1 <= int(canal) <= TOTAL_CANAIS:
                    nomes_canais[str(canal)] = nome or f"Canal {canal}"
                    salvar_nomes_canais(nomes_canais)
                    await manager.broadcast({
                        "tipo": "canal_renomeado",
                        "canal": int(canal),
                        "nome": nomes_canais[str(canal)],
                    })

            # Ação: silenciar tudo (botão de emergência - só exige conexão)
            elif tipo_msg == "silenciar_tudo" and mesa_cliente is not None:
                try:
                    await mesa_cliente.silenciar_tudo()
                except MesaDesconectadaError as e:
                    await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: desmutar tudo
            elif tipo_msg == "desmutar_tudo" and mesa_cliente is not None:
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
                    try:
                        await mesa_cliente.alternar_48v(int(canal), ligar, confirmacao)
                    except (MesaDesconectadaError, ValueError) as e:
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: zerar ganhos do EQ Master
            elif tipo_msg == "eq_zerar_ganhos" and mesa_cliente is not None:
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
                nome_cena = msg.get("nome")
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

                if nome_cena:
                    try:
                        res = await gerenciador_cenas.carregar_cena(nome_cena, mesa_cliente)
                        if res.get("nomes_canais"):
                            nomes_canais.update(res["nomes_canais"])
                            salvar_nomes_canais(nomes_canais)
                        await manager.broadcast({
                            "tipo": "cena_carregada",
                            "nome": nome_cena,
                            "cena_ativa": gerenciador_cenas.cena_ativa,
                            "cenas": gerenciador_cenas.listar_cenas(),
                            "nomes": nomes_canais,
                        })
                    except Exception as e:
                        logger.error(f"Erro ao carregar cena via WS: {e}")
                        await websocket.send_text(json.dumps({"tipo": "erro", "mensagem": str(e)}, ensure_ascii=False))

            # Ação: salvar cena via WebSocket (exige conectado E estado_lido)
            elif tipo_msg == "salvar_cena" and mesa_cliente is not None:
                nome_cena = msg.get("nome")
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

    except WebSocketDisconnect:
        await manager.desconectar(websocket)
    except Exception as e:
        logger.error(f"Erro na conexão WebSocket: {e}")
        await manager.desconectar(websocket)


# ---------------------------------------------------------------------------
# Servimento dos Arquivos Estáticos da Interface Web e Ajuda
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Rotas diretas para abas da interface Web SPA
# ---------------------------------------------------------------------------

@app.get("/player")
@app.get("/media")
@app.get("/midia")
@app.get("/mixer")
@app.get("/sistema")
@app.get("/cenas")
@app.get("/retornos")
@app.get("/grupos")
async def rota_spa_navegador():
    """Permite acesso direto por URL às abas da SPA."""
    arquivo_index = DIR_WEB / "index.html"
    if arquivo_index.exists():
        return FileResponse(str(arquivo_index))
    return JSONResponse(status_code=404, content={"erro": "index.html não encontrado"})


# Ajuda é pública e montada explicitamente
if DIR_AJUDA.exists():
    app.mount("/ajuda", StaticFiles(directory=str(DIR_AJUDA), html=True), name="ajuda")

# Interface Web principal (login e painel SPA)
if DIR_WEB.exists():
    app.mount("/", StaticFiles(directory=str(DIR_WEB), html=True), name="web")
