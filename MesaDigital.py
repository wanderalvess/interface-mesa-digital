"""Mesa Digital AXIOS 24S — Aplicativo Desktop e Servidor de Rede.

Inicia o servidor FastAPI (ouvindo em 0.0.0.0:8000 para acesso de celulares e tablets via Wi-Fi),
o ícone na bandeja do sistema (System Tray) e a janela nativa para o operador no computador.
"""

from __future__ import annotations

import argparse
import os
import socket
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
from pathlib import Path
from typing import Optional

# Configuração de caminhos base
if getattr(sys, "frozen", False):
    DIR_RAIZ = Path(sys.executable).resolve().parent
else:
    DIR_RAIZ = Path(__file__).resolve().parent

DIR_PAINEL = DIR_RAIZ / "painel"
DIR_WEB = DIR_PAINEL / "web"
CAMINHO_ICONE_ICO = DIR_WEB / "icone.ico"
CAMINHO_ICONE_PNG = DIR_WEB / "icone.png"

# Imports internos
from painel.servidor.autostart import (
    definir_iniciar_com_windows,
    esta_configurado_iniciar_com_windows,
    obter_ips_locais_rede,
)

# Estado global da aplicação desktop
janela_webview = None
tray_icon = None
servidor_uvicorn = None
fechando_totalmente = False
erro_servidor: Optional[str] = None


def copiar_para_clipboard(texto: str) -> None:
    """Copia um texto para a área de transferência do Windows sem janelas extras."""
    try:
        subprocess.run(
            ["clip"],
            input=texto.encode("utf-8"),
            check=True,
            creationflags=0x08000000 if sys.platform == "win32" else 0,
        )
    except Exception as e:
        print(f"Erro ao copiar para clipboard: {e}")


def obter_url_movel() -> str:
    """Retorna a URL formatada para celulares na rede local."""
    from painel.servidor.api import carregar_config
    cfg_web = carregar_config().get("servidor_web", {})
    ssl_key = cfg_web.get("ssl_keyfile")
    ssl_cert = cfg_web.get("ssl_certfile")
    proto = "https" if (ssl_key and ssl_cert and Path(ssl_key).exists() and Path(ssl_cert).exists()) else "http"
    ips = obter_ips_locais_rede()
    ip = ips[0] if ips else "localhost"
    return f"{proto}://{ip}:8000"


def rodar_servidor_uvicorn(host: str = "0.0.0.0", port: int = 8000) -> None:
    """Inicia o servidor Uvicorn em uma thread dedicada em segundo plano."""
    global servidor_uvicorn, erro_servidor
    try:
        import uvicorn
        from painel.servidor.api import app, carregar_config

        cfg_web = carregar_config().get("servidor_web", {})
        ssl_key = cfg_web.get("ssl_keyfile")
        ssl_cert = cfg_web.get("ssl_certfile")

        # Com --noconsole nao existe stdout/stderr: o uvicorn quebra ao configurar o log.
        # Usa log_config=None para nao depender de console.
        kwargs = {
            "host": host,
            "port": port,
            "log_level": "warning",
            "access_log": False,  # o endereço do WebSocket leva o token da sessão: não vai para log nenhum
            "log_config": None,
            "server_header": False,  # não anuncia qual programa de servidor está por trás do painel
        }
        if ssl_key and ssl_cert and Path(ssl_key).exists() and Path(ssl_cert).exists():
            kwargs["ssl_keyfile"] = str(Path(ssl_key).resolve())
            kwargs["ssl_certfile"] = str(Path(ssl_cert).resolve())

        config = uvicorn.Config(app, **kwargs)
        servidor_uvicorn = uvicorn.Server(config)
        servidor_uvicorn.run()
    except BaseException:
        erro_servidor = traceback.format_exc()
        try:
            (DIR_RAIZ / "mesa_digital_erro.log").write_text(erro_servidor, encoding="utf-8")
        except Exception:
            pass
        print(erro_servidor)


def aguardar_servidor(port: int, timeout: float = 20.0) -> bool:
    """Espera a porta aceitar conexoes. Retorna False se o servidor morreu ou estourou o tempo."""
    limite = time.time() + timeout
    while time.time() < limite:
        if erro_servidor:
            return False
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                return True
        except OSError:
            time.sleep(0.2)
    return False


