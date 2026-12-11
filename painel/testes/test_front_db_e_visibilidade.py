"""Servidor: musico nao escreve em canal/preamp/48V, envio AUX preserva o bit PRE.

As partes deste arquivo que rodavam o front antigo (app.js) saíram com ele na 1.13.0; as mesmas garantias
estão nos testes do front atual: dominio/db.test.ts, dominio/permissoes.test.ts e regras.test.ts."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.auth import PERMISSOES_PADRAO
from painel.servidor.protocolo import obter_id


# --------------------------------------------------------------------------- servidor

@pytest.fixture
def ambiente(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield
    gerenciador_auth.limpar_tentativas()


@pytest.fixture
def clientes(ambiente):
    with TestClient(app) as c:
        adm = c.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"}).json()["token"]
        h_adm = {"Authorization": f"Bearer {adm}"}
        r = c.post("/api/usuarios", headers=h_adm,
                   json={"id": "musico1", "nome": "Musico", "papel": "musico", "senha": "musico12345"})
        assert r.status_code == 200, r.text
        tok = c.post("/api/login", json={"usuario": "musico1", "senha": "musico12345"}).json()["token"]
        yield c, h_adm, {"Authorization": f"Bearer {tok}"}


class TestMusicoServidor:
    def test_musico_nao_escreve_fader_de_canal(self, clientes):
        c, _, h = clientes
        for canal in (1, 2, 24):
            r = c.post("/api/definir", json={"id": obter_id(canal, "fader"), "valor": 1000}, headers=h)
            assert r.status_code == 403, (canal, r.text)

    def test_musico_nao_escreve_preamp_nem_48v_via_definir(self, clientes):
        c, _, h = clientes
        for tipo, valor in (("48v", 1), ("ganho", 10), ("fase", 1)):
            r = c.post("/api/definir", json={"id": obter_id(1, tipo), "valor": valor}, headers=h)
            assert r.status_code == 403, (tipo, r.text)

    def test_musico_nao_liga_48v_via_rest(self, clientes):
        c, _, h = clientes
        r = c.post("/api/canal/48v", json={"canal": 1, "ligar": True, "confirmacao": True}, headers=h)
        assert r.status_code == 403, f"BUG: 48V REST sem checagem de permissao ({r.status_code})"

    def test_musico_nao_liga_48v_via_websocket(self, clientes):
        c, _, h = clientes
        tok = h["Authorization"].split()[1]
        antes = api_mod.mesa_cliente.estado.get(obter_id(1, "48v"))
        with c.websocket_connect(f"/ws?token={tok}") as ws:
            ws.receive_json()
            ws.send_json({"tipo": "48v", "canal": 1, "ligar": True, "confirmacao": True})
            msg = ws.receive_json()
            assert "permiss" in json.dumps(msg, ensure_ascii=False).lower(), msg
        assert api_mod.mesa_cliente.estado.get(obter_id(1, "48v")) == antes

    def test_musico_escreve_apenas_no_proprio_aux(self, clientes):
        c, _, h = clientes
        ok = c.post("/api/definir", json={"id": obter_id(1, "aux1"), "valor": 800}, headers=h)
        assert ok.status_code == 200, ok.text
        negado = c.post("/api/definir", json={"id": obter_id(1, "aux2"), "valor": 800}, headers=h)
        assert negado.status_code == 403

    def test_token_invalido_rejeitado(self, clientes):
        c, _, _ = clientes
        r = c.post("/api/definir", json={"id": obter_id(1, "fader"), "valor": 1000},
                   headers={"Authorization": "Bearer invalido"})
        assert r.status_code in (401, 403)


class TestPreEmEnvioAux:
    def test_envio_preserva_bit_pre(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 1100}, headers=h_adm)
        assert r.status_code == 200, r.text
        assert mesa.estado[pid] == (0x8000 | 1100)

    def test_envio_pos_continua_pos(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 600
        r = c.post("/api/definir", json={"id": pid, "valor": 900}, headers=h_adm)
        assert r.status_code == 200
        assert mesa.estado[pid] == 900

    def test_envio_acima_do_maximo_rejeitado_e_estado_intacto(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 1201}, headers=h_adm)
        assert r.status_code == 400
        assert mesa.estado[pid] == 0x8000 | 600

    def test_envio_zero_com_pre_mantem_pre(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 0}, headers=h_adm)
        assert r.status_code == 200
        assert mesa.estado[pid] == 0x8000
