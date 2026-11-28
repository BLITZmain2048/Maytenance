import { Icono } from './estilo/icono.tsx';
import { textoCriterio } from '../shared/formato.ts';
import { evaluarMedicion } from '../shared/evaluacion.ts';
import { useRef, useState } from 'react';
import { parsearDecimal, formatearDecimal } from '../shared/numeros.ts';
import type { Campo, Respuesta } from '../shared/modelo.ts';
export function CampoEntrada({
  campo: c,
  respuesta: r,
  cambiar,
  foto,
  urlFoto,
  deshabilitado = false,
  estado = '',
}: {
  campo: Campo;
  respuesta?: Respuesta;
  cambiar: (r: Respuesta) => void;
  foto?: (f: File, reemplazar?: string) => Promise<void>;
  urlFoto?: (id: string) => string;
  deshabilitado?: boolean;
  estado?: string;
}) {
  const selectorFoto = useRef<HTMLInputElement>(null);
  const reemplazoFoto = useRef<string | undefined>(undefined);
  const anterior = useRef<Respuesta | undefined>(undefined);
  const [entrada, setEntrada] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (c.tipo === 'instruccion')
    return (
      <div className="instruccion">
        <strong>{c.etiqueta}</strong>
        {c.ayuda && <p>{c.ayuda}</p>}
      </div>
    );
  const valor = r?.estado === 'valor' ? r.valor : '';
  const id = 'campo-' + c.id;
  const ids = Array.isArray(valor) ? valor : [];
  const noAplica = r?.estado === 'no_aplica';
  function texto(v: string) {
    setError('');
    if (c.tipo === 'numero') {
      setEntrada(v);
      try {
        const n = parsearDecimal(v);
        cambiar(n === null ? { estado: 'vacio' } : { estado: 'valor', valor: n, textoOriginal: v });
      } catch (e) {
        setError((e as Error).message);
        cambiar({ estado: 'vacio' });
      }
    } else cambiar(v === '' ? { estado: 'vacio' } : { estado: 'valor', valor: v });
  }
  return (
    <section className="campo-entrada" data-tipo={c.tipo}>
      <label htmlFor={id}>
        <strong>{c.etiqueta}</strong>
        {c.obligatorio && <span> · obligatorio</span>}
        {c.unidad && <span className="solo-lectores"> ({c.unidad})</span>}
      </label>
      {c.ayuda && c.tipo !== 'numero' && <p className="muted">{c.ayuda}</p>}
      <fieldset disabled={deshabilitado || noAplica}>
        {c.tipo === 'foto' ? (
          <>
            <input
              ref={selectorFoto}
              hidden
              id={id}
              type="file"
              accept="image/*"
              capture="environment"

              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void foto?.(f, reemplazoFoto.current);
                e.target.value = '';
              }}
            />
            <div className="evidencias-cabecera">
              <p className="muted">
                Fotos: {ids.length} / {c.fotos?.max ?? 'sin límite'} · mínimo {c.fotos?.min ?? 0}
              </p>
              <button
                disabled={ids.length >= (c.fotos?.max ?? Infinity)}
                onClick={() => {
                  reemplazoFoto.current = undefined;
                  selectorFoto.current?.click();
                }}
              >
                <Icono nombre="foto" /> Añadir foto
              </button>
            </div>
            <div className="fotos">
              {ids.map((id, i) => (
                <figure key={id}>
                  <img
                    loading="lazy"
                    alt={c.etiqueta + ' ' + (i + 1)}
                    src={urlFoto?.(id) ?? '/api/archivos/' + id}
                  />
                  <figcaption>Foto {i + 1}</figcaption>
                  <div className="acciones-foto">
                    <button
                      aria-label={'Repetir foto ' + (i + 1)}
                      onClick={() => {
                        reemplazoFoto.current = id;
                        selectorFoto.current?.click();
                      }}
                    >
                      Repetir
                    </button>
                    <button
                      className="peligro"
                      aria-label={'Eliminar foto ' + (i + 1)}
                      onClick={() =>
                        cambiar({ estado: 'valor', valor: ids.filter((a) => a !== id) })
                      }
                    >
                      Eliminar
                    </button>
                  </div>
                </figure>
              ))}
            </div>
          </>
        ) : c.tipo === 'casilla' ? (
          <input
            id={id}
            type="checkbox"
            checked={valor === true}
            onChange={(e) => cambiar({ estado: 'valor', valor: e.target.checked })}
          />
        ) : c.tipo === 'seleccion' ? (
          <select id={id} value={String(valor)} onChange={(e) => texto(e.target.value)}>
            <option value="">Selecciona una opción</option>
            {c.opciones?.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : c.tipo === 'texto_largo' ? (
          <textarea
            id={id}
            rows={4}
            value={String(valor)}
            onChange={(e) => texto(e.target.value)}
          />
        ) : (
          <div className={c.unidad ? 'campo-unidad' : undefined}>
            <input
              id={id}
              type={c.tipo === 'fecha' ? 'date' : 'text'}
              inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
              aria-invalid={!!error}
              value={
                c.tipo === 'numero'
                  ? (entrada ??
                    (typeof valor === 'number'
                      ? formatearDecimal(valor, r?.estado === 'valor' ? r.textoOriginal : undefined)
                      : ''))
                  : String(valor)
              }
              onBlur={() => {
                if (!error) setEntrada(null);
              }}
              onChange={(e) => texto(e.target.value)}
            />
            {c.unidad && <span aria-hidden="true">{c.unidad}</span>}
          </div>
        )}
      </fieldset>
      {c.tipo === 'numero' && (c.min !== undefined || c.max !== undefined) && (
        <strong
          className={
            evaluarMedicion(c, r) === 'Fuera' ? 'medicion-info fuera-criterio' : 'medicion-info'
          }
        >
          {evaluarMedicion(c, r)}
          {(c.min !== undefined || c.max !== undefined) && ' · Criterio: ' + textoCriterio(c)}
        </strong>
      )}
      {error && (
        <p className="error" role="alert">
          Error: {error}
        </p>
      )}
      {deshabilitado && c.tipo === 'numero' && c.ayuda && <p className="muted">{c.ayuda}</p>}
      {!deshabilitado && (
        <details className="campo-opciones">
          <summary>
            {r && r.estado !== 'valor'
              ? noAplica
                ? 'Marcado: No aplica'
                : 'Marcado: Sin dato'
              : 'Opciones de respuesta'}
          </summary>
          {c.tipo === 'numero' && c.ayuda && <p className="muted">{c.ayuda}</p>}
          <div className="opciones-respuesta">
            {r && r.estado !== 'valor' ? (
              <small>
                <button
                  onClick={() => {
                    setEntrada(null);
                    setError('');
                    cambiar(anterior.current ?? { estado: 'valor', valor: '' });
                  }}
                >
                  Deshacer
                </button>
              </small>
            ) : (
              <>
                <button
                  onClick={() => {
                    setEntrada(null);
                    anterior.current = r;
                    setError('');
                    cambiar({ estado: 'vacio' });
                  }}
                >
                  Sin dato
                </button>
                {c.permiteNoAplica && (
                  <button
                    onClick={() => {
                      setEntrada(null);
                      anterior.current = r;
                      setError('');
                      cambiar({ estado: 'no_aplica' });
                    }}
                  >
                    No aplica
                  </button>
                )}
              </>
            )}
          </div>
        </details>
      )}
      {estado && (
        <small
          role="status"
          className={
            'estado-campo ' +
            (estado.startsWith('Error')
              ? 'error'
              : estado.includes('Pendiente')
                ? 'pendiente'
                : 'recibido')
          }
        >
          {estado}
        </small>
      )}
    </section>
  );
}
