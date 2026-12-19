"""Presets de canal: conversão, presets de fábrica, permissões, aplicar e desfazer."""
import time

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from painel.servidor import api as api_mod
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.presets import AJUSTES_NEUTROS, AjustesCanal, de_parametros, ids_do_canal, para_parametros, validar_parametros
from painel.servidor.presets_fabrica import PRESETS_FABRICA
from painel.servidor.protocolo import obter_id

SENHA = "senha-de-teste-123"


def _ajustes(**mudancas) -> dict:
    a = AJUSTES_NEUTROS.model_dump()
    for chave, valor in mudancas.items():
        a[chave] = valor
    return a


# ---------------------------------------------------------------------------- conversão

class TestConversao:
    @pytest.mark.parametrize("canal", [1, 12, 24])
    def test_presets_de_fabrica_passam_na_validacao_da_mesa_e_fazem_ida_e_volta(self, canal):
        for p in PRESETS_FABRICA:
            pares = para_parametros(canal, p.ajustes)
            validar_parametros(pares)  # mesma trava de qualquer escrita
            volta = de_parametros(canal, dict(pares))
            assert volta.model_dump(exclude={"corta_graves_sugerido_hz"}) == p.ajustes.model_dump(exclude={"corta_graves_sugerido_hz"}), p.id

    def test_preset_nunca_toca_ganho_fader_pan_mute_48v_nem_envios(self):
        proibidos = {obter_id(1, t) for t in ("ganho", "fader", "pan", "mute", "48v", "fase", "atraso", "main_l", "main_r", "fx1", "fx2")}
        proibidos |= {obter_id(1, f"aux{k}") for k in range(1, 9)}
        assert not proibidos & set(ids_do_canal(1))

    def test_unidades(self):
        a = AjustesCanal(**_ajustes(
            gate={"ligado": True, "threshold_db": -40},
            compressor={"ligado": True, "threshold_db": -20, "ratio": 3, "ratio_infinito": False, "attack_ms": 30, "release_ms": 200, "ganho_db": 6},
        ))
        v = dict(para_parametros(24, a))
        assert v[obter_id(24, "gate_threshold")] == 40
        assert v[obter_id(24, "gate")] == 1
        assert v[obter_id(24, "comp_threshold")] == 0x8000 | 200  # -20,0 dB (confirmado na mesa: 0x80C8)
        assert v[obter_id(24, "comp_ratio")] == 300
        assert v[obter_id(24, "comp_attack")] == 300
        assert v[obter_id(24, "comp_release")] == 2000
        assert v[obter_id(24, "comp_ganho")] == 1260  # +6,0 dB (confirmado: 1260)

    def test_ratio_infinito(self):
        a = AjustesCanal(**_ajustes(compressor={**AJUSTES_NEUTROS.compressor.model_dump(), "ratio_infinito": True}))
        assert dict(para_parametros(1, a))[obter_id(1, "comp_ratio")] == 4000  # Infinity do firmware 1.0.3 (era 6000 na 1.0.2)

    def test_liga_desliga_vem_por_ultimo(self):
        ultimos = [pid for pid, _ in para_parametros(1, AJUSTES_NEUTROS)][-2:]
        assert ultimos == [obter_id(1, "gate"), obter_id(1, "compressor")]

    @pytest.mark.parametrize("mudanca", [
        {"eq": AJUSTES_NEUTROS.model_dump()["eq"][:4]},
        {"eq": [dict(b, ganho_db=13) for b in AJUSTES_NEUTROS.model_dump()["eq"]]},
        {"gate": {"ligado": True, "threshold_db": 5}},
        {"compressor": {**AJUSTES_NEUTROS.compressor.model_dump(), "threshold_db": -70}},
    ])
    def test_valores_fora_da_faixa_sao_recusados(self, mudanca):
        with pytest.raises(ValidationError):
            AjustesCanal(**_ajustes(**mudanca))


# ---------------------------------------------------------------------------- API

