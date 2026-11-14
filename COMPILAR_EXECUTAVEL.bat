@echo off
rem Compila a Mesa Digital em um executável Windows nativo (.exe)
cd /d "%~dp0"

echo ================================================================
echo   Compilando Mesa Digital AXIOS 24S em executavel Windows (.exe)
echo ================================================================
echo.

painel\.venv\Scripts\pyinstaller.exe ^
  --noconsole ^
  --name "MesaDigital" ^
  --icon "painel\web\icone.ico" ^
  --add-data "painel\web;painel\web" ^
  --add-data "painel\cenas;painel\cenas" ^
  --hidden-import "uvicorn" ^
  --hidden-import "uvicorn.logging" ^
  --hidden-import "uvicorn.loops" ^
  --hidden-import "uvicorn.loops.auto" ^
  --hidden-import "uvicorn.protocols" ^
  --hidden-import "uvicorn.protocols.http" ^
  --hidden-import "uvicorn.protocols.http.auto" ^
  --hidden-import "uvicorn.protocols.websockets" ^
  --hidden-import "uvicorn.protocols.websockets.auto" ^
  --hidden-import "uvicorn.lifespans" ^
  --hidden-import "uvicorn.lifespans.on" ^
  --hidden-import "fastapi" ^
  --hidden-import "websockets" ^
  --hidden-import "pystray" ^
  --hidden-import "PIL" ^
  --hidden-import "webview" ^
  --hidden-import "clr" ^
  --hidden-import "pythonnet" ^
  --onedir ^
  --clean ^
  MesaDigital.py

echo.
if exist "dist\MesaDigital\MesaDigital.exe" (
    echo Copiando arquivos de configuracao para a pasta do executavel...
    copy painel\config.json dist\MesaDigital\config.json /Y
    copy painel\canais.json dist\MesaDigital\canais.json /Y
    echo.
    echo Atualizando atalho na Area de Trabalho para apontar para o .exe compilado...
    painel\.venv\Scripts\python.exe ferramentas\criar_atalho.py
    echo.
    echo ================================================================
    echo   SUCESSO! O executavel esta pronto em:
    echo   dist\MesaDigital\MesaDigital.exe
    echo ================================================================
) else (
    echo [ERRO] Falha na compilacao do executavel.
)
pause
