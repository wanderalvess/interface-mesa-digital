"""Confirmacao guiada de controles (fase, gate, compressor, atraso, EQ do canal, DCA, grupos de mute).

Uso:  python confirmar_guiado.py [ip] [--so fase_on,gate_on] [--grupo saida] [--refazer] [--porta 8088]
      Grupos: saida, gate, geq, efeitos, tap, roteamento, pendentes (saida+gate+geq; o roteamento
      nunca entra no 'pendentes' e pede a palavra SIM).

Como funciona (so LEITURA, nao altera nada na mesa):
  1. O script tira uma foto de todos os IDs da mesa ("base").
  2. Mostra UM passo por vez. Voce faz a mudanca no app original e aperta Enter.
  3. O script tira outra foto, compara com a base e mostra quais IDs mudaram.
  4. Pede para voce DESFAZER a mudanca, tira outra foto e confere que voltou.
Resultado: confirmacoes.json. Pode parar com Ctrl+C e continuar depois.
Use o CANAL 24 (sem nada ligado), com os amplificadores desligados ou o volume baixo.
"""
import asyncio
import json
import os
import sys
import time

import websockets

PASTA = os.path.dirname(os.path.abspath(__file__))
ARQ = os.path.join(PASTA, "confirmacoes.json")
HB = bytes.fromhex("800706000000007f13")
LOTE = 32
ATE = 0x1000

