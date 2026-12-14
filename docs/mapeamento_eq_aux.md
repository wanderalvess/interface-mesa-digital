# Mapeamento do equalizador dos AUX (teste na mesa real, 2026-12-14)

Teste no **AUX 8** (sem caixa ligada), F = 0x0987 (F = 0x068C + 0x6D·(k−1)). Para cada ID: leu o valor original, escreveu um ou mais valores, leu de volta (0,7 s depois) e restaurou, conferindo por leitura. Script: `teste_eq_aux.py` (cadeado `D:\Temp\mesa_lock`). Fotos completas (4095 IDs) antes e depois: `ferramentas/varreduras/eqaux_antes.json` e `eqaux_depois.json`.

**Prova:** `diff_varreduras.py eqaux_antes eqaux_depois` → só o ID `0x0033` mudou (ruído conhecido). Os 19 IDs testados voltaram ao valor original (todos "OK" na leitura de conferência).

## Resultado principal
**Diferente da saída MAIN L/R, todos os IDs de EQ do AUX testados ACEITARAM a escrita** (o valor lido mudou e ficou). Nenhum foi ignorado. Não foi testada a propagação para outro AUX durante a escrita, mas a foto final inteira é igual à inicial. Não há prova de efeito no áudio (sem caixa/medição); só de que o registrador da mesa muda.

## Layout do bloco do AUX (offsets a partir de F)
| Offset | Conteúdo (valor de fábrica visto) | Escrita |
|---|---|---|
| F+0xE | GEQ ligado (1) | **aceita** (0/1) |
| F+0xF | "bypass do EQ" (1) | **aceita** (0/1), antes marcado só leitura; sentido não verificado contra a tela |
| F+0x10 | flag (1), função desconhecida | aceita (0/1) |
| F+0x11 | 20 (desconhecido) | aceita (20→25) |
| F+0x12 | HP freq (32964 = bit 15 ligado + 196 Hz = desligado) | **aceita** (32966, 150) |
| F+0x13 | 21 (inclinação/tipo do HP?) | aceita (21→22) |
| F+0x14 | LP freq (20600) | **aceita** (20000, 18000) |
| F+0x15, 0x19, … (4 em 4) | PEQ banda b=1..7: **tipo** (7) | aceita (7→3) |
| F+0x16 + 4(b−1) | PEQ freq (banda 1 = 33398, bit 15 + 630) | **aceita** (33400, 1000) |
| F+0x17 + 4(b−1) | PEQ **ganho** (500 = 0 dB) | **aceita** (bandas 1, 4, 7 testadas) |
| F+0x18 + 4(b−1) | PEQ **Q** (100 = Q 1,00) | **aceita** (100→200) |
| F+0x31 + 4(b−1) | GEQ banda b=1..15: tipo (7) | aceita (7→3) |
| F+0x32 + 4(b−1) | GEQ freq (banda 1 = 33018; bandas 4..15 = 100,163,250,400,630,1000,1600,2500,4000,6300,10000,12000) | aceita (33020, 1000) |
| F+0x33 + 4(b−1) | GEQ **ganho** (500 = 0 dB) | **aceita** (bandas 1, 8, 15) |
| F+0x34 + 4(b−1) | GEQ Q (100) | aceita (100→200) |

O bloco PEQ/HP/LP é idêntico ao da saída MAIN (HP F+0x12, LP F+0x14, bandas a partir de F+0x15 com tipo/freq/ganho/Q), e o AUX tem além disso o GEQ de 15 bandas (mesma lista que o painel já usa).

## Faixas de valor
- **A mesa não limita**: ganho 300, 380, 620 e 700 foram todos gravados como escritos (nenhum clamp). Ou seja, o limite ±12 dB (380..620) precisa ser imposto pelo painel (o app original só envia 380..620).
- Frequência: aceitou valores com e sem bit 15. Convenção já documentada: bit 15 ligado = filtro desligado.
- Observação: as freq. das 3 primeiras bandas do GEQ (33018, 33168, 33398) parecem restos de PEQ (bit 15 + 250/400/630 Hz), e não 25/40/63 Hz; vale conferir na tela do app antes de mostrar essas frequências.

## Liberado no servidor (2026-12-14)
Em `painel/servidor/protocolo.py`, por AUX: **bypass do EQ** (F+0xF), **HP** (F+0x12, 20..400 Hz, bit 15 = desligado), **LP** (F+0x14, 20..20000 Hz), **PEQ das 7 bandas**: freq (20..20000 Hz, bit 15 preservado na escrita), ganho (380..620), Q (10..1000). O GEQ (liga e ganho das 15 bandas) já estava liberado. Continuam fora da lista: tipo das bandas, GEQ tipo/freq/Q, F+0x10, F+0x11 e F+0x13 (função desconhecida). Os dados do front foram regenerados (`npm run gerar`). Testes: Python 661 e front 717 passando.
**Falta** a tela: a tela Retornos só tem o GEQ; não há controles de PEQ/HP/LP do AUX.

## Pendente
- Confirmar o sentido de F+0xF (e de F+0x10) comparando com a tela do app original.
- Descobrir qual vista (GEQ ou PEQ) o AUX usa quando F+0xE = 1, e se os dois conjuntos de bandas funcionam ao mesmo tempo.
- Testar ouvindo (com caixa/medidor) que a mudança de fato altera o áudio.

## Estado final (2026-12-14)
Só o AUX 8 foi testado na mesa. A repetição no AUX 1 e no AUX 4, com conferência de que a escrita não mexe nos outros AUX, **não foi feita**: a execução foi negada pelo sistema de permissões e não foi repetida por outro caminho. Também ficam para o usuário: conferir o sentido do bypass comparando com a tela do app original, e provar com áudio se o GEQ e o EQ paramétrico valem ao mesmo tempo.

## Pendência resolvida (2026-12-14)
O teste no AUX 1 e no AUX 4 foi feito: escrita, leitura e restauração do ganho da banda 1 do PEQ e do GEQ, aceitas e restauradas; escrever neles não mexeu nos outros AUX. Detalhes em `docs/mapeamento_hp_lp.md`. Ficam pendentes só o sentido do bypass contra a tela do app e o teste com áudio.
