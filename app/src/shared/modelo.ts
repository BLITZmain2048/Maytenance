export type Campo = {
  id: string;
  etiqueta: string;
  tipo:
    'instruccion' | 'texto' | 'texto_largo' | 'numero' | 'seleccion' | 'casilla' | 'fecha' | 'foto';
  obligatorio: boolean;
  ayuda?: string;
  unidad?: string;
  min?: number;
  max?: number;
  minTexto?: string;
  maxTexto?: string;
  opciones?: string[];
  fotos?: { min: number; max?: number };
  permiteNoAplica?: boolean;
  uso: 'informe' | 'operativo';
};
export type Esquema = { pasos: { id: string; titulo: string; campos: Campo[] }[] };
export type Respuesta =
  | { estado: 'valor'; valor: string | number | boolean | string[]; textoOriginal?: string }
  | { estado: 'vacio' }
  | { estado: 'no_aplica' };
export type Respuestas = Record<string, Respuesta>;
export type EstadoActividad = 'realizada' | 'no_realizada' | 'no_aplica';
export type Actividad = {
  id: string;
  titulo: string;
  instrucciones?: string;
  tipo: 'fija' | 'repetible';
  repeticion?: { min: number; max?: number; rotulo: string };
  rotuloCampoId?: string;
  campos: Campo[];
  permiteNoAplica: boolean;
};
export type EsquemaV2 = {
  formato: 2;
  generales: Campo[];
  actividades: Actividad[];
  cierre: Campo[];
};
export type InstanciaActividad = {
  instanciaId: string;
  orden: number;
  titulo?: string;
  estado?: EstadoActividad;
  motivo?: string;
  campos: Respuestas;
};
export type RespuestasV2 = {
  formato: 2;
  generales: Respuestas;
  actividades: Record<string, InstanciaActividad[]>;
  cierre: Respuestas;
};
export type Pagina = {
  numero: number;
  ancho: number;
  alto: number;
  rotacion: number;
  cropX: number;
  cropY: number;
};
export type Zona = {
  id: string;
  pagina: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  tipo:
    | 'texto'
    | 'imagen'
    | 'logo'
    | 'indice_actividades'
    | 'grilla_fotos'
    | 'estado_actividad'
    | 'evaluacion'
    | 'titulo_actividad'
    | 'tabla_revisiones';
  campoId: string;
  texto?: {
    origen?: 'criterio';
    tamano: number;
    tamanoMin?: number;
    alineacion: 'izquierda' | 'centro' | 'derecha';
    negrita?: boolean;
    prefijo?: string;
    mostrarUnidad?: boolean;
    color?: string;
  };
  imagen?: {
    ajuste: 'encajar' | 'recortar';
    indice?: number;
    modo?: 'unica' | 'galeria' | 'anexo';
  };
  desborde: 'anexo' | 'advertir';
};
export type SeccionPdf = {
  pagina: number;
  tipo: 'portada' | 'fija' | 'actividad' | 'anexo';
  actividadId?: string;
};
export type ConfigPdf = { formato?: 2; secciones?: SeccionPdf[]; paginas: Pagina[]; zonas: Zona[] };
export type Vinculo = {
  campoId: string;
  destino:
    | { tipo: 'zona'; zonaId: string; ref?: never; linea?: never }
    | { tipo: 'latex'; ref: 'campo' | 'foto' | 'fotos' | 'orden'; linea: number; zonaId?: never };
};
export type PlantillaVersion = {
  id: string;
  plantilla_id: string;
  nombre: string;
  modalidad: 'pdf' | 'latex';
  version: number;
  estado: string;
  fuente_latex?: string;
  recursos?: Record<string, string>;
  pdf_base_archivo_id: string;
  config: ConfigPdf;
};
export type FormularioVersion = {
  id: string;
  formulario_id: string;
  nombre: string;
  version: number;
  estado: string;
  esquema: Esquema;
  esquemaV2?: EsquemaV2;
  nativaV2?: boolean;
};
export type Orden = {
  vence_en?: string | null;
  id: string;
  codigo: string;
  titulo: string;
  cliente?: string;
  planta?: string;
  equipos?: string;
  responsable_revision?: string;
  equipo: string;
  ubicacion: string;
  tecnico_id: string;
  publicacion_id: string;
  inicio_previsto: string;
  fin_previsto: string;
  duracion_prevista_min: number;
  estado_trabajo: string;
};
export type Ejecucion = {
  observaciones: string;
  id: string;
  respuestas: Respuestas;
  respuestasV2?: RespuestasV2;
  revision: number;
  entregada_en: string | null;
  respuestas_vencen_en: string | null;
};
export const camposDe = (e: Esquema): Campo[] => e.pasos.flatMap((p) => p.campos);
