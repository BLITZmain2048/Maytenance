import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repo = fileURLToPath(new URL('../../', import.meta.url));
const excluidos = new Set([
  'node_modules',
  'datos',
  '.tmp',
  'dist',
  '.git',
  '.herramientas',
  '_temporales',
]);

// UTF-8 valido y sin NUL distingue texto de los recursos binarios.
export async function archivosConBom(raiz = repo) {
  const encontrados = [];
  async function recorrer(dir) {
    for (const entrada of await readdir(dir, { withFileTypes: true })) {
      const ruta = join(dir, entrada.name);
      if (entrada.isDirectory()) {
        if (!excluidos.has(entrada.name)) await recorrer(ruta);
      } else if (entrada.isFile()) {
        const bytes = await readFile(ruta);
        if (bytes[0] !== 0xef || bytes[1] !== 0xbb || bytes[2] !== 0xbf) continue;
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          if (!bytes.includes(0)) encontrados.push(ruta);
        } catch {
          /* Recurso binario, no texto UTF-8. */
        }
      }
    }
  }
  const app = join(raiz, 'app');
  for (const dir of ['src', 'tests', 'scripts', 'tools', 'assets/latex', 'migrations'])
    await recorrer(join(app, dir));
  for (const dir of [raiz, app, join(app, 'assets/ejemplos')]) {
    for (const entrada of await readdir(dir, { withFileTypes: true })) {
      if (!entrada.isFile()) continue;
      if (dir.endsWith('ejemplos') && !entrada.name.endsWith('.tex')) continue;
      const ruta = join(dir, entrada.name);
      const bytes = await readFile(ruta);
      if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) encontrados.push(ruta);
    }
  }
  return encontrados;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const archivos = await archivosConBom();
  for (const ruta of archivos) {
    await writeFile(ruta, (await readFile(ruta)).subarray(3));
    console.log('BOM eliminado: ' + relative(repo, ruta));
  }
  console.log(`Archivos corregidos: ${archivos.length}`);
}
