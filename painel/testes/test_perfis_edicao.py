"""Testes da edição de perfis de acesso pelo administrador."""

import json

import pytest
from starlette.testclient import TestClient

from painel.servidor.api import app, gerenciador_auth, validar_permissao_parametro
from painel.servidor.auth import PERMISSOES_PADRAO
from painel.servidor.protocolo import obter_id


@pytest.fixture(autouse=True)
def ambiente(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios_teste.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield tmp_path
    gerenciador_auth.limpar_tentativas()


def _login(client, usuario, senha):
    r = client.post("/api/login", json={"usuario": usuario, "senha": senha})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _token(h):
    return h["Authorization"].split()[1]


def _criar(client, h, uid, papel, extra=None):
    corpo = {"id": uid, "nome": uid, "papel": papel, "senha": "senha-" + uid}
    corpo.update(extra or {})
    r = client.post("/api/usuarios", json=corpo, headers=h)
    assert r.status_code == 200


def test_somente_admin_edita():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        _criar(c, h, "vol1", "basico")
        hv = _login(c, "vol1", "senha-vol1")
        assert c.put("/api/auth/perfis/basico", json={"master": False}, headers=hv).status_code == 403
        assert c.delete("/api/auth/perfis/basico", headers=hv).status_code == 403
    with TestClient(app) as anonimo:
        assert anonimo.put("/api/auth/perfis/basico", json={"master": False}).status_code == 401


@pytest.mark.parametrize("corpo", [
    {"admin": True},
    {"foo": 1},
    {"master": "sim"},
    {"master": 1},
    {"canais": [0]},
    {"canais": [25]},
    {"canais": [True]},
    {"canais": ["1"]},
    {"canais": "tudo"},
    {"retornos": [9]},
    {"retornos": [0]},
    {"retornos": 3},
    {},
])
def test_validacao_estrita(corpo):
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        r = c.put("/api/auth/perfis/basico", json=corpo, headers=h)
        assert r.status_code == 400, corpo
        assert gerenciador_auth.perfis_personalizados == {}


def test_corpo_nao_objeto_e_perfis_invalidos():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        assert c.put("/api/auth/perfis/basico", json=[1], headers=h).status_code == 400
        assert c.put("/api/auth/perfis/admin", json={"master": False}, headers=h).status_code == 400
        assert c.delete("/api/auth/perfis/admin", headers=h).status_code == 400
        assert c.put("/api/auth/perfis/xyz", json={"master": False}, headers=h).status_code == 404


def test_editar_persiste_e_restaurar(ambiente):
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        r = c.put("/api/auth/perfis/basico", json={"canais": [3, 1, 3], "preamp": True, "retornos": []}, headers=h)
        assert r.status_code == 200
        p = r.json()["permissoes"]
        assert p["canais"] == [1, 3] and p["preamp"] is True and p["retornos"] == []
        assert p["admin"] is False
        arq = ambiente / "perfis.json"
        assert json.loads(arq.read_text(encoding="utf-8"))["basico"]["canais"] == [1, 3]
        assert not (ambiente / "perfis.json.tmp").exists()
        gerenciador_auth.carregar_perfis()
        assert gerenciador_auth.perfil_efetivo("basico")["preamp"] is True
        lista = c.get("/api/auth/perfis", headers=h).json()
        assert lista["perfis"]["basico"]["canais"] == [1, 3]
        assert lista["padroes"]["basico"]["canais"] == "*"
        assert lista["personalizados"] == ["basico"]
        assert c.delete("/api/auth/perfis/basico", headers=h).status_code == 200
        assert gerenciador_auth.perfil_efetivo("basico") == PERMISSOES_PADRAO["basico"]
        assert gerenciador_auth.perfis_personalizados == {}


def test_arquivo_sujo_e_ignorado(ambiente):
    (ambiente / "perfis.json").write_text(
        json.dumps({"basico": {"canais": [99]}, "admin": {"master": False}, "leitura": {"master": True}}),
        encoding="utf-8",
    )
    gerenciador_auth.carregar_perfis()
    assert gerenciador_auth.perfil_efetivo("basico") == PERMISSOES_PADRAO["basico"]
    assert gerenciador_auth.perfil_efetivo("admin")["master"] is True
    assert gerenciador_auth.perfil_efetivo("leitura")["master"] is True


def test_vale_na_api_e_sessao_aberta():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        _criar(c, h, "vol1", "basico")
        hv = _login(c, "vol1", "senha-vol1")
        tok = _token(hv)
        assert gerenciador_auth.verificar_permissao(tok, "canal", 5) is True
        assert gerenciador_auth.verificar_permissao(tok, "preamp", 5) is False
        assert c.put("/api/auth/perfis/basico", json={"canais": [1, 2], "master": False}, headers=h).status_code == 200
        assert gerenciador_auth.verificar_permissao(tok, "canal", 5) is False
        assert gerenciador_auth.verificar_permissao(tok, "canal", 2) is True
        assert gerenciador_auth.verificar_permissao(tok, "master") is False
        assert validar_permissao_parametro(tok, obter_id(5, "fader")) is False
        assert validar_permissao_parametro(tok, obter_id(2, "fader")) is True
        assert c.get("/api/auth/me", headers=hv).json()["permissoes"]["canais"] == [1, 2]
        hv2 = _login(c, "vol1", "senha-vol1")
        assert c.get("/api/auth/me", headers=hv2).json()["permissoes"]["master"] is False
        c.delete("/api/auth/perfis/basico", headers=h)
        assert gerenciador_auth.verificar_permissao(tok, "canal", 5) is True


def test_48v_so_com_preamp():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        _criar(c, h, "vol1", "basico")
        tok = _token(_login(c, "vol1", "senha-vol1"))
        pid = obter_id(1, "48v")
        assert validar_permissao_parametro(tok, pid) is False
        c.put("/api/auth/perfis/basico", json={"preamp": True}, headers=h)
        assert validar_permissao_parametro(tok, pid) is True
        c.put("/api/auth/perfis/basico", json={"preamp": False}, headers=h)
        assert validar_permissao_parametro(tok, pid) is False
        # só liga o 48 V de canal que o perfil enxerga
        c.put("/api/auth/perfis/basico", json={"preamp": True, "canais": [2]}, headers=h)
        assert validar_permissao_parametro(tok, pid) is False


def test_usuario_com_ajuste_individual_nao_segue_perfil():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        _criar(c, h, "esp1", "basico", {"permissoes": {"equalizador": True}})
        tok = _token(_login(c, "esp1", "senha-esp1"))
        c.put("/api/auth/perfis/basico", json={"master": False}, headers=h)
        assert gerenciador_auth.verificar_permissao(tok, "equalizador") is True


def test_admin_nunca_perde_acesso():
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        for papel in ("operador", "basico", "musico", "leitura"):
            c.put(f"/api/auth/perfis/{papel}", json={"master": False, "canais": [], "retornos": []}, headers=h)
        assert c.get("/api/usuarios", headers=h).status_code == 200
        assert c.get("/api/auth/me", headers=h).json()["permissoes"]["master"] is True
        _criar(c, h, "op1", "operador")
        ho = _login(c, "op1", "senha-op1")
        assert c.get("/api/usuarios", headers=ho).status_code == 403
