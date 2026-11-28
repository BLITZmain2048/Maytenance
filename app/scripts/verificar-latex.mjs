import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import catalogo from '../assets/ejemplos/catalogo.json' with { type: 'json' };
import { APP_DIR } from '../src/server/config.ts';
import {
  calentarLatex,
  compilarLatex,
  detectarMotor,
} from '../src/server/servicios/latex/index.ts';
import { muestraInspeccion } from '../src/server/servicios/latex/muestra.ts';
import { cargarEjemplo } from './cargar-ejemplo.ts';

async function verificarLatex() {
  const destino = join(APP_DIR, '../_temporales/verificar-latex');
  await mkdir(destino, { recursive: true });
  const ejemplos = [
    { id: 'ejemplo-latex', entrada: muestraInspeccion },
    ...catalogo.map(({ id }) => ({
      id,
      entrada: async () => {
        const { entrada, fuente, recursos } = await cargarEjemplo(id);
        return { ...entrada, fuente, recursos };
      },
    })),
  ];
  await rm(join(destino, 'calentamiento.log'), { force: true });
  for (const { id } of ejemplos) {
    await rm(join(destino, id + '.pdf'), { force: true });
    await rm(join(destino, id + '.log'), { force: true });
  }

  const inicio = performance.now();
  const motor = await detectarMotor();
  if (!motor) throw new Error('Motor: ninguno. No hay motor LaTeX disponible');
  console.log(`Motor: ${motor.nombre}\nVersión: ${motor.version}`);
  let fallos = 0;
  async function paso(nombre, compilar, archivo) {
    const inicio = performance.now();
    let error = '';
    try {
      const r = await compilar();
      if (!r.pdf) {
        error =
          r.mensajes
            .filter((m) => m.tipo === 'Error')
            .map((m) => m.mensaje)
            .join(' · ') || 'El motor no produjo un PDF utilizable';
        await writeFile(
          join(destino, nombre.startsWith('Calentamiento') ? 'calentamiento.log' : nombre + '.log'),
          r.log,
        );
      } else if (archivo) await writeFile(join(destino, archivo), r.pdf);
    } catch (e) {
      error = e.message;
    }
    if (error) fallos++;
    console.log(`${error ? 'FALLO' : 'OK'} — ${nombre} (${segundos(inicio)})`);
    if (error) console.error('  ' + error);
  }

  await paso('Calentamiento (límite 300 s)', () => calentarLatex(motor));
  for (const { id, entrada } of ejemplos)
    await paso(id, async () => compilarLatex(await entrada(), motor), id + '.pdf');
  const total = 1 + ejemplos.length;
  console.log(
    `${total - fallos}/${total} pasos OK, ${fallos} fallos (${segundos(inicio)}). PDF en ${destino}`,
  );
  return fallos === 0;
}

const segundos = (inicio) => ((performance.now() - inicio) / 1000).toFixed(2) + ' s';
try {
  if (!(await verificarLatex())) process.exitCode = 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
