"""Descoberta da mesa: lista de endereços, sondas e a rota. Tudo contra servidores locais de teste."""
import asyncio
import socket
import socketserver
import threading

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor import descoberta as d
from painel.servidor.api import app, gerenciador_auth

SENHA = "senha-de-teste-123"


# ---------------------------------------------------------------------------- servidores de teste

class _Http(socketserver.BaseRequestHandler):
    titulo = b"AXIOS24S"

    def handle(self):
        self.request.recv(2048)
        corpo = b"<!DOCTYPE html><html><head><title>" + self.titulo + b"</title></head><body></body></html>"
        self.request.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\n" + corpo)


class _HttpOutro(_Http):
    titulo = b"Roteador da casa"


class _HttpAx32(_Http):
    titulo = b"AXIOS32"  # a interface nova da Duonn (2027)


@pytest.fixture
def servidores():
    """Abre portas locais e fecha tudo no fim. Devolve funções para criar cada tipo."""
    abertos = []

    def porta_tcp():
        s = socket.create_server(("127.0.0.1", 0))
        s.listen(16)
        abertos.append(s)
        return s.getsockname()[1]

    def http(handler=_Http):
        srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
        srv.daemon_threads = True
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        abertos.append(srv)
        return srv.server_address[1]

    def porta_livre():
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        p = s.getsockname()[1]
        s.close()
        return p

    yield porta_tcp, http, porta_livre
    for s in abertos:
        if isinstance(s, socketserver.BaseServer):
            s.shutdown()
            s.server_close()
        else:
            s.close()


# ---------------------------------------------------------------------------- lista de endereços

class TestLista:
    def test_faixas_privadas_e_wifi_da_mesa_podem(self):
        for ip in ("192.168.0.105", "10.1.2.3", "172.16.0.9", "172.31.255.1", "172.14.45.77"):
            assert d.rede_pode_ser_varrida(ip), ip

    def test_faixas_publicas_e_vpn_nunca(self):
        for ip in ("26.27.170.0", "8.8.8.8", "172.15.0.1", "172.32.0.1", "127.0.0.1", "169.254.1.1", "nao-e-ip", ""):
            assert not d.rede_pode_ser_varrida(ip), ip

    def test_conhecidos_primeiro_depois_a_faixa_da_placa_sem_o_proprio_ip(self):
        lista = d.montar_lista(["192.168.0.105"], ["192.168.1.1", "172.14.45.1"])
        assert lista[:2] == ["192.168.1.1", "172.14.45.1"]
        assert "192.168.0.105" not in lista
        assert "192.168.0.1" in lista and "192.168.0.254" in lista
        assert "192.168.0.0" not in lista and "192.168.0.255" not in lista
        assert len(lista) == 2 + 253

    def test_sem_repetir_e_ignora_lixo(self):
        lista = d.montar_lista(["192.168.1.50", "abc"], ["192.168.1.1", "192.168.1.1", "xyz"])
        assert lista.count("192.168.1.1") == 1
        assert "xyz" not in lista

    def test_placa_publica_nao_entra_na_lista(self):
        lista = d.montar_lista(["26.27.170.0", "192.168.0.105"], [])
        assert not any(ip.startswith("26.27.170.") for ip in lista)
        assert d.redes_varridas(["26.27.170.0", "192.168.0.105", "192.168.0.7"]) == ["192.168.0.0/24"]

    def test_trava_de_quantidade(self):
        lista = d.montar_lista([f"10.{i}.0.5" for i in range(10)], [])
        assert len(lista) <= d.MAX_ENDERECOS
        assert len(d.redes_varridas([f"10.{i}.0.5" for i in range(10)])) <= d.MAX_PLACAS


# ---------------------------------------------------------------------------- sondas

