import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const repo = fileURLToPath(new URL("../", import.meta.url));
const entrega = fileURLToPath(
  new URL(
    "../../../03_entregables/2026-11-26_bitacora_mantenimiento/",
    import.meta.url,
  ),
);
await mkdir(repo + "_temporales/evidencias", { recursive: true });
await mkdir(entrega, { recursive: true });
const resultados = [];
async function ejecutar(nombre) {
  const p = spawn(process.execPath, ["scripts/" + nombre + ".mjs"], {
    cwd: repo + "app",
    env: { ...process.env, REVISION_FINAL: "1", ACEPTACION_FINAL: "1" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  p.stdout.on("data", (b) => {
    salida += b;
    process.stdout.write(b);
  });
  p.stderr.on("data", (b) => {
    salida += b;
    process.stderr.write(b);
  });
  const codigo = await new Promise((r) => p.once("exit", r));
  await writeFile(
    repo + "_temporales/evidencias/final-" + nombre + ".txt",
    salida,
  );
  return codigo;
}
const pdf = await ejecutar("e2e-pdf");
let requiere = true;
try {
  requiere = JSON.parse(
    await readFile(repo + "_temporales/evidencias/final-latex.json", "utf8"),
  ).requiere;
} catch {}
const respaldo = pdf;
let latexZip = 2;
if (!requiere) latexZip = pdf;
const pasos = [
  "Acceso de ingeniería",
  "Plantilla PDF y zonas",
  "Formulario de terreno",
  "Vinculación y publicación",
  "OT asignada",
  "Acceso técnico y permisos",
  "Respuestas, fotografía y borrador",
  "Recuperación al reabrir",
  "Entrega y recepción",
  "Generación PDF",
  "Render, posición, caracteres, unidades e imagen",
  "Recorrido LaTeX real",
  "Error LaTeX localizado",
  "Zoom y reapertura",
  "Respaldo completo",
  "Regeneración PDF y LaTeX desde ZIP",
];
for (let i = 1; i <= 16; i++) {
  let estado = (i <= 14 ? pdf : respaldo) === 0 ? "Aprobado" : "Falló";
  if (i === 12 || i === 13)
    estado =
      pdf !== 0 ? "Falló" : requiere ? "Requiere motor LaTeX" : "Aprobado";
  if (i === 16)
    estado =
      respaldo !== 0 || (!requiere && latexZip !== 0)
        ? "Falló"
        : requiere
          ? "Requiere motor LaTeX"
          : "Aprobado";
  const evidencia =
    i === 10
      ? "evidencias/final/pdf/informe_pdf_ejemplo.pdf"
      : i === 11
        ? "evidencias/final/pdf/comprobacion-pdf.json"
        : i === 12 || i === 13
          ? "evidencias/final-e2e-latex.txt"
          : i >= 15
            ? "evidencias/final/respaldo/resultado.json"
            : "evidencias/final-e2e-pdf.txt";
  resultados.push({ paso: i, descripcion: pasos[i - 1], estado, evidencia });
}
const md =
  "# Aceptación — incremento 6\n\nEjecución: " +
  new Date().toISOString() +
  "\n\nUn DATA_DIR nuevo dentro de `_temporales/`, una misma instancia y las mismas cuentas para los 16 pasos en orden. LaTeX usa el servidor activo del recorrido PDF. El respaldo se descarga desde las mismas OT; se purgan sus archivos y se detiene el servidor antes de regenerar desde ZIP.\n\n| Paso | Resultado | Evidencia |\n| --- | --- | --- |\n" +
  resultados
    .map(
      (r) =>
        "| " +
        r.paso +
        ". " +
        r.descripcion +
        " | " +
        r.estado +
        " | [" +
        r.evidencia +
        "](" +
        r.evidencia +
        ") |",
    )
    .join("\n") +
  "\n";
await writeFile(repo + "_temporales/ACEPTACION.md", md);
await writeFile(
  repo + "_temporales/evidencias/aceptacion.json",
  JSON.stringify(resultados, null, 2),
);
await copyFile(repo + "_temporales/ACEPTACION.md", entrega + "ACEPTACION.md");
if (pdf === 0)
  await copyFile(
    repo + "_temporales/evidencias/final/pdf/informe_pdf_ejemplo.pdf",
    entrega + "informe_modalidad_pdf.pdf",
  );
if (respaldo === 0)
  await copyFile(
    repo + "_temporales/evidencias/final/respaldo/respaldo_ejemplo.zip",
    entrega + "respaldo_ejemplo.zip",
  );
process.exitCode = resultados.some((r) => r.estado === "Falló")
  ? 1
  : requiere
    ? 2
    : 0;
console.table(resultados);
