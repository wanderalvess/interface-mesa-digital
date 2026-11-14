@echo off
chcp 65001 >nul
title Mapeamento da Aba Mídia - AXIOS 24S
cd /d "%~dp0.."

echo ======================================================================
echo   MAPEAMENTO DA ABA MÍDIA / PLAYER / GRAVADOR - DUONN AXIOS 24S
echo ======================================================================
echo.
echo Mesa conectada via cabo de rede no IP 192.168.1.1.
echo.
echo Escolha o modo de operação:
echo [1] Modo Guiado Passo a Passo (Play, Pause, REC, Bluetooth, etc.)
echo [2] Modo Livre / Espião (captura tudo que você clicar na mesa em tempo real)
echo [3] Abrir interface espiã no navegador (AXIOS24S_espiao.html)
echo.
set /p OPCAO="Digite a opção (1, 2 ou 3) [padrão 1]: "

if "%OPCAO%"=="2" (
    painel\.venv\Scripts\python.exe ferramentas\mapear_media.py 192.168.1.1 --livre
) else if "%OPCAO%"=="3" (
    start "" "software-original\AXIOS24S_espiao.html?ip=192.168.1.1"
    painel\.venv\Scripts\python.exe ferramentas\mapear_media.py 192.168.1.1 --livre
) else (
    painel\.venv\Scripts\python.exe ferramentas\mapear_media.py 192.168.1.1
)

pause
