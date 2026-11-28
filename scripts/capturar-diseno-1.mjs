import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../app/node_modules/playwright-core/index.mjs";
import { crearApp } from "../app/src/server/app.ts";
import { RepositorioPGlite } from "../app/src/server/repositorio.ts";
import { AlmacenLocal } from "../app/src/server/almacen.ts";
import { hashContrasena } from "../app/src/server/contrasenas.ts";
import { guardarArchivo } from "../app/src/server/servicios/archivos.ts";
import { sembrarEjemplo } from "../app/scripts/ejemplo-demo.ts";
import { sembrarTableros } from "../app/scripts/ejemplo-tableros.ts";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const temporal = join(raiz, "_temporales");
const destino = join(raiz, "docs/capturas/diseno");
await mkdir(temporal, { recursive: true });
await mkdir(destino, { recursive: true });
const dir = await mkdtemp(join(temporal, "diseno-1-capturas-"));
process.env.TEMP = dir;
process.env.TMP = dir;
const repo = await RepositorioPGlite.abrir(dir);
const almacen = new AlmacenLocal(dir);
const ctx = { repo, almacen, ahora: Date.now };
const clave = randomBytes(18).toString("base64url");
const org = randomUUID();
let app;
let browser;
let servidor;
const movil = { width: 390, height: 844 };
const tablet = { width: 834, height: 1112 };
const escritorio = { width: 1440, height: 900 };

async function revisarAncho(p, nombre) {
  const fuera = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth;
    const contenido = document.documentElement.scrollWidth;
    return contenido > ancho ? { ancho, contenido } : null;
  });
  assert.equal(fuera, null, nombre + " · desborde horizontal");
}
async function capturar(p, nombre, principal, enfocar = async () => {}) {
  const original = p.viewportSize();
  for (const [etiqueta, tamano] of [
    ["escritorio", escritorio],
    ["tablet", tablet],
    ["movil", movil],
  ]) {
    await p.setViewportSize(tamano);
    await enfocar();
    await revisarAncho(p, nombre + " · " + tamano.width);
    const archivo = etiqueta === principal ? nombre : nombre + "-" + etiqueta;
    await p.screenshot({
      path: join(destino, archivo + ".png"),
      animations: "disabled",
    });
  }
  await p.setViewportSize(original);
}
async function verificarFoco(locator) {
  assert.equal(
    await locator.evaluate((el) => el === document.activeElement),
    true,
  );
  const estilo = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      visible: el.matches(":focus-visible"),
      grosor: parseFloat(s.outlineWidth),
    };
  });
  assert.ok(estilo.visible && estilo.grosor >= 2);
}
async function verificarToques(p) {
  const cortos = await p
    .locator(".tecnico button:visible")
    .evaluateAll((botones) =>
      botones
        .filter((b) => b.getBoundingClientRect().height < 44)
        .map((b) => b.textContent.trim()),
    );
  assert.deepEqual(cortos, []);
}

