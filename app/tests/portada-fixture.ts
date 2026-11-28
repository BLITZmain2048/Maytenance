import type { EsquemaV2, RespuestasV2 } from '../src/shared/modelo.ts';
export const esquema: EsquemaV2 = {
  formato: 2,
  generales: [],
  cierre: [],
  actividades: [
    {
      id: 'tableros',
      titulo: 'Tablero',
      tipo: 'repetible',
      repeticion: { min: 0, rotulo: 'Tablero {n}' },
      permiteNoAplica: true,
      campos: [
        {
          id: 'medida',
          etiqueta: 'Medida',
          tipo: 'numero',
          unidad: 'Ω',
          obligatorio: false,
          uso: 'informe',
        },
        { id: 'fotos', etiqueta: 'Fotos', tipo: 'foto', obligatorio: false, uso: 'informe' },
      ],
    },
  ],
};
export function respuestas(n: number, fotos = 0): RespuestasV2 {
  return {
    formato: 2,
    generales: {},
    cierre: {},
    actividades: {
      tableros: Array.from({ length: n }, (_, j) => ({
        instanciaId: 'instancia-' + j,
        orden: j,
        titulo: 'TG-0' + (j + 1),
        estado: j === 1 ? 'no_realizada' : j === 2 ? 'no_aplica' : 'realizada',
        motivo: j === 1 ? 'Sin acceso' : undefined,
        campos: {
          medida: { estado: 'valor', valor: 20 + j },
          fotos: { estado: 'valor', valor: Array.from({ length: fotos }, (_, k) => 'foto-' + k) },
        },
      })),
    },
  };
}
