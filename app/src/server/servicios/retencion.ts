import { randomUUID } from 'node:crypto';
import type { Contexto } from './contexto.ts';
export const retencionDias = () => {
  const n = Number(process.env.RETENCION_DIAS || 7);
  if (!Number.isFinite(n) || n <= 0) throw new Error('RETENCION_DIAS debe ser positivo');
  return n;
};
export function minimoVencimiento(fechas: (string | null | undefined)[]) {
  const ms = fechas.filter(Boolean).map((x) => new Date(x!).getTime());
  return ms.length ? new Date(Math.min(...ms)).toISOString() : null;
}
export async function purgar(ctx: Contexto, orden?: string) {
  const fecha = new Date(ctx.ahora());
  const archivos = await ctx.repo.consultar<{ id: string; org_id: string }>(
    "SELECT id,org_id FROM archivos WHERE tipo IN ('evidencia','informe','respaldo') AND vence_en <= $1 AND estado <> 'eliminado' AND ($2::uuid IS NULL OR orden_id=$2)",
    [fecha, orden ?? null],
  );
  for (const a of archivos) {
    let error = '';
    try {
      await ctx.almacen.eliminar(a.org_id, a.id);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') error = String(e);
    }
    await ctx.repo.consultar(
      'UPDATE archivos SET estado=$1,eliminado_en=$2,intentos_eliminacion=intentos_eliminacion+1,ultimo_error=$3 WHERE org_id=$4 AND id=$5',
      [
        error ? 'error_eliminacion' : 'eliminado',
        error ? null : fecha,
        error || null,
        a.org_id,
        a.id,
      ],
    );
    await ctx.repo.consultar(
      'INSERT INTO registro_retencion(id,org_id,archivo_id,accion,resultado,detalle,en) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [
        randomUUID(),
        a.org_id,
        a.id,
        'eliminar_archivo',
        error ? 'error' : 'correcto',
        error || 'Archivo físico eliminado',
        fecha,
      ],
    );
  }
  await ctx.repo.transaccion(async (tx) => {
    const ejecuciones = await tx.consultar<{ id: string; org_id: string }>(
      "UPDATE ejecuciones SET respuestas='{}',observaciones='',datos_vencidos=true WHERE respuestas_vencen_en <= $1 AND NOT datos_vencidos AND ($2::uuid IS NULL OR orden_id=$2) RETURNING id,org_id",
      [fecha, orden ?? null],
    );
    for (const e of ejecuciones) {
      await tx.consultar(
        "UPDATE ejecucion_eventos SET motivo='' WHERE org_id=$1 AND ejecucion_id=$2",
        [e.org_id, e.id],
      );
      await tx.consultar(
        "INSERT INTO registro_retencion(id,org_id,ejecucion_id,accion,resultado,detalle,en) VALUES($1,$2,$3,'borrar_respuestas','correcto','datos vencidos',$4)",
        [randomUUID(), e.org_id, e.id, fecha],
      );
    }
  });
  return { archivos: archivos.length };
}
