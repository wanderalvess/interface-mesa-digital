# Protocolo da mesa AXIOS 24S (WebSocket) — em descoberta

Endpoint: `ws://172.14.45.1:8088/` (via Wi-Fi AXIOS24S). Mensagens binárias.

## Estrutura do quadro (confirmada em 3 amostras)
`80 | LEN | TIPO | DADOS... | CRC16(2 bytes)`
- `80` = cabeçalho fixo
- `LEN` = tamanho total do quadro − 2
- CRC = CRC-16/MODBUS (poly 0xA001 refletido, init 0xFFFF) sobre todos os bytes antes do CRC

## Quadros vistos com a mesa em repouso (cliente só ouvindo)
- `80 0f 71 80 00.. 1f70` e `80 0f 71 00 06 01 1f 00.. 02 08 bab1` alternando ~0,45 s (tipo 0x71, 17 bytes; provável medidores/estado)
- `80 07 06 00 00 00 00 7f13` (tipo 0x06, 9 bytes; periódico, ~0,5 s)

## Observações
- A mesa fechou a conexão (código 1005) após ~5 s com o cliente mudo. Provável necessidade de enviar keep-alive/resposta, ou limite de clientes. A investigar.
- Falta capturar ações (fader, mute, EQ) para decifrar os tipos.

## Tipo 0x25 — mudança de parâmetro (mesa -> cliente, eco do que o usuário mexeu)
`80 07 25 | ID(2) | VALOR(2) | CRC`
- Visto: ID=`004c` com VALOR variando continuamente (0x0064..0x0514 ≈ 100..1300), compatível com arrastar um fader. Qual parâmetro é o 0x004c ainda não se sabe.
- Desconexão ocorre em ~5 s com ou sem tráfego -> testar `--ka` (batimento 0x06).

## Resultados da captura 2 (com --ka)
- **Cliente precisa enviar batimento** (`80 07 06 00 00 00 00 7f 13` a cada 1 s): com isso a mesa não desconecta e responde `80 0b 06 00..00 63f5`. Sem isso ela fecha em ~5 s. (A queda aos 40 s foi do ping da biblioteca `websockets`, que a mesa não responde -> usar `ping_interval=None`.)
- Valores 0x25 vistos: ID `004c` 0..0x0514 (0..1300) = parece fader (0x3e8=1000 pode ser 0 dB, a confirmar); ID `004b` 0..0xc8; ID `004a` 0/1; quadro de 2 parâmetros `80 0b 25 0057 VVVV 0058 VVVV` (1200 -> 0). Falta saber qual controle é cada um (as ações não foram rotuladas).

## Resultados da captura 2 (com --ka)
- **O cliente precisa enviar batimento** (`80 07 06 00 00 00 00 7f 13`, a cada 1 s): com isso a mesa não desconecta e responde `80 0b 06 00..00 63f5`. Sem isso ela fecha em ~5 s. A queda aos 40 s foi do ping da biblioteca `websockets`, que a mesa não responde (usar `ping_interval=None`).
- Parâmetros 0x25 vistos: ID `004c` 0..0x0514 (0..1300), parece fader (0x3e8=1000 talvez 0 dB, a confirmar); ID `004b` 0..0xc8; ID `004a` 0/1; quadro duplo `80 0b 25 0057 VVVV 0058 VVVV` (1200 -> 0). Falta saber qual controle é cada um: as ações não foram rotuladas.

## Captura 3 (sem rótulos — IDs ainda não mapeados para controles)
- Mesmo formato `0x25`, 1 a N pares ID(2)+VALOR(2) no mesmo quadro (LEN = 2+1+4N+... ; ex. 2 pares: `80 0b`, 6 pares: `80 13`).
- IDs de faders (valor 0..0x0514 = 0..1300): `004c`, `004d`, `0055`, `0056`, `008a`, `00c8`, `01fe`. Pares vizinhos (4c/4d, 55/56) sugerem canais consecutivos.
- `0048` 0..~0x3f (knob), `004b` 0..0xc8 (knob), `0086` 0..0x33, `0088`/`004a`/`0064`/`0c75` = 0/1 (botões).
- Quadro grande (0x6b bytes de dados) com IDs consecutivos `0064..007d` = **despejo de um bloco de parâmetros** (parece EQ/dinâmica do canal selecionado): valores como 0x04b0, 0x0014, 0x80c4, 0x5078, 0x8320, 0x01f4, 0x2ee0, 0x4e20.
- A tabela de nomes dos IDs NÃO está no WASM; só dá para mapear por captura rotulada.

## MAPA DE PARÂMETROS (captura 4, rotulada) — CONFIRMADO para canais 1 e 2
Os canais de entrada têm espaçamento de **62 (0x3E) IDs**: `ID(canal n) = ID(canal 1) + 62*(n-1)`.

| Controle (canal 1) | ID canal 1 | ID canal 2 | Faixa |
|---|---|---|---|
| Ganho | 0x0048 | 0x0086 | 0..63 |
| Mute | 0x004A | 0x0088 | 0/1 (**1 = mutado**, a confirmar) |
| Pan | 0x004B | 0x0089 | 0..200 (100 = centro) |
| Fader | 0x004C | 0x008A | 0..1300 (1300 = topo) |
| Envio p/ AUX1 (nível) | 0x004D | 0x008B | 0..1200 |
| Solo (par de IDs) | 0x0057+0x0058 | 0x0095+0x0096 | 0 ou 1200 |

Master L/R (ligados): IDs `0x09F4` e `0x0A61`, 0..1300.
Hipótese: canal 24 -> ID = base + 62*23. Falta confirmar canais altos, AUX 2..8, EQ e dinâmica.

## Ainda NÃO descoberto
- Formato do comando cliente -> mesa (provavelmente o mesmo quadro `80 07 25 ID VALOR CRC`; precisa de teste controlado).
- Pedido de "estado completo" ao conectar (a mesa só manda alterações; o despejo grande 0x64..0x7d veio ao abrir a tela de um canal).
- Medidores de nível (provável tipo 0x71, ainda não decodificado).

## Confirmação: fórmula do canal 24 (captura 5)
Canal 24: ganho `05DA`, mute `05DC`, fader `05DE`, solo `05E9`+`05EA`. Bate exatamente com `ID_canal1 + 62*(n-1)`. **Mapa dos 24 canais confirmado.**
Master: mute L `09F6`, mute R `0A63` (fader L `09F4`, R `0A61`). Solo do master usa `0A00`/`0A01`/`0A6D`/`0A6E`.

## Quadros que o navegador ENVIA (espião no WebSocket)
- Tipo **0x06 = pedido/consulta**: `80 LEN 06 ID1 ID2 ... CRC`, lista de IDs (2 bytes cada) que a tela atual quer ler (ex.: `80 09 06 000d 001a 0027 4081`). O navegador repete isso ~20x/s. O batimento `80 07 06 0000 0000` é o mesmo tipo com IDs 0.
- Falta capturar o quadro de ESCRITA (mexer fader/mute): o filtro anterior só mostrava as últimas linhas de consulta.

