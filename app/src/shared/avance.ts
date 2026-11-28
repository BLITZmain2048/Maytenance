import { respuestaValida } from './formularios.ts';
import {
  camposDe,
  type Esquema,
  type EsquemaV2,
  type Respuestas,
  type RespuestasV2,
} from './modelo.ts';

export function avanceV2(esquema: EsquemaV2, respuestas: RespuestasV2 | null) {
  let hechas = 0;
  let total = 0;
  for (const actividad of esquema.actividades) {
    const instancias = respuestas?.actividades[actividad.id] ?? [];
    total += Math.max(
      instancias.length,
      actividad.tipo === 'fija' ? 1 : (actividad.repeticion?.min ?? 0),
    );
    hechas += instancias.filter(
      (i) =>
        (i.estado === 'no_aplica' && actividad.permiteNoAplica) ||
        (i.estado === 'no_realizada' && i.motivo?.trim()) ||
        (i.estado === 'realizada' &&
          actividad.campos.every(
            (c) => c.tipo === 'instruccion' || respuestaValida(c, i.campos[c.id]),
          )),
    ).length;
  }
  return { hechas, total, unidad: 'actividades' };
}

export function avanceV1(esquema: Esquema, respuestas: Respuestas) {
  const campos = camposDe(esquema).filter((c) => c.obligatorio && c.tipo !== 'instruccion');
  return {
    hechas: campos.filter((c) => respuestaValida(c, respuestas[c.id])).length,
    total: campos.length,
    unidad: 'campos obligatorios',
  };
}
