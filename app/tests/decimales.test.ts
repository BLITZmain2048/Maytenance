import { it, expect } from 'vitest';
import { textoCriterio, textoRespuesta } from '../src/shared/formato.ts';
import { formatearDecimal } from '../src/shared/numeros.ts';
import { generarDatos } from '../src/shared/latex-datos.ts';
import { cargarEjemplo } from '../scripts/cargar-ejemplo.ts';
import type { Campo } from '../src/shared/modelo.ts';
const c: Campo = {
  id: 'tension',
  etiqueta: 'Tensión',
  tipo: 'numero',
  obligatorio: false,
  uso: 'informe',
  min: 2.2,
  max: 2.3,
  minTexto: '2,20',
  maxTexto: '2.30',
};
it('conserva precisión de criterios y mediciones, con coma en todos los destinos', () => {
  expect(textoCriterio(c)).toBe('2,20 a 2,30');
  expect(textoRespuesta(c, { estado: 'valor', valor: 0.8, textoOriginal: '0,80' })).toBe('0,80');
  expect(textoRespuesta(c, { estado: 'valor', valor: 2.25, textoOriginal: '2,25' })).toBe('2,25');
  expect(formatearDecimal(2.2, 'dato inválido')).toBe('2,2');
  expect(formatearDecimal(2.2, '3,00')).toBe('2,2');
  expect(formatearDecimal(-0.8, '-0.800')).toBe('-0,800');
  expect(textoCriterio({ ...c, min: undefined })).toBe('≤ 2,30');
});
for (const id of [
  'generica',
  'tableros',
  'transformadores',
  'motores',
  'baterias',
  'paneles_solares',
])
  it(`${id}: criterios con texto de origen y macros LaTeX compartidas`, async () => {
    const { entrada: e } = await cargarEjemplo(id);
    for (const a of e.multi.esquema.actividades)
      for (const c of a.campos)
        for (const k of ['min', 'max'] as const)
          if (c[k] !== undefined) expect(c[(k + 'Texto') as 'minTexto' | 'maxTexto']).toBeDefined();
    const datos = generarDatos(e.esquema, e.respuestas, {}, undefined, e.multi);
    if (id === 'baterias') expect(datos).toContain('2,20 a 2,30');
  });
