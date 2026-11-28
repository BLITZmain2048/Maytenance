import JSZip from 'jszip';
import { regenerar } from '../tools/regenerar.ts';
import { purgar } from '../src/server/servicios/retencion.ts';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { AlmacenLocal } from '../src/server/almacen.ts';
import { crearApp } from '../src/server/app.ts';
import { hashContrasena } from '../src/server/contrasenas.ts';
import { APP_DIR } from '../src/server/config.ts';
import type {
  Esquema,
  ConfigPdf,
  PlantillaVersion,
  FormularioVersion,
} from '../src/shared/modelo.ts';
let repo: RepositorioPGlite;
let app: Awaited<ReturnType<typeof crearApp>>;
let dir: string;
let ing: string, tec: string, otro: string;
const org = randomUUID();
const tid = randomUUID();
const otroId = randomUUID();
const fotoId = randomUUID();
let p: PlantillaVersion,
  f: FormularioVersion,
  vinculacion: string,
  publicacion: string,
  orden: string,
  ordenOtra: string,
  archivoBase: string;
let zipGuardado: Buffer;
let textoServidor: string;
async function textoPdf(bytes: Uint8Array) {
  const t = getDocument({ data: new Uint8Array(bytes) });
  try {
    const d = await t.promise;
    const paginas = [];
    for (let i = 1; i <= d.numPages; i++)
      paginas.push(
        (await (await d.getPage(i)).getTextContent()).items
          .map((x) => ('str' in x ? x.str : ''))
          .join(' '),
      );
    return paginas.join('\n');
  } finally {
    await t.destroy();
  }
}
const ahora = Date.now();
let reloj = ahora;
const origin = 'http://localhost:80';
const esquema: Esquema = {
  pasos: [
    {
      id: 'datos',
      titulo: 'Datos',
      campos: [
        { id: 'equipo', etiqueta: 'Equipo', tipo: 'texto', obligatorio: true, uso: 'informe' },
        {
          id: 'temperatura',
          etiqueta: 'Temperatura',
          tipo: 'numero',
          unidad: '°C',
          obligatorio: true,
          uso: 'informe',
          min: 1,
          max: 90,
        },
        {
          id: 'resistencia',
          etiqueta: 'Resistencia',
          tipo: 'numero',
          unidad: 'Ω',
          obligatorio: true,
          uso: 'informe',
          permiteNoAplica: true,
        },
        {
          id: 'resultado',
          etiqueta: 'Resultado',
          tipo: 'seleccion',
          opciones: ['Conforme', 'Revisar'],
          obligatorio: true,
          uso: 'informe',
        },
        {
          id: 'foto',
          etiqueta: 'Foto',
          tipo: 'foto',
          fotos: { min: 1, max: 2 },
          obligatorio: true,
          uso: 'informe',
        },
      ],
    },
  ],
};
const respuestas = {
  equipo: { estado: 'valor', valor: 'Inspección del piñón' },
  temperatura: { estado: 'valor', valor: 0 },
  resistencia: { estado: 'no_aplica' },
  resultado: { estado: 'valor', valor: 'Conforme' },
  foto: { estado: 'valor', valor: [fotoId] },
};
async function call(method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, cookie = ing) {
  return app.inject({
    method,
    url,
    headers: { origin, cookie },
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
}
async function ok(method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, cookie = ing) {
  const r = await call(method, url, payload, cookie);
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
async function upload(url: string, buffer: Buffer, mime: string, cookie = ing) {
  return app.inject({
    method: 'PUT',
    url,
    payload: buffer,
    headers: { origin, cookie, 'content-type': mime },
  });
}
beforeAll(async () => {
  await mkdir(join(APP_DIR, '../_temporales'), { recursive: true });
  dir = await mkdtemp(join(APP_DIR, '../_temporales/api-inc3-'));
  repo = await RepositorioPGlite.abrir(dir);
  const hash = await hashContrasena('clave API inc3');
  for (const [id, nombre, rol] of [
    [randomUUID(), 'ingeniera', 'ingeniero'],
    [tid, 'tecnico', 'tecnico'],
    [otroId, 'otro', 'tecnico'],
  ])
    await repo.consultar(
      'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena) VALUES($1,$2,$3,$3,$4,$5)',
      [id, org, nombre, rol, hash],
    );
  app = await crearApp(repo, { almacen: new AlmacenLocal(dir), ahora: () => reloj });
  for (const nombre of ['ingeniera', 'tecnico', 'otro']) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/auth/ingresar',
      headers: { origin },
      payload: { nombreUsuario: nombre, contrasena: 'clave API inc3' },
    });
    expect(r.statusCode, r.body).toBe(200);
    const cookie = String(r.headers['set-cookie']).split(';')[0];
    if (nombre === 'ingeniera') ing = cookie;
    else if (nombre === 'tecnico') tec = cookie;
    else otro = cookie;
  }
  p = await ok('POST', '/api/ing/plantillas', { nombre: 'Motor API', modalidad: 'pdf' });
  const base = await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_base_inspeccion.pdf'));
  const subida = await upload('/api/ing/plantillas/' + p.id + '/pdf', base, 'application/pdf');
  expect(subida.statusCode, subida.body).toBe(200);
  p = subida.json();
  archivoBase = p.pdf_base_archivo_id;
  const config: ConfigPdf = {
    ...p.config,
    zonas: esquema.pasos[0].campos.map((c, i) => ({
      id: 'zona' + i,
      pagina: 1,
      x: 50,
      y: 120 + i * 80,
      ancho: 400,
      alto: 50,
      tipo: c.tipo === 'foto' ? 'imagen' : 'texto',
      campoId: c.id,
      texto: { tamano: 12, tamanoMin: 6, alineacion: 'izquierda' },
      imagen: { ajuste: 'encajar' },
      desborde: 'anexo',
    })),
  };
  p = await ok('PUT', '/api/ing/plantillas/' + p.id, { config });
  f = await ok('POST', '/api/ing/formularios', { nombre: 'Motor terreno', esquema });
  const v = await ok('POST', '/api/ing/vinculaciones', {
    plantillaId: p.id,
    formularioId: f.id,
    vinculos: config.zonas.map((z) => ({
      campoId: z.campoId,
      destino: { tipo: 'zona', zonaId: z.id },
    })),
  });
  vinculacion = v.id;
  publicacion = (
    await ok('POST', '/api/ing/publicaciones', { nombre: 'Motor v1', vinculacionId: v.id })
  ).id;
  for (const tecnico_id of [tid, otroId]) {
    const o = await ok('POST', '/api/ing/ordenes', {
      codigo: tecnico_id === tid ? 'OT-API' : 'OT-OTRO',
      titulo: 'Inspección',
      equipo: 'Motor',
      ubicacion: 'Taller',
      tecnico_id,
      publicacion_id: publicacion,
      inicio_previsto: new Date(ahora).toISOString(),
      fin_previsto: new Date(ahora + 3600000).toISOString(),
      duracion_prevista_min: 60,
    });
    if (tecnico_id === tid) orden = o.id;
    else ordenOtra = o.id;
  }
}, 300000);
afterAll(async () => {
  await app?.close();
  await repo?.cerrar();
  if (dir) await rm(dir, { recursive: true, force: true });
});
describe('Recorrido API PDF, permisos e inmutabilidad', () => {
  it('técnico recibe 403 en todas las rutas de ingeniería, incluso inexistentes', async () => {
    for (const ruta of [
      '/resumen',
      '/plantillas',
      '/formularios',
      '/vinculaciones',
      '/publicaciones',
      '/ordenes',
      '/informes',
      '/tecnicos',
      '/no-existe',
    ])
      for (const method of ['GET', 'POST', 'PUT'] as const)
        expect(
          (await call(method, '/api/ing' + ruta, method === 'GET' ? undefined : {}, tec))
            .statusCode,
        ).toBe(403);
  });
  it('técnico no accede a orden ajena ni a su PDF base', async () => {
    expect((await call('GET', '/api/tec/ordenes/' + ordenOtra, undefined, tec)).statusCode).toBe(
      404,
    );
    expect(
      (
        await call(
          'PUT',
          '/api/tec/ordenes/' + ordenOtra + '/respuestas',
          { opId: randomUUID(), revisionBase: 0, respuestas: {} },
          tec,
        )
      ).statusCode,
    ).toBe(404);
    expect((await call('GET', '/api/archivos/' + archivoBase, undefined, tec)).statusCode).toBe(
      404,
    );
    expect(
      (await ok('GET', '/api/tec/ordenes', undefined, tec)).ordenes.map(
        (o: { id: string }) => o.id,
      ),
    ).toEqual([orden]);
  });
  it('rechaza PDF ilegible con mensaje claro', async () => {
    const borrador = await ok('POST', '/api/ing/plantillas/' + p.id + '/borrador', {});
    const r = await upload(
      '/api/ing/plantillas/' + borrador.id + '/pdf',
      Buffer.from('no pdf'),
      'application/pdf',
    );
    expect(r.statusCode).toBe(400);
    expect(r.json().mensaje).toBe('El PDF está cifrado o no es compatible');
  });
  it('publicado es inmutable en API y SQL; nuevas versiones no cambian una OT existente', async () => {
    for (const [ruta, body] of [
      ['plantillas', { config: p.config }],
      ['formularios', { esquema }],
      ['vinculaciones', { vinculos: [] }],
    ]) {
      const id = ruta === 'plantillas' ? p.id : ruta === 'formularios' ? f.id : vinculacion;
      expect((await call('PUT', '/api/ing/' + ruta + '/' + id, body)).statusCode).toBe(409);
    }
    await expect(
      repo.consultar("UPDATE formulario_versiones SET esquema='{}' WHERE id=$1", [f.id]),
    ).rejects.toThrow('inmutable');
    const np = await ok('POST', '/api/ing/plantillas/' + p.id + '/borrador', {});
    const nf = await ok('POST', '/api/ing/formularios/' + f.id + '/borrador', {});
    const nuevo = structuredClone(esquema);
    nuevo.pasos[0].campos[0].etiqueta = 'Nuevo rótulo';
    await ok('PUT', '/api/ing/formularios/' + nf.id, { esquema: nuevo });
    const nv = await ok('POST', '/api/ing/vinculaciones', {
      plantillaId: np.id,
      formularioId: nf.id,
      vinculos: p.config.zonas.map((z) => ({
        campoId: z.campoId,
        destino: { tipo: 'zona', zonaId: z.id },
      })),
    });
    const nPub = await ok('POST', '/api/ing/publicaciones', {
      nombre: 'Motor v2',
      vinculacionId: nv.id,
    });
    expect(nPub.id).not.toBe(publicacion);
    const detalle = await ok('GET', '/api/tec/ordenes/' + orden, undefined, tec);
    expect(detalle.orden.publicacion_id).toBe(publicacion);
    expect(detalle.formulario.esquema.pasos[0].campos[0].etiqueta).toBe('Equipo');
  });
  it('publicación con errores no congela ni crea publicación', async () => {
    const np = await ok('POST', '/api/ing/plantillas/' + p.id + '/borrador', {});
    const nv = await ok('POST', '/api/ing/vinculaciones', {
      plantillaId: np.id,
      formularioId: f.id,
      vinculos: [],
    });
    expect(
      (await call('POST', '/api/ing/publicaciones', { nombre: 'Inválida', vinculacionId: nv.id }))
        .statusCode,
    ).toBe(400);
    expect((await ok('GET', '/api/ing/plantillas/' + np.id)).estado).toBe('borrador');
  });
  it('subida JPEG idempotente; no accesible por otro técnico', async () => {
    const foto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
    const sha = createHash('sha256').update(foto).digest('hex');
    const url =
      '/api/tec/archivos/' + fotoId + '?orden=' + orden + '&campo=foto&indice=0&sha256=' + sha;
    for (let i = 0; i < 2; i++)
      expect((await upload(url, foto, 'image/jpeg', tec)).statusCode).toBe(200);
    expect((await repo.consultar('SELECT id FROM archivos WHERE id=$1', [fotoId])).length).toBe(1);
    expect((await call('GET', '/api/archivos/' + fotoId, undefined, otro)).statusCode).toBe(404);
    expect((await call('GET', '/api/archivos/' + fotoId, undefined, tec)).statusCode).toBe(200);
  });
  it('borrador idempotente, conflictos y cero conservado al recargar', async () => {
    const op = { opId: randomUUID(), revisionBase: 0, respuestas, observaciones: 'Nota operativa' };
    const a = await ok('PUT', '/api/tec/ordenes/' + orden + '/respuestas', op, tec);
    expect(await ok('PUT', '/api/tec/ordenes/' + orden + '/respuestas', op, tec)).toEqual(a);
    expect(a.revision).toBe(1);
    expect(
      (
        await call(
          'PUT',
          '/api/tec/ordenes/' + orden + '/respuestas',
          { ...op, respuestas: {} },
          tec,
        )
      ).statusCode,
    ).toBe(409);

    const antesEditar = await ok('GET', '/api/tec/ordenes/' + orden, undefined, tec);
    reloj += 1000;
    const opConflicto = {
      opId: randomUUID(),
      revisionBase: 0,
      respuestas: { equipo: { estado: 'valor', valor: 'Equipo reconciliado' } },
    };
    const conflicto = await ok(
      'PUT',
      '/api/tec/ordenes/' + orden + '/respuestas',
      opConflicto,
      tec,
    );
    expect(conflicto.revision).toBe(2);
    const despuesEditar = await ok('GET', '/api/tec/ordenes/' + orden, undefined, tec);
    expect(despuesEditar.ejecucion.respuestas_vencen_en).toBe(
      antesEditar.ejecucion.respuestas_vencen_en,
    );
    expect(new Date(despuesEditar.ejecucion.respuestas_vencen_en).getTime()).toBe(
      ahora + 7 * 86400000,
    );
    reloj = ahora;
    expect(conflicto.conflicto).toMatchObject({
      revisionBase: 0,
      revisionServidor: 1,
      campos: ['equipo'],
    });
    const registro = await repo.consultar<{ resultado: any }>(
      'SELECT resultado FROM operaciones WHERE op_id=$1',
      [opConflicto.opId],
    );
    expect(registro[0].resultado.conflicto).toEqual(conflicto.conflicto);
    const d = await ok('GET', '/api/tec/ordenes/' + orden, undefined, tec);
    expect(d.ejecucion.respuestas.equipo.valor).toBe('Equipo reconciliado');
    expect(d.ejecucion.observaciones).toBe('Nota operativa');
    expect(d.ejecucion.respuestas.temperatura).toEqual({ estado: 'valor', valor: 0 });
    expect(d.ejecucion.respuestas.resistencia).toEqual({ estado: 'no_aplica' });
  });
  it('entrega incompleta se bloquea; eventos y entrega válidos son idempotentes', async () => {
    const r = await call(
      'POST',
      '/api/tec/ordenes/' + ordenOtra + '/entregar',
      { opId: randomUUID() },
      otro,
    );
    expect(r.statusCode).toBe(400);
    expect(r.json().detalles).toContain('Equipo');
    const ev = { opId: randomUUID(), tipo: 'inicio', ocurridoEn: new Date(ahora).toISOString() };
    for (let i = 0; i < 2; i++) await ok('POST', '/api/tec/ordenes/' + orden + '/eventos', ev, tec);
    reloj += 60000;
    await ok(
      'POST',
      '/api/tec/ordenes/' + orden + '/eventos',
      {
        opId: randomUUID(),
        tipo: 'pausa',
        motivo: 'Espera de acceso',
        ocurridoEn: new Date(reloj).toISOString(),
      },
      tec,
    );
    reloj += 120000;
    const op = { opId: randomUUID() };
    for (let i = 0; i < 2; i++)
      expect((await ok('POST', '/api/tec/ordenes/' + orden + '/entregar', op, tec)).estado).toBe(
        'terminada_en_terreno',
      );
    const d = await ok('GET', '/api/ing/ordenes/' + orden);
    expect(d.tiempos).toEqual({ activoMin: 1, esperaMin: 2 });
    expect(d.estadoEnvio).toBe('completo');
  });
  it('organización valida logo permanente y exige ingeniería', async () => {
    await ok('PUT', '/api/ing/organizacion', {
      nombre: 'Empresa de prueba',
      direccion: 'Taller 42',
    });
    const imagen = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
    const r = await app.inject({
      method: 'PUT',
      url: '/api/ing/organizacion/logo',
      headers: { cookie: ing, origin, 'content-type': 'image/jpeg' },
      payload: imagen,
    });
    expect(r.statusCode).toBe(200);
    const o = await ok('GET', '/api/ing/organizacion');
    expect(o.nombre).toBe('Empresa de prueba');
    expect(
      (
        await repo.consultar<{ vence_en: string | null }>(
          'SELECT vence_en FROM archivos WHERE id=$1',
          [o.logo_archivo_id],
        )
      )[0].vence_en,
    ).toBeNull();
    const malo = await app.inject({
      method: 'PUT',
      url: '/api/ing/organizacion/logo',
      headers: { cookie: ing, origin, 'content-type': 'image/png' },
      payload: Buffer.from('invalido'),
    });
    expect(malo.statusCode).toBe(400);
    expect((await call('GET', '/api/ing/organizacion', undefined, tec)).statusCode).toBe(403);
  });
  it('genera informe usando publicación original, conserva advertencias y archivo privado', async () => {
    const informe = await ok('POST', '/api/ing/ordenes/' + orden + '/informes', {});
    const r = await call('GET', '/api/archivos/' + informe.archivo_id);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
    expect(
      (await call('GET', '/api/archivos/' + informe.archivo_id, undefined, otro)).statusCode,
    ).toBe(404);
    const d = await ok('GET', '/api/ing/ordenes/' + orden);
    expect(d.informes[0].publicacion_id).toBe(publicacion);
    expect(d.informes[0].advertencias).toEqual([]);
    const congelados = structuredClone(d.informes[0].datos_sistema);
    expect(congelados.ot_codigo).toBe(d.orden.codigo);
    expect(congelados.tecnico_nombre).toBeTruthy();
    expect(congelados.ingeniero_nombre).toBeTruthy();
    expect(congelados.publicacion).toContain('plantilla v1');
    await repo.consultar('UPDATE ordenes SET equipo=$1 WHERE id=$2', ['Equipo cambiado', orden]);
    const posterior = await ok('GET', '/api/ing/ordenes/' + orden);
    expect(posterior.informes[0].datos_sistema).toEqual(congelados);
    const anterior = Buffer.from(r.rawPayload);
    await ok('POST', '/api/ing/informes/' + informe.id + '/aprobar', {});
    const aprobada = await ok('GET', '/api/ing/ordenes/' + orden);
    expect(aprobada.informes[0].aprobo).toBeTruthy();
    expect(aprobada.informes[0].aprobado_en).toBeTruthy();
    const siguiente = await ok('POST', '/api/ing/ordenes/' + orden + '/informes', {});
    expect(siguiente.archivo_id).not.toBe(informe.archivo_id);
    const historial = await ok('GET', '/api/ing/ordenes/' + orden);
    expect(historial.informes.map((i: { version: number }) => i.version)).toEqual([2, 1]);
    expect(
      Buffer.from((await call('GET', '/api/archivos/' + informe.archivo_id)).rawPayload),
    ).toEqual(anterior);
  }, 300000);

  it('entrega con archivos pendientes, recepción posterior, PUT repetido y 409 con distinto sha', async () => {
    const o = await ok('POST', '/api/ing/ordenes', {
      codigo: 'OT-PENDIENTE',
      titulo: 'Pendientes',
      equipo: 'M-1',
      ubicacion: 'Taller',
      tecnico_id: tid,
      publicacion_id: publicacion,
      inicio_previsto: '2026-11-26',
      fin_previsto: '2026-11-27',
      duracion_prevista_min: 60,
    });
    const fid = randomUUID();
    await ok(
      'PUT',
      '/api/tec/ordenes/' + o.id + '/respuestas',
      {
        opId: randomUUID(),
        revisionBase: 0,
        respuestas: { ...respuestas, foto: { estado: 'valor', valor: [fid] } },
      },
      tec,
    );
    const entrega = { opId: randomUUID() };
    for (let i = 0; i < 2; i++)
      expect(
        (await ok('POST', '/api/tec/ordenes/' + o.id + '/entregar', entrega, tec)).estadoEnvio,
      ).toBe('Entregada, archivos pendientes (1)');
    const pendiente = await ok('GET', '/api/ing/ordenes/' + o.id);
    expect(pendiente.orden.estado_trabajo).toBe('terminada_en_terreno');
    expect(pendiente.archivos[0]).toMatchObject({
      estado: 'pendiente',
      vence_en: null,
      propietario_id: tid,
      indice: 0,
    });
    const foto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
    const url = '/api/tec/archivos/' + fid + '?orden=' + o.id + '&campo=foto&indice=0&sha256=';
    const sha = createHash('sha256').update(foto).digest('hex');
    for (let i = 0; i < 2; i++)
      expect((await upload(url + sha, foto, 'image/jpeg', tec)).statusCode).toBe(200);
    const distinta = Buffer.concat([foto, Buffer.from('otra')]);
    expect(
      (
        await upload(
          url + createHash('sha256').update(distinta).digest('hex'),
          distinta,
          'image/jpeg',
          tec,
        )
      ).statusCode,
    ).toBe(409);
    const final = await ok('GET', '/api/ing/ordenes/' + o.id);
    expect(final.estadoEnvio).toBe('completo');
    expect(final.archivos).toHaveLength(1);
    expect(new Date(final.archivos[0].vence_en).getTime()).toBe(reloj + 7 * 86400000);
    expect(
      await repo.consultar('SELECT id FROM ejecucion_eventos WHERE op_id=$1', [entrega.opId]),
    ).toHaveLength(1);
  });
  it('ZIP autosuficiente, huellas, vencimiento mínimo y rechazo de alteraciones', async () => {
    const r = await call('GET', '/api/ing/ordenes/' + orden + '/respaldo.zip');
    expect(r.statusCode, r.body).toBe(200);
    zipGuardado = r.rawPayload;
    const zip = await JSZip.loadAsync(zipGuardado);
    const m = JSON.parse(await zip.file('manifiesto.json')!.async('string'));
    expect(m.parcial).toBe(false);
    expect(
      Object.keys(zip.files)
        .filter((k) => !zip.files[k].dir)
        .sort(),
    ).toEqual(['manifiesto.json', ...m.archivos.map((a: { ruta: string }) => a.ruta)].sort());
    for (const a of m.archivos) {
      const b = await zip.file(a.ruta)!.async('nodebuffer');
      expect(b.length).toBe(a.bytes);
      expect(createHash('sha256').update(b).digest('hex')).toBe(a.sha256);
    }
    const vencimientos = (
      await repo.consultar<{ vence_en: string }>(
        'SELECT vence_en FROM archivos WHERE orden_id=$1 AND vence_en IS NOT NULL',
        [orden],
      )
    ).map((a) => new Date(a.vence_en).getTime());
    expect(new Date(m.vence_en).getTime()).toBe(Math.min(...vencimientos));
    textoServidor = await textoPdf(await zip.file('informe.pdf')!.async('uint8array'));
    zip.file('respuestas.json', 'alterado');
    await expect(regenerar(await zip.generateAsync({ type: 'uint8array' }))).rejects.toThrow(
      'SHA256',
    );
  });
  it('ZIP parcial identifica una evidencia que no lleg?', async () => {
    const o = (
      await repo.consultar<{ id: string }>("SELECT id FROM ordenes WHERE codigo='OT-PENDIENTE'")
    )[0];
    const fid = (
      await repo.consultar<{ id: string }>('SELECT id FROM archivos WHERE orden_id=$1', [o.id])
    )[0].id;
    await repo.consultar("UPDATE archivos SET estado='pendiente' WHERE id=$1", [fid]);
    const r = await call('GET', '/api/ing/ordenes/' + o.id + '/respaldo.zip');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toContain('parcial');
    const z = await JSZip.loadAsync(r.rawPayload);
    expect(JSON.parse(await z.file('manifiesto.json')!.async('string')).parcial).toBe(true);
  });
  it('API v2 persiste opId, separa instancias y exige permisos, revisión y motivo', async () => {
    const fv = await ok('POST', '/api/ing/formularios', {
      nombre: 'V2',
      esquema: {
        formato: 2,
        generales: [
          { id: 'cliente', etiqueta: 'Cliente', tipo: 'texto', obligatorio: false, uso: 'informe' },
        ],
        cierre: [
          {
            id: 'conclusion',
            etiqueta: 'Conclusión',
            tipo: 'texto',
            obligatorio: false,
            uso: 'informe',
          },
        ],
        actividades: [
          {
            id: 'tableros',
            titulo: 'Tableros',
            tipo: 'repetible',
            permiteNoAplica: true,
            repeticion: { min: 0, rotulo: 'Tablero {n}' },
            campos: [
              {
                id: 'medicion',
                etiqueta: 'Medición',
                tipo: 'numero',
                unidad: 'Ω',
                obligatorio: true,
                uso: 'informe',
              },
              {
                id: 'foto',
                etiqueta: 'Foto',
                tipo: 'foto',
                obligatorio: true,
                uso: 'operativo',
                fotos: { min: 1 },
              },
            ],
          },
        ],
      },
    });
    const pv = await ok('POST', '/api/ing/plantillas/' + p.id + '/borrador');
    const zonasV2 = ['generales.cliente', 'tableros.medicion', 'cierre.conclusion'].map(
      (campoId, n) => ({
        ...p.config.zonas[0],
        id: 'v2zona' + n,
        campoId,
        y: 100 + n * 100,
        alto: 80,
      }),
    );
    await ok('PUT', '/api/ing/plantillas/' + pv.id, { config: { ...p.config, zonas: zonasV2 } });
    const vv = await ok('POST', '/api/ing/vinculaciones', {
      plantillaId: pv.id,
      formularioId: fv.id,
      vinculos: zonasV2.map((z) => ({
        campoId: z.campoId,
        destino: { tipo: 'zona', zonaId: z.id },
      })),
    });
    const pub = await ok('POST', '/api/ing/publicaciones', { nombre: 'V2', vinculacionId: vv.id });
    const o = await ok('POST', '/api/ing/ordenes', {
      codigo: 'OT-V2',
      titulo: 'V2',
      equipo: 'TG',
      ubicacion: 'Sala',
      tecnico_id: tid,
      publicacion_id: pub.id,
      inicio_previsto: new Date(ahora).toISOString(),
      fin_previsto: new Date(ahora + 3600000).toISOString(),
      duracion_prevista_min: 60,
    });
    const ruta = '/api/tec/ordenes/' + o.id;
    const instanciaId = randomUUID();
    const agregar = {
      opId: randomUUID(),
      revisionBase: 0,
      tipo: 'agregar',
      actividadId: 'tableros',
      instanciaId,
    };
    expect((await call('POST', ruta + '/v2/instancias', agregar, otro)).statusCode).toBe(404);
    const uno = await ok('POST', ruta + '/v2/instancias', agregar, tec);
    expect(await ok('POST', ruta + '/v2/instancias', agregar, tec)).toEqual(uno);
    expect(
      (await call('POST', ruta + '/v2/instancias', { ...agregar, instanciaId: randomUUID() }, tec))
        .statusCode,
    ).toBe(409);
    expect(
      (
        await call(
          'POST',
          ruta + '/v2/instancias',
          { ...agregar, opId: randomUUID(), revisionBase: 999 },
          tec,
        )
      ).statusCode,
    ).toBe(409);
    await ok(
      'POST',
      ruta + '/v2/instancias',
      {
        opId: randomUUID(),
        revisionBase: 1,
        tipo: 'renombrar',
        actividadId: 'tableros',
        instanciaId,
        titulo: 'TG-01',
      },
      tec,
    );
    await ok(
      'PUT',
      ruta + '/v2/respuestas',
      {
        opId: randomUUID(),
        revisionBase: 2,
        actividadId: 'tableros',
        instanciaId,
        estado: 'no_realizada',
      },
      tec,
    );
    expect((await call('POST', ruta + '/entregar', { opId: randomUUID() }, tec)).statusCode).toBe(
      400,
    );
    await ok(
      'PUT',
      ruta + '/v2/respuestas',
      {
        opId: randomUUID(),
        revisionBase: 3,
        actividadId: 'tableros',
        instanciaId,
        motivo: 'Sin acceso',
      },
      tec,
    );
    const extra = randomUUID(),
      fotos = Array.from({ length: 4 }, () => randomUUID());
    await ok(
      'POST',
      ruta + '/v2/instancias',
      {
        opId: randomUUID(),
        revisionBase: 4,
        tipo: 'agregar',
        actividadId: 'tableros',
        instanciaId: extra,
      },
      tec,
    );
    const cambioFoto = {
      opId: randomUUID(),
      revisionBase: 5,
      actividadId: 'tableros',
      instanciaId: extra,
      campoId: 'foto',
      estado: 'realizada',
      respuesta: { estado: 'valor', valor: fotos },
    };
    const guardadoFoto = await ok('PUT', ruta + '/v2/respuestas', cambioFoto, tec);
    expect(await ok('PUT', ruta + '/v2/respuestas', cambioFoto, tec)).toEqual(guardadoFoto);
    const bytesFoto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
    const shaFoto = createHash('sha256').update(bytesFoto).digest('hex');
    const urlFoto = (instancia: string, indice: number) =>
      '/api/tec/archivos/' +
      fotos[1] +
      '?' +
      new URLSearchParams({
        orden: o.id,
        actividad: 'tableros',
        instancia,
        campo: 'foto',
        indice: String(indice),
        sha256: shaFoto,
      });
    expect((await upload(urlFoto(instanciaId, 1), bytesFoto, 'image/jpeg', tec)).statusCode).toBe(
      409,
    );
    expect((await upload(urlFoto(extra, 1), bytesFoto, 'image/jpeg', otro)).statusCode).toBe(404);
    expect((await upload(urlFoto(extra, 1), bytesFoto, 'image/jpeg', tec)).statusCode).toBe(200);
    await ok(
      'PUT',
      ruta + '/v2/respuestas',
      {
        ...cambioFoto,
        opId: randomUUID(),
        revisionBase: 6,
        respuesta: { estado: 'valor', valor: fotos.slice(1) },
      },
      tec,
    );
    expect((await upload(urlFoto(extra, 0), bytesFoto, 'image/jpeg', tec)).statusCode).toBe(200);
    await ok(
      'POST',
      ruta + '/v2/instancias',
      {
        opId: randomUUID(),
        revisionBase: 7,
        tipo: 'eliminar',
        actividadId: 'tableros',
        instanciaId: extra,
      },
      tec,
    );
    const retenidas = await repo.consultar<{ retirada_en: string; vence_en: string }>(
      'SELECT retirada_en,vence_en FROM archivos WHERE orden_id=$1 AND instancia_id=$2',
      [o.id, extra],
    );
    expect(retenidas).toHaveLength(4);
    expect(retenidas.every((f) => f.retirada_en && new Date(f.vence_en).getTime() > reloj)).toBe(
      true,
    );
    await ok(
      'PUT',
      ruta + '/v2/respuestas',
      {
        opId: randomUUID(),
        revisionBase: 0,
        actividadId: 'generales',
        campoId: 'cliente',
        respuesta: { estado: 'valor', valor: 'Cliente ñ Ω' },
      },
      tec,
    );
    await ok(
      'PUT',
      ruta + '/v2/respuestas',
      {
        opId: randomUUID(),
        revisionBase: 0,
        actividadId: 'cierre',
        campoId: 'conclusion',
        respuesta: { estado: 'valor', valor: 'Revisar acceso' },
      },
      tec,
    );
    const recargada = await ok('GET', ruta, undefined, tec);
    expect(recargada.ejecucion.respuestasV2.actividades.tableros).toHaveLength(1);
    expect(recargada.ejecucion.respuestasV2.actividades.tableros[0].titulo).toBe('TG-01');
    await ok('POST', ruta + '/entregar', { opId: randomUUID() }, tec);
    await app.close();
    await repo.cerrar();
    repo = await RepositorioPGlite.abrir(dir);
    app = await crearApp(repo, { almacen: new AlmacenLocal(dir), ahora: () => reloj });
    expect(await ok('POST', ruta + '/v2/instancias', agregar, tec)).toEqual(uno);
    const informeV2 = await ok('POST', '/api/ing/ordenes/' + o.id + '/informes', {});
    const pdfV2 = (await call('GET', '/api/archivos/' + informeV2.archivo_id)).rawPayload;
    expect(await textoPdf(pdfV2)).toContain('TG-01');
    expect(await textoPdf(pdfV2)).toContain('Sin acceso');
    expect(await textoPdf(pdfV2)).toContain('Cliente ñ Ω');
    const respaldoV2 = await call('GET', '/api/ing/ordenes/' + o.id + '/respaldo.zip');
    expect(respaldoV2.statusCode).toBe(200);
    const zipV2 = await JSZip.loadAsync(respaldoV2.rawPayload);
    expect(JSON.parse(await zipV2.file('manifiesto.json')!.async('string')).version_formato).toBe(
      2,
    );
    expect(
      JSON.parse(await zipV2.file('respuestas.json')!.async('string')).respuestas.actividades
        .tableros[0].motivo,
    ).toBe('Sin acceso');
    expect(await textoPdf(await regenerar(respaldoV2.rawPayload))).toBe(await textoPdf(pdfV2));
    expect(
      (
        await call(
          'POST',
          ruta + '/v2/instancias',
          { ...agregar, opId: randomUUID(), revisionBase: 4 },
          tec,
        )
      ).statusCode,
    ).toBe(409);
  });
  it('archivos y respuestas vencidos dan 410 aunque no corra la purga', async () => {
    reloj = ahora + 8 * 86400000;
    // Renovar la sesión del usuario por SQL para aislar la política de vencimiento de contenido.
    await repo.consultar('UPDATE sesiones SET expira_en=$1', [new Date(reloj + 3600000)]);
    expect((await call('GET', '/api/archivos/' + fotoId)).statusCode).toBe(410);
    expect((await call('GET', '/api/ing/ordenes/' + orden)).statusCode).toBe(410);
    expect((await call('GET', '/api/archivos/' + archivoBase)).statusCode).toBe(200);
  });
  it('purga física, registro, fallo recuperable y regeneración sin datos del servidor', async () => {
    const almacen = new AlmacenLocal(dir);
    const eliminar = almacen.eliminar.bind(almacen);
    let fallo = true;
    almacen.eliminar = async (org, id) => {
      if (id === fotoId && fallo) {
        fallo = false;
        throw new Error('fallo simulado');
      }
      await eliminar(org, id);
    };
    const ctx = { repo, almacen, ahora: () => reloj };
    await purgar(ctx);
    expect(
      (
        await repo.consultar<{ estado: string }>('SELECT estado FROM archivos WHERE id=$1', [
          fotoId,
        ])
      )[0].estado,
    ).toBe('error_eliminacion');
    expect(await almacen.existe(org, fotoId)).toBe(true);
    await purgar(ctx);
    expect(await almacen.existe(org, fotoId)).toBe(false);
    expect(
      (
        await repo.consultar<{ estado: string }>('SELECT estado FROM archivos WHERE id=$1', [
          fotoId,
        ])
      )[0].estado,
    ).toBe('eliminado');
    expect(
      (await repo.consultar('SELECT * FROM registro_retencion WHERE archivo_id=$1', [fotoId]))
        .length,
    ).toBe(2);
    expect(
      (
        await repo.consultar<{ respuestas: unknown }>(
          'SELECT respuestas FROM ejecuciones WHERE orden_id=$1',
          [orden],
        )
      )[0].respuestas,
    ).toEqual({});
    expect(await almacen.existe(org, archivoBase)).toBe(true);
    expect(await textoPdf(await regenerar(zipGuardado))).toBe(textoServidor);
  }, 300000);
  it('reasigna una OT, registra evento y devuelve 403 al anterior', async () => {
    await ok('POST', '/api/ing/ordenes/' + orden + '/reasignar', { tecnico_id: otroId });
    const anterior = await call('GET', '/api/tec/ordenes/' + orden, undefined, tec);
    expect(anterior.statusCode).toBe(403);
    expect(anterior.json().mensaje).toBe('OT reasignada');
    const lista = await ok('GET', '/api/tec/ordenes', undefined, tec);
    expect(lista.ordenes.some((o: any) => o.id === orden)).toBe(false);
    const nueva = await ok('GET', '/api/tec/ordenes', undefined, otro);
    expect(nueva.ordenes.some((o: any) => o.id === orden)).toBe(true);
    expect(
      await repo.consultar("SELECT id FROM ejecucion_eventos WHERE tipo='reasignacion'"),
    ).toHaveLength(1);
  });
});
