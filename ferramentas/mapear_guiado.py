"""Mapeamento guiado dos controles da mesa AXIOS 24S.

Uso:  python mapear_guiado.py [ip] [--janela 9] [--so aux2,aux8] [--refazer]

Como funciona: o script mostra UM passo por vez. Voce prepara a tela no app original
(celular ou PC), aperta Enter, e quando aparecer "AGORA" faz a acao pedida. O script
so ESCUTA (alem do batimento) e anota quais IDs mudaram. Resultado: mapa_ids.json.
Nao envia nenhum comando de ajuste. Pode parar com Ctrl+C e continuar depois.
"""
import asyncio, json, os, sys
import websockets

args = list(sys.argv[1:])
IP = next((a for a in args if a[:1].isdigit() and "." in a), "192.168.1.1")
JANELA = float(args[args.index("--janela") + 1]) if "--janela" in args else 9.0
SO = args[args.index("--so") + 1].split(",") if "--so" in args else None
REFAZER = "--refazer" in args
# --feed ARQ: em vez de esperar Enter, espera uma linha nova ser acrescentada a ARQ (uso automatizado)
FEED = args[args.index("--feed") + 1] if "--feed" in args else None
HB = bytes.fromhex("800706000000007f13")
ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mapa_ids.json")

# (chave, titulo, preparo, acao)
PASSOS = [
    # ---- Fase 1: envios do canal 24 (canal sem uso, nao faz barulho) ----
    ("aux2", "Canal 24 -> envio AUX 2", "Abra a aba CH17-24 e ache o canal CH24.",
     "No CH24, na area 'AUX', arraste o controle da linha 2 ate o meio e VOLTE ao inicio."),
    ("aux8", "Canal 24 -> envio AUX 8", "Mesma tela (aba CH17-24, canal CH24).",
     "No CH24, arraste a linha 8 ate o meio e VOLTE ao inicio."),
    ("fx1", "Canal 24 -> envio FX 1", "Mesma tela.",
     "No CH24, na area 'FX', arraste a linha 1 ate o meio e VOLTE."),
    ("fx2", "Canal 24 -> envio FX 2", "Mesma tela.",
     "No CH24, area 'FX', arraste a linha 2 ate o meio e VOLTE."),
    ("main_l", "Canal 24 -> envio MAIN L", "Mesma tela.",
     "No CH24, na area 'MAIN', arraste a linha L (de cima) para a ESQUERDA e VOLTE ao fim."),
    ("main_r", "Canal 24 -> envio MAIN R", "Mesma tela.",
     "No CH24, area 'MAIN', arraste a linha R (de baixo) para a esquerda e VOLTE ao fim."),
    # ---- Fase 2: processamento do canal 24 ----
    ("fase", "Canal 24 -> inverter fase", "Toque em CH24 para abrir a pagina do canal.",
     "Toque no botao PHASE (o '+'), espere 2 s e toque de novo para voltar."),
    ("hiz", "Canal 24 -> Hi-Z", "Pagina do canal CH24.",
     "Toque em HI-Z, espere 2 s e toque de novo para voltar."),
    ("delay_ch", "Canal 24 -> atraso", "Pagina do canal CH24.",
     "Toque no valor de DELAY, mude um pouco (ex.: 5 ms) e volte a 0."),
    ("gate_on", "Canal 24 -> ligar Gate", "Pagina do canal CH24.",
     "Toque no quadro GATE, ligue o gate, espere 2 s e desligue."),
    ("comp_on", "Canal 24 -> ligar Compressor", "Pagina do canal CH24.",
     "Toque no quadro COMP, ligue o compressor, espere 2 s e desligue."),
    ("peq_ch_g1", "Canal 24 -> EQ banda 1, ganho", "Pagina do canal CH24 > toque no quadro PEQ.",
     "Na banda 1, mude o GAIN para cerca de +6 dB e volte a 0."),
    ("peq_ch_f1", "Canal 24 -> EQ banda 1, frequencia", "Mesma tela do PEQ.",
     "Na banda 1, mude a FREQ para outro valor e volte."),
    ("peq_ch_q1", "Canal 24 -> EQ banda 1, Q", "Mesma tela do PEQ.",
     "Na banda 1, mude o Q para outro valor e volte."),
    # ---- Fase 3: EQ da saida Main Left (volume baixo!) ----
    ("peq_out_g1", "Saida MAIN L -> EQ banda 1, ganho", "Aba MAIN > selecione LEFT.",
     "Na banda 1, mude o GAIN para cerca de +3 dB e volte a 0. Mantenha o volume baixo."),
    ("peq_out_f1", "Saida MAIN L -> banda 1, frequencia", "Mesma tela (EQ da saida LEFT).",
     "Na banda 1, mude a FREQ e volte."),
    ("peq_out_q1", "Saida MAIN L -> banda 1, Q", "Mesma tela.",
     "Na banda 1, mude o Q e volte."),
    ("peq_out_g7", "Saida MAIN L -> banda 7, ganho", "Mesma tela.",
     "Na banda 7, mude o GAIN para cerca de +3 dB e volte a 0."),
    ("hp_out", "Saida MAIN L -> corta-graves (HP)", "Mesma tela.",
     "No HP, mude a FREQ de OFF para um valor (ex.: 80 Hz), espere 2 s e volte a OFF."),
    ("lp_out", "Saida MAIN L -> corta-agudos (LP)", "Mesma tela.",
     "No LP, mude a FREQ de OFF para um valor (ex.: 16 kHz), espere 2 s e volte a OFF."),
    ("bypass_out", "Saida MAIN L -> bypass do EQ", "Mesma tela.",
     "Toque em BYPASS, espere 2 s e toque de novo."),
    ("delay_out", "Saida MAIN L -> atraso", "Mesma tela.",
     "Mude o DELAY para 5 ms e volte a 0."),
    # ---- Fase 4: grupos ----
    ("dca1_ch24", "DCA 1 inclui o canal 24", "Aba DCA1-4, selecione DCA1.",
     "Toque em CH24 (liga), espere 2 s e toque de novo (desliga)."),
    ("mutegrp1_ch24", "Grupo de mute 1 inclui o canal 24", "Pagina do canal CH24, area MUTE GROUP.",
     "Toque em 1 (liga), espere 2 s e toque de novo (desliga)."),
    # ---- DIGI (canal 25 = L): previsto pela formula 0x3E; aqui so confirmamos ----
    ("digi_delay", "DIGI -> atraso", "Toque em DIGI (barra de cima) para abrir a pagina do DIGI.",
     "Toque no valor de DELAY, mude um pouco (ex.: 5 ms) e volte a 0."),
    ("digi_fase", "DIGI -> inverter fase", "Pagina do DIGI.",
     "Toque no botao PHASE (o '+'), espere 2 s e toque de novo para voltar."),
    ("digi_gate_on", "DIGI -> ligar Gate", "Pagina do DIGI.",
     "Toque no quadro GATE, ligue o gate, espere 2 s e desligue."),
    ("digi_comp_on", "DIGI -> ligar Compressor", "Pagina do DIGI.",
     "Toque no quadro COMP, ligue o compressor, espere 2 s e desligue."),
    ("digi_peq_g1", "DIGI -> EQ banda 1, ganho", "Pagina do DIGI > toque no quadro PEQ.",
     "Na banda 1, mude o GAIN para cerca de +6 dB e volte a 0."),
    ("digi_peq_f1", "DIGI -> EQ banda 1, frequencia", "Mesma tela do PEQ do DIGI.",
     "Na banda 1, mude a FREQ para outro valor e volte."),
    ("digi_pan", "DIGI -> pan (para conferir L/R)", "Pagina do DIGI.",
     "Arraste o PAN um pouco para a direita e VOLTE ao centro."),
    # ---- Opcional (risco de estalo: amplificadores DESLIGADOS) ----
    ("phantom24", "Canal 24 -> 48 V (phantom)  [OPCIONAL]",
     "Amplificadores DESLIGADOS e nenhum microfone no canal 24. Aba CH17-24.",
     "Toque em 48v do CH24, confirme, espere 2 s e desligue."),
]


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def pares(b):
    """Extrai (id, valor) de um quadro de parametros (tipo 0x25) valido."""
    if len(b) < 9 or b[0] != 0x80 or b[1] != len(b) - 2 or b[2] != 0x25:
        return []
    if crc(b[:-2]).to_bytes(2, "big") != b[-2:]:
        return []
    d = b[3:-2]
    return [(int.from_bytes(d[i:i + 2], "big"), int.from_bytes(d[i + 2:i + 4], "big"))
            for i in range(0, len(d) - 3, 4)]


