# Mapeamento restante do protocolo da mesa (2026-12-14)

Sessão de levantamento. Parte 1 é análise offline das fotos `ferramentas/varreduras/*.json` contra o que `painel/servidor/protocolo.py` conhece. Os resultados dos testes na mesa entram na parte 3 (se não houver, a parte 3 diz por quê).

## 1. Inventário offline (sem mexer na mesa)

Foto de base: `base.json` (4095 IDs, `0x0001..0x0FFF`). O painel conhece (e permite escrever) **1701** desses IDs; os outros **2394** não têm nome no painel. Comparando as 23 fotos que existem, só uns poucos IDs desconhecidos mudaram sozinhos ou em testes (listados abaixo); o resto é constante.

### 1.1 O que o painel já cobre
Canais 1..24 (ganho, mute, pan, fader, envios AUX/MAIN/FX, solo, 48 V, Hi-Z, gate, fase, atraso, compressor, EQ 5 bandas, HP), DIGI (parcial), Master L/R (fader, mute, EQ 7 bandas, GEQ 15 bandas, atraso, compressor, bypass), AUX 1..8 (fader, mute, GEQ, compressor), FX1/FX2 (fader, mute, envios), DCA 1..4, grupos de mute 1..4, origem USB dos CH1/CH2, LINK, medidores (canais, DIGI, AUX), mídia.

### 1.2 IDs que a mesa devolve e o painel não conhece, por região

