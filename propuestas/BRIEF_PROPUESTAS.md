# Brief común — cinco propuestas visuales «Bitácora de mantenimiento»

Fuente completa del encargo: `trabajos/maytenance/prompt_claude_codex_mantenimiento.txt` (sección 3).

## Entregable por propuesta
- Un único archivo `propuestas/<letra>_<nombre>/index.html` autosuficiente: HTML + CSS + JS embebidos, sin CDN, sin fuentes web, sin dependencias. Debe abrirse con doble clic (file://).
- Cinco pantallas navegables dentro del mismo archivo, accesibles también por hash para capturas:
  - `#acceso` a) acceso con «Nombre de usuario», «Contraseña», botón mostrar/ocultar, «Ingresar», un mensaje de error de ejemplo visible o activable.
  - `#plantilla` b) espacio del ingeniero para la plantilla del informe con selector de modalidad «Diseñar sobre PDF» / «Escribir en LaTeX» (ambos visibles al alternar): página PDF simulada con zonas superpuestas (texto, valor, foto) y, en LaTeX, editor de código con \campo{...} y \foto{...}{...}, botón «Compilar», vista PDF y mensajes.
  - `#constructor` c) constructor del formulario: pasos, campos con identificador estable distinto de la etiqueta, tipo, unidad, obligatorio, destino en el informe, y vista previa móvil.
  - `#movil` d) formulario del técnico en móvil: marco de ~390 px de ancho, botones ≥44 px, avance, estado de guardado («Guardado en este equipo» / «Pendiente de envío» / «Recibido en servidor»), toma de foto con vista previa y «Repetir».
  - `#revision` e) revisión del informe por el ingeniero: respuestas, evidencias, mediciones, estado, vista del PDF resultante, botones «Generar PDF» y «Descargar respaldo (ZIP)».
- Navegación por teclado (foco visible, tabulación lógica), etiquetas permanentes, estados con palabra + color, contraste AA.
- Responsivo: escritorio 1440×900, tablet 834×1112 y móvil 390×844 deben ser legibles (en móvil la pantalla de escritorio se reorganiza, no se encoge).

## Caso demostrativo idéntico en las cinco (datos ficticios, sin límites técnicos reales)
- Orden: **OT-125** — «Inspección de motor M-204». Planta Norte, Sala de bombas 2. Emitida 26-11-2026, duración prevista 45 min.
- Ingeniera: Camila Rojas (usuario `cingeniera`). Técnico: Luis Paredes (usuario `ltecnico`).
- Plantilla del informe: «Informe de inspección de motor — v3». Formulario: «Inspección de motor — v3».
- Campos (identificador → etiqueta → tipo):
  - `instr_seguridad` → «Verifique bloqueo y etiquetado antes de iniciar» → instrucción (no va al informe)
  - `equipo_codigo` → «Código del equipo» → texto corto → M-204
  - `estado_general` → «Estado general» → selección (Bueno / Regular / Requiere atención) → Regular
  - `temperatura_carcasa` → «Temperatura de carcasa» → número con unidad °C → 68,5 °C (rango configurado de ejemplo 0–80 °C)
  - `limpieza_ok` → «Limpieza realizada» → casilla → Sí
  - `fecha_inspeccion` → «Fecha de inspección» → fecha → 26-11-2026
  - `foto_placa` → «Fotografía de placa» → foto (1)
  - `foto_resultado` → «Fotografía del resultado» → foto (1–3)
  - `observaciones` → «Observaciones» → texto largo → «Se observa polvo en rejilla de ventilación; se limpió. Ruido normal en rodamiento lado acople.»
- Las fotografías se representan con ilustraciones SVG neutras embebidas (placa genérica, motor genérico), nunca imágenes reales externas.

## Restricciones visuales (todas)
Herramienta profesional: documentos, formularios, listas y tablas. Prohibido: degradados decorativos, glassmorphism, fondos con figuras, tarjetas gigantes, radios grandes (máx. 4 px; Cuaderno puede usar 2–4 px), iconos de destellos, titulares promocionales, combinaciones azul-violeta. Iconos pequeños siempre con texto.
Nombre del producto en una sola variable/constante (`APP_NAME = "Bitácora de mantenimiento"`) para poder cambiarlo.

## Direcciones (no se deben parecer entre sí: cambian composición, navegación, densidad y jerarquía)
- A TALLER: escritorio técnico estilo software profesional 2015; barra de menús + barra de herramientas, árbol de documentos a la izquierda, hoja central, propiedades a la derecha, barra de estado. Fondo #ECEDEB, superficies #FFFFFF, texto #252826, acento cobre #A85D31. Segoe UI y Consolas. Controles rectangulares, divisores de 1 px, densidad alta.
- B CUADERNO: el documento al centro; índice de secciones, papel claro, edición contextual (panel emergente junto a la zona). Fondo #F2F0E9, papel #FFFEFA, texto #302D29, terracota #8F4E3B. Arial en controles, Georgia en títulos del documento. Móvil como hoja de inspección por secciones.
- C TURNO: coordinación diaria; navegación superior, lista de órdenes + detalle con instrucciones secuenciales. Cabecera #262B29, fondo #F3F4EF, texto #202521, oliva #687443. El técnico ve primero su trabajo asignado y luego la instrucción actual (un paso a la vez).
- D REGISTRO: administrativa basada en tablas; constructor como tabla con columnas código, instrucción, tipo, unidad, obligatorio, destino; vista previa documental que resalta la zona de la fila seleccionada. Fondo #F0F2F0, blanco, texto #26322C, verde #35664B. Arial y Consolas.
- E MESA TÉCNICA: editor tipo IDE; código/configuración a la izquierda, PDF a la derecha, banda inferior de mensajes de compilación/vinculación. Marco #303237, panel #E8E9E7, papel blanco, acento vino #78505D. «Modo visual» sustituye el código por la lista de zonas.

## Capturas
Con Edge en modo headless (no requiere Node):
`"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --disable-gpu --hide-scrollbars --window-size=1440,900 --screenshot=<ruta.png> "file:///.../index.html#plantilla"`
Guardar en `propuestas/<letra>_<nombre>/capturas/<pantalla>_<escritorio|tablet|movil>.png`.
