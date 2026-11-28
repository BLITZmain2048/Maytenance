import { chromium } from "../app/node_modules/playwright-core/index.mjs";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import assert from "node:assert/strict";
const appDir = fileURLToPath(new URL("../app/", import.meta.url));
const repo = resolve(appDir, "..");
const temporales = join(repo, "_temporales");
await mkdir(temporales, { recursive: true });
const data = await mkdtemp(join(temporales, "v02-e2e-"));
process.env.TEMP = data;
process.env.TMP = data;
const capturas = join(repo, "_temporales/capturas/v02/portada");
const evidencias = join(repo, "_temporales/evidencias/v02");
await mkdir(capturas, { recursive: true });
await mkdir(evidencias, { recursive: true });
const puerto = await new Promise((resolve, reject) => {
  const s = createServer();
  s.on("error", reject);
  s.listen(0, "127.0.0.1", () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const base = "http://127.0.0.1:" + puerto;
const env = {
  ...process.env,
  DATA_DIR: data,
  PORT: String(puerto),
  HOST: "127.0.0.1",
};
async function comando(args) {
  const hijo = spawn(process.execPath, args, {
    cwd: appDir,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  hijo.stdout.on("data", (b) => (salida += b));
  hijo.stderr.on("data", (b) => (salida += b));
  const codigo = await new Promise((r) => hijo.once("exit", r));
  assert.equal(codigo, 0, salida);
}
await comando(["scripts/sembrar-demo.ts", "--con-ejemplo"]);
const cuentas = Object.fromEntries(
  (await readFile(join(data, "credenciales-demo.txt"), "utf8"))
    .trim()
    .split("\n")
    .map((l) => l.trim().split(": ")),
);
const servidor = spawn(process.execPath, ["src/server/index.ts"], {
  cwd: appDir,
  env,
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let salidaServidor = "";
servidor.stdout.on("data", (b) => (salidaServidor += b));
servidor.stderr.on("data", (b) => (salidaServidor += b));
let navegador;
let exito = false;
const errores = [];
const resultados = [];
function paso(n, texto) {
  const linea = "Paso " + n + ": " + texto;
  resultados.push(linea);
  console.log(linea);
}
async function esperarServidor() {
  for (let i = 0; i < 150; i++) {
    if (servidor.exitCode !== null) throw new Error(salidaServidor);
    try {
      const r = await fetch(base + "/api/auth/yo");
      if (r.status === 401) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("El servidor no inició: " + salidaServidor);
}
async function captura(p, nombre) {
  await p.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  if (nombre === "02-actividad-fotos") {
    await p.screenshot({
      path: join(capturas, nombre + "-completa.png"),
      fullPage: true,
    });
    await p
      .getByRole("heading", { name: "Inspección visual", exact: true })
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
  }
  await p.screenshot({
    path: join(capturas, nombre + ".png"),
    fullPage: nombre !== "02-actividad-fotos",
  });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    "Desborde horizontal: " + nombre,
  );
}
async function login(p, usuario) {
  await p.goto(base + "/acceso");
  await p.getByLabel("Nombre de usuario").fill(usuario);
  await p.getByLabel("Contraseña", { exact: true }).fill(cuentas[usuario]);
  await p.getByRole("button", { name: "Ingresar", exact: true }).click();
}
async function json(p, ruta) {
  const r = await p.request.get(base + "/api" + ruta);
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
async function post(p, ruta, body) {
  const r = await p.request.post(base + "/api" + ruta, {
    data: body,
    headers: { Origin: base },
  });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}

try {
  await esperarServidor();
  navegador = await chromium.launch({
    executablePath:
      process.env.EDGE_PATH ||
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    headless: true,
    args: ["--no-first-run", "--disable-background-networking"],
    env: { ...process.env },
  });
  const ci = await navegador.newContext({
      viewport: { width: 1440, height: 1000 },
    }),
    ct = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  const ing = await ci.newPage(),
    tec = await ct.newPage();
  ing.on("pageerror", (e) => errores.push(e.message));
  tec.on("pageerror", (e) => errores.push(e.message));
  await login(ing, "cingeniera");
  await ing.waitForURL("**/ing/**");
  await ing.getByRole("link", { name: "Organización", exact: true }).click();
  await ing.getByLabel("Nombre de empresa").fill("Maytenance · Mantenimiento");
  await ing
    .getByLabel("Dirección (opcional)")
    .fill("Taller central · Santiago");
  await ing
    .getByRole("button", { name: "Guardar organización", exact: true })
    .click();
  await ing.getByText("Organización guardada", { exact: true }).waitFor();
  await ing
    .getByLabel("Logo PNG/JPG")
    .setInputFiles(join(appDir, "tests/fixtures/placa-caracteristicas.jpg"));
  await ing
    .getByText("Logo guardado permanentemente", { exact: true })
    .waitFor();
  await captura(ing, "organizacion");
  const { PDFDocument, rgb } =
    await import("../app/node_modules/pdf-lib/cjs/index.js");
  const baseDoc = await PDFDocument.create();
  const { default: fontkit } =
    await import("../app/node_modules/@pdf-lib/fontkit/dist/fontkit.es.js");
  baseDoc.registerFontkit(fontkit);
  const font = await baseDoc.embedFont(
    await readFile(join(appDir, "assets/fonts/DejaVuSans.ttf")),
    { subset: true },
  );
  for (const titulo of [
    "Informe de mantenimiento",
    "Inspección visual",
    "Prueba funcional",
    "Tableros",
  ]) {
    const pg = baseDoc.addPage([595.28, 841.89]);
    pg.drawText(titulo, { x: 45, y: 800, size: 22, font });
    pg.drawLine({
      start: { x: 45, y: 785 },
      end: { x: 550, y: 785 },
      color: rgb(0.65, 0.36, 0.19),
    });
  }
  const p = await post(ing, "/ing/plantillas", {
    nombre: "Portada multiactividad",
    modalidad: "pdf",
  });
  const upload = await ing.request.put(
    base + "/api/ing/plantillas/" + p.id + "/pdf",
    {
      headers: { Origin: base, "Content-Type": "application/pdf" },
      data: Buffer.from(await baseDoc.save()),
    },
  );
  assert.equal(upload.status(), 200, await upload.text());
  const pv = await upload.json();
  const campo = (id, tipo) => ({
    id,
    etiqueta: id === "medicion" ? "Medición" : "Evidencias",
    tipo,
    obligatorio: true,
    uso: "informe",
    ...(tipo === "foto" ? { fotos: { min: 1 } } : { unidad: "°C" }),
  });
  const esquema = {
    formato: 2,
    generales: [],
    cierre: [],
    actividades: [
      ["inspeccion", "Inspección visual", "fija"],
      ["prueba", "Prueba funcional", "fija"],
      ["tableros", "Tableros", "repetible"],
    ].map(([id, titulo, tipo]) => ({
      id,
      titulo,
      tipo,
      permiteNoAplica: true,
      ...(tipo === "repetible"
        ? { repeticion: { min: 0, rotulo: "Tablero {n}" } }
        : {}),
      campos: [campo("medicion", "numero"), campo("fotos", "foto")],
    })),
  };
  const f = await post(ing, "/ing/formularios", {
    nombre: "Portada multiactividad",
    esquema,
  });
  let zonas = [];
  let seq = 0;
  const zona = (pagina, tipo, campoId, x, y, ancho, alto) => ({
    id: "zona_" + ++seq,
    pagina,
    tipo,
    campoId,
    x,
    y,
    ancho,
    alto,
    texto: { tamano: 12, tamanoMin: 10, alineacion: "izquierda" },
    imagen: { ajuste: "encajar" },
    desborde: "anexo",
  });
  zonas.push(
    zona(1, "logo", "", 430, 65, 110, 70),
    zona(1, "texto", "sistema:empresa_nombre", 45, 75, 350, 30),
  );
  ["cliente", "planta", "equipos", "ot_codigo", "informe_version"].forEach(
    (id, j) =>
      zonas.push(zona(1, "texto", "sistema:" + id, 45, 130 + j * 25, 480, 24)),
  );
  for (const z of zonas.filter(
    (z) => z.tipo === "texto" && z.campoId !== "sistema:empresa_nombre",
  ))
    z.texto.prefijo =
      {
        "sistema:cliente": "Cliente: ",
        "sistema:planta": "Planta: ",
        "sistema:equipos": "Equipos: ",
        "sistema:ot_codigo": "OT: ",
        "sistema:informe_version": "Versión: ",
      }[z.campoId] ?? "";
  zonas.push(
    zona(1, "indice_actividades", "", 45, 280, 500, 170),
    zona(1, "tabla_revisiones", "", 45, 480, 500, 260),
  );
  esquema.actividades.forEach((a, j) =>
    zonas.push(
      zona(j + 2, "titulo_actividad", "", 45, 70, 500, 30),
      zona(j + 2, "estado_actividad", "", 45, 110, 500, 30),
      zona(j + 2, "texto", a.id + ".medicion", 45, 150, 500, 30),
      zona(j + 2, "grilla_fotos", a.id + ".fotos", 45, 210, 500, 540),
    ),
  );
  const config = {
    formato: 2,
    paginas: pv.config.paginas,
    secciones: [
      { pagina: 1, tipo: "portada" },
      ...esquema.actividades.map((a, j) => ({
        pagina: j + 2,
        tipo: "actividad",
        actividadId: a.id,
      })),
    ],
    zonas,
  };
  let r = await ing.request.put(base + "/api/ing/plantillas/" + p.id, {
    headers: { Origin: base },
    data: { config },
  });
  assert.equal(r.status(), 200, await r.text());
  await ing.goto(base + "/ing/plantillas/" + p.id);
  await ing.getByText("Secciones", { exact: true }).waitFor();
  await ing
    .getByLabel("Formulario para vincular", { exact: true })
    .selectOption(f.id);
  const [preview] = await Promise.all([
    ing.waitForResponse(
      (r) => r.url().endsWith("/preview") && r.request().method() === "POST",
    ),
    ing
      .locator("#herramientas-taller")
      .getByRole("button", { name: "Vista previa", exact: true })
      .click(),
  ]);
  assert.equal(preview.status(), 200);
  assert.equal(
    (await PDFDocument.load(await preview.body())).getPageCount(),
    6,
  );
  await captura(ing, "secciones");
  const v = await post(ing, "/ing/vinculaciones", {
    plantillaId: p.id,
    formularioId: f.id,
    vinculos: zonas
      .filter((z) => z.campoId)
      .map((z) => ({
        campoId: z.campoId,
        destino: { tipo: "zona", zonaId: z.id },
      })),
  });
  const pub = await post(ing, "/ing/publicaciones", {
    nombre: "Portada multiactividad",
    vinculacionId: v.id,
  });
  const tecnico = (await json(ing, "/ing/tecnicos")).tecnicos[0];
  await ing.goto(base + "/ing/ordenes");
  await ing.getByRole("button", { name: "Nueva OT", exact: true }).click();
  for (const [nombre, valor] of Object.entries({
    codigo: "OT-PORTADA",
    titulo: "Mantenimiento con portada",
    equipo: "TG-01 a TG-03",
    ubicacion: "Sala eléctrica",
    cliente: "Cliente Industrial",
    planta: "Planta Santiago",
    equipos: "Tableros TG-01, TG-02, TG-03",
    responsable_revision: "Ingeniería de mantenimiento",
  }))
    await ing.locator('[name="' + nombre + '"]').fill(valor);
  await ing.getByLabel("Técnico", { exact: true }).selectOption(tecnico.id);
  await ing.locator('[name="publicacion_id"]').selectOption(pub.id);
  await ing
    .getByRole("button", { name: "Crear y asignar OT", exact: true })
    .click();
  await ing.waitForURL("**/ing/ordenes/*");
  const ordenId = ing.url().split("/").at(-1);
  await login(tec, "ltecnico");
  await tec.waitForURL("**/tec/**");
  await tec.goto(base + "/tec/ordenes/" + ordenId);
  await tec
    .getByRole("button", { name: "Iniciar trabajo", exact: true })
    .click();
  for (const titulo of ["Inspección visual", "Prueba funcional"]) {
    await tec.getByRole("button", { name: new RegExp(titulo) }).click();
    await tec.getByRole("button", { name: "Realizada", exact: true }).click();
    await tec
      .getByLabel("Medición · obligatorio (°C)", { exact: true })
      .fill("25");
    await tec
      .getByLabel("Evidencias · obligatorio", { exact: true })
      .setInputFiles(join(appDir, "tests/fixtures/placa-caracteristicas.jpg"));
    await tec.getByRole("img", { name: "Evidencias 1", exact: true }).waitFor();
    await tec
      .getByRole("button", { name: "Lista de actividades", exact: true })
      .click();
  }
  for (let n = 0; n < 3; n++)
    await tec
      .getByRole("button", { name: "+ Agregar tablero", exact: true })
      .click();
  await tec
    .getByRole("button", { name: /Tableros/ })
    .first()
    .click();
  for (let n = 0; n < 3; n++) {
    const tarjeta = tec.getByRole("article").nth(n);
    await tarjeta
      .getByRole("button", { name: "Realizada", exact: true })
      .click();
    await tarjeta
      .getByLabel("Medición · obligatorio (°C)", { exact: true })
      .fill(String(20 + n));
    for (let j = 1; j <= (n === 2 ? 6 : 4); j++) {
      await tarjeta
        .getByLabel("Evidencias · obligatorio", { exact: true })
        .setInputFiles(
          join(appDir, "tests/fixtures/placa-caracteristicas.jpg"),
        );
      await tarjeta
        .getByRole("img", { name: "Evidencias " + j, exact: true })
        .waitFor();
    }
  }
  await tec
    .getByText("Con conexión · Pendientes de envío: 0", { exact: true })
    .waitFor({ timeout: 60000 });
  await captura(tec, "tres-instancias");
  await tec
    .getByRole("button", { name: "Revisar y entregar", exact: true })
    .click();
  await tec.getByText("✓ Todo completo", { exact: true }).waitFor();
  await tec
    .getByRole("button", { name: "Confirmar entrega", exact: true })
    .click();
  await tec
    .getByText("Con conexión · Pendientes de envío: 0", { exact: true })
    .waitFor({ timeout: 60000 });
  await ing.reload();
  await ing.getByRole("button", { name: "Generar PDF", exact: true }).click();
  await ing
    .getByText("PDF generado y guardado", { exact: true })
    .waitFor({ timeout: 60000 });
  let d = await json(ing, "/ing/ordenes/" + ordenId);
  const primero = d.informes[0];
  const pdf1 = await (
    await ing.request.get(base + "/api/archivos/" + primero.archivo_id)
  ).body();
  const [aprobacion] = await Promise.all([
    ing.waitForResponse(
      (r) => r.url().endsWith("/aprobar") && r.request().method() === "POST",
    ),
    ing.getByRole("button", { name: "Aprobar informe", exact: true }).click(),
  ]);
  assert.equal(aprobacion.status(), 200);
  await aprobacion.finished();
  await ing
    .getByRole("button", { name: "Aprobar informe", exact: true })
    .waitFor({ state: "detached" });
  const [generacion] = await Promise.all([
    ing.waitForResponse(
      (r) => r.url().endsWith("/informes") && r.request().method() === "POST",
    ),
    ing.getByRole("button", { name: "Generar PDF", exact: true }).click(),
  ]);
  assert.equal(generacion.status(), 200);
  await generacion.finished();
  await ing.waitForFunction(
    () => document.querySelectorAll(".preview-pdf").length === 1,
  );
  d = await json(ing, "/ing/ordenes/" + ordenId);
  assert.equal(d.informes[0].version, 2);
  assert.ok(d.informes[1].aprobado_en);
  assert.deepEqual(
    await (
      await ing.request.get(base + "/api/archivos/" + primero.archivo_id)
    ).body(),
    pdf1,
  );
  const bytes = await (
    await ing.request.get(base + "/api/archivos/" + d.informes[0].archivo_id)
  ).body();
  await writeFile(join(evidencias, "informe_pdf_multiactividad.pdf"), bytes);
  await captura(ing, "revision-aprobada-v2");
  const zip = await (
    await ing.request.get(
      base + "/api/ing/ordenes/" + ordenId + "/respaldo.zip",
    )
  ).body();
  await writeFile(join(evidencias, "portada-respaldo.zip"), zip);
  const { regenerar } = await import("../app/tools/regenerar.ts");
  const regenerado = await regenerar(zip);
  await writeFile(
    join(evidencias, "informe_pdf_multiactividad_regenerado.pdf"),
    regenerado,
  );
  const cv = await navegador.newContext({ serviceWorkers: "block" }),
    visor = await cv.newPage();
  await visor.route("**/pdfjs-local/**", async (route) => {
    const nombre = new URL(route.request().url()).pathname.split("/").at(-1);
    if (nombre === "index.html")
      return route.fulfill({
        contentType: "text/html",
        body: '<html><body style="margin:0;background:white"><canvas></canvas></body></html>',
      });
    if (nombre === "informe.pdf")
      return route.fulfill({ contentType: "application/pdf", body: bytes });
    if (["pdf.mjs", "pdf.worker.mjs"].includes(nombre))
      return route.fulfill({
        contentType: "text/javascript",
        body: await readFile(
          join(appDir, "node_modules/pdfjs-dist/build", nombre),
        ),
      });
    return route.abort();
  });
  await visor.goto(base + "/pdfjs-local/index.html");
  const paginas = await visor.evaluate(async () => {
    const { getDocument, GlobalWorkerOptions } =
      await import("/pdfjs-local/pdf.mjs");
    GlobalWorkerOptions.workerSrc = "/pdfjs-local/pdf.worker.mjs";
    window.docPortada = await getDocument({ url: "/pdfjs-local/informe.pdf" })
      .promise;
    return window.docPortada.numPages;
  });
  assert.equal(paginas, 7);
  const textos = [];
  for (let n = 1; n <= paginas; n++) {
    textos.push(
      await visor.evaluate(async (n) => {
        const p = await window.docPortada.getPage(n),
          canvas = document.querySelector("canvas"),
          viewport = p.getViewport({ scale: 1.3 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await p.render({ canvas, viewport }).promise;
        return (await p.getTextContent()).items
          .map((i) => i.str ?? "")
          .join(" ");
      }, n),
    );
    await visor.locator("canvas").screenshot({
      path: join(evidencias, "informe_pdf_multiactividad-" + n + ".png"),
    });
  }
  for (const texto of textos)
    assert.doesNotMatch(texto, /\b(?:Inspeccion|Revision|Aprobo)\b/u);
  assert.match(textos[0], /Realizada/);
  for (const texto of textos.slice(1, 6)) assert.match(texto, /Realizada/);
  assert.match(textos[0], /Cliente Industrial/);
  assert.match(textos[0], /Planta Santiago/);
  assert.match(textos[5], /Fotos 5–6 en Anexo/);
  assert.match(textos[6], /Anexo 1/);
  assert.deepEqual(errores, []);
  await writeFile(
    join(evidencias, "portada-resultado.json"),
    JSON.stringify(
      {
        paginas,
        textos,
        versiones: d.informes.map((i) => ({
          version: i.version,
          aprobo: i.aprobo,
          aprobado_en: i.aprobado_en,
        })),
        errores,
      },
      null,
      2,
    ),
  );
  console.log(
    "E2E portada: organización, logo, OT, 2 fijas + 3 repeticiones, 16 fotos, 7 páginas, aprobación congelada, v2 y ZIP regenerado.",
  );
} finally {
  try {
    await navegador?.close();
  } finally {
    if (servidor.exitCode === null && !servidor.signalCode) {
      const detenido = new Promise((resolve) => servidor.once("exit", resolve));
      servidor.kill("SIGTERM");
      await detenido;
    }
  }
}
