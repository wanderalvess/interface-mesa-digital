# Efeitos dos retornos FX1 / FX2 (mapeado em 2026-12-14)

Feito com o app original (navegador controlado por Playwright, uma única conexão, cadeado `D:\Temp\mesa_lock`), gravando os quadros do WebSocket e relendo os IDs depois de cada ação. Caixas desligadas. Tudo restaurado e conferido por leitura (ver "Estado final").

## 1. Tipo e parâmetros (confiança alta)

| O que | FX1 | FX2 |
|---|---|---|
| **Tipo do efeito** | `0x0B7B` = **1..16** | `0x0BA8` = **17..32** (16 + n) |
| Parâmetro 1 | `0x0B7C` | `0x0BA9` |
| Parâmetro 2 | `0x0B7D` | `0x0BAA` |
| Parâmetros 3/4 | `0x0B7E`, `0x0B7F` | `0x0BAB`, `0x0BAC` (sempre 0: **não há 3º parâmetro**) |
| Espelho do índice 1..16 | `0x0C19` | `0x0C1A` (só o app/mesa mexe; escrever pelo protocolo não troca o tipo, ver abaixo) |
| Valores guardados por tipo `[n, p1, p2,…]` | `0x0C7B + 5(n−1)` | `0x0D1C + 5(n−1)` |

FX2 = FX1 + 0x2D. Ao trocar o tipo pelo app, a mesa carrega os valores guardados do tipo novo em p1/p2 e grava os do tipo antigo na tabela. Escrever só `0x0B7B` pelo protocolo muda o tipo, mas não atualiza o espelho nem a tabela; para mexer em valores "guardados" use o app (clicar no tipo, ajustar, trocar de tipo).

**Os retornos têm bancos diferentes** (tipos 1 a 9 iguais, 10 a 16 mudam):

| n | FX1 (1..16) | FX2 (17..32) |
|---|---|---|
| 1 a 9 | REVERB HALL, ROOM, PLATE, VOCAL1, VOCAL2, VOCAL ECHO1, VOCAL ECHO2, DELAY1, DELAY2 | iguais |
| 10 | MOD.DELAY | EARLY REF. |
| 11 | REVERB GATE | GATE REVERB |
| 12 | PITCH CHANGE | VOCAL DOUBLER |
| 13 | CHORUS | FLANGE |
| 14 | PHASER | SYMPHONIC |
| 15 | FLANGE | DISTORTION |
| 16 | TREMOLO | TAP DELAY |

O botão **EFFECT TYPES** não enviou nenhum comando (só mostra a lista).

### Faixas e unidades (valor bruto mínimo..máximo medido arrastando o fader do app; passo = 1 unidade bruta)

| Tipos | p1 (`0x0B7C` / `0x0BA9`) | p2 (`0x0B7D` / `0x0BAA`) |
|---|---|---|
| 1 a 5 (reverbs; FX1 e FX2) | **PREDELAY** 0..30 → ms (valor = ms) | **DURATION** 0..100 → 0,0..10,0 s (valor ÷ 10) |
| 6, 7 (VOCAL ECHO1/2) | **ECHO DELAY** 0..68 → 0..340 ms (**valor × 5 ms**) | **ECHO REPEAT** 0..100 → % |
| 8, 9 (DELAY1/2) | 0..135 → 0..675 ms (× 5) | 0..100 → % |
| FX1 10 MOD.DELAY | 0..135 → 0..675 ms (× 5) | 0..100 → % |
| FX1 11 REVERB GATE | 0..100 → 0,0..10,0 s (÷ 10) | 0..100 → % (rótulo do app repete "ECHO DELAY") |
| FX1 12 PITCH CHANGE | 0..63 (sem unidade; rótulo "SLOPE") | 0..100 → % (DEPTH) |
| FX1 13 CHORUS | 0..42 → Hz (FREQUENCY) | 0..100 → % |
| FX1 14 PHASER / 15 FLANGE | 0..63 → Hz | 0..100 → % |
| FX1 16 TREMOLO | 0..127 → Hz | 0..100 → % |
| FX2 26 EARLY REF. | 0..100 → 0,0..10,0 s (÷ 10) | 0..100 → % |
| FX2 27 GATE REVERB | 0..100 → 0,0..10,0 s | 0..100 → % |
| FX2 28 VOCAL DOUBLER | 0..42 → Hz | 0..100 → % |
| FX2 29 FLANGE | 0..63 → Hz | 0..100 → % |
| FX2 30 SYMPHONIC | 0..42 → 0..210 ms (× 5) | 0..100 → % |
| FX2 31 DISTORTION | 0..63 → Hz | 0..100 → % |
| FX2 32 TAP DELAY | 0..135 → 0..675 ms (× 5) | 0..100 → % |

