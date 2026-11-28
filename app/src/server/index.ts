import { APP_NAME } from '../web/config.ts';
import { RepositorioPGlite } from './repositorio.ts';
import { dataDir } from './config.ts';
import { crearApp } from './app.ts';
import { AlmacenLocal } from './almacen.ts';
import { estadoLatex, iniciarPreparacionLatex } from './servicios/latex/index.ts';
import { sembrarLatex } from '../../scripts/ejemplo-latex.ts';
const datos = dataDir();
const repo = await RepositorioPGlite.abrir(datos);
const app = await crearApp(repo, { estaticos: true });
let cerrando = false;
let siembra: Promise<void> | undefined;
app.addHook('onClose', async () => {
  cerrando = true;
  await siembra;
  await repo.cerrar();
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    void app.close();
  });
await app.listen({ port: Number(process.env.PORT || 8787), host: process.env.HOST || '127.0.0.1' });
console.log(`${APP_NAME} disponible en ${app.listeningOrigin}`);
if (process.argv.includes('--demo-latex') && process.env.NODE_ENV !== 'production')
  void iniciarPreparacionLatex().then(() => {
    if (cerrando || estadoLatex().estado !== 'listo') return;
    siembra = sembrarLatex({ repo, almacen: new AlmacenLocal(datos), ahora: Date.now }).catch(
      console.error,
    );
  });
