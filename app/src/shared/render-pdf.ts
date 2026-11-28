import { prepararPdfV2 } from './render-pdf-v2.ts';
import type { EsquemaV2, RespuestasV2 } from './modelo.ts';
import type { PortadaRender } from './portada.ts';
import {
  PDFDocument,
  degrees,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  rectangle,
  clip,
  endPath,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { aEspacioPdf, puntoAPdf } from './geometria.ts';
import {
  camposDe,
  type Campo,
  type ConfigPdf,
  type Esquema,
  type Pagina,
  type Respuestas,
  type Zona,
} from './modelo.ts';

export class DesbordePdf extends Error {
  advertencias: string[];
  constructor(advertencias: string[]) {
    super('Confirma las advertencias antes de generar el PDF');
    this.advertencias = advertencias;
  }
}
export { textoRespuesta } from './formato.ts';
import { textoRespuesta, textoCriterio } from './formato.ts';
import { camposSistema, type DatosSistema } from './datos-sistema.ts';
function lineas(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  const salida: string[] = [];
  for (const parrafo of texto.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').split('\n')) {
    let linea = '';
    for (const palabra of parrafo.split(/\s+/)) {
      const prueba = linea ? linea + ' ' + palabra : palabra;
      if (fuente.widthOfTextAtSize(prueba, tamano) <= ancho) {
        linea = prueba;
        continue;
      }
      if (linea) salida.push(linea);
      linea = '';
      for (const letra of palabra) {
        if (linea && fuente.widthOfTextAtSize(linea + letra, tamano) > ancho) {
          salida.push(linea);
          linea = '';
        }
        linea += letra;
      }
    }
    salida.push(linea);
  }
  return salida;
}
function escribirZona(
  page: PDFPage,
  p: Pagina,
  z: Zona,
  texto: string[],
  fuente: PDFFont,
  size: number,
  ascenso: number,
) {
  const ascent = size * ascenso;
  texto.forEach((linea, i) => {
    const ancho = fuente.widthOfTextAtSize(linea, size);
    const dx =
      z.texto?.alineacion === 'centro'
        ? (z.ancho - ancho) / 2
        : z.texto?.alineacion === 'derecha'
          ? z.ancho - ancho
          : 0;
    const pos = puntoAPdf(z.x + dx, z.y + ascent + i * size * 1.2, p);
    page.drawText(linea, {
      ...pos,
      size,
      font: fuente,
      rotate: degrees(p.rotacion),
      color:
        z.texto?.color && /^#[0-9a-f]{6}$/i.test(z.texto.color)
          ? rgb(
              ...([1, 3, 5].map((n) => parseInt(z.texto!.color!.slice(n, n + 2), 16) / 255) as [
                number,
                number,
                number,
              ]),
            )
          : rgb(0.12, 0.14, 0.13),
    });
  });
}
export type RenderPdfEntrada = PortadaRender & {
  avisosV2?: string[];
  multi?: { esquema: EsquemaV2; respuestas: RespuestasV2 };
  base: Uint8Array;
  config: ConfigPdf;
  esquema: Esquema;
  respuestas: Respuestas;
  fuentes: { regular: Uint8Array; negrita: Uint8Array };
  leerFoto: (id: string) => Promise<Uint8Array>;
  confirmarAdvertencias?: boolean;
  sistema?: DatosSistema;
};
export async function renderPdf(
  entrada: RenderPdfEntrada,
): Promise<{ pdf: Uint8Array; advertencias: string[] }> {
  if (
    entrada.config.secciones?.length ||
    entrada.config.zonas.some((z) => !['texto', 'imagen'].includes(z.tipo))
  )
    entrada = await prepararPdfV2(entrada);
  const doc = await PDFDocument.load(entrada.base);
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(entrada.fuentes.regular, { subset: true });
  const bold = await doc.embedFont(entrada.fuentes.negrita, { subset: true });
  const metricas = fontkit.create(entrada.fuentes.regular);
  const ascenso = metricas.ascent / metricas.unitsPerEm;
  const advertencias: string[] = [...(entrada.avisosV2 ?? [])];
  const bloqueos: string[] = [];
  let numeroAnexo = 0;
  const campos = [...camposDe(entrada.esquema), ...camposSistema];
  async function anexoTexto(titulo: string, texto: string) {
    numeroAnexo++;
    const numero = numeroAnexo;
    const ls = lineas(texto, regular, 11, 499);
    const paginas = Math.max(1, Math.ceil(ls.length / 52));
    for (let i = 0; i < paginas; i++) {
      const pg = doc.addPage([595.28, 841.89]);
      pg.drawText('Anexo ' + numero + ' · ' + titulo, { x: 48, y: 792, size: 14, font: bold });
      ls.slice(i * 52, (i + 1) * 52).forEach((l, j) =>
        pg.drawText(l, { x: 48, y: 760 - j * 13.2, size: 11, font: regular }),
      );
    }
    return numero;
  }
  async function dibujarFoto(id: string, page: PDFPage, p: Pagina, z: Zona) {
    const bytes = await entrada.leerFoto(id);
    const img = bytes[0] === 0xff ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    const encajar = z.imagen?.ajuste !== 'recortar';
    const escala = encajar
      ? Math.min(z.ancho / img.width, z.alto / img.height)
      : Math.max(z.ancho / img.width, z.alto / img.height);
    const w = img.width * escala;
    const h = img.height * escala;
    const origen = aEspacioPdf(z, p);
    const rad = (p.rotacion * Math.PI) / 180;
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        Math.cos(rad),
        Math.sin(rad),
        -Math.sin(rad),
        Math.cos(rad),
        origen.x,
        origen.y,
      ),
      rectangle(0, 0, z.ancho, z.alto),
      clip(),
      endPath(),
    );
    page.drawImage(img, { x: (z.ancho - w) / 2, y: (z.alto - h) / 2, width: w, height: h });
    page.pushOperators(popGraphicsState());
  }
  for (const z of entrada.config.zonas) {
    const c = campos.find((c) => c.id === z.campoId);
    const p = entrada.config.paginas.find((p) => p.numero === z.pagina);
    if (!c || !p || !doc.getPages()[z.pagina - 1])
      throw new Error('Zona o referencia inexistente: ' + z.id);
    const page = doc.getPages()[z.pagina - 1];
    if (z.tipo === 'texto') {
      const fuente = z.texto?.negrita ? bold : regular;
      const texto =
        (z.texto?.prefijo ?? '') +
        (c.id.startsWith('sistema:')
          ? (entrada.sistema?.[c.id.slice(8) as keyof DatosSistema] ?? '—')
          : z.texto?.origen === 'criterio'
            ? textoCriterio(c)
            : textoRespuesta(c, entrada.respuestas[c.id], z.texto?.mostrarUnidad !== false));
      let size = z.texto?.tamano ?? 12;
      const min = z.texto?.tamanoMin ?? 6;
      let ls = lineas(texto, fuente, size, z.ancho);
      const cabe = () =>
        ls.length * size * 1.2 <= z.alto &&
        ls.every((l) => fuente.widthOfTextAtSize(l, size) <= z.ancho);
      while (!cabe() && size > min) {
        size = Math.max(min, size - 0.5);
        ls = lineas(texto, fuente, size, z.ancho);
      }
      if (!cabe()) {
        advertencias.push(c.etiqueta + ': texto desbordado (' + z.desborde + ')');
        if (z.desborde === 'advertir' && !entrada.confirmarAdvertencias) {
          bloqueos.push(c.etiqueta);
          continue;
        }
        const n = await anexoTexto(c.etiqueta, texto);
        const marcador = '(continúa en Anexo ' + n + ')';
        const ml = lineas(marcador, fuente, size, z.ancho);
        const capacidad = Math.floor(z.alto / (size * 1.2));
        if (ml.length > capacidad)
          throw new Error('Amplía la zona ' + z.id + ' para mostrar la referencia al anexo');
        ls = [...ls.slice(0, Math.max(0, capacidad - ml.length)), ...ml];
      }
      escribirZona(page, p, z, ls, fuente, size, ascenso);
    } else {
      const r = entrada.respuestas[c.id];
      const ids = r?.estado === 'valor' && Array.isArray(r.valor) ? r.valor : [];
      if (z.imagen?.modo === 'anexo') {
        for (const id of ids) {
          numeroAnexo++;
          const pg = doc.addPage([595.28, 841.89]);
          pg.drawText('Anexo ' + numeroAnexo + ' · ' + c.etiqueta, {
            x: 48,
            y: 792,
            size: 14,
            font: bold,
          });
          await dibujarFoto(
            id,
            pg,
            { numero: 1, ancho: 595.28, alto: 841.89, cropX: 0, cropY: 0, rotacion: 0 },
            { ...z, x: 48, y: 90, ancho: 499, alto: 690 },
          );
        }
        if (ids.length)
          escribirZona(
            page,
            p,
            { ...z, texto: { tamano: 10, alineacion: 'izquierda' } },
            ['Fotografías en Anexo ' + (numeroAnexo - ids.length + 1)],
            regular,
            10,
            ascenso,
          );
      } else if (z.imagen?.modo === 'galeria') {
        const columnas = Math.ceil(Math.sqrt(ids.length));
        const filas = Math.ceil(ids.length / columnas);
        for (let i = 0; i < ids.length; i++)
          await dibujarFoto(ids[i], page, p, {
            ...z,
            x: z.x + ((i % columnas) * z.ancho) / columnas,
            y: z.y + (Math.floor(i / columnas) * z.alto) / filas,
            ancho: z.ancho / columnas,
            alto: z.alto / filas,
          });
      } else if (ids[z.imagen?.indice ?? 0]) {
        await dibujarFoto(ids[z.imagen?.indice ?? 0], page, p, z);
      }
    }
  }
  if (bloqueos.length) throw new DesbordePdf(advertencias);
  return { pdf: await doc.save(), advertencias };
}
