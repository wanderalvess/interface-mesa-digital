"""Cliente da mesa digital Duonn AXIOS 24S (WebSocket).

Implementação da Etapa 3 do plano de desenvolvimento:
- Conexão e reconexão automática com espera exponencial (backoff).
- Batimento periódico (keep-alive tipo 0x06 a cada 1 s).
- NUNCA escreve na mesa ao conectar; solicita apenas o estado inicial (Seção 4).
- Mantém o estado completo dos parâmetros em memória e notifica ouvintes.
- Método definir(id, valor) com limitação de taxa (máx. ~20 msgs/s por ID,
  agrupando valores intermediários de fader).
- Rampa suave para alterações bruscas de fader (> 25% de salto) para proteção de áudio.
- Função de segurança para 'Silenciar tudo' (mute geral).
"""

from __future__ import annotations

import asyncio
import logging
import subprocess
import threading
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

import websockets
from websockets.exceptions import ConnectionClosed

from painel.servidor.protocolo import (
    BASE_48V,
    BASE_CANAL_EQ_BANDA,
    BASE_CANAL_HP_FREQ,
    BASE_COMPRESSOR,
    BASE_COMP_ATTACK,
    BASE_COMP_GANHO,
    BASE_COMP_RATIO,
    BASE_COMP_RELEASE,
    BASE_COMP_THRESHOLD,
    BASE_DCA,
    BASE_DCA_LIGA,
    BASE_GATE,
    BASE_GATE_THRESHOLD,
    BASE_MASTER_EQ_L_BANDA,
    BASE_MUTE_GROUP,
    BASE_MUTE_GROUP_ATIVAR,
    BYTE_SEM_SINAL,
    EQ_GANHO_ZERO,
    ID_MASTER_EQ_L_BYPASS,
    ID_MASTER_EQ_L_DELAY,
    ID_MASTER_EQ_L_HP,
    ID_MASTER_EQ_L_LP,
    ID_LINK_MAIN,
    ID_MEDIDOR_DIGI,
    IDS_EQ_CANAL_FREQ,
    IDS_EQ_MAIN_L_GRAVAVEIS,
    IDS_EQ_MAIN_R_GRAVAVEIS,
    IDS_MEDIDORES,
    IDS_MEDIDORES_LEITURA,
    id_medidor_aux,
    ID_MEDIDOR_MASTER,
    id_medidor_fx,
    MUTE_ABERTO,
    MUTE_MUTADO,
    NUM_BANDAS_EQ_CANAL,
    NUM_BANDAS_EQ_MASTER,
    NUM_DCAS,
    NUM_MUTE_GROUPS,
    OFFSET_DCA_FADER,
    OFFSET_DCA_MASK_HIGH,
    OFFSET_DCA_MASK_LOW,
    OFFSET_MASTER_R,
    OFFSET_MUTE_GROUP_MASK_HIGH,
    OFFSET_MUTE_GROUP_MASK_LOW,
    PASSO_CANAL,
    PASSO_DCA,
    PASSO_MUTE_GROUP,
    TOTAL_CANAIS,
    comp_ratio_para_texto,
    comp_threshold_para_db,
    eh_id_medidor,
    eh_id_permitido,
    envio_para_porcentagem,
    eq_freq_para_hz,
    eq_ganho_para_db,
    eq_q_para_fator,
    extrair_byte_canal,
    extrair_bytes_digi,
    fader_para_db,
    fader_para_porcentagem,
    gate_threshold_para_db,
    id_medidor_canal,
    ler_quadros,
    byte_para_db,
    normalizar_nivel,
    obter_id,
    obter_parametro,
    obter_todos_ids,
    porcentagem_para_envio,
    quadro_batimento,
    quadro_leitura,
    quadro_rta_pedido,
    bandas_rta,
    ID_RTA_LIGA,
    ID_CANAL_SELECIONADO,
    ID_REDUCAO_GANHO,
    reducao_ganho,
    quadro_media,
    quadro_set,
    validar_parametro,
    FIRMWARE_ANTIGO,
    FIRMWARE_NOVO,
    COMANDOS_MEDIA,
    TIPO_CONSULTA,
    TIPO_ESCRITA,
    TIPO_MEDIA,
    TIPO_METERS,
    TIPO_MUDANCA,
)

# Códigos de fechamento do WebSocket com que a mesa recusa ou derruba um controle. A interface nova da Duonn
# (2027) espera 2 s depois de 1008 (violação de política) e 3 s depois de 1013 (tente mais tarde): sinal de
# que o firmware novo fecha assim quando outro aparelho já está no controle. Ainda não visto na nossa mesa.
CODIGOS_MESA_OCUPADA = frozenset({1008, 1013})

# Handshake do firmware 1.0.3+: a mesa exige Origin no WebSocket e um desafio/resposta
# de aplicação (0xA1→0xA2) mais keepalive periódico (0xA7), ambos calculados pelo WASM
# oficial da Duonn. O sidecar_handshake.mjs roda o WASM headless em Node.js: conecta
# na mesa, faz o handshake e responde ao keepalive. O Python conecta no proxy local.
_RAIZ_PROJETO = Path(__file__).resolve().parent.parent.parent
CAMINHO_SIDECAR = _RAIZ_PROJETO / "ferramentas" / "sidecar_handshake.mjs"
TIPOS_HANDSHAKE = frozenset({0xA1, 0xA2, 0xA3, 0xA7, 0xA9})
TEMPO_SIDECAR_PRONTO = 25.0  # s, espera máxima pelo "PRONTO" (conexão com a mesa + handshake)
MOTIVO_SEM_NODE = "O painel precisa do Node.js para falar com a mesa com firmware 1.0.3 ou mais novo, e ele não foi encontrado neste PC."
MOTIVO_SEM_MOTOR = (
    "Faltam os arquivos do motor Duonn (software-original/oraculo_wasm) necessários para a mesa com firmware 1.0.3 ou mais novo."
)
MOTIVO_SEM_NODE_WS = "Falta instalar o módulo do sidecar (npm install ws@8 na pasta ferramentas)."
ENDERECOS_LOCAIS = frozenset({"127.0.0.1", "localhost", "::1"})


class SidecarErro(OSError):
    """O sidecar não conseguiu deixar a mesa pronta. `codigo`: fechamento da mesa, se ela disse; `motivo`: texto para a pessoa."""

    def __init__(self, mensagem: str, codigo: Optional[int] = None, motivo: Optional[str] = None):
        super().__init__(mensagem)
        self.codigo = codigo
        self.motivo = motivo
ESPERA_MESA_OCUPADA = 3.0  # s, no mínimo, antes de tentar de novo
MOTIVO_MESA_OCUPADA = (
    "A mesa recusou a conexão: outro aparelho está no controle (app original, celular ou outro painel). "
    "Feche o outro e espere alguns segundos."
)


def motivo_do_fechamento(codigo: Optional[int]) -> Optional[str]:
    """Texto para a pessoa quando o código de fechamento diz algo útil; None nos demais."""
    return MOTIVO_MESA_OCUPADA if codigo in CODIGOS_MESA_OCUPADA else None


logger = logging.getLogger("cliente_mesa")


class MesaDesconectadaError(ConnectionError):
    """Comando recusado porque a mesa está desconectada (nada foi enviado)."""


class MesaSomenteLeituraError(MesaDesconectadaError):
    """Comando recusado porque o painel só olha a mesa: firmware anterior ao 1.0.3 ou mesa de outro modelo. Nada foi enviado."""


class CanalEmMedicaoError(ValueError):
    """A mesa mede um canal por vez (0x003A) e já está medindo outro: o pedido novo não toma o lugar dele."""

    def __init__(self, canal: int):
        self.canal = canal
        super().__init__(f"A mesa já está medindo outro canal ({'DIGI' if canal == 25 else canal}).")


# Mesa com firmware anterior ao 1.0.3: o painel só olha, e o administrador NÃO pode liberar (o mapa inteiro é do 1.0.3).
MOTIVO_FIRMWARE_ANTIGO = (
    "A mesa está com firmware anterior ao 1.0.3. Este painel foi feito para o 1.0.3 e, nas versões anteriores, vários ajustes "
    "ficam em outros números: mexer por aqui poderia mudar o ajuste errado. O painel só mostra a mesa até ela ser atualizada para o 1.0.3."
)


MODELO_DO_PAINEL = "AXIOS24S"


def _sem_separadores(texto: Optional[str]) -> str:
    return "".join(ch for ch in (texto or "").upper() if ch not in " _-")


def motivo_modelo_desconhecido(modelo: Optional[str]) -> Optional[str]:
    """Texto para a pessoa quando a página da mesa diz que ela é de outro modelo. None = pode escrever.

    Se a página não pôde ser lida (modelo None), não se bloqueia: ler a página é só uma conferência extra
    e a Wi-Fi/rede da mesa nem sempre deixa."""
    if modelo is None or _sem_separadores(modelo) == MODELO_DO_PAINEL:
        return None
    return (f"A mesa respondeu como {modelo}, e este painel só conhece a AXIOS 24S. Por segurança ele só mostra: "
            "escrever com os números de outro modelo poderia mexer no ajuste errado. Confirme com o suporte e, se tiver certeza, "
            "o administrador pode liberar.")


# LINK L&R do Master dentro da máscara ID_LINK_MAIN.
BIT_LINK_MAIN = 16


