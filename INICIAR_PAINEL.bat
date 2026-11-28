@echo off
rem Inicia o aplicativo desktop e o servidor da mesa AXIOS 24S (porta 8000).
cd /d "%~dp0"

if not exist painel\.venv\Scripts\python.exe (
  echo Criando ambiente do painel...
  python -m venv painel\.venv
  painel\.venv\Scripts\python.exe -m pip install -r painel\requirements.txt
)

rem Primeira vez: cria o config.json (sem PIN: o painel gera um PIN novo e mostra nesta janela)
if not exist painel\config.json copy painel\config.exemplo.json painel\config.json >nul

rem Garante que o atalho na Area de Trabalho existe
if not exist "%USERPROFILE%\Desktop\Mesa Digital AXIOS 24S.lnk" (
  painel\.venv\Scripts\python.exe ferramentas\criar_atalho.py >nul 2>&1
)

echo.
echo ================================================================
echo   Iniciando Mesa Digital AXIOS 24S (Aplicativo e Servidor)
echo   • Acesse no computador ou na janela do programa
echo   • Celulares/Tablets acessam via Wi-Fi pelo IP da sua rede
echo ================================================================
echo.

painel\.venv\Scripts\python.exe MesaDigital.py
pause
