import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const repo = fileURLToPath(new URL("../", import.meta.url));
await mkdir(repo + "_temporales/evidencias", { recursive: true });
let requiere = false;
for (const nombre of ["e2e-latex"]) {
  const p = spawn(process.execPath, ["scripts/" + nombre + ".mjs"], {
    cwd: repo + "app",
    env: process.env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  p.stdout.on("data", (b) => (salida += b));
  p.stderr.on("data", (b) => (salida += b));
  const codigo = await new Promise((r) => p.once("exit", r));
  await writeFile(
    repo + "_temporales/evidencias/final-" + nombre + ".txt",
    salida,
  );
  if (codigo !== 0 && codigo !== 2) throw new Error(salida);
  requiere ||= codigo === 2;
}
await writeFile(
  repo + "_temporales/evidencias/final-latex.json",
  JSON.stringify({ requiere }),
);
