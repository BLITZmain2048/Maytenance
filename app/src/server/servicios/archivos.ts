import { randomUUID } from 'node:crypto';
import type { Usuario } from '../../shared/tipos.ts';
import type { Contexto } from './contexto.ts';
import { exigir, huella, uuid } from './contexto.ts';
export type Archivo = {
  id: string;
  org_id: string;
  tipo: string;
  propietario_id: string;
  orden_id: string | null;
  campo_id: string | null;
  actividad_id: string | null;
  instancia_id: string | null;
  indice: number;
  mime: string;
  sha256: string;
  estado: string;
  vence_en: string | null;
};
export async function guardarArchivo(
  ctx: Contexto,
  u: Usuario,
  datos: Uint8Array,
  opts: {
    id?: string;
    tipo: string;
    mime: string;
    orden?: string;
    campo?: string;
    actividad?: string;
    instancia?: string;
    indice?: number;
    vence?: Date;
  },
) {
  const id = opts.id ?? randomUUID();
  const sha = huella(datos);
  const existente = (
    await ctx.repo.consultar<Archivo>('SELECT * FROM archivos WHERE id=$1', [uuid(id)])
  )[0];
  if (existente) {
    exigir(
      existente.org_id === u.org_id &&
        existente.propietario_id === u.id &&
        (existente.estado === 'pendiente' || existente.sha256 === sha) &&
        existente.orden_id === (opts.orden ?? null) &&
        existente.campo_id === (opts.campo ?? null) &&
        (existente.actividad_id ?? null) === (opts.actividad ?? null) &&
        (existente.instancia_id ?? null) === (opts.instancia ?? null) &&
        existente.indice === (opts.indice ?? 0),
      'El identificador ya corresponde a otro archivo',
      409,
    );
    if (existente.estado !== 'pendiente') return existente;
    await ctx.almacen.guardar(u.org_id, id, datos);
    await ctx.repo.consultar(
      "UPDATE archivos SET sha256=$1,bytes=$2,estado='recibido',recibido_en=$3,vence_en=$4 WHERE id=$5 AND org_id=$6 AND estado='pendiente'",
      [sha, datos.length, new Date(ctx.ahora()), opts.vence ?? null, id, u.org_id],
    );
    return (
      await ctx.repo.consultar<Archivo>('SELECT * FROM archivos WHERE org_id=$1 AND id=$2', [
        u.org_id,
        id,
      ])
    )[0];
  }
  await ctx.almacen.guardar(u.org_id, id, datos);
  try {
    await ctx.repo.consultar(
      'INSERT INTO archivos(id,org_id,propietario_id,tipo,orden_id,campo_id,indice,clave_almacen,mime,bytes,sha256,estado,recibido_en,vence_en,actividad_id,instancia_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)',
      [
        id,
        u.org_id,
        u.id,
        opts.tipo,
        opts.orden ?? null,
        opts.campo ?? null,
        opts.indice ?? 0,
        u.org_id + '/' + id,
        opts.mime,
        datos.length,
        sha,
        'recibido',
        new Date(ctx.ahora()),
        opts.vence ?? null,
        opts.actividad ?? null,
        opts.instancia ?? null,
      ],
    );
  } catch (e) {
    await ctx.almacen.eliminar(u.org_id, id);
    throw e;
  }
  return (
    await ctx.repo.consultar<Archivo>('SELECT * FROM archivos WHERE org_id=$1 AND id=$2', [
      u.org_id,
      id,
    ])
  )[0];
}
export async function archivoAutorizado(ctx: Contexto, u: Usuario, id: string) {
  const f = (
    await ctx.repo.consultar<Archivo>('SELECT * FROM archivos WHERE org_id=$1 AND id=$2', [
      u.org_id,
      uuid(id),
    ])
  )[0];
  exigir(f, 'Archivo no encontrado', 404);
  if (u.rol === 'tecnico') {
    exigir(f.orden_id, 'Archivo no encontrado', 404);
    const orden = await ctx.repo.consultar(
      'SELECT id FROM ordenes WHERE id=$1 AND org_id=$2 AND tecnico_id=$3',
      [f.orden_id, u.org_id, u.id],
    );
    exigir(orden.length, 'Archivo no encontrado', 404);
  }
  exigir(
    f.estado === 'recibido' && (!f.vence_en || new Date(f.vence_en).getTime() > ctx.ahora()),
    'Evidencia vencida',
    410,
  );
  return f;
}
