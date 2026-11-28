import { expect, test } from 'vitest';
import { etiquetaEstadoTrabajo } from '../src/shared/etiquetas.ts';
test.each([
  ['asignada', 'Asignada'],
  ['en_ejecucion', 'En ejecución'],
  ['pausada', 'Pausada'],
  ['terminada_en_terreno', 'Terminada en terreno'],
  ['en_revision', 'En revisión'],
  ['aprobada', 'Aprobada'],
  ['devuelta', 'Devuelta'],
  ['otro', 'Estado desconocido'],
])('etiqueta de trabajo %s', (estado, etiqueta) => {
  expect(etiquetaEstadoTrabajo(estado)).toBe(etiqueta);
});
