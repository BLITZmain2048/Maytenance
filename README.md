# Maytenance

Maytenance es una aplicación local para preparar formularios y órdenes de
mantenimiento. El personal de terreno registra mediciones y fotografías. Ingeniería
revisa la ejecución y genera informes en PDF y respaldos ZIP.

## Capturas

| Órdenes en escritorio                                      | Órdenes en tablet                                             | Registro de fotos en móvil                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![Órdenes en escritorio](docs/capturas/diseno/ordenes.png) | ![Órdenes en tablet](docs/capturas/diseno/ordenes-tablet.png) | ![Fotos de una actividad](docs/capturas/diseno/tecnico-actividad-fotos.png) |

[Editor de plantillas PDF](docs/capturas/diseno/editor-pdf.png) ·
[Biblioteca de ejemplos](docs/capturas/diseno/biblioteca.png) ·
[Revisión de una orden](docs/capturas/diseno/revision-ot.png)

## Requisitos

- Windows o Linux, Node.js **22.18 o posterior de la serie 22** y npm.
- Microsoft Edge para los recorridos de navegador y la generación de imágenes.
- Para compilar plantillas LaTeX, una instalación local de XeLaTeX (TeX Live o
  MiKTeX) o Tectonic con los paquetes preparados. Consulta la
  [guía de LaTeX](docs/LATEX.md). La modalidad PDF funciona por sí sola.

## Instalación y arranque

En Windows (PowerShell) y Linux, ejecuta desde la raíz del repositorio.

```sh
cd app
npm install
npm run build
node scripts/preparar-inicio.ts
node src/server/index.ts --demo-latex
```

Abre <http://127.0.0.1:8787>. Detén el servidor con Ctrl+C. La base de datos
local y los archivos de trabajo se guardan en `app/datos/`. La configuración
está descrita en [app/.env.ejemplo](app/.env.ejemplo). Exporta las variables en
la consola antes de arrancar.

En Windows, si recibiste el Node portátil por separado, coloca el ejecutable
en `.herramientas/node/node.exe`. Con las dependencias ya instaladas en `app/`,
puedes usar `iniciar.cmd` desde la raíz. `.herramientas/` se mantiene local y
queda fuera del control de versiones.

## Demostración

El comando `preparar-inicio.ts` crea las cuentas y el ejemplo cuando la base
está vacía. Las contraseñas de demostración se generan localmente y se guardan
en `app/datos/credenciales-demo.txt`.

- `cingeniera` administra plantillas, formularios y órdenes, y revisa entregas.
- `ltecnico` trabaja en sus órdenes asignadas y registra evidencias.

La OT-125 demuestra el flujo PDF y la OT-127 el flujo multiactividad de
tableros. Con `--demo-latex`, el servidor prepara la OT-126 cuando
finaliza el calentamiento del motor LaTeX.

## Pruebas

Desde `app/`, con las dependencias instaladas.

```sh
node node_modules/prettier/bin/prettier.cjs --check src tests scripts tools "migrations/*.ts" vite.config.ts
npm run typecheck
npm test
npm run build
node scripts/e2e-pdf.mjs
node scripts/e2e-offline.mjs
```

Los demás recorridos están en `app/scripts/e2e-*.mjs` y `scripts/e2e-*.mjs`.
Ejecuta los primeros desde `app/` y los segundos desde la raíz. En Windows se
verificaron con Edge y XeLaTeX. Para las pruebas LaTeX selecciona un motor
local mediante `LATEX_MOTOR`. Las evidencias de ejecución se generan en
`_temporales/`.

## Estructura

| Ruta                                     | Contenido                                   |
| ---------------------------------------- | ------------------------------------------- |
| `app/src/server/`                        | API Fastify y persistencia local con PGlite |
| `app/src/web/`                           | Interfaz React y funcionamiento offline     |
| `app/src/shared/`, `app/migrations/`     | Modelos y esquema de datos                  |
| `app/assets/ejemplos/`, `app/tests/`     | Seis ejemplos y recursos de prueba          |
| `app/tools/`, `app/scripts/`, `scripts/` | Regeneración, arranque, pruebas y capturas  |
| `docs/`, `diseno/`, `propuestas/`        | Documentación, capturas y diseño            |

## Estado

**Implementado y verificado.** Acceso por roles, biblioteca de seis ejemplos,
formularios multiactividad, edición PDF y LaTeX, asignación y reasignación de
órdenes, borradores sin conexión con la aplicación abierta, registro de
evidencias, revisión y generación de informes y respaldos reproducibles.

**Pendiente.** Validación con el binario y la caché de Tectonic, despliegue con
HTTPS, almacenamiento remoto y sincronización con la aplicación cerrada.
