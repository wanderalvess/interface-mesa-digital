"""USB de gravação (SYSTEM > RECORD): REC IN 0x0ADF..0x0AEE e REC OUT 0x0AEF..0x0AFE, só administrador."""
import pytest

from painel.servidor import api as api_mod
from painel.servidor.protocolo import (
    BASE_REC_IN,
    BASE_REC_OUT,
    NUM_REC,
    PARAMETROS_PERMITIDOS,
    validar_parametro,
)


def test_faixas_do_mapa():
    assert BASE_REC_IN == 0x0ADF and BASE_REC_OUT == 0x0AEF and NUM_REC == 16
    for i in range(16):
        a, b = PARAMETROS_PERMITIDOS[BASE_REC_IN + i], PARAMETROS_PERMITIDOS[BASE_REC_OUT + i]
        assert (a.canal, a.tipo, a.min_val, a.max_val, a.somente_leitura) == ("rec_in", "roteamento", 1, 26, False)
        assert (b.canal, b.tipo, b.min_val, b.max_val, b.somente_leitura) == ("rec_out", "roteamento", 1, 24, False)
    assert 0x0AEE == BASE_REC_IN + 15 and 0x0AFE == BASE_REC_OUT + 15


def test_ids_vizinhos_nao_entram():
    for pid in (BASE_REC_IN - 1, BASE_REC_OUT + 16):
        assert pid not in PARAMETROS_PERMITIDOS or PARAMETROS_PERMITIDOS[pid].tipo != "roteamento"


def test_limites():
    validar_parametro(BASE_REC_IN, 1)
    validar_parametro(BASE_REC_IN, 25)  # L
    validar_parametro(BASE_REC_IN, 26)  # R
    validar_parametro(BASE_REC_OUT, 24)
    for pid, v in ((BASE_REC_IN, 0), (BASE_REC_IN, 27), (BASE_REC_OUT, 0), (BASE_REC_OUT, 25), (BASE_REC_IN, -1)):
        with pytest.raises(Exception):
            validar_parametro(pid, v)


def test_nunca_entra_em_cena_nem_foto():
    from painel.servidor.cenas import GerenciadorCenas

    assert GerenciadorCenas._eh_roteamento(BASE_REC_IN)
    assert GerenciadorCenas._eh_roteamento(BASE_REC_OUT + 15)


def test_simulador_comeca_na_identidade():
    from painel.servidor.simulador import SimuladorMesa

    s = SimuladorMesa(host="127.0.0.1", porta=8098)
    for i in range(16):
        assert s.estado[BASE_REC_IN + i] == i + 1
        assert s.estado[BASE_REC_OUT + i] == i + 1


def test_so_o_administrador_escreve(monkeypatch):
    pedidos = []

    def falso(token, tipo_acao, recurso=None):
        pedidos.append(tipo_acao)
        return tipo_acao == "admin"

    monkeypatch.setattr(api_mod.gerenciador_auth, "verificar_permissao", falso)
    assert api_mod.validar_permissao_parametro("t", BASE_REC_IN) is True
    assert api_mod.validar_permissao_parametro("t", BASE_REC_OUT + 15) is True
    assert set(pedidos) == {"admin"}
    monkeypatch.setattr(api_mod.gerenciador_auth, "verificar_permissao", lambda t, a, r=None: a in ("master", "retorno"))
    assert api_mod.validar_permissao_parametro("t", BASE_REC_IN) is False
    assert api_mod.validar_permissao_parametro("t", BASE_REC_OUT) is False
