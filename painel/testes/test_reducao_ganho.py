"""Medidor de redução de ganho (GR) do gate e do compressor: 0x0034 do canal selecionado (0x003A).

O RTA e o GR dividem o mesmo canal selecionado: um não pode trocar o valor do outro nem restaurar por cima dele.
Tudo contra o simulador ou dublês; nenhum teste fala com a mesa.
"""

import asyncio

import pytest
from starlette.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor.auth import PERMISSOES_PADRAO
from painel.servidor.mesa import CanalEmMedicaoError, ClienteMesa
from painel.servidor.protocolo import (
    ID_CANAL_SELECIONADO,
    ID_REDUCAO_GANHO,
    ID_RTA_LIGA,
    eh_id_permitido,
    obter_id,
    quadro_resposta_leitura,
    quadro_rta_pedido,
    reducao_ganho,
)
from painel.servidor.simulador import SimuladorMesa
from painel.testes.test_api import receber_sem_medidores

PORTA = 9391


async def ate(condicao, limite=3.0):
    for _ in range(int(limite / 0.02)):
        if condicao():
            return
        await asyncio.sleep(0.02)
    raise AssertionError("a condição não aconteceu a tempo")


def test_byte_alto_e_o_gate_e_baixo_o_compressor():
    assert reducao_ganho(0x5400) == (84, 0)   # gate fechado, medido na mesa
    assert reducao_ganho(0x0014) == (0, 20)   # compressor segurando 20 dB
    assert not eh_id_permitido(ID_REDUCAO_GANHO)  # é medidor: nunca pode ser escrito


# ---------------------------------------------------------------- simulador

def test_simulador_calcula_do_nivel_e_dos_ajustes():
    sim = SimuladorMesa()
    sim.definir_nivel_canal(4, 232)  # −20 dB
    assert sim.reducao_de_ganho() == 0  # nenhum canal selecionado
    sim.estado[ID_CANAL_SELECIONADO] = 4
    assert sim.reducao_de_ganho() == 0  # fábrica: gate e compressor desligados
    sim.estado[obter_id(4, "compressor")] = 1
    sim.estado[obter_id(4, "comp_threshold")] = 0x8000 | 445  # −44,5 dB
    sim.estado[obter_id(4, "comp_ratio")] = 3100
    assert reducao_ganho(sim.reducao_de_ganho()) == (0, 24)  # 24,5 × (1 − 1/31), a conta conferida na mesa
    sim.estado[obter_id(4, "gate")] = 1
    sim.estado[obter_id(4, "gate_threshold")] = 0  # 0 dB: fecha
    assert reducao_ganho(sim.reducao_de_ganho()) == (84, 0)
    sim.estado[obter_id(4, "gate_threshold")] = 40  # −40 dB: o som abre
    assert reducao_ganho(sim.reducao_de_ganho())[0] == 0
    sim.estado[obter_id(4, "gate_sidechain")] = 9  # escuta o CH 9, que está sem som
    assert reducao_ganho(sim.reducao_de_ganho())[0] == 84


@pytest.mark.asyncio
async def test_le_a_reducao_do_simulador_e_devolve_o_canal_de_antes():
    async with SimuladorMesa(host="127.0.0.1", porta=PORTA, timeout_batimento=None) as sim:
        sim.estado[ID_CANAL_SELECIONADO] = 7
        sim.definir_nivel_canal(4, 232)
        sim.estado[obter_id(4, "compressor")] = 1
        sim.estado[obter_id(4, "comp_threshold")] = 0x8000 | 400
        sim.estado[obter_id(4, "comp_ratio")] = 200
        escritas = []
        sim.ao_receber_escrita = lambda p, v: escritas.append((p, v))
        async with ClienteMesa(ip="127.0.0.1", porta=PORTA, reconexao_inicial=0.2) as cli:
            cli.intervalo_gr = 0.02
            lidos = []
            cli.registrar_callback_gr(lambda *x: lidos.append(x))
            await ate(lambda: ID_CANAL_SELECIONADO in cli.conhecidos)
            assert escritas == []  # conectar não escreve nada
            await cli.gr_pedir(4)
            await ate(lambda: lidos)
            assert lidos[-1] == (4, 0, 10)  # −20 dB com limiar −40 dB e 1:2 = 10 dB
            await cli.gr_parar()
            await ate(lambda: sim.estado[ID_CANAL_SELECIONADO] == 7)
            assert lidos[-1] == (None, None, None)
            assert {p for p, _ in escritas} == {ID_CANAL_SELECIONADO}  # nada além do canal selecionado


