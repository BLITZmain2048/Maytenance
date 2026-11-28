# A · Taller

Abrir `index.html` directamente. No requiere servidor ni instalación.

- Composición: escritorio técnico con menús, herramientas con texto, árbol documental, hoja central, propiedades y barra de estado. Segoe UI y Consolas, divisores de 1 px, cobre y controles rectangulares. La hoja y las propiedades tienen desplazamiento independiente en escritorio.
- Navegación: `#acceso`, `#plantilla`, `#constructor`, `#movil`, `#revision`; modalidad adicional `#plantilla-latex`. El árbol y las pestañas permiten recorrerlas. Seleccionar una zona o campo actualiza sus propiedades. En tablet las propiedades se consultan con la pestaña Propiedades. En móvil el formulario del técnico tiene cabecera, pasos y controles propios de al menos 44 px.
- Densidad: listas compactas para ingeniería; lectura documental y formulario en una columna en móvil. El contenido largo se recorre verticalmente. La navegación móvil muestra las cinco secciones sin desplazamiento horizontal.
- Caso: OT-125, M-204, Planta Norte / Sala de bombas 2; Camila Rojas y Luis Paredes; versiones v3 y todos los campos del brief. Fotografías SVG neutras embebidas. Rangos numéricos ficticios.
- Alcance: maqueta visual. Acceso, edición, compilación, fotografía, guardado y exportación son demostraciones; no hay autenticación, persistencia, cámara, compilador ni generación real de PDF/ZIP. Los botones lo indican al usarlos. No valida ni ejecuta LaTeX; permite activar un error de ejemplo escribiendo `\campo{inexistente}` y pulsando Compilar.
- Accesibilidad: etiquetas permanentes, estados escritos, enlace para saltar al contenido, foco visible de 3 px y controles nativos. Contraste oscuro sobre fondos claros; el cobre no se usa como único indicador.

## Verificación

13 PNG: cinco pantallas en 1440×900 y 390×844, LaTeX en ambos tamaños y plantilla en 834×1112. Dimensiones y contenido no vacío comprobados con Pillow. Revisión visual de plantilla, tablet, LaTeX y técnico móvil; comprobación DOM de todas las rutas y tamaños sin desbordes horizontales. El contenido que continúa debajo del encuadre se puede recorrer; no se trunca con elipsis ni se ocultan respuestas. Se comprobaron foco por Tab, mostrar contraseña, comandos LaTeX visibles, repetición de foto y entrega simulada. Evidencia: `capturas/verificacion.json`.

Búsqueda de `http` en `index.html`: **0 apariciones**. Sin recursos externos, CDN, fuentes web ni dependencias. El nombre del producto está definido únicamente en `APP_NAME`.

Capturas con Microsoft Edge headless. Se intentó el comando del brief con `--screenshot`; quedó bloqueado en este entorno. Se obtuvieron mediante `Page.captureScreenshot` de Edge headless y viewport exacto, con `--no-sandbox`, `--hide-scrollbars` y perfiles temporales dentro de esta carpeta. Los scripts de comprobación y los perfiles descartables están en `_temporales/`; no forman parte de la maqueta ni son necesarios para abrirla.
