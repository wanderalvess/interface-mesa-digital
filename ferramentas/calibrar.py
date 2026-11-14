"""Calibracao: descobre a relacao entre o VALOR de um controle e o que a mesa mostra na tela (dB).

Uso:  python calibrar.py [ip] [ID_hex] [nome]
Ex.:  python calibrar.py 192.168.1.1 05de fader_ch24      (fader do canal 24, que esta sem uso)
      python calibrar.py 192.168.1.1 05da ganho_ch24      (ganho do canal 24)

Como usar: no app original, ponha o controle numa posicao, LEIA o numero que a mesa mostra
(ex.: -13.3 ou 0.0), digite esse numero aqui e Enter. O script le o valor real do controle
(so LEITURA) e anota o par. Repita para varias posicoes (de -inf ate o topo). Linha vazia termina.
Se a mesa mostrar -inf, digite: -inf
Resultado: calibracao_<nome>.csv
"""
import os
DIR_DADOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
os.makedirs(DIR_DADOS, exist_ok=True)
import asyncio
import sys
import time

import websockets

args = sys.argv[1:]
IP = next((a for a in args if "." in a), "192.168.1.1")
resto = [a for a in args if "." not in a]
PID = int(resto[0], 16) if resto else 0x05DE
NOME = resto[1] if len(resto) > 1 else f"id_{PID:04x}"
HB = bytes.fromhex("800706000000007f13")


def crc(d):
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def pedido(pid):
    corpo = bytes([0x80, 5, 0x06]) + pid.to_bytes(2, "big")
    # pedido de 1 ID precisa de 2 bytes de dados: LEN = 3 + 2
    return corpo + crc(corpo).to_bytes(2, "big")


async def ler(ws, pid):
    await ws.send(pedido(pid))
    fim = time.time() + 2
    while time.time() < fim:
        try:
            m = await asyncio.wait_for(ws.recv(), 0.4)
        except asyncio.TimeoutError:
            continue
        if isinstance(m, bytes) and len(m) >= 9 and m[2] == 0x06:
            d = m[3:-2]
            for i in range(0, len(d) - 3, 4):
                if int.from_bytes(d[i:i + 2], "big") == pid:
                    return int.from_bytes(d[i + 2:i + 4], "big")
    return None


async def main():
    arq = os.path.join(DIR_DADOS, f"calibracao_{NOME}.csv")
    novo = True
    try:
        open(arq, encoding="utf-8").close()
        novo = False
    except FileNotFoundError:
        pass
    loop = asyncio.get_running_loop()
    async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
        async def bat():
            while True:
                await ws.send(HB)
                await asyncio.sleep(1)

        tarefa = asyncio.create_task(bat())
        await asyncio.sleep(1)
        print(f"Controle 0x{PID:04x} ({NOME}). Posicione no app, digite o valor mostrado na tela e Enter. Vazio = fim.\n")
        with open(arq, "a", encoding="utf-8") as f:
            if novo:
                f.write("mostrado_na_tela,valor_lido\n")
            while True:
                txt = await loop.run_in_executor(None, lambda: input("Mostrado na tela (ex.: -13.3, 0.0, -inf): ").strip())
                if not txt:
                    break
                v = await ler(ws, PID)
                if v is None:
                    print("  sem resposta da mesa, tente de novo")
                    continue
                print(f"  tela={txt}  ->  valor={v} (0x{v:04x})")
                f.write(f"{txt},{v}\n")
                f.flush()
        tarefa.cancel()
    print("Gravado em", arq)


try:
    asyncio.run(main())
except websockets.exceptions.ConnectionClosed as e:
    print("Mesa fechou a conexao:", e, "(feche outros apps conectados a mesa)")
except KeyboardInterrupt:
    print("\nInterrompido.")
