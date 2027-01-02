"""Testes unitários e de integração da API FastAPI e WebSockets para os navegadores.

Valida a Etapa 4 do plano de desenvolvimento:
- Servimento dos arquivos estáticos da interface web (HTML, CSS, JS puro)
- Endpoints REST (/api/estado, /api/canais, /api/canal/nome, /api/definir, /api/silenciar-tudo)
- Persistência e renomeação de canais em canais.json
- Conexão e recebimento de estado inicial via WebSocket (/ws)
- Critério de aceite da Etapa 4: abrir dois clientes WebSocket e verificar que
  alterar um controle em um reflete no outro em tempo real (< 300 ms)
- Rejeição estrita de IDs desconhecidos e valores fora de faixa na API
"""

import time
import pytest
from fastapi.testclient import TestClient

from painel.servidor.api import app
from painel.servidor.protocolo import obter_id


@pytest.fixture
def client():
    with TestClient(app) as c:
        resp = c.post("/api/login", json={"pin": "123456"})
        assert resp.status_code == 200
        yield c


class TestEndpointsRest:
    """Testes dos endpoints HTTP da API."""

    def test_obter_estado(self, client):
        resp = client.get("/api/estado")
        assert resp.status_code == 200
        dados = resp.json()
        assert "conectado" in dados
        assert "estado" in dados
        assert "nomes" in dados
        assert len(dados["nomes"]) == 24

    def test_obter_canais_e_renomear(self, client):
        # 1. Busca nomes atuais
        resp = client.get("/api/canais")
        assert resp.status_code == 200
        nomes = resp.json()
        assert "1" in nomes

        # 2. Renomeia Canal 1
        resp_post = client.post("/api/canal/nome", json={"canal": 1, "nome": "Voz Pastor"})
        assert resp_post.status_code == 200
        res = resp_post.json()
        assert res["sucesso"] is True
        assert res["nome"] == "Voz Pastor"

        # 3. Confirma alteração persistida
        resp_novo = client.get("/api/canais")
        assert resp_novo.json()["1"] == "Voz Pastor"

    def test_renomear_aux_guarda_e_vazio_volta_ao_padrao(self, client):
        r = client.post("/api/aux/nome", json={"aux": 2, "nome": "  Bateria  "})
        assert r.status_code == 200
        assert r.json() == {"sucesso": True, "aux": 2, "nome": "Bateria"}
        assert client.get("/api/canais").json()["aux2"] == "Bateria"
        # vazio apaga o nome e o canal 2 não é afetado
        assert client.post("/api/aux/nome", json={"aux": 2, "nome": "   "}).status_code == 200
        nomes = client.get("/api/canais").json()
        assert "aux2" not in nomes and "2" in nomes

    def test_renomear_dca_e_grupo_de_mute(self, client):
        r = client.post("/api/grupo/nome", json={"tipo": "dca", "grupo": 1, "nome": "  Vozes  "})
        assert r.json() == {"sucesso": True, "grupo_tipo": "dca", "grupo": 1, "nome": "Vozes"}
        assert client.post("/api/grupo/nome", json={"tipo": "mute", "grupo": 4, "nome": "Banda"}).status_code == 200
        nomes = client.get("/api/canais").json()
        assert nomes["dca1"] == "Vozes" and nomes["mute4"] == "Banda"
        assert client.post("/api/grupo/nome", json={"tipo": "dca", "grupo": 1, "nome": ""}).status_code == 200
        assert "dca1" not in client.get("/api/canais").json()
        assert client.post("/api/grupo/nome", json={"tipo": "dca", "grupo": 5, "nome": "x"}).status_code == 400
        assert client.post("/api/grupo/nome", json={"tipo": "aux", "grupo": 1, "nome": "x"}).status_code == 422

    def test_renomear_master_e_lados(self, client):
        r = client.post("/api/master/nome", json={"master": "  Nave  ", "master_r": "Transmissão"})
        assert r.json() == {"sucesso": True, "nomes": {"master": "Nave", "master_l": "", "master_r": "Transmissão"}}
        nomes = client.get("/api/canais").json()
        assert nomes["master"] == "Nave" and nomes["master_r"] == "Transmissão" and "master_l" not in nomes
        # até 30 letras; vazio apaga e volta ao padrão
        assert client.post("/api/master/nome", json={"master_l": "x" * 50}).json()["nomes"]["master_l"] == "x" * 30
        assert client.post("/api/master/nome", json={}).status_code == 200
        assert not [k for k in client.get("/api/canais").json() if k.startswith("master")]

    def test_renomear_aux_invalido(self, client):
        assert client.post("/api/aux/nome", json={"aux": 0, "nome": "x"}).status_code == 400
        assert client.post("/api/aux/nome", json={"aux": 9, "nome": "x"}).status_code == 400

    def test_renomear_canal_invalido(self, client):
        resp = client.post("/api/canal/nome", json={"canal": 99, "nome": "Invalido"})
        assert resp.status_code == 400

    def test_definir_parametro_valido(self, client):
        id_fader_24 = obter_id(24, "fader")  # 0x05de
        resp = client.post("/api/definir", json={"id": id_fader_24, "valor": 550})
        assert resp.status_code == 200
        assert resp.json()["sucesso"] is True

    def test_definir_parametro_id_invalido_rejeitado(self, client):
        # ID desconhecido fora da lista permitida
        resp = client.post("/api/definir", json={"id": 0x9999, "valor": 100})
        assert resp.status_code == 400
        assert "não está na lista permitida" in resp.json()["detail"]

    def test_definir_parametro_valor_fora_de_faixa(self, client):
        id_fader = obter_id(1, "fader")
        resp = client.post("/api/definir", json={"id": id_fader, "valor": 1500})
        assert resp.status_code == 400
        assert "fora da faixa permitida" in resp.json()["detail"]

    def test_silenciar_e_desmutar_tudo_rest(self, client):
        resp_silenciar = client.post("/api/silenciar-tudo")
        assert resp_silenciar.status_code == 200
        assert resp_silenciar.json()["sucesso"] is True

        resp_desmutar = client.post("/api/desmutar-tudo")
        assert resp_desmutar.status_code == 200
        assert resp_desmutar.json()["sucesso"] is True

    def test_info_endpoint_publico(self, client):
        """Valida que /api/info é público e devolve diagnóstico para a Ajuda."""
        from starlette.testclient import TestClient
        from painel.servidor.versao import VERSAO
        with TestClient(app) as unauth_client:
            resp = unauth_client.get("/api/info")
            assert resp.status_code == 200
            dados = resp.json()
            assert dados["versao_painel"] == VERSAO
            assert "conectado" in dados
            assert "ip_mesa" not in dados  # só aparece com sessão (revisão do Claude)
            assert "porta_mesa" not in dados
            assert "estado_lido" in dados
            assert "atraso_leitura_ms" in dados

    def test_mesa_conectar_apenas_testar(self, client):
        """Valida endpoint /api/mesa/conectar com apenas_testar=True."""
        resp = client.post(
            "/api/mesa/conectar",
            json={"ip": "127.0.0.1", "porta": 8088, "apenas_testar": True},
        )
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["sucesso"] is True
        assert "mesa_encontrada" in dados
        assert dados["ip"] == "127.0.0.1"

    def test_mesa_conectar_atualizar_config(self, client):
        """Valida que usar esta mesa persiste novo IP no config.json."""
        from painel.servidor.api import carregar_config
        resp = client.post(
            "/api/mesa/conectar",
            json={"ip": "192.168.0.55", "porta": 8088, "apenas_testar": False},
        )
        assert resp.status_code == 200
        cfg = carregar_config()
        assert cfg["mesa"]["ip"] == "192.168.0.55"

    def test_endpoint_48v(self, client, monkeypatch):
        """Testa endpoint seguro de 48V exigindo confirmação para ligar."""
        import asyncio
        real_sleep = asyncio.sleep
        monkeypatch.setattr(asyncio, "sleep", lambda s: real_sleep(0.01))

        # Ligar sem confirmação: 400
        r_negado = client.post("/api/canal/48v", json={"canal": 1, "ligar": True, "confirmacao": False})
        assert r_negado.status_code == 400

        # Ligar com confirmação: 200
        r_ligar = client.post("/api/canal/48v", json={"canal": 1, "ligar": True, "confirmacao": True})
        assert r_ligar.status_code == 200
        assert r_ligar.json()["sucesso"] is True

        # Desligar sem confirmação: 200
        r_desligar = client.post("/api/canal/48v", json={"canal": 1, "ligar": False, "confirmacao": False})
        assert r_desligar.status_code == 200
        assert r_desligar.json()["sucesso"] is True

    def test_endpoint_eq_master(self, client):
        """Testa consulta e zeramento dos ganhos do equalizador master."""
        r_get = client.get("/api/eq/master")
        assert r_get.status_code == 200
        dados = r_get.json()
        assert "bypass" in dados
        assert "bandas" in dados
        assert len(dados["bandas"]) == 7

        r_zerar = client.post("/api/eq/master/zerar-ganhos")
        assert r_zerar.status_code == 200
        assert r_zerar.json()["sucesso"] is True

    def test_recusa_escrita_somente_leitura_api(self, client):
        """IDs somente leitura (freq e Q das bandas do Master) são recusados na API; o atraso da saída agora é gravável."""
        from painel.servidor.protocolo import ID_MASTER_EQ_L_DELAY, obter_id
        assert client.post("/api/definir", json={"id": ID_MASTER_EQ_L_DELAY, "valor": 5}).status_code == 200
        assert client.post("/api/definir", json={"id": ID_MASTER_EQ_L_DELAY, "valor": 500}).status_code == 400

        r_hp = client.post("/api/definir", json={"id": obter_id("master", "eq_freq_1_l"), "valor": 80})
        assert r_hp.status_code == 400
        assert "somente leitura" in r_hp.json()["detail"]

    def test_endpoint_eq_canal(self, client):
        """Testa consulta e zeramento de ganhos do equalizador de canal."""
        # Consulta EQ do Canal 1
        r_get = client.get("/api/canal/1/eq")
        assert r_get.status_code == 200
        dados = r_get.json()
        assert dados["canal"] == 1
        assert "hp_hz" in dados
        assert len(dados["bandas"]) == 5
        for b in dados["bandas"]:
            assert "banda" in b
            assert "tipo" in b
            assert "freq_hz" in b
            assert "ganho_raw" in b
            assert "q_raw" in b

        # Zerar ganhos do EQ do Canal 1
        r_zerar = client.post("/api/canal/1/eq/zerar-ganhos")
        assert r_zerar.status_code == 200
        assert r_zerar.json()["sucesso"] is True

        # Canal inválido
        r_invalido = client.get("/api/canal/99/eq")
        assert r_invalido.status_code == 400

    def test_endpoint_dcas(self, client):
        """Testa endpoints REST dos grupos DCA (consulta, fader, alternar canal, limpar)."""
        # Consulta todos os DCAs
        r_get = client.get("/api/dcas")
        assert r_get.status_code == 200
        dcas = r_get.json()
        assert len(dcas) == 4
        assert dcas[0]["dca"] == 1
        assert "fader" in dcas[0]
        assert "canais" in dcas[0]

        # Ajuste de fader do DCA 1
        r_fader = client.post("/api/dca/1/fader", json={"valor": 950})
        assert r_fader.status_code == 200
        assert r_fader.json()["sucesso"] is True
        assert r_fader.json()["valor"] == 950

        # Fader fora de faixa
        r_fader_inv = client.post("/api/dca/1/fader", json={"valor": 2000})
        assert r_fader_inv.status_code == 400

        # Alternar canal 6 no DCA 1
        r_alt = client.post("/api/dca/1/alternar-canal", json={"canal": 6, "incluir": True})
        assert r_alt.status_code == 200
        assert r_alt.json()["sucesso"] is True
        assert r_alt.json()["pertence"] is True

        # Alternar canal 20 (máscara alta) no DCA 1
        r_alt20 = client.post("/api/dca/1/alternar-canal", json={"canal": 20, "incluir": True})
        assert r_alt20.status_code == 200
        assert r_alt20.json()["pertence"] is True

        # Verifica canais no DCA 1
        dca1 = client.get("/api/dcas").json()[0]
        assert 6 in dca1["canais"]
        assert 20 in dca1["canais"]

        # Limpar DCA 1
        r_limpar = client.post("/api/dca/1/limpar")
        assert r_limpar.status_code == 200
        assert r_limpar.json()["sucesso"] is True
        dca1_limpo = client.get("/api/dcas").json()[0]
        assert dca1_limpo["canais"] == []

        # Liga/desliga do DCA 1
        r_liga_off = client.post("/api/dca/1/liga", json={"ligado": False})
        assert r_liga_off.status_code == 200
        assert r_liga_off.json()["sucesso"] is True
        assert r_liga_off.json()["ligado"] is False

        r_liga_on = client.post("/api/dca/1/liga", json={"ligado": True})
        assert r_liga_on.status_code == 200
        assert r_liga_on.json()["sucesso"] is True
        assert r_liga_on.json()["ligado"] is True

        r_liga_inv = client.post("/api/dca/99/liga", json={"ligado": True})
        assert r_liga_inv.status_code == 400

        # DCA inválido
        r_dca_inv = client.post("/api/dca/99/fader", json={"valor": 500})
        assert r_dca_inv.status_code == 400

    def test_endpoint_mute_groups(self, client):
        """Testa endpoints REST dos Grupos de Mute (consulta, alternar canal, limpar)."""
        # Consulta todos os grupos
        r_get = client.get("/api/mute-groups")
        assert r_get.status_code == 200
        grupos = r_get.json()
        assert len(grupos) == 4
        assert grupos[0]["grupo"] == 1

        # Associar canal 3 ao grupo 2
        r_alt = client.post("/api/mute-group/2/alternar-canal", json={"canal": 3, "incluir": True})
        assert r_alt.status_code == 200
        assert r_alt.json()["sucesso"] is True
        assert r_alt.json()["pertence"] is True

        # Associar canal 19 (máscara alta) ao grupo 2
        r_alt19 = client.post("/api/mute-group/2/alternar-canal", json={"canal": 19, "incluir": True})
        assert r_alt19.status_code == 200
        assert r_alt19.json()["pertence"] is True

        # Remover canal 3
        r_rem = client.post("/api/mute-group/2/alternar-canal", json={"canal": 3, "incluir": False})
        assert r_rem.status_code == 200
        assert r_rem.json()["pertence"] is False

        # Verifica canais no grupo 2
        grp2 = client.get("/api/mute-groups").json()[1]
        assert 3 not in grp2["canais"]
        assert 19 in grp2["canais"]

        # Limpar grupo 2
        r_limpar = client.post("/api/mute-group/2/limpar")
        assert r_limpar.status_code == 200
        assert r_limpar.json()["sucesso"] is True
        grp2_limpo = client.get("/api/mute-groups").json()[1]
        assert grp2_limpo["canais"] == []

        # Ativar/desativar Grupo de Mute 1
        r_ativar_on = client.post("/api/mute-group/1/ativar", json={"ativo": True})
        assert r_ativar_on.status_code == 200
        assert r_ativar_on.json()["sucesso"] is True
        assert r_ativar_on.json()["ativo"] is True

        r_ativar_off = client.post("/api/mute-group/1/ativar", json={"ativo": False})
        assert r_ativar_off.status_code == 200
        assert r_ativar_off.json()["sucesso"] is True
        assert r_ativar_off.json()["ativo"] is False

        r_ativar_inv = client.post("/api/mute-group/99/ativar", json={"ativo": True})
        assert r_ativar_inv.status_code == 400

        # Grupo inválido
        r_grp_inv = client.post("/api/mute-group/0/limpar")
        assert r_grp_inv.status_code == 400

    def test_endpoint_compressor_e_gate_canal(self, client):
        """Testa consulta dos dados de compressor e gate de canal via REST."""
        # Compressor Canal 1
        r_comp = client.get("/api/canal/1/compressor")
        assert r_comp.status_code == 200
        dados_c = r_comp.json()
        assert dados_c["canal"] == 1
        assert "ligado" in dados_c
        assert "ratio_raw" in dados_c
        assert "ratio_texto" in dados_c
        assert "attack_raw" in dados_c
        assert "release_raw" in dados_c
        assert "threshold_raw" in dados_c
        assert "threshold_db" in dados_c
        assert "ganho_raw" in dados_c

        # Gate Canal 1
        r_gate = client.get("/api/canal/1/gate")
        assert r_gate.status_code == 200
        dados_g = r_gate.json()
        assert dados_g["canal"] == 1
        assert "ligado" in dados_g
        assert "threshold_raw" in dados_g
        assert "threshold_db" in dados_g

        # Validação de canal inválido
        assert client.get("/api/canal/0/compressor").status_code == 400
        assert client.get("/api/canal/25/compressor").status_code == 400
        assert client.get("/api/canal/0/gate").status_code == 400
        assert client.get("/api/canal/25/gate").status_code == 400


