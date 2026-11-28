import type { Campo, Respuesta } from './modelo.ts';
/** Evaluación única de mediciones; cero y negativos son valores presentes. */
export function evaluarMedicion(
  c: Campo,
  r?: Respuesta,
): 'Sin dato' | '—' | 'Dentro' | 'Fuera' | 'No aplica' {
  if (r?.estado === 'no_aplica') return 'No aplica';
  if (!r || r.estado !== 'valor' || r.valor === '') return 'Sin dato';
  if (c.tipo !== 'numero' || (c.min === undefined && c.max === undefined)) return '—';
  if (typeof r.valor !== 'number' || !Number.isFinite(r.valor)) return 'Sin dato';
  return (c.min !== undefined && r.valor < c.min) || (c.max !== undefined && r.valor > c.max)
    ? 'Fuera'
    : 'Dentro';
}
