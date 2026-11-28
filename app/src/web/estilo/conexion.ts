import { useEffect, useState } from 'react';

export function useConexion() {
  const [conectado, setConectado] = useState(navigator.onLine);
  useEffect(() => {
    const actualizar = () => setConectado(navigator.onLine);
    addEventListener('online', actualizar);
    addEventListener('offline', actualizar);
    return () => {
      removeEventListener('online', actualizar);
      removeEventListener('offline', actualizar);
    };
  }, []);
  return conectado;
}
