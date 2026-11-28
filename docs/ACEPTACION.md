# Aceptación — incremento 6

Ejecución: 2026-11-27T03:35:16.526Z

Un DATA_DIR nuevo dentro de `_temporales/`, una misma instancia y las mismas cuentas para los 16 pasos en orden. LaTeX usa el servidor activo del recorrido PDF. El respaldo se descarga desde las mismas OT; se purgan sus archivos y se detiene el servidor antes de regenerar desde ZIP.

| Paso                                                | Resultado                                                                                                                               | Evidencia                       |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1. Acceso de ingeniería                             | Aprobado                                                                                                                                | evidencia conservada localmente |
| 2. Plantilla PDF y zonas                            | Aprobado                                                                                                                                | evidencia conservada localmente |
| 3. Formulario de terreno                            | Aprobado                                                                                                                                | evidencia conservada localmente |
| 4. Vinculación y publicación                        | Aprobado                                                                                                                                | evidencia conservada localmente |
| 5. OT asignada                                      | Aprobado                                                                                                                                | evidencia conservada localmente |
| 6. Acceso técnico y permisos                        | Aprobado                                                                                                                                | evidencia conservada localmente |
| 7. Respuestas, fotografía y borrador                | Aprobado                                                                                                                                | evidencia conservada localmente |
| 8. Recuperación al reabrir                          | Aprobado                                                                                                                                | evidencia conservada localmente |
| 9. Entrega y recepción                              | Aprobado                                                                                                                                | evidencia conservada localmente |
| 10. Generación PDF                                  | Aprobado                                                                                                                                | evidencia conservada localmente |
| 11. Render, posición, caracteres, unidades e imagen | Aprobado                                                                                                                                | evidencia conservada localmente |
| 12. Recorrido LaTeX real                            | Aprobado con motor real en Linux (TeX Live xelatex); pendiente confirmar MiKTeX en Windows con verificar-latex.cmd                      | evidencia conservada localmente |
| 13. Error LaTeX localizado                          | Aprobado con motor real en Linux (TeX Live xelatex); pendiente confirmar MiKTeX en Windows con verificar-latex.cmd                      | evidencia conservada localmente |
| 14. Zoom y reapertura                               | Aprobado                                                                                                                                | evidencia conservada localmente |
| 15. Respaldo completo                               | Aprobado                                                                                                                                | evidencia conservada localmente |
| 16. Regeneración PDF y LaTeX desde ZIP              | PDF aprobado; LaTeX: Aprobado con motor real en Linux (TeX Live xelatex); pendiente confirmar MiKTeX en Windows con verificar-latex.cmd | evidencia conservada localmente |

## Verificación con motor real (Claude, Linux)

Entorno: TeX Live 2022 (XeTeX 0.999993), Node 22.23.5, mismo código del repositorio (commit 3f37846, Incremento 6).
Las pruebas con motor no pueden ejecutarse en el sandbox de Codex en Windows (MiKTeX necesita escribir en %APPDATA% y en el registro).

Resultados del 27-11-2026:

- vitest: 104/104 aprobadas, 0 omitidas (incluye compilación real, error con línea, \fotos con 1 y 3 imágenes).
- scripts/verificar-latex.mjs: plantilla de ejemplo compilada con datos y fotos reales; error localizado en su línea.
- scripts/e2e-latex-api.mjs: pasos 12–13 del recorrido por API (PDF, dos fotos, caracteres especiales % & _ # ~ ^ \ { } Ω, °C, datos de la OT, error con línea, sin PDF de la revisión fallida, OT PDF anterior intacta) — código 0.
- scripts/e2e-respaldo-latex-api.mjs: respaldo ZIP LaTeX regenerado con tools/regenerar.ts (paso 16, parte LaTeX) — código 0.
- Revisión visual del PDF: cabecera en dos columnas sin desbordes, fecha local, etiquetas alineadas, tabla de mediciones, fotos con leyenda.

Archivos: informe_latex_final_xelatex.pdf (Incremento 6), informe_latex_regenerado_xelatex.pdf y plantilla_ejemplo_xelatex.pdf (anteriores).

Pendiente: confirmar MiKTeX en Windows ejecutando `verificar-latex.cmd` en una consola normal.