@pytest.fixture
def clientes(tmp_path, monkeypatch):
    monkeypatch.setattr(gerenciador_auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(gerenciador_auth, "usuarios", {})
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", SENHA)
    gerenciador_auth.limpar_tentativas()
    with TestClient(app) as c:
        def entrar(usuario):
            r = c.post("/api/login", json={"usuario": usuario, "senha": SENHA})
            assert r.status_code == 200, r.text
            return {"Authorization": f"Bearer {r.json()['token']}"}

        h = {"admin": entrar("admin")}
        for uid, papel, perms in [
            ("oper", "operador", None),
            ("vol", "basico", None),
            ("mus", "musico", None),
            ("so1", "operador", {"master": False, "canais": [1], "retornos": [], "equalizador": True, "dinamica": True,
                                 "preamp": False, "mute_groups": False, "cenas_salvar": False, "cenas_carregar": False,
                                 "ajustes_canal": False, "admin": False}),
        ]:
            corpo = {"id": uid, "nome": uid, "papel": papel, "senha": SENHA}
            if perms:
                corpo["permissoes"] = perms
            r = c.post("/api/usuarios", headers=h["admin"], json=corpo)
            assert r.status_code == 200, r.text
            h[uid] = entrar(uid)
        yield c, h
    gerenciador_auth.limpar_tentativas()


def _preset(nome="Minha voz", **mud):
    return {"nome": nome, "categoria": "Voz", "descricao": "teste", "ajustes": _ajustes(**mud)}


class TestApiPresets:
    def test_lista_traz_os_de_fabrica_e_nenhum_meu(self, clientes):
        c, h = clientes
        r = c.get("/api/presets", headers=h["vol"])
        assert r.status_code == 200
        dados = r.json()
        assert len(dados["fabrica"]) == len(PRESETS_FABRICA) and dados["meus"] == []
        assert all(p["fabrica"] for p in dados["fabrica"])

    def test_salvar_listar_excluir(self, clientes):
        c, h = clientes
        r = c.post("/api/presets", headers=h["oper"], json=_preset())
        assert r.status_code == 200, r.text
        pid = r.json()["preset"]["id"]
        assert pid == "meu-minha-voz"
        assert [p["id"] for p in c.get("/api/presets", headers=h["oper"]).json()["meus"]] == [pid]
        assert c.post("/api/presets", headers=h["oper"], json=_preset("minha VOZ")).status_code == 400  # nome repetido
        assert c.delete(f"/api/presets/{pid}", headers=h["oper"]).status_code == 200
        assert c.delete(f"/api/presets/{pid}", headers=h["oper"]).status_code == 404
        assert c.get("/api/presets", headers=h["oper"]).json()["meus"] == []

    def test_preset_de_fabrica_nao_pode_ser_excluido(self, clientes):
        c, h = clientes
        assert c.delete("/api/presets/fabrica-neutro", headers=h["admin"]).status_code == 400

    def test_quem_nao_mexe_em_eq_e_dinamica_nao_salva_nem_exclui(self, clientes):
        c, h = clientes
        for quem in ("vol", "mus"):
            assert c.post("/api/presets", headers=h[quem], json=_preset()).status_code == 403, quem
            assert c.delete("/api/presets/meu-x", headers=h[quem]).status_code == 403, quem

    def test_importar_arquivo_invalido_e_recusado(self, clientes):
        c, h = clientes
        ruim = _preset()
        ruim["ajustes"]["eq"] = ruim["ajustes"]["eq"][:2]
        assert c.post("/api/presets", headers=h["oper"], json=ruim).status_code == 422


class TestAplicar:
    def test_aplica_no_canal_e_devolve_o_anterior(self, clientes):
        c, h = clientes
        mesa = api_mod.mesa_cliente
        bumbo = next(p for p in PRESETS_FABRICA if p.id == "fabrica-bumbo")
        intocaveis = [obter_id(5, t) for t in ("ganho", "fader", "mute", "48v", "pan")]
        antes_intocaveis = {pid: mesa.estado.get(pid) for pid in intocaveis}
        antes = de_parametros(5, mesa.obter_estado_completo()).model_dump()

        r = c.post("/api/canal/5/ajustes", headers=h["oper"], json={"ajustes": bumbo.ajustes.model_dump()})
        assert r.status_code == 200, r.text
        assert r.json()["escritos"] == len(ids_do_canal(5))
        assert r.json()["anterior"] == antes
        for pid, valor in para_parametros(5, bumbo.ajustes):
            assert mesa.estado[pid] == valor
        assert {pid: mesa.estado.get(pid) for pid in intocaveis} == antes_intocaveis

        # o que a tela mostra como "ajustes atuais" agora é o bumbo
        atual = c.get("/api/canal/5/ajustes", headers=h["oper"]).json()["ajustes"]
        assert atual == bumbo.ajustes.model_copy(update={"corta_graves_sugerido_hz": None}).model_dump()

    def test_desfazer_volta_exatamente_ao_que_era(self, clientes):
        c, h = clientes
        mesa = api_mod.mesa_cliente
        ids = ids_do_canal(7)
        original = {pid: mesa.estado.get(pid) for pid in ids}
        voz = next(p for p in PRESETS_FABRICA if p.id == "fabrica-voz-masculina")
        anterior = c.post("/api/canal/7/ajustes", headers=h["admin"], json={"ajustes": voz.ajustes.model_dump()}).json()["anterior"]
        r = c.post("/api/canal/7/ajustes", headers=h["admin"], json={"ajustes": anterior})
        assert r.status_code == 200, r.text
        # O cliente da mesa manda no máximo uma escrita a cada ~50 ms por parâmetro: um Desfazer
        # logo em seguida fica agendado e chega um instante depois.
        time.sleep(0.4)
        voltou = {pid: mesa.estado.get(pid) for pid in ids}
        # A frequência do EQ abaixo de 100 Hz guarda bit 15 + décimos de Hz: o Desfazer devolve a mesma frequência
        # (o simulador começa com 63 "solto", que a mesa real guardaria como 0x8000 + 630).
        from painel.servidor.protocolo import PARAMETROS_PERMITIDOS, eq_freq_para_hz

        for pid in ids:
            if PARAMETROS_PERMITIDOS[pid].tipo.startswith("eq_freq"):
                assert eq_freq_para_hz(voltou[pid]) == eq_freq_para_hz(original[pid]), hex(pid)
            else:
                assert voltou[pid] == original[pid], hex(pid)

    @pytest.mark.parametrize("quem", ["vol", "mus"])
    def test_perfis_sem_eq_e_dinamica_nao_aplicam(self, clientes, quem):
        c, h = clientes
        r = c.post("/api/canal/1/ajustes", headers=h[quem], json={"ajustes": AJUSTES_NEUTROS.model_dump()})
        assert r.status_code == 403

    def test_so_nos_canais_liberados(self, clientes):
        c, h = clientes
        corpo = {"ajustes": AJUSTES_NEUTROS.model_dump()}
        assert c.post("/api/canal/1/ajustes", headers=h["so1"], json=corpo).status_code == 200
        assert c.post("/api/canal/2/ajustes", headers=h["so1"], json=corpo).status_code == 403
        assert c.get("/api/canal/2/ajustes", headers=h["so1"]).status_code == 403

    def test_canal_invalido(self, clientes):
        c, h = clientes
        assert c.post("/api/canal/25/ajustes", headers=h["admin"], json={"ajustes": AJUSTES_NEUTROS.model_dump()}).status_code == 400
        assert c.get("/api/canal/0/ajustes", headers=h["admin"]).status_code == 400

    def test_sem_leitura_da_mesa_nao_ha_desfazer_nem_salvar_do_canal(self, clientes, monkeypatch):
        c, h = clientes
        mesa = api_mod.mesa_cliente
        monkeypatch.setattr(mesa, "permitir_estado_local", False)
        monkeypatch.setattr(mesa, "conectado", True)
        monkeypatch.setattr(mesa, "conhecidos", set())
        assert c.get("/api/canal/3/ajustes", headers=h["admin"]).status_code == 409

        async def definir_falso(pid, valor, espelhar=True):
            mesa.estado[pid] = valor

        monkeypatch.setattr(mesa, "definir", definir_falso)
        r = c.post("/api/canal/3/ajustes", headers=h["admin"], json={"ajustes": AJUSTES_NEUTROS.model_dump()})
        assert r.status_code == 200
        assert r.json()["anterior"] is None  # valor padrão não é "anterior" de verdade

    def test_mesa_desconectada(self, clientes, monkeypatch):
        c, h = clientes
        mesa = api_mod.mesa_cliente
        monkeypatch.setattr(mesa, "permitir_estado_local", False)
        monkeypatch.setattr(mesa, "conectado", False)
        r = c.post("/api/canal/1/ajustes", headers=h["admin"], json={"ajustes": AJUSTES_NEUTROS.model_dump()})
        assert r.status_code == 503
