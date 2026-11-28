# Verificación del incremento 5b

Entorno: Windows, Node portátil 22.23.5, dependencias existentes, sin red. No se agregaron paquetes. Fuentes en UTF-8 sin BOM.

Correcciones de revisión: cabecera LaTeX con cuatro columnas `p{}` (dos pares etiqueta/valor), suma 0,94 de linewidth más 12 pt de separación; Código de placa ocupa su propia fila. Las fechas de sistema se formatean con `ZONA_HORARIA` (America/Santiago por defecto) mediante la misma función usada por generación y regeneración. Caso probado: `2026-11-27T02:36:20.924Z` → `26-11-2026 23:36`.

El técnico puede leer todo antes de iniciar; los controles se deshabilitan y se explica cómo comenzar. Una sola barra superior reúne conexión, pendientes y reintento. Los estados por campo quedan dentro de la tarjeta y solo aparecen para campos tocados; las fotos llevan numeración humana. La instrucción de seguridad inicia el formulario demo. Esto se aplica a demos sembradas nuevas; no se modifica retroactivamente una publicación congelada.

Pruebas con reloj inyectado: editar no extiende respuestas; acceso 410 antes de purgar; eliminación física y registro; fallo simulado con estado error_eliminacion y reintento exitoso; PDF base conservado; ZIP con vencimiento mínimo, archivos y SHA256 comprobados; alteración rechazada; respaldo parcial identificado por nombre y manifiesto. Después de purgar las respuestas y archivos, el regenerador produce un PDF con texto idéntico al informe del servidor (extracción PDF.js de todas las páginas).

Verificación realizada:

- Prettier `--check src tests scripts tools migrations/*.ts tsconfig.json`: aprobado.
- TypeScript `--noEmit`: aprobado, incluyendo tools/regenerar.ts.
- Vitest, dos pasadas completas: **99 aprobadas, 4 omitidas de 103**, 12 archivos aprobados en ambas.
- Las cuatro omitidas requieren motor LaTeX real: texto/foto escapados, error con línea, regresión con una foto y regresión con tres fotos.
- Vite build: aprobado; permanece el aviso de tamaño de chunk superior a 500 kB.
- `scripts/e2e-pdf.mjs`: aprobado, pasos 1–11 y 14; PDF real renderizado a PNG mediante Edge/PDF.js, texto, foto y geometría verificados.
- `scripts/e2e-offline.mjs`: aprobado; cierre y reapertura sin red, recepción, error 4xx, reintento y entrega sin duplicados.
- `scripts/e2e-respaldo.mjs`: aprobado; descarga desde el enlace de revisión, vencimiento/purga por ruta protegida de desarrollo, fotos 410, servidor detenido y CLI regenerar con PDF válido.
- `scripts/e2e-respaldo-latex-api.mjs`: salida «requiere motor», **código 2** confirmado. Con motor, ejecuta ZIP por fetch, purga de esa OT, 410 de fotos y regeneración con fuentes y estilo del ZIP.
- Comprobación UTF-8 sin BOM: aprobada, cero archivos corregidos.

Capturas regeneradas y revisadas en `docs/capturas/inc5/`: movil-pendiente, movil-recibido, movil-error, revision-vencimiento y descarga-respaldo. Las tres móviles muestran seguridad primero y estados dentro de sus tarjetas; los campos sin respuesta carecen de estado. La revisión muestra vencimiento y aviso ámbar por ventana de un día. Los E2E comprueban ausencia de desborde horizontal.

**Pendiente por entorno:** no se ha podido compilar aquí la cabecera LaTeX corregida con un motor real ni revisar el PNG de ese PDF. La revisión visual realizada corresponde a la interfaz y al informe de modalidad PDF. La comprobación final de márgenes de la plantilla LaTeX y la regeneración real LaTeX quedan para la ejecución con XeLaTeX/Tectonic utilizable. No se consideran pruebas aprobadas ni sustituidas por un motor falso.

Los procesos servidor de cada E2E se detienen en finally. Los históricos inc3/inc4 se conservan; las evidencias nuevas del recorrido PDF se guardan en inc5. No se modifica configuración ni datos reales para forzar vencimientos.

Las rutas de evidencias históricas identifican material conservado localmente.
