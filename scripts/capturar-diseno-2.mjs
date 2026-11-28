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
import { retencionDias } from "../app/src/server/servicios/retencion.ts";
import { guardarArchivo } from "../app/src/server/servicios/archivos.ts";
import { sembrarEjemplo } from "../app/scripts/ejemplo-demo.ts";
import { sembrarTableros } from "../app/scripts/ejemplo-tableros.ts";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const temporal = join(raiz, "_temporales");
const destino = join(raiz, "docs/capturas/diseno");
await mkdir(temporal, { recursive: true });
await mkdir(destino, { recursive: true });
const dir = await mkdtemp(join(temporal, "diseno-2-capturas-"));
process.env.TEMP = dir;
process.env.TMP = dir;
delete process.env.RETENCION_DIAS;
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

try {
  const hash = await hashContrasena(clave);
  for (const [cuenta, nombre, rol] of [
    ["cingeniera", "Camila Rojas", "ingeniero"],
    ["ltecnico", "Luis Paredes", "tecnico"],
    ["esoto", "Elena Soto", "tecnico"],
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

  await p.getByLabel("Nombre de usuario").fill("cingeniera");
  await p.getByLabel("Contraseña", { exact: true }).fill(clave);
  await p.getByRole("button", { name: "Ingresar" }).click();
  await p.getByRole("heading", { name: "Plantillas", exact: true }).waitFor();

  const vencimiento = () => new Date(ctx.ahora() + retencionDias() * 86400000);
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
            vence: vencimiento(),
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

  const ir = (nombre) =>
    p
      .getByRole("navigation", { name: "Documentos del taller" })
      .getByRole("link", { name: nombre, exact: true })
      .click();
  const boton = (nombre) =>
    p.getByRole("button", { name: nombre, exact: true });
  const titulo = (nombre) =>
    p.getByRole("heading", { name: nombre, exact: true });
  const texto = (nombre) => p.getByText(nombre, { exact: true });
  async function evidencia(nombre) {
    const barra = p.getByRole("group", { name: "Acciones de la pantalla" });
    assert.equal(await barra.locator("a:not([download])").count(), 0);
    const acciones = await barra
      .locator(".herramienta:visible")
      .evaluateAll((els) =>
        els.every(
          (el) =>
            getComputedStyle(el).borderTopWidth === "0px" &&
            el.querySelector("svg"),
        ),
      );
    assert.ok(acciones, nombre + " · acciones con icono y sin borde");
    await p.evaluate(() => {
      document.activeElement.blur();
      scrollTo(0, 0);
    });
    await capturar(p, nombre, "escritorio", () =>
      p.evaluate(() => scrollTo(0, 0)),
    );
  }

  await ir("Órdenes");
  await boton("OT-127").waitFor();
  await p.keyboard.press("Tab");
  await boton("OT-125").focus();
  await verificarFoco(boton("OT-125"));
  await p.keyboard.press("Enter");
  assert.equal(await boton("OT-125").getAttribute("aria-pressed"), "true");
  await p.getByLabel("Estado", { exact: true }).selectOption("en_ejecucion");
  assert.equal(await boton("OT-125").count(), 0);
  assert.equal(await boton("OT-127").getAttribute("aria-pressed"), "true");
  await p.getByLabel("Estado", { exact: true }).selectOption("");
  await boton("OT-127").click();
  await p.getByLabel("Reasignar OT-127").selectOption({ label: "Elena Soto" });
  await boton("Reasignar OT").click();
  await p
    .locator(".contenido-propiedades dd")
    .filter({ hasText: "Elena Soto" })
    .waitFor();
  await p
    .getByLabel("Reasignar OT-127")
    .selectOption({ label: "Luis Paredes" });
  await boton("Reasignar OT").click();
  await p
    .locator(".contenido-propiedades dd")
    .filter({ hasText: "Luis Paredes" })
    .waitFor();
  await p.reload();
  await boton("OT-127").click();
  await p.getByRole("heading", { name: "Seguimiento de OT-127" }).waitFor();
  await p
    .getByRole("cell", { name: /Termografía/ })
    .first()
    .waitFor();
  await evidencia("ordenes");

  await boton("Nueva OT").click();
  await p.getByLabel("Publicación", { exact: true }).selectOption({
    label:
      "Tableros eléctricos · plantilla v1 · formulario v1 · vinculación v1",
  });
  await p
    .getByLabel("Técnico", { exact: true })
    .selectOption({ label: "Luis Paredes" });
  await evidencia("nueva-ot");
  await boton("Cancelar").click();

  await repo.consultar(
    "UPDATE ejecuciones SET entregada_en=now(), respuestas_vencen_en=$2 WHERE id=$1",
    [ejecucion.id, vencimiento()],
  );
  await repo.consultar(
    "UPDATE ordenes SET estado_trabajo='terminada_en_terreno' WHERE id=$1",
    [orden.id],
  );
  await p.getByRole("link", { name: "Abrir revisión" }).click();
  const foto = p
    .locator("article")
    .filter({ has: titulo("C-1") })
    .getByRole("button", { name: "Fotografías 1", exact: true });
  await foto.scrollIntoViewIfNeeded();
  await p.keyboard.press("Tab");
  await foto.focus();
  await verificarFoco(foto);
  await p.keyboard.press("Enter");
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("ArrowRight");
  assert.match(
    await p.getByRole("dialog").getByRole("heading").innerText(),
    /2 de 4/,
  );
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await foto.evaluate((e) => document.activeElement === e), true);
  assert.equal(
    await foto.locator("img").evaluate(async (i) => {
      await i.decode();
      return i.naturalWidth > 0;
    }),
    true,
  );
  await boton("Generar PDF").click();
  const confirmar = p.getByText(
    "Confirmo generar con estas advertencias y anexos",
  );
  await Promise.race([boton("Aprobar informe").waitFor(), confirmar.waitFor()]);
  if (await confirmar.isVisible()) {
    await p.getByRole("checkbox", { name: /Confirmo generar/ }).check();
    await boton("Generar PDF").click();
  }
  await boton("Aprobar informe").waitFor();
  await boton("Aprobar informe").click();
  await p.getByRole("cell", { name: /Aprobada/ }).waitFor();
  await p.reload();
  await p.getByText("Aprobada", { exact: true }).first().waitFor();
  await p
    .getByText(/en 7 días/)
    .first()
    .waitFor();
  await evidencia("revision-ot");
  await foto.scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(dir, "revision-fotos.png") });
  await titulo("Historial de versiones").scrollIntoViewIfNeeded();
  await p.screenshot({ path: join(dir, "revision-historial.png") });
  await ir("Informes");
  await p.getByRole("link", { name: "Descargar PDF", exact: true }).waitFor();
  await revisarAncho(p, "Informes");
  for (const tamano of [tablet, movil]) {
    await p.setViewportSize(tamano);
    await revisarAncho(p, "Informes · " + tamano.width);
  }
  await p.setViewportSize(escritorio);

  await ir("Plantillas");
  await boton("Desde ejemplo").click();
  await boton("Tableros eléctricos").click();
  await evidencia("biblioteca");
  await boton("Crear copia").click();
  const lienzo = p.getByLabel("Página PDF editable");
  await lienzo.locator('canvas[data-rendered^="1:"]').waitFor();
  await lienzo.focus();
  await p.keyboard.press("Enter");
  await p.getByText("Posición y tamaño", { exact: true }).waitFor();
  const herramientasPdf = p.getByRole("group", { name: "Edición de página" });
  await herramientasPdf.getByText("Insertar zona", { exact: true }).focus();
  await p.keyboard.press("Enter");
  assert.equal(await herramientasPdf.getByRole("button").count(), 10);
  await p.keyboard.press("Escape");
  assert.equal(await herramientasPdf.getByRole("button").count(), 1);
  await verificarFoco(
    herramientasPdf.getByText("Insertar zona", { exact: true }),
  );
  assert.equal(
    await p.getByLabel("Actividad que se repite").first().inputValue(),
    "inspeccion_visual",
  );
  await p.locator(".zona-props .identidad-zona", { hasText: "Logo" }).waitFor();
  await evidencia("editor-pdf");

  await ir("Plantillas");
  await boton("Desde ejemplo").click();
  await boton("Motores").click();
  await p.getByLabel("Modalidad", { exact: true }).selectOption("latex");
  await boton("Crear copia").click();
  const fuente = p.getByLabel("Fuente LaTeX", { exact: true });
  await fuente.waitFor();
  const valida = await fuente.inputValue();
  await boton("Compilar").click();
  await texto("Compilación correcta").waitFor({ timeout: 90000 });
  await p.locator('.visor-pdf canvas[data-rendered^="1:"]').waitFor();
  await fuente.fill(valida + "\n\\campo{campo_inexistente}");
  await boton("Compilar").click();
  await p.getByText(/Campo inexistente: campo_inexistente/).waitFor();
  await p
    .getByText("La compilación falló. Se muestra el último PDF válido.", {
      exact: true,
    })
    .waitFor();
  await p
    .getByRole("button", { name: /^Ir a línea y columna/ })
    .first()
    .click();
  await evidencia("editor-latex-error");

  await ir("Formularios");
  await p
    .getByRole("link", {
      name: /Abrir Tableros eléctricos · copia · formulario/,
    })
    .click();
  await p.getByRole("heading", { name: "Generales", exact: true }).waitFor();
  await evidencia("constructor");

  await ir("Vinculación");
  const opciones = p.getByLabel("Plantilla", { exact: true });
  await opciones
    .locator("option")
    .filter({ hasText: "Tableros eléctricos · copia" })
    .waitFor({ state: "attached" });
  await opciones.selectOption({
    label: "Tableros eléctricos · copia · v1 · Borrador",
  });
  await p.getByLabel("Formulario", { exact: true }).selectOption({
    label: "Tableros eléctricos · copia · formulario · v1 · Borrador",
  });
  await texto("Vinculado").first().waitFor();
  await p
    .getByLabel("Nombre de publicación")
    .fill("Tableros eléctricos · copia");
  await evidencia("vinculacion");

  await ir("Usuarios");
  await p.getByRole("cell", { name: "Camila Rojas", exact: true }).waitFor();
  await evidencia("usuarios");

  await ir("Organización");
  await p.getByLabel("Nombre de empresa").waitFor();
  await evidencia("organizacion");
  assert.deepEqual(errores, []);
  console.log(
    "Diseño 2: tres tamaños, teclado, reasignación, filtro, visor y aprobación.",
  );
} finally {
  await browser?.close();
  await servidor?.close();
  await app?.close();
  if (!app) await repo.cerrar();
}
