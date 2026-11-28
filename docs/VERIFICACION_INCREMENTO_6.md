# Verificación del incremento 6

Windows, Node portátil 22.23.5, Microsoft Edge y playwright-core instalados. Sin red ni nuevas dependencias.

Salidas observadas:

```text
prettier --check: All matched files use Prettier code style!
tsc --noEmit: código 0, sin diagnósticos
Vitest, pasada 1 (00:34:37): 12 passed; 100 passed | 4 skipped (104); 52.18 s
Vitest, pasada 2 (00:35:29): 12 passed; 100 passed | 4 skipped (104); 44.54 s
vite build: 126 modules transformed; sin aviso de chunks de 500 kB
aceptacion.mjs: ACEPTACION_EXIT=2
iniciar.cmd: GET /api/auth/yo 401; HTML 200; servidor detenido.
E2E offline: cierre y reapertura sin red, foto persistente, recepción, 4xx y reintento; sin duplicados.
```

Las cuatro pruebas omitidas requieren un motor LaTeX utilizable. Linux con XeLaTeX real: 103/103 en la revisión anterior de Claude, según `evidencias/linux_xelatex/LEEME.md`. El incremento añade una prueba de texto, por eso el total local es 104. El cambio de alineación LaTeX final queda pendiente de compilación real.

Chunks finales: entrada 272,89 kB; ingeniería 49,31 kB; técnico 13,63 kB; PDF.js 443,05 kB. El worker de PDF.js es un recurso de 2.248,83 kB cargado al abrir un visor, excluido de la caché técnica. La prueba offline comprueba la caché y el recorrido técnico comprueba las peticiones.

36 capturas (12 pantallas × 3 viewports) con JSON de mediciones. La inspección final corrigió también la tarjeta de Mi trabajo: el mínimo táctil se aplica al enlace de regreso sin cambiar a flex la tarjeta, que conserva su disposición vertical.

Evidencias: `ACEPTACION.md`, `evidencias/aceptacion.json`, `evidencias/iniciar.json`, `evidencias/final/pdf/teclado-red.json`, `evidencias/final/offline/resultado.json`, logs `evidencias/final-e2e-*.txt` y `capturas/final/`.

El ensayo de arranque usa un puerto 8787 inicialmente libre y datos nuevos. Se detienen únicamente los PID creados por el ensayo mediante Stop-Process; taskkill devuelve acceso denegado en este entorno. El navegador se suprime en el ensayo; el arranque habitual espera una respuesta HTTP antes de abrir el navegador predeterminado. El cierre de ventana no se automatizó con una ventana visible: se comprobó la detención de su proceso servidor y de la consola lanzada por el ensayo.

La aceptación crea un solo DATA_DIR nuevo dentro del proyecto. Reutiliza el e2e PDF, ejecuta el e2e LaTeX contra el mismo servidor entre los pasos 11 y 14 y comprueba que la OT y los informes PDF previos se conservan. Los pasos 15–16 descargan los ZIP de esas mismas OT, verifican datos y fotos, purgan sus archivos (HTTP 410), detienen el servidor y regeneran desde ZIP. El proceso regenerador recibe un DATA_DIR inexistente.

Las rutas de evidencias históricas identifican material conservado localmente.
