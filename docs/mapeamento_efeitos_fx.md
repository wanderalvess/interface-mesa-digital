# Efeitos dos retornos FX1 / FX2 (mapeado em 2026-12-14, PARCIAL)

Feito com o app original (navegador controlado pelo Playwright, uma única conexão, cadeado `D:\Temp\mesa_lock`), gravando todos os quadros do WebSocket e relendo os IDs depois de cada clique. Caixas desligadas.

## Resultado

| O que | FX1 | FX2 | Confiança |
|---|---|---|---|
| **Tipo do efeito** | `0x0B7B` = **1..16** | `0x0BA8` = **17..32** (16 + n) | alta (testei os 16 tipos de cada um, clicando no app e lendo) |
| Parâmetro 1 | `0x0B7C` | `0x0BA9` | alta |
| Parâmetro 2 | `0x0B7D` | `0x0BAA` | alta |
| Parâmetro 3/4 (se existirem) | `0x0B7E`, `0x0B7F` | `0x0BAB`, `0x0BAC` | sempre 0 em todos os 16 tipos: **não há 3º parâmetro** visível na tela |
| Espelho do índice do tipo (1..16) | `0x0C19` | `0x0C1A` | média (visto mudar junto; ver também `docs/mapeamento_restante.md`) |

FX2 = FX1 + 0x2D, como o resto do bloco. Trocar o tipo **grava os valores guardados daquele tipo** em p1/p2 (a mesa guarda um par por tipo; tabelas em `0x0C7B + 5(n−1)` para o FX1 e `0x0D1C + 5(n−1)` para o FX2, segundo `docs/mapeamento_restante.md`).

**Os dois retornos têm bancos de efeitos diferentes** (tipos 1 a 9 iguais, 10 a 16 mudam):

| n | FX1 (valor 1..16) | FX2 (valor 17..32) |
|---|---|---|
| 1 | REVERB HALL | REVERB HALL |
| 2 | REVERB ROOM | REVERB ROOM |
| 3 | REVERB PLATE | REVERB PLATE |
| 4 | REVERB VOCAL1 | REVERB VOCAL1 |
| 5 | REVERB VOCAL2 | REVERB VOCAL2 |
| 6 | VOCAL ECHO1 | VOCAL ECHO1 |
| 7 | VOCAL ECHO2 | VOCAL ECHO2 |
| 8 | DELAY1 | DELAY1 |
| 9 | DELAY2 | DELAY2 |
| 10 | MOD.DELAY | EARLY REF. |
| 11 | REVERB GATE | GATE REVERB |
| 12 | PITCH CHANGE | VOCAL DOUBLER |
| 13 | CHORUS | FLANGE |
| 14 | PHASER | SYMPHONIC |
| 15 | FLANGE | DISTORTION |
| 16 | TREMOLO | TAP DELAY |

Botão **EFFECT TYPES** (e o quadro PEQ da tela): não gerou nenhum quadro de escrita nos cliques feitos (só abrir a tela EFFECT); o botão parece só abrir a tela, não é um ID.

## Parâmetros por tipo (valor bruto → o que a tela mostra)

Valores que a mesa carregou ao trocar para cada tipo (p1 / p2), com a leitura da tela:

| Tipos | p1 | p2 |
|---|---|---|
| 1 a 5 (reverbs) | **PREDELAY** em ms, valor = ms (30, 0, 8, 0, 0) | **DURATION** em décimos de segundo, valor/10 s (78 = 7,8 s; 80 = 8,0 s) |
| 6 a 10 (ecos/delays) | **ECHO DELAY**: tela mostra **valor × 5 ms** (30 → 150 ms) | **ECHO REPEAT** em % (50 = 50%) |
| FX1 11 (REVERB GATE) | 78 → "7,8 s" | 50 → 50% |
| FX1 12 (PITCH CHANGE) | 35 → "SLOPE 35" (sem unidade) | 50 → DEPTH 50% |
| FX1 13 a 16 | 25 / 35 / 35 / 35 → FREQUENCY em Hz | 50 → DEPTH 50% |
| FX2 26 (EARLY REF.) | 70 → "7,0 s" | 50 |
| FX2 27 (GATE REVERB) | 78 → "7,8 s" | 50 |
| FX2 28 a 32 | 25, 35, 30, 35, 30 (Hz nos que mostram Hz; os de 30 aparecem como 150 ms) | 50 |

Faixas medidas arrastando o fader grande do app e lendo o ID (mínimo → máximo): reverbs 1 a 3, p1 (predelay) **0 → 30**, p2 (duration) **0 → 100** (0,0 a 10,0 s). Passo: 1 unidade do valor bruto. Para os demais tipos a varredura de faixas **não terminou** (ver abaixo).

**Aviso de tela do app original:** no FX2 os rótulos dos parâmetros 10 a 16 vêm da tabela do FX1 (ex.: o TAP DELAY do FX2 mostra "FREQUENCY / DEPTH") enquanto a unidade segue o tipo real. Por isso os nomes dos parâmetros dos tipos FX2 10–16 não são confiáveis; os números brutos são.

## Estado inicial (para restaurar)

- **FX1: tipo 9 (DELAY2), `0x0B7C` = 30 (ECHO DELAY 150 ms), `0x0B7D` = 50 (ECHO REPEAT 50%).**
- **FX2: tipo 17 (1. REVERB HALL), `0x0BA9` = 30, `0x0BAA` = 78.** (Conferido na tela do app: "1. REVERB HALL", 30 ms, 7,8 s.)

## Pendências / o que NÃO ficou mapeado

- **A mesa NÃO está restaurada**: a conexão caiu no meio da varredura de faixas (alguém tirou o cadeado `mesa_lock` e a porta 8088 passou a recusar conexão; precisa reiniciar a mesa). Último estado conhecido: FX1 no tipo 5 com predelay 0 (ou o que a varredura deixou), FX2 no tipo 32 (TAP DELAY, 30/50). Restaurar: FX1 → tipo 9, `0x0B7C`=30, `0x0B7D`=50; FX2 → tipo 17, `0x0BA9`=30, `0x0BAA`=78, e conferir por leitura. Os valores por tipo ficam guardados na mesa, então ela só volta ao estado certo clicando no tipo e conferindo p1/p2.
- Faixas de p1/p2 dos tipos 4 a 16 (FX1) e 17 a 32 (FX2) e a escala dos tipos de modulação/pitch.
- **PEQ do retorno FX**: provavelmente `0x0B61..0x0B7A` (FX1) e `0x0B8E..0x0BA7` (FX2) (mesmo formato do PEQ de saída: pares freq/ganho/Q), só hipótese pela foto antiga, **não testado**.
- **TAP TEMPO** (botão TAP nos tipos 6 a 10, ecos): não testado; ao apertar deve só gravar o p1 (tempo).
- Fotos usadas: `base.json` (app fechado, antes) e as da pasta `D:\Temp\claude\s\193637720581\scratchpad`.

## Incidente (cuidado ao repetir)

Cliquei na seta esquerda do seletor de canal estando no FX1 e fui parar na tela do **DIGI** (INPUT DIGI): alguns cliques e arrastos caíram em controles do DIGI e o fader dele (`0x061C`/`0x065A`) foi para 0. Restaurado para 1232 (3,2 dB, valor original da foto base) e conferido; nenhum outro ID do DIGI mudou na comparação completa. Sempre tirar um print antes de clicar para conferir em qual tela está.
