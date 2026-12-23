"""Cabeçalhos de cache e o endereço principal (o front antigo saiu na 1.13.0; a raiz leva ao painel)."""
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


def asset_js_do_front_novo(client) -> str:
    html = client.get("/novo/").text
    return next(p for p in html.split('"') if p.startswith("/novo/assets/") and p.endswith(".js"))


class TestCache:
    def test_paginas_revalidam_sempre(self, client):
        for caminho in ["/", "/novo/", "/novo/sw.js", "/sw.js", "/manifest.json", "/emergencia.html"]:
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

    def test_api_nunca_fica_guardada(self, client):
        """As respostas da API não ganham a regra das páginas; saem com `no-store` (podem levar token e dados da sessão)."""
        r = client.get("/api/info")
        assert r.status_code == 200
        assert r.headers["cache-control"] == "no-store"


class TestEnderecoPrincipal:
    """O front antigo foi removido na 1.13.0: a raiz e os atalhos levam sempre ao painel, com ou sem a chave "front"."""

    @pytest.mark.parametrize("valor", [None, "antigo", "novo", "qualquer"])
    def test_raiz_leva_ao_painel_e_ignora_a_chave_antiga(self, client, valor):
        cfg = json.loads(api_mod.ARQ_CONFIG.read_text(encoding="utf-8"))
        cfg.pop("front", None)
        if valor is not None:
            cfg["front"] = valor
        api_mod.ARQ_CONFIG.write_text(json.dumps(cfg), encoding="utf-8")
        for caminho in ["/", "/index.html"]:
            r = client.get(caminho, follow_redirects=False)
            assert r.status_code == 307, caminho
            assert r.headers["location"] == "/novo/"

    @pytest.mark.parametrize(
        "atalho,tela",
        [("/mixer", "mixer"), ("/midia", "media"), ("/media", "media"), ("/player", "media"),
         ("/sistema", "sistema"), ("/cenas", "cenas"), ("/retornos", "retornos"), ("/grupos", "grupos")],
    )
    def test_atalhos_abrem_a_tela_certa(self, client, atalho, tela):
        r = client.get(atalho, follow_redirects=False)
        assert r.status_code == 307
        assert r.headers["location"] == f"/novo/#/{tela}"

    def test_ajuda_e_emergencia_continuam(self, client):
        assert client.get("/emergencia.html", follow_redirects=False).status_code == 200
        assert client.get("/ajuda/", follow_redirects=False).status_code == 200
        assert client.get("/novo/", follow_redirects=False).status_code == 200
