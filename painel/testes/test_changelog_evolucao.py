"""A tela Evolução (escrita à mão no front) tem de acompanhar o CHANGELOG.md: mesma versão (maior.menor)."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]


def _maior_menor(v: str) -> str:
    return ".".join(v.split(".")[:2])


def test_evolucao_acompanha_o_changelog():
    ch = (RAIZ / "CHANGELOG.md").read_text(encoding="utf-8")
    ev = (RAIZ / "painel" / "frontend" / "src" / "dominio" / "evolucao.ts").read_text(encoding="utf-8")
    versao_changelog = re.search(r"^## (\d+\.\d+\.\d+)", ch, re.M).group(1)
    versao_evolucao = re.search(r'versao: "(\d+\.\d+\.\d+)"', ev).group(1)
    assert _maior_menor(versao_changelog) == _maior_menor(versao_evolucao), (
        f"CHANGELOG está em {versao_changelog} mas a tela Evolução (painel/frontend/src/dominio/evolucao.ts) "
        f"está em {versao_evolucao}. Atualize a Evolução."
    )
