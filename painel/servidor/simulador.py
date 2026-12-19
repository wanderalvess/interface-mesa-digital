"""Simulador da mesa digital Duonn AXIOS 24S (WebSocket).

Implementação da Etapa 2 do plano de desenvolvimento:
- Servidor WebSocket local que emula a mesa física sem necessidade de hardware.
- Valida CRC-16/MODBUS em todos os quadros recebidos.
- Responde ao batimento (keep-alive) periódico tipo 0x06 com resposta oficial (80 0b 06 00...00 63f5).
- Desconecta clientes mudos que não enviam batimento dentro do tempo limite (~5 s).
- Ecoa comandos de escrita (tipo 0x03) de volta ao cliente, atualizando o estado em memória.
- Responde a consultas de leitura (tipo 0x06) emitindo quadros de estado tipo 0x25 (# TODO-CONFIRMAR).
- Permite simular alterações físicas na mesa via método `alterar_parametro` (emite tipo 0x25).
- Garante política de cliente único (uma nova conexão derruba a anterior, reproduzindo a mesa real).
"""

from __future__ import annotations

import argparse
import asyncio
import functools
import logging
from typing import Any, Callable, Dict, List, Optional, Tuple, Union

import websockets
from websockets.exceptions import ConnectionClosed

from painel.servidor.protocolo import (
    BASE_ROTEAMENTO_ENTRADA,
    BASE_ROTEAMENTO_SAIDA,
    BASE_REC_IN,
    BASE_REC_OUT,
    BYTE_SEM_SINAL,
    ID_MEDIDOR_DIGI,
    IDS_MEDIDORES,
    BYTE_ZERO_DB,
    ID_CANAL_SELECIONADO,
    ID_REDUCAO_GANHO,
    IDS_MEDIDORES_LEITURA,
    VALOR_MEDIDOR_SEM_SINAL,
    eh_id_medidor,
    eh_id_permitido,
    id_medidor_canal,
    ler_quadros,
    obter_parametro,
    obter_todos_ids,
    quadro_mudanca,
    quadro_resposta_leitura,
    quadro_resposta_batimento,
    validar_crc,
    validar_parametro,
    TIPO_CONSULTA,
    TIPO_ESCRITA,
    TIPO_MUDANCA,
)

logger = logging.getLogger("simulador_mesa")


@functools.lru_cache(maxsize=None)
def _ids_dinamica(canal: Union[int, str]) -> Dict[str, int]:
    """Tipo -> ID do gate e do compressor de um canal (no DIGI, o lado L)."""
    ids: Dict[str, int] = {}
    for pid in obter_todos_ids():
        info = obter_parametro(pid)
        if info is not None and info.canal == canal and info.tipo.startswith(("gate", "comp")):
            ids.setdefault(info.tipo, pid)
    return ids


