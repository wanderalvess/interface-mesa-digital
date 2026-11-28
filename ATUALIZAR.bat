@echo off
rem Atualiza a Mesa Digital trocando SO o programa (MesaDigital.exe e a pasta _internal).
rem Nao mexe nos dados da igreja: config.json, canais.json, usuarios.json, presets.json, perfis.json, cenas\
rem e ACESSO_INICIAL.txt ficam como estao. Antes de trocar, faz uma copia dos dados em backup-dados\.
rem
rem Opcao /s (2o argumento): nao faz perguntas nem pausa (para automatizar: ATUALIZAR.bat C:\MesaDigital /s).
rem Opcao /r (3o argumento, com /s): abre a Mesa Digital de novo no fim (usado quando o proprio painel atualiza).
rem Como usar: extraia o .zip novo em QUALQUER pasta (ex.: Downloads), abra este arquivo e, se pedir,
rem digite a pasta onde o programa esta instalado (padrao: C:\MesaDigital).
setlocal EnableExtensions
set "NOVA=%~dp0"
set "DESTINO=%~1"
set "SILENCIOSO=%~2"
if "%DESTINO%"=="" set "DESTINO=C:\MesaDigital"

echo ================================================================
echo   Atualizar a Mesa Digital AXIOS 24S (so o programa)
echo ================================================================
echo.

if not exist "%NOVA%MesaDigital.exe" goto sem_novo
if not exist "%NOVA%_internal" goto sem_novo

:procurar
if exist "%DESTINO%\MesaDigital.exe" goto achou
echo Nao encontrei o programa instalado em "%DESTINO%".
set "DESTINO="
set /p "DESTINO=Digite a pasta onde a Mesa Digital esta instalada (ou Enter para cancelar): "
if "%DESTINO%"=="" goto cancelado
goto procurar

:achou
rem tira a barra final, se houver
if "%DESTINO:~-1%"=="\" set "DESTINO=%DESTINO:~0,-1%"
if /i "%NOVA%"=="%DESTINO%\" goto mesma_pasta

echo Programa novo : %NOVA%
echo Instalado em  : %DESTINO%
echo.
echo Seus dados (usuarios, cenas, nomes, config) NAO serao alterados.
if /i not "%SILENCIOSO%"=="/s" (
  choice /c SN /m "Atualizar agora"
  if errorlevel 2 goto cancelado
)

echo.
echo [1/4] Fechando a Mesa Digital, se estiver aberta...
rem /r = chamado pelo proprio painel: espera um instante para a resposta chegar ao navegador antes de fechar
if /i "%~3"=="/r" ping -n 4 127.0.0.1 >nul
taskkill /im MesaDigital.exe /f >nul 2>&1
ping -n 3 127.0.0.1 >nul

echo [2/4] Guardando uma copia dos dados...
for /f "usebackq delims=" %%T in (`powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"`) do set "CARIMBO=%%T"
set "BACKUP=%DESTINO%\backup-dados\%CARIMBO%"
mkdir "%BACKUP%" >nul 2>&1
copy /y "%DESTINO%\*.json" "%BACKUP%\" >nul 2>&1
if exist "%DESTINO%\cenas" robocopy "%DESTINO%\cenas" "%BACKUP%\cenas" /E /NFL /NDL /NJH /NJS /NP >nul
if exist "%DESTINO%\painel" robocopy "%DESTINO%\painel" "%BACKUP%\painel" /E /XD web /NFL /NDL /NJH /NJS /NP >nul

echo [3/4] Trocando o programa...
robocopy "%NOVA%_internal" "%DESTINO%\_internal" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto falhou
copy /y "%NOVA%MesaDigital.exe" "%DESTINO%\MesaDigital.exe" >nul
if errorlevel 1 goto falhou
if exist "%NOVA%LEIA-ME_ROTEIRO.md" copy /y "%NOVA%LEIA-ME_ROTEIRO.md" "%DESTINO%\LEIA-ME_ROTEIRO.md" >nul

echo [4/4] Pronto.
echo.
echo Atualizado. Copia dos dados em: %BACKUP%
if /i "%SILENCIOSO%"=="/s" (
  if /i "%~3"=="/r" start "" "%DESTINO%\MesaDigital.exe"
  goto fim
)
choice /c SN /m "Abrir a Mesa Digital agora"
if errorlevel 2 goto fim
start "" "%DESTINO%\MesaDigital.exe"
goto fim

:sem_novo
echo ERRO: este arquivo precisa ficar na pasta do zip novo, junto de MesaDigital.exe e da pasta _internal.
echo Extraia o .zip inteiro e abra o ATUALIZAR.bat de dentro dele.
goto fim

:mesma_pasta
echo Esta pasta JA e a pasta instalada. Para atualizar, extraia o .zip novo em OUTRA pasta
echo (por exemplo, Downloads) e abra o ATUALIZAR.bat de la.
goto fim

:falhou
echo.
echo ERRO ao copiar os arquivos. Feche a Mesa Digital e tente de novo. Seus dados continuam intactos
echo (copia em: %BACKUP%).
goto fim

:cancelado
echo Cancelado. Nada foi alterado.

:fim
echo.
if /i not "%SILENCIOSO%"=="/s" pause
endlocal
