# E · Mesa técnica

Abrir `index.html` con doble clic. Todo está embebido; no requiere servidor, fuentes web ni dependencias.

- Composición: marco #303237, panel #E8E9E7, papel blanco y vino #78505D. La plantilla enfrenta fuente y documento; la banda inferior presenta niveles y líneas. El modo visual sustituye la fuente por zonas. La modalidad PDF muestra configuración YAML y zonas superpuestas; LaTeX muestra sus referencias. La última vista válida se identifica cuando hay un error.
- Navegación: `#acceso`, `#plantilla`, `#constructor`, `#movil`, `#revision`. Los botones de modalidad y modo mantienen el foco. `?visual=1#plantilla` abre directamente el modo visual; `?pdf=1#plantilla`, la configuración PDF.
- Densidad: esquema desplegable con identificadores estables y vista móvil; documento compacto en escritorio. A 390 px los paneles se apilan y se recorren verticalmente. Terreno utiliza fondo claro, cabecera oscura, etiquetas permanentes y controles de al menos 44 px.
- Caso: OT-125, M-204, Camila Rojas y Luis Paredes; datos, rangos e ilustraciones ficticios. Se conservan los nueve campos del brief.

## Verificación

15 PNG en `capturas/`: cinco pantallas a 1440×900 y 390×844; plantilla a 834×1112; modo visual en los tres tamaños; configuración PDF en escritorio. Capturas generadas con Edge headless. En este entorno el comando básico falló en el proceso gráfico; se añadieron `--in-process-gpu --no-sandbox --disable-gpu-sandbox`. Para evitar el ancho mínimo de Edge, las capturas finales usan emulación de dimensiones exactas y `Page.captureScreenshot` vía CDP. Los perfiles y herramientas auxiliares se encuentran en `_temporales/` dentro de esta propuesta.

Se revisaron las capturas y las vistas móviles completas: sin desbordes horizontales ni texto recortado en móvil; se permite desplazamiento vertical y desplazamiento dentro del editor. La comprobación del DOM en las cinco rutas y los tres tamaños no detectó desbordes internos. Tabulación comprobada: foco visible de 3 px; acceso rápido al contenido. Se comprobaron mostrar contraseña, alternar PDF/LaTeX, modo visual y compilación simulada.

Contraste calculado: texto principal sobre marco 11,77:1; secundario 7,82:1; rótulo vino claro 6,71:1. Blanco sobre botón vino 6,77:1. Niveles de consola sobre fondo oscuro: 7,97:1 o superior. Superan AA para texto normal.

Búsqueda literal, sin distinguir mayúsculas, de `http` en `index.html`: **0 apariciones**. No hay solicitudes externas, imágenes remotas, CDN ni fuentes descargadas. Los SVG están embebidos sin referencias externas.

## Límites

Es una maqueta visual navegable. El acceso, guardado, envío, cámara, compilación y generación/descarga PDF/ZIP son demostrativos y lo indican al utilizarlos. No hay backend, autenticación, persistencia tras recarga, compilador real ni archivos exportados. La fuente se presenta como ejemplo de código, sin edición libre. El constructor permite desplegar campos y editar controles de demostración; no publica versiones ni refleja cambios en otras pantallas. No se modificaron carpetas A–D ni se ejecutó git.
