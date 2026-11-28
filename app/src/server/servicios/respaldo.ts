import { posicionesV2 } from '../../shared/multiactividad.ts';
import { etiquetaEstadoTrabajo } from '../../shared/etiquetas.ts';
import JSZip from 'jszip';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../config.ts';
import type { Contexto } from './contexto.ts';
import { huella } from './contexto.ts';
import type { Usuario } from '../../shared/tipos.ts';
import { detalleOrden } from './ejecuciones.ts';
import { archivoAutorizado, guardarArchivo } from './archivos.ts';
import { minimoVencimiento } from './retencion.ts';
import type { DatosSistema } from '../../shared/datos-sistema.ts';
export async function crearRespaldo(ctx: Contexto, u: Usuario, id: string) {
  const d = await detalleOrden(ctx, u, id);
  const zip = new JSZip();
  const archivos: { ruta: string; sha256: string; bytes: number }[] = [];
  const pendientes: string[] = [];
  const vencimientos: string[] = [];
  const agregar = (ruta: string, datos: Uint8Array | string) => {
    const b = typeof datos === 'string' ? Buffer.from(datos) : datos;
    zip.file(ruta, b);
    archivos.push({ ruta, sha256: huella(b), bytes: b.length });
  };
  const json = (ruta: string, dato: unknown) => agregar(ruta, JSON.stringify(dato, null, 2));
  const incluir = async (ruta: string, fid: string, opcional = false) => {
    try {
      const a = await archivoAutorizado(ctx, u, fid);
      const b = await ctx.almacen.leer(u.org_id, fid);
      agregar(ruta, b);
      if (a.vence_en) vencimientos.push(a.vence_en);
    } catch (e) {
      if (!opcional) throw e;
      pendientes.push(ruta);
    }
  };
  json(
    'respuestas.json',
    d.formulario.nativaV2 ? { ...d.ejecucion, respuestas: d.ejecucion.respuestasV2 } : d.ejecucion,
  );
  json(
    'formulario.json',
    d.formulario.nativaV2 ? { ...d.formulario, esquema: d.formulario.esquemaV2 } : d.formulario,
  );
  const vinculacion = (
    await ctx.repo.consultar(
      'SELECT * FROM vinculacion_versiones WHERE org_id=$1 AND id=(SELECT vinculacion_version_id FROM publicaciones WHERE org_id=$1 AND id=$2)',
      [u.org_id, d.publicacion.id],
    )
  )[0];
  json('vinculaciones.json', vinculacion);
  if (d.plantilla.modalidad === 'pdf') {
    await incluir('plantilla/base.pdf', d.plantilla.pdf_base_archivo_id!);
    json('plantilla/config.json', d.plantilla.config);
  } else {
    agregar('plantilla/main.tex', d.plantilla.fuente_latex!);
    agregar('plantilla/bitacora.sty', await readFile(join(APP_DIR, 'assets/latex/bitacora.sty')));
    for (const [nombre, fid] of Object.entries(d.plantilla.recursos ?? {}))
      await incluir('plantilla/' + nombre, fid);
  }
  for (const nombre of await readdir(join(APP_DIR, 'assets/fonts')))
    agregar('fuentes/' + nombre, await readFile(join(APP_DIR, 'assets/fonts', nombre)));
  const fotos = posicionesV2(d.formulario.esquemaV2!, d.ejecucion.respuestasV2!).flatMap((p) =>
    p.campo.tipo === 'foto' && p.respuesta?.estado === 'valor' && Array.isArray(p.respuesta.valor)
      ? p.respuesta.valor
      : [],
  );
  for (const fid of new Set(fotos)) await incluir('fotos/' + fid + '.jpg', fid, true);
  const informe = (
    await ctx.repo.consultar<{ archivo_id: string; datos_sistema: DatosSistema }>(
      'SELECT * FROM informes WHERE org_id=$1 AND orden_id=$2 ORDER BY generado_en DESC',
      [u.org_id, id],
    )
  )[0];
  if (informe) await incluir('informe.pdf', informe.archivo_id, true);
  if (informe?.datos_sistema?.empresa_logo)
    await incluir('portada/logo', informe.datos_sistema.empresa_logo);
  json(
    'portada/revisiones.json',
    await ctx.repo.consultar(
      'SELECT version,generado_en AS fecha,elaboro,reviso,aprobo,aprobado_en FROM informes WHERE org_id=$1 AND orden_id=$2 ORDER BY version',
      [u.org_id, id],
    ),
  );
  agregar(
    'LEEME.txt',
    `Estado del trabajo: ${etiquetaEstadoTrabajo(d.orden.estado_trabajo)}\n` +
      'Respaldo de Maytenance. Descargar no elimina datos.\nIncluye respuestas, configuración publicada, fuentes con licencia, fotos disponibles e informe si existe.\nRequisitos: proyecto Maytenance con sus dependencias instaladas y Node >=22.18. Sin BD, servidor, DATA_DIR ni red.\nDesde app: node tools/regenerar.ts respaldo.zip salida.pdf\nWindows: regenerar.cmd respaldo.zip salida.pdf\nLaTeX requiere XeLaTeX o Tectonic local con paquetes disponibles (LATEX_CMD). Sin motor: código 2.\nSe verifican bytes y SHA256 de cada archivo listado. Un ZIP parcial no puede reconstruir fotos ausentes.\n',
  );
  if (d.ejecucion.respuestas_vencen_en) vencimientos.push(d.ejecucion.respuestas_vencen_en);
  const vence_en = minimoVencimiento(vencimientos);
  const nombres = await ctx.repo.consultar<{ id: string; nombre: string }>(
    'SELECT id,nombre FROM usuarios WHERE org_id=$1 AND id IN ($2,$3)',
    [u.org_id, d.orden.tecnico_id, u.id],
  );
  const org = (
    await ctx.repo.consultar<{ nombre: string; direccion: string; logo_archivo_id: string }>(
      'SELECT * FROM organizaciones WHERE org_id=$1',
      [u.org_id],
    )
  )[0];
  const datosSistema: DatosSistema = informe?.datos_sistema ?? {
    empresa_nombre: org?.nombre,
    empresa_direccion: org?.direccion,
    empresa_logo: org?.logo_archivo_id,
    cliente: d.orden.cliente,
    planta: d.orden.planta,
    equipos: d.orden.equipos,
    responsable_revision: d.orden.responsable_revision,
    informe_version: '1',
    total_actividades: String(
      Object.values(d.ejecucion.respuestasV2?.actividades ?? {}).flat().length,
    ),
    actividades_realizadas: String(
      Object.values(d.ejecucion.respuestasV2?.actividades ?? {})
        .flat()
        .filter((i) => i.estado === 'realizada').length,
    ),
    ot_codigo: d.orden.codigo,
    ot_titulo: d.orden.titulo,
    ot_equipo: d.orden.equipo,
    ot_ubicacion: d.orden.ubicacion,
    tecnico_nombre: nombres.find((n) => n.id === d.orden.tecnico_id)?.nombre,
    ingeniero_nombre: u.nombre,
    fecha_generacion: new Date(ctx.ahora()).toISOString(),
    fecha_entrega: d.ejecucion.entregada_en
      ? new Date(d.ejecucion.entregada_en).toISOString()
      : undefined,
    publicacion: `${d.publicacion.nombre} · plantilla v${d.publicacion.plantillaVersion} · formulario v${d.publicacion.formularioVersion} · vinculación v${d.publicacion.vinculacionVersion}`,
  };
  if (!informe && datosSistema.empresa_logo)
    await incluir('portada/logo', datosSistema.empresa_logo);
  const manifiesto = {
    version_formato: d.formulario.nativaV2 ? 2 : 1,
    referencias_fotos: posicionesV2(d.formulario.esquemaV2!, d.ejecucion.respuestasV2!).flatMap(
      (p) =>
        p.campo.tipo === 'foto' &&
        p.respuesta?.estado === 'valor' &&
        Array.isArray(p.respuesta.valor)
          ? p.respuesta.valor.map((id, indice) => ({
              id,
              actividadId: p.actividad,
              instanciaId: p.instancia,
              campoId: p.campo.id,
              indice,
            }))
          : [],
    ),
    orden: d.orden,
    datos_sistema: datosSistema,
    zona_horaria: process.env.ZONA_HORARIA || 'America/Santiago',
    publicacion: d.publicacion,
    plantilla: d.plantilla,
    parcial: !!pendientes.length,
    pendientes,
    vence_en,
    respuestas_vencen_en: d.ejecucion.respuestas_vencen_en,
    evidencias: d.archivos,
    generado_en: new Date(ctx.ahora()).toISOString(),
    archivos,
  };
  zip.file('manifiesto.json', JSON.stringify(manifiesto, null, 2));
  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  await guardarArchivo(ctx, u, bytes, {
    tipo: 'respaldo',
    mime: 'application/zip',
    orden: id,
    vence: vence_en ? new Date(vence_en) : undefined,
  });
  return {
    bytes,
    manifiesto,
    nombre: `${d.orden.codigo}${pendientes.length ? '-parcial' : ''}-respaldo.zip`,
  };
}
