# Revisión visual final

Revisión de Codex con playwright-core y Microsoft Edge real, Windows, 27-11-2026. Capturas de página completa con viewport escritorio 1440×900, tablet 834×1112 y móvil 390×844. Las pantallas largas conservan desplazamiento vertical. Cada PNG tiene un JSON con ancho del documento y controles del técnico menores de 44 px.

## Problemas encontrados y correcciones

| Problema                                                               | Corrección                                                                                                                                     | Evidencia                                                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| «m?ximo», «m?nimo», «f?sica», «regeneraci?n» y dos «L?nea»             | Acentos UTF-8; prueba sin-bom analiza literales mediante AST y detecta letra-interrogación-letra, excluyendo URLs y ?url; ?. y ?? no coinciden | tests/sin-bom.test.ts                                                                         |
| Etiquetas de cabecera LaTeX justificadas con huecos                    | Columnas con raggedright y arraybackslash usando array                                                                                         | app/assets/ejemplos/plantilla_inspeccion.tex; pendiente nueva compilación real de este cambio |
| Enlace «Mi trabajo» menor de 44 px                                     | Enlaces del técnico con inline-flex, mínimo 44 px; controles y summary de pausa también de 44 px                                               | tecnico-inicio_movil.png y JSON                                                               |
| Lienzo PDF a 100 % recortado en móvil                                  | Zoom inicial y cambio de breakpoint a 50 %; conserva coordenadas del documento; se puede ampliar y desplazar el lienzo                         | editor-plantilla-escritorio_movil.png                                                         |
| Identificadores de campos sobre zonas y UUID de publicación en detalle | Etiquetas de campo legibles; retirado detalle UUID                                                                                             | editor-plantilla-escritorio_escritorio.png; revision_escritorio.png                           |
| Foco incompleto en select, textarea y summary                          | Regla focus-visible común con contorno azul de 3 px y separación                                                                               | Navegación por teclado del e2e                                                                |
| Técnico descargaba PDF.js por imports y precarga PWA global            | Ingeniería y técnico con React.lazy; PDF.js con import dinámico al usar lienzos o cargar PDF; precarga limitada al shell técnico               | Build y teclado-red.json                                                                      |

## Pantallas revisadas

Se inspeccionaron las tres capturas de cada fila mediante hojas de contacto y ampliaciones de las vistas densas. Prefijos relativos a `capturas/final/`; sufijos `_escritorio.png`, `_tablet.png`, `_movil.png`.

| Pantalla               | Prefijo                     | Resultado visual                                                        |
| ---------------------- | --------------------------- | ----------------------------------------------------------------------- |
| Acceso                 | acceso                      | Etiquetas completas, campos y acción legibles                           |
| Ingeniería con árbol   | ingenieria                  | Árbol lateral en escritorio y tablet; navegación horizontal en móvil    |
| Editor PDF con zonas   | editor-plantilla-escritorio | PDF y zonas; zoom móvil adaptado; propiedades debajo en móvil           |
| Editor LaTeX con error | latex-editor-error          | Banda con texto Error, línea y mensaje; no depende solo del color       |
| Constructor            | constructor                 | Listado, propiedades y vista previa; apilados en tamaños estrechos      |
| Vinculación            | vinculacion                 | Etiquetas y destinos; controles ajustados al ancho                      |
| Órdenes y vencimientos | ordenes-vencimientos        | Fecha y tiempo restante en texto; tabla con ajuste de líneas            |
| Revisión con informe   | revision                    | Foto, resultado fuera de criterio con explicación e informe renderizado |
| Mi trabajo             | mi-trabajo                  | Tarjeta con código, título y estado en texto                            |
| Formulario inicial     | tecnico-inicio              | Inicio explícito y campos deshabilitados con explicación                |
| Formulario con foto    | tecnico-movil-foto          | Fotografía completa, datos y controles visibles                         |
| Pendiente de envío     | tecnico-pendiente           | Mensaje persistente y estados de envío expresados en texto              |

No se observaron desbordes horizontales del documento en la ronda final. El editor conserva desplazamiento interno cuando se amplía el PDF. Paleta: texto principal #252826 sobre #ecedeb; secundario #596253; acciones blancas sobre #87451f o #687443. Los estados se acompañan de texto, no dependen solo del color. No se observaron textos de producto en inglés; las referencias LaTeX y los identificadores editables del constructor son parte de la configuración técnica.

## Teclado y descargas

Acceso: foco en contraseña → Tab a Mostrar → Espacio cambia el tipo del campo a texto → Tab a Ingresar → Enter inicia sesión. Aserciones ejecutadas para ambos roles.

Formulario técnico: Enter sobre Iniciar trabajo registra inicio; Espacio abre y cierra Pausa o impedimento; Tab desde Equipo mueve el foco a Temperatura. Guardado, recuperación tras recarga y entrega comprobados por el e2e. Los controles nativos mantienen activación de teclado y el foco visible común.

Registro: `evidencias/final/pdf/teclado-red.json`. El recorrido técnico verifica ausencia de peticiones a chunks PDF.js, worker e ingeniería durante el formulario. El shell PWA excluye esos recursos de su precarga. El worker PDF (2,25 MB) se descarga únicamente al usar un visor; todos los chunks JavaScript de aplicación quedan bajo 500 kB.
