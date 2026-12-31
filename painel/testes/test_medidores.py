"""Testes dos medidores de nível reais (VU de entrada).

Valida os requisitos especificados em PROTOCOLO.md e nas regras de negócio:
1. IDs 0x0002..0x000E mapeados para canais 1..24 e DIGI (ID 0x000E).
2. Canal ímpar usa byte baixo (v & 0xFF), canal par usa byte alto ((v >> 8) & 0xFF).
3. Normalização: dB ~ byte - 252, barra de -30 a +14 dB.
4. Simulador responde com valores configuráveis (padrão: 0xB5B5 = sem sinal).
5. Injeção de nível no canal 3 confere na leitura normalizada.
6. Sem resposta ou desconectado zera para 181 (0.0).
7. NUNCA há escrita na mesa (apenas pedidos de leitura tipo 0x06).
8. Medidores não entram no estado lido nem nas cenas salvas.
"""

import asyncio
import pytest
import time
from typing import Dict

from fastapi.testclient import TestClient

from painel.servidor.api import app
from painel.servidor.cenas import GerenciadorCenas
from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import (
    BYTE_SEM_SINAL,
    BYTE_PICO_MAX,
    ID_MEDIDOR_DIGI,
    ID_MEDIDOR_INICIO,
    ID_MEDIDOR_FIM,
    IDS_MEDIDORES,
    VALOR_MEDIDOR_SEM_SINAL,
    eh_id_medidor,
    eh_id_permitido,
    extrair_byte_canal,
    extrair_bytes_digi,
    id_medidor_canal,
    normalizar_nivel,
    TOTAL_CANAIS,
)
from painel.servidor.simulador import SimuladorMesa


@pytest.fixture
def client():
    with TestClient(app) as c:
        resp = c.post("/api/login", json={"pin": "123456"})
        assert resp.status_code == 200
        yield c


# ---------------------------------------------------------------------------
# 1. Testes do Protocolo
# ---------------------------------------------------------------------------

def test_protocolo_faixa_e_ids_medidores():
    """Garante que a lista de medidores tem os 13 IDs especificados (0x0002..0x000E)."""
    assert len(IDS_MEDIDORES) == 13
    assert IDS_MEDIDORES[0] == 0x0002
    assert IDS_MEDIDORES[-1] == 0x000E
    assert ID_MEDIDOR_DIGI == 0x000E

    for pid in range(0x0002, 0x000F):
        assert eh_id_medidor(pid) is True
    assert eh_id_medidor(0x0001) is False
    assert eh_id_medidor(0x000F) is False


def test_protocolo_mapeamento_canais():
    """Verifica a regra de mapeamento de canais: ID = 0x0002 + (canal - 1) // 2."""
    esperados = {
        1: 0x0002, 2: 0x0002,
        3: 0x0003, 4: 0x0003,
        5: 0x0004, 6: 0x0004,
        7: 0x0005, 8: 0x0005,
        9: 0x0006, 10: 0x0006,
        11: 0x0007, 12: 0x0007,
        13: 0x0008, 14: 0x0008,
        15: 0x0009, 16: 0x0009,
        17: 0x000A, 18: 0x000A,
        19: 0x000B, 20: 0x000B,
        21: 0x000C, 22: 0x000C,
        23: 0x000D, 24: 0x000D,
    }
    for ch, id_esp in esperados.items():
        assert id_medidor_canal(ch) == id_esp

    with pytest.raises(ValueError):
        id_medidor_canal(0)
    with pytest.raises(ValueError):
        id_medidor_canal(25)


def test_protocolo_extrair_byte_canal_par_e_impar():
    """Confirma que canal ímpar extrai byte baixo e canal par extrai byte alto."""
    # Exemplo: ID com byte alto 220 (0xDC) e byte baixo 190 (0xBE)
    valor_16bit = (220 << 8) | 190  # 0xDCBE

    # Canal 3 (ímpar): deve ser o byte baixo (190)
    assert extrair_byte_canal(valor_16bit, canal=3) == 190

    # Canal 4 (par): deve ser o byte alto (220)
    assert extrair_byte_canal(valor_16bit, canal=4) == 220

    # Se None, devolve 181 (silêncio)
    assert extrair_byte_canal(None, canal=3) == BYTE_SEM_SINAL
    assert extrair_byte_canal(None, canal=4) == BYTE_SEM_SINAL


