"""H10: seguir operador (só olhar) e o que o aparelho espelho não pode fazer."""

from painel.servidor.protocolo import obter_id
from painel.testes.test_api import client, receber_sem_medidores  # noqa: F401  (fixture e ajuda dos outros testes de WebSocket)


def _esperar(ws, tipo, limite=30):
    for _ in range(limite):
        m = receber_sem_medidores(ws)
        if m.get("tipo") == tipo:
            return m
    raise TimeoutError(tipo)


def test_posicao_do_operador_chega_a_quem_segue_e_espelho_nao_escreve(client):  # noqa: F811
    id_fader = obter_id(3, "fader")
    with client.websocket_connect("/ws") as lider:
        inicial_lider = lider.receive_json()
        assert inicial_lider["conexao_id"]
        with client.websocket_connect("/ws") as seguidor:
            inicial = seguidor.receive_json()
            assert inicial["conexao_id"] != inicial_lider["conexao_id"]

            lider.send_json({"tipo": "posicao", "tela": "Retornos", "canal": 7})
            m = _esperar(seguidor, "posicao_operador")
            assert (m["id"], m["tela"], m["canal"]) == (inicial_lider["conexao_id"], "retornos", 7)

            seguidor.send_json({"tipo": "espelhar", "ativo": True, "id": inicial_lider["conexao_id"]})
            atual = _esperar(seguidor, "posicao_operador")
            assert atual["tela"] == "retornos"

            # espelho tenta escrever: recusado e a mesa não muda
            antes = client.get("/api/estado").json()["estado"].get(str(id_fader))
            seguidor.send_json({"tipo": "definir", "id": id_fader, "valor": 777})
            erro = _esperar(seguidor, "erro_permissao")
            assert "seguindo" in erro["mensagem"]
            assert client.get("/api/estado").json()["estado"].get(str(id_fader)) == antes

            # parou de seguir: volta a escrever
            seguidor.send_json({"tipo": "espelhar", "ativo": False})
            seguidor.send_json({"tipo": "definir", "id": id_fader, "valor": 777})
            assert _esperar(lider, "mudanca")["valor"] == 777


def test_seguir_aparelho_que_nao_existe_da_erro(client):  # noqa: F811
    with client.websocket_connect("/ws") as ws:
        ws.receive_json()
        ws.send_json({"tipo": "espelhar", "ativo": True, "id": "naoexiste"})
        assert "não está mais conectado" in _esperar(ws, "erro")["mensagem"]


def test_quando_o_operador_sai_quem_segue_e_avisado(client):  # noqa: F811
    with client.websocket_connect("/ws") as seguidor:
        seguidor.receive_json()
        with client.websocket_connect("/ws") as lider:
            id_lider = lider.receive_json()["conexao_id"]
        assert _esperar(seguidor, "operador_saiu")["id"] == id_lider


def test_api_operadores_nao_mostra_ip(client):  # noqa: F811
    with client.websocket_connect("/ws") as ws:
        ws.receive_json()
        lista = client.get("/api/operadores").json()["operadores"]
        assert lista and all("ip" not in o for o in lista)