class TestArquivosEstaticos:
    """Valida o servimento offline da interface web."""

    def test_endereco_principal_leva_ao_painel(self, client):
        resp = client.get("/", follow_redirects=False)
        assert resp.status_code == 307 and resp.headers["location"] == "/novo/"
        resp = client.get("/")
        assert resp.status_code == 200
        assert "text/html" in resp.headers["content-type"]
        assert "Painel Mesa AXIOS 24S" in resp.text
        assert '<div id="app">' in resp.text

    def test_build_do_painel_e_servido(self, client):
        html = client.get("/novo/").text
        js = next(p for p in html.split('"') if p.startswith("/novo/assets/") and p.endswith(".js"))
        css = next(p for p in html.split('"') if p.startswith("/novo/assets/") and p.endswith(".css"))
        r = client.get(js)
        assert r.status_code == 200 and "javascript" in r.headers["content-type"]
        r = client.get(css)
        assert r.status_code == 200 and "text/css" in r.headers["content-type"]

    def test_front_antigo_foi_removido(self, client):
        assert client.get("/app.js").status_code == 404
        assert client.get("/estilo.css").status_code == 404
        # o service worker antigo continua existindo, mas só para se desinstalar
        sw = client.get("/sw.js")
        assert sw.status_code == 200 and "unregister" in sw.text and "cache.add" not in sw.text

    def test_ajuda_estatica_servida_e_info_painel(self, client):
        resp = client.get("/ajuda/")
        assert resp.status_code == 200
        assert "text/html" in resp.headers["content-type"]

        resp_js = client.get("/ajuda/ajuda.js")
        assert resp_js.status_code == 200
        assert "carregarInfoPainel" in resp_js.text


