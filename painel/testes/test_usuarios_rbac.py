"""Testes de Usuários, Gestão RBAC, Permissões Granulares e Salvar Senha/Lembrar."""

import pytest
from starlette.testclient import TestClient
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.protocolo import obter_id


@pytest.fixture(autouse=True)
def preparar_ambiente_auth(tmp_path):
    """Garante ambiente limpo com arquivo isolado de usuários antes de cada teste."""
    arq_usuarios_teste = tmp_path / "usuarios_teste.json"
    gerenciador_auth.arq_usuarios = arq_usuarios_teste
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield
    gerenciador_auth.limpar_tentativas()


class TestUsuariosRBAC:
    def test_login_com_usuario_e_senha(self):
        with TestClient(app) as client:
            resp = client.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"})
            assert resp.status_code == 200
            dados = resp.json()
            assert dados["sucesso"] is True
            assert dados["usuario"]["id"] == "admin"
            assert dados["usuario"]["papel"] == "admin"
            assert "token" in dados

    def test_login_lembrar_sessao_estendida(self):
        with TestClient(app) as client:
            resp = client.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste", "lembrar": True})
            assert resp.status_code == 200
            dados = resp.json()
            assert dados["lembrado"] is True
            # Expiração de 30 dias (2592000s)
            assert dados["expira_em_segundos"] == 30 * 24 * 3600

    def test_crud_usuarios_pelo_admin(self):
        with TestClient(app) as client:
            # Login como admin
            login_resp = client.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"})
            token = login_resp.json()["token"]
            headers = {"Authorization": f"Bearer {token}"}

            # 1. Criar novo usuário Operador
            novo_op = {
                "id": "operador_culto",
                "nome": "Operador Culto",
                "papel": "operador",
                "senha": "senha123operador",
                "pin": "1234",
            }
            resp_cria = client.post("/api/usuarios", json=novo_op, headers=headers)
            assert resp_cria.status_code == 200
            assert resp_cria.json()["usuario"]["id"] == "operador_culto"
            assert resp_cria.json()["usuario"]["tem_pin"] is True

            # 2. Listar usuários
            resp_lista = client.get("/api/usuarios", headers=headers)
            assert resp_lista.status_code == 200
            usuarios = resp_lista.json()["usuarios"]
            ids = [u["id"] for u in usuarios]
            assert "admin" in ids
            assert "operador_culto" in ids

            # 3. Atualizar usuário
            resp_upd = client.put(
                "/api/usuarios/operador_culto",
                json={"nome": "Operador Chefe de Culto"},
                headers=headers,
            )
            assert resp_upd.status_code == 200
            assert resp_upd.json()["usuario"]["nome"] == "Operador Chefe de Culto"

            # 4. Redefinir senha e PIN
            resp_reset = client.post(
                "/api/usuarios/operador_culto/redefinir-senha",
                json={"nova_senha": "novasenha999", "novo_pin": "5678"},
                headers=headers,
            )
            assert resp_reset.status_code == 200

            # 5. Testar login com novas credenciais
            login_novo = client.post("/api/login", json={"usuario": "operador_culto", "senha": "novasenha999"})
            assert login_novo.status_code == 200

            # 6. Excluir usuário
            resp_del = client.delete("/api/usuarios/operador_culto", headers=headers)
            assert resp_del.status_code == 200

            # Não permite excluir o último admin
            resp_del_admin = client.delete("/api/usuarios/admin", headers=headers)
            assert resp_del_admin.status_code == 400
            assert "único Administrador" in resp_del_admin.json()["detail"]

    def test_permissao_operador_nao_acessa_gestao_usuarios(self):
        with TestClient(app) as client:
            # Login como admin para criar operador
            login_admin = client.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"})
            admin_token = login_admin.json()["token"]

            client.post(
                "/api/usuarios",
                json={"id": "voluntario", "nome": "Voluntario", "papel": "operador", "senha": "voluntario123"},
                headers={"Authorization": f"Bearer {admin_token}"},
            )

            # Login como voluntário
            login_op = client.post("/api/login", json={"usuario": "voluntario", "senha": "voluntario123"})
            op_token = login_op.json()["token"]

            # Tentativa de acessar rota de admin
            resp = client.get("/api/usuarios", headers={"Authorization": f"Bearer {op_token}"})
            assert resp.status_code == 403
            assert "Acesso negado" in resp.json()["detail"]

            # Limpa usuário
            client.delete("/api/usuarios/voluntario", headers={"Authorization": f"Bearer {admin_token}"})

    def test_permissao_musico_bloqueado_para_master_e_outros_retornos(self):
        with TestClient(app) as client:
            login_admin = client.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"})
            admin_token = login_admin.json()["token"]

            # Cria perfil de músico restrito ao AUX 1
            client.post(
                "/api/usuarios",
                json={
                    "id": "violonista",
                    "nome": "Violonista",
                    "papel": "musico",
                    "senha": "musico123",
                    "permissoes": {
                        "master": False,
                        "canais": "*",
                        "retornos": [1],
                        "equalizador": False,
                        "dinamica": False,
                        "preamp": False,
                    },
                },
                headers={"Authorization": f"Bearer {admin_token}"},
            )

            # Login como músico
            login_musico = client.post("/api/login", json={"usuario": "violonista", "senha": "musico123"})
            musico_token = login_musico.json()["token"]
            headers_musico = {"Authorization": f"Bearer {musico_token}"}

            # 1. Tentativa de mexer no Master Fader L (ID 0x09F4) -> DEVE RETORNAR 403
            resp_master = client.post("/api/definir", json={"id": 0x09F4, "valor": 500}, headers=headers_musico)
            assert resp_master.status_code == 403
            assert "Você não tem permissão" in resp_master.json()["detail"]

            # 2. Tentativa de acionar Silenciar Tudo (Emergência) -> DEVE RETORNAR 403
            resp_silenciar = client.post("/api/silenciar-tudo", headers=headers_musico)
            assert resp_silenciar.status_code == 403

            # 3. Tentativa de salvar cenas -> DEVE RETORNAR 403
            resp_cena = client.post("/api/cenas", json={"nome": "Cena Indesejada"}, headers=headers_musico)
            assert resp_cena.status_code == 403

            # Limpa
            client.delete("/api/usuarios/violonista", headers={"Authorization": f"Bearer {admin_token}"})


def test_musico_padrao_so_mexe_no_proprio_retorno():
    from painel.servidor.auth import PERMISSOES_PADRAO
    p = PERMISSOES_PADRAO["musico"]
    assert p["canais"] == []          # sem volume dos canais do FOH
    assert p["retornos"] == [1]       # só o próprio retorno
    assert p["master"] is False and p["cenas_carregar"] is False
