import { sembrarLatex } from '../scripts/ejemplo-latex.ts';
import { it, expect } from 'vitest';
import { readFile, mkdtemp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { APP_DIR } from '../src/server/config.ts';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { AlmacenLocal } from '../src/server/almacen.ts';
import { sembrarEjemplo } from '../scripts/ejemplo-demo.ts';
import { detalleOrden } from '../src/server/servicios/ejecuciones.ts';
it('demo completa e idempotente, publicación v1 y OT asignada', async () => {
  await mkdir(join(APP_DIR, '_temporales'), { recursive: true });
  const dir = await mkdtemp(join(APP_DIR, '_temporales/demo-test-'));
  const repo = await RepositorioPGlite.abrir(dir);
  try {
    const org = randomUUID();
    for (const [nombre, rol] of [
      ['cingeniera', 'ingeniero'],
      ['ltecnico', 'tecnico'],
    ])
      await repo.consultar(
        'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$3,$4,$5,true)',
        [randomUUID(), org, nombre, rol, 'solo-test'],
      );
    const ctx = { repo, almacen: new AlmacenLocal(dir), ahora: Date.now };
    await sembrarEjemplo(ctx);
    await sembrarEjemplo(ctx);
    const ordenes = await repo.consultar<{ id: string }>('SELECT id FROM ordenes');
    expect(ordenes).toHaveLength(1);
    const d = await detalleOrden(ctx, (await repo.usuario('ltecnico'))!, ordenes[0].id);
    expect(d.orden.codigo).toBe('OT-125');
    expect(d.orden.estado_trabajo).toBe('asignada');
    expect(d.formulario.nombre).toBe('Inspección de motor');
    expect(d.plantilla.config.zonas).toHaveLength(10);
    expect(d.plantilla.config.zonas.some((z) => z.campoId === 'sistema:empresa_nombre')).toBe(true);
    expect(d.plantilla.config.paginas).toHaveLength(1);
    expect(d.formulario.esquema.pasos[0].campos.find((c) => c.id === 'instr_seguridad')?.uso).toBe(
      'operativo',
    );
    expect(d.publicacion.vinculacionVersion).toBe(1);
    await sembrarLatex(ctx);
    await sembrarLatex(ctx);
    const latex = await repo.consultar<{ estado: string }>(
      "SELECT pv.estado FROM plantilla_versiones pv JOIN plantillas p ON p.id=pv.plantilla_id WHERE p.modalidad='latex'",
    );
    expect(latex).toHaveLength(1);
    const ots = await repo.consultar<{ codigo: string }>(
      'SELECT codigo FROM ordenes ORDER BY codigo',
    );
    expect(ots.map((o) => o.codigo)).toEqual(
      latex[0].estado === 'publicada' ? ['OT-125', 'OT-126'] : ['OT-125'],
    );
  } finally {
    await repo.cerrar();
  }
}, 300000);
it('PDF demo A4 vertical y fixture rotado separado', async () => {
  const base = await PDFDocument.load(
    await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_base_inspeccion.pdf')),
  );
  expect(base.getPageCount()).toBe(1);
  expect(base.getPage(0).getRotation().angle).toBe(0);
  expect(base.getPage(0).getWidth()).toBeCloseTo(595.28);
  const rotada = await PDFDocument.load(
    await readFile(join(APP_DIR, 'tests/fixtures/base_rotada.pdf')),
  );
  expect(rotada.getPageCount()).toBe(1);
  expect(rotada.getPage(0).getRotation().angle).toBe(90);
});
