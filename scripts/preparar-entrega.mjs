import {
  mkdir,
  readdir,
  copyFile,
  readFile,
  writeFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
const repo = fileURLToPath(new URL("../", import.meta.url));
const entrega = fileURLToPath(
  new URL(
    "../../../03_entregables/2026-11-26_bitacora_mantenimiento/",
    import.meta.url,
  ),
);
await mkdir(entrega + "capturas", { recursive: true });
await mkdir(entrega + "galeria_propuestas", { recursive: true });
for (const n of await readdir(repo + "_temporales/capturas/final"))
  if (/_(escritorio|movil)\.png$/.test(n))
    await copyFile(
      repo + "_temporales/capturas/final/" + n,
      entrega + "capturas/" + n,
    );
await writeFile(
  entrega + "galeria_propuestas/index.html",
  '<!doctype html><html lang="es"><meta charset="utf-8"><title>Galería de propuestas</title><h1>Cinco propuestas conservadas</h1><p>La galería y sus capturas se conservan en el repositorio para evitar duplicación.</p><p><a href="../../../02_trabajo/2026-11-26_bitacora_mantenimiento/propuestas/index.html">Abrir galería original completa</a></p></html>',
);
await writeFile(
  entrega + "galeria_propuestas/LEEME.md",
  "# Galería de propuestas\n\n[Galería original y sus capturas](../../../02_trabajo/2026-11-26_bitacora_mantenimiento/propuestas/index.html). Este enlace relativo requiere conservar la organización 02_trabajo y 03_entregables del proyecto. Evita duplicar las capturas de las cinco propuestas.\n",
);
await writeFile(
  entrega + "ACEPTACION.md",
  (await readFile(repo + "_temporales/ACEPTACION.md", "utf8")).replaceAll(
    "(evidencias/",
    "(../../02_trabajo/2026-11-26_bitacora_mantenimiento/_temporales/evidencias/",
  ),
);
await writeFile(
  entrega + "ENTREGA.md",
  `# Maytenance — entrega

Aplicación local con dos espacios: ingeniería prepara documentos y revisa resultados; técnico ejecuta las órdenes asignadas, adjunta fotos y entrega el trabajo.

## Abrir

Doble clic en [iniciar.cmd](../../02_trabajo/2026-11-26_bitacora_mantenimiento/iniciar.cmd). Abre http://127.0.0.1:8787. Las contraseñas demo están en app/datos/credenciales-demo.txt del repositorio. Cierra la consola para detener el servidor.

## Probar primero

1. Ingresa como cingeniera y revisa la plantilla PDF, formulario, vinculación y OT-125.
2. Ingresa como ltecnico, inicia OT-125, registra respuestas y foto, guarda y reabre el borrador; entrega.
3. Vuelve a ingeniería, genera el PDF y descarga el ZIP. Regenera el PDF con regenerar.cmd.
4. Para LaTeX en Windows ejecuta verificar-latex.cmd antes de publicar una plantilla.

## Material

- [Aceptación con evidencias](ACEPTACION.md): tabla de 16 pasos; código 2 solo por motor LaTeX no disponible aquí.
- informe_modalidad_pdf.pdf: generado por la aceptación Windows.
- respaldo_ejemplo.zip: datos, fotos y recursos para regenerar sin servidor.
- capturas/: pantallas principales de escritorio y móvil; tablet y JSON de medidas en _temporales/capturas/final del repositorio.
- [Galería](galeria_propuestas/index.html): enlace relativo documentado a las cinco propuestas conservadas con sus imágenes.
- [README completo](../../02_trabajo/2026-11-26_bitacora_mantenimiento/README.md) y [revisión visual](../../02_trabajo/2026-11-26_bitacora_mantenimiento/docs/REVISION_VISUAL.md).

Supabase/nube, HTTPS, despliegue, MiKTeX en Windows y envío con app cerrada permanecen sin verificar. La evidencia Linux original se conserva íntegra. El ajuste raggedright de etiquetas requiere nueva compilación real.
`,
);
console.log("Entrega preparada: " + entrega);
