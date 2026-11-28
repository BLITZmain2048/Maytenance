import { describe, expect, it } from 'vitest';
import type { Campo, Esquema, EsquemaV2, Respuestas, RespuestasV2 } from '../src/shared/modelo.ts';
import {
  aplicarOperacionInstancia,
  convertirEsquemaV2,
  convertirRespuestasV2,
  proyectarLegacy,
  proyectarV2ParaRender,
  validarEsquemaV2,
  validarRespuestasV2,
} from '../src/shared/multiactividad.ts';

const campo: Campo = {
  id: 'valor',
  etiqueta: 'Termografía',
  tipo: 'numero',
  obligatorio: true,
  uso: 'informe',
};
const id = '10b00000-0000-4000-8000-000000000001';
const id2 = '10b00000-0000-4000-8000-000000000002';
const esquema: EsquemaV2 = {
  formato: 2,
  generales: [],
  cierre: [],
  actividades: [
    {
      id: 'tableros',
      titulo: 'Tableros',
      tipo: 'repetible',
      repeticion: { min: 1, max: 3, rotulo: 'Tablero {n}' },
      permiteNoAplica: true,
      campos: [
        campo,
        { ...campo, id: 'nombre', etiqueta: 'Nombre', obligatorio: false, tipo: 'texto' },
      ],
      rotuloCampoId: 'nombre',
    },
  ],
};
const respuestas = (): RespuestasV2 => ({
  formato: 2,
  generales: {},
  cierre: {},
  actividades: { tableros: [{ instanciaId: id, orden: 0, campos: {} }] },
});

describe('conversión histórica pura', () => {
  const v1: Esquema = {
    pasos: [
      { id: 'datos', titulo: 'Datos', campos: [campo] },
      { id: 'cierre', titulo: 'Cierre', campos: [{ ...campo, id: 'conclusion', tipo: 'texto' }] },
    ],
  };
  it('conserva valores cero, vacíos, campos ausentes y datos huérfanos; UUID estables', () => {
    const r: Respuestas = { valor: { estado: 'valor', valor: 0 }, historico: { estado: 'vacio' } };
    const original = structuredClone({ v1, r });
    const e = convertirEsquemaV2(v1);
    const v2 = convertirRespuestasV2(v1, r);
    expect(v2.actividades.datos[0].estado).toBe('realizada');
    expect(v2.actividades.cierre[0].campos).toEqual({});
    expect(v2.actividades.datos[0].instanciaId).not.toBe(v2.actividades.cierre[0].instanciaId);
    expect(convertirRespuestasV2(v1, r)).toEqual(v2);
    expect(proyectarLegacy(e, v2)).toEqual({ esquema: v1, respuestas: r });
    e.actividades[0].campos[0].etiqueta = 'Editado';
    v2.actividades.datos[0].campos.valor = { estado: 'vacio' };
    expect({ v1, r }).toEqual(original);
  });
  it('lectura v2 no devuelve referencias compartidas ni colapsa repeticiones', () => {
    expect(convertirEsquemaV2(esquema)).toEqual(esquema);
    const r = respuestas();
    expect(convertirRespuestasV2(esquema, r)).toEqual(r);
    expect(convertirRespuestasV2(esquema, r)).not.toBe(r);
    expect(() => proyectarLegacy(esquema, r)).toThrow();
    expect(() => convertirRespuestasV2(esquema, {})).toThrow();
  });
});

describe('entrega por actividad e instancia', () => {
  it('exige estado y agrupa las omisiones con el rótulo de campo', () => {
    const r = respuestas();
    r.actividades.tableros[0].campos.nombre = { estado: 'valor', valor: 'TG-02' };
    expect(validarRespuestasV2(esquema, r)).toEqual(['TG-02 · Tableros: falta estado']);
    expect(validarRespuestasV2(esquema, r, false)).toEqual([]);
    r.actividades.tableros[0].estado = 'realizada';
    expect(validarRespuestasV2(esquema, r)).toEqual([
      'TG-02 · Tableros · Termografía: falta valor válido',
    ]);
    r.actividades.tableros[0].campos.valor = { estado: 'valor', valor: 0 };
    expect(validarRespuestasV2(esquema, r)).toEqual([]);
  });
  it('no realizada requiere motivo y no exige obligatorios; No aplica requiere permiso', () => {
    const r = respuestas();
    const i = r.actividades.tableros[0];
    i.estado = 'no_realizada';
    i.motivo = '   ';
    expect(validarRespuestasV2(esquema, r)).toEqual(['Tablero 1 · Tableros: falta motivo']);
    i.motivo = 'Equipo sin acceso';
    expect(validarRespuestasV2(esquema, r)).toEqual([]);
    i.estado = 'no_aplica';
    expect(validarRespuestasV2(esquema, r)).toEqual([]);
    const e = structuredClone(esquema);
    e.actividades[0].permiteNoAplica = false;
    expect(validarRespuestasV2(e, r)).toContain('Tablero 1 · Tableros: No aplica no permitido');
  });
  it('exige generales y cierre independientemente de los estados', () => {
    const e = structuredClone(esquema);
    e.generales = [campo];
    e.cierre = [{ ...campo, id: 'conclusion' }];
    const r = respuestas();
    r.actividades.tableros[0].estado = 'no_aplica';
    expect(validarRespuestasV2(e, r)).toHaveLength(2);
  });
  it('rechaza instancias duplicadas, cantidades inválidas y actividades desconocidas', () => {
    const r = respuestas();
    r.actividades.tableros.push(structuredClone(r.actividades.tableros[0]));
    expect(validarRespuestasV2(esquema, r)).toContain('Instancia inválida: Tableros');
    r.actividades.tableros = [];
    expect(validarRespuestasV2(esquema, r).join()).toContain('requiere entre');
    r.actividades.ajena = [];
    expect(validarRespuestasV2(esquema, r)).toContain('Actividad desconocida: ajena');
  });
  it('no limita fotos si no se configuró max; sí respeta el límite explícito', () => {
    const e = structuredClone(esquema);
    e.actividades[0].campos = [{ ...campo, tipo: 'foto' }];
    const r = respuestas();
    const i = r.actividades.tableros[0];
    i.estado = 'realizada';
    i.campos.valor = { estado: 'valor', valor: Array.from({ length: 25 }, (_, n) => 'foto' + n) };
    expect(validarRespuestasV2(e, r)).toEqual([]);
    e.actividades[0].campos[0].fotos = { min: 1, max: 4 };
    expect(validarRespuestasV2(e, r).length).toBeGreaterThan(0);
  });
});

