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
const data = await mkdtemp(join(temporales, 'v02-e2e-'));
process.env.TEMP = data;
process.env.TMP = data;
const capturas = process.env.CAPTURAS_MULTIACTIVIDAD || join(repo, '_temporales/capturas/v02');
const evidencias =
  process.env.EVIDENCIAS_MULTIACTIVIDAD || join(repo, '_temporales/evidencias/v02');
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
  if (nombre === '02-actividad-fotos') {
    await p.screenshot({ path: join(capturas, nombre + '-completa.png'), fullPage: true });
    await p
      .getByRole('heading', { name: 'Inspección visual', exact: true })
      .evaluate((el) => el.scrollIntoView({ block: 'start' }));
  }
  await p.screenshot({
    path: join(capturas, nombre + '.png'),
    fullPage: nombre !== '02-actividad-fotos',
  });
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
  const ci = await navegador.newContext({ viewport: { width: 1440, height: 900 } }),
    ct = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'allow',
    });
  const ing = await ci.newPage();
  await login(ing, 'cingeniera');
  await ing.getByRole('heading', { name: 'Plantillas de informe', exact: true }).waitFor();
  const existentes = await json(ing, '/ing/ordenes');
  const semilla = existentes.ordenes.find((o) => o.codigo === 'OT-125');
  assert.ok(semilla);
  const p = await post(ing, '/ing/plantillas', { nombre: 'Multiactividad E2E', modalidad: 'pdf' });
  const subida = await ing.request.put(base + '/api/ing/plantillas/' + p.id + '/pdf', {
    headers: { Origin: base, 'Content-Type': 'application/pdf' },
    data: await readFile(join(appDir, 'assets/ejemplos/plantilla_base_inspeccion.pdf')),
  });
  assert.equal(subida.status(), 200, await subida.text());
  const campo = (id, etiqueta, tipo = 'texto') => ({
    id,
    etiqueta,
    tipo,
    obligatorio: true,
    uso: 'operativo',
    ...(tipo === 'foto' ? { fotos: { min: 1 } } : {}),
  });
  const esquema = {
    formato: 2,
    generales: [],
    cierre: [],
    actividades: [
      {
        id: 'inspeccion',
        titulo: 'Inspección visual',
        instrucciones: 'Registrar cuatro fotografías del equipo.',
        tipo: 'fija',
        permiteNoAplica: false,
        campos: [campo('fotos', 'Evidencias', 'foto')],
      },
      {
        id: 'prueba',
        titulo: 'Prueba funcional',
        tipo: 'fija',
        permiteNoAplica: false,
        campos: [campo('resultado', 'Resultado')],
      },
      {
        id: 'tableros',
        titulo: 'Tableros',
        instrucciones: 'Una repetición por tablero.',
        tipo: 'repetible',
        permiteNoAplica: true,
        repeticion: { min: 0, rotulo: 'Tablero {n}' },
        campos: [{ ...campo('medicion', 'Medición', 'numero'), unidad: '°C' }],
      },
    ],
  };
  const f = await post(ing, '/ing/formularios', { nombre: 'Multiactividad E2E', esquema });
  await ing.goto(base + '/ing/formularios/' + f.id);
  await ing.getByRole('button', { name: 'Tableros', exact: true }).click();
  await ing.getByRole('button', { name: 'Duplicar actividad', exact: true }).click();
  await ing.getByRole('button', { name: 'Subir actividad', exact: true }).click();
  await ing.getByRole('button', { name: 'Bajar actividad', exact: true }).click();
  ing.once('dialog', (d) => d.accept());
  await ing.getByRole('button', { name: 'Eliminar actividad', exact: true }).click();
  await ing.getByRole('button', { name: 'Tableros', exact: true }).click();
  await ing.getByRole('button', { name: 'Editar Medición', exact: true }).click();
  await ing.getByRole('button', { name: 'Duplicar campo', exact: true }).click();
  await ing.getByRole('button', { name: 'Eliminar campo Medición (copia)', exact: true }).click();
  await ing.getByRole('button', { name: 'Guardar formulario', exact: true }).click();
  await ing.getByText('Formulario guardado', { exact: true }).waitFor();
  assert.deepEqual((await json(ing, '/ing/formularios/' + f.id)).esquemaV2, esquema);
  await ing.getByRole('button', { name: 'Vista previa móvil', exact: true }).click();
  await captura(ing, '01-constructor');
  await ing.screenshot({ path: join(capturas, '01-constructor-1440x900.png'), fullPage: false });
  const v = await post(ing, '/ing/vinculaciones', {
    plantillaId: p.id,
    formularioId: f.id,
    vinculos: [],
  });
  const pub = await post(ing, '/ing/publicaciones', {
    nombre: 'Multiactividad E2E',
    vinculacionId: v.id,
  });
  const o = await post(ing, '/ing/ordenes', {
    codigo: 'OT-V02-E2E',
    titulo: 'Mantenimiento multiactividad',
    equipo: 'TG',
    ubicacion: 'Sala eléctrica',
    tecnico_id: semilla.tecnico_id,
    publicacion_id: pub.id,
    inicio_previsto: new Date().toISOString(),
    fin_previsto: new Date(Date.now() + 3600000).toISOString(),
    duracion_prevista_min: 60,
  });
  let tec = await ct.newPage();
  tec.on('pageerror', (e) => errores.push(e.message));
  await login(tec, 'ltecnico');
  await tec.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  await tec.goto(base + '/tec/ordenes/' + o.id);
  await tec.getByRole('button', { name: 'Lista de actividades', exact: true }).waitFor();
  await tec.evaluate(() => navigator.serviceWorker.ready);
  await tec.waitForFunction(() => !!navigator.serviceWorker.controller);
  await tec.getByRole('button', { name: 'Iniciar trabajo', exact: true }).click();
  await ct.setOffline(true);
  await tec.getByRole('button', { name: /Inspección visual/ }).click();
  await tec.getByRole('button', { name: 'Realizada', exact: true }).click();
  for (let n = 1; n <= 4; n++) {
    await tec
      .getByLabel('Evidencias · obligatorio', { exact: true })
      .setInputFiles(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
    await tec.getByRole('img', { name: 'Evidencias ' + n, exact: true }).waitFor();
  }
  assert.equal(
    await tec.getByRole('heading', { name: 'Inspección visual', exact: true }).count(),
    1,
  );
  assert.equal(
    await tec.getByRole('button', { name: 'Realizada', exact: true }).getAttribute('aria-pressed'),
    'true',
  );
  assert.equal(await tec.locator('input[type="file"]').count(), 1);
  assert.equal(await tec.locator('input[type="file"]').isVisible(), false);
  assert.equal(await tec.getByRole('button', { name: /Repetir foto/ }).count(), 4);
  assert.ok(
    await tec
      .locator('.acciones-foto button')
      .evaluateAll((bs) => bs.every((b) => b.getBoundingClientRect().height >= 44)),
  );
  assert.equal(
    await tec
      .locator('.fotos')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
    2,
  );
  await captura(tec, '02-actividad-fotos');
  await tec.getByRole('button', { name: 'Guardar y seguir', exact: true }).click();
  await tec.getByRole('button', { name: 'No realizada', exact: true }).click();
  await tec.getByRole('button', { name: 'Revisar y entregar', exact: true }).click();
  await tec
    .getByRole('region', { name: 'Omisiones por actividad e instancia', exact: true })
    .getByRole('heading', { name: 'Prueba funcional', exact: true, level: 3 })
    .waitFor();
  assert.equal(
    await tec.getByRole('button', { name: 'Confirmar entrega', exact: true }).isEnabled(),
    false,
  );
  await captura(tec, '03-revision-con-omisiones');
  await tec.getByRole('link', { name: /Prueba funcional:.*motivo/i }).click();
  await tec.getByLabel('Motivo', { exact: true }).fill('Equipo bloqueado: sin acceso');
  await tec.getByRole('button', { name: 'Guardar y seguir', exact: true }).click();
  for (let n = 1; n <= 4; n++)
    await tec.getByRole('button', { name: 'Agregar Tablero', exact: true }).click();
  await tec
    .locator('article')
    .nth(3)
    .getByRole('button', { name: 'Eliminar repetición', exact: true })
    .waitFor();
  tec.once('dialog', (dialog) => dialog.accept());
  await tec
    .locator('article')
    .nth(3)
    .getByRole('button', { name: 'Eliminar repetición', exact: true })
    .click();
  await tec
    .locator('article')
    .nth(0)
    .getByRole('button', { name: 'No aplica', exact: true })
    .click();
  for (let n = 1; n <= 2; n++) {
    const tarjeta = tec.locator('article').nth(n);
    await tarjeta.getByRole('button', { name: 'Realizada', exact: true }).click();
    await tarjeta
      .getByLabel('Medición · obligatorio (°C)', { exact: true })
      .fill(String((n - 1) * 5));
  }
  await tec.getByRole('button', { name: 'Lista de actividades', exact: true }).click();
  assert.ok(
    await tec
      .locator('.fila-actividad')
      .evaluateAll((bs) => bs.every((b) => b.getBoundingClientRect().height >= 56)),
  );
  assert.equal(await tec.getByRole('button', { name: 'Generales', exact: true }).count(), 0);
  assert.equal(await tec.getByRole('button', { name: 'Cierre', exact: true }).count(), 0);
  await captura(tec, '03-lista-offline');
  await tec.waitForTimeout(500);
  await tec.close();
  tec = await ct.newPage();
  await tec.goto(base + '/tec/ordenes/' + o.id);
  await tec.getByRole('button', { name: 'Lista de actividades', exact: true }).waitFor();
  await tec.getByText(/Tablero 3/).waitFor();
  await ct.setOffline(false);
  await tec.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await tec
    .getByText('Con conexión · Pendientes de envío: 0', { exact: true })
    .waitFor({ timeout: 60000 });
  const antes = await json(tec, '/tec/ordenes/' + o.id);
  assert.equal(antes.ejecucion.respuestasV2.actividades.tableros.length, 3);
  assert.equal(antes.archivos.filter((f) => f.estado === 'recibido').length, 4);
  assert.equal(antes.ejecucion.respuestasV2.actividades.tableros[1].campos.medicion.valor, 0);
  await tec.getByRole('button', { name: 'Revisar y entregar', exact: true }).click();
  await tec.getByText('✓ Todo completo', { exact: true }).waitFor();
  await captura(tec, '03-lista-sin-omisiones');
  await tec.getByRole('button', { name: 'Confirmar entrega', exact: true }).click();
  await tec.getByRole('heading', { name: 'Trabajo entregado', exact: true }).waitFor();
  await tec
    .getByText('Con conexión · Pendientes de envío: 0', { exact: true })
    .waitFor({ timeout: 60000 });
  const final = await json(tec, '/tec/ordenes/' + o.id);
  assert.ok(final.ejecucion.entregada_en);
  assert.equal(final.estadoEnvio, 'completo');
  await ing.goto(base + '/ing/ordenes/' + o.id);
  await ing.getByRole('heading', { name: 'Tablero 3', exact: true }).waitFor();
  await ing.getByText('Motivo: Equipo bloqueado: sin acceso', { exact: true }).waitFor();
  const evidenciasRevision = ing.getByRole('button', { name: /^Evidencias \d+$/ });
  assert.equal(await evidenciasRevision.locator('img').count(), 4);
  for (const img of await evidenciasRevision.locator('img').all()) {
    assert.equal(
      await img.evaluate(async (el) => {
        await el.decode();
        return el.naturalWidth > 0;
      }),
      true,
    );
  }
  await ing.getByText('5 °C', { exact: true }).waitFor();
  await ing
    .getByText('Actividades: 3 realizadas · 1 no realizada · 1 no aplica', { exact: true })
    .waitFor();
  await captura(ing, '04-revision');
  assert.deepEqual(errores, []);
  await writeFile(
    join(evidencias, 'resultado.json'),
    JSON.stringify(
      {
        estado: final.estadoEnvio,
        instancias: 3,
        fotos: 4,
        revision: final.ejecucion.revision,
        offline: true,
        errores,
      },
      null,
      2,
    ),
  );
  console.log(
    'E2E multiactividad: 2 fijas, 3 repeticiones, 4 fotos, motivo, No aplica, eliminación confirmada, reapertura offline, entrega y revisión.',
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
