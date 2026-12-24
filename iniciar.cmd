@echo off
rem Compila o painel e a API e sobe tudo em http://localhost:3333
cd /d "%~dp0"
if not exist web\node_modules call npm --prefix web install
if not exist api\node_modules call npm --prefix api install
call npm --prefix web run build || exit /b 1
call npm --prefix api run build || exit /b 1
echo.
echo Navalha rodando em http://localhost:3333  (Ctrl+C para parar)
node api\dist\main.js
