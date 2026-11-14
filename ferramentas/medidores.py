"""Descobre como a mesa envia os MEDIDORES de nivel (o sinal chegando em cada canal).

Uso:  python medidores.py [ip] [segundos]      (padrao: 60 s)

O app original pede a leitura de uma lista de IDs (tipo 0x06) ~20x por segundo. Aqui repetimos
exatamente o pedido que o navegador faz na aba CH1-8 (so LEITURA, igual ao app) e gravamos
tudo que a mesa responde. Nao envia nenhum ajuste.

Durante a captura, digite um rotulo + Enter ANTES de cada situacao, por exemplo:
  silencio                (nada tocando)
  falando mic canal 1     (fale no microfone ligado no canal 1)
  musica canal 5          (toque algo no canal 5)
Resultado: medidores.log (tudo) e um resumo na tela de quais bytes mudam.
"""
import os
DIR_DADOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
os.makedirs(DIR_DADOS, exist_ok=True)
import asyncio, sys, time
import websockets

args = [a for a in sys.argv[1:]]
IP = next((a for a in args if a[:1].isdigit() and "." in a), "192.168.1.1")
SEG = int([a for a in args if a.isdigit()][0]) if any(a.isdigit() for a in args) else 60

# Pedido de leitura que o navegador envia na aba CH1-8 (copiado do espiao, CRC incluido)
PEDIDO = bytes.fromhex(
    "804706000100020003000400050006000700080009000a000b000c000d000e0029002a002b"
    "002c002d002e002f0c6a0c6b0c6c0c6d0c6e0c6f0c700c710c720c730c740c750c779568")
HB = bytes.fromhex("800706000000007f13")


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def valido(b):
    return len(b) >= 5 and b[0] == 0x80 and b[1] == len(b) - 2 and crc(b[:-2]).to_bytes(2, "big") == b[-2:]


async def main():
    assert valido(PEDIDO), "pedido com CRC invalido"
    ultimo = {}
    with open(os.path.join(DIR_DADOS, "medidores.log"), "w", encoding="utf-8") as f:
        t0 = time.time()
        async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
            async def enviar():
                while True:
                    await ws.send(HB)
                    await ws.send(PEDIDO)
                    await asyncio.sleep(0.25)

            async def rotulos():
                loop = asyncio.get_running_loop()
                while True:
                    txt = await loop.run_in_executor(None, sys.stdin.readline)
                    linha = f"{time.time()-t0:8.2f}s ### {txt.strip()}"
                    print("\n" + linha + "\n")
                    f.write(linha + "\n")
                    f.flush()

            t1 = asyncio.create_task(enviar())
            t2 = asyncio.create_task(rotulos())
            try:
                while time.time() - t0 < SEG:
                    try:
                        m = await asyncio.wait_for(ws.recv(), timeout=2)
                    except asyncio.TimeoutError:
                        continue
                    if not isinstance(m, bytes) or len(m) < 5:
                        continue
                    ok = "OK " if valido(m) else "ERR"
                    linha = f"{time.time()-t0:8.2f}s {ok} tipo=0x{m[2]:02x} len={len(m)} {m.hex()}"
                    f.write(linha + "\n")
                    f.flush()
                    chave = (m[2], len(m))
                    if ultimo.get(chave) != m:       # mostra so o que mudou
                        ultimo[chave] = m
                        print(linha)
            finally:
                t1.cancel()
                t2.cancel()
    print("\nFim. Log completo em medidores.log")


try:
    asyncio.run(main())
except websockets.exceptions.ConnectionClosed as e:
    print("Mesa fechou a conexao:", e, "(feche outras abas/apps conectados a mesa)")
except KeyboardInterrupt:
    print("\nInterrompido. Log em medidores.log")
