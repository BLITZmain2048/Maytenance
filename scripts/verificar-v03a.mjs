import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { delimiter, join } from "node:path";
const repo = fileURLToPath(new URL("../", import.meta.url));
const salida = join(repo, "_temporales/evidencias/v03a");
const sinMotor = process.argv.includes("--sin-motor");
await mkdir(salida, { recursive: true });
const resultados = [];
async function correr(nombre, args, cwd = join(repo, "app"), permitidos = [0]) {
  console.log("Iniciando: " + nombre);
  const p = spawn(process.execPath, args, {
    cwd,
    env: {
      ...process.env,
      ...(sinMotor && nombre.startsWith("vitest-")
        ? {
            LATEX_MOTOR: "xelatex",
            LATEX_CMD: join(repo, ".herramientas/xelatex-prueba-no-instalado"),
          }
        : {}),
      PATH: join(repo, ".herramientas/node") + delimiter + process.env.PATH,
      CAPTURAS_USUARIOS: join(salida, "usuarios"),
      CAPTURAS_PDF: join(salida, "pdf/capturas"),
      EVIDENCIAS_PDF: join(salida, "pdf"),
    },
    windowsHide: true,
  });
  let log = "";
  p.stdout.on("data", (b) => {
    log += b;
    process.stdout.write(b);
  });
  p.stderr.on("data", (b) => {
    log += b;
    process.stderr.write(b);
  });
  const codigo = await new Promise((resolve, reject) => {
    p.on("error", reject);
    p.on("close", resolve);
  });
  await writeFile(join(salida, nombre + ".txt"), log);
  resultados.push({ nombre, codigo });
  await writeFile(
    join(salida, "resultados.json"),
    JSON.stringify(resultados, null, 2) + "\n",
  );
  if (!permitidos.includes(codigo))
    throw new Error(nombre + ": codigo " + codigo);
}
await correr("prettier", [
  "node_modules/prettier/bin/prettier.cjs",
  "--check",
  "src",
  "tests",
  "scripts",
  "tools",
  "migrations/*.ts",
  "vite.config.ts",
  "tsconfig.json",
  "assets/latex/paquetes-aprobados.json",
  "../README.md",
  "../docs/LATEX.md",
  "../docs/VERIFICACION_V03A.md",
  "../scripts/e2e-usuarios.mjs",
  "../scripts/generar-bases-ejemplo.ts",
  "../scripts/listar-paquetes.mjs",
  "../scripts/preparar-latex.mjs",
  "../scripts/verificar-v03a.mjs",
]);
await correr("tsc", ["node_modules/typescript/bin/tsc", "--noEmit"]);
for (const n of [1, 2])
  await correr("vitest-" + n, [
    "node_modules/vitest/vitest.mjs",
    "run",
    "--maxWorkers=1",
    "--pool=threads",
    "--no-isolate",
    "--no-file-parallelism",
    "--testTimeout=300000",
    "--hookTimeout=300000",
    "--reporter=verbose",
  ]);
await correr("build", ["node_modules/vite/bin/vite.js", "build"]);
await correr("e2e-usuarios", ["scripts/e2e-usuarios.mjs"], repo);
await correr("e2e-pdf", ["scripts/e2e-pdf.mjs"]);
console.log("Verificacion terminada: " + JSON.stringify(resultados));
