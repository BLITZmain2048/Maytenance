# Verificación v0.3 parte B

Windows con Edge, Node portátil y XeLaTeX de MiKTeX 25.12. Los recorridos usaron datos aislados dentro del repositorio.

| Comprobación                     | Resultado                                                                                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prettier y TypeScript            | Aprobados                                                                                                                                                  |
| Vitest, primera y segunda pasada | 23 archivos y 233 pruebas aprobadas por pasada con MiKTeX real                                                                                             |
| Build de Vite                    | Aprobado                                                                                                                                                   |
| E2E de usuarios en Edge          | Alta, roles, acciones accesibles, copia y cierre del recuadro, cambio obligatorio e ingreso. Estado LaTeX «Listo» con la versión y los paquetes aprobados. |
| E2E PDF en Edge                  | 13 pasos aprobados. Se comprobó `68,50 °C` en el PDF y la retirada de la OT reasignada de IndexedDB.                                                       |
| `iniciar.cmd`                    | HTML servido en 6,9 s con datos nuevos. OT-126 apareció después del calentamiento y el servidor se detuvo al terminar la prueba.                           |

La regresión con un ejecutable simulado lento verifica que HTTP responde mientras LaTeX se prepara, que el vencimiento durante la preparación indica reintentar y que el mensaje normal vuelve después del calentamiento. El ensayo comprueba la transición a «Listo» tras generar un PDF de prueba.

## MiKTeX real

`verificar-latex.cmd` usa MiKTeX-XeTeX 4.16 (MiKTeX 25.12). Genera siete PDF en `_temporales/verificar-latex/` y devuelve código 0 cuando aprueban las ocho operaciones.

| Paso                    | Resultado | Duración |
| ----------------------- | --------- | -------- |
| Calentamiento           | OK        | 1,26 s   |
| Plantilla de inspección | OK        | 1,71 s   |
| Genérica                | OK        | 3,72 s   |
| Tableros                | OK        | 3,67 s   |
| Transformadores         | OK        | 3,44 s   |
| Motores                 | OK        | 3,73 s   |
| Bancos de baterías      | OK        | 3,12 s   |
| Paneles solares         | OK        | 3,03 s   |

El verificador completó 8/8 pasos en 24,02 s. Una compilación de prueba con el paquete ausente identificó `lastpage.sty` por nombre. Los seis estilos de la biblioteca usan ahora una referencia de página de LaTeX para conservar el pie «X de Y». `lastpage` sigue aprobado para las copias previas. MiKTeX reutiliza sus rutas de configuración y caché de fuentes, con el instalador automático desactivado. La verificación con el binario y la caché reales de Tectonic sigue pendiente.

## Repetir en Windows

Ejecute estos comandos desde la raíz del repositorio con XeLaTeX disponible en PATH.

```bat
set "PATH=%CD%\.herramientas\node;%PATH%"
set "LATEX_MOTOR=xelatex"
call verificar-latex.cmd
cd app
node node_modules/prettier/bin/prettier.cjs --check src tests scripts tools migrations/*.ts vite.config.ts tsconfig.json ../README.md ../docs/LATEX.md ../docs/VERIFICACION_V03B.md ../scripts/e2e-usuarios.mjs
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --pool=threads --no-isolate --no-file-parallelism --testTimeout=300000 --hookTimeout=300000
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --pool=threads --no-isolate --no-file-parallelism --testTimeout=300000 --hookTimeout=300000
node node_modules/vite/bin/vite.js build
node ../scripts/e2e-usuarios.mjs
set "EVIDENCIAS_PDF=%CD%\..\_temporales\verificacion-v03b\pdf"
set "CAPTURAS_PDF=%EVIDENCIAS_PDF%\capturas"
node scripts/e2e-pdf.mjs
```

- Usuarios (evidencia conservada localmente)
- Recuadro de contraseña temporal con la clave enmascarada (evidencia conservada localmente)
- Cambio obligatorio de contraseña (evidencia conservada localmente)
- Estado del motor LaTeX (evidencia conservada localmente)
