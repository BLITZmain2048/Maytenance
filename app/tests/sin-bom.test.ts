import { it, expect } from 'vitest';
import { archivosConBom } from '../scripts/sin-bom.mjs';

it('todos los archivos fuente usan UTF-8 sin BOM', async () => {
  expect(await archivosConBom()).toEqual([]);
});

import ts from 'typescript';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
it('los literales no contienen acentos sustituidos por interrogaciones', async () => {
  const errores: string[] = [];
  async function revisar(dir: string) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name);
      if (e.isDirectory()) await revisar(ruta);
      else if (/\.[cm]?[jt]sx?$/.test(e.name)) {
        const fuente = ts.createSourceFile(
          ruta,
          await readFile(ruta, 'utf8'),
          ts.ScriptTarget.Latest,
          true,
        );
        function visitar(n: ts.Node) {
          if (
            ts.isStringLiteralLike(n) ||
            ts.isTemplateHead(n) ||
            ts.isTemplateMiddle(n) ||
            ts.isTemplateTail(n) ||
            ts.isJsxText(n)
          ) {
            const texto = n.text.replace(/https?:\/\/[^\s"'<>]+/g, '').replace(/\?url\b/g, '');
            if (/[a-záéíóúñ]\?[a-záéíóúñ]/i.test(texto))
              errores.push(ruta + ':' + fuente.getLineAndCharacterOfPosition(n.pos).line);
          }
          ts.forEachChild(n, visitar);
        }
        visitar(fuente);
      }
    }
  }
  const app = fileURLToPath(new URL('../', import.meta.url));
  for (const dir of ['src', 'tests', 'scripts', 'tools']) await revisar(join(app, dir));
  expect(errores).toEqual([]);
});
