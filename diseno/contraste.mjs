import { readFileSync, writeFileSync } from "node:fs";

const { paletas, estados } = JSON.parse(
  readFileSync(new URL("./paletas.json", import.meta.url), "utf8"),
);

export function luminancia(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Color inválido: ${hex}`);
  const canales = hex
    .slice(1)
    .match(/../g)
    .map((canal) => {
      const srgb = Number.parseInt(canal, 16) / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
}

export function contraste(primero, segundo) {
  const a = luminancia(primero);
  const b = luminancia(segundo);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const nivel = (valor) => (valor >= 7 ? "AAA" : valor >= 4.5 ? "AA" : "No AA");
const pares = [
  ["Texto / fondo", "texto", "fondo"],
  ["Texto / superficie", "texto", "superficie"],
  ["Blanco / acento", "blanco", "acento"],
  ["Acento / fondo", "acento", "fondo"],
  ["Borde / fondo", "borde", "fondo"],
];

const resultados = paletas.map((paleta) => {
  const colores = Object.fromEntries(
    paleta.colores.map(({ rol, hex }) => [rol, hex]),
  );
  colores.blanco = "#FFFFFF";
  const pruebas = pares.map(([nombre, a, b]) => {
    const valor = contraste(colores[a], colores[b]);
    return {
      nombre,
      ratio: valor.toFixed(2),
      nivel: a === "borde" ? (valor >= 3 ? "AA UI" : "No AA UI") : nivel(valor),
    };
  });
  return { id: paleta.id, nombre: paleta.nombre, pruebas };
});

const reporte = [
  "# Paletas de Maytenance",
  "",
  "Contraste WCAG para texto normal. AA ≥ 4,5:1 y AAA ≥ 7:1. AA UI indica ≥ 3:1 para el borde de un control. El nivel se decide antes de redondear.",
  "",
  "| Paleta | Texto / fondo | Texto / superficie | Blanco / acento | Acento / fondo | Borde / fondo |",
  "| --- | --- | --- | --- | --- | --- |",
  ...resultados.map(
    ({ nombre, pruebas }) =>
      `| ${nombre} | ${pruebas.map((p) => `${p.ratio}:1 · ${p.nivel}`).join(" | ")} |`,
  ),
  "",
  "Taller es la referencia histórica. Su botón primario usa cobre oscuro (#87451F), con un contraste de " +
    contraste("#FFFFFF", "#87451F").toFixed(2) +
    ":1 con texto blanco.",
  "",
  ...paletas.flatMap(({ nombre, descripcion, colores }) => [
    `## ${nombre}`,
    "",
    descripcion,
    "",
    "| Color | Hex | Uso |",
    "| --- | --- | --- |",
    ...colores.map((c) => `| ${c.nombre} | \`${c.hex}\` | ${c.uso} |`),
    "",
  ]),
  "## Estados fijos",
  "",
  "| Estado | Hex | Uso | Sobre blanco |",
  "| --- | --- | --- | --- |",
  ...estados.map((e) => {
    const valor = contraste(e.hex, "#FFFFFF");
    return `| ${e.nombre} | \`${e.hex}\` | ${e.uso} | ${valor.toFixed(2)}:1 · ${nivel(valor)} |`;
  }),
  "",
  "Reproducir con `node diseno/contraste.mjs --escribir` desde el repositorio. `--json` emite las cifras de la galería y sin argumentos imprime este informe.",
  "",
].join("\n");

function comprobarApp() {
  const css = readFileSync(
    new URL("../app/src/web/estilo/tokens.css", import.meta.url),
    "utf8",
  );
  const tokens = Object.fromEntries(
    [...css.matchAll(/--([\w-]+): ([^;]+);/g)].map(([, n, v]) => [n, v]),
  );
  function resolver(nombre) {
    const valor = tokens[nombre];
    if (/^#[a-f0-9]{6}$/i.test(valor)) return valor;
    const referencia = valor.match(/^var\(--([\w-]+)\)$/);
    if (referencia) return resolver(referencia[1]);
    const mezcla = valor.match(
      /^color-mix\(in srgb, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)$/,
    );
    if (!mezcla) throw new Error("Token de contraste inválido: " + nombre);
    const [, a, porcentaje, b] = mezcla;
    const peso = Number(porcentaje) / 100;
    const canales = (n) =>
      resolver(n)
        .slice(1)
        .match(/../g)
        .map((x) => parseInt(x, 16));
    const fondo = canales(b);
    return (
      "#" +
      canales(a)
        .map((x, i) =>
          Math.round(x * peso + fondo[i] * (1 - peso))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  const conductor = paletas.find((p) => p.id === "conductor");
  for (const { rol, hex } of conductor.colores)
    if (resolver(rol).toLowerCase() !== hex.toLowerCase())
      throw new Error("Token Conductor divergente: " + rol);
  for (const { nombre, hex } of estados)
    if (resolver(nombre.toLowerCase()).toLowerCase() !== hex.toLowerCase())
      throw new Error("Token de estado divergente: " + nombre);
  const fondos = ["superficie", "fondo", "panel", "seleccion"];
  const paresApp = [
    ...fondos.flatMap((f) => [
      ["texto", f],
      ["secundario", f],
      ["acento", f],
      ["borde", f, 3],
      ["foco", f, 3],
    ]),
    ["superficie", "acento"],
    ["superficie", "acento-hover"],
    ["superficie", "texto"],
    ["superficie", "texto", 3],
    ["correcto", "superficie"],
    ["advertencia", "superficie"],
    ["error", "superficie"],
    ["neutro", "superficie"],
    ["correcto", "tinte-correcto"],
    ["advertencia", "tinte-alerta"],
    ["error", "tinte-error"],
    ["neutro", "panel"],
  ];
  for (const [a, b, minimo = 4.5] of paresApp) {
    const ratio = contraste(resolver(a), resolver(b));
    console.log(
      a + " / " + b + " · " + ratio.toFixed(2) + ":1 (mínimo " + minimo + ")",
    );
    if (ratio < minimo) process.exitCode = 1;
  }
}

if (process.argv.includes("--app")) {
  comprobarApp();
} else if (process.argv.includes("--escribir")) {
  writeFileSync(new URL("./paletas.md", import.meta.url), reporte, "utf8");
} else if (process.argv.includes("--json")) {
  console.log(JSON.stringify(resultados));
} else {
  process.stdout.write(reporte);
}
