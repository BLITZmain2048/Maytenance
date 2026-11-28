# Verificación v0.2 parte 1 — integración multiactividad

Fecha: 27-11-2026. Se conectó el modelo v2 al flujo de producción. El corte previo se conserva al final de este documento como historial.

## Bloques integrados

1. **Servidor y lecturas.** Las versiones y detalles exponen `esquemaV2` y `respuestasV2`; las publicaciones v1 conservan su esquema original para el render histórico. Los detalles v1 de IndexedDB se normalizan también en lectura. Formularios v2 se guardan sin aplanar su estructura. API técnica: `PUT /ordenes/:id/v2/respuestas` por campo/estado/motivo; `POST /ordenes/:id/v2/instancias` para agregar, renombrar y eliminar. Ambas requieren `opId`, `revisionBase` y autorización sobre la OT, y usan la tabla persistente de operaciones dentro de la transacción. Las revisiones futuras se rechazan; las anteriores se aplican al campo o propiedad indicada, conservando las restantes. La última escritura recibida de esa propiedad prevalece. Las OT v1 continúan utilizando su API histórica.
2. **Fotos.** Migración SQL 005: actividad, UUID de instancia y fecha de retirada. Se comprueban OT, propietario, actividad, instancia, campo e índice. No hay máximo implícito. Eliminar una foto reindexa las restantes dentro del mismo campo. Eliminar una repetición marca sus archivos como retirados y conserva el vencimiento normal, sin borrar evidencia inmediatamente. La entrega admite archivos pendientes, conservando su estado de envío independiente.
3. **Técnico móvil.** Lista con estados y avance, instrucciones, botones grandes de estado, motivo, rótulos, campos y cuadrícula de fotos. Agregar, renombrar y eliminar repeticiones con confirmación; Anterior/Siguiente, omisiones identificadas por actividad e instancia, eventos de inicio/pausa/reanudación y entrega. Reutiliza IndexedDB y la cola con estados en cada tarjeta, reapertura sin red y reintento. Cada entrada HTML lleva un identificador por instancia.
4. **Constructor.** Los formularios nuevos usan v2; los históricos mantienen su editor. Generales / Actividades / Cierre, fija/repetible, min/max opcional, instrucciones, permiso No aplica, patrón o campo de rótulo, campos y fotos sin límite por defecto. Reordenar, duplicar y eliminar actividades y campos; vista previa móvil. Los identificadores se conservan al editar etiquetas.
5. **Ingeniería.** Revisión por actividad e instancia con estado, motivo, criterios, fotos y tiempos de la OT. Vinculación con nombres `Actividad › Campo`, `Generales › Campo` y `Cierre › Campo`; referencias estables `actividad.campo`, `generales.campo`, `cierre.campo` también admitidas por los datos LaTeX.
6. **ZIP y regeneración.** Manifiesto v2 para publicaciones nativas v2, respuestas y formulario estructurados, referencias de fotos por actividad/instancia/campo/índice y huellas. Se comprueban también las fotos referenciadas antes de regenerar. Los ZIP v1 continúan admitidos. En esta parte, el render de las zonas existentes representa todas las instancias como valores rotulados con estado/motivo, y conserva todas las fotos en la colección del campo. No escoge silenciosamente una sola instancia.
7. **Edge.** `scripts/e2e-multiactividad.mjs`: dos fijas, una repetible, cuatro fotos sin máximo configurado, motivo, tres repeticiones finales, No aplica, cero numérico, eliminación confirmada, cierre y reapertura offline, entrega y revisión. También ejercita duplicar/reordenar/eliminar en el constructor y compara el esquema guardado. Capturas: constructor (evidencia conservada localmente), actividad y fotos (evidencia conservada localmente), lista offline (evidencia conservada localmente), revisión (evidencia conservada localmente).
8. **Contrato.** Se incluye la ampliación de Claude en `ARQUITECTURA.md` §14–§17 que estaba pendiente de incorporar a Git.

Commits de implementación: `ecb0167`, `d79d327`, `eeb83be`, `71fff3a`, `52cbca8` y `48bc339`; cada bloque se cerró con comprobaciones en verde.

## Verificación final

