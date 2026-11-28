import type { Campo } from './modelo.ts';
export const nombresSistema = {
  empresa_nombre: 'Empresa',
  empresa_logo: 'Logo',
  empresa_direccion: 'Dirección empresa',
  cliente: 'Cliente',
  planta: 'Planta',
  equipos: 'Equipos',
  responsable_revision: 'Responsable revisión',
  informe_version: 'Versión informe',
  aprobo: 'Aprobó',
  aprobado_en: 'Fecha aprobación',
  total_actividades: 'Total actividades',
  actividades_realizadas: 'Actividades realizadas',
  ot_codigo: 'Código OT',
  ot_titulo: 'Título OT',
  ot_equipo: 'Equipo OT',
  ot_ubicacion: 'Ubicación OT',
  tecnico_nombre: 'Técnico',
  ingeniero_nombre: 'Ingeniero',
  fecha_entrega: 'Fecha de entrega',
  fecha_generacion: 'Fecha de generación',
  publicacion: 'Publicación y versiones',
} as const;
export type DatosSistema = Partial<Record<keyof typeof nombresSistema, string>>;
export const esDatoSistema = (id: string) => Object.hasOwn(nombresSistema, id);
export const camposSistema: Campo[] = Object.entries(nombresSistema).map(([id, etiqueta]) => ({
  id: 'sistema:' + id,
  etiqueta,
  tipo: 'texto',
  obligatorio: false,
  uso: 'informe',
}));

export function formatearFechaSistema(valor: string, zona = 'America/Santiago') {
  if (!valor || Number.isNaN(Date.parse(valor))) return valor || '—';
  const partes = new Intl.DateTimeFormat('es-CL', {
    timeZone: zona,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(valor));
  const p = (t: string) => partes.find((x) => x.type === t)?.value;
  return `${p('day')}-${p('month')}-${p('year')} ${p('hour')}:${p('minute')}`;
}
export function formatearSistema(sistema: DatosSistema, zona = 'America/Santiago'): DatosSistema {
  return {
    ...sistema,
    ...Object.fromEntries(
      ['fecha_entrega', 'fecha_generacion', 'aprobado_en']
        .filter((k) => sistema[k as keyof DatosSistema])
        .map((k) => [k, formatearFechaSistema(sistema[k as keyof DatosSistema]!, zona)]),
    ),
  };
}
