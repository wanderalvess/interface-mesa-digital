"""O PIN de acesso nunca vai para o git nem para o executável distribuído.

Antes de 2026-11-27 o painel/config.json (com um PIN fixo que entra como administrador) estava no
git, e o workflow de release e o COMPILAR_EXECUTAVEL.bat o copiavam para todo executável. Agora:
o modelo versionado é painel/config.exemplo.json (sem PIN) e cada instalação gera o próprio PIN.
"""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
EXEMPLO = RAIZ / "painel" / "config.exemplo.json"


def test_exemplo_nao_tem_pin_e_tem_o_essencial():
    cfg = json.loads(EXEMPLO.read_text(encoding="utf-8"))
    assert "pin" not in cfg
    assert cfg["mesa"]["ip"] and cfg["mesa"]["porta"] == 8088
    assert cfg["servidor_web"]["porta"] == 8000
    assert cfg["front"] == "antigo"


def test_config_real_esta_ignorado():
    linhas = (RAIZ / ".gitignore").read_text(encoding="utf-8").splitlines()
    assert "painel/config.json" in linhas


@pytest.mark.skipif(shutil.which("git") is None, reason="git nao instalado")
def test_config_real_nao_esta_no_git_e_nenhum_json_versionado_tem_pin():
    r = subprocess.run(["git", "ls-files"], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        pytest.skip("nao e um repositorio git")
    arquivos = [a for a in r.stdout.splitlines() if a]
    assert "painel/config.json" not in arquivos
    padrao = re.compile(r'"pin"\s*:\s*"\d{4,}"')
    com_pin = [a for a in arquivos if a.endswith(".json") and (RAIZ / a).is_file() and padrao.search((RAIZ / a).read_text(encoding="utf-8", errors="ignore"))]
    assert not com_pin, f"PIN dentro de arquivo versionado: {com_pin}"


@pytest.mark.parametrize("arquivo", [".github/workflows/release.yml", "COMPILAR_EXECUTAVEL.bat"])
def test_scripts_de_empacotar_nao_copiam_o_config_do_desenvolvedor(arquivo):
    texto = (RAIZ / arquivo).read_text(encoding="utf-8")
    assert not re.search(r"(copy|Copy-Item)\s+painel\\config\.json", texto, re.IGNORECASE), f"{arquivo} copia painel\\config.json (tem o PIN)"
    assert "config.exemplo.json" in texto
