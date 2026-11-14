"""Modo emergencia (painel/web/emergencia.html): pagina autonoma que fala direto com a mesa.

1. Estatico: sem fetch/XHR/import externo, so IDs da lista permitida do protocolo.py.
2. Protocolo em Node: CRC16, quadros de escrita/leitura identicos aos de protocolo.py.
3. Servida pelo painel em /emergencia.html sem login.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from painel.servidor import protocolo as p

DIR_TESTES = Path(__file__).resolve().parent
HTML = DIR_TESTES.parent / "web" / "emergencia.html"
HARNESS = DIR_TESTES / "emergencia_harness.js"
NODE = shutil.which("node")
precisa_node = pytest.mark.skipif(NODE is None, reason="Node nao encontrado")


def _texto() -> str:
    return HTML.read_text(encoding="utf-8")


def _script() -> str:
    return re.search(r"<script>([\s\S]*?)</script>", _texto()).group(1)


def _tabela():
    bloco = re.search(r"/\*TABELA_INICIO\*/(.*?)/\*TABELA_FIM\*/", _texto(), re.S).group(1)
    return [(int(i, 16), int(a), int(b), t)
            for i, a, b, t in re.findall(r'\[0x([0-9A-Fa-f]{4}),(\d+),(\d+),"(\w)"\]', bloco)]


def _avaliar(exprs):
    r = subprocess.run([NODE, str(HARNESS), str(HTML)], input=json.dumps(exprs), capture_output=True,
                       text=True, encoding="utf-8", timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def _ok(exprs):
    saida = _avaliar(exprs)
    for x in saida:
        assert "erro" not in x, x
    return [x["ok"] for x in saida]


# ---------------------------------------------------------------- 1. estatico

def test_pagina_autonoma_sem_rede_externa():
    t = _texto()
    assert not re.search(r"\bfetch\s*\(", t)
    assert "XMLHttpRequest" not in t
    assert not re.search(r"\bimport\s*[\(\{\w*]", _script())
    assert not re.search(r"<script[^>]*\bsrc=", t, re.I)
    assert not re.search(r"<link[^>]*\bhref=", t, re.I)
    assert not re.search(r"""(?:src|href)\s*=\s*["']?https?://""", t, re.I)
    assert not re.search(r"url\(\s*[\"']?https?:", t, re.I)
    assert "serviceWorker" not in t
    assert "sendBeacon" not in t
    assert "innerHTML" not in t
    assert "ws://" in t


def test_aviso_e_textos_fixos():
    t = _texto()
    assert "MODO EMERGÊNCIA: só um aparelho por vez controla a mesa. Feche o app original e o painel do PC." in t
    assert "Lendo a mesa" in t
    assert "Use o painel do PC para o resto" in t
    assert "192.168.1.1" in t and "8088" in t
    assert "toFixed(0) + \"%\"" not in t and "%\"" not in _script().replace("100%", "")  # tudo em dB


def test_tabela_so_ids_permitidos_e_gravaveis():
    tab = _tabela()
    assert len(tab) == 260
    ids = [i for i, *_ in tab]
    assert len(set(ids)) == len(ids)
    ids_48v = {p.BASE_48V + p.PASSO_CANAL * (c - 1) for c in range(1, 25)}
    for i, mn, mx, tipo in tab:
        info = p.PARAMETROS_PERMITIDOS[i]  # KeyError = ID fora da lista
        assert not info.somente_leitura, hex(i)
        assert i not in ids_48v and info.tipo != "48v"
        assert (mn, mx) == (info.min_val, info.max_val), hex(i)
        if tipo == "m":
            assert info.tipo == "mute" and (mn, mx) == (0, 1)
        elif tipo == "f":
            assert info.tipo == "fader" and mx == 1300
        elif tipo == "e":
            assert re.fullmatch(r"aux[1-8]", info.tipo) and mx == 1200
        else:
            pytest.fail(f"tipo desconhecido {tipo}")
    esperado = set()
    for c in range(1, 25):
        o = 62 * (c - 1)
        esperado |= {0x4C + o, 0x4A + o} | {0x4D + k + o for k in range(8)}
    for k in range(8):
        f = p.BASE_AUX_MASTER_FADER + p.PASSO_AUX_MASTER * k
        esperado |= {f, f + 2}
    esperado |= {p.ID_MASTER_FADER_L, p.ID_MASTER_FADER_R, p.ID_MASTER_MUTE_L, p.ID_MASTER_MUTE_R}
    assert set(ids) == esperado


def test_id_de_leitura_extra_existe():
    assert p.ID_LINK_MAIN == 0x0BF0 and p.ID_LINK_MAIN in p.PARAMETROS_PERMITIDOS
    assert "0x0BF0" in _script()


