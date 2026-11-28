import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { APP_DIR } from '../src/server/config.ts';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
const temporal = join(APP_DIR, '_temporales');
await mkdir(temporal, { recursive: true });
const data = await mkdtemp(join(temporal, 'siembra-cli-'));
let credenciales;
for (let i = 0; i < 2; i++) {
  const r = spawnSync(process.execPath, ['scripts/sembrar-demo.ts', '--con-ejemplo'], {
    cwd: APP_DIR,
    env: { ...process.env, DATA_DIR: data, TEMP: temporal, TMP: temporal },
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(r.status, 0, r.stderr);
  const texto = await readFile(join(data, 'credenciales-demo.txt'), 'utf8');
  if (i === 0) credenciales = texto;
  else assert.equal(texto, credenciales);
}
const repo = await RepositorioPGlite.abrir(data);
try {
  for (const [tabla, total] of [
    ['usuarios', 2],
    ['publicaciones', 1],
    ['ordenes', 1],
    ['ejecuciones', 1],
    ['archivos', 1],
  ]) {
    const [{ n }] = await repo.consultar(`SELECT count(*)::int AS n FROM ${tabla}`);
    assert.equal(n, total);
  }
  const [{ codigo, titulo, nombre_usuario }] = await repo.consultar(
    'SELECT o.codigo,o.titulo,u.nombre_usuario FROM ordenes o JOIN usuarios u ON u.id=o.tecnico_id',
  );
  assert.equal(codigo, 'OT-125');
  assert.equal(nombre_usuario, 'ltecnico');
  const resultado = {
    ejecucionesCLI: 2,
    cuentas: 2,
    publicaciones: 1,
    ordenes: 1,
    codigo,
    titulo,
    tecnico: nombre_usuario,
    credencialesConservadas: true,
  };
  const evidencia = join(APP_DIR, '../_temporales/evidencias/inc3');
  await mkdir(evidencia, { recursive: true });
  await writeFile(join(evidencia, 'siembra-demo.json'), JSON.stringify(resultado, null, 2) + '\n');
  console.log(
    'Siembra CLI: dos ejecuciones, 2 cuentas, 1 publicación, 1 OT-125 asignada a ltecnico; sin duplicados y credenciales conservadas.',
  );
} finally {
  await repo.cerrar();
}