def test_protocolo_extrair_bytes_digi():
    """Confirma que DIGI extrai (byte baixo, byte alto) correspondentes a L e R."""
    val = (230 << 8) | 200  # R=230 (alto), L=200 (baixo)
    l, r = extrair_bytes_digi(val)
    assert l == 200
    assert r == 230

    l_padrao, r_padrao = extrair_bytes_digi(None)
    assert l_padrao == BYTE_SEM_SINAL
    assert r_padrao == BYTE_SEM_SINAL


def test_protocolo_normalizacao_escala():
    """Escala do app original: dB ~ byte - 252; barra de -30 dB (0.0) a +14 dB (1.0)."""
    assert normalizar_nivel(181) == 0.0          # sem sinal
    assert normalizar_nivel(0) == 0.0
    assert normalizar_nivel(222) == 0.0          # -30 dB = base da escala
    assert normalizar_nivel(255) == 1.0          # saturado
    # 238 -> -14 dB -> (16/44)
    assert normalizar_nivel(238) == round(16 / 44.0, 4)
    # 252 -> 0 dB -> 30/44
    assert normalizar_nivel(252) == round(30 / 44.0, 4)
    # monotonia
    assert normalizar_nivel(230) < normalizar_nivel(240) < normalizar_nivel(250)


def test_medidores_dos_aux_ficam_em_0x2b_a_0x2e():
    """Medidores dos AUX (confirmado na mesa real em 2026-12-14): dois por ID, AUX ímpar = byte baixo."""
    from painel.servidor.protocolo import IDS_MEDIDORES_AUX, IDS_MEDIDORES_LEITURA, eh_id_medidor, id_medidor_aux

    assert IDS_MEDIDORES_AUX == [0x2B, 0x2C, 0x2D, 0x2E]
    assert [id_medidor_aux(k) for k in range(1, 9)] == [0x2B, 0x2B, 0x2C, 0x2C, 0x2D, 0x2D, 0x2E, 0x2E]
    assert all(eh_id_medidor(p) for p in IDS_MEDIDORES_AUX)
    assert not eh_id_medidor(0x28) and not eh_id_medidor(0x30)
    assert eh_id_medidor(0x2F) and 0x2F in IDS_MEDIDORES_LEITURA
    assert set(IDS_MEDIDORES) <= set(IDS_MEDIDORES_LEITURA)
    assert all(eh_id_permitido(p) is False for p in IDS_MEDIDORES_AUX)
    for k in (0, 9):
        with pytest.raises(ValueError):
            id_medidor_aux(k)


def test_medidores_nao_sao_parametros_de_escrita():
    """Garante que IDs de medidores não entram na lista de escrita nem em eh_id_permitido."""
    for pid in IDS_MEDIDORES:
        assert eh_id_permitido(pid) is False


# ---------------------------------------------------------------------------
# 2. Testes do Simulador
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_simulador_valores_padrao_e_injecao():
    """Verifica se o simulador responde por padrão com 0xB5B5 e aceita injeção configurável."""
    porta_teste = 18881
    simulador = SimuladorMesa(host="127.0.0.1", porta=porta_teste, timeout_batimento=None)
    await simulador.iniciar()

    try:
        # Padrão: 0xB5B5 em todos os IDs
        assert simulador.medidores[0x0002] == VALOR_MEDIDOR_SEM_SINAL
        assert simulador.medidores[0x0003] == VALOR_MEDIDOR_SEM_SINAL
        assert simulador.medidores[ID_MEDIDOR_DIGI] == VALOR_MEDIDOR_SEM_SINAL

        # Injeta nível no canal 3 (ímpar -> byte baixo de 0x0003)
        simulador.definir_nivel_canal(3, 215)
        v = simulador.medidores[0x0003]
        assert (v & 0xFF) == 215
        assert ((v >> 8) & 0xFF) == 181  # Canal 4 (par) continua sem sinal

        # Injeta nível no canal 4 (par -> byte alto de 0x0003)
        simulador.definir_nivel_canal(4, 238)
        v = simulador.medidores[0x0003]
        assert (v & 0xFF) == 215
        assert ((v >> 8) & 0xFF) == 238

        # Injeta no DIGI (ID 0x000E)
        simulador.definir_nivel_digi(205, 225)
        v_digi = simulador.medidores[ID_MEDIDOR_DIGI]
        assert (v_digi & 0xFF) == 205
        assert ((v_digi >> 8) & 0xFF) == 225

        # Zerar restaura 0xB5B5
        simulador.zerar_medidores()
        assert simulador.medidores[0x0003] == VALOR_MEDIDOR_SEM_SINAL
        assert simulador.medidores[ID_MEDIDOR_DIGI] == VALOR_MEDIDOR_SEM_SINAL
    finally:
        await simulador.parar()


