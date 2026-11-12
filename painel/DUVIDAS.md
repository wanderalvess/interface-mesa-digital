# Dúvidas e Suposições do Protocolo (Mesa Duonn AXIOS 24S)

Este documento registra todas as suposições, hipóteses técnicas e pendências identificadas durante a implementação das Etapas 1, 2 e 3 do painel de controle. Todas as suposições no código-fonte estão identificadas com o marcador `# TODO-CONFIRMAR`.

---

## 1. Mute: RESOLVIDO em 2026-11-12: `0 = mutado`, `1 = aberto` (veja PROTOCOLO.md)
(texto antigo abaixo, mantido só como histórico)

- **Observação na captura:** O envio registrado no log foi `80 07 03 05dc 0001 89df` ao final do teste de mute no canal 24.
- **Hipótese adotada:** `1` = canal mutado (sem áudio), `0` = canal aberto (com áudio).
- **Ação necessária na mesa real:** Testar com um canal com sinal de áudio e amplificador em volume baixo, alternando 0 e 1 no ID `0x05dc` (canal 24) ou `0x004a` (canal 1), e verificar se o som é interrompido quando o valor for 1.

---

## 2. Solo: Por que um par de IDs por canal (`0x0057` e `0x0058`) com valores 0 e 1200?
- **Observação na captura:** Visto quadro duplo `80 0b 25 0057 VVVV 0058 VVVV` com transição de 1200 para 0.
- **Hipótese adotada:** O solo é ativado com valor 1200 e desativado com 0. Ambos os IDs foram mapeados para cada canal (`BASE + offset` e `BASE + 1 + offset`). No Master, há 4 IDs identificados (`0x0A00`, `0x0A01`, `0x0A6D`, `0x0A6E`).
- **Dúvida:** Qual a função distinta de cada um dos IDs do par?
  - Seria Solo L e Solo R (estéreo)?
  - Seria PFL (Pre-Fade Listen) vs AFL (After-Fade Listen)?
  - Seria controle de estado + sinalização visual (luz de solo)?
- **Ação necessária na mesa real:** Enviar escrita individual para apenas um dos IDs do par e observar o comportamento na tela do app original e na saída de fones.

---

## 3. Relação Fader ↔ Decibéis (dB) e 0 dB Nominal
- **Observação na captura:** Valores de fader variam continuamente de `0` a `1300` (`0x0514`).
- **Hipótese adotada:** `0` representa silêncio total (-infinito dB) e `1300` representa o topo (+10 dB ou similar). O valor `1000` (`0x03E8`) pode corresponder a 0 dB nominal (ganho unitário), mas ainda não está confirmado.
- **Regra de segurança aplicada:** Até calibrarmos a escala real, o painel exibe e manipula os faders em **porcentagem** (0.0% a 100.0%, mapeados linearmente em 0 a 1300), sem exibir valores em dB fictícios.
- **Ação necessária na mesa real:** Posicionar o fader exatamente na marca de 0 dB no app original e ler qual valor binário a mesa transmite no quadro `0x25`.

---

## 4. Pedido e Resposta de Estado Completo ao Conectar (Tipo `0x06`)
- **Observação na captura:** O navegador original envia quadros periódicos tipo `0x06` contendo listas de IDs que deseja monitorar (ex.: `80 09 06 000d 001a 0027 4081`). O batimento de keep-alive é um caso especial com IDs `0000 0000`.
- **Hipótese adotada:**
  - O cliente solicita os parâmetros conhecidos via tipo `0x06` em lotes de IDs na conexão inicial.
  - O simulador responde a essa consulta emitindo quadros tipo `0x25` contendo os pares `(ID, VALOR)`.
- **Dúvida:** A mesa física responde a uma lista de IDs tipo `0x06` com quadros tipo `0x25`, com tipo `0x06` contendo os dados, ou com um despejo contínuo?
- **Ação necessária na mesa real:** Conectar o script `ferramentas/teste_envio.py` enviando `80 09 06 05de 05dc 05da ...` e registrar a resposta exata da mesa.

---

## 5. Confirmação dos Canais 3 a 23 (Fórmula do Passo 62)
- **Confirmado:**
  - Canal 1: ganho `0x0048`, mute `0x004A`, pan `0x004B`, fader `0x004C`, aux1 `0x004D`, solo `0x0057`/`0x0058`.
  - Canal 2: ganho `0x0086` (+62), mute `0x0088` (+62), pan `0x0089` (+62), fader `0x008A` (+62), aux1 `0x008B` (+62), solo `0x0095`/`0x0096` (+62).
  - Canal 24: ganho `0x05DA` (+62*23), mute `0x05DC` (+62*23), fader `0x05DE` (+62*23), aux1 `0x05DF` (+62*23), solo `0x05E9`/`0x05EA` (+62*23).
- **Suposição:** Todos os canais intermediários de 3 a 23 respeitam estritamente a mesma regra aritmética.
- **Ação necessária:** Testar pontualmente os canais 3, 8, 9, 16 e 17 na mesa física.

---

## 6. Controles Homologados e Segunda Rodada de Confirmações (2026-11-12)

