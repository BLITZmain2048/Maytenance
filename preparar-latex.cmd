@echo off
setlocal
cd /d "%~dp0"
if not exist ".herramientas\tectonic\tectonic.exe" (
  echo Falta .herramientas\tectonic\tectonic.exe
  echo Descargue manualmente Tectonic 0.17 para x86_64-pc-windows-msvc desde:
  echo https://github.com/tectonic-typesetting/tectonic/releases
  echo Extraiga tectonic.exe en .herramientas\tectonic\ y vuelva a ejecutar este archivo.
  echo No se descargan ejecutables automaticamente.
  exit /b 2
)
".herramientas\node\node.exe" scripts\preparar-latex.mjs
exit /b %errorlevel%
