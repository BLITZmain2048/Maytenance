# Verificación del Incremento 4

26 de noviembre de 2026. Windows, Node portátil 22.23.5, sin red ni dependencias nuevas. Se conservaron fuentes, datos anteriores, historial y publicaciones PDF. Instrucciones AGENTS.md/CLAUDE.md de ancestros leídas; no hay otras dentro del bloque. Contrato aplicado: ARQUITECTURA.md §§6–7 y solicitud del Incremento 4.

## Implementado

- Servicio `src/server/servicios/latex/`: detección LATEX_CMD / tectonic / xelatex / MiKTeX, argumentos sin shell, entorno mínimo, carpeta nueva con fuentes y fotografías autorizadas, cola, timeout y cierre del árbol, máximo dos pasadas condicionado a Rerun, límites de fuente y salida, parser del log y limpieza local.
- Escape y generación independiente de datos; paquete bitacora.sty y plantilla completa de inspección. No se modifica la fuente para sustituir valores.
- Tokenizador compartido con comentarios, caracteres escapados, grupos y posiciones; validación de paquete, identificadores y tipos. Vínculos LaTeX derivados en servidor y tabla de estado en interfaz. Publicación exige compilación nueva con datos/foto de ejemplo.
- Editor con números sincronizados, Tab, Ctrl+S, inserción, guardar fuente/configuración/versiones, PDF.js y mensajes con salto a línea. Estado de revisión y rótulo de última compilación correcta. Guardado y borradores respetan publicaciones inmutables.
- Generación de informes utiliza las respuestas/fotos de la ejecución y guarda el log acotado en advertencias. Errores se presentan al ingeniero sin guardar un informe exitoso.
- Siembra LaTeX idempotente; con motor genera publicación y OT-126 para ltecnico. Sin motor guarda borrador validado y explica que OT-126 requiere publicación. La prueba demo comprueba también que OT-125 se conserva.
- Verificador externo y launcher Windows; E2E de pasos 12–13 preparado con usuarios reales de prueba, API autenticada, imagen JPEG real y captura de errores.

## Ejecutado

Evidencia completa de los cuatro comandos en `evidencias/inc4/verificacion-comandos.txt` y `.json` (script reproducible `app/scripts/verificar-inc4.mjs`).

| Comprobación                                             | Resultado                                                                                                                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prettier --check src tests scripts tools migrations/*.ts | Código 0                                                                                                                                                                                      |
| tsc --noEmit                                             | Código 0, sin diagnósticos                                                                                                                                                                    |
| vitest run                                               | 8 archivos; 83 aprobadas, 2 omitidas; código 0                                                                                                                                                |
| vite build                                               | Código 0, 120 módulos; advertencia habitual de bundle mayor de 500 KB                                                                                                                         |
| E2E LaTeX en Edge                                        | Creación de plantilla, guardado, selección de formulario, validación, salto a línea y bloqueo de publicación comprobados. Termina no cero con «requiere motor». Servidor detenido en finally. |
| verificar-latex.mjs                                      | No cero, «OMITIDO: no hay motor LaTeX utilizable» y «Requiere motor LaTeX utilizable». No se declara compilación real aprobada.                                                               |

Después de corregir el tipo de las advertencias LaTeX para respetar el contrato string[] del visor existente se repitieron Prettier, TypeScript, el E2E hasta el bloqueo y Vite. La suite focal de LaTeX también se repitió: 23 aprobadas y 2 omitidas. Se corrigió la línea esperada del error real para coincidir con la fuente de seis líneas.

Las dos pruebas omitidas, bajo `describe.skipIf(!motor)`, son:

1. `motor real > compila texto escapado y foto real`.
2. `motor real > error de fuente conserva línea y no devuelve PDF`.

La disponibilidad para estas pruebas requiere producir realmente un PDF; no basta `--version`. Se emite explícitamente «OMITIDO: no hay motor LaTeX utilizable». Escape, tokenizador, generación de datos, preparación, parser, argumentos, entorno mínimo, prioridad LATEX_CMD, ausencia de motor y timeout con proceso falso se prueban sin TeX. La prueba de timeout primero falló y se corrigió el respaldo cuando taskkill no consigue cerrar el proceso; la repetición pasa.

Captura inspeccionada: `capturas/inc4/editor-error.png` (1600 × 1200), estética Taller, fuente a la izquierda, espacio PDF a la derecha y banda inferior Error / Línea / Mensaje. Se ve «Revisión 3 · falló», sin PDF, y error de referencia en 7:1. El E2E comprueba el desplazamiento exacto del cursor al pulsar esa línea. Log del bloqueo: `evidencias/inc4/e2e-sin-motor.txt`.

## Pendiente de verificación con motor

Ejecutar fuera del sandbox Windows, o en Linux con TeX Live xelatex y paquetes preinstalados:

```text
node scripts/verificar-latex.mjs
node node_modules/vitest/vitest.mjs run
node scripts/e2e-latex.mjs
```

Desde `app/`; Windows puede usar `../verificar-latex.cmd`. Para navegador Linux configurar `EDGE_PATH` a Chromium/Chrome instalado. Deben comprobarse PDF real con la plantilla completa, error del motor con línea, publicación, OT-126, entrega con especiales/foto, informe renderizado y conservación del PDF anterior rotulado después de una compilación fallida. El script genera las evidencias solo si ejecuta esas ramas con motor.

La compilación real, la publicación LaTeX exitosa y la rama completa del E2E siguen **sin verificar en este entorno**. No se presenta la omisión como aprobación. Sin motor no se crea una OT que referencie un borrador. Si la siembra ya dejó borrador, se conserva; publicar desde la interfaz y crear OT-126 al disponer de motor. Véase LATEX.md para el contrato, los comandos y las limitaciones de aislamiento, incluida la ausencia de límite de memoria del SO en Windows.

Servidor de prueba detenido al terminar. No se inició servidor persistente ni se tocaron procesos ajenos.

Las rutas de evidencias históricas identifican material conservado localmente.