## ESCRITA CONFIRMADA (captura do navegador)
Comando **cliente -> mesa**: tipo **0x03**: `80 07 03 ID(2) VALOR(2) CRC16` (mesma CRC). A mesa responde/ecoa com o tipo 0x25.
Exemplos: fader canal 24 -> `80 07 03 05de 034b 4eff`; mute canal 24 = 1 -> `80 07 03 05dc 0001 89df`.
(O envio com tipo 0x25 que testei antes era errado e foi ignorado.)

## ESCRITA TESTADA COM SUCESSO (fader canal 24 = 500)
Enviado `80 07 03 05de 01f4 9ebf`; a mesa **ecoou o mesmo quadro** (tipo 0x03) em ~20 ms. Batimento `80 07 06 00 00 00 00 7f13` a cada 1 s é suficiente para manter a conexão.
Nota: a mesa derruba a conexão se há outro cliente com a página aberta escrevendo ao mesmo tempo (falha anterior); fechar outras abas/celular antes de testar.

## LEITURA CONFIRMADA na mesa real (2026-11-12, cabo, 192.168.1.1)
Pedido (cliente -> mesa): `80 LEN 06 ID1 ID2 ...`. Resposta (mesa -> cliente): **mesmo tipo 0x06, com pares (ID, VALOR)**.
Exemplo: pedido `80 0b 06 004c 0048 004a 05de 773a` -> resposta `80 13 06 004c 0000 0048 0000 004a 0001 05de 01f4 ab9f` (fader CH1 = 0, ganho CH1 = 0, mute CH1 = 1, fader CH24 = 500).
O batimento é o mesmo mecanismo com IDs 0 (resposta com IDs 0 e valores 0).
Ferramenta: `ferramentas/teste_leitura.py`. A mesa responde a cada pedido de forma imediata, sem precisar de assinatura.
Rede: a mesa aceitou IP fixo 192.168.1.1 na LAN (tela NETWORK > LAN, sem DHCP) e fala WebSocket na 8088 pelo cabo.

## MUTE CONFIRMADO PELO OPERADOR (2026-11-12): **0 = MUTADO, 1 = ABERTO (canal ligado)**
(O operador seguiu o roteiro: M aceso -> leitura 0; M apagado -> leitura 1. Sem dúvida restante.)
Leitura do ID `004a` (mute do CH1) com o botão M aceso -> `0`; com o botão M apagado -> `1`. Bate com as capturas antigas (mute apertado e desfeito terminava em `1`) e com a leitura inicial (M apagado, valor `1`). Vale também para o mute do Master (`09f6`/`0a63`), que se comporta do mesmo jeito nas capturas.
Solo: `1200` = ligado, `0` = desligado (nas capturas o par terminava em `0` depois de ligar e desligar).
Fader: valor `500` = **-70,0 dB** na tela da mesa; `0` = -inf (calibração completa pendente, `ferramentas/calibrar.py`).
Pan: `100` = centro, `200` = todo à direita (R).

## MEDIDORES DE NÍVEL — descoberta parcial (2026-11-12, Bluetooth tocando no canal DIGI)
- Os medidores **não** vêm nos pacotes tipo 0x71 (esses só mudam de estado conforme o Bluetooth/player).
- Vêm na **resposta ao pedido de leitura (tipo 0x06)**, em pares (ID, valor), com os IDs que o app pede na tela atual: na aba CH1-8 são `0001..000e`, `0029..002f` e `0c6a..0c77` (34 IDs; resposta de 141 bytes).
- Valor `46517` (`0xB5B5`) = **sem sinal**. Com sinal sobe até ~`61681` (`0xF0F1`). O valor parece um byte repetido nos dois bytes (ex.: `0xCBCB`), de ~181 (silêncio) a ~240 (pico).
- Com música no DIGI, só os IDs `0x000e` e `0x002f` variaram (provável DIGI esquerdo/direito). Falta mapear os demais canais: `ferramentas/medidores_mapa.py`.
- Fone (monitor): segue o **solo**; tela SYSTEM > PHONES escolhe PRE ou POST (antes/depois do fader) por canal. Padrão: tudo em POST.

## MEDIDORES DE NÍVEL — MAPA DECIFRADO (2026-11-12, sinal real nos canais 3, 5 e 11 + música no DIGI)
Leitura: o cliente envia pedidos tipo 0x06 com os IDs de medidor (~10x/s) e a mesa responde com pares (ID, valor).
- **Cada ID guarda 2 canais**: valor de 16 bits = (byte alto, byte baixo). **Sem sinal = 0xB5B5 (46517)**, ou seja, cada byte vale **181** em silêncio.
- **Canais 1 a 24: ID = 0x0002 + (canal − 1) // 2.** Confirmado: canal 3 -> 0x0003, canal 5 -> 0x0004, canal 11 -> 0x0007. Nos três, o canal ímpar variou no **byte baixo**. **Canal par = byte alto: CONFIRMADO** (canal 4 -> ID 0x0003 byte alto; canal 20 -> ID 0x000B byte alto).
- **DIGI**: ID 0x000E (dois bytes: provavelmente L e R). `0x0001` fica em 0 (não usado).
- Há **3 blocos iguais** espaçados de 13 IDs: A = 0x02..0x0E, B = 0x0F..0x1B (A+13), C = 0x1C..0x28 (A+26). O bloco A é o medidor de entrada. **Testado com o fader do canal subindo (canais 4 e 20): os três blocos ficaram IDÊNTICOS e não dependem do fader**, então nenhum é pós-fader; usar só o bloco A.
- 0x2F e 0x30 reagiram à música no DIGI (provavelmente MAIN L/R, ou saída). Não decifrado.
- Escala: o byte sobe de 181 (silêncio) a ~240 (pico visto). **Conversão para dB ainda não calibrada**: no painel usar `(byte − 181) / (240 − 181)` limitado a 0..1 (relativo), até compararmos com o medidor da mesa.
- Código de referência:
```python
def byte_do_canal(valores, canal):
    v = valores.get(0x0002 + (canal - 1) // 2)
    if v is None: return None
    return (v & 0xFF) if canal % 2 == 1 else (v >> 8) & 0xFF   # par = byte alto (confirmado)
```

## CALIBRAÇÃO DO FADER (confirmada na mesa real, 2026-11-12, `ferramentas/calibrar.py`, 17 pontos)
**dB = (valor − 1200) / 10**, linear, de **−70 dB (valor 500)** a **+10 dB (valor 1300)**; **valor 0 = −∞**. Exemplos: 1200 = 0 dB, 1300 = +10, 800 = −40, 600 = −60, 783 = −41,7, 1017 = −18,3. Resolução: 1 unidade = 0,1 dB. Valores entre 1 e 499 (abaixo de −70 dB) não foram medidos.
Dados brutos: `dados/calibracao_fader_ch24.csv`. Ganho de entrada (0..63) e envios AUX (0..1200) ainda sem calibração.

## CALIBRAÇÃO DO GANHO DE ENTRADA (confirmada na mesa real, 2026-11-12, `calibrar.py 05da`)
**O valor do ganho já é o dB mostrado na tela: 1 unidade = 1 dB, de 0 a 63 dB** (3 -> 3, 9 -> 9, 27 -> 27, 48 -> 48, 63 -> 63...). Dados: `calibracao_ganho_ch24.csv` (as 4 primeiras linhas, com valor 0, foram digitadas antes de mexer o ganho e não contam).