Valores guardados de fábrica (p1 / p2): tipos 1..5 = 30/78, 0/78, 8/80, 0/78, 0/78; ecos 6..9 = 30/50; FX1 10 = 30/50, 11 = 78/50, 12 = 35/50, 13 = 25/50, 14..16 = 35/50; FX2 26 = 70/50, 27 = 78/50, 28 = 25/50, 29 = 35/50, 30 = 30/50, 31 = 35/50, 32 = 30/50 (p2 do 32 estava em 78 de fábrica e ficou 78 de novo).

**Aviso:** no FX2, os **rótulos** dos parâmetros dos tipos 26..32 vêm da tabela do FX1 (ex.: o TAP DELAY do FX2 mostra "FREQUENCY/DEPTH"); a unidade e a faixa seguem o tipo real. Os nomes desses parâmetros não são confiáveis, os números sim. As unidades Hz de FX2 28/29/31 e a de FX1 12 ("sem unidade") são o que a tela mostrou.

## 2. TAP TEMPO (botão TAP, tipos 6 a 10 do FX1 e 6 a 9 do FX2; confiança média)

Dois toques no TAP gravam em p1 (`0x0B7C` no FX1, `0x0BA9` no FX2) o **intervalo entre os toques ÷ 5 ms**, limitado ao máximo do tipo (135 = 675 ms nos delays). FX1: intervalo ≈ 0,66 s gravou 133 (665 ms, bate com o ×5). FX2 (tipo 24, DELAY1): toques com intervalo na faixa de ≈ 0,7 a 0,9 s gravaram **135** (máximo, 675 ms); toques muito rápidos (≈ 0,25 a 0,45 s) e muito lentos (≥ ≈ 1 s) **não gravaram nada** (fora da janela aceita pela mesa). Ou seja, o TAP vale para intervalos de cerca de 0,5 a 0,9 s; a janela exata não foi medida (o clique do Playwright tem tempo de toque variável, então os intervalos acima são aproximados). Valor restaurado a 30 e conferido.

## 3. PEQ do retorno FX (confiança alta)

Mesmo desenho do EQ do canal (ver `PROTOCOLO.md`), a partir de `0x0B61` no FX1 e `0x0B8E` no FX2 (+0x2D). Tela do app: **BYPASS, RESET, HP e LP (FREQ, FILTER, SLOPE), 4 bandas LOW / L MID / H MID / HIGH (FREQ, GAIN, Q)**. Os IDs têm 5 bandas (a 5ª, `0x0B77..0x0B7A`, não aparece na tela).

| Função | FX1 | FX2 |
|---|---|---|
| **BYPASS** (1 = EQ ativo; clicar em BYPASS grava 0) | `0x0B61` | `0x0B8E` |
| (provável canal L/R-link, lê 1) | `0x0B62` | `0x0B8F` |
| HP tipo/filtro (lê 20) | `0x0B63` | `0x0B90` |
| **HP freq** (bit 15 ligado = desligado; 32964 = OFF) | `0x0B64` | `0x0B91` |
| HP inclinação/slope (lê 21) | `0x0B65` | `0x0B92` |
| **LP freq** (20600 = OFF) | `0x0B66` | `0x0B93` |
| Banda b (1..4): tipo (lê 7) | `0x0B67 + 4(b−1)` | `0x0B94 + 4(b−1)` |
| Banda b: **freq** | `0x0B68 + 4(b−1)` | `0x0B95 + 4(b−1)` |
| Banda b: **ganho** | `0x0B69 + 4(b−1)` | `0x0B96 + 4(b−1)` |
| Banda b: **Q** | `0x0B6A + 4(b−1)` | `0x0B97 + 4(b−1)` |

