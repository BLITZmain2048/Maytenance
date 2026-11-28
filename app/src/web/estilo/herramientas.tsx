import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const DestinoHerramientas = createContext<HTMLDivElement | null>(null);

export function Herramientas({ children }: { children: ReactNode }) {
  const destino = useContext(DestinoHerramientas);
  return destino ? createPortal(children, destino) : null;
}