## MAPEAMENTO GUIADO (2026-11-12, 24 passos, `ferramentas/mapa_ids.json`)
Para um canal `n` (1..24): `off = 62 * (n - 1)`. IDs abaixo = **ID do canal 1 + off**.

### Envios do canal (confirmados: AUX2, AUX8, MAIN L/R, FX1, FX2; AUX3..7 por sequência)
| Controle | ID (canal 1) | Faixa |
|---|---|---|
| Envio AUX k (k=1..8) | `0x004D + (k-1)` | 0..1200 (1200 no topo; relação com dB **não medida**) |
| Envio MAIN L | `0x0055` | 0..1200 (repouso 1200) |
| Envio MAIN R | `0x0056` | 0..1200 (repouso 1200) |
| Solo (par) | `0x0057` / `0x0058` | 0 ou 1200 |
| Envio FX 1 / FX 2 | `0x0059` / `0x005A` | 0..1200 |

### Chaves do canal
| Controle | ID (canal 1) | Observação |
|---|---|---|
| 48 V (phantom) | `0x0041` | **CONFIRMADO pelo operador (2026-11-12): 1 = 48 V LIGADO, 0 = desligado** (CH24: botão 48v aceso -> leitura 1; apagado -> 0) |
| Gate ligado | `0x0042` | 0/1 (provável 1 = ligado) |
| Fase invertida | `0x0049` | 0/1, **sem confirmar qual é qual** (captura começou em 0 e terminou em 1) |
| Atraso | `0x005C` | 0..46 vistos para "uns 5 ms": unidade desconhecida (talvez 0,1 ms) |
| Compressor ligado | `0x005D` | 0/1 (provável 1 = ligado) |

### EQ paramétrico do canal (bandas de 4 IDs: tipo, freq, ganho, Q)
Banda `b` (1..5): tipo `0x006A + 4(b-1)`, **freq `0x006B + 4(b-1)`**, **ganho `0x006C + 4(b-1)`**, **Q `0x006D + 4(b-1)`**; o despejo visto cobre `0x0064..0x007D`.
- **Frequência** (corrigido em 2026-12-14): de 100 Hz para cima, em Hz inteiros; **abaixo de 100 Hz, bit 15 (`0x8000`) ligado e o resto em décimos de hertz** (`33568` = 80,0 Hz, `0x8339` = 82,5 Hz). O bit 15 NÃO quer dizer "banda desligada". Conferido escrevendo no CH24 e lendo o app original: 0x8000+900 = 90.0 Hz, 0x8000+1500 = 150 Hz, valor solto 90 = 90.0 Hz. Antes se lia `valor & 0x7FFF` como Hz (80 Hz aparecia como 800 Hz) e se preservava o bit 15 ao escrever (o que gravava 40 Hz ao pedir 400 Hz sobre uma banda em 80 Hz). (`0x0190` = 400 Hz, `0x09C4` = 2500 Hz, `0x2EE0` = 12000 Hz, `0x4E20` = 20000 Hz)
- **Ganho**: **500 = 0 dB, passo de 0,1 dB** (valor 560 visto ao pedir +6 dB). Faixa total não medida.
- **Q**: valor / 100 (100 = Q 1,00; vistos 90..204).

### EQ da saída MAIN L (e MAIN R = mesmos IDs + `0x006D`, mirando L&R ligados)
Base do master L: `0x09F4` (fader). Offsets: mute `+2` (`0x09F6`), **atraso `0x09F9`** (0..54 vistos, unidade desconhecida), solo `0x0A00/0x0A01`, **bypass do EQ `0x0A03`** (0/1), **corta-graves (HP) freq `0x0A06`**, **corta-agudos (LP) freq `0x0A08`** (valores >20000 parecem "desligado"), bandas `b` (1..7): tipo `0x0A09 + 4(b-1)`, **freq `0x0A0A + 4(b-1)`**, **ganho `0x0A0B + 4(b-1)`**, **Q `0x0A0C + 4(b-1)`** (mesmas regras de freq/ganho/Q do canal).
MAIN R: HP `0x0A73`, LP `0x0A75`, bypass `0x0A70`, atraso `0x0A66`, banda 1 freq/ganho/Q `0x0A77/0x0A78/0x0A79`.

### Grupos (hipótese, a confirmar)
DCA 1 com o CH24: ID `0x0BD0` valor 128; grupo de mute 1 com o CH24: ID `0x0BF3` valor 128. 128 = `0x80` parece **máscara de bits** (bit 7 = canal 24 dentro de um byte para os canais 17..24). Faltam os IDs dos outros bytes (canais 1..16) e dos demais grupos.

### O que ficou de fora
Dos 25 passos foram gravados 24; o **Hi-Z foi pulado** (sem ID). O 48 V foi confirmado depois (1 = ligado, 0 = desligado).

## CONFIRMAÇÕES GUIADAS (2026-11-12, `ferramentas/confirmar_guiado.py`, 18 passos, `ferramentas/confirmacoes.json`)
IDs abaixo = ID do canal 1 + 62*(n-1), salvo quando dito o contrário.

### Atraso do canal — `0x005C`
**Unidade 0,1 ms**: 10,0 ms = valor 100 (e o mapeamento anterior viu ~46 para "uns 5 ms"). Faixa máxima não medida.

### EQ paramétrico do canal (bandas de 4 IDs)
Banda `b`: tipo `0x6A+4(b-1)`, **freq `0x6B+4(b-1)`**, **ganho `0x6C+4(b-1)`**, **Q `0x6D+4(b-1)`**. Confirmado: banda 2 freq (`0x6F`: 400 -> 1019 ao pedir ~1000 Hz), banda 3 ganho (`0x74`: 500 -> 560 ao pedir +6,0 dB), banda 4 Q (`0x79`: 100 -> 216 ao pedir ~2,00).
- freq = `valor & 0x7FFF` Hz; **ganho = (valor - 500) / 10 dB**; **Q = valor / 100**.
- **Bit 15 da frequência (`0x8000`) ligado = filtro DESLIGADO** (confirmado no HP; provável nas bandas).
- **Corta-graves (HP)**: freq no ID `0x67` (`0x80C4` desligado = 196 Hz guardado; ligado em ~100 Hz virou `0x006C` = 108); o ID `0x68` também mudou (21 -> 23), provavelmente inclinação/tipo (a confirmar). LP: ID `0x69` (provável).
  - **Escrita (2026-12-09)**: o painel passou a escrever no `0x67` (20 a 400 Hz; bit 15 ligado = desligar). **Ainda NÃO confirmado na mesa real**: falta o teste guiado no CH 24 (a mesa obedece? o bit 15 desliga na escrita? o `0x68` precisa mudar junto?). O `0x68` continua fora da lista permitida.

### Chaves do canal — CONFIRMADAS por leitura direta (2026-11-12, `calibrar.py`, estado mostrado no app x valor)
| Controle | ID (canal 1) | 1 | 0 |
|---|---|---|---|
| Gate | `0x0042` | **LIGADO (ON)** | desligado |
| Fase | `0x0049` | **normal (botão "+")** | **invertida (botão "−")** |
| Compressor | `0x005D` | **LIGADO (ON)** | desligado |
| 48 V | `0x0041` | LIGADO | desligado |
| Mute | `0x004A` | aberto | **MUTADO** |
Nota: o mute e a fase têm o 0 como estado "ativo"; gate, compressor e 48 V têm o 1.

