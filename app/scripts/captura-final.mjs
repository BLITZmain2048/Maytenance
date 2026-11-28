import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../../_temporales/capturas/final/', import.meta.url));
export async function capturaFinal(p, nombre) {
  if (!process.env.REVISION_FINAL) return;
  await mkdir(dir, { recursive: true });
  const anterior = p.viewportSize();
  for (const [tamano, width, height] of [
    ['escritorio', 1440, 900],
    ['tablet', 834, 1112],
    ['movil', 390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(250);
    await p.screenshot({ path: dir + nombre + '_' + tamano + '.png', fullPage: true });
    const medidas = await p.evaluate(() => ({
      ancho: innerWidth,
      contenido: document.documentElement.scrollWidth,
      controles: [
        ...document.querySelectorAll('.tecnico button,.tecnico input,.tecnico select,.tecnico a'),
      ]
        .filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44)
        .map((e) => e.textContent || e.getAttribute('aria-label') || e.id),
    }));
    await writeFile(dir + nombre + '_' + tamano + '.json', JSON.stringify(medidas, null, 2));
  }
  await p.setViewportSize(anterior);
}
