import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdf } from '../src/shared/render-pdf.ts';
import { validarVinculos } from '../src/shared/vinculos.ts';
import { formatearSistema } from '../src/shared/datos-sistema.ts';
import { generarDatos } from '../src/shared/latex-datos.ts';
it('formatea las fechas de sistema igual para PDF y LaTeX en la zona configurada', () => {
  const s = formatearSistema({ fecha_generacion: '2026-11-27T02:36:20.924Z' }, 'America/Santiago');
  expect(s.fecha_generacion).toBe('26-11-2026 23:36');
  expect(generarDatos({ pasos: [] }, {}, {}, s)).toContain('26-11-2026 23:36');
  expect(
    formatearSistema({ fecha_generacion: '2026-11-27T02:36:20.924Z' }, 'UTC').fecha_generacion,
  ).toBe('27-11-2026 02:36');
});
it('zona PDF de sistema usa datos confiables y no respuestas del técnico', async () => {
  const base = await PDFDocument.create();
  base.addPage([600, 800]);
  const config = {
    paginas: [{ numero: 1, ancho: 600, alto: 800, cropX: 0, cropY: 0, rotacion: 0 }],
    zonas: [
      {
        id: 'sistema',
        campoId: 'sistema:ot_codigo',
        pagina: 1,
        x: 40,
        y: 40,
        ancho: 300,
        alto: 40,
        tipo: 'texto' as const,
        texto: { tamano: 12, alineacion: 'izquierda' as const },
        desborde: 'anexo' as const,
      },
    ],
  };
  const esquema = { pasos: [] };
  expect(
    validarVinculos(esquema, config, [
      { campoId: 'sistema:ot_codigo', destino: { tipo: 'zona', zonaId: 'sistema' } },
    ]),
  ).toEqual([]);
  const pdf = await renderPdf({
    base: await base.save(),
    config,
    esquema,
    respuestas: { 'sistema:ot_codigo': { estado: 'valor', valor: 'FALSIFICADO' } },
    sistema: { ot_codigo: 'OT-789' },
    fuentes: {
      regular: await readFile('assets/fonts/DejaVuSans.ttf'),
      negrita: await readFile('assets/fonts/DejaVuSans-Bold.ttf'),
    },
    leerFoto: async () => new Uint8Array(),
  });
  const tarea = getDocument({ data: new Uint8Array(pdf.pdf) });
  try {
    const doc = await tarea.promise;
    const texto = (await (await doc.getPage(1)).getTextContent()).items
      .map((i) => ('str' in i ? i.str : ''))
      .join(' ');
    expect(texto).toContain('OT-789');
    expect(texto).not.toContain('FALSIFICADO');
  } finally {
    await tarea.destroy();
  }
});
