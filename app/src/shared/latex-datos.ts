import { evaluarMedicion } from './evaluacion.ts';
import { etiquetaEstadoActividad } from './etiquetas.ts';
import type { EsquemaV2, RespuestasV2 } from './modelo.ts';
import type { PortadaRender } from './portada.ts';
import { rotuloInstancia } from './multiactividad.ts';
import { camposDe, type Esquema, type Respuestas } from './modelo.ts';
import { textoRespuesta, textoCriterio } from './formato.ts';
import { formatearFechaSistema, nombresSistema, type DatosSistema } from './datos-sistema.ts';
export function escaparLatex(valor: string) {
  const especiales: Record<string, string> = {
    '\\': '\\textbackslash{}',
    '{': '\\{',
    '}': '\\}',
    $: '\\$',
    '&': '\\&',
    '#': '\\#',
    '^': '\\textasciicircum{}',
    _: '\\_',
    '%': '\\%',
    '~': '\\textasciitilde{}',
  };
  return valor
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/[\\{}$&#^_%~\n\t]/g, (c) =>
      c === '\n' ? '\\newline{}' : c === '\t' ? ' ' : especiales[c],
    );
}
export function generarDatos(
  esquema: Esquema,
  respuestas: Respuestas,
  fotos: Record<string, string[]> = {},
  sistema: DatosSistema = {},
  multi?: { esquema: EsquemaV2; respuestas: RespuestasV2 },
  portada: PortadaRender = {},
) {
  const def = (id: string, valor: string) => `\\bitacora@def{${id}}{${valor}}`;
  const datos = camposDe(esquema)
    .map((c) => {
      if (!/^[a-z][a-z0-9_]{1,47}(?:\.[a-z][a-z0-9_]{1,47})?$/.test(c.id))
        throw new Error('Identificador inválido');
      const r = respuestas[c.id];
      if (c.tipo === 'foto') {
        const rutas = fotos[c.id] ?? [];
        if (rutas.some((p) => !/^fotos\/[a-z0-9.-]+$/.test(p)))
          throw new Error('Ruta de foto inválida');
        return [
          def(c.id, '\\bitacoravacio'),
          def(c.id + '@cantidad', String(rutas.length)),
          ...rutas.map((p, i) => def(c.id + '@foto@' + (i + 1), p)),
        ].join('\n');
      }
      const valor =
        !r || r.estado === 'vacio' ? '\\bitacoravacio' : escaparLatex(textoRespuesta(c, r, false));
      const unidad = c.tipo === 'numero' && c.unidad ? escaparLatex(c.unidad) : '';
      return [
        def(c.id, valor + (r?.estado === 'valor' && unidad ? '~' + unidad : '')),
        def(c.id + '@sinunidad', valor),
        def(c.id + '@unidad', unidad),
      ].join('\n');
    })
    .join('\n');
  return (
    datos +
    generarDatosV2(multi, fotos, portada) +
    '\n' +
    Object.keys(nombresSistema)
      .map((id) => def('orden@' + id, escaparLatex(sistema[id as keyof DatosSistema] ?? '—')))
      .join('\n')
  );
}