class TestSondas:
    def test_porta_aberta_e_fechada(self, servidores):
        porta_tcp, _, porta_livre = servidores
        aberta = porta_tcp()
        assert asyncio.run(d.porta_aberta("127.0.0.1", aberta)) is not None
        assert asyncio.run(d.porta_aberta("127.0.0.1", porta_livre())) is None

    def test_pagina_da_mesa_so_com_o_titulo_certo(self, servidores):
        _, http, porta_livre = servidores
        assert asyncio.run(d.pagina_e_da_mesa("127.0.0.1", http())) is True
        assert asyncio.run(d.pagina_e_da_mesa("127.0.0.1", http(_HttpOutro))) is False
        assert asyncio.run(d.pagina_e_da_mesa("127.0.0.1", porta_livre())) is False

    def test_modelo_lido_no_titulo(self, servidores):
        _, http, porta_livre = servidores
        assert asyncio.run(d.modelo_da_pagina("127.0.0.1", http())) == "AXIOS24S"
        assert asyncio.run(d.modelo_da_pagina("127.0.0.1", http(_HttpAx32))) == "AXIOS32"
        assert asyncio.run(d.modelo_da_pagina("127.0.0.1", http(_HttpOutro))) is None
        assert asyncio.run(d.modelo_da_pagina("127.0.0.1", porta_livre())) is None
        # Outro modelo também é uma mesa AXIOS
        assert asyncio.run(d.pagina_e_da_mesa("127.0.0.1", http(_HttpAx32))) is True

    def test_modelo_no_titulo(self):
        assert d.modelo_no_titulo(b"<html><head><title>AXIOS24S</title>") == "AXIOS24S"
        assert d.modelo_no_titulo(b"<TITLE> axios32 </TITLE>") == "AXIOS32"
        assert d.modelo_no_titulo(b"<title>Axios 16</title>") == "AXIOS 16"
        assert d.modelo_no_titulo(b"<title>Roteador</title>") is None
        assert d.modelo_no_titulo(b"<title>AXIOS</title> mas") == "AXIOS"
        assert d.modelo_no_titulo(b"<title>axiosxxxxxxxxxxxxxxxxxxxxxxxx</title>") is None  # título comprido demais não é a mesa
        assert d.modelo_no_titulo(b"") is None

    def test_pagina_sem_resposta_nao_trava(self, servidores):
        porta_tcp, _, _ = servidores
        muda = porta_tcp()  # aceita a conexão mas nunca responde
        assert asyncio.run(d.pagina_e_da_mesa("127.0.0.1", muda, tempo=0.3)) is False


# ---------------------------------------------------------------------------- busca

class TestBusca:
    def _buscar(self, **kw):
        base = dict(ips_das_placas=[], conhecidos=("127.0.0.1",), tempo_total=10.0)
        base.update(kw)
        return asyncio.run(d.procurar(**base))

    def test_acha_a_mesa_confirmada(self, servidores):
        porta_tcp, http, _ = servidores
        achados = self._buscar(porta=porta_tcp(), porta_http=http())
        assert [(a.ip, a.confirmada, a.conectada) for a in achados] == [("127.0.0.1", True, False)]
        assert achados[0].tempo_ms is not None
        assert achados[0].modelo == "AXIOS24S"

    def test_acha_mesa_de_outro_modelo_e_diz_qual(self, servidores):
        porta_tcp, http, _ = servidores
        achados = self._buscar(porta=porta_tcp(), porta_http=http(_HttpAx32))
        assert [(a.ip, a.confirmada, a.modelo) for a in achados] == [("127.0.0.1", True, "AXIOS32")]

    def test_porta_aberta_mas_pagina_diferente_nao_e_confirmada(self, servidores):
        porta_tcp, http, _ = servidores
        achados = self._buscar(porta=porta_tcp(), porta_http=http(_HttpOutro))
        assert [(a.ip, a.confirmada, a.modelo) for a in achados] == [("127.0.0.1", False, None)]

    def test_nada_na_porta_nao_acha_nada(self, servidores):
        _, _, porta_livre = servidores
        assert self._buscar(porta=porta_livre(), porta_http=porta_livre()) == []

    def test_a_mesa_em_uso_nao_e_tocada(self):
        """Nenhuma sonda roda no aparelho que o painel já está usando."""
        chamadas = []

        async def sonda_porta(ip, porta):
            chamadas.append(("porta", ip))
            return 1.0

        async def sonda_pagina(ip, porta_http):
            chamadas.append(("pagina", ip))
            return True

        achados = asyncio.run(
            d.procurar([], porta=8088, ip_conectado="192.168.1.1", ip_configurado="192.168.1.1",
                       conhecidos=("192.168.1.1", "172.14.45.1"), sonda_porta=sonda_porta, sonda_pagina=sonda_pagina)
        )
        assert ("porta", "192.168.1.1") not in chamadas and ("pagina", "192.168.1.1") not in chamadas
        em_uso = next(a for a in achados if a.ip == "192.168.1.1")
        assert em_uso.conectada and em_uso.confirmada and em_uso.configurada

    def test_ordem_confirmadas_primeiro(self):
        async def sonda_porta(ip, porta):
            return 2.0

        async def sonda_pagina(ip, porta_http):
            return ip == "192.168.1.1"

        achados = asyncio.run(d.procurar([], conhecidos=("172.14.45.1", "10.0.0.5", "192.168.1.1"), sonda_porta=sonda_porta, sonda_pagina=sonda_pagina))
        assert [a.ip for a in achados] == ["192.168.1.1", "10.0.0.5", "172.14.45.1"]
        assert [a.rotulo for a in achados] == ["cabo de rede", "rede local", "Wi-Fi da própria mesa"]

    def test_estourou_o_tempo_devolve_o_que_achou(self):
        async def sonda_porta(ip, porta):
            if ip == "10.0.0.1":
                return 1.0
            await asyncio.sleep(30)  # demorado demais

        async def sonda_pagina(ip, porta_http):
            return True

        achados = asyncio.run(d.procurar([], conhecidos=("10.0.0.1", "10.0.0.2"), sonda_porta=sonda_porta, sonda_pagina=sonda_pagina, tempo_total=0.5))
        assert [a.ip for a in achados] == ["10.0.0.1"]


