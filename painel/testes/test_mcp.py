"""Testes unitários e de integração para o servidor MCP da Mesa Digital AXIOS 24S.

Valida:
- Catálogo de ferramentas (Tools), recursos (Resources) e prompts (Prompts).
- Regras de segurança de áudio:
  * Teto de fader em 0.0 dB (bloqueio sem confirmação).
  * Trava de Phantom Power 48V (bloqueio sem confirmação).
  * Botão de emergência / silenciar tudo e normalização.
- Roteamento e envio para monitores auxiliares (AUX 1..8).
- Equalização e corte de graves (HPF).
- Telemetria de medidores e diagnóstico de microfonia.
"""

import json
import pytest

from painel.servidor.mcp_servidor import (
    mcp,
    controlador_mcp,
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


@pytest.mark.asyncio
async def test_mcp_registro_catalogo():
    """Garante que as ferramentas, recursos e prompts essenciais foram registrados."""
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
async def test_mcp_status_e_consulta_canais():
    """Valida retorno do status da mesa e tabela de canais."""
    status_raw = await obter_status_mesa()
    status = json.loads(status_raw)
    assert "total_canais" in status
    assert status["total_canais"] == 24

    canais_tabela = await consultar_canais()
    assert "| Ch | Nome | Fader dB |" in canais_tabela
    assert "| 1 |" in canais_tabela


@pytest.mark.asyncio
async def test_mcp_fader_seguranca_teto_zero_db():
    """Garante que faders acima de 0.0 dB são bloqueados sem confirmação explícita."""
    # Fader <= 0.0 dB deve ser permitido
    res = await ajustar_fader(1, 0.0)
    assert "+0.0 dB" in res

    res_neg = await ajustar_fader(1, -10.0)
    assert "-10.0 dB" in res_neg

    # Fader > 0.0 dB sem confirmação DEVE lançar ValueError
    with pytest.raises(ValueError) as excinfo:
        await ajustar_fader(1, 3.0, confirmar_acima_de_zero=False)
    assert "ultrapassa o teto de segurança de 0.0 dB" in str(excinfo.value)

    # Com confirmação explícita DEVE ser aceito
    res_conf = await ajustar_fader(1, 3.0, confirmar_acima_de_zero=True)
    assert "+3.0 dB" in res_conf


@pytest.mark.asyncio
async def test_mcp_fader_relativo():
    """Valida ajuste de fader relativo com salvaguarda."""
    await ajustar_fader(2, -6.0)
    res = await ajustar_fader_relativo(2, delta_db=+2.0)
    assert "-4.0 dB" in res

    # Tentativa de incremento que ultrapassa 0.0 dB sem confirmação
    with pytest.raises(ValueError):
        await ajustar_fader_relativo(2, delta_db=+10.0, confirmar_acima_de_zero=False)


@pytest.mark.asyncio
async def test_mcp_mute_canal_e_master():
    """Valida comutação de mute em canal de entrada e na saída master."""
    res_muta = await mutar_canal(3, True)
    assert "Canal 3 mutado com sucesso" in res_muta

    res_desmuta = await mutar_canal(3, False)
    assert "Canal 3 desmutado com sucesso" in res_desmuta

    res_master = await mutar_canal("master", True)
    assert "Canal master mutado" in res_master

    res_master_off = await mutar_canal("master", False)
    assert "Canal master desmutado" in res_master_off


@pytest.mark.asyncio
async def test_mcp_trava_phantom_power_48v():
    """Garante que 48V não pode ser ativado sem o parâmetro confirmar=True."""
    # Tentativa de ligar 48V sem confirmação DEVE falhar
    with pytest.raises(ValueError) as excinfo:
        await ativar_48v(4, ativo=True, confirmar=False)
    assert "Proteção Phantom Power 48V" in str(excinfo.value)

    # Com confirmação, liga com sucesso
    res_ligar = await ativar_48v(4, ativo=True, confirmar=True)
    assert "ativado no canal 4" in res_ligar

    # Desligar não necessita confirmação
    res_desligar = await ativar_48v(4, ativo=False)
    assert "desativado no canal 4" in res_desligar


@pytest.mark.asyncio
async def test_mcp_silenciar_tudo_e_desmutar():
    """Valida botão de emergência (silenciar tudo) e desmutar."""
    res_silencio = await silenciar_tudo()
    assert "EMERGÊNCIA" in res_silencio

    res_desmutar = await desmutar_tudo()
    assert "NORMALIZAÇÃO" in res_desmutar


@pytest.mark.asyncio
async def test_mcp_envio_auxiliar():
    """Valida envio de canal para monitor AUX (1..8) com limite seguro."""
    res = await ajustar_envio_aux(aux=1, canal=5, db=-5.0)
    assert "Canal 5 para AUX 1 ajustado" in res

    # Nível > 0 dB em AUX requer confirmação
    with pytest.raises(ValueError):
        await ajustar_envio_aux(aux=1, canal=5, db=2.0, confirmar_acima_de_zero=False)

    info_aux = await consultar_retorno_aux(1)
    dados = json.loads(info_aux)
    assert dados["aux"] == 1
    assert any(c["canal"] == 5 for c in dados["canais_ativos"])


@pytest.mark.asyncio
async def test_mcp_equalizacao_e_corte_graves():
    """Valida equalização paramétrica e corte de graves (HPF)."""
    # Ajusta banda paramétrica
    res_eq = await ajustar_eq_banda(canal=6, banda=2, freq_hz=3000.0, ganho_db=-4.5, q=2.5)
    assert "3000 Hz, -4.5 dB, Q=2.5" in res_eq

    # Corte de graves (HPF)
    res_hpf = await ajustar_corte_graves_hpf(canal=6, freq_hz=120.0, atenuacao_db=-6.0)
    assert "120 Hz com -6.0 dB na Banda 1" in res_hpf

    # Consulta EQ
    eq_dados = json.loads(await consultar_eq_canal(6))
    assert eq_dados["canal"] == 6
    assert eq_dados["bandas"][0]["freq_hz"] == 120

    # Reseta EQ
    res_zerar = await zerar_eq_canal(6)
    assert "zerado para 0 dB" in res_zerar


@pytest.mark.asyncio
async def test_mcp_verificar_medidores():
    """Valida telemetria de VU meters e alerta de clipping."""
    res = await verificar_medidores()
    assert "Níveis de áudio operando dentro da margem de segurança" in res


@pytest.mark.asyncio
async def test_mcp_cenas():
    """Valida salvar, listar e carregar cenas via MCP com transição suave."""
    from painel.servidor.cenas import GerenciadorCenas

    nome_teste = "Cena_Teste_MCP_Unit"
    gc = GerenciadorCenas()

    try:
        # Salva nova cena
        res_salvar = await salvar_cena(nome_teste, "Snapshot teste unitario MCP")
        assert "salva com sucesso" in res_salvar

        # Lista cenas
        cenas_raw = await listar_cenas()
        assert nome_teste in cenas_raw

        # Carrega cena
        res_carregar = await carregar_cena(nome_teste)
        assert f"Cena '{nome_teste}' carregada com sucesso" in res_carregar
    finally:
        gc.excluir_cena(nome_teste)