| Região (IDs) | Tamanho | Valores na foto base | O que parece ser | Estado |
|---|---|---|---|---|
| `0x0001..0x003F` | 63 | medidores + ruído | blocos de medidor (já mapeados: canais, DIGI, AUX; `0x002F`, `0x0029`, `0x002A` sem dono; `0x0033` ruído) | em outra sessão (medidor) |
| Canal `+0x04` (`0x0044` + 62·(n−1)) | 24 | sempre 128 | entre o limiar (`0x43`) e o ataque (`0x45`) do gate: **faixa/"range" do gate** (F1 da lista) | **candidato forte**, não testado |
| Canal `+0x1B` (`0x005B`) | 24 | sempre 1 | entre o envio FX2 (`0x5A`) e o atraso (`0x5C`) | desconhecido |
| Canal `+0x22` (`0x0062`) | 24 | sempre 0 | entre o limiar (`0x61`) e o ganho (`0x63`) do compressor: provável **joelho (knee)** ou auto | **candidato**, não testado |
| Canal `+0x24..+0x29` (`0x0064..0x0066`, `0x0068`, `0x0069`) | 5×24 | 1, 1, 20, 21, 20600 | cadeia do HP/LP (liga, inclinação, frequências) | **outra sessão (HP/LP)**: não mexer |
| Hi-Z `+0x00` (`0x0040`) dos canais 3..24 | 22 | 0 | só CH1/CH2 têm Hi-Z; o resto é lixo | ignorar |
| `0x0610..0x0618` | 9 | `0x612`=1, `0x613`=80, `0x614`=128, `0x615`=3, `0x616`=2 | **gate do DIGI** (liga `0x612`, limiar `0x613`, "range" `0x614`, ataque, decay…) | desconhecido (tela do DIGI no app) |
| `0x0626..0x062B`, `0x062D..0x0656` (e o espelho `0x0664..0x0669`, `0x066B..0x068B`) | 6+42 (×2) | `0x62D`=1, `0x62E`=100, `0x630`=5000… | **compressor, EQ (HP/LP + 4 bandas) e atraso do DIGI** L e R | desconhecido; o painel esconde |
| `0x068D`, `0x068F..0x0690` e equivalentes dos AUX 2..8 | 3 por AUX | 1, 0, 1 | borda do bloco do AUX (entre mute, compressor e GEQ) | desconhecido |
| `0x069C..0x06BE` (35) e as 7 cópias (+`0x6D`) até `0x09B9` | 35×8 | 1, 20, 32964, 21, 20600… | **HP, LP e EQ paramétrico dos AUX 1..8** | **outra sessão (EQ dos AUX)** |
| `0x06C0..0x06F6` (3 de cada 4) e cópias | 14 bandas ×3 ×8 | 100, 7, freq | **bandas do GEQ dos AUX** (tipo/Q/freq) e do Master (`0x0A25..0x0A5E`, `0x0A92..0x0ACB`) | tipos/Q ocultos, só o ganho é usado; baixa prioridade |
| `0x0ACD..0x0ADE` | 18 | 100,100,1200,0,0,0,1000,800,1200… | cabeçalho antes das tabelas USB (níveis/atrasos?) | desconhecido |
| `0x0ADF..0x0AEE` | 16 | 1..16 | **USB, tabela 1** (16 entradas ou saídas), identidade | candidato (F6) |
| `0x0AEF..0x0AFE` | 16 | 1..16 | **USB, tabela 2**, identidade | candidato (F6) |
| `0x0AFF..0x0B1E` | 32 | sempre 50 | 32 valores "50" (as barras "INPUT 50%" / "REC 50%" do app?) | desconhecido |
| `0x0B1F`, `0x0B20` | 2 | 1, 1 | origem do CH1 e CH2 (**já no painel**) | feito |
| `0x0B21..0x0B2E` | 14 | 1 | continuação da origem (CH3..CH16)? 16 canais = os 16 de retorno USB | candidato, **não escrever sem confirmar** |
| `0x0B2F..0x0B48` | 26 | 1..26 | SYSTEM > INPUT (mapeamento) | candidato (F6) |
| `0x0B49..0x0B52` | 10 | 1..10 | SYSTEM > OUTPUT (AUX1..8 + L/R) | candidato (F6) |
| `0x0B5D`, `0x0B5E`, `0x0B8A`, `0x0B8B` | 4 | 1200 | envios do FX1/FX2 para MAIN (L/R)? | desconhecido |
| `0x0B61..0x0B7F`, `0x0B8E..0x0BAA` | 31+29 | 1, 1, 20, 32964, 21, 20600, bandas… | **processamento do retorno FX1 e FX2** (HP/LP, 4 bandas de EQ, gate/compressor) | desconhecido |
| `0x0BAB..0x0BCA` | 32 | 0 (e `0x0BBF`=1) | cauda do FX2 / reservado | desconhecido |
| `0x0BCD..0x0BEE` (buracos nos DCA) | ~22 | 0 | mute/solo/etc. do DCA que **o app não tem** (confirmado: DCA só tem OFF/ON e fader) | sem uso |
| `0x0BF4..0x0C02` (buracos nos grupos de mute) | ~6 | 0 | máscaras dos DIGI/FX/AUX nos grupos de mute? (ver 1.4) | desconhecido |
| `0x0C03..0x0C67` | 101 | quase tudo 0 | **tipo e parâmetros do FX** (mudou depois do AX Control: `0x0C13`=3, `0x0C19`=9, `0x0C2C`=2; `0x0B7B` 1→9, `0x0B7D` 78→50) | **candidato forte a FX1/FX2** |
| `0x0C68..0x0C77` | 12 | mídia + medidores | mídia (já mapeado: `0x0C68`, `0x0C72..0x0C76`) | feito |
| `0x0C7B..0x0DBB` (tabelas de 5 em 5 IDs) | ~250 | 1..16, 78, 30, 50, 35, 25, 80 | tabelas de **16 presets de efeito** (idx 1..16 + parâmetros típicos de reverb: 30 ms, 50 %…); `0x0C7C` mudou 0→30 junto com o tipo | **candidato forte**: presets/parâmetros dos efeitos |
| `0x0DBC..0x0FFF` | ~580 | 0 | vazio (ou reservado para cenas/sistema) | ignorar |

