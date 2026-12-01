@echo off
rem Abre o GoatOffice: sobe o servidor (se ainda nao estiver rodando) e abre o navegador.
setlocal
cd /d "%~dp0"
set "PORTA=4477"
set "URL=http://127.0.0.1:%PORTA%/"

curl.exe -s -m 2 "%URL%api/ping" 2>nul | findstr /c:"goatoffice" >nul
if not errorlevel 1 goto abrir

where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado neste computador.
  echo Instale o Node.js em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)

echo Iniciando o GoatOffice...
start "GoatOffice - servidor (feche esta janela para desligar)" /min node "%~dp0server.js"

for /l %%i in (1,1,20) do (
  ping -n 2 127.0.0.1 >nul
  curl.exe -s -m 1 "%URL%api/ping" 2>nul | findstr /c:"goatoffice" >nul && goto abrir
)
echo Nao foi possivel iniciar o servidor do GoatOffice.
echo Verifique se a porta %PORTA% esta livre.
pause
exit /b 1

:abrir
start "" "%URL%"
exit /b 0
