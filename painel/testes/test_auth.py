"""Testes de autenticação por PIN e proteção de rotas (Task 1).

Verifica:
1. Endpoints protegidos exigem token de sessão (HTTP 401).
2. Tentativa de login com PIN errado retorna 401.
3. 5 tentativas incorretas bloqueiam o IP por 60 segundos (HTTP 429).
4. PIN correto autentica, emite cookie HttpOnly e token válido por 12 horas.
5. Endpoints públicos (/ajuda, /api/info) continuam acessíveis sem autenticação.
6. WebSocket /ws sem token é recusado com código 1008.
7. WebSocket /ws com token conecta com sucesso.
"""

from __future__ import annotations

import pytest
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from painel.servidor.api import app, gerenciador_auth


class TestAutenticacaoPin:
    """Testes unitários e de integração do sistema de PIN."""

    def test_acesso_sem_token_retorna_401(self):
        with TestClient(app) as client:
            resp = client.get("/api/estado")
            assert resp.status_code == 401
            assert "Autenticação necessária" in resp.json()["detail"]

            resp_canais = client.get("/api/canais")
            assert resp_canais.status_code == 401

            resp_definir = client.post("/api/definir", json={"id": 0x004c, "valor": 500})
            assert resp_definir.status_code == 401

    def test_pin_errado_retorna_401(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()
            resp = client.post("/api/login", json={"pin": "000000"})
            assert resp.status_code == 401
            assert "PIN incorreto" in resp.json()["detail"]

    def test_bloqueio_apos_5_erros_consecutivos(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()

            # 5 tentativas com PIN incorreto
            for _ in range(5):
                resp = client.post("/api/login", json={"pin": "999999"})
                assert resp.status_code == 401

            # A 6ª tentativa deve ser bloqueada por limite de taxa (HTTP 429)
            resp_bloqueado = client.post("/api/login", json={"pin": "123456"})
            assert resp_bloqueado.status_code == 429
            assert "IP bloqueado" in resp_bloqueado.json()["detail"]

            # Limpa para os próximos testes
            gerenciador_auth.limpar_tentativas()

    def test_pin_correto_autentica_e_libera_acesso(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()

            resp_login = client.post("/api/login", json={"pin": "123456"})
            assert resp_login.status_code == 200
            dados = resp_login.json()
            assert dados["sucesso"] is True
            assert "token" in dados
            assert "session_token" in client.cookies

            # Com o cookie setado, a rota protegida funciona
            resp_estado = client.get("/api/estado")
            assert resp_estado.status_code == 200

            # Também funciona enviando o token no header Authorization
            client_sem_cookies = TestClient(app)
            resp_com_header = client_sem_cookies.get(
                "/api/estado",
                headers={"Authorization": f"Bearer {dados['token']}"},
            )
            assert resp_com_header.status_code == 200

    def test_rotas_publicas_sem_token(self):
        with TestClient(app) as client:
            # Página inicial
            resp_index = client.get("/")
            assert resp_index.status_code == 200

            # Estáticos da tela
            html = client.get("/novo/").text
            for arquivo in (p for p in html.split('"') if p.startswith("/novo/assets/")):
                assert client.get(arquivo).status_code == 200, arquivo

            # Endpoint público de diagnóstico (/api/info)
            resp_info = client.get("/api/info")
            assert resp_info.status_code == 200
            assert "versao_painel" in resp_info.json()
            assert "ip_mesa" not in resp_info.json()  # só aparece com sessão (revisão do Claude)

            # Seção de ajuda pública
            assert client.get("/ajuda/").status_code == 200
            assert client.get("/ajuda/mesa.html").status_code == 200

    def test_websocket_sem_token_rejeitado(self):
        with TestClient(app) as client:
            with pytest.raises(WebSocketDisconnect) as exc_info:
                with client.websocket_connect("/ws"):
                    pass
            assert exc_info.value.code == 1008

    def test_websocket_com_token_conecta(self):
        with TestClient(app) as client:
            resp_login = client.post("/api/login", json={"pin": "123456"})
            assert resp_login.status_code == 200

            with client.websocket_connect("/ws") as ws:
                msg = ws.receive_json()
                assert msg["tipo"] == "estado_inicial"


class TestSegurancaRevisada:
    """Revisão do Claude: sem CORS aberto, sem origem cruzada no WebSocket, IP da mesa só com sessão."""

    def test_sem_cors_aberto_com_cookies(self):
        with TestClient(app) as client:
            resp = client.get("/api/info", headers={"Origin": "http://site-malicioso.example"})
            assert "access-control-allow-origin" not in {k.lower() for k in resp.headers}

    def test_info_publica_nao_mostra_ip_da_mesa(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()
            dados = client.get("/api/info").json()
            assert "ip_mesa" not in dados and "porta_mesa" not in dados
            assert client.post("/api/login", json={"pin": "123456"}).status_code == 200
            logado = client.get("/api/info").json()
            assert "ip_mesa" in logado

    def test_websocket_de_outro_site_e_recusado(self):
        with TestClient(app) as client:
            assert client.post("/api/login", json={"pin": "123456"}).status_code == 200
            with pytest.raises(WebSocketDisconnect) as exc_info:
                with client.websocket_connect("/ws", headers={"origin": "http://site-malicioso.example"}):
                    pass
            assert exc_info.value.code == 1008

    def test_cookie_de_sessao_e_samesite_strict(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()
            resp = client.post("/api/login", json={"pin": "123456"})
            cabecalho = resp.headers.get("set-cookie", "").lower()
            assert "httponly" in cabecalho and "samesite=strict" in cabecalho

    def test_conectar_mesa_rejeita_endereco_invalido(self):
        with TestClient(app) as client:
            gerenciador_auth.limpar_tentativas()
            assert client.post("/api/login", json={"pin": "123456"}).status_code == 200
            resp = client.post("/api/mesa/conectar", json={"ip": "nao-e-um-ip", "porta": 8088, "apenas_testar": True})
            assert resp.status_code == 400
