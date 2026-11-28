import { uuidLocal } from './crypto-local.ts';
import { crearSincronizador, type Operacion } from './sincronizador.ts';
import { local, type FotoLocal, type BorradorLocal } from './local.ts';
let creado = Date.now();
export function operacion(
  usuario: string,
  orden: string,
  tipo: Operacion['tipo'],
  payload: Operacion['payload'],
  campo?: string,
): Operacion {
  return {
    opId: uuidLocal(),
    usuario,
    orden,
    tipo,
    payload,
    campo,
    intentos: 0,
    ultimoError: '',
    creado: (creado = Math.max(Date.now(), creado + 1)),
    proximoIntento: 0,
    bloqueada: false,
  };
}
export const avisarCola = () => dispatchEvent(new Event('bitacora-cola'));
export async function colaUsuario(usuario: string) {
  return (await local.listar<Operacion>('cola')).filter((o) => o.usuario === usuario && !!o.tipo);
}
type Gestor = ReturnType<typeof crearSincronizador>;
const gestores = new Map<string, Gestor>();
export function sincronizadorUsuario(usuario: string): Gestor {
  const existente = gestores.get(usuario);
  if (existente) return existente;
  const motor = crearSincronizador(
    {
      listar: () => colaUsuario(usuario),
      guardar: (o) => local.guardar('cola', o.opId, o),
      eliminar: (id) => local.eliminar('cola', id),
    },
    {
      cambio: avisarCola,
      reasignada: async (op) => {
        await local.descartarOrden(usuario, op.orden);
        window.alert('OT reasignada. Se descartaron los borradores y fotos locales de esta orden.');
      },
      enviar: async (op) => {
        let body: BodyInit | undefined;
        let tipo = 'application/json';
        if (op.tipo === 'foto') {
          const foto = await local.leer<FotoLocal>('fotos', usuario + ':' + op.payload.fotoId);
          if (!foto)
            throw Object.assign(new Error('No se encuentra la foto en este equipo'), {
              status: 400,
            });
          body = foto.blob;
          tipo = 'image/jpeg';
        } else body = JSON.stringify({ ...(op.payload.body as object), opId: op.opId });
        return fetch('/api' + op.payload.ruta, {
          method: op.payload.method,
          headers: { 'Content-Type': tipo },
          body,
        });
      },
      recibido: (op, datos) => local.recibir(op, datos),
    },
  );
  const bloquear = (accion: () => Promise<void>) =>
    navigator.locks ? navigator.locks.request('bitacora-sync:' + usuario, accion) : accion();
  const gestor = {
    procesar: () => bloquear(() => motor.procesar()),
    reintentar: () => bloquear(() => motor.reintentar()),
  };
  gestores.set(usuario, gestor);
  return gestor;
}
