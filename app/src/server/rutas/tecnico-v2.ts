import type { FastifyInstance } from 'fastify';
import type { Respuesta, EstadoActividad } from '../../shared/modelo.ts';
import {
  aplicarOperacionInstancia,
  posicionesV2,
  validarRespuestasV2,
  type OperacionInstancia,
} from '../../shared/multiactividad.ts';
import { detalleOrden, idempotente } from '../servicios/ejecuciones.ts';
import { exigir, uuid, ErrorHttp, type Contexto, type ConId } from '../servicios/contexto.ts';
import { retencionDias } from '../servicios/retencion.ts';
export function rutasTecnicoV2(app: FastifyInstance, ctx: Contexto) {
  type Cambio = {
    opId: string;
    revisionBase: number;
    actividadId: string;
    instanciaId?: string;
    campoId?: string;
    respuesta?: Respuesta;
    estado?: EstadoActividad;
    motivo?: string;
  };
  async function guardar(
    tx: Contexto['repo'],
    u: NonNullable<import('fastify').FastifyRequest['usuario']>,
    id: string,
    revisionBase: number,
    accion: (d: Awaited<ReturnType<typeof detalleOrden>>) => void,
  ) {
    const d = await detalleOrden({ ...ctx, repo: tx }, u, id);
    exigir(d.formulario.nativaV2, 'La publicación histórica usa la API v1', 409);
    exigir(!d.ejecucion.entregada_en, 'La ejecución ya fue entregada', 409);
    exigir(
      Number.isInteger(revisionBase) && revisionBase >= 0 && revisionBase <= d.ejecucion.revision,
      'Revisión desactualizada. Recupera el trabajo antes de editar',
      409,
    );
    accion(d);
    const r = d.ejecucion.respuestasV2!;
    const errores = validarRespuestasV2(d.formulario.esquemaV2!, r, false);
    exigir(!errores.length, errores.join('; '));
    for (const p of posicionesV2(d.formulario.esquemaV2!, r)) {
      if (
        p.campo.tipo !== 'foto' ||
        p.respuesta?.estado !== 'valor' ||
        !Array.isArray(p.respuesta.valor)
      )
        continue;
      exigir(
        new Set(p.respuesta.valor).size === p.respuesta.valor.length,
        'Foto duplicada en el campo',
      );
      for (const [indice, idFoto] of p.respuesta.valor.entries()) {
        const previo = (
          await tx.consultar<{
            orden_id: string;
            campo_id: string;
            actividad_id: string;
            instancia_id: string;
            indice: number;
            propietario_id: string;
          }>('SELECT * FROM archivos WHERE id=$1', [uuid(idFoto)])
        )[0];
        if (previo) {
          exigir(
            previo.orden_id === id &&
              previo.campo_id === p.campo.id &&
              previo.actividad_id === p.actividad &&
              (previo.instancia_id ?? '') === p.instancia &&
              previo.propietario_id === u.id,
            'Foto pertenece a otra posición u orden',
            409,
          );
          await tx.consultar('UPDATE archivos SET indice=$1 WHERE id=$2 AND org_id=$3', [
            indice,
            idFoto,
            u.org_id,
          ]);
        } else
          await tx.consultar(
            "INSERT INTO archivos(id,org_id,propietario_id,tipo,orden_id,campo_id,actividad_id,instancia_id,indice,clave_almacen,mime,estado,vence_en) VALUES($1,$2,$3,'evidencia',$4,$5,$6,$7,$8,$9,'image/jpeg','pendiente',$10)",
            [
              idFoto,
              u.org_id,
              u.id,
              id,
              p.campo.id,
              p.actividad,
              p.instancia || null,
              indice,
              u.org_id + '/' + idFoto,
              new Date(ctx.ahora() + retencionDias() * 86400000),
            ],
          );
      }
    }
    await tx.consultar(
      'UPDATE ejecuciones SET respuestas=$1,revision=revision+1,primera_recepcion_en=coalesce(primera_recepcion_en,$2),respuestas_vencen_en=coalesce(respuestas_vencen_en,$3) WHERE org_id=$4 AND id=$5',
      [
        r,
        new Date(ctx.ahora()),
        new Date(ctx.ahora() + retencionDias() * 86400000),
        u.org_id,
        d.ejecucion.id,
      ],
    );
    return { revision: d.ejecucion.revision + 1, estado: 'Recibido en servidor' };
  }
  app.put<ConId & { Body: Cambio }>('/ordenes/:id/v2/respuestas', async (req) => {
    await detalleOrden(ctx, req.usuario!, req.params.id);
    const b = req.body;
    return idempotente(ctx.repo, req.usuario!, b.opId, { ruta: req.url, ...b }, (tx) =>
      guardar(tx, req.usuario!, req.params.id, b.revisionBase, (d) => {
        const r = d.ejecucion.respuestasV2!;
        let campos;
        if (b.actividadId === 'generales' || b.actividadId === 'cierre') campos = r[b.actividadId];
        else {
          const i = r.actividades[b.actividadId]?.find((i) => i.instanciaId === b.instanciaId);
          exigir(i, 'Instancia no encontrada', 404);
          campos = i.campos;
          if (b.estado !== undefined) i.estado = b.estado;
          if (b.motivo !== undefined) {
            exigir(typeof b.motivo === 'string' && b.motivo.length <= 20000, 'Motivo inválido');
            i.motivo = b.motivo;
          }
        }
        if (b.campoId !== undefined) {
          exigir(b.respuesta, 'Respuesta requerida');
          campos[b.campoId] = b.respuesta;
        }
      }),
    );
  });
  app.post<ConId & { Body: OperacionInstancia & { opId: string; revisionBase: number } }>(
    '/ordenes/:id/v2/instancias',
    async (req) => {
      await detalleOrden(ctx, req.usuario!, req.params.id);
      const b = req.body;
      return idempotente(ctx.repo, req.usuario!, b.opId, { ruta: req.url, ...b }, async (tx) => {
        const resultado = await guardar(tx, req.usuario!, req.params.id, b.revisionBase, (d) => {
          try {
            d.ejecucion.respuestasV2 = aplicarOperacionInstancia(
              d.formulario.esquemaV2!,
              d.ejecucion.respuestasV2!,
              b,
            ).respuestas;
          } catch (e) {
            throw new ErrorHttp(400, (e as Error).message);
          }
        });
        if (b.tipo === 'eliminar')
          await tx.consultar(
            'UPDATE archivos SET retirada_en=coalesce(retirada_en,$1) WHERE org_id=$2 AND orden_id=$3 AND actividad_id=$4 AND instancia_id=$5',
            [
              new Date(ctx.ahora()),
              req.usuario!.org_id,
              req.params.id,
              b.actividadId,
              b.instanciaId,
            ],
          );
        return resultado;
      });
    },
  );
}
