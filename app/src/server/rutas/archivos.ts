import type { FastifyInstance } from 'fastify';
import { archivoAutorizado } from '../servicios/archivos.ts';
import type { Contexto, ConId } from '../servicios/contexto.ts';
export function rutasArchivos(app: FastifyInstance, ctx: Contexto) {
  app.get<ConId>('/api/archivos/:id', async (req, res) => {
    const f = await archivoAutorizado(ctx, req.usuario!, req.params.id);
    return res
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header(
        'Content-Disposition',
        'inline; filename="' +
          (f.tipo === 'informe'
            ? 'informe.pdf'
            : f.id + (f.mime === 'image/jpeg' ? '.jpg' : '.pdf')) +
          '"',
      )
      .type(f.mime)
      .send(await ctx.almacen.leer(req.usuario!.org_id, f.id));
  });
}
