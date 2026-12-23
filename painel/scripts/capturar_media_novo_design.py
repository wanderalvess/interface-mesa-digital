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
from PIL import Image
import websockets

DIR_PROJETO = Path(r"C:\Users\wande\IdeaProjects\interface-mesa-digital")
DIR_PAINEL = DIR_PROJETO / "painel"
DIR_DESTINO = Path(r"C:\Users\wande\.gemini\antigravity\brain\e482c818-734c-4e58-b56a-aaa431cd27db\media_screenshots")
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PYTHON_EXE = str(DIR_PAINEL / ".venv" / "Scripts" / "python.exe")

DIR_DESTINO.mkdir(parents=True, exist_ok=True)

class CDPClient:
    def __init__(self, ws_url: str):
        self.ws_url = ws_url
        self.ws = None
        self._msg_id = 0

    async def connect(self):
        self.ws = await websockets.connect(self.ws_url, max_size=25 * 1024 * 1024)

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
    print("Iniciando captura do novo design de Mídia...")
    user_data = tempfile.mkdtemp()
    
    # 1. Inicia Simulador da Mesa na 8088
    cmd_sim = [PYTHON_EXE, "-m", "painel.servidor.simulador", "--porta", "8088"]
    proc_sim = subprocess.Popen(cmd_sim, cwd=str(DIR_PROJETO), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)

    # 2. Inicia FastAPI na 8000
    cmd_api = [PYTHON_EXE, "-m", "uvicorn", "painel.servidor.api:app", "--host", "127.0.0.1", "--port", "8000", "--log-level", "warning"]
    proc_api = subprocess.Popen(cmd_api, cwd=str(DIR_PROJETO), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(2.5)

    # 3. Inicia Chrome Headless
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

    try:
        with urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5) as r:
            targets = json.loads(r.read().decode())
        page_target = next((t for t in targets if t.get("type") == "page"), None)
        ws_url = page_target["webSocketDebuggerUrl"]

        cdp = CDPClient(ws_url)
        await cdp.connect()

        await cdp.send_cmd("Page.enable")
        await cdp.send_cmd("Runtime.enable")
        await cdp.send_cmd("DOM.enable")

        print("Navegando para http://127.0.0.1:8000/...")
        await cdp.send_cmd("Page.navigate", {"url": "http://127.0.0.1:8000/"})
        await asyncio.sleep(2.0)

        # Autentica com o PIN da variável de ambiente PAINEL_PIN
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
                if (typeof iniciarSessaoPainel === 'function') iniciarSessaoPainel();
                return true;
            }
            return false;
        })()
        """
        # O PIN nunca fica escrito no script (o repositório é público): vem da variável de ambiente PAINEL_PIN.
        js_login = js_login.replace("__PIN__", json.dumps(os.environ.get("PAINEL_PIN", "")))
        await cdp.send_cmd("Runtime.evaluate", {"expression": js_login, "awaitPromise": True})
        await asyncio.sleep(2.0)

        # Força remoção de overlay se houver e abre a view de mídia
        js_abrir_media = """
        (() => {
            const overlay = document.getElementById('overlay-desconectado');
            if (overlay) overlay.classList.add('oculto');
            if (typeof mudarView === 'function') mudarView('media');
        })()
        """
        await cdp.send_cmd("Runtime.evaluate", {"expression": js_abrir_media})
        await asyncio.sleep(1.0)

        modos = [
            ("player", "Player USB", "novo_media_player"),
            ("gravador", "Gravador Estéreo", "novo_media_gravador"),
            ("bluetooth", "Bluetooth", "novo_media_bluetooth"),
            ("coax", "Coaxial S/PDIF", "novo_media_coax"),
        ]

        # ── CAPTURA DESKTOP (1280x800) ──
        print("Capturando em Desktop (1280x800)...")
        await cdp.send_cmd("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
        await cdp.send_cmd("Runtime.evaluate", {"expression": "window.dispatchEvent(new Event('resize')); mudarView('media');"})
        await asyncio.sleep(0.5)

        desktop_imgs = []
        for modo_id, nome_modo, prefixo in modos:
            print(f"  Modo: {nome_modo}...")
            js_troca = f"""
            (() => {{
                estado.mediaModo = '{modo_id}';
                if (typeof atualizarViewMedia === 'function') atualizarViewMedia();
            }})()
            """
            await cdp.send_cmd("Runtime.evaluate", {"expression": js_troca})
            await asyncio.sleep(0.6)

            shot = await cdp.send_cmd("Page.captureScreenshot", {"format": "png"})
            dados = base64.b64decode(shot["data"])
            arq_nome = f"{prefixo}_desktop.png"
            caminho = DIR_DESTINO / arq_nome
            caminho.write_bytes(dados)
            desktop_imgs.append(caminho)

        # ── CAPTURA MOBILE (390x844) ──
        print("Capturando em Mobile (390x844)...")
        await cdp.send_cmd("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True})
        await cdp.send_cmd("Runtime.evaluate", {"expression": "window.dispatchEvent(new Event('resize')); mudarView('media');"})
        await asyncio.sleep(0.5)

        mobile_imgs = []
        for modo_id, nome_modo, prefixo in modos:
            print(f"  Modo Mobile: {nome_modo}...")
            js_troca = f"""
            (() => {{
                estado.mediaModo = '{modo_id}';
                if (typeof atualizarViewMedia === 'function') atualizarViewMedia();
            }})()
            """
            await cdp.send_cmd("Runtime.evaluate", {"expression": js_troca})
            await asyncio.sleep(0.6)

            shot = await cdp.send_cmd("Page.captureScreenshot", {"format": "png"})
            dados = base64.b64decode(shot["data"])
            arq_nome = f"{prefixo}_mobile.png"
            caminho = DIR_DESTINO / arq_nome
            caminho.write_bytes(dados)
            mobile_imgs.append(caminho)

        await cdp.close()

        # ── GERAÇÃO DOS GIFS ANIMADOS COM PILLOW ──
        print("Gerando GIFs animados com Pillow...")
        def criar_gif(lista_caminhos, nome_saida, duracao=1800):
            quadros = []
            for p in lista_caminhos:
                im = Image.open(p).convert("RGBA")
                bg = Image.new("RGB", im.size, (15, 19, 24))
                bg.paste(im, mask=im.split()[3])
                quadros.append(bg)
            saida = DIR_DESTINO / nome_saida
            quadros[0].save(saida, save_all=True, append_images=quadros[1:], duration=duracao, loop=0, optimize=True)
            print(f"  GIF salvo: {saida} ({saida.stat().st_size} bytes)")

        criar_gif(desktop_imgs, "novo_media_desktop.gif", 1800)
        criar_gif(mobile_imgs, "novo_media_mobile.gif", 1800)

        print("Capturas e GIFs gerados com sucesso!")

    finally:
        for p in [proc_chrome, proc_api, proc_sim]:
            if p:
                p.terminate()
                try:
                    p.wait(timeout=3)
                except Exception:
                    p.kill()
        shutil.rmtree(user_data, ignore_errors=True)

if __name__ == "__main__":
    asyncio.run(main())
