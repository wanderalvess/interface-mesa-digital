"""Toda rota /api/... chamada pelo front antigo (app.js) precisa existir no servidor.

Pegou, na Fase 0 da migração do front, o botão "zerar ganhos do EQ do canal" chamando
uma rota que não existia (404 silencioso).
"""
import re
from pathlib import Path

from painel.servidor import api as api_mod

APP_JS = Path(__file__).resolve().parent.parent / "web" / "app.js"


def _normalizar(caminho: str) -> str:
    caminho = caminho.split("?")[0]
    caminho = re.sub(r"\$\{[^}]+\}", "{x}", caminho)  # template do JS
    caminho = re.sub(r"\{[^}]+\}", "{x}", caminho)  # parâmetro do FastAPI
    return caminho.rstrip("/") or "/"


def _rotas_do_servidor() -> set[str]:
    return {_normalizar(r.path) for r in api_mod.app.routes if hasattr(r, "path")}


def _rotas_do_front() -> set[str]:
    texto = APP_JS.read_text(encoding="utf-8")
    achados = re.findall(r"""[`"'](/api/[^`"']+)[`"']""", texto)
    return {_normalizar(a) for a in achados}


def test_rotas_do_front_existem_no_servidor():
    servidor = _rotas_do_servidor()
    faltando = sorted(r for r in _rotas_do_front() if r not in servidor)
    assert not faltando, f"o front chama rotas que o servidor não tem: {faltando}"
