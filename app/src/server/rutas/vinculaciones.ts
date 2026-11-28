import { validarEsquemaV2 } from '../../shared/multiactividad.ts';
import { analizarLatex } from '../../shared/latex-refs.ts';
import { generarPdf } from '../servicios/render.ts';
import { camposDe, type Respuestas } from '../../shared/modelo.ts';
import { guardarArchivo } from '../servicios/archivos.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../config.ts';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { plantilla, formulario, borrador } from '../servicios/versiones.ts';
import { exigir, texto, uuid, type Contexto, type ConId } from '../servicios/contexto.ts';
import { validarVinculos } from '../../shared/vinculos.ts';
import { validarEsquema } from '../../shared/formularios.ts';
import type { Vinculo } from '../../shared/modelo.ts';
type Vinculacion = {
  id: string;
  estado: string;
  plantilla_version_id: string;
  formulario_version_id: string;
  vinculos: Vinculo[];
};
export function rutasVinculaciones(app: FastifyInstance, ctx: Contexto) {
  const { repo } = ctx;
  app.post<{ Body: { plantillaId: string; formularioId: string; vinculos: Vinculo[] } }>(
    '/vinculaciones',
    async (req) => {
      const org = req.usuario!.org_id;
      const p = await plantilla(repo, org, req.body.plantillaId);
      const f = await formulario(repo, org, req.body.formularioId);
      exigir(
        p.estado === 'borrador' || f.estado === 'borrador',
        'Crea un nuevo borrador antes de editar un conjunto publicado',
        409,
      );
      exigir(Array.isArray(req.body.vinculos), 'Vínculos inválidos');
      const id = randomUUID();
      const version = (
        await repo.consultar<{ n: number }>(
          'SELECT coalesce(max(version),0)+1 AS n FROM vinculacion_versiones WHERE plantilla_version_id=$1 AND formulario_version_id=$2',
          [p.id, f.id],
        )
      )[0].n;
      await repo.consultar(
        "INSERT INTO vinculacion_versiones(id,org_id,plantilla_version_id,formulario_version_id,version,estado,vinculos,no_impresos) VALUES($1,$2,$3,$4,$5,'borrador',$6,$7)",
        [
          id,
          org,
          p.id,
          f.id,
          version,
          p.modalidad === 'latex'
            ? analizarLatex(p.fuente_latex ?? '', f.esquema).vinculos
            : req.body.vinculos,
          f.esquema.pasos
            .flatMap((p) => p.campos)
            .filter((c) => c.uso === 'operativo')
            .map((c) => c.id),
        ],
      );
      return {
        id,
        errores:
          p.modalidad === 'latex'
            ? analizarLatex(p.fuente_latex ?? '', f.esquema).mensajes.map((m) => m.mensaje)
            : validarVinculos(f.esquema, p.config, req.body.vinculos),
      };
    },
  );
  app.put<ConId & { Body: { vinculos: Vinculo[] } }>('/vinculaciones/:id', async (req) => {
    const v = (
      await repo.consultar<Vinculacion>(
        'SELECT * FROM vinculacion_versiones WHERE org_id=$1 AND id=$2',
        [req.usuario!.org_id, uuid(req.params.id)],
      )
    )[0];
    exigir(v, 'Vinculación no encontrada', 404);
    borrador(v);
    exigir(Array.isArray(req.body.vinculos), 'Vínculos inválidos');
    const p = await plantilla(repo, req.usuario!.org_id, v.plantilla_version_id);
    const f = await formulario(repo, req.usuario!.org_id, v.formulario_version_id);
    await repo.consultar('UPDATE vinculacion_versiones SET vinculos=$1 WHERE org_id=$2 AND id=$3', [
      p.modalidad === 'latex'
        ? analizarLatex(p.fuente_latex ?? '', f.esquema).vinculos
        : req.body.vinculos,
      req.usuario!.org_id,
      v.id,
    ]);
    return { id: v.id };
  });
  app.post<{ Body: { nombre: string; vinculacionId: string } }>('/publicaciones', async (req) => {
    const nombre = texto(req.body.nombre, 'Nombre');
    const org = req.usuario!.org_id;
    return repo.transaccion(async (tx) => {
      const v = (
        await tx.consultar<Vinculacion>(
          'SELECT * FROM vinculacion_versiones WHERE org_id=$1 AND id=$2',
          [org, uuid(req.body.vinculacionId)],
        )
      )[0];
      exigir(v, 'Vinculación no encontrada', 404);
      borrador(v);
      const p = await plantilla(tx, org, v.plantilla_version_id);
      const f = await formulario(tx, org, v.formulario_version_id);
      exigir(p.modalidad === 'latex' || p.pdf_base_archivo_id, 'Selecciona un PDF base');
      const errores = [
        ...(f.nativaV2 ? validarEsquemaV2(f.esquemaV2!) : validarEsquema(f.esquema)),
        ...(p.modalidad === 'latex'
          ? analizarLatex(p.fuente_latex ?? '', f.esquema)
              .mensajes.filter((m) => m.tipo === 'Error')
              .map((m) => 'Línea ' + m.linea + ': ' + m.mensaje)
          : validarVinculos(f.esquema, p.config, v.vinculos)),
      ];
      exigir(!errores.length, errores.join('; '));
      if (p.modalidad === 'latex') {
        const foto = await guardarArchivo(
          { ...ctx, repo: tx },
          req.usuario!,
          await readFile(join(APP_DIR, 'assets/ejemplos/_comun/placa-caracteristicas.jpg')),
          { tipo: 'recurso_plantilla', mime: 'image/jpeg' },
        );
        const respuestas: Respuestas = {};
        for (const c of camposDe(f.esquema))
          respuestas[c.id] = {
            estado: 'valor',
            valor:
              c.tipo === 'foto'
                ? [foto.id]
                : c.tipo === 'numero'
                  ? 68.5
                  : c.tipo === 'casilla'
                    ? true
                    : c.tipo === 'fecha'
                      ? '2026-11-26'
                      : (c.opciones?.[0] ?? 'Ejemplo % & _ #'),
          };
        await generarPdf({ ...ctx, repo: tx }, req.usuario!, p, f, respuestas);
        await tx.consultar(
          'UPDATE vinculacion_versiones SET vinculos=$1 WHERE id=$2 AND org_id=$3',
          [analizarLatex(p.fuente_latex ?? '', f.esquema).vinculos, v.id, org],
        );
      }
      if (p.estado === 'borrador')
        await tx.consultar(
          "UPDATE plantilla_versiones SET estado='publicada',publicada_en=now() WHERE org_id=$1 AND id=$2",
          [org, p.id],
        );
      if (f.estado === 'borrador')
        await tx.consultar(
          "UPDATE formulario_versiones SET estado='publicada' WHERE org_id=$1 AND id=$2",
          [org, f.id],
        );
      await tx.consultar(
        "UPDATE vinculacion_versiones SET estado='publicada' WHERE org_id=$1 AND id=$2",
        [org, v.id],
      );
      const id = randomUUID();
      await tx.consultar(
        'INSERT INTO publicaciones(id,org_id,nombre,plantilla_version_id,formulario_version_id,vinculacion_version_id,publicada_por) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [id, org, nombre, p.id, f.id, v.id, req.usuario!.id],
      );
      return { id, nombre };
    });
  });
  app.get('/publicaciones', async (req) => ({
    publicaciones: await repo.consultar(
      `SELECT pub.*, p.version AS "plantillaVersion", f.version AS "formularioVersion", v.version AS "vinculacionVersion" FROM publicaciones pub JOIN plantilla_versiones p ON p.id=pub.plantilla_version_id JOIN formulario_versiones f ON f.id=pub.formulario_version_id JOIN vinculacion_versiones v ON v.id=pub.vinculacion_version_id WHERE pub.org_id=$1 ORDER BY pub.publicada_en DESC`,
      [req.usuario!.org_id],
    ),
  }));
}
