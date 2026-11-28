import { avanceV1, avanceV2 } from '../../shared/avance.ts';
import type { Esquema, EsquemaV2, RespuestasV2, Orden } from '../../shared/modelo.ts';
import { rutasTecnicoV2 } from './tecnico-v2.ts';
import { validarRespuestasV2, posicionesV2 } from '../../shared/multiactividad.ts';
import { retencionDias } from '../servicios/retencion.ts';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { camposDe, type Respuestas } from '../../shared/modelo.ts';
import { validarBorrador, validarRespuestas } from '../../shared/formularios.ts';
import {
  detalleOrden,
  idempotente,
  ordenAutorizada,
  verificarFotos,
} from '../servicios/ejecuciones.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
import {
  exigir,
  huella,
  uuid,
  ErrorHttp,
  type Contexto,
  type ConId,
} from '../servicios/contexto.ts';
export function rutasTecnico(app: FastifyInstance, ctx: Contexto) {
  const { repo } = ctx;
  rutasTecnicoV2(app, ctx);
  app.get('/ordenes', async (req) => {
    const filas = await repo.consultar<
      Pick<Orden, 'id' | 'codigo' | 'titulo' | 'estado_trabajo'> & {
        esquema: Esquema | EsquemaV2;
        respuestas: Respuestas | RespuestasV2;
      }
    >(
      `SELECT o.id,o.codigo,o.titulo,o.estado_trabajo,f.esquema,e.respuestas
        FROM ordenes o
        JOIN publicaciones p ON p.org_id=o.org_id AND p.id=o.publicacion_id
        JOIN formulario_versiones f ON f.org_id=o.org_id AND f.id=p.formulario_version_id
        JOIN ejecuciones e ON e.org_id=o.org_id AND e.orden_id=o.id
        WHERE o.org_id=$1 AND o.tecnico_id=$2 ORDER BY o.creada_en`,
      [req.usuario!.org_id, req.usuario!.id],
    );
    return {
      ordenes: filas.map(({ esquema, respuestas, ...orden }) => ({
        ...orden,
        avance:
          'formato' in esquema
            ? avanceV2(esquema, respuestas.formato === 2 ? (respuestas as RespuestasV2) : null)
            : avanceV1(esquema, respuestas as Respuestas),
      })),
    };
  });
  app.get<ConId>('/ordenes/:id', async (req) => detalleOrden(ctx, req.usuario!, req.params.id));
  app.put<
    ConId & {
      Body: { opId: string; revisionBase: number; respuestas: Respuestas; observaciones?: string };
    }
  >('/ordenes/:id/respuestas', async (req) => {
    const d = await detalleOrden(ctx, req.usuario!, req.params.id);
    const b = req.body;
    exigir(
      b.observaciones === undefined ||
        (typeof b.observaciones === 'string' && b.observaciones.length <= 20000),
      'Observaciones inválidas',
    );
    exigir(
      !d.formulario.nativaV2 && d.ejecucion.respuestas.formato !== (2 as unknown),
      'Utiliza la API de respuestas v2',
      409,
    );
    const errores = validarBorrador(d.formulario.esquema, b.respuestas);
    exigir(!errores.length, 'Respuestas inválidas: ' + errores.join(', '));
    return idempotente(repo, req.usuario!, b.opId, { ruta: req.url, ...b }, async (tx) => {
      const vigente = await detalleOrden({ ...ctx, repo: tx }, req.usuario!, req.params.id);
      exigir(!vigente.ejecucion.entregada_en, 'La ejecución ya fue entregada', 409);
      exigir(
        Number.isInteger(b.revisionBase) &&
          b.revisionBase >= 0 &&
          b.revisionBase <= vigente.ejecucion.revision,
        'Revisión base inválida',
        409,
      );
      const respuestas = { ...vigente.ejecucion.respuestas, ...b.respuestas };
      for (const c of camposDe(d.formulario.esquema).filter((c) => c.tipo === 'foto')) {
        const r = b.respuestas[c.id];
        if (r?.estado !== 'valor' || !Array.isArray(r.valor)) continue;
        for (const [indice, id] of r.valor.entries()) {
          uuid(id);
          const existente = (
            await tx.consultar<{
              orden_id: string;
              campo_id: string;
              propietario_id: string;
              indice: number;
            }>('SELECT * FROM archivos WHERE id=$1', [id])
          )[0];
          if (existente)
            exigir(
              existente.orden_id === d.orden.id &&
                existente.campo_id === c.id &&
                existente.propietario_id === req.usuario!.id &&
                existente.indice === indice,
              'Foto pertenece a otra posición u orden',
              409,
            );
          else
            await tx.consultar(
              "INSERT INTO archivos(id,org_id,propietario_id,tipo,orden_id,campo_id,indice,clave_almacen,mime,estado) VALUES($1,$2,$3,'evidencia',$4,$5,$6,$7,'image/jpeg','pendiente')",
              [
                id,
                req.usuario!.org_id,
                req.usuario!.id,
                d.orden.id,
                c.id,
                indice,
                req.usuario!.org_id + '/' + id,
              ],
            );
        }
      }
      const fecha = new Date(ctx.ahora());
      const vence = new Date(ctx.ahora() + retencionDias() * 86400000);
      await tx.consultar(
        'UPDATE ejecuciones SET respuestas=$1,observaciones=$6,revision=revision+1,primera_recepcion_en=coalesce(primera_recepcion_en,$2),respuestas_vencen_en=coalesce(respuestas_vencen_en,$3) WHERE org_id=$4 AND id=$5',
        [
          respuestas,
          fecha,
          vence,
          req.usuario!.org_id,
          vigente.ejecucion.id,
          b.observaciones ?? vigente.ejecucion.observaciones,
        ],
      );
      return {
        revision: vigente.ejecucion.revision + 1,
        estado: 'Recibido en servidor',
        conflicto:
          b.revisionBase !== vigente.ejecucion.revision
            ? {
                revisionBase: b.revisionBase,
                revisionServidor: vigente.ejecucion.revision,
                campos: Object.keys(b.respuestas),
                politica: 'última escritura por campo gana',
              }
            : null,
      };
    });
  });
  app.put<{
    Params: { archivoId: string };
    Querystring: {
      orden: string;
      campo: string;
      actividad?: string;
      instancia?: string;
      indice: string;
      sha256: string;
    };
    Body: Buffer;
  }>('/archivos/:archivoId', { bodyLimit: 10 * 1024 * 1024 }, async (req) => {
    const q = req.query;
    const d = await detalleOrden(ctx, req.usuario!, q.orden);
    const posicion = q.actividad
      ? posicionesV2(d.formulario.esquemaV2!, d.ejecucion.respuestasV2!).find(
          (p) =>
            p.actividad === q.actividad &&
            p.instancia === (q.instancia ?? '') &&
            p.campo.id === q.campo,
        )
      : undefined;
    const c = q.actividad
      ? posicion?.campo
      : camposDe(d.formulario.esquema).find((c) => c.id === q.campo && c.tipo === 'foto');
    exigir(!d.formulario.nativaV2 || q.actividad, 'Indica actividad e instancia');
    if (q.actividad)
      exigir(
        posicion?.respuesta?.estado === 'valor' &&
          Array.isArray(posicion.respuesta.valor) &&
          posicion.respuesta.valor[Number(q.indice)] === req.params.archivoId,
        'La foto no está referenciada en esta posición',
        409,
      );
    exigir(c, 'Campo de fotografía inválido');
    const existente = await repo.consultar('SELECT id FROM archivos WHERE id=$1', [
      uuid(req.params.archivoId),
    ]);
    exigir(existente.length || !d.ejecucion.entregada_en, 'La ejecución ya fue entregada', 409);
    exigir(
      Number.isInteger(Number(q.indice)) &&
        Number(q.indice) >= 0 &&
        Number(q.indice) < (c.fotos?.max ?? Infinity),
      'Índice de foto inválido',
    );
    exigir(huella(req.body) === q.sha256, 'La huella del archivo no coincide');
    try {
      const doc = await PDFDocument.create();
      const img = await doc.embedJpg(req.body);
      exigir(Math.max(img.width, img.height) <= 2000, 'La foto debe tener como máximo 2000 px');
    } catch (e) {
      if (e instanceof ErrorHttp) throw e;
      throw new ErrorHttp(400, 'La fotografía JPEG no es compatible');
    }
    const f = await repo.transaccion((tx) =>
      guardarArchivo({ ...ctx, repo: tx }, req.usuario!, req.body, {
        id: uuid(req.params.archivoId),
        tipo: 'evidencia',
        mime: 'image/jpeg',
        orden: d.orden.id,
        campo: c.id,
        actividad: q.actividad,
        instancia: q.instancia || undefined,
        indice: Number(q.indice),
        vence: new Date(ctx.ahora() + retencionDias() * 86400000),
      }),
    );
    return { id: f.id, estado: f.estado };
  });
  app.post<ConId & { Body: { opId: string; tipo: string; motivo?: string; ocurridoEn: string } }>(
    '/ordenes/:id/eventos',
    async (req) => {
      const d = await detalleOrden(ctx, req.usuario!, req.params.id);
      const b = req.body;
      exigir(['inicio', 'pausa', 'reanudacion', 'impedimento'].includes(b.tipo), 'Evento inválido');
      exigir(
        !Number.isNaN(Date.parse(b.ocurridoEn)) && Date.parse(b.ocurridoEn) <= ctx.ahora() + 60000,
        'Fecha de evento inválida',
      );
      exigir(
        !['pausa', 'impedimento'].includes(b.tipo) ||
          (typeof b.motivo === 'string' && b.motivo.trim().length > 0),
        'Indica el motivo',
      );
      return idempotente(repo, req.usuario!, b.opId, { ruta: req.url, ...b }, async (tx) => {
        exigir(!d.ejecucion.entregada_en, 'La ejecución ya fue entregada', 409);
        const prev = d.eventos.at(-1)?.tipo;
        exigir(b.tipo !== 'inicio' || !prev, 'El trabajo ya comenzó', 409);
        exigir(b.tipo === 'inicio' || !!prev, 'Inicia el trabajo primero', 409);
        const fecha = new Date(b.ocurridoEn);
        exigir(
          !d.eventos.length || fecha.getTime() >= new Date(d.eventos.at(-1)!.ocurrido_en).getTime(),
          'Los eventos deben conservar su orden',
        );
        await tx.consultar(
          'INSERT INTO ejecucion_eventos(id,org_id,ejecucion_id,op_id,tipo,motivo,ocurrido_en) VALUES($1,$2,$3,$4,$5,$6,$7)',
          [
            randomUUID(),
            req.usuario!.org_id,
            d.ejecucion.id,
            b.opId,
            b.tipo,
            b.motivo ?? '',
            fecha,
          ],
        );
        await tx.consultar('UPDATE ordenes SET estado_trabajo=$1 WHERE org_id=$2 AND id=$3', [
          ['pausa', 'impedimento'].includes(b.tipo) ? 'pausada' : 'en_ejecucion',
          req.usuario!.org_id,
          d.orden.id,
        ]);
        return { recibido: true };
      });
    },
  );
  app.post<ConId & { Body: { opId: string } }>('/ordenes/:id/entregar', async (req) => {
    const d = await detalleOrden(ctx, req.usuario!, req.params.id);
    return idempotente(
      repo,
      req.usuario!,
      req.body.opId,
      { ruta: req.url, ...req.body },
      async (tx) => {
        exigir(!d.ejecucion.entregada_en, 'La ejecución ya fue entregada', 409);
        const vigente = await detalleOrden({ ...ctx, repo: tx }, req.usuario!, req.params.id);
        const faltantes =
          vigente.formulario.nativaV2 || vigente.ejecucion.respuestas.formato === (2 as unknown)
            ? validarRespuestasV2(vigente.formulario.esquemaV2!, vigente.ejecucion.respuestasV2!)
            : validarRespuestas(vigente.formulario.esquema, vigente.ejecucion.respuestas);
        if (faltantes.length)
          throw new ErrorHttp(400, 'Resuelve los campos pendientes antes de entregar', faltantes);
        const fecha = new Date(ctx.ahora());
        await tx.consultar(
          'UPDATE ejecuciones SET entregada_en=$1,primera_recepcion_en=coalesce(primera_recepcion_en,$1),respuestas_vencen_en=coalesce(respuestas_vencen_en,$4) WHERE org_id=$2 AND id=$3',
          [
            fecha,
            req.usuario!.org_id,
            d.ejecucion.id,
            new Date(ctx.ahora() + retencionDias() * 86400000),
          ],
        );
        await tx.consultar(
          "UPDATE ordenes SET estado_trabajo='terminada_en_terreno' WHERE org_id=$1 AND id=$2",
          [req.usuario!.org_id, d.orden.id],
        );
        await tx.consultar(
          "INSERT INTO ejecucion_eventos(id,org_id,ejecucion_id,op_id,tipo,ocurrido_en) VALUES($1,$2,$3,$4,'entrega',$5)",
          [randomUUID(), req.usuario!.org_id, d.ejecucion.id, req.body.opId, fecha],
        );
        const final = await detalleOrden({ ...ctx, repo: tx }, req.usuario!, d.orden.id);
        return { estado: 'terminada_en_terreno', estadoEnvio: final.estadoEnvio };
      },
    );
  });
}
