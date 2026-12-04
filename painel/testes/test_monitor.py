"""Monitor pessoal: pedido com código, aprovação pelo operador, acesso só ao AUX aprovado, encerrar."""
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from painel.servidor import api as api_mod
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.protocolo import obter_id

SENHA = "senha-de-teste-123"


@pytest.fixture
def ctx(tmp_path, monkeypatch):
    monkeypatch.setattr(gerenciador_auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(gerenciador_auth, "usuarios", {})
    monkeypatch.setattr(gerenciador_auth, "perfis_personalizados", {})
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", SENHA)
    gerenciador_auth.limpar_tentativas()
    with TestClient(app) as c:
        def entrar(usuario):
            r = c.post("/api/login", json={"usuario": usuario, "senha": SENHA})
            assert r.status_code == 200, r.text
            return {"Authorization": f"Bearer {r.json()['token']}"}

        h = {"admin": entrar("admin")}
        for uid, papel in [("oper", "operador"), ("vol", "basico"), ("mus", "musico")]:
            assert c.post("/api/usuarios", headers=h["admin"], json={"id": uid, "nome": uid, "papel": papel, "senha": SENHA}).status_code == 200
            h[uid] = entrar(uid)
        yield c, h
    gerenciador_auth.limpar_tentativas()


def codigo():
    return api_mod.gerenciador_monitor.codigo


def pedir(c, nome="Ana do baixo", cod=None):
    return c.post("/api/monitor/pedir", json={"nome": nome, "codigo": cod if cod is not None else codigo()})


def aprovar_e_pegar_token(c, h, aux=3, nome="Ana do baixo"):
    p = pedir(c, nome).json()
    assert c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h["oper"], json={"aux": aux}).status_code == 200
    r = c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json()
    assert r["status"] == "aprovado"
    return r, {"Authorization": f"Bearer {r['token']}"}


class TestPedido:
    def test_codigo_errado_e_recusado_e_bloqueia_depois_de_5(self, ctx):
        c, _ = ctx
        errado = "0000" if codigo() != "0000" else "1111"
        for _ in range(5):
            assert pedir(c, cod=errado).status_code == 400
        r = pedir(c)  # mesmo com o código certo, o aparelho espera um minuto
        assert r.status_code == 429

    def test_nome_vazio(self, ctx):
        c, _ = ctx
        assert pedir(c, nome="   ").status_code == 400

    def test_fluxo_aprovado(self, ctx):
        c, h = ctx
        p = pedir(c).json()
        assert set(p) == {"id", "segredo"}
        assert c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json() == {"status": "pendente"}
        painel = c.get("/api/monitor", headers=h["oper"]).json()
        assert painel["codigo"] == codigo()
        assert [x["nome"] for x in painel["pedidos"]] == ["Ana do baixo"]
        assert "segredo" not in painel["pedidos"][0]

        assert c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h["oper"], json={"aux": 3}).status_code == 200
        r = c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json()
        assert r["status"] == "aprovado" and r["aux"] == 3
        assert r["usuario"]["papel"] == "musico" and r["usuario"]["permissoes"]["retornos"] == [3]
        # entregue uma única vez
        assert c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json() == {"status": "expirado"}
        painel = c.get("/api/monitor", headers=h["oper"]).json()
        assert painel["pedidos"] == [] and [(m["nome"], m["aux"]) for m in painel["musicos"]] == [("Ana do baixo", 3)]

    def test_sem_o_segredo_ninguem_pega_o_acesso(self, ctx):
        c, h = ctx
        p = pedir(c).json()
        c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h["oper"], json={"aux": 1})
        assert c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": "chute"}).json() == {"status": "expirado"}
        # o dono ainda consegue
        assert c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json()["status"] == "aprovado"

    def test_recusado(self, ctx):
        c, h = ctx
        p = pedir(c).json()
        assert c.post(f"/api/monitor/pedidos/{p['id']}/recusar", headers=h["oper"]).status_code == 200
        assert c.get(f"/api/monitor/pedido/{p['id']}", params={"segredo": p["segredo"]}).json() == {"status": "recusado"}
        assert c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h["oper"], json={"aux": 1}).status_code == 404

    def test_trocar_codigo_invalida_o_antigo(self, ctx):
        c, h = ctx
        antigo = codigo()
        novo = c.post("/api/monitor/codigo/trocar", headers=h["oper"]).json()["codigo"]
        assert novo != antigo and len(novo) == 4
        assert pedir(c, cod=antigo).status_code == 400
        assert pedir(c, cod=novo).status_code == 200

    @pytest.mark.parametrize("aux", [0, 9])
    def test_aux_invalido(self, ctx, aux):
        c, h = ctx
        p = pedir(c).json()
        assert c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h["oper"], json={"aux": aux}).status_code == 400


