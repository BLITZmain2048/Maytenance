import { mkdtemp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium } from "../app/node_modules/playwright-core/index.mjs";
import { RepositorioPGlite } from "../app/src/server/repositorio.ts";
import { crearApp } from "../app/src/server/app.ts";
import { AlmacenLocal } from "../app/src/server/almacen.ts";
import { hashContrasena } from "../app/src/server/contrasenas.ts";
import assert from "node:assert/strict";
const repoDir = fileURLToPath(new URL("../", import.meta.url));
await mkdir(join(repoDir, "_temporales"), { recursive: true });
const dir = await mkdtemp(join(repoDir, "_temporales/biblioteca-"));
process.env.TEMP = dir;
process.env.TMP = dir;
const repo = await RepositorioPGlite.abrir(dir);
await repo.consultar(
  "INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$4,$5,$6,false)",
  [
    randomUUID(),
    randomUUID(),
    "ingeniera",
    "Ingeniería de mantenimiento",
    "ingeniero",
    await hashContrasena("Biblioteca local 2026"),
  ],
);
const app = await crearApp(repo, {
  almacen: new AlmacenLocal(dir),
  estaticos: true,
});
const base = await app.listen({ host: "127.0.0.1", port: 0 });
let server, browser;
try {
  server = await chromium.launchServer({
    executablePath:
      process.env.EDGE_PATH ||
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    headless: true,
    args: ["--no-first-run", "--disable-background-networking"],
    env: { ...process.env },
  });
  browser = await chromium.connect(server.wsEndpoint());
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  await page.goto(base);
  await page.getByLabel("Nombre de usuario").fill("ingeniera");
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("Biblioteca local 2026");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await page
    .getByRole("button", { name: "Nueva plantilla", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Desde ejemplo", exact: true })
    .click();
  const library = page.getByRole("region", { name: "Biblioteca de ejemplos" });
  await library
    .getByRole("button", { name: "Transformadores", exact: true })
    .waitFor();
  await mkdir(join(repoDir, "_temporales/capturas/v02"), { recursive: true });
  await page.screenshot({
    path: join(repoDir, "_temporales/capturas/v02/biblioteca.png"),
    fullPage: true,
  });
  const form = library.locator("form").first();
  await form.getByRole("textbox").fill("Mi mantenimiento genérico");
  await page.getByRole("button", { name: "Crear copia" }).click();
  await page.waitForURL("**/ing/plantillas/*");
  assert.match(page.url(), /plantillas\/[a-f0-9-]+$/);
  console.log("Biblioteca: catálogo, captura y creación PDF en verde.");
} finally {
  await browser?.close();
  await server?.close();
  await app.close();
  await repo.cerrar();
}
