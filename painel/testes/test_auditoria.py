"""Registro de alterações do painel: descrição, junção de mexidas seguidas, filtros, API e permissões do WebSocket."""
import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor import auditoria as A
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.protocolo import obter_id, obter_id_dca

SENHA = "senha-de-teste-123"


class TestDescricao:
    def test_textos(self):
        assert A.descrever_parametro(obter_id(3, "fader"), 1100) == "CH 3 volume −10,0 dB"
        assert A.descrever_parametro(obter_id(3, "fader"), 0) == "CH 3 volume −∞ dB"
        assert A.descrever_parametro(obter_id(3, "fader"), 1260) == "CH 3 volume +6,0 dB"
        assert A.descrever_parametro(obter_id(3, "mute"), 0) == "CH 3 mutado"
        assert A.descrever_parametro(obter_id(3, "mute"), 1) == "CH 3 aberto"
        assert A.descrever_parametro(obter_id(3, "aux2"), 1200 | 0x8000) == "CH 3 envio para AUX 2 0,0 dB"
        assert A.descrever_parametro(obter_id("master", "mute_l"), 0) == "Master L mutado"
        assert A.descrever_parametro(0xFFFF, 1).startswith("parâmetro 0x")

    def test_textos_com_os_nomes_dados(self):
        nomes = {"3": "Tom 1", "4": "Canal 4", "aux2": "Baixista", "dca1": "Bateria", "mute2": "Banda", "master": "Nave"}
        assert A.descrever_parametro(obter_id(3, "mute"), 0, nomes) == "CH 3 (Tom 1) mutado"
        assert A.descrever_parametro(obter_id(4, "mute"), 0, nomes) == "CH 4 mutado"  # "Canal 4" é o nome de fábrica
        assert A.descrever_parametro(obter_id(3, "aux2"), 1200, nomes) == "CH 3 (Tom 1) envio para AUX 2 (Baixista) 0,0 dB"
        assert A.descrever_parametro(1785, 1200, nomes) == "AUX 2 (Baixista) volume 0,0 dB"
        assert A.descrever_parametro(obter_id_dca(1, "fader"), 1200, nomes) == "DCA 1 (Bateria) volume 0,0 dB"
        assert A.descrever_parametro(obter_id("master", "mute_l"), 0, nomes) == "Master L (Nave) mutado"  # lado sem nome usa o da saída
        assert A.descrever_parametro(obter_id("master", "mute_r"), 0, {**nomes, "master_r": "Transmissão"}) == "Master R (Transmissão) mutado"
        assert A.descrever_parametro(3100, 5, nomes) == "AUX 1 e AUX 2 (Baixista) ajuste de balance envio"  # par de retornos

    def test_comandos_com_os_nomes_dados(self, monkeypatch):
        monkeypatch.setattr(api_mod, "nomes_canais", {"3": "Tom 1", "dca1": "Bateria", "mute2": "Banda"})
        assert api_mod._ws_descricao("dca_alternar_canal", {"dca": 1, "canal": 3}) == "DCA 1 (Bateria): CH 3 (Tom 1) adicionado/retirado"
        assert api_mod._ws_descricao("mute_group_ativar", {"grupo": 2, "ativo": True}) == "Grupo de mute 2 (Banda) ativado"
        assert api_mod._ws_descricao("48v", {"canal": 5, "ligar": False}) == "CH 5 48 V desligado"


class TestGerenciador:
    def test_mexidas_seguidas_viram_uma_linha(self, tmp_path):
        g = A.GerenciadorAuditoria(tmp_path / "a.json")
        g.registrar("Ana", "CH 1 volume −10,0 dB", "p1", agora=100.0)
        g.registrar("Ana", "CH 1 volume −8,0 dB", "p1", agora=101.0)
        g.registrar("Beto", "CH 1 volume −7,0 dB", "p1", agora=102.0)   # outra pessoa: linha nova
        g.registrar("Beto", "CH 1 volume −6,0 dB", "p1", agora=110.0)   # passou do tempo: linha nova
        assert [r["acao"] for r in g.listar()] == ["CH 1 volume −6,0 dB", "CH 1 volume −7,0 dB", "CH 1 volume −8,0 dB"]
        assert g.pessoas() == ["Ana", "Beto"]
        assert [r["quem"] for r in g.listar(quem="Ana")] == ["Ana"]

    def test_guarda_em_disco_e_respeita_o_limite(self, tmp_path):
        arq = tmp_path / "a.json"
        g = A.GerenciadorAuditoria(arq, limite=3)
        for i in range(5):
            g.registrar("Ana", f"ação {i}", agora=float(i))
        assert [r["acao"] for r in A.GerenciadorAuditoria(arq, limite=3).listar()] == ["ação 4", "ação 3", "ação 2"]

    def test_filtro_por_dia_e_arquivo_estragado(self, tmp_path):
        from datetime import datetime
        g = A.GerenciadorAuditoria(None)
        g.registrar("Ana", "ontem", agora=datetime(2026, 12, 10, 20, 0).timestamp())
        g.registrar("Ana", "hoje", agora=datetime(2026, 12, 11, 9, 0).timestamp())
        assert [r["acao"] for r in g.listar(dia="2026-12-10")] == ["ontem"]
        arq = tmp_path / "ruim.json"
        arq.write_text("{isto não é json", encoding="utf-8")
        assert A.GerenciadorAuditoria(arq).listar() == []

    def test_limpar(self, tmp_path):
        g = A.GerenciadorAuditoria(tmp_path / "a.json")
        g.registrar("Ana", "x")
        g.limpar()
        assert g.listar() == []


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
            return r.json()["token"]

        t = {"admin": entrar("admin")}
        h = lambda u: {"Authorization": f"Bearer {t[u]}"}  # noqa: E731
        for uid, papel in [("oper", "operador"), ("vol", "basico"), ("leitor", "leitura")]:
            assert c.post("/api/usuarios", headers=h("admin"), json={"id": uid, "nome": uid.capitalize(), "papel": papel, "senha": SENHA}).status_code == 200
            t[uid] = entrar(uid)
        yield c, h, t
    gerenciador_auth.limpar_tentativas()


