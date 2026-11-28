import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const repo = fileURLToPath(new URL("..", import.meta.url)),
  app = join(repo, "app");
const evidencia = join(repo, "_temporales/evidencias/v02/parte2_verificacion");
await mkdir(evidencia, { recursive: true });
const resultados = [];
async function ejecutar(nombre, args, cwd = app, esperado = 0) {
  const hijo = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, EVIDENCIAS_V02: "1" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  hijo.stdout.on("data", (b) => {
    log += b;
  });
  hijo.stderr.on("data", (b) => {
    log += b;
  });
  const codigo = await new Promise((r, j) => {
    hijo.once("error", j);
    hijo.once("exit", r);
  });
  await writeFile(join(evidencia, nombre + ".log"), log);
  resultados.push({ nombre, codigo, esperado });
  console.log(nombre + ": " + codigo);
  if (codigo !== esperado) throw Error(nombre + " falló: " + log.slice(-5000));
}
try {
  await ejecutar("prettier", [
    "node_modules/prettier/bin/prettier.cjs",
    "--check",
    "src",
    "tests",
    "scripts",
    "tools",
    "migrations/*.ts",
  ]);
  await ejecutar(
    "prettier-scripts",
    [
      "app/node_modules/prettier/bin/prettier.cjs",
      "--check",
      "scripts/e2e-portada.mjs",
      "scripts/e2e-portada-latex-api.mjs",
      "scripts/verificar-v02-parte2.mjs",
    ],
    repo,
  );
  await ejecutar("tsc", ["node_modules/typescript/bin/tsc", "--noEmit"]);
  await ejecutar("vitest-1", [
    "node_modules/vitest/vitest.mjs",
    "run",
    "--maxWorkers=1",
  ]);
  await ejecutar("vitest-2", [
    "node_modules/vitest/vitest.mjs",
    "run",
    "--maxWorkers=1",
  ]);
  await ejecutar("build", ["scripts/build.mjs"]);
  for (const nombre of [
    "e2e-pdf",
    "e2e-offline",
    "e2e-respaldo",
    "e2e-multiactividad",
  ]) {
    const copia = join(app, "scripts", nombre + "-parte2-temporal.mjs");
    const fuente = (
      await readFile(join(app, "scripts", nombre + ".mjs"), "utf8")
    )
      .replaceAll(
        "_temporales/capturas/",
        "_temporales/capturas/v02_2_regresion/",
      )
      .replaceAll(
        "_temporales/evidencias/",
        "_temporales/evidencias/v02_2_regresion/",
      );
    await writeFile(copia, fuente);
    try {
      await ejecutar(nombre, [copia]);
    } finally {
      await unlink(copia);
    }
  }
  await ejecutar("e2e-portada", ["scripts/e2e-portada.mjs"], repo);
  // En este equipo sin motor el código documentado es 2. Con motor debe ser 0.
  const { detectarMotor } =
    await import("../app/src/server/servicios/latex/index.ts");
  await ejecutar(
    "e2e-portada-latex-api",
    ["scripts/e2e-portada-latex-api.mjs"],
    repo,
    (await detectarMotor()) ? 0 : 2,
  );
} finally {
  await writeFile(
    join(evidencia, "resultados.json"),
    JSON.stringify(resultados, null, 2) + "\n",
  );
}
