import { describe, it, expect } from 'vitest';
import { calcularTiempos, formatearDuracion } from '../src/shared/tiempos.ts';
import { parsearDecimal } from '../src/shared/numeros.ts';
const evento = (tipo: string, minuto: number) => ({
  tipo,
  ocurrido_en: new Date(minuto * 60000).toISOString(),
});
describe('Tiempos de trabajo', () => {
  it('acumula inicio, pausa, reanudación, impedimento y entrega, incluso desde época cero', () => {
    expect(
      calcularTiempos(
        [
          evento('inicio', 0),
          evento('pausa', 10),
          evento('reanudacion', 15),
          evento('impedimento', 35),
          evento('reanudacion', 40),
          evento('entrega', 45),
        ],
        90 * 60000,
      ),
    ).toEqual({ activoMin: 35, esperaMin: 10 });
  });
  it('cierra el intervalo abierto en el reloj proporcionado', () => {
    expect(calcularTiempos([evento('inicio', 10)], 20 * 60000)).toEqual({
      activoMin: 10,
      esperaMin: 0,
    });
    expect(calcularTiempos([evento('inicio', 10), evento('pausa', 20)], 30 * 60000)).toEqual({
      activoMin: 10,
      esperaMin: 10,
    });
  });
  it('sin inicio no atribuye tiempo trabajado', () =>
    expect(calcularTiempos([], 60000)).toEqual({ activoMin: 0, esperaMin: 0 }));
});
describe('Decimal de terreno', () => {
  it.each([
    ['', null],
    [' ', null],
    ['0', 0],
    ['68,5', 68.5],
    ['68.5', 68.5],
    ['-0,5', -0.5],
  ])('%s → %s', (s, n) => expect(parsearDecimal(s as string)).toBe(n));
  it.each(['1.234,5', '1,234.5', 'abc', 'Infinity'])('rechaza %s con explicación', (s) =>
    expect(() => parsearDecimal(s)).toThrow('sin separadores de miles'),
  );
});

it.each([
  [0, '0 s'],
  [0.07, '4 s'],
  [12, '12 min'],
  [65, '1 h 05 min'],
  [120, '2 h 00 min'],
])('formatea %s minutos como %s', (min, texto) => {
  expect(formatearDuracion(min as number)).toBe(texto);
});
