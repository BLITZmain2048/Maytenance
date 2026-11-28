import { it, expect } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { sha256Local, uuidLocal } from '../src/web/crypto-local.ts';
it('SHA-256 sin contexto seguro coincide con Node en límites de bloques y foto real', async () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 100000]) {
    const bytes = randomBytes(n);
    expect(sha256Local(bytes)).toBe(createHash('sha256').update(bytes).digest('hex'));
  }
});
it('UUID v4 tiene bits de versión y variante correctos', () => {
  const valores = new Set(Array.from({ length: 100 }, uuidLocal));
  expect(valores.size).toBe(100);
  for (const valor of valores)
    expect(valor).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
});
