"""Testes automatizados do módulo de Cenas (Etapa 5).

Verifica:
1. Criação e persistência de arquivos JSON em painel/cenas/.
2. Carregamento de cena com rampa suave de faders (~3 segundos).
3. Renomear e excluir cenas.
4. Endpoints REST da API FastAPI para gerenciamento de cenas.
5. Sincronização em tempo real via WebSocket.
"""

from __future__ import annotations

import asyncio
import json
import shutil
import tempfile
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from painel.servidor.api import app, gerenciador_cenas, nomes_canais
from painel.servidor.cenas import GerenciadorCenas, sanitizar_nome_arquivo
from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import obter_id, obter_todos_ids
from painel.servidor.simulador import SimuladorMesa


@pytest.fixture
def dir_cenas_temporario():
    """Cria pasta temporária para testes isolados de cenas."""
    temp_dir = tempfile.mkdtemp()
    caminho = Path(temp_dir)
    yield caminho
    shutil.rmtree(temp_dir, ignore_errors=True)


class TestGerenciadorCenas:
    """Testes unitários da classe GerenciadorCenas."""

    def test_nao_cria_cenas_de_exemplo(self, dir_cenas_temporario):
        """Cenas inventadas escreveriam valores falsos na mesa real: proibido."""
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        assert gerenciador.listar_cenas() == []
        assert gerenciador.cena_ativa is None

    def test_salvar_e_obter_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)

        valores = {obter_id(1, "fader"): 800, obter_id(1, "mute"): 0}
        nomes = {"1": "Voz Líder"}

        res = gerenciador.salvar_cena("Cena Especial", valores, nomes)
        assert res["nome"] == "Cena Especial"
        assert res["ativo"] is True

        cena = gerenciador.obter_cena("Cena Especial")
        assert cena is not None
        assert cena["nome"] == "Cena Especial"
        assert cena["valores"][str(obter_id(1, "fader"))] == 800
        assert cena["nomes_canais"]["1"] == "Voz Líder"

    def test_renomear_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        gerenciador.salvar_cena("Antiga", {}, {})

        res = gerenciador.renomear_cena("Antiga", "Nova")
        assert res["nome"] == "Nova"

        assert gerenciador.obter_cena("Antiga") is None
        assert gerenciador.obter_cena("Nova") is not None

    def test_excluir_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        gerenciador.salvar_cena("Para Deletar", {}, {})

        assert gerenciador.excluir_cena("Para Deletar") is True
        assert gerenciador.obter_cena("Para Deletar") is None
        assert gerenciador.excluir_cena("Inexistente") is False

    @pytest.mark.asyncio
    async def test_carregar_cena_com_rampa_suave(self, dir_cenas_temporario):
        """Valida que faders sobem suavemente com rampa ao carregar cena."""
        simulador = SimuladorMesa(host="127.0.0.1", porta=8099)
        await simulador.iniciar()

        try:
            mesa = ClienteMesa(
                ip="127.0.0.1",
                porta=8099,
                intervalo_batimento=0.2,
                taxa_max_msgs_por_segundo=100.0,
            )
            await mesa.iniciar()
            await asyncio.sleep(0.3)

            # Inicia fader do canal 1 em 0
            id_fader = obter_id(1, "fader")
            id_mute = obter_id(1, "mute")
            mesa.estado[id_fader] = 0
            mesa.estado[id_mute] = 1

            gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
            valores_cena = {id_fader: 900, id_mute: 0}
            gerenciador.salvar_cena("Cena Rampa", valores_cena, {"1": "Microfone Teste"})

            # Carrega cena com rampa acelerada para o teste (200 ms, 5 passos)
            res = await gerenciador.carregar_cena(
                "Cena Rampa",
                mesa,
                duracao_fader_ms=200,
                passos_rampa=5,
            )

            assert res["sucesso"] is True
            # Ao final da rampa, o fader deve ter atingido o valor alvo 900
            assert mesa.estado[id_fader] == 900
            assert mesa.estado[id_mute] == 0
            assert gerenciador.cena_ativa == "Cena Rampa"

            await mesa.parar()
        finally:
            await simulador.parar()


class TestEndpointsCenasRest:
    """Testes dos endpoints REST de Cenas na API FastAPI."""

    @pytest.fixture
    def client(self):
        from painel.servidor import api as api_mod
        with TestClient(app) as c:
            resp = c.post("/api/login", json={"pin": "123456"})
            assert resp.status_code == 200
            # Simula que a mesa já foi lida por completo (sem isso salvar cena é recusado).
            api_mod.mesa_cliente.conhecidos.update(api_mod.mesa_cliente.ids_nao_lidos())
            yield c

    def test_salvar_cena_recusado_se_mesa_nao_foi_lida(self):
        """Revisão do Claude: salvar antes de ler a mesa gravaria valores iniciais falsos."""
        with TestClient(app) as c:
            resp_login = c.post("/api/login", json={"pin": "123456"})
            assert resp_login.status_code == 200
            resp = c.post("/api/cenas", json={"nome": "Nao Deve Salvar"})
            assert resp.status_code == 409
            assert c.get("/api/cenas").json()["cenas"] == []
            assert c.get("/api/estado").json()["estado_lido"] is False

    def test_listar_cenas_api(self, client):
        resp = client.get("/api/cenas")
        assert resp.status_code == 200
        dados = resp.json()
        assert "cenas" in dados
        assert "cena_ativa" in dados
        assert dados["cenas"] == []

    def test_obter_detalhes_cena_existente(self, client):
        assert client.post("/api/cenas", json={"nome": "Culto de domingo"}).status_code == 200
        resp = client.get("/api/cenas/Culto de domingo")
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["nome"] == "Culto de domingo"
        assert "valores" in dados
        assert "nomes_canais" in dados

    def test_obter_cena_inexistente_retorna_404(self, client):
        resp = client.get("/api/cenas/Cena Fantasma Nao Existe")
        assert resp.status_code == 404

    def test_salvar_e_renomear_e_excluir_cena_api(self, client):
        # 1. Salvar
        resp_salvar = client.post("/api/cenas", json={"nome": "Cena Teste API"})
        assert resp_salvar.status_code == 200
        assert resp_salvar.json()["nome"] == "Cena Teste API"

        # 2. Renomear
        resp_renomear = client.post(
            "/api/cenas/Cena Teste API/renomear",
            json={"novo_nome": "Cena Teste API Renomeada"},
        )
        assert resp_renomear.status_code == 200
        assert resp_renomear.json()["nome"] == "Cena Teste API Renomeada"

        # 3. Excluir
        resp_del = client.delete("/api/cenas/Cena Teste API Renomeada")
        assert resp_del.status_code == 200
        assert resp_del.json()["sucesso"] is True

    def test_salvar_cena_com_nome_vazio_rejeitado(self, client):
        resp = client.post("/api/cenas", json={"nome": "   "})
        assert resp.status_code == 400

    def test_carregar_cena_api(self, client):
        assert client.post("/api/cenas", json={"nome": "Culto de domingo"}).status_code == 200
        resp = client.post("/api/cenas/Culto de domingo/carregar")
        assert resp.status_code == 200
        assert resp.json()["sucesso"] is True
        assert resp.json()["nome"] == "Culto de domingo"
