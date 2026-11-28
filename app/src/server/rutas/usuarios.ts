import type { FastifyInstance } from 'fastify';
import { randomInt, randomUUID } from 'node:crypto';
import { hashContrasena } from '../contrasenas.ts';
import { exigir, texto, uuid, type Contexto, type ConId } from '../servicios/contexto.ts';
import type { Usuario } from '../../shared/tipos.ts';
export const normalizarUsuario = (v: string) => v.normalize('NFKC').trim().toLowerCase();
export function claveTemporal() {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => alfabeto[randomInt(alfabeto.length)]).join(''),
  ).join('-');
}
export function rutasUsuarios(app: FastifyInstance, ctx: Contexto) {
  const { repo } = ctx;
  app.get('/usuarios', async (req) => ({
    usuarios: await repo.consultar(
      'SELECT id,nombre,nombre_usuario,rol,activo,ultimo_ingreso,contrasena_temporal FROM usuarios WHERE org_id=$1 ORDER BY nombre',
      [req.usuario!.org_id],
    ),
  }));
  app.post<{ Body: { nombre: string; nombre_usuario: string; rol: string } }>(
    '/usuarios',
    async (req, res) => {
      const u = req.usuario!,
        d = req.body;
      const nombre = texto(d.nombre, 'Nombre', 200);
      const login = normalizarUsuario(texto(d.nombre_usuario, 'Nombre de usuario', 100));
      exigir(
        /^[a-z0-9._-]+$/.test(login),
        'Nombre de usuario: use letras, números, punto, guion o guion bajo',
      );
      exigir(['ingeniero', 'tecnico'].includes(d.rol), 'Rol inválido');
      const id = randomUUID(),
        temporal = claveTemporal(),
        hash = await hashContrasena(temporal);
      await repo.transaccion(async (tx) => {
        await tx.consultar(
          'INSERT INTO usuarios(id,org_id,nombre,nombre_usuario,rol,hash_contrasena,contrasena_temporal) VALUES($1,$2,$3,$4,$5,$6,true)',
          [id, u.org_id, nombre, login, d.rol, hash],
        );
        await tx.consultar(
          'INSERT INTO auditoria_usuarios(id,org_id,actor_id,usuario_id,accion) VALUES($1,$2,$3,$4,$5)',
          [randomUUID(), u.org_id, u.id, id, 'crear'],
        );
      });
      return res.header('Cache-Control', 'no-store').send({ id, temporal });
    },
  );
  app.post<ConId>('/usuarios/:id/restablecer', async (req, res) => {
    const u = req.usuario!,
      id = uuid(req.params.id),
      temporal = claveTemporal(),
      hash = await hashContrasena(temporal);
    await repo.transaccion(async (tx) => {
      exigir(
        (
          await tx.consultar(
            'UPDATE usuarios SET hash_contrasena=$3,contrasena_temporal=true WHERE org_id=$1 AND id=$2 RETURNING id',
            [u.org_id, id, hash],
          )
        ).length,
        'Usuario no encontrado',
        404,
      );
      await tx.consultar('DELETE FROM sesiones WHERE org_id=$1 AND usuario_id=$2', [u.org_id, id]);
      await tx.consultar(
        'DELETE FROM intentos_acceso WHERE clave=(SELECT nombre_usuario FROM usuarios WHERE id=$1)',
        [id],
      );
      await tx.consultar(
        'INSERT INTO auditoria_usuarios(id,org_id,actor_id,usuario_id,accion) VALUES($1,$2,$3,$4,$5)',
        [randomUUID(), u.org_id, u.id, id, 'restablecer'],
      );
    });
    return res.header('Cache-Control', 'no-store').send({ temporal });
  });
  app.post<{ Params: { id: string }; Body: { activo: boolean } }>(
    '/usuarios/:id/estado',
    async (req) => {
      const u = req.usuario!,
        id = uuid(req.params.id),
        activo = req.body.activo;
      exigir(typeof activo === 'boolean', 'Estado inválido');
      await repo.transaccion(async (tx) => {
        const destino = (
          await tx.consultar<Usuario>(
            'SELECT * FROM usuarios WHERE org_id=$1 AND id=$2 FOR UPDATE',
            [u.org_id, id],
          )
        )[0];
        exigir(destino, 'Usuario no encontrado', 404);
        if (!activo) {
          exigir(id !== u.id, 'No puede desactivarse a sí mismo');
          const ingenieros = await tx.consultar(
            "SELECT id FROM usuarios WHERE org_id=$1 AND activo=true AND rol='ingeniero' AND id<>$2",
            [u.org_id, id],
          );
          exigir(
            destino.rol !== 'ingeniero' || ingenieros.length,
            'Debe quedar un ingeniero activo',
          );
        }
        await tx.consultar('UPDATE usuarios SET activo=$3 WHERE org_id=$1 AND id=$2', [
          u.org_id,
          id,
          activo,
        ]);
        await tx.consultar('DELETE FROM sesiones WHERE org_id=$1 AND usuario_id=$2', [
          u.org_id,
          id,
        ]);
        await tx.consultar(
          'INSERT INTO auditoria_usuarios(id,org_id,actor_id,usuario_id,accion) VALUES($1,$2,$3,$4,$5)',
          [randomUUID(), u.org_id, u.id, id, activo ? 'reactivar' : 'desactivar'],
        );
      });
      return { mensaje: 'Estado actualizado' };
    },
  );
}
