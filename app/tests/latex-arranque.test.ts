import { expect, it, vi } from 'vitest';
import procesos from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
import { crearApp } from '../src/server/app.ts';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import {
  compilarLatex,
  estadoLatex,
  iniciarPreparacionLatex,
  paquetesFaltantesMiKTeX,
} from '../src/server/servicios/latex/index.ts';
import { muestraInspeccion } from '../src/server/servicios/latex/muestra.ts';

it('escucha mientras un motor lento se prepara y distingue el vencimiento de una compilación de usuario', async () => {
  const dir = await mkdtemp(join(APP_DIR, '../_temporales/latex-arranque-'));
  const liberar = join(dir, 'continuar');
  const repo = await RepositorioPGlite.abrir(dir);
  const app = await crearApp(repo);
  const comando = join(dir, 'xelatex-falso');
  vi.stubEnv('LATEX_MOTOR', 'xelatex');
  vi.stubEnv('LATEX_CMD', comando);
  vi.stubEnv('LATEX_TIEMPO_LIMITE_S', '0.2');
  const spawn = procesos.spawn;
  let inicioMotor!: () => void;
  const motorEnMarcha = new Promise<void>((resolve) => {
    inicioMotor = resolve;
  });
  let compilaciones = 0;
  const motor = vi.spyOn(procesos, 'spawn').mockImplementation((exe, args, options) => {
    if (exe !== comando) return spawn(exe, args, options);
    if (args.includes('--version'))
      return spawn(process.execPath, ['-e', 'console.log("XeTeX (TeX Live de prueba)")'], options);
    if (++compilaciones === 1) {
      const p = spawn(
        process.execPath,
        [
          '-e',
          `
        const fs = require('node:fs');
        console.log('Calentando');
        const timer = setInterval(() => {
          if (!fs.existsSync(${JSON.stringify(liberar)})) return;
          clearInterval(timer);
          fs.writeFileSync('main.pdf', '%PDF de prueba');
        }, 20);
      `,
        ],
        options,
      );
      p.stdout?.once('data', inicioMotor);
      return p;
    }
    return spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], options);
  });
  syncBuiltinESMExports();
  try {
    const base = await app.listen({ host: '127.0.0.1', port: 0 });
    await vi.waitFor(() => expect(estadoLatex().motor).toBe('TeX Live'), { timeout: 5000 });
    await motorEnMarcha;
    expect(
      (await fetch(base + '/api/ing/latex/estado', { headers: { connection: 'close' } })).status,
    ).toBe(401);
    expect(estadoLatex()).toMatchObject({ estado: 'preparando', motor: 'TeX Live' });
    const entrada = await muestraInspeccion();
    const temprano = await compilarLatex(entrada);
    expect(temprano.log).toContain(
      'LaTeX se está preparando por primera vez; reintente en unos minutos',
    );
    expect(temprano.log).not.toContain('Tiempo límite');
    expect(temprano.pdf).toBeUndefined();
    expect(estadoLatex().estado).toBe('preparando');
    await writeFile(liberar, '');
    await iniciarPreparacionLatex();
    expect(estadoLatex()).toMatchObject({ estado: 'listo', version: 'XeTeX (TeX Live de prueba)' });
    const posterior = await compilarLatex(entrada);
    expect(posterior.log).toContain('Tiempo límite de compilación LaTeX');
    expect(posterior.log).not.toContain('reintente');
  } finally {
    await writeFile(liberar, '');
    await iniciarPreparacionLatex();
    motor.mockRestore();
    syncBuiltinESMExports();
    vi.unstubAllEnvs();
    await app.close();
    await repo.cerrar();
    await rm(dir, { recursive: true, force: true });
  }
}, 90_000);

it('extrae el nombre del paquete y el archivo faltante del diagnóstico de MiKTeX', () => {
  expect(
    paquetesFaltantesMiKTeX(
      [
        'Sorry, but xelatex did not succeed.',
        '  package: tex-gyre',
        "The required file 'texgyre.sty' is missing.",
        "! LaTeX Error: File `texgyre.sty' not found.",
      ].join('\n'),
    ),
  ).toEqual(['tex-gyre', 'texgyre.sty']);
});
