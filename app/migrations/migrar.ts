import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { dataDir } from '../src/server/config.ts';
const repo = await RepositorioPGlite.abrir(dataDir());
try {
  console.log(
    await repo.consultar('SELECT nombre,aplicada_en FROM migraciones_aplicadas ORDER BY nombre'),
  );
} finally {
  await repo.cerrar();
}
