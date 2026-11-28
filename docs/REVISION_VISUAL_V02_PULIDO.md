# v0.2 parte 1: pulido de interfaz

Revisión del 27 de noviembre de 2026. Cambios locales, sin red ni dependencias nuevas. El render de informes permanece intacto.

## Comprobación visual

- Constructor a 1440 × 900 (evidencia conservada localmente) y página completa (evidencia conservada localmente): árbol con acciones a la izquierda; propiedades con etiquetas encima, grupos Actividad, Repetición y Campos; tabla compacta y editor por selección; tipos y límites en español. Vista previa lateral de 390 px. Instrucciones con altura mínima de 100 px.
- Actividad y fotos (evidencia conservada localmente): título único; estados segmentados con color, borde, marca y aria-pressed; dos columnas de fotos numeradas; acciones Repetir y Eliminar con objetivos de 44 px; selector oculto único por campo, activado con botones. Anterior y Siguiente en barra inferior fija. También se conserva la página completa (evidencia conservada localmente).
- Lista offline (evidencia conservada localmente): filas de al menos 56 px, número, título, estado con palabra y color, indicador de acceso; repeticiones sangradas y Agregar tablero. Generales y Cierre vacíos no aparecen en la lista técnica.
- Con omisiones (evidencia conservada localmente): panel agrupado, enlace a la actividad, explicación y entrega deshabilitada. Sin omisiones (evidencia conservada localmente): Todo completo y entrega habilitada.
- Revisión (evidencia conservada localmente): título único por actividad fija; estados de color; mediciones 0 °C y 5 °C; resumen de tres realizadas, una no realizada y una no aplica; duración activa legible en segundos.

## Verificación reproducible

Desde app, con el Node portátil del repositorio: `../.herramientas/node/node.exe scripts/verificar-v02.mjs`.

El recorrido ejecuta Prettier --check, TypeScript, Vitest dos veces, Vite build y los cuatro e2e en Edge (PDF, offline, respaldo y multiactividad). Resultados y salidas: evidencia conservada localmente. Vitest: 126 aprobadas y cuatro omitidas por ausencia del motor LaTeX, en cada pasada. Los casos nuevos comprueban duraciones breves, minutos y horas. El e2e verifica además tamaño táctil, cuadrícula, selector oculto, aria-pressed, ausencia de secciones vacías, unidades, resumen, omisiones y entrega.