def mostrar_falha_servidor(port: int) -> None:
    """Registra e exibe o motivo de o servidor nao ter subido (sem console no .exe)."""
    motivo = erro_servidor or f"O servidor nao respondeu na porta {port} (porta em uso?)."
    try:
        (DIR_RAIZ / "mesa_digital_erro.log").write_text(motivo, encoding="utf-8")
    except Exception:
        pass
    if sys.platform == "win32":
        import ctypes

        ctypes.windll.user32.MessageBoxW(
            0,
            f"Nao foi possivel iniciar o servidor.\n\n{motivo[-600:]}\n\nDetalhes em mesa_digital_erro.log",
            "Mesa Digital AXIOS 24S",
            0x10,
        )


ABERTURA_MIN_SEG = 3.2

_ABERTURA_HTML = """<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Mesa Digital</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:#0b0e14;color:#e8ecf4;
  font-family:"Segoe UI",system-ui,sans-serif;cursor:default;user-select:none}
body{display:flex;align-items:center;justify-content:center;transition:opacity .45s ease;
  background:radial-gradient(ellipse at 50% 38%,#1a2233 0%,#0b0e14 68%)}
body.saindo{opacity:0}
.cena{text-align:center;width:min(440px,86vw)}
.faders{display:flex;justify-content:center;align-items:flex-end;gap:9px;height:92px;margin-bottom:30px}
.faders i{display:block;width:9px;border-radius:5px;background:linear-gradient(180deg,#38e1ff,#1b7cff);
  box-shadow:0 0 18px rgba(56,225,255,.45);height:20px;animation:sobe 1.5s ease-in-out infinite}
.faders i:nth-child(1){animation-delay:-.1s}.faders i:nth-child(2){animation-delay:-.4s}
.faders i:nth-child(3){animation-delay:-.7s}.faders i:nth-child(4){animation-delay:-1s}
.faders i:nth-child(5){animation-delay:-.25s}.faders i:nth-child(6){animation-delay:-.55s}
.faders i:nth-child(7){animation-delay:-.85s}.faders i:nth-child(8){animation-delay:-1.15s}
.faders i:nth-child(9){animation-delay:-.05s}.faders i:nth-child(10){animation-delay:-.65s}
@keyframes sobe{0%,100%{height:16px;opacity:.55}50%{height:86px;opacity:1}}
h1{margin:0;font-size:34px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  opacity:0;transform:translateY(10px);animation:entra .9s .2s ease forwards}
.sub{margin:8px 0 34px;color:#38e1ff;font-size:14px;letter-spacing:.42em;text-transform:uppercase;
  opacity:0;animation:entra .9s .55s ease forwards}
.barra{height:3px;border-radius:3px;background:#1d2636;overflow:hidden;opacity:0;animation:entra .6s .9s ease forwards}
.barra span{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);
  background:linear-gradient(90deg,#1b7cff,#38e1ff);animation:carga 3.1s .9s cubic-bezier(.3,.6,.3,1) forwards}
.status{margin:16px 0 0;font-size:13px;color:#8c97ad;min-height:1.2em;opacity:0;animation:entra .6s 1s ease forwards}
.versao{position:fixed;bottom:16px;left:0;right:0;text-align:center;font-size:12px;color:#566077;letter-spacing:.08em}
@keyframes entra{to{opacity:1;transform:none}}
@keyframes carga{to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){.faders i{animation:none;height:50px}}
</style></head>
<body><div class="cena">
<div class="faders"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
<h1>Mesa Digital</h1><div class="sub">Duonn AXIOS 24S</div>
<div class="barra"><span></span></div>
<p class="status" id="st">Iniciando o servidor...</p></div>
<div class="versao">__VERSAO__</div>
<script>
var msgs=["Iniciando o servidor...","Preparando o painel...","Conectando a mesa...","Quase pronto..."],i=0;
setInterval(function(){i=Math.min(i+1,msgs.length-1);document.getElementById("st").textContent=msgs[i]},900);
</script></body></html>"""