(Valores de `base.json`. "Candidato" = hipótese de leitura pelo padrão dos valores, nenhum foi escrito.)

### 1.3 IDs desconhecidos que já mudaram em alguma foto
Entre `base` e as fotos de 2026-12-13/14, além dos medidores, do ruído `0x0033` e dos IDs que os testes alteraram de propósito, mudaram (sem que ninguém tenha mexido neles pela mesa durante esses testes):
- `0x00A7`, `0x0123`, `0x0161`, `0x019F`, `0x01DD` (LP de canais 4, 5, 6, 7, 8) e `0x0160` (21→23): frequência/tipo de LP, mudou entre a foto de 27/11 e a de 13/12. Outra sessão (HP/LP) cuida.
- `0x0627`, `0x062E`, `0x063B`, `0x063C`, `0x0643`, `0x0644`, `0x0647` (+ espelho `0x0664`, `0x0666`, `0x066C`, `0x0679`, `0x067A`, `0x0681`, `0x0682`, `0x0685`): processamento do **DIGI** (EQ e compressor) com valores diferentes da foto de base: alguém mexeu no DIGI pelo AX Control ou pelo app depois de 27/11. Isto confirma que `0x0610..0x0690` é o processamento do DIGI.
- `0x0B7B` 1→9, `0x0B7D` 78→50, `0x0C13` 0→3, `0x0C19` 1→9, `0x0C2C` 0→2, `0x0C7C` 0→30: **todos de efeito** (FX1/FX2), mudaram na foto `ax_depois` (depois de uma sessão com o AX Control) e ficaram assim. É a melhor pista de onde mora o tipo do efeito.

### 1.4 Atribuição de DCA / grupos de mute
Máscaras do DCA já estão no painel (`+3`/`+4` com CH1..24; o app também mostra DIGI L+R, FX1, FX2 e AUX1..8 nos bits 8..15 do byte alto, conforme PROTOCOLO.md). Os grupos de mute têm 5 IDs por grupo (`+0` ativar, `+1`/`+2` máscaras) e sobram 2 por grupo (`0x0BF4..0x0BF5`, `0x0BF9..0x0BFA`, `0x0BFE..0x0BFF`, `0x0C03..0x0C04`) que valem 0: provável máscara de DIGI/FX/AUX. Confirmar só pelo app.

### 1.5 Do que o app original tem (strings do `axios24s.wasm`)
Telas: SYSTEM (NETWORK, RESET, LOCK, **RECORD**, PHONES, LANGUAGE, VERSION, INPUT/OUTPUT CHANNEL MAPPING, FACTORY, FW_VER), SCENE, COPY, MUTE GROUP, PHANTOM GROUP, SIGNAL (WHITE NOISE, PINK NOISE, SINE WAVE), **EFFECT** com os tipos REVERB ROOM / HALL / PLATE / GATE, ECHO DELAY / ECHO REPEAT, MOD.DELAY, TAP DELAY, CHORUS, FLANGE, PHASER, TREMOLO, DISTORTION, PITCH CHANGE, SYMPHONIC, VOCAL DOUBLER, VOCAL ECHO1/2, GATE REVERB, e parâmetros REVERB PREDELAY / DELAY / DECAY / DURATION / RATIO, DEPTH, TAP. Também **"CHANNEL TO REC IN"** e **"REC OUT TO CHANNEL"** (`REC1`, `PLAY`, `REC OUT`, "linein to sd card"): é a seleção de entrada/saída do gravador/USB, que a sessão anterior achava que não existia no app (ela olhou o SYSTEM mas só viu INPUT/OUTPUT mapping; o RECORD é um item à parte do menu SYSTEM e **nunca foi aberto**).

## 2. Método dos testes
Cadeado `D:\Temp\mesa_lock` pego antes. Em cada teste: foto antes (`mr_base`), **um** controle mudado pelo app original (Chrome headless controlado por Playwright, tela 1280×600, clique com 250 ms), app fechado, 12 s de espera, foto depois (`ferramentas/varredura.py`), `diff_varreduras.py`, depois o controle devolvido e conferido. Fotos novas: `ferramentas/varreduras/mr_*.json`.

