@echo off
rem Foto da mesa ANTES de atualizar o firmware. So le; nada e escrito na mesa.
rem Feche o painel e o app original antes (a mesa aceita um controle por vez). Amplificadores desligados.
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
painel\.venv\Scripts\python.exe ferramentas\atualizacao_mesa.py antes %*
pause
