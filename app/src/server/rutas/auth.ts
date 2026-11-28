import { randomUUID } from 'node:crypto';
import { hashContrasena, verificarContrasena } from '../contrasenas.ts';
import { exigir } from '../servicios/contexto.ts';
import cookie from '@fastify/cookie';
import type { FastifyInstance } from 'fastify';
import type { Repositorio } from '../repositorio.ts';
import type { Usuario } from '../../shared/tipos.ts';
import {
  crearAutenticacion,
  tokenHash,
  type Ingreso,
  type OpcionesAuth,
} from '../servicios/auth.ts';
declare module 'fastify' {
  interface FastifyRequest {
    usuario: Usuario | null;
  }
}
export async function registrarAuth(
  app: FastifyInstance,
  repo: Repositorio,
  opciones: OpcionesAuth,
) {
  app.decorateRequest('usuario', null);
  await app.register(cookie);
  const auth = await crearAutenticacion(repo, opciones);
  const produccion = opciones.produccion ?? process.env.NODE_ENV === 'production';
  app.addHook('onRequest', async (req, res) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return;
    const origin = req.headers.origin;
    const esperado = req.protocol + '://' + req.host;
    const desarrollo =
      !produccion &&
      ['http://127.0.0.1:5173', 'http://localhost:5173'].includes(origin ?? '') &&
      ['127.0.0.1:8787', 'localhost:8787'].includes(req.host);
    if (origin !== esperado && !desarrollo)
      return res.code(403).send({ mensaje: 'Origen no autorizado' });
  });
  app.post<{ Body: Ingreso }>(
    '/api/auth/ingresar',
    {
      schema: {
        body: {
          type: 'object',
          required: ['nombreUsuario', 'contrasena'],
          additionalProperties: false,
          properties: {
            nombreUsuario: { type: 'string', minLength: 1, maxLength: 100 },
            contrasena: { type: 'string', minLength: 1, maxLength: 1024 },
          },
        },
      },
    },
    auth.ingresar,
  );
  app.get('/api/auth/yo', { preHandler: auth.requiereSesion }, async (req) => ({
    usuario: req.usuario,
  }));
  app.post('/api/auth/salir', { preHandler: auth.requiereSesion }, async (req, res) => {
    await repo.consultar('DELETE FROM sesiones WHERE id_hash=$1 AND org_id=$2', [
      tokenHash(req.cookies.bm_sesion!),
      req.usuario!.org_id,
    ]);
    return res.clearCookie('bm_sesion', { path: '/' }).send({ mensaje: 'Sesión cerrada' });
  });
  app.post<{ Body: { actual: string; nueva: string; confirmacion: string } }>(
    '/api/auth/contrasena',
    { preHandler: auth.requiereSesion },
    async (req, res) => {
      const u = await repo.usuario(req.usuario!.nombre_usuario),
        d = req.body;
      exigir(
        u &&
          typeof d.actual === 'string' &&
          (await verificarContrasena(d.actual, u.hash_contrasena)),
        'Contraseña actual incorrecta',
        403,
      );
      exigir(
        typeof d.nueva === 'string' && d.nueva.length >= 10 && d.nueva.length <= 1024,
        'La contraseña debe tener entre 10 y 1024 caracteres',
      );
      exigir(d.nueva === d.confirmacion, 'La confirmación no coincide');
      exigir(
        !(await verificarContrasena(d.nueva, u!.hash_contrasena)),
        'Debe ser distinta de la contraseña actual',
      );
      const hash = await hashContrasena(d.nueva);
      await repo.transaccion(async (tx) => {
        await tx.consultar(
          'UPDATE usuarios SET hash_contrasena=$3,contrasena_temporal=false WHERE org_id=$1 AND id=$2',
          [u!.org_id, u!.id, hash],
        );
        await tx.consultar('DELETE FROM sesiones WHERE org_id=$1 AND usuario_id=$2', [
          u!.org_id,
          u!.id,
        ]);
        await tx.consultar(
          'INSERT INTO auditoria_usuarios(id,org_id,actor_id,usuario_id,accion) VALUES($1,$2,$3,$3,$4)',
          [randomUUID(), u!.org_id, u!.id, 'cambiar_contrasena'],
        );
      });
      return res
        .clearCookie('bm_sesion', { path: '/' })
        .send({ mensaje: 'Contraseña actualizada. Inicie sesión nuevamente.' });
    },
  );
  return auth;
}
