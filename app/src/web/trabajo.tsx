import { avanceV1 } from '../shared/avance.ts';
import { Logo } from './estilo/marca.tsx';
import { Icono } from './estilo/icono.tsx';
import { Estado } from './estilo/estado.tsx';
import { CabeceraOrden, PieTerreno } from './estilo/orden-terreno.tsx';
import { TrabajoV2 } from './trabajo-v2.tsx';
import { uuidLocal } from './crypto-local.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { Orden, Respuestas, Respuesta, Campo } from '../shared/modelo.ts';
import { camposDe } from '../shared/modelo.ts';
import { validarRespuestas } from '../shared/formularios.ts';
import { api } from './api.ts';
import { operacion, sincronizadorUsuario, colaUsuario, avisarCola } from './cola.ts';
import type { Operacion } from './sincronizador.ts';
import { CampoEntrada } from './campo-entrada.tsx';
import { Mensaje, Dato } from './componentes.tsx';
import { local, reducirFoto, sha256, type BorradorLocal, type FotoLocal } from './local.ts';
import { normalizarDetalle, type Detalle } from './detalle.ts';
export function Trabajo({
  usuarioId,
  nombre,
  pie,
}: {
  usuarioId: string;
  nombre: string;
  pie: ReactNode;
}) {
  const id = useLocation().pathname.split('/')[3];
  const [ordenes, setOrdenes] = useState<OrdenAsignada[] | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [actualizacion, setActualizacion] = useState(0);
  const [conexion, setConexion] = useState(navigator.onLine);
  useEffect(() => {
    const gestor = sincronizadorUsuario(usuarioId);
    const enviar = () => {
      setConexion(navigator.onLine);
      if (navigator.onLine) void gestor.procesar();
    };
    enviar();
    addEventListener('online', enviar);
    addEventListener('offline', enviar);
    const timer = setInterval(enviar, 30000);
    return () => {
      removeEventListener('online', enviar);
      removeEventListener('offline', enviar);
      clearInterval(timer);
    };
  }, [usuarioId]);
  useEffect(() => {
    if (!id)
      api('/tec/ordenes')
        .then(async (d) => {
          const anteriores = await local.leer<OrdenAsignada[]>(
            'borradores',
            'ordenes:' + usuarioId,
          );
          const retiradas = (anteriores ?? []).filter(
            (o) => !d.ordenes.some((n: Orden) => n.id === o.id),
          );
          for (const o of retiradas) await local.descartarOrden(usuarioId, o.id);
          if (retiradas.length)
            setMensaje(
              'OT reasignada. Se descartaron los borradores locales de: ' +
                retiradas.map((o) => o.codigo).join(', '),
            );
          setOrdenes(d.ordenes);
          await local.guardar('borradores', 'ordenes:' + usuarioId, d.ordenes);
        })
        .catch(async (e) => {
          const guardadas = await local.leer<Orden[]>('borradores', 'ordenes:' + usuarioId);
          if (guardadas) setOrdenes(guardadas);
          else setMensaje(e.message);
        });
  }, [id, actualizacion]);
  return (
    <div className="tecnico">
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="top">
        <Logo />
        <details className="cuenta">
          <summary>
            <Icono nombre="usuario" />
            {nombre}
          </summary>
          <div className="cuenta-panel">{pie}</div>
        </details>
      </header>
      <main id="contenido">
        {id ? (
          <EjecucionMovil key={id} id={id} usuarioId={usuarioId} />
        ) : (
          <section className="mi-trabajo">
            <h1>Mi trabajo</h1>
            <p>Consulta y completa tus órdenes asignadas.</p>
            <Mensaje texto={mensaje} />
            <div className="tec-resumen">
              <strong>Órdenes</strong>
              <span>{ordenes?.length ?? '…'}</span>
            </div>
            {ordenes?.map((o) => (
              <NavLink className="orden-movil" key={o.id} to={'/tec/ordenes/' + o.id}>
                <div className="orden-ficha">
                  <span className="mono con-icono">
                    <Icono nombre="orden" />
                    {o.codigo}
                  </span>
                  <Estado tipo="orden" valor={o.estado_trabajo} />
                </div>
                <h2>{o.titulo}</h2>
                {o.avance && (
                  <div className="avance">
                    <span>
                      Avance · {o.avance.hechas} de {o.avance.total} {o.avance.unidad}
                    </span>
                    <progress
                      aria-label={'Avance de ' + o.codigo}
                      value={o.avance.hechas}
                      max={o.avance.total || 1}
                    />
                  </div>
                )}
                <strong>Abrir trabajo</strong>
              </NavLink>
            ))}
            {ordenes?.length === 0 && (
              <div className="vacio">
                <p>No tienes órdenes asignadas. Aparecerán aquí cuando ingeniería las asigne.</p>
                <button onClick={() => setActualizacion((n) => n + 1)}>
                  <Icono nombre="sincronizar" /> Actualizar órdenes
                </button>
              </div>
            )}
          </section>
        )}
      </main>
      {!id && (
        <PieTerreno
          estado={
            (conexion ? 'Con conexión' : 'Sin conexión') + ' · Mantén la app abierta para enviar'
          }
        />
      )}
    </div>
  );
}