def receber_sem_medidores(ws, limite=60):
    """Le a proxima mensagem relevante, ignorando o fluxo periodico de 'medidores'.

    O servidor emite 'medidores' em paralelo; sem esse filtro os testes ficam
    intermitentes (a mensagem de medidores pode chegar antes do broadcast esperado).
    """
    for _ in range(limite):
        m = ws.receive_json()
        if m.get("tipo") != "medidores":
            return m
    raise TimeoutError("Não recebeu mensagem relevante")


class TestWebSocketTempoReal:
    """Testes do canal WebSocket bidirecional para celulares e tablets."""

    def test_websocket_conexao_e_estado_inicial(self, client):
        with client.websocket_connect("/ws") as ws:
            msg = ws.receive_json()
            assert msg["tipo"] == "estado_inicial"
            assert "conectado" in msg
            assert "estado" in msg
            assert "nomes" in msg
            assert "cenas" in msg
            assert "cena_ativa" in msg

    def test_websocket_salvar_e_carregar_cena_broadcast(self, client, monkeypatch):
        from painel.servidor import api as api_mod
        monkeypatch.setattr(api_mod.mesa_cliente, "ids_nao_lidos", lambda: [])
        with client.websocket_connect("/ws") as ws1:
            ws1.receive_json()
            with client.websocket_connect("/ws") as ws2:
                ws2.receive_json()

                # Salvar cena via WS
                ws1.send_json({"tipo": "salvar_cena", "nome": "Cena Culto Quarta"})
                m2 = receber_sem_medidores(ws2)
                assert m2["tipo"] == "cenas_atualizadas"
                assert m2["cena_ativa"] == "Cena Culto Quarta"

                # Carregar cena via WS
                ws1.send_json({"tipo": "carregar_cena", "nome": "Cena Culto Quarta"})
                m_carregada = receber_sem_medidores(ws2)
                assert m_carregada["tipo"] == "cena_carregada"
                assert m_carregada["nome"] == "Cena Culto Quarta"

    def test_criterio_etapa4_dois_navegadores_atualizacao_tempo_real(self, client):
        """Critério de aceite Etapa 4: abrir o painel em dois navegadores;

        mexer num atualiza o outro em menos de 300 ms.
        """
        id_fader_24 = obter_id(24, "fader")

        with client.websocket_connect("/ws") as ws1:
            # Consome mensagem inicial do cliente 1
            ws1.receive_json()

            with client.websocket_connect("/ws") as ws2:
                # Consome mensagem inicial do cliente 2
                ws2.receive_json()

                # Cliente 1 mexe no fader 24 para valor 820
                t0 = time.time()
                ws1.send_json({"tipo": "definir", "id": id_fader_24, "valor": 820})

                # Cliente 2 deve receber a mudança
                msg_recebida = receber_sem_medidores(ws2)
                tempo_decorrido_ms = (time.time() - t0) * 1000.0

                assert msg_recebida["tipo"] == "mudanca"
                assert msg_recebida["id"] == id_fader_24
                assert msg_recebida["valor"] == 820

                # Critério de aceite: menos de 300 ms
                assert tempo_decorrido_ms < 300.0

    def test_websocket_renomear_canal_broadcast(self, client):
        with client.websocket_connect("/ws") as ws1:
            ws1.receive_json()
            with client.websocket_connect("/ws") as ws2:
                ws2.receive_json()

                ws1.send_json({"tipo": "renomear_canal", "canal": 12, "nome": "Teclado"})

                # Ambos os clientes recebem o broadcast
                m1 = receber_sem_medidores(ws1)
                m2 = receber_sem_medidores(ws2)

                assert m1 == {"tipo": "canal_renomeado", "canal": 12, "nome": "Teclado"}
                assert m2 == {"tipo": "canal_renomeado", "canal": 12, "nome": "Teclado"}

    def test_websocket_silenciar_tudo_e_broadcast(self, client):
        with client.websocket_connect("/ws") as ws1:
            ws1.receive_json()
            with client.websocket_connect("/ws") as ws2:
                ws2.receive_json()

                # Todos os canais abertos (mute = 1) antes de silenciar
                from painel.servidor import api as api_mod
                from painel.servidor.protocolo import obter_id
                for c in range(1, 25):
                    api_mod.mesa_cliente.estado[obter_id(c, "mute")] = 1
                    api_mod.mesa_cliente.conhecidos.add(obter_id(c, "mute"))

                ws1.send_json({"tipo": "silenciar_tudo"})

                # Cliente 2 deve receber atualizações de mute (0 = mutado, confirmado na mesa real)
                msg = receber_sem_medidores(ws2)
                assert msg["tipo"] == "mudanca"
                assert msg["valor"] == 0

    def test_websocket_definir_envio_aux_broadcast(self, client):
        from painel.servidor.protocolo import obter_id
        id_aux2_ch1 = obter_id(1, "aux2")
        with client.websocket_connect("/ws") as ws1:
            ws1.receive_json()
            with client.websocket_connect("/ws") as ws2:
                ws2.receive_json()

                ws1.send_json({"tipo": "definir", "id": id_aux2_ch1, "valor": 600})
                msg = receber_sem_medidores(ws2)
                assert msg["tipo"] == "mudanca"
                assert msg["id"] == id_aux2_ch1
                assert msg["valor"] == 600

    def test_websocket_eq_zerar_ganhos(self, client):
        from painel.servidor.protocolo import obter_id_eq_master
        with client.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_json({"tipo": "eq_zerar_ganhos"})
            # Verifica que ganho banda 1 L foi zerado (500)
            id_ganho_1 = obter_id_eq_master("ganho", 1, "l")
            from painel.servidor import api as api_mod
            assert api_mod.mesa_cliente.estado[id_ganho_1] == 500

    def test_websocket_eq_canal_zerar_ganhos(self, client):
        with client.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_json({"tipo": "eq_canal_zerar_ganhos", "canal": 1})
            from painel.servidor import api as api_mod
            from painel.servidor.protocolo import obter_id_eq_canal
            for b in range(1, 6):
                id_g = obter_id_eq_canal(1, "ganho", b)
                assert api_mod.mesa_cliente.estado[id_g] == 500

    def test_websocket_dca_e_mute_group_comandos(self, client):
        with client.websocket_connect("/ws") as ws1:
            ws1.receive_json()
            with client.websocket_connect("/ws") as ws2:
                ws2.receive_json()

                # DCA alternar canal 5 no DCA 1 -> broadcast recebido por ws2
                ws1.send_json({"tipo": "dca_alternar_canal", "dca": 1, "canal": 5, "incluir": True})
                msg = receber_sem_medidores(ws2)
                assert msg["tipo"] == "mudanca"
                from painel.servidor.protocolo import obter_id_dca
                assert msg["id"] == obter_id_dca(1, "mask_low")
                assert msg["valor"] & (1 << (5 - 1))

                # DCA limpar -> broadcast recebido por ws2
                ws1.send_json({"tipo": "dca_limpar", "dca": 1})
                msg2 = receber_sem_medidores(ws2)
                assert msg2["tipo"] == "mudanca"
                assert msg2["id"] == obter_id_dca(1, "mask_low")
                assert msg2["valor"] == 0

                # Mute Group alternar canal 18 no Grupo 2 -> broadcast recebido por ws2
                ws1.send_json({"tipo": "mute_group_alternar_canal", "grupo": 2, "canal": 18, "incluir": True})
                msg3 = receber_sem_medidores(ws2)
                assert msg3["tipo"] == "mudanca"
                from painel.servidor.protocolo import obter_id_mute_group
                assert msg3["id"] == obter_id_mute_group(2, "mask_high")
                assert msg3["valor"] & (1 << (18 - 17))

                # DCA liga/desliga -> broadcast recebido por ws2
                ws1.send_json({"tipo": "dca_liga", "dca": 1, "ligado": False})
                msg4 = receber_sem_medidores(ws2)
                assert msg4["tipo"] == "mudanca"
                assert msg4["id"] == obter_id_dca(1, "liga")
                assert msg4["valor"] == 0

                # Mute Group ativar/desativar -> broadcast recebido por ws2
                ws1.send_json({"tipo": "mute_group_ativar", "grupo": 1, "ativo": True})
                msg5 = receber_sem_medidores(ws2)
                assert msg5["tipo"] == "mudanca"
                assert msg5["id"] == obter_id_mute_group(1, "ativar")
                assert msg5["valor"] == 1


