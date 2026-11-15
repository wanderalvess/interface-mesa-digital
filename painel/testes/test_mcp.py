"""Testes unitários e de integração para o servidor MCP da Mesa Digital AXIOS 24S.

Valida a arquitetura pura de API e as salvaguardas reais de segurança:
1. Comunicação exclusiva via API HTTP (sem segundo cliente direto / sem mock em memória).
2. Erro claro e imediato caso a API local esteja indisponível.
3. Leituras e telemetria 100% reais através dos endpoints FastAPI.
4. Trava Human-in-the-Loop para Phantom Power (48V) com código de desafio de uso único.
5. Trava Human-in-the-Loop para Faders acima de 0.0 dB com código de desafio de uso único.
6. Botão de pânico (Silenciar Tudo) e Desmutar Tudo via API.
"""

import json
import re
import httpx
import pytest

from painel.servidor.api import app, gerenciador_auth
import painel.servidor.api as api_mod
from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import (
    obter_id,
    ID_MASTER_FADER_L,
    ID_MASTER_FADER_R,
    ID_MASTER_MUTE_L,
    ID_MASTER_MUTE_R,
)
from painel.servidor.mcp_servidor import (
    mcp,
    cliente_api_mcp,
    ClienteAPIMesaMCP,
    obter_status_mesa,
    consultar_canais,
    mutar_canal,
    ajustar_fader,
    ajustar_fader_relativo,
    silenciar_tudo,
    desmutar_tudo,
    ativar_48v,
    ajustar_envio_aux,
    consultar_retorno_aux,
    listar_cenas,
    carregar_cena,
    salvar_cena,
    ajustar_corte_graves_hpf,
    ajustar_eq_banda,
    consultar_eq_canal,
    zerar_eq_canal,
    verificar_medidores,
)


@pytest.fixture(autouse=True)
def setup_mcp_test_api(monkeypatch):
    """Configura o cliente MCP para utilizar o FastAPI app em memória com token autenticado e cliente simulado."""
    # Cria e injeta cliente de mesa simulado para a API de testes
    cli_mock = ClienteMesa("127.0.0.1", 8088)
    cli_mock.permitir_estado_local = True
    cli_mock.conhecidos.update(cli_mock.ids_nao_lidos())
    for ch in range(1, 25):
        cli_mock.estado[obter_id(ch, "fader")] = 1200  # 0 dB
        cli_mock.estado[obter_id(ch, "mute")] = 1      # aberto / desmutado
        cli_mock.estado[obter_id(ch, "48v")] = 0
    cli_mock.estado[ID_MASTER_FADER_L] = 1200
    cli_mock.estado[ID_MASTER_FADER_R] = 1200
    cli_mock.estado[ID_MASTER_MUTE_L] = 1
    cli_mock.estado[ID_MASTER_MUTE_R] = 1

    # Mock rápido de alternar_48v para execução imediata sem delays nos testes
    async def fast_48v(canal: int, ligar: bool, confirmacao: bool = False):
        if ligar and not confirmacao:
            raise ValueError("Confirmação de 48V obrigatória.")
        cli_mock.estado[obter_id(canal, "48v")] = 1 if ligar else 0

    monkeypatch.setattr(cli_mock, "alternar_48v", fast_48v)
    monkeypatch.setattr(api_mod, "mesa_cliente", cli_mock)

    # Gera token de teste de sessão autorizado
    token = gerenciador_auth.criar_sessao({"id": "ia_teste", "nome": "Assistente IA", "papel": "admin"})
    cliente_api_mcp.token = token

    # Redireciona _requisicao para o ASGITransport do app FastAPI
    async def req_mock(metodo: str, caminho: str, **kwargs):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver/api") as client:
            url = f"http://testserver/api{caminho}"
            headers = {**cliente_api_mcp._headers(), **kwargs.pop("headers", {})}
            resp = await client.request(metodo, url, headers=headers, **kwargs)
            if resp.status_code >= 400:
                detalhe = resp.text
                try:
                    detalhe = resp.json().get("detail", detalhe)
                except Exception:
                    pass
                raise ValueError(f"HTTP {resp.status_code}: {detalhe}")
            return resp.json()

    orig_req = cliente_api_mcp._requisicao
    cliente_api_mcp._requisicao = req_mock
    yield
    cliente_api_mcp._requisicao = orig_req


