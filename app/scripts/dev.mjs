import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const hijos = [['--watch', 'src/server/index.ts'], ['node_modules/vite/bin/vite.js']].map((args) =>
  spawn(process.execPath, args, { cwd, stdio: 'inherit', env: process.env }),
);
let cerrando = false;
function cerrar() {
  if (cerrando) return;
  cerrando = true;
  for (const hijo of hijos) hijo.kill();
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, cerrar);
for (const hijo of hijos) hijo.on('exit', cerrar);
