import { evaluarMedicion } from './evaluacion.ts';
import { etiquetaEstadoActividad } from './etiquetas.ts';
import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import { puntoAPdf } from './geometria.ts';
import { formatearFechaSistema } from './datos-sistema.ts';
import type { RenderPdfEntrada } from './render-pdf.ts';
import type { Campo, Zona, Pagina, Respuestas, InstanciaActividad } from './modelo.ts';
import { camposDe } from './modelo.ts';
import { rotuloInstancia } from './multiactividad.ts';
/** Expande páginas y referencias por instancia antes de aplicar la geometría v1. */
export async function prepararPdfV2(e: RenderPdfEntrada): Promise<RenderPdfEntrada> {
  const base = await PDFDocument.load(e.base),
    doc = await PDFDocument.create();
  const paginas: Pagina[] = [],
    zonas: Zona[] = [],
    campos: Campo[] = [],
    respuestas: Respuestas = {};
  const todas = (e.multi?.esquema.actividades ?? []).flatMap((a) =>
    [...(e.multi!.respuestas.actividades[a.id] ?? [])]
      .sort((x, y) => x.orden - y.orden)
      .map((i) => ({ a, i })),
  );
  const fecha = (v: string) => (v ? formatearFechaSistema(new Date(v).toISOString()) : '');
  const avisosV2: string[] = [];
  const tablasPendientes: {
    titulo: string;
    columnas: string[];
    anchos: number[];
    filas: string[][];
    altoFila: number;
  }[] = [];
  const anexos: { ids: string[]; titulo: string }[] = [];
  function dato(z: Zona, valor: string | string[], tipo: Campo['tipo'] = 'texto') {
    const id = 'v2_' + campos.length;
    campos.push({ id, etiqueta: z.tipo, tipo, obligatorio: false, uso: 'informe' });
    respuestas[id] = { estado: 'valor', valor };
    return { ...z, campoId: id };
  }
  function dibujarTabla(
    pg: PDFPage,
    p: Pagina,
    z: Zona,
    columnas: string[],
    anchos: number[],
    filas: string[][],
    altoFila: number,
  ) {
    const linea = (x1: number, y1: number, x2: number, y2: number) =>
      pg.drawLine({
        start: puntoAPdf(x1, y1, p),
        end: puntoAPdf(x2, y2, p),
        thickness: 0.5,
        color: rgb(0.65, 0.65, 0.65),
      });
    const filasTodas = [columnas, ...filas];
    let y = z.y;
    for (const [fila, datos] of filasTodas.entries()) {
      const alto = fila === 0 ? 28 : altoFila;
      let x = z.x;
      linea(x, y, x + z.ancho, y);
      for (let c = 0; c < columnas.length; c++) {
        const ancho = z.ancho * anchos[c];
        linea(x, y, x, y + alto);
        zonas.push({
          ...dato({ ...z, id: z.id + '_' + fila + '_' + c }, datos[c] ?? ''),
          tipo: 'texto',
          x: x + 4,
          y: y + 4,
          ancho: ancho - 8,
          alto: alto - 8,
          texto: { tamano: 9, tamanoMin: 8, alineacion: 'izquierda', negrita: fila === 0 },
        });
        x += ancho;
      }
      linea(x, y, x, y + alto);
      y += alto;
    }
    linea(z.x, y, z.x + z.ancho, y);
  }
  for (let n = 1; n <= base.getPageCount(); n++) {
    const seccion = e.config.secciones?.find((s) => s.pagina === n);
    if (seccion?.tipo === 'anexo') continue;
    const a = e.multi?.esquema.actividades.find((a) => a.id === seccion?.actividadId);
    const instancias: (InstanciaActividad | undefined)[] =
      seccion?.tipo === 'actividad'
        ? a
          ? [...(e.multi!.respuestas.actividades[a.id] ?? [])].sort((x, y) => x.orden - y.orden)
          : []
        : [undefined];
    if (seccion?.tipo === 'actividad' && !a) throw new Error('Actividad de sección inexistente');
    for (const instancia of instancias) {
      const [pg] = await doc.copyPages(base, [n - 1]);
      doc.addPage(pg);
      const pagina = doc.getPageCount();
      const p = e.config.paginas.find((p) => p.numero === n);
      if (!p) throw new Error('Página inexistente');
      paginas.push({ ...p, numero: pagina });
      for (const original of e.config.zonas.filter((z) => z.pagina === n)) {
        let z = { ...original, pagina, id: original.id + '_' + pagina };
        const local = z.campoId.split('.').at(-1)!;
        const campo = instancia
          ? a?.campos.find((c) => c.id === local)
          : camposDe(e.esquema).find((c) => c.id === z.campoId);
        const respuesta = instancia ? instancia.campos[local] : e.respuestas[z.campoId];
        if (z.tipo === 'evaluacion') {
          const valor = campo
            ? evaluarMedicion(
                campo,
                instancia?.estado === 'no_aplica' ? { estado: 'no_aplica' } : respuesta,
              )
            : 'Sin dato';
          z = {
            ...dato(z, valor),
            tipo: 'texto',
            texto: { ...z.texto!, negrita: true, color: valor === 'Fuera' ? '#c02020' : '#202020' },
          };
        } else if (z.tipo === 'logo') {
          z = dato(z, e.logo ? ['__logo'] : [], 'foto');
          z.tipo = 'imagen';
        } else if (z.tipo === 'indice_actividades' || z.tipo === 'tabla_revisiones') {
          const revision = z.tipo === 'tabla_revisiones';
          const columnas = revision
            ? ['Versión', 'Fecha', 'Elaboró / Firma', 'Revisó / Firma', 'Aprobó / Firma']
            : ['N.º', 'Actividad / instancia', 'Estado'];
          const filas = revision
            ? (e.revisiones ?? []).map((r) => [
                String(r.version),
                fecha(r.fecha),
                r.elaboro + '\n\nFirma: __________',
                r.reviso + '\n\nFirma: __________',
                (r.aprobo ?? 'Pendiente') +
                  (r.aprobado_en ? '\n' + fecha(r.aprobado_en) : '') +
                  '\n\nFirma: __________',
              ])
            : todas.map(({ a, i }, n) => [
                String(n + 1),
                rotuloInstancia(a, i),
                etiquetaEstadoActividad(i.estado),
              ]);
          const anchos = revision ? [0.1, 0.2, 0.23, 0.23, 0.24] : [0.15, 0.55, 0.3];
          const altoFila = revision ? 78 : 24;
          const titulo = revision ? 'Control de revisiones' : 'Índice de actividades';
          const caben = Math.max(0, Math.floor((z.alto - 50) / altoFila));
          dibujarTabla(pg, p, z, columnas, anchos, filas.slice(0, caben), altoFila);
          if (filas.length > caben) {
            avisosV2.push(titulo + ': continúa en Anexo');
            tablasPendientes.push({
              titulo,
              columnas,
              anchos,
              filas: filas.slice(caben),
              altoFila,
            });
            zonas.push({
              ...dato(z, titulo + ': continúa en Anexo'),
              id: z.id + '_continua',
              tipo: 'texto',
              y: z.y + 28 + caben * altoFila,
              alto: 22,
              texto: { tamano: 9, alineacion: 'izquierda' },
            });
          }
          continue;
        } else if (z.tipo === 'titulo_actividad' || z.tipo === 'estado_actividad') {
          const valor =
            z.tipo === 'titulo_actividad'
              ? a && instancia
                ? rotuloInstancia(a, instancia)
                : '—'
              : etiquetaEstadoActividad(instancia?.estado) +
                (instancia?.motivo ? ' · ' + instancia.motivo : '');
          z = {
            ...dato(z, valor),
            tipo: 'texto',
            texto: z.texto ?? { tamano: 11, tamanoMin: 9, alineacion: 'izquierda' },
          };
        } else if (z.tipo === 'grilla_fotos') {
          const ids =
            respuesta?.estado === 'valor' && Array.isArray(respuesta.valor) ? respuesta.valor : [];
          const alto = z.alto - (ids.length > 4 ? 22 : 0);
          for (let j = 0; j < Math.min(4, ids.length); j++)
            zonas.push({
              ...dato(z, [ids[j]], 'foto'),
              id: z.id + '_' + j,
              tipo: 'imagen',
              x: z.x + ((j % 2) * z.ancho) / 2,
              y: z.y + (Math.floor(j / 2) * alto) / 2,
              ancho: z.ancho / 2 - 4,
              alto: alto / 2 - 4,
              imagen: { ajuste: 'encajar' },
            });
          if (ids.length > 4) {
            const anexo = anexos.length + 1;
            anexos.push({
              ids: ids.slice(4),
              titulo: a && instancia ? rotuloInstancia(a, instancia) : 'Fotos',
            });
            z = {
              ...dato(z, `Fotos 5–${ids.length} en Anexo ${anexo}`),
              tipo: 'texto',
              y: z.y + alto,
              alto: 22,
              texto: { tamano: 10, alineacion: 'izquierda' },
            };
          } else continue;
        } else if (instancia && campo) {
          const id = 'v2_' + campos.length;
          campos.push({ ...campo, id });
          if (respuesta) respuestas[id] = respuesta;
          z.campoId = id;
        }
        zonas.push(z);
      }
    }
  }
  for (const [n, anexo] of anexos.entries())
    for (let j = 0; j < anexo.ids.length; j += 4) {
      doc.addPage([595.28, 841.89]);
      const pagina = doc.getPageCount();
      paginas.push({
        numero: pagina,
        ancho: 595.28,
        alto: 841.89,
        rotacion: 0,
        cropX: 0,
        cropY: 0,
      });
      const cab: Zona = {
        id: 'anexo_' + pagina,
        pagina,
        x: 40,
        y: 35,
        ancho: 510,
        alto: 35,
        tipo: 'texto',
        campoId: '',
        texto: { tamano: 12, alineacion: 'izquierda' },
        desborde: 'anexo',
      };
      zonas.push(
        dato(
          cab,
          `Anexo ${n + 1} · ${anexo.titulo} · Fotos ${j + 5}–${Math.min(j + 8, anexo.ids.length + 4)}`,
        ),
      );
      for (let k = 0; k < 4 && j + k < anexo.ids.length; k++)
        zonas.push({
          ...dato(cab, [anexo.ids[j + k]], 'foto'),
          id: cab.id + '_' + k,
          tipo: 'imagen',
          x: 40 + (k % 2) * 260,
          y: 90 + Math.floor(k / 2) * 350,
          ancho: 250,
          alto: 330,
          imagen: { ajuste: 'encajar' },
        });
    }
  for (const tabla of tablasPendientes) {
    const capacidad = Math.floor(700 / tabla.altoFila);
    for (let n = 0; n < tabla.filas.length; n += capacidad) {
      const pg = doc.addPage([595.28, 841.89]);
      const numero = doc.getPageCount();
      const p = { numero, ancho: 595.28, alto: 841.89, rotacion: 0, cropX: 0, cropY: 0 };
      paginas.push(p);
      const z: Zona = {
        id: 'tabla_anexo_' + numero,
        pagina: numero,
        x: 40,
        y: 80,
        ancho: 515,
        alto: 720,
        tipo: 'texto',
        campoId: '',
        desborde: 'anexo',
      };
      zonas.push({
        ...dato(z, 'Anexo · ' + tabla.titulo + ' (continuación)'),
        id: z.id + '_titulo',
        y: 35,
        alto: 30,
        texto: { tamano: 14, alineacion: 'izquierda' },
      });
      dibujarTabla(
        pg,
        p,
        z,
        tabla.columnas,
        tabla.anchos,
        tabla.filas.slice(n, n + capacidad),
        tabla.altoFila,
      );
    }
  }
  const revision = e.revisiones?.at(-1);
  return {
    ...e,
    sistema: {
      ...e.sistema,
      informe_version: `${revision?.version ?? 1} — ${revision?.aprobado_en ? 'Aprobado' : 'Pendiente de aprobación'}`,
    },
    avisosV2,
    base: await doc.save(),
    config: { paginas, zonas },
    esquema: { pasos: [...e.esquema.pasos, { id: 'render_v2', titulo: 'Render', campos }] },
    respuestas: { ...e.respuestas, ...respuestas },
    leerFoto: (id) => (id === '__logo' ? Promise.resolve(e.logo!) : e.leerFoto(id)),
  };
}