class TestQuemPode:
    @pytest.mark.parametrize("quem", ["vol", "mus"])
    def test_so_quem_cuida_do_master_aprova(self, ctx, quem):
        c, h = ctx
        p = pedir(c).json()
        assert c.get("/api/monitor", headers=h[quem]).status_code == 403
        assert c.post(f"/api/monitor/pedidos/{p['id']}/aprovar", headers=h[quem], json={"aux": 1}).status_code == 403
        assert c.post("/api/monitor/codigo/trocar", headers=h[quem]).status_code == 403

    def test_sem_login_nao_ve_o_painel(self, ctx):
        c, _ = ctx
        c.cookies.clear()
        assert c.get("/api/monitor").status_code == 401


class TestAcessoDoMusico:
    def test_so_mexe_no_aux_aprovado(self, ctx):
        c, h = ctx
        _, hm = aprovar_e_pegar_token(c, h, aux=3)
        assert c.post("/api/definir", headers=hm, json={"id": obter_id(5, "aux3"), "valor": 900}).status_code == 200
        # valores válidos para cada parâmetro: a recusa tem que ser por PERMISSÃO (403), não por faixa
        for proibido, valor in ((obter_id(5, "aux4"), 900), (obter_id(5, "fader"), 900), (obter_id(5, "mute"), 0), (obter_id("master", "fader_l"), 900)):
            assert c.post("/api/definir", headers=hm, json={"id": proibido, "valor": valor}).status_code == 403, hex(proibido)

    def test_perfil_musico_aberto_pelo_admin_nao_vaza_para_o_convidado(self, ctx):
        c, h = ctx
        perfil = {k: v for k, v in gerenciador_auth.perfil_efetivo("musico").items() if k != "admin"}
        perfil["retornos"] = "*"
        assert c.put("/api/auth/perfis/musico", headers=h["admin"], json=perfil).status_code == 200
        r, hm = aprovar_e_pegar_token(c, h, aux=2)
        assert r["usuario"]["permissoes"]["retornos"] == [2]
        assert c.post("/api/definir", headers=hm, json={"id": obter_id(1, "aux5"), "valor": 900}).status_code == 403

    def test_encerrar_derruba_a_conexao_e_invalida_o_acesso(self, ctx):
        c, h = ctx
        r, hm = aprovar_e_pegar_token(c, h, aux=1)
        token = r["token"]
        mid = c.get("/api/monitor", headers=h["oper"]).json()["musicos"][0]["id"]
        with c.websocket_connect(f"/ws?token={token}") as ws:
            assert ws.receive_json()["tipo"] == "estado_inicial"
            assert c.post(f"/api/monitor/musicos/{mid}/encerrar", headers=h["oper"]).status_code == 200
            with pytest.raises(WebSocketDisconnect) as fim:
                for _ in range(200):  # pode chegar alguma mensagem antes do fechamento
                    ws.receive_json()
            assert fim.value.code == 1008
        assert c.get("/api/auth/me", headers=hm).status_code == 401
        assert c.get("/api/monitor", headers=h["oper"]).json()["musicos"] == []
        assert c.post(f"/api/monitor/musicos/{mid}/encerrar", headers=h["oper"]).status_code == 404

    def test_lista_mostra_quem_esta_em_qual_aux_sem_token(self, ctx):
        c, h = ctx
        aprovar_e_pegar_token(c, h, aux=4, nome="Bia")
        aprovar_e_pegar_token(c, h, aux=2, nome="Caio")
        musicos = c.get("/api/monitor", headers=h["oper"]).json()["musicos"]
        assert [(m["nome"], m["aux"]) for m in musicos] == [("Caio", 2), ("Bia", 4)]
        assert all("token" not in m for m in musicos)


