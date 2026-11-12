@echo off
rem Inicia o painel de controle da mesa AXIOS 24S (servidor local, porta 8000).
rem Na primeira vez cria o ambiente Python do painel e instala as dependencias.
cd /d "%~dp0"
if not exist painel\.venv\Scripts\python.exe (
  echo Criando ambiente do painel...
  python -m venv painel\.venv
  painel\.venv\Scripts\python.exe -m pip install -r painel\requirements.txt
)
echo.
echo ================================================================
echo   Painel iniciando em http://localhost:8000
echo   Se aparecer um PIN novo abaixo, ANOTE (6 digitos).
echo   Para parar: feche esta janela ou aperte Ctrl+C.
echo ================================================================
echo.
painel\.venv\Scripts\python.exe -m uvicorn painel.servidor.api:app --host 0.0.0.0 --port 8000
pause
