"""Testes da Seção de Ajuda (conteúdo JSON, arquivos HTML/CSS/JS e servimento web)."""

import json
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from painel.servidor.api import app

DIR_AJUDA = Path(__file__).resolve().parent.parent / "web" / "ajuda"
DIR_CONTEUDO = DIR_AJUDA / "conteudo"


class TestArquivosConteudoJson:
    """Valida a integridade e completude dos arquivos JSON extraídos do design."""

    def test_inicio_json(self):
        arq = DIR_CONTEUDO / "inicio.json"
        assert arq.exists()
        with open(arq, encoding="utf-8") as f:
            dados = json.load(f)
        assert dados["titulo"] == "Ajuda"
        assert "primeira_vez" in dados
        assert "topicos" in dados
        assert len(dados["topicos"]) == 6
        assert "rodape" in dados

    def test_mesa_json(self):
        arq = DIR_CONTEUDO / "mesa.json"
        assert arq.exists()
        with open(arq, encoding="utf-8") as f:
            dados = json.load(f)
        assert "conexoes" in dados
        assert len(dados["conexoes"]) >= 10
        assert "telas" in dados
        assert len(dados["telas"]) >= 7
        assert "palavras" in dados
        assert len(dados["palavras"]) >= 12

    def test_rede_json(self):
        arq = DIR_CONTEUDO / "rede.json"
        assert arq.exists()
        with open(arq, encoding="utf-8") as f:
            dados = json.load(f)
        assert "passos" in dados
        assert len(dados["passos"]) == 6
        assert "dicas" in dados
        assert len(dados["dicas"]) == 6
        assert "teste_cobertura" in dados

    def test_problemas_json(self):
        arq = DIR_CONTEUDO / "problemas.json"
        assert arq.exists()
        with open(arq, encoding="utf-8") as f:
            dados = json.load(f)
        assert "perguntas" in dados
        assert len(dados["perguntas"]) >= 7
        assert "suporte" in dados
        assert "botao_texto" in dados["suporte"]


class TestArquivosWebAjuda:
    """Valida estrutura dos arquivos HTML, CSS e JS."""

    def test_paginas_html_existem(self):
        assert (DIR_AJUDA / "index.html").exists()
        assert (DIR_AJUDA / "mesa.html").exists()
        assert (DIR_AJUDA / "rede.html").exists()
        assert (DIR_AJUDA / "problemas.html").exists()

    def test_links_relativos_e_sem_cdn(self):
        for pagina in ["index.html", "mesa.html", "rede.html", "problemas.html"]:
            conteudo = (DIR_AJUDA / pagina).read_text(encoding="utf-8")
            # Garante que não há dependências de CDN nem fontes externas
            assert "fonts.googleapis.com" not in conteudo
            assert "http://" not in conteudo
            assert "https://" not in conteudo
            # Garante links relativos funcionais
            assert 'href="ajuda.css"' in conteudo

    def test_diagrama_rede_em_html(self):
        conteudo = (DIR_AJUDA / "rede.html").read_text(encoding="utf-8")
        assert "Roteador A" in conteudo
        assert "Roteador B" in conteudo
        assert "AXIOS 24S" in conteudo
        assert "diagrama-linha-equipamentos" in conteudo

    def test_acordeao_acessivel_problemas(self):
        conteudo = (DIR_AJUDA / "problemas.html").read_text(encoding="utf-8")
        assert 'id="lista-faq"' in conteudo
        assert 'id="btn-copiar-info"' in conteudo
        assert 'id="caixa-diagnostico"' in conteudo

    def test_documentacao_leia_me_e_duvidas(self):
        assert (DIR_AJUDA / "LEIA-ME.md").exists()
        assert (DIR_AJUDA / "DUVIDAS.md").exists()


class TestServimentoFastApiAjuda:
    """Valida que o servidor web serve a seção de ajuda e os JSONs corretamente."""

    @pytest.fixture
    def client(self):
        with TestClient(app) as c:
            yield c

    def test_servir_index_ajuda(self, client):
        resp = client.get("/ajuda/")
        assert resp.status_code == 200
        assert "text/html" in resp.headers["content-type"]
        assert "Ajuda" in resp.text

    def test_servir_mesa_html(self, client):
        resp = client.get("/ajuda/mesa.html")
        assert resp.status_code == 200
        assert "A mesa por dentro" in resp.text

    def test_servir_rede_html(self, client):
        resp = client.get("/ajuda/rede.html")
        assert resp.status_code == 200
        assert "Rede e Wi-Fi" in resp.text

    def test_servir_problemas_html(self, client):
        resp = client.get("/ajuda/problemas.html")
        assert resp.status_code == 200
        assert "Problemas comuns" in resp.text

    def test_servir_conteudo_json(self, client):
        for json_nome in ["inicio", "mesa", "rede", "problemas"]:
            resp = client.get(f"/ajuda/conteudo/{json_nome}.json")
            assert resp.status_code == 200
            assert "application/json" in resp.headers["content-type"]
