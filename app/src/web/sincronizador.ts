export type Operacion = {
  opId: string;
  usuario: string;
  orden: string;
  tipo: 'respuestas' | 'foto' | 'evento' | 'entrega';
  payload: { ruta: string; method: string; body?: unknown; fotoId?: string };
  campo?: string;
  intentos: number;
  ultimoError: string;
  creado: number;
  proximoIntento: number;
  bloqueada: boolean;
};
export type AlmacenCola = {
  listar(): Promise<Operacion[]>;
  guardar(op: Operacion): Promise<void>;
  eliminar(id: string): Promise<void>;
};
export function crearSincronizador(
  almacen: AlmacenCola,
  opciones: {
    enviar: (op: Operacion) => Promise<Response>;
    recibido?: (op: Operacion, datos: any) => Promise<void>;
    ahora?: () => number;
    cambio?: () => void;
    reasignada?: (op: Operacion) => Promise<void>;
  },
) {
  let trabajando = false;
  const ahora = opciones.ahora ?? Date.now;
  return {
    async procesar(): Promise<void> {
      if (trabajando) {
        await new Promise((r) => setTimeout(r, 50));
        return this.procesar();
      }
      trabajando = true;
      try {
        const operaciones = (await almacen.listar()).sort(
          (a, b) => a.creado - b.creado || a.opId.localeCompare(b.opId),
        );
        const descartadas = new Set<string>();
        for (const op of operaciones) {
          if (descartadas.has(op.orden)) continue;
          if (op.bloqueada || op.proximoIntento > ahora()) break;
          op.intentos++;
          await almacen.guardar(op);
          try {
            const r = await opciones.enviar(op);
            const datos = await r.json();
            if (r.status === 403 && datos.mensaje === 'OT reasignada') {
              for (const pendiente of operaciones.filter((p) => p.orden === op.orden))
                await almacen.eliminar(pendiente.opId);
              await opciones.reasignada?.(op);
              descartadas.add(op.orden);
              continue;
            }
            if (!r.ok)
              throw Object.assign(new Error(datos.mensaje ?? `HTTP ${r.status}`), {
                status: r.status,
              });
            await opciones.recibido?.(op, datos);
            await almacen.eliminar(op.opId);
          } catch (e) {
            const error = e as Error & { status?: number };
            op.ultimoError = error.message;
            op.bloqueada =
              !!error.status &&
              error.status >= 400 &&
              error.status < 500 &&
              ![408, 425, 429].includes(error.status);
            op.proximoIntento = ahora() + Math.min(60000, 1000 * 2 ** Math.min(op.intentos - 1, 6));
            await almacen.guardar(op);
            break;
          } finally {
            opciones.cambio?.();
          }
        }
      } finally {
        trabajando = false;
        opciones.cambio?.();
      }
    },
    async reintentar() {
      for (const op of await almacen.listar())
        await almacen.guardar({ ...op, bloqueada: false, proximoIntento: 0, ultimoError: '' });
      return this.procesar();
    },
  };
}
