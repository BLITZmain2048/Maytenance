import { describe, it, expect } from 'vitest';
import {
  aEspacioPdf,
  puntoAPdf,
  puntoDesdePdf,
  pantallaADocumento,
  documentoAPantalla,
  dimensionesVisibles,
} from '../src/shared/geometria.ts';
describe('Geometría CropBox desplazado y rotación visible', () => {
  const origenes = { 0: [20, 730], 90: [20, 30], 180: [520, 30], 270: [520, 730] };
  for (const rotacion of [0, 90, 180, 270] as const) {
    const p = { numero: 1, ancho: 500, alto: 700, cropX: 20, cropY: 30, rotacion };
    it('rotación ' + rotacion + ': puntos conocidos e inversa', () => {
      expect(puntoAPdf(0, 0, p)).toEqual({ x: origenes[rotacion][0], y: origenes[rotacion][1] });
      for (const punto of [
        { x: 40, y: 60 },
        { x: 120, y: 300 },
        dimensionesVisibles(p) && { x: 0, y: 0 },
      ]) {
        const pdf = puntoAPdf(punto.x, punto.y, p);
        expect(puntoDesdePdf(pdf.x, pdf.y, p)).toEqual(punto);
      }
      const zona = { x: 40, y: 60, alto: 80 };
      expect(aEspacioPdf(zona, p)).toEqual({ ...puntoAPdf(40, 140, p), rotacion });
    });
  }
  it('pantalla ↔ documento conserva decimales con 50–200 %', () => {
    const doc = { x: 125.125, y: 311.75 };
    for (const zoom of [0.5, 0.75, 1, 1.25, 1.5, 2])
      expect(pantallaADocumento(documentoAPantalla(doc, zoom), zoom)).toEqual(doc);
  });
});
