# Revisões do Claude no código do Gemini

Estado inicial: 90 testes passavam. Depois da revisão: 92 testes, mesmos critérios de aceite.

## Corrigido
1. **Cenas inventadas** (`cenas.py`): o painel criava "Culto de domingo", "Ensaio" e "Culto de jovens" com faders, ganhos e mutes fictícios, e a meta "Salva domingo, 9h12". Carregar uma delas escreveria valores falsos na mesa real. Agora não cria nenhuma cena de exemplo; só cenas salvas pelo operador. Os arquivos gerados foram apagados.
2. **Medidores falsos** (`web/app.js`): desenhava um nível calculado do fader com `Math.random()`, mostrando sinal onde não há. Agora ficam vazios até decifrarmos os medidores reais (tipo `0x71`).
3. **Desmutar tudo** (`mesa.py`): abria TODOS os canais, inclusive os que o operador já tinha mutado. Agora guarda os mutes antes de "Silenciar tudo" e restaura exatamente; sem um "Silenciar tudo" prévio, não faz nada.
4. **Testes escreviam nos arquivos reais e tentavam falar com a mesa real** (`testes/conftest.py`): rodar os testes com a mesa na rede mandaria comandos de verdade. Agora todos os testes usam arquivos temporários e uma porta local fechada.
5. Textos e IP padrão: "Culto de domingo" fixo no JS removido; IP padrão em `config.json` e `app.js` passou para 192.168.1.1 (cabo).

## Corrigido depois do teste de leitura na mesa real (2026-11-12)
6. **Resposta ao pedido de leitura** passou a ser lida: quadro tipo 0x06 com pares (ID, valor). O simulador agora responde assim também. Teste novo com amostra real.
7. **Estado "lido" x valor inicial**: `ClienteMesa.conhecidos` guarda o que foi lido da mesa; `estado_lido()` só é verdadeiro com fader e mute dos 24 canais e do Master lidos. A conexão perdida limpa o que se sabia. `/api/estado` e o WebSocket informam `estado_lido`.
8. **Salvar cena** é recusado (HTTP 409) enquanto a mesa não foi lida.

## Corrigido depois do teste de mute na mesa real (2026-11-12)
9. **MUTE ESTAVA INVERTIDO.** O código (e o Gemini, seguindo a minha suposição) tratava `1` como mutado. Na mesa real é `0` = mutado e `1` = aberto. Com isso o botão "Silenciar tudo" teria ABERTO todos os canais. Corrigido em `protocolo.py` (constantes `MUTE_MUTADO`/`MUTE_ABERTO`), `mesa.py`, `cenas.py`, `web/app.js` (botões M, mute do master e fluxo do 48 V) e nos testes.
10. **Sem conexão, o painel fingia que o comando funcionou** (atualizava o estado local e mostrava mudança que não aconteceu na mesa). Agora recusa com `MesaDesconectadaError` (HTTP 503 / mensagem de erro no WebSocket) e não altera o estado. Só os testes ligam o modo local.

## Revisão do PIN e das travas (2026-11-12, depois do `PROMPT_GEMINI_PROXIMOS.md`)
11. **CORS aberto com cookies removido** (`api.py`): liberava qualquer site com cookies; uma página maliciosa aberta no celular do operador poderia mandar comandos à mesa. A interface é do mesmo servidor, então não precisa de CORS.
12. **WebSocket recusa origem de outro site** (Origin diferente do Host) e o cookie de sessão passou a `SameSite=Strict`.
13. **`/api/info` pública não mostra mais o IP da mesa** (só com sessão).
14. `/api/mesa/conectar` só aceita IPv4 válido e porta 1..65535; o novo endereço agora vale sem reiniciar o servidor (`mesa.py` recalcula a URI a cada tentativa).
15. O PIN deixou de ir para o log (continua aparecendo no terminal na primeira geração).
Verificado e OK: PIN em tempo constante, bloqueio de 5 erros por 60 s, sessão de 12 h, endpoints e WebSocket protegidos, 48 V desabilitado sem enviar nada, solo só 0/1200, carregar cena exige leitura da mesa.

