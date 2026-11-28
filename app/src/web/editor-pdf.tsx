import { etiquetaZona } from './estilo/etiqueta-zona.ts';
import { Icono, type NombreIcono } from './estilo/icono.tsx';
import { Estado } from './estilo/estado.tsx';
import { Herramientas } from './estilo/herramientas.tsx';
import { etiquetasTipo } from '../shared/etiquetas.ts';
import { useEffect, useRef, useState } from 'react';
import type { FormularioVersion, PlantillaVersion, Zona } from '../shared/modelo.ts';
import { camposDe } from '../shared/modelo.ts';
import { camposSistema } from '../shared/datos-sistema.ts';
import { dimensionesVisibles, pantallaADocumento } from '../shared/geometria.ts';
import { useLienzoPdf } from './lienzo-pdf.ts';

import { api, binario, preview } from './api.ts';
import { VisorPdf } from './visor-pdf.tsx';
import { Dato, Mensaje } from './componentes.tsx';

const iconosZona: Record<Zona['tipo'], NombreIcono> = {
  texto: 'texto',
  imagen: 'foto',
  logo: 'logo',
  indice_actividades: 'formulario',
  grilla_fotos: 'grilla',
  evaluacion: 'informe',
  estado_actividad: 'aprobado',
  titulo_actividad: 'plantilla',
  tabla_revisiones: 'tabla',
};
const tiposZona = Object.keys(iconosZona) as Zona['tipo'][];