# (chave, titulo, o que fazer no app)
PASSOS = [
    ("fase_on", "Canal 24: ligar a inversao de fase", "Pagina do CH24 (toque em CH24). Toque no botao PHASE (o '+') para LIGAR."),
    ("gate_on", "Canal 24: ligar o gate", "Pagina do CH24. Toque no quadro GATE e LIGUE o gate (botao ON)."),
    ("comp_off", "Canal 24: DESLIGAR o compressor", "Pagina do CH24. Toque no quadro COMP; o botao ON esta verde: toque para DESLIGAR."),
    ("delay_10", "Canal 24: atraso de 10.0 ms", "Pagina do CH24. Ponha o DELAY em exatamente 10.0 ms."),
    ("delay_20", "Canal 24: atraso de 20.0 ms", "Pagina do CH24. Ponha o DELAY em exatamente 20.0 ms."),
    ("peq_b2_f1000", "EQ do canal 24: banda 2 em 1000 Hz", "Pagina do CH24, toque no quadro PEQ. Banda 2 com frequencia 1000 Hz (1k)."),
    ("peq_b3_g6", "EQ do canal 24: banda 3 com +6.0 dB", "Mesma tela PEQ. Banda 3 com GAIN +6.0 dB."),
    ("peq_b4_q2", "EQ do canal 24: banda 4 com Q 2.00", "Mesma tela PEQ. Banda 4 com Q 2.00."),
    ("peq_hp", "EQ do canal 24: corta-graves (HP) em 100 Hz [se existir]", "Mesma tela PEQ. Se houver HP, ligue em 100 Hz. Se nao houver, digite p."),
    ("dca2_ch24", "DCA 2 inclui o canal 24", "Pagina do CH24, painel da direita 'DCA GROUP': toque no 2."),
    ("dca3_ch24", "DCA 3 inclui o canal 24", "Pagina do CH24, 'DCA GROUP': toque no 3."),
    ("dca4_ch24", "DCA 4 inclui o canal 24", "Pagina do CH24, 'DCA GROUP': toque no 4."),
    ("dca1_ch1", "DCA 1 inclui o canal 1", "Abra a pagina do CH1 (mude o canal pelas setas ou pela lista). 'DCA GROUP': toque no 1."),
    ("dca1_ch9", "DCA 1 inclui o canal 9", "Abra a pagina do CH9. 'DCA GROUP': toque no 1."),
    ("mg2_ch24", "Grupo de mute 2 inclui o canal 24", "Pagina do CH24, painel da direita 'MUTE GROUP': toque no 2."),
    ("mg3_ch24", "Grupo de mute 3 inclui o canal 24", "Pagina do CH24, 'MUTE GROUP': toque no 3."),
    ("mg4_ch24", "Grupo de mute 4 inclui o canal 24", "Pagina do CH24, 'MUTE GROUP': toque no 4."),
    ("mg1_ch1", "Grupo de mute 1 inclui o canal 1", "Pagina do CH1. 'MUTE GROUP': toque no 1."),
    ("dca1_fader", "Fader do DCA 1", "Aba DCA1-4, DCA1: mova o fader do DCA1 para cerca de -20 dB (nao precisa ser exato)."),
    # ---- Passos adicionados: DCA (mute/solo), ativar grupos de mute, atraso maximo, dinamica ----
    ("dca1_off", "DCA 1: botao OFF/ON", "Aba DCA1-4, tela PARAM: toque no botao 'OFF' que fica embaixo do DCA1 (ele muda de estado)."),
    ("dca1_fader_max", "DCA 1: fader no topo", "Aba DCA1-4, tela FADER: leve o fader do DCA1 ate o TOPO (maximo)."),
    ("mgrp1_ativar", "Grupo de mute 1: ativar", "Menu SYSTEM > MUTE GROUP: ative (toque) o grupo 1. Nenhum canal esta no grupo, entao nada e mutado."),
    ("mgrp2_ativar", "Grupo de mute 2: ativar", "SYSTEM > MUTE GROUP: ative o grupo 2."),
    ("delay_max", "Canal 24: atraso MAXIMO", "Pagina do CH24. Ponha o DELAY no maior valor que a mesa aceitar (arraste ou digite um numero grande)."),
    ("comp_threshold", "Compressor do CH24: THRESHOLD -20.0 dB", "Quadro COMP do CH24: THRESHOLD em -20.0 dB."),
    ("comp_ratio", "Compressor do CH24: RATIO diferente de 1:1", "COMP do CH24: escolha um RATIO que a mesa ofereca (ex.: 2:1) e ANOTE qual escolheu, para me dizer depois."),
    ("comp_attack", "Compressor do CH24: ATTACK 30 ms", "COMP do CH24: ATTACK em 30 ms (ou o mais proximo)."),
    ("comp_release", "Compressor do CH24: RELEASE 200 ms", "COMP do CH24: RELEASE em 200 ms (ou o mais proximo)."),
    ("comp_gain", "Compressor do CH24: GAIN +6.0 dB", "COMP do CH24: GAIN (ganho de saida) em +6.0 dB."),
    ("gate_threshold", "Gate do CH24: THRESHOLD -40 dB", "ATENCAO: abra o quadro GATE (nao o COMP; confira o titulo da tela) e ponha o THRESHOLD do GATE em -40 dB."),
    # ---- Atraso da SAIDA (importante para caixas de apoio no fundo da igreja) ----
    ("delay_out_10", "Saida MAIN L: atraso de 10.0 ms", "Aba MAIN > selecione LEFT. No DELAY da saida, ponha exatamente 10.0 ms."),
    ("delay_out_50", "Saida MAIN L: atraso de 50.0 ms", "Mesma tela (MAIN LEFT). DELAY em 50.0 ms (se a mesa nao deixar, ponha o maior valor possivel e ANOTE qual ficou)."),
    ("delay_out_max", "Saida MAIN L: atraso MAXIMO", "Mesma tela (MAIN LEFT). Ponha o DELAY no MAIOR valor que a mesa aceitar e ANOTE o que a tela mostra (ms)."),
    # ---- Rodada de 2026-11-27: o que ainda falta no PROTOCOLO.md ----
    # Gate do canal: faixa do threshold e os outros controles (se existirem no app).
    ("gate_thr_min", "Gate do CH24: THRESHOLD no MINIMO", "Quadro GATE do CH24 (confira o titulo GATE): arraste o THRESHOLD todo para BAIXO. ANOTE o que a tela mostra."),
    ("gate_thr_max", "Gate do CH24: THRESHOLD no MAXIMO", "Mesmo quadro GATE: arraste o THRESHOLD todo para CIMA. ANOTE o que a tela mostra."),
    ("gate_attack", "Gate do CH24: ATTACK", "Quadro GATE: mude o ATTACK para outro valor (se nao existir ATTACK, digite p). ANOTE o valor novo."),
    ("gate_hold", "Gate do CH24: HOLD", "Quadro GATE: mude o HOLD (se nao existir, digite p). ANOTE o valor novo."),
    ("gate_release", "Gate do CH24: RELEASE", "Quadro GATE: mude o RELEASE (se nao existir, digite p). ANOTE o valor novo."),
    # Compressor da SAIDA: ON (0x09FA) e ratio (0x09FB) ja mapeados; falta confirmar os outros IDs (hoje deduzidos).
    ("out_comp_threshold", "Saida MAIN L: compressor THRESHOLD -20.0 dB", "MAIN LEFT > COMP: THRESHOLD em -20.0 dB."),
    ("out_comp_attack", "Saida MAIN L: compressor ATTACK 30 ms", "MAIN LEFT > COMP: ATTACK em 30 ms (ou o mais proximo; ANOTE)."),
    ("out_comp_release", "Saida MAIN L: compressor RELEASE 200 ms", "MAIN LEFT > COMP: RELEASE em 200 ms (ou o mais proximo; ANOTE)."),
    ("out_comp_gain", "Saida MAIN L: compressor GAIN +6.0 dB", "MAIN LEFT > COMP: GAIN (ganho de saida) em +6.0 dB."),
    # Escala do GEQ da saida (so o centro e conhecido: 498 = 0 dB).
    ("geq_b1_max", "GEQ MAIN L: banda 25 Hz no TOPO", "MAIN LEFT > GEQ: leve a banda de 25 Hz ate o TOPO. ANOTE o que a tela mostra (ex.: +12 dB)."),
    ("geq_b1_min", "GEQ MAIN L: banda 25 Hz no FUNDO", "Mesma banda: leve ate o FUNDO. ANOTE o que a tela mostra."),
    ("geq_b1_m6", "GEQ MAIN L: banda 25 Hz em -6 dB", "Mesma banda: ponha em -6 dB (ou o mais perto). ANOTE o valor exato da tela."),
    # ---- Rodada de 2026-11-27 (parte 2): efeitos, TAP TEMPO e roteamento ----
    # Se a tela do app for diferente do descrito, digite p e escreva o que viu no roteiro.
    ("fx1_tipo", "FX 1: trocar o TIPO do efeito", "Aba DIGI-FX, tela do retorno FX 1: troque o TIPO do efeito para outro da lista (ex.: de reverb para delay). ANOTE o nome do tipo que ficou."),
    ("fx1_param_a", "FX 1: primeiro parametro do efeito", "Mesma tela: mexa no PRIMEIRO parametro do efeito (tempo, decay, mix...). Ponha num valor facil de ler. ANOTE o nome do parametro e o valor que a tela mostra."),
    ("fx1_param_a_max", "FX 1: primeiro parametro no maximo", "Mesmo parametro: leve ate o MAXIMO. ANOTE o que a tela mostra."),
    ("fx1_param_b", "FX 1: segundo parametro do efeito", "Mesma tela: mexa no SEGUNDO parametro (se nao houver, digite p). ANOTE o nome e o valor da tela."),
    ("fx2_param_a", "FX 2: primeiro parametro do efeito", "Tela do retorno FX 2: mexa no PRIMEIRO parametro do efeito. ANOTE o nome e o valor da tela."),
    ("tap_valor", "Delay: tempo em 500 ms", "Em um efeito do tipo DELAY (FX 1 ou FX 2): ponha o tempo em 500 ms. ANOTE o que a tela mostra (ms) e em qual FX fez."),
    ("tap_botao", "TAP TEMPO: duas batidas com 1 segundo", "No mesmo delay: toque em TAP TEMPO DUAS vezes, com cerca de 1 segundo entre elas. ANOTE o tempo que a tela mostrou (ms)."),
    # ---- Roteamento (RISCO: so com a trava SIM; ver docs/TESTE_EFEITOS_ROTEAMENTO_RTA.md) ----
    ("rot_entrada", "SYSTEM > INPUT: mudar UM item da lista", "Mesa SEM NADA ligado e amplificadores desligados. SYSTEM > INPUT: mude so a linha do CH24 para outro numero (ex.: 23). ANOTE qual era e qual ficou. Depois voce desfaz."),
    ("rot_saida", "SYSTEM > OUTPUT: mudar UM item da lista", "SYSTEM > OUTPUT: mude so a linha do AUX8 para outro numero (ex.: 7). ANOTE qual era e qual ficou. Depois voce desfaz."),
    # (Ja confirmados e fora daqui: LINK L&R 0x0BF0 = 16 ligado; DCA 1 = ON, 0 = OFF nos quatro; Hi-Z do CH1 e do CH2.)
]

