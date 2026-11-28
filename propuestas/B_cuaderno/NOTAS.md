# B · Cuaderno

Abrir `index.html` con doble clic. No necesita servidor, instalación ni conexión.

- **Composición:** fondo #F2F0E9, papel #FFFEFA, texto #302D29 y terracota #8F4E3B. Georgia en títulos documentales y Arial en controles. Hoja central con márgenes generosos e índice a la izquierda. Seleccionar una zona abre sus vínculos junto a ella; en móvil aparecen inmediatamente debajo. No hay panel permanente de propiedades.
- **Navegación:** `#acceso`, `#plantilla`, `#constructor`, `#movil`, `#revision`. El índice desplaza la hoja sin cambiar de pantalla. Las modalidades de plantilla se alternan con sus botones; `index.html?modo=latex#plantilla` permite abrir LaTeX directamente. Escape cierra la edición contextual y devuelve el foco a la zona.
- **Densidad:** cada sección conserva un encabezado y separadores finos. El constructor muestra nueve campos, sus identificadores estables, tipo, obligatoriedad y destino. La inspección del técnico es una hoja continua de tres secciones y entrega; en escritorio tiene unos 390 px de ancho. En móvil la página se reorganiza a una columna y los controles del técnico tienen al menos 44 px de alto.

## Verificación

Capturas con Microsoft Edge headless: cinco pantallas a 1440×900 y 390×844, plantilla a 834×1112 y modalidad LaTeX en los tres tamaños. Se añaden cuatro capturas móviles de página completa y una de edición contextual: **19 PNG** en `capturas/`.

El comando del brief se ensayó, pero esta instalación de Edge aplicaba un viewport mínimo mayor que la imagen de 390 px, produciendo recorte. Las capturas finales usan el mismo Edge headless con `--no-sandbox --disable-gpu --in-process-gpu --disable-software-rasterizer` y protocolo DevTools: `Emulation.setDeviceMetricsOverride` fija el viewport exacto y `Page.captureScreenshot` guarda el PNG. Los perfiles y herramientas de comprobación quedan únicamente en `_temporales/`.

Comprobación del DOM en las cinco rutas a los tres tamaños: ningún elemento del contenido fuera del ancho disponible. Revisión visual de capturas de viewport y páginas móviles completas: sin texto cortado ni desbordes horizontales; el contenido largo usa desplazamiento vertical. Tab activa foco visible de 3 px; Escape cierra el editor; se verificó el aviso de referencia LaTeX desconocida y el estado «Pendiente de envío». Resultados de comprobación en `_temporales/verificacion.json`.

Búsqueda de `http` en `index.html`: **cero apariciones**. CSS, JS y SVG están embebidos; no hay recursos externos, CDN ni fuentes descargadas. `URL.createObjectURL` se usa solo para previsualizar una fotografía local elegida por el usuario.

## Alcance

Maqueta visual: el acceso navega sin autenticar; los cambios se conservan solo durante la sesión. La vista PDF es HTML y la compilación LaTeX, guardado y estados de recepción son demostrativos. «Generar PDF» y «Descargar respaldo (ZIP)» explican que no tienen motor conectado. No se generan archivos PDF/ZIP ni hay backend, sincronización o persistencia real. Se puede elegir una foto local para probar la vista previa; las evidencias iniciales son SVG neutros.
