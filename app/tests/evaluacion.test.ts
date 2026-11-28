import { expect, it } from 'vitest';
import { evaluarMedicion } from '../src/shared/evaluacion.ts';
import type { Campo, Respuesta } from '../src/shared/modelo.ts';
const campo: Campo = {
  id: 'medicion',
  etiqueta: 'Medición',
  tipo: 'numero',
  obligatorio: false,
  uso: 'informe',
};
it.each([
  [undefined, {}, 'Sin dato'],
  [{ estado: 'vacio' }, {}, 'Sin dato'],
  [{ estado: 'no_aplica' }, {}, 'No aplica'],
  [{ estado: 'no_aplica' }, { min: 0, max: 1 }, 'No aplica'],
  [{ estado: 'valor', valor: 0 }, {}, '—'],
  [{ estado: 'valor', valor: -2 }, {}, '—'],
  [{ estado: 'valor', valor: 12 }, {}, '—'],
  [{ estado: 'valor', valor: 0 }, { min: 0, max: 1 }, 'Dentro'],
  [{ estado: 'valor', valor: -2 }, { min: -2, max: 0 }, 'Dentro'],
  [{ estado: 'valor', valor: -3 }, { min: -2, max: 0 }, 'Fuera'],
  [{ estado: 'valor', valor: 2 }, { max: 1 }, 'Fuera'],
  [{ estado: 'valor', valor: 0 }, { min: 0 }, 'Dentro'],
  [{ estado: 'valor', valor: 0 }, { max: 0 }, 'Dentro'],
  [{ estado: 'valor', valor: 1 }, { max: 0 }, 'Fuera'],
] as [Respuesta | undefined, Partial<Campo>, string][])(
  'evalúa %j con %j como %s',
  (r, criterio, resultado) => {
    expect(evaluarMedicion({ ...campo, ...criterio }, r)).toBe(resultado);
  },
);
