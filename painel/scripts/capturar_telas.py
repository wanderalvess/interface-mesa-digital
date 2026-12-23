"""Script automatizado para captura de telas da interface web do painel AXIOS 24S.

Inicia o simulador da mesa (127.0.0.1:8088), a API FastAPI (127.0.0.1:8000) e o Google Chrome
via Chrome DevTools Protocol (CDP) para gerar todas as 15 capturas exigidas:
- Mixer, Canal, Retornos, EQ da saída, Grupos
- Nas larguras 390 px, 1024 px e 1440 px
- Salvas em painel/docs/telas/
"""

import asyncio
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
import websockets

DIR_PAINEL = Path(__file__).resolve().parent.parent
ARQ_CONFIG = DIR_PAINEL / "config.json"
DIR_TELAS = DIR_PAINEL / "docs" / "telas"
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PYTHON_EXE = sys.executable

RESOLUCOES = [
    {"nome": "1440", "width": 1440, "height": 900, "mobile": False},
    {"nome": "1024", "width": 1024, "height": 768, "mobile": False},
    {"nome": "390", "width": 390, "height": 844, "mobile": True},
]

VIEWS = [
    ("mixer", "mixer"),
    ("canal", "canal"),
    ("retornos", "retornos"),
    ("eq_saida", "eq_saida"),
    ("grupos", "grupos"),
]

class CDPClient:
    def __init__(self, ws_url: str):
        self.ws_url = ws_url
        self.ws = None
        self._msg_id = 0

    async def connect(self):
        self.ws = await websockets.connect(self.ws_url, max_size=20 * 1024 * 1024)

    async def send_cmd(self, method: str, params: dict = None) -> dict:
        self._msg_id += 1
        cid = self._msg_id
        payload = {"id": cid, "method": method, "params": params or {}}
        await self.ws.send(json.dumps(payload))
        while True:
            raw = await self.ws.recv()
            msg = json.loads(raw)
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"Erro CDP {method}: {msg['error']}")
                return msg.get("result", {})

    async def close(self):
        if self.ws:
            await self.ws.close()

