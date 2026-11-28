import { iniciarRespuestasV2 } from '../../shared/multiactividad.ts';
import { randomUUID } from 'node:crypto';
import type { RespuestasV2 } from '../../shared/modelo.ts';
import type { RevisionInforme } from '../../shared/portada.ts';
import { compilarLatex } from './latex/index.ts';
import { ErrorHttp } from './contexto.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../config.ts';
import { renderPdf } from '../../shared/render-pdf.ts';
import type { PlantillaVersion, FormularioVersion, Respuestas } from '../../shared/modelo.ts';
import type { Usuario } from '../../shared/tipos.ts';
import { archivoAutorizado } from './archivos.ts';
import { exigir, type Contexto } from './contexto.ts';
import { formatearSistema, type DatosSistema } from '../../shared/datos-sistema.ts';
export async function generarPdf(
  ctx: Contexto,
  u: Usuario,
  p: PlantillaVersion,
  f: FormularioVersion,
  respuestas: Respuestas,
  confirmar = false,
  sistema: DatosSistema = {},
  respuestasV2?: RespuestasV2,
  revisiones: RevisionInforme[] = [],
) {
  sistema = formatearSistema(sistema, process.env.ZONA_HORARIA || 'America/Santiago');
  const multi = f.nativaV2
    ? {
        esquema: f.esquemaV2!,
        respuestas: respuestasV2 ?? iniciarRespuestasV2(f.esquemaV2!, randomUUID),
      }
    : undefined;
  if (multi && !respuestasV2) {
    for (const a of multi.esquema.actividades)
      for (const i of multi.respuestas.actividades[a.id]) {
        i.estado = 'realizada';
        i.campos = Object.fromEntries(
          a.campos.map((c) => [c.id, respuestas[a.id + '.' + c.id] ?? { estado: 'vacio' }]),
        );
      }
  }
  let logo: Uint8Array | undefined;
  if (sistema.empresa_logo) {
    const a = await archivoAutorizado(ctx, u, sistema.empresa_logo);
    logo = await ctx.almacen.leer(u.org_id, a.id);
  }
  if (p.modalidad === 'latex') {
    const recursos: Record<string, Uint8Array> = {};
    for (const [nombre, id] of Object.entries(p.recursos ?? {})) {
      const a = await archivoAutorizado(ctx, u, id);
      recursos[nombre] = await ctx.almacen.leer(u.org_id, a.id);
    }
    const r = await compilarLatex({
      recursos,
      multi,
      logo,
      revisiones,
      sistema,
      fuente: p.fuente_latex ?? '',
      esquema: f.esquema,
      respuestas,
      leerFoto: async (id) => {
        const a = await archivoAutorizado(ctx, u, id);
        return ctx.almacen.leer(u.org_id, a.id);
      },
    });
    if (!r.pdf)
      throw new ErrorHttp(
        400,
        r.mensajes.map((m) => 'Línea ' + m.linea + ': ' + m.mensaje).join('; '),
        r.mensajes,
      );
    return {
      pdf: r.pdf,
      advertencias: r.mensajes.map((m) => 'Línea ' + m.linea + ': ' + m.mensaje),
      log: r.log,
      mensajes: r.mensajes,
    };
  }
  exigir(p.modalidad === 'pdf' && p.pdf_base_archivo_id, 'Carga un PDF base para previsualizar');
  const base = await archivoAutorizado(ctx, u, p.pdf_base_archivo_id);
  const [regular, negrita] = await Promise.all([
    readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')),
    readFile(join(APP_DIR, 'assets/fonts/DejaVuSans-Bold.ttf')),
  ]);
  return renderPdf({
    sistema,
    multi,
    logo,
    revisiones,
    base: await ctx.almacen.leer(u.org_id, base.id),
    config: p.config,
    esquema: f.esquema,
    respuestas,
    fuentes: { regular, negrita },
    confirmarAdvertencias: confirmar,
    leerFoto: async (id) => {
      const a = await archivoAutorizado(ctx, u, id);
      return ctx.almacen.leer(u.org_id, a.id);
    },
  });
}
