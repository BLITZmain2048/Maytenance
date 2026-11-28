import { PGlite } from '@electric-sql/pglite';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from './config.ts';
import type { UsuarioPrivado } from '../shared/tipos.ts';
export interface Repositorio {
  consultar<T>(sql: string, parametros?: unknown[]): Promise<T[]>;
  migrar(): Promise<void>;
  usuario(nombre: string): Promise<UsuarioPrivado | undefined>;
  cerrar(): Promise<void>;
  transaccion<T>(accion: (repo: Repositorio) => Promise<T>): Promise<T>;
}
export class RepositorioPGlite implements Repositorio {
  db: PGlite;
  constructor(directorio: string) {
    this.db = new PGlite(join(directorio, 'db'));
  }
  static async abrir(directorio: string) {
    await mkdir(directorio, { recursive: true });
    const repo = new RepositorioPGlite(directorio);
    await repo.migrar();
    return repo;
  }
  async consultar<T>(sql: string, parametros: unknown[] = []) {
    return (await this.db.query<T>(sql, parametros)).rows;
  }
  async migrar() {
    await this.db.exec(
      'CREATE TABLE IF NOT EXISTS migraciones_aplicadas(nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())',
    );
    for (const nombre of (await readdir(join(APP_DIR, 'migrations')))
      .filter((x) => x.endsWith('.sql'))
      .sort()) {
      if (
        (await this.consultar('SELECT nombre FROM migraciones_aplicadas WHERE nombre=$1', [nombre]))
          .length
      )
        continue;
      const sql = await readFile(join(APP_DIR, 'migrations', nombre), 'utf8');
      await this.db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.query('INSERT INTO migraciones_aplicadas(nombre) VALUES ($1)', [nombre]);
      });
    }
  }
  async usuario(nombre: string) {
    return (
      await this.consultar<UsuarioPrivado>('SELECT * FROM usuarios WHERE nombre_usuario=$1', [
        nombre,
      ])
    )[0];
  }
  async transaccion<T>(accion: (repo: Repositorio) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) =>
      accion({
        consultar: async <R>(sql: string, parametros: unknown[] = []) =>
          (await tx.query<R>(sql, parametros)).rows,
        usuario: async (nombre) =>
          (
            await tx.query<UsuarioPrivado>('SELECT * FROM usuarios WHERE nombre_usuario=$1', [
              nombre,
            ])
          ).rows[0],
        migrar: async () => {},
        cerrar: async () => {},
        transaccion: async (accion) => accion(this),
      }),
    );
  }
  async cerrar() {
    await this.db.close();
  }
}
