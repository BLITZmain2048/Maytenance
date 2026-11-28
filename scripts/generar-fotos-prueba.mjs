import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../app/node_modules/playwright-core/index.mjs";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const destinos = ["app/tests/fixtures", "app/assets/ejemplos/_comun"];
const ancho = 1600;
const alto = 1200;

function repetir(cantidad, dibujar) {
  return Array.from({ length: cantidad }, (_, i) => dibujar(i)).join("");
}

function tornillo(x, y) {
  return `<g transform="translate(${x} ${y})"><circle r="20" fill="#252a29"/>
    <circle r="17" fill="url(#metal)"/><path d="m-10 7 20-14" stroke="#323634" stroke-width="5"/></g>`;
}

function rotulo(x, y, texto, tamano = 28, color = "#252a29") {
  return `<text x="${x}" y="${y}" font-family="monospace" font-size="${tamano}" fill="${color}">${texto}</text>`;
}

function protecciones(x, y, cantidad) {
  return repetir(
    cantidad,
    (i) => `<g transform="translate(${x + i * 123} ${y})">
    <rect width="117" height="154" rx="9" fill="url(#metal)" stroke="#353735" stroke-width="4"/>
    <rect x="9" y="54" width="99" height="42" rx="6" fill="#303733"/>
    <rect x="30" y="55" width="57" height="23" rx="4" fill="${i % 3 ? "#151b19" : "#65563f"}"/>
    ${rotulo(14, 127, "Q" + (i + 1) + "   C16", 19)}
    ${tornillo(56, 16)} ${tornillo(56, 145)}
  </g>`,
  );
}

