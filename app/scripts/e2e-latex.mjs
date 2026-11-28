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
const temporales = join(repo, '_temporales');
await mkdir(temporales, { recursive: true });
const data = process.env.ACEPTACION_BASE
  ? process.env.DATA_DIR
  : await mkdtemp(join(temporales, 'inc4-e2e-'));
process.env.TEMP = data;
process.env.TMP = data;
const capturas = join(
  repo,
  process.env.REVISION_FINAL ? '_temporales/capturas/final/latex' : '_temporales/capturas/inc4',
);
const evidencias = join(
  repo,
  process.env.REVISION_FINAL
    ? '_temporales/evidencias/final/respaldo'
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
const base = process.env.ACEPTACION_BASE || 'http://127.0.0.1:' + puerto;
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
if (!process.env.ACEPTACION_BASE) await comando(['scripts/sembrar-demo.ts']);
const cuentas = Object.fromEntries(
  (await readFile(join(data, 'credenciales-demo.txt'), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => l.trim().split(': ')),
);
const servidor = process.env.ACEPTACION_BASE
  ? null
  : spawn(process.execPath, ['src/server/index.ts'], {
      cwd: appDir,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
let salidaServidor = '';
servidor?.stdout.on('data', (b) => (salidaServidor += b));
servidor?.stderr.on('data', (b) => (salidaServidor += b));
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
    if (servidor && servidor.exitCode !== null) throw new Error(salidaServidor);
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
  await capturaFinal(p, 'latex-' + nombre);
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
  const contexto = await navegador.newContext({ viewport: { width: 1600, height: 1200 } });
  const p = await contexto.newPage();
  await login(p, 'cingeniera');
  await p.getByRole('button', { name: 'Nueva plantilla', exact: true }).waitFor();
  const f = await post(p, '/ing/formularios', {
    nombre: 'Formulario LaTeX',
    esquema: {
      pasos: [
        {
          id: 'inspeccion',
          titulo: 'Inspección',
          campos: [
            { id: 'texto', etiqueta: 'Texto', tipo: 'texto', uso: 'informe', obligatorio: true },
            {
              id: 'imagen',
              etiqueta: 'Foto',
              tipo: 'foto',
              uso: 'informe',
              obligatorio: true,
              fotos: { min: 1, max: 1 },
            },
          ],
        },
      ],
    },
  });
  await p.getByRole('button', { name: 'Nueva plantilla', exact: true }).click();
  await p.getByLabel('Nombre de plantilla', { exact: true }).fill('Inspección LaTeX');
  await p.getByLabel('Modalidad', { exact: true }).selectOption('latex');
  await p.getByRole('button', { name: 'Crear plantilla', exact: true }).click();
  await p.getByLabel('Fuente LaTeX', { exact: true }).waitFor();
  const pid = p.url().split('/').at(-1);
  const fuente =
    '\\documentclass{article}\n\\usepackage{bitacora}\n\\begin{document}\n\\campo{texto}\n\\foto{imagen}{6cm}\n\\end{document}';
  await p.getByLabel('Formulario para vincular', { exact: true }).selectOption(f.id);
  await p.getByLabel('Fuente LaTeX', { exact: true }).fill(fuente + '\n\\campo{inexistente}');
  await p.getByRole('button', { name: 'Compilar', exact: true }).click();
  await p.getByText('Campo inexistente: inexistente', { exact: true }).waitFor();
  await captura(p, 'editor-error');
  await p.getByRole('button', { name: /7:1/ }).click();
  assert.equal(
    await p.getByLabel('Fuente LaTeX').evaluate((el) => el.selectionStart),
    fuente.length + 1,
  );
  await p.getByLabel('Fuente LaTeX', { exact: true }).fill(fuente);
  await p.getByRole('button', { name: 'Guardar fuente', exact: true }).click();
  await p.getByText('Fuente y configuración guardadas', { exact: true }).waitFor();
  const v = await post(p, '/ing/vinculaciones', {
    plantillaId: pid,
    formularioId: f.id,
    vinculos: [],
  });
  assert.deepEqual(v.errores, []);
  const publicar = await p.request.post(base + '/api/ing/publicaciones', {
    data: { nombre: 'Publicación LaTeX', vinculacionId: v.id },
    headers: { Origin: base },
    timeout: 70000,
  });
  if (!publicar.ok()) {
    const e = await publicar.json();
    assert.match(e.mensaje, /No hay motor LaTeX disponible/);
    console.log('Bloqueo de publicación verificado: ' + e.mensaje);
    console.error('requiere motor');
    process.exitCode = 2;
  } else {
    const pub = await publicar.json();
    const tec = (await json(p, '/ing/tecnicos')).tecnicos[0];
    const o = await post(p, '/ing/ordenes', {
      codigo: 'OT-126',
      titulo: 'Inspección LaTeX',
      equipo: 'M-204',
      ubicacion: 'Taller',
      tecnico_id: tec.id,
      publicacion_id: pub.id,
      inicio_previsto: '2026-11-26',
      fin_previsto: '2026-11-27',
      duracion_prevista_min: 60,
    });
    const tc = await navegador.newContext();
    const t = await tc.newPage();
    await login(t, 'ltecnico');
    await t.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
    const { randomUUID, createHash } = await import('node:crypto');
    const foto = await readFile(join(appDir, 'tests/fixtures/placa-caracteristicas.jpg'));
    const id = randomUUID();
    const r = await t.request.put(
      base +
        `/api/tec/archivos/${id}?orden=${o.id}&campo=imagen&indice=0&sha256=${createHash('sha256').update(foto).digest('hex')}`,
      { data: foto, headers: { Origin: base, 'Content-Type': 'image/jpeg' } },
    );
    assert.equal(r.status(), 200, await r.text());
    const detalle = await json(t, '/tec/ordenes/' + o.id);
    const guardar = await t.request.put(base + '/api/tec/ordenes/' + o.id + '/respuestas', {
      data: {
        opId: randomUUID(),
        revisionBase: detalle.ejecucion.revision,
        respuestas: {
          texto: { estado: 'valor', valor: 'piñón % & _ # Ω' },
          imagen: { estado: 'valor', valor: [id] },
        },
      },
      headers: { Origin: base },
    });
    assert.equal(guardar.status(), 200, await guardar.text());
    await post(t, '/tec/ordenes/' + o.id + '/eventos', {
      opId: randomUUID(),
      tipo: 'inicio',
      ocurridoEn: new Date().toISOString(),
    });
    await post(t, '/tec/ordenes/' + o.id + '/entregar', { opId: randomUUID() });
    const informe = await post(p, '/ing/ordenes/' + o.id + '/informes', {});
    const archivo = await p.request.get(base + '/api/archivos/' + informe.archivo_id);
    assert.equal(archivo.status(), 200);
    await writeFile(join(evidencias, 'informe-real.pdf'), await archivo.body());
    await p.goto(base + '/ing/ordenes/' + o.id);
    await p.locator('.visor-pdf canvas[data-rendered="1:1.2"]').waitFor();
    await captura(p, 'informe-real');
    const borrador = await post(p, '/ing/plantillas/' + pid + '/borrador', {});
    await p.goto(base + '/ing/plantillas/' + borrador.id);
    await p.getByLabel('Formulario para vincular').selectOption(f.id);
    await p.getByRole('button', { name: 'Compilar', exact: true }).click();
    await p.getByText('Compilación correcta', { exact: true }).waitFor();
    await p.locator('.visor-pdf canvas[data-rendered="1:1.2"]').waitFor();
    await p
      .getByLabel('Fuente LaTeX')
      .fill(fuente.replace('\\end{document}', '\\comandoInexistente\n\\end{document}'));
    await p.getByRole('button', { name: 'Compilar', exact: true }).click();
    await p
      .getByText(/Undefined control sequence/)
      .first()
      .waitFor();
    await captura(p, 'editor-error-motor');
    await p.getByText(/Última compilación correcta: revisión/).waitFor();
    await p.getByRole('status').filter({ hasText: 'falló' }).waitFor();
    console.log(
      'Pasos 12–13: publicación, OT nueva, respuesta con especiales y foto real, entrega, PDF y error con línea verificados.',
    );
    exito = true;
  }
} finally {
  if (servidor) {
    servidor.kill('SIGTERM');
    await new Promise((r) =>
      servidor.exitCode !== null || servidor.signalCode ? r() : servidor.once('exit', r),
    );
  }
  await navegador?.close();
  const proc = servidorNavegador?.process();
  proc?.kill('SIGKILL');
  await Promise.race([servidorNavegador?.kill(), new Promise((r) => setTimeout(r, 3000))]);
  console.log(
    servidor ? 'Servidor detenido.' : 'Navegador LaTeX cerrado; servidor compartido conservado.',
  );
  setTimeout(() => process.exit(process.exitCode ?? 0), 1000).unref();
}
