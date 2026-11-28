export type RevisionInforme = {
  version: number;
  fecha: string;
  elaboro: string;
  reviso: string;
  aprobo?: string;
  aprobado_en?: string;
};
export type PortadaRender = { revisiones?: RevisionInforme[]; logo?: Uint8Array };
