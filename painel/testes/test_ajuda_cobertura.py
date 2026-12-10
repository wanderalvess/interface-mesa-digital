"""Garante que o Guia de referência da Ajuda cobre a lista mínima de campos e recursos."""

import json
import re
from pathlib import Path

import pytest

DIR_CONTEUDO = Path(__file__).resolve().parent.parent / "web" / "ajuda" / "conteudo"


def _norm(s: str) -> str:
    import unicodedata
    return unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()


def _carregar(nome):
    with open(DIR_CONTEUDO / f"{nome}.json", encoding="utf-8") as f:
        return json.load(f)


# Cada item: termo que precisa aparecer no NOME de alguma entrada do guia.
ITENS_MINIMOS = [
    "fader", "mute", "solo", "pan", "ganho", "fase", "48 v", "hi-z", "origem",
    "atraso", "gate", "threshold", "compressor", "ratio", "attack", "release",
    "ganho de saida", "eq parametrico", "(hp", "(lp", "eq: tipo", "eq: frequencia", "(q)",
    "geq", "aux 1 a 8", "fx 1 e fx 2", "pre / pos", "master do aux", "main l / r",
    "link l&r", "dca", "grupos de mute", "grupos de 48 v", "cenas", "digi", "player usb",
    "gravador", "bluetooth", "medidor", "copy / paste", "network", "reset", "lock",
    "phones", "language", "version", "system: input", "system: output", "silenciar tudo",
    "administrador", "operador", "voluntario", "musico", "leitura", "scene", "signal",
    # recursos de 2026-11-27
    "presets do canal", "musicos no celular", "procurar a mesa", "faixas de aviso",
]

CAMPOS = ["o_que_e", "serve", "faixa", "cuidado", "painel"]


@pytest.fixture(scope="module")
def guia():
    return _carregar("guia")


@pytest.mark.parametrize("item", ITENS_MINIMOS)
def test_item_minimo_tem_entrada(guia, item):
    nomes = [_norm(e["nome"]) for e in guia["entradas"]]
    assert any(item in n for n in nomes), f"Guia sem entrada para: {item}"


def test_entradas_completas_e_ids_unicos(guia):
    ids = [e["id"] for e in guia["entradas"]]
    assert len(ids) == len(set(ids))
    cats = {c["id"] for c in guia["categorias"]}
    for e in guia["entradas"]:
        assert e["cat"] in cats
        for c in CAMPOS:
            assert e.get(c, "").strip(), f"{e['id']} sem campo {c}"
        assert re.fullmatch(r"[a-z0-9-]+", e["id"])


def test_valores_chave_documentados(guia):
    texto = " ".join(e["faixa"] + e["cuidado"] for e in guia["entradas"])
    assert "(valor − 1200) / 10" in texto
    assert "0 = MUTADO" in texto
    assert "±12 dB" in texto
    assert "±2 dB" in texto and "−11 dB" in texto
    assert "PERIGO" in texto


def test_glossario_termos_minimos():
    nomes = " | ".join(_norm(t["nome"]) for t in _carregar("glossario")["termos"])
    for termo in ["ganho", "fader", "bus", "aux", "pre", "dca", "clip", "microfonia", "db"]:
        assert termo in nomes, f"Glossario sem: {termo}"


def test_passo_a_passo_tarefas_basicas_e_dos_recursos_novos():
    tarefas = _carregar("passos")["tarefas"]
    assert len(tarefas) >= 5
    ids = {t["id"] for t in tarefas}
    assert {"subir-pastor", "mutar-canal", "retorno-musico", "carregar-cena", "microfonia"} <= ids
    assert {"pedir-retorno-musico", "aprovar-musico", "aplicar-preset"} <= ids
    for t in tarefas:
        assert len(t["passos"]) >= 3


def test_fallback_espelha_json():
    js = (DIR_CONTEUDO / "dados-fallback.js").read_text(encoding="utf-8")
    for nome in ["guia", "glossario", "passos"]:
        assert f"window.DADOS_AJUDA.{nome} =" in js


@pytest.mark.parametrize("nome", ["inicio", "mesa", "rede", "problemas", "guia", "glossario", "passos"])
def test_fallback_tem_exatamente_o_conteudo_do_json(nome):
    """Ajuda aberta direto do arquivo (sem servidor) mostra o mesmo que a servida. Para corrigir:
    painel/.venv/Scripts/python.exe painel/scripts/atualizar_ajuda.py"""
    js = (DIR_CONTEUDO / "dados-fallback.js").read_text(encoding="utf-8")
    m = re.search(r"window\.DADOS_AJUDA\." + nome + r" = (\{.*?\});\n(?=\nwindow|\s*\Z)", js, re.S)
    assert m, f"fallback sem a secao {nome}"
    assert json.loads(m.group(1)) == _carregar(nome), f"dados-fallback.js desatualizado em {nome}"


def test_problemas_novos_tem_passos_e_ids_unicos():
    perguntas = _carregar("problemas")["perguntas"]
    ids = [q["id"] for q in perguntas]
    assert len(ids) == len(set(ids))
    for novo in ["sem-conexao-painel", "musico-nao-entra", "preset-nao-aparece", "nao-acha-a-mesa"]:
        q = next(q for q in perguntas if q["id"] == novo)
        assert len(q["passos"]) >= 3 and all(p.strip() for p in q["passos"])


def test_paginas_novas_sem_innerhtml_e_com_links():
    base = DIR_CONTEUDO.parent
    for pag in ["guia.html", "glossario.html", "passos.html"]:
        assert (base / pag).exists()
    idx = (base / "index.html").read_text(encoding="utf-8")
    for pag in ["guia.html", "glossario.html", "passos.html"]:
        assert pag in idx
    js = (base / "ajuda.js").read_text(encoding="utf-8")
    parte_nova = js[js.index("Guia de referência, Glossário"):]
    assert "innerHTML" not in parte_nova.replace("sem innerHTML", "")
