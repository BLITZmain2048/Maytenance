import { it, expect, vi } from 'vitest';
import { crearSincronizador, type Operacion } from '../src/web/sincronizador.ts';
function escenario() {
  let ahora = 0;
  const op = (n: number): Operacion => ({
    opId: `00000000-0000-4000-8000-00000000000${n}`,
    usuario: 'u',
    orden: 'ot',
    tipo: 'respuestas',
    payload: { ruta: '/respuestas', method: 'PUT', body: { valor: n } },
    intentos: 0,
    ultimoError: '',
    creado: n,
    proximoIntento: 0,
    bloqueada: false,
  });
  const db = new Map(
    [1, 2].map((n) => {
      const o = op(n);
      return [o.opId, o];
    }),
  );
  const almacen = {
    listar: async () => structuredClone([...db.values()]),
    guardar: async (o: Operacion) => {
      db.set(o.opId, structuredClone(o));
    },
    eliminar: async (id: string) => {
      db.delete(id);
    },
  };
  const fetch = vi.fn<(op: Operacion) => Promise<Response>>();
  const gestor = crearSincronizador(almacen, { enviar: fetch, ahora: () => ahora });
  return {
    db,
    fetch,
    gestor,
    avanzar: (n: number) => {
      ahora += n;
    },
    almacen,
  };
}
it('descarta la cola de una OT reasignada y avisa una sola vez', async () => {
  const { almacen, db } = escenario();
  const reasignada = vi.fn(async () => {});
  const enviar = vi.fn(
    async () => new Response(JSON.stringify({ mensaje: 'OT reasignada' }), { status: 403 }),
  );
  await crearSincronizador(almacen, { enviar, reasignada }).procesar();
  expect(db.size).toBe(0);
  expect(enviar).toHaveBeenCalledTimes(1);
  expect(reasignada).toHaveBeenCalledTimes(1);
});
it('corte conserva opId y orden; reintento espera exponencial y procesa FIFO', async () => {
  const { db, fetch, gestor, avanzar } = escenario();
  fetch.mockRejectedValueOnce(Error('Sin red')).mockImplementation(async () => new Response('{}'));
  await gestor.procesar();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect([...db.values()][0]).toMatchObject({
    intentos: 1,
    ultimoError: 'Sin red',
    proximoIntento: 1000,
  });
  await gestor.procesar();
  expect(fetch).toHaveBeenCalledTimes(1);
  avanzar(1000);
  await gestor.procesar();
  expect(fetch.mock.calls.map((c) => c[0].opId.at(-1))).toEqual(['1', '1', '2']);
  expect(db.size).toBe(0);
});
it('4xx no transitorio bloquea y solo reintenta por acción explícita', async () => {
  const { db, fetch, gestor, avanzar } = escenario();
  fetch
    .mockResolvedValueOnce(new Response('{"mensaje":"Sesión vencida"}', { status: 401 }))
    .mockImplementation(async () => new Response('{}'));
  await gestor.procesar();
  avanzar(100000);
  await gestor.procesar();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect([...db.values()][0].bloqueada).toBe(true);
  await gestor.reintentar();
  expect(db.size).toBe(0);
});
it('429 es transitorio y la espera no supera 60 segundos', async () => {
  const { db, fetch, gestor, avanzar } = escenario();
  fetch.mockImplementation(async () => new Response('{}', { status: 429 }));
  for (let i = 0; i < 10; i++) {
    await gestor.procesar();
    expect([...db.values()][0].bloqueada).toBe(false);
    avanzar(60000);
  }
  const ultimo = [...db.values()][0];
  expect(ultimo.proximoIntento).toBe(9 * 60000 + 60000);
});
it('respuesta perdida repite el mismo opId al reabrir sin duplicar efecto', async () => {
  const { db, fetch, gestor, avanzar, almacen } = escenario();
  const aplicadas = new Set<string>();
  fetch.mockImplementationOnce(async (o) => {
    aplicadas.add(o.opId);
    throw Error('Respuesta perdida');
  });
  await gestor.procesar();
  avanzar(1000);
  const nuevo = crearSincronizador(almacen, {
    enviar: async (o) => {
      aplicadas.add(o.opId);
      return new Response('{}');
    },
    ahora: () => 1000,
  });
  await nuevo.procesar();
  expect(aplicadas.size).toBe(2);
  expect(db.size).toBe(0);
});