# Blocos para rodar so uma parte:  --grupo saida   (varios: --grupo gate,geq)
GRUPOS = {
    "saida": ["delay_out_10", "delay_out_50", "delay_out_max", "out_comp_threshold",
              "out_comp_attack", "out_comp_release", "out_comp_gain"],
    "gate": ["gate_thr_min", "gate_thr_max", "gate_attack", "gate_hold", "gate_release"],
    "geq": ["geq_b1_max", "geq_b1_min", "geq_b1_m6"],
}
GRUPOS["efeitos"] = ["fx1_tipo", "fx1_param_a", "fx1_param_a_max", "fx1_param_b", "fx2_param_a"]
GRUPOS["tap"] = ["tap_valor", "tap_botao"]
GRUPOS["roteamento"] = ["rot_entrada", "rot_saida"]
GRUPOS["pendentes"] = GRUPOS["saida"] + GRUPOS["gate"] + GRUPOS["geq"]  # roteamento NUNCA entra aqui
# Passos que mudam o caminho do sinal na mesa: pedem a palavra SIM antes de comecar.
PASSOS_COM_RISCO = frozenset(GRUPOS["roteamento"])

# Passos em que o que a TELA mostra importa (polaridade, maximo, escala): o script pede a anotacao.
PEDE_NOTA = {chave for chave, _, acao in PASSOS if "ANOTE" in acao}


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def pedido(ids):
    corpo = bytes([0x80, 3 + 2 * len(ids), 0x06]) + b"".join(i.to_bytes(2, "big") for i in ids)
    return corpo + crc(corpo).to_bytes(2, "big")