def test_nenhum_id_literal_fora_da_lista():
    s = re.sub(r"/\*TABELA_INICIO\*/.*?/\*TABELA_FIM\*/", "", _script(), flags=re.S)
    literais = {int(x, 16) for x in re.findall(r"0x([0-9A-Fa-f]{3,4})\b", s)}
    permitidos = set(p.PARAMETROS_PERMITIDOS) | {0x7FFF, 0x8000, 0xFFFF, 0xA001}
    assert not (literais - permitidos), [hex(x) for x in literais - permitidos]


def test_servida_sem_login():
    from fastapi.testclient import TestClient

    from painel.servidor.api import app

    with TestClient(app) as c:
        r = c.get("/emergencia.html")
    assert r.status_code == 200
    assert "MODO EMERGÊNCIA" in r.text
    baixo = r.text.lower()
    assert "token" not in baixo and "senha" not in baixo and "password" not in baixo


# ---------------------------------------------------------------- 2. protocolo em Node

@precisa_node
def test_crc16_igual_ao_python():
    amostras = [b"", b"\x80\x07\x06\x00\x00\x00\x00", bytes(range(40)), b"\x80\x07\x03\x05\xde\x03\x4b"]
    r = _ok([f"crc16(Uint8Array.from({list(a)}))" for a in amostras])
    assert r == [p.calcular_crc(a) for a in amostras]


@precisa_node
def test_quadro_escrita_identico_ao_python():
    casos = [(0x004C, 0), (0x004C, 1200), (0x05DE, 0x01F4), (0x004A, 0), (0x004A, 1), (0x09F4, 1300),
             (0x0A61, 871), (0x068C, 1183), (0x068E, 1), (0x0989, 0), (0x0987, 1300), (0x004D, 1200),
             (0x05E6, 733), (0x09F6, 0), (0x0A63, 1), (0x05DC, 1)]
    r = _ok([f"quadroEscrita({i}, {v})" for i, v in casos])
    for (i, v), x in zip(casos, r):
        assert x == p.quadro_set(i, v).hex(), (hex(i), v)
    assert p.quadro_set(0x05DE, 0x01F4).hex() == "800703" + "05de01f4" + "9ebf"  # exemplo do PROTOCOLO.md


@precisa_node
def test_quadro_leitura_e_batimento_identicos():
    lotes = [[0x004C], [0x004C, 0x0048, 0x004A, 0x05DE], list(range(0x4C, 0x4C + 30)), [0x0BF0, 0x068C, 0x09F4]]
    r = _ok([f"quadroLeitura({ids})" for ids in lotes] + ["quadroBatimento()"])
    for ids, x in zip(lotes, r):
        assert x == p.quadro_leitura(ids).hex()
    assert r[-1] == p.quadro_batimento().hex() == "800706000000007f13"
    assert p.quadro_leitura([0x004C, 0x0048, 0x004A, 0x05DE]).hex() == "800b06004c0048004a05de773a"  # PROTOCOLO.md


@precisa_node
def test_leitura_de_respostas_e_crc_ruim():
    resp = p.quadro_resposta_leitura([(0x004C, 0), (0x004A, 1), (0x05DE, 500)])
    mud = p.quadro_mudanca([(0x0057, 1200), (0x0058, 0)])
    eco = p.quadro_set(0x05DE, 500)
    ruim = bytearray(eco)
    ruim[-1] ^= 1
    colados = resp + mud
    lst = lambda b: list(bytes(b))  # noqa: E731
    r = _ok([f"JSON.stringify(lerQuadros(Uint8Array.from({lst(x)})))"
             for x in (resp, mud, eco, ruim, colados, p.quadro_resposta_batimento())])
    loads = [json.loads(x) for x in r]
    assert loads[0] == [{"tipo": 6, "pares": [[0x4C, 0], [0x4A, 1], [0x5DE, 500]]}]
    assert loads[1] == [{"tipo": 0x25, "pares": [[0x57, 1200], [0x58, 0]]}]
    assert loads[2] == [{"tipo": 3, "pares": [[0x5DE, 500]]}]
    assert loads[3] == []
    assert len(loads[4]) == 2
    assert loads[5][0]["pares"] == [[0, 0], [0, 0]]


@precisa_node
def test_validacao_de_escrita_igual_ao_protocolo():
    casos = [(0x004C, 0, 0), (0x004C, 1300, 0), (0x004C, 1301, 0), (0x004A, 2, 0), (0x004A, 0, 0),
             (0x0041, 1, 0),                      # 48 V: fora da lista
             (0x0048, 10, 0),                     # ganho: fora da lista
             (0x0BF0, 16, 0),                     # LINK: somente leitura, fora
             (0x004D, 1200, 0), (0x004D, 1201, 0),
             (0x004D, 0x8000 + 1200, 0x8000),     # PRE preservado
             (0x004D, 0x8000 + 1200, 0),          # PRE ligado do nada: recusa
             (0x0A03, 1, 0), (0x09F4, 1300, 0), (0x068C, 1300, 0)]
    r = _ok([f"(function(){{ try {{ return validarEscrita({i}, {v}, {a}); }} catch (e) {{ return false; }} }})()"
             for i, v, a in casos])
    for (i, v, a), x in zip(casos, r):
        info = p.obter_parametro(i)
        envio = bool(info) and info.tipo.startswith("aux") and info.canal != "master"
        try:
            p.validar_parametro(i, v & 0x7FFF if envio else v)
            esperado = i in {x[0] for x in _tabela()} and not ((v & 0x8000) and not (a & 0x8000))
        except ValueError:
            esperado = False
        assert x == esperado, (hex(i), v, a)


