"""H9: cor e ícone de instrumento por canal."""

import pytest
from starlette.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.visual_canais import ErroVisual, GerenciadorVisual, validar


def test_validar_aceita_e_normaliza():
    assert validar({"1": {"icone": "voz", "cor": "#AABBCC"}, "02": {}}) == {"1": {"icone": "voz", "cor": "#aabbcc"}}


@pytest.mark.parametrize(
    "ruim",
    [[], {"0": {"icone": "voz"}}, {"25": {"icone": "voz"}}, {"1": {"icone": "tuba"}}, {"1": {"cor": "vermelho"}}, {"1": "voz"}, {"x": {}}],
)
def test_validar_recusa(ruim):
    with pytest.raises(ErroVisual):
        validar(ruim)


def test_persiste_em_arquivo(tmp_path):
    g = GerenciadorVisual(tmp_path / "v.json")
    assert g.ler() == {}
    g.gravar({"3": {"icone": "bateria"}})
    assert GerenciadorVisual(tmp_path / "v.json").ler() == {"3": {"icone": "bateria"}}


def test_api_admin_grava_e_valores_ruins_dao_400(tmp_path, monkeypatch):
    monkeypatch.setattr(api_mod, "gerenciador_visual", GerenciadorVisual(tmp_path / "v.json"))
    with TestClient(api_mod.app) as c:
        assert c.post("/api/login", json={"pin": "123456"}).status_code == 200
        r = c.put("/api/canais/visual", json={"visual": {"5": {"icone": "baixo", "cor": "#112233"}}})
        assert r.status_code == 200
        assert c.get("/api/canais/visual").json()["visual"] == {"5": {"icone": "baixo", "cor": "#112233"}}
        assert "baixo" in c.get("/api/canais/visual").json()["icones"]
        assert c.put("/api/canais/visual", json={"visual": {"5": {"icone": "tuba"}}}).status_code == 400
