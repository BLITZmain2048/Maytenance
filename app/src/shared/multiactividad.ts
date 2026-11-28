import { etiquetaEstadoActividad } from './etiquetas.ts';
import { textoRespuesta } from './formato.ts';
import type {
  Actividad,
  Campo,
  Esquema,
  EsquemaV2,
  InstanciaActividad,
  Respuestas,
  RespuestasV2,
} from './modelo.ts';
import { respuestaValida, validarBorrador, validarEsquema } from './formularios.ts';

const idValido = /^[a-z][a-z0-9_]{1,47}$/;
const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const objeto = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

// UUID v8 determinista, local a la OT. No usa reloj, azar ni dependencias de servidor.
export function instanciaLegacyId(pasoId: string): string {
  const hex = [0, 1, 2, 3]
    .map((sal) => {
      let h = 2166136261 ^ sal;
      for (const c of pasoId) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      return (h >>> 0).toString(16).padStart(8, '0');
    })
    .join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export function convertirEsquemaV2(e: Esquema | EsquemaV2): EsquemaV2 {
  if ('formato' in e) return structuredClone(e);
  return {
    formato: 2,
    generales: [],
    cierre: [],
    actividades: e.pasos.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      tipo: 'fija',
      campos: structuredClone(p.campos),
      permiteNoAplica: false,
    })),
  };
}

export function convertirRespuestasV2(
  e: Esquema | EsquemaV2,
  r: Respuestas | RespuestasV2,
): RespuestasV2 {
  if (r.formato === 2) return structuredClone(r as RespuestasV2);
  if ('formato' in e) throw new Error('Las respuestas v1 requieren su esquema v1');
  const conocidas = new Set(e.pasos.flatMap((p) => p.campos.map((c) => c.id)));
  return {
    formato: 2,
    // Conserva también datos históricos que ya no figuren en el esquema.
    generales: structuredClone(
      Object.fromEntries(Object.entries(r).filter(([id]) => !conocidas.has(id))),
    ),
    cierre: {},
    actividades: Object.fromEntries(
      e.pasos.map((p) => [
        p.id,
        [
          {
            instanciaId: instanciaLegacyId(p.id),
            orden: 0,
            estado: 'realizada',
            campos: structuredClone(
              Object.fromEntries(
                p.campos.filter((c) => c.id in r).map((c) => [c.id, (r as Respuestas)[c.id]]),
              ),
            ),
          },
        ],
      ]),
    ),
  };
}

/** Adaptador exclusivo para el render histórico. Nunca aplana repeticiones silenciosamente. */
export function proyectarLegacy(
  e: EsquemaV2,
  r: RespuestasV2,
): { esquema: Esquema; respuestas: Respuestas } {
  if (
    e.generales.length ||
    e.cierre.length ||
    e.actividades.some((a) => a.tipo !== 'fija' || r.actividades[a.id]?.length !== 1)
  )
    throw new Error('El render histórico requiere actividades fijas convertidas de v1');
  const ids = e.actividades.flatMap((a) => a.campos.map((c) => c.id));
  if (new Set(ids).size !== ids.length)
    throw new Error('Referencias ambiguas en el render histórico');
  return {
    esquema: {
      pasos: e.actividades.map((a) => ({
        id: a.id,
        titulo: a.titulo,
        campos: structuredClone(a.campos),
      })),
    },
    respuestas: structuredClone(
      Object.assign(
        {},
        r.generales,
        ...e.actividades.map((a) => r.actividades[a.id][0].campos),
        r.cierre,
      ),
    ),
  };
}

