# Prompt para o Gemini / Antigravity — Controles do canal, EQ do canal, DCA e grupos de mute

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.

---

Você vai liberar no painel (`painel/`) os controles que acabaram de ser confirmados na mesa real. Leia antes: `painel/REVISOES.md` e, no `PROTOCOLO.md`, as seções "Chaves do canal — CONFIRMADAS", "CONFIRMAÇÕES GUIADAS" (atraso, EQ do canal, DCA, grupos de mute), "MUTE CONFIRMADO", "CALIBRAÇÃO DO FADER". Telas: `design/Canal.dc.html`, `design/Grupos.dc.html`. **Não invente IDs nem unidades.** O que o PROTOCOLO.md marcar como "a confirmar" ou "não identificado" fica fora ou somente leitura.

## Tarefas (uma por vez, testes ao fim de cada uma)

1. **Chaves do canal** (ID do canal 1 + `62*(n-1)`): **gate `0x42`** (1 = ligado), **compressor `0x5D`** (1 = ligado), **fase `0x49`** (1 = normal "+", 0 = invertida "−"). Liste na lista permitida (0/1), leia na conexão e mostre na tela do canal como chaves com estado claro ("Gate: ligado", "Fase: normal"). Escrita só pela chave, com confirmação visual, sem `alert()`. Cuidado com a fase: o rótulo na tela é "Normal" / "Invertida", não "ligado/desligado".
2. **Atraso do canal** (`0x5C`, **unidade 0,1 ms**: 10,0 ms = 100): mostre em ms com 1 casa decimal. **Faixa de escrita 0..100 (0 a 10,0 ms): é o máximo real do app da mesa (confirmado).** Não aceite mais que 100. Botões − / + de 0,1 ms e 1 ms, e campo numérico.
3. **EQ paramétrico do canal**: 5 bandas, IDs `0x6A+4(b-1)` (tipo, somente leitura), `0x6B+4(b-1)` (frequência), `0x6C+4(b-1)` (ganho), `0x6D+4(b-1)` (Q). **Frequência** = `valor & 0x7FFF` Hz, e o **bit 15 ligado = filtro desligado**: ao escrever uma frequência, **preserve o bit 15 atual** (não ligue nem desligue filtro por aqui). Faixa de frequência 20..20000 Hz. **Ganho** = `(valor-500)/10` dB, escrita limitada a -12..+12 dB (380..620). **Q** = `valor/100`, escrita limitada a 0,10..10,00 (10..1000) com `# TODO-CONFIRMAR`. Corta-graves (HP): freq no ID `0x67` (+off), somente leitura por enquanto. Curva desenhada com os valores lidos (sem simulação) como na tela de EQ da saída.
4. **DCA** (globais): DCA `k` (1..4) base `0x0BCB + 9*(k-1)` (**CORRIGIDO**): **+1 fader** (mesma escala dos faders: dB = (valor-1200)/10, faixa 0..1300), **+4 máscara dos canais 1..16** (bit `canal-1`), **+5 máscara dos canais 17..24** (bit `canal-17`), **+0 liga/desliga do DCA** (1 = ligado). Tela de grupos (`design/Grupos.dc.html`): ver e marcar/desmarcar canais em cada DCA e mover o fader do DCA. **Escrita da máscara: leia o valor atual, mude só o bit do canal e grave** (read-modify-write, no servidor, com trava para dois cliques seguidos). **A mesa NÃO tem mute nem solo de DCA** (só o botão OFF/ON e o fader): não crie botões de mute/solo do DCA.
5. **Grupos de mute** (globais): grupo `k` (1..4) base `0x0BF1 + 5*(k-1)` (**CORRIGIDO**): **+0 ATIVAR o grupo** (1 = ativo, os canais do grupo ficam mutados), **+1 máscara dos canais 1..16**, **+2 máscara dos canais 17..24** (mesma regra de bits e do read-modify-write). **Ativar o grupo muta os canais dele: peça confirmação** ("Isto vai mutar os canais do grupo") e mostre o estado atual.
6. **Testes**: IDs na lista permitida e faixas; fase usa 1 = normal; máscaras: marcar o canal 9 num DCA mexe só no bit 8 de `0x0BCF + ...`; read-modify-write não perde bits vizinhos; frequência preserva o bit 15; ganho fora de 380..620 recusado; simulador atualizado.

## Regras
- Nunca conecte à mesa real. Não remova o isolamento de `conftest.py`. Sem CDN. Não altere `PROTOCOLO.md`, `design/`, `ferramentas/`. Dúvidas vão em `painel/DUVIDAS.md`.
- Os 158 testes atuais devem continuar passando. Atualize `painel/README.md`. O Claude vai revisar.
