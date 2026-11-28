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
const capturas =
  process.env.CAPTURAS_USUARIOS || join(repoDir, "_temporales/capturas/v03");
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
  await page.getByRole("link", { name: "Usuarios", exact: true }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Persona nueva");
  await page.getByLabel("Nombre de usuario", { exact: true }).fill("persona");
  await page
    .getByRole("button", { name: "Crear usuario", exact: true })
    .click();
  const recuadro = page.getByRole("complementary", {
    name: "Contraseña temporal de Persona nueva",
  });
  const clave = await recuadro.locator("output").innerText();
  assert.match(clave, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  await recuadro
    .getByText("No se volverá a mostrar.", { exact: false })
    .waitFor();
  await page
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await recuadro.getByRole("button", { name: "Copiar" }).click();
  await recuadro.getByText("Contraseña copiada").waitFor();
  assert.ok(
    await page.evaluate(
      async (esperada) => (await navigator.clipboard.readText()) === esperada,
      clave,
    ),
  );
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await mkdir(capturas, { recursive: true });
  await page.screenshot({
    path: join(capturas, "contrasena-temporal.png"),
    fullPage: true,
    mask: [recuadro.locator("output")],
    maskColor: "#c9d0ca",
  });
  await recuadro.getByRole("button", { name: "Listo", exact: true }).click();
  await recuadro.waitFor({ state: "detached" });
  const persona = page.getByRole("row").filter({ hasText: "Persona nueva" });
  await persona.getByRole("cell", { name: "Técnico", exact: true }).waitFor();
  await page.getByRole("cell", { name: "Ingeniero", exact: true }).waitFor();
  const restablecer = persona.getByRole("button", {
    name: "Restablecer contraseña de persona",
    exact: true,
  });
  assert.equal(await restablecer.innerText(), "Restablecer contraseña");
  const desactivar = persona.getByRole("button", {
    name: "Desactivar persona",
    exact: true,
  });
  await desactivar.waitFor();
  assert.equal(await desactivar.innerText(), "Desactivar");
  await page.screenshot({
    path: join(capturas, "usuarios.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Plantillas", exact: true }).click();
  await page
    .getByRole("button", { name: "Nueva plantilla", exact: true })
    .click();
  await page.getByLabel("Nombre de plantilla").fill("Inspección LaTeX");
  await page.getByLabel("Modalidad").selectOption("latex");
  await page
    .getByRole("button", { name: "Crear plantilla", exact: true })
    .click();
  const estadoLatex = page.getByRole("region", { name: "Motor LaTeX" });
  await estadoLatex
    .getByText("Detalles del motor y paquetes", { exact: true })
    .click();
  await estadoLatex.getByText("Paquetes aprobados").waitFor();
  await estadoLatex
    .getByRole("status")
    .filter({ hasNotText: "Preparando LaTeX" })
    .waitFor({ timeout: 310_000 });
  await page.screenshot({
    path: join(capturas, "estado-latex.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Cerrar sesi\u00f3n", exact: true })
    .click();
  await page.getByLabel("Nombre de usuario").fill("persona");
  await page.getByLabel("Contrase\u00f1a", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await page
    .getByRole("heading", { name: "Definir contrase\u00f1a" })
    .waitFor();
  await page.screenshot({
    path: join(capturas, "definir-contrasena.png"),
    fullPage: true,
  });
  await page
    .getByLabel("Contrase\u00f1a temporal", { exact: true })
    .fill(clave);
  await page
    .getByLabel("Nueva contrase\u00f1a", { exact: true })
    .fill("Nueva definitiva 2026");
  await page
    .getByLabel("Confirmar contrase\u00f1a", { exact: true })
    .fill("Nueva definitiva 2026");
  await page
    .getByRole("button", { name: "Guardar contrase\u00f1a", exact: true })
    .click();
  await page.getByLabel("Nombre de usuario").fill("persona");
  await page
    .getByLabel("Contrase\u00f1a", { exact: true })
    .fill("Nueva definitiva 2026");
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await page.waitForURL("**/tec/ordenes");
  console.log(
    "Usuarios Edge: alta, copia de clave temporal, roles y acciones, estado LaTeX, cambio obligatorio e ingreso en verde.",
  );
} finally {
  await browser?.close();
  await server?.close();
  await app.close();
  await repo.cerrar();
}