# ---------------------------------------------------------------------------
# 3. Teste de Integração: ClienteMesa + SimuladorMesa
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_cliente_leitura_periodica_medidores():
    """Testa leitura automática dos medidores a cada 100 ms sem nenhuma escrita."""
    porta_teste = 18882
    simulador = SimuladorMesa(host="127.0.0.1", porta=porta_teste, timeout_batimento=None)
    await simulador.iniciar()

    # Injeta sinal no canal 3 (byte baixo) e canal 20 (byte alto de 0x000B)
    simulador.definir_nivel_canal(3, 210)
    simulador.definir_nivel_canal(20, 230)
    simulador.definir_nivel_digi(190, 220)

    cliente = ClienteMesa(
        ip="127.0.0.1",
        porta=porta_teste,
        intervalo_batimento=0.5,
    )
    await cliente.iniciar()

    try:
        # Aguarda cliente conectar e receber as primeiras leituras periódicas (~100-250 ms)
        for _ in range(20):
            if cliente.nivel_canal(3) == 210:
                break
            await asyncio.sleep(0.05)

        # 1. Confere canal 3 (ímpar, byte baixo)
        assert cliente.nivel_canal(3) == 210
        norm_ch3 = normalizar_nivel(cliente.nivel_canal(3))
        assert norm_ch3 == normalizar_nivel(210)

        # 2. Confere canal 4 (vizinho par do mesmo ID 0x0003: byte alto deve ser sem sinal = 181)
        assert cliente.nivel_canal(4) == 181

        # 3. Confere canal 20 (par: byte alto de 0x000B)
        assert cliente.nivel_canal(20) == 230
        assert cliente.nivel_canal(19) == 181  # vizinho ímpar

        # 4. Confere DIGI
        l, r = cliente.nivel_digi()
        assert l == 190
        assert r == 220

        # 5. Dicionário normalizado completo
        norm_todos = cliente.obter_medidores_normalizados()
        assert "canais" in norm_todos
        assert len(norm_todos["canais"]) == 24
        assert norm_todos["canais"]["3"] == normalizar_nivel(210)
        assert norm_todos["canais"]["4"] == 0.0
        assert norm_todos["canais"]["20"] == normalizar_nivel(230)
        assert norm_todos["digi"] == [
            normalizar_nivel(190),
            normalizar_nivel(220),
        ]

        # 6. Regra de segurança estrita: NUNCA HOUVE ESCRITA
        assert cliente.total_envios_escrita == 0
        assert simulador.total_escritas == 0

        # 7. As leituras periódicas ocorreram
        assert cliente.total_leituras_medidores >= 1

    finally:
        await cliente.parar()
        await simulador.parar()


@pytest.mark.asyncio
async def test_cliente_sem_resposta_medidores_zera():
    """Se a mesa não responder ou parar de responder, os medidores zeram (181)."""
    porta_teste = 18883
    simulador = SimuladorMesa(host="127.0.0.1", porta=porta_teste, timeout_batimento=None)
    await simulador.iniciar()

    simulador.definir_nivel_canal(3, 220)

    cliente = ClienteMesa(ip="127.0.0.1", porta=porta_teste)
    await cliente.iniciar()

    try:
        # Aguarda receber a primeira leitura
        for _ in range(20):
            if cliente.nivel_canal(3) == 220:
                break
            await asyncio.sleep(0.05)
        assert cliente.nivel_canal(3) == 220

        # Simulador deixa de responder aos medidores
        simulador.responder_medidores = False

        # Aguarda passar o timeout de ausência de resposta
        zerou = False
        for _ in range(30):
            if cliente.nivel_canal(3) == BYTE_SEM_SINAL:
                zerou = True
                break
            await asyncio.sleep(0.05)

        # Sem resposta recente, deve zerar para 181 (0.0 na interface)
        assert zerou is True
        assert cliente.nivel_canal(3) == BYTE_SEM_SINAL
        assert normalizar_nivel(cliente.nivel_canal(3)) == 0.0
        assert cliente.nivel_digi() == (BYTE_SEM_SINAL, BYTE_SEM_SINAL)
    finally:
        await cliente.parar()
        await simulador.parar()


@pytest.mark.asyncio
async def test_cliente_desconectado_zera_medidores():
    """Com a mesa desconectada, nivel_canal sempre devolve 181 (sem sinal)."""
    cliente = ClienteMesa(ip="127.0.0.1", porta=19999)
    # Não iniciou conexão (desconectado)
    assert cliente.conectado is False
    assert cliente.nivel_canal(1) == BYTE_SEM_SINAL
    assert cliente.nivel_canal(3) == BYTE_SEM_SINAL
    assert cliente.nivel_digi() == (BYTE_SEM_SINAL, BYTE_SEM_SINAL)

    norm = cliente.obter_medidores_normalizados()
    for c in range(1, 25):
        assert norm["canais"][str(c)] == 0.0
    assert norm["digi"] == [0.0, 0.0]


