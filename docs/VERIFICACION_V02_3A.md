# v0.2 parte 3A — Biblioteca y tres ejemplos

Implementación del contrato de ARQUITECTURA §17 y EJEMPLOS_CONTENIDO: Genérica multiactividad, Tableros eléctricos y Transformadores. No se agregaron dependencias ni se usó la red.

Cada carpeta `app/assets/ejemplos/<id>/` contiene formulario v2, respuestas de muestra, fuente LaTeX, copia del estilo común, base PDF, configuración de secciones y zonas, y vinculaciones de ambas modalidades. Los originales se leen desde los assets; crear una copia no los modifica. Motores, baterías y paneles solares corresponden al lote B.

La biblioteca se abre en **Plantillas → Nueva plantilla → Desde ejemplo**. Permite elegir PDF o LaTeX y dar nombre a la copia. `GET /api/ing/ejemplos` y `POST /api/ing/ejemplos/:id/copiar` quedan dentro del control de sesión y rol de ingeniería; la mutación también exige Origin. Cada operación crea formulario, plantilla, recursos privados y vinculaciones con identificadores nuevos, dentro de una transacción y como borradores de la organización. Las pruebas verifican dos copias independientes en ambas modalidades, su edición, y publicación PDF.

El generador `scripts/generar-bases-ejemplo.ts` recorre el catálogo y usa DejaVu incrustada. Produce portada, índice y datos generales, páginas de actividades fijas, modelos clonables de actividades repetibles y cierre. Cada actividad fija dispone de página propia para reservar espacio suficiente a observaciones y grilla. Las fotos que exceden cuatro pasan al anexo. Los ejemplos incluyen 0, 1, 4 y 6 fotos, No realizada con motivo y No aplica; las muestras eléctricas incluyen valores dentro y fuera del criterio de ejemplo.

El estilo LaTeX común usa geometry, array, booktabs, fancyhdr, lastpage y tabularx. Incluye encabezado con OT y pie «n de N», portada separada, índice en página 2, resumen de repetibles, detalle, tablas de mediciones y anexo. Los comandos `\acsinunidad` y `\acevaluacion` separan el valor y la evaluación; tienen la misma validación de ámbito que `\acunidad`. La evaluación conserva el cero, distingue Dentro/Fuera y usa Sin dato cuando falta el dato o no existe criterio. Los recursos `.tex` se copian al directorio aislado de compilación y viajan por el mecanismo existente de recursos y respaldo ZIP.

Comandos locales desde la raíz del repositorio, usando `.herramientas/node/node.exe`:

```text
scripts/generar-bases-ejemplo.ts
scripts/renderizar-ejemplos.mjs
scripts/verificar-v02-parte3a.mjs
```

La verificación automatizada registra sus estados en `docs/evidencias/v02/parte3a_verificacion/resultados.json`. Incluye Prettier, TypeScript, dos pasadas de Vitest, Vite build y los recorridos e2e. Las evidencias de regresión se guardan en rutas nuevas para conservar las anteriores.

`scripts/renderizar-ejemplos.mjs` genera los PDF sobre base y sus PNG por página en `docs/evidencias/v02/ejemplos/`: Genérica 10 páginas, Tableros 13 y Transformadores 12. Revisión visual de portada y revisiones con firmas, índice, datos generales, estados y motivo, textos dentro de sus recuadros, tildes, unidades, grillas 2×2, referencia a fotos 5–6 y anexo, y cierre completo. No se observaron solapes ni advertencias de desborde. La ilustración JPEG local usada en fotos y logo es material de prueba del proyecto, no una fotografía de una intervención real.

Captura de la biblioteca: `docs/capturas/v02/biblioteca.png`.

Limitación de esta ejecución: no se detecta un motor LaTeX disponible. Las pruebas que compilan usan `skipIf`; el renderizador informa la ausencia y continúa con PDF. No se generaron ni se revisaron PDF LaTeX en este entorno. La publicación LaTeX requiere motor, y los e2e correspondientes conservan su salida documentada 2 cuando falta. Claude debe ejecutar la compilación y revisar esas salidas con su motor real.

Resultados: Prettier, tsc y Vite build correctos; Vitest con 166 pruebas aprobadas y 16 omitidas por ausencia de motor, en ambas pasadas. E2E biblioteca, PDF, offline, respaldo, multiactividad y portada con código 0. E2E LaTeX, API LaTeX, respaldo LaTeX y portada LaTeX con código esperado 2, tras verificar la ausencia de motor. Los tres recorridos adicionales LaTeX se registran también en `resultados-latex.json`.

Correcciones tras la revisión de Claude con TeX Live: los resúmenes preparan sus filas fuera de la alineación con `\filasactividad`, y el índice usa `\filastodasactividades`. El `.sty` congela los datos mediante expansión protegida; la validación rechaza recorridos dentro de tabular, tabularx, longtable y array. Se documenta el uso en LATEX.md. Se amplió la columna Versión de la portada, y la página posterior a titlepage continúa con número 2. El compilador admite hasta tres pasadas ante Rerun, undefined references o Label(s) may have changed; solo publica diagnósticos de la última pasada, conservando el log completo. Se agregaron pruebas de motor con 0, 1 y 5 instancias, ambos preparadores, caracteres especiales escapados, numeración total resuelta y ausencia de Overfull en los ejemplos. Estas pruebas siguen omitidas en este entorno sin motor utilizable y requieren ejecución de Claude.

Las rutas de evidencias históricas identifican material conservado localmente.
