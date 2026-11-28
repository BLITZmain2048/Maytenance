# C TURNO

Abrir `index.html` con doble clic. Es autosuficiente y funciona mediante `file://`.

- Composición: cabecera horizontal oscura, acento oliva, lista a la izquierda y detalle a la derecha. Plantillas y formularios repiten esta estructura. Densidad intermedia, divisores finos, radios de 2–3 px y tipografía del sistema.
- Navegación: `#acceso`, `#plantilla`, `#constructor`, `#movil`, `#revision`. Hoy abre «Mi trabajo de hoy»; OT-125 abre `#movil?orden=125` en el paso 3 de 7. Anterior/Siguiente recorre los siete pasos. El paso 6 incluye fotografías ilustradas y Repetir. Órdenes e Informes comparten la revisión. El modo LaTeX también tiene enlace directo: `#plantilla?modo=latex`.
- Datos: caso OT-125 del brief, seis órdenes y cinco estados. Tiempo previsto, activo y de espera siempre separados, sin puntuaciones de rapidez. La lista refleja el turno en curso; el detalle de revisión anticipa OT-125 entregada, explicado en pantalla.
- Responsividad: a 390 px los paneles se apilan y las listas muestran todo su contenido. Los campos y documentos conservan texto legible con desplazamiento vertical; no se escala el escritorio. La tabla opcional de vinculaciones se transforma en registros verticales. A 834 px se conserva lista y detalle y las propiedades pasan debajo del documento.
- Accesibilidad: etiquetas permanentes, estados escritos, botones de terreno de al menos 48 px, contraste de texto sobre fondo y foco de teclado de 3 px. Primer Tab muestra «Saltar al contenido». Los colores no son el único indicador de estado.

## Verificación y capturas

26 PNG en `capturas/`: cinco pantallas en escritorio 1440×900 y móvil 390×844; plantilla en tablet 834×1112; LaTeX, paso 3 y fotografías en escritorio y móvil; ocho capturas móviles completas y una de foco. Las capturas completas permiten revisar el contenido bajo el pliegue.

Capturadas con Microsoft Edge headless, partiendo del comando del brief:

```powershell
& 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' --headless=new --disable-gpu --hide-scrollbars --window-size=1440,900 --screenshot="<esta carpeta>/capturas/plantilla_escritorio.png" "file:///<esta carpeta>/index.html#plantilla"
```

En este entorno se añadió `--no-sandbox` al proceso headless y un perfil descartable dentro de `_temporales`. Edge aplicó un ancho mínimo al usar solo `--window-size=390,844`; las capturas finales usan su protocolo de depuración local y `Emulation.setDeviceMetricsOverride` para asegurar exactamente 390 px de viewport. No se tomó control del escritorio personal.

Para reproducir las capturas finales y el informe de medidas: ejecutar `python capturar_verificar.py` desde esta carpeta (Python estándar, sin dependencias). El script inicia Edge oculto, fija los tres tamaños, guarda los PNG y `verificacion.json`, y cierra ese navegador. El puerto local 9328 debe estar disponible. Los perfiles se guardan en `_temporales/`.

Revisión visual realizada sobre capturas de escritorio, tablet y móviles completas, incluidos LaTeX y fotografías. Se corrigió una altura fija que cortaba elementos de las listas móviles. Resultado final: sin texto recortado por contenedores ni desbordes horizontales de página. El documento puede continuar fuera de la altura de la captura de viewport; es desplazable. `verificacion.json` registra ancho de página igual al viewport y cero elementos visibles fuera del ancho en todas las vistas. El primer Tab muestra un contorno sólido de 3 px, conservado en `foco_teclado_movil.png`.

Búsqueda de `http` en `index.html`: **0 apariciones**, ninguna que justificar. El navegador registró **0 recursos cargados** en cada vista: CSS, JavaScript e ilustraciones SVG están embebidos. Sin CDN, fuentes web ni dependencias.

## Alcance

Maqueta visual, sin autenticación, persistencia real, cámara, servidor, compilador LaTeX ni archivos PDF/ZIP generados. Las acciones correspondientes informan su carácter simulado. Los datos editados no se conservan al cambiar de pantalla. OT-126 a OT-130 y los documentos secundarios son referencias de composición; el recorrido completo corresponde a OT-125. No se ejecutó git ni se modificaron otras propuestas.
