"""Medição acústica (Fase 1): DSP, modo simulado e rotas (só administrador)."""

import numpy as np
import pytest
from starlette.testclient import TestClient

from painel.servidor import medicao
from painel.servidor.api import app, gerenciador_auth

RT_VERDADEIRO = {125: 2.4, 250: 2.2, 500: 2.0, 1000: 1.9, 2000: 1.6, 4000: 1.3}


def test_senoide_de_1khz_cai_na_banda_certa_com_0_dbfs():
    t = np.arange(16384) / medicao.FS_PADRAO
    r = medicao.espectro_terco_oitava(np.sin(2 * np.pi * 1000 * t))
    i = medicao.CENTROS_TERCO.index(1000)
    assert r["db"][i] == pytest.approx(0.0, abs=0.5)
    assert r["db"][i - 3] < r["db"][i] - 30  # bem longe da banda de 1 kHz
    assert r["pico_dbfs"] == pytest.approx(0.0, abs=0.1)


def test_rta_rejeita_pouco_audio():
    with pytest.raises(medicao.ErroMedicao):
        medicao.espectro_terco_oitava(np.zeros(100))


def test_sweep_deconvolvido_de_sistema_ideal_da_impulso_limpo():
    sweep, inverso = medicao.gerar_sweep(duracao=2.0)
    ir = medicao.resposta_ao_impulso(np.concatenate([np.zeros(4800), sweep, np.zeros(48000)]), inverso)
    assert int(np.argmax(np.abs(ir))) == pytest.approx(240, abs=5)  # 5 ms de pré-impulso
    resp = medicao.resposta_de_frequencia(ir)
    # Plana entre 50 Hz e 16 kHz (as pontas do sweep, 20 Hz e 20 kHz, sempre caem um pouco).
    meio = [d for f, d in zip(resp["freq"], resp["db"]) if 50 <= f <= 16000]
    assert max(abs(v) for v in meio) < 1.5


def test_rt60_simulado_bate_com_o_verdadeiro():
    r = medicao.medir_sweep(None, None, -30.0, simulado=True)
    medidos = {b["freq"]: b["rt60"] for b in r["rt60"]["bandas"]}
    for fc, verdadeiro in RT_VERDADEIRO.items():
        assert medidos[fc] == pytest.approx(verdadeiro, rel=0.15), fc
    assert r["rt60"]["rt60_medio"] == pytest.approx(1.95, rel=0.1)
    assert r["snr_db"] > 40
    assert r["pico_gravacao_dbfs"] < -6
    assert any(d["nivel"] == "atencao" for d in r["diagnostico"])
    assert len(r["resposta"]["freq"]) == len(r["resposta"]["db"]) > 50


def test_nivel_fora_do_limite_e_recusado():
    with pytest.raises(medicao.ErroMedicao):
        medicao.medir_sweep(None, None, 0.0, simulado=True)
    with pytest.raises(medicao.ErroMedicao):
        medicao.medir_sweep(None, None, -90.0, simulado=True)


# ---------------------------------------------------------------------------
# Rotas
# ---------------------------------------------------------------------------

