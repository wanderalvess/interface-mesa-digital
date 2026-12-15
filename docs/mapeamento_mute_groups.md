# Grupos de mute: DIGI, FX1/FX2 e AUX (mapeado em 2026-12-15)

## Resumo
- Cada grupo de mute k (1..4) ocupa **5 IDs**: `base = 0x0BF1 + 5(k-1)`.
- DIGI, FX e AUX **não têm ID próprio**: ficam nos bits altos das máscaras do próprio grupo (os "buracos" `0x0BF4..0x0C04` eram isso).
- O MUTE GROUP 4 aceso no DIGI/FX1 **não é bug**: é a pertinência que ficou gravada na mesa por um teste anterior (sessão de `mapeamento_restante.md`, que marcou DIGI, FX1, AUX8 e LEFT no grupo 4 e não desfez). Lido hoje na mesa: `0x0C02 = 1792` e `0x0C03 = 24`. O grupo 4 está **inativo** (`0x0C00 = 0`), então não muta nada de verdade.

## Layout por grupo
| ID | Conteúdo | Evidência |
|---|---|---|
| `base+0` | ativar/mutar o grupo (0 = inativo) | já no painel |
| `base+1` | CH1..16, bit = canal-1 | já no painel |
| `base+2` | bits 0..7 = CH17..24; **bit 8 e 9 = DIGI (L e R juntos), bit 10 = FX1, bit 11 = FX2, bits 12..15 = AUX1..4** | grupo 4: 1792 = 0x0700 = bits 8,9,10 = DIGI + FX1, e o app mostra G4 aceso no DIGI |
| `base+3` | bits 0..3 = AUX5..8, bit 4 = LEFT, bit 5 = RIGHT | grupo 4: 24 = bits 3,4 = AUX8 + LEFT (marcados no teste antigo) |
| `base+4` | sempre 0 lido; sem dono conhecido (reserva?) | incerto |

IDs: ativar `0x0BF1, 0x0BF6, 0x0BFB, 0x0C00`; low `0x0BF2, 0x0BF7, 0x0BFC, 0x0C01`; high `0x0BF3, 0x0BF8, 0x0BFD, 0x0C02`; +3 `0x0BF4, 0x0BF9, 0x0BFE, 0x0C03`; +4 `0x0BF5, 0x0BFA, 0x0BFF, 0x0C04`.

## Valores lidos hoje (antes e depois do teste, idênticos)
`0x0BF1..0x0C05` = ativar G1 0; G1 low 6 (CH2, CH3), high 0; G2 low 48 (CH5, CH6); G3 low 72 (CH4, CH7); G4 high 1792, +3 = 24; todo o resto 0. Na tela, CH2 mostra G1 aceso (confere com 6).

## Teste feito no app original (DIGI, botão MUTE GROUP 4)
1. Tela do DIGI: G4 aceso (captura `mg_digi2`).
2. Clique no G4: escrita `0x0C02 = 0x0400` (1024): limpou DIGI L+R (bits 8,9), manteve FX1 (bit 10). Quadro `8007030c0204002f7f`.
3. Novo clique: escrita `0x0C02 = 0x0700` (1792), valor original. Quadro `8007030c020700df7f`.
4. Leitura por Python após fechar o navegador: todos os IDs iguais aos de antes. Nada ficou alterado; nenhum canal foi mutado (ativar do grupo nunca foi tocado).

## Pontos para o painel (não editei código)
- `base+2` tem 16 bits úteis, não só 8: o painel hoje trata `mask_high` como 0..255 e escrever isso **apagaria** DIGI/FX/AUX do grupo. Ao salvar a máscara dos canais 17..24, preservar os bits 8..15 (ler-modificar-escrever).
- Para mostrar/editar DIGI/FX/AUX nos grupos, ler `base+2` e `base+3` conforme a tabela.

## Incerto (não confirmado na mesa)
- FX2 = bit 11, AUX1..4 = bits 12..15, RIGHT = bit 5: por analogia com o DCA e com o teste antigo; só DIGI (bits 8,9), FX1 (bit 10), AUX8 e LEFT (bits 3,4 de `+3`) têm evidência direta.
- Grupos 1 a 3 para DIGI/FX/AUX: mesma estrutura por analogia, não testados.
- `base+4`: função desconhecida.
- Para tirar o G4 do DIGI/FX1/AUX8/LEFT basta desmarcar os botões no app (ou escrever 0 em `0x0C02` e `0x0C03`); não fiz isso por não ser o pedido.

## Atualização: G4 limpo (2026-12-15, a pedido do usuário)
Escritos `0x0C02 = 0` e `0x0C03 = 0` (quadros `8007030c020000ef7d` e `8007030c0300002f2c`). Leitura depois: `0x0C02 = 0`, `0x0C03 = 0`; os demais IDs `0x0BF1..0x0C05` ficaram iguais (G1 low 6, G2 low 48, G3 low 72). O DIGI/FX1/AUX8/LEFT não pertencem mais a nenhum grupo de mute.

## Confirmação de FX2 e AUX1..4 (2026-12-15)
Em cada tela do app original, liguei e desliguei o botão MUTE GROUP 4 (grupo 4, `base+2 = 0x0C02`, começando de 0). Quadros capturados:
| Item | Ligar | Desligar |
|---|---|---|
| FX2 | `0x0C02 = 0x0800` (bit 11) `8007030c0208002f7a` | `0x0C02 = 0` |
| AUX1 | `0x1000` (bit 12) `8007030c0210002f70` | 0 |
| AUX2 | `0x2000` (bit 13) `8007030c0220002f64` | 0 |
| AUX3 | `0x4000` (bit 14) `8007030c0240002f4c` | 0 |
| AUX4 | `0x8000` (bit 15) `8007030c0280002f1c` | 0 |
Leitura final de `0x0BF1..0x0C05` idêntica à de antes dos testes (G4 todo 0). Continuam só por analogia: AUX5..8 e RIGHT em `base+3` (AUX8 e LEFT já tinham evidência) e os grupos 1 a 3.

## Confirmação de AUX5..8 e situação de LEFT/RIGHT (2026-12-15)
Grupo 4, `base+3 = 0x0C03`, partindo de 0; botão MUTE GROUP 4 em cada tela de AUX:
| Item | Ligar | Desligar |
|---|---|---|
| AUX5 | `0x0C03 = 0x0001` (bit 0) `8007030c030001efed` | 0 |
| AUX6 | `0x0002` (bit 1) `8007030c030002eead` | 0 |
| AUX7 | `0x0004` (bit 2) `8007030c030004ec2d` | 0 |
| AUX8 | `0x0008` (bit 3) `8007030c030008e92d` | 0 |
- As telas LEFT e RIGHT (aba MAIN) **não têm botões de MUTE GROUP**. Logo "bit 4 = LEFT, bit 5 = RIGHT" fica **incerto**: o bit 4 apareceu ligado num teste antigo, sem saber qual tela o acionou; o bit 5 nunca foi visto.
- Navegando por engano o app escreveu `0x0C75 = 1` e depois `0x0C75 = 0` (sem relação com os grupos; função desconhecida). Leitura final: `0x0C73..0x0C77` = 0.
- Depois de tudo, leitura de `0x0BF1..0x0C05` idêntica à de antes (G4 todo 0; G1 6, G2 48, G3 72). A porta 8088 recusou conexão por alguns minutos após fechar o app e voltou sozinha.
