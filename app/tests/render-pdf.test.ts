import { beforeAll, describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, degrees } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderPdf, textoRespuesta, DesbordePdf } from '../src/shared/render-pdf.ts';
import type { Campo, ConfigPdf, Esquema } from '../src/shared/modelo.ts';
import { APP_DIR } from '../src/server/config.ts';
import {
  convertirEsquemaV2,
  convertirRespuestasV2,
  proyectarLegacy,
} from '../src/shared/multiactividad.ts';
const texto = 'Inspección: piñón, 68,5 °C y 12 Ω';
let fuentes: { regular: Uint8Array; negrita: Uint8Array };
let foto: Uint8Array;
const campo: Campo = {
  id: 'texto',
  etiqueta: 'Texto',
  tipo: 'texto',
  obligatorio: true,
  uso: 'informe',
};
const esquema: Esquema = {
  pasos: [
    {
      id: 'datos',
      titulo: 'Datos',
      campos: [
        campo,
        {
          id: 'foto',
          etiqueta: 'Foto',
          tipo: 'foto',
          obligatorio: true,
          uso: 'informe',
          fotos: { min: 1, max: 4 },
        },
      ],
    },
  ],
};
beforeAll(async () => {
  fuentes = {
    regular: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')),
    negrita: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans-Bold.ttf')),
  };
  foto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
});
describe('PDF real con fuentes y fotografía', () => {
  for (const rotacion of [0, 90, 180, 270]) {
    it(
      'extrae caracteres y posición ±2 pt, imagen embebida, rotación ' + rotacion,
      async () => {
        const base =
          rotacion === 90
            ? await PDFDocument.load(
                await readFile(join(APP_DIR, 'tests/fixtures/base_rotada.pdf')),
              )
            : await PDFDocument.create();
        const page = rotacion === 90 ? base.getPage(0) : base.addPage([600, 800]);
        page.setCropBox(20, 30, 500, 700);
        page.setRotation(degrees(rotacion));
        const config: ConfigPdf = {
          paginas: [{ numero: 1, ancho: 500, alto: 700, cropX: 20, cropY: 30, rotacion }],
          zonas: [
            {
              id: 'texto',
              pagina: 1,
              x: 40,
              y: 60,
              ancho: 400,
              alto: 60,
              tipo: 'texto',
              campoId: 'texto',
              texto: { tamano: 12, tamanoMin: 8, alineacion: 'izquierda' },
              desborde: 'anexo',
            },
            {
              id: 'foto',
              pagina: 1,
              x: 40,
              y: 170,
              ancho: 200,
              alto: 180,
              tipo: 'imagen',
              campoId: 'foto',
              imagen: { ajuste: 'recortar' },
              desborde: 'anexo',
            },
          ],
        };
        const respuestas = {
          texto: { estado: 'valor' as const, valor: texto },
          foto: { estado: 'valor' as const, valor: ['foto'] },
        };
        const baseBytes = await base.save();
        const r = await renderPdf({
          base: baseBytes,
          config,
          esquema,
          respuestas: {
            texto: { estado: 'valor', valor: texto },
            foto: { estado: 'valor', valor: ['foto'] },
          },
          fuentes,
          leerFoto: async () => foto,
        });
        const convertido = proyectarLegacy(
          convertirEsquemaV2(esquema),
          convertirRespuestasV2(esquema, respuestas),
        );
        const despues = await renderPdf({
          base: baseBytes,
          config,
          ...convertido,
          fuentes,
          leerFoto: async () => foto,
        });
        const nuevaCarga = getDocument({ data: despues.pdf, useSystemFonts: false });
        const nuevoDoc = await nuevaCarga.promise;
        const loading = getDocument({ data: r.pdf, useSystemFonts: false });
        const doc = await loading.promise;
        try {
          const p = await doc.getPage(1);
          expect(nuevoDoc.numPages).toBe(doc.numPages);
          // Igualdad exacta de texto, matrices de posición, dimensiones y orden.
          for (let n = 1; n <= doc.numPages; n++) {
            const antes = await (await doc.getPage(n)).getTextContent();
            const luego = await (await nuevoDoc.getPage(n)).getTextContent();
            // PDF.js añade un prefijo por documento al nombre interno de fuente.
            const normalizar = (items: typeof antes.items) =>
              items.map((item) =>
                'str' in item ? { ...item, fontName: item.fontName.replace(/^g_d\d+_/, '') } : item,
              );
            expect(normalizar(luego.items)).toEqual(normalizar(antes.items));
          }
          const items = (await p.getTextContent()).items.filter(
            (x): x is import('pdfjs-dist/types/src/display/api.js').TextItem => 'str' in x,
          );
          expect(items.map((i) => i.str).join('')).toContain(texto);
          const item = items.find((i) => i.str.includes('Inspección'))!;
          const [x, y] = p
            .getViewport({ scale: 1 })
            .convertToViewportPoint(item.transform[4], item.transform[5]);
          expect(Math.abs(x - 40)).toBeLessThanOrEqual(2);
          // Línea base esperada 60 pt + ascendente de DejaVu Sans a 12 pt.
          expect(Math.abs(y - (60 + 11.14))).toBeLessThanOrEqual(2);
          expect((await p.getOperatorList()).fnArray).toContain(OPS.paintImageXObject);
        } finally {
          await nuevaCarga.destroy();
          await loading.destroy();
        }
      },
      30000,
    );
  }
  it('formatea unidades, fechas, casillas, selección, No aplica y vacío', () => {
    expect(
      textoRespuesta({ ...campo, tipo: 'numero', unidad: '°C' }, { estado: 'valor', valor: 68.5 }),
    ).toBe('68,5 °C');
    expect(
      textoRespuesta({ ...campo, tipo: 'numero', unidad: 'Ω' }, { estado: 'valor', valor: 0 }),
    ).toBe('0 Ω');
    expect(textoRespuesta({ ...campo, tipo: 'casilla' }, { estado: 'valor', valor: false })).toBe(
      'No',
    );
    expect(
      textoRespuesta({ ...campo, tipo: 'fecha' }, { estado: 'valor', valor: '2026-11-26' }),
    ).toContain('noviembre');
    expect(textoRespuesta(campo, { estado: 'no_aplica' })).toBe('No aplica');
    expect(textoRespuesta(campo, { estado: 'vacio' })).toBe('—');
  });
  it('desborde bloquea sin confirmación y crea anexo sin recorte silencioso', async () => {
    const b = await PDFDocument.create();
    b.addPage();
    const config: ConfigPdf = {
      paginas: [{ numero: 1, ancho: 595.28, alto: 841.89, rotacion: 0, cropX: 0, cropY: 0 }],
      zonas: [
        {
          id: 't',
          pagina: 1,
          x: 40,
          y: 60,
          ancho: 180,
          alto: 40,
          tipo: 'texto',
          campoId: 'texto',
          texto: { tamano: 12, tamanoMin: 8, alineacion: 'izquierda' },
          desborde: 'advertir',
        },
      ],
    };
    const entrada = {
      base: await b.save(),
      config,
      esquema,
      respuestas: { texto: { estado: 'valor' as const, valor: texto.repeat(100) } },
      fuentes,
      leerFoto: async () => foto,
    };
    await expect(renderPdf(entrada)).rejects.toBeInstanceOf(DesbordePdf);
    const r = await renderPdf({ ...entrada, confirmarAdvertencias: true });
    expect(r.advertencias).toHaveLength(1);
    expect((await PDFDocument.load(r.pdf)).getPageCount()).toBeGreaterThan(1);
  }, 30000);
  it('foto por índice, galería y anexo conservan imágenes reales', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const base = await doc.save();
    for (const modo of ['unica', 'galeria', 'anexo'] as const) {
      const config: ConfigPdf = {
        paginas: [{ numero: 1, ancho: 595.28, alto: 841.89, rotacion: 0, cropX: 0, cropY: 0 }],
        zonas: [
          {
            id: 'i',
            pagina: 1,
            x: 40,
            y: 60,
            ancho: 400,
            alto: 250,
            tipo: 'imagen',
            campoId: 'foto',
            imagen: { ajuste: 'encajar', modo, indice: 1 },
            desborde: 'anexo',
          },
        ],
      };
      const r = await renderPdf({
        base,
        config,
        esquema,
        respuestas: { foto: { estado: 'valor', valor: ['a', 'b'] } },
        fuentes,
        leerFoto: async () => foto,
      });
      const task = getDocument({ data: r.pdf });
      const pdf = await task.promise;
      try {
        expect(pdf.numPages).toBe(modo === 'anexo' ? 3 : 1);
        const page = await pdf.getPage(modo === 'anexo' ? 2 : 1);
        expect((await page.getOperatorList()).fnArray).toContain(OPS.paintImageXObject);
      } finally {
        await task.destroy();
      }
    }
  }, 30000);
});
