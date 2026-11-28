import { describe, it, expect } from 'vitest';
import { readFile, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
import { analizarLatex } from '../src/shared/latex-refs.ts';
import { escaparLatex, generarDatos } from '../src/shared/latex-datos.ts';
import {
  limiteSalida,
  instantanea,
  medirSalida,
  detectarMotor,
  compilarLatex,
  prepararCarpeta,
  analizarLog,
  ejecutar,
  entornoLatex,
  argumentosMotor,
} from '../src/server/servicios/latex/index.ts';
import type { Esquema } from '../src/shared/modelo.ts';
const esquema: Esquema = {
  pasos: [
    {
      id: 'demo',
      titulo: 'Demo',
      campos: [
        { id: 'texto', etiqueta: 'Texto', tipo: 'texto', obligatorio: false, uso: 'informe' },
        { id: 'imagen', etiqueta: 'Imagen', tipo: 'foto', obligatorio: false, uso: 'informe' },
      ],
    },
  ],
};
const fuente =
  '\\documentclass{article}\n\\usepackage{bitacora}\n\\begin{document}\n\\campo{texto}\n\\foto{imagen}{6cm}\n\\end{document}';
const entrada = {
  fuente,
  esquema,
  respuestas: {
    texto: { estado: 'valor' as const, valor: 'piñón % & _ # Ω' },
    imagen: { estado: 'valor' as const, valor: ['real'] },
  },
  leerFoto: () => readFile(join(APP_DIR, 'tests/fixtures/placa-caracteristicas.jpg')),
};
await mkdir(join(APP_DIR, '.tmp'), { recursive: true });
const motorDetectado = await detectarMotor();
const prueba = motorDetectado ? await compilarLatex(entrada) : null;
const motor = prueba?.pdf ? motorDetectado : null;
if (!motor) console.warn('OMITIDO: no hay motor LaTeX utilizable');
it('escapa todos los especiales, saltos y controles', () => {
  expect(escaparLatex('\\{}$&#^_%~\n\r\n\u0000\t')).toBe(
    '\\textbackslash{}\\{\\}\\$\\&\\#\\textasciicircum{}\\_\\%\\textasciitilde{}\\newline{}\\newline{} ',
  );
});
it.each(['campo', 'campounidad', 'camposinunidad'])('detecta %s con posiciones', (ref) => {
  const a = analizarLatex(
    '\\usepackage{bitacora}\n  \\' + ref + '{texto}\n\\foto[2]{imagen}{6cm}',
    esquema,
  );
  expect(a.mensajes).toEqual([]);
  expect(a.referencias[0]).toMatchObject({ linea: 2, columna: 3, id: 'texto' });
});
it.each(['% \\campo{falso}\n', '\\% % \\campo{falso}\n', '\\\\% \\campo{falso}\n'])(
  'ignora comentarios %s',
  (prefijo) => {
    expect(analizarLatex(prefijo + fuente, esquema).mensajes).toEqual([]);
  },
);
it.each([
  '\\campo{no_existe}',
  '\\campo{imagen}',
  '\\foto{texto}{6cm}',
  '\\campo{{texto}}',
  '\\campo{texto',
  '\\foto{imagen}',
])('rechaza referencia %s', (ref) => {
  expect(analizarLatex(fuente + '\n' + ref, esquema).mensajes.some((m) => m.tipo === 'Error')).toBe(
    true,
  );
});
it('exige paquete real y no comentado', () => {
  expect(
    analizarLatex(fuente.replace('\\usepackage{bitacora}', '% \\usepackage{bitacora}'), esquema)
      .mensajes[0].mensaje,
  ).toContain('usepackage');
});
it('datos preservan vacíos, no aplica, cero y unidad', () => {
  const e: Esquema = {
    pasos: [
      {
        id: 'x',
        titulo: 'x',
        campos: [
          {
            id: 'numero',
            etiqueta: 'N',
            tipo: 'numero',
            unidad: '°C',
            uso: 'informe',
            obligatorio: false,
          },
        ],
      },
    ],
  };
  expect(generarDatos(e, { numero: { estado: 'valor', valor: 0 } })).toContain('{0~°C}');
  expect(generarDatos(e, {})).toContain('\\bitacoravacio');
  expect(generarDatos(e, { numero: { estado: 'no_aplica' } })).toContain('No aplica');
});
it('prepara únicamente fuentes, datos y fotos locales', async () => {
  const dir = await mkdtemp(join(APP_DIR, '.tmp/preparar-'));
  await prepararCarpeta(dir, entrada);
  expect((await readdir(dir)).sort()).toEqual([
    'bitacora-datos.tex',
    'bitacora.sty',
    'fotos',
    'fuentes',
    'main.tex',
  ]);
  expect(await readFile(join(dir, 'main.tex'), 'utf8')).toBe(fuente);
  expect(await readFile(join(dir, 'bitacora-datos.tex'), 'utf8')).toContain('fotos/1.jpg');
});
it('limita fuente antes de ejecutar', async () => {
  await expect(
    prepararCarpeta('no-se-crea', { ...entrada, fuente: 'a'.repeat(205000) }),
  ).rejects.toThrow('200 KB');
});
it('deduplica errores por archivo, línea y mensaje', () => {
  expect(
    analizarLog(
      'main.tex:16: Undefined control sequence\nmain.tex:16: Undefined control sequence\nmain.tex:17: Undefined control sequence',
    ),
  ).toHaveLength(2);
});
it('valida y escapa datos de la orden sin exigir respuestas al técnico', () => {
  expect(analizarLatex(fuente + '\n\\orden{ot_codigo}', esquema).mensajes).toEqual([]);
  expect(analizarLatex(fuente + '\n\\orden{inventado}', esquema).mensajes).toContainEqual(
    expect.objectContaining({ mensaje: 'Dato de sistema inexistente: inventado', linea: 7 }),
  );
  const datos = generarDatos(esquema, {}, {}, { ot_codigo: 'OT-% & _ # ~ ^ \\ { }' });
  expect(datos).toContain(
    '\\bitacora@def{orden@ot_codigo}{' + escaparLatex('OT-% & _ # ~ ^ \\ { }') + '}',
  );
});
it('parser reconoce errores, línea y advertencias', () => {
  expect(
    analizarLog(
      'main.tex:19: Undefined control sequence.\nLaTeX Warning: Rerun\n! Error\nl.23 texto',
    ),
  ).toMatchObject([
    { tipo: 'Error', linea: 19 },
    { tipo: 'Advertencia' },
    { tipo: 'Error', linea: 23 },
  ]);
});
it('entorno mínimo y argumentos sin shell', () => {
  expect(entornoLatex(APP_DIR).LATEX_CMD).toBeUndefined();
  expect(entornoLatex(APP_DIR).openin_any).toBe('p');
  expect(argumentosMotor({ comando: 'xelatex', tipo: 'xelatex', miktex: true })).toContain(
    '--disable-installer',
  );
  expect(argumentosMotor({ comando: 'tectonic', tipo: 'tectonic', miktex: false })).toContain(
    '--untrusted',
  );
});
it('timeout mata proceso falso sin motor', async () => {
  const r = await ejecutar(process.execPath, ['-e', 'setInterval(()=>{},1000)'], APP_DIR, 100);
  expect(r.codigo).toBe(-1);
  expect(r.log).toContain('Tiempo límite');
});
describe.skipIf(!motor)('motor real', () => {
  it('compila texto escapado y foto real', async () => {
    const r = await compilarLatex(entrada);
    expect(r.estado).toBe('correcta');
    expect(Buffer.from(r.pdf!).subarray(0, 4).toString()).toBe('%PDF');
  }, 60000);
  it('error de fuente conserva línea y no devuelve PDF', async () => {
    const r = await compilarLatex({
      ...entrada,
      fuente: fuente.replace('\\end{document}', '\\comandoInexistente\n\\end{document}'),
    });
    expect(r.pdf).toBeUndefined();
    expect(r.mensajes.some((m) => m.tipo === 'Error' && m.linea === 6)).toBe(true);
  }, 60000);
});
it('LATEX_CMD tiene prioridad y detección no necesita TeX', async () => {
  const previo = process.env.LATEX_CMD;
  process.env.LATEX_CMD = process.execPath;
  try {
    expect((await detectarMotor())?.comando).toBe(process.execPath);
  } finally {
    if (previo === undefined) delete process.env.LATEX_CMD;
    else process.env.LATEX_CMD = previo;
  }
});
it('motor ausente produce mensaje claro sin ejecutar TeX', async () => {
  const previo = process.env.LATEX_CMD;
  process.env.LATEX_CMD = join(APP_DIR, '.tmp/motor-inexistente');
  try {
    const r = await compilarLatex(entrada);
    expect(r.pdf).toBeUndefined();
    expect(r.mensajes[0].mensaje).toBe('No hay motor LaTeX disponible');
  } finally {
    if (previo === undefined) delete process.env.LATEX_CMD;
    else process.env.LATEX_CMD = previo;
  }
});
it('paquete con opciones, comentarios dentro de argumentos y comando escapado', () => {
  const s =
    '\\usepackage[opciones]{array,bitacora}\n\\campo{% comentario\ntexto}\n\\fotos{imagen}{6cm}';
  const r = analizarLatex(s, esquema);
  expect(r.referencias.map((x) => x.id)).toEqual(['texto', 'imagen']);
  expect(r.mensajes).toEqual([]);
  expect(analizarLatex('\\\\campo{falso}\n' + fuente, esquema).mensajes).toEqual([]);
});

it('termina numeros antes de primitivas condicionales en el paquete', async () => {
  const sty = await readFile(join(APP_DIR, 'assets/latex/bitacora.sty'), 'utf8');
  expect(sty).not.toContain('by 1\\ifnum');
  expect(sty.replace(/%[^\n]*/g, '')).not.toMatch(/\d\\(?:if[a-zA-Z]*|else|fi|or)\b/);
});

describe.skipIf(!motorDetectado)('regresion de fotos con motor', () => {
  it.each([1, 3, 24])(
    'compila exactamente %i imagenes',
    async (cantidad) => {
      const r = await compilarLatex({
        ...entrada,
        fuente: fuente.replace('\\foto{imagen}{6cm}', '\\fotos{imagen}{3cm}'),
        respuestas: {
          ...entrada.respuestas,
          imagen: {
            estado: 'valor',
            valor: Array.from({ length: cantidad }, (_, i) => `real-${i}`),
          },
        },
      });
      expect(r.estado, r.log).toBe('correcta');
      const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const tarea = getDocument({ data: new Uint8Array(r.pdf!) });
      const pdf = await tarea.promise;
      try {
        let imagenes = 0;
        for (let pagina = 1; pagina <= pdf.numPages; pagina++) {
          const ops = await (await pdf.getPage(pagina)).getOperatorList();
          imagenes += ops.fnArray.filter(
            (op) => op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject,
          ).length;
        }
        expect(imagenes).toBe(cantidad);
      } finally {
        await tarea.destroy();
      }
    },
    60000,
  );
});

it('limite de salida escala con imagenes de entrada', () => {
  expect(limiteSalida(0)).toBe(20 * 1024 * 1024);
  expect(limiteSalida(10 * 1024 * 1024)).toBe(32 * 1024 * 1024);
});
it('excluye entradas y cuenta archivos nuevos y crecimiento entre pasadas', async () => {
  const dir = await mkdtemp(join(APP_DIR, '.tmp/salida-'));
  await prepararCarpeta(dir, entrada);
  const entradas = await instantanea(dir);
  expect(await medirSalida(dir, entradas)).toBe(0);
  await writeFile(join(dir, 'main.pdf'), Buffer.alloc(100));
  await writeFile(join(dir, 'main.tex'), fuente + '12345');
  expect(await medirSalida(dir, entradas)).toBe(105);
  await writeFile(join(dir, 'main.pdf'), Buffer.alloc(200));
  expect(await medirSalida(dir, entradas)).toBe(205);
});
