"""Atualização do programa pelo próprio painel: avisa que há versão nova e, se o administrador pedir,
baixa o .zip da Release, confere o hash e roda o ATUALIZAR.bat (que troca só o programa e guarda os dados).

Só usa a API pública do GitHub (sem login). Só instala no .exe do Windows; rodando pelo Python só avisa.
Regras de segurança: só baixa do repositório do projeto, só aceita o nome de arquivo esperado, exige o hash SHA-256 que o
GitHub publica na Release e confere antes de abrir o zip, e protege a extração contra caminhos fora da pasta.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from painel.servidor.versao import VERSAO

logger = logging.getLogger("atualizador")

REPO = "wanderalvess/interface-mesa-digital"
URL_ULTIMA = f"https://api.github.com/repos/{REPO}/releases/latest"
PREFIXO_DOWNLOAD = f"https://github.com/{REPO}/releases/download/"
NOME_ZIP = re.compile(r"^MesaDigital-v\d+\.\d+\.\d+-windows\.zip$")
TAMANHO_MAX = 300 * 1024 * 1024
TTL_OK = 6 * 3600  # confere no máximo a cada 6 h
TTL_ERRO = 600  # se falhar (sem internet), tenta de novo em 10 min
TEMPO_REDE = 15

_cache: Dict[str, Any] = {"quando": 0.0, "dados": None}
_trava = threading.Lock()


def versao_tupla(texto: str) -> Tuple[int, ...]:
    """'v1.5.0' ou '1.5.0' -> (1, 5, 0). Texto fora do padrão vira (0,)."""
    m = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", (texto or "").strip())
    return tuple(int(x) for x in m.groups()) if m else (0,)


def pode_instalar() -> bool:
    """Instalar sozinho só faz sentido no .exe do Windows (o ATUALIZAR.bat troca o programa instalado)."""
    return sys.platform == "win32" and bool(getattr(sys, "frozen", False))


def pasta_instalada() -> Path:
    return Path(sys.executable).resolve().parent


def _baixar_json(url: str) -> Dict[str, Any]:
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "MesaDigital-atualizador"})
    with urllib.request.urlopen(req, timeout=TEMPO_REDE) as r:  # noqa: S310 (URL fixa, https)
        return json.loads(r.read().decode("utf-8"))


def _resumo(dados: Dict[str, Any]) -> Dict[str, Any]:
    """Transforma a resposta do GitHub no que o painel precisa."""
    ultima = str(dados.get("tag_name") or "").lstrip("v")
    asset = next((a for a in dados.get("assets", []) if NOME_ZIP.match(str(a.get("name", "")))), None)
    return {
        "atual": VERSAO,
        "ultima": ultima,
        "nova": versao_tupla(ultima) > versao_tupla(VERSAO),
        "notas": str(dados.get("body") or "")[:4000],
        "url": str(dados.get("html_url") or ""),
        "pode_instalar": pode_instalar() and asset is not None,
        "asset": (
            {
                "nome": asset["name"],
                "url": asset.get("browser_download_url", ""),
                "tamanho": int(asset.get("size", 0)),
                "sha256": str(asset.get("digest") or "").removeprefix("sha256:"),
            }
            if asset
            else None
        ),
        "erro": None,
    }


def consultar(forcar: bool = False) -> Dict[str, Any]:
    """Última versão publicada, com cache. Nunca levanta erro: sem internet devolve `erro` e `nova: False`."""
    with _trava:
        agora = time.time()
        dados = _cache["dados"]
        ttl = TTL_ERRO if (dados and dados.get("erro")) else TTL_OK
        if not forcar and dados and agora - _cache["quando"] < ttl:
            return dados
        try:
            dados = _resumo(_baixar_json(URL_ULTIMA))
        except Exception as e:  # sem internet, limite da API, repositório indisponível…
            logger.info("Não foi possível consultar a última versão: %s", e)
            dados = {"atual": VERSAO, "ultima": "", "nova": False, "notas": "", "url": "", "pode_instalar": False, "asset": None, "erro": "Não foi possível consultar as atualizações agora."}
        _cache.update(quando=agora, dados=dados)
        return dados


def limpar_cache() -> None:
    _cache.update(quando=0.0, dados=None)


class ErroAtualizacao(Exception):
    """Mensagem pensada para aparecer para o administrador."""


def _extrair_seguro(zip_path: Path, destino: Path) -> None:
    base = destino.resolve()
    with zipfile.ZipFile(zip_path) as z:
        for nome in z.namelist():
            alvo = (destino / nome).resolve()
            if base != alvo and base not in alvo.parents:
                raise ErroAtualizacao("O arquivo de atualização tem um caminho inválido e foi recusado.")
        z.extractall(destino)


def _baixar_zip(asset: Dict[str, Any], destino: Path) -> Path:
    url, nome = asset["url"], asset["nome"]
    if not url.startswith(PREFIXO_DOWNLOAD) or not NOME_ZIP.match(nome):
        raise ErroAtualizacao("O endereço do arquivo de atualização não é o esperado e foi recusado.")
    if not asset["sha256"] or not re.fullmatch(r"[0-9a-f]{64}", asset["sha256"]):
        raise ErroAtualizacao("A versão nova não traz o código de conferência (SHA-256). Baixe e instale pelo site.")
    if not (0 < asset["tamanho"] <= TAMANHO_MAX):
        raise ErroAtualizacao("O tamanho do arquivo de atualização é inesperado e foi recusado.")
    caminho = destino / nome
    h = hashlib.sha256()
    baixado = 0
    req = urllib.request.Request(url, headers={"User-Agent": "MesaDigital-atualizador"})
    with urllib.request.urlopen(req, timeout=60) as r, open(caminho, "wb") as f:  # noqa: S310 (prefixo https conferido)
        while True:
            bloco = r.read(1024 * 256)
            if not bloco:
                break
            baixado += len(bloco)
            if baixado > TAMANHO_MAX:
                raise ErroAtualizacao("O arquivo de atualização passou do tamanho permitido.")
            h.update(bloco)
            f.write(bloco)
    if h.hexdigest() != asset["sha256"]:
        raise ErroAtualizacao("O arquivo baixado não confere com o código da Release (pode ter vindo corrompido). Nada foi instalado.")
    return caminho


def preparar_e_iniciar() -> Dict[str, Any]:
    """Baixa, confere, extrai e dispara o ATUALIZAR.bat desligado do painel. Bloqueia durante o download (rode numa thread)."""
    if not pode_instalar():
        raise ErroAtualizacao("Só dá para atualizar sozinho no programa instalado (MesaDigital.exe). Baixe a versão nova no site.")
    info = consultar(forcar=True)
    if info["erro"] or not info["nova"] or not info["asset"]:
        raise ErroAtualizacao(info["erro"] or "Você já está na versão mais recente.")
    tmp = Path(tempfile.mkdtemp(prefix="mesadigital-atualizacao-"))
    zip_path = _baixar_zip(info["asset"], tmp)
    pasta_nova = tmp / "novo"
    pasta_nova.mkdir()
    _extrair_seguro(zip_path, pasta_nova)
    bat = next(iter(pasta_nova.rglob("ATUALIZAR.bat")), None)
    if bat is None or not (bat.parent / "MesaDigital.exe").exists() or not (bat.parent / "_internal").is_dir():
        raise ErroAtualizacao("O arquivo de atualização não tem o conteúdo esperado e foi recusado.")
    # /s = sem perguntas, /r = abrir o programa de novo no fim. Roda separado do painel: o .bat fecha este programa.
    flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    subprocess.Popen(  # noqa: S603 (caminhos próprios, sem entrada do usuário)
        ["cmd.exe", "/c", str(bat), str(pasta_instalada()), "/s", "/r"],
        cwd=str(bat.parent),
        creationflags=flags,
        close_fds=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    logger.info("Atualização para %s iniciada.", info["ultima"])
    return {"iniciado": True, "versao_nova": info["ultima"]}