## 3. Resultados dos testes na mesa (2026-12-14)

### 3.1 USB Out = SYSTEM > RECORD (RESOLVIDO)
O app original **tem** a tela: SYSTEM > RECORD (a sessão anterior não abriu esse botão). Duas abas:
- **REC IN** ("CHANNEL TO REC IN"): matriz REC1..REC16 (linhas) × fontes CH1..CH24, L, R (colunas), botão APPLY e RECOVER. É o que a USB **grava** (saída USB para o PC).
- **REC OUT** ("REC OUT TO CHANNEL"): REC1..REC16 (reprodução vinda do PC) → canal CH1..CH24.

IDs (identidade de fábrica = REC n ↔ CH n):
| Tabela | IDs | Valor | Prova |
|---|---|---|---|
| REC IN (fonte de cada REC n) | `0x0ADF + (n−1)` (n=1..16) | 1..24 = CH1..24, **25 = L**, (26 = R, por analogia, não visto) | REC16 → L, APPLY: `0x0AEE` 16 → **25**; devolvido a 16 |
| REC OUT (canal de cada REC n) | `0x0AEF + (n−1)` | 1..24 = canal | REC16 → CH24, APPLY: `0x0AFE` 16 → **24**; devolvido a 16 |

Só mudou o ID esperado (mais o ruído `0x0033`). Mesa devolvida ao estado original e conferida por foto (`mr_fx1_chorus` já mostra `0x0AEE`/`0x0AFE` = 16). **Consequência:** a gravação "silenciosa" de 14/12 se explica: no padrão a USB grava CH1..CH16 **de entrada** (pré-fader, antes de qualquer mixagem); música no DIGI (canais 25/26) não entra. Para gravar o mix, pôr REC1 = L e REC2 = R (valores 25 e 26) no REC IN. Não sei se a escrita direta nesses IDs (sem o botão APPLY) já vale ou se o APPLY manda outra coisa (não capturei o quadro); **confirmar antes de escrever pelo painel**. A origem do CH1/CH2 (`0x0B1F`, `0x0B20`) e os `0x0B21..0x0B2E` seguem sem teste.

### 3.2 Efeitos FX1/FX2 (MAPEADO, escrita ainda não testada)
Tela: DIGI-FX > tocar em FX1 ou FX2. 16 tipos por efeito, 2 parâmetros por tipo, TAP (só em delays).
| O que | FX1 | FX2 | Observação |
|---|---|---|---|
| Tipo | `0x0B7B` (1..16) | `0x0BA8` (**17..32**) | FX1 9=DELAY2 → 13=CHORUS mudou `0x0B7B` 9→13; FX2 1→TAP DELAY mudou `0x0BA8` 17→32 |
| Parâmetro 1 | `0x0B7C` | `0x0BA9` | CHORUS: 25 = "FREQUENCY 25 Hz"; REVERB: 30 = PREDELAY 30 ms; DELAY2/TAP DELAY: 30 = "ECHO DELAY 150 ms" (**unidade 5 ms**) |
| Parâmetro 2 | `0x0B7D` | `0x0BAA` | REVERB HALL 78 = DURATION 7,8 s; DELAY2 50 = REPEAT 50 %; CHORUS 50 = DEPTH 50 % |
| Espelho do tipo (índice 1..16) | `0x0C19` | `0x0C1A` | muda junto |

