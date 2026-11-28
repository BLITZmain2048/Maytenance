import { it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdf } from '../src/shared/render-pdf.ts';
import { prepararPdfV2 } from '../src/shared/render-pdf-v2.ts';
import { esquema, respuestas } from './portada-fixture.ts';
import { esquemaV2Vinculable } from '../src/shared/multiactividad.ts';
import { APP_DIR } from '../src/server/config.ts';
import type { RenderPdfEntrada } from '../src/shared/render-pdf.ts';
let entrada: RenderPdfEntrada;
beforeAll(async () => {
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  entrada = {
    base: await d.save(),
    config: {
      paginas: [{ numero: 1, ancho: 595, alto: 842, rotacion: 0, cropX: 0, cropY: 0 }],
      secciones: [{ pagina: 1, tipo: 'actividad', actividadId: 'tableros' }],
      zonas: [
        {
          id: 'valor',
          pagina: 1,
          x: 45,
          y: 80,
          ancho: 200,
          alto: 30,
          tipo: 'texto',
          campoId: 'tableros.medida',
          texto: { tamano: 12, alineacion: 'izquierda' },
          desborde: 'anexo',
        },
      ],
    },
    esquema: esquemaV2Vinculable(esquema),
    respuestas: {},
    multi: { esquema, respuestas: respuestas(3) },
    fuentes: {
      regular: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')),
      negrita: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans-Bold.ttf')),
    },
    leerFoto: async () => readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg')),
  };
});
it('clona tres páginas con texto y posición ±2 pt', async () => {
  const r = await renderPdf(entrada);
  const t = getDocument({ data: r.pdf });
  try {
    const d = await t.promise;
    expect(d.numPages).toBe(3);
    for (let i = 1; i <= 3; i++) {
      const texto = await (await d.getPage(i)).getTextContent();
      const item = texto.items.find((x) => 'str' in x && x.str.includes(String(19 + i)));
      expect(item).toBeDefined();
      if (item && 'transform' in item) {
        expect(item.transform[4]).toBeCloseTo(45, 0);
        expect(Math.abs(item.transform[5] - (842 - 80 - 12 * 0.928))).toBeLessThan(2);
      }
    }
  } finally {
    await t.destroy();
  }
});
it.each([4, 6])('grilla %i fotos, resto en anexo', async (n) => {
  const e = {
    ...entrada,
    multi: { esquema, respuestas: respuestas(1, n) },
    config: {
      ...entrada.config,
      zonas: [
        {
          ...entrada.config.zonas[0],
          tipo: 'grilla_fotos' as const,
          campoId: 'tableros.fotos',
          ancho: 450,
          alto: 450,
        },
      ],
    },
  };
  const r = await renderPdf(e);
  const t = getDocument({ data: r.pdf });
  try {
    const d = await t.promise;
    expect(d.numPages).toBe(n === 4 ? 1 : 2);
    const ops = await (await d.getPage(1)).getOperatorList();
    expect(ops.fnArray.filter((x) => x === OPS.paintImageXObject).length).toBe(4);
    if (n === 6) {
      const texto = await (await d.getPage(1)).getTextContent();
      expect(texto.items.map((x) => ('str' in x ? x.str : '')).join(' ')).toContain(
        'Fotos 5–6 en Anexo',
      );
    }
  } finally {
    await t.destroy();
  }
});
it('índice largo continúa en anexo con aviso', async () => {
  const e = {
    ...entrada,
    multi: { esquema, respuestas: respuestas(100) },
    config: {
      ...entrada.config,
      secciones: [{ pagina: 1, tipo: 'portada' as const }],
      zonas: [{ ...entrada.config.zonas[0], tipo: 'indice_actividades' as const, alto: 70 }],
    },
  };
  const r = await renderPdf(e);
  expect(r.advertencias.length).toBeGreaterThan(0);
  expect((await PDFDocument.load(r.pdf)).getPageCount()).toBeGreaterThan(1);
});
it('sin secciones conserva ruta v1 y no expande', async () => {
  const e = {
    ...entrada,
    config: { ...entrada.config, secciones: undefined },
    respuestas: { 'tableros.medida': { estado: 'valor' as const, valor: 23 } },
  };
  const a = await renderPdf(e),
    b = await renderPdf({ ...e, multi: undefined });
  const ta = getDocument({ data: a.pdf }),
    tb = getDocument({ data: b.pdf });
  try {
    const da = await ta.promise,
      db = await tb.promise;
    expect(da.numPages).toBe(1);
    expect(
      (await (await da.getPage(1)).getTextContent()).items.map((x) =>
        'str' in x ? [x.str, x.transform] : null,
      ),
    ).toEqual(
      (await (await db.getPage(1)).getTextContent()).items.map((x) =>
        'str' in x ? [x.str, x.transform] : null,
      ),
    );
  } finally {
    await ta.destroy();
    await tb.destroy();
  }
});
it('cero instancias elimina la página modelo', async () => {
  const r = await prepararPdfV2({ ...entrada, multi: { esquema, respuestas: respuestas(0) } });
  expect(r.config.paginas).toHaveLength(0);
});

