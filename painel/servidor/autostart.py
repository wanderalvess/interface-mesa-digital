"""Gerenciamento de inicialização automática com o Windows e descoberta de IPs de rede.

Permite que o aplicativo e o servidor da Mesa Digital iniciem junto
com o sistema operacional em segundo plano, garantindo que celulares
e tablets dos músicos tenham acesso imediato sem precisar de intervenção manual.
"""

from __future__ import annotations

import os
import socket
import sys
from pathlib import Path
from typing import List, Optional

NOME_CHAVE_REGISTRO = "MesaDigitalAxios24S"
CAMINHO_REGISTRO = r"Software\Microsoft\Windows\CurrentVersion\Run"


def obter_ips_locais_rede() -> List[str]:
    """Retorna lista com todos os IPs IPv4 válidos das interfaces de rede locais (Wi-Fi, Ethernet)."""
    ips = set()
    # Método 1: conectar socket UDP para fora (não envia pacotes reais, apenas resolve a rota padrão)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip_padrao = s.getsockname()[0]
        s.close()
        if not ip_padrao.startswith("127."):
            ips.add(ip_padrao)
    except Exception:
        pass

    # Método 2: gethostbyname_ex para varrer todas as placas de rede
    try:
        _, _, ip_list = socket.gethostbyname_ex(socket.gethostname())
        for ip in ip_list:
            if not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
    except Exception:
        pass

    # Ordena colocando prioridade para faixas residenciais/comuns (192.168.x.x, 10.x.x.x)
    lista = list(ips)
    lista.sort(key=lambda x: (not x.startswith("192.168."), not x.startswith("10."), x))
    return lista


def esta_configurado_iniciar_com_windows() -> bool:
    """Verifica se a inicialização com o Windows está habilitada no Registro."""
    if sys.platform != "win32":
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, CAMINHO_REGISTRO, 0, winreg.KEY_READ) as key:
            valor, _ = winreg.QueryValueEx(key, NOME_CHAVE_REGISTRO)
            return bool(valor)
    except FileNotFoundError:
        return False
    except Exception:
        return False


def obter_comando_execucao() -> str:
    """Gera o comando adequado para execução em segundo plano ao ligar o PC."""
    if getattr(sys, "frozen", False):
        # Executável compilado (.exe)
        exe_path = Path(sys.executable).resolve()
        return f'"{exe_path}" --minimized'
    else:
        # Modo de desenvolvimento Python
        raiz = Path(__file__).resolve().parent.parent.parent
        script = raiz / "MesaDigital.py"
        python_exe = Path(sys.executable).resolve()
        # Se existir pythonw.exe (sem janela preta de console), preferir ele
        pythonw = python_exe.parent / "pythonw.exe"
        executavel = pythonw if pythonw.exists() else python_exe
        return f'"{executavel}" "{script}" --minimized'


def definir_iniciar_com_windows(ativar: bool) -> bool:
    """Ativa ou desativa a inicialização com o Windows."""
    if sys.platform != "win32":
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, CAMINHO_REGISTRO, 0, winreg.KEY_SET_VALUE) as key:
            if ativar:
                comando = obter_comando_execucao()
                winreg.SetValueEx(key, NOME_CHAVE_REGISTRO, 0, winreg.REG_SZ, comando)
            else:
                try:
                    winreg.DeleteValue(key, NOME_CHAVE_REGISTRO)
                except FileNotFoundError:
                    pass
        return True
    except Exception as e:
        print(f"Erro ao atualizar registro do Windows: {e}")
        return False