Lista FX1: 1 REVERB HALL, 2 REVERB ROOM, 3 REVERB PLATE, 4 REVERB VOCAL1, 5 REVERB VOCAL2, 6 VOCAL ECHO1, 7 VOCAL ECHO2, 8 DELAY1, 9 DELAY2, 10 MOD.DELAY, 11 REVERB GATE, 12 PITCH CHANGE, 13 CHORUS, 14 PHASER, 15 FLANGE, 16 TREMOLO. Lista FX2: 1 REVERB HALL … 9 DELAY2 (iguais ao FX1 até o 9), 10 EARLY REF., 11 GATE REVERB, 12 VOCAL DOUBLER, 13 FLANGE, 14 SYMPHONIC, 15 DISTORTION, 16 TAP DELAY. (Os rótulos dos parâmetros mudam por tipo; no FX2 TAP DELAY o app escreve "FREQUENCY" no lugar de "ECHO DELAY", provável defeito do app.)

Tabelas de parâmetros guardados por tipo: FX1 em `0x0C7B + 5(n−1)` (`[n, p1, p2, …]`, ex.: n=1 → 30/78, n=13 → 25/50, n=3 → 8/80); FX2 em `0x0D1C + 5(n−1)`. Ao trocar o tipo a mesa carrega os valores guardados do tipo novo e grava os do tipo antigo (`0x0C7C` e `0x0D1D` mudam sozinhos; `0x0D1D` oscilou 0/30/21/29: tratar como ruído). Mexer em `0x0C7B..0x0DBB` não é preciso.
Teste de parâmetro: FX2 REVERB PREDELAY 30→19 ms pelo app (selecionar a caixa e arrastar o fader da direita): só `0x0BA9` 30→19 mudou; devolvido a 30 (foto sem diferença). Faixas (mín/máx de cada parâmetro por tipo) **não medidas**. Estado final: FX1 = DELAY2 150 ms 50 %, FX2 = REVERB HALL 30 ms / 7,8 s (como estavam).
**Escrever direto nesses IDs pelo painel não foi testado**; precisa de teste guiado (FX1 tipo 9→13→9 e `0x0B7C`) antes de virar tela.

### 3.3 Gerador de sinal SIGNAL (MAPEADO; gerador desligado, modo ruído branco ficou selecionado)
Bloco `0x0ACD..0x0ADE` antes das tabelas USB: valores de fábrica `0x0ACD`=100, `0x0ACE`=100, `0x0ACF`=1200, `0x0AD0..0x0AD2`=0, `0x0AD3`=1000, `0x0AD4`=800, `0x0AD5..0x0ADE`=1200 (×10). Leitura: `0x0AD3` = frequência em Hz (1 kHz), `0x0AD4` = volume (800 → −40,0 dB, mesma conta do fader), `0x0AD5..0x0ADE` = 10 níveis (AUX1..8, L, R). **WHITE NOISE → `0x0AD2` 0→1** (provavelmente `0x0AD0`/`0x0AD1` = senoide/ruído rosa, não confirmado). Nenhum destino (AUX/LEFT/RIGHT) estava marcado, então não saiu som.
**Estado final (corrigido depois do reinício da mesa):** o botão "OFF" da tela SIGNAL é na verdade o **liga/desliga geral** (vira "ON" azul): `0x0AD1` = 1 liga o gerador (e acende todos os destinos AUX1..8, LEFT e RIGHT por padrão), 0 desliga. `0x0AD2` = 1 é o modo ruído branco selecionado (`0x0AD0` provável senoide/rosa, não visto). Tentei "restaurar" tocando no botão e **liguei o gerador sem querer por alguns segundos** (ruído branco −40 dB em todos os destinos, sem amplificadores ligados); toquei de novo e conferi `0x0AD1` = 0 (desligado). Sobra só `0x0AD2` = 1 (ruído branco continua *selecionado*, mas desligado; só emite se alguém ligar). Fotos `mr_pos_reboot`, `mr_final`, `mr_final2`.

