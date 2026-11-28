import { convertirEsquemaV2, convertirRespuestasV2 } from '../shared/multiactividad.ts';
import type { Orden, Ejecucion, PlantillaVersion, FormularioVersion } from '../shared/modelo.ts';
export type Detalle = {
  vence_en?: string | null;
  orden: Orden;
  ejecucion: Ejecucion;
  plantilla: PlantillaVersion;
  formulario: FormularioVersion;
  publicacion: {
    id: string;
    nombre: string;
    plantillaVersion: number;
    formularioVersion: number;
    vinculacionVersion: number;
  };
  eventos: { tipo: string; motivo: string; ocurrido_en: string }[];
  archivos: {
    id: string;
    campo_id: string;
    instancia_id?: string | null;
    estado: string;
    vence_en: string;
  }[];
  informes: {
    version: number;
    generado_en: string;
    elaboro: string;
    reviso: string;
    aprobo?: string;
    aprobado_en?: string;
    id: string;
    archivo_id: string;
    advertencias: string[];
    publicacion_id: string;
  }[];
  tiempos: { activoMin: number; esperaMin: number };
  estadoEnvio: string;
};

/** Los detalles v1 conservados en IndexedDB reciben la misma vista v2 que la API. */
export function normalizarDetalle(d: Detalle): Detalle {
  return {
    ...d,
    formulario: {
      ...d.formulario,
      esquemaV2: d.formulario.esquemaV2 ?? convertirEsquemaV2(d.formulario.esquema),
    },
    ejecucion: {
      ...d.ejecucion,
      respuestasV2:
        d.ejecucion.respuestasV2 ??
        convertirRespuestasV2(d.formulario.esquema, d.ejecucion.respuestas),
    },
  };
}