### DCA (4 grupos, 9 IDs cada) — globais, não por canal
DCA `k` (1..4): base `0x0BCC + 9(k-1)`: **+0 fader** (`0x0BCC` = DCA1; 1000 = -20 dB, mesma escala do fader dos canais), **+3 máscara dos canais 1..16** (bit `canal-1`), **+4 máscara dos canais 17..24** (bit `canal-17`). Confirmado: DCA1 ch1 -> `0x0BCF` = 1; DCA1 ch9 -> `0x0BCF` = 256; DCA1 ch24 -> `0x0BD0` = 128; DCA2 ch24 -> `0x0BD9`; DCA3 -> `0x0BE2`; DCA4 -> `0x0BEB`. Os IDs +1, +2, +5..+8 (mute, solo, etc.) não foram identificados.

### Grupos de mute (4 grupos, 5 IDs cada) — globais
Grupo `k` (1..4): base `0x0BF2 + 5(k-1)`: **+0 máscara dos canais 1..16**, **+1 máscara dos canais 17..24**. Confirmado: MG1 ch1 -> `0x0BF2` = 1; MG1 ch24 -> `0x0BF3` = 128; MG2 ch24 -> `0x0BF8`; MG3 -> `0x0BFD`; MG4 -> `0x0C02`. IDs +2..+4 (ativação do grupo etc.) não identificados.

## SEGUNDA RODADA DE CONFIRMAÇÕES (2026-11-12) — correções e novos IDs

### Atraso do canal (`0x5C`): faixa **0..100** (0..10,0 ms), unidade 0,1 ms
O operador informou que o máximo do app é **10 ms**; 20 ms e "máximo" gravaram os dois o valor 100 (a mesa limita). Escrever só 0..100.

### Bypass do EQ da saída — CORRIGE a suposição anterior
ID `0x0A03` (MAIN L; R = `0x0A70`): botão BYPASS **aceso -> 0**, **apagado -> 1** (leitura direta). Ou seja: **0 = bypass LIGADO (EQ fora do caminho), 1 = EQ ativo**.

### DCA — CORRIGE o layout: base real `0x0BCB + 9(k-1)`
+0 **ligado/desligado do DCA** (`0x0BCB` = DCA1; botão "OFF" da tela PARAM; apertar -> 1, **provável 1 = DCA ligado**), +1 **fader** (`0x0BCC`; 0..1300, mesma escala; topo = 1300), +4 máscara canais 1..16, +5 máscara canais 17..24. Mute e solo do DCA não foram gravados (passos pulados).

### Grupos de mute — base real `0x0BF1 + 5(k-1)`
+0 **ATIVAR o grupo** (`0x0BF1` = grupo 1, `0x0BF6` = grupo 2; tocar -> 1, **1 = grupo ativo, os canais do grupo são mutados**), +1 máscara canais 1..16, +2 máscara canais 17..24.

### Compressor do canal (IDs do canal 1 + off): `0x5F`..`0x63`
| Parâmetro | ID (ch1) | Unidade (confirmada) |
|---|---|---|
| Attack | `0x005F` | 0,1 ms (padrão 100 = 10,0 ms; pedido 30 ms -> 299) |
| Release | `0x0060` | 0,1 ms (padrão 5000 = 500 ms; pedido 200 ms -> 1996) |
| Threshold | `0x0061` | magnitude em 0,1 dB com **bit 15 = sinal negativo**: -20,0 dB -> `0x80C8` (0x8000 + 200). Padrão 0 = 0,0 dB |
| Ratio | **`0x005E`** (confirmado o ID: CH24 `0x05F0`) | 1:1 = **100**; ao subir o ratio o valor foi para **6000**. **CONFIRMADO (calibrar.py, 13 pontos): valor = N × 100 para "1:N"** (1:1 = 100, 1:2 = 200, 1:3.3 = 330, 1:12.01 = 1201, 1:16.02 = 1602, 1:20.24 = 2024). **Acima de 2024 o app mostra "Infinity"** (leituras 4012 e 6000) e o **máximo do controle é 6000**. Faixa de escrita: 100..2024 (ratio numérico) e 6000 (Infinity) |
| Ganho de saída (make-up) | `0x0063` | 0,1 dB, **1200 = 0 dB** (pedido +6,0 dB -> 1260) |

### Gate: threshold NÃO identificado
O passo do gate (threshold -40 dB) mexeu no mesmo ID `0x0061` do compressor (`0x818B` = bit de sinal + 395 -> -39,5 dB): o operador provavelmente estava na tela do compressor. **Refazer** com a tela GATE aberta. O ID `0x0033` muda sozinho (ruído, ignorar).

### Terceira rodada (2026-11-12)
- **Ratio do compressor do canal**: ID **`0x005E`** (o `0x62` que eu tinha suposto estava errado; `0x62` fica sem identificar, talvez joelho). Padrão 1:1 = 100.
- **Compressor da SAÍDA (MAIN)**: o ratio de MAIN L é `0x09FB` (= base do master `0x09F4` + 7) e o de MAIN R `0x0A68` (+0x6D): ambos 100 -> 6000 no mesmo teste. O resto do bloco do compressor da saída provavelmente segue o do canal, a confirmar.
- **Threshold do GATE**: ID **`0x0043`** (+ off; CH24 `0x05D5`). **Unidade 1 dB, valor = -threshold**: padrão `80` = -80 dB; -40 dB = `40`. Faixa de escrita sugerida 0..80 (-80..0 dB), a confirmar.
- Bypass do EQ da saída ao vivo: leitura direta (botão BYPASS aceso -> 0, apagado -> 1).

### Esclarecimentos do operador (2026-11-12, prints do app)
- **DCA não tem mute nem solo**: a tela mostra só o botão **OFF/ON** (ID `0x0BCB + 9(k-1)`) e o fader. Não procurar IDs de mute/solo do DCA.
- **Ratio do compressor**: o app mostra "1 : N". Aceita 1:4, 1:20, 1:5.01, 1:16.06; o **último valor numérico é 1:20.24 e o seguinte é "Infinity"** (máximo). Falta a tabela valor -> N (ver `calibrar.py ... 05f0 ratio_ch24`).

### Ratio do compressor — tabela confirmada (2026-11-12)
`ratio = valor / 100` para valores de 100 a 2024 (1:1 a 1:20.24), com 2 casas decimais. Valores **maiores que 2024 aparecem como "Infinity"** no app; o teto é **6000**. Para o painel: mostrar "1 : N" (N = valor/100, até 2 casas) ou "∞" quando valor > 2024; escrever só 100..2024, ou 6000 para "Infinity".

