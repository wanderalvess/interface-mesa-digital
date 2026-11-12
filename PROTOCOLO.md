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
Dados brutos: `calibracao_fader_ch24.csv`. Ganho de entrada (0..63) e envios AUX (0..1200) ainda sem calibração.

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
- **Frequência**: valor em Hz, com o bit 15 (`0x8000`) às vezes ligado (ex.: `0x8339` = 825 Hz): usar `valor & 0x7FFF`. (`0x0190` = 400 Hz, `0x09C4` = 2500 Hz, `0x2EE0` = 12000 Hz, `0x4E20` = 20000 Hz)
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