export function validarEsquemaV2(e: EsquemaV2): string[] {
  if (
    !e ||
    e.formato !== 2 ||
    !Array.isArray(e.generales) ||
    !Array.isArray(e.cierre) ||
    !Array.isArray(e.actividades)
  )
    return ['Esquema v2 inválido'];
  const errores: string[] = [];
  const ids = new Set<string>();
  const validarCampos = (campos: Campo[], titulo: string) => {
    if (campos.some((c) => !objeto(c))) {
      errores.push(titulo + ': campo inválido');
      return;
    }
    errores.push(
      ...validarEsquema({ pasos: [{ id: 'validacion', titulo, campos }] }).map(
        (x) => `${titulo}: ${x}`,
      ),
    );
  };
  validarCampos([...e.generales, ...e.cierre], 'Generales / Cierre');
  for (const c of [...e.generales, ...e.cierre]) if (c) ids.add(c.id);
  for (const a of e.actividades) {
    if (!a || !idValido.test(a.id) || ids.has(a.id))
      errores.push('Identificador de actividad inválido o repetido');
    if (!a) continue;
    ids.add(a.id);
    if (
      typeof a.titulo !== 'string' ||
      !a.titulo.trim() ||
      !['fija', 'repetible'].includes(a.tipo) ||
      typeof a.permiteNoAplica !== 'boolean' ||
      !Array.isArray(a.campos)
    ) {
      errores.push('Actividad inválida: ' + a.id);
      continue;
    }
    validarCampos(a.campos, a.titulo);
    if (
      a.rotuloCampoId &&
      !a.campos.some(
        (c) => c && c.id === a.rotuloCampoId && ['texto', 'numero', 'seleccion'].includes(c.tipo),
      )
    )
      errores.push('Campo de rótulo inválido: ' + a.id);
    const rep = a.repeticion;
    if (
      a.tipo === 'repetible' &&
      (!rep ||
        !Number.isInteger(rep.min) ||
        rep.min < 0 ||
        typeof rep.rotulo !== 'string' ||
        !rep.rotulo.trim() ||
        (rep.max !== undefined && (!Number.isInteger(rep.max) || rep.max < rep.min)))
    )
      errores.push('Repetición inválida: ' + a.id);
    if (a.tipo === 'fija' && rep) errores.push('Una actividad fija no tiene repetición: ' + a.id);
  }
  // Los ids de actividad son únicos en todo el formulario, incluso frente a campos locales.
  for (const a of e.actividades)
    for (const c of Array.isArray(a?.campos) ? a.campos : [])
      if (c && e.actividades.some((otra) => otra?.id === c.id))
        errores.push('Identificador de actividad usado por campo: ' + c.id);
  return errores;
}

export function rotuloInstancia(a: Actividad, i: InstanciaActividad): string {
  const r = a.rotuloCampoId ? i.campos[a.rotuloCampoId] : undefined;
  const titulo = r?.estado === 'valor' && !Array.isArray(r.valor) ? String(r.valor).trim() : '';
  return (
    titulo ||
    (typeof i.titulo === 'string' ? i.titulo.trim() : '') ||
    (a.tipo === 'fija'
      ? a.titulo
      : (a.repeticion?.rotulo ?? '{n}').replaceAll('{n}', String(i.orden + 1)))
  );
}