## Mapeamento automático com o app nativo (sessão atual)
- Método: abrir `software-original/Veio com mesa/AX24S.25.09.12.001.APP .exe`, conectar em 192.168.1.1; `ferramentas/capturar_acao.py` escuta (só leitura) enquanto um script (`win.ps1` no scratchpad) dá cliques reais de mouse na janela. O app web no Chrome/navegador embutido NÃO serve: o canvas ignora cliques sintéticos.
- Validação: M do CH21 → ID 0x0522 (0 ↔ 1), igual ao mute já mapeado (0 = mutado). Desfeito.
- **LINK L&R do master → ID 0x0BF0**: observado 0 → 16 ao alternar (ligado = 16 é o provável, pois o app estava ligado no início; confirmar a polaridade lendo o valor com o LINK ligado). Voltou ao estado original.
- Pendentes: Hi-Z, DCA (fader/mute/solo), envios AUX/FX dos demais canais, GEQ.
- **LINK de canais em par (CH23&24) → ID 0x0BEF**: máscara com 1 bit por par (par 12 = canais 23&24 → 2048 = bit 11); ligar também copia o pan do canal 24 (IDs 0x059F e 0x05DD, valores 100/200). Alternado duas vezes e restaurado (ligado→desligado, pan central).
- Tela do canal do app original (CH24): GAIN, DELAY, PHASE, 48v, PAN, PEQ, GATE, COMP, DCA GROUP 1–4, MUTE GROUP 1–4, LINK, COPY/PASTE, SELECT (PARAMETERS/FADER), 10 envios (AUX1–8, FX1–2) com POS/PRE e LEFT/RIGHT. **POS/PRE por envio** ainda não mapeado. Hi-Z não aparece como botão nessa tela (talvez dentro do quadro GAIN).
- **Hi-Z do canal 1 → ID 0x0040** (1 = Hi-Z ligado, 0 = desligado; alternado duas vezes e restaurado). O botão HI-Z só existe nos canais com entrada Hi-Z (CH1 tem; CH24 não tem). A tela do CH1 também mostra a cadeia de entrada (INPUT 50% → REC1 IN → INPUT → MIC/LINE 1 → GAIN), ainda não mapeada.
- **PRE/POS do envio AUX1 do canal 24 → ID 0x05DF**: bit 15 (32768) = PRE, 0 = POS. Os outros envios provavelmente usam os bits vizinhos (AUX2 = bit 14...); confirmar um a um. Restaurado para POS.
- Pendentes: DCA 2–4 e grupos de mute 2–4, fader/mute/solo dos DCA, envios dos demais canais, GEQ, cadeia de entrada.
- **DCA 1–4 e grupos de mute 1–4 do canal 24** (cada um alternado ligado→desligado e restaurado; valor 128 = bit do canal 24 no byte dos canais 17–24): DCA1 `0x0BD0`, DCA2 `0x0BD9`, DCA3 `0x0BE2`, DCA4 `0x0BEB` (passo de 9 IDs por DCA); grupo de mute 1 `0x0BF3`, 2 `0x0BF8`, 3 `0x0BFD`, 4 `0x0C02` (passo de 5). Cada grupo ocupa vários IDs consecutivos (um byte por bloco de 8 canais); os bytes dos canais 1–8 e 9–16 ainda não foram mapeados.
- **Atribuição aos DCA (tela DCA1–4 do app, DCA1 como exemplo; cada item alternado e restaurado):** a pertinência é uma máscara de 32 bits em 2 IDs por DCA: `0x0BCF` = canais 1–16 (CH1 = bit 0 → 1; CH9 = bit 8 → 256) e `0x0BD0` = canais 17–24 (bits 0–7; CH24 = 128), DIGI L+R (bits 8–9 → 768), FX1 (bit 10 → 1024), FX2 (bit 11) e AUX1 (bit 12 → 4096; AUX2–8 seguem). Os demais DCA usam passo de 9 IDs (DCA2 = `0x0BD8`/`0x0BD9`, DCA3 = `0x0BE1`/`0x0BE2`, DCA4 = `0x0BEA`/`0x0BEB`), coerente com o que foi medido no canal 24.
- **Botão ON/OFF do DCA1 → ID 0x0BCB** (1 ↔ 0; provável "DCA desligado/mutado", confirmar a polaridade). DCA2–4 devem usar passo de 1 ou de 9 (a confirmar).
- Pendentes: fader do DCA (ver abaixo), solo do DCA (a mesa tem "FADER" e "PARAM" na tela), envios dos demais canais (ids de AUX/FX por canal), GEQ, cadeia de entrada do CH1.
- **Fader do DCA 1 → ID 0x0BCC** (0..1150 na captura, mesma escala do fader de canal; restaurado a 0). DCA2–4 devem andar de 9 em 9 IDs (a confirmar). A tela de DCA do app só tem PARAM (atribuição + OFF) e FADER; não há solo de DCA.
- **Envios por canal (confirmado no CH1):** cada canal ocupa 62 IDs (0x3E). `id(canal c, controle X) = id(canal 24, X) − (24 − c) × 0x3E`. Prova: AUX2 do CH1 = **0x004E** (= 0x004D, que é o AUX1 do CH1, + 1) e a leitura do envio mostrou −99,8 dB para o valor 202, batendo com dB = (v − 1200)/10. Logo os mapas do canal 24 (`mapa_ids.json`: AUX2 0x05E0 … AUX8 0x05E6, MAIN L 0x05E7, MAIN R 0x05E8, FX1 0x05EB, FX2 0x05EC) valem para os 24 canais pela fórmula acima. Restaurado a −∞.
- **CORREÇÃO sobre PRE/POS:** o valor 32768 lido em 0x05DF (AUX1 do CH24) é o **bit 15 da própria palavra do envio** (PRE = 0x8000 + nível), não uma máscara separada. Cuidado: escrever só o nível em um envio apaga o PRE desse envio (volta para POS).
- Pendentes: GEQ, cadeia de entrada do CH1 (INPUT → REC1 IN → MIC/LINE), mapear POS/PRE dos demais envios pela mesma regra (bit 15), polaridade do LINK L&R e do OFF dos DCA.
- **GEQ da saída (MAIN LEFT; RIGHT = +0x6D)**: 15 bandas de ±12 dB (25, 40, 63, 100, 163, 250, 400, 630, 1k, 1,6k, 2,5k, 4k, 6,3k, 10k, 12k Hz). Banda 1 = **0x0A27** (R: 0x0A94), banda 2 = 0x0A2B (R: 0x0A98), **banda 15 = 0x0A5F** (R: 0x0ACC); passo de 4 IDs por banda. Valor central (0 dB) = **498**; arrastando o fader o valor subiu até 564 (escala a calibrar). **GEQ ON → 0x0A02** (R: 0x0A6F), 1 = ligado. O botão "GEQ" do app só troca a vista (não envia nada). Todas as bandas e o ON foram restaurados.
- Tela de saída (MAIN > LEFT) do app: DELAY, PHASE, GEQ/PEQ (7 bandas + HP/LP com FILTER e SLOPE), BYPASS, RESET, "SENDS ON FADERS" (CH1-8 / CH9-16 / CH17-24 / DIGI-FX com POS/PRE), COMP da saída.
- Pendente: cadeia de entrada do CH1 (INPUT → REC1 IN → MIC/LINE), compressor da saída, fader dos DCA 2–4 e OFF dos DCA 2–4 (confirmar o passo de 9 IDs).
- **Hi-Z existe só nos canais 1 e 2** (informado pelo usuário e confirmado na mesa): CH1 = 0x0040, CH2 = 0x007E (1 = ligado). Alternado e restaurado.
- **CORREÇÃO (revisão):** o zero do GEQ é **500** (a varredura `varreduras/base.json` mostra as 30 bandas em 500; o 498 visto antes era só a posição do fader ao começar a arrastar). Faixa adotada 380..620 (±12 dB, mesma escala do EQ do master). **LINK L&R do master confirmado:** 0x0BF0 = 16 com o LINK ligado (varredura base), 0 desligado; LINK de pares 0x0BEF = 0 sem pares.

