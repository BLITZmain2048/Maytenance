import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
const derivar = (texto: string, sal: Buffer) =>
  new Promise<Buffer>((res, rej) =>
    scrypt(texto, sal, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e ? rej(e) : res(k),
    ),
  );
export async function hashContrasena(texto: string) {
  const sal = randomBytes(16);
  return `scrypt$32768$8$1$${sal.toString('hex')}$${(await derivar(texto, sal)).toString('hex')}`;
}
export async function verificarContrasena(texto: string, hash: string) {
  const [alg, n, r, p, sal, clave] = hash.split('$');
  if (alg !== 'scrypt' || n !== '32768' || r !== '8' || p !== '1' || !sal || !clave) return false;
  const esperado = Buffer.from(clave, 'hex');
  const real = await derivar(texto, Buffer.from(sal, 'hex'));
  return esperado.length === real.length && timingSafeEqual(esperado, real);
}