export function generarDatosV2(
  multi: { esquema: EsquemaV2; respuestas: RespuestasV2 } | undefined,
  fotos: Record<string, string[]>,
  portada: PortadaRender = {},
) {
  const out: string[] = [];
  const def = (k: string, v: string) => out.push(`\\bitacora@def{${k}}{${v}}`);
  const esc = escaparLatex;
  const fecha = (v: string) => {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : formatearFechaSistema(d.toISOString());
  };
  const todas: number[] = [];
  const indice: string[] = [];
  const anexos: string[] = [];
  let n = 0;
  for (const a of multi?.esquema.actividades ?? []) {
    const lista: number[] = [];
    for (const i of [...(multi!.respuestas.actividades[a.id] ?? [])].sort(
      (x, y) => x.orden - y.orden,
    )) {
      const num = ++n;
      lista.push(num);
      todas.push(num);
      const pref = `ac@${num}@`;
      const titulo = rotuloInstancia(a, i);
      const estado = etiquetaEstadoActividad(i.estado);
      def(pref + 'titulo', esc(titulo));
      def(pref + 'numero', String(num));
      def(pref + 'estado', esc(estado));
      def(pref + 'estadoid', i.estado ?? 'pendiente');
      def(pref + 'motivo', i.estado === 'no_realizada' ? esc(i.motivo ?? '—') : '');
      indice.push(`${num} & ${esc(titulo)} & ${esc(estado)} \\\\`);
      for (const c of a.campos) {
        const r = i.campos[c.id];
        const key = pref + c.id;
        if (c.tipo === 'foto') {
          const rutas = fotos[`${a.id}/${i.instanciaId}/${c.id}`] ?? [];
          def(key, '\\bitacoravacio');
          def(key + '@cantidad', String(rutas.length));
          rutas.forEach((ruta, j) => def(key + '@foto@' + (j + 1), ruta));
          const imagen = (ruta: string) =>
            `\\includegraphics[width=.46\\linewidth,height=42mm,keepaspectratio]{${ruta}}`;
          const filas = [];
          for (let j = 0; j < Math.min(4, rutas.length); j += 2)
            filas.push(
              imagen(rutas[j]) + ' & ' + (rutas[j + 1] ? imagen(rutas[j + 1]) : '') + ' \\\\',
            );
          def(
            key + '@grilla',
            rutas.length
              ? '\\begin{minipage}{\\linewidth}\\textbf{Fotografías}\\par\\begin{tabular}{cc}' +
                  filas.join('\n') +
                  '\\end{tabular}\\end{minipage}' +
                  (rutas.length > 4 ? `\\par Fotos 5--${rutas.length} en Anexo` : '')
              : '',
          );
          if (rutas.length > 4)
            anexos.push(
              `\\par\\textbf{${num}. ${esc(titulo)} — ${esc(c.etiqueta)}}` +
                rutas
                  .slice(4)
                  .map((ruta, j) => `\\par Foto ${j + 5}\\par ` + imagen(ruta))
                  .join(''),
            );
        } else {
          const valor =
            !r || r.estado === 'vacio'
              ? c.id === 'observaciones'
                ? 'sin observaciones'
                : '\\bitacoravacio'
              : esc(textoRespuesta(c, r, false));
          const unidad = c.tipo === 'numero' ? esc(c.unidad ?? '') : '';
          def(key, valor + (r?.estado === 'valor' && unidad ? '~' + unidad : ''));
          def(key + '@criterio', esc(textoCriterio(c)));
          def(key + '@unidad', unidad);
          def(key + '@sinunidad', valor);
          def(
            key + '@evaluacion',
            evaluarMedicion(c, i.estado === 'no_aplica' ? { estado: 'no_aplica' } : r),
          );
        }
      }
    }
    def('lista@' + a.id, lista.join(','));
  }
  def('lista@todas', todas.join(','));
  def(
    'indice',
    '\\begin{tabular}{rll}N.º & Actividad & Estado \\\\ ' + indice.join('\n') + '\\end{tabular}',
  );
  def('anexos', anexos.join('\n'));
  def(
    'revisiones',
    '\\begin{tabular}{p{.09\\linewidth}p{.22\\linewidth}p{.17\\linewidth}p{.17\\linewidth}p{.17\\linewidth}}Versión & Fecha & Elaboró / Firma & Revisó / Firma & Aprobó / Firma \\\\ ' +
      (portada.revisiones ?? [])
        .map(
          (r) =>
            `${r.version} & ${esc(fecha(r.fecha))} & ${esc(r.elaboro)}\\par\\vspace{8mm}\\hrulefill & ${esc(r.reviso)}\\par\\vspace{8mm}\\hrulefill & ${esc(r.aprobo ?? 'Pendiente')}\\par ${r.aprobado_en ? esc(fecha(r.aprobado_en)) : 'Pendiente'}\\par\\vspace{8mm}\\hrulefill \\\\ [12mm]`,
        )
        .join('\n') +
      '\\end{tabular}',
  );
  const revision = portada.revisiones?.at(-1);
  def(
    'estadoinforme',
    esc(
      `Versión ${revision?.version ?? 1} — ${revision?.aprobado_en ? 'Aprobado' : 'Pendiente de aprobación'}`,
    ),
  );
  def('logo', portada.logo ? (portada.logo[0] === 0xff ? 'logo.jpg' : 'logo.png') : '');
  return '\n' + out.join('\n') + '\n';
}