- **Envios em dB (conferido na tela do app original):** o app mostra os envios em dB com o mesmo cálculo do fader, mas a escala vai só até 0 dB. LEFT/RIGHT em 1200 aparecem como `0.0`, AUX em 0 aparecem como `-∞`, e o envio AUX2 do CH1 com valor 202 mostrou −99,8 dB. Fórmula: dB = (valor − 1200) / 10, topo = 1200 = 0 dB.

- **Fader master dos AUX (confirmado na mesa, 2026-11-13):** AUX1 = **0x068C**, AUX2 = **0x06F9**; passo 0x6D (109) como o MAIN; AUX3..8 por sequência (AUX8 = 0x0987, não confirmado). Escala do fader do canal: dB = (valor − 1200) / 10, 0..1300 (o app mostrou −32,9 dB para 871 e −∞ para 0). AUX1 e AUX2 estão com LINK ligado no app, mas mover o AUX1 mudou só o 0x068C. Valores devolvidos: AUX1 −35,7 dB, AUX2 −∞.

- **Calibração dos medidores (2026-11-13, comparando com o medidor do app original, DIGI com Bluetooth):** dB ≈ byte − 252 (cerca de 1 dB por unidade, ±2 dB). Observado: byte 222 ≈ −30 dB (base da escala), 231 ≈ −21, 238 ≈ −14. A escala do app original vai de −30 a +14 dB. Limite: o sinal de teste chegou no máximo a ≈ −13 dB, então a parte de 0 dB para cima é extrapolada. O painel usa essa escala para a barra e para o texto do VU da tela Mídia.

- **Pendência da calibração dos medidores:** validada só de −30 a cerca de −11 dB (Bluetooth no DIGI no volume máximo e áudio no CH24 deram no máximo o byte 240). Não se sabe se o byte trava em 240 ou se o sinal só não passou disso. O DIGI não tem ganho. Falta repetir com microfone ou instrumento no CH24, subindo o ganho (0, 10, 20, 30) com o fader em −∞, e comparar com a barra do app original. Até lá a faixa acima de ≈ −11 dB é extrapolada.

## Mapeamento complementar com o app nativo (2026-11-13)
- **DCA 2, 3 e 4, fader:** 0x0BD5, 0x0BDE, 0x0BE7 (passo 9, confirmado nos três). **Liga/OFF do DCA 2:** 0x0BD4 (1 = ON, verde; 0 = OFF); DCA 3 e 4 por passo 9 (0x0BDD, 0x0BE6), não testados.
- **Origem dos canais 1 e 2** (botão laranja "INPUT" na tela do canal): **CH1 = 0x0B1F, CH2 = 0x0B20**; 1 = entrada analógica (INPUT), 0 = retorno USB (REC1/REC2 PLAY). As barras "INPUT 50%" e "REC 50%" na tela são só leitura (arrastar não escreve nada). Os outros canais não têm esse botão.
- **Compressor da saída MAIN** (L; R = L + 0x6D): ON = **0x09FA** (1 = ligado; testado), ratio 0x09FB (100 = 1:1), attack 0x09FC (0,1 ms; faixa vista 30..2532 = 3,0..253,2 ms; testado), release 0x09FD (5000 = 500 ms), threshold 0x09FE, gain 0x09FF (1200 = 0 dB). Ratio, release, threshold e gain foram só lidos com os valores de fábrica batendo com a tela. O RESET da tela volta o compressor ao padrão.
- **PRE/POS dos envios:** bit 15 da própria palavra do envio vale para todos: AUX2 e AUX3 do CH2 (0x008C e 0x008D), FX1 do CH2 (0x0097) e MAIN L do CH2 (0x0093, 0x8000 + 1200 = 33968 em PRE). POS = bit 15 desligado.
- **Faixa real do GEQ da saída:** **380..620** (500 = 0 dB, ±12 dB, passo 0,1 dB), confirmado arrastando a banda 1 ao fundo e ao topo. O RESET do GEQ escreve 122 IDs de uma vez e volta tudo a 500.
- **Ainda sem mapa:** COPY/PASTE (função do próprio app), tela DIGI-FX (envios do DIGI e dos FX), aba SYSTEM, ratio/release/threshold/gain do compressor da saída com faixas medidas, polaridade dos botões DCA 3 e 4.

### Barramentos AUX 1 a 8 (2026-11-13, ID por escrita/leitura no AUX1 e AUX2, restaurado)
Cada AUX k tem o mesmo layout do MAIN a partir do fader **F = 0x068C + 0x6D·(k−1)** (AUX1 0x068C, AUX2 0x06F9, … AUX8 0x0987; fader 0..1300 em dB = (v−1200)/10):
| Controle | ID | Observação |
|---|---|---|
| Mute | F+2 | 0 = mutado, 1 = aberto (visto no app: botão M vermelho com 0) |
| Atraso | F+5 | só leitura |
| Compressor ON / ratio / attack / release / threshold / ganho | F+6 … F+11 | ON escrito e lido no AUX1; os valores de fábrica batem com a tela |
| Solo | F+12 e F+13 | 1200 = solo ligado, 0 = desligado (só leitura no painel) |
| GEQ ligado | F+0xE | 1 = ligado, escrito e lido no AUX1 |
| Bypass do EQ | F+0xF | só leitura |
| GEQ banda b (1..15) | F+0x33+4·(b−1) | 380..620 (500 = 0 dB), escrito e lido no AUX1 banda 1 |
**MAIN:** com o LINK L&R ligado (0x0BF0 = 16), mutar o L muda também o R (0x09F6 e 0x0A63 juntos). Solo do MAIN: 0x0A00 e 0x0A6E (1200 = ligado). IDs de mute dos AUX 1 a 8 confirmados no app: 0x068E, 0x06FB, 0x0768, 0x07D5, 0x0842, 0x08AF, 0x091C, 0x0989; faders dos AUX 2 a 8 também confirmados no app (0x06F9, 0x0766, 0x07D3, 0x0840, 0x08AD, 0x091A, 0x0987).

### DIGI e retornos FX (2026-11-13, IDs vistos no app, tudo restaurado)
- **DIGI** é estéreo (canais 25 = L e 26 = R, layout dos canais com passo 0x3E): mute **0x061A / 0x0658** (os dois mudam juntos), pan 0x061B, fader **0x061C / 0x065A** (valor 1183 = −1,7 dB lido na mesa), envios AUX1..8 0x061D..0x0624, MAIN L 0x0625 (33968 = PRE + 1200). O DIGI tem solo ligado na mesa (S verde no app, estado de antes do teste, não mexido).
- **FX1:** fader **0x0B53**, mute **0x0B54**, envios AUX1..8 **0x0B55..0x0B5C** (só o AUX1 foi mexido), solo **0x0B5F/0x0B60** (1200 = ligado). **FX2 = FX1 + 0x2D:** fader 0x0B80, mute 0x0B81, AUX1 0x0B82, solo 0x0B8C/0x0B8D.