# ---------------------------------------------------------------- regras do canal selecionado

class WsFalso:
    def __init__(self):
        self.enviados = []

    async def send(self, dados):
        self.enviados.append(dados)


def cliente_falso(selecionado=7):
    cli = ClienteMesa("127.0.0.1", 1)
    cli.conectado = cli._ativo = True
    cli.intervalo_min_envio = 0
    cli.intervalo_gr = cli.intervalo_rta = 0.01
    cli.estado[ID_CANAL_SELECIONADO] = selecionado
    cli._websocket = WsFalso()
    escritas = []

    async def enviar(p, v):
        escritas.append((p, v))
    cli._enviar_escrita = enviar
    return cli, escritas


def mesa_diz(cli, canal, gr=None):
    pares = ([] if gr is None else [(ID_REDUCAO_GANHO, gr)]) + [(ID_CANAL_SELECIONADO, canal)]
    cli._processar_mensagem_mesa(quadro_resposta_leitura(pares))


def selecoes(escritas):
    return [v for p, v in escritas if p == ID_CANAL_SELECIONADO]


@pytest.mark.asyncio
async def test_rta_e_gr_no_mesmo_canal_so_o_ultimo_devolve():
    cli, escritas = cliente_falso()
    await cli.rta_pedir(3)
    await cli.gr_pedir(3)
    assert selecoes(escritas) == [3]  # o segundo não regrava
    mesa_diz(cli, 3)
    await cli.rta_parar()
    assert (ID_RTA_LIGA, 0) in escritas and selecoes(escritas) == [3]  # o GR segue no canal 3
    assert cli.gr_canal == 3
    await cli.gr_parar()
    assert selecoes(escritas) == [3, 7]


@pytest.mark.asyncio
async def test_pedido_de_outro_canal_e_recusado_sem_escrever():
    cli, escritas = cliente_falso()
    await cli.rta_pedir(3)
    antes = list(escritas)
    with pytest.raises(CanalEmMedicaoError) as e:
        await cli.gr_pedir(5)
    assert e.value.canal == 3 and escritas == antes and cli.gr_canal is None
    await cli.rta_parar()
    await cli.gr_pedir(5)  # livre agora
    with pytest.raises(CanalEmMedicaoError):
        await cli.rta_pedir(3)
    assert (ID_RTA_LIGA, 1) not in escritas[len(antes) + 1:]  # nem liga o RTA
    cli._medicoes_cancelar()


@pytest.mark.asyncio
async def test_trocar_de_canal_depressa_ainda_devolve_o_primeiro():
    """Parar e pedir de novo antes da resposta da mesa: o canal de antes continua sendo o 7, não o nosso."""
    cli, escritas = cliente_falso()
    await cli.gr_pedir(3)
    mesa_diz(cli, 3)
    await cli.gr_parar()        # manda 7, mas a mesa ainda não respondeu
    await cli.gr_pedir(4)
    mesa_diz(cli, 3)            # resposta atrasada: não é outro aparelho mexendo
    mesa_diz(cli, 7)
    mesa_diz(cli, 4)
    assert cli._sel_tomada is None
    await cli.gr_parar()
    assert selecoes(escritas)[-1] == 7


