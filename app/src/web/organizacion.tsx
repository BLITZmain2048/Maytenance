import { Herramientas } from './estilo/herramientas.tsx';
import { Icono } from './estilo/icono.tsx';
import { useState, useEffect } from 'react';
import { api, binario } from './api.ts';
import { Dato, Mensaje } from './componentes.tsx';
export function Organizacion() {
  const [d, setD] = useState<{
    nombre: string;
    direccion: string;
    logo_archivo_id: string | null;
  }>();
  const [mensaje, setMensaje] = useState('');
  useEffect(() => {
    api('/ing/organizacion')
      .then(setD)
      .catch((e) => setMensaje(e.message));
  }, []);
  if (!d)
    return mensaje ? <Mensaje texto={mensaje} /> : <p role="status">Cargando organización…</p>;
  return (
    <>
      <Herramientas>
        <button className="herramienta" type="submit" form="form-organizacion">
          <Icono nombre="guardar" /> Guardar organización
        </button>
      </Herramientas>
      <form
        id="form-organizacion"
        className="panel organizacion"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api('/ing/organizacion', d, 'PUT');
            setMensaje('Organización guardada');
            dispatchEvent(new Event('maytenance-organizacion'));
          } catch (e) {
            setMensaje((e as Error).message);
          }
        }}
      >
        <Mensaje texto={mensaje} />
        <fieldset>
          <legend>Datos de empresa</legend>
          <Dato nombre="Nombre de empresa">
            <input
              required
              value={d.nombre}
              onChange={(e) => setD({ ...d, nombre: e.target.value })}
            />
          </Dato>
          <Dato nombre="Dirección (opcional)">
            <input
              value={d.direccion}
              onChange={(e) => setD({ ...d, direccion: e.target.value })}
            />
          </Dato>
        </fieldset>
        <fieldset>
          <legend>Identidad en los informes</legend>
          <Dato nombre="Logo PNG/JPG">
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const r = await binario('/ing/organizacion/logo', f, f.type);
                  setD({ ...d, logo_archivo_id: r.id });
                  setMensaje('Logo guardado permanentemente');
                } catch (e) {
                  setMensaje((e as Error).message);
                }
              }}
            />
          </Dato>
          {d.logo_archivo_id && (
            <img width="120" alt="Logo de empresa" src={'/api/archivos/' + d.logo_archivo_id} />
          )}
        </fieldset>
      </form>
    </>
  );
}