Ejecutor reproducible: desde `app/`, `../.herramientas/node/node.exe scripts/verificar-v02.mjs`. Sin red ni instalaciones. Los nueve comandos finalizaron con código 0. Logs UTF-8 y códigos de salida: evidencia conservada localmente.

| Comprobación                                               | Resultado final                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Prettier `--check src tests scripts tools migrations/*.ts` | Verde                                                                              |
| TypeScript `--noEmit`                                      | Verde                                                                              |
| Vitest, dos pasadas completas con un worker                | Verde en ambas: 14 archivos, 121 pasan, 4 omitidas; 27.652 s / 28.213 s de proceso |
| Vite build                                                 | Verde                                                                              |
| Edge: PDF, offline, respaldo, multiactividad               | Los cuatro verdes, sin errores JavaScript en el recorrido multiactividad           |

La prueba API v2 comprueba idempotencia tras cerrar y reabrir la BD, rechazo de opId reutilizado, permisos entre técnicos e instancias, cuatro fotos, reindexación, retención al eliminar, motivo obligatorio, entrega y bloqueo posterior. El PDF v2 contiene generales, cierre y rótulo/motivo de instancia; su texto coincide con el regenerado desde el ZIP. Las pruebas de regresión existentes conservan comprobaciones de texto y geometría en rotaciones 0/90/180/270. No se afirma igualdad binaria de PDF ni cobertura de todas las publicaciones históricas.

Las cuatro pruebas omitidas requieren un motor LaTeX real; PDF.js puede advertir de bindings de canvas ausentes en Node. Los e2e usan Edge para el render. El e2e PDF crea por API un borrador v1 vacío y continúa editándolo en la UI histórica para conservar esa regresión; el nuevo constructor v2 se ejercita en el e2e multiactividad. `EVIDENCIAS_V02=1` dirige nuevas evidencias a v02 sin sobrescribir los históricos.

## Alcance posterior

La portada y sus datos de organización/revisión (§15), las páginas clonadas por instancia y comandos de iteración LaTeX/grillas con anexos de §16, y la biblioteca de seis conjuntos de §17 corresponden a las partes 2 y 3. No se presentan como implementados aquí. La revisión muestra tiempos de la OT; el contrato de instancia de §14 no incluye tiempos propios por instancia.

---

# Histórico: corte parcial bef0f8e

Fecha: 27-11-2026. Este commit entrega la base compartida del modelo; **la parte 1 sigue incompleta**. No habilita todavía formularios v2 en el flujo de producción.

## Implementado

- Tipos `EsquemaV2`, `RespuestasV2`, `Actividad`, `EstadoActividad` e `InstanciaActividad` en `app/src/shared/modelo.ts`, según §14.
- Conversión pura v1→v2, sin mutar originales: cada paso se transforma en actividad fija realizada; UUID v8 determinista por paso, local a cada OT. Conserva valores cero, campos ausentes y respuestas históricas ajenas al esquema (en generales). Las lecturas v2 devuelven copias independientes.
- Adaptador explícito al render histórico que rechaza repeticiones y referencias ambiguas. Está probado, pero aún no conectado a las lecturas de producción.
- Validadores compartidos v2: estados, motivo, permiso No aplica, obligatorios solo para realizada, generales/cierre, min/max, UUID y orden únicos, ids locales por actividad y omisiones con rótulo de instancia. Borrador permite trabajo incompleto.
- Reductor puro de agregar/eliminar por UUID estable, con reintentos inmediatos sin duplicar; respeta min/max y devuelve las fotos retiradas para conservar su retención normal. No constituye todavía idempotencia persistente por `opId` ni implementa permisos.
- `Campo.fotos.max` opcional. La validación compartida, la captura móvil y la ruta de subida usan ausencia de máximo como ilimitada. Se conserva todo máximo explícito. El constructor existente sigue creando campos con máximo 3: falta ofrecer ahí la opción sin límite.

## Verificación ejecutada

Desde `app/`, con `../.herramientas/node/node.exe`, sin instalar dependencias:

| Comando                                                                                  | Resultado                                                                          |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `node_modules/prettier/bin/prettier.cjs --check src tests scripts tools migrations/*.ts` | Verde                                                                              |
| `node_modules/typescript/bin/tsc --noEmit`                                               | Verde                                                                              |
| `node_modules/vitest/vitest.mjs run --maxWorkers=1` (primera pasada final)               | 14 archivos; 119 pasan, 4 omitidas; 68,41 s                                        |
| `node_modules/vitest/vitest.mjs run --maxWorkers=1` (segunda pasada final)               | 14 archivos; 119 pasan, 4 omitidas; 63,76 s                                        |
| `scripts/build.mjs` (Vite)                                                               | Verde                                                                              |
| `scripts/e2e-pdf.mjs`, Edge                                                              | Verde: publicación, OT, foto, offline, entrega, revisión, generación y geometría   |
| `scripts/e2e-offline.mjs`, Edge                                                          | Verde: reapertura sin red, persistencia, recepción, 4xx y reintento sin duplicados |
| `scripts/e2e-respaldo.mjs`, Edge                                                         | Verde: ZIP, purga, respuesta 410 y regeneración sin servidor                       |
| `scripts/e2e-multiactividad.mjs`                                                         | Pendiente; aún no creado                                                           |

Las cuatro pruebas omitidas pertenecen a los grupos condicionados a disponer de un motor LaTeX real. PDF.js avisa de bindings de canvas ausentes; la extracción de texto y los recorridos Edge completaron correctamente. Una primera ejecución detectó que el identificador interno de fuente de PDF.js contiene un prefijo distinto por documento; la comparación final normaliza exclusivamente ese prefijo y mantiene igualdad exacta de texto, orden, dimensiones y matrices de posición, en 0/90/180/270°. Las pruebas no afirman igualdad binaria del PDF ni cubren todavía todas las publicaciones históricas.

Los tres e2e se ejecutaron mediante copias temporales de los scripts que solo cambian las rutas de captura/evidencia a `docs/evidencias/v02_1/`; se eliminaron esas copias al terminar. Así se conservaron las evidencias históricas. Logs, capturas y documentos nuevos: evidencia conservada localmente. Estas capturas son del flujo v1 de regresión, no de una interfaz multiactividad.

## Pendiente exacto para completar la parte 1

1. Conectar la conversión a **todas** las lecturas: repositorio/versiones, detalle de OT, render, respaldo, regenerador, datos locales y sincronización. Mantener una vía explícita para renderizar publicaciones v1 y ampliar la regresión a sus fixtures reales.
2. Persistencia/API v2: guardado por campo y estado, operaciones de instancia autorizadas por OT y envueltas en `idempotente(opId)`, resolución de concurrencia, migración de referencias de fotos a actividad/instancia/campo/índice y marcado para retención normal al eliminar. Añadir pruebas de idempotencia persistente y permisos entre OT.
3. Invocar los validadores v2 en las rutas de guardado/entrega y en el cliente; presentar la lista agrupada de omisiones. Hoy son funciones disponibles, no reglas v2 activas en la aplicación.
4. Constructor con Generales/Actividades/Cierre, fija/repetible, min/max, instrucciones, rótulo por patrón/campo, No aplica, campos, ids estables, agregar/reordenar/duplicar/eliminar y vista previa móvil; opción de fotos sin límite.
5. Técnico: lista con estados y avance, ficha con instrucciones/estados/motivos, repeticiones y confirmación al eliminar con fotos, navegación Anterior/Siguiente; cola offline v2 y estado por campo.
6. Revisión de ingeniería agrupada por actividad/instancia, criterios, fotos y tiempos.
7. Vinculación con etiquetas Actividad › Campo / Generales / Cierre, generales/cierre en zonas PDF y compatibilidad de referencias LaTeX.
8. ZIP/manifiesto v2 y `tools/regenerar.ts`, pruebas de regeneración v2.
9. Crear y ejecutar el e2e multiactividad completo solicitado (2 fijas + 1 repetible, 4 fotos, motivo, 3 repeticiones, No aplica, recarga offline, entrega y revisión) y las cuatro capturas en `docs/capturas/v02/`.

No se adelantaron portada, render por secciones ni biblioteca de seis plantillas (partes 2 y 3). `docs/ARQUITECTURA.md` tenía cambios al comenzar: se conservaron sin incluirlos en este commit.

Las rutas de evidencias históricas identifican material conservado localmente.