class TestModoDemonstracao:
    """Testes da funcionalidade de Modo Demonstração (Mesa Virtual)."""

    def test_obter_status_modo_demo_padrao(self, client):
        resp = client.get("/api/mesa/modo-demo")
        assert resp.status_code == 200
        dados = resp.json()
        assert "modo_demo" in dados
        assert isinstance(dados["modo_demo"], bool)

    def test_ativar_e_desativar_modo_demo(self, client):
        # 1. Ativa modo demonstração
        resp = client.post("/api/mesa/modo-demo", json={"ativo": True})
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["sucesso"] is True
        assert dados["modo_demo"] is True

        # Verifica status
        resp_status = client.get("/api/mesa/modo-demo")
        assert resp_status.json()["modo_demo"] is True

        # 2. Desativa modo demonstração
        resp_desat = client.post("/api/mesa/modo-demo", json={"ativo": False})
        assert resp_desat.status_code == 200
        dados_desat = resp_desat.json()
        assert dados_desat["sucesso"] is True
        assert dados_desat["modo_demo"] is False

        # Verifica status
        resp_status2 = client.get("/api/mesa/modo-demo")
        assert resp_status2.json()["modo_demo"] is False

    def test_modo_demo_via_websocket(self, client):
        with client.websocket_connect("/ws") as ws:
            estado_ini = ws.receive_json()
            assert estado_ini["tipo"] == "estado_inicial"
            assert "modo_demo" in estado_ini

            # Ativa modo demo via websocket
            ws.send_json({"tipo": "modo_demo", "ativo": True})
            time.sleep(0.1)

            resp_status = client.get("/api/mesa/modo-demo")
            assert resp_status.json()["modo_demo"] is True

            # Desativa modo demo via websocket
            ws.send_json({"tipo": "modo_demo", "ativo": False})
            time.sleep(0.1)

            resp_status2 = client.get("/api/mesa/modo-demo")
            assert resp_status2.json()["modo_demo"] is False

    def test_comando_media_rest_e_ws(self, client):
        """Valida envio de comandos de mídia via REST e sincronização via WebSocket."""
        # 1. Envio via REST
        resp = client.post("/api/media/comando", json={"comando": "play_pause"})
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["sucesso"] is True
        assert dados["comando"] == "play_pause"
        assert dados["quadro"] == "8006f20000a8dda4"

        # Comando inválido
        resp_inv = client.post("/api/media/comando", json={"comando": "inexistente"})
        assert resp_inv.status_code == 400

        # 2. Envio via WebSocket (zera o limitador de taxa de mídia)
        from painel.servidor import api as api_mod
        api_mod._ultimo_comando_media = 0.0
        with client.websocket_connect("/ws") as ws:
            ws.receive_json()  # estado_inicial
            ws.send_json({"tipo": "comando_media", "comando": "proximo"})
            msg = ws.receive_json()
            assert msg["tipo"] == "comando_media_executado"
            assert msg["comando"] == "proximo"


