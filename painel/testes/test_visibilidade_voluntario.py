"""Padrão do Voluntário (só volume e mute), renomear canal só para administrador,
WebSocket com id/valor inválidos e conferência estática do front (o que o perfil não pode usar não aparece)."""

import re
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from painel.servidor.api import app, gerenciador_auth
from painel.servidor.auth import PERMISSOES_PADRAO
from painel.servidor.protocolo import obter_id

RAIZ = Path(__file__).resolve().parents[1]
APP_JS = (RAIZ / "web" / "app.js").read_text(encoding="utf-8")
INDEX_HTML = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")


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


def _criar(c, h, uid, papel):
    corpo = {"id": uid, "nome": uid, "papel": papel, "senha": "senha-" + uid}
    assert c.post("/api/usuarios", json=corpo, headers=h).status_code == 200
    return _login(c, uid, "senha-" + uid)


def _definir(c, h, pid, valor):
    return c.post("/api/definir", json={"id": pid, "valor": valor}, headers=h)


class TestPadraoDoVoluntario:
    def test_permissoes_padrao(self):
        p = PERMISSOES_PADRAO["basico"]
        assert p["master"] is False
        assert p["cenas_carregar"] is False
        assert p["cenas_salvar"] is False
        for k in ("equalizador", "dinamica", "preamp", "mute_groups", "admin"):
            assert p[k] is False, k
        assert p["canais"] == "*" and p["retornos"] == []
        assert p["ajustes_canal"] is False

    def test_so_mexe_em_volume_e_mute_do_canal(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol1", "basico")
            assert _definir(c, vol, obter_id(3, "fader"), 800).status_code == 200
            assert _definir(c, vol, obter_id(3, "mute"), 0).status_code == 200
            # Master (fader e mute), preamp, 48 V, EQ e cenas: recusado
            assert _definir(c, vol, obter_id("master", "fader_l"), 800).status_code == 403
            assert _definir(c, vol, obter_id("master", "mute_l"), 0).status_code == 403
            assert _definir(c, vol, obter_id(3, "ganho"), 10).status_code == 403
            assert c.post("/api/silenciar-tudo", headers=vol).status_code == 403

    def test_cenas_carregar_recusado(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol1", "basico")
            r = c.post("/api/cenas/qualquer/carregar", headers=vol)
            assert r.status_code in (403, 404)
            assert r.status_code == 403

    def test_administrador_pode_liberar_o_master_no_editor(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol1", "basico")
            assert c.put("/api/auth/perfis/basico", json={"master": True}, headers=adm).status_code == 200
            try:
                assert _definir(c, vol, obter_id("master", "fader_l"), 800).status_code == 200
            finally:
                c.delete("/api/auth/perfis/basico", headers=adm)

    def test_rotulo_do_perfil_no_front(self):
        assert "Só sobe e desce o volume e muta os canais." in APP_JS


class TestRenomearCanal:
    def test_post_exige_administrador(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            for papel in ("operador", "basico", "musico", "leitura"):
                h = _criar(c, adm, "u_" + papel, papel)
                r = c.post("/api/canal/nome", json={"canal": 2, "nome": "Teste"}, headers=h)
                assert r.status_code == 403, papel
            r = c.post("/api/canal/nome", json={"canal": 2, "nome": "Voz"}, headers=adm)
            assert r.status_code == 200

    def test_ws_renomear_nao_admin_recusado(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            h = _criar(c, adm, "op1", "operador")
            tok = h["Authorization"].split()[1]
            with c.websocket_connect(f"/ws?token={tok}") as ws:
                ws.receive_json()
                ws.send_json({"tipo": "renomear_canal", "canal": 2, "nome": "X"})
                # Mensagens de medidores podem chegar antes da resposta: ignora até achar a resposta.
                msg = ws.receive_json()
                for _ in range(50):
                    if msg.get("tipo") != "medidores":
                        break
                    msg = ws.receive_json()
                assert msg["tipo"] == "erro_permissao"


class TestWebSocketEntradaInvalida:
    @pytest.mark.parametrize("pid,valor", [("abc", 1), (None, 1), ([1], 1), ({"a": 1}, 1), (1, "xx"), (1, [2]), (1.5e400, 1)])
    def test_definir_com_lixo_nao_derruba_a_conexao(self, pid, valor):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            tok = adm["Authorization"].split()[1]
            with c.websocket_connect(f"/ws?token={tok}") as ws:
                ws.receive_json()
                for tipo in ("definir", "definir_suave"):
                    ws.send_json({"tipo": tipo, "id": pid, "valor": valor})
                # a conexao continua de pe: um comando valido ainda funciona
                ws.send_json({"tipo": "renomear_canal", "canal": "x", "nome": "Y"})
                ws.send_json({"tipo": "renomear_canal", "canal": 5, "nome": "Teclado"})
                vistos = []
                for _ in range(6):
                    m = ws.receive_json()
                    vistos.append(m)
                    if m.get("tipo") == "canal_renomeado":
                        break
                assert vistos[-1] == {"tipo": "canal_renomeado", "canal": 5, "nome": "Teclado"}
                assert any(m.get("tipo") == "erro" for m in vistos) or pid is None


class TestFrontEscondeOQueNaoPode:
    """Conferência estática: cada controle sensível tem uma regra de visibilidade por permissão."""

    @pytest.mark.parametrize("seletor", [
        "#btn-silenciar-tudo", "#btn-abrir-eq-master", "#btn-renomear-canal-view",
        ".card-canal-eq", ".linha-dinamica", "#tab-tipo-mg", "#btn-abrir-conectar-mesa",
        "#btn-alternar-modo-demo-sistema", "#btn-abrir-modal-nova-cena", "#btn-abrir-modal-48v",
    ])
    def test_seletor_tem_regra(self, seletor):
        assert seletor in APP_JS

    def test_botao_eq_retorno_removido(self):
        assert "btn-eq-retorno" not in INDEX_HTML

    def test_card_cuidado_escondido(self):
        assert re.search(r'<section class="card-cuidado oculto"', INDEX_HTML)

    def test_handler_ignora_faixa_sem_canal(self):
        assert '.canal-strip[data-canal]' in APP_JS

    def test_sem_window_confirm(self):
        assert "window.confirm(" not in APP_JS
        assert not re.search(r"(?<![\w.])confirm\(", APP_JS)

    def test_master_usa_seletor_real(self):
        assert 'getElementById("coluna-master")' not in APP_JS
        assert 'document.querySelector(".master-strip")' in APP_JS


class TestAjustesCanal:
    """Capacidade 'ajustes_canal': pan, atraso do canal e envios MAIN/FX. AUX seguem 'retornos'."""

    def test_padroes_por_perfil(self):
        assert PERMISSOES_PADRAO["admin"]["ajustes_canal"] is True
        assert PERMISSOES_PADRAO["operador"]["ajustes_canal"] is True
        for papel in ("basico", "musico", "leitura"):
            assert PERMISSOES_PADRAO[papel]["ajustes_canal"] is False

    def test_voluntario_so_volume_e_mute(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol2", "basico")
            assert _definir(c, vol, obter_id(3, "fader"), 800).status_code == 200
            assert _definir(c, vol, obter_id(3, "mute"), 0).status_code == 200
            for tipo, v in (("pan", 100), ("atraso", 5), ("aux1", 300), ("main_l", 1200), ("fx1", 100)):
                assert _definir(c, vol, obter_id(3, tipo), v).status_code == 403, tipo

    def test_voluntario_nao_passa_de_mais_6_db_no_servidor(self):
        """O teto do Modo Simples vale no servidor: nem pelo mixer completo o voluntário passa de +6 dB."""
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol9", "basico")
            pid = obter_id(3, "fader")
            assert _definir(c, adm, pid, 1200).json()["valor"] == 1200
            assert _definir(c, vol, pid, 1300).json()["valor"] == 1260
            assert _definir(c, vol, pid, 1250).json()["valor"] == 1250
            # O operador deixou acima do teto: o voluntário pode descer, mas não subir mais.
            from painel.servidor import api as api_mod
            api_mod.mesa_cliente.estado[pid] = 1290
            assert _definir(c, vol, pid, 1300).json()["valor"] == 1290
            assert _definir(c, vol, pid, 1280).json()["valor"] == 1280
            api_mod.mesa_cliente.estado[pid] = 1280
            assert _definir(c, vol, pid, 1300).json()["valor"] == 1280

    def test_operador_nao_tem_teto(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            op = _criar(c, adm, "op9", "operador")
            assert _definir(c, op, obter_id(3, "fader"), 1300).json()["valor"] == 1300

    def test_operador_mantem_pan_atraso_envios(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            op = _criar(c, adm, "op2", "operador")
            for tipo, v in (("pan", 100), ("atraso", 5), ("aux1", 300), ("fx1", 100)):
                assert _definir(c, op, obter_id(3, tipo), v).status_code == 200, tipo

    def test_musico_continua_no_proprio_aux_mas_sem_pan_nem_fx(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            mus = _criar(c, adm, "mus2", "musico")
            assert _definir(c, mus, obter_id(3, "aux1"), 300).status_code == 200
            assert _definir(c, mus, obter_id(3, "aux2"), 300).status_code == 403
            assert _definir(c, mus, obter_id(3, "pan"), 100).status_code == 403
            assert _definir(c, mus, obter_id(3, "fx1"), 100).status_code == 403

    def test_admin_libera_ajustes_no_editor(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            vol = _criar(c, adm, "vol3", "basico")
            assert c.put("/api/auth/perfis/basico", json={"ajustes_canal": True}, headers=adm).status_code == 200
            try:
                assert _definir(c, vol, obter_id(3, "pan"), 100).status_code == 200
                assert _definir(c, vol, obter_id(3, "atraso"), 5).status_code == 200
            finally:
                c.delete("/api/auth/perfis/basico", headers=adm)

    def test_ajustes_canal_deve_ser_booleano(self):
        with TestClient(app) as c:
            adm = _login(c, "admin", "senha-de-teste")
            assert c.put("/api/auth/perfis/basico", json={"ajustes_canal": "sim"}, headers=adm).status_code == 400

    def test_usuario_antigo_segue_o_padrao_novo(self):
        """Usuário criado antes da capacidade (sem a chave) e sem ajuste individual segue o perfil."""
        import copy
        antigo = {k: v for k, v in copy.deepcopy(PERMISSOES_PADRAO["basico"]).items() if k != "ajustes_canal"}
        antigo["retornos"] = "*"
        u = {"papel": "basico", "permissoes": antigo}
        p = gerenciador_auth.permissoes_do_usuario(u)
        assert p["ajustes_canal"] is False and p["retornos"] == []
        # com ajuste individual (ex.: master liberado) mantém o que tinha, sem pan/atraso
        antigo["master"] = True
        p2 = gerenciador_auth.permissoes_do_usuario({"papel": "basico", "permissoes": antigo})
        assert p2["master"] is True and p2["ajustes_canal"] is False and p2["retornos"] == "*"

    def test_front_esconde_pan_atraso_e_modal_48v(self):
        assert "ajustes_canal" in APP_JS and "podeAjustesCanalTela" in APP_JS
        assert "Ajustes do canal: pan, atraso e nomes" in APP_JS
        assert "select-canal-48v" in INDEX_HTML and "canalModal48v" in APP_JS
        assert "abrirModal48v(1)" not in APP_JS
        assert "MASTER L</span>" not in INDEX_HTML and "DIGI L</span>" in INDEX_HTML
        assert "Canais 21 e 22" not in INDEX_HTML and "Canais 23 e 24" not in INDEX_HTML
