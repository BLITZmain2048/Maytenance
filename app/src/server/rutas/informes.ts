import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../config.ts';
import { detalleOrden } from '../servicios/ejecuciones.ts';
import { generarPdf } from '../servicios/render.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
import { plantilla, formulario } from '../servicios/versiones.ts';
import { exigir, type Contexto, type ConId } from '../servicios/contexto.ts';
import { camposDe, type Respuestas } from '../../shared/modelo.ts';
import { iniciarRespuestasV2, proyectarV2ParaRender } from '../../shared/multiactividad.ts';
import type { DatosSistema } from '../../shared/datos-sistema.ts';
export function rutasInformes(app: FastifyInstance, ctx: Contexto) {
  app.get('/ejemplo-foto', async (_req, res) =>
    res
      .type('image/jpeg')
      .send(await readFile(join(APP_DIR, 'assets/ejemplos/_comun/placa-caracteristicas.jpg'))),
  );
  app.post<ConId & { Body: { formularioId: string } }>(
    '/plantillas/:id/preview',
    async (req, res) => {
      const p = await plantilla(ctx.repo, req.usuario!.org_id, req.params.id);
      const f = await formulario(ctx.repo, req.usuario!.org_id, req.body.formularioId);
      const respuestas: Respuestas = {};
      const foto = await readFile(
        join(APP_DIR, 'assets/ejemplos/_comun/placa-caracteristicas.jpg'),
      );
      const ejemplo = await guardarArchivo(ctx, req.usuario!, foto, {
        tipo: 'recurso_plantilla',
        mime: 'image/jpeg',
      });
      for (const c of camposDe(f.esquema))
        respuestas[c.id] = {
          estado: 'valor',
          valor:
            c.tipo === 'foto'
              ? [ejemplo.id]
              : c.tipo === 'numero'
                ? 68.5
                : c.tipo === 'casilla'
                  ? true
                  : c.tipo === 'fecha'
                    ? '2026-11-26'
                    : c.tipo === 'seleccion'
                      ? (c.opciones?.[0] ?? 'Ejemplo')
                      : 'Inspección de motor · señal y piñón',
        };
      const multi = f.nativaV2 ? iniciarRespuestasV2(f.esquemaV2!, randomUUID) : undefined;
      if (multi) {
        for (const a of f.esquemaV2!.actividades) {
          const original = multi.actividades[a.id][0] ?? {
            instanciaId: randomUUID(),
            orden: 0,
            campos: {},
          };
          multi.actividades[a.id] = Array.from({ length: a.tipo === 'fija' ? 1 : 3 }, (_, n) => ({
            ...original,
            instanciaId: randomUUID(),
            orden: n,
            titulo: a.titulo + ' ' + (n + 1),
            estado: 'realizada',
            campos: Object.fromEntries(a.campos.map((c) => [c.id, respuestas[a.id + '.' + c.id]])),
          }));
        }
        const vista = proyectarV2ParaRender(f.esquemaV2!, multi);
        Object.assign(respuestas, vista.respuestas);
      }
      const org = (
        await ctx.repo.consultar<{ nombre: string; logo_archivo_id: string }>(
          'SELECT * FROM organizaciones WHERE org_id=$1',
          [req.usuario!.org_id],
        )
      )[0];
      const salida = await generarPdf(
        ctx,
        req.usuario!,
        p,
        f,
        respuestas,
        false,
        {
          empresa_nombre: org?.nombre ?? 'Empresa de ejemplo',
          empresa_logo: org?.logo_archivo_id,
          cliente: 'Cliente de ejemplo',
          planta: 'Planta de ejemplo',
          equipos: 'TG-01, TG-02, TG-03',
          informe_version: '1',
        },
        multi,
        [
          {
            version: 1,
            fecha: new Date(ctx.ahora()).toISOString(),
            elaboro: 'Técnico de ejemplo',
            reviso: req.usuario!.nombre,
          },
        ],
      );
      if ('mensajes' in salida)
        res.header(
          'X-Latex-Mensajes',
          encodeURIComponent(
            JSON.stringify(
              salida.mensajes
                ?.slice(0, 10)
                .map((m) => ({ ...m, mensaje: m.mensaje.slice(0, 160) })),
            ),
          ),
        );
      return res.type('application/pdf').send(Buffer.from(salida.pdf));
    },
  );
  app.post<ConId & { Body: { confirmarAdvertencias?: boolean } }>(
    '/ordenes/:id/informes',
    async (req) => {
      const d = await detalleOrden(ctx, req.usuario!, req.params.id);
      exigir(d.ejecucion.entregada_en, 'La ejecución debe estar entregada');
      const tecnico = (
        await ctx.repo.consultar<{ nombre: string }>(
          'SELECT nombre FROM usuarios WHERE org_id=$1 AND id=$2',
          [req.usuario!.org_id, d.orden.tecnico_id],
        )
      )[0];
      const organizacion = (
        await ctx.repo.consultar<{ nombre: string; direccion: string; logo_archivo_id: string }>(
          'SELECT * FROM organizaciones WHERE org_id=$1',
          [req.usuario!.org_id],
        )
      )[0];
      const versiones = await ctx.repo.consultar<{ version: number }>(
        'SELECT version FROM informes WHERE org_id=$1 AND orden_id=$2 ORDER BY version DESC',
        [req.usuario!.org_id, d.orden.id],
      );
      const version = (versiones[0]?.version ?? 0) + 1;
      const instancias = Object.values(d.ejecucion.respuestasV2?.actividades ?? {}).flat();
      const sistema: DatosSistema = {
        empresa_nombre: organizacion?.nombre,
        empresa_direccion: organizacion?.direccion,
        empresa_logo: organizacion?.logo_archivo_id,
        cliente: d.orden.cliente,
        planta: d.orden.planta,
        equipos: d.orden.equipos,
        responsable_revision: d.orden.responsable_revision,
        informe_version: String(version),
        total_actividades: String(instancias.length),
        actividades_realizadas: String(instancias.filter((i) => i.estado === 'realizada').length),
        ot_codigo: d.orden.codigo,
        ot_titulo: d.orden.titulo,
        ot_equipo: d.orden.equipo,
        ot_ubicacion: d.orden.ubicacion,
        tecnico_nombre: tecnico.nombre,
        ingeniero_nombre: req.usuario!.nombre,
        fecha_entrega: new Date(d.ejecucion.entregada_en!).toISOString(),
        fecha_generacion: new Date(ctx.ahora()).toISOString(),
        publicacion: `${d.publicacion.nombre} · plantilla v${d.publicacion.plantillaVersion} · formulario v${d.publicacion.formularioVersion} · vinculación v${d.publicacion.vinculacionVersion}`,
      };
      const salida = await generarPdf(
        ctx,
        req.usuario!,
        d.plantilla,
        d.formulario,
        d.ejecucion.respuestas,
        !!req.body.confirmarAdvertencias,
        sistema,
        d.ejecucion.respuestasV2,
        [
          ...(await ctx.repo.consultar<import('../../shared/portada.ts').RevisionInforme>(
            'SELECT version,generado_en AS fecha,elaboro,reviso,aprobo,aprobado_en FROM informes WHERE org_id=$1 AND orden_id=$2 ORDER BY version',
            [req.usuario!.org_id, d.orden.id],
          )),
          {
            version,
            fecha: sistema.fecha_generacion!,
            elaboro: tecnico.nombre,
            reviso: req.usuario!.nombre,
          },
        ],
      );
      const fotosIncluidas = new Set(
        Object.values(d.ejecucion.respuestas).flatMap((r) =>
          r.estado === 'valor' && Array.isArray(r.valor) ? r.valor : [],
        ),
      );
      const vencimientos = [
        d.ejecucion.respuestas_vencen_en,
        ...d.archivos.filter((a) => fotosIncluidas.has(a.id)).map((a) => a.vence_en),
      ]
        .filter(Boolean)
        .map((x) => new Date(x!).getTime());
      const vence = new Date(Math.min(...vencimientos));
      const f = await guardarArchivo(ctx, req.usuario!, salida.pdf, {
        tipo: 'informe',
        mime: 'application/pdf',
        orden: d.orden.id,
        vence,
      });
      const id = randomUUID();
      await ctx.repo.consultar(
        'INSERT INTO informes(id,org_id,orden_id,publicacion_id,archivo_id,revision_respuestas,generado_por,vence_en,advertencias,datos_sistema,version,elaboro,reviso) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
        [
          id,
          req.usuario!.org_id,
          d.orden.id,
          d.orden.publicacion_id,
          f.id,
          d.ejecucion.revision,
          req.usuario!.id,
          vence,
          'log' in salida
            ? [...salida.advertencias, '[LaTeX] ' + String(salida.log)]
            : salida.advertencias,
          sistema,
          version,
          tecnico.nombre,
          req.usuario!.nombre,
        ],
      );
      await ctx.repo.consultar(
        "UPDATE ordenes SET estado_trabajo='en_revision' WHERE org_id=$1 AND id=$2",
        [req.usuario!.org_id, d.orden.id],
      );
      return { id, archivo_id: f.id, advertencias: salida.advertencias };
    },
  );
  app.post<ConId>('/informes/:id/aprobar', async (req) => {
    const filas = await ctx.repo.consultar<{ orden_id: string }>(
      'UPDATE informes SET aprobo=$1,aprobado_en=$2 WHERE org_id=$3 AND id=$4 AND aprobado_en IS NULL RETURNING orden_id',
      [req.usuario!.nombre, new Date(ctx.ahora()), req.usuario!.org_id, req.params.id],
    );
    exigir(filas.length, 'Informe inexistente o ya aprobado', 409);
    await ctx.repo.consultar(
      "UPDATE ordenes SET estado_trabajo='aprobada' WHERE org_id=$1 AND id=$2",
      [req.usuario!.org_id, filas[0].orden_id],
    );
    return { ok: true };
  });
  app.get('/informes', async (req) => ({
    informes: await ctx.repo.consultar(
      'SELECT i.*,o.codigo,o.titulo FROM informes i JOIN ordenes o ON o.id=i.orden_id AND o.org_id=i.org_id WHERE i.org_id=$1 ORDER BY i.generado_en DESC',
      [req.usuario!.org_id],
    ),
  }));
}
