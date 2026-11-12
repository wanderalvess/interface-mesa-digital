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