/** Misma función para API y cliente. Borrador admite estados y campos pendientes. */
export function validarRespuestasV2(e: EsquemaV2, r: RespuestasV2, entrega = true): string[] {
  if (
    !objeto(r) ||
    r.formato !== 2 ||
    !objeto(r.generales) ||
    !objeto(r.cierre) ||
    !objeto(r.actividades)
  )
    return ['Respuestas v2 inválidas'];
  const errores: string[] = [];
  const validarCampos = (campos: Campo[], valores: Respuestas, grupo: string, exigir: boolean) => {
    errores.push(
      ...validarBorrador({ pasos: [{ id: 'validacion', titulo: grupo, campos }] }, valores).map(
        (id) => `${grupo}: respuesta inválida (${id})`,
      ),
    );
    if (exigir)
      for (const c of campos)
        if (c.tipo !== 'instruccion' && !respuestaValida(c, valores[c.id]))
          errores.push(`${grupo} · ${c.etiqueta}: falta valor válido`);
  };
  validarCampos(e.generales, r.generales, 'Generales', entrega);
  validarCampos(e.cierre, r.cierre, 'Cierre', entrega);
  for (const id of Object.keys(r.actividades))
    if (!e.actividades.some((a) => a.id === id)) errores.push('Actividad desconocida: ' + id);
  const ids = new Set<string>();
  for (const a of e.actividades) {
    const instancias = r.actividades[a.id] ?? [];
    if (!Array.isArray(instancias)) {
      errores.push('Instancias inválidas: ' + a.titulo);
      continue;
    }
    const min = a.tipo === 'fija' ? 1 : a.repeticion!.min;
    const max = a.tipo === 'fija' ? 1 : (a.repeticion!.max ?? Infinity);
    if ((entrega && instancias.length < min) || instancias.length > max)
      errores.push(
        `${a.titulo}: requiere entre ${min} y ${max === Infinity ? 'sin límite' : max} instancias`,
      );
    const ordenes = new Set<number>();
    for (const i of instancias) {
      if (
        !objeto(i) ||
        !uuidValido.test(i.instanciaId) ||
        ids.has(i.instanciaId) ||
        !Number.isInteger(i.orden) ||
        i.orden < 0 ||
        ordenes.has(i.orden) ||
        !objeto(i.campos)
      ) {
        errores.push('Instancia inválida: ' + a.titulo);
        continue;
      }
      ids.add(i.instanciaId);
      ordenes.add(i.orden);
      const grupo = a.tipo === 'fija' ? a.titulo : `${rotuloInstancia(a, i)} · ${a.titulo}`;
      if (i.estado === undefined) {
        if (entrega) errores.push(grupo + ': falta estado');
      } else if (!['realizada', 'no_realizada', 'no_aplica'].includes(i.estado))
        errores.push(grupo + ': estado inválido');
      if (i.estado === 'no_aplica' && !a.permiteNoAplica)
        errores.push(grupo + ': No aplica no permitido');
      if (
        entrega &&
        i.estado === 'no_realizada' &&
        (typeof i.motivo !== 'string' || !i.motivo.trim())
      )
        errores.push(grupo + ': falta motivo');
      if (i.titulo !== undefined && typeof i.titulo !== 'string')
        errores.push(a.titulo + ': título inválido');
      validarCampos(a.campos, i.campos, grupo, entrega && i.estado === 'realizada');
    }
  }
  return errores;
}

export type OperacionInstancia =
  | { tipo: 'agregar'; actividadId: string; instanciaId: string }
  | { tipo: 'eliminar'; actividadId: string; instanciaId: string }
  | { tipo: 'renombrar'; actividadId: string; instanciaId: string; titulo: string };

/** Reductor puro. El servidor debe autorizar la OT y envolverlo con idempotente(opId). */
export function aplicarOperacionInstancia(
  e: EsquemaV2,
  r: RespuestasV2,
  op: OperacionInstancia,
): { respuestas: RespuestasV2; fotosRetenidas: string[] } {
  const a = e.actividades.find((a) => a.id === op.actividadId);
  if (!a || a.tipo !== 'repetible' || !uuidValido.test(op.instanciaId))
    throw new Error('Operación de instancia inválida');
  const respuestas = structuredClone(r);
  const lista = respuestas.actividades[a.id] ?? [];
  const existente = lista.find((i) => i.instanciaId === op.instanciaId);
  const fotosRetenidas: string[] = [];
  if (!['agregar', 'eliminar', 'renombrar'].includes(op.tipo))
    throw new Error('Operación inválida');
  if (op.tipo === 'renombrar') {
    if (!existente || typeof op.titulo !== 'string' || !op.titulo.trim() || op.titulo.length > 200)
      throw new Error('Rótulo inválido');
    existente.titulo = op.titulo.trim();
  }
  if (op.tipo === 'agregar' && !existente) {
    if (Object.values(r.actividades).some((is) => is.some((i) => i.instanciaId === op.instanciaId)))
      throw new Error('Instancia pertenece a otra actividad');
    if (lista.length >= (a.repeticion?.max ?? Infinity))
      throw new Error('Máximo de repeticiones alcanzado');
    lista.push({
      instanciaId: op.instanciaId,
      orden: Math.max(-1, ...lista.map((i) => i.orden)) + 1,
      campos: {},
    });
  } else if (op.tipo === 'eliminar' && existente) {
    if (lista.length <= (a.repeticion?.min ?? 0))
      throw new Error('Mínimo de repeticiones requerido');
    for (const c of a.campos.filter((c) => c.tipo === 'foto')) {
      const v = existente.campos[c.id];
      if (v?.estado === 'valor' && Array.isArray(v.valor)) fotosRetenidas.push(...v.valor);
    }
    lista.splice(lista.indexOf(existente), 1);
  }
  respuestas.actividades[a.id] = lista;
  return { respuestas, fotosRetenidas };
}