class ClienteMesa:
    """Gerencia a conexão única com a mesa de som digital AXIOS 24S."""

    permitir_estado_local = False
    # Confere o modelo na página da mesa a cada conexão e recusa escrita se for de outro modelo.
    # Só os testes desligam (testes/conftest.py).
    verificar_modelo = True
    # Se True, usa o sidecar Node.js para handshake e keepalive do firmware 1.0.3+.
    # Os testes desligam (False) para conectar direto no simulador.
    usar_sidecar = True

    def __init__(
        self,
        ip: str = "172.14.45.1",
        porta: int = 8088,
        intervalo_batimento: float = 1.0,
        reconexao_inicial: float = 1.0,
        reconexao_max: float = 10.0,
        taxa_max_msgs_por_segundo: float = 20.0,
        verbose: bool = False,
    ):
        self.ip = ip
        self.porta = porta
        self.intervalo_batimento = intervalo_batimento
        self.reconexao_inicial = reconexao_inicial
        self.reconexao_max = reconexao_max
        self.verbose = verbose
        self._sidecar_proc: Optional[subprocess.Popen] = None
        self._porta_sidecar: int = 0
        self._tarefa_drenar: Optional[asyncio.Task] = None

        # Intervalo mínimo entre envios para o mesmo ID (~20 msgs/s = 0.050 s)
        self.intervalo_min_envio = 1.0 / max(1.0, taxa_max_msgs_por_segundo)

        # Evento para forçar reconexão imediata (ex: troca de IP ou modo demo)
        self._evento_reconectar: asyncio.Event = asyncio.Event()

        # Estado da conexão
        self.conectado: bool = False
        self._ativo: bool = False
        self._websocket: Optional[Any] = None
        self._tarefa_loop_conexao: Optional[asyncio.Task] = None
        self._tarefa_batimento: Optional[asyncio.Task] = None
        self._tarefa_medidores: Optional[asyncio.Task] = None
        self._tarefa_leitura: Optional[asyncio.Task] = None

        # RTA da mesa (firmware 1.0.3). A mesa analisa o canal selecionado (0x003A); o RTA só fica ligado enquanto
        # alguém renova o pedido (a cada poucos segundos), e ao parar o painel devolve o canal selecionado de antes.
        self.rta_bandas: Optional[List[int]] = None
        self.rta_canal: Optional[int] = None
        self._rta_ate: float = 0.0
        self._tarefa_rta: Optional[asyncio.Task] = None
        self.callbacks_rta: List[Callable[[Optional[int], Optional[List[int]]], None]] = []
        self.intervalo_rta: float = 0.05  # ~20 pedidos por segundo, como o app oficial
        self.validade_rta: float = 5.0    # segundos sem renovar até desligar sozinho

        # Medidor de redução de ganho (GR) do gate e do compressor: também mede o canal selecionado, com as mesmas regras.
        self.gr_canal: Optional[int] = None
        self._gr_ate: float = 0.0
        self._tarefa_gr: Optional[asyncio.Task] = None
        self.callbacks_gr: List[Callable[[Optional[int], Optional[int], Optional[int]], None]] = []
        self.intervalo_gr: float = 0.1

        # Canal selecionado (0x003A): um só valor na mesa para o RTA e o GR. Quem chega primeiro guarda o canal de antes
        # e só o último a sair o devolve; assim um não restaura por cima do outro.
        self._sel_usos: Dict[str, int] = {}
        self._sel_canal: Optional[int] = None
        self._sel_anterior: int = 0
        self._sel_confirmada: bool = False           # a mesa já respondeu que está no canal pedido
        self._sel_tomada: Optional[int] = None       # outro aparelho (ex.: app original) trocou o canal: não brigar
        self._sel_ultima: Optional[Tuple[int, int]] = None  # (canal usado, canal devolvido) até a mesa confirmar a devolução

        # Medidores de nível reais (VU) — IDs 0x0002..0x000E
        # Não entram no estado lido nem nas cenas.
        self.intervalo_medidores: float = 0.1  # 100 ms (~10 Hz)
        self.medidores: Dict[int, int] = {}
        self._tempo_ultima_resposta_medidores: float = 0.0
        self.total_leituras_medidores: int = 0

        # Estado em memória de todos os parâmetros permitidos
        self.estado: Dict[int, int] = {}
        # REVISÃO (Claude): sem conexão, NÃO se finge que o comando funcionou. Só os
        # testes automáticos ligam este modo (veja testes/conftest.py).
        self.permitir_estado_local = type(self).permitir_estado_local
        # IDs cujo valor REAL já foi lido da mesa (os demais em `estado` são só
        # valores iniciais de segurança e NÃO podem ser tratados como reais).
        self.conhecidos: set = set()
        self._inicializar_estado_padrao()

        # Callbacks para interface / eventos
        self.callbacks_mudanca: List[Callable[[int, int], None]] = []
        self.callbacks_conexao: List[Callable[[bool], None]] = []

        # Controle de limitação de taxa (throttling e coalescing) por ID
        self._ultimo_envio: Dict[int, float] = {}
        self._valor_pendente: Dict[int, int] = {}
        self._tarefas_agendadas: Dict[int, asyncio.Task] = {}
        # Escritas que a mesa ainda não ecoou.
        self._a_caminho: Dict[int, int] = {}
        self._silencios = 0  # quantas vezes o 'Silenciar tudo' foi acionado
        self._lock_envio = asyncio.Lock()
        self._lock_mascara = asyncio.Lock()
        self._mascaras_pendentes: Dict[int, int] = {}

        # Diagnóstico e testes
        self.total_envios_escrita: int = 0
        self.total_mensagens_recebidas: int = 0
        self.total_reconexoes: int = 0
        # Por que a última conexão caiu, em texto para a pessoa (None = sem motivo conhecido).
        self.motivo_desconexao: Optional[str] = None
        # Modelo lido na página da mesa e, se for outro que não a 24S, por que o painel só olha.
        self.modelo_da_mesa: Optional[str] = None
        # Família do firmware vista no handshake desta conexão: FIRMWARE_NOVO (1.0.3+), FIRMWARE_ANTIGO ou None (sem sidecar: não sabe).
        self.firmware: Optional[str] = None
        self.motivo_so_leitura: Optional[str] = None
        self.modelo_liberado: bool = False  # o administrador confirmou que pode escrever mesmo assim (vale até reiniciar o painel)
        self._modelo_verificado: bool = False
        self._tarefa_modelo: Optional[asyncio.Task] = None
        self.ultimo_codigo_fechamento: Optional[int] = None
        self.atraso_ultima_leitura_ms: Optional[float] = None
        self._tempo_envio_leitura: Optional[float] = None

    def _inicializar_estado_padrao(self) -> None:
        """Inicializa estado em memória com valores seguros padrão."""
        freqs_padrao = {1: 63, 2: 150, 3: 400, 4: 1000, 5: 2500, 6: 6300, 7: 16000}
        for pid in obter_todos_ids():
            pinfo = obter_parametro(pid)
            if pinfo is None:
                continue
            if pinfo.tipo == "pan":
                self.estado[pid] = 100
            elif pinfo.tipo == "fase":
                self.estado[pid] = 1  # 1 = normal ("+")
            elif pinfo.tipo in ("main_l", "main_r"):
                self.estado[pid] = 1200
            elif pinfo.tipo.startswith("eq_ganho_"):
                self.estado[pid] = 500
            elif pinfo.tipo.startswith("eq_freq_"):
                b = int(pinfo.tipo.split("_")[2])
                self.estado[pid] = freqs_padrao.get(b, 1000)
            elif pinfo.tipo.startswith("eq_q_"):
                self.estado[pid] = 100
            elif pinfo.tipo in ("eq_hp", "hp_freq"):
                self.estado[pid] = 80 if pinfo.tipo == "hp_freq" else 32964
            elif pinfo.tipo == "hp_modo":
                self.estado[pid] = 20  # Butterworth 24 dB (fábrica)
            elif pinfo.tipo == "lp_modo":
                self.estado[pid] = 21  # Butterworth 24 dB (fábrica)
            elif pinfo.tipo in ("lp_freq", "peqfx_lp", "eq_lp"):
                self.estado[pid] = 20600  # LP desligado de fábrica
            elif pinfo.tipo == "peqfx_hp":
                self.estado[pid] = 32964  # HP desligado de fábrica
            elif pinfo.tipo == "eq_bypass":
                self.estado[pid] = 1  # 1 = EQ ativo (0 = bypass ligado)
            elif pinfo.tipo == "gate_threshold":
                self.estado[pid] = 80  # -80 dB
            elif pinfo.tipo == "gate_attack":
                self.estado[pid] = 3
            elif pinfo.tipo == "gate_decay":
                self.estado[pid] = 2
            elif pinfo.tipo == "comp_ratio":
                self.estado[pid] = 100  # 1:1
            elif pinfo.tipo == "comp_attack":
                self.estado[pid] = 100  # 10.0 ms
            elif pinfo.tipo == "comp_release":
                self.estado[pid] = 5000  # 500.0 ms
            elif pinfo.tipo == "comp_threshold":
                self.estado[pid] = 0  # 0.0 dB
            elif pinfo.tipo == "comp_ganho":
                self.estado[pid] = 1200  # 0 dB
            elif pinfo.tipo == "dca_liga":
                self.estado[pid] = 1  # 1 = ligado
            elif pinfo.tipo == "mute_group_ativar":
                self.estado[pid] = 0  # 0 = desativado
            else:
                self.estado[pid] = 0

    def _log(self, mensagem: str) -> None:
        if self.verbose:
            print(f"[CLIENTE_MESA] {mensagem}")
        logger.info(mensagem)

    def registrar_callback_mudanca(self, callback: Callable[[int, int], None]) -> None:
        """Adiciona função a ser notificada quando qualquer parâmetro mudar."""
        self.callbacks_mudanca.append(callback)

    def registrar_callback_conexao(self, callback: Callable[[bool], None]) -> None:
        """Adiciona função a ser notificada quando o status de conexão mudar."""
        self.callbacks_conexao.append(callback)

    def _notificar_mudanca(self, pid: int, valor: int) -> None:
        self._mascaras_pendentes.pop(pid, None)
        for cb in self.callbacks_mudanca:
            try:
                cb(pid, valor)
            except Exception as e:
                logger.error(f"Erro em callback_mudanca: {e}")

    def registrar_callback_rta(self, callback: Callable[[Optional[int], Optional[List[int]]], None]) -> None:
        """Avisa a cada leitura do RTA da mesa (canal, 31 bandas) e quando ele desliga (canal e bandas None)."""
        self.callbacks_rta.append(callback)

    def _notificar_rta(self, canal: Optional[int], bandas: Optional[List[int]]) -> None:
        for cb in self.callbacks_rta:
            try:
                cb(canal, bandas)
            except Exception as e:
                logger.error(f"Erro em callback_rta: {e}")

    def registrar_callback_gr(self, callback: Callable[[Optional[int], Optional[int], Optional[int]], None]) -> None:
        """Avisa a cada leitura da redução de ganho (canal, dB do gate, dB do compressor) e quando para (tudo None)."""
        self.callbacks_gr.append(callback)

    def _notificar_gr(self, canal: Optional[int], gate: Optional[int], comp: Optional[int]) -> None:
        for cb in self.callbacks_gr:
            try:
                cb(canal, gate, comp)
            except Exception as e:
                logger.error(f"Erro em callback_gr: {e}")

    def _notificar_conexao(self, status: bool) -> None:
        for cb in self.callbacks_conexao:
            try:
                cb(status)
            except Exception as e:
                logger.error(f"Erro em callback_conexao: {e}")

    async def iniciar(self) -> None:
        """Inicia a conexão com a mesa em segundo plano com reconexão automática."""
        if self._ativo:
            return
        self._ativo = True
        self._tarefa_loop_conexao = asyncio.create_task(self._loop_conexao())
        self._log(f"Iniciando cliente para ws://{self.ip}:{self.porta}/")

    async def parar(self) -> None:
        """Para o cliente e fecha a conexão WebSocket de forma limpa."""
        self._log("Parando cliente da mesa...")
        self._ativo = False

        # Cancela tarefas de throttling pendentes
        for tarefa in list(self._tarefas_agendadas.values()):
            tarefa.cancel()
        self._tarefas_agendadas.clear()
        self._valor_pendente.clear()

        if self._tarefa_batimento is not None:
            self._tarefa_batimento.cancel()
            self._tarefa_batimento = None

        if self._tarefa_leitura is not None:
            self._tarefa_leitura.cancel()
            self._tarefa_leitura = None
        if self._tarefa_medidores is not None:
            self._tarefa_medidores.cancel()
            self._tarefa_medidores = None
        self._medicoes_cancelar()
        self.medidores.clear()
        self._tempo_ultima_resposta_medidores = 0.0

        if self._websocket is not None:
            try:
                await self._websocket.close(1000, "Cliente desconectando")
            except Exception:
                pass
            self._websocket = None

        if self._tarefa_loop_conexao is not None:
            self._tarefa_loop_conexao.cancel()
            try:
                await self._tarefa_loop_conexao
            except asyncio.CancelledError:
                pass
            self._tarefa_loop_conexao = None

        await self._parar_sidecar()

        if self.conectado:
            self.conectado = False
            self._notificar_conexao(False)

        self._log("Cliente da mesa finalizado.")

    def forcar_reconectar(self) -> None:
        """Interrompe o intervalo de espera ou fecha o websocket atual para reconectar de imediato."""
        self._evento_reconectar.set()
        if self._websocket is not None:
            try:
                loop = asyncio.get_running_loop()
                loop.create_task(self._websocket.close(1000, "Reconexão solicitada"))
            except RuntimeError:
                pass

    async def __aenter__(self) -> ClienteMesa:
        await self.iniciar()
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        await self.parar()

    # -----------------------------------------------------------------------
    # Loop de conexão e batimento
    # -----------------------------------------------------------------------

    async def _loop_conexao(self) -> None:
        """Mantém a conexão aberta, reconectando com backoff exponencial se cair."""
        espera = self.reconexao_inicial

        while self._ativo:
            uri = f"ws://{self.ip}:{self.porta}/"
            codigo: Optional[int] = None
            try:
                self.firmware = None
                via_sidecar = type(self).usar_sidecar and self.ip not in ENDERECOS_LOCAIS
                if via_sidecar:
                    await self._iniciar_sidecar()
                    uri_ws = f"ws://127.0.0.1:{self._porta_sidecar}/"
                    self._log(f"Conectando via sidecar {uri_ws} (mesa em {self.ip}:{self.porta})...")
                else:
                    uri_ws = uri
                    self._log(f"Conectando a {uri_ws}...")

                headers = {} if via_sidecar else {"Origin": f"http://{self.ip}"}
                async with websockets.connect(
                    uri_ws,
                    max_size=None,
                    ping_interval=None,
                    additional_headers=headers,
                ) as ws:
                    self._websocket = ws

                    self.conectado = True
                    self.motivo_desconexao = None
                    self._modelo_verificado = False
                    self.motivo_so_leitura = None
                    if self.verificar_modelo:
                        self._tarefa_modelo = asyncio.create_task(self._verificar_modelo(self.ip))
                    espera = self.reconexao_inicial  # Conexão bem-sucedida reseta o backoff
                    self.total_reconexoes += 1
                    self._log(f"Conectado com sucesso à mesa em {uri}!")
                    self._notificar_conexao(True)

                    # Regra de Segurança Seção 4: NUNCA escrever na mesa ao conectar.
                    # Apenas ler o estado (consulta tipo 0x06).

                    # Inicia batimento periódico (1 s) e leitura de medidores (100 ms)
                    self._tarefa_batimento = asyncio.create_task(self._loop_batimento(ws))
                    self._tarefa_medidores = asyncio.create_task(self._loop_medidores(ws))
                    # REVISÃO (Claude): a leitura do estado roda em tarefa própria, com pausa entre
                    # os lotes e repetição do que não chegou. Antes, os ~44 pedidos eram disparados
                    # de uma vez, a mesa real perdia parte das respostas e o painel ficava para
                    # sempre em "Lendo a mesa..." (visto no primeiro teste real).
                    self._tarefa_leitura = asyncio.create_task(self._garantir_leitura(ws))

                    try:
                        async for mensagem in ws:
                            if not isinstance(mensagem, bytes):
                                mensagem = mensagem.encode()
                            self.total_mensagens_recebidas += 1
                            self._processar_mensagem_mesa(mensagem)
                        # Fechamento "normal" também sai do laço sem exceção: o código fica no socket.
                        codigo = getattr(ws, "close_code", None)
                    finally:
                        if self._tarefa_leitura is not None:
                            self._tarefa_leitura.cancel()
                            self._tarefa_leitura = None
                        if self._tarefa_medidores is not None:
                            self._tarefa_medidores.cancel()
                            self._tarefa_medidores = None
                        self._medicoes_cancelar()
                        if self._tarefa_batimento is not None:
                            self._tarefa_batimento.cancel()
                            self._tarefa_batimento = None

            except SidecarErro as e:
                codigo = e.codigo
                if e.motivo:
                    self.motivo_desconexao = e.motivo
                self._log(f"Sidecar: {e}")
            except ConnectionClosed as e:
                codigo = e.rcvd.code if e.rcvd is not None else None
                self._log(f"Conexão encerrada pela mesa: {e}")
            except OSError as e:
                self._log(f"Não foi possível conectar à mesa ({e})")
            except Exception as e:
                self._log(f"Erro inesperado no cliente da mesa: {e}")
            finally:
                if codigo is not None:
                    self.ultimo_codigo_fechamento = codigo
                    self.motivo_desconexao = motivo_do_fechamento(codigo)
                self._websocket = None
                await self._parar_sidecar()
                self.medidores.clear()
                self._tempo_ultima_resposta_medidores = 0.0
                self._a_caminho.clear()
                self.conhecidos.clear()
                if self.conectado:
                    self.conectado = False
                    self._notificar_conexao(False)

            if not self._ativo:
                break

            if codigo in CODIGOS_MESA_OCUPADA:
                # A mesa disse que outro controle está nela: insistir logo só piora (e já travou a porta 8088).
                espera = max(espera, ESPERA_MESA_OCUPADA)
                self._log(f"A mesa recusou o controle (código {codigo}): outro aparelho deve estar conectado.")
            self._log(f"Aguardando {espera:.1f} s antes de tentar reconectar...")
            try:
                await asyncio.wait_for(self._evento_reconectar.wait(), timeout=espera)
                self._evento_reconectar.clear()
                espera = self.reconexao_inicial
            except (asyncio.TimeoutError, TimeoutError):
                pass
            espera = min(self.reconexao_max, espera * 2.0)

    async def _iniciar_sidecar(self) -> None:
        """Sobe um sidecar Node.js (handshake e keepalive do firmware 1.0.3+) para ESTA conexão e espera ele avisar
        que a mesa está pronta. Uma conexão por sidecar: ele nunca reconecta sozinho."""
        await self._parar_sidecar()
        if not CAMINHO_SIDECAR.exists():
            raise SidecarErro(f"Sidecar não encontrado: {CAMINHO_SIDECAR}", motivo=MOTIVO_SEM_MOTOR)
        self._log(f"Iniciando sidecar (mesa {self.ip}:{self.porta})...")
        try:
            proc = subprocess.Popen(
                ["node", str(CAMINHO_SIDECAR), self.ip, str(self.porta), "0"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except FileNotFoundError:
            raise SidecarErro("Node.js não encontrado", motivo=MOTIVO_SEM_NODE) from None
        self._sidecar_proc = proc

        loop = asyncio.get_running_loop()
        eventos: "asyncio.Queue[Optional[str]]" = asyncio.Queue()

        def ler() -> None:
            # Lê para sempre: se ninguém esvaziar o pipe, o sidecar trava quando o buffer enche.
            try:
                for bruto in iter(proc.stdout.readline, b""):
                    loop.call_soon_threadsafe(eventos.put_nowait, bruto.decode("utf-8", errors="replace").strip())
            except (OSError, ValueError, RuntimeError):
                pass
            try:
                loop.call_soon_threadsafe(eventos.put_nowait, None)
            except RuntimeError:
                pass  # loop já fechado

        threading.Thread(target=ler, name="sidecar-stdout", daemon=True).start()

        codigo: Optional[int] = None
        fim = loop.time() + TEMPO_SIDECAR_PRONTO
        while True:
            restante = fim - loop.time()
            if restante <= 0:
                raise SidecarErro("Sidecar não ficou pronto a tempo")
            try:
                linha = await asyncio.wait_for(eventos.get(), timeout=restante)
            except (asyncio.TimeoutError, TimeoutError):
                raise SidecarErro("Sidecar não ficou pronto a tempo") from None
            if linha is None:
                raise SidecarErro(f"Sidecar encerrou sem ficar pronto (mesa inalcançável?)", codigo=codigo)
            if linha.startswith("FIRMWARE "):
                familia = linha.split()[1] if len(linha.split()) > 1 else ""
                self.firmware = familia if familia in (FIRMWARE_NOVO, FIRMWARE_ANTIGO) else None
                self._log(f"Firmware da mesa: {'1.0.3 ou mais novo' if self.firmware == FIRMWARE_NOVO else 'anterior ao 1.0.3' if self.firmware else 'não identificado'}")
                continue
            if linha.startswith("PRONTO "):
                self._porta_sidecar = int(linha.split()[1])
                break
            if linha.startswith("FECHOU "):
                try:
                    codigo = int(linha.split()[1])
                except ValueError:
                    codigo = None
            elif linha.startswith("ERRO "):
                motivo = None
                if "blobs" in linha:
                    motivo = MOTIVO_SEM_MOTOR
                raise SidecarErro(linha, codigo=codigo, motivo=motivo)
            elif "Cannot find package 'ws'" in linha or "ERR_MODULE_NOT_FOUND" in linha:
                raise SidecarErro("Módulo ws ausente", motivo=MOTIVO_SEM_NODE_WS)
            else:
                self._log(f"sidecar: {linha}")

        # Depois do PRONTO só drena (e registra) o que o sidecar escrever.
        async def drenar() -> None:
            while True:
                linha = await eventos.get()
                if linha is None:
                    return
                self._log(f"sidecar: {linha}")

        self._tarefa_drenar = asyncio.create_task(drenar())
        self._log(f"Sidecar pronto na porta {self._porta_sidecar}")

    async def _parar_sidecar(self) -> None:
        """Encerra o sidecar (fecha o stdin, que já o faz sair; termina à força se não sair)."""
        tarefa = getattr(self, "_tarefa_drenar", None)
        if tarefa is not None:
            tarefa.cancel()
            self._tarefa_drenar = None
        proc = self._sidecar_proc
        self._sidecar_proc = None
        if proc is None:
            return

        # Fechar o stdin é imediato e já manda o sidecar sair, mesmo se esta tarefa for cancelada no meio.
        try:
            if proc.stdin:
                proc.stdin.close()
        except OSError:
            pass

        def encerrar() -> None:
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    pass
            try:
                if proc.stdout:
                    proc.stdout.close()
            except OSError:
                pass

        await asyncio.shield(asyncio.get_running_loop().run_in_executor(None, encerrar))

    async def _loop_batimento(self, ws: Any) -> None:
        """Envia batimento (keep-alive) a cada 1 segundo para evitar desconexão."""
        quadro_hb = quadro_batimento()
        try:
            while self._ativo:
                await ws.send(quadro_hb)
                await asyncio.sleep(self.intervalo_batimento)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            self._log(f"Erro no loop de batimento: {e}")

    async def _loop_medidores(self, ws: Any) -> None:
        """Envia pedido de leitura dos medidores (IDs 0x0002..0x000E) a cada 100 ms (~10 Hz).
        
        Pedido estritamente de leitura (tipo 0x06), nunca escreve.
        """
        quadro_med = quadro_leitura(IDS_MEDIDORES_LEITURA)
        try:
            while self._ativo and self.conectado:
                import time as _time
                self._tempo_envio_leitura = _time.time()
                await ws.send(quadro_med)
                self.total_leituras_medidores += 1
                await asyncio.sleep(self.intervalo_medidores)
        except asyncio.CancelledError:
            pass
        except Exception as e:
            self._log(f"Erro no loop de medidores: {e}")

    async def _garantir_leitura(self, ws: Any) -> None:
        """Lê todo o estado da mesa e REPETE o que não chegou, até ler tudo (ou 20 tentativas).

        Pausa de 50 ms entre os lotes de 30 IDs: em rajada a mesa real descarta respostas.
        """
        tentativas = 0
        try:
            while self._ativo and self.conectado:
                pendentes = [pid for pid in obter_todos_ids() if pid not in self.conhecidos]
                if not pendentes:
                    break
                for i in range(0, len(pendentes), 30):
                    if not self.conectado:
                        return
                    await ws.send(quadro_leitura(pendentes[i:i + 30]))
                    await asyncio.sleep(0.05)
                tentativas += 1
                await asyncio.sleep(1.0)  # dá tempo das respostas chegarem antes de conferir
                if tentativas >= 20:
                    faltando = [pid for pid in obter_todos_ids() if pid not in self.conhecidos]
                    self._log(f"Leitura inicial incompleta após {tentativas} tentativas: faltam {len(faltando)} IDs.")
                    break
        except asyncio.CancelledError:
            pass
        except Exception as e:
            self._log(f"Erro na leitura inicial do estado: {e}")

    async def _solicitar_estado_inicial(self) -> None:
        """Solicita à mesa os valores atuais de todos os parâmetros permitidos."""
        # Leitura completa via tipo 0x06 em lotes de IDs (confirmada na mesa real em 2026-11-12)
        import time as _time
        self._tempo_envio_leitura = _time.time()
        todos = obter_todos_ids()
        TAM_LOTE = 30
        for i in range(0, len(todos), TAM_LOTE):
            lote = todos[i:i + TAM_LOTE]
            try:
                q_leitura = quadro_leitura(lote)
                if self._websocket is not None:
                    await self._websocket.send(q_leitura)
            except Exception as e:
                self._log(f"Erro ao solicitar lote de estado inicial: {e}")

    def _processar_mensagem_mesa(self, mensagem: bytes) -> None:
        """Decodifica e processa quadros binários enviados pela mesa."""
        # Ignora quadros de handshake do firmware 1.0.3+ que cheguem fora da fase de handshake
        if len(mensagem) >= 3 and mensagem[2] in TIPOS_HANDSHAKE:
            return
        import time as _time
        quadros = ler_quadros(mensagem)
        for q in quadros:
            # 1. Eco de escrita (0x03), alteração/despejo (0x25) ou RESPOSTA A LEITURA
            #    (0x06 com pares ID/valor; confirmado na mesa real). A resposta ao
            #    batimento traz o ID 0, que não está na lista permitida e é ignorado.
            if q.eh_escrita or q.eh_mudanca or q.eh_consulta:
                if self._tempo_envio_leitura is not None:
                    self.atraso_ultima_leitura_ms = round((_time.time() - self._tempo_envio_leitura) * 1000.0, 1)
                gr_lido: Optional[int] = None
                for pid, valor in q.pares:
                    if pid == ID_REDUCAO_GANHO:
                        gr_lido = valor
                        continue
                    if pid == ID_CANAL_SELECIONADO:
                        self._sel_observar(valor)
                    if eh_id_medidor(pid):
                        self.medidores[pid] = valor
                        self._tempo_ultima_resposta_medidores = _time.time()
                    elif eh_id_permitido(pid):
                        antigo = self.estado.get(pid)
                        primeira_vez = pid not in self.conhecidos
                        self.estado[pid] = valor
                        self._a_caminho.pop(pid, None)
                        self.conhecidos.add(pid)
                        if antigo != valor or primeira_vez:
                            self._notificar_mudanca(pid, valor)

                # Só vale se a mesa está mesmo medindo o canal pedido (0x003A vem na mesma resposta).
                if gr_lido is not None and self.gr_canal is not None and self._sel_medindo():
                    self._notificar_gr(self.gr_canal, *reducao_ganho(gr_lido))

            # 3. Ruído periódico / medidores (tipo 0x71)
            elif q.eh_meters:
                pass

            # 4. RTA da mesa (tipo 0x46, firmware 1.0.3): 31 bandas do canal selecionado
            elif q.eh_rta:
                bandas = bandas_rta(q)
                if bandas is not None and self.rta_canal is not None and self._sel_tomada is None:
                    self.rta_bandas = bandas
                    self._notificar_rta(self.rta_canal, bandas)

    # -----------------------------------------------------------------------
    # Escrita de parâmetros com Limitação de Taxa (Throttling / Coalescing)
    # -----------------------------------------------------------------------

    # -----------------------------------------------------------------------
    # Canal selecionado (0x003A), dividido entre o RTA e o medidor de redução de ganho
    # -----------------------------------------------------------------------

    @property
    def canal_em_medicao(self) -> Optional[int]:
        """Canal que o painel está medindo agora (RTA ou GR), ou None."""
        return self._sel_canal

    def _sel_medindo(self) -> bool:
        return self._sel_canal is not None and self._sel_confirmada and self._sel_tomada is None

    def _sel_observar(self, valor: int) -> None:
        """A mesa informou o canal selecionado: confirma o nosso pedido ou mostra que outro aparelho o trocou."""
        if self._sel_ultima is not None and valor != self._sel_ultima[0]:
            self._sel_ultima = None
        if self._sel_canal is None:
            return
        if valor == self._sel_canal:
            self._sel_confirmada, self._sel_tomada = True, None
        elif self._sel_confirmada:  # antes da confirmação pode ser só a resposta atrasada do canal anterior
            self._sel_tomada = valor

    def _sel_checar(self, uso: str, canal: int) -> None:
        """Recusa se o outro medidor está em outro canal ou se outro aparelho trocou o canal da mesa."""
        for outro, c in self._sel_usos.items():
            if outro != uso and c != canal:
                raise CanalEmMedicaoError(c)
        if canal == self._sel_canal and self._sel_tomada is not None:
            raise CanalEmMedicaoError(self._sel_tomada)

    async def _sel_pegar(self, uso: str, canal: int) -> None:
        self._sel_checar(uso, canal)
        self._checar_escrita_permitida()
        if not self._sel_usos:
            atual = self.estado.get(ID_CANAL_SELECIONADO, 0)
            # A devolução de há pouco pode não ter voltado da mesa: o valor em memória ainda seria o nosso, não o de antes.
            self._sel_anterior = self._sel_ultima[1] if self._sel_ultima is not None and self._sel_ultima[0] == atual else atual
        self._sel_usos[uso] = canal
        if self._sel_canal != canal:
            self._sel_canal, self._sel_confirmada, self._sel_tomada = canal, False, None
            try:
                await self.definir(ID_CANAL_SELECIONADO, canal)
            except Exception:
                self._sel_usos.pop(uso, None)
                self._sel_canal = None
                raise

    async def _sel_soltar(self, uso: str) -> None:
        """Só o último uso devolve o canal de antes, e nunca por cima de quem trocou o canal em outro aparelho."""
        if self._sel_usos.pop(uso, None) is None or self._sel_usos:
            return
        canal, tomada = self._sel_canal, self._sel_tomada
        self._sel_canal, self._sel_confirmada, self._sel_tomada = None, False, None
        if canal is None or tomada is not None or not self.conectado:
            return
        self._sel_ultima = (canal, self._sel_anterior)
        try:
            await self.definir(ID_CANAL_SELECIONADO, self._sel_anterior)
        except Exception as e:
            self._log(f"Não foi possível devolver o canal selecionado: {e}")

    def _medicoes_cancelar(self) -> None:
        """Para o RTA e o GR sem escrever nada (usado ao perder a conexão)."""
        self._rta_cancelar()
        if self._tarefa_gr is not None:
            self._tarefa_gr.cancel()
            self._tarefa_gr = None
        self.gr_canal = None
        self._sel_usos.clear()
        self._sel_canal, self._sel_confirmada, self._sel_tomada, self._sel_ultima = None, False, None, None

    # -----------------------------------------------------------------------
    # Medidor de redução de ganho do gate e do compressor (GR, firmware 1.0.3)
    # -----------------------------------------------------------------------

    async def gr_pedir(self, canal: int) -> None:
        """Mede a redução de ganho do canal (1..24, 25 = DIGI) ou renova o pedido. Mesmo desenho do RTA:
        escreve só 0x003A, para sozinho após `validade_rta` segundos sem renovar e devolve o canal de antes."""
        import time as _time
        if not 1 <= canal <= 25:
            raise ValueError(f"Canal {canal} inválido para o medidor de redução (1..24, 25 = DIGI).")
        if self.firmware == FIRMWARE_ANTIGO:
            raise MesaSomenteLeituraError("O medidor de redução só existe no firmware 1.0.3 ou mais novo.")
        self._sel_checar("gr", canal)
        self._gr_ate = _time.time() + self.validade_rta
        if self.gr_canal == canal and self._tarefa_gr is not None and not self._tarefa_gr.done():
            return
        await self._sel_pegar("gr", canal)
        self.gr_canal = canal
        if self._tarefa_gr is None or self._tarefa_gr.done():
            self._tarefa_gr = asyncio.create_task(self._loop_gr())

    async def gr_parar(self) -> None:
        """Para o medidor de redução e devolve o canal selecionado (se o RTA não o estiver usando)."""
        if self.gr_canal is None:
            return
        tarefa, self._tarefa_gr = self._tarefa_gr, None
        if tarefa is not None and tarefa is not asyncio.current_task():
            tarefa.cancel()
        self.gr_canal = None
        await self._sel_soltar("gr")
        self._notificar_gr(None, None, None)

    async def _loop_gr(self) -> None:
        import time as _time
        pedido = quadro_leitura([ID_REDUCAO_GANHO, ID_CANAL_SELECIONADO])
        try:
            while self._ativo and self.conectado and _time.time() < self._gr_ate:
                ws = self._websocket
                if ws is None:
                    break
                await ws.send(pedido)
                await asyncio.sleep(self.intervalo_gr)
        except asyncio.CancelledError:
            return
        except Exception as e:
            self._log(f"Erro no laço do medidor de redução: {e}")
        if self._tarefa_gr is asyncio.current_task():
            await self.gr_parar()

    # -----------------------------------------------------------------------
    # RTA da mesa (firmware 1.0.3)
    # -----------------------------------------------------------------------

    def _rta_cancelar(self) -> None:
        """Para o laço do RTA sem escrever nada."""
        if self._tarefa_rta is not None:
            self._tarefa_rta.cancel()
            self._tarefa_rta = None
        self.rta_canal = None
        self.rta_bandas = None

    async def rta_pedir(self, canal: int) -> None:
        """Liga o RTA da mesa para o canal (1..24, 25 = DIGI) ou renova o pedido. Chame a cada poucos segundos.

        Escreve 0x003A (canal analisado) e 0x0CD7 = 1 e passa a pedir as 31 bandas. Se ninguém renovar por
        `validade_rta` segundos, desliga sozinho e devolve o canal selecionado que a mesa tinha.
        """
        import time as _time
        if not 1 <= canal <= 25:
            raise ValueError(f"Canal {canal} inválido para o RTA (1..24, 25 = DIGI).")
        if self.firmware == FIRMWARE_ANTIGO:
            raise MesaSomenteLeituraError("O RTA da mesa só existe no firmware 1.0.3 ou mais novo.")
        self._sel_checar("rta", canal)
        self._rta_ate = _time.time() + self.validade_rta
        if self.rta_canal == canal and self._tarefa_rta is not None and not self._tarefa_rta.done():
            return
        if self.rta_canal is None:
            await self.definir(ID_RTA_LIGA, 1)
        await self._sel_pegar("rta", canal)
        self.rta_canal = canal
        self.rta_bandas = None
        if self._tarefa_rta is None or self._tarefa_rta.done():
            self._tarefa_rta = asyncio.create_task(self._loop_rta())

    async def rta_parar(self) -> None:
        """Desliga o RTA da mesa e devolve o canal selecionado de antes."""
        if self.rta_canal is None:
            return
        self._rta_ate = 0.0
        tarefa = self._tarefa_rta
        self._tarefa_rta = None
        if tarefa is not None and tarefa is not asyncio.current_task():
            tarefa.cancel()
        await self._rta_encerrar()

    async def _rta_encerrar(self) -> None:
        self.rta_canal = None
        self.rta_bandas = None
        if self.conectado:
            try:
                await self.definir(ID_RTA_LIGA, 0)
            except Exception as e:
                self._log(f"Não foi possível desligar o RTA: {e}")
        await self._sel_soltar("rta")
        self._notificar_rta(None, None)

    async def _loop_rta(self) -> None:
        import time as _time
        pedido = quadro_rta_pedido()
        try:
            while self._ativo and self.conectado and _time.time() < self._rta_ate:
                ws = self._websocket
                if ws is None:
                    break
                await ws.send(pedido)
                await asyncio.sleep(self.intervalo_rta)
        except asyncio.CancelledError:
            return
        except Exception as e:
            self._log(f"Erro no laço do RTA: {e}")
        finally:
            if self._tarefa_rta is asyncio.current_task():
                self._tarefa_rta = None
        if self.rta_canal is not None:
            await self._rta_encerrar()

    def _checar_escrita_permitida(self) -> None:
        """Recusa escrever com firmware anterior ao 1.0.3 (sem exceção), enquanto o modelo não foi conferido ou se a mesa
        parece ser de outro modelo (este último o administrador pode liberar)."""
        if self.firmware == FIRMWARE_ANTIGO:
            raise MesaSomenteLeituraError(MOTIVO_FIRMWARE_ANTIGO)
        if not self.verificar_modelo or self.modelo_liberado:
            return
        if self.motivo_so_leitura:
            raise MesaSomenteLeituraError(self.motivo_so_leitura)
        if self.conectado and not self._modelo_verificado:
            raise MesaSomenteLeituraError("Conferindo o modelo da mesa. Espere um instante e tente de novo.")

    async def _verificar_modelo(self, ip: str) -> None:
        """Pede a página da mesa (HTTP comum, sem WebSocket) e decide se o painel pode escrever."""
        from painel.servidor import descoberta

        try:
            modelo = await descoberta.modelo_da_pagina(ip, descoberta.PORTA_HTTP, descoberta.TEMPO_HTTP)
        except Exception:  # a conferência nunca pode derrubar a conexão
            modelo = None
        if not self.conectado or ip != self.ip:
            return
        self.modelo_da_mesa = modelo
        self.motivo_so_leitura = motivo_modelo_desconhecido(modelo)
        self._modelo_verificado = True
        if self.motivo_so_leitura and not self.modelo_liberado:
            self._log(f"Mesa de outro modelo ({modelo}): o painel fica só olhando.")
        self._notificar_conexao(True)  # reenvia o status, agora com o aviso (ou sem)

    def liberar_modelo(self) -> None:
        """O administrador confirmou que pode escrever mesmo com o modelo diferente (vale até reiniciar)."""
        self.modelo_liberado = True
        self._notificar_conexao(self.conectado)

    async def definir(self, pid: int, valor: int, espelhar: bool = True, pre: int | None = None) -> None:
        """Define o valor de um parâmetro respeitando segurança e limite de taxa.

        Garante máx. ~20 msgs/s por ID, agrupando valores intermediários rápidos.
        Se espelhar=True, o parâmetro for do EQ Master L/R e o LINK L&R da mesa estiver ligado, escreve em ambos os lados.
        pre: se fornecido (0 ou 1), define explicitamente o bit 15 (PRE/POS) de um envio.
        """
        # Frequência do EQ: o bit 15 faz parte do valor (abaixo de 100 Hz = bit 15 + décimos de Hz), então vai como veio.

        # Envios AUX/FX: o bit 15 da palavra é o PRE/POS do envio (confirmado na mesa real em
        # 2026-11-13). Ao mexer só no nível, preserva o PRE/POS que a mesa já tem.
        # Inclui os envios dos retornos FX1/FX2 para os AUX (tipo "envio_aux<k>").
        pinfo_envio = obter_parametro(pid)
        eh_envio = (
            pinfo_envio is not None
            and pinfo_envio.tipo.startswith(("aux", "fx", "envio_aux"))
            and pinfo_envio.canal != "master"
        )
        # Solo: no firmware 1.0.3 o bit 15 dos IDs de solo é a fonte do fone (SYSTEM > PHONES: 1 = PRE, 0 = POST),
        # mapeado com o app oficial em 2026-12-18. Ligar ou desligar o solo não pode apagar o PRE do fone.
        eh_solo = pinfo_envio is not None and pinfo_envio.tipo in ("solo", "solo_a", "solo_b")
        eh_envio = eh_envio or eh_solo
        if eh_envio:
            if pre is not None:
                valor = (valor & 0x7FFF) | (0x8000 if pre else 0)
            else:
                atual_envio = self.estado.get(pid, 0)
                valor = (valor & 0x7FFF) | (atual_envio & 0x8000)

        # Validação estrita de segurança (Seção 4 do plano)
        validar_parametro(pid, valor & 0x7FFF if eh_envio else valor)

        self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
            raise MesaDesconectadaError("A mesa está desconectada: o comando não foi enviado.")

        # Com o LINK L&R ligado na mesa, o EQ dos dois lados anda junto. Desligado, vale só o lado pedido.
        if espelhar and self._link_main_ligado():
            if pid in IDS_EQ_MAIN_L_GRAVAVEIS:
                await self.definir(pid + OFFSET_MASTER_R, valor, espelhar=False)
            elif pid in IDS_EQ_MAIN_R_GRAVAVEIS:
                await self.definir(pid - OFFSET_MASTER_R, valor, espelhar=False)

        loop = asyncio.get_running_loop()
        agora = loop.time()
        ultimo = self._ultimo_envio.get(pid, 0.0)
        decorrido = agora - ultimo

        # Se já passou o tempo mínimo e não há envio agendado pendente, envia imediatamente
        if decorrido >= self.intervalo_min_envio and pid not in self._tarefas_agendadas:
            self._ultimo_envio[pid] = agora
            await self._enviar_escrita(pid, valor)
        else:
            # Coalesce: atualiza o último valor desejado para este ID
            self._valor_pendente[pid] = valor
            if pid not in self._tarefas_agendadas:
                espera = max(0.001, self.intervalo_min_envio - decorrido)
                tarefa = asyncio.create_task(self._executar_envio_agendado(pid, espera))
                self._tarefas_agendadas[pid] = tarefa

    async def _executar_envio_agendado(self, pid: int, espera: float) -> None:
        """Aguarda o intervalo mínimo de taxa e envia o valor final acumulado."""
        try:
            await asyncio.sleep(espera)
        except asyncio.CancelledError:
            return
        finally:
            self._tarefas_agendadas.pop(pid, None)

        valor_final = self._valor_pendente.pop(pid, None)
        if valor_final is not None:
            loop = asyncio.get_running_loop()
            self._ultimo_envio[pid] = loop.time()
            await self._enviar_escrita(pid, valor_final)

    async def _enviar_escrita(self, pid: int, valor: int) -> None:
        """Monta o quadro tipo 0x03 e transmite pelo WebSocket.

        Quando conectado, a atualização do estado e notificação ocorrem no
        recebimento do eco da mesa ('mover o fader no código gera eco e atualiza o estado').
        Se desconectado, atualiza o estado local diretamente.
        """
        if self.verificar_modelo and not self.modelo_liberado and self.conectado and (self.motivo_so_leitura or not self._modelo_verificado):
            self._log(f"Escrita em 0x{pid:04x} descartada: modelo da mesa não conferido ou diferente.")
            return
        if self.firmware == FIRMWARE_ANTIGO:
            self._log(f"Escrita em 0x{pid:04x} descartada: mesa com firmware anterior ao 1.0.3.")
            return
        if self._websocket is not None and self.conectado:
            try:
                quadro = quadro_set(pid, valor, validar=False)
                self._a_caminho[pid] = valor
                async with self._lock_envio:
                    await self._websocket.send(quadro)
                self.total_envios_escrita += 1
            except Exception as e:
                self._log(f"Falha ao enviar escrita para ID 0x{pid:04x}: {e}")
        else:
            antigo = self.estado.get(pid)
            self.estado[pid] = valor
            if antigo != valor:
                self._notificar_mudanca(pid, valor)

    # -----------------------------------------------------------------------
    # Recursos de Segurança de Áudio
    # -----------------------------------------------------------------------

    async def definir_suave(
        self,
        pid: int,
        valor_alvo: int,
        duracao_ms: int = 500,
        passos: int = 10,
    ) -> None:
        """Altera um parâmetro em rampa suave se o salto for maior que 25%.

        Regra de Segurança:
        "Fader: ao mover mais de ~25% de uma vez (ex.: carregar cena), subir em rampa, não de uma vez."
        Faixa do fader: 0..1300. 25% = 325 unidades.
        """
        validar_parametro(pid, valor_alvo)
        valor_atual = self.estado.get(pid, 0)
        diferenca = abs(valor_alvo - valor_atual)

        LIMIAR_25_PCT = 325  # 25% de 1300

        pinfo = obter_parametro(pid)
        eh_fader = pinfo is not None and pinfo.tipo == "fader"

        # Se for fader e a variação for maior que 25%, faz rampa linear
        if eh_fader and diferenca > LIMIAR_25_PCT:
            intervalo_passo = (duracao_ms / 1000.0) / max(1, passos)
            for i in range(1, passos + 1):
                fator = i / float(passos)
                valor_intermed = int(round(valor_atual + (valor_alvo - valor_atual) * fator))
                await self.definir(pid, valor_intermed)
                await asyncio.sleep(intervalo_passo)
        else:
            await self.definir(pid, valor_alvo)

    async def silenciar_tudo(self) -> None:
        """Botão de segurança 'Silenciar tudo': aciona mute em todos os 24 canais e no Master.

        Regra de Segurança:
        "Botão visível 'Silenciar tudo' (mute geral), com confirmação para desfazer."
        Mute confirmado na mesa real: 0 = mutado, 1 = aberto.
        """
        self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
            raise MesaDesconectadaError("A mesa está desconectada: o comando não foi enviado.")
        self._log("Acionando SILENCIAR TUDO (mute geral)...")
        ids = [obter_id(c, "mute") for c in range(1, TOTAL_CANAIS + 1)]
        ids += [obter_id("master", "mute_l"), obter_id("master", "mute_r")]

        # REVISÃO (Claude): guarda o mute de cada canal ANTES de silenciar, para
        # que "desfazer" devolva exatamente o que estava (canais que o operador
        # já tinha mutado continuam mutados). Não sobrescreve se já silenciado.
        if getattr(self, "_mutes_antes_silenciar", None) is None:
            # Sem leitura real do canal, o "antes" é tratado como mutado (o mais seguro).
            self._mutes_antes_silenciar = {
                pid: (self.estado.get(pid, MUTE_MUTADO) if pid in self.conhecidos else MUTE_MUTADO)
                for pid in ids
            }

        self._silencios += 1
        for pid in ids:
            await self.definir(pid, MUTE_MUTADO)

    async def desmutar_tudo(self) -> None:
        """Desfaz o "Silenciar tudo", devolvendo cada mute ao valor anterior.

        Se não houve um "Silenciar tudo" nesta sessão, não faz nada: abrir todos
        os canais de uma vez poderia soltar ruído ou microfonia.
        """
        anteriores = getattr(self, "_mutes_antes_silenciar", None)
        if anteriores is None:
            self._log("Desmutar tudo ignorado: não há um 'Silenciar tudo' para desfazer.")
            return
        self._log("Desfazendo 'Silenciar tudo' (restaura os mutes anteriores)...")
        for pid, valor in anteriores.items():
            await self.definir(pid, valor)
        self._mutes_antes_silenciar = None

    def _esperado(self, pid: int, padrao: int = 0) -> int:
        """O valor que a mesa vai ter: o que ainda está na fila ou a caminho vale mais que o último lido."""
        for fonte in (self._valor_pendente, self._a_caminho, self.estado):
            if pid in fonte:
                return fonte[pid]
        return padrao

    async def alternar_48v(self, canal: int, ligar: bool, confirmacao: bool = False) -> None:
        """Executa a sequência de comutação de Phantom Power (48V) no servidor.

        Regra de Segurança (Task 5):
        - Para ligar: exige confirmacao=True ("Confirmo que o microfone é condensador").
        - Sequência no servidor:
          1. Lê o mute atual do canal (0x004A + off).
          2. Muta o canal (0) por segurança.
          3. Aguarda 1 segundo.
          4. Altera o 48V (1 se ligar, 0 se desligar).
          5. Se ligando: aguarda 3 segundos para estabilização de transientes.
          6. Reabre o canal (1) somente se ele estava aberto antes.
        - Para desligar: não exige confirmação; muta o canal por 1s antes de desligar,
          e reabre ao final se estava aberto antes.
        - Se a mesa desconectar durante qualquer etapa da sequência, o canal permanece MUTADO.
        """
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido. Deve ser entre 1 e {TOTAL_CANAIS}.")

        if ligar and not confirmacao:
            raise ValueError("Confirmação obrigatória: marque a caixa confirmando microfone condensador.")

        self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
            raise MesaDesconectadaError("A mesa está desconectada: a sequência de 48V não foi iniciada.")

        id_mute = obter_id(canal, "mute")
        id_48v = obter_id(canal, "48v")

        # 1. Lê o mute atual do canal, contando o toque que ainda está a caminho da mesa
        estava_aberto = (self._esperado(id_mute, MUTE_MUTADO) == MUTE_ABERTO)

        self._log(f"Iniciando sequência 48V ({'ligar' if ligar else 'desligar'}) para Canal {canal} (estava_aberto={estava_aberto})")

        # 2. Muta o canal por segurança
        silencios = self._silencios
        await self.definir(id_mute, MUTE_MUTADO)

        # 3. Espera 1 segundo
        await asyncio.sleep(1.0)

        # Se desconectou durante o sleep, interrompe deixando o canal mutado
        self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
            raise MesaDesconectadaError("Mesa desconectou durante a sequência de 48V. O canal permanece mutado.")

        # 4. Altera o 48V
        await self.definir(id_48v, 1 if ligar else 0)

        # 5. Se ligando, espera 3 segundos
        if ligar:
            await asyncio.sleep(3.0)
            self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
                raise MesaDesconectadaError("Mesa desconectou durante a espera de estabilização do 48V. O canal permanece mutado.")

        # 6. Reabre o canal só se estava aberto antes
        if estava_aberto and self._silencios != silencios:
            # 'Silenciar tudo' durante a troca: o canal fica mudo e só o desfazer o reabre
            if self._mutes_antes_silenciar is not None:
                self._mutes_antes_silenciar[id_mute] = MUTE_ABERTO
        elif estava_aberto:
            await self.definir(id_mute, MUTE_ABERTO)

        self._log(f"Sequência 48V concluída para Canal {canal}.")

    def _link_main_ligado(self) -> bool:
        """LINK L&R do Master ligado na mesa (bit 4 da máscara; os bits 0 a 3 são os pares de AUX)."""
        return bool((self.estado.get(ID_LINK_MAIN) or 0) & BIT_LINK_MAIN)

    async def zerar_ganhos_eq_master(self, lado: str = "lr") -> None:
        """Restaura o ganho das 7 bandas do EQ Master para 500 (0.0 dB): lado "l", "r" ou "lr" (os dois)."""
        if lado not in ("lr", "l", "r"):
            raise ValueError(f"Lado {lado!r} inválido (use l, r ou lr).")
        for b in range(1, NUM_BANDAS_EQ_MASTER + 1):
            id_l = BASE_MASTER_EQ_L_BANDA + 4 * (b - 1) + 2
            if "l" in lado:
                await self.definir(id_l, EQ_GANHO_ZERO)
            if "r" in lado:
                await self.definir(id_l + OFFSET_MASTER_R, EQ_GANHO_ZERO)

    # -----------------------------------------------------------------------
    # Consultas de Estado
    # -----------------------------------------------------------------------

    def obter(self, pid: int) -> Optional[int]:
        """Retorna o valor atual de um parâmetro do estado em memória."""
        return self.estado.get(pid)

    def obter_canal(self, canal: int) -> Dict[str, Any]:
        """Retorna dicionário com todos os parâmetros do canal solicitado."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        res = {
            "48v": self.estado.get(obter_id(canal, "48v"), 0),
            "gate": self.estado.get(obter_id(canal, "gate"), 0),
            "gate_threshold": self.estado.get(obter_id(canal, "gate_threshold"), 80),
            "gate_threshold_db": gate_threshold_para_db(self.estado.get(obter_id(canal, "gate_threshold"), 80)),
            "fase": self.estado.get(obter_id(canal, "fase"), 1),
            "compressor": self.estado.get(obter_id(canal, "compressor"), 0),
            "comp_ratio": self.estado.get(obter_id(canal, "comp_ratio"), 100),
            "comp_ratio_texto": comp_ratio_para_texto(self.estado.get(obter_id(canal, "comp_ratio"), 100)),
            "comp_attack": self.estado.get(obter_id(canal, "comp_attack"), 100),
            "comp_release": self.estado.get(obter_id(canal, "comp_release"), 5000),
            "comp_threshold": self.estado.get(obter_id(canal, "comp_threshold"), 0),
            "comp_threshold_db": comp_threshold_para_db(self.estado.get(obter_id(canal, "comp_threshold"), 0)),
            "comp_ganho": self.estado.get(obter_id(canal, "comp_ganho"), 1200),
            "atraso": self.estado.get(obter_id(canal, "atraso"), 0),
            "ganho": self.estado.get(obter_id(canal, "ganho"), 0),
            "mute": self.estado.get(obter_id(canal, "mute"), 0),
            "pan": self.estado.get(obter_id(canal, "pan"), 100),
            "fader": self.estado.get(obter_id(canal, "fader"), 0),
            "main_l": self.estado.get(obter_id(canal, "main_l"), 1200),
            "main_r": self.estado.get(obter_id(canal, "main_r"), 1200),
            "fx1": self.estado.get(obter_id(canal, "fx1"), 0),
            "fx2": self.estado.get(obter_id(canal, "fx2"), 0),
            "solo_1": self.estado.get(obter_id(canal, "solo1"), 0),
            "solo_2": self.estado.get(obter_id(canal, "solo2"), 0),
        }
        for k in range(1, 9):
            res[f"aux{k}"] = self.estado.get(obter_id(canal, f"aux{k}"), 0)
        return res

    def obter_compressor_canal(self, canal: int) -> Dict[str, Any]:
        """Retorna o estado consolidado do compressor do canal 1..24."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        offset = PASSO_CANAL * (canal - 1)
        ligado = bool(self.estado.get(BASE_COMPRESSOR + offset, 0))
        ratio_raw = self.estado.get(BASE_COMP_RATIO + offset, 100)
        attack_raw = self.estado.get(BASE_COMP_ATTACK + offset, 100)
        release_raw = self.estado.get(BASE_COMP_RELEASE + offset, 5000)
        thresh_raw = self.estado.get(BASE_COMP_THRESHOLD + offset, 0)
        ganho_raw = self.estado.get(BASE_COMP_GANHO + offset, 1200)
        return {
            "canal": canal,
            "ligado": ligado,
            "ratio_raw": ratio_raw,
            "ratio_texto": comp_ratio_para_texto(ratio_raw),
            "attack_raw": attack_raw,
            "attack_ms": round(attack_raw / 10.0, 1),
            "release_raw": release_raw,
            "release_ms": round(release_raw / 10.0, 1),
            "threshold_raw": thresh_raw,
            "threshold_db": comp_threshold_para_db(thresh_raw),
            "ganho_raw": ganho_raw,
            "ganho_db": round((ganho_raw - 1200) / 10.0, 1),
        }

    def obter_gate_canal(self, canal: int) -> Dict[str, Any]:
        """Retorna o estado consolidado do gate de ruído do canal 1..24."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        offset = PASSO_CANAL * (canal - 1)
        ligado = bool(self.estado.get(BASE_GATE + offset, 0))
        thresh_raw = self.estado.get(BASE_GATE_THRESHOLD + offset, 80)
        return {
            "canal": canal,
            "ligado": ligado,
            "threshold_raw": thresh_raw,
            "threshold_db": gate_threshold_para_db(thresh_raw),
        }

    def obter_eq_master(self) -> Dict[str, Any]:
        """Retorna o estado consolidado do Equalizador da Saída Master (L & R)."""
        bandas = []
        for b in range(1, NUM_BANDAS_EQ_MASTER + 1):
            off_b = 4 * (b - 1)
            id_t = BASE_MASTER_EQ_L_BANDA + off_b
            id_f = BASE_MASTER_EQ_L_BANDA + off_b + 1
            id_g = BASE_MASTER_EQ_L_BANDA + off_b + 2
            id_q = BASE_MASTER_EQ_L_BANDA + off_b + 3
            raw_freq = self.estado.get(id_f, 1000)
            raw_ganho = self.estado.get(id_g, 500)
            raw_q = self.estado.get(id_q, 100)
            bandas.append({
                "banda": b,
                "tipo": self.estado.get(id_t, 0),
                "freq_hz": eq_freq_para_hz(raw_freq),
                "ganho_db": eq_ganho_para_db(raw_ganho),
                "ganho_raw": raw_ganho,
                "q": eq_q_para_fator(raw_q),
            })
        return {
            "bypass": self.estado.get(ID_MASTER_EQ_L_BYPASS, 1),
            "delay_raw": self.estado.get(ID_MASTER_EQ_L_DELAY, 0),
            "hp_hz": eq_freq_para_hz(self.estado.get(ID_MASTER_EQ_L_HP, 20)),
            "lp_hz": eq_freq_para_hz(self.estado.get(ID_MASTER_EQ_L_LP, 20000)),
            "bandas": bandas,
        }

    def obter_eq_canal(self, canal: int) -> Dict[str, Any]:
        """Retorna o estado consolidado do Equalizador do canal 1..24."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        offset = PASSO_CANAL * (canal - 1)
        id_hp = BASE_CANAL_HP_FREQ + offset
        raw_hp = self.estado.get(id_hp, 20)

        bandas = []
        for b in range(1, NUM_BANDAS_EQ_CANAL + 1):
            base_b = BASE_CANAL_EQ_BANDA + 4 * (b - 1) + offset
            id_t = base_b
            id_f = base_b + 1
            id_g = base_b + 2
            id_q = base_b + 3
            raw_freq = self.estado.get(id_f, 1000)
            raw_ganho = self.estado.get(id_g, 500)
            raw_q = self.estado.get(id_q, 100)
            bandas.append({
                "banda": b,
                "tipo": self.estado.get(id_t, 0),
                "freq_hz": eq_freq_para_hz(raw_freq),
                "freq_raw": raw_freq,
                "desligado": False,  # o bit 15 é parte da frequência (décimos de Hz), não "banda desligada"
                "ganho_db": eq_ganho_para_db(raw_ganho),
                "ganho_raw": raw_ganho,
                "q": eq_q_para_fator(raw_q),
                "q_raw": raw_q,
            })
        return {
            "canal": canal,
            "hp_hz": eq_freq_para_hz(raw_hp),
            "hp_raw": raw_hp,
            "bandas": bandas,
        }

    async def zerar_ganhos_eq_canal(self, canal: int) -> None:
        """Restaura o ganho das 5 bandas do Equalizador do canal para 0.0 dB (500)."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        offset = PASSO_CANAL * (canal - 1)
        for b in range(1, NUM_BANDAS_EQ_CANAL + 1):
            id_g = BASE_CANAL_EQ_BANDA + 4 * (b - 1) + 2 + offset
            await self.definir(id_g, EQ_GANHO_ZERO)

    def obter_master(self) -> Dict[str, int]:
        """Retorna dicionário com os parâmetros do Master L/R."""
        return {
            "fader_l": self.estado.get(obter_id("master", "fader_l"), 0),
            "fader_r": self.estado.get(obter_id("master", "fader_r"), 0),
            "mute_l": self.estado.get(obter_id("master", "mute_l"), 0),
            "mute_r": self.estado.get(obter_id("master", "mute_r"), 0),
        }

    def estado_lido(self) -> bool:
        """True quando faders e mutes de todos os canais e do Master já foram lidos da mesa."""
        return len(self.ids_nao_lidos()) == 0

    def ids_nao_lidos(self) -> list:
        """IDs de fader e mute (canais 1..24 e Master) ainda não lidos da mesa."""
        essenciais = []
        for canal in range(1, TOTAL_CANAIS + 1):
            essenciais.append(obter_id(canal, "fader"))
            essenciais.append(obter_id(canal, "mute"))
        essenciais += [obter_id("master", "fader_l"), obter_id("master", "fader_r"),
                       obter_id("master", "mute_l"), obter_id("master", "mute_r")]
        return [pid for pid in essenciais if pid not in self.conhecidos]

    def obter_estado_completo(self) -> Dict[int, int]:
        """Retorna uma cópia do estado em memória de todos os parâmetros."""
        return dict(self.estado)

    # -----------------------------------------------------------------------
    # DCA e Grupos de Mute (Controle de Grupos e Read-Modify-Write de Máscaras)
    # -----------------------------------------------------------------------

    @staticmethod
    def canais_na_mascara(mask_low: int, mask_high: int) -> List[int]:
        """Decodifica as máscaras de bits dos canais 1..16 e 17..24 em lista de canais."""
        canais = []
        for c in range(1, 17):
            if (mask_low or 0) & (1 << (c - 1)):
                canais.append(c)
        for c in range(17, 25):
            if (mask_high or 0) & (1 << (c - 17)):
                canais.append(c)
        return canais

    def obter_dca(self, dca_num: int) -> Dict[str, Any]:
        """Retorna os dados do Grupo DCA especificado (1..4)."""
        if not (1 <= dca_num <= NUM_DCAS):
            raise ValueError(f"DCA {dca_num} inválido (1..{NUM_DCAS}).")
        base_k = BASE_DCA + PASSO_DCA * (dca_num - 1)
        id_liga = BASE_DCA_LIGA + PASSO_DCA * (dca_num - 1)
        id_f = base_k + OFFSET_DCA_FADER
        id_mlow = base_k + OFFSET_DCA_MASK_LOW
        id_mhigh = base_k + OFFSET_DCA_MASK_HIGH

        liga_val = self.estado.get(id_liga, 1)
        fader_val = self.estado.get(id_f, 0)
        mlow_val = self._mascaras_pendentes.get(id_mlow, self.estado.get(id_mlow, 0))
        mhigh_val = self._mascaras_pendentes.get(id_mhigh, self.estado.get(id_mhigh, 0))
        canais = self.canais_na_mascara(mlow_val, mhigh_val)

        return {
            "dca": dca_num,
            "ligado": bool(liga_val),
            "fader": fader_val,
            "fader_pct": fader_para_porcentagem(fader_val),
            "fader_db": fader_para_db(fader_val),
            "mask_low": mlow_val,
            "mask_high": mhigh_val,
            "canais": canais,
            "total_canais": len(canais),
        }

    async def definir_liga_dca(self, dca_num: int, ligado: bool) -> None:
        """Liga ou desliga o Grupo DCA especificado (0=desligado/OFF, 1=ligado/ON)."""
        if not (1 <= dca_num <= NUM_DCAS):
            raise ValueError(f"DCA {dca_num} inválido (1..{NUM_DCAS}).")
        id_liga = BASE_DCA_LIGA + PASSO_DCA * (dca_num - 1)
        await self.definir(id_liga, 1 if ligado else 0)

    def obter_todos_dcas(self) -> List[Dict[str, Any]]:
        """Retorna a lista com o estado dos 4 Grupos DCA."""
        return [self.obter_dca(k) for k in range(1, NUM_DCAS + 1)]

    async def alternar_canal_dca(self, dca_num: int, canal: int, incluir: Optional[bool] = None) -> bool:
        """Adiciona ou remove um canal de um Grupo DCA via read-modify-write protegido por lock.

        Preserva todos os bits de canais vizinhos e evita race condition de cliques rápidos.
        """
        if not (1 <= dca_num <= NUM_DCAS):
            raise ValueError(f"DCA {dca_num} inválido (1..{NUM_DCAS}).")
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")

        base_k = BASE_DCA + PASSO_DCA * (dca_num - 1)
        if 1 <= canal <= 16:
            pid = base_k + OFFSET_DCA_MASK_LOW
            bit = canal - 1
        else:
            pid = base_k + OFFSET_DCA_MASK_HIGH
            bit = canal - 17

        mascara_bit = 1 << bit

        async with self._lock_mascara:
            valor_atual = self._mascaras_pendentes.get(pid, self.estado.get(pid, 0))
            pertence_atual = bool(valor_atual & mascara_bit)

            novo_pertence = (not pertence_atual) if incluir is None else bool(incluir)
            if novo_pertence == pertence_atual:
                return novo_pertence

            if novo_pertence:
                novo_valor = valor_atual | mascara_bit
            else:
                novo_valor = valor_atual & (~mascara_bit)

            self._mascaras_pendentes[pid] = novo_valor
            await self.definir(pid, novo_valor)
            return novo_pertence

    async def limpar_canais_dca(self, dca_num: int) -> None:
        """Desmarca todos os canais associados ao Grupo DCA especificado."""
        if not (1 <= dca_num <= NUM_DCAS):
            raise ValueError(f"DCA {dca_num} inválido (1..{NUM_DCAS}).")
        base_k = BASE_DCA + PASSO_DCA * (dca_num - 1)
        id_mlow = base_k + OFFSET_DCA_MASK_LOW
        id_mhigh = base_k + OFFSET_DCA_MASK_HIGH
        async with self._lock_mascara:
            self._mascaras_pendentes[id_mlow] = 0
            self._mascaras_pendentes[id_mhigh] = 0
            await self.definir(id_mlow, 0)
            await self.definir(id_mhigh, 0)

    def obter_mute_group(self, grupo_num: int) -> Dict[str, Any]:
        """Retorna os dados do Grupo de Mute especificado (1..4)."""
        if not (1 <= grupo_num <= NUM_MUTE_GROUPS):
            raise ValueError(f"Grupo de Mute {grupo_num} inválido (1..{NUM_MUTE_GROUPS}).")
        base_k = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (grupo_num - 1)
        id_ativar = BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (grupo_num - 1)
        id_mlow = base_k + OFFSET_MUTE_GROUP_MASK_LOW
        id_mhigh = base_k + OFFSET_MUTE_GROUP_MASK_HIGH

        ativar_val = self.estado.get(id_ativar, 0)
        mlow_val = self._mascaras_pendentes.get(id_mlow, self.estado.get(id_mlow, 0))
        mhigh_val = self._mascaras_pendentes.get(id_mhigh, self.estado.get(id_mhigh, 0))
        canais = self.canais_na_mascara(mlow_val, mhigh_val)

        return {
            "grupo": grupo_num,
            "ativo": bool(ativar_val),
            "mask_low": mlow_val,
            "mask_high": mhigh_val,
            "canais": canais,
            "total_canais": len(canais),
        }

    async def definir_ativar_mute_group(self, grupo_num: int, ativo: bool) -> None:
        """Ativa ou desativa o Grupo de Mute especificado (0=inativo, 1=ativo/mutado)."""
        if not (1 <= grupo_num <= NUM_MUTE_GROUPS):
            raise ValueError(f"Grupo de Mute {grupo_num} inválido (1..{NUM_MUTE_GROUPS}).")
        id_ativar = BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (grupo_num - 1)
        await self.definir(id_ativar, 1 if ativo else 0)

    def obter_todos_mute_groups(self) -> List[Dict[str, Any]]:
        """Retorna a lista com o estado dos 4 Grupos de Mute."""
        return [self.obter_mute_group(k) for k in range(1, NUM_MUTE_GROUPS + 1)]

    async def alternar_canal_mute_group(self, grupo_num: int, canal: int, incluir: Optional[bool] = None) -> bool:
        """Adiciona ou remove um canal de um Grupo de Mute via read-modify-write protegido por lock.

        Preserva todos os bits de canais vizinhos e evita race condition de cliques rápidos.
        """
        if not (1 <= grupo_num <= NUM_MUTE_GROUPS):
            raise ValueError(f"Grupo de Mute {grupo_num} inválido (1..{NUM_MUTE_GROUPS}).")
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")

        base_k = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (grupo_num - 1)
        if 1 <= canal <= 16:
            pid = base_k + OFFSET_MUTE_GROUP_MASK_LOW
            bit = canal - 1
        else:
            pid = base_k + OFFSET_MUTE_GROUP_MASK_HIGH
            bit = canal - 17

        mascara_bit = 1 << bit

        async with self._lock_mascara:
            valor_atual = self._mascaras_pendentes.get(pid, self.estado.get(pid, 0))
            pertence_atual = bool(valor_atual & mascara_bit)

            novo_pertence = (not pertence_atual) if incluir is None else bool(incluir)
            if novo_pertence == pertence_atual:
                return novo_pertence

            if novo_pertence:
                novo_valor = valor_atual | mascara_bit
            else:
                novo_valor = valor_atual & (~mascara_bit)

            self._mascaras_pendentes[pid] = novo_valor
            await self.definir(pid, novo_valor)
            return novo_pertence

    async def limpar_canais_mute_group(self, grupo_num: int) -> None:
        """Desmarca todos os canais associados ao Grupo de Mute especificado."""
        if not (1 <= grupo_num <= NUM_MUTE_GROUPS):
            raise ValueError(f"Grupo de Mute {grupo_num} inválido (1..{NUM_MUTE_GROUPS}).")
        base_k = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (grupo_num - 1)
        id_mlow = base_k + OFFSET_MUTE_GROUP_MASK_LOW
        id_mhigh = base_k + OFFSET_MUTE_GROUP_MASK_HIGH
        async with self._lock_mascara:
            self._mascaras_pendentes[id_mlow] = 0
            self._mascaras_pendentes[id_mhigh] = 0
            await self.definir(id_mlow, 0)
            await self.definir(id_mhigh, 0)

    # -----------------------------------------------------------------------
    # Mídia & Gravação (USB Player, Gravador, Bluetooth e Coaxial)
    # -----------------------------------------------------------------------

    async def enviar_comando_media(self, comando: str) -> bytes:
        """Envia um comando de transporte de mídia (tipo 0xF2) para a mesa.

        Comandos suportados: play_pause, proximo, anterior, loop,
        nav_voltar, nav_pgup, nav_pgdn, refresh, gravar_iniciar, gravar_parar.
        """
        quadro = quadro_media(comando)
        # REVISÃO (Claude): sem conexão, não finge sucesso (mesma regra de definir()).
        self._checar_escrita_permitida()
        if not self.conectado and not self.permitir_estado_local:
            raise MesaDesconectadaError("A mesa está desconectada: o comando de mídia não foi enviado.")
        if self._websocket is not None and self.conectado:
            try:
                async with self._lock_envio:
                    await self._websocket.send(quadro)
                self.total_envios_escrita += 1
                self._log(f"Comando de mídia enviado para a mesa: '{comando}' (quadro={quadro.hex()})")
            except Exception as e:
                self._log(f"Falha ao enviar comando de mídia '{comando}': {e}")
                raise
        else:
            self._log(f"Comando de mídia simulado localmente (modo de testes): '{comando}'")
        return quadro

    # -----------------------------------------------------------------------
    # Medidores de Nível Reais (VU)
    # -----------------------------------------------------------------------

    TIMEOUT_RESPOSTA_MEDIDORES = 0.4  # Sem resposta por >400 ms (4 ciclos de 100 ms), zera medidores

    def nivel_canal(self, canal: int) -> int:
        """Devolve o byte de nível do canal (181 = sem sinal).

        Regra confirmada na mesa real:
        - ID = 0x0002 + (canal - 1) // 2
        - canal ímpar = byte baixo (v & 0xFF)
        - canal par = byte alto ((v >> 8) & 0xFF)
        Se a mesa estiver desconectada ou não responder, devolve 181 (sem sinal).
        """
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        if not self.conectado and not self.permitir_estado_local:
            return BYTE_SEM_SINAL
        import time as _time
        if self.conectado and (_time.time() - self._tempo_ultima_resposta_medidores > self.TIMEOUT_RESPOSTA_MEDIDORES):
            return BYTE_SEM_SINAL

        pid = id_medidor_canal(canal)
        v = self.medidores.get(pid)
        return extrair_byte_canal(v, canal)

    def nivel_aux(self, k: int) -> int:
        """Byte de nível do AUX k (1..8); 181 = sem sinal. Dois AUX por ID (ímpar = byte baixo)."""
        if not self.conectado and not self.permitir_estado_local:
            return BYTE_SEM_SINAL
        import time as _time
        if self.conectado and (_time.time() - self._tempo_ultima_resposta_medidores > self.TIMEOUT_RESPOSTA_MEDIDORES):
            return BYTE_SEM_SINAL
        return extrair_byte_canal(self.medidores.get(id_medidor_aux(k)), k)

    def nivel_fx(self, n: int) -> int:
        """Byte de nível do retorno FX n (1..2); 181 = sem sinal. Usa o maior entre os dois bytes."""
        if not self.conectado and not self.permitir_estado_local:
            return BYTE_SEM_SINAL
        import time as _time
        if self.conectado and (_time.time() - self._tempo_ultima_resposta_medidores > self.TIMEOUT_RESPOSTA_MEDIDORES):
            return BYTE_SEM_SINAL
        return max(extrair_bytes_digi(self.medidores.get(id_medidor_fx(n))))

    def nivel_master(self) -> Tuple[int, int]:
        """Bytes (L, R) do medidor do Master (ID 0x002F); 181 = sem sinal."""
        if not self.conectado and not self.permitir_estado_local:
            return (BYTE_SEM_SINAL, BYTE_SEM_SINAL)
        import time as _time
        if self.conectado and (_time.time() - self._tempo_ultima_resposta_medidores > self.TIMEOUT_RESPOSTA_MEDIDORES):
            return (BYTE_SEM_SINAL, BYTE_SEM_SINAL)
        return extrair_bytes_digi(self.medidores.get(ID_MEDIDOR_MASTER))

    def nivel_digi(self) -> Tuple[int, int]:
        """Devolve os bytes (L, R) do canal digital DIGI (ID 0x000E).

        Se desconectado ou sem resposta recente, devolve (181, 181).
        """
        if not self.conectado and not self.permitir_estado_local:
            return (BYTE_SEM_SINAL, BYTE_SEM_SINAL)
        import time as _time
        if self.conectado and (_time.time() - self._tempo_ultima_resposta_medidores > self.TIMEOUT_RESPOSTA_MEDIDORES):
            return (BYTE_SEM_SINAL, BYTE_SEM_SINAL)

        v = self.medidores.get(ID_MEDIDOR_DIGI)
        return extrair_bytes_digi(v)

    def obter_medidores_normalizados(self) -> Dict[str, Any]:
        """Retorna os níveis normalizados (0.0..1.0) para todos os canais e DIGI.

        Formato da API WebSocket:
        {"canais": {"1": 0.42, ..., "24": 0.0}, "digi": [0.3, 0.3], "aux": {"1": 0.2, ..., "8": 0.0}}
        """
        canais_dict = {
            str(c): normalizar_nivel(self.nivel_canal(c))
            for c in range(1, TOTAL_CANAIS + 1)
        }
        digi_l, digi_r = self.nivel_digi()
        return {
            "canais": canais_dict,
            "digi": [normalizar_nivel(digi_l), normalizar_nivel(digi_r)],
            "aux": {str(k): normalizar_nivel(self.nivel_aux(k)) for k in range(1, 9)},
            "master": [normalizar_nivel(b) for b in self.nivel_master()],
            "fx": {str(n): normalizar_nivel(self.nivel_fx(n)) for n in (1, 2)},
            # dB sem o corte de −30 dB da barrinha, para o desenho do gate: CH 1 a 24 e, por último, o DIGI.
            "nivel_db": [int(byte_para_db(b)) for b in (*(self.nivel_canal(c) for c in range(1, TOTAL_CANAIS + 1)), max(digi_l, digi_r))],
        }