def pares(b):
    if len(b) < 9 or b[0] != 0x80 or b[1] != len(b) - 2 or b[2] != 0x06:
        return []
    if crc(b[:-2]).to_bytes(2, "big") != b[-2:]:
        return []
    d = b[3:-2]
    if len(d) % 4:
        return []
    return [(int.from_bytes(d[i:i + 2], "big"), int.from_bytes(d[i + 2:i + 4], "big"))
            for i in range(0, len(d), 4)]


def medidor(i):
    return 0x0001 <= i <= 0x0030 or 0x0C6A <= i <= 0x0C77


def diferenca(a, b, ruido=frozenset()):
    """IDs que mudaram entre as fotos a e b (dicts id->valor), sem medidores e sem IDs ruidosos."""
    mudou = []
    for i in sorted(set(a) | set(b)):
        if medidor(i) or i in ruido:
            continue
        if a.get(i) != b.get(i):
            mudou.append((i, a.get(i), b.get(i)))
    return mudou


def fmt(v):
    return "-" if v is None else f"{v} (0x{v:04x})"


def carrega():
    if os.path.exists(ARQ):
        with open(ARQ, encoding="utf-8") as f:
            return json.load(f)
    return {}


def salva(d):
    with open(ARQ, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)


class Mesa:
    def __init__(self, ws):
        self.ws = ws
        self.fila = asyncio.Queue()

    async def ler_tudo(self):
        valores = {}
        for inicio in range(1, ATE, LOTE):
            ids = list(range(inicio, min(inicio + LOTE, ATE)))
            await self.ws.send(pedido(ids))
            await asyncio.sleep(0.03)
            self._drena(valores)
        await asyncio.sleep(0.6)
        self._drena(valores)
        return valores

    def _drena(self, valores):
        while not self.fila.empty():
            i, v = self.fila.get_nowait()
            valores.setdefault(i, v)


