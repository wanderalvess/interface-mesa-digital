@echo off
rem Lanca uma nova versao: testes, versao, CHANGELOG, tag e envio ao GitHub (que gera a Release com o .exe).
cd /d "%~dp0"
if "%1"=="" (
  echo Uso: LANCAR_VERSAO.bat patch ^| minor ^| major ^| 1.2.3
  echo   patch = correcao, minor = novidade, major = mudanca grande
  pause
  exit /b 1
)
painel\.venv\Scripts\python.exe ferramentas\lancar_versao.py %*
pause
