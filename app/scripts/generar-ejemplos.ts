import { PDFDocument, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
if (!process.argv.includes('--solo-demo')) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')), {
    subset: true,
  });
  for (const rotacion of [0, 90]) {
    const p = pdf.addPage([595.28, 841.89]);
    p.setRotation(degrees(rotacion));
    p.drawText('INFORME DE INSPECCIÓN DE MOTOR', { x: 40, y: 788, size: 18, font });
    p.drawText('Registro de mantenimiento', { x: 40, y: 762, size: 10, font });
    const filas = [
      ['Equipo / identificación', 665, 60],
      ['Temperatura', 580, 50],
      ['Resistencia', 505, 50],
      ['Resultado de inspección', 430, 50],
      ['Evidencia fotográfica', 130, 270],
    ];
    for (const [label, y, h] of filas as [string, number, number][]) {
      p.drawText(label, { x: 40, y: y + h + 7, size: 11, font });
      p.drawRectangle({
        x: 40,
        y,
        width: 515,
        height: h,
        borderColor: rgb(0.6, 0.63, 0.6),
        borderWidth: 0.6,
      });
    }
    p.drawText('Observaciones y firma', { x: 40, y: 102, size: 11, font });
    p.drawRectangle({
      x: 40,
      y: 40,
      width: 515,
      height: 50,
      borderColor: rgb(0.6, 0.63, 0.6),
      borderWidth: 0.6,
    });
  }
  await mkdir(join(APP_DIR, 'assets/ejemplos'), { recursive: true });
  await mkdir(join(APP_DIR, 'tests/fixtures'), { recursive: true });
  const rotada = await PDFDocument.create();
  const [paginaRotada] = await rotada.copyPages(pdf, [1]);
  rotada.addPage(paginaRotada);
  await writeFile(join(APP_DIR, 'tests/fixtures/base_rotada.pdf'), await rotada.save());
  pdf.removePage(1);
  await writeFile(join(APP_DIR, 'tests/fixtures/base_recorrido.pdf'), await pdf.save());
}
const demo = await PDFDocument.create();
demo.registerFontkit(fontkit);
const fuenteDemo = await demo.embedFont(
  await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')),
  { subset: true },
);
const hoja = demo.addPage([595.28, 841.89]);
hoja.drawText('INFORME DE INSPECCIÓN DE MOTOR', { x: 40, y: 788, size: 18, font: fuenteDemo });
hoja.drawText('Generado con Maytenance', { x: 40, y: 22, size: 8, font: fuenteDemo });
const casillas: [string, number, number, number, number][] = [
  ['Equipo / identificación', 40, 665, 515, 60],
  ['Estado general', 40, 580, 515, 50],
  ['Temperatura de carcasa (°C)', 40, 505, 515, 50],
  ['Limpieza correcta', 40, 430, 250, 50],
  ['Fecha de inspección', 305, 430, 250, 50],
  ['Foto de placa', 40, 130, 250, 270],
  ['Foto de resultado', 305, 130, 250, 270],
  ['Observaciones (continúa en anexo si hace falta)', 40, 40, 515, 50],
];
for (const [etiqueta, x, y, width, height] of casillas) {
  hoja.drawText(etiqueta, { x, y: y + height + 7, size: 10, font: fuenteDemo });
  hoja.drawRectangle({ x, y, width, height, borderColor: rgb(0.6, 0.63, 0.6), borderWidth: 0.6 });
}
await writeFile(join(APP_DIR, 'assets/ejemplos/plantilla_base_inspeccion.pdf'), await demo.save());
console.log('PDF base vacío A4: 1 página vertical; fixture rotado separado');