try {
  const hash = await hashContrasena(clave);
  for (const [cuenta, nombre, rol] of [
    ["cingeniera", "Camila Rojas", "ingeniero"],
    ["ltecnico", "Luis Paredes", "tecnico"],
  ])
    await repo.consultar(
      "INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$4,$5,$6,true)",
      [randomUUID(), org, cuenta, nombre, rol, hash],
    );
  await repo.consultar(
    "INSERT INTO organizaciones(org_id,nombre) VALUES($1,$2)",
    [org, "Planta central"],
  );
  await sembrarEjemplo(ctx);
  await sembrarTableros(ctx);
  const tecnico = await repo.usuario("ltecnico");
  const [orden] = await repo.consultar(
    "SELECT id FROM ordenes WHERE codigo='OT-127'",
  );
  const [ejecucion] = await repo.consultar(
    "SELECT id FROM ejecuciones WHERE orden_id=$1",
    [orden.id],
  );
  await repo.consultar(
    "UPDATE ordenes SET estado_trabajo='en_ejecucion' WHERE id=$1",
    [orden.id],
  );
  await repo.consultar(
    "INSERT INTO ejecucion_eventos(id,org_id,ejecucion_id,op_id,tipo,ocurrido_en) VALUES($1,$2,$3,$4,'inicio',now())",
    [randomUUID(), org, ejecucion.id, randomUUID()],
  );

  app = await crearApp(repo, { almacen, estaticos: true });
  const base = await app.listen({ host: "127.0.0.1", port: 0 });
  servidor = await chromium.launchServer({
    channel: "msedge",
    args: ["--no-first-run", "--disable-background-networking"],
  });
  browser = await chromium.connect(servidor.wsEndpoint());
  const contexto = await browser.newContext({
    viewport: escritorio,
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  await contexto.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const p = await contexto.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  await p.goto(base);
  await p.getByRole("heading", { name: "Iniciar sesión" }).waitFor();
  await capturar(p, "acceso");
  await p.setViewportSize(movil);

  const usuario = p.getByLabel("Nombre de usuario");
  const contrasena = p.getByLabel("Contraseña", { exact: true });
  await p.keyboard.press("Tab");
  await verificarFoco(usuario);
  await p.keyboard.type("cingeniera");
  await p.keyboard.press("Tab");
  await verificarFoco(contrasena);
  await p.keyboard.type(clave);
  await p.keyboard.press("Tab");
  await verificarFoco(p.getByRole("button", { name: "Mostrar" }));
  await p.keyboard.press("Space");
  assert.equal(await contrasena.getAttribute("type"), "text");
  await p.keyboard.press("Space");
  await p.keyboard.press("Tab");
  await verificarFoco(p.getByRole("button", { name: "Ingresar" }));
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Plantillas", exact: true }).waitFor();

  const respuestas = JSON.parse(
    await readFile(
      join(raiz, "app/assets/ejemplos/tableros/muestra.json"),
      "utf8",
    ),
  );
  const fotos = await Promise.all(
    [
      "gabinete-tablero",
      "lectura-termografica",
      "bornes-potencia",
      "placa-caracteristicas",
    ].map((nombre) =>
      readFile(join(raiz, "app/assets/ejemplos/_comun", nombre + ".jpg")),
    ),
  );
  const termografia = respuestas.actividades.termografia.find(
    (i) => i.estado === "realizada",
  );
  for (const [actividad, instancias] of Object.entries(
    respuestas.actividades,
  )) {
    for (const i of instancias) {
      const cantidad =
        i === termografia ? 4 : (i.campos.fotos?.valor?.length ?? 0);
      const ids = [];
      for (let indice = 0; indice < cantidad; indice++) {
        const f = await guardarArchivo(
          ctx,
          tecnico,
          fotos[indice % fotos.length],
          {
            tipo: "evidencia",
            mime: "image/jpeg",
            orden: orden.id,
            actividad,
            instancia: i.instanciaId,
            campo: "fotos",
            indice,
          },
        );
        ids.push(f.id);
      }
      if (i.campos.fotos?.estado === "valor") i.campos.fotos.valor = ids;
    }
  }
  await repo.consultar("UPDATE ejecuciones SET respuestas=$1 WHERE id=$2", [
    respuestas,
    ejecucion.id,
  ]);
  await p.setViewportSize(escritorio);
  await p.getByRole("link", { name: "Órdenes", exact: true }).click();
  await p.getByText("OT-127", { exact: true }).first().waitFor();
  await p.getByText("LaTeX · Listo", { exact: true }).waitFor();
  await capturar(p, "marco-ingeniero", "escritorio");
  for (const resolucion of [tablet, movil]) {
    await p.setViewportSize(resolucion);
    await revisarAncho(p, "Explorador compacto");
    assert.equal(
      await p.getByRole("link", { name: "Órdenes", exact: true }).isVisible(),
      true,
    );
  }
  await p.getByRole("button", { name: "Cerrar sesión" }).click();
  await p.getByRole("heading", { name: "Iniciar sesión" }).waitFor();
  await usuario.fill("ltecnico");
  await contrasena.fill(clave);
  await p.getByRole("button", { name: "Ingresar" }).click();
  const tarjeta = p.getByRole("link", { name: /OT-127/ });
  await tarjeta.waitFor();
  await verificarToques(p);
  for (const resolucion of [escritorio, tablet, movil]) {
    await p.setViewportSize(resolucion);
    await revisarAncho(p, "Mi trabajo");
  }
  await capturar(p, "tecnico-mi-trabajo", "movil", () =>
    p.evaluate(() => scrollTo(0, 0)),
  );
  await p.keyboard.press("Tab");
  await tarjeta.focus();
  await verificarFoco(tarjeta);
  await p.keyboard.press("Enter");
  const botonTermografia = p.getByRole("button", { name: /Termografía/ });
  await botonTermografia.waitFor();
  await capturar(p, "tecnico-actividades", "movil", () =>
    p.evaluate(() => scrollTo(0, 0)),
  );
  await p.keyboard.press("Tab");
  await botonTermografia.focus();
  await verificarFoco(botonTermografia);
  await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: "Termografía", exact: true }).waitFor();
  const grupo = p
    .locator("article")
    .filter({ has: p.getByRole("button", { name: "Repetir foto 4" }) })
    .first();
  const ultima = grupo.getByRole("img", { name: "Fotografías 4", exact: true });
  await ultima.scrollIntoViewIfNeeded();
  assert.equal(
    await ultima.evaluate((i) => i.decode().then(() => i.naturalWidth > 0)),
    true,
  );
  assert.match(await ultima.getAttribute("src"), /^\/api\/archivos\//);
  await verificarToques(p);
  for (const resolucion of [escritorio, tablet, movil]) {
    await p.setViewportSize(resolucion);
    await revisarAncho(p, "Actividad con fotografías");
  }
  await p.evaluate(() => {
    document.activeElement?.blur();
    scrollTo(0, 0);
  });
  await capturar(p, "tecnico-actividad", "movil", () =>
    p.evaluate(() => scrollTo(0, 0)),
  );
  await capturar(p, "tecnico-actividad-fotos", "movil", () =>
    grupo.locator(".evidencias-cabecera").evaluate((e) => {
      window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 160);
    }),
  );
  await p.getByRole("button", { name: "Revisar y entregar" }).click();
  const confirmar = p.getByRole("button", { name: "Confirmar entrega" });
  await p.getByText("✓ Todo completo", { exact: true }).waitFor();
  assert.equal(await confirmar.isEnabled(), true);
  await p.evaluate(() => scrollTo(0, 0));
  await capturar(p, "tecnico-entrega", "movil", () =>
    p.evaluate(() => scrollTo(0, 0)),
  );
  assert.deepEqual(errores, []);
  console.log(
    "Acceso, ingeniería y terreno. Tres tamaños, foco por teclado, fotos autorizadas y controles de 44 px.",
  );
} finally {
  await browser?.close();
  await servidor?.close();
  await app?.close();
  if (!app) await repo.cerrar();
}
