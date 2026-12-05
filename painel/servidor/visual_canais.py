"""Cor e ícone de instrumento por canal (tarefa H9). Só do painel: a mesa não recebe nada disto.

Fica em `canais_visual.json` (fora do instalador e do git), igual para todos os aparelhos.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, Optional

from painel.servidor.auth import _gravar_json_atomico
from painel.servidor.protocolo import TOTAL_CANAIS

ICONES = (
    "voz", "coro", "violao", "guitarra", "baixo", "teclado", "bateria", "bumbo", "caixa", "tons",
    "pratos", "percussao", "di", "playback", "sopro", "outro",
)
COR_VALIDA = re.compile(r"^#[0-9a-fA-F]{6}$")


class ErroVisual(ValueError):
    pass


def validar(dados: Any) -> Dict[str, Dict[str, str]]:
    """Confere o formato {"1": {"icone": "voz", "cor": "#aabbcc"}, ...}. Entrada vazia (sem icone e sem cor) é descartada."""
    if not isinstance(dados, dict):
        raise ErroVisual("Formato inesperado.")
    limpo: Dict[str, Dict[str, str]] = {}
    for chave, v in dados.items():
        if not (isinstance(chave, str) and chave.isdigit() and 1 <= int(chave) <= TOTAL_CANAIS):
            raise ErroVisual(f"Canal inválido: {chave!r} (use 1 a {TOTAL_CANAIS}).")
        if not isinstance(v, dict):
            raise ErroVisual(f"Canal {chave}: formato inesperado.")
        item: Dict[str, str] = {}
        icone: Optional[Any] = v.get("icone")
        cor: Optional[Any] = v.get("cor")
        if icone not in (None, ""):
            if icone not in ICONES:
                raise ErroVisual(f"Canal {chave}: ícone desconhecido.")
            item["icone"] = icone
        if cor not in (None, ""):
            if not (isinstance(cor, str) and COR_VALIDA.match(cor)):
                raise ErroVisual(f"Canal {chave}: cor inválida (use #rrggbb).")
            item["cor"] = cor.lower()
        if item:
            limpo[str(int(chave))] = item
    return limpo


class GerenciadorVisual:
    def __init__(self, arquivo: Path):
        self.arquivo = arquivo

    def ler(self) -> Dict[str, Dict[str, str]]:
        try:
            return validar(json.loads(self.arquivo.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            return {}

    def gravar(self, dados: Any) -> Dict[str, Dict[str, str]]:
        limpo = validar(dados)
        _gravar_json_atomico(self.arquivo, limpo)
        return limpo