### Aba SYSTEM do app original (2026-11-13) — o que existe e o que foi mapeado
- **Menu lateral:** SYSTEM, SCENE, COPY, MUTE GROUP, PHANTOM GROUP, SIGNAL. Em SYSTEM: NETWORK, RESET, LOCK, RECORD, PHONES, LANGUAGE, VERSION, INPUT, OUTPUT.
- **INPUT** (mapeamento de canais de entrada, canal físico → canal lógico CH1..CH24) e **OUTPUT** (AUX1..AUX8): só olhei, estão em identidade. **Não mapeei** os IDs: mexer no mapeamento muda o roteamento da mesa e a única volta é o RESET (que escreve muita coisa).
- **PHONES** (monitor de fones, PRE/POST por fonte: CH1..CH24, DIGI, FX1, FX2, AUX1..AUX8, MAIN L/R, mais botões de grupo CH1-8, CH9-16, CH17-24, DIGI-FX, AUX1-8): todos em POST (verde) de fábrica. Observado: o par de IDs do canal c é **0x57 + 0x3E·(c−1)** e o seguinte (CH1 0x57/0x58, CH2 0x95/0x96, CH24 0x5E9/0x5EA), valor 32768 = estado de fábrica POST, e o clique em PRE zera o par. **Confirmado em 2026-12-15** (app original no navegador, uma conexão só, cada clique desfeito e conferido por leitura direta): **PRE = 32768 (bit 15), POST = 0**, e o estado de fábrica é POST = 0 (a frase acima, de 32768 = POST, estava invertida). CH1..CH24, AUX1..AUX8, FX1 e FX2 gravam **os dois IDs do par com o mesmo valor** (CH1 0x57/0x58, CH24 0x5E9/0x5EA, AUX1 0x0698/0x0699, FX1 0x0B5F/0x0B60, FX2 0x0B8C/0x0B8D). DIGI e MAIN gravam só um ID por lado em PRE: DIGI L = 0x0627 e R = 0x0666 (o app também escreve 0x0628 e 0x0665 = 0), MAIN L = 0x0A00 (e 0x0A01 = 0) e MAIN R = 0x0A6E (e 0x0A6D = 0). Em POST o app grava 0 em todos. Os botões de grupo (CH1-8, CH9-16, CH17-24, DIGI-FX, AUX1-8) não foram testados; só espalham o valor pelos itens do grupo. O painel ainda não tem tela de PHONES.
- **Não mexidos de propósito:** NETWORK (muda a rede da mesa), RESET, LOCK, LANGUAGE, SCENE (grava na memória da mesa), SIGNAL (gerador de sinal), RECORD, COPY/PASTE, PHANTOM GROUP, VERSION. O painel já cobre cenas e grupos de mute por conta própria.

- **DCA 3 e 4, liga/OFF (confirmado no app em 2026-11-14):** DCA3 = **0x0BDD**, DCA4 = **0x0BE6** (passo 9 a partir do DCA1 = 0x0BCB). Clicar em OFF no app levou o valor a 1 (ON) e o clique seguinte devolveu a 0 (OFF), igual ao DCA2: **1 = ON, 0 = OFF** nos quatro DCA. Estado final lido: todos em 0, como estavam.

### DIGI: tela de canal (2026-11-14, teste automatico com o app original, tudo restaurado)
- O DIGI segue a formula dos canais com canal 25 = L e 26 = R (+0x3E). Confirmado mexendo no app original e lendo os IDs (`mapear_guiado.py`, passos `digi_*`; L e R mudam juntos nos dois lados):
  - **Atraso** 0x062C / 0x066A (0..100, 0,1 ms por unidade; a roda do mouse muda 0,1 ms).
  - **Fase** 0x0619 / 0x0657 (1 = normal, 0 = invertida).
  - **Pan** 0x061B / 0x0659 (100 = centro; os dois lados mudam juntos).
  - **Gate liga** 0x0612 / 0x0650 (1 = ligado) e **Compressor liga** 0x062D / 0x066B (1 = ligado); no estado de antes do teste os dois estavam ligados.
  - **EQ banda LOW**: frequencia 0x063B / 0x0679 (bit 15 ligado, resto em 0,1 Hz: 33568 = 80,0 Hz) e ganho 0x063C / 0x067A (500 = 0 dB).
- O EQ do DIGI no app original tem **HP e LP + 4 bandas (LOW, L MID, H MID, HIGH)**, diferente do canal (HP + 5 bandas); so a banda 1 foi conferida. Threshold, ratio etc. do gate/compressor do DIGI nao foram medidos.
- O painel (tela de canal em modo DIGI) usa so o confirmado: volume, mute, pan, atraso e fase. Envios do DIGI e EQ/gate/compressor ficaram escondidos ate serem mapeados (envio tem bit PRE/POS e botoes L/R por AUX).
- Observacao de teste: a frequencia da banda LOW do DIGI ficou em 80,2 Hz (era 80,0): a roda anda em passos nao exatos.


## Tabelas de roteamento: CANDIDATAS (2026-11-27, achadas na varredura `ferramentas/varreduras/base.json`, sem mexer na mesa)
Quatro corridas de IDs consecutivos, todas em "identidade" (1, 2, 3…), com o tamanho exato das telas de roteamento do app. **Hipótese, não confirmada** (confirmar com `confirmar_guiado.py --grupo roteamento`, que pede a palavra SIM):
- `0x0B2F`..`0x0B48`: 26 entradas (CH1..CH24 + DIGI L/R), provável **SYSTEM > INPUT**.
- `0x0B49`..`0x0B52`: 10 entradas (AUX1..AUX8 + MAIN L/R), provável **SYSTEM > OUTPUT**. O ID seguinte, `0x0B53`, é o fader do FX1 (consistente com a ordem dos blocos).
- `0x0ADF`..`0x0AEE` e `0x0AEF`..`0x0AFE`: 16 + 16 entradas, prováveis **placa de som USB (entrada e saída)**.
Nada disso está em `protocolo.py`: o painel não lê nem escreve esses IDs.

## Medições de 2026-12-05 (atraso e compressor da saída, gate do canal)
Feitas movendo cada controle no app original e comparando duas leituras completas da mesa (só o ID do controle mudou). Valores originais restaurados e conferidos depois de cada bloco.
- **Atraso da saída MAIN L `0x09F9`:** unidade 0,1 ms; máximo aceito 100 (= 10,0 ms). Persiste depois de reiniciar a mesa.
- **Compressor da saída MAIN L (R = L + 0x6D):** attack `0x09FC` (0,1 ms; 10,0 ms = 100, 452,6 ms = 4526), release `0x09FD` (0,1 ms; 500 ms = 5000, 2260 ms = 22604), threshold `0x09FE` (0,1 dB, bit 15 = negativo; -44,0 dB = 33208), gain `0x09FF` (1200 = 0 dB; 5,9 dB = 1259). O botão RESET restaura os valores e **liga** o compressor.
- **Gate do canal** (medido no CH24; mesmo passo de 62 IDs por canal): threshold `0x0043` (80 = -80 dB, 57 = -57 dB), **attack `0x0045`** (ms inteiros; 3 -> 61), **decay `0x0046`** (x2 = 2, x4 = 4), **hold `0x0047`** (ms; 590 = 590 ms). O RESET do gate não muda o ON. Extremos de attack, decay e hold ainda não medidos.
- **GEQ da saída:** banda de 25 Hz `0x0A27`, 380 = -12 dB, 500 = 0 dB, 620 = +12 dB (confirma a faixa já adotada).
- **Cuidado de operação:** o app original (ou um script) e outro cliente conectados juntos, ou conexões muito seguidas, fizeram a porta 8088 da mesa recusar conexão duas vezes; só desligar e ligar a mesa resolveu.
- **DIGI esquerdo/direito (medidores `0x000E`), 2026-12-05:** com um vídeo de teste (esquerdo, direito, estéreo, repete) tocado pelo Bluetooth, só o **byte baixo** saiu do silêncio (181) durante o trecho esquerdo e só o **byte alto** durante o direito. Esquerdo = byte baixo, direito = byte alto. Picos de música chegaram a 253.

