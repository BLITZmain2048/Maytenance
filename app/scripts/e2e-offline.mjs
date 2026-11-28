import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
const appDir = fileURLToPath(new URL('..', import.meta.url));
const repo = resolve(appDir, '..');
const temporales = join(repo, '_temporales');
await mkdir(temporales, { recursive: true });
const data = await mkdtemp(join(temporales, 'inc4-e2e-'));
process.env.TEMP = data;
process.env.TMP = data;
const capturas = join(
  repo,
  process.env.EVIDENCIAS_V02
    ? '_temporales/capturas/v02/regresion-offline'
    : '_temporales/capturas/final/offline',
);
const evidencias = join(
  repo,
  process.env.EVIDENCIAS_V02
    ? '_temporales/evidencias/v02/offline'
    : '_temporales/evidencias/final/offline',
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
const env = { ...process.env, DATA_DIR: data, PORT: String(puerto), HOST: '127.0.0.1' };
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
await comando(['scripts/sembrar-demo.ts', '--con-ejemplo']);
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
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Desborde horizontal: ' + nombre,
  );
}
async function login(p, usuario) {
  await p.goto(base + '/acceso');
  await p.getByLabel('Nombre de usuario').fill(usuario);
  await p.getByLabel('Contraseña', { exact: true }).fill(cuentas[usuario]);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
}
async function json(p, ruta) {
  const r = await p.request.get(base + '/api' + ruta);
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
async function post(p, ruta, body) {
  const r = await p.request.post(base + '/api' + ruta, { data: body, headers: { Origin: base } });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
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
  const context = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'allow',
  });
  let p = await context.newPage();
  await login(p, 'ltecnico');
  await p.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  const o = (await json(p, '/tec/ordenes')).ordenes.find((o) => o.codigo === 'OT-125');
  assert.ok(o);
  await p.goto(base + '/tec/ordenes/' + o.id);
  await p.getByLabel('Código de equipo · obligatorio', { exact: true }).waitFor();
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.getByRole('button', { name: 'Iniciar trabajo', exact: true }).click();
  await p.getByText('Evento recibido: inicio', { exact: true }).waitFor();
  await context.setOffline(true);
  await p.getByLabel('Código de equipo · obligatorio', { exact: true }).fill('M-OFFLINE-204');
  await p
    .getByLabel('Foto de placa · obligatorio', { exact: true })
    .setInputFiles(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
  await p
    .getByText('Foto reducida a JPEG, máximo 2000 px. Guardada en este equipo.', { exact: true })
    .waitFor();
  await p.locator('.guardado').filter({ hasText: 'Pendiente de envío' }).waitFor();
  await captura(p, 'movil-pendiente');
  const guardadas = await p.evaluate(async () => {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open('bitacora-inc3');
      r.onsuccess = () => {
        const tx = r.result.transaction('cola');
        const q = tx.objectStore('cola').getAll();
        q.onsuccess = () => {
          resolve(q.result.map((o) => o.opId));
          r.result.close();
        };
      };
      r.onerror = () => reject(r.error);
    });
  });
  assert.ok(guardadas.length >= 3);
  await p.close();
  p = await context.newPage();
  await p.goto(base + '/tec/ordenes/' + o.id);
  await p.getByLabel('Código de equipo · obligatorio', { exact: true }).waitFor();
  assert.equal(
    await p.getByLabel('Código de equipo · obligatorio', { exact: true }).inputValue(),
    'M-OFFLINE-204',
  );
  await p.locator('.guardado').filter({ hasText: 'Pendiente de envío' }).waitFor();
  assert.equal(await p.getByRole('img', { name: 'Foto de placa 1', exact: true }).count(), 1);
  await context.setOffline(false);
  await p.locator('.guardado').filter({ hasText: 'Recibido en servidor' }).waitFor();
  await captura(p, 'movil-recibido');
  let d = await json(p, '/tec/ordenes/' + o.id);
  assert.equal(d.ejecucion.revision, 2);
  assert.equal(d.archivos.length, 1);
  assert.equal(d.archivos[0].estado, 'recibido');

  // El borrador recibido también debe abrir con los valores locales sin red.
  await context.setOffline(true);
  await p.close();
  p = await context.newPage();
  await p.goto(base + '/tec/ordenes/' + o.id);
  await p.getByLabel('Código de equipo · obligatorio', { exact: true }).waitFor();
  assert.equal(
    await p.getByLabel('Código de equipo · obligatorio', { exact: true }).inputValue(),
    'M-OFFLINE-204',
  );
  await context.setOffline(false);
  const cacheadas = await p.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys()) {
      for (const r of await (await caches.open(key)).keys()) urls.push(new URL(r.url).pathname);
    }
    return urls;
  });
  assert.ok(cacheadas.includes('/index.html'));
  assert.ok(!cacheadas.some((u) => u.startsWith('/api/')));
  assert.ok(
    !cacheadas.some((u) => /pdf-|pdf\.worker|ingenieria-/.test(u)),
    'El shell técnico no precarga PDF.js ni ingeniería',
  );
  const filtro = '**/api/tec/ordenes/*/respuestas';

  await context.route(filtro, (route) =>
    route.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({ mensaje: 'Acceso de prueba rechazado' }),
    }),
  );
  await p.getByLabel('Código de equipo · obligatorio', { exact: true }).fill('M-REINTENTO');
  await p
    .locator('.guardado')
    .filter({ hasText: 'Error de envío: Acceso de prueba rechazado' })
    .waitFor();
  await captura(p, 'movil-error');
  await context.unroute(filtro);
  await p.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await p.locator('.guardado').filter({ hasText: 'Recibido en servidor' }).waitFor();
  d = await json(p, '/tec/ordenes/' + o.id);
  assert.equal(d.ejecucion.revision, 3);
  assert.equal(d.archivos.length, 1);
  assert.equal(d.ejecucion.respuestas.equipo_codigo.valor, 'M-REINTENTO');

  await context.setOffline(true);
  await p.getByLabel('Estado general · obligatorio', { exact: true }).selectOption('Conforme');
  await p.getByLabel('Temperatura de carcasa · obligatorio (°C)', { exact: true }).fill('35');
  await p.getByLabel('Limpieza correcta · obligatorio', { exact: true }).check();
  await p.getByLabel('Fecha de inspección · obligatorio', { exact: true }).fill('2026-11-26');
  await p
    .getByLabel('Foto de resultado · obligatorio', { exact: true })
    .setInputFiles(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
  await p.getByRole('img', { name: 'Foto de resultado 1', exact: true }).waitFor();
  await p.getByRole('button', { name: 'Revisar y entregar', exact: true }).click();
  await p.getByRole('button', { name: 'Confirmar entrega', exact: true }).click();
  await p.getByRole('heading', { name: 'Trabajo entregado', exact: true }).waitFor();
  await p.getByText('Terminada en terreno · Fotos pendientes (1)', { exact: true }).waitFor();
  await p.close();
  p = await context.newPage();
  await p.goto(base + '/tec/ordenes/' + o.id);
  await p.getByRole('heading', { name: 'Trabajo entregado', exact: true }).waitFor();
  await p.locator('.guardado').filter({ hasText: 'Pendiente de envío' }).waitFor();
  await context.setOffline(false);
  await p.locator('.guardado').filter({ hasText: 'Recibido en servidor' }).waitFor();
  d = await json(p, '/tec/ordenes/' + o.id);
  assert.ok(d.ejecucion.entregada_en);
  assert.equal(d.archivos.length, 2);
  assert.equal(d.estadoEnvio, 'completo');
  assert.equal(d.eventos.filter((e) => e.tipo === 'inicio').length, 1);
  assert.equal(d.eventos.filter((e) => e.tipo === 'entrega').length, 1);
  await writeFile(
    join(evidencias, 'resultado.json'),
    JSON.stringify(
      {
        operacionesOffline: guardadas.length,
        revisionFinal: d.ejecucion.revision,
        archivos: d.archivos.length,
        estado: d.estadoEnvio,
      },
      null,
      2,
    ),
  );
  console.log(
    'E2E offline: cierre y reapertura sin red, foto persistente, recepción, 4xx y reintento; sin duplicados.',
  );
} finally {
  servidor.kill('SIGTERM');
  await new Promise((r) =>
    servidor.exitCode !== null || servidor.signalCode ? r() : servidor.once('exit', r),
  );
  await navegador?.close();
  servidorNavegador?.process()?.kill('SIGKILL');
  await Promise.race([servidorNavegador?.kill(), new Promise((r) => setTimeout(r, 3000))]);
  console.log('Servidor detenido.');
}
