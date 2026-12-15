# Tipo e inclinação do HP/LP (AUX 8, FX1, FX2, Master)

Mapeado em 2026-12-14 tocando FILTER e SLOPE no app original da mesa (Chrome sem tela + Playwright) e lendo os quadros de escrita no log. Uma conexão por vez, com o cadeado `D:\Temp\mesa_lock`.

## Regra (igual ao CH24)

Cada filtro (HP e LP) guarda **tipo e inclinação num único ID**, que fica **1 abaixo do ID da frequência**:

`valor = 2 × tipo + base`, com tipo 0 = Butterworth, 1 = Bessel, 2 = Linkwitz-Riley.

| | HP | LP |
|---|---|---|
| base 24 dB | 20 | 21 |
| base 12 dB | 8 | 9 |

| Filtro | HP 24 dB | HP 12 dB | LP 24 dB | LP 12 dB |
|---|---|---|---|---|
| Butterworth | 20 | 8 | 21 | 9 |
| Bessel | 22 | 10 | 23 | 11 |
| Linkwitz-Riley | 24 | 12 | 25 | 13 |

Fábrica: HP 20, LP 21 (Butterworth, 24 dB). O botão FILTER avança um tipo por toque (Butterworth → Bessel → Linkwitz-Riley → Butterworth); SLOPE alterna 24 dB ↔ 12 dB.

## IDs

| Alvo | HP tipo/inclinação | LP tipo/inclinação | HP freq | LP freq |
|---|---|---|---|---|
| CH24 | `0x05F8` | `0x05FA` | `0x05F9` | `0x05FB` |
| **AUX 8** | **`0x0998`** | **`0x099A`** | `0x0999` | `0x099B` |
| FX1 (PEQ) | `0x0B63` | `0x0B65` | `0x0B64` | `0x0B66` |
| FX2 (PEQ) | `0x0B90` | `0x0B92` | `0x0B91` | `0x0B93` |
| **Master L** | **`0x0A05`** | **`0x0A07`** | `0x0A06` | `0x0A08` |
| **Master R** | **`0x0A72`** | **`0x0A74`** | `0x0A73` | `0x0A75` |
| **AUX 1** | **`0x069D`** | **`0x069F`** | `0x069E` | `0x06A0` |
| **AUX 2** | **`0x070A`** | **`0x070C`** | `0x070B` | `0x070D` |
| **AUX 3** | **`0x0777`** | **`0x0779`** | `0x0778` | `0x077A` |
| **AUX 4** | **`0x07E4`** | **`0x07E6`** | `0x07E5` | `0x07E7` |
| **AUX 5** | **`0x0851`** | **`0x0853`** | `0x0852` | `0x0854` |
| **AUX 6** | **`0x08BE`** | **`0x08C0`** | `0x08BF` | `0x08C1` |
| **AUX 7** | **`0x092B`** | **`0x092D`** | `0x092C` | `0x092E` |

**AUX 1 a 7 e Master R (testados no mesmo dia):** em cada um dei 3 cliques em FILTER e 2 em SLOPE no HP e no LP e li no log as escritas: HP 22, 24, 20 e 8, 20; LP 23, 25, 21 e 9, 21, nos IDs da tabela (AUX k = AUX 1 + `0x6D·(k−1)`; Master R = Master L + `0x6D`). Nada espelhou em outro canal (o botão LINK AUX1&2 não copiou a escrita: só o ID do AUX aberto foi escrito). Restaurados e conferidos por leitura (HP 20, LP 21 em todos).

## Evidência (escritas vistas no log, ID e valor)

- **AUX 8**, HP: três cliques em FILTER escreveram `0x0998` = 22, 24, 20; dois em SLOPE: 8 (Butterworth 12 dB), 20. LP: FILTER `0x099A` = 23, 25, 21; SLOPE 9, 21.
- **Master L (tela MAIN, aba LEFT)**, HP: FILTER `0x0A05` = 22, 24, 20; SLOPE 8, 20. LP: FILTER `0x0A07` = 23, 25, 21; SLOPE 9, 21. 
- **FX1/FX2**: já mapeados em `mapeamento_efeitos_fx.md` (mesma sessão de 2026-12-14, mesma fórmula). Nesta sessão só reli os IDs por protocolo (valem 20/21 na fábrica). O LP em 12 dB só foi visto ao vivo em Butterworth (9); 11 e 13 são extensão da fórmula, confirmada de ponta a ponta no AUX 8 e no Master (LP 12 dB só Butterworth também), então 11 e 13 seguem como "provável".
- Os valores 12 dB de Bessel/Linkwitz-Riley (10/12 no HP, 11/13 no LP) vêm da combinação das duas regras (FILTER e SLOPE são independentes no HP do CH24, onde foram confirmados).

## Restauração

Tudo voltou ao original (HP 20, LP 21 em AUX 8, Master L, FX1, FX2; frequências desligadas 32964/20600) e foi conferido por leitura Python em conexão única, após fechar o navegador e esperar 20 s: `0x0998`=20, `0x099A`=21, `0x0A05`=20, `0x0A07`=21, `0x0B63`=20, `0x0B65`=21, `0x0B90`=20, `0x0B92`=21. Um engano meu: no AUX 8 dei 3 cliques em SLOPE (deveria ser par), deixou 12 dB, e corrigi com mais um toque em cada.

Observação: ao selecionar AUX 8 e depois MAIN o app escreveu `0x0C76` (= 46 e depois 47), que é só a seleção de faixa da tela, não um parâmetro de áudio.
