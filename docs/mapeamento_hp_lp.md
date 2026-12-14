# Mapeamento de HP/LP (filtros passa-alta e passa-baixa) — parcial, 2026-12-14

Método: `ferramentas/varredura.py`, leitura, escrita direta pelo WebSocket (`quadro_set`), leitura de volta, restauração e conferência por leitura. Script: `hplp.py` (no scratchpad da sessão). Escrita direta na mesa, **sem passar pela lista de permissões do painel**. Sem caixa ligada.

## Layout do bloco (repete em canal, DIGI, AUX e MAIN)
| Posição | Conteúdo | Valor lido (desligado) |
|---|---|---|
| +0 | **HP freq** | 32964 = 0x80C4 (bit 15 ligado = desligado, 0x00C4 = 196 Hz guardado) |
| +1 | par do HP (`0x68` no CH1) | 21 |
| +2 | **LP freq** | 20600 (20001 no MAIN R) |
| +3 | tipo da banda 1 | 7 |

## IDs
| Bloco | HP | `+1` | LP |
|---|---|---|---|
| CH n | `0x67 + 62(n-1)` (CH24 = `0x05F9`) | `0x68 + 62(n-1)` | `0x69 + 62(n-1)` (CH24 = `0x05FB`) |
| DIGI L (canal 25) | `0x0637` | `0x0638` | `0x0639` |
| DIGI R (canal 26) | `0x0675` | `0x0676` | `0x0677` |
| AUX1 | `0x069E` | `0x069F` | `0x06A0` |
| MAIN L | `0x0A06` | `0x0A07` | `0x0A08` |
| MAIN R | `0x0A73` | `0x0A74` | `0x0A75` |

AUX k: somar `0x6D (k-1)` ao AUX1 (passo do fader master do AUX; **não conferido** além do AUX1).

## Resultado das escritas (2026-12-14)
Cada linha: original → escrito → lido de volta (todas com eco `03` da mesa) → restaurado e conferido.

| ID | Escrito | Lido | Restaurado |
|---|---|---|---|
| `0x0A74` MAIN R +1 | 22 | 22 | 21 ✔ |
| `0x0A75` MAIN R LP | 5000 | 5000 | 20001 ✔ |
| `0x069E` AUX1 HP | 100 | 100 | 32964 ✔ |
| `0x069F` AUX1 +1 | 22 | 22 | 21 ✔ |
| `0x06A0` AUX1 LP | 5000 | 5000 | 20600 ✔ |
| `0x0637` DIGI L HP | 100 | 100 | 32964 ✔ |
| `0x0638` DIGI L +1 | 22 | 22 | 21 ✔ |
| `0x0639` DIGI L LP | 5000 | 5000 | 20600 ✔ |
| `0x0675` DIGI R HP | 100 | 100 | 32964 ✔ |
| `0x0676` DIGI R +1 | 22 | 22 | 21 ✔ |
| `0x0677` DIGI R LP | 5000 | 5000 | 20600 ✔ |

**Conclusões:**
- A mesa **aceita** a escrita de HP, LP e do ID `+1` em AUX1, DIGI L e R e MAIN R, e devolve eco. Ou seja, o "somente leitura" do EQ da saída vem da lista permitida do painel (`protocolo.py`), **não da mesa**. Isso vale ao menos para MAIN R; MAIN L (`0x0A06/07/08`) ainda não foi escrito por mim.
- Codificação: 16 bits. HP e LP escritos como frequência em Hz (100 e 5000) voltaram iguais. Bit 15 (`0x8000`) ligado = filtro desligado (confirmado antes no HP do CH24).
- **Não testado:** faixa (limites além de 100 e 5000), efeito do bit 15 no LP, e se o valor escrito no `+1` muda o som (o que ele significa). 22 foi aceito e restaurado a 21. O valor 23 lido no CH1 quando o HP foi ligado sugere inclinação/tipo, mas **não confirmado**. O `0x68` continua pendente quanto ao significado.
- O 20600 / 20001 do LP desligado parece ser "acima de 20000 = desligado" (valores da mesa), não 0x8000+; **não confirmado** (não escrevi o LP com bit 15 ou 20000).

## Prova (fotos)
- Foto antes `hplp_base` (leitura, 4095 IDs) e depois `ad_fim`: os IDs de HP/LP/`+1` listados voltaram ao original. Mudaram outros 9 IDs, todos em `0x0AD2`..`0x0D1D` (região de efeitos/outra sessão), nenhum de HP/LP.
- `ad_base` saiu com zeros no início (leitura incompleta) e não vale como referência; por isso comparei com `hplp_base`.
- `0x061C/0x065A` (fader do DIGI) já estavam em 1232 em `hplp_base`; não é efeito destas escritas (estavam em 1152 em `hp_base`, outra hora).

## O que falta
- CH23 (HP `0x05BB`, `+1` `0x05BC`, LP `0x05BD`) e CH24 `+1`/LP (`0x05FA`, `0x05FB`): a mesa recusou conexão na hora e o teste não rodou. Lista pronta em `t23.json` (scratchpad).
- MAIN L (`0x0A06/07/08`): não escrito.
- Faixa/limites de HP e LP, bit 15, significado do `+1`, AUX2..8.

