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
    assert cfg["front"] == "novo"  # o painel novo é o padrão desde a 1.6.1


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


def test_primeiro_acesso_grava_pin_e_senha_num_arquivo_para_o_exe_sem_console(tmp_path):
    """O .exe não tem console: o PIN e a senha iniciais precisam estar num arquivo que a janela mostra."""
    from painel.servidor.auth import ARQUIVO_ACESSO_INICIAL, GerenciadorAutenticacao

    cfg = tmp_path / "config.json"
    cfg.write_text(json.dumps({"mesa": {"ip": "192.168.1.1", "porta": 8088}}), encoding="utf-8")
    GerenciadorAutenticacao(arq_config=cfg)

    texto = (tmp_path / ARQUIVO_ACESSO_INICIAL).read_text(encoding="utf-8")
    pin = json.loads(cfg.read_text(encoding="utf-8"))["pin"]
    assert f"PIN de acesso (administrador): {pin}" in texto
    assert "Senha do usuário admin: " in texto


def test_depois_do_primeiro_acesso_nao_cria_o_arquivo_de_novo(tmp_path):
    from painel.servidor.auth import ARQUIVO_ACESSO_INICIAL, GerenciadorAutenticacao

    cfg = tmp_path / "config.json"
    GerenciadorAutenticacao(arq_config=cfg)
    (tmp_path / ARQUIVO_ACESSO_INICIAL).unlink()  # o usuário anotou e apagou
    GerenciadorAutenticacao(arq_config=cfg)  # reinício normal
    assert not (tmp_path / ARQUIVO_ACESSO_INICIAL).exists()


def test_atualizar_so_troca_o_programa_e_vai_no_zip():
    """ATUALIZAR.bat nunca pode apagar nem sobrescrever os dados da igreja."""
    bat = (RAIZ / "ATUALIZAR.bat").read_text(encoding="utf-8")
    espelhos = [l for l in bat.splitlines() if "/MIR" in l.upper()]
    assert len(espelhos) == 1 and "_internal" in espelhos[0], f"/MIR só pode agir na pasta _internal: {espelhos}"
    for dado in ("config.json", "canais.json", "usuarios.json", "presets.json", "ACESSO_INICIAL.txt"):
        destinos = [l for l in bat.splitlines() if re.match(r"\s*(copy|robocopy|move|del|xcopy)\b", l, re.IGNORECASE) and dado in l]
        assert not destinos, f"ATUALIZAR.bat mexe em {dado}: {destinos}"
    assert "ATUALIZAR.bat" in (RAIZ / ".github" / "workflows" / "release.yml").read_text(encoding="utf-8")