### 3.4 Fica para depois (e por quê)
| Item | Por quê |
|---|---|
| **PHANTOM GROUP** (4 grupos: pertinência de canal + botão ON) | só olhei a tela (nenhum membro marcado, botões ALL ON/ALL OFF). Mexer liga 48 V (regra: não mexer). IDs prováveis no bloco zerado `0x0C03..0x0C67` (101 IDs) ou `0x0BEC..0x0BEE`; precisa de teste com você olhando o LED e CH24 mutado. |
| Atribuição de DIGI/FX/AUX nos DCA e grupos de mute | máscaras já documentadas para DCA; os 2 IDs extras por grupo de mute (`0x0BF4..0x0C04`) valem 0. Teste simples pelo app, não feito por falta de tempo/mesa travada. |
| `0x0044` (gate "range"?), `0x0062` (joelho do compressor?), `0x005B` | por canal, valores fixos; testar no CH24 pela tela GATE/COMP do app (arrastar o range/knee e comparar). Não feito. |
| Processamento do DIGI (`0x0610..0x0690`) e dos retornos FX (`0x0B61..0x0B7F`, `0x0B8E..0x0BAA`) | HP/LP, EQ 4 bandas, gate, compressor: mesma estrutura do DIGI já conhecida em parte; pelo app. Não feito. |
| Medidor de FX, EQ/HP/LP dos AUX | outras sessões. |
| REC IN com L/R (mix na USB), `0x0B21..0x0B2E` (origem CH3..16), INPUT/OUTPUT (`0x0B2F..0x0B52`) | pedem teste com som (PC gravando) ou mexem no caminho do sinal; não escrever sem confirmar pelo app. |
| SIGNAL: modos PINK/SINE e destinos | travou antes (3.5); cuidado: o botão OFF/ON liga o som em todos os destinos. |
| Cenas da mesa (12), RTA da mesa | região provável `0x0DBC..0x0FFF` é toda 0; precisam de captura da tela SCENE (não mexer: salvar apaga a cena) e do RTA (as strings do app não trazem RTA). Não feito. |

### 3.5 Incidente: a porta 8088 parou de aceitar conexão
Depois de 9 conexões do app + 9 varreduras seguidas (≈ 12 s entre elas, num total de ~15 min), o app deixou de conectar (ícone de Wi-Fi vermelho) e o Python recebe `ConnectionRefused` na 8088, enquanto a porta 80 (página da mesa) responde. É o mesmo travamento descrito em 05/12; resolvido pelo usuário desligando e ligando a mesa. Não havia Chrome/Node meu rodando nem conexão aberta deste PC. **O cadeado `D:\Temp\mesa_lock` também desapareceu enquanto eu o segurava** (alguém o removeu); recriei-o. Lição: no máximo ~6 reconexões por rodada, esperar mais de 12 s, e não usar o app e o Python em sequência rápida.

## 4. Resumo do que foi descoberto
1. **USB Out = SYSTEM > RECORD**: `0x0ADF..0x0AEE` (REC IN, fonte de cada REC1..16; 25 = L) e `0x0AEF..0x0AFE` (REC OUT, canal de destino). Prova por escrita no REC16.
2. **Efeitos**: tipo `0x0B7B` (FX1, 1..16) e `0x0BA8` (FX2, 17..32); parâmetros `0x0B7C/0x0B7D` e `0x0BA9/0x0BAA`.
3. **Gerador de sinal**: bloco `0x0ACD..0x0ADE` (freq `0x0AD3`, volume `0x0AD4`, modo em `0x0AD0..0x0AD2`).
4. Tabelas de roteamento INPUT/OUTPUT continuam hipótese.

