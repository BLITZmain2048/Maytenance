import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium } from "../app/node_modules/playwright-core/index.mjs";
import { cargarEjemplo } from "../app/scripts/cargar-ejemplo.ts";
import { renderPdf } from "../app/src/shared/render-pdf.ts";
import {
  compilarLatex,
  detectarMotor,
} from "../app/src/server/servicios/latex/index.ts";
const repo = fileURLToPath(new URL("../", import.meta.url));
const salida = join(repo, "_temporales/evidencias/v02_3b/ejemplos");
await mkdir(salida, { recursive: true });
await mkdir(join(repo, "_temporales"), { recursive: true });
const temporal = await mkdtemp(join(repo, "_temporales/render-ejemplos-"));
process.env.TEMP = temporal;
process.env.TMP = temporal;
const motor = await detectarMotor();
if (!motor)
  console.log("Sin motor LaTeX: se generan PDF sobre base y sus PNG.");
const browser = await chromium
  .launch({
    executablePath:
      process.env.EDGE_PATH ||
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    headless: true,
    args: ["--no-first-run", "--disable-background-networking"],
  })
  .catch((e) => {
    console.log("Sin navegador: solo PDF.", e.message);
    return null;
  });
try {
  const page = await browser?.newPage();
  if (page) {
    await page.route("**/*", async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").at(-1);
      if (name === "index.html")
        return route.fulfill({
          contentType: "text/html",
          body: '<html><body style="margin:0;background:white"><canvas></canvas></body></html>',
        });
      if (["pdf.mjs", "pdf.worker.mjs"].includes(name))
        return route.fulfill({
          contentType: "text/javascript",
          body: await readFile(
            join(repo, "app/node_modules/pdfjs-dist/build", name),
          ),
        });
      return route.abort();
    });
    await page.goto("http://127.0.0.1/index.html");
  }
  for (const id of [
    "generica",
    "tableros",
    "transformadores",
    "motores",
    "baterias",
    "paneles_solares",
  ]) {
    if (
      process.env.RENDER_IDS &&
      !process.env.RENDER_IDS.split(",").includes(id)
    )
      continue;
    const { entrada, fuente, recursos } = await cargarEjemplo(id);
    const r = await renderPdf(entrada);
    if (r.advertencias.length) throw new Error(JSON.stringify(r.advertencias));
    const pdfs = [["pdf", r.pdf]];
    if (motor) {
      const l = await compilarLatex({ ...entrada, fuente, recursos });
      await writeFile(join(salida, id + "-latex.log"), l.log);
      if (!l.pdf) throw new Error(l.log);
      pdfs.push(["latex", l.pdf]);
    }
    for (const [modo, bytes] of pdfs) {
      await writeFile(join(salida, id + "-" + modo + ".pdf"), bytes);
      if (!page) continue;
      const n = await page.evaluate(async (b) => {
        const { getDocument, GlobalWorkerOptions } = await import("/pdf.mjs");
        GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
        window.pdf = await getDocument({ data: new Uint8Array(b) }).promise;
        return window.pdf.numPages;
      }, Array.from(bytes));
      for (let p = 1; p <= n; p++) {
        await page.evaluate(async (n) => {
          const p = await window.pdf.getPage(n),
            canvas = document.querySelector("canvas"),
            viewport = p.getViewport({ scale: 1.3 });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await p.render({ canvas, viewport }).promise;
        }, p);
        await page.locator("canvas").screenshot({
          path: join(salida, id + "-" + modo + "-" + p + ".png"),
        });
      }
      console.log(id, modo, n, "páginas");
    }
  }
} finally {
  await browser?.close();
}
