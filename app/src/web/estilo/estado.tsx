import {
  etiquetaEnumeracion,
  etiquetaEstadoActividad,
  etiquetaEstadoTrabajo,
} from '../../shared/etiquetas.ts';

const etiquetas = {
  actividad: etiquetaEstadoActividad,
  orden: etiquetaEstadoTrabajo,
  version: etiquetaEnumeracion,
  medicion: (valor: string) => valor,
  envio: etiquetaEnumeracion,
  registro: (valor: string) => valor,
};
const tonos: Record<string, string> = {
  realizada: 'correcto',
  Dentro: 'correcto',
  Fuera: 'error',
  completo: 'correcto',
  Activo: 'correcto',
  Vinculado: 'correcto',
  Incompatible: 'error',
  'Sin destino': 'advertencia',
  Error: 'error',
  Advertencia: 'advertencia',
  Pendiente: 'advertencia',
  aprobada: 'correcto',
  Aprobada: 'correcto',
  publicada: 'correcto',
  terminada_en_terreno: 'correcto',
  en_ejecucion: 'advertencia',
  pausada: 'advertencia',
  en_revision: 'advertencia',
  no_realizada: 'error',
  devuelta: 'error',
};

export function Estado({ tipo, valor = '' }: { tipo: keyof typeof etiquetas; valor?: string }) {
  return (
    <span className="inspeccion" data-tono={tonos[valor]}>
      {etiquetas[tipo](valor)}
    </span>
  );
}