class SimuladorMesa:
    """Emulador de WebSocket da mesa AXIOS 24S para testes e desenvolvimento."""

    def __init__(
        self,
        host: str = "127.0.0.1",
        porta: int = 8088,
        timeout_batimento: Optional[float] = 5.0,
        verbose: bool = False,
    ):
        self.host = host
        self.porta = porta
        self.timeout_batimento = timeout_batimento
        self.verbose = verbose

        # Estado em memória de todos os parâmetros conhecidos
        self.estado: Dict[int, int] = {}
        # Medidores de nível reais (VU) — IDs 0x0002..0x000E (padrão: 0xB5B5 = sem sinal)
        self.medidores: Dict[int, int] = {}
        self.responder_medidores: bool = True
        self._inicializar_estado_padrao()

        # Controle de conexão (único cliente por vez)
        self.cliente_ativo: Optional[Any] = None
        self._ultimo_batimento: float = 0.0
        self._servidor: Optional[Any] = None
        self._tarefas_em_execucao: set[asyncio.Task] = set()

        # Callbacks para instrumentação em testes
        self.ao_receber_escrita: Optional[Callable[[int, int], None]] = None
        self.ao_conectar: Optional[Callable[[Any], None]] = None
        self.ao_desconectar: Optional[Callable[[Any], None]] = None

        # Contadores para testes/diagnóstico
        self.total_escritas: int = 0
        self.total_batimentos: int = 0
        self.total_consultas: int = 0
        self.total_crc_invalidos: int = 0

    @staticmethod
    def _valor_inicial_novos_ids(pinfo) -> Optional[int]:
        """Valores iniciais coerentes para AUX master, DIGI, FX, compressor da saída e origem (None = regra geral)."""
        canal, tipo = pinfo.canal, pinfo.tipo
        if tipo.startswith("comp_saida_"):
            return {"on": 1, "ratio": 100, "attack": 100, "release": 5000,
                    "threshold": 0, "gain": 1200}.get(tipo[len("comp_saida_"):])
        if tipo == "origem":
            return 1  # entrada analógica
        if tipo == "gerador":
            # Fábrica do SIGNAL: desligado, sem modo, 1 kHz, -40 dB, todos os destinos marcados.
            return {"GERADOR_LIGA": 0, "GERADOR_MODO": 0, "GERADOR_FREQ": 1000, "GERADOR_VOLUME": 800}.get(pinfo.nome, 1200)
        if tipo == "roteamento":
            # Fábrica: identidade (canal lógico n recebe o físico n; saída física n leva o lógico n).
            base = {"rot_entrada": BASE_ROTEAMENTO_ENTRADA, "rot_saida": BASE_ROTEAMENTO_SAIDA, "rec_in": BASE_REC_IN, "rec_out": BASE_REC_OUT}[canal]
            return pinfo.id - base + 1
        if not isinstance(canal, str):
            return None
        if canal.startswith("auxm"):
            if tipo == "fader":
                return 0
            if tipo == "mute":
                return 1
            if tipo == "comp_on":
                return 1
            if tipo == "comp_ratio":
                return 100
            if tipo == "comp_attack":
                return 100
            if tipo == "comp_release":
                return 5000
            if tipo == "comp_threshold":
                return 0
            if tipo == "comp_gain":
                return 1200
            if tipo == "geq_ganho":
                return 500
            if tipo == "geq_on":
                return 1
            if tipo in ("solo_a", "solo_b"):
                return 0
            return None
        if canal == "digi":
            return 1183 if tipo == "fader" else (1 if tipo == "mute" else None)
        if canal in ("fx1", "fx2"):
            if tipo == "mute":
                return 1
            if tipo == "fader" or tipo.startswith("envio_aux") or tipo.startswith("solo_"):
                return 0
        return None

    def _inicializar_estado_padrao(self) -> None:
        """Inicializa os parâmetros permitidos com valores padrão seguros."""
        freqs_padrao = {1: 63, 2: 150, 3: 400, 4: 1000, 5: 2500, 6: 6300, 7: 16000}
        freqs_canal_padrao = {1: 100, 2: 400, 3: 1000, 4: 3000, 5: 10000}
        for pid in obter_todos_ids():
            pinfo = obter_parametro(pid)
            if pinfo is None:
                continue
            novo = self._valor_inicial_novos_ids(pinfo)
            if novo is not None:
                self.estado[pid] = novo
            elif pinfo.tipo == "pan":
                self.estado[pid] = 100  # Centro
            elif pinfo.tipo == "fase":
                self.estado[pid] = 1    # 1 = normal ("+")
            elif pinfo.tipo in ("main_l", "main_r"):
                self.estado[pid] = 1200  # Repouso 1200
            elif pinfo.tipo.startswith("eq_ganho_"):
                self.estado[pid] = 500   # 0.0 dB
            elif pinfo.tipo.startswith("eq_freq_"):
                b = int(pinfo.tipo.split("_")[2])
                if isinstance(pinfo.canal, int):
                    self.estado[pid] = freqs_canal_padrao.get(b, 1000)
                else:
                    self.estado[pid] = freqs_padrao.get(b, 1000)
            elif pinfo.tipo.startswith("eq_q_"):
                self.estado[pid] = 100   # Q = 1.00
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
                self.estado[pid] = 1     # 1 = EQ ativo (0 = bypass ligado)
            elif pinfo.tipo == "gate_threshold":
                self.estado[pid] = 80    # -80 dB
            elif pinfo.tipo == "gate_attack":
                self.estado[pid] = 3
            elif pinfo.tipo == "gate_decay":
                self.estado[pid] = 2
            elif pinfo.tipo == "comp_ratio":
                self.estado[pid] = 100   # 1:1
            elif pinfo.tipo == "comp_attack":
                self.estado[pid] = 100   # 10.0 ms
            elif pinfo.tipo == "comp_release":
                self.estado[pid] = 5000  # 500.0 ms
            elif pinfo.tipo == "comp_threshold":
                self.estado[pid] = 0     # 0.0 dB
            elif pinfo.tipo == "comp_ganho":
                self.estado[pid] = 1200  # 0 dB (make-up)
            elif pinfo.tipo == "dca_liga":
                self.estado[pid] = 1     # 1 = ligado
            elif pinfo.tipo == "mute_group_ativar":
                self.estado[pid] = 0     # 0 = desativado
            elif pinfo.tipo == "geq_ganho":
                self.estado[pid] = 500   # 0 dB (valor da varredura na mesa real)
            elif pinfo.tipo == "geq_on":
                self.estado[pid] = 1     # GEQ ligado
            else:
                self.estado[pid] = 0    # Fader em zero, mute em zero, ganho zero

        # Medidores de nível: padrão 0xB5B5 (cada byte = 181 = sem sinal)
        for pid in IDS_MEDIDORES_LEITURA:
            self.medidores[pid] = VALOR_MEDIDOR_SEM_SINAL

    def definir_nivel_canal(self, canal: int, byte_valor: int) -> None:
        """Injeta nível (0..255) no canal especificado (1..24).

        Regra confirmada na mesa real:
        - ID = 0x0002 + (canal - 1) // 2
        - canal ímpar = byte baixo (v & 0xFF)
        - canal par = byte alto ((v >> 8) & 0xFF)
        """
        pid = id_medidor_canal(canal)
        atual = self.medidores.get(pid, VALOR_MEDIDOR_SEM_SINAL)
        b = max(0, min(255, int(byte_valor)))
        if canal % 2 == 1:
            novo = (atual & 0xFF00) | b
        else:
            novo = (atual & 0x00FF) | (b << 8)
        self.medidores[pid] = novo

    def definir_nivel_digi(self, byte_l: int, byte_r: int) -> None:
        """Injeta nível no canal digital DIGI (ID 0x000E). L = byte baixo, R = byte alto."""
        bl = max(0, min(255, int(byte_l)))
        br = max(0, min(255, int(byte_r)))
        self.medidores[ID_MEDIDOR_DIGI] = (br << 8) | bl

    def definir_medidor_bruto(self, pid: int, valor_16bit: int) -> None:
        """Define diretamente o valor de 16 bits para um ID de medidor (0x0002..0x000E)."""
        self.medidores[pid] = valor_16bit & 0xFFFF

    def zerar_medidores(self) -> None:
        """Restaura todos os medidores para sem sinal (0xB5B5)."""
        for pid in IDS_MEDIDORES_LEITURA:
            self.medidores[pid] = VALOR_MEDIDOR_SEM_SINAL

    def _nivel_db(self, fonte: int) -> int:
        """Nível do canal 1..24 (ou 25 = DIGI, lado L) em dB aproximado: byte do medidor - 252."""
        if fonte == 25:
            byte = self.medidores.get(ID_MEDIDOR_DIGI, VALOR_MEDIDOR_SEM_SINAL) & 0xFF
        else:
            par = self.medidores.get(id_medidor_canal(fonte), VALOR_MEDIDOR_SEM_SINAL)
            byte = par & 0xFF if fonte % 2 == 1 else (par >> 8) & 0xFF
        return byte - BYTE_ZERO_DB

    def reducao_de_ganho(self) -> int:
        """Valor de 0x0034 para o canal selecionado, calculado do nível e dos ajustes (byte alto = gate, baixo = compressor).

        Gate fechado = 84 dB, como a mesa mostrou (0x5400). Compressor = quanto passa do limiar x (1 - 1/razão).
        """
        canal = self.estado.get(ID_CANAL_SELECIONADO, 0)
        if not 1 <= canal <= 25:
            return 0
        ids = _ids_dinamica("digi" if canal == 25 else canal)

        def ler(tipo: str, padrao: int = 0) -> int:
            return self.estado.get(ids[tipo], padrao) if tipo in ids else padrao

        def nivel(sidechain: str) -> int:
            fonte = ler(sidechain)
            return self._nivel_db(fonte if 1 <= fonte <= 25 else canal)

        if ler("gate") == 1 and nivel("gate_sidechain") < -ler("gate_threshold", 80):
            return 84 << 8  # gate fechado: nada chega ao compressor
        razao = ler("comp_ratio", 100)
        if ler("compressor") != 1 or razao <= 100:
            return 0
        limiar = ler("comp_threshold")
        acima = nivel("comp_sidechain") + ((limiar & 0x7FFF) / 10 if limiar & 0x8000 else 0)
        return max(0, min(255, round(acima * (1 - (0 if razao >= 4000 else 100 / razao)))))

    def _log(self, mensagem: str) -> None:
        """Emite mensagem de log informativa."""
        if self.verbose:
            print(f"[SIMULADOR {self.porta}] {mensagem}")
        logger.info(mensagem)

    async def iniciar(self) -> None:
        """Inicia o servidor WebSocket."""
        self._servidor = await websockets.serve(
            self._gerenciar_conexao,
            self.host,
            self.porta,
            ping_interval=None,  # A mesa real não responde pings de WebSocket
            max_size=None,
        )
        self._log(f"Mesa simulada ouvindo em ws://{self.host}:{self.porta}/")

    async def parar(self) -> None:
        """Encerra o servidor e desconecta clientes."""
        self._log("Encerrando simulador...")
        if self.cliente_ativo is not None:
            try:
                await self.cliente_ativo.close(1000, "Simulador encerrado")
            except Exception:
                pass
            self.cliente_ativo = None

        # Cancela tarefas auxiliares pendentes
        for tarefa in list(self._tarefas_em_execucao):
            tarefa.cancel()
        self._tarefas_em_execucao.clear()

        if self._servidor is not None:
            self._servidor.close()
            await self._servidor.wait_closed()
            self._servidor = None
        self._log("Simulador finalizado.")

    async def __aenter__(self) -> SimuladorMesa:
        await self.iniciar()
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        await self.parar()

    async def alterar_parametro(self, pid: int, valor: int) -> None:
        """Simula uma alteração física na mesa e notifica o cliente conectado (tipo 0x25)."""
        validar_parametro(pid, valor)
        self.estado[pid] = valor
        self._log(f"Alteração interna: ID 0x{pid:04x} = {valor}")

        if self.cliente_ativo is not None:
            try:
                quadro = quadro_mudanca([(pid, valor)])
                await self.cliente_ativo.send(quadro)
            except Exception as e:
                self._log(f"Falha ao enviar alteração tipo 0x25 ao cliente: {e}")

    async def _gerenciar_conexao(self, websocket: Any) -> None:
        """Gerencia o ciclo de vida de uma conexão de cliente."""
        # Regra de projeto: A mesa é monoposto (único cliente por vez).
        # Se um segundo cliente conectar, derruba o anterior.
        if self.cliente_ativo is not None and self.cliente_ativo != websocket:
            self._log("Novo cliente conectado; desconectando cliente anterior...")
            try:
                await self.cliente_ativo.close(1000, "Outro cliente conectou")
            except Exception:
                pass

        self.cliente_ativo = websocket
        loop = asyncio.get_running_loop()
        self._ultimo_batimento = loop.time()
        self._log(f"Cliente conectado: {websocket.remote_address}")

        if self.ao_conectar is not None:
            self.ao_conectar(websocket)

        # Inicia monitor de timeout de batimento (watchdog)
        watchdog_task: Optional[asyncio.Task] = None
        if self.timeout_batimento is not None and self.timeout_batimento > 0:
            watchdog_task = asyncio.create_task(self._monitor_batimento(websocket))
            self._tarefas_em_execucao.add(watchdog_task)

        try:
            async for mensagem in websocket:
                if not isinstance(mensagem, bytes):
                    mensagem = mensagem.encode()

                if not validar_crc(mensagem):
                    self.total_crc_invalidos += 1
                    self._log(f"Quadro rejeitado: CRC inválido ({mensagem.hex()})")
                    continue

                quadros = ler_quadros(mensagem)
                for q in quadros:
                    await self._processar_quadro(websocket, q)

        except ConnectionClosed as e:
            self._log(f"Conexão fechada pelo cliente: {e}")
        except Exception as e:
            self._log(f"Erro na conexão do cliente: {e}")
        finally:
            if watchdog_task is not None:
                watchdog_task.cancel()
                self._tarefas_em_execucao.discard(watchdog_task)

            if self.cliente_ativo == websocket:
                self.cliente_ativo = None
                self._log("Cliente desconectado.")
                if self.ao_desconectar is not None:
                    self.ao_desconectar(websocket)

    async def _monitor_batimento(self, websocket: Any) -> None:
        """Encerra a conexão se o cliente ficar mudo por mais que timeout_batimento."""
        loop = asyncio.get_running_loop()
        intervalo_checagem = min(1.0, (self.timeout_batimento or 5.0) / 2.0)
        try:
            while True:
                await asyncio.sleep(intervalo_checagem)
                sem_batimento = loop.time() - self._ultimo_batimento
                if self.timeout_batimento and sem_batimento > self.timeout_batimento:
                    self._log(
                        f"Watchdog: cliente mudo por {sem_batimento:.1f} s "
                        f"(limite {self.timeout_batimento} s). Derrubando conexão..."
                    )
                    await websocket.close(1000, "Timeout de batimento")
                    break
        except asyncio.CancelledError:
            pass

    async def _processar_quadro(self, websocket: Any, quadro: Any) -> None:
        """Processa um quadro decodificado e responde conforme o protocolo."""
        loop = asyncio.get_running_loop()

        # 1. Batimento ou Consulta (Tipo 0x06)
        if quadro.eh_consulta:
            self._ultimo_batimento = loop.time()

            if quadro.eh_batimento:
                self.total_batimentos += 1
                resp = quadro_resposta_batimento()
                await websocket.send(resp)
            else:
                # Consulta de IDs solicitados (pedido de leitura)
                # Confirmado na mesa real: a resposta é um quadro tipo 0x06 com pares (ID, VALOR)
                self.total_consultas += 1
                ids_pedidos = quadro.ids
                self._log(f"Consulta de {len(ids_pedidos)} IDs recebida.")

                # Agrupa em lotes de até 30 IDs por quadro para não exceder LEN máximo
                TAM_LOTE = 30
                for i in range(0, len(ids_pedidos), TAM_LOTE):
                    lote = ids_pedidos[i:i + TAM_LOTE]
                    pares: List[Tuple[int, int]] = []
                    for pid in lote:
                        if eh_id_medidor(pid):
                            if self.responder_medidores:
                                pares.append((pid, self.medidores.get(pid, VALOR_MEDIDOR_SEM_SINAL)))
                        elif pid == ID_REDUCAO_GANHO:
                            pares.append((pid, self.reducao_de_ganho()))
                        elif eh_id_permitido(pid):
                            pares.append((pid, self.estado.get(pid, 0)))
                    if pares:
                        q_resp = quadro_resposta_leitura(pares)
                        await websocket.send(q_resp)

        # 2. Comando de escrita (Tipo 0x03)
        elif quadro.eh_escrita:
            self.total_escritas += 1
            for pid, valor in quadro.pares:
                try:
                    # Envios para AUX/FX: o bit 15 da palavra e o PRE/POS (como na mesa real e em mesa.py)
                    pi = obter_parametro(pid)
                    eh_envio = (
                        pi is not None
                        and pi.tipo.startswith(("aux", "fx", "envio_aux"))
                        and pi.canal != "master"
                    )
                    validar_parametro(pid, valor & 0x7FFF if eh_envio else valor)
                except ValueError as err:
                    self._log(f"Escrita rejeitada: {err}")
                    continue

                pinfo = obter_parametro(pid)
                self.estado[pid] = valor
                self._log(f"Escrita recebida: {pinfo.nome if pinfo else hex(pid)} = {valor}")
                if self.ao_receber_escrita is not None:
                    self.ao_receber_escrita(pid, valor)

            # A mesa real ecoa o mesmo quadro tipo 0x03 de volta ao cliente
            await websocket.send(quadro.bruto)

        # 3. Alteração (Tipo 0x25)
        elif quadro.eh_mudanca:
            for pid, valor in quadro.pares:
                if eh_id_permitido(pid):
                    self.estado[pid] = valor

        # 4. Transporte de Mídia (Tipo 0xF2)
        elif quadro.eh_media:
            self._log(f"Comando de mídia recebido: {quadro.bruto.hex()}")


def main() -> None:
    """Ponto de entrada para execução do simulador via linha de comando."""
    parser = argparse.ArgumentParser(description="Simulador da mesa AXIOS 24S (WebSocket)")
    parser.add_argument("--host", default="127.0.0.1", help="Endereço de escuta (padrão 127.0.0.1)")
    parser.add_argument("--porta", type=int, default=8088, help="Porta de escuta (padrão 8088)")
    parser.add_argument("--sem-watchdog", action="store_true", help="Desativa o encerramento por falta de batimento")
    args = parser.parse_args()

    timeout = None if args.sem_watchdog else 5.0
    simulador = SimuladorMesa(
        host=args.host,
        porta=args.porta,
        timeout_batimento=timeout,
        verbose=True
    )

    print(f"Iniciando simulador da mesa AXIOS 24S na porta {args.porta}...")
    print("Pressione Ctrl+C para encerrar.\n")

    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        loop.run_until_complete(simulador.iniciar())
        loop.run_forever()
    except KeyboardInterrupt:
        print("\nInterrompido pelo usuário.")
    finally:
        loop.run_until_complete(simulador.parar())
        loop.close()


if __name__ == "__main__":
    main()
