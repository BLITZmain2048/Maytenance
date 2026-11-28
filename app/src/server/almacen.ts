import { mkdir, writeFile, readFile, unlink, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
export interface AlmacenArchivos {
  guardar(org: string, id: string, datos: Uint8Array): Promise<void>;
  leer(org: string, id: string): Promise<Buffer>;
  eliminar(org: string, id: string): Promise<void>;
  existe(org: string, id: string): Promise<boolean>;
}
export class AlmacenLocal implements AlmacenArchivos {
  raiz: string;
  constructor(dataDir: string) {
    this.raiz = join(dataDir, 'archivos');
  }
  ruta(org: string, id: string) {
    if (!/^[a-zA-Z0-9-]+$/.test(org) || !/^[a-zA-Z0-9-]+$/.test(id))
      throw new Error('Clave de archivo inválida');
    return join(this.raiz, org, id);
  }
  async guardar(org: string, id: string, datos: Uint8Array) {
    const ruta = this.ruta(org, id);
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, datos, { flag: 'wx' });
  }
  leer(org: string, id: string) {
    return readFile(this.ruta(org, id));
  }
  async eliminar(org: string, id: string) {
    await unlink(this.ruta(org, id));
  }
  async existe(org: string, id: string) {
    try {
      await access(this.ruta(org, id));
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw e;
    }
  }
}
