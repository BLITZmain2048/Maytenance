import { sha256Local } from './crypto-local.ts';
import { openDB } from 'idb';
import type { RespuestasV2, Respuestas } from '../shared/modelo.ts';
import type { Operacion } from './sincronizador.ts';
export type BorradorLocal = {
  respuestas: Respuestas;
  respuestasV2?: RespuestasV2;
  observaciones?: string;
  revision: number;
  pendiente: boolean;
  terminada?: boolean;
};
export type FotoLocal = {
  id: string;
  blob: Blob;
  orden: string;
  campo: string;
  indice: number;
  sha256: string;
  recibida: boolean;
  estado?: string;
  propietario?: string;
};
const db = openDB('bitacora-inc3', 2, {
  upgrade(db, anterior, _nuevo, tx) {
    if (anterior === 0) {
      db.createObjectStore('borradores');
      db.createObjectStore('fotos');
      db.createObjectStore('cola');
    } else {
      // Conserva las operaciones del incremento anterior al cambiar sus claves.
      void (async () => {
        let cursor = await tx.objectStore('cola').openCursor();
        const migradas: Operacion[] = [];
        while (cursor) {
          const valor = cursor.value;
          if (!valor.tipo) {
            const [usuario, orden, entrega] = String(cursor.key).split(':');
            const tipo = entrega ? 'entrega' : 'respuestas';
            const opId = typeof valor === 'string' ? valor : valor.opId;
            migradas.push({
              opId,
              usuario,
              orden,
              tipo,
              payload: {
                ruta: '/tec/ordenes/' + orden + '/' + (entrega ? 'entregar' : 'respuestas'),
                method: entrega ? 'POST' : 'PUT',
                body: entrega ? {} : valor,
              },
              intentos: 0,
              ultimoError: '',
              creado: Date.now() + migradas.length,
              proximoIntento: 0,
              bloqueada: false,
            });
            await cursor.delete();
          }
          cursor = await cursor.continue();
        }
        for (const op of migradas) await tx.objectStore('cola').put(op, op.opId);
      })();
    }
  },
});
async function ponerOperacion(
  store: {
    get(key: string): Promise<any>;
    getAll(): Promise<any[]>;
    put(valor: unknown, key: string): Promise<unknown>;
  },
  op: Operacion,
) {
  if (!(await store.get(op.opId))) {
    const anteriores = await store.getAll();
    op = {
      ...op,
      creado: Math.max(
        op.creado,
        ...anteriores.map((o) => Number(o.creado) || 0).map((n) => n + 1),
      ),
    };
  }
  await store.put(op, op.opId);
}
export const local = {
  async descartarOrden(usuario: string, orden: string) {
    const tx = (await db).transaction(['borradores', 'cola', 'fotos'], 'readwrite');
    await tx.objectStore('borradores').delete(usuario + ':' + orden);
    await tx.objectStore('borradores').delete('detalle:' + usuario + ':' + orden);
    for (const op of await tx.objectStore('cola').getAll())
      if (op.usuario === usuario && op.orden === orden)
        await tx.objectStore('cola').delete(op.opId);
    for (const foto of await tx.objectStore('fotos').getAll())
      if (foto.propietario === usuario && foto.orden === orden)
        await tx.objectStore('fotos').delete(usuario + ':' + foto.id);
    const lista = await tx.objectStore('borradores').get('ordenes:' + usuario);
    if (Array.isArray(lista))
      await tx.objectStore('borradores').put(
        lista.filter((o) => o.id !== orden),
        'ordenes:' + usuario,
      );
    await tx.done;
  },
  async foto(clave: string, borrador: BorradorLocal, foto: FotoLocal, operaciones: Operacion[]) {
    const tx = (await db).transaction(['borradores', 'cola', 'fotos'], 'readwrite');
    await tx.objectStore('borradores').put(borrador, clave);
    await tx.objectStore('fotos').put(foto, foto.propietario + ':' + foto.id);
    for (const op of operaciones) await ponerOperacion(tx.objectStore('cola'), op);
    await tx.done;
  },
  async recibir(op: Operacion, datos: { revision?: number }) {
    const tx = (await db).transaction(['borradores', 'cola', 'fotos'], 'readwrite');
    await tx.objectStore('cola').delete(op.opId);
    const clave = op.usuario + ':' + op.orden;
    const borrador = (await tx.objectStore('borradores').get(clave)) as BorradorLocal | undefined;
    const restantes = ((await tx.objectStore('cola').getAll()) as Operacion[]).filter(
      (o) => o.usuario === op.usuario && o.orden === op.orden,
    );
    if (borrador)
      await tx.objectStore('borradores').put(
        {
          ...borrador,
          revision: datos.revision ?? borrador.revision,
          pendiente: !!restantes.length,
        },
        clave,
      );
    if (op.tipo === 'foto') {
      const fotoClave = op.usuario + ':' + op.payload.fotoId;
      const foto = await tx.objectStore('fotos').get(fotoClave);
      if (foto)
        await tx
          .objectStore('fotos')
          .put({ ...foto, recibida: true, estado: 'recibido' }, fotoClave);
    }
    await tx.done;
  },
  async listar<T>(tabla: string): Promise<T[]> {
    return (await db).getAll(tabla);
  },
  async editar(clave: string, borrador: BorradorLocal, op: Operacion) {
    const tx = (await db).transaction(['borradores', 'cola'], 'readwrite');
    await tx.objectStore('borradores').put(borrador, clave);
    await ponerOperacion(tx.objectStore('cola'), op);
    await tx.done;
  },
  async leer<T>(tabla: string, clave: string): Promise<T | undefined> {
    return (await db).get(tabla, clave);
  },
  async guardar(tabla: string, clave: string, valor: unknown) {
    if (tabla === 'cola') {
      const tx = (await db).transaction('cola', 'readwrite');
      await ponerOperacion(tx.store, valor as Operacion);
      await tx.done;
      return;
    }
    await (await db).put(tabla, valor, clave);
  },
  async eliminar(tabla: string, clave: string) {
    await (await db).delete(tabla, clave);
  },
};
export async function reducirFoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * escala));
  canvas.height = Math.max(1, Math.round(bitmap.height * escala));
  const contexto = canvas.getContext('2d')!;
  contexto.fillStyle = 'white';
  contexto.fillRect(0, 0, canvas.width, canvas.height);
  contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo reducir la fotografía'))),
      'image/jpeg',
      0.85,
    ),
  );
  return blob;
}
export async function sha256(blob: Blob) {
  const bytes = await blob.arrayBuffer();
  if (!crypto.subtle) return sha256Local(new Uint8Array(bytes));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
