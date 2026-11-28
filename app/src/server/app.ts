import { estadoLatex, iniciarPreparacionLatex } from './servicios/latex/index.ts';
import { paquetesAprobados } from '../shared/paquetes-latex.ts';
import { rutasUsuarios } from './rutas/usuarios.ts';
import { rutasEjemplos } from './rutas/ejemplos.ts';
import { crearRespaldo } from './servicios/respaldo.ts';
import { purgar } from './servicios/retencion.ts';
import Fastify from 'fastify';
import estatico from '@fastify/static';
import { join } from 'node:path';
import { APP_DIR, dataDir } from './config.ts';
import { AlmacenLocal, type AlmacenArchivos } from './almacen.ts';
import { registrarAuth } from './rutas/auth.ts';
import { rutasPlantillas } from './rutas/plantillas.ts';
import { rutasFormularios } from './rutas/formularios.ts';
import { rutasVinculaciones } from './rutas/vinculaciones.ts';
import { rutasOrdenes } from './rutas/ordenes.ts';
import { rutasTecnico } from './rutas/tecnico.ts';
import { rutasArchivos } from './rutas/archivos.ts';
import { rutasOrganizacion } from './rutas/organizacion.ts';
import { rutasInformes } from './rutas/informes.ts';
import { ordenAutorizada } from './servicios/ejecuciones.ts';
import { ErrorHttp } from './servicios/contexto.ts';
import { DesbordePdf } from '../shared/render-pdf.ts';
import type { Repositorio } from './repositorio.ts';
declare module 'fastify' {
  interface FastifyRequest {
    liberarMutacion: (() => void) | null;
  }
}
export async function crearApp(
  repo: Repositorio,
  opciones: {
    ahora?: () => number;
    produccion?: boolean;
    estaticos?: boolean;
    almacen?: AlmacenArchivos;
  } = {},
) {
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  const ctx = {
    repo,
    almacen: opciones.almacen ?? new AlmacenLocal(dataDir()),
    ahora: opciones.ahora ?? Date.now,
  };
  const timer = setInterval(() => void purgar(ctx).catch(console.error), 15 * 60 * 1000);
  timer.unref();
  app.addHook('onListen', async () => {
    void iniciarPreparacionLatex();
  });
  app.addHook('onClose', async () => {
    clearInterval(timer);
  });
  let cola = Promise.resolve();
  app.decorateRequest('liberarMutacion', null);
  app.addHook('onRequest', async (req) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return;
    const anterior = cola;
    cola = new Promise<void>((resolve) => {
      req.liberarMutacion = resolve;
    });
    await anterior;
  });
  app.addHook('onResponse', async (req) => {
    req.liberarMutacion?.();
    req.liberarMutacion = null;
  });
  app.addContentTypeParser(
    ['application/pdf', 'image/jpeg', 'image/png'],
    { parseAs: 'buffer' },
    (_req, body, done) => done(null, body),
  );
  app.setErrorHandler((error, _req, res) => {
    if (error instanceof DesbordePdf)
      return res.code(409).send({ mensaje: error.message, advertencias: error.advertencias });
    if (error instanceof ErrorHttp)
      return res.code(error.statusCode).send({ mensaje: error.message, detalles: error.detalles });
    const e = error as { statusCode?: number; code?: string; message?: string };
    if (e.statusCode && e.statusCode < 500)
      return res.code(e.statusCode).send({ mensaje: e.message });
    if (e.code === '23505')
      return res.code(409).send({ mensaje: 'Ya existe un registro con ese identificador' });
    if (e.code === '22P02') return res.code(400).send({ mensaje: 'Identificador o dato inválido' });
    console.error(error);
    return res.code(500).send({ mensaje: 'No se pudo completar la operación' });
  });
  const { requiereSesion, requiereRol } = await registrarAuth(app, repo, opciones);
  await app.register(
    async (ing) => {
      ing.addHook('onRequest', requiereSesion);
      ing.addHook('onRequest', requiereRol('ingeniero'));
      ing.get('/latex/estado', async (_req, res) =>
        res
          .header('Cache-Control', 'no-store')
          .send({ ...estadoLatex(), paquetes: paquetesAprobados }),
      );
      rutasPlantillas(ing, ctx);
      rutasEjemplos(ing, ctx);
      rutasFormularios(ing, ctx);
      rutasVinculaciones(ing, ctx);
      rutasOrdenes(ing, ctx);
      rutasInformes(ing, ctx);
      rutasOrganizacion(ing, ctx);
      rutasUsuarios(ing, ctx);
      if (
        !opciones.produccion &&
        process.env.NODE_ENV !== 'production' &&
        process.env.DEV_RETENCION_TOKEN
      )
        ing.post<{ Params: { id: string } }>('/desarrollo/ordenes/:id/vencer', async (req, res) => {
          if (req.headers['x-retencion-token'] !== process.env.DEV_RETENCION_TOKEN)
            return res.code(403).send({ mensaje: 'Token requerido' });
          await ordenAutorizada(repo, req.usuario!, req.params.id);
          await repo.consultar(
            "UPDATE archivos SET vence_en=$1 WHERE orden_id=$2 AND org_id=$3 AND tipo IN ('evidencia','informe','respaldo')",
            [new Date(ctx.ahora() - 1), req.params.id, req.usuario!.org_id],
          );
          await repo.consultar(
            'UPDATE ejecuciones SET respuestas_vencen_en=$1 WHERE orden_id=$2 AND org_id=$3',
            [new Date(ctx.ahora() - 1), req.params.id, req.usuario!.org_id],
          );
          return purgar(ctx, req.params.id);
        });
      ing.get<{ Params: { id: string } }>('/ordenes/:id/respaldo.zip', async (req, res) => {
        const r = await crearRespaldo(ctx, req.usuario!, req.params.id);
        return res
          .header('Content-Disposition', 'attachment; filename="' + r.nombre + '"')
          .type('application/zip')
          .send(r.bytes);
      });

      ing.all('/*', async (_req, res) => res.code(404).send({ mensaje: 'Ruta no encontrada' }));
    },
    { prefix: '/api/ing' },
  );
  await app.register(
    async (tec) => {
      tec.addHook('onRequest', requiereSesion);
      tec.addHook('onRequest', requiereRol('tecnico'));
      rutasTecnico(tec, ctx);
    },
    { prefix: '/api/tec' },
  );
  await app.register(async (archivos) => {
    archivos.addHook('onRequest', requiereSesion);
    rutasArchivos(archivos, ctx);
  });
  if (opciones.estaticos) {
    await app.register(estatico, { root: join(APP_DIR, 'dist'), wildcard: false });
    app.setNotFoundHandler((req, res) =>
      req.url.startsWith('/api/')
        ? res.code(404).send({ mensaje: 'Ruta no encontrada' })
        : res.sendFile('index.html'),
    );
  }
  return app;
}
