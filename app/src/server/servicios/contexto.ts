import type { Repositorio } from '../repositorio.ts';
import type { AlmacenArchivos } from '../almacen.ts';
import { createHash } from 'node:crypto';
export type Contexto = { repo: Repositorio; almacen: AlmacenArchivos; ahora: () => number };
export class ErrorHttp extends Error {
  statusCode: number;
  detalles?: unknown;
  constructor(statusCode: number, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.statusCode = statusCode;
    this.detalles = detalles;
  }
}
export function exigir(condicion: unknown, mensaje: string, status = 400): asserts condicion {
  if (!condicion) throw new ErrorHttp(status, mensaje);
}
export function uuid(id: string) {
  exigir(
    typeof id === 'string' &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id),
    'Identificador inválido',
  );
  return id;
}
export function texto(valor: unknown, nombre: string, max = 200) {
  exigir(
    typeof valor === 'string' && valor.trim().length > 0 && valor.length <= max,
    nombre + ': valor requerido (máximo ' + max + ')',
  );
  return valor.trim();
}
export const huella = (datos: Uint8Array | string) =>
  createHash('sha256').update(datos).digest('hex');
export type ConId = { Params: { id: string } };
