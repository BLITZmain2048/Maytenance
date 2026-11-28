@echo off
setlocal
cd /d "%~dp0app"
set "NODE=%~dp0.herramientas\node\node.exe"
if not exist "%NODE%" (
 echo Falta el Node portatil en .herramientas\node\node.exe
 pause
 exit /b 1
)
if not exist dist\index.html (
 "%NODE%" scripts\build.mjs
 if errorlevel 1 exit /b 1
)
"%NODE%" scripts\preparar-inicio.ts
if errorlevel 1 exit /b 1
set "HOST=127.0.0.1"
set "PORT=8787"
echo Bitacora de mantenimiento: http://127.0.0.1:8787
echo Credenciales: %~dp0app\datos\credenciales-demo.txt
echo Al cerrar esta ventana se detiene el servidor.
if not defined BITACORA_NO_BROWSER start "" /b "%NODE%" scripts\abrir-navegador.mjs
"%NODE%" src\server\index.ts --demo-latex
