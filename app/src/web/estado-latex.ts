import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { useConexion } from './estilo/conexion.ts';

type EstadoLatex = {
  estado: 'preparando' | 'listo' | 'error';
  motor: string | null;
  version: string | null;
  cache: string | null;
  paquetes: string[];
  mensaje?: string;
};

export function useEstadoLatex() {
  const conectado = useConexion();
  const [estado, setEstado] = useState<EstadoLatex>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!conectado) return;
    let activo = true;
    let timer: ReturnType<typeof setTimeout>;
    async function consultar() {
      let demora = 30000;
      try {
        const r: EstadoLatex = await api('/ing/latex/estado');
        if (!activo) return;
        setEstado(r);
        setError('');
        if (r.estado === 'preparando') demora = 1000;
      } catch (e) {
        if (activo) setError((e as Error).message);
      }
      if (activo) timer = setTimeout(consultar, demora);
    }
    void consultar();
    return () => {
      activo = false;
      clearTimeout(timer);
    };
  }, [conectado]);
  return { estado, error: conectado ? error : 'Sin conexión', conectado };
}
