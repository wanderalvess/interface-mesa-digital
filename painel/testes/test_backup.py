"""Backup completo (H3): exportar, prévia, restaurar (substituir/somar), segurança e volta atrás."""
import io
import json
import zipfile

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor import backup as B
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.presets import AJUSTES_NEUTROS

SENHA = "senha-de-teste-123"


def _cena(nome, valores=None):
    return {"nome": nome, "criado_em": "2026-12-05T10:00:00", "atualizado_em": "2026-12-05T10:00:00",
            "meta": "x", "valores": valores or {"100": 800, "101": 1}, "nomes_canais": {"1": "Voz"}}


def _preset(nome="Minha voz"):
    return {"nome": nome, "categoria": "Voz", "descricao": "t", "ajustes": AJUSTES_NEUTROS.model_dump()}


@pytest.fixture
def clientes(tmp_path, monkeypatch):
    monkeypatch.setattr(gerenciador_auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(gerenciador_auth, "usuarios", {})
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", SENHA)
    gerenciador_auth.limpar_tentativas()
    monkeypatch.setattr(gerenciador_auth, "perfis_personalizados", {})
    monkeypatch.setattr(api_mod, "nomes_canais", {})
    with TestClient(app) as c:
        def entrar(usuario):
            r = c.post("/api/login", json={"usuario": usuario, "senha": SENHA})
            assert r.status_code == 200, r.text
            return {"Authorization": f"Bearer {r.json()['token']}"}

        h = {"admin": entrar("admin")}
        r = c.post("/api/usuarios", headers=h["admin"], json={"id": "oper", "nome": "oper", "papel": "operador", "senha": SENHA})
        assert r.status_code == 200, r.text
        h["oper"] = entrar("oper")
        monkeypatch.setattr(api_mod, "nomes_canais", {})
        yield c, h
    gerenciador_auth.limpar_tentativas()


def _zip(**itens) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("manifesto.json", json.dumps({"formato": 1, "criado_em": "x", "versao_painel": "t"}))
        for k, v in itens.items():
            z.writestr(f"{k}.json", json.dumps(v))
    return buf.getvalue()


def _gravar_cena(nome="Culto", **kw):
    p = api_mod.gerenciador_cenas.dir_cenas
    (p / f"{nome}.json").write_text(json.dumps(_cena(nome, **kw)), encoding="utf-8")


class TestExportar:
    def test_so_administrador(self, clientes):
        c, h = clientes
        c.cookies.clear()  # o login deixa cookie de sessão no cliente de teste
        assert c.get("/api/backup/exportar").status_code in (401, 403)  # sem sessão
        assert c.get("/api/backup/exportar", headers=h["oper"]).status_code == 403
        assert c.get("/api/backup/exportar", headers=h["admin"]).status_code == 200

    def test_zip_tem_manifesto_e_itens_e_nunca_senhas(self, clientes):
        c, h = clientes
        _gravar_cena()
        r = c.get("/api/backup/exportar", headers=h["admin"])
        assert r.headers["content-type"] == "application/zip"
        assert "painel-backup-" in r.headers["content-disposition"]
        z = zipfile.ZipFile(io.BytesIO(r.content))
        nomes = set(z.namelist())
        assert {"manifesto.json", "cenas.json", "presets.json", "nomes.json", "perfis.json"} <= nomes
        assert not any("usuarios" in n or "config" in n for n in nomes)
        tudo = b"".join(z.read(n) for n in nomes).decode("utf-8")
        assert "senha_hash" not in tudo and '"pin"' not in tudo and SENHA not in tudo
        assert json.loads(z.read("manifesto.json"))["itens"]["cenas"]["quantidade"] == 1


class TestIdaEVolta:
    def test_exporta_apaga_restaura_e_fica_igual(self, clientes):
        c, h = clientes
        _gravar_cena("Culto")
        _gravar_cena("Ensaio", valores={"100": 500})
        assert c.post("/api/presets", headers=h["admin"], json=_preset()).status_code == 200
        api_mod.nomes_canais.update({"1": "Voz líder", "aux1": "Bateria"})
        arq = c.get("/api/backup/exportar", headers=h["admin"]).content

        for f in api_mod.gerenciador_cenas.dir_cenas.glob("*.json"):
            f.unlink()
        for p in api_mod.gerenciador_presets.listar()["meus"]:
            api_mod.gerenciador_presets.excluir(p.id)
        api_mod.nomes_canais.clear()

        r = c.post("/api/backup/restaurar?itens=cenas:substituir,presets:substituir,nomes:substituir", headers=h["admin"], content=arq)
        assert r.status_code == 200, r.text
        assert r.json()["restaurados"] == {"cenas": 2, "presets": 1, "nomes": 2}
        assert sorted(f.stem for f in api_mod.gerenciador_cenas.dir_cenas.glob("*.json")) == ["Culto", "Ensaio"]
        assert [p.nome for p in api_mod.gerenciador_presets.listar()["meus"]] == ["Minha voz"]
        assert api_mod.nomes_canais == {"1": "Voz líder", "aux1": "Bateria"}


class TestPrevia:
    def test_mostra_o_que_ha_no_arquivo_e_no_painel(self, clientes):
        c, h = clientes
        _gravar_cena("Antiga")
        arq = _zip(cenas={"Culto": _cena("Culto"), "Ensaio": _cena("Ensaio")}, nomes={"1": "Voz"})
        r = c.post("/api/backup/previa", headers=h["admin"], content=arq)
        assert r.status_code == 200
        itens = {i["id"]: i for i in r.json()["itens"]}
        assert itens["cenas"]["no_arquivo"] == 2 and itens["cenas"]["no_painel"] == 1
        assert itens["nomes"]["no_arquivo"] == 1
        assert "presets" not in itens  # o arquivo não trazia presets
        assert all(i["erros"] == [] for i in itens.values())
        assert "PIN" in r.json()["fora"]

    def test_previa_nao_grava_nada(self, clientes):
        c, h = clientes
        arq = _zip(cenas={"Culto": _cena("Culto")})
        c.post("/api/backup/previa", headers=h["admin"], content=arq)
        assert list(api_mod.gerenciador_cenas.dir_cenas.glob("*.json")) == []


class TestModos:
    def test_somar_nao_sobrescreve_o_que_existe(self, clientes):
        c, h = clientes
        _gravar_cena("Culto", valores={"100": 111})
        arq = _zip(cenas={"Culto": _cena("Culto", {"100": 999}), "Nova": _cena("Nova")})
        r = c.post("/api/backup/restaurar?itens=cenas:somar", headers=h["admin"], content=arq)
        assert r.json()["restaurados"] == {"cenas": 1}
        atual = json.loads((api_mod.gerenciador_cenas.dir_cenas / "Culto.json").read_text(encoding="utf-8"))
        assert atual["valores"]["100"] == 111
        assert (api_mod.gerenciador_cenas.dir_cenas / "Nova.json").exists()

    def test_substituir_apaga_as_que_nao_estao_no_arquivo(self, clientes):
        c, h = clientes
        _gravar_cena("Velha")
        arq = _zip(cenas={"Nova": _cena("Nova")})
        c.post("/api/backup/restaurar?itens=cenas:substituir", headers=h["admin"], content=arq)
        assert [f.stem for f in api_mod.gerenciador_cenas.dir_cenas.glob("*.json")] == ["Nova"]

    def test_somar_presets_pula_nome_repetido(self, clientes):
        c, h = clientes
        c.post("/api/presets", headers=h["admin"], json=_preset("Igual"))
        arq = _zip(presets=[_preset("Igual"), _preset("Outro")])
        r = c.post("/api/backup/restaurar?itens=presets:somar", headers=h["admin"], content=arq)
        assert r.json()["restaurados"] == {"presets": 1}
        assert sorted(p.nome for p in api_mod.gerenciador_presets.listar()["meus"]) == ["Igual", "Outro"]

    def test_somar_nomes_so_preenche_o_que_falta(self, clientes):
        c, h = clientes
        api_mod.nomes_canais["1"] = "Meu"
        arq = _zip(nomes={"1": "Do arquivo", "2": "Violão"})
        c.post("/api/backup/restaurar?itens=nomes:somar", headers=h["admin"], content=arq)
        assert api_mod.nomes_canais == {"1": "Meu", "2": "Violão"}

    def test_perfis_restaurados_passam_pela_validacao_normal(self, clientes):
        c, h = clientes
        ruim = _zip(perfis={"admin": {"master": False}})
        r = c.post("/api/backup/restaurar?itens=perfis:somar", headers=h["admin"], content=ruim)
        assert r.status_code == 400 and "Nada foi alterado" in r.json()["detail"]


class TestSeguranca:
    def test_arquivo_ruim_e_recusado_com_mensagem(self, clientes):
        c, h = clientes
        r = c.post("/api/backup/previa", headers=h["admin"], content=b"isto nao e zip")
        assert r.status_code == 400 and "zip" in r.json()["detail"]
        sem_manifesto = io.BytesIO()
        with zipfile.ZipFile(sem_manifesto, "w") as z:
            z.writestr("cenas.json", "{}")
        r = c.post("/api/backup/previa", headers=h["admin"], content=sem_manifesto.getvalue())
        assert r.status_code == 400 and "manifesto" in r.json()["detail"]

    def test_backup_de_versao_futura_e_recusado(self, clientes):
        c, h = clientes
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("manifesto.json", json.dumps({"formato": 99}))
        r = c.post("/api/backup/previa", headers=h["admin"], content=buf.getvalue())
        assert r.status_code == 400 and "mais nova" in r.json()["detail"]

    def test_nomes_de_grupos_e_do_master_vao_e_voltam(self, clientes):
        """Um nome em DCA ou grupo de mute fazia o painel recusar a restauração inteira."""
        c, h = clientes
        nomes = {"1": "Voz", "aux8": "Side", "dca1": "Vozes", "mute4": "Banda", "master": "Nave", "master_l": "Caixas", "master_r": "Rua"}
        arq = _zip(nomes=nomes)
        r = c.post("/api/backup/restaurar?itens=nomes:substituir", headers=h["admin"], content=arq)
        assert r.status_code == 200 and api_mod.nomes_canais == nomes
        for errada in ("dca5", "mute0", "aux9", "master_x"):
            r = c.post("/api/backup/restaurar?itens=nomes:substituir", headers=h["admin"], content=_zip(nomes={errada: "x"}))
            assert r.status_code == 400
        assert api_mod.nomes_canais == nomes

    def test_so_admin_renomeia_o_master(self, clientes):
        c, h = clientes
        assert c.post("/api/master/nome", headers=h["oper"], json={"master": "Nave"}).status_code == 403
        assert c.post("/api/master/nome", headers=h["admin"], json={"master": "Nave"}).status_code == 200

    def test_um_item_invalido_impede_todos(self, clientes):
        c, h = clientes
        arq = _zip(cenas={"Boa": _cena("Boa")}, nomes={"99": "fora da faixa"})
        r = c.post("/api/backup/restaurar?itens=cenas:substituir,nomes:substituir", headers=h["admin"], content=arq)
        assert r.status_code == 400
        assert list(api_mod.gerenciador_cenas.dir_cenas.glob("*.json")) == []  # nada gravado

    def test_so_administrador_restaura(self, clientes):
        c, h = clientes
        arq = _zip(cenas={"Boa": _cena("Boa")})
        assert c.post("/api/backup/restaurar?itens=cenas:somar", headers=h["oper"], content=arq).status_code == 403
        assert c.post("/api/backup/previa", headers=h["oper"], content=arq).status_code == 403

    def test_pede_item_que_nao_esta_no_arquivo(self, clientes):
        c, h = clientes
        r = c.post("/api/backup/restaurar?itens=presets:somar", headers=h["admin"], content=_zip(nomes={"1": "a"}))
        assert r.status_code == 400 and "presets" in r.json()["detail"]

    def test_sem_escolher_nada(self, clientes):
        c, h = clientes
        r = c.post("/api/backup/restaurar", headers=h["admin"], content=_zip(nomes={"1": "a"}))
        assert r.status_code == 400

    def test_modo_invalido(self, clientes):
        c, h = clientes
        r = c.post("/api/backup/restaurar?itens=nomes:apagar", headers=h["admin"], content=_zip(nomes={"1": "a"}))
        assert r.status_code == 400

    def test_item_desconhecido_no_zip_e_ignorado(self, clientes):
        c, h = clientes
        r = c.post("/api/backup/previa", headers=h["admin"], content=_zip(nomes={"1": "a"}, coisa_de_outra_versao={"x": 1}))
        assert r.status_code == 200 and [i["id"] for i in r.json()["itens"]] == ["nomes"]


class TestVoltaAtras:
    def test_falha_no_meio_devolve_o_que_ja_foi_gravado(self, tmp_path):
        class Quebra:
            id, rotulo, descricao = "quebra", "Q", ""
            def exportar(self): return {}
            def contar_atual(self): return 0
            def contar(self, d): return 1
            def validar(self, d): return []
            def restaurar(self, d, modo): raise RuntimeError("disco cheio")

        pasta = tmp_path / "cenas_proprias"
        pasta.mkdir()
        (pasta / "Velha.json").write_text(json.dumps(_cena("Velha")), encoding="utf-8")
        g = B.GerenciadorBackup([B.ItemCenas(lambda: pasta), Quebra()])
        pacote = B.Pacote(1, "x", "t", {"cenas": {"Nova": _cena("Nova")}, "quebra": {}})
        with pytest.raises(B.ErroBackup, match="devolvidos"):
            g.restaurar(pacote, {"cenas": "substituir", "quebra": "substituir"})
        assert [f.stem for f in pasta.glob("*.json")] == ["Velha"]

    def test_zip_gigante_e_recusado(self):
        g = B.GerenciadorBackup([])
        with pytest.raises(B.ErroBackup, match="grande"):
            g.ler_zip(b"0" * (B.MAX_ZIP_BYTES + 1))
