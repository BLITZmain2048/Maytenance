# LaTeX local

`LATEX_MOTOR=auto` (predeterminado) busca primero `REPO/.herramientas/tectonic/tectonic.exe` (Linux: `tectonic` en esa carpeta), luego XeLaTeX de MiKTeX o TeX Live. `LATEX_MOTOR=tectonic` busca Tectonic en la carpeta interna y luego en PATH. `LATEX_MOTOR=xelatex` solo busca XeLaTeX. `LATEX_CMD` permite especificar un ejecutable dentro del motor seleccionado. En auto el binario interno tiene prioridad. Un selector inválido se rechaza.

Se usa la CLI **v1** de Tectonic 0.17: `tectonic --untrusted -C --keep-logs --outdir . main.tex`. `-C` equivale a `--only-cached`. Se eligió la alternativa v1 solicitada porque no había binario ni red para comprobar `tectonic -X compile --help`; no se afirma haber verificado la CLI v2. Al instalar el binario, ejecutar `preparar-latex.cmd` comprueba la compatibilidad y la compilación sin red.

El entorno fija `TECTONIC_CACHE_DIR=REPO/.herramientas/tectonic/cache` y `TECTONIC_UNTRUSTED_MODE=1`. La compilación normal de la aplicación siempre usa solo caché. MiKTeX recibe `--disable-installer` y XeLaTeX `-no-shell-escape`. En Windows, MiKTeX reutiliza sus directorios de configuración y caché de fuentes. El editor de Plantillas indica el estado, motor, versión, caché de Tectonic y paquetes aprobados.

El servidor compila la inspección en segundo plano al empezar a escuchar. El límite de ese calentamiento es de 300 s. Las compilaciones de usuario tienen un plazo total para las pasadas del motor de 60 s, ajustable con `LATEX_TIEMPO_LIMITE_S`. Durante el calentamiento, un vencimiento de ese plazo indica que se reintente en unos minutos.

`verificar-latex.cmd` calienta el motor y comprueba la inspección y los seis ejemplos con sus muestras. Los PDF quedan en `_temporales/verificar-latex/`. Si MiKTeX informa que falta un paquete o archivo, el resumen lo identifica.

## Preparación por el administrador

