"""Conexão com a mesa AXIOS 24S via sidecar (firmware 1.0.3+).

Uso:
    from conectar import conectar
    async with conectar(ip) as ws:
        await ws.send(quadro)
        resp = await ws.recv()

O sidecar (Node.js) faz o handshake 0xA1→0xA2→0xA3, keepalive 0xA7
e assina os quadros com SipHash-2-4. O Python envia/recebe quadros normais.
"""
import asyncio
import os
import subprocess
import sys
from contextlib import asynccontextmanager

import websockets

_DIR = os.path.dirname(os.path.abspath(__file__))
SIDECAR = os.path.join(_DIR, "sidecar_handshake.mjs")


@asynccontextmanager
async def conectar(ip="192.168.1.1", porta_mesa=8088, timeout=15):
    """Sobe o sidecar, espera PRONTO e devolve a conexão WS local."""
    proc = subprocess.Popen(
        ["node", SIDECAR, ip, str(porta_mesa), "0"],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        text=True, cwd=_DIR,
    )
    porta_local = None
    try:
        t0 = asyncio.get_event_loop().time()
        while asyncio.get_event_loop().time() - t0 < timeout:
            line = proc.stdout.readline().strip()
            if not line:
                if proc.poll() is not None:
                    err = proc.stderr.read()
                    raise ConnectionError(f"Sidecar saiu: {err}")
                await asyncio.sleep(0.1)
                continue
            if line.startswith("PRONTO"):
                porta_local = int(line.split()[1])
                break
            if line.startswith("ERRO"):
                raise ConnectionError(f"Sidecar: {line}")
        if porta_local is None:
            raise TimeoutError(f"Sidecar não ficou pronto em {timeout}s")

        async with websockets.connect(
            f"ws://127.0.0.1:{porta_local}/",
            max_size=None, ping_interval=None,
        ) as ws:
            yield ws
    finally:
        if proc.poll() is None:
            proc.stdin.close()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