def montar_html_abertura() -> str:
    try:
        from painel.servidor.versao import VERSAO

        versao = f"v{VERSAO}"
    except Exception:
        versao = ""
    return _ABERTURA_HTML.replace("__VERSAO__", versao)


def acao_abrir_painel(_icon=None, _item=None) -> None:
    """Restaura ou foca a janela nativa. Sem janela (modo navegador/servidor), abre no navegador."""
    global janela_webview
    if janela_webview is not None:
        try:
            janela_webview.show()
            janela_webview.restore()
        except Exception:
            pass
    else:
        webbrowser.open(f"http://localhost:{porta_atual}")


# ---------------------------------------------------------------------------
# Modo de abertura: janela / navegador / servidor
# ---------------------------------------------------------------------------
MODOS = ("janela", "navegador", "servidor")
ARQUIVO_MODO = DIR_RAIZ / "modo_abertura.txt"
porta_atual = 8000


def ler_modo_salvo() -> Optional[str]:
    try:
        modo = ARQUIVO_MODO.read_text(encoding="utf-8").strip()
        return modo if modo in MODOS else None
    except Exception:
        return None


def salvar_modo(modo: Optional[str]) -> None:
    try:
        if modo is None:
            ARQUIVO_MODO.unlink(missing_ok=True)
        else:
            ARQUIVO_MODO.write_text(modo, encoding="utf-8")
    except Exception:
        pass


def perguntar_modo() -> Optional[str]:
    """Janelinha de escolha. Retorna 'janela', 'navegador', 'servidor' ou None (fechou sem escolher)."""
    import tkinter as tk

    escolha: dict = {"modo": None}
    raiz = tk.Tk()
    raiz.title("Mesa Digital — Duonn AXIOS 24S")
    raiz.configure(bg="#0b0e14")
    raiz.resizable(False, False)
    try:
        if CAMINHO_ICONE_ICO.exists():
            raiz.iconbitmap(str(CAMINHO_ICONE_ICO))
    except Exception:
        pass
    largura, altura = 460, 430
    raiz.geometry(f"{largura}x{altura}+{(raiz.winfo_screenwidth() - largura) // 2}+{(raiz.winfo_screenheight() - altura) // 3}")

    tk.Label(raiz, text="Como deseja abrir a Mesa Digital?", bg="#0b0e14", fg="#e8ecf4",
             font=("Segoe UI", 14, "bold")).pack(pady=(22, 14))

    lembrar = tk.BooleanVar(value=False)

    def escolher(modo: str) -> None:
        escolha["modo"] = modo
        if lembrar.get():
            salvar_modo(modo)
        raiz.destroy()

    opcoes = (
        ("janela", "🖥️  Abrir no computador", "Janela própria do aplicativo"),
        ("navegador", "🌐  Abrir no navegador", "Usa o Chrome/Edge do computador"),
        ("servidor", "📡  Só deixar o servidor aberto", "Sem janela: celulares e tablets acessam pela rede"),
    )
    for modo, titulo, detalhe in opcoes:
        quadro = tk.Frame(raiz, bg="#1d2636", cursor="hand2")
        quadro.pack(fill="x", padx=28, pady=5)
        t = tk.Label(quadro, text=titulo, bg="#1d2636", fg="#ffffff", font=("Segoe UI", 12, "bold"), anchor="w")
        d = tk.Label(quadro, text=detalhe, bg="#1d2636", fg="#8c97ad", font=("Segoe UI", 9), anchor="w")
        t.pack(fill="x", padx=14, pady=(9, 0))
        d.pack(fill="x", padx=14, pady=(0, 9))
        for w in (quadro, t, d):
            w.bind("<Button-1>", lambda _e, m=modo: escolher(m))
            w.bind("<Enter>", lambda _e, q=quadro, a=t, b=d: [x.configure(bg="#27344d") for x in (q, a, b)])
            w.bind("<Leave>", lambda _e, q=quadro, a=t, b=d: [x.configure(bg="#1d2636") for x in (q, a, b)])

    tk.Checkbutton(raiz, text="Lembrar minha escolha (não perguntar de novo)", variable=lembrar,
                   bg="#0b0e14", fg="#c5cde0", selectcolor="#1d2636", activebackground="#0b0e14",
                   activeforeground="#ffffff", font=("Segoe UI", 10)).pack(pady=(14, 4))
    tk.Label(raiz, text="Dá para mudar depois pelo ícone na bandeja do Windows.", bg="#0b0e14", fg="#566077",
             font=("Segoe UI", 9)).pack()
    raiz.mainloop()
    return escolha["modo"]


