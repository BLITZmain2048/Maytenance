import { describe, it, expect } from 'vitest';
import { validarVinculos, estadosVinculos } from '../src/shared/vinculos.ts';
import { proponerId, validarRespuestas, validarBorrador } from '../src/shared/formularios.ts';
import type { ConfigPdf, Esquema, Vinculo } from '../src/shared/modelo.ts';
const esquema: Esquema = {
  pasos: [
    {
      id: 'uno',
      titulo: 'Datos',
      campos: [
        {
          id: 'valor',
          etiqueta: 'Medición',
          tipo: 'numero',
          obligatorio: true,
          unidad: '°C',
          uso: 'informe',
          permiteNoAplica: true,
        },
        {
          id: 'foto',
          etiqueta: 'Foto',
          tipo: 'foto',
          fotos: { min: 1, max: 2 },
          obligatorio: true,
          uso: 'informe',
        },
        {
          id: 'nota',
          etiqueta: 'Instrucción',
          tipo: 'instruccion',
          obligatorio: false,
          uso: 'operativo',
        },
      ],
    },
  ],
};
const config: ConfigPdf = {
  paginas: [{ numero: 1, ancho: 595, alto: 842, rotacion: 0, cropX: 0, cropY: 0 }],
  zonas: [
    {
      id: 'z1',
      pagina: 1,
      x: 40,
      y: 60,
      ancho: 120,
      alto: 50,
      tipo: 'texto',
      campoId: 'valor',
      texto: { tamano: 12, tamanoMin: 6, alineacion: 'izquierda' },
      desborde: 'anexo',
    },
    {
      id: 'z2',
      pagina: 1,
      x: 40,
      y: 160,
      ancho: 200,
      alto: 100,
      tipo: 'imagen',
      campoId: 'foto',
      desborde: 'anexo',
    },
  ],
};
const vinculos: Vinculo[] = [
  { campoId: 'valor', destino: { tipo: 'zona', zonaId: 'z1' } },
  { campoId: 'foto', destino: { tipo: 'zona', zonaId: 'z2' } },
];
describe('Validación compartida', () => {
  it('permite un campo a varios destinos y operativos sin destino', () => {
    const copia = structuredClone(config);
    copia.zonas.push({ ...copia.zonas[0], id: 'z3' });
    expect(
      validarVinculos(esquema, copia, [
        ...vinculos,
        { campoId: 'valor', destino: { tipo: 'zona', zonaId: 'z3' } },
      ]),
    ).toEqual([]);
    expect(estadosVinculos(esquema, config, vinculos)[2].estado).toBe('operativo — no se imprime');
  });
  it('detecta faltantes, referencia inexistente y foto en texto', () => {
    expect(validarVinculos(esquema, config, []).join()).toContain('sin destino');
    expect(
      estadosVinculos(esquema, config, [
        { campoId: 'foto', destino: { tipo: 'zona', zonaId: 'z1' } },
      ])[1].estado,
    ).toBe('incompatible');
    expect(
      estadosVinculos(esquema, config, [
        { campoId: 'valor', destino: { tipo: 'zona', zonaId: 'noexiste' } },
      ])[0].estado,
    ).toBe('referencia inexistente');
  });
  it('distingue cero, vacío, ausente y No aplica', () => {
    const e = { pasos: [{ ...esquema.pasos[0], campos: [esquema.pasos[0].campos[0]] }] };
    expect(validarRespuestas(e, { valor: { estado: 'valor', valor: 0 } })).toEqual([]);
    expect(validarRespuestas(e, { valor: { estado: 'vacio' } })).toEqual(['Medición']);
    expect(validarRespuestas(e, {})).toEqual(['Medición']);
    expect(validarRespuestas(e, { valor: { estado: 'no_aplica' } })).toEqual([]);
    expect(validarBorrador(e, { valor: { estado: 'valor', valor: false } })).toEqual(['valor']);
  });
  it('propone un identificador válido sin tildes', () => {
    expect(proponerId('Temperatura del piñón')).toBe('temperatura_del_pinon');
  });
});
