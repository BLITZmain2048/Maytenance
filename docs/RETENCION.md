# Retención y respaldos

`RETENCION_DIAS` admite un número positivo de días (por defecto 7). Una evidencia vence desde su recepción; las respuestas desde su primera recepción. Editar o reenviar no extiende esas fechas. Los informes y ZIP almacenados vencen al menor vencimiento de sus datos incluidos. Descargar no borra nada ni amplía la ventana.

Desde el vencimiento, las rutas privadas bloquean el acceso con 410 aunque aún exista el archivo. Cada 15 minutos, mientras el servidor esté abierto, la purga elimina los archivos físicos vencidos de tipo evidencia, informe y respaldo. Se puede ejecutar también, con el servidor detenido, desde `app`: `node src/server/purgar.ts` usando el mismo `DATA_DIR`. PGlite no debe abrirse simultáneamente desde dos procesos.

Tras eliminar el archivo se marca `eliminado`. Si falla se marca `error_eliminacion`, se conserva el error y se reintenta en la próxima pasada; cada intento queda en `registro_retencion`. La ausencia física previa se trata como eliminación completada. Las respuestas y observaciones vencidas se vacían y se conserva la OT, fechas, revisión, la marca `datos_vencidos` y el registro de retención. Se vacían también los motivos de eventos de la ejecución vencida. Se conservan los metadatos del informe y los datos de sistema congelados (identificación de OT, responsables y versiones), sin las respuestas ni imágenes.

Desactivar el enlace significa bloquear la lectura desde el vencimiento. Eliminar el archivo significa quitar sus bytes del almacén. Borrar metadatos sería eliminar filas: esta purga conserva las filas mínimas de auditoría y no elimina la OT. Son operaciones distintas.

Nunca vencen las plantillas, PDF base, fuente LaTeX, recursos, formularios, vinculaciones, publicaciones ni usuarios. Los archivos pendientes sin recepción no tienen todavía bytes ni vencimiento propio; el contenido de respuestas que los referencia sí tiene su ventana.

El ZIP contiene manifiesto de formato 1, respuestas y observaciones, formulario y vinculaciones publicados, plantilla PDF o LaTeX, recursos, fuentes DejaVu y licencia, fotos disponibles y último informe disponible. El manifiesto lista bytes y SHA256 de cada archivo de contenido; se excluye a sí mismo para evitar una huella circular. Esto detecta alteraciones accidentales, no sustituye una firma digital. Faltantes producen nombre `-parcial-` y lista `pendientes`; el regenerador rechaza reconstruir un informe incompleto.

Regeneración desde `app`: `node tools/regenerar.ts respaldo.zip salida.pdf`; desde Windows también `regenerar.cmd respaldo.zip salida.pdf`. Requiere Node >=22.18 y las dependencias ya instaladas de este proyecto. No usa BD, servidor, DATA_DIR ni red. En LaTeX requiere XeLaTeX o Tectonic local y sus paquetes en caché; `LATEX_CMD` permite elegir el motor. Usa el servicio de compilación con las fuentes y estilo del ZIP. Sin motor utilizable devuelve código 2; integridad incorrecta devuelve 1. PDF usa el mismo `render-pdf.ts` que el servidor. Los datos de sistema del informe y la zona horaria se conservan en el respaldo.

Quedan fuera las copias de seguridad del sistema operativo, respaldos ya descargados, papelera y borradores offline de los dispositivos. La eliminación física local no garantiza borrado forense en discos o snapshots. En Supabase se deberán revisar versiones de objetos, políticas de Storage y backups del proveedor antes de adoptar el adaptador.

Para E2E hay una ruta de desarrollo `POST /api/ing/desarrollo/ordenes/:id/vencer`: exige sesión de ingeniero, organización de la OT y cabecera `x-retencion-token` igual a `DEV_RETENCION_TOKEN`. Solo se registra con ese secreto configurado y fuera de producción. Fuerza vencimiento y purga de esa OT. No habilitarla en despliegues de uso real.