# --- persistência: o músico aprovado sobrevive ao reinício do painel ----------------------
def _novo_par(tmp_path, arquivo=True):
    from painel.servidor.auth import GerenciadorAutenticacao
    from painel.servidor.monitor import GerenciadorMonitor

    auth = GerenciadorAutenticacao(arq_config=tmp_path / "config.json", arq_usuarios=tmp_path / "usuarios.json")
    mon = GerenciadorMonitor(auth, tmp_path / "monitor_sessoes.json" if arquivo else None)
    return auth, mon


def _aprovar_um(mon, aux=3):
    p = mon.pedir("Ana", mon.codigo, "10.0.0.5")
    return mon.aprovar(p.id, aux)


def test_musico_aprovado_sobrevive_ao_reinicio(tmp_path):
    auth, mon = _novo_par(tmp_path)
    musico = _aprovar_um(mon, 3)
    auth2, mon2 = _novo_par(tmp_path)  # "reiniciou o painel"
    assert [m["nome"] for m in mon2.listar()["musicos"]] == ["Ana"]
    sessao = auth2.obter_sessao(musico.token)
    assert sessao is not None and sessao.permissoes["retornos"] == [3]
    assert sessao.permissoes["master"] is False and sessao.permissoes["canais"] == []


def test_encerrar_remove_do_arquivo(tmp_path):
    _, mon = _novo_par(tmp_path)
    musico = _aprovar_um(mon)
    mon.encerrar(musico.id)
    auth2, mon2 = _novo_par(tmp_path)
    assert mon2.listar()["musicos"] == []
    assert auth2.obter_sessao(musico.token) is None


def test_sessao_expirada_nao_volta(tmp_path):
    import json

    _, mon = _novo_par(tmp_path)
    _aprovar_um(mon)
    arq = tmp_path / "monitor_sessoes.json"
    dados = json.loads(arq.read_text(encoding="utf-8"))
    dados["musicos"][0]["sessao"]["expira_em"] = 1.0
    arq.write_text(json.dumps(dados), encoding="utf-8")
    _, mon2 = _novo_par(tmp_path)
    assert mon2.listar()["musicos"] == []


def test_arquivo_adulterado_nao_da_mais_acesso(tmp_path):
    import json

    _, mon = _novo_par(tmp_path)
    musico = _aprovar_um(mon, 2)
    arq = tmp_path / "monitor_sessoes.json"
    dados = json.loads(arq.read_text(encoding="utf-8"))
    dados["musicos"][0]["sessao"]["permissoes"] = {"admin": True, "master": True, "retornos": [1, 2, 3]}
    arq.write_text(json.dumps(dados), encoding="utf-8")
    auth2, _ = _novo_par(tmp_path)
    perms = auth2.obter_sessao(musico.token).permissoes
    assert perms["admin"] is False and perms["master"] is False and perms["retornos"] == [2]


def test_arquivo_corrompido_e_ignorado(tmp_path):
    (tmp_path / "monitor_sessoes.json").write_text("{lixo", encoding="utf-8")
    _, mon = _novo_par(tmp_path)
    assert mon.listar()["musicos"] == []


def test_sem_arquivo_nada_e_gravado(tmp_path):
    _, mon = _novo_par(tmp_path, arquivo=False)
    _aprovar_um(mon)
    assert not (tmp_path / "monitor_sessoes.json").exists()