export function EditorPdf({ inicial }: { inicial: PlantillaVersion }) {
  const [v, setV] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  const [zoom, setZoom] = useState(() => (innerWidth < 600 ? 50 : 100));
  useEffect(() => {
    const estrecha = matchMedia('(max-width: 599px)');
    const ajustar = () => setZoom(estrecha.matches ? 50 : 100);
    estrecha.addEventListener('change', ajustar);
    return () => estrecha.removeEventListener('change', ajustar);
  }, []);
  const menuZonas = useRef<HTMLDetailsElement>(null);
  const rotuloMenu = useRef<HTMLElement>(null);
  const [modo, setModo] = useState<'seleccionar' | Zona['tipo']>('seleccionar');
  const [seleccion, setSeleccion] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [formularioId, setFormularioId] = useState(
    (inicial.config as typeof inicial.config & { formularioId?: string }).formularioId ?? '',
  );
  const [formularios, setFormularios] = useState<FormularioVersion[]>([]);
  const [vista, setVista] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const arrastre = useRef<{ inicio: { x: number; y: number }; zona: Zona; tipo: string } | null>(
    null,
  );
  const escala = zoom / 100;
  const p = v.config.paginas.find((p) => p.numero === pagina);
  const d = p ? dimensionesVisibles(p) : { ancho: 595, alto: 842 };
  const zona = v.config.zonas.find((z) => z.id === seleccion && z.pagina === pagina);
  const publicada = v.estado === 'publicada';
  const f = formularios.find((f) => f.id === formularioId);
  const seccionActual = v.config.secciones?.find((s) => s.pagina === pagina);
  const campos =
    f?.esquema.pasos
      .filter((p) => seccionActual?.tipo !== 'actividad' || p.id === seccionActual.actividadId)
      .flatMap((p) => p.campos) ?? [];
  function nombreZona(z: Zona) {
    return (
      camposSistema.find((c) => c.id === z.campoId)?.etiqueta ??
      f?.esquema.pasos.flatMap((p) => p.campos).find((c) => c.id === z.campoId)?.etiqueta ??
      (z.campoId || etiquetaZona(z.tipo))
    );
  }
  function cerrarMenuZonas() {
    rotuloMenu.current?.focus();
    if (menuZonas.current) menuZonas.current.open = false;
  }
  useEffect(() => {
    api('/ing/formularios')
      .then((d) => setFormularios(d.formularios))
      .catch((e) => setMensaje(e.message));
  }, []);
  const lienzo = useLienzoPdf(
    canvas,
    v.pdf_base_archivo_id ? '/api/archivos/' + v.pdf_base_archivo_id : '',
    pagina,
    escala,
  );
  useEffect(
    () => () => {
      if (vista) URL.revokeObjectURL(vista);
    },
    [vista],
  );
  function actualizar(z: Zona) {
    setV((v) => ({
      ...v,
      config: { ...v.config, zonas: v.config.zonas.map((a) => (a.id === z.id ? z : a)) },
    }));
  }
  function posicion(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return pantallaADocumento({ x: e.clientX - rect.left, y: e.clientY - rect.top }, escala);
  }
  function iniciar(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const pos = posicion(e);
    const elemento = (e.target as HTMLElement).closest<HTMLElement>('[data-zona]');
    if (publicada) {
      if (elemento?.dataset.zona) setSeleccion(elemento.dataset.zona);
      return;
    }
    if (elemento) {
      const z = v.config.zonas.find((z) => z.id === elemento.dataset.zona)!;
      setSeleccion(z.id);
      arrastre.current = {
        inicio: pos,
        zona: { ...z },
        tipo: (e.target as HTMLElement).dataset.asa ? 'tamano' : 'mover',
      };
    } else if (modo !== 'seleccionar') {
      const id = crypto.randomUUID();
      const z: Zona = {
        id,
        pagina,
        x: pos.x,
        y: pos.y,
        ancho: 1,
        alto: 1,
        tipo: modo,
        campoId: '',
        texto: { tamano: 12, tamanoMin: 6, alineacion: 'izquierda', mostrarUnidad: true },
        imagen: { ajuste: 'encajar', modo: 'unica', indice: 0 },
        desborde: 'anexo',
      };
      setV((v) => ({ ...v, config: { ...v.config, zonas: [...v.config.zonas, z] } }));
      setSeleccion(id);
      arrastre.current = { inicio: pos, zona: z, tipo: 'crear' };
    } else {
      setSeleccion('');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    e.preventDefault();
  }
  function mover(e: React.PointerEvent<HTMLDivElement>) {
    const a = arrastre.current;
    if (!a) return;
    const pos = posicion(e);
    const dx = pos.x - a.inicio.x;
    const dy = pos.y - a.inicio.y;
    const z = { ...a.zona };
    if (a.tipo === 'mover') {
      z.x = Math.max(0, Math.min(d.ancho - z.ancho, z.x + dx));
      z.y = Math.max(0, Math.min(d.alto - z.alto, z.y + dy));
    } else if (a.tipo === 'crear') {
      z.x = Math.max(0, Math.min(a.inicio.x, pos.x));
      z.y = Math.max(0, Math.min(a.inicio.y, pos.y));
      z.ancho = Math.max(1, Math.min(d.ancho - z.x, Math.abs(dx)));
      z.alto = Math.max(1, Math.min(d.alto - z.y, Math.abs(dy)));
    } else {
      z.ancho = Math.max(5, Math.min(d.ancho - z.x, z.ancho + dx));
      z.alto = Math.max(5, Math.min(d.alto - z.y, z.alto + dy));
    }
    actualizar(z);
  }
  function eliminar() {
    setV((v) => ({
      ...v,
      config: { ...v.config, zonas: v.config.zonas.filter((z) => z.id !== seleccion) },
    }));
    setSeleccion('');
  }
  function teclado(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && e.target === e.currentTarget) {
      const zonas = v.config.zonas.filter((z) => z.pagina === pagina);
      if (zonas.length) {
        e.preventDefault();
        setSeleccion(zonas[(zonas.findIndex((z) => z.id === seleccion) + 1) % zonas.length].id);
      }
      return;
    }
    if (!zona || publicada) return;
    if (e.key === 'Delete') {
      eliminar();
      e.preventDefault();
      return;
    }
    const paso = e.shiftKey ? 10 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    if (delta[e.key]) {
      const [dx, dy] = delta[e.key];
      actualizar({
        ...zona,
        x: Math.max(0, Math.min(d.ancho - zona.ancho, zona.x + dx)),
        y: Math.max(0, Math.min(d.alto - zona.alto, zona.y + dy)),
      });
      e.preventDefault();
    }
  }
  async function cargar(file: File) {
    try {
      const bytes = await file.arrayBuffer();
      const { getDocument } = await import('./pdf.ts');
      const task = getDocument({ data: new Uint8Array(bytes) });
      try {
        const doc = await task.promise;
        if (!doc.numPages) throw new Error();
      } finally {
        await task.destroy();
      }
      const nueva = await binario('/ing/plantillas/' + v.id + '/pdf', file, 'application/pdf');
      setV(nueva);
      setPagina(1);
      setMensaje('PDF base validado y guardado');
    } catch {
      setMensaje('El PDF está cifrado o no es compatible');
    }
  }
  async function guardar() {
    const nueva = await api('/ing/plantillas/' + v.id, { config: v.config }, 'PUT');
    setV(nueva);
    setMensaje('Borrador guardado');
    return nueva;
  }
  async function accion(fn: () => Promise<unknown>) {
    try {
      setMensaje('');
      await fn();
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  return (
    <section className="editor">
      <Herramientas>
        {publicada ? (
          <button
            className="herramienta"
            onClick={() =>
              void accion(async () => {
                const nueva = await api('/ing/plantillas/' + v.id + '/borrador', {});
                setV(nueva);
                setMensaje('Nuevo borrador creado');
              })
            }
          >
            <Icono nombre="duplicar" /> Editar en nuevo borrador
          </button>
        ) : (
          <button className="herramienta" onClick={() => void accion(guardar)}>
            <Icono nombre="guardar" /> Guardar borrador
          </button>
        )}
        <button
          className="herramienta"
          disabled={!formularioId}
          onClick={() =>
            void accion(async () => {
              if (!publicada) await guardar();
              setVista(await preview('/ing/plantillas/' + v.id + '/preview', { formularioId }));
            })
          }
        >
          <Icono nombre="vista-previa" /> Vista previa
        </button>
        {v.modalidad === 'pdf' && (
          <div className="herramientas-pdf" role="group" aria-label="Edición de página">
            <button
              className="herramienta"
              aria-pressed={modo === 'seleccionar'}
              onClick={() => setModo('seleccionar')}
            >
              <Icono nombre="seleccionar" /> Seleccionar
            </button>
            {!publicada && (
              <details
                className="menu-insertar"
                ref={menuZonas}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && e.currentTarget.open) {
                    e.preventDefault();
                    cerrarMenuZonas();
                  }
                }}
              >
                <summary className="herramienta" ref={rotuloMenu}>
                  <Icono nombre="agregar" /> Insertar zona <Icono nombre="flecha" />
                </summary>
                <div className="zonas-insertables">
                  {tiposZona.map((tipo) => (
                    <button
                      className="herramienta"
                      key={tipo}
                      aria-pressed={modo === tipo}
                      onClick={() => {
                        setModo(tipo);
                        cerrarMenuZonas();
                      }}
                    >
                      <Icono nombre={iconosZona[tipo]} /> {etiquetaZona(tipo)}
                    </button>
                  ))}
                </div>
              </details>
            )}
            {modo !== 'seleccionar' && (
              <span className="modo-zona" role="status">
                {etiquetaZona(modo)}
              </span>
            )}
            <Dato nombre="Página">
              <select value={pagina} onChange={(e) => setPagina(Number(e.target.value))}>
                {v.config.paginas.map((p) => (
                  <option key={p.numero}>{p.numero}</option>
                ))}
              </select>
            </Dato>
            <Dato nombre="Zoom">
              <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
                {[50, 75, 100, 125, 150, 200].map((z) => (
                  <option key={z} value={z}>
                    {z} %
                  </option>
                ))}
              </select>
            </Dato>
          </div>
        )}
      </Herramientas>
      <div className="acciones cabecera-editor">
        <h2>{v.nombre}</h2>
        <Estado tipo="version" valor={v.estado} />
        <span>Versión {v.version}</span>
        {!publicada && v.modalidad === 'pdf' && (
          <Dato nombre="PDF base">
            <input
              aria-label="PDF base"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => e.target.files?.[0] && void cargar(e.target.files[0])}
            />
          </Dato>
        )}
      </div>
      <Mensaje texto={mensaje || lienzo.error} />
      {v.modalidad === 'latex' ? (
        <p>Abre una plantilla PDF para editar zonas.</p>
      ) : (
        <>
          <div className="editor-grid">
            <details className="secciones-pdf" open>
              <summary>Secciones</summary>
              {v.config.paginas.map((p) => {
                const s = v.config.secciones?.find((s) => s.pagina === p.numero);
                return (
                  <div key={p.numero} className="seccion-pdf">
                    <button
                      type="button"
                      className="fila-seleccionable"
                      aria-pressed={pagina === p.numero}
                      onClick={() => setPagina(p.numero)}
                    >
                      Ver página {p.numero}
                    </button>
                    <label>
                      Tipo de sección
                      <select
                        disabled={publicada}
                        value={s?.tipo ?? 'fija'}
                        onChange={(e) =>
                          setV({
                            ...v,
                            config: {
                              ...v.config,
                              formato: 2,
                              secciones: [
                                ...(v.config.secciones ?? []).filter((s) => s.pagina !== p.numero),
                                {
                                  pagina: p.numero,
                                  tipo: e.target.value as 'fija',
                                  actividadId: s?.actividadId,
                                },
                              ],
                            },
                          })
                        }
                      >
                        {['portada', 'fija', 'actividad', 'anexo'].map((t) => (
                          <option key={t} value={t}>
                            {etiquetaZona(t)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {s?.tipo === 'actividad' && (
                      <label>
                        Actividad que se repite
                        <select
                          disabled={publicada}
                          value={s.actividadId ?? ''}
                          onChange={(e) =>
                            setV({
                              ...v,
                              config: {
                                ...v.config,
                                secciones: v.config.secciones!.map((a) =>
                                  a.pagina === p.numero ? { ...a, actividadId: e.target.value } : a,
                                ),
                              },
                            })
                          }
                        >
                          <option value="">Selecciona actividad</option>
                          {f?.esquema.pasos
                            .filter((p) => !['generales', 'cierre'].includes(p.id))
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.titulo}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  </div>
                );
              })}
            </details>

            <div className="papel-scroll">
              <div className="papel-centro">
                <div
                  className="pdfstage"
                  tabIndex={0}
                  aria-label="Página PDF editable"
                  style={{ width: d.ancho * escala, height: d.alto * escala }}
                  onPointerDown={iniciar}
                  onPointerMove={mover}
                  onPointerUp={() => {
                    arrastre.current = null;
                  }}
                  onPointerCancel={() => {
                    arrastre.current = null;
                  }}
                  onKeyDown={teclado}
                >
                  <canvas ref={canvas} />
                  {v.config.zonas
                    .filter((z) => z.pagina === pagina)
                    .map((z) => (
                      <div
                        key={z.id}
                        data-zona={z.id}
                        title={nombreZona(z) + ' · ' + etiquetaZona(z.tipo)}
                        className={'zona ' + (z.id === seleccion ? 'seleccionada' : '')}
                        style={{
                          left: z.x * escala,
                          top: z.y * escala,
                          width: z.ancho * escala,
                          height: z.alto * escala,
                        }}
                      >
                        {z.tipo === 'imagen' && (
                          <img
                            alt=""
                            draggable={false}
                            src="/api/ing/ejemplo-foto"
                            style={{
                              objectFit: z.imagen?.ajuste === 'recortar' ? 'cover' : 'contain',
                            }}
                          />
                        )}
                        <div className="rotulo-zona">
                          <Icono nombre={iconosZona[z.tipo]} />
                          <span>{nombreZona(z)}</span>
                        </div>
                        {z.id === seleccion && !publicada && (
                          <b data-asa="se" className="asa" aria-label="Redimensionar zona" />
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
            <aside className="zona-props">
              <h3>Propiedades de zona</h3>
              <Dato nombre="Formulario para vincular">
                <select value={formularioId} onChange={(e) => setFormularioId(e.target.value)}>
                  <option value="">Selecciona formulario</option>
                  {formularios.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nombre}
                    </option>
                  ))}
                </select>
              </Dato>
              {zona ? (
                <fieldset className="controles-zona" disabled={publicada}>
                  <p className="identidad-zona">
                    <strong className="con-icono">
                      <Icono nombre={iconosZona[zona.tipo]} /> {nombreZona(zona)}
                    </strong>
                    {nombreZona(zona) !== etiquetaZona(zona.tipo) && (
                      <small>{etiquetaZona(zona.tipo)}</small>
                    )}
                  </p>
                  <h4>Contenido de zona</h4>
                  {['texto', 'imagen', 'grilla_fotos'].includes(zona.tipo) ? (
                    <>
                      <Dato nombre="Campo vinculado">
                        <select
                          value={zona.campoId}
                          onChange={(e) => actualizar({ ...zona, campoId: e.target.value })}
                        >
                          <option value="">Sin vínculo</option>
                          {zona.tipo === 'texto' && (
                            <optgroup label="Dato de la orden">
                              {camposSistema.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.etiqueta}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {campos.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.etiqueta} ({etiquetasTipo[c.tipo]})
                            </option>
                          ))}
                        </select>
                      </Dato>
                    </>
                  ) : (
                    <p>Datos generados automáticamente</p>
                  )}
                  <h4>Posición y tamaño</h4>
                  <div className="coordenadas-zona">
                    {(['pagina', 'x', 'y', 'ancho', 'alto'] as const).map((k) => (
                      <Dato key={k} nombre={k === 'pagina' ? 'Página de zona' : k + ' (pt)'}>
                        <input
                          type="number"
                          step="0.01"
                          value={zona[k]}
                          onChange={(e) => actualizar({ ...zona, [k]: Number(e.target.value) })}
                        />
                      </Dato>
                    ))}
                  </div>
                  {(zona.tipo === 'texto' ||
                    zona.tipo === 'imagen' ||
                    zona.tipo === 'grilla_fotos') && <h4>Presentación</h4>}
                  {zona.tipo === 'texto' ? (
                    <>
                      <Dato nombre="Tamaño de letra">
                        <input
                          type="number"
                          value={zona.texto?.tamano ?? 12}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, tamano: Number(e.target.value) },
                            })
                          }
                        />
                      </Dato>
                      <Dato nombre="Mínimo de letra">
                        <input
                          type="number"
                          value={zona.texto?.tamanoMin ?? 6}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, tamanoMin: Number(e.target.value) },
                            })
                          }
                        />
                      </Dato>
                      <Dato nombre="Alineación">
                        <select
                          value={zona.texto?.alineacion}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, alineacion: e.target.value as 'izquierda' },
                            })
                          }
                        >
                          {['izquierda', 'centro', 'derecha'].map((a) => (
                            <option key={a}>{a}</option>
                          ))}
                        </select>
                      </Dato>
                      <Dato nombre="Prefijo">
                        <input
                          value={zona.texto?.prefijo ?? ''}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, prefijo: e.target.value },
                            })
                          }
                        />
                      </Dato>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!zona.texto?.negrita}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, negrita: e.target.checked },
                            })
                          }
                        />{' '}
                        Negrita
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={zona.texto?.mostrarUnidad !== false}
                          onChange={(e) =>
                            actualizar({
                              ...zona,
                              texto: { ...zona.texto!, mostrarUnidad: e.target.checked },
                            })
                          }
                        />{' '}
                        Mostrar unidad
                      </label>
                    </>
                  ) : (
                    <>
                      {zona.imagen && (
                        <>
                          <Dato nombre="Ajuste de imagen">
                            <select
                              value={zona.imagen?.ajuste}
                              onChange={(e) =>
                                actualizar({
                                  ...zona,
                                  imagen: { ...zona.imagen!, ajuste: e.target.value as 'encajar' },
                                })
                              }
                            >
                              <option value="encajar">Encajar</option>
                              <option value="recortar">Recortar</option>
                            </select>
                          </Dato>
                          <Dato nombre="Modo de foto">
                            <select
                              value={zona.imagen?.modo}
                              onChange={(e) =>
                                actualizar({
                                  ...zona,
                                  imagen: { ...zona.imagen!, modo: e.target.value as 'unica' },
                                })
                              }
                            >
                              <option value="unica">Índice</option>
                              <option value="galeria">Galería</option>
                              <option value="anexo">Anexo</option>
                            </select>
                          </Dato>
                          <Dato nombre="Foto n.º">
                            <input
                              type="number"
                              min={1}
                              value={(zona.imagen?.indice ?? 0) + 1}
                              onChange={(e) =>
                                actualizar({
                                  ...zona,
                                  imagen: {
                                    ...zona.imagen!,
                                    indice: Math.max(0, Number(e.target.value) - 1),
                                  },
                                })
                              }
                            />
                          </Dato>
                        </>
                      )}
                    </>
                  )}
                  <Dato nombre="Desborde">
                    <select
                      value={zona.desborde}
                      onChange={(e) => actualizar({ ...zona, desborde: e.target.value as 'anexo' })}
                    >
                      <option value="anexo">Anexo</option>
                      <option value="advertir">Advertir y pedir confirmación</option>
                    </select>
                  </Dato>
                  <div className="acciones">
                    <button
                      className="herramienta"
                      onClick={() => {
                        const copia = {
                          ...zona,
                          id: crypto.randomUUID(),
                          x: Math.min(d.ancho - zona.ancho, zona.x + 10),
                          y: Math.min(d.alto - zona.alto, zona.y + 10),
                        };
                        setV({ ...v, config: { ...v.config, zonas: [...v.config.zonas, copia] } });
                        setSeleccion(copia.id);
                      }}
                    >
                      <Icono nombre="duplicar" /> Duplicar
                    </button>
                    <button className="herramienta peligro" onClick={eliminar}>
                      <Icono nombre="eliminar" /> Eliminar zona
                    </button>
                  </div>
                </fieldset>
              ) : (
                <p>
                  Selecciona una zona en el lienzo. Pulsa Intro para recorrer las zonas y usa las
                  flechas para mover la selección.
                </p>
              )}
            </aside>
          </div>
          {vista && (
            <div className="preview-pdf">
              <h3>PDF real · datos de ejemplo</h3>
              <VisorPdf titulo="Vista previa PDF" url={vista} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
