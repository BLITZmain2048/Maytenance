import { createHash, randomBytes } from 'node:crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Usuario, Rol } from '../../shared/tipos.ts';
import type { Repositorio } from '../repositorio.ts';
import { hashContrasena, verificarContrasena } from '../contrasenas.ts';
type Intento = { fallos: number; bloqueado_hasta: Date | null };
export type Ingreso = { nombreUsuario: string; contrasena: string };
export type OpcionesAuth = { ahora?: () => number; produccion?: boolean };
export const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');
export const publico = (u: Usuario): Usuario => ({
  id: u.id,
  org_id: u.org_id,
  nombre_usuario: u.nombre_usuario,
  nombre: u.nombre,
  rol: u.rol,
  es_demo: u.es_demo,
  activo: u.activo,
  contrasena_temporal: u.contrasena_temporal,
  ultimo_ingreso: u.ultimo_ingreso,
});
export const cookieOpciones = (req: FastifyRequest) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: req.protocol === 'https',
  path: '/',
  maxAge: 43200,
});
function limitado(res: FastifyReply, hasta: number, ahora: number) {
  const segundos = Math.max(1, Math.ceil((hasta - ahora) / 1000));
  return res
    .code(429)
    .header('Retry-After', segundos)
    .send({ mensaje: 'Demasiados intentos. Inténtalo más tarde.', reintentarEn: segundos });
}
export async function crearAutenticacion(repo: Repositorio, opciones: OpcionesAuth) {
  const ahora = opciones.ahora ?? Date.now;
  const produccion = opciones.produccion ?? process.env.NODE_ENV === 'production';
  const falso = await hashContrasena(randomBytes(32).toString('hex'));
  const ips = new Map<string, { veces: number; hasta: number }>();
  function contadorIp(ip: string, t: number) {
    for (const [clave, d] of ips) if (d.hasta <= t) ips.delete(clave);
    const contador = ips.get(ip) ?? { veces: 0, hasta: t + 900000 };
    ips.set(ip, contador);
    return contador;
  }
  async function registrarFallo(
    nombre: string,
    org: string | null,
    intento: Intento | undefined,
    t: number,
  ) {
    const fallos = (intento?.bloqueado_hasta ? 0 : (intento?.fallos ?? 0)) + 1;
    const hasta = fallos >= 5 ? new Date(t + 900000) : null;
    await repo.consultar(
      'INSERT INTO intentos_acceso(clave,org_id,fallos,bloqueado_hasta,ultimo_fallo) VALUES($1,$2,$3,$4,$5) ON CONFLICT(clave) DO UPDATE SET fallos=$3,bloqueado_hasta=$4,ultimo_fallo=$5',
      [nombre, org, fallos, hasta, new Date(t)],
    );
    return hasta;
  }
  async function emitirSesion(req: FastifyRequest, res: FastifyReply, u: Usuario, t: number) {
    await repo.consultar('UPDATE usuarios SET ultimo_ingreso=$2 WHERE id=$1', [u.id, new Date(t)]);
    await repo.consultar('DELETE FROM intentos_acceso WHERE clave=$1', [u.nombre_usuario]);
    if (req.cookies.bm_sesion)
      await repo.consultar('DELETE FROM sesiones WHERE id_hash=$1', [
        tokenHash(req.cookies.bm_sesion),
      ]);
    const token = randomBytes(32).toString('hex');
    await repo.consultar(
      'INSERT INTO sesiones(id_hash,org_id,usuario_id,creada_en,ultimo_uso,expira_en) VALUES($1,$2,$3,$4,$4,$5)',
      [tokenHash(token), u.org_id, u.id, new Date(t), new Date(t + 43200000)],
    );
    return res.setCookie('bm_sesion', token, cookieOpciones(req)).send({ usuario: publico(u) });
  }
  async function ingresar(req: FastifyRequest<{ Body: Ingreso }>, res: FastifyReply) {
    const t = ahora();
    const ip = contadorIp(req.ip, t);
    if (ip.veces >= 30) return limitado(res, ip.hasta, t);
    const nombre = req.body.nombreUsuario.normalize('NFKC').trim().toLowerCase();
    const intento = (
      await repo.consultar<Intento>(
        'SELECT fallos,bloqueado_hasta FROM intentos_acceso WHERE clave=$1',
        [nombre],
      )
    )[0];
    if (intento?.bloqueado_hasta && new Date(intento.bloqueado_hasta).getTime() > t)
      return limitado(res, new Date(intento.bloqueado_hasta).getTime(), t);
    const u = await repo.usuario(nombre);
    const correcto = await verificarContrasena(req.body.contrasena, u?.hash_contrasena ?? falso);
    if (u && correcto && u.activo && !(produccion && u.es_demo))
      return emitirSesion(req, res, u, t);
    ip.veces++;
    const hasta = await registrarFallo(nombre, u?.org_id ?? null, intento, t);
    if (hasta) return limitado(res, hasta.getTime(), t);
    return res.code(401).send({ mensaje: 'Nombre de usuario o contraseña incorrectos' });
  }
  async function requiereSesion(req: FastifyRequest, res: FastifyReply) {
    const token = req.cookies.bm_sesion;
    if (!token) return res.code(401).send({ mensaje: 'Inicia sesión para continuar' });
    const u = (
      await repo.consultar<Usuario>(
        'SELECT u.* FROM sesiones s JOIN usuarios u ON u.id=s.usuario_id AND u.org_id=s.org_id WHERE s.id_hash=$1 AND s.expira_en>$2 AND u.activo=true',
        [tokenHash(token), new Date(ahora())],
      )
    )[0];
    if (!u || (produccion && u.es_demo))
      return res.code(401).send({ mensaje: 'Inicia sesión para continuar' });
    req.usuario = publico(u);
    if (
      u.contrasena_temporal &&
      !['/api/auth/yo', '/api/auth/salir', '/api/auth/contrasena'].includes(req.url.split('?')[0])
    )
      return res
        .code(403)
        .send({ mensaje: 'Debe definir una contraseña nueva', codigo: 'CONTRASENA_TEMPORAL' });
    await repo.consultar(
      'UPDATE sesiones SET ultimo_uso=$2,expira_en=$3 WHERE id_hash=$1 AND org_id=$4',
      [tokenHash(token), new Date(ahora()), new Date(ahora() + 43200000), u.org_id],
    );
    res.setCookie('bm_sesion', token, cookieOpciones(req));
  }
  function requiereRol(rol: Rol) {
    return async (req: FastifyRequest, res: FastifyReply) => {
      if (req.usuario?.rol !== rol) return res.code(403).send({ mensaje: 'No autorizado' });
    };
  }
  return { ingresar, requiereSesion, requiereRol };
}