Medido no FX1 (LOW) arrastando o fader: **ganho 380..620** (500 = 0 dB, ±12 dB, 0,1 dB por unidade); **freq**: valores com bit 15 ligado em 0,1 Hz (33568 = 80,0 Hz; 32965 = 19,7 Hz) e acima de 1 kHz em Hz (20000 = 20 kHz); **Q 60..2808** (100 = 1,00); HP freq chegou a 20000 no topo. No FX2 foram confirmados o BYPASS (`0x0B8E` 1→0) e o ganho da banda 1 (`0x0B96` 500→620).

**FILTER e SLOPE do HP e do LP (mapeados em 2026-12-14; FX1 e FX2 idênticos, FX2 = +0x2D):** o ID **`0x0B63` (FX1) / `0x0B90` (FX2)** codifica o filtro e a inclinação do **HP**, o ID **`0x0B65` / `0x0B92`** os do **LP** (os IDs `0x0B64`/`0x0B66` são só as frequências). Cada clique em FILTER passa BUTTERWORTH → BESSEL → LINKWITZ-RILEY → BUTTERWORTH; cada clique em SLOPE alterna 24 dB ↔ 12 dB.

| | HP (`0x0B63`) | LP (`0x0B65`) |
|---|---|---|
| BUTTERWORTH, 24 dB (de fábrica) | 20 | 21 |
| BESSEL, 24 dB | 22 | 23 |
| LINKWITZ-RILEY, 24 dB | 24 | 25 |
| BUTTERWORTH, 12 dB | 8 | 9 |
| BESSEL, 12 dB | 10 | (provável 11) |
| LINKWITZ-RILEY, 12 dB | 12 | (provável 13) |

Fórmula: valor = (24 dB ? 20 : 8) + 2 × filtro (0 Butterworth, 1 Bessel, 2 Linkwitz-Riley) (+1 no LP). O LP em 12 dB foi visto só em Butterworth (9) e os outros dois por extensão da fórmula.

**RESET do PEQ do FX:** alterei por protocolo o ganho/Q/frequência da banda 1, a 4ª banda, o filtro/slope do HP e do LP e o BYPASS, e o RESET devolveu **todos** os 26 IDs ao valor de fábrica (bypass = 1 ativo, filtros Butterworth 24 dB, 80/400/2500/12000/20000 Hz, ganho 500, Q 100, HP/LP desligados), idêntico ao original. No FX2 o RESET também voltou o ganho de 600 para 500. Só o bloco do PEQ mudou. Em seguida tudo foi conferido igual ao original (nos dois retornos).

## 4. Estado final e incidentes

- Restaurado e conferido por leitura: **FX1 tipo 9 (DELAY2), `0x0B7C` = 30, `0x0B7D` = 50; FX2 tipo 17 (REVERB HALL), `0x0BA9` = 30, `0x0BAA` = 78**; espelhos `0x0C19` = 9, `0x0C1A` = 1; fader do DIGI `0x061C`/`0x065A` = 1232; tabelas de valores guardados por tipo do FX1 e do FX2 iguais às originais (as do FX1 tipos 1, 2, 3, 5, 6 e 8 tinham sido alteradas por varreduras interrompidas e foram refeitas pelo app, clicando em cada tipo, ajustando e trocando de tipo).
- Perguntas em aberto: o **MUTE GROUP 4 aparece aceso no FX1** (não no FX2) desde a volta da mesa; eu não cliquei ali (só arrastei o fader da direita e cliquei na área dos parâmetros), é provável que tenha vindo de outra sessão; conferir no app se isso é desejado.
- Incidente: um clique na seta de canal fora da tela EFFECT me levou à tela do DIGI e o fader dele foi a 0; restaurado a 1232. Sempre tirar print antes de clicar.
- Travamentos: a porta 8088 recusou conexão duas vezes (reconexões do navegador de controle quando a ligação caiu); resolvido reiniciando a mesa. O cadeado `mesa_lock` chegou a sumir com a conexão aberta (outra sessão o removeu).

## 5. O que ficou sem mapear

- Janela exata de intervalo aceita pelo TAP (só se sabe que ≈ 0,66–0,9 s grava, ≈ 1 s ou mais e < ≈ 0,45 s não).
- LP em 12 dB nos filtros BESSEL e LINKWITZ-RILEY (só extrapolado).
- Nomes reais dos parâmetros do FX2 (tipos 26..32) e do FX1 tipo 12 (a tela só mostra rótulos reaproveitados).
- Passo fino: a roda do app anda em passos não exatos (80,0 → 80,2 Hz), não conferido o passo mínimo aceito por escrita.
