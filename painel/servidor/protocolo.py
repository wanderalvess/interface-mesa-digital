"""Protocolo binário da mesa digital Duonn AXIOS 24S (WebSocket).

Implementação da Etapa 1 do plano de desenvolvimento:
- Cálculo e validação de CRC-16/MODBUS.
- Montagem de quadros de comando (tipo 0x03), leitura/batimento (tipo 0x06) e mudança (tipo 0x25).
- Leitura e decodificação de quadros recebidos.
- Mapa completo de IDs permitidos para canais 1 a 24 e Master.
- Validação estrita de segurança (seção 4 do plano).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

# Constantes estruturais do protocolo
CABECALHO = 0x80

# Tipos de quadro conhecidos
TIPO_ESCRITA = 0x03   # Cliente -> Mesa: escrita de 1 parâmetro. Mesa ecoa de volta.
TIPO_CONSULTA = 0x06  # Cliente -> Mesa: pedido de leitura ou batimento (keep-alive).
TIPO_MUDANCA = 0x25   # Mesa -> Cliente: alteração/despejo de 1 a N pares (ID, VALOR).
TIPO_METERS = 0x71    # Mesa -> Cliente: medidores de nível (VU) / ruído periódico.
TIPO_MEDIA = 0xF2     # Cliente -> Mesa: comandos de transporte de mídia (Play, Rec, Nav, etc.).
TIPO_RTA = 0x46       # Firmware 1.0.3: pedido do RTA (cliente) e resposta com as 31 bandas (mesa). Calibrado em 2026-12-19.
NUM_BANDAS_RTA = 31
# Centros das 31 bandas do RTA da mesa (1/3 de oitava, 20 Hz a 20 kHz; 1 kHz = índice 17).
CENTROS_RTA = (20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000)
# Escala medida com tons conhecidos: 1 unidade = 1 dB e 0 dBFS = 69 (−20 dBFS → 49, −30 → 39, −40 → 29); 0 = silêncio.
RTA_ZERO_DBFS = 69
ID_RTA_LIGA = 0x0CD7            # 1 = RTA ligado, 0 = desligado (firmware 1.0.3)
# Redução de ganho do canal selecionado (0x003A): byte alto = gate, byte baixo = compressor, em dB. Só leitura (é um medidor):
# fica fora da lista de parâmetros permitidos, então o painel nunca escreve nele. Mapeado com som em 2026-12-19.
ID_REDUCAO_GANHO = 0x0034
ID_CANAL_SELECIONADO = 0x003A   # canal que a mesa analisa no RTA e no medidor de redução de ganho: 0 = nenhum, 1..24 = CH, 25 = DIGI

# Passo entre canais (62 IDs por canal)
# Confirmado na mesa real para todos os 24 canais (PROTOCOLO.md: "Mapa dos 24 canais confirmado").
PASSO_CANAL = 62
TOTAL_CANAIS = 24

# Bases de IDs para o canal 1
BASE_48V = 0x0041       # CONFIRMADO na mesa real (2026-11-12): 1 = ligado, 0 = desligado
BASE_GATE = 0x0042      # CONFIRMADO na mesa real (2026-11-12): 1 = LIGADO, 0 = desligado
BASE_GATE_THRESHOLD = 0x0043 # CONFIRMADO na mesa real (2026-11-12): Threshold do gate, unidade 1 dB, valor = -threshold (80 = -80 dB, 0 = 0 dB)
GATE_THRESHOLD_MIN = 0   # 0 dB (# TODO-CONFIRMAR)
GATE_THRESHOLD_MAX = 80  # -80 dB (# TODO-CONFIRMAR)
# Attack, decay e hold do gate: IDs CONFIRMADOS na mesa real (2026-12-05, medidos no CH24: 0x05D7..0x05D9).
# As faixas abaixo são SUPOSTAS (só vimos attack 3..61 ms, decay x2..x4, hold 0..590 ms): TODO-CONFIRMAR os extremos.
BASE_GATE_ATTACK = 0x0045  # ms inteiros (padrão 3)
BASE_GATE_DECAY = 0x0046   # multiplicador inteiro (padrão 2 = "x2")
BASE_GATE_HOLD = 0x0047    # ms inteiros (padrão 0)
# Faixas aceitas = união das faixas do firmware 1.0.2 e do 1.0.3 (extremos do app oficial em 2026-12-19), para que a
# mixagem antiga restaurada continue válida. Os controles das telas usam a faixa do 1.0.3.
GATE_ATTACK_MIN, GATE_ATTACK_MAX = 0, 200  # 1.0.3: 0..200 ms (1.0.2: 3..200)
GATE_DECAY_MIN, GATE_DECAY_MAX = 2, 5000  # 1.0.3: 5..5000 ms (1.0.2: multiplicador x2..x32)
GATE_HOLD_MIN, GATE_HOLD_MAX = 0, 2000
ATRASO_AUX_MAX = 400       # atraso do AUX: máximo 40,0 ms (medido no app oficial em 2026-12-19, 1.0.3)
ATRASO_SAIDA_MAX = 100     # atraso da saída MAIN: 0,1 ms por passo, máximo 10,0 ms (CONFIRMADO 2026-12-05)

BASE_GANHO = 0x0048
BASE_FASE = 0x0049      # CONFIRMADO na mesa real (2026-11-12): 1 = normal ("+"), 0 = invertida ("-")
BASE_MUTE = 0x004A   # CONFIRMADO na mesa real (2026-11-12): 0 = MUTADO, 1 = aberto (canal ligado)
MUTE_MUTADO = 0      # valor do ID de mute que silencia o canal
MUTE_ABERTO = 1      # valor do ID de mute com o canal ligado
BASE_PAN = 0x004B
BASE_FADER = 0x004C  # 0..1300; dB = (valor - 1200) / 10 (calibrado na mesa real, 17 pontos): 1200 = 0 dB, 1300 = +10 dB
BASE_AUX_INICIO = 0x004D  # AUX 1..8: 0x004D..0x0054 (0..1200)
BASE_AUX1 = 0x004D
BASE_MAIN_L = 0x0055      # Envio MAIN L (0..1200, repouso 1200)
BASE_MAIN_R = 0x0056      # Envio MAIN R (0..1200, repouso 1200)
BASE_SOLO_1 = 0x0057      # par de IDs para solo (0 ou 1200)
BASE_SOLO_2 = 0x0058      # significado exato do par confirmado (0 ou 1200)
BASE_FX1 = 0x0059         # Envio FX 1 (0..1200)
BASE_FX2 = 0x005A         # Envio FX 2 (0..1200)
BASE_ATRASO = 0x005C      # CONFIRMADO na mesa real (2026-11-12): atraso do canal, unidade 0,1 ms (100 = 10,0 ms)
ATRASO_CANAL_MAX = 100    # CONFIRMADO na mesa real (2026-11-12): o app limita o atraso do canal a 10,0 ms (valor 100)
BASE_COMPRESSOR = 0x005D  # CONFIRMADO na mesa real (2026-11-12): 1 = LIGADO, 0 = desligado
BASE_COMP_RATIO = 0x005E  # CONFIRMADO na mesa real (2026-11-12): 100 = 1:1, 2024 = 1:20.24; a mesa guarda também 2025..5999 como razão numérica (3100 = 1:31 no app original, visto em 2026-12-15); 6000 = Infinity
BASE_COMP_ATTACK = 0x005F # 0,1 ms (10..1000 = 1,0..100,0 ms) (# TODO-CONFIRMAR)
BASE_COMP_RELEASE = 0x0060 # 0,1 ms (100..20000 = 10,0..2000,0 ms) (# TODO-CONFIRMAR)
BASE_COMP_THRESHOLD = 0x0061 # 0,1 dB com bit 15 = sinal negativo (-60,0..0,0 dB) (# TODO-CONFIRMAR)
BASE_COMP_GANHO = 0x0063  # 0,1 dB, 1200 = 0 dB (1080..1320 = -12..+12 dB) (# TODO-CONFIRMAR)
# Firmware 1.0.3 (mapeados com o app oficial em 2026-12-18, CH9 e CH16):
BASE_COMP_DETECTOR = 0x0062   # bit 6: 0 = PEAK, 1 = RMS (64); os outros bits são preservados
BASE_GATE_SIDECHAIN = 0x2042  # 0 = próprio canal, 1..24 = CH1..CH24, 25 = DIGI (CH9 = 0x2232, CH16 = 0x23E4)
BASE_COMP_SIDECHAIN = 0x205D  # idem, sidechain do compressor (CH9 = 0x224D, CH16 = 0x23FF)
SIDECHAIN_MAX = 25
BIT_DETECTOR_RMS = 0x0040

COMP_RATIO_MIN = 100
COMP_RATIO_MAX_NUMERICO = 5999  # razão numérica = valor/100; 2025..5999 vistos na mesa (3100 = 1:31); 6000 = ∞
COMP_RATIO_INFINITY_1_0_2 = 6000  # ∞ no firmware 1.0.2 (ainda aceito: cenas e presets antigos)
COMP_RATIO_INFINITY = 4000  # ∞ no firmware 1.0.3: fim da escala do app oficial, que mostra "Infinity" (2026-12-19)

COMP_ATTACK_MIN = 1      # 0,1 ms (1.0.3; 1.0.2 começava em 1,0 ms)
COMP_ATTACK_MAX = 10000  # 1000,0 ms (1.0.3)

COMP_RELEASE_MIN = 50    # 5,0 ms (1.0.3)
COMP_RELEASE_MAX = 50000 # 5000,0 ms = 5 s (1.0.3)

COMP_THRESHOLD_MIN_DB = -80.0 # -80,0 dB (0x8320) no 1.0.3 (1.0.2: -60,0 dB)
COMP_THRESHOLD_MAX_DB = 0.0   # 0,0 dB (0x0000) (# TODO-CONFIRMAR)

COMP_GANHO_MIN = 1080    # -12,0 dB (# TODO-CONFIRMAR)
COMP_GANHO_MAX = 1400    # +20,0 dB no 1.0.3 (o app oficial vai de 0 a +20; 1.0.2 de -12 a +12)
COMP_GANHO_ZERO = 1200   # 0,0 dB

BASE_CANAL_LP_FREQ = 0x0069   # Corta-agudos (LP) do canal (CH24 = 0x05FB, conferido na mesa em 2026-12-14): ligado até 20000 Hz, 20600 = desligado
BASE_CANAL_EQ_BYPASS = 0x0064  # Bypass do EQ do canal (0 = bypass ligado, 1 = EQ ativo; mapeado na mesa real em 2026-12-15)
BASE_CANAL_HP_FREQ = 0x0067   # Corta-graves (HP) do canal: frequência em Hz; bit 15 ligado = filtro desligado
BASE_CANAL_EQ_BANDA = 0x006A  # Banda b (1..5): tipo=0x006A+4(b-1), freq=+1, ganho=+2, Q=+3
NUM_BANDAS_EQ_CANAL = 5

EQ_CANAL_GANHO_MIN = 380      # -12.0 dB (valor 380)
EQ_CANAL_GANHO_MAX = 620      # +12.0 dB (valor 620)
EQ_CANAL_Q_MIN = 10           # 0.10 (# TODO-CONFIRMAR: faixa real na mesa)
EQ_CANAL_Q_MAX = 1000         # 10.00 (# TODO-CONFIRMAR: faixa real na mesa)
EQ_CANAL_FREQ_MIN = 20        # 20 Hz
EQ_CANAL_FREQ_MAX = 20000     # 20000 Hz
# Corta-graves do canal: faixa conservadora. Acima de 400 Hz o filtro já come a voz; o painel não manda mais que isso.
HP_CANAL_FREQ_MIN = 20
HP_CANAL_FREQ_MAX = 400
# HP e LP (regra confirmada na mesa real em 2026-12-14, CH24): não há chave de liga/desliga. O HP usa a mesma codificação das
# bandas (bit 15 + décimos de Hz abaixo de 100 Hz) e 32964 (19,6 Hz) significa "desligado"; o LP fica ligado até 20000 Hz e
# 20600 (qualquer valor acima de 20000) significa "desligado".
HP_DESLIGADO = 0x8000 | 196
LP_DESLIGADO = 20600
# Tipo e inclinação do HP/LP do canal (confirmado na mesa real, CH24): um ID por filtro, valor = 2*tipo + base,
# tipo 0=Butterworth, 1=Bessel, 2=Linkwitz-Riley. HP: base 8 (12 dB) ou 20 (24 dB); LP: base 9 (12 dB) ou 21 (24 dB).
HP_MODOS_VALIDOS = (8, 10, 12, 20, 22, 24)
LP_MODOS_VALIDOS = (9, 11, 13, 21, 23, 25)

# IDs do Master L/R
ID_MASTER_FADER_L = 0x09F4
ID_MASTER_FADER_R = 0x0A61
ID_MASTER_MUTE_L = 0x09F6
ID_MASTER_MUTE_R = 0x0A63
IDS_MASTER_SOLO = (0x0A00, 0x0A01, 0x0A6D, 0x0A6E)  # TODO-CONFIRMAR: IDs de solo do Master

# IDs do Equalizador da Saída MAIN L/R (confirmados na mesa real, 2026-11-12)
# MAIN R = mesmos IDs de MAIN L + OFFSET_MASTER_R (0x006D = 109)
OFFSET_MASTER_R = 0x006D

# MAIN L
ID_MASTER_EQ_L_DELAY = 0x09F9   # Atraso da saída MAIN L (somente leitura). CONFIRMADO 2026-12-05: unidade 0,1 ms, máximo 100 (= 10,0 ms)
ID_MASTER_EQ_L_BYPASS = 0x0A03  # Bypass do EQ MAIN L. CONFIRMADO na mesa real (2026-11-12): 0 = bypass LIGADO, 1 = EQ ativo
ID_MASTER_EQ_L_HP = 0x0A06      # Filtro corta-graves (HP) frequência (modo = ID - 1 = 0x0A05)
ID_MASTER_EQ_L_LP = 0x0A08      # Filtro corta-agudos (LP) frequência (modo = ID - 1 = 0x0A07)
BASE_MASTER_EQ_L_BANDA = 0x0A09 # Banda b (1..7): tipo=0x0A09+4(b-1), freq=+1, ganho=+2, Q=+3

# MAIN R (L + 0x006D)
ID_MASTER_EQ_R_DELAY = 0x0A66   # Atraso da saída MAIN R (somente leitura)
ID_MASTER_EQ_R_BYPASS = 0x0A70  # Bypass do EQ MAIN R. CONFIRMADO na mesa real (2026-11-12): 0 = bypass LIGADO, 1 = EQ ativo
ID_MASTER_EQ_R_HP = 0x0A73      # Filtro corta-graves (HP) frequência (modo = 0x0A72)
ID_MASTER_EQ_R_LP = 0x0A75      # Filtro corta-agudos (LP) frequência (modo = 0x0A74)
BASE_MASTER_EQ_R_BANDA = 0x0A76 # Banda b (1..7): tipo=0x0A76+4(b-1), freq=+1, ganho=+2, Q=+3

NUM_BANDAS_EQ_MASTER = 7
EQ_GANHO_MIN = 380   # -12.0 dB
EQ_GANHO_MAX = 620   # +12.0 dB
EQ_GANHO_ZERO = 500  # 0.0 dB

# Parâmetros de EQ graváveis no Master (L e R)
IDS_EQ_MAIN_L_GRAVAVEIS: set[int] = {ID_MASTER_EQ_L_BYPASS} | {
    BASE_MASTER_EQ_L_BANDA + 4 * (b - 1) + 2 for b in range(1, NUM_BANDAS_EQ_MASTER + 1)
}
IDS_EQ_MAIN_R_GRAVAVEIS: set[int] = {ID_MASTER_EQ_R_BYPASS} | {
    BASE_MASTER_EQ_R_BANDA + 4 * (b - 1) + 2 for b in range(1, NUM_BANDAS_EQ_MASTER + 1)
}

# Conjuntos de IDs do EQ paramétrico dos canais 1..24
IDS_EQ_CANAL_FREQ: set[int] = {
    BASE_CANAL_EQ_BANDA + 4 * (b - 1) + 1 + PASSO_CANAL * (c - 1)
    for c in range(1, TOTAL_CANAIS + 1)
    for b in range(1, NUM_BANDAS_EQ_CANAL + 1)
}
IDS_EQ_CANAL_GANHO: set[int] = {
    BASE_CANAL_EQ_BANDA + 4 * (b - 1) + 2 + PASSO_CANAL * (c - 1)
    for c in range(1, TOTAL_CANAIS + 1)
    for b in range(1, NUM_BANDAS_EQ_CANAL + 1)
}
IDS_EQ_CANAL_Q: set[int] = {
    BASE_CANAL_EQ_BANDA + 4 * (b - 1) + 3 + PASSO_CANAL * (c - 1)
    for c in range(1, TOTAL_CANAIS + 1)
    for b in range(1, NUM_BANDAS_EQ_CANAL + 1)
}
IDS_EQ_CANAL_HP: set[int] = {
    BASE_CANAL_HP_FREQ + PASSO_CANAL * (c - 1)
    for c in range(1, TOTAL_CANAIS + 1)
}


# --- Mapeado com o app nativo (sessão de 2026-11-13; ver PROTOCOLO.md) ---
BASE_ROTEAMENTO_ENTRADA = 0x0B2F   # SYSTEM > INPUT: 0x0B2F + (canal lógico - 1) = canal físico (0 = nenhum)
NUM_ROTEAMENTO_ENTRADAS = 24
BASE_ROTEAMENTO_SAIDA = 0x0B49    # SYSTEM > OUTPUT: 0x0B49 + (saída física - 1) = canal lógico AUX (0 = nenhum)
NUM_ROTEAMENTO_SAIDAS = 8
# USB (SYSTEM > RECORD, mapa 3.1 e 7 de docs/mapeamento_restante.md): o app oficial só grava ao apertar APPLY (as 16 de uma vez).
BASE_REC_IN = 0x0ADF               # REC IN: 0x0ADF + (n - 1) = fonte do REC n (1..24 = canal, 25 = L, 26 = R); fábrica REC n = n
NUM_REC = 16
FONTE_REC_MAX = 26
BASE_REC_OUT = 0x0AEF              # REC OUT: 0x0AEF + (n - 1) = canal de destino do retorno n da USB (1..24); fábrica REC n = n
BASE_GEQ_L = 0x0A27            # GEQ da saída MAIN L: banda b = 0x0A27 + 4*(b-1), 15 bandas de 25 Hz a 12 kHz
OFFSET_GEQ_R = 0x006D          # MAIN R = L + 0x6D
NUM_BANDAS_GEQ = 15
GEQ_ZERO = 500                 # 0 dB: todas as 30 bandas valem 500 na varredura da mesa real (498 era só a posição do fader ao arrastar)
GEQ_GANHO_MIN = 380            # -12 dB (mesma escala do EQ do master: 10 passos por dB; TODO-CONFIRMAR o limite real)
GEQ_GANHO_MAX = 620            # +12 dB
ID_GEQ_ON_L = 0x0A02           # 1 = GEQ ligado (R = +0x6D)
BASE_HIZ = 0x0040              # Hi-Z do canal (1 = ligado). So existe em alguns canais; confirmado so no CH1
CANAIS_COM_HIZ = (1, 2)  # Hi-Z so nas entradas 1 e 2 (confirmado: CH1 = 0x0040, CH2 = 0x007E)
EQ_TIPO_SINO = 7                          # tipo "sino" (bell) de qualquer banda do EQ do canal
EQ_TIPOS_ESCOLHIVEIS = {1: 6, 5: 5}       # banda -> valor da prateleira (1 = graves/low shelf, 5 = agudos/high shelf)
# GEQ de insert por canal (firmware 1.0.3, mapeado com o app oficial em 2026-12-19): a mesa tem DOIS GEQs de 15 bandas (A e B) que se
# encaixam em qualquer canal. O ID de roteamento guarda o canal (1..24) ou 0 = livre; os ganhos ficam em 8 IDs por GEQ com DUAS bandas em
# cada (byte baixo = banda ímpar, byte alto = banda par; cada byte é um inteiro com sinal em décimos de dB, -120..+120; a banda 15 fica
# sozinha no byte baixo do 8º ID). O B pula o 0x0BBF.
IDS_GEQ_INSERT_CANAL = (0x0BAE, 0x0BAF)
IDS_GEQ_INSERT_BANCOS = (
    tuple(range(0x0BB0, 0x0BB8)),
    tuple(range(0x0BB8, 0x0BBF)) + (0x0BC0,),
)
GEQ_INSERT_DB10_MAX = 120
def _geq_insert_byte_valido(b: int) -> bool:
    """O byte guarda um inteiro com sinal: 0..120 (ganho) ou 136..255 (-120..-1)."""
    return b <= GEQ_INSERT_DB10_MAX or b >= 256 - GEQ_INSERT_DB10_MAX
NUM_PARES_AUX = 4              # pares de AUX linkáveis: 1&2, 3&4, 5&6, 7&8 (firmware 1.0.3)
NUM_FONTES_BALANCE = 26         # CH1..CH24 + DIGI L e R
BASE_BALANCE_ENVIO_PAR = 0x0C1C # + (fonte − 1) × 4 + (par − 1)
BASE_PAN_PAR_AUX = 0x0C86       # + (par − 1)
# Firmware 1.0.3 (mapeado com o app oficial em 2026-12-19). O PHONES (fonte do fone: PRE = bit 15, POST = 0) mora nos IDs
# de solo de cada fonte. Canais e AUX: os dois IDs do solo; DIGI: L em 0x0627 e R em 0x0666; FX1: 0x0B5F e 0x0B60; FX2: 0x0B8C e 0x0B8D;
# MAIN L: 0x0A00 e MAIN R: 0x0A6E (o outro ID de cada lado fica 0).
IDS_SOLO_DIGI = (0x0627, 0x0628, 0x0665, 0x0666)
IDS_SOLO_FX = (0x0B5F, 0x0B60, 0x0B8C, 0x0B8D)
ID_MODO_SOLO = 0x2008      # 0 = um por vez (LAST SOLO), 1 = vários juntos (MIX SOLO)
ID_LIMPAR_SOLO = 0x2009    # gravar 1 apaga todos os solos (a própria mesa responde com os solos zerados)
ID_LINK_MAIN = 0x0BF0          # LINK L&R do master (16 = ligado, confirmado pela varredura; somente leitura)
# Firmware: a mesa 1.0.3 ou mais nova pede o handshake (0xA1) ao conectar; a anterior não. O mapa de IDs deste painel é o do
# 1.0.3: na atualização, blocos inteiros mudaram de lugar (mídia +0x70, blocos novos a partir de 0x0BC0, faixa 0x2000+) e várias
# faixas mudaram (gate, compressor). Numa mesa anterior, escrever com este mapa pode mexer no ajuste errado: o painel só olha.
FIRMWARE_NOVO = "novo"          # 1.0.3 ou mais novo (pediu o handshake)
FIRMWARE_ANTIGO = "antigo"      # anterior ao 1.0.3 (não pediu)

ID_GERADOR_LIGA = 0x0AD1        # gerador de sinal: 0 = desligado, 1 = ligado
ID_GERADOR_MODO = 0x0AD2        # 0 nenhum, 1 WHITE, 2 PINK, 3 SINE
ID_GERADOR_FREQ = 0x0AD3        # Hz direto (a mesa não limita; o painel usa 20..20000)
ID_GERADOR_VOLUME = 0x0AD4      # mesma escala dos faders (800 = -40 dB)
ID_GERADOR_DESTINO = 0x0AD5     # 0x0AD5..0x0ADC = AUX1..AUX8, 0x0ADD = LEFT, 0x0ADE = RIGHT (1200 = selecionado)
GERADOR_FREQ_MIN = 20
GERADOR_FREQ_MAX = 20000
GERADOR_VOLUME_MAX = 1000       # -20 dB
# Compressor da saída MAIN L (CONFIRMADO na mesa real em 2026-11-13; R = L + 0x6D):
# ON=0x09FA (1 = ligado), ratio=+1 (100 = 1:1), attack=+2 (0,1 ms; faixa vista 30..2532), release=+3 (0,1 ms; 5000 = 500 ms),
# threshold=+4 (0,1 dB, bit 15 = negativo), gain=+5 (1200 = 0 dB). IDs de attack, release, threshold e gain CONFIRMADOS
# movendo cada controle no app original (2026-12-05: 10,0 ms=100, 452,6 ms=4526; 500 ms=5000, 2260 ms=22604; -44,0 dB=33208; 5,9 dB=1259).
# Seguem somente leitura no painel (falta medir os extremos de cada faixa).
ID_COMP_SAIDA_L_ON = 0x09FA
OFFSET_COMP_SAIDA_R = 0x006D
# Origem do canal 1 e 2 (CONFIRMADO em 2026-11-13): 1 = entrada analógica (INPUT), 0 = retorno USB (REC PLAY). CH1 = 0x0B1F, CH2 = 0x0B20.
ID_ORIGEM_CANAL = {1: 0x0B1F, 2: 0x0B20}
# Fader master de cada AUX (CONFIRMADO na mesa real: AUX1=0x068C, AUX2=0x06F9; passo 0x6D como o MAIN).
# Mesma escala do fader: dB = (valor - 1200) / 10, 0..1300. AUX3..8 por sequência.
BASE_AUX_MASTER_FADER = 0x068C
PASSO_AUX_MASTER = 0x006D
NUM_AUX = 8
ID_LINK_CANAIS = 0x0BEF        # mascara de pares de canais (bit 0 = CH1&2 ... bit 11 = CH23&24; somente leitura)

# DCA (4 Grupos Globais) — Confirmados na mesa real (2026-11-12)
NUM_DCAS = 4
BASE_DCA = 0x0BCC             # Base do fader e das máscaras (mantida)
PASSO_DCA = 9
BASE_DCA_LIGA = 0x0BCB        # CONFIRMADO na mesa real (2026-11-12): liga/desliga do DCA (0 = desligado/OFF, 1 = ligado/ON)
OFFSET_DCA_LIGA = -1          # 0x0BCB + 9*(k-1)
OFFSET_DCA_FADER = 0          # 0x0BCC + 9*(k-1): 0..1300
OFFSET_DCA_MASK_LOW = 3       # 0x0BCF + 9*(k-1): canais 1..16 (bit canal-1, 0..65535)
OFFSET_DCA_MASK_HIGH = 4      # 0x0BD0 + 9*(k-1): canais 17..24 (bit canal-17, 0..255)

IDS_DCA_LIGA: tuple[int, ...] = tuple(BASE_DCA_LIGA + PASSO_DCA * (k - 1) for k in range(1, NUM_DCAS + 1))
IDS_DCA_FADER: tuple[int, ...] = tuple(BASE_DCA + PASSO_DCA * (k - 1) + OFFSET_DCA_FADER for k in range(1, NUM_DCAS + 1))
IDS_DCA_MASK_LOW: tuple[int, ...] = tuple(BASE_DCA + PASSO_DCA * (k - 1) + OFFSET_DCA_MASK_LOW for k in range(1, NUM_DCAS + 1))
IDS_DCA_MASK_HIGH: tuple[int, ...] = tuple(BASE_DCA + PASSO_DCA * (k - 1) + OFFSET_DCA_MASK_HIGH for k in range(1, NUM_DCAS + 1))

# Grupos de Mute (4 Grupos Globais) — Confirmados na mesa real (2026-11-12)
NUM_MUTE_GROUPS = 4
BASE_MUTE_GROUP = 0x0BF2      # Base das máscaras (mantida)
PASSO_MUTE_GROUP = 5
BASE_MUTE_GROUP_ATIVAR = 0x0BF1 # CONFIRMADO na mesa real (2026-11-12): ativar grupo (0 = inativo, 1 = ativo/mutado)
OFFSET_MUTE_GROUP_ATIVAR = -1 # 0x0BF1 + 5*(k-1)
OFFSET_MUTE_GROUP_MASK_LOW = 0   # 0x0BF2 + 5*(k-1): canais 1..16 (bit canal-1, 0..65535)
OFFSET_MUTE_GROUP_MASK_HIGH = 1  # 0x0BF3 + 5*(k-1): bits 0..7 = canais 17..24; bits 8..15 = DIGI L+R (8,9), FX1 (10), FX2 (11), AUX1..4 (12..15)
OFFSET_MUTE_GROUP_MASK_AUX = 2   # 0x0BF4 + 5*(k-1): bits 0..3 = AUX5..8 (confirmado no grupo 4 em 2026-12-15; bits 4 e 5 incertos, preservar)

IDS_MUTE_GROUP_ATIVAR: tuple[int, ...] = tuple(BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (k - 1) for k in range(1, NUM_MUTE_GROUPS + 1))
IDS_MUTE_GROUP_MASK_LOW: tuple[int, ...] = tuple(BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (k - 1) + OFFSET_MUTE_GROUP_MASK_LOW for k in range(1, NUM_MUTE_GROUPS + 1))
IDS_MUTE_GROUP_MASK_HIGH: tuple[int, ...] = tuple(BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (k - 1) + OFFSET_MUTE_GROUP_MASK_HIGH for k in range(1, NUM_MUTE_GROUPS + 1))

# Mídia & Gravação (USB Player, Gravador, Bluetooth e Coaxial) — confirmados na mesa real (2026-11-13, firmware 1.0.2).
# No firmware 1.0.3 o bloco inteiro andou +0x70 (a Duonn inseriu 112 IDs novos antes dele). Comprovado por leitura em
# 2026-12-18: 154 de 158 valores da região 0x0C60..0x0F8F casam com +0x70 e o registro do cliente (0x8006, 192.168, 1.50,
# porta) caiu exatamente em 0x0CDD..0x0CE0. Os endereços antigos agora são parâmetros novos (valor 100): NÃO escrever neles.
DESLOCAMENTO_MEDIA_1_0_3 = 0x70
ID_MEDIA_STATUS = 0x0C68 + DESLOCAMENTO_MEDIA_1_0_3       # 0x0CD8: estado do player / roteamento de mídia
ID_MEDIA_CLIENT_IP_HI = 0x0C72 + DESLOCAMENTO_MEDIA_1_0_3 # 0x0CE2: IP do cliente que detém a trava (byte alto)
ID_MEDIA_CLIENT_IP_LO = 0x0C73 + DESLOCAMENTO_MEDIA_1_0_3 # 0x0CE3: IP do cliente que detém a trava (byte baixo)
ID_MEDIA_CLIENT_PORT = 0x0C74 + DESLOCAMENTO_MEDIA_1_0_3  # 0x0CE4: porta do cliente que detém a trava
ID_MEDIA_TRAVA = 0x0C75 + DESLOCAMENTO_MEDIA_1_0_3        # 0x0CE5: trava do player: 0 = livre, 1 = em uso (o WASM pega ao conectar)
ID_MEDIA_MODO = 0x0C76 + DESLOCAMENTO_MEDIA_1_0_3         # 0x0CE6: 0 = Player USB, 1 = Gravador, 2 = Bluetooth, 3 = Coax

# Dicionário de comandos de transporte de mídia (tipo 0xF2 com payload de 3 bytes)
COMANDOS_MEDIA: Dict[str, bytes] = {
    "play_pause": bytes([0x00, 0x00, 0xA8]),
    "proximo": bytes([0x00, 0x00, 0xC8]),
    "anterior": bytes([0x00, 0x00, 0xC7]),
    "loop": bytes([0x00, 0x00, 0xB5]),
    "nav_voltar": bytes([0x00, 0x00, 0xA0]),
    "nav_pgup": bytes([0x00, 0x00, 0xA1]),
    "nav_pgdn": bytes([0x00, 0x00, 0xA2]),
    "refresh": bytes([0x00, 0x00, 0xA4]),
    "gravar_iniciar": bytes([0x00, 0x00, 0xA6]),
    "gravar_parar": bytes([0x00, 0x00, 0xAA]),
}

# Medidores de Nível (VU de Entrada) — Confirmados na mesa real (2026-11-12)
# Bloco A: IDs 0x0002..0x000E (13 IDs de 16 bits).
# Cada ID guarda 2 canais (16 bits = byte alto, byte baixo).
# Silêncio = 0xB5B5 (cada byte = 181). Pico visto ~240 (0xF0).
# Canais 1..24: ID = 0x0002 + (canal - 1) // 2.
# Canal ímpar = byte baixo; canal par = byte alto.
# DIGI: ID 0x000E (L = byte baixo, R = byte alto).
ID_MEDIDOR_INICIO = 0x0002
ID_MEDIDOR_FIM = 0x000E
ID_MEDIDOR_DIGI = 0x000E
IDS_MEDIDORES = list(range(ID_MEDIDOR_INICIO, ID_MEDIDOR_FIM + 1))  # 0x0002..0x000E (13 IDs)
# Medidores dos AUX (CONFIRMADO na mesa real em 2026-12-14): dois AUX por ID, AUX ímpar = byte baixo, AUX par = byte alto.
ID_MEDIDOR_AUX_INICIO = 0x002B
ID_MEDIDOR_AUX_FIM = 0x002E
IDS_MEDIDORES_AUX = list(range(ID_MEDIDOR_AUX_INICIO, ID_MEDIDOR_AUX_FIM + 1))  # 0x002B..0x002E (4 IDs, AUX 1..8)
# Medidor do Master (2026-12-14): L = byte baixo, R = byte alto. Cai ao mutar o DIGI; não depende do fader do Master.
ID_MEDIDOR_MASTER = 0x002F
# Medidor dos retornos FX (2026-12-14, ver docs/mapeamento_medidor_fx.md): FX1 = 0x0029, FX2 = 0x002A (byte baixo e alto iguais; pré-fader do retorno).
ID_MEDIDOR_FX_INICIO = 0x0029
IDS_MEDIDORES_FX = [0x0029, 0x002A]
IDS_MEDIDORES_LEITURA = IDS_MEDIDORES + IDS_MEDIDORES_FX + IDS_MEDIDORES_AUX + [ID_MEDIDOR_MASTER]
BYTE_SEM_SINAL = 181
BYTE_PICO_MAX = 240
# Calibração (2026-11-13, comparando o byte bruto com o medidor do app original, ±2 dB):
# dB ≈ byte − 252, a ~1 dB por unidade. A escala do app original vai de −30 a +14 dB.
BYTE_ZERO_DB = 252
DB_MEDIDOR_MIN = -30.0
DB_MEDIDOR_MAX = 14.0
BYTE_SATURADO = 255
VALOR_MEDIDOR_SEM_SINAL = 0xB5B5


def eh_id_medidor(pid: int) -> bool:
    """Verifica se o ID pertence aos medidores de nível (0x0002..0x000E e dos AUX 0x002B..0x002E)."""
    return ID_MEDIDOR_INICIO <= pid <= ID_MEDIDOR_FIM or ID_MEDIDOR_AUX_INICIO <= pid <= ID_MEDIDOR_AUX_FIM or pid == ID_MEDIDOR_MASTER or pid in IDS_MEDIDORES_FX


def id_medidor_fx(n: int) -> int:
    """Retorna o ID do medidor do retorno FX n (1..2)."""
    if n not in (1, 2):
        raise ValueError(f"FX {n} inválido. Deve ser 1 ou 2.")
    return ID_MEDIDOR_FX_INICIO + (n - 1)


def id_medidor_canal(canal: int) -> int:
    """Retorna o ID do medidor correspondente ao canal (1..24)."""
    if not (1 <= canal <= TOTAL_CANAIS):
        raise ValueError(f"Canal {canal} inválido. Deve ser entre 1 e {TOTAL_CANAIS}.")
    return ID_MEDIDOR_INICIO + (canal - 1) // 2


def id_medidor_aux(k: int) -> int:
    """ID do medidor do AUX k (1..8): dois AUX por ID, AUX ímpar = byte baixo, AUX par = byte alto."""
    if not (1 <= k <= 8):
        raise ValueError(f"AUX {k} inválido. Deve ser entre 1 e 8.")
    return ID_MEDIDOR_AUX_INICIO + (k - 1) // 2


def extrair_byte_canal(valor_16bit: Optional[int], canal: int) -> int:
    """Extrai o byte de nível do canal a partir do valor de 16 bits.
    
    Canal ímpar = byte baixo (v & 0xFF).
    Canal par = byte alto ((v >> 8) & 0xFF).
    Retorna BYTE_SEM_SINAL (181) se valor_16bit for None.
    """
    if valor_16bit is None:
        return BYTE_SEM_SINAL
    if canal % 2 == 1:
        return valor_16bit & 0xFF
    return (valor_16bit >> 8) & 0xFF


# CONFIRMADO na mesa real (2026-12-05) com um vídeo de teste esquerdo/direito tocado pelo Bluetooth:
# DIGI esquerdo = byte BAIXO e DIGI direito = byte ALTO do ID 0x000E (só o lado tocado saiu do piso de 181).
def extrair_bytes_digi(valor_16bit: Optional[int]) -> Tuple[int, int]:
    """Extrai os bytes (L, R) do canal digital DIGI (ID 0x000E).
    
    Retorna (byte_baixo, byte_alto) ou (181, 181) se valor_16bit for None.
    """
    if valor_16bit is None:
        return (BYTE_SEM_SINAL, BYTE_SEM_SINAL)
    return (valor_16bit & 0xFF, (valor_16bit >> 8) & 0xFF)


def byte_para_db(byte_val: int) -> float:
    """Converte o byte do medidor em dB aproximado (≈ byte − 252, calibrado no app original)."""
    return float(byte_val - BYTE_ZERO_DB)


def normalizar_nivel(byte_val: int) -> float:
    """Posição 0.0..1.0 na escala do app original (−30 dB embaixo, +14 dB em cima).

    Sem sinal (byte <= 181) ou abaixo de −30 dB dá 0.0; byte saturado (255) dá 1.0.
    """
    if byte_val <= BYTE_SEM_SINAL:
        return 0.0
    if byte_val >= BYTE_SATURADO:
        return 1.0
    frac = (byte_para_db(byte_val) - DB_MEDIDOR_MIN) / (DB_MEDIDOR_MAX - DB_MEDIDOR_MIN)
    return round(max(0.0, min(1.0, frac)), 4)


def comp_threshold_para_db(valor: int) -> float:
    """Converte valor do threshold do compressor (0,1 dB com bit 15 = negativo) para float em dB."""
    if valor == 0:
        return 0.0
    if valor & 0x8000:
        mag = valor & 0x7FFF
        return -round(mag / 10.0, 1)
    return round(valor / 10.0, 1)


def db_para_comp_threshold(db: float | int) -> int:
    """Converte valor em dB (-80.0 a 0.0 dB no 1.0.3) para valor do protocolo (0x8000 | magnitude)."""
    val_float = float(db)
    if val_float >= 0.0:
        return 0
    mag = int(round(abs(val_float) * 10.0))
    mag = max(0, min(round(-COMP_THRESHOLD_MIN_DB * 10), mag))
    if mag == 0:
        return 0
    return 0x8000 | mag


def comp_ratio_para_texto(valor: int) -> str:
    """Converte valor do ratio do compressor para texto ("1 : N" ou "∞")."""
    if valor > COMP_RATIO_MAX_NUMERICO:
        return "∞"
    n = valor / 100.0
    if n.is_integer():
        return f"1 : {int(n)}"
    txt = f"{n:.2f}".rstrip("0").rstrip(".")
    return f"1 : {txt}"


def gate_threshold_para_db(valor: int) -> int:
    """Converte valor do threshold do gate para dB negativo (valor = -threshold dB, ex.: 80 -> -80 dB)."""
    return -int(valor)


def db_para_gate_threshold(db: int | float) -> int:
    """Converte valor em dB (-80 a 0 dB) para valor do threshold do gate (0..80)."""
    val_int = int(round(abs(float(db))))
    return max(0, min(80, val_int))


def calcular_crc(dados: bytes) -> int:
    """Calcula o CRC-16/MODBUS (polinômio 0xA001 refletido, valor inicial 0xFFFF).

    Retorna um inteiro de 16 bits.
    """
    crc = 0xFFFF
    for byte in dados:
        crc ^= byte
        for _ in range(8):
            crc = (crc >> 1) ^ 0xA001 if (crc & 1) else (crc >> 1)
    return crc


def validar_crc(quadro: bytes) -> bool:
    """Valida integridade de um quadro binário.

    Verifica cabeçalho 0x80, comprimento (LEN = len - 2) e CRC nos 2 últimos bytes.
    """
    if len(quadro) < 5:
        return False
    if quadro[0] != CABECALHO:
        return False
    if quadro[1] != len(quadro) - 2:
        return False
    crc_calculado = calcular_crc(quadro[:-2]).to_bytes(2, "big")
    return crc_calculado == quadro[-2:]


@dataclass(frozen=True)
class ParametroInfo:
    """Metadados e regras de validação de um parâmetro da mesa."""
    id: int
    canal: int | str  # 1..24, "master", "master_l", "master_r"
    tipo: str         # "ganho", "mute", "pan", "fader", "aux1".."aux8", "48v", etc.
    min_val: int
    max_val: int
    nome: str
    descricao: str
    somente_leitura: bool = False


def _gerar_mapa_parametros() -> Dict[int, ParametroInfo]:
    """Gera a lista permitida de todos os parâmetros conhecidos da mesa."""
    mapa: Dict[int, ParametroInfo] = {}

    # Canais 1 a 24 (e 25/26 = DIGI L/R, mesmo layout; os que não valem para o DIGI saem no filtro logo depois do laço)
    for canal in range(1, TOTAL_CANAIS + 3):
        offset = PASSO_CANAL * (canal - 1)

        # 48 V (Phantom Power) - CONFIRMADO: 1 = ligado, 0 = desligado
        id_48v = BASE_48V + offset
        mapa[id_48v] = ParametroInfo(
            id=id_48v,
            canal=canal,
            tipo="48v",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_48V",
            descricao=f"Phantom Power 48V do Canal {canal} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )

        # Gate de ruído do canal (0=desligado, 1=ligado) - CONFIRMADO: 1 = ligado
        id_gate = BASE_GATE + offset
        mapa[id_gate] = ParametroInfo(
            id=id_gate,
            canal=canal,
            tipo="gate",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_GATE",
            descricao=f"Gate de ruído do Canal {canal} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )

        # Threshold do Gate (0..80, valor = -threshold dB, ex.: 80 = -80 dB, 0 = 0 dB)
        id_gate_thresh = BASE_GATE_THRESHOLD + offset
        mapa[id_gate_thresh] = ParametroInfo(
            id=id_gate_thresh,
            canal=canal,
            tipo="gate_threshold",
            min_val=GATE_THRESHOLD_MIN,
            max_val=GATE_THRESHOLD_MAX,
            nome=f"CH{canal}_GATE_THRESH",
            descricao=f"Threshold do Gate do Canal {canal} em dB negativo (0..80, 80=-80 dB, 0=0 dB)",
            somente_leitura=False,
        )

        # Attack (ms), decay (multiplicador) e hold (ms) do gate: IDs confirmados em 2026-12-05
        for base_g, tipo_g, rot_g, mn_g, mx_g, unid in (
            (BASE_GATE_ATTACK, "gate_attack", "ATTACK", GATE_ATTACK_MIN, GATE_ATTACK_MAX, "ms"),
            (BASE_GATE_DECAY, "gate_decay", "DECAY", GATE_DECAY_MIN, GATE_DECAY_MAX, "ms (1.0.3)"),
            (BASE_GATE_HOLD, "gate_hold", "HOLD", GATE_HOLD_MIN, GATE_HOLD_MAX, "ms"),
        ):
            id_g = base_g + offset
            mapa[id_g] = ParametroInfo(
                id=id_g,
                canal=canal,
                tipo=tipo_g,
                min_val=mn_g,
                max_val=mx_g,
                nome=f"CH{canal}_GATE_{rot_g}",
                descricao=f"{rot_g.capitalize()} do Gate do Canal {canal} ({unid}; faixa suposta {mn_g}..{mx_g})",
                somente_leitura=False,
            )

        # Ganho (0..63)
        id_ganho = BASE_GANHO + offset
        mapa[id_ganho] = ParametroInfo(
            id=id_ganho,
            canal=canal,
            tipo="ganho",
            min_val=0,
            max_val=63,
            nome=f"CH{canal}_GANHO",
            descricao=f"Ganho de entrada do Canal {canal} (0..63)"
        )

        # Inversão de fase (1 = normal "+", 0 = invertida "-") - CONFIRMADO
        id_fase = BASE_FASE + offset
        mapa[id_fase] = ParametroInfo(
            id=id_fase,
            canal=canal,
            tipo="fase",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_FASE",
            descricao=f"Fase do Canal {canal} (1=normal '+', 0=invertida '-')",
            somente_leitura=False,
        )

        # Mute (0..1)
        # CONFIRMADO: 0 = mutado, 1 = aberto
        id_mute = BASE_MUTE + offset
        mapa[id_mute] = ParametroInfo(
            id=id_mute,
            canal=canal,
            tipo="mute",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_MUTE",
            descricao=f"Mute do Canal {canal} (0=mutado, 1=aberto)"
        )

        # Pan (0..200, 100 = centro)
        id_pan = BASE_PAN + offset
        mapa[id_pan] = ParametroInfo(
            id=id_pan,
            canal=canal,
            tipo="pan",
            min_val=0,
            max_val=200,
            nome=f"CH{canal}_PAN",
            descricao=f"Panorâmico do Canal {canal} (0..200, 100=centro)"
        )

        # Fader (0..1300): dB = (valor - 1200) / 10; 0 = -infinito, 1..499 = abaixo de -70 dB
        id_fader = BASE_FADER + offset
        mapa[id_fader] = ParametroInfo(
            id=id_fader,
            canal=canal,
            tipo="fader",
            min_val=0,
            max_val=1300,
            nome=f"CH{canal}_FADER",
            descricao=f"Fader do Canal {canal} (0..1300)"
        )

        # Envios AUX 1 a 8 (0..1200): mesma escala do fader, dB = (valor - 1200) / 10; o bit 15 é PRE/POS
        for k in range(1, 9):
            id_aux = BASE_AUX_INICIO + (k - 1) + offset
            mapa[id_aux] = ParametroInfo(
                id=id_aux,
                canal=canal,
                tipo=f"aux{k}",
                min_val=0,
                max_val=1200,
                nome=f"CH{canal}_AUX{k}",
                descricao=f"Nível de envio do Canal {canal} para AUX {k} (0..1200)"
            )

        # Envio MAIN L e MAIN R (0..1200, repouso 1200)
        id_main_l = BASE_MAIN_L + offset
        mapa[id_main_l] = ParametroInfo(
            id=id_main_l,
            canal=canal,
            tipo="main_l",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_MAIN_L",
            descricao=f"Nível de envio do Canal {canal} para MAIN L (0..1200)"
        )
        id_main_r = BASE_MAIN_R + offset
        mapa[id_main_r] = ParametroInfo(
            id=id_main_r,
            canal=canal,
            tipo="main_r",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_MAIN_R",
            descricao=f"Nível de envio do Canal {canal} para MAIN R (0..1200)"
        )

        # Solo - Par de IDs (0 ou 1200)
        id_solo1 = BASE_SOLO_1 + offset
        mapa[id_solo1] = ParametroInfo(
            id=id_solo1,
            canal=canal,
            tipo="solo",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_SOLO_A",
            descricao=f"Solo A do Canal {canal} (0 ou 1200)"
        )

        id_solo2 = BASE_SOLO_2 + offset
        mapa[id_solo2] = ParametroInfo(
            id=id_solo2,
            canal=canal,
            tipo="solo",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_SOLO_B",
            descricao=f"Solo B do Canal {canal} (0 ou 1200)"
        )

        # Envio FX 1 e FX 2 (0..1200)
        id_fx1 = BASE_FX1 + offset
        mapa[id_fx1] = ParametroInfo(
            id=id_fx1,
            canal=canal,
            tipo="fx1",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_FX1",
            descricao=f"Nível de envio do Canal {canal} para FX 1 (0..1200)"
        )
        id_fx2 = BASE_FX2 + offset
        mapa[id_fx2] = ParametroInfo(
            id=id_fx2,
            canal=canal,
            tipo="fx2",
            min_val=0,
            max_val=1200,
            nome=f"CH{canal}_FX2",
            descricao=f"Nível de envio do Canal {canal} para FX 2 (0..1200)"
        )

        # Atraso (delay) do canal (0..1000 = 0,0..100,0 ms, unidade 0,1 ms)
        id_atraso = BASE_ATRASO + offset
        mapa[id_atraso] = ParametroInfo(
            id=id_atraso,
            canal=canal,
            tipo="atraso",
            min_val=0,
            max_val=ATRASO_CANAL_MAX,
            nome=f"CH{canal}_ATRASO",
            descricao=f"Atraso (delay) do Canal {canal} em unidades de 0,1 ms (0..1000 = 0,0..100,0 ms)",
            somente_leitura=False,
        )

        # Compressor do canal (0=desligado, 1=ligado) - CONFIRMADO: 1 = ligado
        id_comp = BASE_COMPRESSOR + offset
        mapa[id_comp] = ParametroInfo(
            id=id_comp,
            canal=canal,
            tipo="compressor",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_COMP",
            descricao=f"Compressor do Canal {canal} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )

        # Ratio do Compressor (100..5999 e 6000) - CONFIRMADO: 0x005E
        id_comp_ratio = BASE_COMP_RATIO + offset
        mapa[id_comp_ratio] = ParametroInfo(
            id=id_comp_ratio,
            canal=canal,
            tipo="comp_ratio",
            min_val=COMP_RATIO_MIN,
            max_val=COMP_RATIO_INFINITY_1_0_2,
            nome=f"CH{canal}_COMP_RATIO",
            descricao=f"Ratio do Compressor do Canal {canal} (100..5999 = 1:1..1:59.99, 6000=Infinity)",
            somente_leitura=False,
        )

        # Attack do Compressor (0,1 ms: 10..1000 = 1,0..100,0 ms)
        id_comp_attack = BASE_COMP_ATTACK + offset
        mapa[id_comp_attack] = ParametroInfo(
            id=id_comp_attack,
            canal=canal,
            tipo="comp_attack",
            min_val=COMP_ATTACK_MIN,
            max_val=COMP_ATTACK_MAX,
            nome=f"CH{canal}_COMP_ATTACK",
            descricao=f"Attack do Compressor do Canal {canal} em 0,1 ms (10..1000 = 1,0..100,0 ms)",
            somente_leitura=False,
        )

        # Release do Compressor (0,1 ms: 100..20000 = 10,0..2000,0 ms)
        id_comp_release = BASE_COMP_RELEASE + offset
        mapa[id_comp_release] = ParametroInfo(
            id=id_comp_release,
            canal=canal,
            tipo="comp_release",
            min_val=COMP_RELEASE_MIN,
            max_val=COMP_RELEASE_MAX,
            nome=f"CH{canal}_COMP_RELEASE",
            descricao=f"Release do Compressor do Canal {canal} em 0,1 ms (100..20000 = 10,0..2000,0 ms)",
            somente_leitura=False,
        )

        # Threshold do Compressor (magnitude 0,1 dB com bit 15 = negativo: -80,0..0,0 dB no 1.0.3)
        id_comp_thresh = BASE_COMP_THRESHOLD + offset
        mapa[id_comp_thresh] = ParametroInfo(
            id=id_comp_thresh,
            canal=canal,
            tipo="comp_threshold",
            min_val=0,
            max_val=0x8258,
            nome=f"CH{canal}_COMP_THRESH",
            descricao=f"Threshold do Compressor do Canal {canal} (0x8000 | magnitude 0,1 dB, -80,0..0,0 dB)",
            somente_leitura=False,
        )

        # Ganho de Saída (make-up) do Compressor (0,1 dB, 1200 = 0 dB: 1080..1320 = -12..+12 dB)
        id_comp_ganho = BASE_COMP_GANHO + offset
        mapa[id_comp_ganho] = ParametroInfo(
            id=id_comp_ganho,
            canal=canal,
            tipo="comp_ganho",
            min_val=COMP_GANHO_MIN,
            max_val=COMP_GANHO_MAX,
            nome=f"CH{canal}_COMP_GANHO",
            descricao=f"Ganho de saída (make-up) do Compressor do Canal {canal} (1080..1320, 1200=0dB)",
            somente_leitura=False,
        )

        # Firmware 1.0.3: detector do compressor e sidechain do gate e do compressor.
        for base, tipo, nome, maximo, desc in (
            (BASE_COMP_DETECTOR, "comp_detector", "COMP_DETECTOR", 0xFF, "Detector do Compressor (bit 6: 0 = PEAK, 64 = RMS)"),
            (BASE_GATE_SIDECHAIN, "gate_sidechain", "GATE_SIDECHAIN", SIDECHAIN_MAX, "Sidechain do Gate (0 = próprio canal, 1..24 = CH, 25 = DIGI)"),
            (BASE_COMP_SIDECHAIN, "comp_sidechain", "COMP_SIDECHAIN", SIDECHAIN_MAX, "Sidechain do Compressor (0 = próprio canal, 1..24 = CH, 25 = DIGI)"),
        ):
            pid_novo = base + offset
            mapa[pid_novo] = ParametroInfo(
                id=pid_novo, canal=canal, tipo=tipo, min_val=0, max_val=maximo,
                nome=f"CH{canal}_{nome}", descricao=f"{desc} do Canal {canal}", somente_leitura=False,
            )

        # Bypass do EQ do canal (botão BYPASS da tela do PEQ): 0 = bypass ligado, 1 = EQ ativo
        id_eqb = BASE_CANAL_EQ_BYPASS + offset
        mapa[id_eqb] = ParametroInfo(
            id=id_eqb,
            canal=canal,
            tipo="eq_bypass",
            min_val=0,
            max_val=1,
            nome=f"CH{canal}_EQ_BYPASS",
            descricao=f"Bypass do EQ do Canal {canal} (0 = bypass ligado, 1 = EQ ativo)",
            somente_leitura=False,
        )

        # Corta-graves (HP) do canal: gravável (20..400 Hz). O bit 15 liga/desliga o filtro e é o painel quem decide
        # (diferente das bandas, em que o bit é preservado). O ID vizinho 0x68 (inclinação/tipo?) continua fora da lista.
        id_hp = BASE_CANAL_HP_FREQ + offset
        mapa[id_hp] = ParametroInfo(
            id=id_hp,
            canal=canal,
            tipo="hp_freq",
            min_val=0,
            max_val=65535,
            nome=f"CH{canal}_HP_FREQ",
            descricao=f"Filtro Corta-graves (HP) do Canal {canal} ({HP_CANAL_FREQ_MIN}..{HP_CANAL_FREQ_MAX} Hz; 32964 = desligado)",
            somente_leitura=False,
        )

        # Corta-agudos (LP) do canal: mesma regra do HP (ver HP_DESLIGADO/LP_DESLIGADO). Gravação confirmada na mesa real.
        id_lp = BASE_CANAL_LP_FREQ + offset
        mapa[id_lp] = ParametroInfo(
            id=id_lp,
            canal=canal,
            tipo="lp_freq",
            min_val=0,
            max_val=65535,
            nome=f"CH{canal}_LP_FREQ",
            descricao=f"Filtro Corta-agudos (LP) do Canal {canal} ({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz; 20600 = desligado)",
            somente_leitura=False,
        )

        # Tipo/inclinação do HP e do LP (ID da frequência - 1).
        id_hp_modo = id_hp - 1
        mapa[id_hp_modo] = ParametroInfo(
            id=id_hp_modo,
            canal=canal,
            tipo="hp_modo",
            min_val=8,
            max_val=24,
            nome=f"CH{canal}_HP_MODO",
            descricao=f"Tipo e inclinação do HP do Canal {canal} (2*tipo + 8 para 12 dB ou + 20 para 24 dB)",
            somente_leitura=False,
        )
        id_lp_modo = id_lp - 1
        mapa[id_lp_modo] = ParametroInfo(
            id=id_lp_modo,
            canal=canal,
            tipo="lp_modo",
            min_val=9,
            max_val=25,
            nome=f"CH{canal}_LP_MODO",
            descricao=f"Tipo e inclinação do LP do Canal {canal} (2*tipo + 9 para 12 dB ou + 21 para 24 dB)",
            somente_leitura=False,
        )

        # 5 Bandas Paramétricas do Canal
        for b in range(1, NUM_BANDAS_EQ_CANAL + 1):
            base_b = BASE_CANAL_EQ_BANDA + 4 * (b - 1) + offset
            # Tipo: só leitura, exceto as bandas 1 (sino 7 ou prateleira de graves 6) e 5 (sino 7 ou prateleira de agudos 5),
            # que o firmware 1.0.3 deixa escolher (conferido com o app oficial em 2026-12-19).
            id_t = base_b
            escolhe_tipo = b in EQ_TIPOS_ESCOLHIVEIS
            mapa[id_t] = ParametroInfo(
                id=id_t,
                canal=canal,
                tipo=f"eq_tipo_{b}",
                min_val=min(EQ_TIPO_SINO, EQ_TIPOS_ESCOLHIVEIS[b]) if escolhe_tipo else 0,
                max_val=EQ_TIPO_SINO if escolhe_tipo else 65535,
                nome=f"CH{canal}_EQ_TIPO_B{b}",
                descricao=(f"Tipo da Banda {b} do EQ do Canal {canal} (7 = sino, {EQ_TIPOS_ESCOLHIVEIS[b]} = prateleira)" if escolhe_tipo
                           else f"Tipo da Banda {b} do EQ do Canal {canal} (somente leitura)"),
                somente_leitura=not escolhe_tipo,
            )
            # Frequência (20..20000 Hz, bit 15 preservado)
            id_f = base_b + 1
            mapa[id_f] = ParametroInfo(
                id=id_f,
                canal=canal,
                tipo=f"eq_freq_{b}",
                min_val=0,
                max_val=65535,
                nome=f"CH{canal}_EQ_FREQ_B{b}",
                descricao=f"Frequência da Banda {b} do EQ do Canal {canal} (20..20000 Hz, bit 15 preservado)",
                somente_leitura=False,
            )
            # Ganho (380..620 = -12 a +12 dB)
            id_g = base_b + 2
            mapa[id_g] = ParametroInfo(
                id=id_g,
                canal=canal,
                tipo=f"eq_ganho_{b}",
                min_val=EQ_CANAL_GANHO_MIN,
                max_val=EQ_CANAL_GANHO_MAX,
                nome=f"CH{canal}_EQ_GANHO_B{b}",
                descricao=f"Ganho da Banda {b} do EQ do Canal {canal} (380..620 = -12 a +12 dB)",
                somente_leitura=False,
            )
            # Q (10..1000 = 0,10 a 10,00)
            id_q = base_b + 3
            mapa[id_q] = ParametroInfo(
                id=id_q,
                canal=canal,
                tipo=f"eq_q_{b}",
                min_val=EQ_CANAL_Q_MIN,
                max_val=EQ_CANAL_Q_MAX,
                nome=f"CH{canal}_EQ_Q_B{b}",
                descricao=f"Largura (Q) da Banda {b} do EQ do Canal {canal} (10..1000 = 0,10 a 10,00)",
                somente_leitura=False,
            )

    # DIGI L/R = "canais" 25 e 26 (mapeado e conferido no app original em 2026-12-15): só ficam o gate, o compressor,
    # o bypass do EQ, o HP/LP (modo e frequência) e as 5 bandas do EQ; o resto (mute, fader, pan, envios…) o DIGI registra abaixo.
    tipos_digi = {
        "gate", "gate_threshold", "gate_attack", "gate_decay", "gate_hold",
        "compressor", "comp_ratio", "comp_attack", "comp_release", "comp_threshold", "comp_ganho",
        "eq_bypass", "hp_freq", "lp_freq", "hp_modo", "lp_modo",
    } | {f"eq_{c}_{b}" for c in ("tipo", "freq", "ganho", "q") for b in range(1, NUM_BANDAS_EQ_CANAL + 1)}
    for pid, info in list(mapa.items()):
        if info.canal not in (TOTAL_CANAIS + 1, TOTAL_CANAIS + 2):
            continue
        del mapa[pid]
        if info.tipo not in tipos_digi:
            continue
        lado = "L" if info.canal == TOTAL_CANAIS + 1 else "R"
        mapa[pid] = ParametroInfo(
            id=pid,
            canal="digi",
            tipo=info.tipo,
            min_val=info.min_val,
            max_val=info.max_val,
            nome=info.nome.replace(f"CH{info.canal}_", f"DIGI_{lado}_", 1),
            descricao=info.descricao.replace(f"Canal {info.canal}", f"DIGI {lado}"),
            somente_leitura=info.somente_leitura,
        )
        if info.tipo.startswith("eq_freq_"):
            IDS_EQ_CANAL_FREQ.add(pid)

    # Master L/R
    mapa[ID_MASTER_FADER_L] = ParametroInfo(
        id=ID_MASTER_FADER_L,
        canal="master",
        tipo="fader",
        min_val=0,
        max_val=1300,
        nome="MASTER_FADER_L",
        descricao="Fader Master Canal Esquerdo (0..1300)"
    )

    mapa[ID_MASTER_FADER_R] = ParametroInfo(
        id=ID_MASTER_FADER_R,
        canal="master",
        tipo="fader",
        min_val=0,
        max_val=1300,
        nome="MASTER_FADER_R",
        descricao="Fader Master Canal Direito (0..1300)"
    )

    mapa[ID_MASTER_MUTE_L] = ParametroInfo(
        id=ID_MASTER_MUTE_L,
        canal="master",
        tipo="mute",
        min_val=0,
        max_val=1,
        nome="MASTER_MUTE_L",
        descricao="Mute Master Canal Esquerdo (0=mutado, 1=aberto)"
    )

    mapa[ID_MASTER_MUTE_R] = ParametroInfo(
        id=ID_MASTER_MUTE_R,
        canal="master",
        tipo="mute",
        min_val=0,
        max_val=1,
        nome="MASTER_MUTE_R",
        descricao="Mute Master Canal Direito (0=mutado, 1=aberto)"
    )

    for idx, sid in enumerate(IDS_MASTER_SOLO, start=1):
        mapa[sid] = ParametroInfo(
            id=sid,
            canal="master",
            tipo="solo",
            min_val=0,
            max_val=1200,
            nome=f"MASTER_SOLO_{idx}",
            descricao=f"Solo do Master ({idx}/4) (0 ou 1200)"
        )

    # Equalizador da Saída MAIN L e MAIN R (confirmados na mesa real, 2026-11-12)
    for lado, off_lado, sufixo in (("master_l", 0, "L"), ("master_r", OFFSET_MASTER_R, "R")):
        # Atraso da saída (0,1 ms por passo, 0..100 = 0,0..10,0 ms; CONFIRMADO na mesa real em 2026-12-05 no MAIN L;
        # o MAIN R usa o mesmo deslocamento 0x6D dos demais IDs da saída)
        id_delay = ID_MASTER_EQ_L_DELAY + off_lado
        mapa[id_delay] = ParametroInfo(
            id=id_delay,
            canal=lado,
            tipo="eq_delay",
            min_val=0,
            max_val=ATRASO_SAIDA_MAX,
            nome=f"MASTER_EQ_DELAY_{sufixo}",
            descricao=f"Atraso da saída Master {sufixo} (0,1 ms por passo, 0..100 = 0,0..10,0 ms)",
            somente_leitura=False,
        )

        # Bypass do EQ (0 = ativo, 1 = bypass)
        id_bypass = ID_MASTER_EQ_L_BYPASS + off_lado
        mapa[id_bypass] = ParametroInfo(
            id=id_bypass,
            canal=lado,
            tipo="eq_bypass",
            min_val=0,
            max_val=1,
            nome=f"MASTER_EQ_BYPASS_{sufixo}",
            descricao=f"Bypass do Equalizador Master {sufixo} (0=ativo, 1=bypass)",
            somente_leitura=False,
        )

        # HP freq (corta-graves): 32964 = desligado, 20..400 Hz ligado (mesma regra dos canais)
        id_hp = ID_MASTER_EQ_L_HP + off_lado
        mapa[id_hp] = ParametroInfo(
            id=id_hp,
            canal=lado,
            tipo="eq_hp",
            min_val=20,
            max_val=65535,
            nome=f"MASTER_EQ_HP_{sufixo}",
            descricao=f"Frequência corta-graves (HP) Master {sufixo} ({HP_CANAL_FREQ_MIN}..{HP_CANAL_FREQ_MAX} Hz; {HP_DESLIGADO} = desligado)",
            somente_leitura=False,
        )

        # LP freq (corta-agudos): 20600 = desligado
        id_lp = ID_MASTER_EQ_L_LP + off_lado
        mapa[id_lp] = ParametroInfo(
            id=id_lp,
            canal=lado,
            tipo="eq_lp",
            min_val=20,
            max_val=65535,
            nome=f"MASTER_EQ_LP_{sufixo}",
            descricao=f"Frequência corta-agudos (LP) Master {sufixo} ({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz; {LP_DESLIGADO} = desligado)",
            somente_leitura=False,
        )

        # Tipo/inclinação do HP e do LP (ID da frequência - 1), mapeado em 2026-12-14.
        mapa[id_hp - 1] = ParametroInfo(
            id=id_hp - 1,
            canal=lado,
            tipo="hp_modo",
            min_val=8,
            max_val=24,
            nome=f"MASTER_EQ_HP_MODO_{sufixo}",
            descricao=f"Tipo e inclinação do HP do Master {sufixo} (2*tipo + 8 para 12 dB ou + 20 para 24 dB)",
            somente_leitura=False,
        )
        mapa[id_lp - 1] = ParametroInfo(
            id=id_lp - 1,
            canal=lado,
            tipo="lp_modo",
            min_val=9,
            max_val=25,
            nome=f"MASTER_EQ_LP_MODO_{sufixo}",
            descricao=f"Tipo e inclinação do LP do Master {sufixo} (2*tipo + 9 para 12 dB ou + 21 para 24 dB)",
            somente_leitura=False,
        )

        # 7 Bandas Paramétricas
        base_banda = BASE_MASTER_EQ_L_BANDA if sufixo == "L" else BASE_MASTER_EQ_R_BANDA
        for b in range(1, NUM_BANDAS_EQ_MASTER + 1):
            off_b = 4 * (b - 1)
            # Tipo (somente leitura)
            id_t = base_banda + off_b
            mapa[id_t] = ParametroInfo(
                id=id_t,
                canal=lado,
                tipo=f"eq_tipo_{b}",
                min_val=0,
                max_val=65535,
                nome=f"MASTER_EQ_TIPO_{sufixo}_B{b}",
                descricao=f"Tipo da Banda {b} do EQ Master {sufixo} (somente leitura)",
                somente_leitura=True,
            )
            # Frequência (somente leitura)
            id_f = base_banda + off_b + 1
            mapa[id_f] = ParametroInfo(
                id=id_f,
                canal=lado,
                tipo=f"eq_freq_{b}",
                min_val=20,
                max_val=65535,
                nome=f"MASTER_EQ_FREQ_{sufixo}_B{b}",
                descricao=f"Frequência da Banda {b} do EQ Master {sufixo} (somente leitura)",
                somente_leitura=True,
            )
            # Ganho (380..620 = -12.0 a +12.0 dB, 500 = 0 dB)
            id_g = base_banda + off_b + 2
            mapa[id_g] = ParametroInfo(
                id=id_g,
                canal=lado,
                tipo=f"eq_ganho_{b}",
                min_val=EQ_GANHO_MIN,
                max_val=EQ_GANHO_MAX,
                nome=f"MASTER_EQ_GANHO_{sufixo}_B{b}",
                descricao=f"Ganho da Banda {b} do EQ Master {sufixo} (380..620 = -12 a +12 dB)",
                somente_leitura=False,
            )
            # Q (somente leitura)
            id_q = base_banda + off_b + 3
            mapa[id_q] = ParametroInfo(
                id=id_q,
                canal=lado,
                tipo=f"eq_q_{b}",
                min_val=0,
                max_val=65535,
                nome=f"MASTER_EQ_Q_{sufixo}_B{b}",
                descricao=f"Largura (Q) da Banda {b} do EQ Master {sufixo} (somente leitura)",
                somente_leitura=True,
            )

    # Grupos DCA 1..4 (volume e atribuição de canais)
    for k in range(1, NUM_DCAS + 1):
        base_k = BASE_DCA + PASSO_DCA * (k - 1)
        # Liga/desliga do DCA (0 = desligado/OFF, 1 = ligado/ON)
        id_liga = BASE_DCA_LIGA + PASSO_DCA * (k - 1)
        mapa[id_liga] = ParametroInfo(
            id=id_liga,
            canal=f"dca{k}",
            tipo="dca_liga",
            min_val=0,
            max_val=1,
            nome=f"DCA{k}_LIGA",
            descricao=f"Liga/desliga do Grupo DCA {k} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )
        # Fader do DCA (0..1300, mesma escala de dB dos canais)
        id_f = base_k + OFFSET_DCA_FADER
        mapa[id_f] = ParametroInfo(
            id=id_f,
            canal=f"dca{k}",
            tipo="fader",
            min_val=0,
            max_val=1300,
            nome=f"DCA{k}_FADER",
            descricao=f"Fader do Grupo DCA {k} (0..1300, 1200=0dB)",
            somente_leitura=False,
        )
        # Máscara canais 1..16 (bit canal-1)
        id_mlow = base_k + OFFSET_DCA_MASK_LOW
        mapa[id_mlow] = ParametroInfo(
            id=id_mlow,
            canal=f"dca{k}",
            tipo="mask_low",
            min_val=0,
            max_val=65535,
            nome=f"DCA{k}_MASK_CH1_16",
            descricao=f"Máscara dos canais 1..16 no DCA {k} (bit canal-1)",
            somente_leitura=False,
        )
        # Máscara canais 17..24 (bit canal-17)
        id_mhigh = base_k + OFFSET_DCA_MASK_HIGH
        mapa[id_mhigh] = ParametroInfo(
            id=id_mhigh,
            canal=f"dca{k}",
            tipo="mask_high",
            min_val=0,
            max_val=255,
            nome=f"DCA{k}_MASK_CH17_24",
            descricao=f"Máscara dos canais 17..24 no DCA {k} (bit canal-17)",
            somente_leitura=False,
        )

    # Grupos de Mute 1..4 (atribuição de canais e ativação)
    for k in range(1, NUM_MUTE_GROUPS + 1):
        base_k = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (k - 1)
        # Ativar grupo de mute (0 = inativo, 1 = ativo/mutado)
        id_ativar = BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (k - 1)
        mapa[id_ativar] = ParametroInfo(
            id=id_ativar,
            canal=f"mg{k}",
            tipo="mute_group_ativar",
            min_val=0,
            max_val=1,
            nome=f"MG{k}_ATIVAR",
            descricao=f"Ativar Grupo de Mute {k} (0=inativo, 1=ativo/mutado)",
            somente_leitura=False,
        )
        # Máscara canais 1..16 (bit canal-1)
        id_mlow = base_k + OFFSET_MUTE_GROUP_MASK_LOW
        mapa[id_mlow] = ParametroInfo(
            id=id_mlow,
            canal=f"mg{k}",
            tipo="mask_low",
            min_val=0,
            max_val=65535,
            nome=f"MG{k}_MASK_CH1_16",
            descricao=f"Máscara dos canais 1..16 no Grupo de Mute {k} (bit canal-1)",
            somente_leitura=False,
        )
        # Máscara canais 17..24 (bit canal-17)
        id_mhigh = base_k + OFFSET_MUTE_GROUP_MASK_HIGH
        mapa[id_mhigh] = ParametroInfo(
            id=id_mhigh,
            canal=f"mg{k}",
            tipo="mask_high",
            min_val=0,
            max_val=65535,
            nome=f"MG{k}_MASK_CH17_24",
            descricao=f"Máscara dos canais 17..24 no Grupo de Mute {k} (bits 0..7; bits 8..15 = DIGI, FX1, FX2 e AUX1..4: preservar)",
            somente_leitura=False,
        )
        # Máscara AUX5..8 (bits 0..3)
        id_maux = base_k + OFFSET_MUTE_GROUP_MASK_AUX
        mapa[id_maux] = ParametroInfo(
            id=id_maux,
            canal=f"mg{k}",
            tipo="mask_aux",
            min_val=0,
            max_val=255,
            nome=f"MG{k}_MASK_AUX5_8",
            descricao=f"Máscara dos AUX 5..8 no Grupo de Mute {k} (bits 0..3; bits 4 e 5 incertos: preservar)",
            somente_leitura=False,
        )

    # Parâmetros de Mídia & Gravação (Confirmados na mesa real, 2026-11-13)
    mapa[ID_MEDIA_STATUS] = ParametroInfo(
        id=ID_MEDIA_STATUS,
        canal="media",
        tipo="status",
        min_val=0,
        max_val=65535,
        nome="MEDIA_STATUS",
        descricao="Estado / roteamento de áudio do Media Player",
        somente_leitura=True,
    )
    mapa[ID_MEDIA_TRAVA] = ParametroInfo(
        id=ID_MEDIA_TRAVA,
        canal="media",
        tipo="trava",
        min_val=0,
        max_val=1,
        nome="MEDIA_TRAVA",
        descricao="Trava exclusiva do Media Player (0=livre, 1=ocupado por cliente)",
        # REVISÃO (Claude): escrever na trava pode tirar o player do app original;
        # sem calibração registrada, fica só leitura.
        somente_leitura=True,
    )
    mapa[ID_MEDIA_MODO] = ParametroInfo(
        id=ID_MEDIA_MODO,
        canal="media",
        tipo="modo",
        min_val=0,
        max_val=10,
        nome="MEDIA_MODO",
        descricao="Modo de mídia digital (0=Player, 1=Gravador, 2=Bluetooth, 3=Coax)",
        somente_leitura=False,
    )

    # Firmware 1.0.3: RTA da mesa (liga/desliga) e canal que a mesa analisa nele (mapeados com o app oficial em 2026-12-19).
    mapa[ID_RTA_LIGA] = ParametroInfo(
        id=ID_RTA_LIGA, canal="sistema", tipo="rta_liga", min_val=0, max_val=1,
        nome="RTA_LIGA", descricao="RTA da mesa: 1 = ligado, 0 = desligado (firmware 1.0.3)", somente_leitura=False,
    )
    mapa[ID_CANAL_SELECIONADO] = ParametroInfo(
        id=ID_CANAL_SELECIONADO, canal="sistema", tipo="canal_selecionado", min_val=0, max_val=25,
        nome="CANAL_SELECIONADO", descricao="Canal analisado pelo RTA e pelo medidor de redução de ganho (0 = nenhum, 1..24 = CH, 25 = DIGI)", somente_leitura=False,
    )

    # GEQ da saida (MAIN L e R), Hi-Z e LINKs (mapeados em 2026-11-13)
    for lado, off in (("L", 0), ("R", OFFSET_GEQ_R)):
        for b in range(1, NUM_BANDAS_GEQ + 1):
            pid = BASE_GEQ_L + 4 * (b - 1) + off
            mapa[pid] = ParametroInfo(
                id=pid, canal=f"master_{lado.lower()}", tipo="geq_ganho",
                min_val=GEQ_GANHO_MIN, max_val=GEQ_GANHO_MAX,
                nome=f"GEQ_{lado}_B{b}", descricao=f"GEQ da saida {lado}, banda {b} (500 = 0 dB)",
                somente_leitura=False,
            )
        pid_on = ID_GEQ_ON_L + off
        mapa[pid_on] = ParametroInfo(
            id=pid_on, canal=f"master_{lado.lower()}", tipo="geq_on", min_val=0, max_val=1,
            nome=f"GEQ_{lado}_ON", descricao=f"GEQ da saida {lado} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )
    for canal in CANAIS_COM_HIZ:
        pid = BASE_HIZ + PASSO_CANAL * (canal - 1)
        mapa[pid] = ParametroInfo(
            id=pid, canal=canal, tipo="hiz", min_val=0, max_val=1,
            nome=f"CH{canal}_HIZ", descricao=f"Entrada Hi-Z do canal {canal} (0=desligado, 1=ligado)",
            somente_leitura=False,
        )
    mapa[ID_LINK_MAIN] = ParametroInfo(
        id=ID_LINK_MAIN, canal="master", tipo="link_main", min_val=0, max_val=65535,
        nome="LINK_MAIN", descricao="LINK L&R do master (16 = ligado, a confirmar)", somente_leitura=True,
    )
    mapa[ID_LINK_CANAIS] = ParametroInfo(
        id=ID_LINK_CANAIS, canal="canais", tipo="link_canais", min_val=0, max_val=65535,
        nome="LINK_CANAIS", descricao="Mascara de pares de canais ligados (bit = par)", somente_leitura=True,
    )

    # attack, release, threshold e gain CONFIRMADOS em 2026-12-05 (ver PROTOCOLO.md); o ratio continua só leitura.
    # Faixas CONFIRMADAS no app original em 2026-12-06: attack 3,0..1000,0 ms, release 10..5000 ms, threshold -80..0 dB, ganho 0..+20 dB.
    nomes_comp = (("on", 0, 0, 1, "Compressor da saída ligado (1 = ligado)", False),
                  ("ratio", 1, 100, 6000, "Ratio do compressor da saída (100 = 1:1)", True),
                  ("attack", 2, 30, 10000, "Attack do compressor da saída (0,1 ms)", False),
                  ("release", 3, 100, 50000, "Release do compressor da saída (0,1 ms)", False),
                  ("threshold", 4, 0, 0x8320, "Threshold do compressor da saída (0,1 dB, bit 15 = negativo, -80,0..0,0 dB)", False),
                  ("gain", 5, COMP_GANHO_ZERO, 1400, "Ganho do compressor da saída (1200 = 0 dB, até +20 dB)", False))
    for lado, off in (("L", 0), ("R", OFFSET_COMP_SAIDA_R)):
        for nome, d, mn, mx, desc, ro in nomes_comp:
            pid = ID_COMP_SAIDA_L_ON + d + off
            mapa[pid] = ParametroInfo(
                id=pid, canal=f"master_{lado.lower()}", tipo=f"comp_saida_{nome}", min_val=mn, max_val=mx,
                nome=f"MAIN{lado}_COMP_{nome.upper()}", descricao=desc, somente_leitura=ro,
            )
    for c, pid in ID_ORIGEM_CANAL.items():
        mapa[pid] = ParametroInfo(
            id=pid, canal=c, tipo="origem", min_val=0, max_val=1, nome=f"CH{c}_ORIGEM",
            descricao=f"Origem do CH{c}: 1 = entrada analógica, 0 = retorno USB (REC PLAY)",
        )

    # Solo (e PRE/POST do fone) do DIGI e dos retornos FX, que não tinham ID gravável; modo de solo e "limpar solo".
    for rotulo, ids_solo in (("DIGI", IDS_SOLO_DIGI),):  # os solos dos retornos FX já são registrados mais abaixo
        for i, sid in enumerate(ids_solo):
            mapa[sid] = ParametroInfo(
                id=sid, canal=f"{rotulo.lower()}_solo", tipo="solo_a" if i % 2 == 0 else "solo_b", min_val=0, max_val=1200,
                nome=f"{rotulo}_SOLO_{i + 1}", descricao=f"Solo do {rotulo} ({i + 1}/4): 1200 = ligado; o bit 15 é a fonte do fone (1 = PRE)",
            )
    for g, (id_canal, banco) in enumerate(zip(IDS_GEQ_INSERT_CANAL, IDS_GEQ_INSERT_BANCOS)):
        letra = "AB"[g]
        mapa[id_canal] = ParametroInfo(
            id=id_canal, canal="geq_insert", tipo="geq_insert_canal", min_val=0, max_val=24,
            nome=f"GEQ_INSERT_{letra}_CANAL", descricao=f"Canal em que o GEQ {letra} está encaixado (0 = livre)",
        )
        for i, pid in enumerate(banco):
            mapa[pid] = ParametroInfo(
                id=pid, canal="geq_insert", tipo="geq_insert_par", min_val=0, max_val=65535,
                nome=f"GEQ_INSERT_{letra}_P{i + 1}", descricao=f"GEQ {letra}: bandas {2 * i + 1} (byte baixo) e {2 * i + 2} (byte alto), décimos de dB com sinal",
            )
    mapa[ID_MODO_SOLO] = ParametroInfo(
        id=ID_MODO_SOLO, canal="sistema", tipo="modo_solo", min_val=0, max_val=1,
        nome="MODO_SOLO", descricao="Modo de solo: 0 = um por vez (LAST SOLO), 1 = vários juntos (MIX SOLO)",
    )
    mapa[ID_LIMPAR_SOLO] = ParametroInfo(
        id=ID_LIMPAR_SOLO, canal="sistema", tipo="limpar_solo", min_val=0, max_val=1,
        nome="LIMPAR_SOLO", descricao="Gravar 1 apaga todos os solos (CLEAR SOLO)",
    )

    # Pares de AUX linkados (firmware 1.0.3, mapeado com o app oficial em 2026-12-19): para cada fonte (CH1..CH24, DIGI L e R) e
    # cada par (1 = AUX1&2 ... 4 = AUX7&8) há um balance do envio (0..200, 100 = centro) e, por par, o PAN (0..200).
    # O link em si (bits 0..3 de 0x0BF0, um por par) só é lido: ligar copia o AUX da esquerda para o da direita, e quem faz
    # isso é o app oficial.
    for par in range(1, NUM_PARES_AUX + 1):
        for fonte in range(1, NUM_FONTES_BALANCE + 1):
            pid = BASE_BALANCE_ENVIO_PAR + (fonte - 1) * NUM_PARES_AUX + (par - 1)
            mapa[pid] = ParametroInfo(
                id=pid, canal=f"auxpar{par}", tipo="balance_envio", min_val=0, max_val=200,
                nome=f"BALANCE_F{fonte}_PAR{par}", descricao=f"Balance do envio da fonte {fonte} para o par de AUX {par} (0..200, 100 = centro)",
            )
        pid_pan = BASE_PAN_PAR_AUX + (par - 1)
        mapa[pid_pan] = ParametroInfo(
            id=pid_pan, canal=f"auxpar{par}", tipo="pan_par_aux", min_val=0, max_val=200,
            nome=f"PAN_PAR_AUX{par}", descricao=f"PAN do par de AUX {par} (0..200, 100 = centro)",
        )

    for k in range(1, NUM_AUX + 1):
        id_am = BASE_AUX_MASTER_FADER + PASSO_AUX_MASTER * (k - 1)
        mapa[id_am] = ParametroInfo(
            id=id_am, canal=f"auxm{k}", tipo="fader", min_val=0, max_val=1300,
            nome=f"AUX{k}_MASTER_FADER", descricao=f"Fader master do AUX {k} (0..1300, dB=(v-1200)/10)",
        )

    # Barramento AUX 1..8: mesmo layout do MAIN a partir do fader F (CONFIRMADO em 2026-11-13 por escrita e leitura no AUX1/AUX2):
    # mute=F+2 (0 = mutado), delay=F+5, comp ON=F+6, ratio=F+7, attack=F+8, release=F+9, threshold=F+10, gain=F+11,
    # solo=F+12/F+13 (1200 = ligado; o app oficial grava os dois juntos), GEQ ON=F+0xE, EQ bypass=F+0xF, GEQ banda b=F+0x33+4(b-1) (380..620).
    for k in range(1, NUM_AUX + 1):
        F = BASE_AUX_MASTER_FADER + PASSO_AUX_MASTER * (k - 1)
        cn = f"auxm{k}"
        def _add(pid, tipo, mn, mx, desc, ro=False, cn=cn, k=k):
            mapa[pid] = ParametroInfo(id=pid, canal=cn, tipo=tipo, min_val=mn, max_val=mx,
                                      nome=f"AUX{k}_{tipo.upper()}", descricao=desc, somente_leitura=ro)
        _add(F + 2, "mute", 0, 1, f"Mute do AUX {k} (0 = mutado, 1 = aberto)")
        # Firmware 1.0.3 (app oficial, 2026-12-19): fase F+1 (1 = normal, 0 = invertida), "modo" F+3 (uma palavra: bit 13 = GROUP/subgrupo,
        # bit 7 = limiter do compressor, bits 8..12 = ceiling em -dB) e atraso F+5 (décimos de ms; limite 40,0 ms medido no app oficial).
        _add(F + 1, "fase", 0, 1, f"Fase do AUX {k} (1 = normal, 0 = invertida)")
        _add(F + 3, "modo_saida", 0, 0x3FFF, f"Modo do AUX {k}: bit 13 = subgrupo, bit 7 = limiter, bits 8..12 = ceiling em -dB")
        _add(F + 5, "delay", 0, ATRASO_AUX_MAX, f"Atraso do AUX {k} (décimos de ms, 0..{ATRASO_AUX_MAX})")
        _add(F + 6, "comp_on", 0, 1, f"Compressor do AUX {k} (1 = ligado)")
        # Compressor do AUX gravável (faixas medidas no app oficial em 2026-12-19, mesmas do canal no 1.0.3; ver docs/mapeamento_restante.md, seção 7).
        for d, n, desc, mn, mx in ((7, "comp_ratio", "ratio", COMP_RATIO_MIN, COMP_RATIO_INFINITY),
                                   (8, "comp_attack", "attack", COMP_ATTACK_MIN, COMP_ATTACK_MAX),
                                   (9, "comp_release", "release", COMP_RELEASE_MIN, COMP_RELEASE_MAX),
                                   (10, "comp_threshold", "threshold", 0, 65535),
                                   (11, "comp_gain", "ganho", COMP_GANHO_ZERO, COMP_GANHO_MAX)):
            _add(F + d, n, mn, mx, f"Compressor do AUX {k}: {desc}")
        # Solo do AUX gravável (1.0.3, mapeado com o app oficial em 2026-12-19: grava F+12 e F+13 juntos, 1200 = ligado). O bit 15 é o PRE do fone.
        _add(F + 12, "solo_a", 0, 1200, f"Solo do AUX {k} (1200 = ligado)")
        _add(F + 13, "solo_b", 0, 1200, f"Solo do AUX {k} (1200 = ligado)")
        _add(F + 0xE, "geq_on", 0, 1, f"GEQ do AUX {k} ligado")
        # Escrita do EQ do AUX CONFIRMADA na mesa real em 2026-12-14 (AUX 8: escrever, ler de volta e restaurar; ver docs/mapeamento_eq_aux.md).
        # A mesa não limita as faixas; os limites abaixo são do painel. O sentido do bypass (F+0xF) ainda não foi conferido na tela.
        _add(F + 0xF, "eq_bypass", 0, 1, f"Bypass do EQ do AUX {k} (sentido a confirmar; no MAIN 0 = bypass ligado)")
        _add(F + 0x12, "hp_freq", 0, 65535, f"Corta-graves (HP) do AUX {k} ({HP_CANAL_FREQ_MIN}..{HP_CANAL_FREQ_MAX} Hz; 32964 = desligado)")
        _add(F + 0x14, "lp_freq", 0, 65535, f"Corta-agudos (LP) do AUX {k} ({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz; 20600 = desligado)")
        # Tipo/inclinação do HP e do LP do AUX (ID da frequência - 1; mapeado em 2026-12-14, docs/mapeamento_tipo_inclinacao_hplp.md).
        _add(F + 0x11, "hp_modo", 8, 24, f"Tipo e inclinação do HP do AUX {k} (2*tipo + 8 para 12 dB ou + 20 para 24 dB)")
        _add(F + 0x13, "lp_modo", 9, 25, f"Tipo e inclinação do LP do AUX {k} (2*tipo + 9 para 12 dB ou + 21 para 24 dB)")
        for b in range(NUM_BANDAS_EQ_MASTER):
            _add(F + 0x16 + 4 * b, f"peq_freq_{b + 1}", 0, 65535, f"PEQ do AUX {k}, banda {b + 1}: frequência ({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz; bit 15 preservado)")
            IDS_EQ_CANAL_FREQ.add(F + 0x16 + 4 * b)
            _add(F + 0x17 + 4 * b, f"peq_ganho_{b + 1}", EQ_CANAL_GANHO_MIN, EQ_CANAL_GANHO_MAX, f"PEQ do AUX {k}, banda {b + 1}: ganho (380..620)")
            _add(F + 0x18 + 4 * b, f"peq_q_{b + 1}", EQ_CANAL_Q_MIN, EQ_CANAL_Q_MAX, f"PEQ do AUX {k}, banda {b + 1}: Q (10..1000)")
        for b in range(NUM_BANDAS_GEQ):
            _add(F + 0x33 + 4 * b, "geq_ganho", GEQ_GANHO_MIN, GEQ_GANHO_MAX, f"GEQ do AUX {k}, banda {b + 1} (380..620)")

    # DIGI (canais 25 e 26 = L e R, mesmo layout dos canais: mute = base, pan = +1, fader = +2) e retornos FX1/FX2.
    # CONFIRMADO no app (2026-11-13): DIGI mute 0x061A/0x0658, fader 0x061C (valor 1183 = -1,7 dB);
    # FX1: fader 0x0B53, mute 0x0B54, envio AUX1 0x0B55, solo 0x0B5F/0x0B60; FX2 = FX1 + 0x2D (fader 0x0B80, mute 0x0B81, AUX1 0x0B82).
    for i, lado in enumerate(("L", "R")):
        off = 0x3E * i
        mapa[0x061A + off] = ParametroInfo(id=0x061A + off, canal="digi", tipo="mute", min_val=0, max_val=1,
                                           nome=f"DIGI_{lado}_MUTE", descricao=f"Mute do DIGI {lado} (0 = mutado)")
        mapa[0x061C + off] = ParametroInfo(id=0x061C + off, canal="digi", tipo="fader", min_val=0, max_val=1300,
                                           nome=f"DIGI_{lado}_FADER", descricao=f"Fader do DIGI {lado}")
        # CONFIRMADO no app original (2026-11-14, teste automatico: IDs L e R mudam juntos): pan, atraso e fase do DIGI.
        mapa[0x061B + off] = ParametroInfo(id=0x061B + off, canal="digi", tipo="pan", min_val=0, max_val=200,
                                           nome=f"DIGI_{lado}_PAN", descricao=f"Pan do DIGI {lado} (100 = centro)")
        mapa[0x062C + off] = ParametroInfo(id=0x062C + off, canal="digi", tipo="atraso", min_val=0, max_val=100,
                                           nome=f"DIGI_{lado}_ATRASO", descricao=f"Atraso do DIGI {lado} (0,1 ms por unidade)")
        mapa[0x0619 + off] = ParametroInfo(id=0x0619 + off, canal="digi", tipo="fase", min_val=0, max_val=1,
                                           nome=f"DIGI_{lado}_FASE", descricao=f"Fase do DIGI {lado} (1 = normal, 0 = invertida)")
        # Envios do DIGI para AUX1..8 (0x061D..0x0624) e para o MAIN (0x0625), lidos no app em 2026-11-13 (layout igual ao dos canais).
        # Escrita ainda NÃO testada na mesa: teste primeiro com os amplificadores desligados (PROTOCOLO.md).
        for a in range(8):
            mapa[0x061D + a + off] = ParametroInfo(id=0x061D + a + off, canal="digi", tipo=f"envio_aux{a + 1}", min_val=0, max_val=1200,
                                                   nome=f"DIGI_{lado}_AUX{a + 1}", descricao=f"Envio do DIGI {lado} para o AUX {a + 1} (bit 15 = PRE)")
        mapa[0x0625 + off] = ParametroInfo(id=0x0625 + off, canal="digi", tipo="envio_main", min_val=0, max_val=1200,
                                           nome=f"DIGI_{lado}_MAIN", descricao=f"Envio do DIGI {lado} para o MAIN (bit 15 = PRE)")
    for n in (1, 2):
        F = 0x0B53 + 0x2D * (n - 1)
        cn = f"fx{n}"
        mapa[F] = ParametroInfo(id=F, canal=cn, tipo="fader", min_val=0, max_val=1300,
                                nome=f"FX{n}_FADER", descricao=f"Fader do retorno FX{n}")
        mapa[F + 1] = ParametroInfo(id=F + 1, canal=cn, tipo="mute", min_val=0, max_val=1,
                                    nome=f"FX{n}_MUTE", descricao=f"Mute do retorno FX{n} (0 = mutado)")
        for a in range(8):
            mapa[F + 2 + a] = ParametroInfo(id=F + 2 + a, canal=cn, tipo=f"envio_aux{a + 1}", min_val=0, max_val=1200,
                                            nome=f"FX{n}_AUX{a + 1}", descricao=f"Envio do FX{n} para o AUX {a + 1} (bit 15 = PRE)")
        for d in (12, 13):
            # Gravável no 1.0.3 (o app oficial grava os dois IDs juntos; o bit 15 é a fonte do fone, 1 = PRE).
            mapa[F + d] = ParametroInfo(id=F + d, canal=cn, tipo="solo_a" if d == 12 else "solo_b", min_val=0, max_val=1200,
                                        nome=f"FX{n}_SOLO_{d}", descricao=f"Solo do FX{n} (1200 = ligado)")
        # Efeito e PEQ do retorno (mapeado em 2026-12-14, ver docs/mapeamento_efeitos_fx.md; FX2 = FX1 + 0x2D).
        # O TIPO do efeito (0x0B7B / 0x0BA8) NÃO é liberado: escrever só nele não atualiza o espelho nem a tabela de valores guardados.
        def _fx(pid, tipo, mn, mx, desc, ro=False, cn=cn, n=n):
            mapa[pid] = ParametroInfo(id=pid, canal=cn, tipo=tipo, min_val=mn, max_val=mx,
                                      nome=f"FX{n}_{tipo.upper()}", descricao=desc, somente_leitura=ro)
        P0 = 0x0B7C + 0x2D * (n - 1)
        _fx(P0 - 1, "fx_tipo", 0, 65535, f"Tipo do efeito do FX{n} (1..16 no FX1, 17..32 no FX2)", True)
        _fx(P0, "fx_p1", 0, 135, f"Parâmetro 1 do efeito do FX{n} (tempo, predelay ou frequência; depende do tipo)")
        _fx(P0 + 1, "fx_p2", 0, 100, f"Parâmetro 2 do efeito do FX{n} (repetição, duração ou profundidade; depende do tipo)")
        Q = 0x0B61 + 0x2D * (n - 1)
        _fx(Q, "peqfx_bypass", 0, 1, f"PEQ do retorno FX{n} (1 = EQ ativo)")
        _fx(Q + 3, "peqfx_hp", 0, 65535, f"Corta-graves do retorno FX{n} (20..400 Hz; 32964 = desligado)")
        _fx(Q + 2, "hp_modo", 8, 24, f"Tipo e inclinação do HP do retorno FX{n} (2*tipo + 8 para 12 dB ou + 20 para 24 dB)")
        _fx(Q + 4, "lp_modo", 9, 25, f"Tipo e inclinação do LP do retorno FX{n} (2*tipo + 9 para 12 dB ou + 21 para 24 dB)")
        _fx(Q + 5, "peqfx_lp", 0, 65535, f"Corta-agudos do retorno FX{n} (20..20000 Hz; 20600 = desligado)")
        for b in range(4):
            _fx(Q + 7 + 4 * b, f"peqfx_freq_{b + 1}", 0, 65535, f"PEQ do retorno FX{n}, banda {b + 1}: frequência (bit 15 preservado)")
            IDS_EQ_CANAL_FREQ.add(Q + 7 + 4 * b)
            _fx(Q + 8 + 4 * b, f"peqfx_ganho_{b + 1}", EQ_CANAL_GANHO_MIN, EQ_CANAL_GANHO_MAX, f"PEQ do retorno FX{n}, banda {b + 1}: ganho (380..620)")
            _fx(Q + 9 + 4 * b, f"peqfx_q_{b + 1}", EQ_CANAL_Q_MIN, EQ_CANAL_Q_MAX, f"PEQ do retorno FX{n}, banda {b + 1}: Q")

    # Roteamento SYSTEM > INPUT e SYSTEM > OUTPUT (CONFIRMADO no app original em 2026-12-15, ver PROTOCOLO.md).
    # INPUT: indexado pelo canal LÓGICO (CH1..24), valor = canal FÍSICO (0 = nenhum).
    # OUTPUT: indexado pela saída FÍSICA (AUX1..8), valor = canal LÓGICO (0 = nenhum). A indexação é inversa entre as duas.
    # Muda o caminho do sinal: nunca entra em cena, foto de configuração nem macro (tipo "roteamento").
    for c in range(1, NUM_ROTEAMENTO_ENTRADAS + 1):
        pid = BASE_ROTEAMENTO_ENTRADA + (c - 1)
        mapa[pid] = ParametroInfo(
            id=pid, canal="rot_entrada", tipo="roteamento", min_val=0, max_val=NUM_ROTEAMENTO_ENTRADAS,
            nome=f"ROT_ENTRADA_LOGICO_{c}", descricao=f"Roteamento INPUT: canal físico que alimenta o canal lógico CH{c} (0 = nenhum)",
            somente_leitura=False,
        )
    for a in range(1, NUM_ROTEAMENTO_SAIDAS + 1):
        pid = BASE_ROTEAMENTO_SAIDA + (a - 1)
        mapa[pid] = ParametroInfo(
            id=pid, canal="rot_saida", tipo="roteamento", min_val=0, max_val=NUM_ROTEAMENTO_SAIDAS,
            nome=f"ROT_SAIDA_FISICA_{a}", descricao=f"Roteamento OUTPUT: canal lógico (AUX) que sai pela saída física {a} (0 = nenhum)",
            somente_leitura=False,
        )

    # Gerador de sinal SIGNAL (mapeado e testado na mesa em 2026-12-19, ver docs/mapeamento_restante.md seção 8.1).
    # Faz SOM nas saídas escolhidas: nunca entra em cena, foto de configuração nem macro (tipo "gerador").
    # O volume é limitado a -20 dB (1000) por segurança: o app oficial deixa subir mais, mas ninguém precisa disso num teste.
    for pid, nome, mn, mx, desc in (
        (ID_GERADOR_LIGA, "GERADOR_LIGA", 0, 1, "Liga/desliga o gerador de sinal (0 = desligado)"),
        (ID_GERADOR_MODO, "GERADOR_MODO", 0, 3, "Modo do gerador: 0 nenhum, 1 branco, 2 rosa, 3 senoide"),
        (ID_GERADOR_FREQ, "GERADOR_FREQ", GERADOR_FREQ_MIN, GERADOR_FREQ_MAX, "Frequência da senoide em Hz"),
        (ID_GERADOR_VOLUME, "GERADOR_VOLUME", 0, GERADOR_VOLUME_MAX, "Volume do gerador (800 = -40 dB; limitado a -20 dB)"),
    ):
        mapa[pid] = ParametroInfo(id=pid, canal="gerador", tipo="gerador", min_val=mn, max_val=mx, nome=nome, descricao=desc)
    for i in range(10):
        pid = ID_GERADOR_DESTINO + i
        nome_dest = f"AUX{i + 1}" if i < 8 else ("LEFT" if i == 8 else "RIGHT")
        mapa[pid] = ParametroInfo(id=pid, canal="gerador", tipo="gerador", min_val=0, max_val=1200,
                                  nome=f"GERADOR_DESTINO_{nome_dest}", descricao=f"Destino do gerador: {nome_dest} (1200 = selecionado, 0 = não)")
    # USB, SYSTEM > RECORD: muda o que a USB grava para o PC e para onde vai o que volta dele. Mesmo tratamento do roteamento.
    for n in range(1, NUM_REC + 1):
        pid = BASE_REC_IN + (n - 1)
        mapa[pid] = ParametroInfo(
            id=pid, canal="rec_in", tipo="roteamento", min_val=1, max_val=FONTE_REC_MAX,
            nome=f"REC_IN_{n}", descricao=f"USB REC IN: fonte gravada na trilha REC{n} (1..24 = canal, 25 = L, 26 = R)",
            somente_leitura=False,
        )
    for n in range(1, NUM_REC + 1):
        pid = BASE_REC_OUT + (n - 1)
        mapa[pid] = ParametroInfo(
            id=pid, canal="rec_out", tipo="roteamento", min_val=1, max_val=NUM_ROTEAMENTO_ENTRADAS,
            nome=f"REC_OUT_{n}", descricao=f"USB REC OUT: canal que recebe a reprodução REC{n} vinda do PC (1..24)",
            somente_leitura=False,
        )

    return mapa


# Lista permitida de parâmetros (Regra de segurança Seção 4)
PARAMETROS_PERMITIDOS: Dict[int, ParametroInfo] = _gerar_mapa_parametros()


def eh_id_permitido(param_id: int) -> bool:
    """Retorna True se o ID estiver na lista de parâmetros permitidos."""
    return param_id in PARAMETROS_PERMITIDOS


def validar_parametro(param_id: int, valor: int) -> None:
    """Valida um ID e valor conforme a lista permitida e faixas seguras.

    Lança ValueError se o ID for desconhecido, somente leitura ou o valor estiver fora da faixa.
    """
    if param_id not in PARAMETROS_PERMITIDOS:
        raise ValueError(
            f"ID 0x{param_id:04x} ({param_id}) não está na lista permitida de parâmetros. "
            "Operação rejeitada por segurança."
        )

    pinfo = PARAMETROS_PERMITIDOS[param_id]
    if pinfo.somente_leitura:
        raise ValueError(
            f"Parâmetro {pinfo.nome} (ID 0x{param_id:04x}) é somente leitura e não aceita escrita."
        )

    if param_id in IDS_EQ_CANAL_FREQ:
        hz = valor & 0x7FFF
        if not (EQ_CANAL_FREQ_MIN <= hz <= EQ_CANAL_FREQ_MAX):
            raise ValueError(
                f"Frequência {hz} Hz fora da faixa permitida para {pinfo.nome} "
                f"({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz)."
            )
        return

    if pinfo.tipo == "modo_saida":
        if valor & 0xC000:
            raise ValueError(f"Modo do AUX inválido em {pinfo.nome} (bits 14 e 15 devem ficar em 0).")
        return

    if pinfo.tipo == "geq_insert_par":
        for byte in (valor & 0xFF, valor >> 8):
            if not _geq_insert_byte_valido(byte):
                raise ValueError(f"Ganho do GEQ do insert fora de ±12 dB em {pinfo.nome} (byte {byte}).")
        return

    if pinfo.tipo in ("eq_tipo_1", "eq_tipo_5") and isinstance(pinfo.canal, int):
        banda = int(pinfo.tipo[-1])
        if valor not in (EQ_TIPO_SINO, EQ_TIPOS_ESCOLHIVEIS[banda]):
            raise ValueError(f"Tipo {valor} inválido para a banda {banda} do EQ ({EQ_TIPO_SINO} = sino, {EQ_TIPOS_ESCOLHIVEIS[banda]} = prateleira).")
        return

    if pinfo.tipo in ("hp_freq", "peqfx_hp", "eq_hp"):
        hz = eq_freq_para_hz(valor)
        if valor != HP_DESLIGADO and not (HP_CANAL_FREQ_MIN <= hz <= HP_CANAL_FREQ_MAX):
            raise ValueError(
                f"Frequência {hz} Hz fora da faixa permitida para {pinfo.nome} "
                f"({HP_CANAL_FREQ_MIN}..{HP_CANAL_FREQ_MAX} Hz, ou {HP_DESLIGADO} para desligar)."
            )
        return

    if pinfo.tipo in ("lp_freq", "peqfx_lp", "eq_lp"):
        hz = eq_freq_para_hz(valor)
        if valor != LP_DESLIGADO and not (EQ_CANAL_FREQ_MIN <= hz <= EQ_CANAL_FREQ_MAX):
            raise ValueError(
                f"Frequência {hz} Hz fora da faixa permitida para {pinfo.nome} "
                f"({EQ_CANAL_FREQ_MIN}..{EQ_CANAL_FREQ_MAX} Hz, ou {LP_DESLIGADO} para desligar)."
            )
        return

    if pinfo.tipo in ("hp_modo", "lp_modo"):
        validos = HP_MODOS_VALIDOS if pinfo.tipo == "hp_modo" else LP_MODOS_VALIDOS
        if valor not in validos:
            raise ValueError(
                f"Valor {valor} inválido para {pinfo.nome}. Valores aceitos: {', '.join(map(str, validos))}."
            )
        return

    if pinfo.tipo == "solo":
        if valor not in (0, 1200):
            raise ValueError(
                f"Valor {valor} inválido para {pinfo.nome}. "
                "Solo aceita apenas 0 (desligado) ou 1200 (ligado)."
            )
    elif pinfo.tipo == "comp_ratio":
        # Ratio aceita 100..5999 (razão numérica) e 6000 (Infinity). Rejeita < 100 e > 6000.
        if not ((COMP_RATIO_MIN <= valor <= COMP_RATIO_MAX_NUMERICO) or valor == COMP_RATIO_INFINITY_1_0_2):
            raise ValueError(
                f"Valor {valor} fora da faixa permitida para {pinfo.nome}. "
                f"Ratio aceita {COMP_RATIO_MIN}..{COMP_RATIO_MAX_NUMERICO} ou {COMP_RATIO_INFINITY_1_0_2} (Infinity da 1.0.2); no 1.0.3 o Infinity é {COMP_RATIO_INFINITY}."
            )
    elif pinfo.tipo == "comp_threshold":
        # Threshold: 0,0 dB = 0x0000 (0); negativo = 0x8000 | magnitude em 0,1 dB (-0,1 a -80,0 dB -> 0x8001..0x8320).
        if valor != 0:
            if not ((valor & 0x8000) and (1 <= (valor & 0x7FFF) <= round(-COMP_THRESHOLD_MIN_DB * 10))):
                raise ValueError(
                    f"Valor 0x{valor:04x} inválido para {pinfo.nome}. "
                    "Threshold aceita 0 (0,0 dB) ou 0x8001..0x8320 (-0,1 a -80,0 dB)."
                )
    elif not (pinfo.min_val <= valor <= pinfo.max_val):
        raise ValueError(
            f"Valor {valor} fora da faixa permitida para {pinfo.nome} "
            f"(mínimo {pinfo.min_val}, máximo {pinfo.max_val})."
        )


def obter_parametro(param_id: int) -> Optional[ParametroInfo]:
    """Retorna as informações do parâmetro ou None se não existir."""
    return PARAMETROS_PERMITIDOS.get(param_id)


def obter_id(canal: int | str, tipo: str) -> int:
    """Busca o ID de um parâmetro dado o canal e tipo.

    Exemplos:
      obter_id(24, "fader") -> 0x05de
      obter_id(1, "mute") -> 0x004a
      obter_id(1, "48v") -> 0x0041
      obter_id(1, "aux2") -> 0x004e
      obter_id(1, "main_l") -> 0x0055
      obter_id(1, "fx1") -> 0x0059
      obter_id("master", "fader_l") -> 0x09f4
      obter_id("master", "eq_ganho_1_l") -> 0x0A0B
    """
    tipo_norm = tipo.lower().replace("-", "_")
    if isinstance(canal, int):
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido. Deve ser entre 1 e {TOTAL_CANAIS}.")
        offset = PASSO_CANAL * (canal - 1)
        if tipo_norm in ("48v", "phantom"):
            return BASE_48V + offset
        elif tipo_norm == "gate":
            return BASE_GATE + offset
        elif tipo_norm in ("gate_threshold", "gate_thresh"):
            return BASE_GATE_THRESHOLD + offset
        elif tipo_norm == "gate_attack":
            return BASE_GATE_ATTACK + offset
        elif tipo_norm == "gate_decay":
            return BASE_GATE_DECAY + offset
        elif tipo_norm == "gate_hold":
            return BASE_GATE_HOLD + offset
        elif tipo_norm in ("fase", "phase"):
            return BASE_FASE + offset
        elif tipo_norm in ("compressor", "comp"):
            return BASE_COMPRESSOR + offset
        elif tipo_norm in ("comp_ratio", "compressor_ratio"):
            return BASE_COMP_RATIO + offset
        elif tipo_norm in ("comp_attack", "compressor_attack"):
            return BASE_COMP_ATTACK + offset
        elif tipo_norm in ("comp_release", "compressor_release"):
            return BASE_COMP_RELEASE + offset
        elif tipo_norm in ("comp_threshold", "comp_thresh", "compressor_threshold"):
            return BASE_COMP_THRESHOLD + offset
        elif tipo_norm in ("comp_ganho", "comp_gain", "compressor_ganho", "compressor_gain"):
            return BASE_COMP_GANHO + offset
        elif tipo_norm == "comp_detector":
            return BASE_COMP_DETECTOR + offset
        elif tipo_norm == "gate_sidechain":
            return BASE_GATE_SIDECHAIN + offset
        elif tipo_norm == "comp_sidechain":
            return BASE_COMP_SIDECHAIN + offset
        elif tipo_norm == "ganho":
            return BASE_GANHO + offset
        elif tipo_norm == "mute":
            return BASE_MUTE + offset
        elif tipo_norm == "pan":
            return BASE_PAN + offset
        elif tipo_norm == "fader":
            return BASE_FADER + offset
        elif tipo_norm.startswith("aux") and tipo_norm[3:].isdigit():
            k = int(tipo_norm[3:])
            if 1 <= k <= 8:
                return BASE_AUX_INICIO + (k - 1) + offset
            raise ValueError(f"Auxiliar {k} inválido. Deve ser entre 1 e 8.")
        elif tipo_norm in ("main_l", "mainl"):
            return BASE_MAIN_L + offset
        elif tipo_norm in ("main_r", "mainr"):
            return BASE_MAIN_R + offset
        elif tipo_norm in ("solo", "solo1", "solo_1"):
            return BASE_SOLO_1 + offset
        elif tipo_norm in ("solo2", "solo_2"):
            return BASE_SOLO_2 + offset
        elif tipo_norm in ("fx1", "fx_1"):
            return BASE_FX1 + offset
        elif tipo_norm in ("fx2", "fx_2"):
            return BASE_FX2 + offset
        elif tipo_norm in ("atraso", "delay"):
            return BASE_ATRASO + offset
        elif tipo_norm in ("eq_bypass", "bypass_eq"):
            return BASE_CANAL_EQ_BYPASS + offset
        elif tipo_norm in ("hp", "hp_freq", "eq_hp"):
            return BASE_CANAL_HP_FREQ + offset
        elif tipo_norm in ("lp", "lp_freq", "eq_lp"):
            return BASE_CANAL_LP_FREQ + offset
        elif tipo_norm == "hp_modo":
            return BASE_CANAL_HP_FREQ - 1 + offset
        elif tipo_norm == "lp_modo":
            return BASE_CANAL_LP_FREQ - 1 + offset
        elif tipo_norm.startswith("eq_") or tipo_norm.startswith("eq"):
            # Ex: eq_tipo_1, eq_freq_2, eq_ganho_3, eq_q_4, ou eq_1_ganho
            partes = tipo_norm.split("_")
            if len(partes) >= 3 and partes[2].isdigit():
                campo = partes[1]
                b = int(partes[2])
                if not (1 <= b <= NUM_BANDAS_EQ_CANAL):
                    raise ValueError(f"Banda {b} do EQ do canal inválida (1..{NUM_BANDAS_EQ_CANAL}).")
                off_campo = {"tipo": 0, "freq": 1, "ganho": 2, "q": 3}.get(campo)
                if off_campo is not None:
                    return BASE_CANAL_EQ_BANDA + 4 * (b - 1) + off_campo + offset
            elif len(partes) >= 3 and partes[1].isdigit():
                b = int(partes[1])
                campo = partes[2]
                if not (1 <= b <= NUM_BANDAS_EQ_CANAL):
                    raise ValueError(f"Banda {b} do EQ do canal inválida (1..{NUM_BANDAS_EQ_CANAL}).")
                off_campo = {"tipo": 0, "freq": 1, "ganho": 2, "q": 3}.get(campo)
                if off_campo is not None:
                    return BASE_CANAL_EQ_BANDA + 4 * (b - 1) + off_campo + offset
            raise ValueError(f"Parâmetro de EQ do canal '{tipo}' inválido.")
        else:
            raise ValueError(f"Tipo de controle '{tipo}' desconhecido para canal de entrada.")

    canal_str = str(canal).lower()
    if canal_str.startswith("dca"):
        if len(canal_str) > 3 and canal_str[3:].isdigit():
            k = int(canal_str[3:])
            return obter_id_dca(k, tipo)
        elif "_" in tipo_norm and tipo_norm.rsplit("_", 1)[-1].isdigit():
            partes = tipo_norm.rsplit("_", 1)
            return obter_id_dca(int(partes[1]), partes[0])

    if canal_str.startswith("mg") or canal_str.startswith("mute_group"):
        if canal_str.startswith("mg") and len(canal_str) > 2 and canal_str[2:].isdigit():
            k = int(canal_str[2:])
            return obter_id_mute_group(k, tipo)
        elif "_" in tipo_norm and tipo_norm.rsplit("_", 1)[-1].isdigit():
            partes = tipo_norm.rsplit("_", 1)
            return obter_id_mute_group(int(partes[1]), partes[0])

    if canal_str in ("master", "master_l", "master_r"):
        if tipo_norm in ("fader", "fader_l"):
            return ID_MASTER_FADER_L
        elif tipo_norm == "fader_r":
            return ID_MASTER_FADER_R
        elif tipo_norm in ("mute", "mute_l"):
            return ID_MASTER_MUTE_L
        elif tipo_norm == "mute_r":
            return ID_MASTER_MUTE_R
        elif tipo_norm in ("solo", "solo_1", "solo_l"):
            return IDS_MASTER_SOLO[0]
        elif tipo_norm in ("solo_2", "solo_r"):
            return IDS_MASTER_SOLO[2]

        # Delay
        if tipo_norm in ("delay", "eq_delay", "delay_l", "eq_delay_l"):
            return ID_MASTER_EQ_L_DELAY
        elif tipo_norm in ("delay_r", "eq_delay_r"):
            return ID_MASTER_EQ_R_DELAY

        # Bypass
        if tipo_norm in ("bypass", "eq_bypass", "bypass_l", "eq_bypass_l"):
            return ID_MASTER_EQ_L_BYPASS
        elif tipo_norm in ("bypass_r", "eq_bypass_r"):
            return ID_MASTER_EQ_R_BYPASS

        # HP / LP
        if tipo_norm in ("hp_modo", "eq_hp_modo", "hp_modo_l", "eq_hp_modo_l"):
            return ID_MASTER_EQ_L_HP - 1
        elif tipo_norm in ("hp_modo_r", "eq_hp_modo_r"):
            return ID_MASTER_EQ_R_HP - 1
        if tipo_norm in ("lp_modo", "eq_lp_modo", "lp_modo_l", "eq_lp_modo_l"):
            return ID_MASTER_EQ_L_LP - 1
        elif tipo_norm in ("lp_modo_r", "eq_lp_modo_r"):
            return ID_MASTER_EQ_R_LP - 1
        if tipo_norm in ("hp", "eq_hp", "hp_l", "eq_hp_l"):
            return ID_MASTER_EQ_L_HP
        elif tipo_norm in ("hp_r", "eq_hp_r"):
            return ID_MASTER_EQ_R_HP
        if tipo_norm in ("lp", "eq_lp", "lp_l", "eq_lp_l"):
            return ID_MASTER_EQ_L_LP
        elif tipo_norm in ("lp_r", "eq_lp_r"):
            return ID_MASTER_EQ_R_LP

        # Bandas 1..7: eq_ganho_1, eq_ganho_1_l, eq_ganho_1_r, eq_freq_1, etc.
        for prefix, off_campo in (("eq_tipo_", 0), ("eq_freq_", 1), ("eq_ganho_", 2), ("eq_q_", 3)):
            if tipo_norm.startswith(prefix):
                resto = tipo_norm[len(prefix):]
                partes = resto.split("_")
                if partes[0].isdigit():
                    b = int(partes[0])
                    if 1 <= b <= NUM_BANDAS_EQ_MASTER:
                        lado = partes[1] if len(partes) > 1 else ("r" if canal_str == "master_r" else "l")
                        base = BASE_MASTER_EQ_R_BANDA if lado == "r" else BASE_MASTER_EQ_L_BANDA
                        return base + 4 * (b - 1) + off_campo

    raise ValueError(f"Combinação canal='{canal}', tipo='{tipo}' não encontrada.")


def obter_id_eq_master(tipo: str, banda: int = 1, lado: str = "l") -> int:
    """Busca o ID de um parâmetro do equalizador master L ou R.

    Exemplos:
      obter_id_eq_master("ganho", 1, "l") -> 0x0A0B
      obter_id_eq_master("bypass", lado="l") -> 0x0A03
    """
    tipo_l = tipo.lower()
    lado_l = lado.lower()
    if tipo_l in ("bypass", "delay", "hp", "lp", "hp_modo", "lp_modo"):
        return obter_id("master", f"eq_{tipo_l}_{lado_l}")
    return obter_id("master", f"eq_{tipo_l}_{banda}_{lado_l}")


def obter_id_eq_canal(canal: int, tipo: str, banda: int = 1) -> int:
    """Busca o ID de um parâmetro do equalizador do canal 1..24.

    Exemplos:
      obter_id_eq_canal(1, "freq", 2) -> 0x006F
      obter_id_eq_canal(1, "ganho", 3) -> 0x0074
      obter_id_eq_canal(1, "hp") -> 0x0067
    """
    tipo_l = tipo.lower()
    if tipo_l in ("hp", "hp_freq", "corta_graves"):
        return obter_id(canal, "hp_freq")
    return obter_id(canal, f"eq_{tipo_l}_{banda}")


def obter_id_dca(dca_num: int, tipo: str) -> int:
    """Retorna o ID do parâmetro do DCA k (1..4).

    Tipos suportados: 'liga', 'fader', 'mask_low' (canais 1..16), 'mask_high' (canais 17..24).
    """
    if not (1 <= dca_num <= NUM_DCAS):
        raise ValueError(f"DCA {dca_num} inválido (1..{NUM_DCAS}).")
    base_k = BASE_DCA + PASSO_DCA * (dca_num - 1)
    tipo_l = tipo.lower().replace("-", "_")
    if tipo_l in ("liga", "ligado", "on", "power", "on_off", "dca_liga"):
        return BASE_DCA_LIGA + PASSO_DCA * (dca_num - 1)
    elif tipo_l in ("fader", "volume"):
        return base_k + OFFSET_DCA_FADER
    elif tipo_l in ("mask_low", "mask_1_16", "mask_low_1_16", "ch1_16"):
        return base_k + OFFSET_DCA_MASK_LOW
    elif tipo_l in ("mask_high", "mask_17_24", "mask_high_17_24", "ch17_24"):
        return base_k + OFFSET_DCA_MASK_HIGH
    raise ValueError(f"Tipo de parâmetro DCA '{tipo}' desconhecido.")


def obter_id_mute_group(grupo_num: int, tipo: str) -> int:
    """Retorna o ID do parâmetro do Grupo de Mute k (1..4).

    Tipos suportados: 'ativar', 'mask_low' (canais 1..16), 'mask_high' (canais 17..24).
    """
    if not (1 <= grupo_num <= NUM_MUTE_GROUPS):
        raise ValueError(f"Grupo de Mute {grupo_num} inválido (1..{NUM_MUTE_GROUPS}).")
    base_k = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (grupo_num - 1)
    tipo_l = tipo.lower().replace("-", "_")
    if tipo_l in ("ativar", "ativo", "on", "mute", "mute_group_ativar"):
        return BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (grupo_num - 1)
    elif tipo_l in ("mask_low", "mask_1_16", "mask_low_1_16", "ch1_16"):
        return base_k + OFFSET_MUTE_GROUP_MASK_LOW
    elif tipo_l in ("mask_high", "mask_17_24", "mask_high_17_24", "ch17_24"):
        return base_k + OFFSET_MUTE_GROUP_MASK_HIGH
    elif tipo_l in ("mask_aux", "mask_aux5_8", "aux5_8"):
        return base_k + OFFSET_MUTE_GROUP_MASK_AUX
    raise ValueError(f"Tipo de parâmetro Grupo de Mute '{tipo}' desconhecido.")


def obter_todos_ids() -> List[int]:
    """Retorna a lista ordenada de todos os IDs de parâmetros permitidos."""
    return sorted(PARAMETROS_PERMITIDOS.keys())


# CALIBRAÇÃO DO FADER, CONFIRMADA NA MESA REAL (2026-11-12, 17 pontos, ver PROTOCOLO.md):
# dB = (valor - 1200) / 10, de -70 dB (valor 500) a +10 dB (valor 1300). Valor 0 = -infinito.
VALOR_FADER_0DB = 1200
FADER_MIN_DB = -70.0
FADER_MAX_DB = 10.0


def fader_para_db(valor: int) -> Optional[float]:
    """Converte o valor do fader em dB. Devolve None para -infinito (valor 0)."""
    if valor <= 0:
        return None
    return round((min(valor, 1300) - VALOR_FADER_0DB) / 10.0, 1)


def db_para_fader(db: Optional[float]) -> int:
    """Converte dB em valor do fader (0 = -infinito, 500 = -70 dB, 1200 = 0 dB, 1300 = +10 dB)."""
    if db is None or db == float("-inf"):
        return 0
    db = max(FADER_MIN_DB, min(FADER_MAX_DB, float(db)))
    return int(round(db * 10.0 + VALOR_FADER_0DB))


def fader_para_porcentagem(valor: int) -> float:
    """Converte valor de fader (0..1300) para porcentagem (0.0..100.0)."""
    v = max(0, min(1300, valor))
    return round((v / 1300.0) * 100.0, 1)


def porcentagem_para_fader(pct: float) -> int:
    """Converte porcentagem (0.0..100.0) para valor de fader (0..1300)."""
    p = max(0.0, min(100.0, float(pct)))
    return int(round((p / 100.0) * 1300))


def envio_para_porcentagem(valor: int) -> float:
    """Converte o valor de envio AUX/MAIN/FX (0..1200) para porcentagem (0.0..100.0)."""
    v = max(0, min(1200, valor))
    return round((v / 1200.0) * 100.0, 1)


def atraso_para_ms(valor: int) -> float:
    """Converte o valor de atraso do canal (unidade 0,1 ms) em milissegundos.

    Exemplo: 100 -> 10.0 ms.
    """
    v = max(0, min(ATRASO_CANAL_MAX, int(valor or 0)))
    return round(v / 10.0, 1)


def ms_para_atraso(ms: float) -> int:
    """Converte milissegundos em valor de protocolo (0..1000).

    Exemplo: 10.0 ms -> 100.
    """
    ms_val = max(0.0, min(ATRASO_CANAL_MAX / 10.0, float(ms or 0.0)))
    return int(round(ms_val * 10.0))


def porcentagem_para_envio(pct: float) -> int:
    """Converte porcentagem (0.0..100.0) para valor de envio (0..1200)."""
    p = max(0.0, min(100.0, float(pct)))
    return int(round((p / 100.0) * 1200))


def eq_ganho_para_db(valor: int) -> float:
    """Converte o valor de ganho da banda de EQ (380..620) em dB (-12.0 a +12.0 dB).
    
    500 = 0.0 dB, resolução de 0.1 dB por unidade.
    """
    return round((valor - EQ_GANHO_ZERO) / 10.0, 1)


def db_para_eq_ganho(db: float) -> int:
    """Converte ganho em dB (-12.0 a +12.0) para valor da mesa (380..620)."""
    val = int(round(float(db) * 10.0 + EQ_GANHO_ZERO))
    return max(EQ_GANHO_MIN, min(EQ_GANHO_MAX, val))


def eq_freq_para_hz(valor: int):
    """Frequência em Hz de uma banda do EQ.

    Abaixo de 100 Hz a mesa guarda com o bit 15 ligado e em décimos de hertz (33568 = 80,0 Hz, conferido no app original
    em 2026-12-14); de 100 Hz para cima, em Hz inteiros. Devolve int quando a frequência é inteira, senão float.
    """
    if valor & 0x8000:
        hz = (valor & 0x7FFF) / 10
        return int(hz) if hz == int(hz) else hz
    return valor


def eq_hz_para_freq(hz: float) -> int:
    """Valor a escrever na mesa para uma frequência de banda do EQ (inverso de `eq_freq_para_hz`)."""
    h = max(EQ_CANAL_FREQ_MIN, min(EQ_CANAL_FREQ_MAX, hz))
    return 0x8000 | round(h * 10) if h < 100 else round(h)


def eq_q_para_fator(valor: int) -> float:
    """Converte o valor de largura de banda Q para número real (valor / 100.0)."""
    return round(valor / 100.0, 2)


# ---------------------------------------------------------------------------
# Montagem de quadros
# ---------------------------------------------------------------------------

def quadro_set(pid: int, valor: int, validar: bool = True) -> bytes:
    """Monta um quadro de escrita (comando tipo 0x03).

    Formato: 80 07 03 ID(2) VALOR(2) CRC(2) (9 bytes no total).
    Se validar=True, garante que o ID está na lista permitida e o valor na faixa segura.
    """
    if validar:
        validar_parametro(pid, valor)

    # LEN = 7 (9 bytes total - 2)
    corpo = bytes([CABECALHO, 0x07, TIPO_ESCRITA]) + pid.to_bytes(2, "big") + valor.to_bytes(2, "big")
    crc = calcular_crc(corpo)
    return corpo + crc.to_bytes(2, "big")


def quadro_leitura(ids: List[int]) -> bytes:
    """Monta um quadro de leitura/consulta de parâmetros (tipo 0x06).

    Formato: 80 LEN 06 ID1(2) ID2(2) ... CRC(2)
    LEN = total_bytes - 2 = 3 + len(dados) = 3 + 2 * len(ids)
    """
    if not ids:
        raise ValueError("A lista de IDs para leitura não pode estar vazia.")
    dados = b"".join(pid.to_bytes(2, "big") for pid in ids)
    len_byte = 3 + len(dados)
    if len_byte > 255:
        raise ValueError("Lista de IDs muito grande para um único quadro (LEN > 255).")

    corpo = bytes([CABECALHO, len_byte, TIPO_CONSULTA]) + dados
    crc = calcular_crc(corpo)
    return corpo + crc.to_bytes(2, "big")


def quadro_rta_pedido() -> bytes:
    """Pedido do RTA (tipo 0x46): 80 05 46 00 1F + CRC (0x0F85). O 0x1F é o número de bandas; não leva o canal."""
    corpo = bytes([CABECALHO, 0x05, TIPO_RTA, 0x00, NUM_BANDAS_RTA])
    return corpo + calcular_crc(corpo).to_bytes(2, "big")


def reducao_ganho(valor: int) -> Tuple[int, int]:
    """(gate, compressor) em dB a partir do valor de 0x0034: byte alto = gate, byte baixo = compressor."""
    return (valor >> 8) & 0xFF, valor & 0xFF


def bandas_rta(quadro: "Quadro") -> Optional[List[int]]:
    """As 31 bandas de uma resposta do RTA (tipo 0x46: 00 1F + 31 bytes), ou None se o quadro não for essa resposta."""
    if quadro.tipo != TIPO_RTA or len(quadro.dados) != 2 + NUM_BANDAS_RTA or quadro.dados[:2] != bytes([0x00, NUM_BANDAS_RTA]):
        return None
    return list(quadro.dados[2:])


def rta_em_dbfs(bandas: List[int]) -> List[Optional[float]]:
    """Converte as bandas (1 unidade = 1 dB) em dBFS aproximados; 0 (silêncio) vira None."""
    return [None if v == 0 else float(v - RTA_ZERO_DBFS) for v in bandas]


def quadro_batimento() -> bytes:
    """Retorna o quadro de batimento (keep-alive) periódico enviado pelo cliente.

    Equivale a tipo 0x06 com IDs 0000 0000:
    80 07 06 00 00 00 00 7f 13
    """
    return bytes.fromhex("800706000000007f13")


def quadro_resposta_batimento() -> bytes:
    """Retorna a resposta típica da mesa ao batimento do cliente.

    80 0b 06 00 00 00 00 00 00 00 00 63 f5
    """
    return bytes.fromhex("800b06000000000000000063f5")


def quadro_resposta_leitura(pares: List[Tuple[int, int]]) -> bytes:
    """Monta a resposta da mesa a um pedido de leitura: tipo 0x06 com pares (ID, VALOR).

    Usado pelo simulador para imitar a mesa real.
    """
    if not pares:
        raise ValueError("Lista de pares (id, valor) não pode estar vazia.")
    dados = b"".join(pid.to_bytes(2, "big") + val.to_bytes(2, "big") for pid, val in pares)
    len_byte = 3 + len(dados)
    if len_byte > 255:
        raise ValueError("Lista de pares muito grande para um único quadro (LEN > 255).")
    corpo = bytes([CABECALHO, len_byte, TIPO_CONSULTA]) + dados
    return corpo + calcular_crc(corpo).to_bytes(2, "big")


def quadro_mudanca(pares: List[Tuple[int, int]]) -> bytes:
    """Monta um quadro de alteração de parâmetros (tipo 0x25).

    Usado pela mesa (ou pelo simulador) para notificar alterações:
    Formato: 80 LEN 25 ID1(2) VAL1(2) [ID2(2) VAL2(2) ...] CRC(2)
    LEN = total_bytes - 2 = 3 + len(dados) = 3 + 4 * len(pares)
    """
    if not pares:
        raise ValueError("Lista de pares (id, valor) não pode estar vazia.")
    dados = b"".join(
        pid.to_bytes(2, "big") + val.to_bytes(2, "big") for pid, val in pares
    )
    len_byte = 3 + len(dados)
    if len_byte > 255:
        raise ValueError("Lista de pares muito grande para um único quadro (LEN > 255).")

    corpo = bytes([CABECALHO, len_byte, TIPO_MUDANCA]) + dados
    crc = calcular_crc(corpo)
    return corpo + crc.to_bytes(2, "big")


def quadro_media(comando_ou_payload: str | bytes) -> bytes:
    """Monta um quadro de transporte de mídia (tipo 0xF2).

    Formato: 80 LEN F2 PAYLOAD(3) CRC(2)
    LEN = 3 + 3 = 6 (8 bytes total no quadro).
    """
    if isinstance(comando_ou_payload, str):
        cmd = comando_ou_payload.lower().strip()
        if cmd not in COMANDOS_MEDIA:
            raise ValueError(f"Comando de mídia desconhecido: '{cmd}'. Válidos: {list(COMANDOS_MEDIA.keys())}")
        payload = COMANDOS_MEDIA[cmd]
    elif isinstance(comando_ou_payload, (bytes, bytearray)):
        payload = bytes(comando_ou_payload)
        if len(payload) != 3:
            raise ValueError(f"Payload de mídia deve ter 3 bytes, recebido {len(payload)}.")
    else:
        raise TypeError(f"Comando ou payload de mídia inválido: {type(comando_ou_payload)}")

    corpo = bytes([CABECALHO, len(payload) + 3, TIPO_MEDIA]) + payload
    crc = calcular_crc(corpo)
    return corpo + crc.to_bytes(2, "big")


# ---------------------------------------------------------------------------
# Decodificação e leitura de quadros
# ---------------------------------------------------------------------------

@dataclass
class Quadro:
    """Representação de um quadro binário decodificado."""
    tipo: int
    dados: bytes
    bruto: bytes
    pares: List[Tuple[int, int]] = field(default_factory=list)
    ids: List[int] = field(default_factory=list)

    @property
    def eh_escrita(self) -> bool:
        return self.tipo == TIPO_ESCRITA

    @property
    def eh_mudanca(self) -> bool:
        return self.tipo == TIPO_MUDANCA

    @property
    def eh_consulta(self) -> bool:
        return self.tipo == TIPO_CONSULTA

    @property
    def eh_meters(self) -> bool:
        return self.tipo == TIPO_METERS

    @property
    def eh_media(self) -> bool:
        return self.tipo == TIPO_MEDIA

    @property
    def eh_rta(self) -> bool:
        return self.tipo == TIPO_RTA

    @property
    def eh_batimento(self) -> bool:
        return self.tipo == TIPO_CONSULTA and self.dados == b"\x00\x00\x00\x00"


def decodificar_quadro(bruto: bytes) -> Quadro:
    """Decodifica um quadro completo já validado."""
    tipo = bruto[2]
    dados = bruto[3:-2]
    quadro = Quadro(tipo=tipo, dados=dados, bruto=bruto)

    if tipo in (TIPO_ESCRITA, TIPO_MUDANCA):
        # Pares (ID, VALOR) de 4 em 4 bytes
        for i in range(0, len(dados) - 3, 4):
            pid = int.from_bytes(dados[i:i + 2], "big")
            val = int.from_bytes(dados[i + 2:i + 4], "big")
            quadro.pares.append((pid, val))
    elif tipo == TIPO_CONSULTA:
        # Lista de IDs pedidos (2 em 2 bytes)
        for i in range(0, len(dados) - 1, 2):
            pid = int.from_bytes(dados[i:i + 2], "big")
            quadro.ids.append(pid)
        # RESPOSTA da mesa a um pedido de leitura (confirmado na mesa real em
        # 2026-11-12): mesmo tipo 0x06, mas com pares (ID, VALOR) de 4 em 4 bytes.
        # Ex.: pedido 80 0b 06 004c 0048 004a 05de -> resposta
        #      80 13 06 004c 0000 0048 0000 004a 0001 05de 01f4 CRC
        if len(dados) >= 4 and len(dados) % 4 == 0:
            for i in range(0, len(dados) - 3, 4):
                pid = int.from_bytes(dados[i:i + 2], "big")
                val = int.from_bytes(dados[i + 2:i + 4], "big")
                quadro.pares.append((pid, val))

    return quadro


def ler_um_quadro(buffer: bytes) -> Tuple[Optional[Quadro], bytes]:
    """Tenta extrair o primeiro quadro válido do buffer.

    Retorna (Quadro, bytes_restantes) ou (None, buffer).
    Se encontrar bytes inválidos antes do cabeçalho 0x80, descarta-os.
    """
    i = 0
    while i < len(buffer):
        if buffer[i] == CABECALHO:
            # Precisa de pelo menos 5 bytes para ter cabeçalho, LEN, tipo e CRC
            if len(buffer) < i + 2:
                # Buffer insuficiente para saber o tamanho do quadro
                return None, buffer[i:]

            tam_total = buffer[i + 1] + 2
            if len(buffer) < i + tam_total:
                # Quadro incompleto no buffer, aguarda mais bytes
                return None, buffer[i:]

            candidato = buffer[i:i + tam_total]
            if validar_crc(candidato):
                quadro = decodificar_quadro(candidato)
                return quadro, buffer[i + tam_total:]
            else:
                # CRC inválido, avança 1 byte e continua procurando 0x80
                i += 1
        else:
            i += 1

    return None, b""


def ler_quadros(dados: bytes) -> List[Quadro]:
    """Lê e retorna todos os quadros válidos contidos em uma sequência de bytes."""
    quadros: List[Quadro] = []
    resto = dados
    while resto:
        quadro, resto = ler_um_quadro(resto)
        if quadro is not None:
            quadros.append(quadro)
        else:
            break
    return quadros
