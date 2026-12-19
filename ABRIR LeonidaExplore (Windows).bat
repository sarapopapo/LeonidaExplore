@echo off
chcp 65001 >nul
title LeonidaExplore
cd /d "%~dp0"
echo.
echo  Abrindo o LeonidaExplore...
echo  Deixe esta janela aberta enquanto usa o app. Para desligar, feche esta janela.
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  node server.js
  goto fim
)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  py -m http.server 8765 --bind 127.0.0.1
  goto fim
)
python --version >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  python -m http.server 8765 --bind 127.0.0.1
  goto fim
)
echo  Nao encontrei o Node nem o Python neste computador.
echo  Instale o Node em https://nodejs.org (botao LTS, avancar ate o fim) e abra este arquivo de novo.
start "" https://nodejs.org
pause
:fim