@pytest.mark.asyncio
async def test_outro_aparelho_trocou_o_canal_nao_mostra_leitura_nem_restaura():
    cli, escritas = cliente_falso()
    lidos = []
    cli.registrar_callback_gr(lambda *x: lidos.append(x))
    await cli.gr_pedir(3)
    mesa_diz(cli, 7, gr=0x0A0A)  # a mesa ainda não trocou: a leitura seria do canal errado
    assert lidos == []
    mesa_diz(cli, 3, gr=0x0006)
    assert lidos == [(3, 0, 6)]
    mesa_diz(cli, 12, gr=0x0010)  # o app original selecionou o 12
    assert lidos == [(3, 0, 6)]
    antes = list(escritas)
    with pytest.raises(CanalEmMedicaoError) as e:
        await cli.gr_pedir(3)     # renovar não briga
    assert e.value.canal == 12
    await cli.gr_parar()
    assert escritas == antes      # o canal 12 é do outro aparelho


@pytest.mark.asyncio
async def test_sem_renovar_para_sozinho_e_queda_nao_escreve():
    cli, escritas = cliente_falso()
    cli.validade_rta = 0.1
    lidos = []
    cli.registrar_callback_gr(lambda *x: lidos.append(x))
    await cli.gr_pedir(3)
    await ate(lambda: cli.gr_canal is None)
    assert selecoes(escritas) == [3, 7] and lidos == [(None, None, None)]
    assert cli._websocket.enviados and quadro_rta_pedido() not in cli._websocket.enviados

    await cli.gr_pedir(3)
    antes = list(escritas)
    cli._medicoes_cancelar()
    cli.conectado = False
    await asyncio.sleep(0.05)
    assert escritas == antes and cli.canal_em_medicao is None


@pytest.mark.asyncio
async def test_recusa_canal_invalido_firmware_antigo_e_mesa_desconectada():
    cli, escritas = cliente_falso()
    for canal in (0, 26):
        with pytest.raises(ValueError):
            await cli.gr_pedir(canal)
    cli.firmware = "antigo"
    with pytest.raises(ConnectionError):
        await cli.gr_pedir(3)
    cli.firmware = None
    cli.conectado, cli._websocket, cli.permitir_estado_local = False, None, False
    with pytest.raises(ConnectionError):
        await cli.gr_pedir(3)
    assert escritas == [] and cli.canal_em_medicao is None and cli.gr_canal is None


# ---------------------------------------------------------------- WebSocket do painel e permissões

