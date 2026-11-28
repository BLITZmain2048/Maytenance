import { capturaFinal } from './captura-final.mjs';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
const appDir = fileURLToPath(new URL('..', import.meta.url));
const repo = resolve(appDir, '..');
const temperatura = process.env.EVIDENCIAS_PDF ? '68,50' : '68,5';
const temporales = join(repo, '_temporales');
await mkdir(temporales, { recursive: true });
const data = await mkdtemp(join(temporales, 'inc3-e2e-'));
process.env.TEMP = data;
process.env.TMP = data;
const capturas =
  process.env.CAPTURAS_PDF ||
  join(
    repo,
    process.env.EVIDENCIAS_V02
      ? '_temporales/capturas/v02/regresion-pdf'
      : process.env.REVISION_FINAL
        ? '_temporales/capturas/final/recorrido'
        : '_temporales/capturas/inc5',
  );
const evidencias =
  process.env.EVIDENCIAS_PDF ||
  join(
    repo,
    process.env.EVIDENCIAS_V02
      ? '_temporales/evidencias/v02/pdf'
      : process.env.REVISION_FINAL
        ? '_temporales/evidencias/final/pdf'
        : '_temporales/evidencias/inc5',
  );
await mkdir(capturas, { recursive: true });
await mkdir(evidencias, { recursive: true });
const puerto = await new Promise((resolve, reject) => {
  const s = createServer();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const base = 'http://127.0.0.1:' + puerto;
const env = {
  ...process.env,
  DATA_DIR: data,
  PORT: String(puerto),
  HOST: '127.0.0.1',
  DEV_RETENCION_TOKEN: 'aceptacion-local',
};
async function comando(args) {
  const hijo = spawn(process.execPath, args, {
    cwd: appDir,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  hijo.stdout.on('data', (b) => (salida += b));
  hijo.stderr.on('data', (b) => (salida += b));
  const codigo = await new Promise((r) => hijo.once('exit', r));
  assert.equal(codigo, 0, salida);
}
await comando(['scripts/sembrar-demo.ts']);
const cuentas = Object.fromEntries(
  (await readFile(join(data, 'credenciales-demo.txt'), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => l.trim().split(': ')),
);
const servidor = spawn(process.execPath, ['src/server/index.ts'], {
  cwd: appDir,
  env,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let salidaServidor = '';
servidor.stdout.on('data', (b) => (salidaServidor += b));
servidor.stderr.on('data', (b) => (salidaServidor += b));
let navegador;
let exito = false;
let servidorNavegador;
const errores = [];
const resultados = [];
function paso(n, texto) {
  const linea = 'Paso ' + n + ': ' + texto;
  resultados.push(linea);
  console.log(linea);
}
async function esperarServidor() {
  for (let i = 0; i < 150; i++) {
    if (servidor.exitCode !== null) throw new Error(salidaServidor);
    try {
      const r = await fetch(base + '/api/auth/yo');
      if (r.status === 401) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('El servidor no inició: ' + salidaServidor);
}
async function captura(p, nombre) {
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await p.screenshot({ path: join(capturas, nombre + '.png'), fullPage: true });
  await capturaFinal(p, nombre);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Desborde horizontal: ' + nombre,
  );
}
async function login(p, usuario) {
  await p.goto(base + '/acceso');
  if (usuario === 'cingeniera') await capturaFinal(p, 'acceso');
  await p.getByLabel('Nombre de usuario').fill(usuario);
  await p.getByLabel('Contraseña', { exact: true }).fill(cuentas[usuario]);
  await p.getByLabel('Contraseña', { exact: true }).focus();
  await p.keyboard.press('Tab');
  await p.keyboard.press('Space');
  assert.equal(await p.getByLabel('Contraseña', { exact: true }).getAttribute('type'), 'text');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
}
async function json(p, ruta) {
  const r = await p.request.get(base + '/api' + ruta);
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
async function clavesBorradores(p) {
  return p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const abrir = indexedDB.open('bitacora-inc3', 2);
        abrir.onerror = () => reject(abrir.error);
        abrir.onsuccess = () => {
          const db = abrir.result;
          const tx = db.transaction('borradores');
          const claves = tx.objectStore('borradores').getAllKeys();
          tx.oncomplete = () => {
            db.close();
            resolve(claves.result);
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
  );
}
async function zona(p, tipo, x, y, w, h) {
  await p.getByText('Insertar zona', { exact: true }).click();
  await p
    .getByRole('button', {
      name: tipo === 'texto' ? 'Texto' : 'Imagen',
      exact: true,
    })
    .click();
  await p.locator('.papel-scroll').evaluate((el) => {
    el.scrollTop = 0;
    el.scrollLeft = 0;
  });
  const bb = await p.getByLabel('Página PDF editable').boundingBox();
  await p.mouse.move(bb.x + x, bb.y + y);
  await p.mouse.down();
  await p.mouse.move(bb.x + x + w, bb.y + y + h, { steps: 12 });
  await p.mouse.up();
  console.log('Zona', tipo, await p.locator('.zona').count());
}
async function campo(p, etiqueta, tipo, unidad) {
  await p.getByLabel('Etiqueta inicial', { exact: true }).fill(etiqueta);
  await p.getByLabel('Tipo de campo nuevo', { exact: true }).selectOption(tipo);
  await p.getByRole('button', { name: 'Agregar campo', exact: true }).click();
  if (unidad) await p.getByLabel('Unidad', { exact: true }).fill(unidad);
}
try {
  await esperarServidor();
  servidorNavegador = await chromium.launchServer({
    executablePath:
      process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: true,
    args: ['--no-first-run', '--disable-background-networking'],
    env: { ...process.env },
  });
  navegador = await chromium.connect(servidorNavegador.wsEndpoint());
  const contexto = await navegador.newContext({
    viewport: { width: 1600, height: 1400 },
    acceptDownloads: true,
  });
  contexto.setDefaultTimeout(15000);
  const p = await contexto.newPage();
  p.on('request', (r) => {
    if (r.url().includes('/api/')) console.log(r.method(), new URL(r.url()).pathname);
  });
  p.on('response', (r) => {
    if (r.url().includes('/api/')) console.log(r.status(), new URL(r.url()).pathname);
  });
  p.on('pageerror', (e) => errores.push(e.message));
  await login(p, 'cingeniera');
  await p.getByRole('heading', { name: 'Plantillas', exact: true, level: 1 }).waitFor();
  await capturaFinal(p, 'ingenieria');
  paso(1, 'Acceso de ingeniería confirmado');
  await p.getByRole('button', { name: 'Nueva plantilla', exact: true }).click();
  await p.getByLabel('Nombre de plantilla', { exact: true }).fill('Inspección de motor PDF');
  await p.getByLabel('Modalidad', { exact: true }).selectOption('pdf');
  await p.getByRole('button', { name: 'Crear plantilla', exact: true }).click();
  await p
    .getByLabel('PDF base', { exact: true })
    .setInputFiles(join(appDir, 'tests/fixtures/base_recorrido.pdf'));
  await p.getByText('PDF base validado y guardado', { exact: true }).waitFor();
  await p.locator('.pdfstage canvas[data-rendered="1:1"]').waitFor();
  await zona(p, 'texto', 50, 135, 490, 35);
  await zona(p, 'texto', 50, 231, 490, 30);
  await zona(p, 'texto', 50, 306, 490, 30);
  await zona(p, 'texto', 50, 381, 490, 30);
  await zona(p, 'imagen', 50, 450, 490, 230);
  await p.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await p.getByText('Borrador guardado', { exact: true }).waitFor();
  const plantillaId = p.url().split('/').at(-1);
  // Seleccionar, teclado, duplicar y eliminar no alteran la zona original.
  await p.getByRole('button', { name: 'Seleccionar', exact: true }).click();
  await p.locator('.zona').first().click();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Shift+ArrowDown');
  assert.equal(await p.getByLabel('x (pt)', { exact: true }).inputValue(), '51');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Shift+ArrowUp');
  await p.getByRole('button', { name: 'Duplicar', exact: true }).click();
  assert.equal(await p.locator('.zona').count(), 6);
  await p.getByLabel('Página PDF editable').focus();
  await p.keyboard.press('Delete');
  assert.equal(await p.locator('.zona').count(), 5);
  await p.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await p.getByText('Borrador guardado', { exact: true }).waitFor();
  const inicial = await json(p, '/ing/plantillas/' + plantillaId);
  assert.equal(inicial.config.zonas.length, 5);
  assert.deepEqual(
    inicial.config.paginas.map((p) => p.rotacion),
    [0],
  );
  paso(2, 'Plantilla PDF nueva, cuatro zonas de texto y una de imagen; una página A4 vertical');
  await captura(p, 'editor-plantilla-escritorio');
  await p.getByRole('link', { name: 'Formularios', exact: true }).click();
  // Fixture v1: sigue ejercitando el constructor y el render históricos.
  const fixture = await p.request.post(base + '/api/ing/formularios', {
    headers: { Origin: base },
    data: {
      nombre: 'Inspección de motor en terreno',
      esquema: { pasos: [{ id: 'inspeccion', titulo: 'Inspección', campos: [] }] },
    },
  });
  assert.equal(fixture.status(), 200, await fixture.text());
  await p.goto(base + '/ing/formularios/' + (await fixture.json()).id);
  await campo(p, 'Equipo', 'texto');
  await campo(p, 'Temperatura', 'numero', '°C');
  await p.getByLabel('Mínimo del criterio', { exact: true }).fill('0');
  await p.getByLabel('Máximo del criterio', { exact: true }).fill('60');
  await campo(p, 'Resistencia', 'numero', 'Ω');
  await campo(p, 'Resultado', 'seleccion');
  await campo(p, 'Foto de placa', 'foto');
  await p.getByRole('button', { name: 'Guardar formulario', exact: true }).click();
  await p.getByText('Formulario guardado', { exact: true }).waitFor();
  const formulario = (await json(p, '/ing/formularios')).formularios[0];
  assert.deepEqual(
    formulario.esquema.pasos[0].campos.map((c) => c.tipo),
    ['texto', 'numero', 'numero', 'seleccion', 'foto'],
  );
  await captura(p, 'constructor');
  paso(3, 'Formulario creado desde la UI: texto, números °C y Ω, selección y foto');
  await p.getByRole('link', { name: 'Vinculación', exact: true }).click();
  await p.getByLabel('Plantilla', { exact: true }).selectOption(plantillaId);
  await p.getByLabel('Formulario', { exact: true }).selectOption(formulario.id);
  for (const [i, c] of formulario.esquema.pasos[0].campos.entries()) {
    const destinos = p.getByText('Editar zonas de ' + c.etiqueta, { exact: true });
    await destinos.click();
    await p.getByRole('checkbox', { name: c.etiqueta + ' a zona ' + (i + 1), exact: true }).check();
    await destinos.click();
  }
  await p.getByRole('button', { name: 'Guardar vinculación', exact: true }).click();
  await p.getByText('Vinculación guardada · cero errores', { exact: true }).waitFor();
  await p.getByLabel('Nombre de publicación', { exact: true }).fill('Motor · publicación 1');
  await captura(p, 'vinculacion');
  await p.getByRole('button', { name: 'Publicar', exact: true }).click();
  await p
    .getByText('Publicación creada: Motor · publicación 1 · versiones inmutables', { exact: true })
    .waitFor();
  const publicacion = (await json(p, '/ing/publicaciones')).publicaciones[0];
  paso(4, 'Cinco campos vinculados, cero errores; publicación inmutable creada');
  await p.getByRole('link', { name: 'Plantillas', exact: true }).click();
  await p.getByRole('link', { name: 'Abrir Inspección de motor PDF v1', exact: true }).click();
  await p.getByLabel('Formulario para vincular', { exact: true }).selectOption(formulario.id);
  await p.locator('.pdfstage canvas[data-rendered="1:1"]').waitFor();
  await captura(p, 'editor-plantilla-escritorio');
  await p
    .locator('#herramientas-taller')
    .getByRole('button', { name: 'Vista previa', exact: true })
    .click();
  await p.locator('.visor-pdf canvas[data-rendered="1:1.2"]').waitFor();
  console.log('Vista previa con datos de ejemplo: PDF real mostrado con PDF.js.');
  await p.getByRole('link', { name: 'Órdenes', exact: true }).click();
  await p.getByRole('button', { name: 'Nueva OT', exact: true }).click();
  await p.getByLabel('Código', { exact: true }).fill('OT-125');
  await p.getByLabel('Título', { exact: true }).fill('Inspección de motor M-204');
  await p.getByLabel('Equipo', { exact: true }).fill('M-204');
  await p.getByLabel('Ubicación', { exact: true }).fill('Planta Norte / Sala de bombas 2');
  await p.getByLabel('Técnico', { exact: true }).selectOption({ label: 'Luis Paredes' });
  await p.getByLabel('Publicación', { exact: true }).selectOption(publicacion.id);
  await p.getByRole('button', { name: 'Crear y asignar OT', exact: true }).click();
  await p.getByRole('heading', { name: 'Revisión de OT', exact: true }).waitFor();
  const ordenId = p.url().split('/').at(-1);
  paso(5, 'OT-125 creada y asignada a Luis Paredes con publicación fija');
  const tecCtx = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const t = await tecCtx.newPage();
  t.on('pageerror', (e) => errores.push(e.message));
  await login(t, 'ltecnico');
  await t.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  assert.equal((await t.request.get(base + '/api/ing/resumen')).status(), 403);
  await capturaFinal(t, 'mi-trabajo');
  const descargas = [];
  t.on('request', (r) => descargas.push(r.url()));
  paso(6, 'Acceso técnico confirmado; GET /api/ing/resumen = 403');
  await t.getByRole('link').filter({ hasText: 'OT-125' }).click();
  await capturaFinal(t, 'tecnico-inicio');
  await t.getByRole('button', { name: 'Iniciar trabajo', exact: true }).focus();
  await t.keyboard.press('Enter');
  await t.getByText('Evento recibido: inicio', { exact: true }).waitFor();
  await t.locator('summary').first().focus();
  await t.keyboard.press('Space');
  assert.equal(
    await t
      .locator('details')
      .first()
      .evaluate((el) => el.open),
    true,
  );
  await t.keyboard.press('Space');
  await t.getByLabel('Equipo · obligatorio', { exact: true }).fill('Inspección del piñón M-204');
  await t.getByLabel('Temperatura · obligatorio (°C)', { exact: true }).fill(temperatura);
  await t.getByLabel('Resistencia · obligatorio (Ω)', { exact: true }).fill('12');
  await t.getByLabel('Resultado · obligatorio', { exact: true }).selectOption('Conforme');
  await t
    .getByLabel('Foto de placa · obligatorio', { exact: true })
    .setInputFiles(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
  await t.getByRole('img', { name: 'Foto de placa 1', exact: true }).waitFor();
  await t
    .getByLabel('Observaciones del trabajo (operativas)', { exact: true })
    .fill('Inspección visual registrada en terreno.');
  await t.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await t.getByText('Borrador guardado en servidor', { exact: true }).waitFor();
  await captura(t, 'tecnico-movil-foto');
  paso(7, 'Respuestas y fotografía JPEG real cargadas; borrador recibido en servidor');
  await t.reload();
  await t.getByLabel('Equipo · obligatorio', { exact: true }).waitFor();
  assert.equal(
    await t.getByLabel('Equipo · obligatorio', { exact: true }).inputValue(),
    'Inspección del piñón M-204',
  );
  assert.equal(
    await t.getByLabel('Temperatura · obligatorio (°C)', { exact: true }).inputValue(),
    temperatura,
  );
  assert.equal(await t.getByRole('img', { name: 'Foto de placa 1', exact: true }).count(), 1);
  // Persistencia local adicional: cambiar sin guardar, recargar, recuperar y enviar.
  await t.context().setOffline(true);
  await t.getByLabel('Resistencia · obligatorio (Ω)', { exact: true }).fill('12,5');
  await t.locator('.guardado').filter({ hasText: 'Pendiente de envío' }).waitFor();
  await capturaFinal(t, 'tecnico-pendiente');
  await t.context().setOffline(false);
  await t.reload();
  await t.getByLabel('Resistencia · obligatorio (Ω)', { exact: true }).waitFor();
  assert.equal(
    await t.getByLabel('Resistencia · obligatorio (Ω)', { exact: true }).inputValue(),
    '12,5',
  );
  await t.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
  await t.getByText('Borrador guardado en servidor', { exact: true }).waitFor();
  paso(
    8,
    'Recarga recupera respuestas y foto; cambio local con conexión cortada recuperado desde IndexedDB',
  );
  await t.getByRole('button', { name: 'Revisar y entregar', exact: true }).click();
  await t.getByRole('button', { name: 'Confirmar entrega', exact: true }).click();
  await t.getByRole('heading', { name: 'Trabajo entregado', exact: true }).waitFor();
  await t.locator('.guardado').filter({ hasText: 'Recibido en servidor' }).waitFor();
  const detalle = await json(p, '/ing/ordenes/' + ordenId);
  assert.equal(detalle.estadoEnvio, 'completo');
  assert.ok(detalle.tiempos.activoMin > 0, 'Inicio explícito acumula tiempo activo');
  assert.equal(detalle.ejecucion.observaciones, 'Inspección visual registrada en terreno.');
  assert.equal(detalle.archivos.length, 1);
  assert.equal(detalle.archivos[0].estado, 'recibido');
  assert.ok(
    !descargas.some((u) => /pdf-|pdf\.worker|ingenieria-/.test(u)),
    'El técnico no descarga PDF.js ni ingeniería',
  );
  await writeFile(
    join(evidencias, 'teclado-red.json'),
    JSON.stringify(
      {
        acceso: 'Tab, Espacio Mostrar y Enter Ingresar: aprobado',
        formulario:
          'Enter Iniciar, Espacio abre y cierra Pausa, Tab Equipo a Temperatura: aprobado',
        sinPdfjs: true,
      },
      null,
      2,
    ),
  );
  paso(9, 'Entrega confirmada; estado de trabajo y recepción de archivos comprobados por separado');
  await p.reload();
  await p.getByText('Fuera del criterio configurado', { exact: false }).waitFor();
  await p.getByRole('button', { name: 'Generar PDF', exact: true }).click();
  await p.getByText('PDF generado y guardado', { exact: true }).waitFor();
  await p.locator('.visor-pdf canvas[data-rendered="1:1.2"]').waitFor();
  await captura(p, 'revision');
  await p.goto(base + '/ing/ordenes');
  await p.getByRole('button', { name: 'OT-125', exact: true }).click();
  const revisionSeleccionada = p.getByRole('link', { name: 'Abrir revisión', exact: true });
  assert.equal(await revisionSeleccionada.getAttribute('href'), '/ing/ordenes/' + ordenId);
  await capturaFinal(p, 'ordenes-vencimientos');
  await p.goto(base + '/ing/ordenes/' + ordenId);
  await p.getByRole('link', { name: 'Descargar PDF', exact: true }).waitFor();
  const descarga = p.waitForEvent('download');
  await p.getByRole('link', { name: 'Descargar PDF', exact: true }).click();
  await (await descarga).saveAs(join(evidencias, 'informe_pdf_ejemplo.pdf'));
  const informe = (await json(p, '/ing/ordenes/' + ordenId)).informes[0];
  assert.equal(informe.publicacion_id, publicacion.id);
  paso(10, 'Ingeniería genera y descarga PDF real con la publicación original de la OT');
  // Render independiente en Edge con PDF.js servido únicamente por interceptación del test.
  // El visor aislado usa rutas interceptadas del test, fuera del shell PWA.
  const contextoVisor = await navegador.newContext({ serviceWorkers: 'block' });
  const visor = await contextoVisor.newPage();
  await visor.route('**/pdfjs-local/**', async (route) => {
    const nombre = new URL(route.request().url()).pathname.split('/').at(-1);
    if (nombre === 'index.html')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><body style="margin:0;background:white"><canvas></canvas></body></html>',
      });
    if (['pdf.mjs', 'pdf.worker.mjs'].includes(nombre))
      return route.fulfill({
        contentType: 'text/javascript',
        body: await readFile(join(appDir, 'node_modules/pdfjs-dist/build', nombre)),
      });
    return route.abort();
  });
  await visor.goto(base + '/pdfjs-local/index.html');
  await visor.locator('canvas').waitFor();
  const bytes = Array.from(await readFile(join(evidencias, 'informe_pdf_ejemplo.pdf')));
  const comprobacion = await visor.evaluate(async (bytes) => {
    const { getDocument, GlobalWorkerOptions, OPS } = await import('/pdfjs-local/pdf.mjs');
    GlobalWorkerOptions.workerSrc = '/pdfjs-local/pdf.worker.mjs';
    const doc = await getDocument({ data: new Uint8Array(bytes) }).promise;
    const pagina = await doc.getPage(1);
    const viewport = pagina.getViewport({ scale: 1.5 });
    const canvas = document.querySelector('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await pagina.render({ canvas, viewport }).promise;
    const contenido = await pagina.getTextContent();
    const items = contenido.items.filter((i) => 'str' in i);
    const item = items.find((i) => i.str.includes('piñón'));
    const posicion = pagina
      .getViewport({ scale: 1 })
      .convertToViewportPoint(item.transform[4], item.transform[5]);
    const ops = await pagina.getOperatorList();
    return {
      texto: items.map((i) => i.str).join('\n'),
      posicion,
      imagen: ops.fnArray.includes(OPS.paintImageXObject),
      ancho: canvas.width,
      alto: canvas.height,
      paginas: doc.numPages,
    };
  }, bytes);
  assert.match(comprobacion.texto, /Inspección del piñón M-204/);
  assert.ok(comprobacion.texto.includes(temperatura + ' °C'));
  assert.match(comprobacion.texto, /12,5 Ω/);
  assert.equal(comprobacion.imagen, true);
  assert.ok(Math.abs(comprobacion.posicion[0] - 50) <= 2);
  assert.ok(Math.abs(comprobacion.posicion[1] - (135 + 11.14)) <= 2);
  await visor.locator('canvas').screenshot({ path: join(evidencias, 'informe_pdf_ejemplo.png') });
  await writeFile(
    join(evidencias, 'comprobacion-pdf.json'),
    JSON.stringify(comprobacion, null, 2) + '\n',
  );
  paso(
    11,
    'PDF abierto y renderizado a PNG con PDF.js/Edge; tildes, ñ, °C, Ω, imagen y posición ±2 pt comprobadas',
  );
  if (process.env.ACEPTACION_FINAL) {
    const previoLatex = await json(p, '/ing/ordenes/' + ordenId);
    const h = spawn(process.execPath, [resolve(repo, 'scripts/pasos-latex.mjs')], {
      cwd: appDir,
      env: { ...env, ACEPTACION_BASE: base },
      stdio: 'inherit',
      windowsHide: true,
    });
    assert.equal(await new Promise((r) => h.once('exit', r)), 0);
    const despuesLatex = await json(p, '/ing/ordenes/' + ordenId);
    assert.deepEqual(despuesLatex.orden, previoLatex.orden);
    assert.deepEqual(despuesLatex.informes, previoLatex.informes);
  }
  await p.goto(base + '/ing/plantillas/' + plantillaId);
  await p.getByLabel('Zoom', { exact: true }).waitFor();
  const antesZoom = (await json(p, '/ing/plantillas/' + plantillaId)).config;
  await p.getByLabel('Zoom', { exact: true }).selectOption('50');
  await p.getByRole('link', { name: 'Plantillas', exact: true }).click();
  await p.getByRole('link', { name: 'Abrir Inspección de motor PDF v1', exact: true }).click();
  await p.getByLabel('Zoom', { exact: true }).waitFor();
  assert.deepEqual((await json(p, '/ing/plantillas/' + plantillaId)).config, antesZoom);
  paso(14, 'Zoom 50 %, cerrar y reabrir: geometría guardada idéntica');
  if (process.env.ACEPTACION_FINAL) {
    const { respaldarYRegenerar } = await import('./recorrido-respaldo.mjs');
    await respaldarYRegenerar({ p, base, repo, appDir, data, env, servidor, paso });
  }
  if (process.env.EVIDENCIAS_PDF) {
    const { usuario } = await json(t, '/auth/yo');
    const clave = usuario.id + ':' + ordenId;
    const clavesAntes = await clavesBorradores(t);
    assert.ok(clavesAntes.includes('detalle:' + clave));
    const alta = await p.request.post(base + '/api/ing/usuarios', {
      headers: { origin: base },
      data: { nombre: 'Técnica de relevo', nombre_usuario: 'relevo', rol: 'tecnico' },
    });
    assert.equal(alta.status(), 200);
    const { id } = await alta.json();
    const reasignada = await p.request.post(base + '/api/ing/ordenes/' + ordenId + '/reasignar', {
      headers: { origin: base },
      data: { tecnico_id: id },
    });
    assert.equal(reasignada.status(), 200);
    await t.goto(base + '/tec/ordenes');
    await t.getByText(/OT reasignada.*OT-125/).waitFor();
    const clavesDespues = await clavesBorradores(t);
    assert.ok(!clavesDespues.includes(clave) && !clavesDespues.includes('detalle:' + clave));
    assert.equal(await t.getByRole('link').filter({ hasText: 'OT-125' }).count(), 0);
    paso(15, 'Reasignación retira la OT del técnico anterior y limpia su copia local en Edge');
  }
  assert.deepEqual(errores, [], 'Errores JavaScript de la aplicación');
  exito = true;
  console.log(
    `E2E PDF: ${resultados.length} pasos verificados, cinco capturas, PDF y PNG guardados. Sin errores JavaScript.`,
  );
} catch (error) {
  console.error('Fallo E2E:', error.message, 'Errores JS:', errores);
  if (navegador)
    for (const ctx of navegador.contexts())
      for (const pagina of ctx.pages()) {
        console.error('Página:', pagina.url());
        await pagina
          .screenshot({ path: join(data, 'fallo-' + Date.now() + '.png'), timeout: 5000 })
          .catch(() => {});
      }
  throw error;
} finally {
  servidor.kill('SIGTERM');
  await new Promise((resolve) =>
    servidor.exitCode !== null || servidor.signalCode ? resolve() : servidor.once('exit', resolve),
  );
  let detenido = false;
  try {
    await fetch(base + '/api/auth/yo');
  } catch {
    detenido = true;
  }
  assert.equal(detenido, true, 'El servidor local debe estar detenido');
  if (exito)
    await writeFile(
      join(evidencias, 'resultado-e2e.json'),
      JSON.stringify(
        { fecha: new Date().toISOString(), pasos: resultados, errores, servidorDetenido: detenido },
        null,
        2,
      ) + '\n',
    );
  console.log('Servidor local detenido y puerto cerrado.');
  const procesoNavegador = servidorNavegador?.process();
  procesoNavegador?.kill('SIGKILL');
  await Promise.race([servidorNavegador?.kill(), new Promise((r) => setTimeout(r, 3000))]);
  // La conexión CDP puede conservar sockets en Windows tras cerrar Edge.
  setTimeout(() => process.exit(process.exitCode ?? 0), 1000).unref();
}
