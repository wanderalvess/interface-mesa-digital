# Prompt para o Gemini / Antigravity — Novos controles mapeados (envios, EQ da saída)

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.

---

Você vai ampliar o painel (`painel/`) com os controles que acabamos de mapear na mesa real. Leia antes: `painel/REVISOES.md`, e no `PROTOCOLO.md` as seções "MAPEAMENTO GUIADO (2026-11-12)", "MUTE CONFIRMADO", "CALIBRAÇÃO DO FADER" e "CALIBRAÇÃO DO GANHO". Veja também `design/Retornos.dc.html`, `design/EqSaida.dc.html` e `design/Canal.dc.html`. **Não invente IDs, faixas nem unidades: use só o que está no PROTOCOLO.md e marque `# TODO-CONFIRMAR` no que estiver marcado como "a confirmar".**

## Tarefas (uma por vez, rodando os testes ao fim de cada uma)

1. **Envios por canal na lista permitida** (`protocolo.py`): para cada canal 1..24, `AUX 1..8` (`0x4D + (k-1) + 62*(n-1)`), `MAIN L` (`0x55 + off`), `MAIN R` (`0x56 + off`), `FX 1` (`0x59 + off`), `FX 2` (`0x5A + off`). Faixa 0..1200. **O AUX 1 já existe: não duplique.** Exponha em `obter_id(canal, "aux2")... ("main_l") ("fx1")`. Inclua na leitura inicial e nas cenas. Mostre os envios em **porcentagem (valor/1200)** até medirmos a escala em dB (a relação com dB dos envios NÃO foi medida).
2. **Tela de Retornos** funcionando com dados reais (conforme `design/Retornos.dc.html`): escolher AUX 1..8 e ver/ajustar o envio de cada canal àquele retorno. Respeite a trava `estado_lido`, o PIN e o limite de taxa. Mostre o nome do retorno como "AUX n" (o usuário renomeia depois).
3. **EQ da saída MAIN L/R** (`design/EqSaida.dc.html`): IDs em `PROTOCOLO.md` ("EQ da saída MAIN L"). MAIN R = MAIN L + `0x006D`, e o app da mesa mantém L e R ligados, então **escreva sempre nos dois lados** (ID e ID+0x6D). Implemente:
   - **Leitura** de freq, ganho e Q das 7 bandas, HP, LP, bypass e atraso. Frequência = `valor & 0x7FFF` Hz; ganho = `(valor - 500) / 10` dB; Q = `valor / 100`.
   - **Escrita** apenas de: **ganho das bandas** (limite de -12 a +12 dB, ou seja 380..620), **bypass** (0/1) e botão **Zerar ganhos** (volta os 7 ganhos a 500). **Frequência, Q, HP, LP e atraso ficam somente leitura** por enquanto (o bit 15 da frequência e a unidade do atraso não estão confirmados).
   - Gráfico da curva com os 7 pontos e HP/LP, desenhado no navegador só com os valores lidos (sem simulação). Aviso fixo: "mexa com o volume baixo".
4. **Testes**: cada nova ID na lista permitida e dentro da faixa; ganho de EQ fora de 380..620 recusado; escrita sempre nos dois lados (L e R); frequência/Q/HP/LP/atraso recusados na escrita; simulador atualizado com esses IDs.

5. **48 V (agora confirmado: ID `0x0041 + 62*(n-1)`, `1` = ligado, `0` = desligado).** Habilite o botão do modal de 48 V (`design/Confirma48.dc.html`) só quando a caixa "Confirmo que o microfone é condensador" estiver marcada, e execute no SERVIDOR (não no navegador) a sequência: ler o mute atual do canal (`0x004A + off`); mutar o canal (`0`); esperar 1 s; ligar o 48 V (`1`); esperar 3 s; reabrir o canal (`1`) **só se estava aberto antes**. **Desligar o 48 V (`0`) não pede confirmação** e também muta o canal por 1 s antes. Se a mesa desconectar no meio, deixe o canal MUTADO. O estado do 48 V aparece na tela do canal (leitura). Testes com o simulador, incluindo a ordem exata dos comandos e a falha no meio.

## NÃO implementar agora (faltam confirmações)
Fase, gate, compressor, atraso de entrada, EQ do canal, DCA e grupos de mute. Deixe os botões desabilitados com a explicação "disponível depois da confirmação".

## Regras
- Nunca conecte à mesa real. Não remova o isolamento de `conftest.py`. Sem CDN. Não altere `PROTOCOLO.md`, `design/`, `ferramentas/`. Dúvidas vão em `painel/DUVIDAS.md`.
- Todos os testes atuais (147) devem continuar passando. Atualize `painel/README.md`. O Claude vai revisar.
