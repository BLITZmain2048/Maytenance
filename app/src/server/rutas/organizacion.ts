import type { FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { exigir, texto, type Contexto } from '../servicios/contexto.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
export function rutasOrganizacion(app: FastifyInstance, ctx: Contexto) {
  app.get(
    '/organizacion',
    async (req) =>
      (
        await ctx.repo.consultar('SELECT * FROM organizaciones WHERE org_id=$1', [
          req.usuario!.org_id,
        ])
      )[0] ?? { nombre: '', direccion: '', logo_archivo_id: null },
  );
  app.put<{ Body: { nombre: string; direccion?: string } }>('/organizacion', async (req) => {
    const nombre = texto(req.body.nombre, 'Empresa');
    const direccion = String(req.body.direccion ?? '').trim();
    exigir(direccion.length <= 2000, 'Dirección demasiado larga');
    await ctx.repo.consultar(
      'INSERT INTO organizaciones(org_id,nombre,direccion) VALUES($1,$2,$3) ON CONFLICT(org_id) DO UPDATE SET nombre=$2,direccion=$3',
      [req.usuario!.org_id, nombre, direccion],
    );
    return { ok: true };
  });
  app.put<{ Body: Buffer }>('/organizacion/logo', { bodyLimit: 5 * 1024 * 1024 }, async (req) => {
    const b = req.body;
    exigir(Buffer.isBuffer(b), 'Logo PNG/JPG requerido');
    const mime = req.headers['content-type'];
    exigir(mime === 'image/png' || mime === 'image/jpeg', 'Logo PNG/JPG requerido');
    try {
      const doc = await PDFDocument.create();
      const img = mime === 'image/png' ? await doc.embedPng(b) : await doc.embedJpg(b);
      exigir(
        img.width > 0 && img.height > 0 && img.width <= 10000 && img.height <= 10000,
        'Dimensiones de logo inválidas',
      );
    } catch {
      exigir(false, 'Logo PNG/JPG inválido');
    }
    const f = await guardarArchivo(ctx, req.usuario!, b, {
      tipo: 'recurso_plantilla',
      mime: mime!,
    });
    await ctx.repo.consultar(
      'INSERT INTO organizaciones(org_id,logo_archivo_id) VALUES($1,$2) ON CONFLICT(org_id) DO UPDATE SET logo_archivo_id=$2',
      [req.usuario!.org_id, f.id],
    );
    return { id: f.id };
  });
}
