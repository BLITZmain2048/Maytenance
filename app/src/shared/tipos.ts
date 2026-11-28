export type Rol = 'ingeniero' | 'tecnico';
export type Usuario = {
  id: string;
  org_id: string;
  nombre_usuario: string;
  nombre: string;
  rol: Rol;
  es_demo: boolean;
  activo: boolean;
  contrasena_temporal?: boolean;
  ultimo_ingreso?: string | null;
};
export type UsuarioPrivado = Usuario & { hash_contrasena: string };