def test_medidores_isolados_do_estado_lido_e_cenas(tmp_path):
    """Garante que medidores NÃO entram no estado lido nem nas cenas salvas."""
    cliente = ClienteMesa(ip="127.0.0.1", porta=19999)
    cliente.permitir_estado_local = True

    # Injeta valores na estrutura de medidores
    cliente.medidores[0x0002] = 0xC0C0
    cliente.medidores[0x0003] = 0xD0D0

    # IDs de medidores NÃO podem estar em conhecidos
    assert not any(eh_id_medidor(pid) for pid in cliente.conhecidos)
    assert not any(eh_id_medidor(pid) for pid in cliente.estado.keys())

    # Estado completo da mesa não deve conter medidores
    estado_completo = cliente.obter_estado_completo()
    assert not any(eh_id_medidor(pid) for pid in estado_completo.keys())

    # Cenário de salvamento de cenas
    gerenciador = GerenciadorCenas(dir_cenas=tmp_path)
    nomes_canais = {str(c): f"Canal {c}" for c in range(1, TOTAL_CANAIS + 1)}
    gerenciador.salvar_cena("Cena Teste", estado_completo, nomes_canais)

    dados_cena = gerenciador.obter_cena("Cena Teste")
    assert dados_cena is not None
    valores_cena = dados_cena["valores"]
    for pid_str in valores_cena.keys():
        pid = int(pid_str)
        assert eh_id_medidor(pid) is False


# ---------------------------------------------------------------------------
# 4. Testes da API WebSocket para Medidores
# ---------------------------------------------------------------------------

def test_api_websocket_transmite_medidores(client):
    """Testa se a API WebSocket envia mensagens do tipo 'medidores' a ~10 Hz quando no mixer."""
    from painel.servidor import api as api_mod

    # Simula dados de medidor no ClienteMesa
    api_mod.mesa_cliente.medidores[0x0003] = (181 << 8) | 210
    api_mod.mesa_cliente.medidores[ID_MEDIDOR_DIGI] = (200 << 8) | 190
    api_mod.mesa_cliente._tempo_ultima_resposta_medidores = time.time()

    with client.websocket_connect("/ws") as ws:
        msg_init = ws.receive_json()
        assert msg_init["tipo"] == "estado_inicial"

        # Aguarda mensagem periódica de medidores (~100 ms)
        msg_med = None
        for _ in range(15):
            msg = ws.receive_json()
            if msg.get("tipo") == "medidores":
                msg_med = msg
                break

        assert msg_med is not None
        assert "canais" in msg_med
        assert "digi" in msg_med
        assert msg_med["canais"]["3"] == normalizar_nivel(210)
        assert msg_med["canais"]["4"] == 0.0
        # dB sem o corte de -30 dB: CH 3 em 210, CH 4 sem sinal, DIGI no maior entre L e R
        assert len(msg_med["nivel_db"]) == 25
        assert [msg_med["nivel_db"][i] for i in (2, 3, 24)] == [-42, -71, -52]
        assert msg_med["digi"] == [
            normalizar_nivel(190),
            normalizar_nivel(200),
        ]

        # Cliente sai do mixer (ex.: navega para 'cenas')
        ws.send_json({"tipo": "mixer_ativo", "ativo": False})
        time.sleep(0.05)
        # Verifica que o servidor desativou o ouvinte do mixer
        assert not any(getattr(w, "scope", {}).get("client") == getattr(ws, "scope", {}).get("client")
                       for w in api_mod.manager.ouvintes_mixer)



def test_medidores_do_fx_ficam_em_0x29_e_0x2a():
    from painel.servidor.protocolo import IDS_MEDIDORES_FX, IDS_MEDIDORES_LEITURA, eh_id_medidor, id_medidor_fx

    assert IDS_MEDIDORES_FX == [0x29, 0x2A]
    assert [id_medidor_fx(1), id_medidor_fx(2)] == [0x29, 0x2A]
    assert all(eh_id_medidor(i) and i in IDS_MEDIDORES_LEITURA for i in IDS_MEDIDORES_FX)
    for n in (0, 3):
        try:
            id_medidor_fx(n)
        except ValueError:
            continue
        raise AssertionError("FX fora de 1..2 devia dar ValueError")
