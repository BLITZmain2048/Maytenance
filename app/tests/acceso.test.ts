import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { crearApp } from '../src/server/app.ts';
import { hashContrasena, verificarContrasena } from '../src/server/contrasenas.ts';
import { APP_DIR } from '../src/server/config.ts';
import { AlmacenLocal } from '../src/server/almacen.ts';
import { mkdir } from 'node:fs/promises';
let repo: RepositorioPGlite, dir: string, app: Awaited<ReturnType<typeof crearApp>>;
let reloj = Date.now();
const org = '00000000-0000-4000-8000-000000000001';
const clave = 'Prueba de acceso 2026';
const ingresosPendientes = new Set<Promise<unknown>>();
let generacion = 0;
const ingresar = (nombreUsuario = 'ingeniera', contrasena = clave) => {
  const iniciada = generacion;
  const solicitud = app
    .inject({
      method: 'POST',
      url: '/api/auth/ingresar',
      headers: { origin: 'http://localhost:80' },
      payload: { nombreUsuario, contrasena },
    })
    .then((r) => {
      if (iniciada !== generacion) throw new Error('La prueba de acceso ya terminó');
      return r;
    });
  ingresosPendientes.add(solicitud);
  void solicitud.then(
    () => ingresosPendientes.delete(solicitud),
    () => ingresosPendientes.delete(solicitud),
  );
  return solicitud;
};
const cookieDe = (res: { headers: Record<string, unknown> }) =>
  String(res.headers['set-cookie']).split(';')[0]!;
