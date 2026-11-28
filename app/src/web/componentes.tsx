import { cloneElement, isValidElement, useId, type ReactNode, type ReactElement } from 'react';
export function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="dato">
      <label htmlFor={id}>{nombre}</label>
      {isValidElement(children)
        ? cloneElement(children as ReactElement<{ id: string }>, { id })
        : children}
    </div>
  );
}
export function Mensaje({ texto }: { texto: string }) {
  const limpio = texto.replace(/cero errores/gi, 'sin incidencias');
  const tipo =
    /error|inválid|no se|cifrado|no es compatible|no encontrada|debe|selecciona|inicia|resuelve|tiempo límite/i.test(
      limpio,
    )
      ? 'error'
      : /pendiente|advertencia|romper|confirma|reintente/i.test(limpio)
        ? 'advertencia'
        : 'exito';
  return texto ? (
    <p className={'aviso ' + tipo} role="status">
      <strong>
        {tipo === 'error' ? 'Error' : tipo === 'advertencia' ? 'Advertencia' : 'Guardado'}:{' '}
      </strong>
      <span>{texto}</span>
    </p>
  ) : null;
}
