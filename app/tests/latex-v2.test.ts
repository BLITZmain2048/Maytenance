import { it, expect, describe } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { esquema, respuestas } from './portada-fixture.ts';
import { generarDatos } from '../src/shared/latex-datos.ts';
import { analizarLatex } from '../src/shared/latex-refs.ts';
import { esquemaV2Vinculable } from '../src/shared/multiactividad.ts';
import { compilarLatex, detectarMotor } from '../src/server/servicios/latex/index.ts';
import { APP_DIR } from '../src/server/config.ts';
const fuente = String.raw`\documentclass{article}
\usepackage{bitacora}
\begin{document}
\logo{1cm}\tablarevisiones\indiceactividades
\paracadaactividad{tableros}{

\par\actitulo\acnumero\acestado\acmotivo\ac{medida}\acunidad{medida}\acgrilla{fotos}\siactividad{realizada}{Sí}{No}}
\anexofotos\end{document}`;
const vista = esquemaV2Vinculable(esquema);
it.each([0, 1, 3])('datos para %i instancias', (n) => {
  const r = respuestas(n);
  const datos = generarDatos(vista, {}, {}, {}, { esquema, respuestas: r });
  expect(datos).toContain(
    `\\bitacora@def{lista@tableros}{${Array.from({ length: n }, (_, j) => j + 1).join(',')}}`,
  );
  expect(datos).not.toMatch(/[\u0000-\u0008]/);
  if (n === 3) {
    expect(datos).toContain('Sin acceso');
    expect(datos).toContain('No aplica');
  }
});
it.each([0, 4, 6])('grilla %i fotografías', (n) => {
  const r = respuestas(1, n);
  const datos = generarDatos(
    vista,
    {},
    { 'tableros/instancia-0/fotos': Array.from({ length: n }, (_, i) => `fotos/${i + 1}.jpg`) },
    {},
    { esquema, respuestas: r },
  );
  expect(datos).toContain(`{ac@1@fotos@cantidad}{${n}}`);
  expect(datos.includes('Fotos 5--6 en Anexo')).toBe(n === 6);
  expect(datos).toContain('\\begin{tabular}');
});
it('ámbito, campos y advertencias', () => {
  expect(analizarLatex(fuente, vista, esquema).mensajes).toEqual([]);
  expect(
    analizarLatex(String.raw`\usepackage{bitacora}\ac{medida}`, vista, esquema).mensajes.some((m) =>
      m.mensaje.includes('fuera'),
    ),
  ).toBe(true);
  expect(
    analizarLatex(fuente.replace('ac{medida}', 'ac{ajeno}'), vista, esquema).mensajes.some((m) =>
      m.mensaje.includes('inexistente'),
    ),
  ).toBe(true);
  const otro = {
    ...esquema,
    actividades: [...esquema.actividades, { ...esquema.actividades[0], id: 'otro', campos: [] }],
  };
  expect(
    analizarLatex(
      String.raw`\usepackage{bitacora}\todasactividades{\ac{medida}\acgrilla{fotos}}`,
      vista,
      otro,
    ).mensajes.some((m) => m.tipo === 'Advertencia'),
  ).toBe(true);
});
const motor = await detectarMotor();
it.each(['tabular', 'tabularx', 'longtable', 'array'])(
  'rechaza recorridos dentro de %s y admite preparadores fuera',
  (entorno) => {
    for (const recorrido of ['paracadaactividad{tableros}', 'todasactividades']) {
      const f = String.raw`\usepackage{bitacora}\begin{${entorno}}{ll}${'\\' + recorrido}{\actitulo & \acestado \\}\end{${entorno}}`;
      expect(
        analizarLatex(f, vista, esquema).mensajes.some(
          (m) =>
            m.tipo === 'Error' && m.mensaje.includes('use \\filasactividad para filas de tabla'),
        ),
      ).toBe(true);
    }
    const seguro = String.raw`\usepackage{bitacora}\filasactividad{tableros}{\ac{medida} & \acgrilla{fotos} \\}\begin{${entorno}}{ll}\filasactividadresultado\end{${entorno}}`;
    expect(analizarLatex(seguro, vista, esquema).mensajes).toEqual([]);
  },
);
describe.skipIf(!motor)('v2 con motor', () => {
  it.each([0, 1, 5])(
    'prepara filas de %i instancias en tabularx y conserva especiales',
    async (n) => {
      const especiales = String.raw`Texto % & _ # ~ ^ \ { }`;
      const r = respuestas(n);
      for (const i of r.actividades.tableros) {
        i.estado = 'realizada';
        i.titulo = especiales + ' instancia ' + i.orden;
      }
      const f = String.raw`\documentclass{article}
\usepackage{bitacora}\usepackage{tabularx}
\begin{document}
\filasactividad{tableros}{\acnumero & \actitulo & \ac{medida} \\}
\begin{tabularx}{\linewidth}{lXl}N.º & Título & Medida \\ \filasactividadresultado\end{tabularx}
\filastodasactividades{\acnumero & \actitulo & \ac{medida} \\}
\begin{tabularx}{\linewidth}{lXl}N.º & Título & Medida \\ \filasactividadresultado\end{tabularx}
\todasactividades{\acgrilla{fotos}}
\end{document}`;
      const salida = await compilarLatex({
        fuente: f,
        esquema: vista,
        respuestas: {},
        multi: { esquema, respuestas: r },
        leerFoto: async () => new Uint8Array(),
      });
      expect(salida.pdf, salida.log).toBeDefined();
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const tarea = getDocument({ data: new Uint8Array(salida.pdf!) });
      try {
        const pdf = await tarea.promise;
        let texto = '';
        for (let j = 1; j <= pdf.numPages; j++)
          texto += (await (await pdf.getPage(j)).getTextContent()).items
            .map((x) => ('str' in x ? x.str : ''))
            .join(' ');
        for (let j = 0; j < n; j++)
          expect(texto.split(especiales + ' instancia ' + j)).toHaveLength(3);
        if (n === 0) expect(texto).not.toContain('Texto');
      } finally {
        await tarea.destroy();
      }
    },
    40000,
  );
  it.each([0, 4])(
    'compila grilla con %i fotos y todasactividades',
    async (cantidad) => {
      const foto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
      const salida = await compilarLatex({
        fuente: fuente.replace('\\paracadaactividad{tableros}', '\\todasactividades'),
        esquema: vista,
        respuestas: {},
        multi: { esquema, respuestas: respuestas(1, cantidad) },
        leerFoto: async () => foto,
      });
      expect(salida.pdf, salida.log).toBeDefined();
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const tarea = getDocument({ data: new Uint8Array(salida.pdf!) });
      try {
        const pdf = await tarea.promise;
        let texto = '';
        for (let j = 1; j <= pdf.numPages; j++)
          texto += (await (await pdf.getPage(j)).getTextContent()).items
            .map((x) => ('str' in x ? x.str : ''))
            .join(' ');
        if (cantidad > 0) expect(texto).toContain('Realizada');
        expect(texto).not.toMatch(/\brealizada\b/);
      } finally {
        await tarea.destroy();
      }
    },
    30000,
  );
  it.each([0, 1, 3])(
    'compila %i instancias, grilla y anexos',
    async (n) => {
      const foto = await readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg'));
      const salida = await compilarLatex({
        fuente,
        esquema: vista,
        respuestas: {},
        multi: { esquema, respuestas: respuestas(n, 6) },
        logo: foto,
        revisiones: [{ version: 1, fecha: '27-11-2026', elaboro: 'Técnico', reviso: 'Ingeniero' }],
        leerFoto: async () => foto,
      });
      expect(salida.pdf, salida.log).toBeDefined();
    },
    30000,
  );
});

it('los recorridos y condicionales admiten párrafos del usuario', async () => {
  const sty = await readFile(join(APP_DIR, 'assets/latex/bitacora.sty'), 'utf8');
  expect(sty).toContain(String.raw`\NewDocumentCommand{\bitacoraRecorrer}{m +m}`);
  for (const macro of ['paracadaactividad', 'todasactividades', 'siactividad']) {
    expect(sty).toContain('\\newcommand{\\' + macro + '}');
    expect(sty).not.toContain('\\newcommand*{\\' + macro + '}');
    expect(sty).not.toContain('\\def\\' + macro);
  }
});

it.each([
  ['realizada', 'Realizada'],
  ['no_realizada', 'No realizada'],
  ['no_aplica', 'No aplica'],
  [undefined, 'Pendiente'],
] as const)('etiquetas de estado LaTeX %s', (estado, etiqueta) => {
  const r = respuestas(1);
  r.actividades.tableros[0].estado = estado;
  const datos = generarDatos(vista, {}, {}, {}, { esquema, respuestas: r });
  expect(datos).toContain('{ac@1@estado}{' + etiqueta + '}');
  expect(datos).toContain('& ' + etiqueta);
});
