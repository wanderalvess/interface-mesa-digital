"""Mapeia QUAL ID de medidor e QUAL canal, comparando situacoes rotuladas.

Uso:  python medidores_mapa.py [ip] [segundos]       (padrao: 150 s)

Pede a mesa (so LEITURA, como o app) os IDs 0x0001..0x0060 e anota o valor de cada um.
Valor 46517 (0xB5B5) = sem sinal. Digite um ROTULO + Enter ANTES de cada situacao:
  silencio                     (nada tocando, ninguem falando)
  musica no digi               (musica tocando no Bluetooth/DIGI)
  falando no mic canal 3       (fale num microfone que voce sabe estar no canal 3)
  falando no mic canal 5       (idem, outro canal)
Cada situacao deve durar uns 10 segundos. No fim aparece, para cada situacao, quais IDs subiram.
Resultado completo em medidores_mapa.json.
"""
import os
DIR_DADOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
os.makedirs(DIR_DADOS, exist_ok=True)
import asyncio
import json
import sys
import time

import websockets

args = sys.argv[1:]
IP = next((a for a in args if "." in a), "192.168.1.1")
SEG = int(next((a for a in args if a.isdigit()), 150))
HB = bytes.fromhex("800706000000007f13")
SEM_SINAL = 46517
IDS = list(range(0x0001, 0x0061))
LOTES = [IDS[i:i + 32] for i in range(0, len(IDS), 32)]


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


fases = {"inicio": {}}
atual = "inicio"


def resumo():
    print("\n================ RESUMO: IDs que subiram acima de 'sem sinal' em cada situacao ================")
    for nome, ids in fases.items():
        sobem = {i: v for i, v in ids.items() if v and max(v) > SEM_SINAL and max(v) != 0}
        if not sobem:
            print(f"- {nome}: nenhum ID subiu")
            continue
        itens = ", ".join(f"0x{i:04x} (max {max(v)})" for i, v in sorted(sobem.items()))
        print(f"- {nome}: {itens}")
    with open(os.path.join(DIR_DADOS, "medidores_mapa.json"), "w", encoding="utf-8") as f:
        json.dump({n: {f"{i:04x}": {"min": min(v), "max": max(v), "n": len(v)} for i, v in d.items() if v}
                   for n, d in fases.items()}, f, indent=1)
    print("\nGravado em medidores_mapa.json")


async def main():
    global atual
    t0 = time.time()
    loop = asyncio.get_running_loop()
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        async def enviar():
            while True:
                await ws.send(HB)
                for lote in LOTES:
                    await ws.send(pedido(lote))
                await asyncio.sleep(0.25)

        async def rotulos():
            global atual
            while True:
                txt = await loop.run_in_executor(None, sys.stdin.readline)
                txt = txt.strip()
                if txt:
                    atual = txt
                    fases.setdefault(atual, {})
                    print(f"\n>>> situacao: {atual}  (comecou aos {time.time()-t0:.0f} s)\n")

        t1, t2 = asyncio.create_task(enviar()), asyncio.create_task(rotulos())
        ultimo_print = 0
        try:
            while time.time() - t0 < SEG:
                try:
                    m = await asyncio.wait_for(ws.recv(), 1)
                except asyncio.TimeoutError:
                    continue
                if not isinstance(m, bytes):
                    continue
                for i, v in pares(m):
                    if i:
                        fases[atual].setdefault(i, []).append(v)
                if time.time() - ultimo_print > 3:
                    ultimo_print = time.time()
                    ativos = [f"0x{i:04x}" for i, v in fases[atual].items() if v and v[-1] > SEM_SINAL]
                    print(f"[{atual}] agora acima do silencio: {' '.join(ativos) if ativos else '(nenhum)'}")
        finally:
            t1.cancel()
            t2.cancel()
    resumo()


try:
    asyncio.run(main())
except websockets.exceptions.ConnectionClosed as e:
    print("Mesa fechou a conexao:", e, "(feche outros apps conectados a mesa)")
    resumo()
except KeyboardInterrupt:
    resumo()
