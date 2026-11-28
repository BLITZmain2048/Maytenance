import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const ruta = process.argv[2];
if (!ruta) throw new Error('Uso: node tools/inspeccionar-pdf.ts informe.pdf');
const task = getDocument({ data: new Uint8Array(await readFile(ruta)) });
try {
  const doc = await task.promise;
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const contenido = await page.getTextContent();
    console.log('Página ' + i + ' · rotación ' + page.rotate + '°');
    for (const item of contenido.items)
      if ('str' in item)
        console.log(
          JSON.stringify({
            texto: item.str,
            posicion: page
              .getViewport({ scale: 1 })
              .convertToViewportPoint(item.transform[4], item.transform[5]),
          }),
        );
  }
} finally {
  await task.destroy();
}
