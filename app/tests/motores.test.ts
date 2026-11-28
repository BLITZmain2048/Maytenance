import { it, expect, vi } from 'vitest';
import {
  buscarMotor,
  argumentosMotor,
  CACHE_TECTONIC,
} from '../src/server/servicios/latex/motor.ts';
import { entornoLatex } from '../src/server/servicios/latex/index.ts';
import { paquetesNoAprobados } from '../src/shared/paquetes-latex.ts';
import { APP_DIR } from '../src/server/config.ts';
it('prioridad interna y motor elegido', async () => {
  const probar = vi.fn(async () => ({ codigo: 0, log: 'Tectonic 0.17' }));
  expect((await buscarMotor(probar, { LATEX_CMD: 'xelatex' }))?.comando).toContain('.herramientas');
  expect(probar).toHaveBeenCalledTimes(1);
  expect((await buscarMotor(probar, { LATEX_MOTOR: 'xelatex' }))?.tipo).toBe('xelatex');
  await expect(buscarMotor(probar, { LATEX_MOTOR: 'incorrecto' })).rejects.toThrow('LATEX_MOTOR');
});
it('ejecutables falsos ausentes y fallback', async () => {
  const probar = vi.fn(async (comando: string) => ({
    codigo: comando === 'xelatex' ? 0 : 1,
    log: 'TeX Live',
  }));
  expect((await buscarMotor(probar, {}))?.tipo).toBe('xelatex');
  expect(probar.mock.calls.map(([comando]) => comando)).toEqual([
    expect.stringContaining('.herramientas'),
    'xelatex',
  ]);
  expect(await buscarMotor(probar, { LATEX_MOTOR: 'tectonic' })).toBeNull();
});
it('CLI y entorno de cache', () => {
  expect(argumentosMotor({ comando: 'tectonic', tipo: 'tectonic', miktex: false })).toEqual([
    '--untrusted',
    '-C',
    '--keep-logs',
    '--outdir',
    '.',
    'main.tex',
  ]);
  expect(entornoLatex(APP_DIR).TECTONIC_CACHE_DIR).toBe(CACHE_TECTONIC);
  expect(entornoLatex(APP_DIR).TECTONIC_UNTRUSTED_MODE).toBe('1');
});
it('paquetes, clases, opciones, listas, comentarios y escapes', () => {
  for (const cmd of ['usepackage', 'RequirePackage', 'documentclass'])
    expect(paquetesNoAprobados('\\' + cmd + '[a4paper]{ajeno}')[0].mensaje).toContain(
      'Paquete no aprobado: ajeno.',
    );
  expect(paquetesNoAprobados('\\usepackage{array, ajeno}')).toHaveLength(1);
  expect(paquetesNoAprobados('%\\usepackage{ajeno}\n\\\\usepackage{ajeno}')).toEqual([]);
  expect(paquetesNoAprobados('\\documentclass{article}\\usepackage{bitacora}')).toEqual([]);
  expect(paquetesNoAprobados('\\usepackage{%comentario\n ajeno}')).toHaveLength(1);
});
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ejecutar, compilarLatex } from '../src/server/servicios/latex/index.ts';
it('detecta un ejecutable falso real colocado en la ruta interna', async () => {
  const dir = await mkdtemp(join(APP_DIR, '../_temporales/motor-falso-'));
  try {
    const carpeta = join(dir, '.herramientas/tectonic');
    await mkdir(carpeta, { recursive: true });
    const exe = join(carpeta, process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');
    await copyFile(process.execPath, exe);
    const motor = await buscarMotor((c) => ejecutar(c, ['--version'], dir), {}, dir);
    expect(motor?.comando).toBe(exe);
    expect(motor?.tipo).toBe('tectonic');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 180000);
it('rechaza paquetes en fuente y recurso antes de detectar el motor', async () => {
  const fuente =
    '\\documentclass{article}\\usepackage{bitacora}\\begin{document}Prueba\\end{document}';
  const entrada = {
    fuente,
    esquema: { pasos: [] },
    respuestas: {},
    leerFoto: async () => new Uint8Array(),
  };
  for (const e of [
    { ...entrada, fuente: '\\usepackage{ajeno}' },
    { ...entrada, recursos: { 'extra.tex': Buffer.from('\\RequirePackage{ajeno}') } },
  ]) {
    const r = await compilarLatex(e);
    expect(r.estado).toBe('error');
    expect(r.mensajes.some((m) => m.mensaje.startsWith('Paquete no aprobado: ajeno.'))).toBe(true);
  }
});
it('el proceso recibe las variables de Tectonic', async () => {
  const r = await ejecutar(
    process.execPath,
    [
      '-e',
      'console.log(JSON.stringify([process.env.TECTONIC_CACHE_DIR,process.env.TECTONIC_UNTRUSTED_MODE]))',
    ],
    APP_DIR,
    30000,
  );
  expect(r.codigo).toBe(0);
  expect(JSON.parse(r.log)).toEqual([CACHE_TECTONIC, '1']);
});
