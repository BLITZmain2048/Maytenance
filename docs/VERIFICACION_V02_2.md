# v0.2 parte 2: portada y render multiactividad

Fecha: 27-11-2026. Proyecto canónico: maytenance. Contrato: ARQUITECTURA.md, apartados 15 y 16. Trabajo local, sin red ni dependencias nuevas.

## Cambios

La migración `007_portada.sql` agrega organización, datos de OT y versiones de informe. Los informes históricos reciben un número por OT y los nombres de sus responsables. La pantalla Organización permite guardar nombre, dirección y un PNG/JPG validado por el servidor; el logo se conserva como recurso permanente, con vencimiento nulo. Las consultas y los archivos mantienen el aislamiento por organización y rol.

Crear una OT admite cliente, planta, equipos y responsable de revisión; los campos nuevos pueden quedar vacíos para conservar el flujo v1. Lista y revisión muestran estos datos. Generar PDF agrega una versión con técnico, ingeniero y fecha. Aprobar registra nombre y fecha en esa versión; conserva los bytes del PDF generado. La siguiente generación crea otro archivo y otro número. La portada de esa nueva versión muestra también la aprobación anterior. La revisión ofrece todo el historial y sus descargas. El estado de aprobación y su fecha se consultan en el historial; la aprobación no reescribe el PDF ya emitido.

`bitacora.sty` v2 conserva las macros v1 y agrega logo, revisiones, índice, recorridos por actividad y por todas las actividades, título/número/estado/motivo, campos y unidades, fotos, grilla y anexos. Los valores por instancia se generan en TypeScript; la fuente del ingeniero se conserva. La grilla limita la hoja a cuatro fotos y referencia las restantes en el anexo. Los bucles de fotos mantienen los terminadores numéricos `\relax`.

La validación estática comprueba ámbito, actividad, existencia y tipo de campo; permite `\todasactividades` con advertencia cuando un campo falta en alguna actividad. Esa ausencia se representa vacía en el recorrido. Los comandos de fotografía requieren ancho. Las referencias generales/cierre admiten su identificador con punto.

La corrección comunicada por Claude se incorporó: el auxiliar xparse `\bitacoraRecorrer` recibe el cuerpo mediante `+m`, que admite párrafos. Los comandos públicos usan `\newcommand` sin asterisco. Hay una regresión sin motor y cuerpos con línea en blanco en las pruebas con motor.

Las plantillas PDF pueden añadir `formato: 2` y `secciones: [{pagina, tipo, actividadId?}]`. Cada página base se procesa en orden; `actividad` se clona por instancia ordenada, `portada` y `fija` se conservan, y `anexo` reserva el papel de contenido generado. Sin secciones se mantiene el render v1. Las zonas nuevas son `logo`, `indice_actividades`, `grilla_fotos`, `estado_actividad`, `titulo_actividad` y `tabla_revisiones`. Índice y revisiones usan tablas con continuación explícita cuando no caben; las revisiones dejan espacio para firmas. Los campos de páginas de actividad se restringen a esa actividad tanto en el editor como al publicar.

El editor incorpora Secciones, los nuevos tipos de zona y una vista previa de tres repeticiones. Los datos de portada, el logo y las revisiones se incluyen en el ZIP con huellas y se usan al regenerar sin servidor ni BD. Se conserva la retención de evidencias e informes; el logo permanece.

## Verificación

La ejecución reproducible es `node scripts/verificar-v02-parte2.mjs` desde la raíz del repositorio. Usa el Node con el que se invoca; en este equipo se empleó `.herramientas/node/node.exe`. Los logs y códigos están en evidencia conservada localmente.

- Prettier: comprobación de src, tests, scripts, tools, migraciones TypeScript y los tres scripts nuevos de raíz.
- TypeScript: `tsc --noEmit`.
- Vitest: dos pasadas completas consecutivas, ambas con 16 archivos verdes, 142 pruebas pasan y 9 omitidas; 30,84 s y 29,91 s. Las pruebas omitidas requieren un motor LaTeX local.
- Build: TypeScript y Vite.
- Edge: PDF histórico, offline, respaldo, multiactividad y portada. Las copias descartables de los cuatro scripts históricos cambian únicamente las rutas de evidencia; los originales y sus resultados previos se conservan.
- `scripts/e2e-portada-latex-api.mjs`: usa fetch, devuelve 2 sin motor. Con motor publica y genera LaTeX, aprueba, crea v2 y regenera el ZIP. Queda preparado para la ejecución de Claude con TeX Live.

Las pruebas sin motor cubren datos para 0/1/3 instancias y 0/4/6 fotos, validación de ámbito y compatibilidad, clonación y texto en posición ±2 pt, grillas, índice largo con continuación, logo y revisiones. La regresión PDF v1 compara texto y matrices geométricas; no afirma igualdad binaria entre dos generaciones independientes.

## Evidencia revisada

El recorrido nuevo se ejecuta con `node scripts/e2e-portada.mjs` y configura Organización desde la UI, carga logo, crea la OT con cliente/planta/equipos/responsable, completa en la UI técnica dos actividades fijas y tres repeticiones con 16 fotos en total (la última con seis), entrega, genera, aprueba y genera v2. Verifica que el primer PDF conserve sus bytes tras aprobar y regenerar. La vista previa tiene seis páginas; el informe real tiene siete por el anexo de fotos.

- evidencia conservada localmente.
- evidencia conservada localmente.
- evidencia conservada localmente.
- evidencia conservada localmente.
- PNG por página: `docs/evidencias/v02/informe_pdf_multiactividad-1.png` a `-7.png`.
- Capturas de Organización, Secciones, técnico y revisión: `docs/capturas/v02/portada/`.

Se inspeccionaron visualmente las siete páginas: portada con logo y tablas, dos actividades fijas, tres hojas de tableros, cuadrícula 2×2, referencia Fotos 5–6 en Anexo 1 y página anexa con las dos fotos restantes. Se corrigieron las fechas largas del historial y se añadieron rótulos de los datos de portada.

La ejecución local de las pruebas LaTeX con motor queda pendiente de Claude; no se presenta como una compilación TeX verificada en Windows. La biblioteca de seis conjuntos corresponde a la parte 3.

## Commits de los bloques

- `3cbf1e7`: organización, datos de portada e historial de informes; suite verde antes del commit.
- `cfbf92b`: LaTeX por instancia y validación de ámbito; suite verde antes del commit.
- `0ace8bf`: PDF por secciones, editor, scripts e2e y corrección de párrafos LaTeX; verificación final verde antes del commit.

El commit de cierre usa el asunto solicitado «v0.2 parte 2: portada y render multiactividad» y el pie `Co-Authored-By: Codex <codex@openai.com>`. No se modificaron los originales ni el contrato de arquitectura.

Las rutas de evidencias históricas identifican material conservado localmente.
