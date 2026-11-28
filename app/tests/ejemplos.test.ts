import { evaluarMedicion } from '../src/shared/evaluacion.ts';
import { prepararPdfV2 } from '../src/shared/render-pdf-v2.ts';
import { it, expect } from 'vitest';
import { cargarEjemplo } from '../scripts/cargar-ejemplo.ts';
import { validarEsquemaV2, validarRespuestasV2 } from '../src/shared/multiactividad.ts';
import { analizarLatex } from '../src/shared/latex-refs.ts';
import { validarVinculos } from '../src/shared/vinculos.ts';
import { renderPdf } from '../src/shared/render-pdf.ts';
import { compilarLatex, detectarMotor } from '../src/server/servicios/latex/index.ts';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { generarDatos } from '../src/shared/latex-datos.ts';
const motor = await detectarMotor();
it('portada LaTeX separa nombre, fecha de aprobación y firma', async () => {
  const { entrada: e } = await cargarEjemplo('tableros');
  const datos = generarDatos(e.esquema, e.respuestas, {}, {}, e.multi, {
    revisiones: e.revisiones,
  });
  expect(datos).toContain('Camila Pérez\\par 27-11-2026 15:30\\par\\vspace{8mm}\\hrulefill');
  expect(datos).not.toContain('\\hrulefill 27-11-2026');
});
it('evaluación de ejemplo conserva cero, detecta fuera y distingue Sin dato', async () => {
  const { entrada: e } = await cargarEjemplo('tableros');
  const a = e.multi.respuestas.actividades.termografia;
  a[0].campos.temperatura_max = { estado: 'valor', valor: 0 };
  a[1].campos.temperatura_max = { estado: 'valor', valor: 71 };
  a[1].campos.delta_t = { estado: 'vacio' };
  const datos = generarDatos(e.esquema, e.respuestas, {}, {}, e.multi);
  expect(datos).toContain('@temperatura_max@evaluacion}{Dentro}');
  expect(datos).toContain('@temperatura_max@evaluacion}{Fuera}');
  expect(datos).toContain('@delta_t@evaluacion}{Sin dato}');
  for (const comando of ['acsinunidad', 'acevaluacion']) {
    expect(
      analizarLatex(
        '\\usepackage{bitacora}\\' + comando + '{temperatura_max}',
        e.esquema,
        e.multi.esquema,
      ).mensajes.some((m) => m.mensaje.includes('fuera de un recorrido')),
    ).toBe(true);
  }
});
for (const id of [
  'generica',
  'tableros',
  'transformadores',
  'motores',
  'baterias',
  'paneles_solares',
]) {
  it(id + ': contenido realista, criterios y estados de muestra', async () => {
    const { entrada: e } = await cargarEjemplo(id);
    const { esquema, respuestas } = e.multi;
    expect(JSON.stringify(respuestas)).not.toMatch(/Ejemplo\s+\d+/i);
    const evaluaciones: string[] = [];
    const instancias = Object.values(respuestas.actividades).flat();
    expect(instancias.some((i) => i.estado === 'no_realizada' && i.motivo?.trim())).toBe(true);
    expect(instancias.some((i) => i.estado === 'no_aplica')).toBe(true);
    for (const actividad of esquema.actividades) {
      const numeros: number[] = [];
      for (const instancia of respuestas.actividades[actividad.id]) {
        for (const campo of actividad.campos) {
          const r = instancia.campos[campo.id];
          if (instancia.estado !== 'realizada') continue;
          if (campo.tipo === 'numero' && r?.estado === 'valor' && typeof r.valor === 'number')
            numeros.push(r.valor);
          evaluaciones.push(evaluarMedicion(campo, r));
        }
      }
      // Una única medición no permite comparar repeticiones.
      if (numeros.length > 1) {
        for (const valor of new Set(numeros))
          expect(
            numeros.filter((n) => n === valor).length,
            actividad.id + ': ' + valor,
          ).toBeLessThanOrEqual(numeros.length / 2);
      }
    }
    expect(evaluaciones).toContain('Dentro');
    expect(evaluaciones).toContain('Fuera');
    // Comprobar también la presentación de los criterios en los datos LaTeX.
    const datos = generarDatos(e.esquema, e.respuestas, {}, {}, e.multi);
    expect(datos).toContain('@evaluacion}{Dentro}');
    expect(datos).toContain('@evaluacion}{Fuera}');
  });
  it(id + ': esquema, muestra, referencias y cobertura en ambas modalidades', async () => {
    const { entrada: e, fuente, vinculaciones } = await cargarEjemplo(id);
    expect(validarEsquemaV2(e.multi.esquema)).toEqual([]);
    expect(validarRespuestasV2(e.multi.esquema, e.multi.respuestas)).toEqual([]);
    expect(analizarLatex(fuente, e.esquema, e.multi.esquema).mensajes).toEqual([]);
    expect(validarVinculos(e.esquema, e.config, vinculaciones.pdf)).toEqual([]);
    const conteos = Object.values(e.multi.respuestas.actividades)
      .flat()
      .map((i) => (i.campos.fotos as { valor: string[] }).valor.length);
    for (const n of [0, 1, 4, 6]) expect(conteos).toContain(n);
  });
  it(
    id + ': PDF con portada, grilla, anexo y sin desbordes',
    async () => {
      const { entrada } = await cargarEjemplo(id);
      const r = await renderPdf(entrada);
      expect(r.advertencias).toEqual([]);
      const t = getDocument({ data: new Uint8Array(r.pdf) });
      try {
        const pdf = await t.promise;
        const encabezado = (await (await pdf.getPage(3)).getTextContent()).items
          .map((x) => ('str' in x ? x.str : ''))
          .join(' ');
        expect(encabezado).toContain('Servicios de mantenimiento');
        let texto = '';
        for (let n = 1; n <= pdf.numPages; n++)
          texto += (await (await pdf.getPage(n)).getTextContent()).items
            .map((x) => ('str' in x ? x.str : ''))
            .join(' ');
        for (const s of [
          'OT-2026-184',
          'Generado con Maytenance',
          'Industrial Los Maitenes',
          'Camila Pérez',
          'Programar revisión en la próxima parada.',
          'Operativo con observaciones',
          'No realizada',
          'No aplica',
          'Fotos 5–6 en Anexo',
        ])
          expect(texto).toContain(s);
      } finally {
        await t.destroy();
      }
    },
    30000,
  );
  it.skipIf(!motor)(
    id + ': compila LaTeX con muestra',
    async () => {
      const { entrada, fuente, recursos } = await cargarEjemplo(id);
      const r = await compilarLatex({ ...entrada, fuente, recursos });
      expect(r.pdf, r.log).toBeDefined();
      expect(
        r.mensajes.some((m) =>
          /undefined references|LastPage.*undefined|Overfull \\hbox/.test(m.mensaje),
        ),
      ).toBe(false);
      const tarea = getDocument({ data: new Uint8Array(r.pdf!) });
      try {
        const pdf = await tarea.promise;
        const texto = (await (await pdf.getPage(2)).getTextContent()).items
          .map((x) => ('str' in x ? x.str : ''))
          .join(' ');
        expect(texto).not.toContain('??');
        expect(texto).toContain('Generado con Maytenance');
        expect(texto).toContain('Servicios de mantenimiento');
        expect(texto).toMatch(new RegExp('2\\s+de\\s+' + pdf.numPages));
      } finally {
        await tarea.destroy();
      }
    },
    40000,
  );
}

it('PDF evalúa criterios en negrita y Fuera rojo; títulos solo en repetibles', async () => {
  const { entrada } = await cargarEjemplo('tableros');
  const e = await prepararPdfV2(entrada);
  for (const valor of ['Dentro', 'Fuera']) {
    const ids = Object.entries(e.respuestas)
      .filter(([, r]) => r.estado === 'valor' && r.valor === valor)
      .map(([id]) => id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const z = e.config.zonas.find((z) => z.campoId === id)!;
      expect(z.texto?.negrita).toBe(true);
      if (valor === 'Fuera') expect(z.texto?.color).toBe('#c02020');
    }
  }
  for (const z of entrada.config.zonas.filter((z) => z.tipo === 'titulo_actividad')) {
    const seccion = entrada.config.secciones!.find((s) => s.pagina === z.pagina)!;
    expect(entrada.multi.esquema.actividades.find((a) => a.id === seccion.actividadId)?.tipo).toBe(
      'repetible',
    );
  }
});
