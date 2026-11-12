"""Testes unitários e de integração do simulador da mesa AXIOS 24S.

Valida a Etapa 2 do plano de desenvolvimento:
- Inicialização e encerramento limpos do WebSocket
- Validação e rejeição de quadros com CRC corrompido
- Resposta correta ao batimento do cliente (80 0b 06 00...00 63f5)
- Eco de escritas (tipo 0x03) com atualização do estado interno
- Resposta a consultas de leitura (tipo 0x06) emitindo alterações (tipo 0x25)
- Notificação de alterações internas simuladas (tipo 0x25)
- Desconexão de clientes mudos pelo watchdog de batimento (~5 s)
- Política de cliente único (novo cliente derruba a conexão anterior)
"""

import asyncio
import pytest
import websockets

from painel.servidor.protocolo import (
    ler_quadros,
    quadro_batimento,
    quadro_leitura,
    quadro_set,
    TIPO_CONSULTA,
    TIPO_ESCRITA,
    TIPO_MUDANCA,
)
from painel.servidor.simulador import SimuladorMesa


# Usa porta livre aleatória para cada teste evitando conflito
PORTA_BASE = 9100
_porta_counter = 0

def obter_porta_teste() -> int:
    global _porta_counter
    _porta_counter += 1
    return PORTA_BASE + _porta_counter


@pytest.mark.asyncio
async def test_simulador_ciclo_vida():
    porta = obter_porta_teste()
    simulador = SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None)
    await simulador.iniciar()
    assert simulador._servidor is not None

    # Conecta cliente e desconecta
    async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
        assert ws.state.name == "OPEN"

    await simulador.parar()
    assert simulador._servidor is None


@pytest.mark.asyncio
async def test_simulador_batimento():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
            # Envia batimento tipo 0x06
            await ws.send(quadro_batimento())

            # Aguarda resposta
            resp = await asyncio.wait_for(ws.recv(), timeout=2.0)
            assert isinstance(resp, bytes)
            assert resp.hex() == "800b06000000000000000063f5"
            assert sim.total_batimentos == 1


@pytest.mark.asyncio
async def test_simulador_eco_escrita():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
            # Envia comando de escrita: Canal 24 Fader = 500 (0x01f4)
            q_escrita = quadro_set(0x05DE, 500)
            await ws.send(q_escrita)

            # A mesa deve ecoar exatamente o mesmo quadro tipo 0x03
            resp = await asyncio.wait_for(ws.recv(), timeout=2.0)
            assert resp == q_escrita

            # Estado do simulador foi atualizado
            assert sim.estado[0x05DE] == 500
            assert sim.total_escritas == 1


@pytest.mark.asyncio
async def test_simulador_rejeita_crc_invalido():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
            # Quadro com CRC deliberadamente errado
            quadro_invalido = bytes.fromhex("80070305de034b0000")
            await ws.send(quadro_invalido)

            # Espera 100 ms e verifica que nenhum eco foi enviado
            await asyncio.sleep(0.1)
            assert sim.total_crc_invalidos == 1
            assert sim.total_escritas == 0


@pytest.mark.asyncio
async def test_simulador_consulta_ids_06():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        # Define previamente alguns parâmetros no simulador
        sim.estado[0x05DE] = 800  # Fader CH24
        sim.estado[0x05DC] = 1    # Mute CH24

        async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
            # Envia consulta tipo 0x06 para os 2 IDs
            q_consulta = quadro_leitura([0x05DE, 0x05DC])
            await ws.send(q_consulta)

            # Como a mesa real: resposta tipo 0x06 com pares (ID, VALOR)
            resp = await asyncio.wait_for(ws.recv(), timeout=2.0)
            quadros = ler_quadros(resp)
            assert len(quadros) == 1
            q = quadros[0]
            assert q.tipo == 0x06
            pares_dict = dict(q.pares)
            assert pares_dict[0x05DE] == 800
            assert pares_dict[0x05DC] == 1


@pytest.mark.asyncio
async def test_simulador_alterar_parametro_emite_025():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None) as ws:
            # Simula que alguém moveu o fader na mesa
            await sim.alterar_parametro(0x05DE, 650)

            # Cliente recebe notificação tipo 0x25
            msg = await asyncio.wait_for(ws.recv(), timeout=2.0)
            quadros = ler_quadros(msg)
            assert len(quadros) == 1
            assert quadros[0].tipo == TIPO_MUDANCA
            assert quadros[0].pares == [(0x05DE, 650)]


@pytest.mark.asyncio
async def test_simulador_segundo_cliente_derruba_anterior():
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None):
        ws1 = await websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None)
        assert ws1.state.name == "OPEN"

        # Conecta o segundo cliente
        ws2 = await websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None)
        assert ws2.state.name == "OPEN"

        # Aguarda ws1 ser encerrado pelo servidor
        await asyncio.wait_for(ws1.wait_closed(), timeout=2.0)
        assert ws1.state.name == "CLOSED"

        await ws2.close()


@pytest.mark.asyncio
async def test_simulador_timeout_batimento_desconecta_mudo():
    porta = obter_porta_teste()
    # Timeout reduzido para 0.3s no teste
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=0.3):
        ws = await websockets.connect(f"ws://127.0.0.1:{porta}/", ping_interval=None)
        assert ws.state.name == "OPEN"

        # Cliente fica em silêncio; deve ser desconectado pelo watchdog
        await asyncio.wait_for(ws.wait_closed(), timeout=2.0)
        assert ws.state.name == "CLOSED"
