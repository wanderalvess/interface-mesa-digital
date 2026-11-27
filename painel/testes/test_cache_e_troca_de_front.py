"""Cabeçalhos de cache e a chave "front" do config.json (troca do front antigo pelo novo)."""
import json

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.api import CACHE_PARA_SEMPRE, CACHE_REVALIDAR, app


@pytest.fixture
def client():
    # Páginas e arquivos estáticos são públicos: sem login.
    with TestClient(app) as c:
        yield c


def definir_front(valor):
    """Grava a chave "front" no config.json temporário do teste (ver conftest.py)."""
    cfg = json.loads(api_mod.ARQ_CONFIG.read_text(encoding="utf-8"))
    if valor is None:
        cfg.pop("front", None)
    else:
        cfg["front"] = valor
    api_mod.ARQ_CONFIG.write_text(json.dumps(cfg), encoding="utf-8")


def asset_js_do_front_novo(client) -> str:
    html = client.get("/novo/").text
    return next(p for p in html.split('"') if p.startswith("/novo/assets/") and p.endswith(".js"))


class TestCache:
    def test_paginas_revalidam_sempre(self, client):
        for caminho in ["/", "/novo/", "/novo/sw.js", "/app.js", "/estilo.css", "/emergencia.html"]:
            r = client.get(caminho)
            assert r.status_code == 200, caminho
            assert r.headers["cache-control"] == CACHE_REVALIDAR, caminho

    def test_arquivos_com_hash_ficam_guardados(self, client):
        r = client.get(asset_js_do_front_novo(client))
        assert r.status_code == 200
        assert r.headers["cache-control"] == CACHE_PARA_SEMPRE

    def test_asset_inexistente_nao_fica_guardado(self, client):
        r = client.get("/novo/assets/nao-existe-123.js")
        assert r.status_code == 404
        assert r.headers["cache-control"] == CACHE_REVALIDAR

    def test_api_nao_ganha_cabecalho(self, client):
        r = client.get("/api/info")
        assert r.status_code == 200
        assert "cache-control" not in r.headers


class TestTrocaDeFront:
    def test_padrao_e_o_front_antigo(self, client):
        definir_front(None)
        r = client.get("/", follow_redirects=False)
        assert r.status_code == 200
        assert "view-mixer" in r.text  # index.html antigo
        assert client.get("/mixer", follow_redirects=False).status_code == 200

    @pytest.mark.parametrize("valor", ["antigo", "", "qualquer", "ANTIGO"])
    def test_valor_diferente_de_novo_mantem_o_antigo(self, client, valor):
        definir_front(valor)
        assert client.get("/", follow_redirects=False).status_code == 200

    @pytest.mark.parametrize("valor", ["novo", "Novo", " novo "])
    def test_front_novo_redireciona_a_raiz(self, client, valor):
        definir_front(valor)
        for caminho in ["/", "/index.html"]:
            r = client.get(caminho, follow_redirects=False)
            assert r.status_code == 307, caminho
            assert r.headers["location"] == "/novo/"

    @pytest.mark.parametrize(
        "atalho,tela",
        [("/mixer", "mixer"), ("/midia", "media"), ("/media", "media"), ("/player", "media"),
         ("/sistema", "sistema"), ("/cenas", "cenas"), ("/retornos", "retornos"), ("/grupos", "grupos")],
    )
    def test_front_novo_atalhos_abrem_a_tela_certa(self, client, atalho, tela):
        definir_front("novo")
        r = client.get(atalho, follow_redirects=False)
        assert r.status_code == 307
        assert r.headers["location"] == f"/novo/#/{tela}"

    def test_front_novo_nao_esconde_ajuda_nem_emergencia(self, client):
        definir_front("novo")
        assert client.get("/emergencia.html", follow_redirects=False).status_code == 200
        assert client.get("/ajuda/", follow_redirects=False).status_code == 200
        assert client.get("/novo/", follow_redirects=False).status_code == 200

    def test_voltar_atras_e_imediato(self, client):
        definir_front("novo")
        assert client.get("/", follow_redirects=False).status_code == 307
        definir_front("antigo")
        assert client.get("/", follow_redirects=False).status_code == 200
