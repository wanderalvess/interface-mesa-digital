"""Front (app.js) puro via Node: dB de fader/envio/EQ, visibilidade por perfil; sem % em niveis;
e servidor: musico nao escreve em canal/preamp/48V, envio AUX preserva o bit PRE."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.auth import PERMISSOES_PADRAO
from painel.servidor.protocolo import obter_id

RAIZ = Path(__file__).resolve().parents[1]
APP_JS = RAIZ / "web" / "app.js"
INDEX_HTML = RAIZ / "web" / "index.html"
HARNESS = Path(__file__).with_name("front_harness.js")

NODE = shutil.which("node")
precisa_node = pytest.mark.skipif(NODE is None, reason="node nao instalado")

MENOS = "−"
MENOS_INF = MENOS + "∞"


def js(fn_args):
    """fn_args: lista de (nome, [args]). Retorna lista de resultados."""
    casos = [{"fn": f, "args": a} for f, a in fn_args]
    r = subprocess.run([NODE, str(HARNESS), str(APP_JS)], input=json.dumps(casos),
                       capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def norm(s):
    return s.replace(MENOS, "-")


@precisa_node
class TestDbTexto:
    def test_fader(self):
        casos = [(0, MENOS_INF), (-5, MENOS_INF), (1, "< -70 dB"), (499, "< -70 dB"),
                 (500, "-70,0 dB"), (1200, "0,0 dB"), (1300, "+10,0 dB"),
                 (1500, "+10,0 dB"), (1250, "+5,0 dB")]
        res = js([("faderParaDbTexto", [v]) for v, _ in casos])
        for (v, esperado), obtido in zip(casos, res):
            assert norm(obtido) == norm(esperado), (v, obtido)

    def test_fader_entradas_estranhas(self):
        res = js([("faderParaDbTexto", [None]), ("faderParaDbTexto", ["abc"])])
        assert res == [MENOS_INF, MENOS_INF]

    def test_envio(self):
        casos = [(0, MENOS_INF), (1, "< -70 dB"), (499, "< -70 dB"),
                 (500, "-70,0 dB"), (1200, "0,0 dB"), (1156, "-4,4 dB")]
        res = js([("envioParaDbTexto", [v]) for v, _ in casos])
        for (v, esperado), obtido in zip(casos, res):
            assert norm(obtido) == norm(esperado), (v, obtido)

    def test_envio_mascara_bit_pre(self):
        # bit 15 (PRE) nao pode alterar o texto do nivel
        pares = [(1200, 0x8000 | 1200), (1156, 0x8000 | 1156), (0, 0x8000), (300, 0x8000 | 300)]
        res = js([("envioParaDbTexto", [v]) for p in pares for v in p])
        for i in range(len(pares)):
            assert res[2 * i] == res[2 * i + 1], pares[i]
        assert res[5] == MENOS_INF  # 0x8000 puro = nivel 0

    def test_envio_acima_do_maximo_satura(self):
        assert js([("envioParaDbTexto", [5000])])[0] == "0,0 dB"

    def test_eq_ganho(self):
        casos = [(500, "0,0 dB"), (600, "+10,0 dB"), (400, "-10,0 dB"), (505, "+0,5 dB")]
        res = js([("eqGanhoParaDbTexto", [v]) for v, _ in casos])
        for (v, esperado), obtido in zip(casos, res):
            assert norm(obtido) == esperado, (v, obtido)


@precisa_node
class TestVisibilidadePerfil:
    VIEWS = ["mixer", "retornos", "eq_saida", "grupos", "cenas", "media", "ajuda"]

    def mapa(self, perfil):
        p = PERMISSOES_PADRAO[perfil]
        res = js([("perfilPodeVer", [v, p, p.get("admin") is True]) for v in self.VIEWS])
        return dict(zip(self.VIEWS, res))

    def test_admin_ve_tudo(self):
        assert all(self.mapa("admin").values())

    def test_operador_ve_tudo(self):
        assert all(self.mapa("operador").values())

    def test_basico_so_volume_e_mute(self):
        """Voluntario: so o Mixer (fader e mute); nada de Retornos, EQ, DIGI/FX, Grupos, Cenas nem Midia."""
        m = self.mapa("basico")
        assert m["mixer"]
        for v in ["retornos", "eq_saida", "grupos", "cenas", "media"]:
            assert m[v] is False, v
        assert js([("perfilPodeVer", ["digifx", PERMISSOES_PADRAO["basico"], False])])[0] is False

    def test_musico_so_ve_retornos(self):
        m = self.mapa("musico")
        assert m["retornos"] is True
        for v in ["mixer", "eq_saida", "grupos", "cenas", "media"]:
            assert m[v] is False, v

    def test_leitura_ve_o_mixer_so_para_olhar(self):
        m = self.mapa("leitura")
        assert m["mixer"] is True
        for v in ["retornos", "eq_saida", "grupos", "cenas", "media"]:
            assert m[v] is False, v
        p = PERMISSOES_PADRAO["leitura"]
        assert js([("perfilSomenteLeitura", [p, False])])[0] is True
        assert js([("perfilPodeVer", ["canal", p, False])])[0] is False

    def test_somente_leitura_so_para_quem_nao_pode_nada(self):
        for papel in ("admin", "operador", "basico", "musico"):
            p = PERMISSOES_PADRAO[papel]
            assert js([("perfilSomenteLeitura", [p, p.get("admin") is True])])[0] is False, papel
        # perfil de leitura com um unico direito deixa de ser "somente leitura"
        p = dict(PERMISSOES_PADRAO["leitura"], cenas_carregar=True)
        assert js([("perfilSomenteLeitura", [p, False])])[0] is False

    def test_borda_admin_flag_ignora_perms(self):
        assert js([("perfilPodeVer", ["eq_saida", {}, True])])[0] is True

    def test_borda_permissoes_vazias(self):
        res = js([("perfilPodeVer", [v, {}, False]) for v in ["retornos", "cenas", "ajuda"]])
        assert res == [False, False, True]

    def test_borda_retornos_lista_vazia_vs_curinga(self):
        res = js([("perfilPodeVer", ["retornos", {"retornos": []}, False]),
                  ("perfilPodeVer", ["retornos", {"retornos": "*"}, False]),
                  ("perfilPodeVer", ["retornos", {"retornos": [3]}, False])])
        assert res == [False, True, True]

    def test_borda_eq_saida_exige_master_e_equalizador(self):
        res = js([("perfilPodeVer", ["eq_saida", {"master": True, "equalizador": False}, False]),
                  ("perfilPodeVer", ["eq_saida", {"master": False, "equalizador": True}, False]),
                  ("perfilPodeVer", ["eq_saida", {"master": True, "equalizador": True}, False])])
        assert res == [False, False, True]


class TestSemPorcentagemNosNiveis:
    """Nivel de fader/envio/retorno deve ser mostrado em dB, nunca em %."""

    PERMITIDO = re.compile(r"height|width|\btop\b|bottom|\bleft\b|\bright\b|--[\w-]+|\.style|setProperty|calc\(", re.I)
    NIVEL = re.compile(r"fader|envio|retorno|aux|send|nivel", re.I)
    PCT = re.compile(r"\}%|%</span>|%</|\+\s*[\"'`]%[\"'`]")

    def _suspeitas(self, texto):
        achados = []
        for n, linha in enumerate(texto.splitlines(), 1):
            if self.NIVEL.search(linha) and self.PCT.search(linha) and not self.PERMITIDO.search(linha):
                achados.append((n, linha.strip()[:140]))
        return achados

    def test_app_js(self):
        achados = self._suspeitas(APP_JS.read_text(encoding="utf-8"))
        assert not achados, f"texto em % ligado a nivel em app.js: {achados}"

    def test_index_html(self):
        achados = self._suspeitas(INDEX_HTML.read_text(encoding="utf-8"))
        assert not achados, achados

    def test_texto_de_nivel_nao_usa_porcentagem(self):
        txt = APP_JS.read_text(encoding="utf-8")
        ruins = [(n, l.strip()[:140]) for n, l in enumerate(txt.splitlines(), 1)
                 if re.search(r"(textContent|innerText|innerHTML)\s*=", l)
                 and re.search(r"Porcentagem\(", l) and "%" in l
                 and not self.PERMITIDO.search(l)]
        assert not ruins, ruins


# --------------------------------------------------------------------------- servidor

@pytest.fixture
def ambiente(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield
    gerenciador_auth.limpar_tentativas()


@pytest.fixture
def clientes(ambiente):
    with TestClient(app) as c:
        adm = c.post("/api/login", json={"usuario": "admin", "senha": "senha-de-teste"}).json()["token"]
        h_adm = {"Authorization": f"Bearer {adm}"}
        r = c.post("/api/usuarios", headers=h_adm,
                   json={"id": "musico1", "nome": "Musico", "papel": "musico", "senha": "musico12345"})
        assert r.status_code == 200, r.text
        tok = c.post("/api/login", json={"usuario": "musico1", "senha": "musico12345"}).json()["token"]
        yield c, h_adm, {"Authorization": f"Bearer {tok}"}


class TestMusicoServidor:
    def test_musico_nao_escreve_fader_de_canal(self, clientes):
        c, _, h = clientes
        for canal in (1, 2, 24):
            r = c.post("/api/definir", json={"id": obter_id(canal, "fader"), "valor": 1000}, headers=h)
            assert r.status_code == 403, (canal, r.text)

    def test_musico_nao_escreve_preamp_nem_48v_via_definir(self, clientes):
        c, _, h = clientes
        for tipo, valor in (("48v", 1), ("ganho", 10), ("fase", 1)):
            r = c.post("/api/definir", json={"id": obter_id(1, tipo), "valor": valor}, headers=h)
            assert r.status_code == 403, (tipo, r.text)

    def test_musico_nao_liga_48v_via_rest(self, clientes):
        c, _, h = clientes
        r = c.post("/api/canal/48v", json={"canal": 1, "ligar": True, "confirmacao": True}, headers=h)
        assert r.status_code == 403, f"BUG: 48V REST sem checagem de permissao ({r.status_code})"

    def test_musico_nao_liga_48v_via_websocket(self, clientes):
        c, _, h = clientes
        tok = h["Authorization"].split()[1]
        antes = api_mod.mesa_cliente.estado.get(obter_id(1, "48v"))
        with c.websocket_connect(f"/ws?token={tok}") as ws:
            ws.receive_json()
            ws.send_json({"tipo": "48v", "canal": 1, "ligar": True, "confirmacao": True})
            msg = ws.receive_json()
            assert "permiss" in json.dumps(msg, ensure_ascii=False).lower(), msg
        assert api_mod.mesa_cliente.estado.get(obter_id(1, "48v")) == antes

    def test_musico_escreve_apenas_no_proprio_aux(self, clientes):
        c, _, h = clientes
        ok = c.post("/api/definir", json={"id": obter_id(1, "aux1"), "valor": 800}, headers=h)
        assert ok.status_code == 200, ok.text
        negado = c.post("/api/definir", json={"id": obter_id(1, "aux2"), "valor": 800}, headers=h)
        assert negado.status_code == 403

    def test_token_invalido_rejeitado(self, clientes):
        c, _, _ = clientes
        r = c.post("/api/definir", json={"id": obter_id(1, "fader"), "valor": 1000},
                   headers={"Authorization": "Bearer invalido"})
        assert r.status_code in (401, 403)


class TestPreEmEnvioAux:
    def test_envio_preserva_bit_pre(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 1100}, headers=h_adm)
        assert r.status_code == 200, r.text
        assert mesa.estado[pid] == (0x8000 | 1100)

    def test_envio_pos_continua_pos(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 600
        r = c.post("/api/definir", json={"id": pid, "valor": 900}, headers=h_adm)
        assert r.status_code == 200
        assert mesa.estado[pid] == 900

    def test_envio_acima_do_maximo_rejeitado_e_estado_intacto(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 1201}, headers=h_adm)
        assert r.status_code == 400
        assert mesa.estado[pid] == 0x8000 | 600

    def test_envio_zero_com_pre_mantem_pre(self, clientes):
        c, h_adm, _ = clientes
        pid = obter_id(1, "aux1")
        mesa = api_mod.mesa_cliente
        mesa.estado[pid] = 0x8000 | 600
        r = c.post("/api/definir", json={"id": pid, "valor": 0}, headers=h_adm)
        assert r.status_code == 200
        assert mesa.estado[pid] == 0x8000
