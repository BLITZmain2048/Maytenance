const formas = {
  agregar: <path d="M8 3v10M3 8h10" />,
  cerrar: <path d="m4 4 8 8m0-8-8 8" />,
  seleccionar: <path d="m3 2 10 7-5 .5-2.5 4Z" />,
  flecha: <path d="m4 6 4 4 4-4" />,
  subir: <path d="M8 13V3m-4 4 4-4 4 4" />,
  bajar: <path d="M8 3v10m-4-4 4 4 4-4" />,
  texto: <path d="M3 4V3h10v1M8 3v10m-3 0h6" />,
  logo: <path d="M2 12V4l6 5 6-5v8" />,
  tabla: <path d="M2 3h12v10H2zM2 7h12M2 10h12M7 7v6" />,
  grilla: <path d="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm7 0h5v5H9z" />,
  editar: <path d="m3 10 7.5-7.5 3 3L6 13H3Zm6-6 3 3" />,
  duplicar: <path d="M6 5h8v9H6zM10 2H2v9" />,
  eliminar: <path d="M2.5 4h11M6 4V2h4v2M4 4l1 10h6l1-10M7 7v4m2-4v4" />,
  compilar: <path d="M5 3v10l8-5Z" />,
  clave: <path d="M8.25 8.25 3 13.5v-3l4-4a3.5 3.5 0 1 1 1.25 1.75Z" />,

  descargar: <path d="M8 2v8m-3-3 3 3 3-3M2.5 10v4h11v-4" />,
  aprobado: <path d="m3 8 3.5 3.5L13 5" />,
  aviso: <path d="M8 2 14.5 13h-13ZM8 6v3m0 2v.2" />,
  informacion: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7v4m0-6v.2" />
    </>
  ),

  formulario: (
    <>
      <rect x="2.75" y="2.75" width="10.5" height="11" rx="1" />
      <path d="M5.5 2.75V1.5m5 1.25V1.5M5 6h.5m2 0h3M5 9.5h.5m2 0h3" />
    </>
  ),
  foto: (
    <>
      <path d="M2 4.5h3l1-2h4l1 2h3V13H2z" />
      <circle cx="8" cy="8.5" r="2.1" />
    </>
  ),
  guardar: (
    <>
      <path d="M2 2h9l3 3v9H2zM5 2v4h5V2m1 12V9H5v5" />
    </>
  ),
  informe: (
    <>
      <path d="M3 1.75h6l4 4v8.5H3zM9 1.75v4h4M5.5 11.5v-2m2.5 2v-4m2.5 4v-3" />
    </>
  ),
  orden: (
    <>
      <path d="M5 2h6l3 3v8H2V5z" />
      <circle cx="5" cy="6" r=".75" />
      <path d="M7.75 6h3M5 9.5h5.75" />
    </>
  ),
  organizacion: (
    <>
      <path d="M2 14h12M3 14V5l6-3v12m0-8h4v8M5.75 6.5h.5m-.5 3h.5m4.75 0h.25" />
    </>
  ),
  plantilla: (
    <>
      <path d="M3 1.75h6l4 4v8.5H3zM9 1.75v4h4M5.5 8h5m-5 2.75h5" />
    </>
  ),
  publicar: (
    <>
      <path d="M8 10V2M5 5l3-3 3 3M2.5 9.5V14h11V9.5" />
    </>
  ),
  sincronizar: (
    <>
      <path d="M13 2.5v3.75H9.25M3 13.5V9.75h3.75M13 6.25A5.25 5.25 0 0 0 3.1 5m-.1 4.75A5.25 5.25 0 0 0 12.9 11" />
    </>
  ),
  usuario: (
    <>
      <circle cx="8" cy="4.6" r="2.65" />
      <path d="M2.75 14v-1a4.5 4.5 0 0 1 4.5-4.5h1.5a4.5 4.5 0 0 1 4.5 4.5v1" />
    </>
  ),
  vinculo: (
    <>
      <path d="m6 10 4-4M5.75 6.5l-2.5 2.5a2.65 2.65 0 0 0 3.75 3.75l2.5-2.5M6.5 5.75 9 3.25A2.65 2.65 0 0 1 12.75 7l-2.5 2.5" />
    </>
  ),
  'vista-previa': (
    <>
      <path d="M1.5 8S3.75 4 8 4s6.5 4 6.5 4-2.25 4-6.5 4-6.5-4-6.5-4Z" />
      <circle cx="8" cy="8" r="1.75" />
    </>
  ),
  zoom: (
    <>
      <circle cx="6.75" cy="6.75" r="4.25" />
      <path d="m10 10 3.75 3.75M5 6.75h3.5m-1.75-1.75v3.5" />
    </>
  ),
};
export type NombreIcono = keyof typeof formas;
export function Icono({ nombre }: { nombre: NombreIcono }) {
  return (
    <svg
      className="icono"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {formas[nombre]}
    </svg>
  );
}
