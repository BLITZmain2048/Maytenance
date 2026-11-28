import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import type { Orden } from '../../shared/modelo.ts';
import { Estado } from './estado.tsx';
import { Icono } from './icono.tsx';

export function CabeceraOrden({ orden, detalle }: { orden: Orden; detalle?: ReactNode }) {
  return (
    <div className="orden-contexto">
      <NavLink to="/tec/ordenes">Volver a Mi trabajo</NavLink>
      <div className="orden-ficha">
        <span className="mono">{orden.codigo}</span>
        <Estado tipo="orden" valor={orden.estado_trabajo} />
      </div>
      <h1>{orden.titulo}</h1>
      <p>
        {orden.planta || orden.ubicacion}
        {detalle && <> · {detalle}</>}
      </p>
    </div>
  );
}

export function PieTerreno({ estado, children }: { estado: string; children?: ReactNode }) {
  return (
    <footer className="pie-terreno">
      <p className="con-icono" role="status">
        <Icono nombre="sincronizar" />
        {estado}
      </p>
      {children && <div className="pie-terreno-acciones">{children}</div>}
    </footer>
  );
}