type OrdenAsignada = Orden & { avance?: { hechas: number; total: number; unidad: string } };

function EjecucionMovil({ id, usuarioId }: { id: string; usuarioId: string }) {
  const clave = usuarioId + ':' + id;
  const [d, setD] = useState<Detalle | null>(null);
  const [respuestas, setRespuestas] = useState<Respuestas>({});
  const [observaciones, setObservaciones] = useState('');
  const observacionesRef = useRef('');
  const [paso, setPaso] = useState(0);
  const [mensaje, setMensaje] = useState('');
  const [estado, setEstado] = useState('Guardado en este equipo');
  const [revisar, setRevisar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [terminada, setTerminada] = useState(false);
  const terminadaRef = useRef(false);
  const [conectado, setConectado] = useState(navigator.onLine);
  const [pendientes, setPendientes] = useState<Operacion[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const actual = useRef<Respuestas>({});
  const revision = useRef(0);
  const urlsRef = useRef<Record<string, string>>({});
  const gestor = useRef(sincronizadorUsuario(usuarioId));
  const cambios = useRef(Promise.resolve());
  const actualizarEstado = async () => {
    const ops = (await colaUsuario(usuarioId)).filter((o) => o.orden === id);
    setPendientes(ops);
    const error = ops.find((o) => o.ultimoError);
    setEstado(
      error
        ? 'Error de envío: ' + error.ultimoError + ' · Reintentar'
        : ops.length
          ? 'Guardado en este equipo · Pendiente de envío (' + ops.length + ')'
          : 'Recibido en servidor',
    );
    const b = await local.leer<BorradorLocal>('borradores', clave);
    if (b) revision.current = b.revision;
  };
  async function recuperar() {
    let dato: Detalle;
    let desdeServidor = true;
    try {
      dato = await api('/tec/ordenes/' + id);
      await local.guardar('borradores', 'detalle:' + clave, dato);
    } catch (e) {
      if ((e as Error & { status?: number }).status) {
        if ((e as Error).message === 'OT reasignada') await local.descartarOrden(usuarioId, id);
        setMensaje((e as Error).message);
        return;
      }
      desdeServidor = false;
      const guardado = await local.leer<Detalle>('borradores', 'detalle:' + clave);
      if (!guardado) {
        setMensaje((e as Error).message);
        return;
      }
      dato = guardado;
    }
    dato = normalizarDetalle(dato);
    const borrador = await local.leer<BorradorLocal>('borradores', clave);
    const usarLocal = !!borrador && (borrador.pendiente || !desdeServidor);
    const r = usarLocal ? borrador!.respuestas : dato.ejecucion.respuestas;
    revision.current = borrador?.revision ?? dato.ejecucion.revision;
    actual.current = r;
    setRespuestas(r);
    observacionesRef.current =
      (usarLocal ? borrador!.observaciones : dato.ejecucion.observaciones) ?? '';
    setObservaciones(observacionesRef.current);
    terminadaRef.current = !!borrador?.terminada || !!dato.ejecucion.entregada_en;
    setTerminada(terminadaRef.current);
    setD(dato);
    for (const c of camposDe(dato.formulario.esquema).filter((c) => c.tipo === 'foto')) {
      const v = r[c.id];
      if (v?.estado === 'valor' && Array.isArray(v.valor))
        for (const fid of v.valor) {
          const f = await local.leer<FotoLocal>('fotos', usuarioId + ':' + fid);
          if (f) urlsRef.current[fid] = URL.createObjectURL(f.blob);
        }
    }
    setUrls({ ...urlsRef.current });
    // Un borrador antiguo sin operación también se conserva y se encola.
    if (borrador?.pendiente && !(await colaUsuario(usuarioId)).some((o) => o.orden === id))
      await guardarDelta(r);
    await actualizarEstado();
    if (navigator.onLine) await gestor.current.procesar();
  }
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let vivo = true;
    const cambio = async () => {
      if (!vivo) return;
      await actualizarEstado();
      clearTimeout(timer);
      const primero = (await colaUsuario(usuarioId)).sort((a, b) => a.creado - b.creado)[0];
      if (primero && !primero.bloqueada && navigator.onLine)
        timer = setTimeout(
          () => void gestor.current.procesar(),
          Math.max(50, primero.proximoIntento - Date.now()),
        );
    };
    const red = () => {
      setConectado(navigator.onLine);
      if (navigator.onLine) void gestor.current.procesar();
    };
    void recuperar();
    addEventListener('bitacora-cola', cambio);
    addEventListener('online', red);
    addEventListener('offline', red);
    const intervalo = setInterval(() => {
      if (navigator.onLine) void gestor.current.procesar();
    }, 30000);
    return () => {
      vivo = false;
      clearTimeout(timer);
      clearInterval(intervalo);
      removeEventListener('bitacora-cola', cambio);
      removeEventListener('online', red);
      removeEventListener('offline', red);
      Object.values(urlsRef.current).forEach(URL.revokeObjectURL);
    };
  }, [id]);
  function guardarDelta(delta: Respuestas, nota?: string) {
    const snapshot = structuredClone(actual.current),
      observacion = observacionesRef.current;
    const op = operacion(
      usuarioId,
      id,
      'respuestas',
      {
        ruta: '/tec/ordenes/' + id + '/respuestas',
        method: 'PUT',
        body: {
          revisionBase: revision.current,
          respuestas: delta,
          ...(nota === undefined ? {} : { observaciones: nota }),
        },
      },
      Object.keys(delta)[0],
    );
    cambios.current = cambios.current.then(async () => {
      await local.editar(
        clave,
        {
          respuestas: snapshot,
          observaciones: observacion,
          revision: revision.current,
          pendiente: true,
          terminada: terminadaRef.current,
        },
        op,
      );
      avisarCola();
    });
    return cambios.current;
  }
  async function cambiar(campo: string, r: Respuesta) {
    actual.current = { ...actual.current, [campo]: r };
    setRespuestas(actual.current);
    await guardarDelta({ [campo]: r });
  }
  async function cambiarObservaciones(valor: string) {
    observacionesRef.current = valor;
    setObservaciones(valor);
    await guardarDelta({}, valor);
  }
  async function foto(c: Campo, file: File, reemplazar?: string) {
    try {
      const blob = await reducirFoto(file),
        fid = uuidLocal();
      const r = actual.current[c.id];
      const ids = r?.estado === 'valor' && Array.isArray(r.valor) ? [...r.valor] : [];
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
        estado: 'pendiente',
        propietario: usuarioId,
      };

      urlsRef.current[fid] = URL.createObjectURL(blob);
      setUrls({ ...urlsRef.current });
      // Publica primero los ids esperados; el servidor puede distinguir entrega y recepción.
      const valor: Respuesta = { estado: 'valor', valor: ids };
      actual.current = { ...actual.current, [c.id]: valor };
      setRespuestas(actual.current);
      const respuesta = operacion(
        usuarioId,
        id,
        'respuestas',
        {
          ruta: '/tec/ordenes/' + id + '/respuestas',
          method: 'PUT',
          body: { revisionBase: revision.current, respuestas: { [c.id]: valor } },
        },
        c.id,
      );
      const q = new URLSearchParams({
        orden: id,
        campo: c.id,
        indice: String(indice),
        sha256: f.sha256,
      });
      const op = operacion(
        usuarioId,
        id,
        'foto',
        { ruta: '/tec/archivos/' + fid + '?' + q, method: 'PUT', fotoId: fid },
        c.id,
      );
      const snapshot = structuredClone(actual.current);
      cambios.current = cambios.current.then(() =>
        local.foto(
          clave,
          {
            respuestas: snapshot,
            observaciones: observacionesRef.current,
            revision: revision.current,
            pendiente: true,
            terminada: terminadaRef.current,
          },
          f,
          [respuesta, op],
        ),
      );
      await cambios.current;
      avisarCola();
      setMensaje('Foto reducida a JPEG, máximo 2000 px. Guardada en este equipo.');
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  async function sincronizar() {
    setOcupado(true);
    try {
      await cambios.current;
      if (navigator.onLine) await gestor.current.reintentar();
      await actualizarEstado();
      if (!(await colaUsuario(usuarioId)).some((o) => o.orden === id))
        setMensaje('Borrador guardado en servidor');
    } finally {
      setOcupado(false);
    }
  }
  async function evento(tipo: string) {
    if (!d) return;
    const op = operacion(usuarioId, id, 'evento', {
      ruta: '/tec/ordenes/' + id + '/eventos',
      method: 'POST',
      body: { tipo, motivo, ocurridoEn: new Date().toISOString() },
    });
    await local.guardar('cola', op.opId, op);
    const nuevo = {
      ...d,
      eventos: [...d.eventos, { tipo, motivo, ocurrido_en: new Date().toISOString() }],
    };
    setD(nuevo as Detalle);
    await local.guardar('borradores', 'detalle:' + clave, nuevo);
    avisarCola();
    setMensaje('Evento guardado en este equipo: ' + tipo);
    if (navigator.onLine) {
      await gestor.current.procesar();
      if (!(await colaUsuario(usuarioId)).some((o) => o.opId === op.opId))
        setMensaje('Evento recibido: ' + tipo);
    }
  }
  async function entregar() {
    if (!d || terminadaRef.current) return;
    await cambios.current;
    terminadaRef.current = true;
    setTerminada(true);
    const op = operacion(usuarioId, id, 'entrega', {
      ruta: '/tec/ordenes/' + id + '/entregar',
      method: 'POST',
      body: {},
    });
    await local.editar(
      clave,
      {
        respuestas: actual.current,
        observaciones: observacionesRef.current,
        revision: revision.current,
        pendiente: true,
        terminada: true,
      },
      op,
    );
    avisarCola();
    setMensaje('Terminada en terreno · La entrega se enviará mientras la aplicación esté abierta.');
  }
  function abrirPaso(n: number) {
    setPaso(n);
    requestAnimationFrame(() => document.getElementById('paso-formulario')?.focus());
  }
  function estadoCampo(campo: string, fid?: string) {
    if (!Object.hasOwn(respuestas, campo)) return '';
    const ops = pendientes.filter((o) =>
      fid
        ? o.payload.fotoId === fid
        : o.campo === campo ||
          (o.tipo === 'respuestas' &&
            Object.hasOwn(
              (o.payload.body as { respuestas?: Respuestas })?.respuestas ?? {},
              campo,
            )),
    );
    const error = ops.find((o) => o.ultimoError);
    return error
      ? 'Error de envío: ' + error.ultimoError + ' · Reintentar'
      : ops.length
        ? 'Guardado en este equipo · Pendiente de envío (' + ops.length + ')'
        : 'Recibido en servidor';
  }
  if (d?.formulario.nativaV2) return <TrabajoV2 inicial={d} usuarioId={usuarioId} />;
  const faltantes = d ? validarRespuestas(d.formulario.esquema, respuestas) : [];
  const avance = d ? avanceV1(d.formulario.esquema, respuestas) : { hechas: 0, total: 0 };
  return (
    <section className="trabajo-legacy">
      {d ? (
        <CabeceraOrden orden={d.orden} detalle={d.orden.equipo} />
      ) : (
        <NavLink to="/tec/ordenes">Volver a Mi trabajo</NavLink>
      )}
      <Mensaje texto={mensaje} />
      <div className="barra-envio guardado" role="status">
        <span>
          {conectado ? 'Con conexión' : 'Sin conexión'} · Pendientes de envío: {pendientes.length}
        </span>
        <button disabled={ocupado} onClick={() => void sincronizar()}>
          <Icono nombre="sincronizar" /> Reintentar
        </button>
        <small>El envío requiere mantener la app abierta.</small>
        {Object.keys(respuestas).length > 0 && <small>{estado}</small>}
      </div>

      {d ? (
        <>
          {terminada ? (
            <div className="aviso">
              <h2>Trabajo entregado</h2>
              <p>
                Terminada en terreno
                {pendientes.filter((o) => o.tipo === 'foto').length
                  ? ' · Fotos pendientes (' +
                    pendientes.filter((o) => o.tipo === 'foto').length +
                    ')'
                  : ''}
              </p>
              <p>La ejecución quedó disponible para revisión de ingeniería.</p>
            </div>
          ) : (
            <>
              <p>
                Avance: {avance.hechas} / {avance.total} obligatorios · pendientes:{' '}
                {faltantes.length}
              </p>
              <progress
                aria-label="Avance del trabajo"
                value={avance.hechas}
                max={avance.total || 1}
              />
              {!d.eventos.length ? (
                <button className="primary full" onClick={() => void evento('inicio')}>
                  Iniciar trabajo
                </button>
              ) : (
                <details>
                  <summary>Pausa o impedimento</summary>
                  <Dato nombre="Motivo">
                    <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                  </Dato>
                  <div className="acciones">
                    <button onClick={() => void evento('pausa')}>Registrar pausa</button>
                    <button onClick={() => void evento('impedimento')}>
                      Registrar impedimento
                    </button>
                    <button onClick={() => void evento('reanudacion')}>Reanudar</button>
                  </div>
                </details>
              )}
              {!d.eventos.length && (
                <p className="aviso">Pulsa Iniciar trabajo para registrar datos</p>
              )}
              <nav className="pasos-nav" aria-label="Pasos del formulario">
                {d.formulario.esquema.pasos.map((p, i) => (
                  <button
                    key={p.id}
                    aria-current={i === paso ? 'step' : undefined}
                    onClick={() => abrirPaso(i)}
                  >
                    {i + 1}. {p.titulo}
                  </button>
                ))}
              </nav>
              <h2 id="paso-formulario" tabIndex={-1}>
                Paso {paso + 1} · {d.formulario.esquema.pasos[paso]?.titulo}
              </h2>
              <div className="campos-terreno">
                {d.formulario.esquema.pasos[paso]?.campos.map((c) => (
                  <CampoEntrada
                    key={c.id}
                    campo={c}
                    deshabilitado={!d.eventos.length}
                    estado={c.tipo === 'instruccion' ? '' : estadoCampo(c.id)}
                    respuesta={respuestas[c.id]}
                    cambiar={(r) => void cambiar(c.id, r)}
                    foto={(f, reemplazar) => foto(c, f, reemplazar)}
                    urlFoto={(fid) => urls[fid] ?? '/api/archivos/' + fid}
                  />
                ))}
              </div>
              <div className="acciones">
                <button disabled={paso === 0} onClick={() => abrirPaso(paso - 1)}>
                  Paso anterior
                </button>
                <button
                  disabled={paso === d.formulario.esquema.pasos.length - 1}
                  onClick={() => abrirPaso(paso + 1)}
                >
                  Paso siguiente
                </button>
              </div>
              <Dato nombre="Observaciones del trabajo (operativas)">
                <textarea
                  disabled={!d.eventos.length}
                  value={observaciones}
                  maxLength={20000}
                  onChange={(e) => void cambiarObservaciones(e.target.value)}
                />
              </Dato>
              <PieTerreno estado={estado}>
                <button disabled={ocupado} onClick={() => void sincronizar()}>
                  <Icono nombre="guardar" /> Guardar borrador
                </button>
                <button
                  disabled={!d.eventos.length}
                  className="primary"
                  onClick={() => {
                    setRevisar(true);
                    requestAnimationFrame(() =>
                      document.getElementById('revisar-entrega')?.focus(),
                    );
                  }}
                >
                  Revisar y entregar
                </button>
              </PieTerreno>
              {revisar && (
                <section className="revision-entrega">
                  <h2 id="revisar-entrega" tabIndex={-1}>
                    Revisar entrega
                  </h2>
                  {faltantes.length ? (
                    <>
                      <p className="error">Resuelve estas omisiones antes de entregar:</p>
                      <ul>
                        {faltantes.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>
                      Todos los campos obligatorios están completos. La entrega se guarda en este
                      equipo y se envía al recuperar la conexión.
                    </p>
                  )}
                  <button
                    className="primary full"
                    disabled={!!faltantes.length || ocupado}
                    onClick={() => void entregar()}
                  >
                    Confirmar entrega
                  </button>
                </section>
              )}
            </>
          )}
        </>
      ) : (
        <p>Cargando trabajo…</p>
      )}
    </section>
  );
}
