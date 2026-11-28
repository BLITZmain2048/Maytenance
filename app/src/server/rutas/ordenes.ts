import { retencionDias } from '../servicios/retencion.ts';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { ordenAutorizada, crearEjecucion, detalleOrden } from '../servicios/ejecuciones.ts';
import { exigir, texto, uuid, type Contexto, type ConId } from '../servicios/contexto.ts';
import type { Orden } from '../../shared/modelo.ts';
export function rutasOrdenes(app: FastifyInstance, ctx: Contexto) {
  const { repo } = ctx;
  app.post<{ Params: { id: string }; Body: { tecnico_id: string } }>(
    '/ordenes/:id/reasignar',
    async (req) => {
      const u = req.usuario!,
        id = uuid(req.params.id),
        nuevo = uuid(req.body.tecnico_id);
      await repo.transaccion(async (tx) => {
        const o = await ordenAutorizada(tx, u, id);
        exigir(o.tecnico_id !== nuevo, 'La OT ya está asignada a este técnico');
        exigir(
          (
            await tx.consultar(
              "SELECT id FROM usuarios WHERE org_id=$1 AND id=$2 AND activo=true AND rol='tecnico'",
              [u.org_id, nuevo],
            )
          ).length,
          'Técnico inválido',
        );
        await tx.consultar('UPDATE ordenes SET tecnico_id=$3 WHERE org_id=$1 AND id=$2', [
          u.org_id,
          id,
          nuevo,
        ]);
        await tx.consultar(
          'INSERT INTO orden_reasignaciones(org_id,orden_id,anterior_id,nuevo_id,actor_id) VALUES($1,$2,$3,$4,$5)',
          [u.org_id, id, o.tecnico_id, nuevo, u.id],
        );
        await tx.consultar(
          "INSERT INTO ejecucion_eventos(id,org_id,ejecucion_id,op_id,tipo,motivo,ocurrido_en) SELECT $1,$2,id,$3,'reasignacion',$4,$5 FROM ejecuciones WHERE org_id=$2 AND orden_id=$6",
          [
            randomUUID(),
            u.org_id,
            randomUUID(),
            `Reasignada por ${u.id}: ${o.tecnico_id} ? ${nuevo}`,
            new Date(ctx.ahora()),
            id,
          ],
        );
      });
      return { mensaje: 'OT reasignada' };
    },
  );
  app.get('/resumen', async (req) => ({
    ordenes: (
      await repo.consultar<{ total: string }>(
        'SELECT count(*) AS total FROM ordenes WHERE org_id=$1',
        [req.usuario!.org_id],
      )
    )[0].total,
  }));
  app.get('/tecnicos', async (req) => ({
    tecnicos: await repo.consultar(
      "SELECT id,nombre FROM usuarios WHERE org_id=$1 AND rol='tecnico' AND activo=true",
      [req.usuario!.org_id],
    ),
  }));
  app.get('/ordenes', async (req) => ({
    ordenes: await repo.consultar(
      "SELECT o.*, (SELECT min(v) FROM (SELECT respuestas_vencen_en AS v FROM ejecuciones WHERE orden_id=o.id UNION ALL SELECT vence_en FROM archivos WHERE orden_id=o.id AND tipo IN ('evidencia','informe','respaldo')) fechas) AS vence_en FROM ordenes o WHERE org_id=$1 ORDER BY creada_en DESC",
      [req.usuario!.org_id],
    ),
  }));
  app.get<ConId>('/ordenes/:id', async (req) => detalleOrden(ctx, req.usuario!, req.params.id));
  app.post<{ Body: Omit<Orden, 'id' | 'estado_trabajo'> }>('/ordenes', async (req) => {
    const d = req.body;
    const u = req.usuario!;
    const codigo = texto(d.codigo, 'Código');
    const titulo = texto(d.titulo, 'Título');
    const equipo = texto(d.equipo, 'Equipo');
    const ubicacion = texto(d.ubicacion, 'Ubicación');
    exigir(
      (
        await repo.consultar(
          "SELECT id FROM usuarios WHERE org_id=$1 AND id=$2 AND rol='tecnico' AND activo=true",
          [u.org_id, uuid(d.tecnico_id)],
        )
      ).length,
      'Técnico inválido',
    );
    exigir(
      (
        await repo.consultar('SELECT id FROM publicaciones WHERE org_id=$1 AND id=$2', [
          u.org_id,
          uuid(d.publicacion_id),
        ])
      ).length,
      'Publicación inválida',
    );
    exigir(
      Number.isInteger(d.duracion_prevista_min) && d.duracion_prevista_min >= 0,
      'Duración inválida',
    );
    exigir(
      !Number.isNaN(Date.parse(d.inicio_previsto)) &&
        !Number.isNaN(Date.parse(d.fin_previsto)) &&
        Date.parse(d.fin_previsto) >= Date.parse(d.inicio_previsto),
      'Fechas inválidas',
    );
    const id = randomUUID();
    await repo.transaccion(async (tx) => {
      await tx.consultar(
        'INSERT INTO ordenes(id,org_id,codigo,titulo,equipo,ubicacion,tecnico_id,publicacion_id,inicio_previsto,fin_previsto,duracion_prevista_min,creada_por,cliente,planta,equipos,responsable_revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)',
        [
          id,
          u.org_id,
          codigo,
          titulo,
          equipo,
          ubicacion,
          d.tecnico_id,
          d.publicacion_id,
          d.inicio_previsto,
          d.fin_previsto,
          d.duracion_prevista_min,
          u.id,
          ...[d.cliente, d.planta, d.equipos, d.responsable_revision].map((v) =>
            v ? texto(v, 'Dato de portada', 2000) : '',
          ),
        ],
      );
      await crearEjecucion(tx, u.org_id, id);
    });
    return {
      id,
      advertencias:
        Math.max(
          d.duracion_prevista_min * 60000,
          Date.parse(d.fin_previsto) - Date.parse(d.inicio_previsto),
        ) >
        retencionDias() * 86400000
          ? [
              `La evidencia inicial puede vencer antes del cierre: ventana de ${retencionDias()} días`,
            ]
          : [],
    };
  });
}