## 5. PHANTOM GROUP (2026-12-14, pertinência mapeada; ON não testado)
Tela SYSTEM > PHANTOM GROUP: 4 grupos, cada um com os 24 canais para marcar e um botão ON; mais ALL ON / ALL OFF. Testei **só marcar canais** (sem apertar ON, nenhum amplificador ligado); o 48 V do CH24 (`0x05D3`) ficou em 0 em todas as fotos.
| Teste | Mudou |
|---|---|
| Grupo 1 + CH24 | `0x0C08` 0 → 128 |
| Grupo 2 + CH24 e CH1 | `0x0C0A` 0 → 1 (CH1), `0x0C0B` 0 → 128 (CH24) |
Layout (mesmo desenho das máscaras do DCA): grupo k (1..4): **`0x0C07 + 3(k−1)` = máscara dos canais 1..16** (bit canal−1) e **`0x0C08 + 3(k−1)` = canais 17..24** (bit canal−17). O ID anterior de cada grupo (`0x0C06 + 3(k−1)`, ou seja `0x0C06`, `0x0C09`, `0x0C0C`, `0x0C0F`) é o provável **botão ON do grupo**; **não foi testado porque ligaria 48 V** nos canais do grupo. Grupo 3 e 4 por analogia (não testados). Tudo devolvido: foto final sem diferença nesses IDs (`mr_ph_fim`).
Para testar o ON com segurança: CH24 mutado, nada ligado nele, você olhando o LED/48 V na mesa, grupo 1 com só o CH24; escrever/ligar, conferir `0x05D3` = 1 e desligar. Preciso do seu OK para isso.
Nota: durante este teste outra sessão mexeu nos efeitos (`0x0B7B`, `0x0B7C`, `0x0B7D`, `0x0C19`, `0x0C7D`, `0x0C81`); esses diffs não são meus e não os revertei.

## 6. Rodada final (2026-12-14, depois do reinício da mesa)
- **Cenas da mesa (só olhei):** SYSTEM > SCENE mostra "Local Scene" 1..12, todas sem nome ("1)".."12)", provavelmente vazias), com RENAME, CALL, SAVE, IMPORT, EXPORT. Nada foi tocado (salvar apaga a cena). Nenhum ID de cena apareceu na varredura (a região `0x0DBC..0x0FFF` é só zero): a cena deve ser gravada na memória interna da mesa e chamada por comando próprio, não por ID. Pendente: capturar o tráfego ao tocar CALL numa cena (muda a mesa inteira, então só com você presente).
- **Grupos de mute: pertinência de DIGI, FX1/FX2, AUX1..8, LEFT e RIGHT** (a tela tem esses botões além dos 24 canais). Grupo 4, marcando DIGI, FX1, AUX8 e LEFT (sem apertar MUTE): `0x0C02` 0→**1792** (bits 8..10 = DIGI L/R e FX1), `0x0C03` 0→**24** (bits 3 e 4 = AUX8 e LEFT). Layout, igual ao dos DCA: por grupo k, `+1` = CH1..16, `+2` = CH17..24 (bits 0..7) + DIGI (bits 8..9) + FX1 (10) + FX2 (11) + AUX1..4 (12..15), `+3` (`0x0BF4 + 5(k−1)`, ex.: `0x0C03` no grupo 4) = AUX5..8 (bits 0..3) + LEFT (4) + RIGHT (5). Grupos de mute: base `0x0BF1 + 5(k−1)`. Devolvido visualmente (botões todos cinza); a foto de conferência não saiu porque a porta 8088 travou de novo (ver abaixo). Mesma estrutura vale, por analogia, para a pertinência dos DCA e dos grupos de phantom (`0x0C09`/`0x0C0C`.. só CH1..24 testados).
- **Canal, IDs `0x0044`, `0x005B`, `0x0062`:** a tela do CH24 (GATE: ON, RESET, THRESHOLD, ATTACK, DECAY, HOLD; COMP: ON, RESET, GAIN, THRESHOLD, RATIO, ATTACK, RELEASE) **não tem** range do gate nem joelho do compressor, então não há como mexer nesses IDs pelo app: provavelmente reservados. Fecha F1 "range": **não existe no app**. Não testei por escrita direta (proibido em ID desconhecido).
- **Medidor de redução de ganho (GR) do compressor:** a tela do COMP do CH24 tem um medidor vermelho de GR (escala 0..−30 dB) ao lado do gráfico: existe leitura na mesa; falta achar o ID (F10), com sinal acima do limiar.
- **REC1=L / REC2=R sem APPLY:** cliquei REC1→L sem apertar APPLY, mas a porta 8088 travou antes da foto de conferência, então **não sei** se a seleção sem APPLY grava. Ao fechar o app a seleção não aplicada deve se perder (conferir `0x0ADF` = 1 na próxima leitura). Pendente.
- **Incidente 2:** a 8088 voltou a recusar conexão depois de cerca de 10 conexões em ~20 min (mesmo padrão). A mesa precisa ser desligada e ligada de novo antes do próximo teste. Cadeado liberado.
- **Fica pendente / proibido:** ON dos grupos de phantom e qualquer 48 V; PINK/SINE e destinos do SIGNAL; REC IN com L/R de verdade; CALL de cena.

