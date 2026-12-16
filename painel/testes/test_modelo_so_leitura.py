"""Mesa de outro modelo: o painel só olha (a página da mesa diz AXIOS32 etc.). Nada é enviado."""
from __future__ import annotations

import asyncio

import pytest
from starlette.testclient import TestClient

from painel.servidor import descoberta
from painel.servidor.api import app
from painel.servidor.mesa import ClienteMesa, MesaSomenteLeituraError, motivo_modelo_desconhecido
from painel.servidor.protocolo import obter_id
from painel.servidor.simulador import SimuladorMesa


@pytest.mark.parametrize("modelo", ["AXIOS24S", "AXIOS 24S", "axios-24s", "Axios_24S"])
def test_24s_pode_escrever(modelo):
    assert motivo_modelo_desconhecido(modelo) is None


def test_pagina_ilegivel_nao_bloqueia():
    assert motivo_modelo_desconhecido(None) is None


@pytest.mark.parametrize("modelo", ["AXIOS32", "AXIOS24E", "AXIOS16S"])
def test_outro_modelo_so_olha(modelo):
    assert modelo in motivo_modelo_desconhecido(modelo)


async def _com_mesa(monkeypatch, modelo, porta, atraso=0.0):
    async def falso(ip, porta_http=80, tempo=1.5):
        await asyncio.sleep(atraso)
        return modelo

    monkeypatch.setattr(descoberta, "modelo_da_pagina", falso)
    monkeypatch.setattr(ClienteMesa, "verificar_modelo", True)
    sim = SimuladorMesa(host="127.0.0.1", porta=porta)
    await sim.iniciar()
    mesa = ClienteMesa(ip="127.0.0.1", porta=porta, intervalo_batimento=0.2, taxa_max_msgs_por_segundo=100.0)
    avisos: list[bool] = []
    mesa.registrar_callback_conexao(avisos.append)
    await mesa.iniciar()
    return sim, mesa, avisos


@pytest.mark.asyncio
async def test_outro_modelo_recusa_escrita_e_avisa(monkeypatch):
    sim, mesa, avisos = await _com_mesa(monkeypatch, "AXIOS32", 8094)
    try:
        await asyncio.sleep(0.5)
        assert mesa.modelo_da_mesa == "AXIOS32" and mesa.motivo_so_leitura
        with pytest.raises(MesaSomenteLeituraError):
            await mesa.definir(obter_id(1, "fader"), 900)
        assert sim.total_escritas == 0
        assert avisos.count(True) >= 2  # ao conectar e de novo quando o aviso ficou pronto
        # o administrador liberou: passa a escrever
        mesa.liberar_modelo()
        await mesa.definir(obter_id(1, "fader"), 900)
        await asyncio.sleep(0.3)
        assert sim.total_escritas == 1
    finally:
        await mesa.parar()
        await sim.parar()


@pytest.mark.asyncio
async def test_24s_escreve_normalmente(monkeypatch):
    sim, mesa, _ = await _com_mesa(monkeypatch, "AXIOS24S", 8093)
    try:
        await asyncio.sleep(0.5)
        assert mesa.motivo_so_leitura is None and mesa._modelo_verificado
        await mesa.definir(obter_id(1, "fader"), 900)
        await asyncio.sleep(0.3)
        assert sim.total_escritas == 1
    finally:
        await mesa.parar()
        await sim.parar()


@pytest.mark.asyncio
async def test_pagina_sem_resposta_nao_trava_a_mesa(monkeypatch):
    sim, mesa, _ = await _com_mesa(monkeypatch, None, 8092)
    try:
        await asyncio.sleep(0.5)
        await mesa.definir(obter_id(1, "fader"), 900)
        await asyncio.sleep(0.3)
        assert sim.total_escritas == 1
    finally:
        await mesa.parar()
        await sim.parar()


@pytest.mark.asyncio
async def test_enquanto_confere_o_modelo_nao_escreve(monkeypatch):
    sim, mesa, _ = await _com_mesa(monkeypatch, "AXIOS24S", 8091, atraso=0.8)
    try:
        await asyncio.sleep(0.3)  # conectou, mas a página ainda não respondeu
        assert mesa.conectado and not mesa._modelo_verificado
        with pytest.raises(MesaSomenteLeituraError):
            await mesa.definir(obter_id(1, "fader"), 900)
        assert sim.total_escritas == 0
        await asyncio.sleep(0.9)
        await mesa.definir(obter_id(1, "fader"), 900)
        await asyncio.sleep(0.3)
        assert sim.total_escritas == 1
    finally:
        await mesa.parar()
        await sim.parar()


def test_liberar_modelo_exige_login():
    with TestClient(app) as c:
        assert c.post("/api/mesa/liberar-modelo").status_code in (401, 403)
