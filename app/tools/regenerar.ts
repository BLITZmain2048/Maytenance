import {
  proyectarV2ParaRender,
  posicionesV2,
  validarEsquemaV2,
  validarRespuestasV2,
} from '../src/shared/multiactividad.ts';
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { renderPdf } from '../src/shared/render-pdf.ts';
import { formatearSistema } from '../src/shared/datos-sistema.ts';
import { compilarLatex } from '../src/server/servicios/latex/index.ts';
export async function regenerar(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const leer = async (ruta: string) => {
    const f = zip.file(ruta);
    if (!f) throw new Error('Falta archivo: ' + ruta);
    return f.async('uint8array');
  };
  const json = async (ruta: string) => JSON.parse(Buffer.from(await leer(ruta)).toString('utf8'));
  const m = await json('manifiesto.json');
  if (![1, 2].includes(m.version_formato)) throw new Error('Versión de respaldo no compatible');
  const listados = new Set<string>();
  for (const a of m.archivos) {
    const b = await leer(a.ruta);
    if (b.length !== a.bytes || createHash('sha256').update(b).digest('hex') !== a.sha256)
      throw new Error('SHA256 o bytes no coinciden: ' + a.ruta);
    listados.add(a.ruta);
  }
  for (const [nombre, f] of Object.entries(zip.files))
    if (!f.dir && nombre !== 'manifiesto.json' && !listados.has(nombre))
      throw new Error('Archivo sin huella: ' + nombre);
  if (m.parcial) throw new Error('Respaldo parcial: faltan ' + m.pendientes.join(', '));
  const f = await json('formulario.json'),
    e = await json('respuestas.json');
  const multi =
    m.version_formato === 2
      ? { esquema: structuredClone(f.esquema), respuestas: structuredClone(e.respuestas) }
      : undefined;
  const portada = {
    logo: zip.file('portada/logo') ? await leer('portada/logo') : undefined,
    revisiones: zip.file('portada/revisiones.json') ? await json('portada/revisiones.json') : [],
  };
  if (m.version_formato === 2) {
    const errores = [
      ...validarEsquemaV2(f.esquema),
      ...validarRespuestasV2(f.esquema, e.respuestas, false),
    ];
    if (errores.length) throw new Error('Datos v2 inválidos: ' + errores.join('; '));
    for (const p of posicionesV2(f.esquema, e.respuestas)) {
      if (
        p.campo.tipo !== 'foto' ||
        p.respuesta?.estado !== 'valor' ||
        !Array.isArray(p.respuesta.valor)
      )
        continue;
      for (const id of p.respuesta.valor)
        if (!listados.has('fotos/' + id + '.jpg'))
          throw new Error('Falta fotografía con huella: ' + id);
    }
    const vista = proyectarV2ParaRender(f.esquema, e.respuestas);
    f.esquema = vista.esquema;
    e.respuestas = vista.respuestas;
  }
  const sistema = formatearSistema(m.datos_sistema, m.zona_horaria);
  const leerFoto = (id: string) => leer('fotos/' + id + '.jpg');
  if (m.plantilla.modalidad === 'pdf')
    return (
      await renderPdf({
        base: await leer('plantilla/base.pdf'),
        config: await json('plantilla/config.json'),
        esquema: f.esquema,
        respuestas: e.respuestas,
        sistema,
        multi,
        ...portada,
        fuentes: {
          regular: await leer('fuentes/DejaVuSans.ttf'),
          negrita: await leer('fuentes/DejaVuSans-Bold.ttf'),
        },
        leerFoto,
        confirmarAdvertencias: true,
      })
    ).pdf;
  const recursos: Record<string, Uint8Array> = {};
  for (const nombre of Object.keys(m.plantilla.recursos ?? {}))
    recursos[nombre] = await leer('plantilla/' + nombre);
  const r = await compilarLatex({
    fuente: Buffer.from(await leer('plantilla/main.tex')).toString('utf8'),
    esquema: f.esquema,
    respuestas: e.respuestas,
    sistema,
    leerFoto,
    recursos,
    multi,
    ...portada,
    paquete: {
      estilo: await leer('plantilla/bitacora.sty'),
      regular: await leer('fuentes/DejaVuSans.ttf'),
      negrita: await leer('fuentes/DejaVuSans-Bold.ttf'),
    },
  });
  if (!r.pdf) {
    const error = new Error(r.mensajes.map((x) => x.mensaje).join('; '));
    Object.assign(error, {
      codigo: r.log === 'Sin motor' || /No hay motor/.test(error.message) ? 2 : 1,
    });
    throw error;
  }
  return r.pdf;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [entrada, salida] = process.argv.slice(2);
    if (!entrada || !salida)
      throw new Error('Uso: node tools/regenerar.ts respaldo.zip salida.pdf');
    await writeFile(salida, await regenerar(await readFile(entrada)));
    console.log('Informe regenerado: ' + salida);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = (e as { codigo?: number }).codigo ?? 1;
  }
}