async def main():
    args = sys.argv[1:]
    ip = next((a for a in args if "." in a and not a.startswith("--")), "192.168.1.1")
    so = args[args.index("--so") + 1].split(",") if "--so" in args else None
    if "--grupo" in args:
        so = so or []
        for g in args[args.index("--grupo") + 1].split(","):
            if g not in GRUPOS:
                print(f"Grupo desconhecido: {g}. Use: {', '.join(GRUPOS)}")
                return
            so += GRUPOS[g]
    porta = int(args[args.index("--porta") + 1]) if "--porta" in args else 8088
    refazer = "--refazer" in args
    resultados = carrega()
    fila_passos = [p for p in PASSOS if (so is None or p[0] in so) and (refazer or so or p[0] not in resultados)]
    if not fila_passos:
        print("Nada a fazer: todos os passos ja foram gravados (use --refazer ou --so).")
        return
    if any(p[0] in PASSOS_COM_RISCO for p in fila_passos):
        print("ATENCAO: estes passos mudam o ROTEAMENTO da mesa (de onde cada canal tira o sinal).")
        print("  - Faca so com a mesa SEM NADA ligado nas entradas e os amplificadores DESLIGADOS.")
        print("  - Mude UM item por vez e desfaca logo em seguida, escolhendo de volta o numero que estava.")
        print("  - Se algo ficar fora do lugar e voce nao souber voltar, PARE e me avise: o RESET apaga ajustes.")
        if input("Para continuar digite SIM: ").strip() != "SIM":
            print("Nao confirmado. Nada foi feito.")
            return
    loop = asyncio.get_running_loop()
    print(f"{len(fila_passos)} passos. SEGURANCA: canal 24 sem nada ligado, amplificadores desligados ou volume baixo.\n")
    async with websockets.connect(f"ws://{ip}:{porta}/", max_size=None, ping_interval=None) as ws:
        mesa = Mesa(ws)

        async def bat():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        async def ler():
            async for m in ws:
                if isinstance(m, bytes):
                    for i, v in pares(m):
                        if i:
                            await mesa.fila.put((i, v))

        t1, t2 = asyncio.create_task(bat()), asyncio.create_task(ler())
        await asyncio.sleep(1)
        print("Tirando a foto base (2 vezes, para descobrir o que muda sozinho)...")
        base1 = await mesa.ler_tudo()
        base = await mesa.ler_tudo()
        ruido = {i for i in set(base1) | set(base) if base1.get(i) != base.get(i)}
        print(f"  {len(base)} IDs lidos; {len(ruido)} mudam sozinhos (ignorados: {' '.join(f'0x{i:04x}' for i in sorted(ruido)[:12])}"
              f"{' ...' if len(ruido) > 12 else ''}).\n")

        for n, (chave, titulo, acao) in enumerate(fila_passos, 1):
            while True:
                print(f"=== Passo {n}/{len(fila_passos)}: {titulo}")
                print(f"  Acao: {acao}")
                r = await loop.run_in_executor(None, lambda: input("  Faca a mudanca no app e aperte Enter (p = pular, s = sair): ").strip().lower())
                if r == "s":
                    t1.cancel(); t2.cancel()
                    print("Saindo. O que foi gravado esta em", ARQ)
                    return
                if r == "p":
                    print("  pulado\n")
                    break
                depois = await mesa.ler_tudo()
                mudou = diferenca(base, depois, ruido)
                if not mudou:
                    print("  Nada mudou. Repita a mudanca (ou digite p para pular).\n")
                    continue
                if len(mudou) > 14:
                    print(f"  Mudaram {len(mudou)} IDs de uma vez: provavelmente mais de uma coisa foi mexida. Repita.\n")
                    continue
                for i, va, vb in mudou:
                    print(f"  ID 0x{i:04x}: {fmt(va)}  ->  {fmt(vb)}")
                resultados[chave] = {
                    "titulo": titulo,
                    "mudancas": [{"id": f"{i:04x}", "antes": va, "depois": vb} for i, va, vb in mudou],
                }
                if chave in PEDE_NOTA:
                    nota = await loop.run_in_executor(
                        None, lambda: input("  O que a TELA do app mostra agora? (ex.: OFF, +12 dB, 50.0 ms): ").strip())
                    if nota:
                        resultados[chave]["nota"] = nota
                salva(resultados)
                print("  gravado.")
                await loop.run_in_executor(None, lambda: input("  Agora DESFACA a mudanca no app e aperte Enter: "))
                volta = await mesa.ler_tudo()
                sobrou = diferenca(base, volta, ruido)
                if sobrou:
                    print("  Atencao: ainda diferente da base em: " + ", ".join(f"0x{i:04x}" for i, _, _ in sobrou)
                          + ". Usando o estado atual como nova base.")
                base = volta
                print()
                break
        t1.cancel()
        t2.cancel()
    print("Fim. Resultado em", ARQ)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except websockets.exceptions.ConnectionClosed as e:
        print("Mesa fechou a conexao:", e, "(feche outros apps conectados a mesa)")
    except KeyboardInterrupt:
        print("\nInterrompido. O que foi gravado esta em", ARQ)