@pytest.fixture
def painel(tmp_path, monkeypatch):
    """Painel com administrador, operador e voluntário; a mesa é um dublê que só anota o que seria medido."""
    auth = api_mod.gerenciador_auth
    monkeypatch.setattr(auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(auth, "usuarios", {})
    auth.carregar_usuarios()
    auth.redefinir_senha("admin", "senha-de-teste")

    async def sem_conexao(self):
        pass
    monkeypatch.setattr(ClienteMesa, "iniciar", sem_conexao)
    with TestClient(api_mod.app) as c:
        def entrar(uid, senha):
            r = c.post("/api/login", json={"usuario": uid, "senha": senha})
            assert r.status_code == 200
            c.cookies.clear()
            return r.json()["token"]
        adm = entrar("admin", "senha-de-teste")

        def perfil(papel, permissoes=None):
            corpo = {"id": f"u-{papel}", "nome": papel, "papel": papel, "senha": f"senha-{papel}"}
            if permissoes:
                corpo["permissoes"] = permissoes
            assert c.post("/api/usuarios", json=corpo, headers={"Authorization": f"Bearer {adm}"}).status_code == 200
            return entrar(corpo["id"], corpo["senha"])

        pedidos = []
        mesa = api_mod.mesa_cliente
        # `conectado` faz o cliente aceitar a escrita; o envio de verdade é trocado por uma lista.
        mesa.conectado = mesa._ativo = True
        mesa._websocket = WsFalso()

        async def enviar(p, v):
            pedidos.append((p, v))
        monkeypatch.setattr(mesa, "_enviar_escrita", enviar)
        monkeypatch.setattr(mesa, "intervalo_min_envio", 0)
        yield c, perfil, pedidos
        mesa._medicoes_cancelar()


def _esperar(ws, tipo):
    for _ in range(40):
        m = receber_sem_medidores(ws)
        if m.get("tipo") == tipo:
            return m
    raise TimeoutError(tipo)


def test_voluntario_ve_mas_o_servidor_recusa_escrever_e_medir(painel):
    c, perfil, pedidos = painel
    token = perfil("basico")
    assert PERMISSOES_PADRAO["basico"]["dinamica"] is False
    with c.websocket_connect(f"/ws?token={token}") as ws:
        ws.receive_json()
        for msg in (
            {"tipo": "gr_mesa", "canal": 3},
            {"tipo": "rta_mesa", "canal": 3},
            {"tipo": "eq_canal_zerar_ganhos", "canal": 3},
            {"tipo": "definir", "id": obter_id(3, "gate"), "valor": 1},
            {"tipo": "definir", "id": obter_id(3, "compressor"), "valor": 1},
            {"tipo": "definir", "id": obter_id(3, "comp_threshold"), "valor": 0},
            {"tipo": "definir", "id": obter_id(3, "eq_bypass"), "valor": 0},
            {"tipo": "definir", "id": ID_CANAL_SELECIONADO, "valor": 3},
        ):
            ws.send_json(msg)
            assert _esperar(ws, "erro_permissao"), msg
    assert pedidos == []


def test_dois_aparelhos_em_canais_diferentes_o_segundo_espera(painel):
    c, perfil, pedidos = painel
    token = perfil("operador")
    with c.websocket_connect(f"/ws?token={token}") as a, c.websocket_connect(f"/ws?token={token}") as b:
        a.receive_json()
        b.receive_json()
        a.send_json({"tipo": "gr_mesa", "canal": 3})
        a.send_json({"tipo": "rta_mesa", "canal": 3})  # mesmo canal: os dois convivem
        a.send_json({"tipo": "gr_mesa", "canal": 99})
        assert "inválido" in _esperar(a, "erro")["mensagem"]
        for tipo in ("gr_mesa", "rta_mesa"):
            b.send_json({"tipo": tipo, "canal": 5})
            m = _esperar(b, tipo)
            assert m["ocupado"] == 3 and m["canal"] is None
        assert selecoes(pedidos) == [3]
        a.send_json({"tipo": "rta_mesa_parar"})
        a.send_json({"tipo": "gr_mesa_parar"})
        a.send_json({"tipo": "gr_mesa", "canal": 99})  # resposta serve de marco: os "parar" já foram tratados
        _esperar(a, "erro")
        b.send_json({"tipo": "gr_mesa", "canal": 5})
        b.send_json({"tipo": "gr_mesa", "canal": 99})
        _esperar(b, "erro")
        assert selecoes(pedidos)[0] == 3 and selecoes(pedidos)[-1] == 5


def test_quem_passa_a_seguir_outro_deixa_de_medir(painel):
    c, perfil, pedidos = painel
    token = perfil("operador")
    with c.websocket_connect(f"/ws?token={token}") as lider, c.websocket_connect(f"/ws?token={token}") as ws:
        alvo = lider.receive_json()["conexao_id"]
        ws.receive_json()
        ws.send_json({"tipo": "gr_mesa", "canal": 3})
        ws.send_json({"tipo": "espelhar", "ativo": True, "id": alvo})
        _esperar(ws, "posicao_operador")
        assert api_mod.mesa_cliente.gr_canal is None
        ws.send_json({"tipo": "gr_mesa_parar"})  # não vira aviso de permissão
        ws.send_json({"tipo": "gr_mesa", "canal": 3})
        assert "seguindo" in _esperar(ws, "erro_permissao")["mensagem"]
        assert api_mod.mesa_cliente.gr_canal is None
