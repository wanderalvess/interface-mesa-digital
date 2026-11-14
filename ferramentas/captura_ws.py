"""Captura do WebSocket da mesa.
Uso: python captura_ws.py [ip] [segundos] [--ka]
--ka envia o batimento (tipo 0x06) a cada 1 s: NECESSARIO, senao a mesa fecha em ~5 s.
Durante a captura, digite um rotulo + Enter ANTES de cada acao (ex: 'fader canal 1 sobe');
ele fica marcado no log (captura_ws.log) para eu decifrar cada parametro."""
import os
DIR_DADOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
os.makedirs(DIR_DADOS, exist_ok=True)
import asyncio, sys, time
import websockets  # pip install websockets

args = [a for a in sys.argv[1:] if not a.startswith("--")]
IP = args[0] if len(args) > 0 else "192.168.1.1"
SEG = int(args[1]) if len(args) > 1 else 60
KA = "--ka" in sys.argv
HB = bytes.fromhex("800706000000007f13")
ULTIMO = {}

def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c

def decodifica(b):
    if len(b) < 5:
        return "curto"
    ok = b[0] == 0x80 and b[1] == len(b) - 2 and crc(b[:-2]).to_bytes(2, "big") == b[-2:]
    return f"{'OK ' if ok else 'ERR'} tipo=0x{b[2]:02x} dados={b[3:-2].hex()}"

async def batimento(ws):
    while True:
        await asyncio.sleep(1)
        await ws.send(HB)

async def rotulos(f, t0):
    loop = asyncio.get_running_loop()
    while True:
        txt = await loop.run_in_executor(None, sys.stdin.readline)
        linha = f"{time.time()-t0:8.3f}s ### {txt.strip()}"
        print("\n" + linha + "\n"); f.write(linha + "\n"); f.flush()

async def main():
    t0 = time.time()
    with open(os.path.join(DIR_DADOS, "captura_ws.log"), "w", encoding="utf-8") as f:
      try:
        async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
            t0 = time.time()
            asyncio.create_task(rotulos(f, t0))
            if KA:
                asyncio.create_task(batimento(ws))
            while time.time() - t0 < SEG:
                try:
                    m = await asyncio.wait_for(ws.recv(), timeout=5)
                except asyncio.TimeoutError:
                    continue
                b = m if isinstance(m, bytes) else m.encode()
                linha = f"{time.time()-t0:8.3f}s {b.hex()}  {decodifica(b)}"
                f.write(linha + "\n"); f.flush()
                if len(b) > 2 and b[2] in (0x71, 0x06):   # ruido periodico: so no log
                    continue
                if ULTIMO.get(b[2:5]) == b[5:-2]:          # repeticao identica
                    continue
                ULTIMO[b[2:5]] = b[5:-2]
                print(linha)
      except websockets.exceptions.ConnectionClosed as e:
        print(f"\n*** mesa fechou a conexao apos {time.time()-t0:.1f}s: {e}")
        f.write(f"fechou apos {time.time()-t0:.1f}s\n")

asyncio.run(main())
