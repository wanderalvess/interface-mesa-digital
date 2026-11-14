"""Cria atalho na Área de Trabalho do Windows para a Mesa Digital AXIOS 24S."""

import os
import sys
from pathlib import Path

DIR_RAIZ = Path(__file__).resolve().parent.parent
DIR_PAINEL = DIR_RAIZ / "painel"
DIR_VENV = DIR_PAINEL / ".venv"
ICONE = DIR_PAINEL / "web" / "icone.ico"


def criar_atalho_area_de_trabalho():
    desktop = Path(os.environ.get("USERPROFILE", ".")) / "Desktop"
    if not desktop.exists():
        # Fallback se for 'Área de Trabalho' em pt-BR
        desktop = Path(os.environ.get("USERPROFILE", ".")) / "Área de Trabalho"

    caminho_lnk = desktop / "Mesa Digital AXIOS 24S.lnk"

    # Verifica se existe o .exe compilado ou o ambiente Python
    exe_compilado = DIR_RAIZ / "dist" / "MesaDigital" / "MesaDigital.exe"
    exe_compilado_single = DIR_RAIZ / "dist" / "MesaDigital.exe"

    if exe_compilado_single.exists():
        alvo = str(exe_compilado_single)
        args = ""
    elif exe_compilado.exists():
        alvo = str(exe_compilado)
        args = ""
    else:
        # Usa pythonw da venv (executa sem abrir janela preta de prompt)
        pythonw = DIR_VENV / "Scripts" / "pythonw.exe"
        if not pythonw.exists():
            pythonw = Path(sys.executable).parent / "pythonw.exe"
            if not pythonw.exists():
                pythonw = Path(sys.executable)
        alvo = str(pythonw)
        args = f'"{DIR_RAIZ / "MesaDigital.py"}"'

    script_ps = f"""
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("{caminho_lnk}")
$Shortcut.TargetPath = "{alvo}"
$Shortcut.Arguments = '{args}'
$Shortcut.WorkingDirectory = "{DIR_RAIZ}"
$Shortcut.IconLocation = "{ICONE},0"
$Shortcut.Description = "Mesa Digital Duonn AXIOS 24S"
$Shortcut.Save()
"""
    import subprocess
    res = subprocess.run(["powershell", "-NoProfile", "-Command", script_ps], capture_output=True, text=True)
    if res.returncode == 0 and caminho_lnk.exists():
        print(f"Atalho criado com sucesso na Área de Trabalho: {caminho_lnk}")
        return True
    else:
        print(f"Erro ao criar atalho: {res.stderr}")
        return False


if __name__ == "__main__":
    criar_atalho_area_de_trabalho()
