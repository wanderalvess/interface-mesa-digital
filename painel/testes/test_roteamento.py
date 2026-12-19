"""Roteamento SYSTEM > INPUT e OUTPUT (IDs confirmados na mesa real em 2026-12-15, ver PROTOCOLO.md).

Muda o caminho do sinal: precisa ser só do administrador e nunca entrar em cena.
"""
from __future__ import annotations

import asyncio
import json

import pytest

from painel.servidor import api as api_mod
from painel.servidor.cenas import GerenciadorCenas
from painel.servidor.protocolo import (
    BASE_ROTEAMENTO_ENTRADA,
    BASE_ROTEAMENTO_SAIDA,
    NUM_ROTEAMENTO_ENTRADAS,
    NUM_ROTEAMENTO_SAIDAS,
    PARAMETROS_PERMITIDOS,
    obter_id,
    validar_parametro,
)
from painel.servidor.simulador import SimuladorMesa


def test_ids_confirmados():
    assert BASE_ROTEAMENTO_ENTRADA == 0x0B2F and NUM_ROTEAMENTO_ENTRADAS == 24
    assert BASE_ROTEAMENTO_SAIDA == 0x0B49 and NUM_ROTEAMENTO_SAIDAS == 8
    entradas = [PARAMETROS_PERMITIDOS[BASE_ROTEAMENTO_ENTRADA + i] for i in range(24)]
    saidas = [PARAMETROS_PERMITIDOS[BASE_ROTEAMENTO_SAIDA + i] for i in range(8)]
    assert all(p.tipo == "roteamento" and p.canal == "rot_entrada" and not p.somente_leitura for p in entradas)
    assert all(p.tipo == "roteamento" and p.canal == "rot_saida" and not p.somente_leitura for p in saidas)


def test_nenhum_outro_parametro_pisou_nesses_ids():
    nomes = {p.nome for p in PARAMETROS_PERMITIDOS.values() if p.tipo == "roteamento" and p.canal in ("rot_entrada", "rot_saida")}
    assert len(nomes) == 32
    # O ID logo depois do OUTPUT continua sendo o fader do FX1 (0x0B53), fora do roteamento.
    assert PARAMETROS_PERMITIDOS[0x0B53].tipo != "roteamento"


def test_faixa_de_valores():
    validar_parametro(BASE_ROTEAMENTO_ENTRADA, 0)
    validar_parametro(BASE_ROTEAMENTO_ENTRADA, 24)
    validar_parametro(BASE_ROTEAMENTO_SAIDA, 8)
    with pytest.raises(ValueError):
        validar_parametro(BASE_ROTEAMENTO_ENTRADA, 25)
    with pytest.raises(ValueError):
        validar_parametro(BASE_ROTEAMENTO_SAIDA, 9)
    with pytest.raises(ValueError):
        validar_parametro(BASE_ROTEAMENTO_ENTRADA, -1)


def test_digi_e_main_do_roteamento_ficam_de_fora():
    # DIGI L/R (0x0B47/0x0B48) e MAIN L/R (0x0B51/0x0B52) seguem fixos na mesa e a tela dela não os mostra:
    # o painel não os escreve.
    for pid in (0x0B47, 0x0B48, 0x0B51, 0x0B52):
        assert pid not in PARAMETROS_PERMITIDOS or PARAMETROS_PERMITIDOS[pid].tipo != "roteamento"


def test_so_o_administrador_escreve(monkeypatch):
    pedidos = []

    def falso(token, tipo_acao, recurso=None):
        pedidos.append(tipo_acao)
        return tipo_acao == "admin"

    monkeypatch.setattr(api_mod.gerenciador_auth, "verificar_permissao", falso)
    assert api_mod.validar_permissao_parametro("t", BASE_ROTEAMENTO_ENTRADA) is True
    assert api_mod.validar_permissao_parametro("t", BASE_ROTEAMENTO_SAIDA) is True
    assert set(pedidos) == {"admin"}
    # Quem só tem "master" (operador com Master) não passa.
    monkeypatch.setattr(api_mod.gerenciador_auth, "verificar_permissao", lambda t, a, r=None: a == "master")
    assert api_mod.validar_permissao_parametro("t", BASE_ROTEAMENTO_ENTRADA) is False
    assert api_mod.validar_permissao_parametro("t", BASE_ROTEAMENTO_SAIDA) is False


def test_simulador_comeca_na_identidade():
    s = SimuladorMesa(host="127.0.0.1", porta=8097)
    for i in range(24):
        assert s.estado[BASE_ROTEAMENTO_ENTRADA + i] == i + 1
    for i in range(8):
        assert s.estado[BASE_ROTEAMENTO_SAIDA + i] == i + 1


def test_cena_nao_guarda_roteamento(tmp_path):
    g = GerenciadorCenas(dir_cenas=tmp_path)
    fader = obter_id(1, "fader")
    g.salvar_cena("Culto", {fader: 900, BASE_ROTEAMENTO_ENTRADA: 5, BASE_ROTEAMENTO_SAIDA: 3}, {})
    guardado = json.loads((tmp_path / "Culto.json").read_text(encoding="utf-8"))["valores"]
    assert guardado == {str(fader): 900}


@pytest.mark.asyncio
async def test_cena_antiga_com_roteamento_nao_escreve_roteamento(tmp_path):
    from painel.servidor.mesa import ClienteMesa

    simulador = SimuladorMesa(host="127.0.0.1", porta=8098)
    await simulador.iniciar()
    escritas: list[int] = []
    simulador.ao_receber_escrita = lambda pid, valor: escritas.append(pid)
    try:
        mesa = ClienteMesa(ip="127.0.0.1", porta=8098, intervalo_batimento=0.2, taxa_max_msgs_por_segundo=100.0)
        await mesa.iniciar()
        await asyncio.sleep(0.3)
        fader = obter_id(1, "fader")
        # Cena feita "à mão" (ou importada) que traz roteamento junto.
        (tmp_path / "Velha.json").write_text(
            json.dumps({"nome": "Velha", "valores": {str(fader): 900, str(BASE_ROTEAMENTO_ENTRADA): 7, str(BASE_ROTEAMENTO_SAIDA): 4}, "nomes_canais": {}}),
            encoding="utf-8",
        )
        g = GerenciadorCenas(dir_cenas=tmp_path)
        await g.carregar_cena("Velha", mesa, duracao_fader_ms=100, passos_rampa=3)
        await asyncio.sleep(0.2)
        assert fader in escritas
        assert BASE_ROTEAMENTO_ENTRADA not in escritas and BASE_ROTEAMENTO_SAIDA not in escritas
        assert simulador.estado[BASE_ROTEAMENTO_ENTRADA] == 1
        await mesa.parar()
    finally:
        await simulador.parar()
