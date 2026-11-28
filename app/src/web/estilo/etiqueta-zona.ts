const rotulos: Record<string, string> = {
  texto: 'Texto',
  imagen: 'Imagen',
  logo: 'Logo',
  indice_actividades: 'Índice de actividades',
  grilla_fotos: 'Grilla de fotos',
  evaluacion: 'Evaluación',
  estado_actividad: 'Estado de actividad',
  titulo_actividad: 'Título de actividad',
  tabla_revisiones: 'Tabla de revisiones',
  portada: 'Portada',
  fija: 'Fija',
  actividad: 'Actividad',
  anexo: 'Anexo',
};
export const etiquetaZona = (tipo: string) => rotulos[tipo] ?? tipo;
