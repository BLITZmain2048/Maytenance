@echo off
setlocal
cd /d "%~dp0app" || exit /b 1
"%~dp0.herramientas\node\node.exe" scripts\verificar-latex.mjs
exit /b %errorlevel%
