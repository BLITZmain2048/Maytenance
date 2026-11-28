import { Herramientas } from './estilo/herramientas.tsx';
import { useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { VisorPdf } from './visor-pdf.tsx';
import { camposDe, type FormularioVersion, type PlantillaVersion } from '../shared/modelo.ts';
import { analizarLatex, type MensajeLatex } from '../shared/latex-refs.ts';
import { useEstadoLatex } from './estado-latex.ts';
import { Estado } from './estilo/estado.tsx';
import { Icono } from './estilo/icono.tsx';
function EstadoMotorLatex() {
  const { estado, error } = useEstadoLatex();
  const descripcion =
    error ||
    (estado?.estado === 'error'
      ? estado.mensaje
      : estado?.estado === 'listo'
        ? `Listo (${estado.motor} · ${estado.version})`
        : 'Preparando LaTeX (primera vez)…');
  return (
    <section className="estado-motor-latex" aria-labelledby="titulo-motor-latex">
      <div className="cabecera-panel">
        <h3 id="titulo-motor-latex">Motor LaTeX</h3>
        <p role="status" className="con-icono">
          <Icono nombre={error || estado?.estado === 'error' ? 'aviso' : 'informacion'} />{' '}
          {descripcion}
        </p>
      </div>
      {estado && (
        <details>
          <summary>Detalles del motor y paquetes</summary>
          <dl>
            <dt>Motor detectado</dt>
            <dd>{estado.motor ?? (estado.estado === 'preparando' ? 'Detectando…' : 'Ninguno')}</dd>
            {estado.version && (
              <>
                <dt>Versión</dt>
                <dd>{estado.version}</dd>
              </>
            )}
            {estado.cache && (
              <>
                <dt>Caché de Tectonic</dt>
                <dd>{estado.cache}</dd>
              </>
            )}
            <dt>Paquetes aprobados</dt>
            <dd>{estado.paquetes.join(', ')}</dd>
          </dl>
        </details>
      )}
    </section>
  );
}

export function EditorLatex({ inicial }: { inicial: PlantillaVersion }) {
  const [fuente, setFuente] = useState(inicial.fuente_latex ?? '');
  const [formularios, setFormularios] = useState<FormularioVersion[]>([]);
  const [fid, setFid] = useState(
    (inicial.config as typeof inicial.config & { formularioId?: string }).formularioId ?? '',
  );
  const [revision, setRevision] = useState(1),
    [resultado, setResultado] = useState<{ revision: number; ok: boolean } | null>(null);
  const [pdf, setPdf] = useState<{ url: string; revision: number } | null>(null);
  const [mensajes, setMensajes] = useState<MensajeLatex[]>([]),
    [ocupado, setOcupado] = useState(false);
  const codigo = useRef<HTMLTextAreaElement>(null),
    numeros = useRef<HTMLPreElement>(null);
  const formulario = formularios.find((f) => f.id === fid),
    lectura = inicial.estado !== 'borrador';
  useEffect(() => {
    api('/ing/formularios')
      .then((r) => setFormularios(r.formularios))
      .catch((e) => setMensajes([{ tipo: 'Error', linea: 1, columna: 1, mensaje: e.message }]));
  }, []);
  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf.url);
    },
    [pdf],
  );
  function cambiar(texto: string) {
    setFuente(texto);
    setRevision((n) => n + 1);
  }
  async function guardar() {
    if (!lectura)
      await api(
        '/ing/plantillas/' + inicial.id,
        { fuente_latex: fuente, config: { paginas: [], zonas: [], formularioId: fid } },
        'PUT',
      );
  }
  async function compilar() {
    if (!formulario) return;
    setOcupado(true);
    const n = revision;
    const validacion = analizarLatex(fuente, formulario.esquema);
    setMensajes(validacion.mensajes);
    try {
      await guardar();
      if (validacion.mensajes.some((m) => m.tipo === 'Error')) {
        setResultado({ revision: n, ok: false });
        return;
      }
      const r = await fetch('/api/ing/plantillas/' + inicial.id + '/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formularioId: fid }),
      });
      if (!r.ok) {
        const e = await r.json();
        setMensajes(e.detalles ?? [{ tipo: 'Error', linea: 1, columna: 1, mensaje: e.mensaje }]);
        setResultado({ revision: n, ok: false });
        return;
      }
      setPdf({ url: URL.createObjectURL(await r.blob()), revision: n });
      setResultado({ revision: n, ok: true });
      setMensajes([
        ...JSON.parse(decodeURIComponent(r.headers.get('X-Latex-Mensajes') ?? '%5B%5D')),
        { tipo: 'Información', linea: 1, columna: 1, mensaje: 'Compilación correcta' },
      ]);
    } catch (e) {
      setResultado({ revision: n, ok: false });
      setMensajes([{ tipo: 'Error', linea: 1, columna: 1, mensaje: (e as Error).message }]);
    } finally {
      setOcupado(false);
    }
  }
  function ir(linea: number) {
    const el = codigo.current;
    if (!el) return;
    const inicio =
      fuente
        .split('\n')
        .slice(0, linea - 1)
        .join('\n').length + (linea > 1 ? 1 : 0);
    el.focus();
    el.setSelectionRange(inicio, inicio);
    el.scrollTop = (linea - 1) * 21;
    if (numeros.current) numeros.current.scrollTop = el.scrollTop;
  }
  function insertar(texto: string) {
    const el = codigo.current;
    if (!el) return;
    const pos = el.selectionStart;
    cambiar(fuente.slice(0, pos) + texto + fuente.slice(el.selectionEnd));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos + texto.length, pos + texto.length);
    });
  }
  return (
    <section className="editor-latex">
      <Herramientas>
        <button
          className="herramienta"
          disabled={lectura || ocupado}
          onClick={() =>
            void guardar()
              .then(() =>
                setMensajes([
                  {
                    tipo: 'Información',
                    linea: 1,
                    columna: 1,
                    mensaje: 'Fuente y configuración guardadas',
                  },
                ]),
              )
              .catch((e) =>
                setMensajes([{ tipo: 'Error', linea: 1, columna: 1, mensaje: e.message }]),
              )
          }
        >
          <Icono nombre="guardar" /> Guardar fuente
        </button>
        <button className="herramienta" disabled={!fid || ocupado} onClick={() => void compilar()}>
          <Icono nombre="compilar" /> Compilar
        </button>
        {lectura && (
          <button
            className="herramienta"
            onClick={() =>
              void api('/ing/plantillas/' + inicial.id + '/borrador', {}).then((r) => {
                location.href = '/ing/plantillas/' + r.id;
              })
            }
          >
            <Icono nombre="duplicar" /> Crear nuevo borrador
          </button>
        )}
      </Herramientas>
      <h2>
        {inicial.nombre} · LaTeX · versión {inicial.version}
      </h2>
      <EstadoMotorLatex />
      <div className="acciones panel configuracion-latex">
        <label>
          Formulario para vincular{' '}
          <select
            aria-label="Formulario para vincular"
            value={fid}
            disabled={ocupado}
            onChange={(e) => {
              setFid(e.target.value);
              setRevision((n) => n + 1);
            }}
          >
            <option value="">Selecciona formulario</option>
            {formularios.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nombre} · v{f.version}
              </option>
            ))}
          </select>
        </label>
        <span role="status">
          Revisión {revision} ·{' '}
          {resultado?.revision === revision
            ? resultado.ok
              ? 'compilada correctamente'
              : 'falló'
            : 'pendiente de compilar'}
        </span>
      </div>
      <div className="latex-columnas">
        <div>
          <h3>Fuente LaTeX</h3>
          <div className="codigo-latex">
            <pre ref={numeros} aria-hidden="true">
              {fuente
                .split('\n')
                .map((_, i) => i + 1)
                .join('\n')}
            </pre>
            <textarea
              ref={codigo}
              aria-label="Fuente LaTeX"
              spellCheck={false}
              value={fuente}
              readOnly={lectura || ocupado}
              onScroll={(e) => {
                if (numeros.current) numeros.current.scrollTop = e.currentTarget.scrollTop;
              }}
              onChange={(e) => cambiar(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                  e.preventDefault();
                  void guardar();
                }
              }}
            />
          </div>
        </div>
        <div className="vista-latex">
          <h3>Vista previa PDF</h3>
          {pdf ? (
            <>
              {resultado?.ok === false && (
                <p className="aviso advertencia">
                  La compilación falló. Se muestra el último PDF válido.
                </p>
              )}
              <VisorPdf
                url={pdf.url}
                titulo={
                  pdf.revision === revision && resultado?.ok
                    ? 'PDF · revisión ' + pdf.revision
                    : 'Última compilación correcta: revisión ' + pdf.revision
                }
              />
            </>
          ) : (
            <p>Selecciona un formulario y compila para visualizar el PDF.</p>
          )}
        </div>
      </div>
      <section className="mensajes-latex" aria-label="Mensajes de compilación">
        <h3>Mensajes · revisión {resultado?.revision ?? revision}</h3>
        {mensajes.length ? (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Línea</th>
                  <th>Mensaje</th>
                </tr>
              </thead>
              <tbody>
                {mensajes.map((m, i) => (
                  <tr key={i} className={m.tipo === 'Error' ? 'error' : ''}>
                    <td>
                      <span className="con-icono">
                        <Icono nombre={m.tipo === 'Información' ? 'informacion' : 'aviso'} />
                        <Estado tipo="registro" valor={m.tipo} />
                      </span>
                    </td>
                    <td>
                      <button
                        className="mono"
                        aria-label={'Ir a línea y columna ' + m.linea + ':' + m.columna}
                        onClick={() => ir(m.linea)}
                      >
                        {m.linea}:{m.columna}
                      </button>
                    </td>
                    <td>{m.mensaje}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status">Los mensajes aparecen al compilar o guardar la fuente.</p>
        )}
      </section>
      <details className="panel referencias-panel">
        <summary>Insertar referencia</summary>
        <div className="referencias-latex">
          {formulario &&
            camposDe(formulario.esquema).map((c) => (
              <button
                disabled={lectura || ocupado}
                key={c.id}
                onClick={() =>
                  insertar(c.tipo === 'foto' ? `\\foto{${c.id}}{6cm}` : `\\campo{${c.id}}`)
                }
              >
                {c.etiqueta} · <code>{c.id}</code>
              </button>
            ))}
        </div>
      </details>
    </section>
  );
}
