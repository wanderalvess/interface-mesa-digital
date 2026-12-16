# Documentação do projeto

| Arquivo | O que é |
|---|---|
| [`../PROTOCOLO.md`](../PROTOCOLO.md) | Protocolo da mesa (IDs, escalas, calibrações). Fonte da verdade. |
| [`ROTEIRO_ANTES_DO_CULTO.md`](ROTEIRO_ANTES_DO_CULTO.md) | Teste de 15 minutos antes do culto. |
| [`TESTE_PAINEL_NA_MESA.md`](TESTE_PAINEL_NA_MESA.md) | Primeiro teste completo do painel na mesa. |
| [`O_QUE_FALTA.md`](O_QUE_FALTA.md) | **Lista única do que realmente falta** (o que depende da mesa, o que não, decisões suas). Comece por aqui. |
| [`COMO_LANCAR_E_ATUALIZAR.md`](COMO_LANCAR_E_ATUALIZAR.md) | Como lançar uma versão e como atualizar o PC da igreja com o instalador (só troca o programa). |
| [`CHECKLIST_DIA_DA_ATUALIZACAO.md`](CHECKLIST_DIA_DA_ATUALIZACAO.md) | Passo a passo do dia de atualizar o firmware da mesa (antes, durante, depois, e o que fazer se der errado). |
| [`TESTE_PENDENCIAS_PROTOCOLO.md`](TESTE_PENDENCIAS_PROTOCOLO.md) | Teste guiado (~35 min): atraso da saída, compressor da saída, gate, GEQ, medidores. |
| [`TESTE_EFEITOS_ROTEAMENTO_RTA.md`](TESTE_EFEITOS_ROTEAMENTO_RTA.md) | Teste guiado, parte 2: efeitos, TAP TEMPO, cenas da mesa, RTA e roteamento. |
| [`../painel/docs/ROTEIRO_CORTE.md`](../painel/docs/ROTEIRO_CORTE.md) | Como trocar o front antigo pelo novo na igreja, com a lista de paridade. |
| [`../painel/docs/PLANO_FRONT_B.md`](../painel/docs/PLANO_FRONT_B.md) | Plano e andamento da migração do front (Vite + TypeScript + Preact). |
| [`../painel/DUVIDAS.md`](../painel/DUVIDAS.md) | Suposições que o código ainda faz (`TODO-CONFIRMAR`). |
| [`ARQUITETURA_DESKTOP_E_SERVICO.md`](ARQUITETURA_DESKTOP_E_SERVICO.md) | Aplicativo desktop, auto-start e Wi-Fi. |
| [`PLANO_CONTINGENCIA_SEM_PC.md`](PLANO_CONTINGENCIA_SEM_PC.md) | Operar sem o PC ligado. |
| [`PLANO_DESENVOLVIMENTO.md`](PLANO_DESENVOLVIMENTO.md) | Fases e planejamento. |
| [`PLANO_MCP_CONTROLE_IA.md`](PLANO_MCP_CONTROLE_IA.md) | Controle por IA (MCP): plano e travas. Já implementado em `painel/servidor/mcp_servidor.py`. |
| [`BRIEFING_PROJETO_SOM_IGREJA.md`](BRIEFING_PROJETO_SOM_IGREJA.md) | Contexto da igreja. |
| [`COBERTURA_FUNCOES.md`](COBERTURA_FUNCOES.md) | Funções da mesa x o que o painel controla, só mostra ou ainda falta. |
| [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md), [`DESIGN_NOVO_BASE.md`](DESIGN_NOVO_BASE.md) | Design: tokens, temas e pesquisa. |
| [`historico/gemini/`](historico/gemini/) | Prompts antigos usados com o Gemini (histórico). |

Outras pastas: `painel/` (servidor e telas; `painel/frontend` é o front novo), `ferramentas/` (scripts de captura, mapeamento e design), `dados/` (calibrações e logs brutos de captura), `design/` (boards de design), `software-original/` (app e firmware do fabricante), `painel/REVISOES.md` (histórico de revisões do código).
