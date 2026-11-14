"""Escuta a mesa por N segundos (SO LEITURA, so batimento) e grava quais IDs mudaram.

Uso:  python capturar_acao.py CHAVE "descricao" [--seg 12] [--ip 192.168.1.1]
Grava em mapa_ids.json (mesmo formato do mapear_guiado.py). Imprime os IDs na tela.
Pensado para o Claude acionar um controle no app original enquanto isto escuta.
"""
import asyncio
import json
import os
import sys

import websockets

a = sys.argv[1:]
if len(a) < 2:
    print(__doc__)
    sys.exit(1)
CHAVE, TITULO = a[0], a[1]
SEG = float(a[a.index("--seg") + 1]) if "--seg" in a else 12.0
IP = a[a.index("--ip") + 1] if "--ip" in a else "192.168.1.1"
HB = bytes.fromhex("800706000000007f13")
ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mapa_ids.json")


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def pares(b):
    if len(b) < 9 or b[0] != 0x80 or b[1] != len(b) - 2 or b[2] != 0x25:
        return []
    if crc(b[:-2]).to_bytes(2, "big") != b[-2:]:
        return []
    d = b[3:-2]
    return [(int.from_bytes(d[i:i + 2], "big"), int.from_bytes(d[i + 2:i + 4], "big"))
            for i in range(0, len(d) - 3, 4)]


async def main():
    col = {}
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        async def bat():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        async def ler():
            async for m in ws:
                if isinstance(m, bytes):
                    for i, v in pares(m):
                        col.setdefault(i, []).append(v)

        t1, t2 = asyncio.create_task(bat()), asyncio.create_task(ler())
        print("ESCUTANDO", flush=True)
        await asyncio.sleep(SEG)
        t1.cancel()
        t2.cancel()
    ids = {f"{i:04x}": {"n": len(v), "min": min(v), "max": max(v), "primeiro": v[0], "ultimo": v[-1]}
           for i, v in col.items()}
    if not ids:
        print("NADA MUDOU")
        return
    if len(ids) > 12 and "--forcar" not in a:
        print(f"BLOCO GRANDE ({len(ids)} IDs): a tela mudou, nao um controle. Nao gravado.")
        return
    for k, v in sorted(ids.items()):
        if len(ids) > 12 and v["min"] == v["max"]: continue
        print(f"ID 0x{k}: {v['primeiro']} -> {v['ultimo']} (min {v['min']}, max {v['max']}, {v['n']} msgs)")
    mapa = json.load(open(ARQ, encoding="utf-8")) if os.path.exists(ARQ) else {}
    mapa[CHAVE] = {"titulo": TITULO, "ids": ids}
    json.dump(mapa, open(ARQ, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("GRAVADO", CHAVE)


asyncio.run(main())
