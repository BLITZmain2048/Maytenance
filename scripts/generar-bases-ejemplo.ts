import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { PDFDocument, rgb } from "../app/node_modules/pdf-lib/cjs/index.js";
import fontkit from "../app/node_modules/@pdf-lib/fontkit/dist/fontkit.es.js";
import { analizarLatex } from "../app/src/shared/latex-refs.ts";
import { esquemaV2Vinculable } from "../app/src/shared/multiactividad.ts";
import type {
  EsquemaV2,
  ConfigPdf,
  Zona,
  Campo,
} from "../app/src/shared/modelo.ts";
const assets = fileURLToPath(new URL("../app/assets/", import.meta.url));
const root = join(assets, "ejemplos");
const catalogo = JSON.parse(
  await readFile(join(root, "catalogo.json"), "utf8"),
);
const estilo = String.raw`\usepackage[a4paper,margin=18mm,headheight=16pt]{geometry}
\usepackage{array,booktabs,fancyhdr,tabularx,needspace}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{\orden{empresa_nombre}}\fancyhead[R]{\orden{ot_codigo}}
% El anexo termina en la última página del informe.
\AtEndDocument{\label{LastPage}}
\fancyfoot[L]{\small Generado con Maytenance}
\fancyfoot[R]{\thepage\ de \pageref{LastPage}}
\setlength{\parindent}{0pt}\setlength{\parskip}{5pt}
\renewcommand{\arraystretch}{1.2}
`;
await mkdir(join(root, "_comun"), { recursive: true });
await writeFile(join(root, "_comun/estilo-informe.tex"), estilo);
for (const item of catalogo) {
  const dir = join(root, item.id);
  const e: EsquemaV2 = JSON.parse(
    await readFile(join(dir, "formulario.json"), "utf8"),
  );
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(
    await readFile(join(assets, "fonts/DejaVuSans.ttf")),
    { subset: true },
  );
  const bold = await doc.embedFont(
    await readFile(join(assets, "fonts/DejaVuSans-Bold.ttf")),
    { subset: true },
  );
  const config: ConfigPdf = {
    formato: 2,
    paginas: [],
    secciones: [],
    zonas: [],
  };
  let pg: ReturnType<typeof doc.addPage>;
  let numero = 0;
  const text = (s: string, x: number, y: number, size = 10) =>
    pg.drawText(s, {
      x,
      y: 842 - y - size,
      font: regular,
      size,
      color: rgb(0.15, 0.17, 0.16),
    });
  function page(
    titulo: string,
    tipo: "portada" | "fija" | "actividad",
    actividadId?: string,
  ) {
    pg = doc.addPage([595, 842]);
    numero++;
    config.paginas.push({
      numero,
      ancho: 595,
      alto: 842,
      rotacion: 0,
      cropX: 0,
      cropY: 0,
    });
    config.secciones!.push({ pagina: numero, tipo, actividadId });
    if (tipo !== "portada")
      pg.drawText(titulo, { x: 36, y: 794, font: bold, size: 17 });
    text("Generado con Maytenance", 36, 815, 8);
  }
  function zone(
    campoId: string,
    x: number,
    y: number,
    ancho: number,
    alto: number,
    tipo: Zona["tipo"] = "texto",
    prefijo = "",
  ) {
    config.zonas.push({
      id: "zona_" + config.zonas.length,
      pagina: numero,
      x,
      y,
      ancho,
      alto,
      tipo,
      campoId,
      desborde: "anexo",
      texto: { tamano: 10, tamanoMin: 8, alineacion: "izquierda", prefijo },
      imagen: { ajuste: "encajar" },
    });
    if (tipo === "texto" || tipo === "grilla_fotos")
      pg.drawRectangle({
        x: x - 3,
        y: 842 - y - alto - 3,
        width: ancho + 6,
        height: alto + 6,
        borderColor: rgb(0.78, 0.8, 0.78),
        borderWidth: 0.4,
      });
  }
  page("Informe de mantenimiento", "portada");
  zone("", 40, 65, 160, 70, "logo");
  zone("sistema:empresa_nombre", 235, 80, 315, 50);
  pg.drawText("Informe de mantenimiento", {
    x: 100,
    y: 675,
    font: bold,
    size: 24,
  });
  const portada = [
    ["empresa_nombre", "Empresa"],
    ["cliente", "Cliente"],
    ["planta", "Planta"],
    ["equipos", "Equipos"],
    ["ot_codigo", "OT"],
    ["fecha_entrega", "Fecha de entrega"],
    ["fecha_generacion", "Fecha del informe"],
    ["tecnico_nombre", "Técnico"],
    ["responsable_revision", "Responsable"],
  ];
  portada.forEach(([k, l], j) =>
    zone("sistema:" + k, 40, 210 + j * 31, 510, 26, "texto", l + ": "),
  );
  zone("sistema:informe_version", 40, 505, 510, 26, "texto", "Versión ");
  text("Control de revisiones y firmas", 40, 555, 12);
  zone("", 40, 585, 510, 180, "tabla_revisiones");
  page("Índice de actividades", "fija");
  zone("", 40, 90, 510, 460, "indice_actividades");
  let y = 575;
  for (const c of e.generales) {
    text(c.etiqueta, 40, y, 9);
    zone("generales." + c.id, 230, y, 320, 28);
    y += 44;
  }
  for (const a of e.actividades) {
    page(a.titulo, "actividad", a.id);
    if (a.tipo === "repetible") zone("", 40, 77, 510, 30, "titulo_actividad");
    zone("", 40, 115, 510, 48, "estado_actividad");
    let y = 180;
    for (const c of a.campos.filter(
      (c) => !["instruccion", "foto", "texto_largo"].includes(c.tipo),
    )) {
      text(c.etiqueta + (c.unidad ? " (" + c.unidad + ")" : ""), 40, y, 9);
      zone(a.id + "." + c.id, 240, y, 210, 25);
      if (c.min !== undefined || c.max !== undefined)
        zone(a.id + "." + c.id, 465, y, 85, 25, "evaluacion");
      if (c.min !== undefined || c.max !== undefined) {
        zone(a.id + "." + c.id, 240, y + 27, 210, 18);
        config.zonas.at(-1)!.texto = {
          tamano: 8,
          alineacion: "izquierda",
          prefijo: "Criterio de ejemplo: ",
          origen: "criterio",
        };
      }
      y += 44;
    }
    text("Observaciones", 40, y, 9);
    zone(a.id + ".observaciones", 40, y + 18, 510, 48);
    text("Fotografías · hasta cuatro en grilla; resto en anexo", 40, y + 82, 9);
    zone(
      a.id + ".fotos",
      40,
      y + 102,
      510,
      Math.min(250, 770 - y - 102),
      "grilla_fotos",
    );
  }
  page("Cierre del mantenimiento", "fija");
  y = 100;
  for (const c of e.cierre) {
    text(c.etiqueta, 40, y, 11);
    zone("cierre." + c.id, 40, y + 25, 510, 130);
    y += 195;
  }
  // Añade los encabezados al final para conservar los identificadores de las zonas existentes.
  for (const pagina of config.paginas)
    config.zonas.push({
      id: "empresa_" + pagina.numero,
      pagina: pagina.numero,
      x: 36,
      y: 12,
      ancho: 520,
      alto: 18,
      campoId: "sistema:empresa_nombre",
      tipo: "texto",
      desborde: "anexo",
      texto: { tamano: 10, tamanoMin: 8, alineacion: "izquierda" },
    });
  let tex =
    String.raw`\documentclass[10pt]{article}
\usepackage{bitacora}
\input{estilo-informe.tex}
\begin{document}\begin{titlepage}\thispagestyle{fancy}
\begin{minipage}{.35\linewidth}\logo{28mm}\end{minipage}\hfill
\begin{minipage}{.6\linewidth}\raggedleft\Large\orden{empresa_nombre}\end{minipage}
\vspace{14mm}\begin{center}\Huge\bfseries Informe de mantenimiento\\[5mm]\Large ` +
    item.nombre +
    String.raw`\end{center}\vspace{10mm}
\begin{tabularx}{\linewidth}{|p{.27\linewidth}|X|}\hline` +
    "\n";
  for (const [k, l] of portada.filter(([k]) => k !== "empresa_nombre"))
    tex += l + String.raw` & \orden{` + k + String.raw`} \\ \hline` + "\n";
  tex += String.raw`\end{tabularx}\par\bigskip\estadoinforme\vfill`;
  tex +=
    String.raw`\subsection*{Control de revisiones}\tablarevisiones\end{titlepage}\setcounter{page}{2}
\section*{Índice de actividades}\indiceactividades\clearpage
\section*{Datos generales}` + "\n";
  for (const c of e.generales)
    tex += c.etiqueta + String.raw`: \campo{generales.` + c.id + "}\\par\n";
  for (const a of e.actividades) {
    if (a.tipo === "repetible")
      tex +=
        String.raw`\subsection*{Resumen: ` +
        a.titulo +
        String.raw`}\filasactividad{` +
        a.id +
        String.raw`}{\acnumero & \actitulo & \acestado \\}
\begin{tabularx}{\linewidth}{lXl}N.º & Instancia & Estado \\ \filasactividadresultado\end{tabularx}` +
        "\n";
    tex +=
      String.raw`\paracadaactividad{` +
      a.id +
      String.raw`}{\needspace{65mm}\section*{\actitulo}Estado: \acestado\par\siactividad{no_realizada}{Motivo: \acmotivo\par}{}
\begin{tabularx}{\linewidth}{>{\raggedright\arraybackslash}p{.24\linewidth}Xll>{\raggedright\arraybackslash}p{.15\linewidth}}\toprule Variable & Valor & Unidad & Criterio de ejemplo & Evaluación \\\midrule` +
      "\n";
    for (const c of a.campos.filter(
      (c) => !["instruccion", "foto", "texto_largo"].includes(c.tipo),
    ))
      tex +=
        c.etiqueta +
        " & " +
        (c.tipo === "numero"
          ? String.raw`\acsinunidad{` +
            c.id +
            "} & " +
            (c.id === "medicion" && a.id === "tarea"
              ? String.raw`\ac{unidad_medicion}`
              : String.raw`\acunidad{` + c.id + "}") +
            " & " +
            String.raw`\accriterio{` +
            c.id +
            "}" +
            String.raw` & \acevaluacion{` +
            c.id +
            "}"
          : String.raw`\ac{` + c.id + "} & — & — & —") +
        String.raw` \\` +
        "\n";
    tex +=
      String.raw`\bottomrule\end{tabularx}\par Observaciones: \ac{observaciones}\par\acgrilla{fotos}}` +
      "\n";
  }
  tex += String.raw`\needspace{40mm}\section*{Cierre}` + "\n";
  for (const c of e.cierre)
    tex += c.etiqueta + String.raw`: \campo{cierre.` + c.id + "}\\par\n";
  tex +=
    String.raw`\needspace{70mm}\section*{Anexo fotográfico}\anexofotos\end{document}` +
    "\n";
  await writeFile(join(dir, "plantilla.tex"), tex);
  await copyFile(
    join(root, "_comun/estilo-informe.tex"),
    join(dir, "estilo-informe.tex"),
  );
  await writeFile(join(dir, "base.pdf"), await doc.save());
  await writeFile(
    join(dir, "config.json"),
    JSON.stringify(config, null, 2) + "\n",
  );
  const latex = analizarLatex(tex, esquemaV2Vinculable(e), e);
  if (latex.mensajes.length) throw new Error(JSON.stringify(latex.mensajes));
  const pdf = config.zonas
    .filter((z) => z.campoId)
    .map((z) => ({
      campoId: z.campoId,
      destino: { tipo: "zona", zonaId: z.id },
    }));
  await writeFile(
    join(dir, "vinculaciones.json"),
    JSON.stringify({ pdf, latex: latex.vinculos }, null, 2) + "\n",
  );
  console.log(item.id, numero, "páginas base");
}
