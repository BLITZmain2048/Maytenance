import { textoCriterio } from '../shared/formato.ts';
import { evaluarMedicion } from '../shared/evaluacion.ts';
import { Estado } from './estilo/estado.tsx';
import type { Campo, Respuestas } from '../shared/modelo.ts';
import { rotuloInstancia } from '../shared/multiactividad.ts';
import { textoRespuesta } from '../shared/formato.ts';
import { useId, useRef, useState } from 'react';
import { Icono } from './estilo/icono.tsx';
import type { Detalle } from './detalle.ts';
export function RevisionV2({ detalle: d }: { detalle: Detalle }) {
  const e = d.formulario.esquemaV2!,
    r = d.ejecucion.respuestasV2!;
  return (
    <>
      <section className="revision-paso">
        <h3>Generales</h3>
        {<CamposRevision campos={e.generales} respuestas={r.generales} archivos={d.archivos} />}
      </section>
      {e.actividades.map((a) => (
        <section className="revision-paso" key={a.id}>
          <h3>{a.titulo}</h3>
          {a.instrucciones && <p className="muted">{a.instrucciones}</p>}
          {(r.actividades[a.id] ?? []).map((i) => (
            <article key={i.instanciaId}>
              {a.tipo === 'repetible' && <h4>{rotuloInstancia(a, i)}</h4>}
              <Estado tipo="actividad" valor={i.estado} />
              {i.motivo && <p>Motivo: {i.motivo}</p>}
              {<CamposRevision campos={a.campos} respuestas={i.campos} archivos={d.archivos} />}
            </article>
          ))}
        </section>
      ))}
      <section className="revision-paso">
        <h3>Cierre</h3>
        {<CamposRevision campos={e.cierre} respuestas={r.cierre} archivos={d.archivos} />}
      </section>
    </>
  );
}

export function CamposRevision({
  campos,
  respuestas,
  archivos,
}: {
  campos: Campo[];
  respuestas: Respuestas;
  archivos: Detalle['archivos'];
}) {
  return (
    <dl className="mediciones-revision">
      {campos.map((c) => {
        const respuesta = respuestas[c.id];
        const evaluacion = evaluarMedicion(c, respuesta);
        const ids =
          c.tipo === 'foto' && respuesta?.estado === 'valor' && Array.isArray(respuesta.valor)
            ? respuesta.valor
            : [];
        const recibidas = ids.filter((id) =>
          archivos.some((a) => a.id === id && a.estado === 'recibido'),
        );
        return (
          <div key={c.id}>
            <dt>{c.etiqueta}</dt>
            <dd>
              {recibidas.length ? (
                <Galeria fotos={recibidas} titulo={c.etiqueta} />
              ) : (
                <span>{ids.length ? 'Sin fotos disponibles' : textoRespuesta(c, respuesta)}</span>
              )}
              {recibidas.length > 0 && recibidas.length < ids.length && (
                <p className="muted">
                  Fotos sin recibir o vencidas: {ids.length - recibidas.length}
                </p>
              )}
              {c.tipo === 'numero' && evaluacion !== '—' && (
                <Estado tipo="medicion" valor={evaluacion} />
              )}
              {(evaluacion === 'Fuera' || evaluacion === 'Dentro') && (
                <small className="muted">
                  {evaluacion === 'Fuera' ? 'Fuera del criterio configurado' : 'Criterio'} (
                  {textoCriterio(c)}
                  {c.unidad ? ' ' + c.unidad : ''})
                </small>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Galeria({ fotos, titulo }: { fotos: string[]; titulo: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const origen = useRef<HTMLButtonElement>(null);
  const tituloId = useId();
  const [indice, setIndice] = useState(0);
  const cambiar = (paso: number) => setIndice((i) => (i + paso + fotos.length) % fotos.length);
  return (
    <>
      <div className="galeria-revision">
        {fotos.map((id, i) => (
          <button
            key={id}
            type="button"
            onClick={(e) => {
              origen.current = e.currentTarget;
              setIndice(i);
              dialogo.current?.showModal();
            }}
          >
            <img src={'/api/archivos/' + id} alt="" />
            <span className="con-icono">
              <Icono nombre="foto" /> {titulo} {i + 1}
            </span>
          </button>
        ))}
      </div>
      <dialog
        ref={dialogo}
        className="visor-evidencia"
        aria-labelledby={tituloId}
        onClose={() => origen.current?.focus()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            cambiar(e.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
      >
        <div className="cabecera-panel">
          <h3 id={tituloId} aria-live="polite">
            {titulo} · {indice + 1} de {fotos.length}
          </h3>
          <button type="button" onClick={() => dialogo.current?.close()}>
            Cerrar visor
          </button>
        </div>
        <img src={'/api/archivos/' + fotos[indice]} alt={titulo + ' ' + (indice + 1)} />
        {fotos.length > 1 && (
          <div className="acciones">
            <button type="button" onClick={() => cambiar(-1)}>
              Foto anterior
            </button>
            <button type="button" onClick={() => cambiar(1)}>
              Foto siguiente
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
