# Verificación del diseño 1 de Maytenance

Se eligieron Troquel y Conductor. Los tokens, los controles compartidos y los componentes `Logo`, `Icono` y `Estado` viven en `app/src/web/estilo/`. El marco de ingeniería ya usa este sistema. El registro de órdenes y los editores conservan sus recorridos para la parte 2.

## Comparación visual

| Pantalla                                                                                                                           | Comparación con la maqueta Conductor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Marco del ingeniero](capturas/diseno/marco-ingeniero.png), 1440 × 900                                                             | La barra carbón, los dos niveles de navegación, el Explorador de 224 px, Propiedades de 276 px y la barra de estado siguen la composición de la [maqueta de escritorio](../diseno/capturas/conductor-escritorio.png). La captura usa las dos órdenes sembradas en el servidor. El registro conserva sus controles de reasignación y las acciones de edición aparecen en la barra contextual del editor PDF. Propiedades muestra los datos del espacio de trabajo.                                                                                                                     |
| [Mi trabajo](capturas/diseno/tecnico-mi-trabajo.png) y [lista de actividades](capturas/diseno/tecnico-actividades.png), 390 × 844  | La navegación sigue la orden, el formulario publicado y sus instancias. Las tarjetas muestran la etiqueta de inspección y el avance. La cuenta del técnico se abre desde el nombre en la barra superior.                                                                                                                                                                                                                                                                                                                                                                              |
| [Actividad](capturas/diseno/tecnico-actividad.png) y [cuadrícula de fotos](capturas/diseno/tecnico-actividad-fotos.png), 390 × 844 | La [maqueta móvil](../diseno/capturas/conductor-movil.png) muestra tres pasos e incluye las cuatro evidencias en un solo alto de pantalla. OT-127 tiene nueve pasos y actividades repetibles. El segmento de estado y las mediciones con unidades siguen la retícula de dos columnas. Los criterios, las observaciones y las acciones de foto de 44 px requieren desplazamiento vertical. La barra de guardado queda al alcance durante el desplazamiento. Las fotos ficticias se generan con el script del proyecto y se sirven por la ruta autorizada de archivos de la aplicación. |
| [Entrega](capturas/diseno/tecnico-entrega.png), 390 × 844                                                                          | La revisión agrupa omisiones por actividad e instancia y permite volver a corregirlas. La captura muestra una orden completa y la acción Confirmar entrega.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| [Acceso de escritorio](capturas/diseno/acceso-escritorio.png) y [acceso móvil](capturas/diseno/acceso-movil.png)                   | Las maquetas de Conductor cubren el marco y la actividad. Ingreso, Definir contraseña y Cambiar contraseña aplican la misma tipografía, bordes y acento al formulario con el símbolo Troquel de 64 px.                                                                                                                                                                                                                                                                                                                                                                                |

## Comprobaciones

- `node diseno/contraste.mjs --app` valida los tokens de la app contra Conductor. El contraste mínimo de los pares de texto probados fue **4,66:1**. Contornos de controles y focos superan **3:1**. El texto blanco sobre el botón azul alcanza **7,76:1**.
- Edge verificó el acceso, el marco y terreno a 390 × 844, 834 × 1112 y 1440 × 900 sin desborde horizontal de página. Se revisaron las capturas y se comprobó el foco de los campos, Mostrar/Ocultar e Ingresar por teclado, además de entrar a la OT y abrir una actividad con Enter. Los botones visibles del técnico alcanzaron 44 px.
- Los informes de ejemplo usan el nombre de empresa en el encabezado y «Generado con Maytenance» en el pie. Las pruebas extraen ambos textos del PDF y de la salida real de XeLaTeX. Se regeneraron las siete bases PDF.
- Prettier, TypeScript y la compilación de Vite pasaron. Vite no emitió avisos de tamaño. Vitest aprobó 233 de 233 pruebas en cada una de dos pasadas, con XeLaTeX de MiKTeX 25.12.

- Pasaron los 11 recorridos de extremo a extremo. Se probaron multiactividad, trabajo sin conexión, PDF, LaTeX por UI y API, respaldo PDF y LaTeX, biblioteca, portada PDF y LaTeX y gestión de usuarios. En portada se actualizaron los selectores y el cierre de Edge, con el mismo conjunto de aserciones. Las salidas de los recorridos se aislaron en un directorio temporal del proyecto.

## Reproducir

Los siguientes comandos se ejecutan desde la raíz con Node portátil y XeLaTeX disponibles.

```powershell
$env:LATEX_MOTOR = 'xelatex'
& .herramientas/node/node.exe diseno/contraste.mjs --app
Push-Location app
& ../.herramientas/node/node.exe node_modules/typescript/bin/tsc --noEmit
& ../.herramientas/node/node.exe node_modules/vite/bin/vite.js build
Pop-Location
& .herramientas/node/node.exe scripts/capturar-diseno-1.mjs
```

Las rutas de evidencias históricas identifican material conservado localmente.
