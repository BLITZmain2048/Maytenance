import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const base = process.env.BASE_URL || 'http://127.0.0.1:8787';
const texto = await readFile(
  resolve(process.env.DATA_DIR || 'datos', 'credenciales-demo.txt'),
  'utf8',
);
const credenciales = Object.fromEntries(
  texto
    .trim()
    .split('\n')
    .map((l) => l.trim().split(': ')),
);
const login = (nombreUsuario, contrasena) =>
  fetch(base + '/api/auth/ingresar', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombreUsuario, contrasena }),
  });
const estados = [];
for (const [nombre, esperado] of [
  ['cingeniera', 200],
  ['ltecnico', 403],
]) {
  const ingreso = await login(nombre, credenciales[nombre]);
  assert.equal(ingreso.status, 200);
  const cookie = ingreso.headers.get('set-cookie').split(';')[0];
  const yo = await fetch(base + '/api/auth/yo', { headers: { cookie } });
  assert.equal(yo.status, 200);
  assert.equal((await yo.json()).usuario.nombre_usuario, nombre);
  const resumen = await fetch(base + '/api/ing/resumen', { headers: { cookie } });
  assert.equal(resumen.status, esperado);
  estados.push(`${nombre}: ingresar 200 → yo 200 → ing/resumen ${resumen.status}`);
  const salir = await fetch(base + '/api/auth/salir', {
    method: 'POST',
    headers: { cookie, Origin: base },
  });
  assert.equal(salir.status, 200);
}
const fallos = [];
const nombrePrueba = 'verificacion-' + Date.now();
for (let i = 0; i < 6; i++) fallos.push((await login(nombrePrueba, 'incorrecta')).status);
assert.equal(fallos[4], 429);
assert.equal(fallos[5], 429);
console.log(estados.join('\n'));
console.log(`6 intentos fallidos: ${fallos.join(', ')}`);
