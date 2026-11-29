@echo off
rem Compila a Mesa Digital em um executável Windows nativo (.exe)
cd /d "%~dp0"

rem --- Front novo (Vite): gera painel\web\novo antes de empacotar ---
if exist "painel\frontend\package.json" (
  echo Gerando o front novo...
  pushd painel\frontend
  call npm ci
  if errorlevel 1 ( popd & echo ERRO: npm ci falhou. & pause & exit /b 1 )
  call npm run build
  if errorlevel 1 ( popd & echo ERRO: build do front falhou. & pause & exit /b 1 )
  popd
  echo.
)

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
  --add-data "CHANGELOG.md;." ^
  --hidden-import "tkinter" ^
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
    rem Config SEM PIN (cada instalacao gera o proprio). Nao sobrescreve o config de uma instalacao existente.
    if not exist dist\MesaDigital\config.json copy painel\config.exemplo.json dist\MesaDigital\config.json
    if exist painel\canais.json if not exist dist\MesaDigital\canais.json copy painel\canais.json dist\MesaDigital\canais.json
    echo.
    echo Atualizando atalho na Area de Trabalho para apontar para o .exe compilado...
    if not defined SEM_PAUSA painel\.venv\Scripts\python.exe ferramentas\criar_atalho.py
    echo.
    echo ================================================================
    echo   SUCESSO! O executavel esta pronto em:
    echo   dist\MesaDigital\MesaDigital.exe
    echo ================================================================
) else (
    echo [ERRO] Falha na compilacao do executavel.
)
if not defined SEM_PAUSA pause
