"""Teste unico de envio: define UM parametro e mostra tudo que a mesa responde.
Uso: python teste_envio.py ID_hex VALOR [ip]   (ex.: 05de 500)"""
import asyncio, sys, time, websockets
from captura_ws_util import quadro_set

PID = int(sys.argv[1], 16); VAL = int(sys.argv[2])
IP = sys.argv[3] if len(sys.argv) > 3 else "192.168.1.1"
HB = bytes.fromhex("800706000000007f13")

async def main():
    t0 = time.time()
    try:
        async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
            async def bat():
                try:
                    while True:
                        await ws.send(HB); await asyncio.sleep(1)
                except websockets.exceptions.ConnectionClosed:
                    pass
            asyncio.create_task(bat())
            async def enviar():
                await asyncio.sleep(2)
                q = quadro_set(PID, VAL)
                print(f"{time.time()-t0:6.2f}s ENVIANDO {q.hex()}")
                await ws.send(q)
            asyncio.create_task(enviar())
            while time.time() - t0 < 8:
                try:
                    b = await asyncio.wait_for(ws.recv(), 1)
                except asyncio.TimeoutError:
                    continue
                if b[2] != 0x71:   # esconde o ruido periodico
                    print(f"{time.time()-t0:6.2f}s RECEBIDO {b.hex()}")
    except websockets.exceptions.ConnectionClosed as e:
        print(f"{time.time()-t0:6.2f}s *** conexao fechada pela mesa: {e}")

asyncio.run(main())
