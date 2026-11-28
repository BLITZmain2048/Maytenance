import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const salida = resolve(cwd, '../_temporales/evidencias/inc3');
const temporal = resolve(cwd, '../_temporales/inc3-verificacion');
await mkdir(salida, { recursive: true });
await mkdir(temporal, { recursive: true });
const comandos = [
  [
    'node_modules/prettier/bin/prettier.cjs',
    '--check',
    'src',
    'tests',
    'scripts',
    'tools',
    'migrations/*.ts',
  ],
  ['node_modules/typescript/bin/tsc', '--noEmit'],
  ['node_modules/vitest/vitest.mjs', 'run'],
  ['node_modules/vite/bin/vite.js', 'build'],
  ['scripts/e2e-pdf.mjs'],
];
let registro = 'Verificación Incremento 3 · ' + new Date().toISOString() + '\n';
const resultados = [];
for (const args of comandos) {
  const nombre = 'node ' + args.join(' ');
  console.log('\n$ ' + nombre);
  const hijo = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, TEMP: temporal, TMP: temporal },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salidaComando = '';
  hijo.stdout.on('data', (b) => {
    process.stdout.write(b);
    salidaComando += b;
  });
  hijo.stderr.on('data', (b) => {
    process.stderr.write(b);
    salidaComando += b;
  });
  const codigo = await new Promise((resolve, reject) => {
    hijo.on('error', reject);
    hijo.on('exit', resolve);
  });
  resultados.push({ comando: nombre, codigo });
  registro += '\n$ ' + nombre + '\n' + salidaComando + '\nCódigo de salida: ' + codigo + '\n';
  await writeFile(join(salida, 'verificacion-comandos.txt'), registro);
  await writeFile(
    join(salida, 'verificacion-comandos.json'),
    JSON.stringify(resultados, null, 2) + '\n',
  );
  if (codigo !== 0) {
    process.exitCode = 1;
    break;
  }
}
