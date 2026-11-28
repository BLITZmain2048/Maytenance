import type { Pagina, Zona } from './modelo.ts';
export function dimensionesVisibles(p: Pagina) {
  return p.rotacion % 180 === 0
    ? { ancho: p.ancho, alto: p.alto }
    : { ancho: p.alto, alto: p.ancho };
}
export function pantallaADocumento(p: { x: number; y: number }, escala: number) {
  return { x: p.x / escala, y: p.y / escala };
}
export function documentoAPantalla(p: { x: number; y: number }, escala: number) {
  return { x: p.x * escala, y: p.y * escala };
}
// Mapea un punto en la página visible (CropBox, arriba-izquierda) al PDF sin rotar.
export function puntoAPdf(x: number, y: number, p: Pagina) {
  const { cropX: cx, cropY: cy, ancho: w, alto: h } = p;
  switch (p.rotacion) {
    case 0:
      return { x: cx + x, y: cy + h - y };
    case 90:
      return { x: cx + y, y: cy + x };
    case 180:
      return { x: cx + w - x, y: cy + y };
    case 270:
      return { x: cx + w - y, y: cy + h - x };
    default:
      throw new Error('Rotación no compatible');
  }
}
export function puntoDesdePdf(x: number, y: number, p: Pagina) {
  const u = x - p.cropX;
  const v = y - p.cropY;
  switch (p.rotacion) {
    case 0:
      return { x: u, y: p.alto - v };
    case 90:
      return { x: v, y: u };
    case 180:
      return { x: p.ancho - u, y: v };
    case 270:
      return { x: p.alto - v, y: p.ancho - u };
    default:
      throw new Error('Rotación no compatible');
  }
}
// Origen inferior izquierdo LOCAL de la zona; ancho/alto quedan en ejes visibles.
export function aEspacioPdf(z: Pick<Zona, 'x' | 'y' | 'alto'>, p: Pagina) {
  return { ...puntoAPdf(z.x, z.y + z.alto, p), rotacion: p.rotacion };
}
export function matrizVisible(p: Pagina): [number, number, number, number, number, number] {
  const o = puntoAPdf(0, 0, p);
  const x = puntoAPdf(1, 0, p);
  const y = puntoAPdf(0, 1, p);
  return [x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y];
}