class TestConectados:
    """GET /api/conectados: lista de aparelhos, só administrador."""

    def test_exige_autenticacao(self):
        from fastapi.testclient import TestClient
        from painel.servidor.api import app
        with TestClient(app) as c:
            assert c.get("/api/conectados").status_code in (401, 403)

    def test_lista_aparelhos_registrados(self):
        import asyncio
        from painel.servidor.api import manager
        manager.info_conexoes.clear()
        manager.info_conexoes["x"] = {"usuario": "Marcos", "papel": "musico", "ip": "192.168.1.50", "tela": "retornos", "desde": "2026-11-13T10:00:00"}
        try:
            lista = manager.listar_conectados()
            assert lista == [{"usuario": "Marcos", "papel": "musico", "ip": "192.168.1.50", "tela": "retornos", "desde": "2026-11-13T10:00:00"}]
        finally:
            manager.info_conexoes.clear()


class TestModoDemoPortaOcupada:
    """Regressão: o Modo Demonstração não pode depender da porta 8089 estar livre."""

    def test_escolhe_outra_porta_quando_a_preferida_esta_ocupada(self):
        import socket
        from painel.servidor.api import GerenciadorModoDemo

        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as ocupada:
            ocupada.bind(("127.0.0.1", 0))
            ocupada.listen(1)
            porta_ocupada = ocupada.getsockname()[1]
            escolhida = GerenciadorModoDemo._escolher_porta_livre(porta_ocupada)
            assert escolhida != porta_ocupada
            assert escolhida > 0

    def test_usa_a_porta_preferida_quando_livre(self):
        import socket
        from painel.servidor.api import GerenciadorModoDemo

        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            livre = s.getsockname()[1]
        assert GerenciadorModoDemo._escolher_porta_livre(livre) == livre
