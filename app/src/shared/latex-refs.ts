import { paquetesNoAprobados } from './paquetes-latex.ts';
import { camposDe, type EsquemaV2, type Esquema, type Vinculo } from './modelo.ts';
import { esDatoSistema } from './datos-sistema.ts';
export type MensajeLatex = {
  tipo: 'Error' | 'Advertencia' | 'Información';
  mensaje: string;
  linea: number;
  columna: number;
  archivo?: string;
};
export type ReferenciaLatex = {
  ref: 'campo' | 'campounidad' | 'camposinunidad' | 'foto' | 'fotos' | 'orden';
  id: string;
  linea: number;
  columna: number;
};
// Scanner de comandos y grupos balanceados. Los comentarios se reemplazan sin mover posiciones.
export function analizarLatex(fuente: string, esquema: Esquema, multi?: EsquemaV2) {
  let limpio = '';
  for (let i = 0; i < fuente.length; i++) {
    if (fuente[i] === '\\') {
      limpio += fuente[i];
      if (i + 1 < fuente.length) limpio += fuente[++i];
    } else if (fuente[i] === '%') {
      while (i < fuente.length && fuente[i] !== '\n') {
        limpio += ' ';
        i++;
      }
      if (i < fuente.length) limpio += '\n';
    } else limpio += fuente[i];
  }
  const referencias: ReferenciaLatex[] = [],
    mensajes: MensajeLatex[] = paquetesNoAprobados(fuente);
  const ambitos: { inicio: number; fin: number; actividad: string }[] = [];
  const actividades =
    multi?.actividades ??
    esquema.pasos
      .filter((p) => p.campos.some((c) => c.id.startsWith(p.id + '.')))
      .map((p) => ({
        id: p.id,
        campos: p.campos.map((c) => ({ ...c, id: c.id.slice(p.id.length + 1) })),
      }));
  let paquete = false;
  const alineaciones: string[] = [];
  // Grupos usan profundidad explícita para admitir llaves anidadas.
  function leer(pos: number, abre = '{', cierra = '}') {
    while (pos < limpio.length && /\s/.test(limpio[pos])) pos++;
    if (limpio[pos] !== abre) return null;
    let nivel = 1;
    const inicio = ++pos;
    for (; pos < limpio.length; pos++) {
      if (limpio[pos] === '\\') {
        pos++;
        continue;
      }
      if (limpio[pos] === abre) nivel++;
      if (limpio[pos] === cierra && --nivel === 0)
        return { valor: limpio.slice(inicio, pos), fin: pos + 1 };
    }
    return null;
  }
  for (let i = 0; i < limpio.length; i++) {
    if (limpio[i] !== '\\') continue;
    const inicio = i++;
    let comando = '';
    while (i < limpio.length && /[a-zA-Z]/.test(limpio[i])) comando += limpio[i++];
    if (!comando) continue;
    const linea = limpio.slice(0, inicio).split('\n').length;
    const columna = inicio - limpio.lastIndexOf('\n', inicio - 1);
    let pos = i;
    if (comando === 'begin' || comando === 'end') {
      const entorno = leer(pos)?.valor.trim();
      if (entorno && ['tabular', 'tabularx', 'longtable', 'array'].includes(entorno)) {
        if (comando === 'begin') alineaciones.push(entorno);
        else if (alineaciones.at(-1) === entorno) alineaciones.pop();
      }
    }
    if (comando === 'usepackage' || comando === 'foto') {
      const opt = leer(pos, '[', ']');
      if (opt) pos = opt.fin;
    }
    if (comando === 'usepackage') {
      const g = leer(pos);
      if (
        g?.valor
          .split(',')
          .map((x) => x.trim())
          .includes('bitacora')
      )
        paquete = true;
    }
    if (
      ['paracadaactividad', 'todasactividades', 'filasactividad', 'filastodasactividades'].includes(
        comando,
      )
    ) {
      if (alineaciones.length && ['paracadaactividad', 'todasactividades'].includes(comando))
        mensajes.push({
          tipo: 'Error',
          mensaje:
            'Bucle dentro de ' + alineaciones.at(-1) + ': use \\filasactividad para filas de tabla',
          linea,
          columna,
        });
      const act = ['paracadaactividad', 'filasactividad'].includes(comando) ? leer(pos) : null;
      const cuerpo = leer(act?.fin ?? pos);
      if (!cuerpo || (act && !actividades.some((a) => a.id === act.valor)))
        mensajes.push({ tipo: 'Error', mensaje: 'Actividad o cuerpo inexistente', linea, columna });
      else ambitos.push({ inicio: act?.fin ?? pos, fin: cuerpo.fin, actividad: act?.valor ?? '*' });
    }
    if (
      [
        'ac',
        'acunidad',
        'acsinunidad',
        'acevaluacion',
        'accriterio',
        'acfoto',
        'acfotos',
        'acgrilla',
        'actitulo',
        'acnumero',
        'acestado',
        'acmotivo',
        'siactividad',
      ].includes(comando)
    ) {
      const ambito = ambitos.filter((a) => a.inicio <= inicio && a.fin > inicio).at(-1);
      if (!ambito)
        mensajes.push({
          tipo: 'Error',
          mensaje: 'Referencia de actividad fuera de un recorrido',
          linea,
          columna,
        });
      else if (
        [
          'ac',
          'acunidad',
          'acsinunidad',
          'acevaluacion',
          'accriterio',
          'acfoto',
          'acfotos',
          'acgrilla',
        ].includes(comando)
      ) {
        const opt = comando === 'acfoto' ? leer(pos, '[', ']') : null;
        const campo = leer(opt?.fin ?? pos);
        if (['acfoto', 'acfotos'].includes(comando) && (!campo || !leer(campo.fin)))
          mensajes.push({
            tipo: 'Error',
            mensaje: 'Falta ancho de fotografía entre llaves',
            linea,
            columna,
          });
        const acts = actividades.filter(
          (a) => ambito.actividad === '*' || a.id === ambito.actividad,
        );
        let presentes = 0;
        for (const a of acts) {
          const c = a.campos.find((c) => c.id === campo?.valor);
          if (!c) continue;
          presentes++;
          const foto = ['acfoto', 'acfotos', 'acgrilla'].includes(comando);
          if ((c.tipo === 'foto') !== foto)
            mensajes.push({ tipo: 'Error', mensaje: 'Tipo incompatible: ' + c.id, linea, columna });
          referencias.push({
            id: a.id + '.' + c.id,
            ref: foto ? 'fotos' : 'campo',
            linea,
            columna,
          });
        }
        if (!presentes)
          mensajes.push({
            tipo: 'Error',
            mensaje: 'Campo de actividad inexistente: ' + campo?.valor,
            linea,
            columna,
          });
        else if (presentes < acts.length)
          mensajes.push({
            tipo: 'Advertencia',
            mensaje: 'El campo no existe en todas las actividades: ' + campo?.valor,
            linea,
            columna,
          });
      }
      i--;
      continue;
    }
    if (!['campo', 'campounidad', 'camposinunidad', 'foto', 'fotos', 'orden'].includes(comando)) {
      i--;
      continue;
    }
    const g = leer(pos);
    if (g) g.valor = g.valor.replace(/\s/g, '');
    if (!g || !/^[a-z][a-z0-9_]{1,47}(?:\.[a-z][a-z0-9_]{1,47})?$/.test(g.valor)) {
      mensajes.push({
        tipo: 'Error',
        mensaje: 'Referencia con identificador o llaves inválidos',
        linea,
        columna,
      });
      i--;
      continue;
    }
    referencias.push({ ref: comando as ReferenciaLatex['ref'], id: g.valor, linea, columna });
    if (comando.startsWith('foto') && !leer(g.fin))
      mensajes.push({
        tipo: 'Error',
        mensaje: 'Falta ancho de fotografía entre llaves',
        linea,
        columna,
      });
    i = g.fin - 1;
  }
  if (!paquete)
    mensajes.push({ tipo: 'Error', mensaje: 'Falta \\usepackage{bitacora}', linea: 1, columna: 1 });
  for (const r of referencias) {
    if (r.ref === 'orden') {
      if (!esDatoSistema(r.id))
        mensajes.push({
          tipo: 'Error',
          mensaje: 'Dato de sistema inexistente: ' + r.id,
          linea: r.linea,
          columna: r.columna,
        });
      continue;
    }
    const c = camposDe(esquema).find((c) => c.id === r.id);
    const error = !c
      ? 'Campo inexistente: ' + r.id
      : (c.tipo === 'foto') !== r.ref.startsWith('foto')
        ? 'Tipo incompatible: ' + r.id
        : '';
    if (error) mensajes.push({ tipo: 'Error', mensaje: error, linea: r.linea, columna: r.columna });
  }
  const vinculos: Vinculo[] = referencias.map((r) => ({
    campoId: r.ref === 'orden' ? 'sistema:' + r.id : r.id,
    destino: {
      tipo: 'latex',
      ref:
        r.ref === 'orden'
          ? 'orden'
          : r.ref.startsWith('foto')
            ? (r.ref as 'foto' | 'fotos')
            : 'campo',
      linea: r.linea,
    },
  }));
  for (const c of camposDe(esquema))
    if (c.uso === 'informe' && !referencias.some((r) => r.ref !== 'orden' && r.id === c.id))
      mensajes.push({ tipo: 'Error', mensaje: 'Sin destino: ' + c.id, linea: 1, columna: 1 });
  return { referencias, mensajes, vinculos };
}
