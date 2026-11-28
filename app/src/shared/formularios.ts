import { origenDecimalValido } from './numeros.ts';
import { evaluarMedicion } from './evaluacion.ts';
import { camposDe, type Campo, type Esquema, type Respuestas } from './modelo.ts';
export function proponerId(etiqueta: string) {
  let id = etiqueta
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(id)) id = 'campo_' + id;
  return (id.length < 2 ? id + '_1' : id).slice(0, 48);
}
export function validarEsquema(e: Esquema): string[] {
  if (!e || !Array.isArray(e.pasos) || !e.pasos.length) return ['Agrega al menos un paso'];
  const errores: string[] = [];
  const ids = new Set<string>();
  for (const paso of e.pasos) {
    if (!paso.id || !paso.titulo || !Array.isArray(paso.campos)) {
      errores.push('Paso inválido');
      continue;
    }
    for (const c of paso.campos) {
      if (!/^[a-z][a-z0-9_]{1,47}$/.test(c.id) || ids.has(c.id))
        errores.push('Identificador inválido o repetido: ' + c.id);
      ids.add(c.id);
      if (
        !c.etiqueta ||
        ![
          'instruccion',
          'texto',
          'texto_largo',
          'numero',
          'seleccion',
          'casilla',
          'fecha',
          'foto',
        ].includes(c.tipo) ||
        !['informe', 'operativo'].includes(c.uso)
      )
        errores.push('Campo inválido: ' + c.id);
      if (
        !origenDecimalValido(c.min, c.minTexto) ||
        !origenDecimalValido(c.max, c.maxTexto) ||
        (c.min !== undefined && !Number.isFinite(c.min)) ||
        (c.max !== undefined && !Number.isFinite(c.max)) ||
        (c.min !== undefined && c.max !== undefined && c.min > c.max)
      )
        errores.push('Criterio inválido: ' + c.id);
      if (c.tipo === 'seleccion' && (!c.opciones?.length || c.opciones.some((o) => !o.trim())))
        errores.push('Faltan opciones: ' + c.id);
      if (
        c.tipo === 'foto' &&
        c.fotos &&
        (!Number.isInteger(c.fotos.min) ||
          c.fotos.min < 0 ||
          (c.fotos.max !== undefined &&
            (!Number.isInteger(c.fotos.max) || c.fotos.max < Math.max(1, c.fotos.min))))
      )
        errores.push('Cantidad de fotos inválida: ' + c.id);
    }
  }
  return errores;
}
export function respuestaValida(c: Campo, r: Respuestas[string] | undefined): boolean {
  if (!r || r.estado === 'vacio') return !c.obligatorio;
  if (r.estado === 'no_aplica') return !!c.permiteNoAplica;
  if (r.estado !== 'valor') return false;
  const v = r.valor;
  switch (c.tipo) {
    case 'instruccion':
      return true;
    case 'numero':
      return typeof v === 'number' && Number.isFinite(v) && origenDecimalValido(v, r.textoOriginal);
    case 'casilla':
      return typeof v === 'boolean';
    case 'seleccion':
      return typeof v === 'string' && !!c.opciones?.includes(v);
    case 'fecha':
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
    case 'foto':
      return (
        Array.isArray(v) &&
        v.every((x) => typeof x === 'string') &&
        new Set(v).size === v.length &&
        v.length >= Math.max(c.obligatorio ? 1 : 0, c.fotos?.min ?? 0) &&
        v.length <= (c.fotos?.max ?? Infinity)
      );
    default:
      return typeof v === 'string' && (!c.obligatorio || v.trim().length > 0);
  }
}
export function validarRespuestas(e: Esquema, r: Respuestas): string[] {
  return camposDe(e)
    .filter((c) => c.tipo !== 'instruccion' && !respuestaValida(c, r[c.id]))
    .map((c) => c.etiqueta);
}
export function validarBorrador(e: Esquema, r: Respuestas): string[] {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['Respuestas inválidas'];
  const campos = camposDe(e);
  return Object.entries(r).flatMap(([id, v]) => {
    const c = campos.find((c) => c.id === id);
    if (!c || !v || !['valor', 'vacio', 'no_aplica'].includes(v.estado)) return [id];
    if (v.estado === 'vacio') return [];
    return respuestaValida(
      { ...c, obligatorio: false, fotos: c.fotos ? { ...c.fotos, min: 0 } : undefined },
      v,
    )
      ? []
      : [id];
  });
}
export function fueraDeCriterio(c: Campo, r: Respuestas[string] | undefined) {
  return evaluarMedicion(c, r) === 'Fuera';
}