async def main():
    DIR_TELAS.mkdir(parents=True, exist_ok=True)

    # 1. Backup e ajuste temporário do config.json
    print("[1/5] Configurando ambiente local (127.0.0.1)...")
    config_original = ARQ_CONFIG.read_text(encoding="utf-8")
    cfg_data = json.loads(config_original)
    cfg_data["mesa"]["ip"] = "127.0.0.1"
    cfg_data["mesa"]["porta"] = 8088
    ARQ_CONFIG.write_text(json.dumps(cfg_data, indent=2), encoding="utf-8")

    user_data = tempfile.mkdtemp()
    proc_simulador = None
    proc_api = None
    proc_chrome = None
    cdp = None

    try:
        # 2. Inicia o Simulador da Mesa
        print("[2/5] Iniciando Simulador da mesa AXIOS 24S em 127.0.0.1:8088...")
        cmd_sim = [PYTHON_EXE, "-m", "painel.servidor.simulador", "--porta", "8088"]
        proc_simulador = subprocess.Popen(
            cmd_sim,
            cwd=str(DIR_PAINEL.parent),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        time.sleep(1.5)

        # 3. Inicia o Servidor FastAPI
        print("[3/5] Iniciando Servidor FastAPI em 127.0.0.1:8000...")
        cmd_api = [
            PYTHON_EXE,
            "-m",
            "uvicorn",
            "painel.servidor.api:app",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
            "--log-level",
            "warning",
        ]
        proc_api = subprocess.Popen(
            cmd_api,
            cwd=str(DIR_PAINEL.parent),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        time.sleep(2.5)

        # 4. Inicia Google Chrome Headless com porta de depuração CDP
        print("[4/5] Iniciando Google Chrome headless com CDP...")
        cmd_chrome = [
            CHROME_PATH,
            "--headless=new",
            "--remote-debugging-port=9222",
            f"--user-data-dir={user_data}",
            "--disable-gpu",
            "--no-first-run",
            "--hide-scrollbars",
            "about:blank",
        ]
        proc_chrome = subprocess.Popen(cmd_chrome)
        time.sleep(2.0)

        # Localiza o endpoint WebSocket do Chrome
        with urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5) as r:
            targets = json.loads(r.read().decode())
        page_target = next((t for t in targets if t.get("type") == "page"), None)
        if not page_target:
            raise RuntimeError("Nenhuma página encontrada no Chrome CDP")
        ws_url = page_target["webSocketDebuggerUrl"]

        cdp = CDPClient(ws_url)
        await cdp.connect()

        await cdp.send_cmd("Page.enable")
        await cdp.send_cmd("Runtime.enable")
        await cdp.send_cmd("DOM.enable")

        # Define viewport inicial 1440x900
        await cdp.send_cmd(
            "Emulation.setDeviceMetricsOverride",
            {"width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False},
        )

        print("[5/5] Navegando para http://127.0.0.1:8000/ e autenticando...")
        await cdp.send_cmd("Page.navigate", {"url": "http://127.0.0.1:8000/"})
        await asyncio.sleep(2.0)

        # Autentica via PIN e inicia a sessão
        js_login = """
        (async () => {
            const resp = await fetch('/api/login', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ pin: __PIN__ })
            });
            if (resp.ok) {
                const loginEl = document.getElementById('tela-login-pin');
                if (loginEl) loginEl.classList.add('oculto');
                iniciarSessaoPainel();
                return true;
            }
            return false;
        })()
        """
        # O PIN nunca fica escrito no script (o repositório é público): vem da variável de ambiente PAINEL_PIN.
        js_login = js_login.replace("__PIN__", json.dumps(os.environ.get("PAINEL_PIN", "")))
        login_res = await cdp.send_cmd(
            "Runtime.evaluate",
            {"expression": js_login, "awaitPromise": True, "returnByValue": True},
        )
        print("Autenticação:", login_res.get("result", {}).get("value"))
        await asyncio.sleep(2.0)  # Aguarda sincronização do WebSocket

        # Captura cada uma das telas nas 3 resoluções
        for res in RESOLUCOES:
            w = res["width"]
            h = res["height"]
            nome_res = res["nome"]
            mobile = res["mobile"]

            print(f"\n--- Resolução: {w}x{h} ({nome_res}px) ---")
            await cdp.send_cmd(
                "Emulation.setDeviceMetricsOverride",
                {"width": w, "height": h, "deviceScaleFactor": 1, "mobile": mobile},
            )
            # Aciona reflow de CSS e redimensionamento no app.js
            await cdp.send_cmd(
                "Runtime.evaluate",
                {"expression": "window.dispatchEvent(new Event('resize')); atualizarVisibilidadeAbas();"},
            )
            await asyncio.sleep(0.5)

            for arquivo_prefixo, view_nome in VIEWS:
                print(f"  Capturando {view_nome} @ {nome_res}px...")
                if view_nome == "canal":
                    js_view = "mudarView('canal'); abrirTelaCanal(1);"
                else:
                    js_view = f"mudarView('{view_nome}');"

                await cdp.send_cmd("Runtime.evaluate", {"expression": js_view})
                await asyncio.sleep(0.6)  # aguarda render e animações

                screenshot = await cdp.send_cmd(
                    "Page.captureScreenshot",
                    {"format": "png", "captureBeyondViewport": False},
                )
                img_bytes = base64.b64decode(screenshot["data"])
                nome_arq = f"{arquivo_prefixo}_{nome_res}.png"
                caminho_arq = DIR_TELAS / nome_arq
                caminho_arq.write_bytes(img_bytes)
                print(f"  -> Salvo: {caminho_arq.name} ({len(img_bytes)} bytes)")

        print("\nTodas as 15 capturas foram geradas com sucesso!")

    finally:
        # Encerramento limpo de todos os processos
        print("\nFinalizando processos...")
        if cdp:
            try:
                await cdp.close()
            except Exception:
                pass
        if proc_chrome:
            proc_chrome.terminate()
            try:
                proc_chrome.wait(timeout=3)
            except Exception:
                proc_chrome.kill()
        if proc_api:
            proc_api.terminate()
            try:
                proc_api.wait(timeout=3)
            except Exception:
                proc_api.kill()
        if proc_simulador:
            proc_simulador.terminate()
            try:
                proc_simulador.wait(timeout=3)
            except Exception:
                proc_simulador.kill()

        shutil.rmtree(user_data, ignore_errors=True)

        # Restaura config.json exatamente
        ARQ_CONFIG.write_text(config_original, encoding="utf-8")
        print("Restaurado config.json original.")

if __name__ == "__main__":
    asyncio.run(main())
