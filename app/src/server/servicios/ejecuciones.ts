import {
  convertirRespuestasV2,
  iniciarRespuestasV2,
  instanciaLegacyId,
  posicionesV2,
  proyectarV2ParaRender,
} from '../../shared/multiactividad.ts';
import { minimoVencimiento } from './retencion.ts';
import { calcularTiempos } from '../../shared/tiempos.ts';
import { randomUUID } from 'node:crypto';
import type { Usuario } from '../../shared/tipos.ts';
import type { Ejecucion, Orden, Respuestas, Esquema } from '../../shared/modelo.ts';
import type { Repositorio } from '../repositorio.ts';
import { exigir, huella, uuid, type Contexto } from './contexto.ts';
import { formulario, plantilla } from './versiones.ts';
import { camposDe } from '../../shared/modelo.ts';
export async function ordenAutorizada(repo: Repositorio, u: Usuario, id: string) {
  const o = (
    await repo.consultar<Orden>('SELECT * FROM ordenes WHERE org_id=$1 AND id=$2', [
      u.org_id,
      uuid(id),
    ])
  )[0];
  if (
    o &&
    u.rol === 'tecnico' &&
    o.tecnico_id !== u.id &&
    (
      await repo.consultar(
        'SELECT 1 FROM orden_reasignaciones WHERE org_id=$1 AND orden_id=$2 AND anterior_id=$3',
        [u.org_id, o.id, u.id],
      )
    ).length
  )
    exigir(false, 'OT reasignada', 403);
  exigir(o && (u.rol === 'ingeniero' || o.tecnico_id === u.id), 'Orden no encontrada', 404);
  return o;
}
export async function detalleOrden(ctx: Contexto, u: Usuario, id: string) {
  const o = await ordenAutorizada(ctx.repo, u, id);
  const publicacion = (
    await ctx.repo.consultar<{
      id: string;
      plantilla_version_id: string;
      formulario_version_id: string;
      nombre: string;
      plantillaVersion: number;
      formularioVersion: number;
      vinculacionVersion: number;
    }>(
      `SELECT pub.*, p.version AS "plantillaVersion", f.version AS "formularioVersion", v.version AS "vinculacionVersion" FROM publicaciones pub JOIN plantilla_versiones p ON p.id=pub.plantilla_version_id JOIN formulario_versiones f ON f.id=pub.formulario_version_id JOIN vinculacion_versiones v ON v.id=pub.vinculacion_version_id WHERE pub.org_id=$1 AND pub.id=$2`,
      [u.org_id, o.publicacion_id],
    )
  )[0];
  const f = await formulario(ctx.repo, u.org_id, publicacion.formulario_version_id);
  const p = await plantilla(ctx.repo, u.org_id, publicacion.plantilla_version_id);
  const ejecucion = (
    await ctx.repo.consultar<Ejecucion>(
      'SELECT * FROM ejecuciones WHERE org_id=$1 AND orden_id=$2',
      [u.org_id, o.id],
    )
  )[0];
  exigir(
    !ejecucion.respuestas_vencen_en ||
      new Date(ejecucion.respuestas_vencen_en).getTime() > ctx.ahora(),
    'Datos vencidos: descarga el respaldo antes de que venza',
    410,
  );
  if (ejecucion.respuestas.formato === (2 as unknown)) {
    ejecucion.respuestasV2 = structuredClone(
      ejecucion.respuestas,
    ) as unknown as import('../../shared/modelo.ts').RespuestasV2;
  } else if (f.nativaV2) {
    ejecucion.respuestasV2 = iniciarRespuestasV2(
      f.esquemaV2!,
      (() => {
        let n = 0;
        return () => instanciaLegacyId(o.id + String(n++));
      })(),
    );
  } else ejecucion.respuestasV2 = convertirRespuestasV2(f.esquema, ejecucion.respuestas);
  if (f.nativaV2) {
    const vista = proyectarV2ParaRender(f.esquemaV2!, ejecucion.respuestasV2!);
    ejecucion.respuestas = vista.respuestas;
    f.esquema = vista.esquema;
  }
  const eventos = await ctx.repo.consultar<{ tipo: string; motivo: string; ocurrido_en: string }>(
    'SELECT * FROM ejecucion_eventos WHERE org_id=$1 AND ejecucion_id=$2 ORDER BY ocurrido_en,recibido_en',
    [u.org_id, ejecucion.id],
  );
  const archivos = await ctx.repo.consultar<{ id: string; estado: string; vence_en: string }>(
    "SELECT id,campo_id,actividad_id,instancia_id,indice,retirada_en,propietario_id,estado,recibido_en,vence_en FROM archivos WHERE org_id=$1 AND orden_id=$2 AND tipo='evidencia'",
    [u.org_id, o.id],
  );
  const informes = await ctx.repo.consultar(
    'SELECT * FROM informes WHERE org_id=$1 AND orden_id=$2 ORDER BY version DESC',
    [u.org_id, o.id],
  );
  const esperados = posicionesV2(f.esquemaV2!, ejecucion.respuestasV2!).flatMap((p) =>
    p.campo.tipo === 'foto' && p.respuesta?.estado === 'valor' && Array.isArray(p.respuesta.valor)
      ? p.respuesta.valor
      : [],
  );
  const pendientes = esperados.filter(
    (id) => !archivos.some((a) => a.id === id && a.estado === 'recibido'),
  ).length;
  return {
    vence_en: minimoVencimiento([
      ejecucion.respuestas_vencen_en,
      ...archivos.map((a) => a.vence_en),
    ]),
    orden: o,
    publicacion,
    formulario: f,
    plantilla: p,
    ejecucion,
    eventos,
    archivos,
    informes,
    tiempos: calcularTiempos(eventos, ctx.ahora()),
    estadoEnvio: pendientes
      ? (ejecucion.entregada_en ? 'Entregada, archivos pendientes' : 'Fotos pendientes') +
        ' (' +
        pendientes +
        ')'
      : 'completo',
  };
}
export async function idempotente<T>(
  repo: Repositorio,
  u: Usuario,
  opId: string,
  datos: unknown,
  accion: (tx: Repositorio) => Promise<T>,
): Promise<T> {
  const hash = huella(JSON.stringify(datos));
  return repo.transaccion(async (tx) => {
    const anterior = (
      await tx.consultar<{ org_id: string; usuario_id: string; huella: string; resultado: T }>(
        'SELECT * FROM operaciones WHERE op_id=$1',
        [uuid(opId)],
      )
    )[0];
    if (anterior) {
      exigir(
        anterior.org_id === u.org_id && anterior.usuario_id === u.id && anterior.huella === hash,
        'opId reutilizado con datos distintos',
        409,
      );
      return anterior.resultado;
    }
    const resultado = await accion(tx);
    await tx.consultar(
      'INSERT INTO operaciones(op_id,org_id,usuario_id,huella,resultado) VALUES($1,$2,$3,$4,$5)',
      [opId, u.org_id, u.id, hash, resultado],
    );
    return resultado;
  });
}
export async function verificarFotos(
  ctx: Contexto,
  u: Usuario,
  orden: string,
  e: Esquema,
  r: Respuestas,
) {
  for (const c of camposDe(e).filter((c) => c.tipo === 'foto')) {
    const v = r[c.id];
    if (v?.estado !== 'valor' || !Array.isArray(v.valor)) continue;
    for (const id of v.valor) {
      const f = (
        await ctx.repo.consultar<{ estado: string; vence_en: string }>(
          "SELECT estado,vence_en FROM archivos WHERE org_id=$1 AND id=$2 AND orden_id=$3 AND campo_id=$4 AND tipo='evidencia'",
          [u.org_id, uuid(id), orden, c.id],
        )
      )[0];
      exigir(
        f?.estado === 'recibido' && new Date(f.vence_en).getTime() > ctx.ahora(),
        'Fotografía pendiente o vencida: ' + c.etiqueta,
      );
    }
  }
}
export async function crearEjecucion(repo: Repositorio, org: string, orden: string) {
  await repo.consultar('INSERT INTO ejecuciones(id,org_id,orden_id) VALUES($1,$2,$3)', [
    randomUUID(),
    org,
    orden,
  ]);
}
