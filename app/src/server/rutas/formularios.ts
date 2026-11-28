import { validarEsquemaV2 } from '../../shared/multiactividad.ts';
import type { EsquemaV2 } from '../../shared/modelo.ts';
const validar = (e: Esquema | EsquemaV2) =>
  'formato' in e ? validarEsquemaV2(e) : validarEsquema(e);
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { formulario, borrador } from '../servicios/versiones.ts';
import { exigir, texto, type Contexto, type ConId } from '../servicios/contexto.ts';
import { validarEsquema } from '../../shared/formularios.ts';
import type { Esquema, FormularioVersion } from '../../shared/modelo.ts';
export function rutasFormularios(app: FastifyInstance, { repo }: Contexto) {
  app.get('/formularios', async (req) => {
    const ids = await repo.consultar<{ id: string }>(
      'SELECT id FROM formulario_versiones WHERE org_id=$1 ORDER BY version DESC',
      [req.usuario!.org_id],
    );
    return {
      formularios: await Promise.all(ids.map((v) => formulario(repo, req.usuario!.org_id, v.id))),
    };
  });
  app.get<ConId>('/formularios/:id', async (req) =>
    formulario(repo, req.usuario!.org_id, req.params.id),
  );
  app.post<{ Body: { nombre: string; esquema: Esquema } }>('/formularios', async (req) => {
    const nombre = texto(req.body.nombre, 'Nombre');
    const errores = validar(req.body.esquema);
    exigir(!errores.length, errores.join('; '));
    const id = randomUUID();
    const vid = randomUUID();
    const org = req.usuario!.org_id;
    await repo.transaccion(async (tx) => {
      await tx.consultar('INSERT INTO formularios(id,org_id,nombre) VALUES($1,$2,$3)', [
        id,
        org,
        nombre,
      ]);
      await tx.consultar(
        "INSERT INTO formulario_versiones(id,org_id,formulario_id,version,estado,esquema) VALUES($1,$2,$3,1,'borrador',$4)",
        [vid, org, id, req.body.esquema],
      );
    });
    return formulario(repo, org, vid);
  });
  app.put<ConId & { Body: { esquema: Esquema } }>('/formularios/:id', async (req) => {
    const v = await formulario(repo, req.usuario!.org_id, req.params.id);
    borrador(v);
    const errores = validar(req.body.esquema);
    exigir(!errores.length, errores.join('; '));
    await repo.consultar('UPDATE formulario_versiones SET esquema=$1 WHERE org_id=$2 AND id=$3', [
      req.body.esquema,
      req.usuario!.org_id,
      v.id,
    ]);
    return formulario(repo, req.usuario!.org_id, v.id);
  });
  app.post<ConId>('/formularios/:id/borrador', async (req) => {
    const v = await formulario(repo, req.usuario!.org_id, req.params.id);
    const id = randomUUID();
    await repo.consultar(
      "INSERT INTO formulario_versiones(id,org_id,formulario_id,version,estado,esquema) SELECT $1,org_id,formulario_id,(SELECT max(version)+1 FROM formulario_versiones WHERE formulario_id=$2),'borrador',esquema FROM formulario_versiones WHERE org_id=$3 AND id=$4",
      [id, v.formulario_id, req.usuario!.org_id, v.id],
    );
    return formulario(repo, req.usuario!.org_id, id);
  });
}