Ejecutar `preparar-latex.cmd` manualmente con internet. Si falta el ejecutable, indica la página oficial [Tectonic Releases](https://github.com/tectonic-typesetting/tectonic/releases), artefacto `x86_64-pc-windows-msvc`, y termina con código 2. Extraer `tectonic.exe` en `.herramientas/tectonic/`. El script nunca descarga ejecutables.

Con binario instalado, compila las seis plantillas con sus muestras y un documento por clase con todos los paquetes aprobados. Esta fase permite descargar paquetes TeX para poblar la caché; después vuelve a compilar todos con `-C`, informa fallos y devuelve código 0 solo si todo pasó. Repetirlo reutiliza la caché. No modifica plantillas ni datos de la aplicación. Los trabajos descartables y logs quedan en `_temporales/preparar-latex-*`; la caché permanece fuera del área temporal y no se versiona.

## Paquetes aprobados

`app/assets/latex/paquetes-aprobados.json` contiene paquetes y clases usados por `bitacora.sty`, el estilo común y los ejemplos. `lastpage` sigue aprobado para las copias anteriores de la biblioteca. Se genera con `node scripts/listar-paquetes.mjs`. La validación estática de `usepackage`, `RequirePackage` y `documentclass` se aplica antes de invocar cualquier motor, también a los recursos `.tex` y al estilo de un respaldo.

Para agregar un paquete, el administrador revisa su uso, actualiza las fuentes de referencia, ejecuta el extractor, revisa el diff del JSON y repite `preparar-latex.cmd`. Un paquete instalado en el equipo o presente en caché no queda aprobado automáticamente. El rechazo indica: «Paquete no aprobado: X. Pida al administrador agregarlo».

## Alcance de untrusted

`--untrusted` y `TECTONIC_UNTRUSTED_MODE=1` activan las restricciones del motor para entradas no confiables. Son defensa adicional; no constituyen un aislamiento de sistema operativo ni una garantía de impedir todas las lecturas de archivos, consumos de recursos o conexiones. La restricción de caché es independiente de untrusted. Se mantienen validación estática, directorio de trabajo aislado, límites de tiempo y salida y ausencia de shell en el lanzamiento. La lista aprobada controla declaraciones de paquetes, no demuestra que un programa TeX arbitrario sea inocuo.

No se descargó ni ejecutó Tectonic en esta entrega. La verificación real con su binario y su caché queda pendiente de la preparación manual.

## Contrato de datos

La fuente usa `\usepackage{bitacora}`. `\campo{id}` imprime el valor y unidad numérica; `\campounidad{id}` imprime solo la unidad y `\camposinunidad{id}` solo el valor. Vacío o ausente imprime `\bitacoravacio` (—), no aplica imprime «No aplica», cero se conserva. `\foto{id}{6cm}` imprime la primera fotografía, `\foto[2]{id}{6cm}` la segunda y `\fotos{id}{6cm}` todas en orden. Sin fotos se imprime el marcador vacío. Identificador inexistente o índice inexistente con fotos presentes provoca PackageError. El tokenizador valida referencias literales y tipos; no interpreta expansión arbitraria de macros ni entornos verbatim.

El escape TypeScript convierte los diez especiales de TeX, saltos de línea y tabulaciones, y elimina controles. Los valores se definen en `bitacora-datos.tex`, nunca se sustituyen fragmentos de la fuente del ingeniero. La fuente de ejemplo está en `app/assets/ejemplos/plantilla_inspeccion.tex`. `bitacora.sty` carga las fuentes DejaVu incluidas en el repositorio.

La publicación vuelve a analizar la fuente y deriva los vínculos de ella; descarta vínculos LaTeX aportados por cliente. Requiere cero errores y una compilación nueva con datos de prueba. El informe utiliza la publicación congelada y las respuestas y fotos autorizadas de la ejecución. Guarda el resumen del log en `informes.advertencias`. Un error devuelve mensajes con línea a la revisión sin crear informe exitoso. Las publicaciones PDF existentes conservan su flujo.

El editor conserva fuente, formulario seleccionado y versión. Los números de revisión son locales a la sesión del editor; la versión persistente es la versión de plantilla. Si cambia la fuente, el PDF anterior queda rotulado como última compilación correcta; una revisión fallida no recibe un PDF exitoso.

## Filas de tablas de actividades (v0.2)

Los recorridos `\paracadaactividad` y `\todasactividades` se usan fuera de `tabular`, `tabularx`, `longtable` y `array`. Su agrupamiento no puede cruzar los límites de celdas y filas. La validación estática rechaza ese uso con «use \filasactividad para filas de tabla».

Prepare las filas antes de abrir la tabla:

```tex
\filasactividad{tableros}{\acnumero & \actitulo & \ac{medida} \\}
\begin{tabularx}{\linewidth}{lXl}
N.º & Actividad & Medida \\
\filasactividadresultado
\end{tabularx}
```

`\filasactividad{actividadId}{plantilla de fila}` recorre una actividad y deja las filas en `\filasactividadresultado`. `\filastodasactividades{plantilla de fila}` recorre todas las actividades en orden y deja el resultado en esa misma macro. Cada llamada reemplaza el resultado anterior; sin instancias el resultado queda vacío. Use o copie ese resultado antes de preparar otro conjunto. El índice de actividades también usa este mecanismo.

Las filas se acumulan fuera de la alineación: la expansión protegida congela los valores de cada instancia y conserva los comandos robustos del texto escapado, incluidos `% & _ # ~ ^ \ { }`. Dentro de la tabla solo se inserta `\filasactividadresultado`. No anide preparadores de filas. `\acsinunidad{campo}` imprime el valor numérico y `\acevaluacion{campo}` su evaluación Dentro/Fuera/Sin dato; sus referencias requieren un ámbito de actividad, igual que `\acunidad`.
