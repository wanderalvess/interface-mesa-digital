"""Modo "sem PIN": opcional, desligado por padrão, só o administrador liga. Ligado, qualquer aparelho entra como admin."""
from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from painel.servidor.api import app, gerenciador_auth

SENHA = "senha-de-teste"


@pytest.fixture
def painel(tmp_path):
    """Painel já configurado, com config.json e usuarios.json próprios (não mexe nos arquivos reais)."""
    config_antigo = gerenciador_auth.arq_config
    usuarios_antigos = gerenciador_auth.arq_usuarios
    gerenciador_auth.arq_config = tmp_path / "config.json"
    gerenciador_auth.arq_config.write_text(json.dumps({"pin": "483920"}), encoding="utf-8")
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.concluir_configuracao_inicial("483920")
    gerenciador_auth.redefinir_senha("admin", nova_senha=SENHA)
    gerenciador_auth.limpar_tentativas()
    yield tmp_path
    gerenciador_auth.arq_config = config_antigo
    gerenciador_auth.arq_usuarios = usuarios_antigos
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.limpar_tentativas()


def _de_fora():
    return TestClient(app, client=("192.168.1.50", 50000))


def _admin_headers(c):
    r = c.post("/api/login", json={"usuario": "admin", "senha": SENHA})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_por_padrao_exige_pin(painel):
    with _de_fora() as c:
        assert c.get("/api/setup/status").json()["sem_pin"] is False
        assert c.post("/api/login", json={}).status_code == 400
        assert c.post("/api/login", json={"pin": "000000"}).status_code == 401


def test_so_administrador_liga_e_precisa_estar_logado(painel):
    with _de_fora() as c:
        assert c.put("/api/auth/sem-pin", json={"ativo": True}).status_code == 401
        assert c.get("/api/setup/status").json()["sem_pin"] is False


def test_ligado_qualquer_aparelho_entra_como_admin_e_desligar_volta_a_exigir(painel):
    with _de_fora() as c:
        h = _admin_headers(c)
        assert c.put("/api/auth/sem-pin", json={"ativo": True}, headers=h).json() == {"ativo": True}
    assert json.loads((painel / "config.json").read_text(encoding="utf-8"))["sem_pin"] is True
    with _de_fora() as outro:
        assert outro.get("/api/setup/status").json()["sem_pin"] is True
        r = outro.post("/api/login", json={})
        assert r.status_code == 200 and r.json()["usuario"]["papel"] == "admin"
        h2 = {"Authorization": f"Bearer {r.json()['token']}"}
        assert outro.get("/api/auth/me", headers=h2).json()["papel"] == "admin"
        assert outro.put("/api/auth/sem-pin", json={"ativo": False}, headers=h2).json() == {"ativo": False}
        assert outro.post("/api/login", json={}).status_code == 400  # voltou a exigir PIN
    assert "sem_pin" not in json.loads((painel / "config.json").read_text(encoding="utf-8"))


def test_ligado_o_pin_e_a_senha_continuam_funcionando(painel):
    with _de_fora() as c:
        h = _admin_headers(c)
        c.put("/api/auth/sem-pin", json={"ativo": True}, headers=h)
        assert c.post("/api/login", json={"pin": "483920"}).status_code == 200
        assert c.post("/api/login", json={"pin": "000000"}).status_code == 401