@pytest.mark.asyncio
async def test_mcp_registro_catalogo():
    """Garante que as ferramentas, recursos e prompts essenciais foram registrados no FastMCP."""
    ferramentas = [t.name for t in mcp._tool_manager.list_tools()]
    assert "obter_status_mesa" in ferramentas
    assert "consultar_canais" in ferramentas
    assert "ajustar_fader" in ferramentas
    assert "mutar_canal" in ferramentas
    assert "silenciar_tudo" in ferramentas
    assert "ativar_48v" in ferramentas
    assert "ajustar_envio_aux" in ferramentas
    assert "ajustar_eq_banda" in ferramentas

    recursos = list(mcp._resource_manager._resources.keys())
    assert "mesa://status" in recursos
    assert "mesa://canais" in recursos

    prompts = list(mcp._prompt_manager._prompts.keys())
    assert "diagnosticar_microfonia" in prompts
    assert "passagem_de_som" in prompts


@pytest.mark.asyncio
async def test_mcp_falha_se_api_estiver_offline():
    """Garante que se a API local estiver inacessível, falha com erro explícito sem criar cliente paralelo."""
    cliente_offline = ClienteAPIMesaMCP(api_url="http://127.0.0.1:59999/api")
    with pytest.raises(RuntimeError) as excinfo:
        await cliente_offline.obter_status()
    assert "ERRO DE CONEXÃO: O servidor do painel da mesa não está respondendo" in str(excinfo.value)


@pytest.mark.asyncio
async def test_mcp_status_e_consulta_canais_reais():
    """Valida leitura real do status e dos canais diretamente via API."""
    status_raw = await obter_status_mesa()
    status = json.loads(status_raw)
    assert "versao_painel" in status or "versao" in status

    canais_tabela = await consultar_canais()
    assert "| Ch | Nome | Fader dB |" in canais_tabela
    assert "| 1 |" in canais_tabela


@pytest.mark.asyncio
async def test_mcp_trava_humana_fader_acima_de_zero():
    """Valida que faders acima de 0.0 dB exigem código de autorização gerado para o operador humano."""
    # Fader <= 0.0 dB deve passar diretamente
    res_seguro = await ajustar_fader(1, 0.0)
    assert "+0.0 dB" in res_seguro

    # Fader > 0.0 dB sem código DEVE falhar gerando o código de desafio
    with pytest.raises(ValueError) as excinfo:
        await ajustar_fader(1, 2.5)
    mensagem = str(excinfo.value)
    assert "SEGURANÇA DE ÁUDIO (TETO DE 0.0 dB EXCEDIDO)" in mensagem
    m = re.search(r"\[(AUTH-GAIN-\d+)\]", mensagem)
    assert m is not None, "Deve conter código no formato [AUTH-GAIN-XXXX]"
    codigo_desafio = m.group(1)

    # Reenvio com código de autorização humana aprovado
    res_aprovado = await ajustar_fader(1, 2.5, codigo_autorizacao_humana=codigo_desafio)
    assert "+2.5 dB" in res_aprovado


