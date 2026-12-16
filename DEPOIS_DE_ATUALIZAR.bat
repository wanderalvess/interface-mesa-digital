@echo off
rem Compara a mesa DEPOIS da atualizacao com a foto de antes e diz se o painel pode escrever. So le.
rem Feche o painel e o app original antes (a mesa aceita um controle por vez). Amplificadores desligados.
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
painel\.venv\Scripts\python.exe ferramentas\atualizacao_mesa.py depois %*
pause
