import { it, expect } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { APP_DIR } from '../src/server/config.ts';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { crearApp } from '../src/server/app.ts';
import { hashContrasena } from '../src/server/contrasenas.ts';
it('administra cuentas, exige cambio temporal e invalida sesiones con auditoría sin secretos', async () => {
  const dir = await mkdtemp(join(APP_DIR, '../_temporales/usuarios-'));
  const repo = await RepositorioPGlite.abrir(dir),
    org = randomUUID(),
    ing = randomUUID();
  const hash = await hashContrasena('Inicial segura 123');
  await repo.consultar(
    "INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena) VALUES($1,$2,'admin','Admin','ingeniero',$3)",
    [ing, org, hash],
  );
  const app = await crearApp(repo);
  const pedir = (url: string, cookie: string, payload?: any) =>
    app.inject({
      url: '/api' + url,
      method: payload === undefined ? 'GET' : 'POST',
      headers: { cookie, origin: 'http://localhost:80' },
      payload,
    });
  const login = async (nombreUsuario: string, contrasena: string) => {
    const r = await pedir('/auth/ingresar', '', { nombreUsuario, contrasena });
    expect(r.statusCode).toBe(200);
    return String(r.headers['set-cookie']).split(';')[0];
  };
  try {
    const admin = await login('admin', 'Inicial segura 123');
    const alta = await pedir('/ing/usuarios', admin, {
      nombre: 'Técnica',
      nombre_usuario: ' NUEVA ',
      rol: 'tecnico',
    });
    expect(alta.statusCode).toBe(200);
    const { id, temporal } = alta.json();
    expect(temporal).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(
      (
        await pedir('/ing/usuarios', admin, {
          nombre: 'Duplicada',
          nombre_usuario: 'nueva',
          rol: 'tecnico',
        })
      ).statusCode,
    ).toBe(409);
    let tec = await login('nueva', temporal);
    expect((await pedir('/tec/ordenes', tec)).statusCode).toBe(403);
    for (const nueva of [temporal, 'corta'])
      expect(
        (await pedir('/auth/contrasena', tec, { actual: temporal, nueva, confirmacion: nueva }))
          .statusCode,
      ).toBe(400);
    expect(
      (
        await pedir('/auth/contrasena', tec, {
          actual: temporal,
          nueva: 'Definitiva 12345',
          confirmacion: 'Definitiva 12345',
        })
      ).statusCode,
    ).toBe(200);
    expect((await pedir('/auth/yo', tec)).statusCode).toBe(401);
    tec = await login('nueva', 'Definitiva 12345');
    for (const [ruta, datos] of [
      ['/ing/usuarios', undefined],
      ['/ing/usuarios', {}],
      [`/ing/usuarios/${id}/restablecer`, {}],
      [`/ing/usuarios/${id}/estado`, { activo: false }],
      ['/ing/ordenes/' + randomUUID() + '/reasignar', { tecnico_id: id }],
    ] as const)
      expect((await pedir(ruta, tec, datos)).statusCode).toBe(403);
    expect((await pedir(`/ing/usuarios/${ing}/estado`, admin, { activo: false })).statusCode).toBe(
      400,
    );
    const reset = await pedir(`/ing/usuarios/${id}/restablecer`, admin, {});
    expect(reset.statusCode).toBe(200);
    expect((await pedir('/auth/yo', tec)).statusCode).toBe(401);
    tec = await login('nueva', reset.json().temporal);
    expect((await pedir(`/ing/usuarios/${id}/estado`, admin, { activo: false })).statusCode).toBe(
      200,
    );
    expect((await pedir('/auth/yo', tec)).statusCode).toBe(401);
    expect(
      (
        await pedir('/auth/ingresar', '', {
          nombreUsuario: 'nueva',
          contrasena: reset.json().temporal,
        })
      ).statusCode,
    ).toBe(401);
    await pedir(`/ing/usuarios/${id}/estado`, admin, { activo: true });
    const lista = (await pedir('/ing/usuarios', admin)).json().usuarios;
    expect(lista.find((u: any) => u.id === id).ultimo_ingreso).toBeTruthy();
    const auditoria = JSON.stringify(await repo.consultar('SELECT * FROM auditoria_usuarios'));
    expect(auditoria).not.toContain(temporal);
    expect(auditoria).not.toContain(hash);
    expect(auditoria).toContain('restablecer');
  } finally {
    await app.close();
    await repo.cerrar();
    await rm(dir, { recursive: true, force: true });
  }
}, 300000);