## CH23 (2026-12-14, segunda rodada; fotos `c23_base` / `c23_fim`)
A mesa aceitou **tudo**, inclusive valores fora da faixa do painel, sempre com eco e leitura de volta igual. Nenhum foi recusado ou limitado (clamp).

| ID | Escrito (lido de volta igual) | Restaurado |
|---|---|---|
| `0x05BB` HP | 100, 32868 (=0x8064, bit 15 + 100), 20, 400, 10, 500, 1000 | 32964 ✔ |
| `0x05BC` +1 | 22, 23, 0, 5 | 21 ✔ |
| `0x05BD` LP | 5000, 37768 (=0x9388, bit 15 + 5000), 20000, 20, 500, 100 | 20600 ✔ |

- **Faixa:** a mesa não limita a escrita (10 Hz e 1000 Hz foram guardados). A faixa útil 20..400 Hz do HP é do painel; o que o DSP faz com valores fora dela **não foi medido** (sem caixa). Não ultrapassar 20..400 no HP.
- **Bit 15** no HP e no LP é guardado como escrito (confirma que o bit é um dado do valor; seu efeito sonoro vem da convenção "bit 15 = desligado", confirmada só no HP do CH24 no display do app).
- **LP:** 20600 de fábrica é só um número acima de 20000; a mesa guardou 20000, 20, 500, 100 sem alteração. Provável: LP "desligado" = valor > 20000. Não confirmado no display.
- **`+1` (`0x68`):** aceita 0, 5, 22, 23. Continua sem significado confirmado (21 desligado, 23 com HP ligado no CH1, sugere inclinação/tipo).
- **Foto final:** HP/LP/+1 do CH23 voltaram ao original. Mudaram `0x33` (ruído) e `0x0B7B`, `0x0B7D`, `0x0C19` (região de efeitos, outra sessão); nenhum é de HP/LP.
- Pendentes: CH24 `+1`/LP, MAIN L, AUX2..8.

## CH24 e MAIN L (2026-12-14, terceira rodada; fotos `c24_base` / `c24_fim`)
Tudo aceito, com eco e leitura de volta igual; tudo restaurado e conferido.

| ID | Escrito | Restaurado |
|---|---|---|
| `0x05FA` CH24 +1 | 22, 23 | 21 ✔ |
| `0x05FB` CH24 LP | 5000, 20000 | 20600 ✔ |
| `0x0A06` MAIN L HP | 100 | 32964 ✔ |
| `0x0A07` MAIN L +1 | 22 | 21 ✔ |
| `0x0A08` MAIN L LP | 5000 | 20600 ✔ |

- Com isto, HP, LP e `+1` aceitam escrita em **CH23, CH24, DIGI L/R, AUX1, MAIN L e MAIN R**. O "somente leitura" do EQ da saída é restrição do painel, não da mesa.
- Foto final: HP/LP/`+1` voltaram ao original; mudaram `0x33` (ruído) e IDs em `0x0B7B`..`0x0C9A` (região de efeitos, outra sessão), nenhum de HP/LP.
- Pendentes: significado do `+1`, efeito sonoro dos valores fora de 20..400 Hz.

## AUX2..8 — TESTADO em 2026-12-14 (ver a seção "AUX 1 a 8" no fim do arquivo: todos aceitaram e foram restaurados)
Nada foi escrito. Pelas fotos (leitura), os 7 AUX têm o mesmo layout do AUX1 (HP 32964, +1 = 21, LP 20600, banda 7), então os IDs esperados são `0x069E + 0x6D(k-1)`:
AUX2 `0x070B/0C/0D`, AUX3 `0x0778/79/7A`, AUX4 `0x07E5/E6/E7`, AUX5 `0x0852/53/54`, AUX6 `0x08BF/C0/C1`, AUX7 `0x092C/2D/2E`, AUX8 `0x0999/9A/9B` (HP / +1 / LP).
Motivo: a primeira tentativa de escrita foi recusada pela mesa (porta 8088 sem conexão) e a segunda foi bloqueada pelo sistema de permissões do Claude Code, que não aceita a ordem vinda de outra sessão como autorização do usuário. Lista pronta em `taux.json` (scratchpad); falta só o usuário liberar. Padrão de teste: HP=100, +1=22, LP=5000, restaurando 32964 / 21 / 20600.

## AUX 1 a 8 (teste feito em 2026-12-14, com autorização escrita do usuário, uma conexão só)

Para cada AUX k, bloco F = 0x068C + 0x6D·(k−1): HP = F+0x12 (0x069E, 0x070B, 0x0778, 0x07E5, 0x0852, 0x08BF, 0x092C, 0x0999), "+1" = F+0x13 e LP = F+0x14. Os três aceitaram escrita nos 8 AUX (HP=100, +1=22, LP=5000) e foram restaurados (32964, 21, 20600), conferidos por leitura. Também aceitaram o ganho da banda 1 do PEQ (F+0x17) e do GEQ (F+0x33) nos AUX 1 e 4 (500→520). Escrever no AUX 1 ou no AUX 4 não mexeu em nenhum ID dos outros 7 AUX (872 IDs lidos antes e depois: nenhuma diferença). Fica só a pergunta do som real (sem caixa ligada).
