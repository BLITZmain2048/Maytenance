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
    ? '_temporales/capturas/v02/regresion-respaldo'
    : process.env.REVISION_FINAL
      ? '_temporales/capturas/final/recorrido'
      : '_temporales/capturas/inc5',
);
const evidencias = join(
  repo,
  process.env.REVISION_FINAL
    ? '_temporales/evidencias/final/respaldo'
    : process.env.EVIDENCIAS_V02
      ? '_temporales/evidencias/v02/respaldo'
      : '_temporales/evidencias/inc4',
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
  RETENCION_DIAS: '1',
  DEV_RETENCION_TOKEN: 'prueba-local-5b',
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
  });
  navegador = await chromium.connect(servidorNavegador.wsEndpoint());
  const ctx = await navegador.newContext({
    viewport: { width: 1280, height: 960 },
    acceptDownloads: true,
  });
  const p = await ctx.newPage();
  await login(p, 'ltecnico');
  await p.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  const o = (await json(p, '/tec/ordenes')).ordenes.find((o) => o.codigo === 'OT-125');
  const d = await json(p, '/tec/ordenes/' + o.id);
  const respuestas = {};
  const ids = [];
  const { randomUUID, createHash } = await import('node:crypto');
  for (const c of d.formulario.esquema.pasos.flatMap((p) => p.campos)) {
    if (c.tipo === 'instruccion') continue;
    let valor =
      c.tipo === 'numero'
        ? 35
        : c.tipo === 'casilla'
          ? true
          : c.tipo === 'seleccion'
            ? c.opciones[0]
            : c.tipo === 'fecha'
              ? '2026-11-26'
              : 'Equipo de prueba';
    if (c.tipo === 'foto') {
      const fid = randomUUID();
      ids.push(fid);
      valor = [fid];
      const bytes = await readFile(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
      const r = await p.request.put(
        base +
          '/api/tec/archivos/' +
          fid +
          '?' +
          new URLSearchParams({
            orden: o.id,
            campo: c.id,
            indice: '0',
            sha256: createHash('sha256').update(bytes).digest('hex'),
          }),
        { data: bytes, headers: { Origin: base, 'Content-Type': 'image/jpeg' } },
      );
      assert.equal(r.status(), 200, await r.text());
    }
    respuestas[c.id] = { estado: 'valor', valor };
  }
  const r = await p.request.put(base + '/api/tec/ordenes/' + o.id + '/respuestas', {
    data: { opId: randomUUID(), revisionBase: 0, respuestas },
    headers: { Origin: base },
  });
  assert.equal(r.status(), 200, await r.text());
  await post(p, '/tec/ordenes/' + o.id + '/eventos', {
    opId: randomUUID(),
    tipo: 'inicio',
    ocurridoEn: new Date().toISOString(),
  });
  await post(p, '/tec/ordenes/' + o.id + '/entregar', { opId: randomUUID() });
  await p.request.post(base + '/api/auth/salir', { data: {}, headers: { Origin: base } });
  await login(p, 'cingeniera');
  await p.waitForURL('**/ing/**');
  await post(p, '/ing/ordenes/' + o.id + '/informes', {});
  await p.goto(base + '/ing/ordenes/' + o.id);
  await p.getByRole('link', { name: 'Descargar respaldo ZIP', exact: true }).waitFor();
  await p.waitForFunction(() => {
    const c = document.querySelector('.visor-pdf canvas');
    if (!c || c.width < 500) return false;
    const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let puntos = 0;
    for (let i = 0; i < a.length; i += 4)
      if (a[i + 3] > 0 && a[i] < 180 && ++puntos > 100) return true;
    return false;
  });
  await captura(p, 'revision-vencimiento');
  const prom = p.waitForEvent('download');
  await p.getByRole('link', { name: 'Descargar respaldo ZIP', exact: true }).click();
  const descarga = await prom;
  const ruta = join(data, descarga.suggestedFilename());
  await descarga.saveAs(ruta);
  await writeFile(join(evidencias, 'respaldo_ejemplo.zip'), await readFile(ruta));
  await captura(p, 'descarga-respaldo');
  const borrar = await p.request.post(base + '/api/ing/desarrollo/ordenes/' + o.id + '/vencer', {
    data: {},
    headers: { Origin: base, 'x-retencion-token': env.DEV_RETENCION_TOKEN },
  });
  assert.equal(borrar.status(), 200, await borrar.text());
  for (const fid of ids)
    assert.equal((await p.request.get(base + '/api/archivos/' + fid)).status(), 410);
  servidor.kill('SIGTERM');
  await new Promise((r) =>
    servidor.exitCode !== null || servidor.signalCode ? r() : servidor.once('exit', r),
  );
  await comando(['tools/regenerar.ts', ruta, join(data, 'regenerado.pdf')]);
  const salida = await readFile(join(data, 'regenerado.pdf'));
  assert.equal(salida.subarray(0, 4).toString(), '%PDF');
  console.log('Pasos 15-16: ZIP desde UI, purga, fotos 410 y PDF regenerado sin servidor.');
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