it('portada contiene logo, índice, revisiones y espacio de firma', async () => {
  const r = await renderPdf({
    ...entrada,
    logo: await entrada.leerFoto('logo'),
    revisiones: [
      {
        version: 1,
        fecha: '2026-11-27T12:00:00Z',
        elaboro: 'Luis',
        reviso: 'Camila',
        aprobo: 'Camila',
        aprobado_en: '2026-11-27T13:00:00Z',
      },
    ],
    config: {
      ...entrada.config,
      secciones: [{ pagina: 1, tipo: 'portada' }],
      zonas: [
        { ...entrada.config.zonas[0], id: 'logo', tipo: 'logo', campoId: '', ancho: 80, alto: 50 },
        {
          ...entrada.config.zonas[0],
          id: 'revision',
          tipo: 'tabla_revisiones',
          campoId: '',
          x: 40,
          y: 150,
          ancho: 510,
          alto: 240,
        },
        {
          ...entrada.config.zonas[0],
          id: 'indice',
          tipo: 'indice_actividades',
          campoId: '',
          x: 40,
          y: 410,
          ancho: 510,
          alto: 240,
        },
      ],
    },
  });
  const t = getDocument({ data: r.pdf });
  try {
    const d = await t.promise;
    const p = await d.getPage(1);
    const texto = (await p.getTextContent()).items.map((x) => ('str' in x ? x.str : '')).join(' ');
    expect(texto).toContain('Luis');
    expect(texto).toContain('Firma:');
    expect(texto).toContain('27-11-2026');
    expect(texto).toContain('No realizada');
    expect((await p.getOperatorList()).fnArray).toContain(OPS.paintImageXObject);
  } finally {
    await t.destroy();
  }
});

it.each([
  ['realizada', 'Realizada'],
  ['no_realizada', 'No realizada'],
  ['no_aplica', 'No aplica'],
  [undefined, 'Pendiente'],
] as const)('etiqueta en indice y actividad PDF %s', async (estado, etiqueta) => {
  const r = respuestas(1);
  r.actividades.tableros[0].estado = estado;
  const salida = await renderPdf({
    ...entrada,
    multi: { esquema, respuestas: r },
    config: {
      ...entrada.config,
      zonas: [
        {
          ...entrada.config.zonas[0],
          id: 'indice',
          tipo: 'indice_actividades',
          campoId: '',
          ancho: 500,
          alto: 200,
        },
        { ...entrada.config.zonas[0], id: 'estado', tipo: 'estado_actividad', campoId: '', y: 320 },
      ],
    },
  });
  const tarea = getDocument({ data: salida.pdf });
  try {
    const pdf = await tarea.promise;
    const texto = (await (await pdf.getPage(1)).getTextContent()).items
      .map((x) => ('str' in x ? x.str : ''))
      .join(' ');
    expect(texto.split(etiqueta)).toHaveLength(3);
  } finally {
    await tarea.destroy();
  }
});