@pytest.fixture
def admin(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios_teste.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    with TestClient(app) as c:
        r = c.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        yield c, h
    medicao.rta.parar()
    gerenciador_auth.limpar_tentativas()


def test_rotas_exigem_login(admin):
    with TestClient(app) as sem_login:
        assert sem_login.get("/api/medicao/dispositivos").status_code == 401
        assert sem_login.post("/api/medicao/sweep", json={"simulado": True}).status_code == 401


def test_so_administrador_mede(admin):
    c, h = admin
    corpo = {"id": "vol", "nome": "vol", "papel": "basico", "senha": "senha-vol"}  # "basico" é o perfil Voluntário
    assert c.post("/api/usuarios", json=corpo, headers=h).status_code == 200
    r = c.post("/api/login", json={"usuario": "vol", "senha": "senha-vol"})
    hv = {"Authorization": f"Bearer {r.json()['token']}"}
    assert c.post("/api/medicao/sweep", json={"simulado": True}, headers=hv).status_code == 403
    assert c.post("/api/medicao/rta/iniciar", json={"simulado": True}, headers=hv).status_code == 403


def test_sweep_real_exige_confirmar_volume(admin):
    c, h = admin
    r = c.post("/api/medicao/sweep", json={"simulado": False}, headers=h)
    assert r.status_code == 400
    assert "volume" in r.json()["detail"].lower()


def test_sweep_simulado_pela_api(admin):
    c, h = admin
    r = c.post("/api/medicao/sweep", json={"simulado": True, "nivel_db": -30}, headers=h)
    assert r.status_code == 200
    assert r.json()["simulado"] is True
    assert r.json()["rt60"]["rt60_medio"] > 1.5


def test_sweep_nivel_perigoso_recusado_pela_api(admin):
    c, h = admin
    r = c.post("/api/medicao/sweep", json={"simulado": True, "nivel_db": 0}, headers=h)
    assert r.status_code == 400


def test_rta_simulado_liga_le_e_para(admin):
    c, h = admin
    assert c.get("/api/medicao/rta", headers=h).status_code == 400  # desligado
    assert c.post("/api/medicao/rta/iniciar", json={"simulado": True}, headers=h).status_code == 200
    r = c.get("/api/medicao/rta", headers=h)
    assert r.status_code == 200
    d = r.json()
    assert len(d["centros"]) == len(d["db"])
    assert d["simulado"] is True
    assert c.post("/api/medicao/rta/parar", headers=h).status_code == 200
    assert c.get("/api/medicao/rta", headers=h).status_code == 400


def test_lista_dispositivos_nao_quebra(admin):
    c, h = admin
    r = c.get("/api/medicao/dispositivos", headers=h)
    assert r.status_code == 200
    assert "entradas" in r.json() and "saidas" in r.json()


# --- alinhamento de atraso entre caixas -----------------------------------------------------
def _chegada_de_caixa(atraso_ms):
    fs = medicao.FS_PADRAO
    sweep, inverso = medicao.gerar_sweep(fs, 3.0)
    ir = np.zeros(fs)
    ir[int(atraso_ms / 1000 * fs)] = 1.0
    tocar = np.concatenate([np.zeros(int(0.5 * fs)), sweep, np.zeros(int(1.0 * fs))])
    gravado = medicao._conv_fft(tocar, ir)[: tocar.size]
    return medicao.tempo_de_chegada_ms(gravado, inverso, fs)


def test_tempo_de_chegada_acompanha_o_atraso_da_caixa():
    perto, longe = _chegada_de_caixa(10.0), _chegada_de_caixa(35.0)
    assert longe - perto == pytest.approx(25.0, abs=0.1)


def test_comparar_chegadas_diz_qual_caixa_atrasar():
    r = medicao.comparar_chegadas(10.0, 35.0, "Frente", "Fundo")
    assert r["atrasar"] == "Frente" and r["diferenca_ms"] == 25.0
    assert r["distancia_m"] == pytest.approx(8.6, abs=0.1)
    assert "Frente" in r["texto"]


def test_comparar_chegadas_alinhadas_e_absurdas():
    assert medicao.comparar_chegadas(10.0, 10.2)["atrasar"] is None
    with pytest.raises(medicao.ErroMedicao):
        medicao.comparar_chegadas(0.0, 500.0)


def test_sweep_simulado_traz_chegada_e_rota_de_alinhamento(admin):
    c, h = admin
    r = c.post("/api/medicao/sweep", json={"simulado": True}, headers=h)
    assert r.status_code == 200 and "chegada_ms" in r.json()
    r = c.post("/api/medicao/alinhamento", json={"chegada_a_ms": 12, "chegada_b_ms": 30}, headers=h)
    assert r.status_code == 200 and r.json()["atrasar"] == "Caixa A"
    with TestClient(app) as sem_login:
        assert sem_login.post("/api/medicao/alinhamento", json={"chegada_a_ms": 1, "chegada_b_ms": 2}).status_code == 401


# --- detecção de microfonia no RTA ----------------------------------------------------------
def _ruido_com_tom(freq, amp, semente=0, n=16384, fs=medicao.FS_PADRAO):
    rng = np.random.default_rng(semente)
    t = np.arange(n) / fs
    return 0.01 * rng.standard_normal(n) + amp * np.sin(2 * np.pi * freq * t)


def test_ruido_sozinho_nao_acusa_microfonia():
    d = medicao.DetectorMicrofonia()
    for i in range(20):
        assert d.atualizar(_ruido_com_tom(1000, 0.0, semente=i)) == []


def test_tom_que_cresce_e_acusado_perto_da_banda_certa():
    d = medicao.DetectorMicrofonia()
    avisos = []
    for i in range(8):
        avisos = d.atualizar(_ruido_com_tom(2490, 0.02 * 1.5 ** i, semente=i))
    assert avisos and avisos[0]["subindo"] is True
    assert avisos[0]["freq"] == pytest.approx(2490, rel=0.02)
    assert avisos[0]["banda_eq"] == 2500


def test_tom_curto_nao_acusa_e_tom_firme_longo_sim():
    d = medicao.DetectorMicrofonia()
    for i in range(3):
        assert d.atualizar(_ruido_com_tom(800, 0.1, semente=i)) == []
    for i in range(3, 14):
        avisos = d.atualizar(_ruido_com_tom(800, 0.1, semente=i))
    assert avisos and avisos[0]["subindo"] is False


def test_tom_que_some_por_varias_leituras_zera_a_contagem():
    d = medicao.DetectorMicrofonia()
    for i in range(4):
        d.atualizar(_ruido_com_tom(800, 0.1 * 2 ** i, semente=i))
    for i in range(4):  # mais que LEITURAS_SEM_TOM sem o tom: a trilha cai
        d.atualizar(_ruido_com_tom(800, 0.0, semente=20 + i))
    assert d.atualizar(_ruido_com_tom(800, 0.8, semente=10)) == []


def test_falha_curta_nao_zera_o_tom_firme():
    d = medicao.DetectorMicrofonia()
    for i in range(3):
        d.atualizar(_ruido_com_tom(800, 0.1, semente=i))
    d.atualizar(_ruido_com_tom(800, 0.0, semente=9))  # uma leitura sem o tom
    avisos = []
    for i in range(10, 19):  # 9 leituras com o tom: 3 + 9 = 12 presentes
        avisos = d.atualizar(_ruido_com_tom(800, 0.1, semente=i))
    assert avisos and avisos[0]["banda_eq"] == 800
    assert avisos[0]["subindo"] is False


def test_rta_simulado_traz_lista_de_microfonia(admin):
    c, h = admin
    assert c.post("/api/medicao/rta/iniciar", json={"simulado": True}, headers=h).status_code == 200
    r = c.get("/api/medicao/rta", headers=h)
    assert r.status_code == 200 and r.json()["microfonia"] == []
