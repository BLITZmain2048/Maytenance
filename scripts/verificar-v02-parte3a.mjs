import { spawn } from "node:child_process";
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const repo = fileURLToPath(new URL("..", import.meta.url)),
  app = join(repo, "app");
const evidencia = join(repo, "_temporales/evidencias/v02/parte3a_verificacion");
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
      "scripts/e2e-biblioteca.mjs",
      "scripts/renderizar-ejemplos.mjs",
      "scripts/generar-bases-ejemplo.ts",
      "scripts/verificar-v02-parte3a.mjs",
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
  await ejecutar("e2e-biblioteca", ["scripts/e2e-biblioteca.mjs"], repo);
  for (const nombre of [
    "e2e-pdf",
    "e2e-offline",
    "e2e-respaldo",
    "e2e-multiactividad",
    "e2e-latex",
    "e2e-latex-api",
    "e2e-respaldo-latex-api",
  ]) {
    const copia = join(app, "scripts", nombre + "-parte3a-temporal.mjs");
    const fuente = (
      await readFile(join(app, "scripts", nombre + ".mjs"), "utf8")
    )
      .replaceAll(
        "_temporales/capturas/",
        "_temporales/capturas/v02_3a_regresion/",
      )
      .replaceAll(
        "_temporales/evidencias/",
        "_temporales/evidencias/v02_3a_regresion/",
      );
    await writeFile(copia, fuente);
    try {
      await ejecutar(
        nombre,
        [copia],
        app,
        nombre.includes("latex") &&
          !(await (
            await import("../app/src/server/servicios/latex/index.ts")
          ).detectarMotor())
          ? 2
          : 0,
      );
    } finally {
      await unlink(copia);
    }
  }
  const portada3a = join(repo, "scripts/e2e-portada-3a.mjs");
  await writeFile(
    portada3a,
    (await readFile(join(repo, "scripts/e2e-portada.mjs"), "utf8"))
      .replaceAll(
        "_temporales/capturas/v02/portada",
        "_temporales/capturas/v02_3a_regresion/portada",
      )
      .replaceAll(
        "_temporales/evidencias/v02",
        "_temporales/evidencias/v02_3a_regresion",
      ),
  );
  try {
    await ejecutar("e2e-portada", [portada3a], repo);
  } finally {
    await unlink(portada3a);
  }
  // En este equipo sin motor el código documentado es 2. Con motor debe ser 0.
  const { detectarMotor } =
    await import("../app/src/server/servicios/latex/index.ts");
  const latex3a = join(repo, "scripts/e2e-portada-latex-api-3a.mjs");
  await writeFile(
    latex3a,
    (
      await readFile(join(repo, "scripts/e2e-portada-latex-api.mjs"), "utf8")
    ).replaceAll(
      "_temporales/evidencias/v02",
      "_temporales/evidencias/v02_3a_regresion",
    ),
  );
  try {
    await ejecutar(
      "e2e-portada-latex-api",
      [latex3a],
      repo,
      (await detectarMotor()) ? 0 : 2,
    );
  } finally {
    await unlink(latex3a);
  }
} finally {
  await writeFile(
    join(evidencia, "resultados.json"),
    JSON.stringify(resultados, null, 2) + "\n",
  );
}
