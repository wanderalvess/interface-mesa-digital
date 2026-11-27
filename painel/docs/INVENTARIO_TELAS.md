# Inventário das telas do front antigo (Fase 0 — F0.4)

Fonte: `painel/web/index.html`, `painel/web/app.js` e `painel/servidor/api.py` em 2026-11-26.
Serve de checklist de paridade para o corte (F6.1): cada linha só é marcada quando a tela nova faz o mesmo.

## Telas

| Tela (`data-view`) | Elemento em `index.html` | Quem vê (`perfilPodeVer`) | Observações para o porte |
|---|---|---|---|
| `mixer` | `view-mixer` (l.224) | canais próprios, ou master, ou perfil só-leitura | Faders, M/S, ganho, pan, abas por faixa, master, 48 V. Envia `mixer_ativo` ao entrar/sair (liga os medidores) |
| `canal` (detalhe) | `view-canal` (l.391) | tem canais | Ganho, fase, atraso, gate, compressor, envios, nome do canal, copiar/colar ajustes |
| `retornos` | `view-retornos` (l.703) | tem retornos | Mix dos AUX 1–8 |
| `meu_retorno` | `view-meu-retorno` (l.796) | tem retornos | Mix pessoal do músico no próprio AUX; usa escala de envio 0–1200 |
| `digifx` | `view-digifx` (l.838) | master | DIGI e retornos FX |
| `media` | `view-media` (l.851) | master | Player da mesa (`comando_media`); códigos ainda sem calibração |
| `cenas` | `view-cenas` (l.1190) | carregar ou salvar cenas | Listar, salvar, carregar, renomear, apagar |
| `sistema` | `view-sistema` (l.1213) | todos | Autostart, info, usuários e perfis (admin), novidades, conectados |
| `eq_saida` | `view-eq-saida` (l.1427) | master **e** equalizador | EQ + GEQ da saída, bypass, atraso, HP/LP |
| `eq_canal` | `view-eq-canal` (l.1565) | canais **e** equalizador | 5 bandas, curva, zerar ganhos |
| `medicao` | `view-medicao` (l.1694) | **só administrador** | RTA e sweep (`/api/medicao/*`) |
| `grupos` | `view-grupos` (l.1758) | master ou grupos de mute | DCA e grupos de mute; ativar grupo pede confirmação |
| login | `tela-login-pin` (l.48) | — | Usuário/senha e PIN; lembrar dispositivo 30 dias. **Piloto da Fase 3** |

Fora do escopo (ficam como estão): `emergencia.html`, `web/ajuda/`.

Perfil que não vê nada de canal/retorno/master é o "leitura": `perfilSomenteLeitura` abre o Mixer só para olhar. Tela inicial por perfil: `viewInicialDoPerfil` (ordem mixer, retornos, digifx, grupos, cenas, media, senão sistema).

## Tipos de mensagem do WebSocket (`/ws`)

Front → servidor (`enviarComando`): `definir` (77 usos), `comando_media`, `dca_alternar_canal`, `dca_limpar`, `mute_group_alternar_canal`, `mute_group_limpar`, `silenciar_tudo`, `desmutar_tudo`, `renomear_canal`, `eq_canal_zerar_ganhos`, `mixer_ativo`, `tela_ativa`.
Servidor aceita ainda (hoje sem uso no front): `definir_suave`, `48v`, `eq_zerar_ganhos`, `dca_liga`, `mute_group_ativar`, `carregar_cena`, `salvar_cena`, `modo_demo`, `escutar_medidores`.

Servidor → front (`msg.tipo`): `estado_inicial`, `mudanca`, `status_conexao`, `estado_lido`, `erro`.

## Rotas REST usadas pelo front
`/api/login`, `/api/logout`, `/api/auth/me`, `/api/auth/perfis` (+ `/{papel}`), `/api/usuarios` (+ `/{id}`), `/api/cenas` (+ `/{nome}`, `/carregar`, renomear), `/api/mesa/conectar`, `/api/mesa/modo-demo`, `/api/info`, `/api/novidades`, `/api/conectados`, `/api/canal/48v`, `/api/canal/{n}/eq/zerar-ganhos`, `/api/eq/master/zerar-ganhos`.
O token vai por cabeçalho `Authorization: Bearer` ou pelo cookie `session_token`; o servidor aceita os dois.

## Pontos de atenção para a Fase 2
1. **O front duplica o mapa de IDs do protocolo**: são 50 constantes `BASE_*`/`ID_*` no topo do `app.js` mais as funções que montam IDs (`obterId...`). A fonte da verdade é `servidor/protocolo.py`. No front novo, o ideal é o servidor expor esse mapa (rota nova, por exemplo `/api/protocolo/ids`) e o front só consumir. Evita os dois lados divergirem.
2. **Funções de dB** a portar com os mesmos casos de teste de `test_front_db_e_visibilidade.py`: `faderParaDbTexto`, `envioParaDbTexto` (máscara do bit PRE, satura em 1200), `eqGanhoParaDbTexto`.
3. **Permissões** a portar: `perfilPodeVer`, `perfilSomenteLeitura`, `viewInicialDoPerfil`, `garantirViewDoPerfil`.
4. Regra de projeto: nenhum nível em porcentagem na tela (há teste que varre o texto procurando `%` ligado a nível).

## Bugs achados pelo linter na Fase 0 (já corrigidos)
- `valorParaDbTexto` não existia: a tela **Meu retorno** quebrava ao mostrar o dB dos envios e do master do AUX. Trocado por `envioParaDbTexto`.
- `atualizarCanalVisual` não existia: **colar ajustes** do canal lançava erro depois de enviar os comandos. A linha foi removida; `atualizarTelaCanal` já atualiza a tela.
- Botão **zerar ganhos do EQ do canal** chamava `/api/canais/{n}/eq/zerar` (404 silencioso). Corrigido para `/api/canal/{n}/eq/zerar-ganhos`.

## Defeito conhecido que fica no front antigo (não corrigido)
`conectarWebSocket` trata `evento.code === 1008` como sessão expirada, mas o servidor fecha o `/ws` antes de aceitar (handshake recusado) e o navegador só enxerga 1006. Com token inválido o front antigo reconecta para sempre. O front novo resolve conferindo `/api/auth/status` quando a conexão cai (ver `PLANO_FRONT_B.md`, Fase 2). O antigo sai de cena no corte (F6).
