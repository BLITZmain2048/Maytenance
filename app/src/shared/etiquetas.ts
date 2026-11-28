import type { Campo } from './modelo.ts';
import type { Rol } from './tipos.ts';
export const etiquetasRol: Record<Rol, string> = {
  ingeniero: 'Ingeniero',
  tecnico: 'Técnico',
};
export const etiquetasTipo: Record<Campo['tipo'], string> = {
  instruccion: 'Instrucción',
  texto: 'Texto',
  texto_largo: 'Texto largo',
  numero: 'Número',
  seleccion: 'Selección',
  casilla: 'Casilla',
  fecha: 'Fecha',
  foto: 'Fotografía',
};
export function nombrePublicacion(p: {
  nombre: string;
  plantillaVersion: number;
  formularioVersion: number;
  vinculacionVersion: number;
}) {
  return `${p.nombre} · plantilla v${p.plantillaVersion} · formulario v${p.formularioVersion} · vinculación v${p.vinculacionVersion}`;
}
const estadosTrabajo: Record<string, string> = {
  asignada: 'Asignada',
  en_ejecucion: 'En ejecución',
  pausada: 'Pausada',
  terminada_en_terreno: 'Terminada en terreno',
  en_revision: 'En revisión',
  aprobada: 'Aprobada',
  devuelta: 'Devuelta',
};
export function etiquetaEstadoTrabajo(estado: string): string {
  return estadosTrabajo[estado] ?? 'Estado desconocido';
}
const enumeraciones: Record<string, string> = {
  borrador: 'Borrador',
  publicada: 'Publicada',
  completo: 'Completo',
  inicio: 'Inicio',
  pausa: 'Pausa',
  reanudacion: 'Reanudación',
  impedimento: 'Impedimento',
};
export function etiquetaEnumeracion(valor: string): string {
  return enumeraciones[valor] ?? valor;
}

export function etiquetaEstadoActividad(estado?: string): string {
  return (
    (
      { realizada: 'Realizada', no_realizada: 'No realizada', no_aplica: 'No aplica' } as Record<
        string,
        string
      >
    )[estado ?? ''] ?? 'Pendiente'
  );
}
