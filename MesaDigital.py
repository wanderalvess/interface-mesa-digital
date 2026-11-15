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
    ips = obter_ips_locais_rede()
    ip = ips[0] if ips else "localhost"
    return f"http://{ip}:8000"


def rodar_servidor_uvicorn(host: str = "0.0.0.0", port: int = 8000) -> None:
    """Inicia o servidor Uvicorn em uma thread dedicada em segundo plano."""
    global servidor_uvicorn, erro_servidor
    try:
        import uvicorn
        from painel.servidor.api import app

        # Com --noconsole nao existe stdout/stderr: o uvicorn quebra ao configurar o log.
        # Usa log_config=None para nao depender de console.
        config = uvicorn.Config(
            app,
            host=host,
            port=port,
            log_level="warning",
            access_log=False,
            log_config=None,
        )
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


def acao_abrir_painel(_icon=None, _item=None) -> None:
    """Restaura ou foca a janela nativa do aplicativo."""
    global janela_webview
    if janela_webview is not None:
        try:
            janela_webview.show()
            janela_webview.restore()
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
    parser.add_argument("--port", type=int, default=8000, help="Porta do servidor (padrão: 8000).")
    args = parser.parse_args()

    # 1. Inicia o servidor FastAPI em segundo plano
    t_servidor = threading.Thread(target=rodar_servidor_uvicorn, kwargs={"port": args.port}, daemon=True)
    t_servidor.start()

    # Aguarda o servidor subir (antes era um sleep fixo, curto demais no .exe)
    if not aguardar_servidor(args.port):
        motivo = erro_servidor or f"O servidor nao respondeu na porta {args.port} (porta em uso?)."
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
        return

    url_local = f"http://localhost:{args.port}"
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
        url=url_local,
        width=1280,
        height=820,
        min_size=(1024, 600),
        background_color="#12151c",
    )

    janela_webview.events.closing += ao_fechar_janela

    # Inicia o loop da interface gráfica
    try:
        # Se foi iniciado minimizado com o Windows, esconde a janela logo após inicializar
        if args.minimized:
            def esconder_inicial():
                time.sleep(0.2)
                if janela_webview is not None:
                    janela_webview.hide()

            threading.Thread(target=esconder_inicial, daemon=True).start()

        webview.start(icon=str(CAMINHO_ICONE_ICO) if CAMINHO_ICONE_ICO.exists() else None)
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