_handles_instancia: list = []


def outra_instancia_rodando() -> bool:
    """True se a Mesa Digital ja esta aberta (e pede para ela mostrar a janela)."""
    if sys.platform != "win32":
        return False
    import ctypes
    from ctypes import wintypes

    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateMutexW.restype = wintypes.HANDLE
    k32.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
    k32.OpenEventW.restype = wintypes.HANDLE
    k32.OpenEventW.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.LPCWSTR]
    k32.SetEvent.argtypes = [wintypes.HANDLE]
    h = k32.CreateMutexW(None, False, "Local\\MesaDigitalAxios24S_Instancia")
    if ctypes.get_last_error() != 183:  # 183 = ERROR_ALREADY_EXISTS
        _handles_instancia.append(h)
        return False
    ev = k32.OpenEventW(0x0002, False, "Local\\MesaDigitalAxios24S_Mostrar")
    if ev:
        k32.SetEvent(ev)
    return True


def escutar_pedidos_para_mostrar() -> None:
    """Thread: quando uma 2a execucao pede, mostra a janela (ou abre o navegador)."""
    if sys.platform != "win32":
        return
    import ctypes
    from ctypes import wintypes

    k32 = ctypes.windll.kernel32
    k32.CreateEventW.restype = wintypes.HANDLE
    k32.CreateEventW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.BOOL, wintypes.LPCWSTR]
    k32.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    ev = k32.CreateEventW(None, False, False, "Local\\MesaDigitalAxios24S_Mostrar")
    _handles_instancia.append(ev)
    while not fechando_totalmente:
        if k32.WaitForSingleObject(ev, 1000) == 0:
            acao_abrir_painel()


def acao_trocar_modo(_icon=None, _item=None) -> None:
    """Esquece o modo salvo: na proxima abertura a pergunta aparece de novo."""
    salvar_modo(None)
    if tray_icon is not None:
        try:
            tray_icon.notify("Na próxima vez que abrir a Mesa Digital, você poderá escolher o modo de abertura.",
                             title="Mesa Digital AXIOS 24S")
        except Exception:
            pass


def acao_copiar_link_celular(_icon=None, _item=None) -> None:
    """Copia a URL de acesso móvel e exibe notificação."""
    url = obter_url_movel()
    copiar_para_clipboard(url)
    if tray_icon is not None:
        try:
            tray_icon.notify(
                f"Link copiado: {url}\nEnvie para os músicos conectarem no Wi-Fi.",
                title="Mesa Digital AXIOS 24S",
            )
        except Exception:
            pass


def acao_alternar_iniciar_com_windows(_icon=None, _item=None) -> None:
    """Alterna a configuração de iniciar junto com o Windows."""
    atual = esta_configurado_iniciar_com_windows()
    novo = not atual
    definir_iniciar_com_windows(novo)
    if tray_icon is not None:
        try:
            status_txt = "Ativada" if novo else "Desativada"
            tray_icon.notify(
                f"Inicialização automática com o Windows: {status_txt}.",
                title="Mesa Digital AXIOS 24S",
            )
        except Exception:
            pass


def acao_abrir_navegador(_icon=None, _item=None) -> None:
    """Abre o painel no navegador padrão do computador."""
    webbrowser.open("http://localhost:8000")


def acao_sair_totalmente(_icon=None, _item=None) -> None:
    """Encerra a aplicação completamente (janela, bandeja e servidor)."""
    global fechando_totalmente, janela_webview, tray_icon, servidor_uvicorn
    fechando_totalmente = True

    if tray_icon is not None:
        try:
            tray_icon.stop()
        except Exception:
            pass

    if janela_webview is not None:
        try:
            janela_webview.destroy()
        except Exception:
            pass

    if servidor_uvicorn is not None:
        servidor_uvicorn.should_exit = True


