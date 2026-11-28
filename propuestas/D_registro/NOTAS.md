# D · Registro

Maqueta autosuficiente: abrir `index.html` con doble clic. Nombre del producto centralizado en `APP_NAME`.

- Composición: navegación lateral numerada, cabecera administrativa, registro tabular y documento vinculado a la derecha. Fondo #F0F2F0, blanco, verde #35664B; Arial y Consolas. Sin dependencias ni recursos externos.
- Navegación: `#acceso`, `#plantilla`, `#constructor`, `#movil`, `#revision`. En plantilla, alternar PDF/LaTeX; acceso directo al segundo modo con `index.html?modo=latex#plantilla`.
- Densidad: filas compactas, identificadores separados de etiquetas editables, selección por código. El constructor permite cambiar etiquetas, tipo, obligatoriedad y paso; la selección resalta la zona documental. El botón «Vista previa móvil» alterna documento y formulario de ejemplo.
- Adaptación: documento debajo de la tabla en tablet/móvil; tablas con desplazamiento propio, tamaño de texto conservado y encabezados fijos durante desplazamiento vertical. Navegación móvil en dos filas. El técnico usa un formulario normal, de ancho máximo 390 px, con controles de al menos 44 px y fotografías SVG ilustradas.

## Verificación

Se revisaron las 13 capturas finales de Edge headless: cinco pantallas a 1440×900 y 390×844, plantilla a 834×1112 y LaTeX a 1440×900 y 390×844. En móvil se utilizó un iframe local con viewport de exactamente 390×844 para evitar el ancho mínimo de ventana de Edge; la imagen final mantiene esas dimensiones.

Comprobación de geometría de las cinco pantallas a 390 px: ningún elemento del contenido desborda horizontalmente fuera de las regiones tabulares. Sin texto cortado fuera de esas regiones; las columnas restantes se consultan desplazando la tabla. Instrucciones largas editables en varias líneas. Contenido extenso accesible mediante desplazamiento vertical.

Foco visible comprobado en los botones de las cinco pantallas: contorno sólido de 3 px, color #995213, con `:focus-visible`. Regiones de tablas accesibles con Tab, etiquetas permanentes y estados con texto. Comprobado el resaltado de la zona `foto_placa` al seleccionar su código.

Búsqueda de `http` en `index.html`: **0 apariciones**; tampoco hay `script src`, hojas enlazadas, fuentes web ni imágenes externas.

## Límites

Es una propuesta visual. El acceso, guardado, toma de fotos, envío, generación PDF, respaldo ZIP y compilación LaTeX son simulaciones señalizadas. No hay autenticación, servidor, persistencia al cerrar ni archivos PDF/ZIP reales. Los cambios de configuración distintos de las etiquetas son controles de exploración y pueden restablecerse al cambiar de pantalla. La validación LaTeX comprueba referencias de campos conocidas; no interpreta ni compila TeX. Coordenadas y estilos de zonas son ilustrativos, sin motor de composición PDF. Datos y criterios técnicos ficticios.

Capturas: `acceso_escritorio.png`, `acceso_movil.png`, `plantilla_escritorio.png`, `plantilla_movil.png`, `plantilla_tablet.png`, `plantilla_latex_escritorio.png`, `plantilla_latex_movil.png`, `constructor_escritorio.png`, `constructor_movil.png`, `movil_escritorio.png`, `movil_movil.png`, `revision_escritorio.png`, `revision_movil.png`, dentro de `capturas/`.