### Homologados e Confirmados no Protocolo:
- **Bypass do EQ Master:**
  - IDs `0x0A03` (L) e `0x0A70` (R).
  - Semântica confirmada: **`0 = bypass LIGADO (EQ desligado/fora do caminho)`**, **`1 = EQ ativo`**. `# TODO-CONFIRMAR` removido.
  - A interface exibe "EQ ativo" quando 1 e "EQ desligado (bypass)" quando 0.
- **Chaves de Canal:**
  - Gate (`0x0042 + 62*(n-1)`): `0` = desligado, `1` = ligado.
  - Compressor (`0x005D + 62*(n-1)`): `0` = desligado, `1` = ligado.
  - Fase (`0x0049 + 62*(n-1)`): `1` = normal ("+"), `0` = invertida ("−").
- **Gate de Ruído:**
  - Threshold (`0x0043 + 62*(n-1)`): unidade 1 dB, `valor = -threshold` (80 = -80 dB, 40 = -40 dB, 0 = 0 dB).
  - `# TODO-CONFIRMAR`: Limite de escrita adotado no painel é 0..80 dB. Confirmar se a mesa aceita valores abaixo de -80 dB (ex.: -90 dB ou -infinito).
- **Compressor de Canal:**
  - Attack (`0x005F + 62*(n-1)`): unidade 0,1 ms. Faixa adotada 10..1000 (1,0..100,0 ms) com `# TODO-CONFIRMAR`.
  - Release (`0x0060 + 62*(n-1)`): unidade 0,1 ms. Faixa adotada 100..20000 (10,0..2000,0 ms) com `# TODO-CONFIRMAR`.
  - Threshold (`0x0061 + 62*(n-1)`): magnitude em 0,1 dB com bit 15 indicando sinal negativo (`0x80C8` = -20,0 dB; `0` = 0,0 dB). Faixa adotada: 0 ou `0x8001`..`0x8258` (-60,0..0,0 dB) com `# TODO-CONFIRMAR`.
  - Make-up Gain (`0x0063 + 62*(n-1)`): unidade 0,1 dB, 1200 = 0 dB. Faixa adotada 1080..1320 (-12,0..+12,0 dB) com `# TODO-CONFIRMAR`.
  - Ratio (`0x005E + 62*(n-1)`): `valor = N * 100` para "1 : N" (100 = 1:1, 2024 = 1:20.24, 6000 = ∞). Escrita restrita a 100..2024 e 6000. O ID `0x0062` é ignorado.
- **Atraso (Delay) do Canal:**
  - ID `0x005C + 62*(n-1)` com unidade de 0,1 ms (ex.: 50 = 5,0 ms).
  - `# TODO-CONFIRMAR`: O limite superior adotado no painel é 100,0 ms (valor 1000) por segurança. Confirmar na mesa física se o visor aceita valores maiores (ex.: 200 ms ou 500 ms).
- **Equalizador Paramétrico de Canal (5 Bandas + HP):**
  - Tipo (`0x006A + 4*(b-1)`) e HP Freq (`0x0067 + 62*(c-1)`) tratados como somente leitura.
  - Frequência (`0x006B + 4*(b-1)`): `20` a `20000` Hz; **preserva bit 15 (`0x8000`)** que indica filtro desativado na mesa física.
  - Ganho (`0x006C + 4*(b-1)`): faixa `380` a `620` (-12,0 dB a +12,0 dB; 500 = 0 dB).
  - Q (`0x006D + 4*(b-1)`): faixa `10` a `1000` (0,10 a 10,00; 100 = 1,00).
- **Grupos DCA (1 a 4):**
  - Liga/desliga (`0x0BCB + 9*(k-1)`): `0` = desligado/OFF, `1` = ligado/ON.
  - **Confirmado:** A mesa física NÃO possui botões de mute nem solo em DCA. Não existem IDs de mute/solo de DCA.
  - Fader (`0x0BCC + 9*(k-1)`): faixa `0` a `1300`.
  - Máscara Canais 1..16 (`0x0BCF + 9*(k-1)`): bit `canal - 1`.
  - Máscara Canais 17..24 (`0x0BD0 + 9*(k-1)`): bit `canal - 17`.
- **Grupos de Mute (1 a 4):**
  - Ativar/mutar grupo (`0x0BF1 + 5*(k-1)`): `0` = inativo, `1` = ativo/mutado.
  - Diálogo de confirmação exigido na UI ao ativar para evitar silenciamento acidental durante o culto. A desativação não exige confirmação.
  - Máscara Canais 1..16 (`0x0BF2 + 5*(k-1)`): bit `canal - 1`.
  - Máscara Canais 17..24 (`0x0BF3 + 5*(k-1)`): bit `canal - 17`.

### Pendências Restantes com `# TODO-CONFIRMAR`:
- **Faixas Limite do Compressor e Gate:** Os limites de escrita adotados (-60..0 dB no threshold do comp; 1..100 ms no attack; 10..2000 ms no release; -12..+12 dB no make-up gain; 0..-80 dB no gate threshold) são conservadores e seguros para áudio ao vivo. Devem ser confirmados com a mesa física para validar se a mesa aceita faixas mais amplas.
- **Atraso de Canal:** Limite de 100,0 ms seguro para PA de igreja; confirmar se a mesa permite atrasos maiores.