def iniciar_bandeja_sistema(iniciado_minimizado: bool = False) -> None:
    """Cria e roda o ícone na bandeja do sistema (System Tray)."""
    global tray_icon
    import pystray
    from PIL import Image

    if CAMINHO_ICONE_PNG.exists():
        icone_img = Image.open(CAMINHO_ICONE_PNG)
    else:
        # Fallback se não encontrar o arquivo
        icone_img = Image.new("RGBA", (64, 64), (0, 200, 255, 255))

    url_movel = obter_url_movel()

    def get_rotulo_autostart(_item):
        return "Iniciar com o Windows"

    def get_estado_autostart(_item):
        return esta_configurado_iniciar_com_windows()

    menu = pystray.Menu(
        pystray.MenuItem("🎛️ Abrir Painel Principal", acao_abrir_painel, default=True),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem(f"📱 Copiar Link Celular ({url_movel})", acao_copiar_link_celular),
        pystray.MenuItem(get_rotulo_autostart, acao_alternar_iniciar_com_windows, checked=get_estado_autostart),
        pystray.MenuItem("🌐 Abrir no Navegador Externo", acao_abrir_navegador),
        pystray.MenuItem("⚙️ Trocar modo de abertura", acao_trocar_modo),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("❌ Sair da Mesa Digital", acao_sair_totalmente),
    )

    tray_icon = pystray.Icon(
        "MesaDigitalAxios",
        icone_img,
        title="Mesa Digital Duonn AXIOS 24S",
        menu=menu,
    )

    tray_icon.run_detached()

    if iniciado_minimizado:
        time.sleep(0.5)
        try:
            tray_icon.notify(
                f"Servidor ativo em segundo plano!\nCelulares/Tablets: {url_movel}",
                title="Mesa Digital AXIOS 24S",
            )
        except Exception:
            pass


