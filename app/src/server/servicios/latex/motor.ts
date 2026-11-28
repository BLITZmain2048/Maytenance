import { basename, join } from 'node:path';
import { APP_DIR } from '../../config.ts';
export type Motor = { comando: string; tipo: 'xelatex' | 'tectonic'; miktex: boolean };
export type MotorDetectado = Motor & {
  nombre: 'Tectonic' | 'MiKTeX' | 'TeX Live' | 'XeLaTeX';
  version: string;
};
export const CACHE_TECTONIC = join(APP_DIR, '../.herramientas/tectonic/cache');
export async function buscarMotor(
  probar: (comando: string) => Promise<{ codigo: number; log: string }>,
  env: NodeJS.ProcessEnv = process.env,
  repo = join(APP_DIR, '..'),
): Promise<MotorDetectado | null> {
  const seleccion = env.LATEX_MOTOR ?? 'auto';
  if (!['auto', 'tectonic', 'xelatex'].includes(seleccion))
    throw new Error('LATEX_MOTOR inválido: use tectonic, xelatex o auto');
  const interno = join(
    repo,
    '.herramientas/tectonic',
    process.platform === 'win32' ? 'tectonic.exe' : 'tectonic',
  );
  const tipo = (cmd: string): Motor['tipo'] =>
    basename(cmd).toLowerCase().includes('tectonic') ? 'tectonic' : 'xelatex';
  const explicito = env.LATEX_CMD;
  const candidatos: { comando: string; tipo: Motor['tipo'] }[] = [];
  const agregar = (comando: string, t: Motor['tipo']) => candidatos.push({ comando, tipo: t });
  if (seleccion !== 'xelatex') agregar(interno, 'tectonic');
  if (explicito) {
    const t = tipo(explicito);
    if (seleccion === 'auto' || seleccion === t) agregar(explicito, t);
  } else {
    if (seleccion === 'tectonic') agregar('tectonic', 'tectonic');
    if (seleccion !== 'tectonic') {
      agregar('xelatex', 'xelatex');
      if (env.LOCALAPPDATA)
        agregar(join(env.LOCALAPPDATA, 'Programs/MiKTeX/miktex/bin/x64/xelatex.exe'), 'xelatex');
    }
  }
  for (const c of candidatos) {
    const r = await probar(c.comando);
    if (r.codigo === 0) {
      const miktex = c.tipo === 'xelatex' && /miktex/i.test(r.log + c.comando);
      const nombre =
        c.tipo === 'tectonic'
          ? 'Tectonic'
          : miktex
            ? 'MiKTeX'
            : /TeX Live/i.test(r.log)
              ? 'TeX Live'
              : 'XeLaTeX';
      return { ...c, miktex, nombre, version: r.log.trim().split(/\r?\n/, 1)[0] };
    }
  }
  return null;
}
export function argumentosMotor(m: Motor) {
  return m.tipo === 'tectonic'
    ? ['--untrusted', '-C', '--keep-logs', '--outdir', '.', 'main.tex']
    : [
        '-no-shell-escape',
        '-halt-on-error',
        '-interaction=nonstopmode',
        '-file-line-error',
        ...(m.miktex ? ['--disable-installer'] : []),
        'main.tex',
      ];
}
