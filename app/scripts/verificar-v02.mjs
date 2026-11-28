import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
const app = fileURLToPath(new URL('..', import.meta.url)),
  repo = resolve(app, '..');
const evidencia = join(repo, '_temporales/evidencias/v02'),
  temporal = join(repo, '_temporales/verificacion-v02');
await mkdir(evidencia, { recursive: true });
await mkdir(temporal, { recursive: true });
const comandos = [
  [
    'prettier',
    [
      'node_modules/prettier/bin/prettier.cjs',
      '--check',
      'src',
      'tests',
      'scripts',
      'tools',
      'migrations/*.ts',
    ],
  ],
  ['tsc', ['node_modules/typescript/bin/tsc', '--noEmit']],
  ['vitest-1', ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=1']],
  ['vitest-2', ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=1']],
  ['build', ['scripts/build.mjs']],
  ...['pdf', 'offline', 'respaldo', 'multiactividad'].map((n) => [
    'e2e-' + n,
    ['scripts/e2e-' + n + '.mjs'],
  ]),
];
const resultados = [];
for (const [nombre, args] of comandos) {
  const inicio = Date.now();
  console.log('Ejecutando ' + nombre);
  const hijo = spawn(process.execPath, args, {
    cwd: app,
    windowsHide: true,
    env: { ...process.env, EVIDENCIAS_V02: '1', TEMP: temporal, TMP: temporal },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  hijo.stdout.on('data', (b) => (salida += b));
  hijo.stderr.on('data', (b) => (salida += b));
  const codigo = await new Promise((r, j) => {
    hijo.on('error', j);
    hijo.once('exit', r);
  });
  await writeFile(join(evidencia, nombre + '.log'), salida, 'utf8');
  resultados.push({ nombre, args, codigo, segundos: (Date.now() - inicio) / 1000 });
  await writeFile(
    join(evidencia, 'verificacion.json'),
    JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2),
    'utf8',
  );
  console.log(nombre + ': ' + codigo + ' (' + resultados.at(-1).segundos + ' s)');
  if (codigo !== 0) {
    console.error(salida);
    process.exitCode = 1;
    break;
  }
}
