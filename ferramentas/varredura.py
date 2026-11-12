"""Varredura: le o valor de TODOS os IDs da mesa e guarda numa "foto" com um rotulo.

Uso:  python varredura.py ROTULO [ip] [--ate 0x1000]
Ex.:  python varredura.py base
      python varredura.py fase_ligada

Depois compare duas fotos com:  python diff_varreduras.py base fase_ligada
Mostra EXATAMENTE quais IDs mudaram (e de qual valor para qual) entre as duas fotos.

So faz LEITURA (pedido tipo 0x06, igual ao app). Nao altera nada na mesa.
Fotos ficam em ferramentas/varreduras/ROTULO.json.
"""
import asyncio
import json
import os
import sys
import time

import websockets

args = sys.argv[1:]
if not args or args[0].startswith("--"):
    print(__doc__)
    sys.exit(1)
ROTULO = args[0]
IP = next((a for a in args[1:] if "." in a and not a.startswith("--")), "192.168.1.1")
ATE = int(args[args.index("--ate") + 1], 0) if "--ate" in args else 0x1000
PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "varreduras")
HB = bytes.fromhex("800706000000007f13")
LOTE = 32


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


async def main():
    valores = {}
    fila = asyncio.Queue()
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        async def bat():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        async def ler():
            async for m in ws:
                if isinstance(m, bytes):
                    for i, v in pares(m):
                        if i:
                            await fila.put((i, v))

        t1, t2 = asyncio.create_task(bat()), asyncio.create_task(ler())
        await asyncio.sleep(1)
        t0 = time.time()
        for inicio in range(1, ATE, LOTE):
            ids = list(range(inicio, min(inicio + LOTE, ATE)))
            await ws.send(pedido(ids))
            await asyncio.sleep(0.03)
            while not fila.empty():
                i, v = fila.get_nowait()
                valores.setdefault(i, v)
            if inicio % 512 == 1:
                print(f"  lidos ate 0x{ids[-1]:04x} ({len(valores)} IDs com resposta)", end="\r", flush=True)
        await asyncio.sleep(0.6)
        while not fila.empty():
            i, v = fila.get_nowait()
            valores.setdefault(i, v)
        t1.cancel()
        t2.cancel()
    os.makedirs(PASTA, exist_ok=True)
    arq = os.path.join(PASTA, f"{ROTULO}.json")
    with open(arq, "w", encoding="utf-8") as f:
        json.dump({"rotulo": ROTULO, "ate": ATE, "ids": {f"{i:04x}": v for i, v in sorted(valores.items())}}, f)
    print(f"\nFoto '{ROTULO}': {len(valores)} IDs lidos em {time.time()-t0:.1f} s -> {arq}")


try:
    asyncio.run(main())
except websockets.exceptions.ConnectionClosed as e:
    print("Mesa fechou a conexao:", e, "(feche outros apps conectados a mesa)")
