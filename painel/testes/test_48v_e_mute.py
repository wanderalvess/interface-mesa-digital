"""O mute durante a troca do 48 V: vale sempre o último toque da pessoa."""
import asyncio
import socket

import pytest

from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import obter_id
from painel.servidor.simulador import SimuladorMesa

MUTE = obter_id(3, "mute")


async def _com_mesa(roteiro):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, intervalo_batimento=0.3, reconexao_inicial=0.2) as mesa:
            for _ in range(200):
                if mesa.conectado and mesa.estado_lido():
                    break
                await asyncio.sleep(0.05)
            await roteiro(sim, mesa)


async def _fica(sim, valor):
    """Espera o valor chegar e confere que ele não muda depois."""
    for _ in range(60):
        if sim.estado[MUTE] == valor:
            break
        await asyncio.sleep(0.05)
    await asyncio.sleep(0.3)
    assert sim.estado[MUTE] == valor


@pytest.mark.asyncio
@pytest.mark.parametrize("mute", [0, 1])
async def test_mexer_no_mute_e_logo_trocar_o_48v_respeita_o_ultimo_toque(mute):
    """A troca lia o mute da última resposta da mesa: mutar e logo trocar o 48 V reabria o canal."""

    async def roteiro(sim, mesa):
        await mesa.definir(MUTE, 1 - mute)
        await _fica(sim, 1 - mute)
        await mesa.definir(MUTE, mute)
        await mesa.alternar_48v(3, False)
        await _fica(sim, mute)

    await _com_mesa(roteiro)


@pytest.mark.asyncio
async def test_silenciar_tudo_durante_o_48v_vale_e_o_desfazer_devolve():
    async def roteiro(sim, mesa):
        await mesa.definir(MUTE, 1)
        await _fica(sim, 1)
        troca = asyncio.create_task(mesa.alternar_48v(3, False))
        await asyncio.sleep(0.4)
        await mesa.silenciar_tudo()
        await troca
        await _fica(sim, 0)
        await mesa.desmutar_tudo()
        await _fica(sim, 1)

    await _com_mesa(roteiro)
