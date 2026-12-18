"""Isolamento dos testes (revisão do Claude).

Regra: NENHUM teste pode falar com a mesa real nem gravar nos arquivos reais do
painel (cenas, nomes de canais, cena ativa, config). Sem isto, rodar os testes
com a mesa ligada na rede mandaria comandos de verdade para ela.
"""

from __future__ import annotations

import json

import pytest

from painel.servidor import api as api_mod
from painel.servidor import cenas as cenas_mod
from painel.servidor.mesa import ClienteMesa


@pytest.fixture(autouse=True)
def isolar_painel(tmp_path, monkeypatch):
    # Config apontando para uma porta local fechada: o cliente nunca alcança a mesa real.
    cfg = tmp_path / "config.json"
    cfg.write_text(
        json.dumps(
            {
                "mesa": {"ip": "127.0.0.1", "porta": 9},
                "servidor_web": {"host": "127.0.0.1", "porta": 8000},
                "pin": "123456",
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(api_mod, "ARQ_CONFIG", cfg)
    monkeypatch.setattr(api_mod, "ARQ_CANAIS", tmp_path / "canais.json")
    monkeypatch.setattr(api_mod.gerenciador_auth, "arq_config", cfg)
    api_mod.gerenciador_auth.limpar_tentativas()
    # Painel "recém-instalado" (CI, sem usuarios.json) nasce com admin provisório e bloqueia o login até definir o PIN.
    # Os testes comuns partem de um painel já configurado; o primeiro acesso tem seus próprios testes.
    for u in api_mod.gerenciador_auth.usuarios.values():
        u.pop("provisorio", None)

    # Cenas em pasta temporária e cena ativa em arquivo temporário.
    pasta = tmp_path / "cenas"
    pasta.mkdir()
    monkeypatch.setattr(cenas_mod, "ARQ_ESTADO_CENA_ATIVA", tmp_path / "cena_ativa.txt")
    monkeypatch.setattr(api_mod.gerenciador_cenas, "dir_cenas", pasta)
    api_mod.gerenciador_cenas.cena_ativa = None
    # Presets do usuário em arquivo temporário.
    monkeypatch.setattr(api_mod.gerenciador_presets, "arquivo", tmp_path / "presets.json")
    # Macros em arquivo temporário e sem "desfazer" herdado de outro teste.
    monkeypatch.setattr(api_mod.gerenciador_macros, "arquivo", tmp_path / "macros.json")
    api_mod.gerenciador_macros.ultimo_desfazer = None
    # Registro de alterações só em memória e vazio em cada teste.
    from painel.servidor.auditoria import GerenciadorAuditoria
    monkeypatch.setattr(api_mod, "gerenciador_auditoria", GerenciadorAuditoria(None))
    # Monitor pessoal começa vazio em cada teste (código, pedidos e músicos ficam em memória).
    from painel.servidor.monitor import GerenciadorMonitor
    monkeypatch.setattr(api_mod, "gerenciador_monitor", GerenciadorMonitor(api_mod.gerenciador_auth))
    # Só nos testes o cliente sem conexão pode atualizar o estado local (em produção recusa).
    monkeypatch.setattr(ClienteMesa, "permitir_estado_local", True)
    # Os testes não pedem a página HTTP da mesa (a conferência de modelo tem testes próprios).
    monkeypatch.setattr(ClienteMesa, "verificar_modelo", False)
    # Os testes não usam o sidecar Node.js (handshake + keepalive do firmware 1.0.3+).
    monkeypatch.setattr(ClienteMesa, "usar_sidecar", False)
    yield