## Medidores dos AUX (2026-12-14)
IDs `0x002B`..`0x002E`: dois AUX por ID, byte baixo = AUX ímpar, byte alto = AUX par (AUX1/2 em `0x002B`, AUX3/4 em `0x002C`, AUX5/6 em `0x002D`, AUX7/8 em `0x002E`). Descoberto subindo o envio do DIGI para cada AUX (`0x061D..0x0624` e `0x065B..0x0662`) a −20 dB com música no DIGI e olhando qual byte saía de 181. Não dependem do fader master do AUX. **Master L/R = `0x002F`** (byte baixo = L, alto = R), confirmado em 2026-12-14: mutar o DIGI (`0x061A`/`0x0658` = 0) derrubou de 241/247 para 181/195 e restaurar devolveu; não depende do fader do Master (mede antes dele). `0x0029` e `0x002A` ficaram sempre em 181.

## Roteamento INPUT e OUTPUT: CONFIRMADOS (2026-12-15, app original no navegador, uma conexão só)
- **OUTPUT (SYSTEM > OUTPUT, AUX1..8): `0x0B49 + (saída física − 1)`, valor = canal lógico (0 = nenhum).** Ao escolher a saída física AUX2 e tocar no lógico AUX1, o app gravou `0x0B49 = 0` e `0x0B4A = 1` (quem tinha o lógico fica com 0, não troca). Restaurado tocando AUX1→AUX1 (`0x0B49 = 1`, `0x0B4A = 0`) e AUX2→AUX2 (`0x0B4A = 2`). As posições 9 e 10 (`0x0B51`, `0x0B52`) seguem em 9 e 10 (MAIN L/R); a tela só mostra os 8 AUX.
- **INPUT (SYSTEM > INPUT, CH1..24): `0x0B2F + (canal lógico − 1)`, valor = canal físico (0 = nenhum).** Escolher o físico CH2 e tocar no lógico CH1 gravou `0x0B2F = 2` e `0x0B30 = 0`. Restaurado com CH1→CH1 (`0x0B2F = 1`) e CH2→CH2 (`0x0B30 = 2`). As posições 25 e 26 (`0x0B47`, `0x0B48`, DIGI L/R) não aparecem na tela e seguem em 25 e 26. Atenção: a indexação é inversa entre as duas telas (INPUT por lógico, OUTPUT por físico). **Confirmado em 2026-12-16 escrevendo direto:** gravar `0x0B46 = 23` deixou `0x0B45` e `0x0B46` ambos em 23; a mesa não zera o antigo dono, quem zera é o app (dois quadros). Idem nas saídas.
- Leitura direta final de `0x0B2F..0x0B52` e de `0x0ADF..0x0AFE`: tudo em identidade, como antes dos testes.
- **USB (SYSTEM > RECORD, REC IN e REC OUT):** a tela é uma matriz (REC1..16 × CH1..24, L, R) com os botões APPLY e RECOVER. Tocar numa célula só muda a tela; **APPLY não enviou nenhum quadro** nos meus testes (nem de escrita nem de texto) e `0x0ADF..0x0AFE` não mudou. Por isso as tabelas `0x0ADF..0x0AEE` e `0x0AEF..0x0AFE` continuam **não confirmadas** (podem ser só reflexo de outra coisa). Não usei L/R na matriz. Para confirmar é preciso uma gravação real por USB.

## Efeitos FX1/FX2, TAP TEMPO, cenas locais e RTA (2026-12-15, app original no navegador, uma conexão só)
- **Tipo do efeito:** FX1 = seletor `0x0C19` (1..16, FX1 estava em 9 = DELAY2); FX2 = seletor `0x0C1A` (1..16, FX2 estava em 1 = REVERB HALL). Ao escolher um tipo o app grava o seletor (quadro `03`) e em seguida um quadro tipo `0x25` com o bloco de parâmetros: FX1 em `0x0B7B..0x0B7F` (`0x0B7B` = tipo 1..16, `0x0B7C`, `0x0B7D`, depois 0, 0) e FX2 em `0x0BA8..0x0BAC` (`0x0BA8` = **16 + tipo**, ex.: REVERB HALL = 17, ROOM = 18). As listas de 16 tipos diferem entre FX1 e FX2 a partir do 10. O significado dos parâmetros muda com o tipo (DELAY2: ECHO DELAY `0x0B7C` em passos de 5 ms, 30 = 150 ms, e ECHO REPEAT `0x0B7D` em %; REVERB HALL: PREDELAY `0x0BA9` em ms e DURATION `0x0BAA` em 0,1 s, 78 = 7,8 s); trocar de tipo zera os parâmetros do tipo novo e o app reenvia os valores correntes ao voltar.
- **TAP TEMPO não é comando da mesa:** o app mede o intervalo entre toques e só grava o parâmetro de atraso (`0x0B7C` no FX1 em DELAY2; toques a ~0,47 s gravaram 99 e depois 100 = 500 ms). Um painel pode fazer a mesma conta e gravar o atraso.
- **Restaurado:** troquei FX1 para DELAY1 e voltei, troquei FX2 para ROOM e voltei, e dei três toques no TAP (`0x0B7C` foi a 100); restaurei `0x0B7C = 30` por escrita direta. Leitura de `0x0B53..0x0BBF` igual à de antes em todos os IDs.
- **Cenas locais (SYSTEM > SCENE):** 12 vagas, todas vazias (sem nome). Botões RENAME, CALL, SAVE, IMPORT e EXPORT. **SAVE na vaga 12 enviou o quadro `80 04 11 0C crc`: tipo `0x11` com 1 byte de dados = número da vaga (12).** Isso gravou o estado atual na vaga 12 (a mesa não tem botão para apagar cena; pode ser sobrescrita). **CALL não foi tocado** (proibido sem autorização) e o tipo do quadro dele não foi observado; RENAME, IMPORT e EXPORT também não.
- **RTA da própria mesa: não existe no app.** As telas do EQ da saída, do GEQ e do SIGNAL não têm analisador de espectro; durante 6 s a mesa mandou só quadros já conhecidos (leitura `06` e o quadro de medidores tipo `0x71`, 14 por 6 s, 17 bytes). O RTA do painel continua vindo do microfone do PC. A tela SIGNAL tem gerador (OFF, WHITE NOISE, PINK NOISE, SINE WAVE, frequência, volume, saídas AUX1..8, L e R): só olhei, nada foi acionado.