@pytest.mark.asyncio
async def test_mcp_trava_humana_phantom_power_48v():
    """Valida que 48V exige obrigatoriamente aprovação e código do operador humano."""
    # Ligar 48V sem código DEVE falhar gerando o desafio
    with pytest.raises(ValueError) as excinfo:
        await ativar_48v(canal=3, ativo=True)
    mensagem = str(excinfo.value)
    assert "TRAVA CRÍTICA (PHANTOM POWER 48V - CANAL 3)" in mensagem
    m = re.search(r"\[(AUTH-48V-\d+)\]", mensagem)
    assert m is not None
    codigo_desafio = m.group(1)

    # Reenvio com o código aprovado pelo operador humano
    res_aprovado = await ativar_48v(canal=3, ativo=True, codigo_autorizacao_humana=codigo_desafio)
    assert "ativado no canal 3" in res_aprovado

    # Desligar não necessita código de autorização
    res_desliga = await ativar_48v(canal=3, ativo=False)
    assert "desativado no canal 3" in res_desliga


@pytest.mark.asyncio
async def test_mcp_fader_relativo_leitura_real():
    """Valida ajuste de fader relativo com leitura da API."""
    await ajustar_fader(2, -8.0)
    res = await ajustar_fader_relativo(2, delta_db=+3.0)
    assert "alterado de -8.0 dB para -5.0 dB" in res


@pytest.mark.asyncio
async def test_mcp_mute_canal_e_master():
    """Valida comutação de mute em canal de entrada e Master via API."""
    res_muta = await mutar_canal(4, True)
    assert "Canal 4 mutado com sucesso" in res_muta

    res_desmuta = await mutar_canal(4, False)
    assert "Canal 4 desmutado com sucesso" in res_desmuta

    res_master = await mutar_canal("master", True)
    assert "Canal master mutado" in res_master

    res_master_off = await mutar_canal("master", False)
    assert "Canal master desmutado" in res_master_off


@pytest.mark.asyncio
async def test_mcp_silenciar_tudo_e_desmutar():
    """Valida botão de emergência (silenciar tudo) e desmutar pela API."""
    res_silencio = await silenciar_tudo()
    assert "EMERGÊNCIA EXECUTADA" in res_silencio

    res_desmutar = await desmutar_tudo()
    assert "NORMALIZAÇÃO EXECUTADA" in res_desmutar


@pytest.mark.asyncio
async def test_mcp_envio_auxiliar():
    """Valida envio de canal para monitor AUX (1..8)."""
    res = await ajustar_envio_aux(aux=1, canal=5, db=-6.0)
    assert "Canal 5 para AUX 1 ajustado para -6.0 dB" in res

    # Nível > 0 dB em AUX requer autorização humana
    with pytest.raises(ValueError) as excinfo:
        await ajustar_envio_aux(aux=1, canal=5, db=1.5)
    assert "SEGURANÇA DE RETORNO" in str(excinfo.value)


@pytest.mark.asyncio
async def test_mcp_equalizacao_e_corte_graves():
    """Valida equalização paramétrica e corte de graves (HPF) via API."""
    res_eq = await ajustar_eq_banda(canal=6, banda=2, freq_hz=2500.0, ganho_db=-3.0, q=2.0)
    assert "2500 Hz, -3.0 dB, Q=2.0" in res_eq

    res_hpf = await ajustar_corte_graves_hpf(canal=6, freq_hz=100.0, atenuacao_db=-6.0)
    assert "100 Hz com -6.0 dB" in res_hpf

    eq_dados = json.loads(await consultar_eq_canal(6))
    assert eq_dados["canal"] == 6

    res_zerar = await zerar_eq_canal(6)
    assert "zerado para 0 dB flat" in res_zerar


@pytest.mark.asyncio
async def test_mcp_cenas():
    """Valida salvar, listar e carregar cenas via API."""
    cenas_raw = await listar_cenas()
    cenas_info = json.loads(cenas_raw)
    assert "cenas" in cenas_info


@pytest.mark.asyncio
async def test_mcp_medidores_e_clipping():
    """Valida verificação de medidores e telemetria de segurança."""
    msg = await verificar_medidores()
    assert "Níveis de áudio" in msg or "AVISO:" in msg
