import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { APP_DIR } from '../config.ts';
import { exigir, texto, type Contexto } from '../servicios/contexto.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
const root = join(APP_DIR, 'assets/ejemplos');
export function rutasEjemplos(app: FastifyInstance, ctx: Contexto) {
  const catalogo = async () =>
    JSON.parse(await readFile(join(root, 'catalogo.json'), 'utf8')) as {
      id: string;
      nombre: string;
      descripcion: string;
      actividades: number;
      modalidades: string[];
    }[];
  app.get('/ejemplos', async () => ({ ejemplos: await catalogo() }));
  app.post<{ Params: { id: string }; Body: { nombre: string; modalidad: string } }>(
    '/ejemplos/:id/copiar',
    async (req) => {
      const item = (await catalogo()).find((x) => x.id === req.params.id);
      exigir(item, 'Ejemplo inexistente', 404);
      const nombre = texto(req.body.nombre, 'Nombre');
      const modalidad = req.body.modalidad;
      exigir(['pdf', 'latex'].includes(modalidad), 'Modalidad inválida');
      const dir = join(root, item.id);
      const json = async (n: string) => JSON.parse(await readFile(join(dir, n), 'utf8'));
      const esquema = await json('formulario.json'),
        config = modalidad === 'pdf' ? await json('config.json') : { paginas: [], zonas: [] };
      const vinculos = (await json('vinculaciones.json'))[modalidad];
      const fuente =
        modalidad === 'latex' ? await readFile(join(dir, 'plantilla.tex'), 'utf8') : null;
      const org = req.usuario!.org_id;
      const pid = randomUUID(),
        pv = randomUUID(),
        fid = randomUUID(),
        fv = randomUUID(),
        vid = randomUUID();
      return ctx.repo.transaccion(async (repo) => {
        const local = { ...ctx, repo };
        const recursos: Record<string, string> = {};
        let base: string | null = null;
        if (modalidad === 'pdf')
          base = (
            await guardarArchivo(local, req.usuario!, await readFile(join(dir, 'base.pdf')), {
              tipo: 'pdf_base',
              mime: 'application/pdf',
            })
          ).id;
        else
          recursos['estilo-informe.tex'] = (
            await guardarArchivo(
              local,
              req.usuario!,
              await readFile(join(dir, 'estilo-informe.tex')),
              { tipo: 'recurso_plantilla', mime: 'text/plain' },
            )
          ).id;
        config.formularioId = fv;
        await repo.consultar(
          'INSERT INTO plantillas(id,org_id,nombre,modalidad) VALUES($1,$2,$3,$4)',
          [pid, org, nombre, modalidad],
        );
        await repo.consultar(
          "INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,pdf_base_archivo_id,config,fuente_latex,recursos) VALUES($1,$2,$3,1,'borrador',$4,$5,$6,$7)",
          [pv, org, pid, base, config, fuente, recursos],
        );
        await repo.consultar('INSERT INTO formularios(id,org_id,nombre) VALUES($1,$2,$3)', [
          fid,
          org,
          nombre + ' · formulario',
        ]);
        await repo.consultar(
          "INSERT INTO formulario_versiones(id,org_id,formulario_id,version,estado,esquema) VALUES($1,$2,$3,1,'borrador',$4)",
          [fv, org, fid, esquema],
        );
        await repo.consultar(
          "INSERT INTO vinculacion_versiones(id,org_id,plantilla_version_id,formulario_version_id,version,estado,vinculos,no_impresos) VALUES($1,$2,$3,$4,1,'borrador',$5,$6)",
          [
            vid,
            org,
            pv,
            fv,
            vinculos,
            esquema.actividades.flatMap(
              (a: { id: string; campos: { id: string; uso: string }[] }) =>
                a.campos.filter((c) => c.uso === 'operativo').map((c) => a.id + '.' + c.id),
            ),
          ],
        );
        return { id: pv, formularioId: fv, vinculacionId: vid };
      });
    },
  );
}
