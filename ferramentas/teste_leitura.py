"""Teste de LEITURA: pergunta a mesa o valor atual de alguns parametros.

Uso:  python teste_leitura.py [ip] [ID_hex ...]
Ex.:  python teste_leitura.py 192.168.1.1 004c 0048 004a 05de

So envia um pedido de leitura (tipo 0x06), igual ao que o app original faz.
NAO altera nada na mesa. Mostra tudo que a mesa responde (sem o ruido tipo 0x71).
Se nao passar IDs, usa: fader, ganho e mute do canal 1 e o fader do canal 24.
"""
import asyncio
import sys
import time

import websockets

args = sys.argv[1:]
IP = next((a for a in args if "." in a), "192.168.1.1")
IDS = [int(a, 16) for a in args if "." not in a] or [0x004C, 0x0048, 0x004A, 0x05DE]
HB = bytes.fromhex("800706000000007f13")


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def pedido(ids):
    corpo = bytes([0x80, 2 * len(ids) + 3, 0x06]) + b"".join(i.to_bytes(2, "big") for i in ids)
    return corpo + crc(corpo).to_bytes(2, "big")


async def main():
    q = pedido(IDS)
    print("pedido :", q.hex(), " (IDs:", " ".join(f"{i:04x}" for i in IDS) + ")")
    t0 = time.time()
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        async def bat():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        tarefa = asyncio.create_task(bat())
        await asyncio.sleep(1.5)
        for n in range(3):
            await ws.send(q)
            print(f"{time.time()-t0:6.2f}s enviado pedido {n+1}")
            fim = time.time() + 1.2
            while time.time() < fim:
                try:
                    m = await asyncio.wait_for(ws.recv(), 0.3)
                except asyncio.TimeoutError:
                    continue
                if isinstance(m, bytes) and len(m) > 2 and m[2] != 0x71 and m != bytes.fromhex("800b06000000000000000063f5"):
                    print(f"{time.time()-t0:6.2f}s RESPOSTA tipo=0x{m[2]:02x} {m.hex()}")
        tarefa.cancel()


try:
    asyncio.run(main())
except websockets.exceptions.ConnectionClosed as e:
    print("Mesa fechou a conexao:", e, "(feche outros apps/abas conectados a mesa)")