class TestApi:
    def test_registra_quem_mexeu_e_so_admin_le(self, clientes):
        c, h, _ = clientes
        pid = obter_id(4, "fader")
        assert c.post("/api/definir", headers=h("oper"), json={"id": pid, "valor": 1100}).status_code == 200
        assert c.post("/api/definir", headers=h("oper"), json={"id": pid, "valor": 1150}).status_code == 200
        r = c.get("/api/auditoria", headers=h("admin")).json()
        linhas = [(x["quem"], x["acao"]) for x in r["registros"]]
        assert ("Oper", "CH 4 volume −5,0 dB") in linhas
        assert ("Oper", "CH 4 volume −10,0 dB") not in linhas          # juntou com a seguinte
        assert "Oper" in r["pessoas"]
        assert c.get("/api/auditoria", headers=h("oper")).status_code == 403
        assert c.get("/api/auditoria?dia=ontem", headers=h("admin")).status_code == 400
        so_oper = c.get("/api/auditoria?quem=Oper", headers=h("admin")).json()["registros"]
        assert so_oper and all(x["quem"] == "Oper" for x in so_oper)

    def test_pedido_recusado_nao_entra_no_registro(self, clientes):
        c, h, _ = clientes
        assert c.post("/api/definir", headers=h("leitor"), json={"id": obter_id(4, "fader"), "valor": 1100}).status_code == 403
        acoes = [x["acao"] for x in c.get("/api/auditoria", headers=h("admin")).json()["registros"]]
        assert not any("CH 4" in a for a in acoes)

    def test_limpar_so_admin(self, clientes):
        c, h, _ = clientes
        assert c.delete("/api/auditoria", headers=h("oper")).status_code == 403
        assert c.delete("/api/auditoria", headers=h("admin")).status_code == 200
        assert [x["acao"] for x in c.get("/api/auditoria", headers=h("admin")).json()["registros"]] == ["Registro de alterações limpo"]


class TestWebSocket:
    """Comandos que não são "definir" também exigem a permissão certa pelo WebSocket."""

    @pytest.mark.parametrize("msg", [
        {"tipo": "dca_limpar", "dca": 1},
        {"tipo": "dca_liga", "dca": 1, "ligado": False},
        {"tipo": "dca_alternar_canal", "dca": 1, "canal": 2},
        {"tipo": "mute_group_ativar", "grupo": 1, "ativo": True},
        {"tipo": "mute_group_limpar", "grupo": 1},
        {"tipo": "eq_canal_zerar_ganhos", "canal": 2},
        {"tipo": "salvar_cena", "nome": "Invasora"},
        {"tipo": "silenciar_tudo"},
    ])
    def test_voluntario_e_recusado(self, clientes, msg):
        c, h, t = clientes
        with c.websocket_connect(f"/ws?token={t['vol']}") as ws:
            ws.receive_json()
            ws.send_json(msg)
            for _ in range(30):
                m = ws.receive_json()
                if m.get("tipo") == "erro_permissao":
                    break
            else:
                pytest.fail("não veio a recusa")
        assert not any(x["quem"] == "Vol" and "Entrou" not in x["acao"] for x in c.get("/api/auditoria", headers=h("admin")).json()["registros"])
        assert "Invasora" not in [x["nome"] for x in api_mod.gerenciador_cenas.listar_cenas()]

    def test_operador_passa_e_fica_registrado(self, clientes):
        c, h, t = clientes
        with c.websocket_connect(f"/ws?token={t['oper']}") as ws:
            ws.receive_json()
            ws.send_json({"tipo": "mute_group_ativar", "grupo": 2, "ativo": True})
            ws.send_json({"tipo": "definir", "id": obter_id(6, "mute"), "valor": 0})
            ws.send_json({"tipo": "mixer_ativo", "ativo": True})
            import time
            fim = time.time() + 3
            while time.time() < fim:
                acoes = [x["acao"] for x in c.get("/api/auditoria?quem=Oper", headers=h("admin")).json()["registros"]]
                if "CH 6 mutado" in acoes:
                    break
                time.sleep(0.05)
        assert "Grupo de mute 2 ativado" in acoes and "CH 6 mutado" in acoes
