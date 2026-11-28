# Revisión del Incremento 4 y datos de sistema

Windows, Node portátil 22.23.5, sin red ni dependencias nuevas. Todos los cambios quedan dentro del proyecto.

- Vitest usa 30 s por prueba y 60 s por hook. Se retiraron overrides de 10/20 s que anulaban el timeout global. Scrypt mantiene N=32768.
- La aserción de sesiones compartía la BD con bucles de ingresos de pruebas anteriores. Un timeout de Vitest no cancela esos bucles: la verificación scrypt y la emisión de sesión pueden finalizar después del DELETE del siguiente beforeEach. El helper ahora drena las solicitudes antes de cerrar y su generación invalida la continuación de un bucle que haya terminado por timeout. No se debilitó la aserción de logout ni se cambió la autenticación del producto.
- sin-bom inspecciona únicamente src, tests, scripts, tools, assets/latex, ejemplos .tex, migrations y archivos raíz. No recorre datos, paquetes ni evidencias.
- El parser deduplica por archivo, línea y mensaje; macros LaTeX legibles con terminadores numéricos conservados. Plantilla técnica con tabla, dos minipages, observaciones y pie. Anchos de medición dejan espacio para tabcolsep.
- e2e-latex-api.mjs usa fetch, datos aislados y cierre del servidor en finally. Incluye fechas de la OT, dos archivos distintos con la foto real y caracteres especiales. Sin motor devuelve 2 y «requiere motor». La rama con motor fue confirmada por Claude en Linux antes de la ampliación de datos de sistema; debe repetirse con dicha ampliación.

Datos de sistema: ot_codigo, ot_titulo, ot_equipo, ot_ubicacion, tecnico_nombre, ingeniero_nombre, fecha_entrega, fecha_generacion y publicacion (nombre y versiones). Son independientes de las respuestas. LaTeX usa \orden{id}, con validación estática y el mismo escape; bitacora-datos.tex los declara con prefijo orden@. En PDF, el selector incluye el grupo «Dato de la orden» y las zonas usan sistema:<id>. La vinculación los identifica como «Dato de sistema». No forman parte del formulario técnico ni agregan obligaciones. El servidor construye los valores desde la OT, usuarios y publicación y los congela en informes.datos_sistema (migración 003) al generar cada informe. Fechas en UTC ISO 8601. La plantilla PDF demo nueva incluye ot_codigo; las publicaciones anteriores se conservan inmutables.

Pruebas nuevas: referencia de sistema inexistente con línea, escape completo, PDF extraído con fuente confiable aunque el técnico intente introducir un valor homónimo, y persistencia del snapshot pese a modificar la OT después de generar.

Verificación: Prettier, TypeScript y build aprobados. e2e-pdf pasó completo en la repetición, con PDF.js, imagen, texto y coordenadas. La primera ejecución falló al guardar después de una reconexión/recarga; se conserva el registro para revisar el flujo con la cola del Incremento 5a. e2e-latex-api terminó con código 2, «requiere motor», y servidor detenido. Logs de la revisión en docs/evidencias/inc4/revision/.

Las cuatro omitidas son las dos pruebas de «motor real» y las dos variantes (1/3 imágenes) de «regresión de fotos con motor». No se presenta la omisión como compilación aprobada.

Dos suites consecutivas finales: 88 aprobadas y 4 omitidas en cada una (92 totales, 10 archivos); 36,26 s y 37,19 s. Código 0 en ambas.

Las rutas de evidencias históricas identifican material conservado localmente.