## Revisão dos medidores reais (2026-11-12, depois do `PROMPT_GEMINI_MEDIDORES.md`)
16. Verificado: pedido só de leitura (tipo 0x06, IDs 0x02..0x0E a cada 100 ms), regra do mapa confirmado (ID = 2 + (canal-1)//2; ímpar = byte baixo, par = byte alto), normalização (byte-181)/(240-181), barras vazias quando desconectado ou sem resposta por 400 ms, nenhum `Math.random`, envio ao navegador só com o Mixer aberto, pico de 2 s e aviso de estouro. 147 testes passam.
17. Pendente: ordem esquerdo/direito do DIGI (marcado `# TODO-CONFIRMAR`) e a escala em dB dos medidores.

## Revisão do pedido de mapeamento (2026-11-12, `PROMPT_GEMINI_MAPEAMENTO.md`) — 158 testes passam
18. Verificado: envios AUX1..8/MAIN L/R/FX1/FX2 na lista permitida (0..1200), EQ da saída escrevendo SEMPRE nos dois lados (L e R = +0x6D), freq/Q/HP/LP/atraso somente leitura, e sequência do 48 V NO SERVIDOR (lê o mute, muta, espera 1 s, liga, espera 3 s, reabre só se estava aberto; desconexão no meio deixa o canal mutado; ligar exige confirmação; se o estado do mute for desconhecido o canal fica mutado).
19. Pendente: o significado do valor do **bypass** do EQ (marcado `TODO-CONFIRMAR`) e as chaves fase, gate e compressor, que dependem da leitura direta (veja PROTOCOLO.md, "A confirmar").

## Ainda a fazer (antes de ligar o painel na mesa real)
- **A interface web ainda mostra os valores iniciais** até a leitura chegar (uma fração de segundo): usar `estado_lido` para desabilitar os controles até lá.
- Carregar cena e Silenciar tudo também deveriam exigir `estado_lido`.
- **Sem senha**: a API escuta em 0.0.0.0 com CORS aberto. Qualquer aparelho na rede da igreja poderia mexer na mesa. Colocar um PIN simples antes de uso real.
- **Medidores reais** (`PROMPT_GEMINI_MEDIDORES.md`) ainda NÃO foram feitos: o Gemini só executou o pedido do PIN e das travas.
- `config.json` guarda o PIN em texto: manter a pasta do painel fora de compartilhamentos.

## Revisão da sessão de 2026-11-13 (design novo, mapeamento com o app nativo, perfis)
1. **Zero do GEQ errado (corrigido):** eu tinha gravado 498 como centro do GEQ. A varredura da mesa real (`ferramentas/varreduras/base.json`) mostra as 30 bandas em **500**; o 498 era a posição do fader no começo do arrasto. "Zerar" gravaria −0,2 dB. Agora 500, faixa 380..620 (mesma escala do EQ do master).
2. **Polaridade do LINK L&R confirmada:** 0x0BF0 = 16 com o LINK ligado (varredura), 0 desligado.
3. **Bloqueio visual de canais nunca funcionou:** `aplicarPermissoesUsuario` procurava `canal-N`, mas as faixas se chamam `canal-strip-N`. Corrigido; agora o canal sem permissão some da tela (o servidor já recusava o comando).
4. **Músico agora só mexe no próprio retorno:** `PERMISSOES_PADRAO["musico"]["canais"]` passou de "*" para [] (usuários já criados não mudam). Teste novo.
5. **O que o perfil não pode usar não aparece:** atalhos (Mixer, Retornos, EQ das saídas, Grupos, Cenas, Mídia) e faixas somem; o servidor continua sendo a barreira de verdade. O botão "Ver como este perfil" só muda a tela (os comandos seguem como administrador).
6. **Novos IDs no painel:** GEQ (30 bandas + ON), Hi-Z dos canais 1 e 2, LINKs somente leitura. Todos existem na varredura da mesa real, então a leitura inicial não trava (`estado_lido` só depende de faders e mutes). Permissões: GEQ exige "equalizador"+"master"; Hi-Z exige "preamp" do canal.
7. **Aparelhos conectados:** `GET /api/conectados` só administrador; mostra nome, perfil, IP e tela, sem senhas nem tokens.
8. **Pontos que continuam abertos:** primeiro teste real do painel na mesa; faixa real do GEQ (limite ±12 dB assumido); cadeia de entrada do CH1/2 e compressor da saída sem mapa; DCA 2–4 (fader/OFF) por extrapolação do passo de 9; o PRE de um envio é o bit 15 da própria palavra do nível, então escrever só o nível volta o envio para POS (o painel ainda não escreve com o bit PRE preservado).
9. **PRE/POS dos envios preservado (corrigido):** `ClienteMesa.definir` agora mantém o bit 15 da palavra do envio AUX/FX quando só o nível muda (teste novo), e a tela mascara o bit (`& 0x7FFF`) ao mostrar o nível. Antes, mexer num envio em PRE o voltaria para POS sem aviso.
10. **Atalho Mixer some** para perfis sem nenhum canal nem Master (ex.: músico).

## Edição de perfis pelo administrador (2026-11-13)
11. **Perfis editáveis:** o modal "Perfis de acesso" agora deixa o administrador ligar/desligar Master, EQ, compressor/gate, ganho/48 V/Hi-Z, grupos de mute, carregar e salvar cenas, e escolher canais (1..24) e retornos (1..8) como "Todos", "Nenhum" ou "Só alguns". Botões Salvar e Restaurar padrão. O perfil Administrador é fixo.
12. **Servidor:** `PUT /api/auth/perfis/{papel}` e `DELETE /api/auth/perfis/{papel}` (só administrador). Validação estrita em `validar_edicao_perfil` (só chaves conhecidas, booleanos de verdade, números inteiros dentro da faixa; "admin" e qualquer outro campo são recusados com 400). `GET /api/auth/perfis` devolve os perfis em vigor, os padrões de fábrica e quais foram personalizados.
13. **Persistência:** `perfis.json` ao lado de `usuarios.json`, gravado de forma atômica (arquivo temporário + `os.replace`; `usuarios.json` passou a gravar assim também). Arquivo com lixo é ignorado campo a campo, voltando ao padrão.
14. **Valendo de verdade:** `criar_sessao` e `verificar_permissao` (logo, API, WebSocket e `validar_permissao_parametro`) usam o perfil editado. Sessões já abertas são atualizadas na hora no servidor; a tela do aparelho se ajusta ao recarregar/entrar de novo. Usuário com ajuste individual (permissões diferentes do padrão do perfil) NÃO segue o perfil editado; quem está igual ao padrão segue.
15. **Segurança:** administrador sempre com acesso total (perfil e permissões forçados); 48 V/preamp só com "preamp" E acesso ao canal; sem eval/innerHTML com dados do usuário na tela nova (só `textContent`).
16. Correção de passagem: `api.py` usava `copy` sem importar (rota `/ws` de estado); import adicionado.
17. Testes novos em `testes/test_perfis_edicao.py` (22 casos). Ainda não conferido visualmente no navegador.

## Telas novas ligadas ao mapeamento (2026-11-13)
20. **Simulador:** valores iniciais coerentes para AUX1..8 (master 0 / mute 1 / comp ON / GEQ 500 ligado / solo 0), DIGI (fader 1183, mute 1), FX1/FX2 (fader 0, mute 1, envios 0), compressor da saída L/R e origem CH1/CH2 = 1. O painel não fica mais com "—" no simulador.
21. **Retornos:** para o AUX selecionado, botão Mutar/Mutado (F+2, 0 = mutado), indicador de solo só leitura (F+12 = 1200), e botão "GEQ e comp." que abre um quadro com GEQ de 15 bandas (Zerar e liga/desliga em F+0xE) e liga/desliga do compressor (F+6) com ratio/attack/release/threshold/ganho somente leitura. O GEQ do Master e o do AUX usam agora o mesmo código (`construirCardGeq`). As abas de AUX que o perfil não pode usar somem.
22. **EQ da saída:** card "Compressor da saída" (liga/desliga escreve 0x09FA e o lado R juntos; demais valores só leitura, convertidos: ratio 100 = 1:1, attack/release em ms, threshold com bit 15 negativo, ganho 1200 = 0 dB). Só aparece para quem tem Master e não aparece quando a tela é aberta como EQ de retorno.
23. **Tela "DIGI e FX"** (atalho no menu lateral, na barra do tablet e na barra de baixo do celular; só perfil com Master): DIGI L e R movem juntos (fader e mute), FX1/FX2 com fader, mute e envios para AUX1..8 em dB.
24. **Origem dos canais 1 e 2** no cartão de preamp do canal (Entrada analógica = 1 | Retorno USB = 0), só com permissão "preamp" do canal.
25. **Correção no servidor:** os envios do FX para os AUX (`envio_aux<k>`) NÃO preservavam o bit 15 (PRE) quando só o nível mudava, porque a regra olhava só os tipos "aux*"/"fx*". Agora preservam (`mesa.definir`), e a faixa desses IDs passou de 0..0x7FFF para 0..1200 (nível), igual aos envios dos canais.
26. **Celular:** o seletor Pós/Pré-fader do master do AUX não envia nada (só muda a aparência); fica escondido em tela estreita para caber mute, solo e GEQ. Continua sem função real; decidir se vira controle de verdade ou é removido.
27. Testes novos em `testes/test_telas_novas_api.py` (46 casos): músico no próprio AUX (200) e em outro (403), perfil sem Master em DIGI/FX/compressor da saída (403), valores fora da faixa (400), somente leitura (400), origem exige preamp, PRE do envio do FX preservado. Verificado no navegador contra o simulador (375, 768, 1440; temas Clássico e Claro): sem rolagem lateral da página, controles novos com 44 px ou mais, console sem erro.

## Regra "o que o perfil não pode fazer nem aparece" — conferência com login real (2026-11-13)
28. **Voluntário (básico) novo padrão:** `master=False` e `cenas_carregar=False` (o fader e o mute do Master exigem "master" no servidor; assim o Voluntário fica só com fader, mute e envios). Rótulo: "Sobe e desce volume e muta. Sem EQ, ganho, cenas nem configurações." Usuários já criados não mudam; o administrador libera o resto no editor de perfis.
29. **B1 Músico:** `auxAtivo` agora vai para o primeiro retorno permitido (ex.: AUX 2) e o fader do AUX master fica desativado sem permissão. **B2:** o clique nas faixas do Master e do Master do AUX não abre mais o canal 1 (`.canal-strip[data-canal]` + ignora cliques em botões). **B3:** botão "EQ Retorno" removido (abria o EQ do Master; "GEQ e comp." já cobre o AUX). **B6:** bloqueio do Master usa `.master-strip` (o `#coluna-master` não existia).
30. **B4 Sistema:** "Conectar à mesa", "Modo Demonstração" e "Mudar endereço" só administrador; "Grupos de mute e de volume" por permissão; "48 V" só com preamp; "Bloquear tela" e "Restaurar ajustes de fábrica" escondidos para todos (só davam aviso).
31. **B5 Leitura:** abre no Mixer em modo SÓ LEITURA (faders e mutes visíveis e `inert`, sem Silenciar tudo, EQ do Master, Cena nem painel do canal). `perfilSomenteLeitura` = perfil sem nenhuma capacidade. Redirecionamento por `garantirViewDoPerfil`; no logout→login a tela inicial do perfil é forçada (acabou a tela em branco). `mudarView` também recusa tela proibida.
32. **B7 capacidades:** Silenciar/Desmutar tudo sem `mute_groups`; EQ do Master sem master+equalizador; Master inteiro sem "master"; Salvar/Renomear/Excluir/Carregar cena por `cenas_salvar`/`cenas_carregar`; aba Grupos de mute sem `mute_groups` e DCA (inclusive o banco "DCA") sem master; tela do canal: ganho, fase, 48 V, origem sem preamp, EQ sem equalizador, Dinâmica sem dinamica, Renomear só admin (clique duplo também), chips DCA/Mute e Copiar/Colar por permissão; tablet/notebook: slider Ganho e 48 V sem preamp, Retorno 1 sem esse retorno.
33. **B8** o WebSocket não reconecta enquanto a tela de login está aberta (e o socket antigo é ignorado após logout/troca de usuário). **B9** `definir`/`definir_suave`/`renomear_canal` no WebSocket com id/valor inválido devolvem erro em vez de exceção. `POST /api/canal/nome` agora exige administrador, igual ao WebSocket. "Restaurar padrão" (e "Excluir usuário") usam modal próprio (`confirmarSimples`, só `textContent`), sem `window.confirm`.
34. Testes: `testes/test_visibilidade_voluntario.py` (padrão do Voluntário, rename só admin, WS com lixo, conferência estática do front) e `front_harness.js` passou a carregar `perfilSomenteLeitura` junto; atualizados `test_front_db_e_visibilidade.py` e `test_api.py`. Conferido no navegador (simulador) como Músico (só AUX 2), Voluntário, Operador, Leitura e Admin em 375, 768 e 1440 px: sem rolagem lateral, console sem erro novo.
35. **Abertos:** Pan, atraso e "Retorno 1" na tela do canal continuam visíveis para o Voluntário porque o servidor permite (se a regra for "só volume e mute", é preciso tirar do servidor também). O seletor Pós/Pré-fader do AUX continua sem função real (item 26). Perfis editados mudam a tela do aparelho só ao recarregar.

36. **Seletor Pós/Pré-fader do master do AUX removido.** Só mudava a aparência e a mesa não tem esse controle por AUX (o PRE/POS que existe é o de cada envio de canal, bit 15 da palavra do envio). Removidos o HTML, o código e o CSS dele.
