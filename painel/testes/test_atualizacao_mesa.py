"""Ferramenta de antes/depois da atualização do firmware (ferramentas/atualizacao_mesa.py): a parte que decide."""
from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

_ARQ = Path(__file__).resolve().parents[2] / "ferramentas" / "atualizacao_mesa.py"
_spec = importlib.util.spec_from_file_location("atualizacao_mesa", _ARQ)
am = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(am)

PAG_OK = {"titulo": "AXIOS24S", "modelo": "AXIOS24S", "sha256": "a" * 64}


def foto(**ids):
    return {f"{int(k[1:], 16):04x}": v for k, v in ids.items()}


BASE = {"0100": 5, "0101": 6, "0102": 7, "0005": 99}
CONHECIDOS = {0x0100, 0x0101}


def test_info_da_pagina():
    corpo = b"<html><head><title>AXIOS24S</title></head><script>var version = '2.3.1'; fw: 1.0.7</script></html>"
    i = am.info_da_pagina(corpo, {"Server": "x", "Cookie": "segredo"})
    assert i["titulo"] == "AXIOS24S" and i["modelo"] == "AXIOS24S"
    assert "2.3.1" in i["textos_de_versao"]
    assert i["tamanho"] == len(corpo) and len(i["sha256"]) == 64
    assert i["cabecalhos"] == {"Server": "x"}


def test_info_sem_titulo():
    assert am.info_da_pagina(b"<html></html>")["modelo"] is None


def test_igual_e_seguro():
    comp = am.comparar(BASE, dict(BASE), CONHECIDOS)
    nivel, _ = am.veredito(PAG_OK, PAG_OK, comp)
    assert nivel == "SEGURO"


def test_medidor_mudando_nao_conta():
    depois = dict(BASE, **{"0005": 12})
    assert am.comparar(BASE, depois, CONHECIDOS)["mudaram"] == []


def test_valor_conhecido_diferente_pede_conferir():
    depois = dict(BASE, **{"0100": 9})
    comp = am.comparar(BASE, depois, CONHECIDOS)
    assert comp["mudaram_conhecidos"] == [0x100]
    assert am.veredito(PAG_OK, PAG_OK, comp)[0] == "CONFERIR"


def test_id_novo_desconhecido_pede_conferir():
    depois = dict(BASE, **{"0200": 1})
    comp = am.comparar(BASE, depois, CONHECIDOS)
    assert comp["novos_desconhecidos"] == [0x200]
    assert am.veredito(PAG_OK, PAG_OK, comp)[0] == "CONFERIR"


def test_id_conhecido_sumiu_proibe_escrever():
    depois = {k: v for k, v in BASE.items() if k != "0100"}
    comp = am.comparar(BASE, depois, CONHECIDOS)
    nivel, motivos = am.veredito(PAG_OK, PAG_OK, comp)
    assert nivel == "NAO_ESCREVA" and any("deixaram de responder" in m for m in motivos)


def test_outro_modelo_proibe_escrever():
    pag = {"titulo": "AXIOS32", "modelo": "AXIOS32", "sha256": "b" * 64}
    assert am.veredito(PAG_OK, pag, am.comparar(BASE, dict(BASE), CONHECIDOS))[0] == "NAO_ESCREVA"


def test_sem_titulo_proibe_escrever():
    pag = {"titulo": None, "modelo": None, "sha256": "c" * 64}
    assert am.veredito(PAG_OK, pag, am.comparar(BASE, dict(BASE), CONHECIDOS))[0] == "NAO_ESCREVA"


def test_mesa_respondendo_pouco_proibe_escrever():
    base = {f"{i:04x}": 1 for i in range(0x100, 0x200)}
    depois = {f"{i:04x}": 1 for i in range(0x100, 0x120)}
    assert am.veredito(PAG_OK, PAG_OK, am.comparar(base, depois, set()))[0] == "NAO_ESCREVA"


def test_titulo_com_espaco_ainda_e_a_24s():
    pag = {"titulo": "AXIOS 24S", "modelo": "AXIOS24S", "sha256": "a" * 64}
    assert am.veredito(PAG_OK, pag, am.comparar(BASE, dict(BASE), CONHECIDOS))[0] in ("SEGURO", "CONFERIR")


def test_pagina_mudou_so_avisa():
    pag = dict(PAG_OK, sha256="d" * 64)
    assert am.veredito(PAG_OK, pag, am.comparar(BASE, dict(BASE), CONHECIDOS))[0] == "CONFERIR"
