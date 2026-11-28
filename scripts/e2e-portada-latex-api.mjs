import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
const app = fileURLToPath(new URL("../app/", import.meta.url));
const repo = resolve(app, "..");
await mkdir(join(repo, "_temporales"), { recursive: true });
const data = await mkdtemp(join(repo, "_temporales/latex-api-"));
const port = await new Promise((done) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => {
    const p = s.address().port;
    s.close(() => done(p));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  DATA_DIR: data,
  PORT: String(port),
  HOST: "127.0.0.1",
  TEMP: data,
  TMP: data,
};
async function run(args) {
  const p = spawn(process.execPath, args, {
    cwd: app,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  p.stdout.on("data", (b) => (output += b));
  p.stderr.on("data", (b) => (output += b));
  assert.equal(await new Promise((r) => p.once("exit", r)), 0, output);
}
await run(["scripts/sembrar-demo.ts", "--con-ejemplo"]);
const cuentas = Object.fromEntries(
  (await readFile(join(data, "credenciales-demo.txt"), "utf8"))
    .trim()
    .split("\n")
    .map((l) => l.trim().split(": ")),
);
const server = spawn(process.execPath, ["src/server/index.ts"], {
  cwd: app,
  env,
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
server.stdout.on("data", (b) => (log += b));
server.stderr.on("data", (b) => (log += b));
async function request(
  cookie,
  path,
  body,
  method = "POST",
  mime = "application/json",
) {
  return fetch(base + "/api" + path, {
    method,
    headers: { Origin: base, Cookie: cookie, "Content-Type": mime },
    body:
      body === undefined
        ? undefined
        : mime === "application/json"
          ? JSON.stringify(body)
          : body,
  });
}
async function json(cookie, path, body, method = "POST") {
  const r = await request(cookie, path, body, method);
  const text = await r.text();
  assert.equal(r.status, 200, text);
  return JSON.parse(text);
}
async function login(nombreUsuario) {
  const r = await request("", "/auth/ingresar", {
    nombreUsuario,
    contrasena: cuentas[nombreUsuario],
  });
  assert.equal(r.status, 200);
  return r.headers.get("set-cookie").split(";")[0];
}
try {
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(base + "/api/auth/yo")).status === 401) break;
    } catch {}
    if (i === 199) throw Error(log || "Servidor no disponible");
    await new Promise((r) => setTimeout(r, 200));
  }
  const ing = await login("cingeniera"),
    tec = await login("ltecnico");
  await json(
    ing,
    "/ing/organizacion",
    { nombre: "Maytenance LaTeX", direccion: "Santiago" },
    "PUT",
  );
  const imagen = await readFile(
    join(app, "tests/fixtures/placa-caracteristicas.jpg"),
  );
  let r = await request(
    ing,
    "/ing/organizacion/logo",
    imagen,
    "PUT",
    "image/jpeg",
  );
  assert.equal(r.status, 200, await r.text());
  const campo = (id, tipo) => ({
    id,
    etiqueta: id,
    tipo,
    obligatorio: true,
    uso: "informe",
    ...(tipo === "foto" ? { fotos: { min: 1 } } : { unidad: "Ω" }),
  });
  const esquema = {
    formato: 2,
    generales: [],
    cierre: [],
    actividades: [
      ["inspeccion", "Inspección", "fija"],
      ["prueba", "Prueba funcional", "fija"],
      ["tableros", "Tableros", "repetible"],
    ].map(([id, titulo, tipo]) => ({
      id,
      titulo,
      tipo,
      permiteNoAplica: true,
      ...(tipo === "repetible"
        ? { repeticion: { min: 0, rotulo: "Tablero {n}" } }
        : {}),
      campos: [campo("medicion", "numero"), campo("fotos", "foto")],
    })),
  };
  const f = await json(ing, "/ing/formularios", {
    nombre: "Portada LaTeX API",
    esquema,
  });
  const p = await json(ing, "/ing/plantillas", {
    nombre: "Portada LaTeX API",
    modalidad: "latex",
  });
  const fuente = String.raw`\documentclass{article}
\usepackage{bitacora}
\usepackage[margin=15mm]{geometry}
\begin{document}
\logo{15mm}\section*{\orden{empresa_nombre}}
Cliente: \orden{cliente} — Planta: \orden{planta}\\
Equipos: \orden{equipos} — Informe v\orden{informe_version}
\par\small\tablarevisiones\par\normalsize\indiceactividades
\todasactividades{\clearpage\section*{\acnumero. \actitulo}
Estado: \acestado. Motivo: \acmotivo\par
Medición: \ac{medicion}. Unidad: \acunidad{medicion}\par
\siactividad{realizada}{Trabajo realizado}{Trabajo pendiente}\par
\acgrilla{fotos}}
\clearpage\section*{Anexo}\anexofotos
\end{document}`;
  await json(
    ing,
    "/ing/plantillas/" + p.id,
    { fuente_latex: fuente, config: { formularioId: f.id } },
    "PUT",
  );
  const v = await json(ing, "/ing/vinculaciones", {
    plantillaId: p.id,
    formularioId: f.id,
    vinculos: [],
  });
  r = await request(ing, "/ing/publicaciones", {
    nombre: "Portada LaTeX API",
    vinculacionId: v.id,
  });
  if (r.status !== 200) {
    const e = await r.json();
    assert.match(e.mensaje, /No hay motor LaTeX disponible/);
    console.log("Requiere motor LaTeX local: código 2");
    process.exitCode = 2;
  } else {
    const pub = await r.json();
    const tecnico = (await json(ing, "/ing/tecnicos", undefined, "GET"))
      .tecnicos[0];
    const o = await json(ing, "/ing/ordenes", {
      codigo: "OT-PORTADA-LATEX",
      titulo: "Informe LaTeX multiactividad",
      equipo: "TG",
      ubicacion: "Sala",
      cliente: "Cliente Industrial",
      planta: "Planta Santiago",
      equipos: "TG-01, TG-02, TG-03",
      responsable_revision: "Ingeniería",
      tecnico_id: tecnico.id,
      publicacion_id: pub.id,
      inicio_previsto: new Date().toISOString(),
      fin_previsto: new Date(Date.now() + 3600000).toISOString(),
      duracion_prevista_min: 60,
    });
    const ruta = "/tec/ordenes/" + o.id;
    await json(tec, ruta + "/eventos", {
      opId: randomUUID(),
      tipo: "inicio",
      ocurridoEn: new Date().toISOString(),
    });
    for (let n = 0; n < 3; n++)
      await json(tec, ruta + "/v2/instancias", {
        opId: randomUUID(),
        revisionBase: 0,
        tipo: "agregar",
        actividadId: "tableros",
        instanciaId: randomUUID(),
      });
    const d = await json(tec, ruta, undefined, "GET");
    let posicion = 0;
    for (const a of esquema.actividades)
      for (const i of d.ejecucion.respuestasV2.actividades[a.id]) {
        await json(
          tec,
          ruta + "/v2/respuestas",
          {
            opId: randomUUID(),
            revisionBase: 0,
            actividadId: a.id,
            instanciaId: i.instanciaId,
            estado: "realizada",
            campoId: "medicion",
            respuesta: { estado: "valor", valor: 20 + posicion },
          },
          "PUT",
        );
        const ids = Array.from({ length: posicion++ === 4 ? 6 : 4 }, () =>
          randomUUID(),
        );
        await json(
          tec,
          ruta + "/v2/respuestas",
          {
            opId: randomUUID(),
            revisionBase: 0,
            actividadId: a.id,
            instanciaId: i.instanciaId,
            campoId: "fotos",
            respuesta: { estado: "valor", valor: ids },
          },
          "PUT",
        );
        for (const [indice, id] of ids.entries()) {
          const q = new URLSearchParams({
            orden: o.id,
            actividad: a.id,
            instancia: i.instanciaId,
            campo: "fotos",
            indice: String(indice),
            sha256: createHash("sha256").update(imagen).digest("hex"),
          });
          const subida = await request(
            tec,
            "/tec/archivos/" + id + "?" + q,
            imagen,
            "PUT",
            "image/jpeg",
          );
          assert.equal(subida.status, 200, await subida.text());
        }
      }
    await json(tec, ruta + "/entregar", { opId: randomUUID() });
    const primero = await json(ing, "/ing/ordenes/" + o.id + "/informes", {});
    const bytes1 = Buffer.from(
      await (
        await request(ing, "/archivos/" + primero.archivo_id, undefined, "GET")
      ).arrayBuffer(),
    );
    await json(ing, "/ing/informes/" + primero.id + "/aprobar", {});
    const segundo = await json(ing, "/ing/ordenes/" + o.id + "/informes", {});
    const bytes = Buffer.from(
      await (
        await request(ing, "/archivos/" + segundo.archivo_id, undefined, "GET")
      ).arrayBuffer(),
    );
    assert.deepEqual(
      Buffer.from(
        await (
          await request(
            ing,
            "/archivos/" + primero.archivo_id,
            undefined,
            "GET",
          )
        ).arrayBuffer(),
      ),
      bytes1,
    );
    const evidencias = join(repo, "_temporales/evidencias/v02/latex-portada");
    await mkdir(evidencias, { recursive: true });
    await writeFile(
      join(evidencias, "informe_latex_multiactividad.pdf"),
      bytes,
    );
    const zip = Buffer.from(
      await (
        await request(
          ing,
          "/ing/ordenes/" + o.id + "/respaldo.zip",
          undefined,
          "GET",
        )
      ).arrayBuffer(),
    );
    await writeFile(join(evidencias, "respaldo.zip"), zip);
    const { regenerar } = await import("../app/tools/regenerar.ts");
    await writeFile(join(evidencias, "regenerado.pdf"), await regenerar(zip));
    const historial = await json(ing, "/ing/ordenes/" + o.id, undefined, "GET");
    assert.equal(historial.informes[0].version, 2);
    assert.ok(historial.informes[1].aprobado_en);
    console.log(
      "LaTeX API portada: organización, dos fijas, tres repeticiones, 6 fotos con anexo, aprobación congelada, v2, ZIP y regeneración: verde.",
    );
  }
} finally {
  server.kill("SIGTERM");
  await new Promise((r) =>
    server.exitCode !== null || server.signalCode
      ? r()
      : server.once("exit", r),
  );
}
