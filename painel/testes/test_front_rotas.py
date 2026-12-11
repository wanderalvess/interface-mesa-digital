"""Toda rota /api/... chamada pelo front (painel/frontend/src) precisa existir no servidor.

Pegou, na Fase 0 da migração do front, o botão "zerar ganhos do EQ do canal" chamando
uma rota que não existia (404 silencioso). Desde a 1.13.0 (front antigo removido) varre o código do front atual.
"""
import re
from pathlib import Path

from painel.servidor import api as api_mod

FONTES = Path(__file__).resolve().parent.parent / "frontend" / "src"


def _normalizar(caminho: str) -> str:
    caminho = caminho.split("?")[0]
    caminho = re.sub(r"\$\{[^}]+\}", "{x}", caminho)  # template do JS
    caminho = re.sub(r"\{[^}]+\}", "{x}", caminho)  # parâmetro do FastAPI
    return caminho.rstrip("/") or "/"


def _rotas_do_servidor() -> set[str]:
    return {_normalizar(r.path) for r in api_mod.app.routes if hasattr(r, "path")}


def _rotas_do_front() -> set[str]:
    achados: set[str] = set()
    for arquivo in list(FONTES.rglob("*.ts")) + list(FONTES.rglob("*.tsx")):
        if "gerado" in arquivo.parts or ".test." in arquivo.name or "testes" in arquivo.parts:
            continue
        texto = arquivo.read_text(encoding="utf-8")
        for a in re.findall(r"""[`"'](/api/[^`"'\s]+)[`"']""", texto):
            achados.add(_normalizar(a))
    return achados


def test_rotas_do_front_existem_no_servidor():
    servidor = _rotas_do_servidor()
    front = _rotas_do_front()
    assert len(front) > 40, "a varredura não achou as rotas do front (mudou a pasta?)"
    faltando = sorted(r for r in front if r not in servidor)
    assert not faltando, f"o front chama rotas que o servidor não tem: {faltando}"