describe('identificadores y repeticiones', () => {
  it('permite ids de campo locales repetidos entre actividades; rechaza colisiones de actividad', () => {
    const e = structuredClone(esquema);
    e.actividades.push({ ...structuredClone(e.actividades[0]), id: 'otros_tableros' });
    expect(validarEsquemaV2(e)).toEqual([]);
    e.actividades[1].id = 'valor';
    expect(validarEsquemaV2(e).length).toBeGreaterThan(0);
  });
  it('rechaza límites fraccionarios, invertidos y rótulos inválidos', () => {
    for (const rep of [
      { min: -1, rotulo: 'X' },
      { min: 1.5, rotulo: 'X' },
      { min: 2, max: 1, rotulo: 'X' },
      { min: 0, rotulo: '' },
    ]) {
      const e = structuredClone(esquema);
      e.actividades[0].repeticion = rep;
      expect(validarEsquemaV2(e).length).toBeGreaterThan(0);
    }
  });
  it('agregar y eliminar son reintentables por instanciaId sin mutar la entrada', () => {
    const r = respuestas();
    const agregar = { tipo: 'agregar' as const, actividadId: 'tableros', instanciaId: id2 };
    const uno = aplicarOperacionInstancia(esquema, r, agregar).respuestas;
    expect(aplicarOperacionInstancia(esquema, uno, agregar).respuestas).toEqual(uno);
    expect(r.actividades.tableros).toHaveLength(1);
    const eliminar = { ...agregar, tipo: 'eliminar' as const };
    const dos = aplicarOperacionInstancia(esquema, uno, eliminar).respuestas;
    expect(aplicarOperacionInstancia(esquema, dos, eliminar).respuestas).toEqual(dos);
    expect(() => aplicarOperacionInstancia(esquema, dos, { ...eliminar, instanciaId: id })).toThrow(
      'Mínimo',
    );
    const e = structuredClone(esquema);
    e.actividades[0].repeticion!.max = 1;
    expect(() => aplicarOperacionInstancia(e, r, agregar)).toThrow('Máximo');
  });
  it('eliminar devuelve las fotos para su retención normal, sin borrar datos del original', () => {
    const e = structuredClone(esquema);
    e.actividades[0].repeticion!.min = 0;
    e.actividades[0].campos.push({ ...campo, id: 'fotos', tipo: 'foto' });
    const r = respuestas();
    r.actividades.tableros[0].campos.fotos = { estado: 'valor', valor: ['foto-a', 'foto-b'] };
    const resultado = aplicarOperacionInstancia(e, r, {
      tipo: 'eliminar',
      actividadId: 'tableros',
      instanciaId: id,
    });
    expect(resultado.fotosRetenidas).toEqual(['foto-a', 'foto-b']);
    expect(resultado.respuestas.actividades.tableros).toEqual([]);
    expect(r.actividades.tableros).toHaveLength(1);
  });
});

it('la proyección de informe conserva cero, rótulos y estados de todas las instancias', () => {
  const r = respuestas();
  r.actividades.tableros = [
    {
      instanciaId: id,
      orden: 0,
      titulo: 'TG-01',
      estado: 'realizada',
      campos: { valor: { estado: 'valor', valor: 0 } },
    },
    {
      instanciaId: id2,
      orden: 1,
      titulo: 'TG-02',
      estado: 'no_realizada',
      motivo: 'Sin acceso',
      campos: {},
    },
  ];
  const original = structuredClone(r);
  const vista = proyectarV2ParaRender(esquema, r);
  expect(vista.respuestas['tableros.valor']).toEqual({
    estado: 'valor',
    valor: 'TG-01 · Realizada: 0\nTG-02 · No realizada · Sin acceso: —',
  });
  expect(r).toEqual(original);
});
