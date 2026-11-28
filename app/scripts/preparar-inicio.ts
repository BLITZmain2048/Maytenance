import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { dataDir } from '../src/server/config.ts';
import { spawnSync } from 'node:child_process';
const repo = await RepositorioPGlite.abrir(dataDir());
let vacio = false;
try {
  vacio = (await repo.consultar('SELECT id FROM usuarios LIMIT 1')).length === 0;
} finally {
  await repo.cerrar();
}
if (vacio) {
  const p = spawnSync(
    process.execPath,
    ['scripts/sembrar-demo.ts', '--con-ejemplo', '--sin-latex'],
    {
      stdio: 'inherit',
      windowsHide: true,
    },
  );
  process.exitCode = p.status ?? 1;
}
