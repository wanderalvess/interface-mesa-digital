@echo off
rem Gera o INSTALADOR do Windows (dist\MesaDigital-Instalador-X.Y.Z.exe).
rem Passos: 1) compila o programa (COMPILAR_EXECUTAVEL.bat)  2) empacota com o Inno Setup 6.
rem Requer o Inno Setup 6 (https://jrsoftware.org/isdl.php  ou:  winget install JRSoftware.InnoSetup)
setlocal EnableExtensions
cd /d "%~dp0"

set "ISCC="
for %%P in ("%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" "%ProgramFiles%\Inno Setup 6\ISCC.exe" "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe") do if exist %%P set "ISCC=%%~P"
if "%ISCC%"=="" (
  echo [ERRO] Inno Setup 6 nao encontrado. Instale com:  winget install JRSoftware.InnoSetup
  pause & exit /b 1
)

if /i not "%~1"=="/semcompilar" (
  set "SEM_PAUSA=1"
  call COMPILAR_EXECUTAVEL.bat
)
if not exist "dist\MesaDigital\MesaDigital.exe" (
  echo [ERRO] dist\MesaDigital\MesaDigital.exe nao existe. A compilacao falhou.
  pause & exit /b 1
)

for /f "delims=" %%V in ('painel\.venv\Scripts\python.exe -c "from painel.servidor.versao import VERSAO;print(VERSAO)"') do set "VERSAO=%%V"
echo Gerando instalador da versao %VERSAO%...
"%ISCC%" /DVersao=%VERSAO% instalador\MesaDigital.iss
if errorlevel 1 ( echo [ERRO] Falha ao gerar o instalador. & pause & exit /b 1 )
echo.
echo ================================================================
echo   PRONTO: dist\MesaDigital-Instalador-%VERSAO%.exe
echo ================================================================
pause
