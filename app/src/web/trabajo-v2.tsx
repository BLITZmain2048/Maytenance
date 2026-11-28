import { avanceV2 } from '../shared/avance.ts';
import { etiquetaEstadoActividad } from '../shared/etiquetas.ts';
import { useEffect, useRef, useState } from 'react';
import { Estado } from './estilo/estado.tsx';
import { Icono } from './estilo/icono.tsx';
import { CabeceraOrden, PieTerreno } from './estilo/orden-terreno.tsx';
import { useConexion } from './estilo/conexion.ts';
import type { Campo, InstanciaActividad, Respuesta, RespuestasV2 } from '../shared/modelo.ts';
import {
  aplicarOperacionInstancia,
  rotuloInstancia,
  validarRespuestasV2,
  type OperacionInstancia,
} from '../shared/multiactividad.ts';
import { CampoEntrada } from './campo-entrada.tsx';
import type { Detalle } from './detalle.ts';
import { local, reducirFoto, sha256, type BorradorLocal, type FotoLocal } from './local.ts';
import { uuidLocal } from './crypto-local.ts';
import { operacion, colaUsuario, avisarCola, sincronizadorUsuario } from './cola.ts';
import type { Operacion } from './sincronizador.ts';
export function TrabajoV2({ inicial: d, usuarioId }: { inicial: Detalle; usuarioId: string }) {
  const e = d.formulario.esquemaV2!,
    id = d.orden.id,
    clave = usuarioId + ':' + id;
  const [eventos, setEventos] = useState(d.eventos),
    [motivoEvento, setMotivoEvento] = useState('');
  const [r, setR] = useState(d.ejecucion.respuestasV2!);
  const actual = useRef(r);
  const revision = useRef(d.ejecucion.revision);
  const serie = useRef(Promise.resolve());
  const [lista, setLista] = useState(true),
    [pagina, setPagina] = useState(0),
    [mensaje, setMensaje] = useState(''),
    [revisar, setRevisar] = useState(false),
    [terminada, setTerminada] = useState(!!d.ejecucion.entregada_en);
  const [ops, setOps] = useState<Operacion[]>([]),
    [urls, setUrls] = useState<Record<string, string>>({});
  const urlsRef = useRef<Record<string, string>>({});
  const gestor = sincronizadorUsuario(usuarioId);
  const conectado = useConexion();
  const entregando = useRef(false);
  useEffect(() => {
    let viva = true;
    async function estado() {
      if (viva) setOps((await colaUsuario(usuarioId)).filter((o) => o.orden === id));
    }
    void (async () => {
      const b = await local.leer<BorradorLocal>('borradores', clave);
      if (b?.respuestasV2 && (b.pendiente || !navigator.onLine)) {
        actual.current = b.respuestasV2;
        setR(b.respuestasV2);
        setTerminada(!!b.terminada);
      }
      for (const f of await local.listar<FotoLocal>('fotos'))
        if (f.propietario === usuarioId && f.orden === id)
          urlsRef.current[f.id] = URL.createObjectURL(f.blob);
      setUrls({ ...urlsRef.current });
      await estado();
    })();
    addEventListener('bitacora-cola', estado);
    return () => {
      viva = false;
      removeEventListener('bitacora-cola', estado);
      Object.values(urlsRef.current).forEach(URL.revokeObjectURL);
    };
  }, [id]);
  function snapshot(n: RespuestasV2): BorradorLocal {
    return {
      respuestas: {},
      respuestasV2: n,
      revision: revision.current,
      pendiente: true,
      terminada,
    };
  }
  function guardar(n: RespuestasV2, body: object, instancia = false, campo?: string) {
    actual.current = n;
    setR(n);
    const op = operacion(
      usuarioId,
      id,
      'respuestas',
      {
        ruta: '/tec/ordenes/' + id + '/v2/' + (instancia ? 'instancias' : 'respuestas'),
        method: instancia ? 'POST' : 'PUT',
        body: { revisionBase: revision.current, ...body },
      },
      campo,
    );
    serie.current = serie.current.then(async () => {
      await local.editar(clave, snapshot(n), op);
      avisarCola();
    });
    void serie.current.catch((e) => setMensaje(e.message));
  }
  function instancia(op: OperacionInstancia) {
    try {
      guardar(
        aplicarOperacionInstancia(e, actual.current, op).respuestas,
        op,
        true,
        op.instanciaId,
      );
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  function cambiar(
    actividadId: string,
    i: InstanciaActividad | undefined,
    cambios: {
      campoId?: string;
      respuesta?: Respuesta;
      estado?: InstanciaActividad['estado'];
      motivo?: string;
    },
  ) {
    const n = structuredClone(actual.current);
    const destino = i
      ? n.actividades[actividadId].find((x) => x.instanciaId === i.instanciaId)!
      : undefined;
    if (cambios.campoId && cambios.respuesta)
      (destino ? destino.campos : actividadId === 'generales' ? n.generales : n.cierre)[
        cambios.campoId
      ] = cambios.respuesta;
    if (destino && cambios.estado) destino.estado = cambios.estado;
    if (destino && cambios.motivo !== undefined) destino.motivo = cambios.motivo;
    guardar(
      n,
      { actividadId, instanciaId: i?.instanciaId, ...cambios },
      false,
      i?.instanciaId ?? actividadId,
    );
  }
  async function foto(
    actividadId: string,
    i: InstanciaActividad | undefined,
    c: Campo,
    file: File,
    reemplazar?: string,
  ) {
    try {
      const blob = await reducirFoto(file),
        fid = uuidLocal();
      const prev = i
        ? actual.current.actividades[actividadId].find((x) => x.instanciaId === i.instanciaId)!
            .campos[c.id]
        : (actividadId === 'generales' ? actual.current.generales : actual.current.cierre)[c.id];
      const ids = prev?.estado === 'valor' && Array.isArray(prev.valor) ? [...prev.valor] : [];
      const indice = reemplazar ? ids.indexOf(reemplazar) : ids.length;
      if (reemplazar) ids[indice] = fid;
      else ids.push(fid);
      const f: FotoLocal = {
        id: fid,
        blob,
        orden: id,
        campo: c.id,
        indice,
        sha256: await sha256(blob),
        recibida: false,
        propietario: usuarioId,
      };
      urlsRef.current[fid] = URL.createObjectURL(blob);
      setUrls({ ...urlsRef.current });
      // Conserva blob y referencia antes de hacer visible la operación de subida.
      await local.guardar('fotos', usuarioId + ':' + fid, f);
      cambiar(actividadId, i, { campoId: c.id, respuesta: { estado: 'valor', valor: ids } });
      const q = new URLSearchParams({
        orden: id,
        actividad: actividadId,
        instancia: i?.instanciaId ?? '',
        campo: c.id,
        indice: String(indice),
        sha256: f.sha256,
      });
      const op = operacion(
        usuarioId,
        id,
        'foto',
        { ruta: '/tec/archivos/' + fid + '?' + q, method: 'PUT', fotoId: fid },
        i?.instanciaId ?? actividadId,
      );
      serie.current = serie.current.then(async () => {
        await local.guardar('cola', op.opId, op);
        avisarCola();
      });
      await serie.current;
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  async function evento(tipo: string) {
    if (['pausa', 'impedimento'].includes(tipo) && !motivoEvento.trim()) {
      setMensaje('Indica el motivo de la pausa');
      return;
    }
    const ocurridoEn = new Date().toISOString();
    const op = operacion(usuarioId, id, 'evento', {
      ruta: '/tec/ordenes/' + id + '/eventos',
      method: 'POST',
      body: { tipo, motivo: motivoEvento, ocurridoEn },
    });
    const nuevos = [...eventos, { tipo, motivo: motivoEvento, ocurrido_en: ocurridoEn }];
    await local.guardar('cola', op.opId, op);
    await local.guardar('borradores', 'detalle:' + clave, { ...d, eventos: nuevos });
    setEventos(nuevos);
    avisarCola();
  }
  const paginas = [
    ...(e.generales.length ? [{ id: 'generales', titulo: 'Generales', campos: e.generales }] : []),
    ...e.actividades,
    ...(e.cierre.length ? [{ id: 'cierre', titulo: 'Cierre', campos: e.cierre }] : []),
  ];
  const p = paginas[pagina];
  function abrir(n: number, instanciaId?: string) {
    setPagina(n);
    setLista(false);
    requestAnimationFrame(() => {
      document.getElementById(instanciaId ? 'instancia-' + instanciaId : 'actividad')?.focus();
    });
  }
  function revisarEntrega() {
    setRevisar(true);
    requestAnimationFrame(() => document.getElementById('omisiones-v2')?.focus());
  }
  const actividad = e.actividades.find((a) => a.id === p.id);
  const faltantes = validarRespuestasV2(e, r);
  const nombresGrupos = [
    'Generales',
    'Cierre',
    ...e.actividades.flatMap((a) => [
      a.titulo,
      ...(r.actividades[a.id] ?? []).map((i) =>
        a.tipo === 'fija' ? a.titulo : rotuloInstancia(a, i) + ' · ' + a.titulo,
      ),
    ]),
  ].sort((a, b) => b.length - a.length);
  const omisiones = new Map<string, string[]>();
  for (const f of faltantes) {
    const grupo =
      nombresGrupos.find((g) => f.startsWith(g + ':') || f.startsWith(g + ' ·')) ?? 'Formulario';
    omisiones.set(grupo, [...(omisiones.get(grupo) ?? []), f]);
  }
  const { hechas: completas, total } = avanceV2(e, r);
  const errorEnvio = ops.find((o) => o.ultimoError)?.ultimoError;
  const estadoEnvio = errorEnvio
    ? 'Error de envío: ' + errorEnvio
    : ops.length
      ? 'Guardado en este equipo · Pendiente de envío (' + ops.length + ')'
      : conectado
        ? 'Recibido en servidor'
        : 'Guardado en este equipo';

  function estadoTarjeta(campo: string) {
    const pendientes = ops.filter((o) => o.campo === campo);
    return pendientes.some((o) => o.ultimoError)
      ? 'Error de envío · Reintentar'
      : pendientes.length
        ? 'Guardado en este equipo · Pendiente de envío'
        : 'Recibido en servidor';
  }
  function campos(valores: Record<string, Respuesta>, i?: InstanciaActividad) {
    return p.campos.map((c) => (
      <CampoEntrada
        key={(i?.instanciaId ?? p.id) + c.id}
        campo={{ ...c, id: (i?.instanciaId ?? p.id) + '-' + c.id }}
        respuesta={valores[c.id]}
        deshabilitado={terminada}
        cambiar={(respuesta) => cambiar(p.id, i, { campoId: c.id, respuesta })}
        foto={(f, reemplazar) => foto(p.id, i, c, f, reemplazar)}
        urlFoto={(fid) => urls[fid] ?? '/api/archivos/' + fid}
        estado={!i && valores[c.id] ? estadoTarjeta(p.id) : undefined}
      />
    ));
  }
  async function entregar() {
    if (entregando.current) return;
    entregando.current = true;
    try {
      await serie.current;
      const op = operacion(usuarioId, id, 'entrega', {
        ruta: '/tec/ordenes/' + id + '/entregar',
        method: 'POST',
        body: {},
      });
      await local.editar(clave, { ...snapshot(actual.current), terminada: true }, op);
      setTerminada(true);
      avisarCola();
      requestAnimationFrame(() => document.getElementById('entregada')?.focus());
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      entregando.current = false;
    }
  }
  return (
    <section className="trabajo-v2">
      <CabeceraOrden
        orden={d.orden}
        detalle={!lista && !revisar ? 'Paso ' + (pagina + 1) + ' de ' + paginas.length : undefined}
      />
      {!terminada && (
        <nav className="pestanas-terreno" aria-label="Orden de trabajo">
          <button
            aria-current={lista && !revisar ? 'page' : undefined}
            onClick={() => {
              setLista(true);
              setRevisar(false);
            }}
          >
            <Icono nombre="formulario" /> Lista de actividades
          </button>
          <button aria-current={revisar ? 'page' : undefined} onClick={revisarEntrega}>
            <Icono nombre="informe" /> Revisar y entregar
          </button>
        </nav>
      )}
      <div className="terreno-contenido">
        {mensaje && (
          <p className="aviso error" role="alert">
            {mensaje}
          </p>
        )}
        {terminada ? (
          <section className="aviso exito">
            <h2 id="entregada" tabIndex={-1}>
              Trabajo entregado
            </h2>
            <p>
              {ops.length
                ? 'Terminada en terreno. Mantén la app abierta para enviar.'
                : 'La ejecución quedó disponible para revisión de ingeniería.'}
            </p>
          </section>
        ) : (
          <>
            {lista && !revisar && (
              <div className="avance">
                <span>
                  Avance: {completas} / {total} actividades
                </span>
                <progress aria-label="Avance del trabajo" value={completas} max={total || 1} />
              </div>
            )}
            {lista &&
              !revisar &&
              (!eventos.length ? (
                <button className="primary full" onClick={() => void evento('inicio')}>
                  Iniciar trabajo
                </button>
              ) : (
                <details>
                  <summary>Pausa o impedimento</summary>
                  <label>
                    Motivo de pausa
                    <textarea
                      value={motivoEvento}
                      onChange={(ev) => setMotivoEvento(ev.target.value)}
                    />
                  </label>
                  <div className="acciones">
                    <button onClick={() => void evento('pausa')}>Registrar pausa</button>
                    <button onClick={() => void evento('impedimento')}>
                      Registrar impedimento
                    </button>
                    <button onClick={() => void evento('reanudacion')}>Reanudar</button>
                  </div>
                </details>
              ))}
            {!revisar &&
              (lista ? (
                <nav className="lista-actividades" aria-label="Actividades">
                  {paginas.map((a, n) => {
                    const def = e.actividades.find((x) => x.id === a.id);
                    const instancias = r.actividades[a.id] ?? [];
                    const repetible = def?.tipo === 'repetible';
                    const estado = instancias[0]?.estado;
                    return (
                      <div key={a.id}>
                        <button
                          className={def ? 'fila-actividad' : 'fila-actividad fila-seccion'}
                          onClick={() => abrir(n)}
                        >
                          {def && (
                            <span className="numero-actividad">
                              {e.actividades.indexOf(def) + 1}
                            </span>
                          )}
                          <strong>{a.titulo}</strong>
                          {!repetible && def && <Estado tipo="actividad" valor={estado} />}
                        </button>
                        {repetible && (
                          <div className="subfilas">
                            {instancias.map((i) => (
                              <button
                                className="fila-actividad"
                                key={i.instanciaId}
                                onClick={() => abrir(n, i.instanciaId)}
                              >
                                <span>{rotuloInstancia(def!, i)}</span>
                                <Estado tipo="actividad" valor={i.estado} />
                              </button>
                            ))}
                            <button
                              className="fila-actividad agregar-instancia"
                              disabled={instancias.length >= (def?.repeticion?.max ?? Infinity)}
                              onClick={() =>
                                instancia({
                                  tipo: 'agregar',
                                  actividadId: a.id,
                                  instanciaId: uuidLocal(),
                                })
                              }
                            >
                              + Agregar{' '}
                              {def?.repeticion?.rotulo
                                .replaceAll('{n}', '')
                                .trim()
                                .toLocaleLowerCase('es')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              ) : (
                <>
                  <h2 id="actividad" tabIndex={-1}>
                    {p.titulo}
                  </h2>
                  {actividad ? (
                    <>
                      {actividad.instrucciones && <p>{actividad.instrucciones}</p>}
                      {(r.actividades[p.id] ?? []).map((i) => (
                        <article
                          className="actividad-cuerpo"
                          tabIndex={-1}
                          id={'instancia-' + i.instanciaId}
                          key={i.instanciaId}
                        >
                          {actividad.tipo === 'repetible' && (
                            <h3>{rotuloInstancia(actividad, i)}</h3>
                          )}
                          <fieldset>
                            <legend>Estado de la actividad</legend>
                            <div className="segmentos">
                              {(
                                [
                                  'realizada',
                                  'no_realizada',
                                  ...(actividad.permiteNoAplica ? ['no_aplica'] : []),
                                ] as const
                              ).map((estado) => (
                                <button
                                  className={'estado-' + estado}
                                  aria-label={etiquetaEstadoActividad(estado)}
                                  aria-pressed={i.estado === estado}
                                  key={estado}
                                  onClick={() =>
                                    cambiar(p.id, i, {
                                      estado: estado as InstanciaActividad['estado'],
                                    })
                                  }
                                >
                                  {etiquetaEstadoActividad(estado)}
                                </button>
                              ))}
                            </div>
                          </fieldset>
                          {i.estado === 'no_realizada' && (
                            <label>
                              Motivo
                              <textarea
                                value={i.motivo ?? ''}
                                onChange={(ev) => cambiar(p.id, i, { motivo: ev.target.value })}
                              />
                            </label>
                          )}
                          {i.estado === 'realizada' && (
                            <>
                              {p.campos.some((c) => c.tipo === 'numero') && <h3>Mediciones</h3>}
                              <div className="campos-terreno">{campos(i.campos, i)}</div>
                            </>
                          )}
                          {actividad.tipo === 'repetible' && (
                            <>
                              <label>
                                Rótulo
                                <input
                                  value={i.titulo ?? ''}
                                  onChange={(ev) => {
                                    if (ev.target.value.trim())
                                      instancia({
                                        tipo: 'renombrar',
                                        actividadId: p.id,
                                        instanciaId: i.instanciaId,
                                        titulo: ev.target.value,
                                      });
                                  }}
                                />
                              </label>
                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      '¿Eliminar esta repetición? Sus fotos conservarán el plazo de retención.',
                                    )
                                  )
                                    instancia({
                                      tipo: 'eliminar',
                                      actividadId: p.id,
                                      instanciaId: i.instanciaId,
                                    });
                                }}
                              >
                                Eliminar repetición
                              </button>
                            </>
                          )}
                        </article>
                      ))}
                      {actividad.tipo === 'repetible' && (
                        <button
                          disabled={
                            (r.actividades[p.id]?.length ?? 0) >=
                            (actividad.repeticion?.max ?? Infinity)
                          }
                          onClick={() =>
                            instancia({
                              tipo: 'agregar',
                              actividadId: p.id,
                              instanciaId: uuidLocal(),
                            })
                          }
                        >
                          Agregar {actividad.repeticion?.rotulo.replaceAll('{n}', '').trim()}
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="campos-terreno">
                      {campos(p.id === 'generales' ? r.generales : r.cierre)}
                    </div>
                  )}
                </>
              ))}
            {revisar && (
              <section className="panel-entrega" aria-labelledby="omisiones-v2">
                <h2 id="omisiones-v2" tabIndex={-1}>
                  Omisiones por actividad e instancia
                </h2>
                {!faltantes.length && <p className="todo-completo">✓ Todo completo</p>}
                {[...omisiones].map(([grupo, items]) => (
                  <section key={grupo}>
                    <h3>{grupo}</h3>
                    <ul>
                      {items.map((f) => (
                        <li key={f}>
                          <a
                            href="#actividad"
                            onClick={(ev) => {
                              ev.preventDefault();
                              const n = paginas.findIndex(
                                (a) =>
                                  f.startsWith(a.titulo) ||
                                  (r.actividades[a.id] ?? []).some((i) =>
                                    f.startsWith(
                                      rotuloInstancia(
                                        e.actividades.find((x) => x.id === a.id)!,
                                        i,
                                      ),
                                    ),
                                  ),
                              );
                              if (n >= 0) {
                                setRevisar(false);
                                abrir(n);
                              }
                            }}
                          >
                            {f}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
                {faltantes.length > 0 && (
                  <p id="motivo-entrega">
                    Completa las omisiones indicadas para habilitar la entrega.
                  </p>
                )}
              </section>
            )}
          </>
        )}
        <div className="sincronizacion-detalle">
          <p role="status">
            {conectado ? 'Con conexión' : 'Sin conexión'} · Pendientes de envío: {ops.length}
          </p>
          <button
            onClick={() =>
              void serie.current.then(() => gestor.reintentar()).catch((e) => setMensaje(e.message))
            }
          >
            <Icono nombre="sincronizar" /> Reintentar
          </button>
        </div>
      </div>
      <PieTerreno estado={estadoEnvio}>
        {!terminada && revisar && (
          <button
            className="primary"
            aria-describedby={faltantes.length ? 'motivo-entrega' : undefined}
            disabled={!!faltantes.length}
            onClick={() => void entregar()}
          >
            <Icono nombre="publicar" /> Confirmar entrega
          </button>
        )}
        {!terminada && !lista && !revisar && (
          <>
            <button disabled={pagina === 0} onClick={() => abrir(pagina - 1)}>
              Anterior
            </button>
            <button
              className="primary"
              onClick={() => {
                void serie.current
                  .then(() => (pagina < paginas.length - 1 ? abrir(pagina + 1) : revisarEntrega()))
                  .catch((e) => setMensaje(e.message));
              }}
            >
              <Icono nombre="guardar" />{' '}
              {pagina < paginas.length - 1 ? 'Guardar y seguir' : 'Guardar y revisar'}
            </button>
          </>
        )}
      </PieTerreno>
    </section>
  );
}
