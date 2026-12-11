"""O build do front novo (Vite) fica em painel/web/novo e é servido em /novo/."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from painel.servidor.api import app

DIR_NOVO = Path(__file__).resolve().parent.parent / "web" / "novo"


@pytest.fixture
def client():
    # Arquivos estáticos são públicos: sem login.
    with TestClient(app) as c:
        yield c


def test_build_do_front_novo_esta_no_repositorio():
    # Se falhar: rode `npm run build` em painel/frontend e inclua painel/web/novo no commit.
    assert (DIR_NOVO / "index.html").exists()
    assert (DIR_NOVO / "assets").is_dir()


def test_servidor_serve_o_front_novo(client):
    resp = client.get("/novo/")
    assert resp.status_code == 200
    assert 'id="app"' in resp.text
    assert "/novo/assets/" in resp.text


def test_assets_e_service_worker_do_front_novo(client):
    html = client.get("/novo/").text
    caminho_js = next(p for p in html.split('"') if p.startswith("/novo/assets/") and p.endswith(".js"))
    resp = client.get(caminho_js)
    assert resp.status_code == 200
    assert "javascript" in resp.headers["content-type"]
    assert client.get("/novo/sw.js").status_code == 200
    assert client.get("/novo/manifest.json").status_code == 200


def test_raiz_abre_o_painel(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert "view-mixer" not in resp.text  # o front antigo saiu na 1.13.0
    assert '<div id="app">' in resp.text
