import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { APP_DIR } from '../src/server/config.ts';
import type { Contexto } from '../src/server/servicios/contexto.ts';
import type { Esquema, Respuestas } from '../src/shared/modelo.ts';
import { analizarLatex } from '../src/shared/latex-refs.ts';
import { compilarLatex } from '../src/server/servicios/latex/index.ts';
import { crearEjecucion } from '../src/server/servicios/ejecuciones.ts';
export async function sembrarLatex(ctx: Contexto) {
  const ing = await ctx.repo.usuario('cingeniera');
  const tec = await ctx.repo.usuario('ltecnico');
  if (!ing?.es_demo || !tec?.es_demo || tec.org_id !== ing.org_id) return;
  const org = ing.org_id;
  if (
    (
      await ctx.repo.consultar(
        "SELECT id FROM plantillas WHERE org_id=$1 AND nombre='Inspección de motor LaTeX'",
        [org],
      )
    ).length
  )
    return;
  const f = (
    await ctx.repo.consultar<{ id: string; esquema: Esquema }>(
      "SELECT fv.* FROM formulario_versiones fv JOIN formularios f ON f.id=fv.formulario_id WHERE fv.org_id=$1 AND f.nombre='Inspección de motor' ORDER BY fv.version DESC LIMIT 1",
      [org],
    )
  )[0];
  if (!f) return;
  const fuente = await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_inspeccion.tex'), 'utf8');
  const a = analizarLatex(fuente, f.esquema);
  if (a.mensajes.length) throw new Error(JSON.stringify(a.mensajes));
  const respuestas: Respuestas = {};
  for (const c of f.esquema.pasos.flatMap((p) => p.campos))
    respuestas[c.id] = {
      estado: 'valor',
      valor:
        c.tipo === 'foto'
          ? ['real']
          : c.tipo === 'numero'
            ? 68.5
            : c.tipo === 'casilla'
              ? true
              : c.tipo === 'fecha'
                ? '2026-11-26'
                : 'Ejemplo % & _ #',
    };
  const r = await compilarLatex({
    fuente,
    esquema: f.esquema,
    respuestas,
    leerFoto: () => readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg')),
  });
  const estado = r.pdf ? 'publicada' : 'borrador';
  await ctx.repo.transaccion(async (tx) => {
    const [p, pv, v, pub, o] = Array.from({ length: 5 }, () => randomUUID());
    await tx.consultar(
      "INSERT INTO plantillas(id,org_id,nombre,modalidad) VALUES($1,$2,'Inspección de motor LaTeX','latex')",
      [p, org],
    );
    await tx.consultar(
      'INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,fuente_latex,config) VALUES($1,$2,$3,1,$4,$5,$6)',
      [pv, org, p, estado, fuente, { paginas: [], zonas: [], formularioId: f.id }],
    );
    await tx.consultar(
      'INSERT INTO vinculacion_versiones(id,org_id,plantilla_version_id,formulario_version_id,version,estado,vinculos,no_impresos) VALUES($1,$2,$3,$4,1,$5,$6,$7)',
      [v, org, pv, f.id, estado, a.vinculos, ['instr_seguridad']],
    );
    if (r.pdf) {
      await tx.consultar(
        "INSERT INTO publicaciones(id,org_id,nombre,plantilla_version_id,formulario_version_id,vinculacion_version_id,publicada_por) VALUES($1,$2,'Inspección LaTeX',$3,$4,$5,$6)",
        [pub, org, pv, f.id, v, ing.id],
      );
      await tx.consultar(
        "INSERT INTO ordenes(id,org_id,codigo,titulo,equipo,ubicacion,tecnico_id,publicacion_id,duracion_prevista_min,creada_por) VALUES($1,$2,'OT-126','Inspección LaTeX M-204','M-204','Planta Norte',$3,$4,60,$5)",
        [o, org, tec.id, pub, ing.id],
      );
      await crearEjecucion(tx, org, o);
    }
  });
  console.log(
    r.pdf
      ? 'Publicación LaTeX y OT-126 asignada a ltecnico.'
      : 'OMITIDO: no hay motor LaTeX utilizable; LaTeX guardada como borrador validado. OT-126 requiere publicación y motor.',
  );
}
