import { sembrarTableros } from '../scripts/ejemplo-tableros.ts';
import { detectarMotor } from '../src/server/servicios/latex/index.ts';
import { it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { APP_DIR } from '../src/server/config.ts';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { AlmacenLocal } from '../src/server/almacen.ts';
import { crearApp } from '../src/server/app.ts';
import { hashContrasena } from '../src/server/contrasenas.ts';
let almacen: AlmacenLocal;
let repo: RepositorioPGlite, app: Awaited<ReturnType<typeof crearApp>>, cookie: string, tec: string;
beforeAll(async () => {
  await mkdir(join(APP_DIR, '../_temporales'), { recursive: true });
  const dir = await mkdtemp(join(APP_DIR, '../_temporales/ejemplos-api-'));
  repo = await RepositorioPGlite.abrir(dir);
  const hash = await hashContrasena('Prueba 2026');
  for (const rol of ['ingeniero', 'tecnico'])
    await repo.consultar(
      'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$3,$3,$4,false)',
      [randomUUID(), '00000000-0000-4000-8000-000000000001', rol, hash],
    );
  almacen = new AlmacenLocal(dir);
  app = await crearApp(repo, { almacen, estaticos: false });
  for (const rol of ['ingeniero', 'tecnico']) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/auth/ingresar',
      headers: { origin: 'http://localhost:80' },
      payload: { nombreUsuario: rol, contrasena: 'Prueba 2026' },
    });
    const c = String(r.headers['set-cookie']).split(';')[0];
    if (rol === 'ingeniero') cookie = c;
    else tec = c;
  }
}, 300000);
afterAll(async () => {
  await app?.close();
  await repo?.cerrar();
});
it('protege catálogo y copias por sesión, rol y Origin', async () => {
  expect((await app.inject({ url: '/api/ing/ejemplos' })).statusCode).toBe(401);
  expect(
    (await app.inject({ url: '/api/ing/ejemplos', headers: { cookie: tec } })).statusCode,
  ).toBe(403);
  expect(
    (
      await app.inject({
        method: 'POST',
        url: '/api/ing/ejemplos/generica/copiar',
        headers: { cookie },
        payload: { nombre: 'Copia', modalidad: 'pdf' },
      })
    ).statusCode,
  ).toBe(403);
});
it.each(['pdf', 'latex'])(
  'dos copias %s independientes, editables y publicables',
  async (modalidad) => {
    const copiar = async () => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/ing/ejemplos/generica/copiar',
        headers: { cookie, origin: 'http://localhost:80' },
        payload: { nombre: 'Mi copia ' + randomUUID(), modalidad },
      });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    const a = await copiar(),
      b = await copiar();
    expect(a.id).not.toBe(b.id);
    expect(a.formularioId).not.toBe(b.formularioId);
    expect(a.vinculacionId).not.toBe(b.vinculacionId);
    const get = async (id: string) =>
      (await app.inject({ url: '/api/ing/formularios/' + id, headers: { cookie } })).json();
    const original = await get(b.formularioId),
      editado = await get(a.formularioId);
    editado.esquemaV2.generales[0].etiqueta = 'Cambio independiente';
    const r = await app.inject({
      method: 'PUT',
      url: '/api/ing/formularios/' + a.formularioId,
      headers: { cookie, origin: 'http://localhost:80' },
      payload: { esquema: editado.esquemaV2 },
    });
    expect(r.statusCode, r.body).toBe(200);
    expect((await get(b.formularioId)).esquemaV2).toEqual(original.esquemaV2);
    const pa = (
        await app.inject({ url: '/api/ing/plantillas/' + a.id, headers: { cookie } })
      ).json(),
      pb = (await app.inject({ url: '/api/ing/plantillas/' + b.id, headers: { cookie } })).json();
    expect(pa.estado).toBe('borrador');
    expect(pb.estado).toBe('borrador');
    if (modalidad === 'pdf') expect(pa.pdf_base_archivo_id).not.toBe(pb.pdf_base_archivo_id);
    else expect(pa.recursos).not.toEqual(pb.recursos);
    if (modalidad === 'latex' && !(await detectarMotor())) return;
    const pub = await app.inject({
      method: 'POST',
      url: '/api/ing/publicaciones',
      headers: { cookie, origin: 'http://localhost:80' },
      payload: { nombre: 'Publicación de prueba', vinculacionId: b.vinculacionId },
    });
    expect(pub.statusCode, pub.body).toBe(200);
  },
);

it('siembra Tableros PDF publicada y OT-127 una sola vez para ltecnico', async () => {
  const hash = await hashContrasena('Prueba demo 2026');
  for (const [nombre, rol] of [
    ['cingeniera', 'ingeniero'],
    ['ltecnico', 'tecnico'],
  ])
    await repo.consultar(
      'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$3,$4,$5,true)',
      [randomUUID(), '00000000-0000-4000-8000-000000000001', nombre, rol, hash],
    );
  const ctx = { repo, almacen, ahora: Date.now };
  await sembrarTableros(ctx);
  await sembrarTableros(ctx);
  const filas = await repo.consultar<{
    titulo: string;
    nombre_usuario: string;
    estado: string;
    modalidad: string;
  }>(
    "SELECT o.titulo,u.nombre_usuario,pv.estado,p.modalidad FROM ordenes o JOIN usuarios u ON u.id=o.tecnico_id JOIN publicaciones pub ON pub.id=o.publicacion_id JOIN plantilla_versiones pv ON pv.id=pub.plantilla_version_id JOIN plantillas p ON p.id=pv.plantilla_id WHERE o.codigo='OT-127'",
  );
  expect(filas).toEqual([
    {
      titulo: 'Mantenimiento tableros TG-01/TG-02',
      nombre_usuario: 'ltecnico',
      estado: 'publicada',
      modalidad: 'pdf',
    },
  ]);
});
