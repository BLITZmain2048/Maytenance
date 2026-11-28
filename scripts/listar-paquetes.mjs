import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { format, resolveConfig } from "../app/node_modules/prettier/index.mjs";
const repo = fileURLToPath(new URL("../", import.meta.url));
export async function extraerPaquetes() {
  // Conserva la aprobación para las copias anteriores de la biblioteca.
  const paquetes = new Set(["lastpage"]),
    clases = new Set();
  async function recorrer(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name);
      if (e.isDirectory()) await recorrer(ruta);
      else if (/\.(tex|sty)$/.test(e.name)) {
        const fuente = (await readFile(ruta, "utf8")).replace(
          /(?<!\\)%[^\r\n]*/g,
          "",
        );
        for (const m of fuente.matchAll(
          /\\(usepackage|RequirePackage|documentclass)\s*(?:\[[^\]]*\]\s*)?\{([^}]+)\}/g,
        ))
          for (const nombre of m[2].split(",").map((x) => x.trim()))
            (m[1] === "documentclass" ? clases : paquetes).add(nombre);
      }
    }
  }
  await recorrer(join(repo, "app/assets/latex"));
  await recorrer(join(repo, "app/assets/ejemplos"));
  return { clases: [...clases].sort(), paquetes: [...paquetes].sort() };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const resultado = await extraerPaquetes();
  const filepath = join(repo, "app/assets/latex/paquetes-aprobados.json");
  await writeFile(
    filepath,
    await format(JSON.stringify(resultado), {
      ...(await resolveConfig(filepath)),
      filepath,
    }),
  );
  console.log(JSON.stringify(resultado));
}