# ---------------------------------------------------------------------------- rota

@pytest.fixture
def ctx(tmp_path, monkeypatch, servidores):
    monkeypatch.setattr(gerenciador_auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(gerenciador_auth, "usuarios", {})
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", SENHA)
    gerenciador_auth.limpar_tentativas()
    monkeypatch.setattr(d, "ips_locais", lambda: [])
    monkeypatch.setattr(d, "ENDERECOS_CONHECIDOS", ("127.0.0.1",))
    with TestClient(app) as c:
        def entrar(u):
            return {"Authorization": f"Bearer {c.post('/api/login', json={'usuario': u, 'senha': SENHA}).json()['token']}"}

        h = {"admin": entrar("admin")}
        assert c.post("/api/usuarios", headers=h["admin"], json={"id": "oper", "nome": "oper", "papel": "operador", "senha": SENHA}).status_code == 200
        h["oper"] = entrar("oper")
        yield c, h, servidores
    gerenciador_auth.limpar_tentativas()


class TestRota:
    def test_so_administrador(self, ctx):
        c, h, _ = ctx
        assert c.post("/api/mesa/procurar", headers=h["oper"]).status_code == 403
        c.cookies.clear()
        assert c.post("/api/mesa/procurar").status_code == 401

    def test_acha_a_mesa_e_nao_troca_nada(self, ctx, monkeypatch):
        c, h, (porta_tcp, http, _) = ctx
        mesa = api_mod.mesa_cliente
        monkeypatch.setattr(mesa, "porta", porta_tcp())
        monkeypatch.setattr(mesa, "conectado", False)
        monkeypatch.setattr(d, "PORTA_HTTP", http())
        ip_antes, porta_antes = mesa.ip, mesa.porta
        cfg_antes = api_mod.carregar_config()
        # a busca usa a porta de confirmação padrão do módulo: aponta para o servidor de teste
        original = d.procurar

        async def procurar(*a, **k):
            k.setdefault("porta_http", d.PORTA_HTTP)
            return await original(*a, **k)

        monkeypatch.setattr(d, "procurar", procurar)
        r = c.post("/api/mesa/procurar", headers=h["admin"])
        assert r.status_code == 200, r.text
        dados = r.json()
        assert dados["porta"] == porta_antes
        assert [(a["ip"], a["confirmada"]) for a in dados["achados"]] == [("127.0.0.1", True)]
        assert set(dados) == {"achados", "redes", "porta", "tempo_s"}
        # só procurou: o endereço da mesa e o config.json continuam como estavam
        assert (mesa.ip, mesa.porta) == (ip_antes, porta_antes)
        assert api_mod.carregar_config() == cfg_antes

    def test_mesa_em_uso_aparece_como_conectada_sem_ser_tocada(self, ctx, monkeypatch):
        c, h, (_, _, porta_livre) = ctx
        mesa = api_mod.mesa_cliente
        monkeypatch.setattr(mesa, "ip", "127.0.0.1")
        monkeypatch.setattr(mesa, "porta", porta_livre())  # nada escuta: provaria que não houve sonda
        monkeypatch.setattr(mesa, "conectado", True)
        r = c.post("/api/mesa/procurar", headers=h["admin"]).json()
        assert [(a["ip"], a["conectada"], a["confirmada"]) for a in r["achados"]] == [("127.0.0.1", True, True)]

    def test_uma_busca_por_vez(self, ctx):
        c, h, _ = ctx
        import asyncio as aio

        async def segura():
            await api_mod._trava_busca_mesa.acquire()

        loop = aio.new_event_loop()
        loop.run_until_complete(segura())
        try:
            r = c.post("/api/mesa/procurar", headers=h["admin"])
            assert r.status_code == 409
        finally:
            api_mod._trava_busca_mesa.release()
            loop.close()