beforeAll(async () => {
  await mkdir(join(APP_DIR, '../_temporales'), { recursive: true });
  dir = await mkdtemp(join(APP_DIR, '../_temporales/test-inc2-'));
  repo = await RepositorioPGlite.abrir(dir);
  const hash = await hashContrasena(clave);
  for (const [nombre, rol, demo] of [
    ['ingeniera', 'ingeniero', false],
    ['tecnico', 'tecnico', false],
    ['demo', 'ingeniero', true],
  ] as const)
    await repo.consultar(
      'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$3,$4,$5,$6)',
      [randomUUID(), org, nombre, rol, hash, demo],
    );
}, 300000);
beforeEach(async () => {
  reloj = Date.now();
  await repo.consultar('DELETE FROM sesiones');
  await repo.consultar('DELETE FROM intentos_acceso');
  app = await crearApp(repo, { ahora: () => reloj });
});
afterAll(async () => {
  await repo.cerrar();
  await rm(dir, { recursive: true, force: true });
});
import { afterEach } from 'vitest';
afterEach(async () => {
  // Vitest no cancela el trabajo asíncrono al vencer un test. Drenar el scrypt
  // y la emisión de sesión antes de que el siguiente test limpie la BD.
  generacion++;
  await Promise.allSettled([...ingresosPendientes]);
  await app.close();
});
describe('Acceso y persistencia', () => {
  it('hash scrypt con sal aleatoria y verificación', async () => {
    const a = await hashContrasena(clave),
      b = await hashContrasena(clave);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(await verificarContrasena(clave, a)).toBe(true);
    expect(await verificarContrasena('otra', a)).toBe(false);
  });
  it('ingreso correcto, cookie httpOnly y token almacenado solo como hash', async () => {
    const res = await ingresar();
    expect(res.statusCode).toBe(200);
    expect(res.json().usuario.hash_contrasena).toBeUndefined();
    expect(res.headers['set-cookie']).toContain('HttpOnly');
    expect(res.headers['set-cookie']).toContain('SameSite=Strict');
    const yo = await app.inject({ url: '/api/auth/yo', headers: { cookie: cookieDe(res) } });
    expect(yo.statusCode).toBe(200);
    expect(yo.json().usuario.rol).toBe('ingeniero');
    const s = await repo.consultar<{ id_hash: string }>('SELECT id_hash FROM sesiones');
    expect(s[0]!.id_hash).not.toBe(cookieDe(res).split('=')[1]);
  });
  it('normaliza nombre de usuario', async () => {
    expect((await ingresar(' INGENIERA ')).statusCode).toBe(200);
  });
  it('credenciales incorrectas y usuario desconocido dan el mismo mensaje', async () => {
    const a = await ingresar('ingeniera', 'mal'),
      b = await ingresar('desconocido', 'mal');
    expect(a.statusCode).toBe(401);
    expect(b.json()).toEqual(a.json());
  });
  it('bloquea tras cinco fallos y desbloquea a los 15 minutos con reloj simulado', async () => {
    for (let i = 0; i < 4; i++) expect((await ingresar('ingeniera', 'mal')).statusCode).toBe(401);
    const quinto = await ingresar('ingeniera', 'mal');
    expect(quinto.statusCode).toBe(429);
    expect(quinto.json().reintentarEn).toBe(900);
    expect((await ingresar()).statusCode).toBe(429);
    reloj += 900001;
    expect((await ingresar()).statusCode).toBe(200);
  });
  it('limita por IP 30 fallos incluso con nombres distintos', async () => {
    for (let i = 0; i < 30; i++)
      expect((await ingresar('noexiste' + i, 'mal')).statusCode).toBe(401);
    expect((await ingresar()).statusCode).toBe(429);
    reloj += 900001;
    expect((await ingresar()).statusCode).toBe(200);
  });
  it('los ingresos correctos no consumen el límite por IP', async () => {
    for (let i = 0; i < 32; i++) expect((await ingresar()).statusCode).toBe(200);
  });
  it('salir invalida la sesión en BD', async () => {
    const cookie = cookieDe(await ingresar());
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/auth/salir',
          headers: { cookie, origin: 'http://localhost:80' },
        })
      ).statusCode,
    ).toBe(200);
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(401);
    expect(await repo.consultar('SELECT * FROM sesiones')).toHaveLength(0);
  });
  it('sin sesión recibe 401 en ambas áreas', async () => {
    for (const url of ['/api/auth/yo', '/api/ing/resumen', '/api/tec/ordenes'])
      expect((await app.inject({ url })).statusCode).toBe(401);
  });
  it('técnico recibe 403 en ingeniería y su lista vacía', async () => {
    const cookie = cookieDe(await ingresar('tecnico'));
    expect((await app.inject({ url: '/api/ing/resumen', headers: { cookie } })).statusCode).toBe(
      403,
    );
    const r = await app.inject({ url: '/api/tec/ordenes', headers: { cookie } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ordenes: [] });
  });
  it('ingeniero recibe 200 en resumen y 403 en técnico', async () => {
    const cookie = cookieDe(await ingresar());
    expect((await app.inject({ url: '/api/ing/resumen', headers: { cookie } })).statusCode).toBe(
      200,
    );
    expect((await app.inject({ url: '/api/tec/ordenes', headers: { cookie } })).statusCode).toBe(
      403,
    );
  });
  it('Origin ajeno o ausente recibe 403', async () => {
    for (const headers of [{ origin: 'https://ajeno.example' }, {}])
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/auth/ingresar',
            headers,
            payload: { nombreUsuario: 'ingeniera', contrasena: clave },
          })
        ).statusCode,
      ).toBe(403);
  });
  it('demo rechazado en producción', async () => {
    await app.close();
    app = await crearApp(repo, { produccion: true });
    const r = await ingresar('demo');
    expect(r.statusCode).toBe(401);
    expect(r.json().mensaje).toBe('Nombre de usuario o contraseña incorrectos');
  });
  it('sesión de demo previa también se rechaza en producción', async () => {
    const cookie = cookieDe(await ingresar('demo'));
    await app.close();
    app = await crearApp(repo, { produccion: true });
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(401);
  });
  it('el rol y la actividad se leen desde BD en cada solicitud', async () => {
    const cookie = cookieDe(await ingresar());
    await repo.consultar("UPDATE usuarios SET rol='tecnico' WHERE nombre_usuario='ingeniera'");
    expect((await app.inject({ url: '/api/ing/resumen', headers: { cookie } })).statusCode).toBe(
      403,
    );
    await repo.consultar(
      "UPDATE usuarios SET rol='ingeniero',activo=false WHERE nombre_usuario='ingeniera'",
    );
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(401);
    await repo.consultar("UPDATE usuarios SET activo=true WHERE nombre_usuario='ingeniera'");
  });
  it('expira a 12h y se desliza al usarla', async () => {
    const cookie = cookieDe(await ingresar());
    reloj += 11 * 3600000;
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(200);
    reloj += 11 * 3600000;
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(200);
    reloj += 12 * 3600000 + 1;
    expect((await app.inject({ url: '/api/auth/yo', headers: { cookie } })).statusCode).toBe(401);
  });
  it('migraciones idempotentes conservan datos y todas las entidades', async () => {
    await repo.migrar();
    await repo.migrar();
    expect(await repo.consultar('SELECT * FROM migraciones_aplicadas')).toHaveLength(7);
    expect(await repo.consultar('SELECT * FROM usuarios')).toHaveLength(3);
    const tablas = await repo.consultar<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public'",
    );
    for (const nombre of [
      'usuarios',
      'sesiones',
      'intentos_acceso',
      'plantillas',
      'plantilla_versiones',
      'formularios',
      'formulario_versiones',
      'vinculacion_versiones',
      'publicaciones',
      'ordenes',
      'ejecuciones',
      'ejecucion_eventos',
      'informes',
      'archivos',
      'registro_retencion',
    ])
      expect(tablas.map((t) => t.table_name)).toContain(nombre);
  });
  it('restricciones rechazan rol inválido y sesión huérfana', async () => {
    await expect(
      repo.consultar("UPDATE usuarios SET rol='admin' WHERE nombre_usuario='ingeniera'"),
    ).rejects.toThrow();
    await expect(
      repo.consultar('INSERT INTO sesiones VALUES($1,$2,$3,now(),now(),now())', [
        'a'.repeat(64),
        org,
        randomUUID(),
      ]),
    ).rejects.toThrow();
  });
  it('almacén local conserva bytes y evita traversal', async () => {
    const almacen = new AlmacenLocal(dir);
    const id = randomUUID();
    await almacen.guardar(org, id, Buffer.from('evidencia'));
    expect(await almacen.existe(org, id)).toBe(true);
    expect((await almacen.leer(org, id)).toString()).toBe('evidencia');
    expect(() => almacen.ruta('../fuera', id)).toThrow();
    await almacen.eliminar(org, id);
    expect(await almacen.existe(org, id)).toBe(false);
  });
});