const escenas = {
  "gabinete-tablero": `
    <path d="M0 910 1600 800v400H0z" fill="#655d50"/>
    <g transform="translate(282 74) rotate(-4 490 500)" filter="url(#sombra)">
      <rect width="1000" height="1050" rx="19" fill="#252e2d"/>
      <rect x="18" y="12" width="974" height="1023" rx="19" fill="url(#metal)"/>
      <rect x="52" y="50" width="891" height="922" rx="10" fill="url(#interior)" stroke="#353735" stroke-width="11"/>
      <path d="M106 343h780m-780 286h780m-780 216h780" stroke="#777a6b" stroke-width="57"/>
      ${repetir(7, (i) => `<path d="M${164 + 94 * i} 270q-30-77 ${75 + i * 8}-174" fill="none" stroke="${["#633e36", "#293b43", "#2c2c23"][i % 3]}" stroke-width="13"/>`)}
      ${protecciones(123, 265, 6)} ${protecciones(123, 552, 5)}
      <rect x="697" y="742" width="150" height="164" fill="#374643"/>
      ${rotulo(98, 109, "TG-04 · DISTRIBUCIÓN")}
      ${tornillo(81, 1004)} ${tornillo(900, 1004)}
    </g>`,
  "placa-caracteristicas": `
    <path d="M0 105 1600 370v830H0z" fill="#344b49"/>
    ${repetir(13, (i) => `<path d="M0 ${170 + i * 85}l1600 145" stroke="#243c39" stroke-width="28" opacity=".7"/>`)}
    <g transform="translate(215 235) rotate(-7 550 355)" filter="url(#sombra)">
      <rect width="1170" height="738" rx="22" fill="url(#metal)" stroke="#393b37" stroke-width="8"/>
      <rect x="49" y="46" width="1072" height="642" rx="4" fill="none" stroke="#3d4542" stroke-width="4"/>
      ${rotulo(113, 130, "EQUIPO AUXILIAR · M-204", 53)}
      ${rotulo(113, 190, "PLACA FICTICIA / SERIE 000204", 27)}
      ${[
        "POTENCIA    7,5 kW      FASES   3",
        "TENSIÓN     400 V       FRECUENCIA   50 Hz",
        "CORRIENTE   14,8 A      VELOCIDAD    1450 r/min",
        "AISLAMIENTO F          GRADO IP     55",
        "SERVICIO    S1         MASA         62 kg",
      ]
        .map(
          (linea, i) =>
            `<path d="M105 ${224 + i * 83}h960" stroke="#727674" stroke-width="2"/>${rotulo(113, 278 + i * 83, linea, 32)}`,
        )
        .join("")}
      ${tornillo(62, 62)} ${tornillo(1108, 62)} ${tornillo(62, 676)} ${tornillo(1108, 676)}
    </g>`,
  "lectura-termografica": `
    <g transform="translate(198 88) rotate(4 600 480)" filter="url(#sombra)">
      <rect width="1204" height="1010" rx="109" fill="#3e4540" stroke="#252c28" stroke-width="20"/>
      <rect x="79" y="67" width="1045" height="790" rx="36" fill="#10191a"/>
      <rect x="103" y="92" width="986" height="733" rx="17" fill="#261844"/>
      <path d="M110 164h972v514H110z" fill="url(#termica)"/>
      ${repetir(
        6,
        (
          i,
        ) => `<rect x="${155 + i * 135}" y="230" width="112" height="398" rx="21" fill="#23162f" opacity=".33"/>
        <ellipse cx="${210 + i * 135}" cy="${380 + i * 15}" rx="115" ry="250" fill="url(#calor)" opacity="${i === 3 ? 1 : 0.48}"/>`,
      )}
      <path d="M582 414h86m-43-43v86" stroke="#fff4cf" stroke-width="4"/>
      <rect x="690" y="744" width="335" height="13" fill="url(#termica)"/>
      ${rotulo(139, 145, "IR · TG-04", 29, "#f5eee1")}
      ${rotulo(144, 765, "P1  68,50 °C", 43, "#fff0db")}
      ${rotulo(696, 794, "28 °C             72 °C", 21, "#fff0db")}
      <circle cx="600" cy="934" r="35" fill="#202926" stroke="#6c7269" stroke-width="5"/>
    </g>`,
  "bornes-potencia": `
    <g transform="translate(165 130) rotate(-9 650 410)">
      <rect x="-305" y="134" width="1800" height="545" rx="46" fill="url(#metal)" filter="url(#sombra)"/>
      ${repetir(
        6,
        (i) => `<g transform="translate(${27 + i * 202} 0)">
        <path d="M100 446Q84 724 137 1190" fill="none" stroke="${["#774a31", "#302c29", "#756d62"][i % 3]}" stroke-width="82"/>
        <path d="M115-297Q51-30 100 377" fill="none" stroke="#283532" stroke-width="62"/>
        <rect x="0" y="185" width="190" height="422" rx="14" fill="url(#interior)" stroke="#252b25" stroke-width="8" filter="url(#sombra)"/>
        <rect x="31" y="220" width="128" height="333" rx="17" fill="#9e7645"/>
        <rect x="42" y="355" width="105" height="45" fill="#c8b997"/>
        ${rotulo(68, 388, ["L1", "L2", "L3", "N", "PE", "X1"][i], 30)}
        ${tornillo(95, 282)} ${tornillo(95, 478)}
      </g>`,
      )}
    </g>`,
  "motor-industrial": `
    <path d="M0 804 1600 656v544H0z" fill="#706457"/>
    <g transform="translate(210 270) rotate(-7 590 400)" filter="url(#sombra)">
      <path d="M225 558H930l148 148H149z" fill="#273d3c" stroke="#1e2c2d" stroke-width="10"/>
      <rect x="129" y="143" width="909" height="473" rx="120" fill="url(#motor)"/>
      ${repetir(
        12,
        (
          i,
        ) => `<path d="M255 ${178 + i * 34}h651" stroke="#162e31" stroke-width="19"/>
        <path d="M255 ${170 + i * 34}h651" stroke="#587b76" stroke-width="7"/>`,
      )}
      <ellipse cx="199" cy="379" rx="133" ry="237" fill="url(#motor)" stroke="#172d30" stroke-width="17"/>
      <ellipse cx="188" cy="379" rx="94" ry="177" fill="#223938"/>
      ${repetir(7, (i) => `<path d="M127 ${286 + i * 31}h124" stroke="#687b75" stroke-width="10"/>`)}
      <ellipse cx="994" cy="378" rx="97" ry="206" fill="url(#motor)" stroke="#203634" stroke-width="15"/>
      <path d="M1026 331h146v94h-146z" fill="url(#metal)"/>
      <rect x="485" y="27" width="346" height="200" rx="20" fill="url(#motor)" stroke="#243c3b" stroke-width="9"/>
      <rect x="547" y="88" width="197" height="63" fill="url(#metal)"/>
      ${rotulo(570, 130, "M-204")}
      ${tornillo(233, 677)} ${tornillo(949, 673)}
    </g>`,
  "banco-baterias": `
    <g transform="translate(124 165) rotate(-4 700 400)">
      ${repetir(
        2,
        (fila) => `<g transform="translate(0 ${fila * 425})">
        <path d="M-50 354h1460v78H-50z" fill="#3b4340" stroke="#242d2a" stroke-width="8"/>
        ${repetir(
          4,
          (
            i,
          ) => `<g transform="translate(${48 + i * 324} 0)" filter="url(#sombra)">
          <path d="M0 101h285v248H0z" fill="url(#interior)" stroke="#242a27" stroke-width="6"/>
          <path d="m0 101 57-49h285l-57 49z" fill="#717871"/>
          <path d="m285 101 57-49v244l-57 53z" fill="#39453f"/>
          <rect x="34" y="155" width="211" height="118" rx="3" fill="#c1b796"/>
          ${rotulo(55, 205, "MÓDULO " + (fila * 4 + i + 1), 28)}
          ${rotulo(55, 246, "12 V · 100 Ah", 21)}
          <path d="M81 71q45-140 117-8" fill="none" stroke="#4d2925" stroke-width="18"/>
          ${tornillo(80, 76)} ${tornillo(204, 69)}
        </g>`,
        )}
      </g>`,
      )}
      <path d="M0-100v1110m1375-1110v1110" stroke="#434a45" stroke-width="43"/>
    </g>`,
  "paneles-solares": `
    <path d="M0 0h1600v720H0z" fill="url(#cielo)"/>
    <path d="m0 460 230-74 199 36 289-112 322 119 560-53v824H0z" fill="#6e7666"/>
    <path d="M0 589l420-45 301 38 354-62 525 35v645H0z" fill="#90856a"/>
    <g transform="matrix(1 .06 -.42 .75 430 386)">
      ${repetir(3, (fila) =>
        repetir(
          4,
          (i) => `<g transform="translate(${i * 280} ${fila * 216})">
        <rect width="272" height="209" fill="url(#panel)" stroke="#adb4b1" stroke-width="7"/>
        ${repetir(7, (c) => `<path d="M${c * 38 + 9} 4v201" stroke="#adbfca" stroke-width="1.6"/>`)}
        ${repetir(6, (c) => `<path d="M2 ${c * 34 + 18}h266" stroke="#b9c9cd" stroke-width="1.4"/>`)}
        <path d="m5 2h110L59 208H4Z" fill="#c7d4d1" opacity=".08"/>
      </g>`,
        ),
      )}
    </g>`,
};

function svg(escena) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 1600 1200">
    <defs>
      <linearGradient id="metal" x2=".7" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="#e3ded1"/><stop offset=".44" stop-color="#aaa99e"/><stop offset=".57" stop-color="#d1d0c2"/><stop offset="1" stop-color="#666a64"/>
      </linearGradient>
      <linearGradient id="interior" x2=".78" y2="1"><stop stop-color="#96968a"/><stop offset="1" stop-color="#444a43"/></linearGradient>
      <linearGradient id="motor" x2="0" y2="1"><stop stop-color="#79928a"/><stop offset=".46" stop-color="#3e615c"/><stop offset="1" stop-color="#1f3938"/></linearGradient>
      <linearGradient id="cielo" x2="0" y2="1"><stop stop-color="#849fa8"/><stop offset="1" stop-color="#d6c5a8"/></linearGradient>
      <linearGradient id="panel" x2="1" y2=".6"><stop stop-color="#304558"/><stop offset=".42" stop-color="#486579"/><stop offset="1" stop-color="#263849"/></linearGradient>
      <linearGradient id="termica"><stop stop-color="#35285b"/><stop offset=".44" stop-color="#9a3b58"/><stop offset=".73" stop-color="#dd754a"/><stop offset="1" stop-color="#f7d88b"/></linearGradient>
      <radialGradient id="calor"><stop stop-color="#fff2ad"/><stop offset=".26" stop-color="#f7c25d"/><stop offset=".54" stop-color="#dc5537"/><stop offset="1" stop-color="#74205b" stop-opacity="0"/></radialGradient>
      <radialGradient id="vineta" cx=".48" cy=".44" r=".72"><stop offset=".37" stop-color="#1a201d" stop-opacity="0"/><stop offset="1" stop-color="#101810" stop-opacity=".57"/></radialGradient>
      <filter id="sombra" x="-.25" y="-.25" width="1.5" height="1.6"><feDropShadow dx="16" dy="22" stdDeviation="20" flood-color="#1a2119" flood-opacity=".65"/></filter>
      <filter id="grano"><feTurbulence type="fractalNoise" baseFrequency=".57" numOctaves="3" seed="27"/><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <rect width="1600" height="1200" fill="#8c897b"/>
    ${escena}
    <rect width="1600" height="1200" fill="url(#vineta)"/>
    <rect width="1600" height="1200" filter="url(#grano)" opacity=".15" style="mix-blend-mode:soft-light"/>
  </svg>`;
}

await Promise.all(
  destinos.map((dir) => mkdir(join(raiz, dir), { recursive: true })),
);
const navegador = await chromium.launch({
  channel: "msedge",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const pagina = await navegador.newPage({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: 1,
  });
  await pagina.route("**/*", (ruta) => ruta.abort());
  for (const [nombre, escena] of Object.entries(escenas)) {
    await pagina.setContent(
      `<style>body{margin:0}svg{display:block}</style>${svg(escena)}`,
    );
    await pagina.evaluate(() => document.fonts.ready);
    const jpeg = await pagina.screenshot({ type: "jpeg", quality: 87 });
    await Promise.all(
      destinos.map((dir) => writeFile(join(raiz, dir, nombre + ".jpg"), jpeg)),
    );
    console.log(nombre + ".jpg");
  }
} finally {
  await navegador.close();
}