@precisa_node
def test_ids_por_formula_batem_com_obter_id():
    r = _ok(["[...Array(24)].map((_, i) => idFader(i + 1))", "[...Array(24)].map((_, i) => idMute(i + 1))",
             "[...Array(8)].map((_, k) => idAuxFader(k + 1))", "[...Array(8)].map((_, k) => idAuxMute(k + 1))",
             "idEnvioAux(24, 8)", "idEnvioAux(1, 1)", "idEnvioAux(2, 3)",
             "idsLeituraInicial().every((i) => REGRAS.has(i) || i === ID_LINK_MAIN)",
             "idsLeituraInicial().length", "idsObrigatorios().length"])
    assert r[0] == [p.obter_id(c, "fader") for c in range(1, 25)]
    assert r[1] == [p.obter_id(c, "mute") for c in range(1, 25)]
    assert r[2] == [p.BASE_AUX_MASTER_FADER + p.PASSO_AUX_MASTER * k for k in range(8)]
    assert r[3] == [x + 2 for x in r[2]]
    assert r[4] == 0x05E6 and r[5] == 0x004D and r[6] == 0x008D  # PROTOCOLO.md (AUX3 do CH2)
    assert r[7] is True and r[8] == 48 + 16 + 5 and r[9] == 48


@precisa_node
def test_escala_db_e_posicao():
    r = _ok([
        "fmtDb(1200)", "fmtDb(0)", "fmtDb(1300)", "fmtDb(500)", "fmtDb(783)", "fmtDb(1017)",
        "posParaValor(0)", "posParaValor(1)", "posParaValor(801)", "posParaValor(701)",
        "valorParaPos(0)", "valorParaPos(500)", "valorParaPos(1300)", "valorParaPos(1200)",
        "passoValor(0, 10, 1300)", "passoValor(505, -10, 1300)", "passoValor(1295, 10, 1300)",
        "passoValor(1200, -10, 1300)",
    ])
    assert r[:6] == ["0,0 dB", "−∞ dB", "+10,0 dB", "−70,0 dB", "−41,7 dB", "−18,3 dB"]
    assert r[6:10] == [0, 500, 1300, 1200]
    assert r[10:14] == [0, 1, 801, 701]
    assert r[14:] == [500, 0, 1300, 1190]
    assert p.fader_para_db(783) is not None


@precisa_node
def test_limite_20_msgs_por_segundo_e_ultimo_valor():
    cod = """(function () {
      let t = 0, timers = [], enviados = [];
      const e = criarEscritor((id, v) => enviados.push([t, id, v]), () => t,
        (f, ms) => { timers.push({ f, quando: t + ms }); return timers.length - 1; },
        (h) => { timers[h] = null; }, 50);
      for (t = 0; t <= 1000; t += 5) {
        for (let i = 0; i < timers.length; i++) {
          const x = timers[i];
          if (x && x.quando <= t) { timers[i] = null; x.f(); }
        }
        e.definir(0x4C, t);
        e.definir(0x4A, t % 2);
      }
      t = 2000;
      for (let i = 0; i < timers.length; i++) { const x = timers[i]; if (x) { timers[i] = null; x.f(); } }
      return enviados;
    })()"""
    env = _ok([cod])[0]
    por_id = {}
    for t, i, v in env:
        por_id.setdefault(i, []).append((t, v))
    for i, lst in por_id.items():
        tempos = [t for t, _ in lst]
        assert all(b - a >= 50 for a, b in zip(tempos, tempos[1:])), i
        assert len([t for t in tempos if t <= 1000]) <= 21
    assert por_id[0x4C][-1][1] == 1000  # o ULTIMO valor sempre chega
    assert por_id[0x4A][-1][1] == 0


@precisa_node
def test_interpretar_endereco():
    r = _ok([
        "JSON.stringify(interpretarEndereco('192.168.1.1'))", "JSON.stringify(interpretarEndereco(' 127.0.0.1:18088 '))",
        "JSON.stringify(interpretarEndereco('ws://10.0.0.5:8088/'))", "interpretarEndereco('a b')",
        "interpretarEndereco('1.2.3.4:99999')", "interpretarEndereco('<script>')", "interpretarEndereco('')",
    ])
    assert json.loads(r[0]) == {"host": "192.168.1.1", "porta": 8088}
    assert json.loads(r[1]) == {"host": "127.0.0.1", "porta": 18088}
    assert json.loads(r[2]) == {"host": "10.0.0.5", "porta": 8088}
    assert r[3] is None and r[4] is None and r[5] is None and r[6] is None
