import { sembrarTableros } from './ejemplo-tableros.ts';
import { sembrarLatex } from './ejemplo-latex.ts';
import { sembrarEjemplo } from './ejemplo-demo.ts';
import { AlmacenLocal } from '../src/server/almacen.ts';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { RepositorioPGlite } from '../src/server/repositorio.ts';
import { dataDir } from '../src/server/config.ts';
import { hashContrasena } from '../src/server/contrasenas.ts';
if (process.env.NODE_ENV === 'production')
  throw new Error('La siembra demo está bloqueada en producción');
const directorio = dataDir();
await mkdir(directorio, { recursive: true });
const repo = await RepositorioPGlite.abrir(directorio);
try {
  const ruta = join(directorio, 'credenciales-demo.txt');
  let anteriores = '';
  try {
    anteriores = await readFile(ruta, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  const lineas: string[] = [];
  const org = '00000000-0000-4000-8000-000000000001';
  for (const [nombre, nombreCompleto, rol] of [
    ['cingeniera', 'Camila Rojas', 'ingeniero'],
    ['ltecnico', 'Luis Paredes', 'tecnico'],
  ]) {
    const existe = await repo.usuario(nombre!);
    if (existe && !existe.es_demo)
      throw new Error(`La cuenta ${nombre} no es demo; no se modifica`);
    if (existe && !process.argv.includes('--regenerar')) {
      lineas.push(
        anteriores.split('\n').find((x) => x.startsWith(nombre + ': ')) ??
          `${nombre}: (ya existe; usa --regenerar si perdiste su contraseña)`,
      );
      continue;
    }
    const clave = randomBytes(18).toString('base64url');
    const hash = await hashContrasena(clave);
    if (existe) {
      await repo.consultar('UPDATE usuarios SET hash_contrasena=$1 WHERE id=$2 AND org_id=$3', [
        hash,
        existe.id,
        existe.org_id,
      ]);
      await repo.consultar('DELETE FROM sesiones WHERE usuario_id=$1 AND org_id=$2', [
        existe.id,
        existe.org_id,
      ]);
    } else
      await repo.consultar(
        'INSERT INTO usuarios(id,org_id,nombre_usuario,nombre,rol,hash_contrasena,es_demo) VALUES($1,$2,$3,$4,$5,$6,true)',
        [randomUUID(), org, nombre, nombreCompleto, rol, hash],
      );
    await repo.consultar('DELETE FROM intentos_acceso WHERE clave=$1', [nombre]);
    lineas.push(`${nombre}: ${clave}`);
  }
  const texto = lineas.join('\n') + '\n';
  await writeFile(ruta, texto, { mode: 0o600 });
  if (process.argv.includes('--con-ejemplo')) {
    const ctx = { repo, almacen: new AlmacenLocal(directorio), ahora: Date.now };
    await sembrarEjemplo(ctx);
    if (!process.argv.includes('--sin-latex')) await sembrarLatex(ctx);
    await sembrarTableros(ctx);
  }
  console.log(texto);
} finally {
  await repo.cerrar();
}
