# Verificación del diseño 2 de Maytenance

La revisión compara el marco y el registro con [Conductor en escritorio](../diseno/capturas/conductor-escritorio.png), y aplica el brief de diseño al resto de las pantallas. La referencia de la banda inferior de LaTeX es [Mesa técnica](../propuestas/E_mesa_tecnica/capturas/plantilla_escritorio.png).

## Capturas revisadas

| Pantalla                                                         | Tamaño     | Observación                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Órdenes](capturas/diseno/ordenes.png)                           | 1440 × 900 | Conserva el marco de tres columnas, la fila activa azul con regla lateral y el seguimiento debajo del registro. La demo siembra OT-127 y OT-125. Descripción y vencimiento usan la tipografía de interfaz. La OT seleccionada determina el contenido de Propiedades. |
| [Nueva OT](capturas/diseno/nueva-ot.png)                         | 1440 × 900 | El alta usa un panel con grupos de identificación y ubicación, asignación y publicación, y programación. La captura muestra el técnico y la publicación de Tableros eléctricos.                                                                                      |
| [Revisión de OT](capturas/diseno/revision-ot.png)                | 1440 × 900 | El resumen de OT-127 reúne trabajo, envío, tiempos, vencimiento y actividades por estado. Desde el encabezado se accede al historial y a la descarga del respaldo. Las mediciones y evidencias quedan agrupadas por sección e instancia.                             |
| [Biblioteca](capturas/diseno/biblioteca.png)                     | 1440 × 900 | Los seis ejemplos del catálogo presentan nombre, modalidades, número de actividades y descripción en filas. El formulario de copia utiliza el ejemplo seleccionado.                                                                                                  |
| [Editor PDF](capturas/diseno/editor-pdf.png)                     | 1440 × 900 | Barra con iconos rotulados, secciones a la izquierda, hoja blanca centrada sobre gris y propiedades agrupadas a la derecha. La zona activa usa el azul de selección. El lienzo conserva desplazamiento propio al aumentar el zoom.                                   |
| [Editor LaTeX con error](capturas/diseno/editor-latex-error.png) | 1440 × 900 | Fuente y numeración en Cascadia Mono, último PDF válido a la derecha y banda inferior oscura con nivel, icono y acceso a línea y columna. El estado del motor queda sobre el código.                                                                                 |
| [Constructor](capturas/diseno/constructor.png)                   | 1440 × 900 | Secciones a la izquierda y tabla editable de campos de Tableros eléctricos a la derecha. El borrador y la vista previa móvil permanecen en la barra del constructor.                                                                                                 |
| [Vinculación](capturas/diseno/vinculacion.png)                   | 1440 × 900 | Selectores y publicación sobre la tabla. Cada fila presenta tipo, destinos actuales y estado. «Editar zonas» despliega las alternativas para ese campo.                                                                                                              |
| [Usuarios](capturas/diseno/usuarios.png)                         | 1440 × 900 | El alta y el registro tienen áreas propias. El estado de la cuenta usa la etiqueta de inspección y la desactivación usa el borde de peligro.                                                                                                                         |
| [Organización](capturas/diseno/organizacion.png)                 | 1440 × 900 | Datos de empresa e identidad de los informes tienen grupos propios. La captura corresponde a Planta central.                                                                                                                                                         |
| [Órdenes en tablet](capturas/diseno/ordenes-tablet.png)          | 834 × 1112 | El explorador se vuelve horizontal. El registro conserva Propiedades en paralelo, con ajuste de texto en celdas y códigos de OT en una línea.                                                                                                                        |

## Pruebas y alcance

- Prettier cubre fuentes, pruebas, scripts, herramientas y migraciones TypeScript de la app, la configuración de Vite y los scripts de la raíz modificados.
- TypeScript usa `tsc --noEmit`. Vite genera `dist` sin avisos.
- Vitest aprobó 233 de 233 pruebas en 23 archivos en cada una de dos pasadas.
- Pasaron 11 de 11 recorridos E2E. La cobertura incluye PDF, LaTeX por UI y API, trabajo sin conexión, multiactividad, respaldos PDF y LaTeX, biblioteca, portadas PDF y LaTeX, y usuarios. Sus artefactos de ejecución quedan en temporales del proyecto.
- Edge comprueba las pantallas de ingeniería a 1440 × 900, 834 × 1112 y 390 × 844. En móvil, las filas de Órdenes se reorganizan por rótulo y enlazan al panel de Propiedades. Los editores apilan sus paneles y mantienen el desplazamiento dentro del lienzo o del código. Los tres tamaños se verificaron sin desborde horizontal de página. Las tablas anchas conservan desplazamiento propio, incluida la descripción del catálogo en móvil.
- Con la demo se comprobó el filtro, la selección de OT con Intro y foco de 2 px, la reasignación desde Propiedades, la navegación de una galería con flechas y Esc, el retorno del foco a la miniatura, y la generación y aprobación de un informe. Se revisaron también los rótulos «Dentro» y «Fuera» en Termografía, la cuadrícula de esa actividad y el historial con la versión aprobada. La galería emplea las ilustraciones de la maqueta, guardadas como evidencias autorizadas.
- Los colores propios de la interfaz y los recursos estáticos de la marca PWA se concentran en `app/src/web/estilo/`. El contraste mínimo de texto en la comprobación de Conductor es 4,66:1. Los acrónimos técnicos y los identificadores conservan su grafía.
- XeLaTeX de MiKTeX 25.12 ejecuta los recorridos que compilan LaTeX. La comprobación con el binario de Tectonic y su caché sigue pendiente de la parte anterior.

## Reproducir las capturas

Desde la raíz del repositorio con el Node portátil, Edge y XeLaTeX disponibles.

```powershell
$env:LATEX_MOTOR = 'xelatex'
Push-Location app
& ../.herramientas/node/node.exe scripts/build.mjs
Pop-Location
& .herramientas/node/node.exe diseno/contraste.mjs --app
& .herramientas/node/node.exe scripts/capturar-diseno-2.mjs
```

Las rutas de evidencias históricas identifican material conservado localmente.
