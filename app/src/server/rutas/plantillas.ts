import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../config.ts';
import type { FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { randomUUID } from 'node:crypto';
import { plantilla, borrador } from '../servicios/versiones.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
import { ErrorHttp, exigir, texto, type Contexto, type ConId } from '../servicios/contexto.ts';
import type { ConfigPdf, PlantillaVersion } from '../../shared/modelo.ts';
export function rutasPlantillas(app: FastifyInstance, ctx: Contexto) {
  const { repo } = ctx;
  app.get('/plantillas', async (req) => ({
    plantillas: await repo.consultar<PlantillaVersion>(
      'SELECT v.*,p.nombre,p.modalidad FROM plantilla_versiones v JOIN plantillas p ON p.id=v.plantilla_id AND p.org_id=v.org_id WHERE v.org_id=$1 ORDER BY p.creada_en DESC,v.version DESC',
      [req.usuario!.org_id],
    ),
  }));
  app.get<ConId>('/plantillas/:id', async (req) =>
    plantilla(repo, req.usuario!.org_id, req.params.id),
  );
  app.post<{ Body: { nombre: string; modalidad: string } }>('/plantillas', async (req) => {
    const nombre = texto(req.body.nombre, 'Nombre');
    exigir(['pdf', 'latex'].includes(req.body.modalidad), 'Modalidad inválida');
    const id = randomUUID();
    const vid = randomUUID();
    const org = req.usuario!.org_id;
    await repo.transaccion(async (tx) => {
      await tx.consultar('INSERT INTO plantillas(id,org_id,nombre,modalidad) VALUES($1,$2,$3,$4)', [
        id,
        org,
        nombre,
        req.body.modalidad,
      ]);
      await tx.consultar(
        "INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,config) VALUES($1,$2,$3,1,'borrador',$4)",
        [vid, org, id, { paginas: [], zonas: [] }],
      );
    });
    if (req.body.modalidad === 'latex')
      await repo.consultar(
        'UPDATE plantilla_versiones SET fuente_latex=$1 WHERE id=$2 AND org_id=$3',
        [
          await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_inspeccion.tex'), 'utf8'),
          vid,
          org,
        ],
      );
    return plantilla(repo, org, vid);
  });
  app.put<ConId & { Body: Buffer }>(
    '/plantillas/:id/pdf',
    { bodyLimit: 20 * 1024 * 1024 },
    async (req) => {
      const v = await plantilla(repo, req.usuario!.org_id, req.params.id);
      borrador(v);
      exigir(v.modalidad === 'pdf', 'LaTeX disponible en el Incremento 4');
      let pdf: PDFDocument;
      try {
        pdf = await PDFDocument.load(req.body);
        if (pdf.isEncrypted || !pdf.getPageCount()) throw new Error();
      } catch {
        throw new ErrorHttp(400, 'El PDF está cifrado o no es compatible');
      }
      const paginas = pdf.getPages().map((p, i) => {
        const crop = p.getCropBox();
        const rotacion = ((p.getRotation().angle % 360) + 360) % 360;
        exigir([0, 90, 180, 270].includes(rotacion), 'El PDF está cifrado o no es compatible');
        return {
          numero: i + 1,
          ancho: crop.width,
          alto: crop.height,
          cropX: crop.x,
          cropY: crop.y,
          rotacion,
        };
      });
      const f = await guardarArchivo(ctx, req.usuario!, req.body, {
        tipo: 'pdf_base',
        mime: 'application/pdf',
      });
      await repo.consultar(
        'UPDATE plantilla_versiones SET pdf_base_archivo_id=$1,config=$2 WHERE org_id=$3 AND id=$4',
        [f.id, { paginas, zonas: [] }, req.usuario!.org_id, v.id],
      );
      return plantilla(repo, req.usuario!.org_id, v.id);
    },
  );
  app.put<ConId & { Body: { config: ConfigPdf; fuente_latex?: string } }>(
    '/plantillas/:id',
    async (req) => {
      const v = await plantilla(repo, req.usuario!.org_id, req.params.id);
      borrador(v);
      if (v.modalidad === 'latex') {
        exigir(
          typeof req.body.fuente_latex === 'string' &&
            Buffer.byteLength(req.body.fuente_latex) <= 200 * 1024,
          'Fuente requerida, máximo 200 KB',
        );
        await repo.consultar(
          'UPDATE plantilla_versiones SET fuente_latex=$1,config=$2 WHERE id=$3 AND org_id=$4',
          [
            req.body.fuente_latex,
            {
              paginas: [],
              zonas: [],
              formularioId: (req.body.config as ConfigPdf & { formularioId?: string })
                ?.formularioId,
            },
            v.id,
            req.usuario!.org_id,
          ],
        );
        return plantilla(repo, req.usuario!.org_id, v.id);
      }
      exigir(
        req.body.config &&
          Array.isArray(req.body.config.zonas) &&
          req.body.config.zonas.length <= 500,
        'Configuración inválida',
      );
      await repo.consultar('UPDATE plantilla_versiones SET config=$1 WHERE org_id=$2 AND id=$3', [
        {
          paginas: v.config.paginas,
          zonas: req.body.config.zonas,
          secciones: req.body.config.secciones,
          formato: req.body.config.formato,
        },
        req.usuario!.org_id,
        v.id,
      ]);
      return plantilla(repo, req.usuario!.org_id, v.id);
    },
  );
  app.post<ConId>('/plantillas/:id/borrador', async (req) => {
    const v = await plantilla(repo, req.usuario!.org_id, req.params.id);
    const id = randomUUID();
    await repo.consultar(
      "INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,pdf_base_archivo_id,config,fuente_latex,recursos) SELECT $1,org_id,plantilla_id,(SELECT max(version)+1 FROM plantilla_versiones WHERE plantilla_id=$2),'borrador',pdf_base_archivo_id,config,fuente_latex,recursos FROM plantilla_versiones WHERE id=$3 AND org_id=$4",
      [id, v.plantilla_id, v.id, req.usuario!.org_id],
    );
    return plantilla(repo, req.usuario!.org_id, id);
  });
}
