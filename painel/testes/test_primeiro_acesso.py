"""Primeiro acesso: a pessoa define o PIN do administrador (só no computador do painel) e já entra."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.api import app, gerenciador_auth


@pytest.fixture
def painel_novo(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios_novo.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    assert gerenciador_auth.precisa_configurar()
    gerenciador_auth.limpar_tentativas()
    yield tmp_path
    gerenciador_auth.limpar_tentativas()


def _local():
    return TestClient(app, client=("127.0.0.1", 50000))


def test_login_fica_bloqueado_ate_definir_o_pin(painel_novo):
    with _local() as c:
        assert c.get("/api/setup/status").json() == {"configurado": False, "local": True, "sem_pin": False}
        r = c.post("/api/login", json={"pin": "123456"})
        assert r.status_code == 409


def test_definir_pin_cria_sessao_e_libera_o_login(painel_novo):
    with _local() as c:
        r = c.post("/api/setup", json={"pin": "483920"})
        assert r.status_code == 200 and r.json()["usuario"]["papel"] == "admin"
        assert c.get("/api/setup/status").json()["configurado"] is True
    with _local() as c:
        assert c.post("/api/login", json={"pin": "483920"}).status_code == 200
        assert c.post("/api/setup", json={"pin": "719305"}).status_code == 409  # só funciona uma vez


def test_de_outro_aparelho_nao_pode_configurar(painel_novo):
    with TestClient(app, client=("192.168.1.50", 50000)) as c:
        assert c.get("/api/setup/status").json() == {"configurado": False, "local": False, "sem_pin": False}
        assert c.post("/api/setup", json={"pin": "483920"}).status_code == 403
    assert gerenciador_auth.precisa_configurar()


@pytest.mark.parametrize("pin", ["12345", "1234567", "abcdef", "111111", "123456"])
def test_pin_invalido_ou_fraco(painel_novo, pin):
    with _local() as c:
        assert c.post("/api/setup", json={"pin": pin}).status_code == 400
    assert gerenciador_auth.precisa_configurar()
