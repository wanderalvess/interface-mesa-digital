"""Permissões e validação do servidor para os controles novos: AUX master/mute/GEQ/compressor,
DIGI, retornos FX, compressor da saída e origem dos canais 1 e 2."""

import pytest
from starlette.testclient import TestClient

from painel.servidor.api import app, gerenciador_auth, validar_permissao_parametro
from painel.servidor.protocolo import (
    BASE_AUX_MASTER_FADER,
    ID_COMP_SAIDA_L_ON,
    ID_ORIGEM_CANAL,
    OFFSET_COMP_SAIDA_R,
    PASSO_AUX_MASTER,
    PARAMETROS_PERMITIDOS,
)


def F(k):
    return BASE_AUX_MASTER_FADER + PASSO_AUX_MASTER * (k - 1)


ID_DIGI_FADER_L, ID_DIGI_FADER_R = 0x061C, 0x065A
ID_DIGI_MUTE_L, ID_DIGI_MUTE_R = 0x061A, 0x0658
ID_FX1_FADER, ID_FX1_MUTE, ID_FX1_AUX1 = 0x0B53, 0x0B54, 0x0B55
ID_FX2_FADER = 0x0B80


@pytest.fixture(autouse=True)
def ambiente(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios_teste.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield
    gerenciador_auth.limpar_tentativas()


def _login(c, usuario, senha):
    r = c.post("/api/login", json={"usuario": usuario, "senha": senha})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _criar(c, h, uid, papel, extra=None):
    corpo = {"id": uid, "nome": uid, "papel": papel, "senha": "senha-" + uid}
    corpo.update(extra or {})
    assert c.post("/api/usuarios", json=corpo, headers=h).status_code == 200
    return _login(c, uid, "senha-" + uid)


def _definir(c, h, pid, valor):
    return c.post("/api/definir", json={"id": pid, "valor": valor}, headers=h)


def _token(h):
    return h["Authorization"].split()[1]


def test_novos_ids_existem_e_tipos():
    assert PARAMETROS_PERMITIDOS[F(1)].canal == "auxm1"
    assert PARAMETROS_PERMITIDOS[F(8) + 2].tipo == "mute"
    assert PARAMETROS_PERMITIDOS[F(3) + 12].somente_leitura is False  # solo do AUX: gravável desde o 1.0.3 (2026-12-19)
    assert PARAMETROS_PERMITIDOS[F(3) + 5].somente_leitura is False   # atraso do AUX, idem
    assert PARAMETROS_PERMITIDOS[F(3) + 7].somente_leitura is False   # ratio do compressor do AUX: gravável (faixas medidas em 2026-12-19)
    assert PARAMETROS_PERMITIDOS[ID_COMP_SAIDA_L_ON].somente_leitura is False
    assert PARAMETROS_PERMITIDOS[ID_COMP_SAIDA_L_ON + 1].somente_leitura is True  # ratio
    for d in (2, 3, 4, 5):  # attack, release, threshold e gain da saída foram confirmados em 2026-12-05
        assert PARAMETROS_PERMITIDOS[ID_COMP_SAIDA_L_ON + d].somente_leitura is False
    assert ID_ORIGEM_CANAL == {1: 0x0B1F, 2: 0x0B20}


def test_musico_so_mexe_no_proprio_aux():
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        hm = _criar(c, adm, "musico1", "musico")  # padrão: retornos [1]
        # AUX 1 (o dele): fader, mute, GEQ e liga do compressor liberados
        for pid, v in ((F(1), 800), (F(1) + 2, 0), (F(1) + 0xE, 1), (F(1) + 6, 1), (F(1) + 0x33, 520)):
            assert _definir(c, hm, pid, v).status_code == 200, hex(pid)
        # AUX 2 (de outro): 403 em tudo
        for pid, v in ((F(2), 800), (F(2) + 2, 0), (F(2) + 0xE, 1), (F(2) + 6, 1), (F(2) + 0x33, 520)):
            assert _definir(c, hm, pid, v).status_code == 403, hex(pid)


def test_musico_sem_retorno_nao_mexe_em_nenhum_aux():
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        hl = _criar(c, adm, "leitor1", "leitura")
        assert _definir(c, hl, F(1), 800).status_code == 403
        assert _definir(c, hl, F(1) + 2, 0).status_code == 403


def test_musico_com_retornos_ajustados_pelo_admin():
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        hm = _criar(c, adm, "musico2", "musico", {"permissoes": {"retornos": [3]}})
        tk = _token(hm)
        assert validar_permissao_parametro(tk, F(3)) is True
        assert validar_permissao_parametro(tk, F(1)) is False


@pytest.mark.parametrize("pid,valor", [
    (ID_DIGI_FADER_L, 900), (ID_DIGI_FADER_R, 900),
    (ID_DIGI_MUTE_L, 0), (ID_DIGI_MUTE_R, 0),
    (ID_FX1_FADER, 900), (ID_FX1_MUTE, 0), (ID_FX1_AUX1, 600), (ID_FX2_FADER, 900),
    (ID_COMP_SAIDA_L_ON, 1), (ID_COMP_SAIDA_L_ON + OFFSET_COMP_SAIDA_R, 1),
])
def test_perfil_sem_master_nao_escreve_digi_fx_comp_saida(pid, valor):
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        hm = _criar(c, adm, "musico3", "musico")
        assert _definir(c, hm, pid, valor).status_code == 403
        # e quem tem Master (operador) consegue
        ho = _criar(c, adm, "oper1", "operador")
        assert _definir(c, ho, pid, valor).status_code == 200


def test_origem_do_canal_exige_preamp_e_canal():
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        hb = _criar(c, adm, "basico1", "basico")  # sem preamp
        assert _definir(c, hb, ID_ORIGEM_CANAL[1], 0).status_code == 403
        ho = _criar(c, adm, "oper2", "operador")
        assert _definir(c, ho, ID_ORIGEM_CANAL[1], 0).status_code == 200
        assert _definir(c, ho, ID_ORIGEM_CANAL[2], 1).status_code == 200
        # só 0 e 1
        assert _definir(c, ho, ID_ORIGEM_CANAL[1], 2).status_code == 400


@pytest.mark.parametrize("pid,valor", [
    (F(1), 1301),                 # fader AUX acima de 1300
    (F(1), -1),
    (F(1) + 2, 2),                # mute só 0/1
    (F(1) + 6, 2),                # compressor do AUX só 0/1
    (F(1) + 8, 10001),            # attack do AUX acima de 1000,0 ms
    (F(1) + 9, 49),               # release do AUX abaixo de 5,0 ms
    (F(1) + 11, 1401),            # ganho do compressor do AUX acima de +20 dB
    (F(1) + 0xE, 2),              # GEQ ligado só 0/1
    (F(1) + 0x33, 379),           # GEQ abaixo de 380
    (F(1) + 0x33, 621),           # GEQ acima de 620
    (ID_DIGI_FADER_L, 1301),
    (ID_DIGI_MUTE_L, 2),
    (ID_FX1_FADER, 1301),
    (ID_FX1_MUTE, 2),
    (ID_FX1_AUX1, 1201),          # envio do FX acima de 0 dB
    (ID_COMP_SAIDA_L_ON, 2),
])
def test_valores_fora_da_faixa_dao_400(pid, valor):
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        assert _definir(c, adm, pid, valor).status_code == 400


@pytest.mark.parametrize("pid", [
    ID_COMP_SAIDA_L_ON + 1,        # ratio do compressor da saída
    ID_COMP_SAIDA_L_ON + OFFSET_COMP_SAIDA_R + 1,
])
def test_somente_leitura_recusado(pid):
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        r = _definir(c, adm, pid, 0)
        assert r.status_code == 400
        assert "somente leitura" in r.json()["detail"]


def test_envio_do_fx_preserva_pre():
    """Escrever só o nível de um envio do FX não pode apagar o PRE (bit 15)."""
    import asyncio
    from painel.servidor.mesa import ClienteMesa

    cliente = ClienteMesa(ip="127.0.0.1", porta=1)
    cliente.permitir_estado_local = True

    async def cenario():
        cliente.estado[ID_FX1_AUX1] = 0x8000 | 300
        await cliente.definir(ID_FX1_AUX1, 700)
        assert cliente.estado[ID_FX1_AUX1] == 0x8000 | 700
        await asyncio.sleep(0.2)  # passa o limite de taxa
        cliente.estado[ID_FX1_AUX1] = 300  # POS continua POS
        await cliente.definir(ID_FX1_AUX1, 650)
        assert cliente.estado[ID_FX1_AUX1] == 650

    asyncio.run(cenario())


def test_atraso_da_saida_comp_e_gate_aceitam_valores_medidos_e_recusam_fora_da_faixa():
    from painel.servidor.protocolo import ID_MASTER_EQ_L_DELAY, ID_MASTER_EQ_R_DELAY, obter_id
    com_faixa = [
        (ID_MASTER_EQ_L_DELAY, 100, 101), (ID_MASTER_EQ_R_DELAY, 0, 101),   # atraso da saída até 10,0 ms; faixas conferidas no app original em 2026-12-06
        (ID_COMP_SAIDA_L_ON + 2, 4526, 10001), (ID_COMP_SAIDA_L_ON + 3, 22604, 50001),
        (ID_COMP_SAIDA_L_ON + 4, 33208, 0x8321), (ID_COMP_SAIDA_L_ON + 5, 1259, 1401),
        (obter_id(24, "gate_attack"), 61, 201), (obter_id(24, "gate_decay"), 4, 5001), (obter_id(24, "gate_hold"), 590, 2001),
    ]
    assert obter_id(24, "gate_attack") == 0x05D7 and obter_id(24, "gate_decay") == 0x05D8 and obter_id(24, "gate_hold") == 0x05D9
    with TestClient(app) as c:
        adm = _login(c, "admin", "senha-de-teste")
        for pid, bom, ruim in com_faixa:
            assert _definir(c, adm, pid, bom).status_code == 200, hex(pid)
            assert _definir(c, adm, pid, ruim).status_code == 400, hex(pid)
