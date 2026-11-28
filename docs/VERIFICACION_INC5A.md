# Verificación del Incremento 5a

26 de noviembre de 2026. Windows, Node portátil 22.23.5, dependencias existentes y sin red. Se aplicaron las instrucciones AGENTS.md/CLAUDE.md de los ancestros; no hay instrucciones adicionales en los bloques modificados. La revisión del Incremento 4 y la ampliación de datos de sistema están en el commit d60ea6a y en VERIFICACION_INC4_REVISION.md.

## Implementación

- IndexedDB conserva los almacenes borradores, cola y fotos. El upgrade a versión 2 transforma las operaciones antiguas sin borrar los borradores ni las imágenes. Cada edición y su operación se guardan en una sola transacción. Las fotos se guardan junto con el snapshot y las operaciones de respuesta/subida. La confirmación del servidor actualiza borrador, foto y cola en una transacción.
- Cada operación tiene UUID v4, tipo, payload, usuario/OT, creación, intentos, último error y próxima fecha de intento. Se conserva el mismo opId después de un corte o una respuesta perdida. El orden se fija también dentro de la transacción IndexedDB, incluyendo operaciones creadas después de reabrir. Web Locks coordina pestañas cuando está disponible; el servidor conserva idempotencia ante repeticiones.
- Sincronización al abrir la app, al recuperar conexión y cada 30 s. Los fallos transitorios usan esperas 1, 2, 4, 8, 16, 32 y 60 s como máximo. Los 4xx, salvo 408/425/429, bloquean la operación hasta Reintentar. El error se muestra por OT y campo/foto. Los estados muestran guardado local, cantidad pendiente, recibido y error con motivo, además del indicador de conexión.
- Se conserva la sesión técnica local durante un máximo de 12 h para abrir el shell sin red; un 401 en línea elimina esa referencia local y exige ingreso. La API sigue autorizando cada solicitud. No se cachean respuestas API ni archivos privados en Cache Storage.
- La entrega queda guardada localmente aunque no haya conexión. La OT puede estar terminada en terreno mientras sus archivos están pendientes. El servidor registra los ids esperados con propietario, campo, índice y estado pendiente; al recibir bytes fija recibido_en y vence_en según RETENCION_DIAS (7 por defecto). Ingeniería ve «Entregada, archivos pendientes (n)» hasta recibir todos los ids de la respuesta actual.
- El service worker propio precachea solo HTML, bundles, manifiesto e icono. El nombre del manifiesto deriva de APP_NAME. Funciona en localhost. En un teléfono por HTTP de la red local el service worker requiere HTTPS; los borradores/cola IndexedDB siguen funcionando mientras la página esté abierta. UUID y SHA-256 tienen implementación para ese contexto sin depender de crypto.randomUUID/subtle. Para reabrir la aplicación sin red en el teléfono se requiere haber instalado el shell bajo HTTPS.
- No hay envío con la aplicación cerrada. Las fotos se convierten a JPEG de hasta 2000 px antes de persistir.

## Conflictos e idempotencia

Las respuestas se envían como cambios por campo. Si revisionBase es anterior a la actual, se combinan con la respuesta vigente y gana la última escritura recibida de cada campo incluido. Los campos ausentes no se borran; «vacio» expresa un borrado explícito. Observaciones se conserva si no viene en el payload. Una revisión futura es inválida (409). El resultado de la operación registra conflicto, revisión base, revisión del servidor, campos y política en operaciones.resultado; reintentar el mismo opId devuelve el resultado almacenado sin aumentar la revisión. Usar un opId con otro payload devuelve 409.

Respuestas, eventos y entrega usan el registro transaccional de operaciones. PUT de archivos con el mismo id, dueño, OT, campo, índice y SHA-256 devuelve 200; otro contenido bajo ese id devuelve 409. La recepción se ejecuta en una transacción de servidor y no crea otra fila ni extiende el vencimiento al repetir.

## Pruebas y evidencias

Las pruebas de sincronizador usan transporte simulado: corte, FIFO, espera exponencial, 429, 4xx detenido hasta acción manual y respuesta perdida/reapertura con el mismo opId. Las de servidor comprueban revisión única, eventos/entrega idempotentes, conflicto por campo registrado, archivos pendientes al entregar, recepción posterior, vencimiento desde recepción y 409 por diferente SHA-256. UUID/SHA-256 se contrastan con patrones v4 y con Node en límites de bloques.

El e2e offline usa Edge y context.setOffline(true): edita y adjunta JPEG, cierra la pestaña, reabre sin red con datos y pendientes intactos, recupera la red y recibe sin duplicados. Reabre también un borrador ya recibido sin red, provoca un 403 y comprueba Reintentar. Finalmente completa y entrega sin conexión, cierra/reabre y sincroniza respuestas, fotos y eventos sin duplicados. También inspecciona Cache Storage para comprobar que no contiene rutas API. Las fotos se seleccionan con el input de cámara usando la fixture real; no se afirma haber probado una cámara física.

Capturas móviles (390 × 844, sin desborde horizontal) en capturas/inc5/: movil-pendiente.png, movil-recibido.png y movil-error.png. Evidencia estructurada: evidencias/inc5-offline.json. Registros finales en evidencias/inc5a/.

El e2e PDF mantiene sus aserciones de contenido, imagen y coordenadas. Su visor independiente usa un contexto sin service workers porque las rutas interceptadas de PDF.js pertenecen al test; el recorrido de la aplicación conserva el service worker. Se espera recepción efectiva después de la entrega local antes de consultar la BD por API.

Los cuatro tests omitidos requieren motor LaTeX: compilar texto/foto real, error con línea y las dos variantes de galería de 1/3 imágenes. La omisión no equivale a compilación aprobada. Claude confirmó en Linux el recorrido LaTeX previo con las fechas corregidas; la ampliación de datos de sistema queda disponible para repetir allí.

## Resultado final

| Verificación                                                                   | Resultado                                                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Prettier --check (src, tests, scripts, tools, migrations/*.ts, vite.config.ts) | Código 0                                                                                         |
| tsc --noEmit                                                                   | Código 0, sin diagnósticos                                                                       |
| Vitest completo, pasada 1                                                      | Código 0; 95 aprobadas, 4 omitidas; 12 archivos; 47,44 s                                         |
| Vitest completo, pasada 2 consecutiva                                          | Código 0; 95 aprobadas, 4 omitidas; 12 archivos; 52,95 s                                         |
| Vite build (incluye tsc en scripts/build.mjs)                                  | Código 0; advertencia de bundle mayor de 500 KB                                                  |
| e2e-pdf.mjs                                                                    | Código 0; recorrido completo, PDF/PNG y contenido/coordenadas comprobados                        |
| e2e-offline.mjs                                                                | Código 0; 3 operaciones iniciales; al finalizar la entrega: revisión 8 y 2 fotos, sin duplicados |
| e2e-latex-api.mjs                                                              | Código 2 esperado: «requiere motor»; servidor detenido                                           |

Se inspeccionaron las capturas pendiente y error. No se declara compilación con motor real en Windows. Las pruebas que fallaron durante el desarrollo se corrigieron antes del commit: dos mocks reutilizaban un Response ya consumido; el visor independiente del e2e PDF necesitaba quedar fuera del service worker; el mensaje de confirmación de eventos se conserva tras la recepción. Se guardan registros históricos de esos intentos junto con los finales.

Todos los servidores de los e2e terminaron en finally; el recorrido PDF confirmó además su puerto cerrado. El proceso Node anterior a esta sesión se dejó intacto. No se inició servidor persistente.

Las rutas de evidencias históricas identifican material conservado localmente.