def carrega():
    if os.path.exists(ARQ):
        with open(ARQ, encoding="utf-8") as f:
            return json.load(f)
    return {}


def salva(m):
    with open(ARQ, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, indent=1)


async def main():
    mapa = carrega()
    fila = [p for p in PASSOS
            if (SO is None or p[0] in SO) and (REFAZER or SO or p[0] not in mapa)]
    if not fila:
        print("Nada a fazer: todos os passos ja foram gravados (use --refazer ou --so).")
        return
    print(f"{len(fila)} passos. Cada um dura {JANELA:.0f} s. Ctrl+C para parar; da pra continuar depois.\n")
    print("SEGURANCA: deixe o volume baixo (ou os amplificadores desligados) e DESFACA cada ajuste.\n")
    loop = asyncio.get_running_loop()
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        estado = {"coleta": None}

        async def batimento():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        async def leitor():
            async for m in ws:
                if isinstance(m, bytes) and estado["coleta"] is not None:
                    for i, v in pares(m):
                        estado["coleta"].setdefault(i, []).append(v)

        t1, t2 = asyncio.create_task(batimento()), asyncio.create_task(leitor())
        for n, (chave, titulo, preparo, acao) in enumerate(fila, 1):
            print(f"=== Passo {n}/{len(fila)}: {titulo}")
            print(f"  Preparo: {preparo}")
            print(f"  Acao   : {acao}")
            if FEED:
                def espera_feed(n=n):
                    import time
                    print("  Aguardando sinal no arquivo de feed...", flush=True)
                    while True:
                        with open(FEED, encoding="utf-8") as ff:
                            linhas = ff.read().splitlines()
                        if len(linhas) >= n:
                            return linhas[n - 1]
                        time.sleep(0.2)
                r = await loop.run_in_executor(None, espera_feed)
            else:
                r = await loop.run_in_executor(
                    None, lambda: input("  Quando estiver pronto aperte Enter (ou digite p para pular): "))
            if r.strip().lower() == "p":
                print("  pulado\n")
                continue
            estado["coleta"] = {}
            print("  >>> AGORA! faca a acao.")
            for s in range(int(JANELA), 0, -1):
                print(f"      {s}...  ", end="\r", flush=True)
                await asyncio.sleep(1)
            col, estado["coleta"] = estado["coleta"], None
            ids = {}
            for i, vs in col.items():
                ids[f"{i:04x}"] = {"n": len(vs), "min": min(vs), "max": max(vs),
                                   "primeiro": vs[0], "ultimo": vs[-1]}
            if not ids:
                print("  nada mudou. Repita (pode ter errado a tela ou a mesa nao enviou).\n")
                continue
            if len(ids) > 12:
                print(f"  A mesa mandou um BLOCO grande ({len(ids)} IDs): provavelmente a tela mudou. "
                      "Entre na tela ANTES de apertar Enter e repita este passo.\n")
                continue
            for k, v in sorted(ids.items()):
                marca = "  <<" if v["min"] != v["max"] else ""
                print(f"  ID 0x{k}: {v['primeiro']} -> {v['ultimo']} "
                      f"(min {v['min']}, max {v['max']}, {v['n']} msgs){marca}")
            mapa[chave] = {"titulo": titulo, "ids": ids}
            salva(mapa)
            print("  gravado.\n")
        t1.cancel()
        t2.cancel()
    print("Fim. Resultado em", ARQ)


try:
    asyncio.run(main())
except KeyboardInterrupt:
    print("\nInterrompido. O que foi gravado esta em", ARQ)
