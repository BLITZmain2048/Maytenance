import { access, mkdir, mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { cargarEjemplo } from "../app/scripts/cargar-ejemplo.ts";
import { prepararCarpeta } from "../app/src/server/servicios/latex/index.ts";
const repo = fileURLToPath(new URL("../", import.meta.url));
const exe = join(
  repo,
  ".herramientas/tectonic",
  process.platform === "win32" ? "tectonic.exe" : "tectonic",
);
try {
  await access(exe);
} catch {
  console.error(
    "Falta Tectonic. Descarga manual: https://github.com/tectonic-typesetting/tectonic/releases (x86_64-pc-windows-msvc). Dejar en .herramientas/tectonic/tectonic.exe",
  );
  process.exit(2);
}
const cache = join(repo, ".herramientas/tectonic/cache");
await mkdir(cache, { recursive: true });
await mkdir(join(repo, "_temporales"), { recursive: true });
const trabajo = await mkdtemp(join(repo, "_temporales/preparar-latex-"));
const env = {
  ...process.env,
  TECTONIC_CACHE_DIR: cache,
  TECTONIC_UNTRUSTED_MODE: "1",
};
const aprobados = JSON.parse(
  await readFile(
    join(repo, "app/assets/latex/paquetes-aprobados.json"),
    "utf8",
  ),
);
const carpetas = [];
for (const id of [
  "generica",
  "tableros",
  "transformadores",
  "motores",
  "baterias",
  "paneles_solares",
]) {
  const e = await cargarEjemplo(id),
    carpeta = join(trabajo, id);
  await prepararCarpeta(carpeta, {
    ...e.entrada,
    fuente: e.fuente,
    recursos: e.recursos,
  });
  carpetas.push(carpeta);
}
for (const clase of aprobados.clases) {
  const carpeta = join(trabajo, "paquetes-" + clase),
    e = await cargarEjemplo("generica");
  const fuente =
    "\\documentclass{" +
    clase +
    "}\n" +
    aprobados.paquetes.map((p) => "\\usepackage{" + p + "}").join("\n") +
    "\n\\begin{document}Prueba de todos los paquetes aprobados.\\end{document}";
  await prepararCarpeta(carpeta, { ...e.entrada, fuente });
  carpetas.push(carpeta);
}
let fallos = 0;
for (const carpeta of carpetas) {
  const r = spawnSync(
    exe,
    ["--untrusted", "--keep-logs", "--outdir", carpeta, "main.tex"],
    { cwd: carpeta, env, stdio: "inherit", windowsHide: true },
  );
  if (r.status !== 0) {
    fallos++;
    console.error("Falló preparación:", carpeta, r.error?.message ?? "");
  }
}
if (!fallos)
  for (const carpeta of carpetas) {
    const r = spawnSync(
      exe,
      ["--untrusted", "-C", "--outdir", carpeta, "main.tex"],
      { cwd: carpeta, env, stdio: "inherit", windowsHide: true },
    );
    if (r.status !== 0) fallos++;
  }
console.log(
  `Documentos: ${carpetas.length}. Fallos: ${fallos}. Caché: ${cache}. Logs: ${trabajo}`,
);
process.exitCode = fallos ? 1 : 0;
