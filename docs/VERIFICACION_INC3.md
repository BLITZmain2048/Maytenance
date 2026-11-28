# Verificación del Incremento 3 — correcciones de revisión

Fecha: 26 de noviembre de 2026. Entorno Windows, Node portátil, sin red ni dependencias nuevas. Estado previo conservado en el commit `b1dc18e` antes de corregir. Se leyeron AGENTS.md y CLAUDE.md de los ancestros; no hay instrucciones adicionales dentro del repositorio.

## Correcciones y evidencia

| Solicitud            | Resultado y verificación                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tiempos              | «Iniciar trabajo» registra `inicio` y cambia a `en_ejecucion` (el botón ya estaba implementado). Cálculo extraído a `src/shared/tiempos.ts`: activo desde inicio/reanudación hasta pausa/impedimento/entrega; espera en pausa/impedimento. Reloj explícito y dos decimales de minuto para evitar ocultar sesiones cortas. Pruebas de intervalos, espera, entrega, reloj abierto y época cero. E2E exige activo > 0; captura final: Activo 0,08 min, Espera 0 min. Sin calificaciones de rapidez. |
| Decimales            | `parsearDecimal` conserva vacío como null y cero como 0, admite coma/punto y rechaza separadores mezclados con explicación. El campo usa texto con inputMode decimal y muestra coma al recuperar. Pruebas del parser y E2E escribiendo/recuperando 68,5 y 12,5.                                                                                                                                                                                                                                  |
| Estados de respuesta | Controles compactos Sin dato / No aplica. Solo los estados distintos de valor muestran «Marcado». Deshacer conserva el valor anterior durante la edición. Revisión visual del técnico móvil: desaparecen «Con valor» y los botones grandes por campo.                                                                                                                                                                                                                                            |
| Nombres              | Etiquetas españolas comunes en constructor, selector de campo y vinculación. Publicación en revisión y selección de OT con nombre y versiones de plantilla, formulario y vinculación. UUID de la OT queda dentro de Detalle técnico. Capturas de constructor, vinculación y revisión.                                                                                                                                                                                                            |
| Avisos               | Guardado verde #35664B, Advertencia ámbar y Error rojo, con palabra explícita. «cero errores» deja de activar el rojo. Captura de vinculación confirma verde.                                                                                                                                                                                                                                                                                                                                    |
| Editor               | Zonas con número, campo y tipo. Foto n.º desde 1, conversión a índice interno desde 0. Cabecera compacta. Barra bajo los menús con Guardar, Vista previa, Publicar y Zoom −/+. Menús abren listas de navegación; Publicar lleva a vinculación. E2E pulsa Guardar, Zoom −/+, Vista previa; captura revisada confirma botones visibles en escritorio y zonas equipo/temperatura/resistencia/resultado/foto_de_placa. Guardar queda deshabilitado en publicación inmutable.                         |
| PDF demo             | Una página A4 vertical con ocho espacios rotulados para el ejemplo. `tests/fixtures/base_rotada.pdf` contiene la página a 90° y se usa en render-pdf.test.ts. `base_recorrido.pdf` conserva la página vertical del recorrido personalizado de cinco campos. Pruebas de tamaño, número de páginas y rotación.                                                                                                                                                                                     |
| Siembra              | `--con-ejemplo` crea publicación de Inspección de motor, ocho zonas y campos con identificadores solicitados, criterio 0–60 °C, dos fotos, observaciones con anexo e instr_seguridad operativo no impreso; OT-125 asignada a ltecnico. Prueba de integración llama dos veces; scripts/verificar-demo.mjs ejecuta dos veces la CLI real y comprueba cuentas, publicación, OT, ejecución, archivo y conservación de credenciales. Evidencia: evidencias/inc3/siembra-demo.json.                    |
| Revisión             | Trabajo y envío se muestran por separado. Medición visible: «68,5 °C — Fuera del criterio configurado (0–60 °C)». Publicación legible y tiempo activo positivo comprobados en captura final.                                                                                                                                                                                                                                                                                                     |

## Comandos ejecutados y salidas

Desde `app/`, usando `../.herramientas/node/node.exe` como ejecutable. Salidas completas y códigos en `evidencias/inc3/verificacion-comandos.txt` y `.json`.

```text
node node_modules/prettier/bin/prettier.cjs --check src tests scripts tools migrations/*.ts
All matched files use Prettier code style!

node node_modules/typescript/bin/tsc --noEmit
(sin diagnósticos, código 0)

node node_modules/vitest/vitest.mjs run
Test Files  7 passed (7)
Tests       60 passed (60)
Duration    67.17s

node node_modules/vite/bin/vite.js build
✓ 117 modules transformed.
✓ built in 4.30s
```

Vite advierte que el bundle supera 500 kB; la compilación termina con código 0. No se agregaron dependencias. Prettier se repitió después de formatear la atribución de fixtures y añadir el comprobador de siembra: código 0.

El E2E usa Edge y datos aislados, prueba edición y geometría, construcción, vinculación, publicación, OT, inicio explícito, captura de foto, persistencia IndexedDB, entrega, revisión, generación y descarga. Comprueba tildes, ñ, °C, Ω, imagen y posición ±2 pt en el PDF. Capturas regeneradas en `capturas/inc3/`: editor, constructor, vinculación, técnico móvil y revisión; inspeccionadas visualmente. PDF y PNG en `evidencias/inc3/`.

La siembra CLI reportó: «dos ejecuciones, 2 cuentas, 1 publicación, 1 OT-125 asignada a ltecnico; sin duplicados y credenciales conservadas».

Las exclusiones Git cubren datos, node_modules, .tmp, dist, _temporales y .herramientas/node y paquetes. No se versionan cuentas, contraseñas ni bases temporales. Los originales y la evidencia anterior permanecen en el historial del commit inicial. Los límites funcionales de incrementos futuros descritos en README siguen vigentes.

Salida final del E2E (código 0):

```text
E2E PDF: 12 pasos verificados (1–11 y 14), cinco capturas, PDF y PNG guardados. Sin errores JavaScript.
Servidor local detenido y puerto cerrado.
```

No quedan correcciones solicitadas pendientes.

Las rutas de evidencias históricas identifican material conservado localmente.
