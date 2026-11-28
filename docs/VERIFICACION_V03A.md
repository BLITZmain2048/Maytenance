# Verificación v0.3 parte A

Verificación local en Windows con Node 22.23.5 y Edge. Desde el repositorio:

```powershell
.\.herramientas\node\node.exe scripts\verificar-v03a.mjs
```

El script ejecuta Prettier, TypeScript, dos pasadas de Vitest, el build de Vite y los recorridos de usuarios y PDF. Guarda los resultados y las capturas de esta versión en evidencia conservada localmente.

Para repetir las comprobaciones sin detectar compiladores instalados, agregue `--sin-motor`. Las pruebas con ejecutables simulados siguen habilitadas. Las compilaciones reales quedan disponibles al ejecutar el script sin esa opción, una vez que el entorno pueda compilar.

## Resultados del cierre

| Comprobación                                | Resultado observado                              |
| ------------------------------------------- | ------------------------------------------------ |
| Prettier y TypeScript                       | Aprobados                                        |
| Vitest, primera pasada                      | 22 archivos, 212 pruebas aprobadas y 19 omitidas |
| Vitest, segunda pasada con perfil sin motor | 22 archivos, 212 pruebas aprobadas y 19 omitidas |
| Vite build                                  | Aprobado                                         |
| Edge, usuarios                              | Aprobado                                         |
| Edge, e2e-pdf                               | 13 pasos aprobados                               |

Las dos pasadas devolvieron código 0. Las omisiones requieren un motor LaTeX operativo. En la primera pasada Vitest emitió un aviso al terminar su worker después de informar los resultados. evidencia conservada localmente · evidencia conservada localmente · evidencia conservada localmente

## Bloque 1 — Usuarios

Pantalla Usuarios en Taller, alta y restablecimiento con contraseña temporal de una sola visualización, cambio obligatorio, cambio voluntario, estado y último ingreso. Auditoría sin secretos. La reasignación registra un evento y devuelve 403 al técnico anterior. El navegador elimina el borrador, el detalle, las fotos y la cola de esa OT al recibir el rechazo o al detectar que dejó de estar asignada.

Pruebas específicas: `tests/usuarios.test.ts`, `tests/recorrido-api.test.ts`, `tests/sincronizador.test.ts`. Edge: `scripts/e2e-usuarios.mjs` pasó; capturas en `docs/capturas/v03/`, contraseña oculta en la captura.

El recorrido `e2e-pdf` pasó sus 13 pasos en Edge. En el paso 15 se reasignó una orden mediante la API y se comprobó que desaparecía de la lista del técnico anterior junto con su borrador y detalle en IndexedDB. evidencia conservada localmente

## Bloque 2 — Decimales

`formatearDecimal` conserva la escritura decimal y la contrasta con el valor numérico. `textoCriterio` y `textoRespuesta` la usan en interfaz, revisión y render. Se guardan `minTexto`/`maxTexto` en el campo y `textoOriginal` en la respuesta numérica. Los datos históricos sin ese texto usan su representación numérica disponible; los ceros ya perdidos no pueden recuperarse automáticamente.

Los seis ejemplos se regeneraron con criterios dinámicos en zonas PDF con `texto.origen=criterio` y en la macro LaTeX `accriterio`. Baterías conserva 2,20 a 2,30. Prettier, TypeScript y las pruebas focalizadas se ejecutaron sobre una copia del índice del bloque 2. Vitest registró 30 aprobadas y 6 compilaciones reales omitidas.

El e2e registró `68,50`, conservó el cero al recargar y comprobó `68,50 °C` en el texto extraído del PDF por PDF.js. evidencia conservada localmente

## Bloque 3 — Tectonic

Prettier y las pruebas de detección, argumentos y validación estática cubren la prioridad del motor interno, la alternativa XeLaTeX, el entorno del proceso y el rechazo de paquetes antes de compilar. Las pruebas focalizadas de LaTeX registraron 51 aprobadas y 13 omitidas. Las siete pruebas del selector y los paquetes volvieron a pasar con el orden definitivo de `auto`.

`preparar-latex.cmd` devolvió código 2 y mostró la ruta de instalación manual al faltar el binario. Queda pendiente instalar Tectonic 0.17, poblar la caché y comprobar la compilación real con `-C`. En un intento, MiKTeX respondió a la sonda pero agotó los 30 segundos de compilación del ejemplo Genérica. Se detuvo ese intento y se repitió la segunda pasada con un ejecutable explícito ausente. [Guía de LaTeX](LATEX.md)

Las rutas de evidencias históricas identifican material conservado localmente.