## 7. Compressor do AUX, atraso do AUX, REC IN e HP/LP no 1.0.3 (2026-12-19)

Feito com o app oficial (Chrome sem tela, só pela alça do fader), uma conexão por vez, AUX 7 (sem uso). Mesa devolvida e conferida por varredura (`s4` igual a `r2`, só o ruído `0x2005`).

- **Compressor do AUX (F = 0x068C + 0x6D·(AUX−1); AUX 7: F = 0x091A):** `F+7` ratio **100..4000** (100 = 1:1, 140 = 1:1,4, 4000 = Infinity), `F+8` attack **1..10000** (0,1 ms; 10000 = 1000,0 ms), `F+9` release **50..50000** (0,1 ms; 5,0 ms a 5000 ms), `F+10` threshold **0 a −80,0 dB** (bit 15 = negativo: 33568 = 0x8320 = −80,0), `F+11` ganho **1200..1400** (0 a +20,0 dB). As mesmas faixas do compressor do canal no 1.0.3. O painel ainda tem esses cinco IDs como somente leitura: dá para liberar a escrita.
- **Detector PEAK/RMS do AUX = bit 6 da palavra de modo `F+3`** (AUX 7: `0x091D`, 0 = PEAK, 64 = RMS). A mesma palavra guarda limiter (bit 7), ceiling (bits 8..12) e subgrupo (bit 13). O painel já grava a palavra inteira (0..0x3FFF), então só falta o botão.
- **Atraso do AUX:** máximo **400 (40,0 ms)** (`0x091F` chegou a 400 ao arrastar o fader até o topo; o app mostra "40.0mS"). Não é 10 ms como no MAIN. Painel corrigido para 0..400.
- **USB, REC IN (SYSTEM > RECORD):** clicar nas células **não envia nada** (só marca em laranja). O botão **APPLY grava os 16 IDs `0x0ADF..0x0AEE`** de uma vez, REC n = valor da fonte (1..24 = canais, **25 = L, 26 = R**). Teste: REC1 = L e REC2 = R gravou `0x0ADF` = 25 e `0x0AE0` = 26. O botão **RECOVER grava a identidade** (REC n = n) nos mesmos 16 IDs. Voltei ao padrão por RECOVER e conferi por varredura. **Não ouvi nem gravei áudio** para provar que a USB leva o mix (sem sinal tocando).
- **HP/LP, tipo e inclinação no 1.0.3:** conferidos por leitura nos 75 filtros do painel: todos 20 (HP) e 21 (LP) como na fábrica, menos o LP do CH5 (`0x0160` = 23 = Bessel 24 dB, escolha do usuário). A fórmula `2 × tipo + base` segue valendo. Já está implementado na tela.
- **Link de par de AUX:** ligar o link no app oficial copia o AUX esquerdo para o direito (visto no envio CH7 → AUX8: `0x01C8` 0 → 1012) e grava `0x0BF0` = 8 (par 4). Desligar o link devolve o PAN e o balance, mas **não desfaz a cópia**.
