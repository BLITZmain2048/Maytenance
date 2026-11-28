import { RepositorioPGlite } from './repositorio.ts';
import { AlmacenLocal } from './almacen.ts';
import { dataDir } from './config.ts';
import { purgar } from './servicios/retencion.ts';
const repo = await RepositorioPGlite.abrir(dataDir());
try {
  console.log(await purgar({ repo, almacen: new AlmacenLocal(dataDir()), ahora: Date.now }));
} finally {
  await repo.cerrar();
}