export function iniciarRespuestasV2(e: EsquemaV2, uuid: () => string): RespuestasV2 {
  return {
    formato: 2,
    generales: {},
    cierre: {},
    actividades: Object.fromEntries(
      e.actividades.map((a) => [
        a.id,
        Array.from({ length: a.tipo === 'fija' ? 1 : a.repeticion!.min }, (_, orden) => ({
          instanciaId: uuid(),
          orden,
          campos: {},
        })),
      ]),
    ),
  };
}
export function posicionesV2(e: EsquemaV2, r: RespuestasV2) {
  return [
    ...e.generales.map((c) => ({
      actividad: 'generales',
      instancia: '',
      campo: c,
      respuesta: r.generales[c.id],
    })),
    ...e.actividades.flatMap((a) =>
      (r.actividades[a.id] ?? []).flatMap((i) =>
        a.campos.map((c) => ({
          actividad: a.id,
          instancia: i.instanciaId,
          campo: c,
          respuesta: i.campos[c.id],
        })),
      ),
    ),
    ...e.cierre.map((c) => ({
      actividad: 'cierre',
      instancia: '',
      campo: c,
      respuesta: r.cierre[c.id],
    })),
  ];
}

/** Vista de vinculación para las plantillas de la parte 1. Las secciones clonadas pertenecen a la parte 2. */
export function esquemaV2Vinculable(e: EsquemaV2): Esquema {
  const grupo = (id: string, titulo: string, campos: Campo[]) => ({
    id,
    titulo,
    campos: campos.map((c) => ({
      ...c,
      id: id + '.' + c.id,
      etiqueta: titulo + ' › ' + c.etiqueta,
    })),
  });
  return {
    pasos: [
      grupo('generales', 'Generales', e.generales),
      ...e.actividades.map((a) => grupo(a.id, a.titulo, a.campos)),
      grupo('cierre', 'Cierre', e.cierre),
    ],
  };
}
/** Representación explícita: cada valor lleva rótulo y estado, sin escoger solo la primera instancia. */
export function proyectarV2ParaRender(
  e: EsquemaV2,
  r: RespuestasV2,
): { esquema: Esquema; respuestas: Respuestas } {
  const esquema = esquemaV2Vinculable(e),
    respuestas: Respuestas = {};
  for (const c of e.generales)
    if (r.generales[c.id]) respuestas['generales.' + c.id] = structuredClone(r.generales[c.id]);
  for (const c of e.cierre)
    if (r.cierre[c.id]) respuestas['cierre.' + c.id] = structuredClone(r.cierre[c.id]);
  for (const a of e.actividades)
    for (const c of a.campos) {
      const id = a.id + '.' + c.id,
        instancias = [...(r.actividades[a.id] ?? [])].sort((x, y) => x.orden - y.orden);
      if (c.tipo === 'foto')
        respuestas[id] = {
          estado: 'valor',
          valor: instancias.flatMap((i) => {
            const v = i.campos[c.id];
            return v?.estado === 'valor' && Array.isArray(v.valor) ? v.valor : [];
          }),
        };
      else {
        const campo = esquema.pasos.find((p) => p.id === a.id)!.campos.find((c) => c.id === id)!;
        campo.tipo = 'texto_largo';
        campo.unidad = undefined;
        respuestas[id] = {
          estado: 'valor',
          valor: instancias
            .map(
              (i) =>
                rotuloInstancia(a, i) +
                ' · ' +
                etiquetaEstadoActividad(i.estado) +
                (i.motivo ? ' · ' + i.motivo : '') +
                ': ' +
                textoRespuesta(c, i.campos[c.id]),
            )
            .join('\n'),
        };
      }
    }
  return { esquema, respuestas };
}
