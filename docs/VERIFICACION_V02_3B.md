# Verificación v0.2 parte 3B

Trabajo local, sin red ni dependencias nuevas. Los originales e historiales del lote A se conservan; las nuevas evidencias de render están en `docs/evidencias/v02_3b/ejemplos/`. Copia de los seis PDF y la biblioteca en `03_entregables/2026-11-27_bitacora_v02_3b/` del proyecto maytenance.

## Cambios

- A1: `evaluarMedicion` es la única regla de evaluación, consumida por LaTeX, PDF, revisión e interfaz (y por el indicador fueraDeCriterio). Ausencia → Sin dato; valor sin criterio → —; criterio inclusivo → Dentro/Fuera; No aplica → No aplica. Incluye cero y negativos. La evaluación de una actividad No aplica hereda ese estado.
- A2: zona PDF `evaluacion`, disponible en el editor y validada con su campo. Dentro/Fuera en negrita; Fuera rojo. Los títulos de instancia solo se generan para repetibles. Prueba de estilos y geometría vinculada.
- A3: fuentes LaTeX regeneradas sin saltos por actividad, cierre o anexo. Portada en titlepage e índice con clearpage; needspace protege encabezados y tabla, y cada grilla con su título está en minipage. Fotos de 42 mm para compactar.
- A4: Motivo condicionado a No realizada; observaciones ausentes imprimen «sin observaciones»; grilla vacía genera texto vacío, sin guion suelto.
- A5: portada LaTeX con logo grande a la izquierda, empresa a la derecha, título centrado, tabla de datos con filetes, versión y aprobación, revisiones al pie y líneas de firma. Base PDF con el mismo orden visual y estado de aprobación.
- Lote B: Motores (8 actividades), Bancos de baterías (5) y Paneles solares (6), con los campos, unidades, selecciones y repetibles de EJEMPLOS_CONTENIDO.md; cierre común, 0/1/4/6 fotos, No realizada con motivo y No aplica. Cada carpeta contiene formulario, muestra, plantilla, estilo común, base, configuración y vinculaciones. Catálogo, pruebas y renderizador incluyen los seis ejemplos.
- La especificación solo fija un criterio para Motores (vibración 0–4,5 mm/s): muestra con 2 y 5. Baterías y paneles no tienen rangos definidos en la especificación; se mantienen sin rangos inventados. Tableros y transformadores también demuestran Dentro/Fuera.
- `sembrar-demo.ts --con-ejemplo` añade publicación PDF de Tableros y OT-127 «Mantenimiento tableros TG-01/TG-02» para ltecnico, sin duplicarla. Prueba con base de datos real e idempotencia.
- Renderizador acepta EDGE_PATH; se probó una ruta inexistente y terminó con código 0 generando PDF sin PNG. RENDER_IDS permite seleccionar ejemplos para regenerar.

## Revisión visual PDF sobre base

Se inspeccionaron todas las páginas PNG en hojas de seis páginas, además de la página de No aplica de tableros a tamaño completo y la captura de la biblioteca. Se comprobaron portada, índice, títulos, evaluaciones, motivos, observaciones, grillas 0/1/4/6, cierre y anexos. Sin recortes, solapamientos ni desbordes advertidos por el renderizador. Las actividades fijas no duplican su título; las repetibles conservan el rótulo de instancia.

| Ejemplo         | Páginas PDF revisadas |
| --------------- | --------------------: |
| Genérica        |                  1–10 |
| Tableros        |                  1–13 |
| Transformadores |                  1–12 |
| Motores         |                  1–14 |
| Baterías        |                  1–10 |
| Paneles solares |                  1–13 |

A3 y A4 son requisitos de LaTeX: la inspección de los PDF sobre base no acredita la paginación o el texto final del compilador LaTeX.

## Comandos y resultados

Ejecutor reproducible: `.herramientas/node/node.exe scripts/verificar-v02-parte3b.mjs`. Logs en `docs/evidencias/v02/parte3b_verificacion/`, capturas de regresión separadas de las anteriores. Prettier --check, tsc --noEmit, dos Vitest, Vite build y e2e existentes. La primera ejecución detectó que agregar la evaluación alteraba un selector de texto exacto en revisión; se aisló el valor en un span, conservando la evaluación adyacente, y se reinició la verificación.

## Pendiente por entorno

El detector no encuentra motor LaTeX utilizable (MiKTeX está instalado pero no supera la detección); no se instala ni descarga nada. Se omiten 19 pruebas dependientes del motor. Falta compilar y revisar los seis informes LaTeX con xelatex real, comprobar ausencia de Overfull y confirmar que Tableros no supera aproximadamente ocho páginas. Por ello A3 y el resultado visual LaTeX de A4/A5 quedan implementados pero pendientes de esa validación; no se afirma que hayan compilado.

## Resultado final

Prettier (aplicación, scripts, JSON y documento), tsc y Vite build: código 0. Vitest dos veces: **188 aprobadas y 19 omitidas (207 total), 19 archivos**, sin fallos. E2E biblioteca, PDF, offline, respaldo, multiactividad y portada: código 0. E2E LaTeX, API LaTeX, respaldo LaTeX y portada LaTeX: código previsto 2 por motor ausente. `resultados.json` registra los 16 pasos con su código esperado; el ejecutor final termina con código 0.

Diagnóstico independiente de MiKTeX, con `--version`, sin compilar ni instalar: código 3221226505, `xelatex: internal error`. Detalle en `motor.log`. Esta avería del motor impide validar LaTeX en esta sesión.

Comprobación adicional: archivos de texto cambiados decodifican como UTF-8 sin BOM ni caracteres de control inesperados; `git diff --check` sin errores. Renderizadores completados con cero advertencias. Se conservan 72 PNG y seis PDF sobre base. Captura de biblioteca actualizada con las seis entradas.

Las rutas de evidencias históricas identifican material conservado localmente.
