# Maytenance · Notas de diseño

Recomendación para elegir antes de implementar **Tablero + Troquel (1)**. El petróleo logra 8,22:1 con texto blanco y el cobre se limita al detalle de la marca. El troquel combina la perforación de una tarjeta de inspección con una M calada que se conserva a 16 px.

## Autocrítica de los logos

La revisión de parecidos fue visual y se realizó sin búsquedas en línea.

| Concepto | Parecido y riesgo de genericidad | Una tinta y lectura a 16 px |
| --- | --- | --- |
| 1 · Troquel | La silueta puede recordar una etiqueta comercial o el contorno de una casa. No vi un parecido directo con una marca concreta. La perforación alineada con la M vincula el símbolo con la tarjeta de inspección. | La tinta única deja abiertos la perforación y el calado. El favicon hace cuadrada la perforación y amplía la M. Ambos rasgos siguen visibles. |
| 2 · Doble trazo | El monograma M es un recurso común. Dos diagonales simétricas podrían recordar un sobre como el de Gmail. La asimetría del trazo final y la separación en diagonal le dan un perfil propio. | En una tinta se mantiene la separación de las piezas. A 16 px prevalece la M y el gesto de verificación se percibe mejor a 32 px. |
| 3 · Placa partida | Puede leerse como un separador diagonal o una placa de máquina. No vi un parecido directo con una marca concreta. Los remaches opuestos hacen específica la lectura de placa. | Los dos cuerpos funcionan en una tinta. Los remaches pasan a cuadrados de 2 × 2 en el favicon para conservarse junto al corte. |
| 4 · Renglón de cierre | Descarté la lista de tres rayas y un visto porque parecía un icono genérico de tareas. La salida quebrada y los extremos biselados comparten dirección y le dan una silueta reconocible. | Una tinta conserva los tres renglones. A 16 px se distinguen la escalera de líneas y la salida ascendente. |
| 5 · Lomo calado | La primera versión, de dos celdas iguales, parecía una B de bloque. La celda inferior más corta y el lomo con tres entradas refuerzan la lectura de cuaderno. Es el más literal de los seis. | En una tinta sobreviven las celdas y las tres entradas del lomo. A 16 px se conservan las diferencias de tamaño entre las celdas. |
| 6 · Intercalado | Descarté el primer encastre porque se leía como una S cuadrada genérica. La nueva silueta escalonada distingue las dos piezas, aunque a tamaño pequeño la idea de folios es más abstracta. | Los cantos, la perforación y la separación entre las piezas se distinguen a 16 px en una tinta y en negativo. |

## Autocrítica de las maquetas

- **Mayúsculas.** «Explorador», «Propiedades» y los encabezados de tabla usan mayúscula inicial. Quedan en versales los identificadores del equipo y de las órdenes.
- **Tarjetas repetidas.** La lista usa una sola hoja con filas de 36 px y separadores de 1 px. El estado de cada orden lleva perforación, contorno y texto. En móvil, pasos, mediciones y evidencias tienen estructuras propias.
- **Sombras.** Los planos se separan con fondos y líneas. La selección usa una regla lateral en el color de acento. Se retiró el efecto de sombra de la hoja de la propuesta A.
- **Flechas.** Los botones nombran la acción. Los iconos del árbol y de la barra acompañan rótulos. Los controles mantienen un foco de 2 px con desplazamiento de 2 px.
- **Recorte.** La primera prueba dejaba fuera del encuadre las barras inferiores. Compacté el espacio vertical de la hoja central y moví «Añadir foto» al encabezado de Evidencias para mantener las cuatro muestras y los botones de 44 px en móvil.
- **Mensajes.** «Informe de la orden» explica cuándo aparecerá el documento y enlaza al seguimiento. La [variante de error de sincronización](maquetas.html?paleta=tablero&vista=movil&estado=error) explica que el registro quedó guardado localmente y ofrece «Reintentar».

## Archivos y verificación

- [Galería](index.html), [lámina](capturas/logos.png), [captura completa](capturas/galeria.png), [contrastes WCAG](paletas.md) y [assets de marca](logo/LEEME.md). `maquetas.html` comparte la composición de escritorio y la de móvil entre las tres paletas mediante variables CSS.
- Las vistas de Edge headless se revisaron en 1440 × 900 y 390 × 844. En las seis se comprobaron las cajas de texto dentro del encuadre, los recursos locales, las alturas de filas y botones y el foco visible. También se probó el cambio del estado segmentado con teclado.
- La muestra usa el circuito C-1 de Termografía del caso OT-127. Las miniaturas son ilustraciones SVG y las órdenes secundarias son datos de demostración. Los controles representan el flujo de trabajo de una maqueta estática. La interfaz de producción queda pendiente de la elección del usuario.