def main():
    parser = argparse.ArgumentParser(description="Mesa Digital AXIOS 24S — Desktop & Servidor")
    parser.add_argument("--minimized", "--tray", "-m", action="store_true", help="Inicia minimizado na bandeja do sistema.")
    parser.add_argument("--browser", "-b", action="store_true", help="Abre no navegador padrão em vez de abrir janela nativa.")
    parser.add_argument("--janela", action="store_true", help="Abre na janela do aplicativo.")
    parser.add_argument("--servidor", action="store_true", help="Só deixa o servidor aberto (sem janela e sem navegador).")
    parser.add_argument("--perguntar", action="store_true", help="Pergunta o modo de abertura (ignora o modo salvo).")
    parser.add_argument("--port", type=int, default=8000, help="Porta do servidor (padrão: 8000).")
    args = parser.parse_args()

    global porta_atual
    porta_atual = args.port

    # Ja aberta? Pede para a instancia existente aparecer e sai (evita 2 servidores brigando pela porta).
    if outra_instancia_rodando():
        return

    # Modo de abertura: argumento > modo salvo > pergunta ao usuario.
    if args.browser:
        modo = "navegador"
    elif args.servidor:
        modo = "servidor"
    elif args.janela:
        modo = "janela"
    elif args.minimized:
        # Iniciado com o Windows: nunca abre navegador sozinho; respeita quem escolheu navegador/servidor.
        modo = "servidor" if ler_modo_salvo() in ("navegador", "servidor") else "janela"
    else:
        modo = None if args.perguntar else ler_modo_salvo()
        if modo is None:
            try:
                modo = perguntar_modo()
            except Exception:
                modo = "janela"
            if modo is None:  # fechou a janelinha sem escolher
                return
    args.browser = modo in ("navegador", "servidor")
    args.minimized = args.minimized or modo == "servidor"

    # 1. Inicia o servidor FastAPI em segundo plano
    t_servidor = threading.Thread(target=rodar_servidor_uvicorn, kwargs={"port": args.port}, daemon=True)
    t_servidor.start()
    threading.Thread(target=escutar_pedidos_para_mostrar, daemon=True).start()

    url_local = f"http://localhost:{args.port}"
    modo_janela = not args.browser

    # Aguarda o servidor subir (antes era um sleep fixo, curto demais no .exe).
    # No modo janela a espera acontece atras da tela de abertura.
    if not modo_janela and not aguardar_servidor(args.port):
        mostrar_falha_servidor(args.port)
        return

    url_movel = obter_url_movel()

    print("=" * 65)
    print("  MESA DIGITAL DUONN AXIOS 24S — SISTEMA INICIADO")
    print(f"  • Acesso no computador (local): {url_local}")
    print(f"  • Acesso para Celulares e Tablets (Wi-Fi): {url_movel}")
    print("  • Ícone ativo na bandeja do sistema ao lado do relógio do Windows.")
    print("=" * 65)

    # 2. Inicia o ícone na bandeja do sistema
    try:
        iniciar_bandeja_sistema(iniciado_minimizado=args.minimized)
    except Exception as erro:
        print(f"[AVISO] Bandeja do sistema indisponivel: {erro}")

    # 3. Modo apenas navegador
    if args.browser:
        if not args.minimized:
            webbrowser.open(url_local)
        # Mantém processo vivo
        try:
            while not fechando_totalmente:
                time.sleep(0.5)
        except KeyboardInterrupt:
            acao_sair_totalmente()
        return

    # 4. Modo Desktop Nativo (WebView2)
    import webview

    global janela_webview

    def ao_fechar_janela():
        """Quando o usuário clica no 'X', minimiza para a bandeja para não derrubar os celulares."""
        if not fechando_totalmente:
            if janela_webview is not None:
                janela_webview.hide()
                if tray_icon is not None:
                    try:
                        tray_icon.notify(
                            "O aplicativo continua rodando na bandeja para os celulares e tablets.\nPara fechar de vez, clique com o botão direito no ícone e selecione 'Sair'.",
                            title="Mesa Digital AXIOS 24S",
                        )
                    except Exception:
                        pass
                return False  # Cancela a destruição da janela
        return True

    janela_webview = webview.create_window(
        title="Mesa Digital — Duonn AXIOS 24S",
        html=montar_html_abertura(),
        width=1280,
        height=820,
        min_size=(1024, 600),
        background_color="#0b0e14",
    )

    janela_webview.events.closing += ao_fechar_janela

    def carregar_painel():
        """Roda em segundo plano: mantem a abertura na tela, espera o servidor e entra no painel."""
        inicio = time.time()
        ok = aguardar_servidor(args.port)
        # Abertura visivel por um tempo minimo para dar tempo de ver (e nao "piscar").
        restante = ABERTURA_MIN_SEG - (time.time() - inicio)
        if restante > 0:
            time.sleep(restante)
        if not ok:
            mostrar_falha_servidor(args.port)
            acao_sair_totalmente()
            return
        try:
            janela_webview.evaluate_js("document.body.classList.add('saindo')")
            time.sleep(0.45)
        except Exception:
            pass
        janela_webview.load_url(url_local)

    # Inicia o loop da interface gráfica
    try:
        # Se foi iniciado minimizado com o Windows, esconde a janela logo após inicializar
        if args.minimized:
            def esconder_inicial():
                time.sleep(0.2)
                if janela_webview is not None:
                    janela_webview.hide()

            threading.Thread(target=esconder_inicial, daemon=True).start()

        webview.start(carregar_painel, icon=str(CAMINHO_ICONE_ICO) if CAMINHO_ICONE_ICO.exists() else None)
    except KeyboardInterrupt:
        pass
    except Exception as erro:
        # Janela nativa indisponivel (ex.: pythonnet/WebView2 bloqueado pelo Windows).
        # Cai para o navegador padrao e mantem o servidor + bandeja vivos.
        print(f"[AVISO] Janela nativa falhou ({erro}). Abrindo no navegador padrao.")
        if not args.minimized:
            webbrowser.open(url_local)
        try:
            while not fechando_totalmente:
                time.sleep(0.5)
        except KeyboardInterrupt:
            pass
    finally:
        acao_sair_totalmente()


if __name__ == "__main__":
    main()
