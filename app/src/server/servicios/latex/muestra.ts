import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../../config.ts';
import type { Esquema, Respuestas } from '../../../shared/modelo.ts';
import type { EntradaLatex } from './index.ts';

export async function muestraInspeccion(): Promise<EntradaLatex> {
  const ids = [
    'equipo_codigo',
    'estado_general',
    'temperatura_carcasa',
    'limpieza_ok',
    'fecha_inspeccion',
    'foto_placa',
    'foto_resultado',
    'observaciones',
  ];
  const esquema: Esquema = {
    pasos: [
      {
        id: 'demo',
        titulo: 'Inspección',
        campos: ids.map((id) => ({
          id,
          etiqueta: id,
          tipo: id.startsWith('foto')
            ? 'foto'
            : id === 'temperatura_carcasa'
              ? 'numero'
              : id === 'limpieza_ok'
                ? 'casilla'
                : id === 'fecha_inspeccion'
                  ? 'fecha'
                  : 'texto',
          unidad: id === 'temperatura_carcasa' ? '°C' : undefined,
          obligatorio: true,
          uso: 'informe',
        })),
      },
    ],
  };
  const respuestas: Respuestas = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        estado: 'valor' as const,
        valor: id.startsWith('foto')
          ? [id === 'foto_placa' ? 'placa-caracteristicas' : 'lectura-termografica']
          : id === 'temperatura_carcasa'
            ? 68.5
            : id === 'limpieza_ok'
              ? true
              : id === 'fecha_inspeccion'
                ? '2026-11-26'
                : 'M-204 · piñón % & _ # Ω',
      },
    ]),
  );
  return {
    fuente: await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_inspeccion.tex'), 'utf8'),
    esquema,
    respuestas,
    leerFoto: (id) => readFile(join(APP_DIR, 'assets/ejemplos/_comun', id + '.jpg')),
  };
}
