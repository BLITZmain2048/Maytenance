import { Herramientas } from './estilo/herramientas.tsx';
import { createPortal } from 'react-dom';
import { Icono } from './estilo/icono.tsx';
import { etiquetaEstadoTrabajo } from '../shared/etiquetas.ts';
import { rotuloInstancia } from '../shared/multiactividad.ts';
import { Estado } from './estilo/estado.tsx';
import { CamposRevision, RevisionV2 } from './revision-v2.tsx';
import { etiquetaEnumeracion } from '../shared/etiquetas.ts';
import { formatearDuracion } from '../shared/tiempos.ts';
import { nombrePublicacion } from '../shared/etiquetas.ts';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { VisorPdf } from './visor-pdf.tsx';
import { api } from './api.ts';
import { Dato, Mensaje } from './componentes.tsx';
import type { Orden } from '../shared/modelo.ts';
import type { Detalle } from './detalle.ts';
import { Vencimiento } from './vencimiento.tsx';
export function Ordenes({ panel }: { panel: HTMLElement | null }) {
  const [ordenes, setOrdenes] = useState<(Orden & { creada_en: string })[]>([]);
  const [tecnicos, setTecnicos] = useState<{ id: string; nombre: string }[]>([]);
  const [publicaciones, setPublicaciones] = useState<
    {
      id: string;
      nombre: string;
      plantillaVersion: number;
      formularioVersion: number;
      vinculacionVersion: number;
    }[]
  >([]);
  const [nuevo, setNuevo] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [cargado, setCargado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [seleccion, setSeleccion] = useState('');
  const [seguimiento, setSeguimiento] = useState<Detalle | null>(null);
  const nuevaRef = useRef<HTMLButtonElement>(null);
  const visibles = ordenes.filter((o) => !filtro || o.estado_trabajo === filtro);
  const orden = visibles.find((o) => o.id === seleccion) ?? visibles[0];
  const id = orden?.id;
  const estados = [...new Set(ordenes.map((o) => o.estado_trabajo))];
  const tecnico = tecnicos.find((t) => t.id === orden?.tecnico_id);
  const publicacion = publicaciones.find((p) => p.id === orden?.publicacion_id);
  const ubicacion = [
    ...new Set([orden?.planta, orden?.ubicacion].map((v) => v?.trim()).filter(Boolean)),
  ].join(' · ');
  const detalle = seguimiento?.orden.id === id ? seguimiento : null;
  const actividades =
    detalle?.formulario.esquemaV2?.actividades
      .flatMap(
        (a) => detalle.ejecucion.respuestasV2?.actividades[a.id]?.map((i) => ({ a, i })) ?? [],
      )
      .filter(({ i }) => i.estado) ?? [];

  useEffect(() => {
    if (!id) return;
    let vigente = true;
    api('/ing/ordenes/' + id)
      .then((d) => {
        if (vigente) setSeguimiento(d);
      })
      .catch((e) => {
        if (vigente) setMensaje(e.message);
      });
    return () => {
      vigente = false;
    };
  }, [id]);

  function abrirNueva() {
    setMensaje('');
    setNuevo(true);
  }
  function cerrarNueva() {
    setMensaje('');
    setNuevo(false);
    nuevaRef.current?.focus();
  }
  const nav = useNavigate();
  async function cargar() {
    try {
      const [o, t, p] = await Promise.all([
        api('/ing/ordenes'),
        api('/ing/tecnicos'),
        api('/ing/publicaciones'),
      ]);
      setOrdenes(o.ordenes);
      setTecnicos(t.tecnicos);
      setPublicaciones(p.publicaciones);
      setCargado(true);
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  useEffect(() => {
    void cargar();
  }, []);
  async function crear(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setOcupado(true);
    setMensaje('');
    try {
      const r = await api('/ing/ordenes', {
        ...d,
        duracion_prevista_min: Number(d.duracion_prevista_min),
        inicio_previsto: new Date(String(d.inicio_previsto)).toISOString(),
        fin_previsto: new Date(String(d.fin_previsto)).toISOString(),
      });
      if (r.advertencias?.length) window.alert(r.advertencias.join('\n'));
      nav('/ing/ordenes/' + r.id);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <Herramientas>
        <button
          ref={nuevaRef}
          className="herramienta"
          onClick={nuevo ? cerrarNueva : abrirNueva}
          aria-expanded={nuevo}
          aria-controls={nuevo ? 'form-nueva-ot' : undefined}
        >
          <Icono nombre={nuevo ? 'cerrar' : 'orden'} /> {nuevo ? 'Cancelar' : 'Nueva OT'}
        </button>
        {nuevo && (
          <button className="herramienta" type="submit" form="form-nueva-ot" disabled={ocupado}>
            <Icono nombre="publicar" /> Crear y asignar OT
          </button>
        )}
      </Herramientas>
      {nuevo ? (
        <form
          id="form-nueva-ot"
          className="panel form-orden"
          aria-labelledby="nueva-orden"
          onSubmit={crear}
        >
          <h2 id="nueva-orden">Nueva OT</h2>
          <Mensaje texto={mensaje} />
          <fieldset>
            <legend>Identificación y ubicación</legend>
            <div className="campos-grupo">
              {['Código', 'Título', 'Equipo', 'Ubicación'].map((label, i) => (
                <Dato key={label} nombre={label}>
                  <input name={['codigo', 'titulo', 'equipo', 'ubicacion'][i]} required />
                </Dato>
              ))}
              {[
                ['Cliente', 'cliente'],
                ['Planta', 'planta'],
                ['Equipos de portada', 'equipos'],
              ].map(([label, name]) => (
                <Dato key={name} nombre={label}>
                  <input name={name} />
                </Dato>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Asignación y publicación</legend>
            <div className="campos-grupo">
              <Dato nombre="Técnico">
                <select name="tecnico_id" required>
                  <option value="">Selecciona técnico</option>
                  {tecnicos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </Dato>
              <div className="publicacion-nueva">
                <Dato nombre="Publicación">
                  <select name="publicacion_id" required>
                    <option value="">Selecciona publicación</option>
                    {publicaciones.map((p) => (
                      <option key={p.id} value={p.id}>
                        {nombrePublicacion(p)}
                      </option>
                    ))}
                  </select>
                </Dato>
              </div>
              <Dato nombre="Responsable de revisión">
                <input name="responsable_revision" />
              </Dato>
            </div>
          </fieldset>
          <fieldset>
            <legend>Programación</legend>
            <div className="campos-grupo programacion">
              <Dato nombre="Inicio previsto">
                <input
                  type="datetime-local"
                  name="inicio_previsto"
                  required
                  defaultValue={fechaLocal()}
                />
              </Dato>
              <Dato nombre="Fin previsto">
                <input
                  type="datetime-local"
                  name="fin_previsto"
                  required
                  defaultValue={fechaLocal(3600000)}
                />
              </Dato>
              <Dato nombre="Duración prevista (min)">
                <input
                  type="number"
                  name="duracion_prevista_min"
                  min={0}
                  defaultValue={60}
                  required
                />
              </Dato>
            </div>
          </fieldset>
        </form>
      ) : (
        <section className="panel registro-ordenes" aria-labelledby="registro-ordenes">
          <div className="cabecera-panel">
            <div>
              <h2 id="registro-ordenes">Registro de órdenes</h2>
              <p className="muted">
                {visibles.length} de {ordenes.length} órdenes
              </p>
            </div>
            <Dato nombre="Estado">
              <select
                value={filtro}
                onChange={(e) => {
                  setFiltro(e.target.value);
                  setMensaje('');
                }}
              >
                <option value="">Todos los estados</option>
                {estados.map((e) => (
                  <option key={e} value={e}>
                    {etiquetaEstadoTrabajo(e)}
                  </option>
                ))}
              </select>
            </Dato>
          </div>
          <Mensaje texto={mensaje} />
          {!cargado && !mensaje && <p role="status">Cargando órdenes…</p>}
          {cargado &&
            (visibles.length ? (
              <div className="tabla-scroll">
                <table aria-labelledby="registro-ordenes">
                  <thead>
                    <tr>
                      {['Orden', 'Trabajo', 'Técnico', 'Estado', 'Vence', 'Emisión'].map((t) => (
                        <th key={t} scope="col">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((o) => (
                      <tr
                        key={o.id}
                        data-seleccionada={o.id === id}
                        onClick={() => {
                          setSeleccion(o.id);
                          setMensaje('');
                        }}
                      >
                        <td data-columna="Orden">
                          <button
                            type="button"
                            className="seleccionar-orden mono"
                            aria-pressed={o.id === id}
                          >
                            {o.codigo}
                          </button>
                        </td>
                        <td data-columna="Trabajo">{o.titulo}</td>
                        <td data-columna="Técnico">
                          {tecnicos.find((t) => t.id === o.tecnico_id)?.nombre ??
                            'Sin técnico activo'}
                        </td>
                        <td data-columna="Estado">
                          <Estado tipo="orden" valor={o.estado_trabajo} />
                        </td>
                        <td data-columna="Vence" className="fecha-tabla">
                          {o.vence_en ? fechaRegistro(o.vence_en) : 'Sin vencimiento'}
                        </td>
                        <td data-columna="Emisión" className="fecha-tabla">
                          {fechaRegistro(o.creada_en)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="vacio">
                <p>
                  {filtro
                    ? 'No hay órdenes con este estado.'
                    : 'Crea una orden para asignar trabajo en terreno.'}
                </p>
                {filtro && (
                  <button className="herramienta" onClick={() => setFiltro('')}>
                    <Icono nombre="formulario" /> Ver todas
                  </button>
                )}
              </div>
            ))}
          {orden && (
            <a href="#propiedades-orden" className="boton enlace-propiedades">
              Ver propiedades de {orden.codigo}
            </a>
          )}
          {orden && (
            <section className="seguimiento-orden">
              <div className="cabecera-panel">
                <div>
                  <h2>
                    Seguimiento de <span className="mono">{orden.codigo}</span>
                  </h2>
                  {publicacion && <p className="muted">{publicacion.nombre}</p>}
                </div>
              </div>
              {actividades.length ? (
                <div
                  className="tabla-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Actividades registradas"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Actividad</th>
                        <th>Estado</th>
                        <th className="numero">Evidencias</th>
                      </tr>
                    </thead>
                    <tbody>
                      {actividades.map(({ a, i }) => (
                        <tr key={i.instanciaId}>
                          <td>
                            {a.titulo}
                            {a.tipo === 'repetible' && ' · ' + rotuloInstancia(a, i)}
                          </td>
                          <td>
                            <Estado tipo="actividad" valor={i.estado} />
                          </td>
                          <td className="numero">
                            {detalle?.archivos.filter(
                              (f) => f.estado === 'recibido' && f.instancia_id === i.instanciaId,
                            ).length ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                detalle && (
                  <p className="muted">Aún no hay actividades registradas para esta orden.</p>
                )
              )}
            </section>
          )}
        </section>
      )}
      {panel &&
        orden &&
        !nuevo &&
        createPortal(
          <div className="contenido-propiedades">
            <div className="cabecera-panel">
              <span className="mono">{orden.codigo}</span>
              <Estado tipo="orden" valor={orden.estado_trabajo} />
            </div>
            <h2>{orden.titulo}</h2>
            <dl>
              <div>
                <dt>Técnico asignado</dt>
                <dd>{tecnico?.nombre ?? 'Sin técnico activo'}</dd>
              </div>
              {ubicacion && (
                <div>
                  <dt>Ubicación</dt>
                  <dd>{ubicacion}</dd>
                </div>
              )}
              <div>
                <dt>Duración prevista</dt>
                <dd>{formatearDuracion(orden.duracion_prevista_min)}</dd>
              </div>
              <div>
                <dt>Publicación</dt>
                <dd>{publicacion ? nombrePublicacion(publicacion) : 'No disponible'}</dd>
              </div>
              <div>
                <dt>Vencimiento</dt>
                <dd>
                  <Vencimiento fecha={orden.vence_en} />
                </dd>
              </div>
            </dl>
            <form
              key={orden.id + orden.tecnico_id}
              className="grupo-propiedades"
              onSubmit={async (e) => {
                e.preventDefault();
                setOcupado(true);
                try {
                  await api(
                    '/ing/ordenes/' + orden.id + '/reasignar',
                    Object.fromEntries(new FormData(e.currentTarget)),
                  );
                  setMensaje('OT reasignada');
                  await cargar();
                } catch (error) {
                  setMensaje((error as Error).message);
                } finally {
                  setOcupado(false);
                }
              }}
            >
              <Dato nombre={'Reasignar ' + orden.codigo}>
                <select name="tecnico_id" defaultValue="" required>
                  <option value="">Selecciona otro técnico</option>
                  {tecnicos
                    .filter((t) => t.id !== orden.tecnico_id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                </select>
              </Dato>
              <button disabled={ocupado || !tecnicos.some((t) => t.id !== orden.tecnico_id)}>
                Reasignar OT
              </button>
            </form>
            <div className="grupo-propiedades">
              <NavLink className="boton" to={'/ing/ordenes/' + orden.id}>
                <Icono nombre="vista-previa" /> Abrir revisión
              </NavLink>
            </div>
          </div>,
          panel,
        )}
    </>
  );
}

const formatoFechaRegistro = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const fechaRegistro = (fecha: string) => formatoFechaRegistro.format(new Date(fecha));
function fechaLocal(desfase = 0) {
  const fecha = new Date(Date.now() + desfase);
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function Revision({ id }: { id: string }) {
  const [d, setD] = useState<Detalle | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [advertencias, setAdvertencias] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  async function cargar() {
    try {
      setD(await api('/ing/ordenes/' + id));
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  useEffect(() => {
    void cargar();
  }, [id]);
  async function generar() {
    setOcupado(true);
    try {
      const r = await api('/ing/ordenes/' + id + '/informes', { confirmarAdvertencias: confirmar });
      setAdvertencias(r.advertencias);
      setMensaje('PDF generado y guardado');
      await cargar();
    } catch (e) {
      const err = e as Error & { advertencias?: string[] };
      setMensaje(err.message);
      setAdvertencias(err.advertencias ?? []);
    } finally {
      setOcupado(false);
    }
  }
  const instancias = Object.values(d?.ejecucion.respuestasV2?.actividades ?? {}).flat();
  const realizadas = instancias.filter((i) => i.estado === 'realizada').length;
  const noRealizadas = instancias.filter((i) => i.estado === 'no_realizada').length;
  const noAplica = instancias.filter((i) => i.estado === 'no_aplica').length;
  const pendientes = instancias.length - realizadas - noRealizadas - noAplica;
  return (
    <section className="revision-orden">
      <Mensaje texto={mensaje} />
      {!d && !mensaje && <p role="status">Cargando revisión…</p>}
      {d && (
        <>
          <Herramientas>
            <button
              className="herramienta"
              disabled={!d.ejecucion.entregada_en || ocupado}
              onClick={() => void generar()}
            >
              <Icono nombre="informe" /> {ocupado ? 'Generando…' : 'Generar PDF'}
            </button>
            <a
              className="boton herramienta"
              href={'/api/ing/ordenes/' + id + '/respaldo.zip'}
              download
              onClick={(e) => {
                if (
                  d.estadoEnvio !== 'completo' &&
                  !window.confirm(
                    'Respaldo parcial: faltan evidencias. ¿Descargar las disponibles?',
                  )
                )
                  e.preventDefault();
              }}
            >
              <Icono nombre="descargar" /> Descargar respaldo ZIP
            </a>
          </Herramientas>
          <section className="panel revision-cabecera">
            <div className="cabecera-panel">
              <div>
                <span className="mono">{d.orden.codigo}</span>
                <h2>{d.orden.titulo}</h2>
                <p className="muted">
                  {[d.orden.equipo, d.orden.planta, d.orden.ubicacion].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="acciones">
                <a className="boton herramienta" href="#historial-informes">
                  <Icono nombre="informe" /> Historial de versiones
                </a>
              </div>
            </div>
            <dl className="resumen-revision">
              <div>
                <dt>Trabajo</dt>
                <dd>
                  <Estado tipo="orden" valor={d.orden.estado_trabajo} />
                </dd>
              </div>
              <div>
                <dt>Envío</dt>
                <dd>
                  <Estado tipo="envio" valor={d.estadoEnvio} />
                </dd>
              </div>
              <div>
                <dt>Tiempos</dt>
                <dd>
                  Previsto {formatearDuracion(d.orden.duracion_prevista_min)} · Activo{' '}
                  {formatearDuracion(d.tiempos.activoMin)} · Espera{' '}
                  {formatearDuracion(d.tiempos.esperaMin)}
                </dd>
              </div>
              <div>
                <dt>Vencimiento</dt>
                <dd>
                  <Vencimiento fecha={d.vence_en} />
                </dd>
              </div>
            </dl>
            {d.formulario.nativaV2 && (
              <p className="resumen-actividades">
                Actividades: {realizadas} {realizadas === 1 ? 'realizada' : 'realizadas'} ·{' '}
                {noRealizadas} {noRealizadas === 1 ? 'no realizada' : 'no realizadas'} · {noAplica}{' '}
                no aplica
                {pendientes > 0 &&
                  ' · ' + pendientes + (pendientes === 1 ? ' pendiente' : ' pendientes')}
              </p>
            )}
            <p className="muted">
              Publicación · {nombrePublicacion(d.publicacion)} ·{' '}
              {d.archivos.filter((a) => a.estado === 'recibido').length} evidencias recibidas
            </p>
            {(d.orden.cliente || d.orden.equipos || d.orden.responsable_revision) && (
              <p>
                {[d.orden.cliente, d.orden.equipos, d.orden.responsable_revision]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
            {d.estadoEnvio !== 'completo' && (
              <p className="aviso advertencia">
                El respaldo será parcial: faltan evidencias por recibir.
              </p>
            )}
          </section>
          {d.formulario.nativaV2 ? (
            <RevisionV2 detalle={d} />
          ) : (
            d.formulario.esquema.pasos.map((p) => (
              <section className="revision-paso" key={p.id}>
                <h3>{p.titulo}</h3>
                <CamposRevision
                  campos={p.campos}
                  respuestas={d.ejecucion.respuestas}
                  archivos={d.archivos}
                />
              </section>
            ))
          )}
          {d.ejecucion.observaciones && (
            <section className="revision-paso">
              <h3>Observaciones del trabajo</h3>
              <p>{d.ejecucion.observaciones}</p>
            </section>
          )}
          {d.eventos.length > 0 && (
            <details className="panel">
              <summary>Eventos de trabajo</summary>
              <ul>
                {d.eventos.map((e, i) => (
                  <li key={i}>
                    {etiquetaEnumeracion(e.tipo)} · {e.motivo} ·{' '}
                    {new Date(e.ocurrido_en).toLocaleString('es-CL')}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {advertencias.length > 0 && (
            <div className="aviso">
              <ul>
                {advertencias.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <label>
                <input
                  type="checkbox"
                  checked={confirmar}
                  onChange={(e) => setConfirmar(e.target.checked)}
                />{' '}
                Confirmo generar con estas advertencias y anexos
              </label>
            </div>
          )}
          <section className="panel historial-informes" id="historial-informes" tabIndex={-1}>
            <div className="cabecera-panel">
              <h2>Historial de versiones</h2>
            </div>
            {d.informes.length ? (
              <div className="tabla-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Versión</th>
                      <th>Emisión</th>
                      <th>Responsables</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.informes.map((i, indice) => (
                      <tr key={i.id}>
                        <td className="numero">{i.version}</td>
                        <td>{fechaRegistro(i.generado_en)}</td>
                        <td>
                          Elaboró: {i.elaboro}
                          <br />
                          Revisó: {i.reviso}
                          {i.aprobo && (
                            <>
                              <br />
                              Aprobó: {i.aprobo}
                            </>
                          )}
                        </td>
                        <td>
                          <Estado
                            tipo="registro"
                            valor={i.aprobado_en ? 'Aprobada' : 'Pendiente'}
                          />
                          {i.aprobado_en && <small>{fechaRegistro(i.aprobado_en)}</small>}
                        </td>
                        <td>
                          <div className="acciones">
                            <a
                              className="boton herramienta"
                              download="informe.pdf"
                              href={'/api/archivos/' + i.archivo_id}
                            >
                              <Icono nombre="descargar" />{' '}
                              {indice ? 'Descargar PDF v' + i.version : 'Descargar PDF'}
                            </a>
                            {!i.aprobado_en && (
                              <button
                                className="herramienta"
                                disabled={ocupado}
                                onClick={async () => {
                                  setOcupado(true);
                                  try {
                                    await api('/ing/informes/' + i.id + '/aprobar', {});
                                    await cargar();
                                  } catch (e) {
                                    setMensaje((e as Error).message);
                                  } finally {
                                    setOcupado(false);
                                  }
                                }}
                              >
                                <Icono nombre="aprobado" /> Aprobar informe
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>
                {d.ejecucion.entregada_en
                  ? 'Genera el PDF para registrar la primera versión.'
                  : 'El informe estará disponible cuando el técnico entregue la orden.'}
              </p>
            )}
          </section>
          {d.informes[0] && (
            <div className="preview-pdf">
              <p>Informe · {nombrePublicacion(d.publicacion)}</p>
              {d.informes[0].advertencias.map((a) => (
                <p className="aviso" key={a}>
                  {a}
                </p>
              ))}
              <VisorPdf
                titulo="Informe generado"
                url={'/api/archivos/' + d.informes[0].archivo_id}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function Informes() {
  const [informes, setInformes] = useState<
    { id: string; archivo_id: string; codigo: string; titulo: string }[]
  >([]);
  const [mensaje, setMensaje] = useState('');
  useEffect(() => {
    api('/ing/informes')
      .then((d) => setInformes(d.informes))
      .catch((e) => setMensaje(e.message));
  }, []);
  return (
    <section className="panel">
      <h2>Registro de informes</h2>
      <Mensaje texto={mensaje} />
      {informes.length ? (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Orden</th>
                <th>Informe</th>
              </tr>
            </thead>
            <tbody>
              {informes.map((i) => (
                <tr key={i.id}>
                  <td>
                    <span className="mono">{i.codigo}</span> · {i.titulo}
                  </td>
                  <td>
                    <a
                      className="boton"
                      download="informe.pdf"
                      href={'/api/archivos/' + i.archivo_id}
                    >
                      <Icono nombre="descargar" /> Descargar PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !mensaje && (
          <div className="vacio">
            <p>Los informes aparecen aquí cuando generas el PDF desde una OT entregada.</p>
            <NavLink className="boton" to="/ing/ordenes">
              Consultar órdenes
            </NavLink>
          </div>
        )
      )}
    </section>
  );
}
