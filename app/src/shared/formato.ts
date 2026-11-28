import type { Campo, Respuestas } from './modelo.ts';
import { formatearDecimal } from './numeros.ts';
export function textoCriterio(c: Campo): string {
  const min = c.min === undefined ? undefined : formatearDecimal(c.min, c.minTexto);
  const max = c.max === undefined ? undefined : formatearDecimal(c.max, c.maxTexto);
  return min !== undefined && max !== undefined
    ? `${min} a ${max}`
    : min !== undefined
      ? `≥ ${min}`
      : max !== undefined
        ? `≤ ${max}`
        : '—';
}
export function textoRespuesta(c: Campo, r: Respuestas[string] | undefined, unidad = true): string {
  if (!r || r.estado === 'vacio') return '—';
  if (r.estado === 'no_aplica') return 'No aplica';
  if (c.tipo === 'numero')
    return (
      formatearDecimal(Number(r.valor), r.textoOriginal) +
      (unidad && c.unidad ? ' ' + c.unidad : '')
    );
  if (c.tipo === 'casilla') return r.valor ? 'Sí' : 'No';
  if (c.tipo === 'fecha')
    return new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(String(r.valor) + 'T12:00:00Z'),
    );
  return Array.isArray(r.valor) ? r.valor.join(', ') : String(r.valor);
}
