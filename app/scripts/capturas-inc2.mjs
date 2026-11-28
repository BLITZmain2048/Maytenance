import { chromium } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const base = process.env.BASE_URL || 'http://127.0.0.1:8787';
const salida = resolve('../_temporales/capturas/inc2');
await mkdir(salida, { recursive: true });
const texto = await readFile(
  resolve(process.env.DATA_DIR || 'datos', 'credenciales-demo.txt'),
  'utf8',
);
const cuentas = Object.fromEntries(
  texto
    .trim()
    .split('\n')
    .map((l) => l.trim().split(': ')),
);
const navegador = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-first-run', '--disable-background-networking'],
});
const errores = [];
async function pagina(viewport) {
  const contexto = await navegador.newContext({ viewport });
  const p = await contexto.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  return p;
}
async function captura(p, nombre) {
  await p.screenshot({ path: resolve(salida, nombre + '.png'), fullPage: true });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Desborde horizontal',
  );
}
async function ingresar(p, nombre) {
  await p.getByLabel('Nombre de usuario').fill(nombre);
  await p.getByLabel('Contraseña', { exact: true }).fill(cuentas[nombre]);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
}
try {
  const p = await pagina({ width: 1440, height: 900 });
  await p.goto(base + '/acceso');
  await p.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
  await captura(p, 'acceso-escritorio');
  await ingresar(p, 'cingeniera');
  await p.getByRole('heading', { name: 'Plantillas', level: 1, exact: true }).waitFor();
  await captura(p, 'ingeniero-escritorio');
  await p.getByRole('link', { name: 'Formularios', exact: true }).click();
  await p.reload();
  await p.getByRole('heading', { name: 'Formularios', level: 1, exact: true }).waitFor();
  assert.ok(p.url().endsWith('/ing/formularios'));
  await p.setViewportSize({ width: 390, height: 844 });
  await captura(p, 'ingeniero-movil');
  await p.getByRole('button', { name: 'Cerrar sesión' }).click();
  await p.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
  const t = await pagina({ width: 390, height: 844 });
  await t.goto(base + '/acceso');
  await t.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
  await captura(t, 'acceso-movil');
  await t.getByRole('button', { name: 'Mostrar', exact: true }).click();
  assert.equal(
    await t.getByRole('button', { name: 'Ocultar', exact: true }).getAttribute('aria-pressed'),
    'true',
  );
  await ingresar(t, 'ltecnico');
  await t.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  await t.getByRole('heading', { name: 'No tienes órdenes asignadas' }).waitFor();
  await captura(t, 'tecnico-movil');
  await t.reload();
  await t.getByRole('heading', { name: 'Mi trabajo', exact: true }).waitFor();
  const r = await t.request.get(base + '/api/ing/resumen');
  assert.equal(r.status(), 403);
  await t.goto(base + '/ing/plantillas');
  await t.getByRole('heading', { name: 'No autorizado', exact: true }).waitFor();
  await captura(t, 'tecnico-no-autorizado');
  assert.deepEqual(errores, []);
  console.log(
    'Edge: 6 capturas; recarga conserva ruta y sesión; técnico ve No autorizado; API 403; sin desborde horizontal ni errores JS.',
  );
} finally {
  await navegador.close();
}
