import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
import type { Contexto } from '../src/server/servicios/contexto.ts';
import { guardarArchivo } from '../src/server/servicios/archivos.ts';
import { crearEjecucion } from '../src/server/servicios/ejecuciones.ts';
export async function sembrarTableros(ctx: Contexto) {
  const ing = (await ctx.repo.usuario('cingeniera'))!,
    tec = (await ctx.repo.usuario('ltecnico'))!;
  if (!ing.es_demo || !tec.es_demo || ing.org_id !== tec.org_id)
    throw new Error('Se requieren cuentas demo de la misma organización');
  const org = ing.org_id;
  if (
    (
      await ctx.repo.consultar('SELECT id FROM ordenes WHERE org_id=$1 AND codigo=$2', [
        org,
        'OT-127',
      ])
    ).length
  )
    return;
  const dir = join(APP_DIR, 'assets/ejemplos/tableros');
  const json = async (n: string) => JSON.parse(await readFile(join(dir, n), 'utf8'));
  const esquema = await json('formulario.json'),
    config = await json('config.json'),
    vinculos = (await json('vinculaciones.json')).pdf;
  await ctx.repo.transaccion(async (repo) => {
    const [p, pv, f, fv, v, pub, o] = Array.from({ length: 7 }, () => randomUUID());
    const base = await guardarArchivo(
      { ...ctx, repo },
      ing,
      await readFile(join(dir, 'base.pdf')),
      { tipo: 'pdf_base', mime: 'application/pdf' },
    );
    config.formularioId = fv;
    await repo.consultar('INSERT INTO plantillas(id,org_id,nombre,modalidad) VALUES($1,$2,$3,$4)', [
      p,
      org,
      'Tableros eléctricos',
      'pdf',
    ]);
    await repo.consultar(
      "INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,pdf_base_archivo_id,config) VALUES($1,$2,$3,1,'publicada',$4,$5)",
      [pv, org, p, base.id, config],
    );
    await repo.consultar('INSERT INTO formularios(id,org_id,nombre) VALUES($1,$2,$3)', [
      f,
      org,
      'Tableros eléctricos · formulario',
    ]);
    await repo.consultar(
      "INSERT INTO formulario_versiones(id,org_id,formulario_id,version,estado,esquema) VALUES($1,$2,$3,1,'publicada',$4)",
      [fv, org, f, esquema],
    );
    await repo.consultar(
      "INSERT INTO vinculacion_versiones(id,org_id,plantilla_version_id,formulario_version_id,version,estado,vinculos,no_impresos) VALUES($1,$2,$3,$4,1,'publicada',$5,$6)",
      [v, org, pv, fv, vinculos, []],
    );
    await repo.consultar(
      'INSERT INTO publicaciones(id,org_id,nombre,plantilla_version_id,formulario_version_id,vinculacion_version_id,publicada_por) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [pub, org, 'Tableros eléctricos', pv, fv, v, ing.id],
    );
    await repo.consultar(
      "INSERT INTO ordenes(id,org_id,codigo,titulo,equipo,ubicacion,tecnico_id,publicacion_id,duracion_prevista_min,creada_por) VALUES($1,$2,'OT-127','Mantenimiento tableros TG-01/TG-02','TG-01/TG-02','Planta central',$3,$4,120,$5)",
      [o, org, tec.id, pub, ing.id],
    );
    await crearEjecucion(repo, org, o);
  });
  console.log('Publicación PDF Tableros eléctricos y OT-127 asignada a ltecnico.');
}
