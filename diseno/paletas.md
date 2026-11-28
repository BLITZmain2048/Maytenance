# Paletas de Maytenance

Contraste WCAG para texto normal. AA ≥ 4,5:1 y AAA ≥ 7:1. AA UI indica ≥ 3:1 para el borde de un control. El nivel se decide antes de redondear.

| Paleta | Texto / fondo | Texto / superficie | Blanco / acento | Acento / fondo | Borde / fondo |
| --- | --- | --- | --- | --- | --- |
| Placa | 12.29:1 · AAA | 14.72:1 · AAA | 6.97:1 · AA | 5.82:1 · AA | 3.89:1 · AA UI |
| Tablero | 11.89:1 · AAA | 14.32:1 · AAA | 8.22:1 · AAA | 6.82:1 · AA | 3.95:1 · AA UI |
| Conductor | 12.24:1 · AAA | 14.60:1 · AAA | 7.76:1 · AAA | 6.50:1 · AA | 4.18:1 · AA UI |
| Taller actual | 12.68:1 · AAA | 14.89:1 · AAA | 4.91:1 · AA | 4.18:1 · No AA | 1.41:1 · No AA UI |

Taller es la referencia histórica. Su botón primario usa cobre oscuro (#87451F), con un contraste de 7.24:1 con texto blanco.

## Placa

Grafito y acero con ámbar de señalización oscurecido.

| Color | Hex | Uso |
| --- | --- | --- |
| Grafito | `#23292D` | Texto y barra de título |
| Acero claro | `#E8EBED` | Fondo de trabajo |
| Blanco de placa | `#FFFFFF` | Hoja y campos |
| Ámbar de señalización | `#7E4F12` | Acción primaria, selección y foco |
| Acero templado | `#697680` | Contornos de controles |

## Tablero

Petróleo sobre grises fríos y un detalle de cobre en la marca.

| Color | Hex | Uso |
| --- | --- | --- |
| Pizarra fría | `#202C31` | Texto y barra de título |
| Gris de gabinete | `#E5EBEC` | Fondo de trabajo |
| Blanco de gabinete | `#FFFFFF` | Hoja y campos |
| Petróleo | `#115856` | Acción primaria, selección y foco |
| Zinc | `#64767A` | Contornos de controles |
| Cobre de borne | `#AA6239` | Detalle del símbolo sobre la barra oscura |

## Conductor

Azul IEC como referencia visual, con carbón y gris piedra.

| Color | Hex | Uso |
| --- | --- | --- |
| Carbón | `#27292B` | Texto y barra de título |
| Gris piedra | `#ECEBE7` | Fondo de trabajo |
| Blanco mineral | `#FFFFFF` | Hoja y campos |
| Azul de conductor | `#23548A` | Acción primaria, selección y foco |
| Pizarra mineral | `#746F68` | Contornos de controles |

## Taller actual

Referencia de la propuesta A.

| Color | Hex | Uso |
| --- | --- | --- |
| Tinta Taller | `#252826` | Texto |
| Banco de trabajo | `#ECEDEB` | Fondo de trabajo |
| Blanco de hoja | `#FFFFFF` | Hoja y campos |
| Cobre Taller | `#A85D31` | Selección y marca en la propuesta A |
| Gris de división | `#C5CBC3` | Divisores |
| Cobre oscuro | `#87451F` | Acción primaria en la propuesta A |

## Estados fijos

| Estado | Hex | Uso | Sobre blanco |
| --- | --- | --- | --- |
| Correcto | `#2E7D4F` | Realizada, completada o sincronizada | 5.05:1 · AA |
| Advertencia | `#A15C00` | En terreno o requiere revisión | 5.19:1 · AA |
| Error | `#B42318` | Con incidencias y acciones de peligro | 6.57:1 · AA |
| Neutro | `#5F6B73` | Asignada, borrador o no aplica | 5.47:1 · AA |

Reproducir con `node diseno/contraste.mjs --escribir` desde el repositorio. `--json` emite las cifras de la galería y sin argumentos imprime este informe.
