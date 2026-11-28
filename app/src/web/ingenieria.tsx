import { DestinoHerramientas, Herramientas } from './estilo/herramientas.tsx';
import { Usuarios } from './usuarios.tsx';
import { Organizacion } from './organizacion.tsx';
import { etiquetasRol } from '../shared/etiquetas.ts';
import { EditorLatex } from './editor-latex.tsx';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { Logo } from './estilo/marca.tsx';
import { Icono, type NombreIcono } from './estilo/icono.tsx';
import { Estado } from './estilo/estado.tsx';
import { useEstadoLatex } from './estado-latex.ts';
import { api } from './api.ts';
import { EditorPdf } from './editor-pdf.tsx';
import { Constructor } from './constructor.tsx';
import { Vinculacion } from './vinculacion.tsx';
import { Ordenes, Revision, Informes } from './ordenes.tsx';
import { Dato, Mensaje } from './componentes.tsx';
import type { PlantillaVersion, FormularioVersion } from '../shared/modelo.ts';
const secciones: [string, string, NombreIcono][] = [
  ['plantillas', 'Plantillas', 'plantilla'],
  ['formularios', 'Formularios', 'formulario'],
  ['vinculaciones', 'Vinculación', 'vinculo'],
  ['ordenes', 'Órdenes', 'orden'],
  ['informes', 'Informes', 'informe'],
  ['usuarios', 'Usuarios', 'usuario'],
  ['organizacion', 'Organización', 'organizacion'],
];
export function Ingenieria({ nombre, pie }: { nombre: string; pie: ReactNode }) {
  const [, , seccion = 'plantillas', id] = useLocation().pathname.split('/');
  const titulo = secciones.find((s) => s[0] === seccion)?.[1] ?? 'Plantillas';
  const registro = seccion === 'ordenes' && !id;
  const [panelOrden, setPanelOrden] = useState<HTMLElement | null>(null);
  const [herramientas, setHerramientas] = useState<HTMLDivElement | null>(null);
  const [organizacion, setOrganizacion] = useState('');
  const { estado, error, conectado } = useEstadoLatex();
  useEffect(() => {
    const actualizar = () =>
      void api('/ing/organizacion')
        .then((d) => setOrganizacion(d.nombre))
        .catch(() => {});
    actualizar();
    addEventListener('maytenance-organizacion', actualizar);
    return () => removeEventListener('maytenance-organizacion', actualizar);
  }, []);
  const motor =
    error || estado?.estado === 'error'
      ? 'No disponible'
      : estado?.estado === 'listo'
        ? 'Listo'
        : 'Preparando…';
  return (
    <div className="taller inc3">
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="top">
        <Logo />
        <div className="top-contexto">
          {organizacion && <span>{organizacion}</span>}
          <span className="con-icono">
            <Icono nombre="usuario" />
            {nombre} · {etiquetasRol.ingeniero}
          </span>
        </div>
      </header>
      <nav className="menus" aria-label="Menú de aplicación">
        <details>
          <summary>Documentos</summary>
          <div className="menu-opciones">
            <NavLink to="/ing/plantillas">
              <Icono nombre="plantilla" /> Ver plantillas
            </NavLink>
            <NavLink to="/ing/formularios">
              <Icono nombre="formulario" /> Ver formularios
            </NavLink>
            <NavLink to="/ing/vinculaciones">
              <Icono nombre="publicar" /> Vincular y publicar
            </NavLink>
          </div>
        </details>
        <details>
          <summary>Trabajo</summary>
          <div className="menu-opciones">
            <NavLink to="/ing/ordenes">
              <Icono nombre="orden" /> Asignación y seguimiento
            </NavLink>
          </div>
        </details>
        <details>
          <summary>Resultados</summary>
          <div className="menu-opciones">
            <NavLink to="/ing/informes">
              <Icono nombre="informe" /> Ver informes
            </NavLink>
          </div>
        </details>
      </nav>
      <div
        className="toolbar"
        id="herramientas-taller"
        role="group"
        aria-label="Acciones de la pantalla"
        ref={setHerramientas}
      />
      <div className={registro ? 'layout con-propiedades' : 'layout'}>
        <aside className="tree">
          <h2 className="paneltitle">Explorador</h2>
          <div className="arbol-raiz">
            <span className="con-icono">
              <Icono nombre="organizacion" />
              {organizacion || 'Organización'}
            </span>
          </div>
          <nav aria-label="Documentos del taller">
            {secciones.map(([ruta, texto, icono]) => (
              <NavLink key={ruta} to={'/ing/' + ruta}>
                <Icono nombre={icono} /> {texto}
              </NavLink>
            ))}
          </nav>
          <div className="treefoot">Espacio de ingeniería</div>
        </aside>
        <main id="contenido">
          <div className="heading">
            <span className="muted">Ingeniería / {titulo}</span>
            <h1>
              {registro
                ? 'Órdenes de mantenimiento'
                : seccion === 'ordenes'
                  ? 'Revisión de OT'
                  : titulo}
            </h1>
            {registro && <p>Asignaciones y seguimiento de la ejecución en terreno.</p>}
          </div>
          <div className="workspace" key={seccion + '/' + id}>
            <DestinoHerramientas.Provider value={herramientas}>
              {seccion === 'usuarios' ? (
                <Usuarios />
              ) : seccion === 'organizacion' ? (
                <Organizacion />
              ) : seccion === 'plantillas' ? (
                <Plantillas id={id} />
              ) : seccion === 'formularios' ? (
                <Formularios id={id} />
              ) : seccion === 'vinculaciones' ? (
                <Vinculacion />
              ) : seccion === 'ordenes' ? (
                id ? (
                  <Revision id={id} />
                ) : (
                  <Ordenes panel={panelOrden} />
                )
              ) : (
                <Informes />
              )}
            </DestinoHerramientas.Provider>
          </div>
        </main>
        {registro && (
          <aside
            className="propiedades"
            id="propiedades-orden"
            tabIndex={-1}
            aria-labelledby="titulo-propiedades"
          >
            <h2 className="paneltitle" id="titulo-propiedades">
              Propiedades
            </h2>
            <div ref={setPanelOrden} />
          </aside>
        )}
      </div>
      <footer className="status">
        <span className="con-icono" role="status">
          <Icono nombre="sincronizar" />
          {!conectado
            ? 'Sin conexión'
            : error
              ? 'Servidor no disponible'
              : estado
                ? 'Conectado al servidor'
                : 'Comprobando conexión…'}
        </span>
        <span role="status">LaTeX · {motor}</span>
        <span className="spacer" />
        {pie}
      </footer>
    </div>
  );
}
function Plantillas({ id }: { id?: string }) {
  const [lista, setLista] = useState<PlantillaVersion[]>([]);
  const [v, setV] = useState<PlantillaVersion | null>(null);
  const [nueva, setNueva] = useState(false);
  const [ejemplos, setEjemplos] = useState<
    | {
        id: string;
        nombre: string;
        descripcion: string;
        actividades: number;
        modalidades: string[];
      }[]
    | null
  >(null);
  const [ejemploId, setEjemploId] = useState('');
  const ejemplo = ejemplos?.find((e) => e.id === ejemploId) ?? ejemplos?.[0];
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const nav = useNavigate();
  useEffect(() => {
    (id
      ? api('/ing/plantillas/' + id).then(setV)
      : api('/ing/plantillas').then((d) => setLista(d.plantillas))
    ).catch((e) => setMensaje(e.message));
  }, [id]);
  async function crear(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const d = Object.fromEntries(new FormData(e.currentTarget));
      const r = await api('/ing/plantillas', d);
      nav('/ing/plantillas/' + r.id);
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  if (v?.modalidad === 'latex') return <EditorLatex inicial={v} />;
  if (v) return <EditorPdf inicial={v} />;
  return (
    <section className="panel catalogo-ingenieria">
      <Mensaje texto={mensaje} />
      <h2>Plantillas de informe</h2>
      <Herramientas>
        <button
          className="herramienta"
          onClick={() => {
            setNueva(!nueva);
            setEjemplos(null);
          }}
          aria-expanded={nueva}
        >
          <Icono nombre="agregar" /> Nueva plantilla
        </button>
        <button
          className="herramienta"
          aria-expanded={!!ejemplos}
          onClick={() => {
            if (ejemplos) setEjemplos(null);
            else
              void api('/ing/ejemplos')
                .then((d) => {
                  setEjemplos(d.ejemplos);
                  setNueva(false);
                })
                .catch((e) => setMensaje(e.message));
          }}
        >
          <Icono nombre="formulario" /> Desde ejemplo
        </button>
        {nueva && (
          <button className="herramienta" type="submit" form="crear-plantilla">
            <Icono nombre="guardar" /> Crear plantilla
          </button>
        )}
        {ejemplo && (
          <button className="herramienta" type="submit" form="copiar-ejemplo" disabled={ocupado}>
            <Icono nombre="duplicar" /> Crear copia
          </button>
        )}
      </Herramientas>
      {nueva && (
        <form id="crear-plantilla" className="crear-inline" onSubmit={crear}>
          <Dato nombre="Nombre de plantilla">
            <input name="nombre" required />
          </Dato>
          <Dato nombre="Modalidad">
            <select name="modalidad">
              <option value="pdf">Diseñar sobre PDF</option>
              <option value="latex">Escribir en LaTeX</option>
            </select>
          </Dato>
        </form>
      )}
      {ejemplos ? (
        <section className="biblioteca" aria-label="Biblioteca de ejemplos">
          <h2>Desde ejemplo</h2>
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Ejemplo</th>
                  <th>Modalidad</th>
                  <th className="numero">Actividades</th>
                  <th>Descripción</th>
                </tr>
              </thead>
              <tbody>
                {ejemplos.map((e) => (
                  <tr key={e.id} data-seleccionada={e.id === ejemplo?.id}>
                    <td>
                      <button
                        type="button"
                        aria-pressed={e.id === ejemplo?.id}
                        onClick={() => setEjemploId(e.id)}
                      >
                        {e.nombre}
                      </button>
                    </td>
                    <td>{e.modalidades.map(modalidad).join(' / ')}</td>
                    <td className="numero">{e.actividades}</td>
                    <td>{e.descripcion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ejemplo ? (
            <form
              key={ejemplo.id}
              id="copiar-ejemplo"
              className="crear-inline"
              onSubmit={async (event) => {
                event.preventDefault();
                setOcupado(true);
                try {
                  const datos = Object.fromEntries(new FormData(event.currentTarget));
                  const r = await api('/ing/ejemplos/' + ejemplo.id + '/copiar', datos);
                  nav('/ing/plantillas/' + r.id);
                } catch (error) {
                  setMensaje((error as Error).message);
                } finally {
                  setOcupado(false);
                }
              }}
            >
              <h3>Copiar {ejemplo.nombre}</h3>
              <Dato nombre="Nombre de la copia">
                <input name="nombre" defaultValue={ejemplo.nombre + ' · copia'} required />
              </Dato>
              <Dato nombre="Modalidad">
                <select name="modalidad">
                  {ejemplo.modalidades.map((m) => (
                    <option key={m} value={m}>
                      {modalidad(m)}
                    </option>
                  ))}
                </select>
              </Dato>
            </form>
          ) : (
            <div className="vacio">
              <p>No hay ejemplos disponibles.</p>
            </div>
          )}
        </section>
      ) : lista.length ? (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Plantilla</th>
                <th>Modalidad</th>
                <th>Versión</th>
                <th>Estado</th>
                <th>Abrir</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td>{p.nombre}</td>
                  <td>{modalidad(p.modalidad)}</td>
                  <td>{p.version}</td>
                  <td>
                    <Estado tipo="version" valor={p.estado} />
                  </td>
                  <td>
                    <NavLink to={'/ing/plantillas/' + p.id}>
                      Abrir {p.nombre} v{p.version}
                    </NavLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !id &&
        !nueva &&
        !mensaje && (
          <div className="vacio">
            <p>Crea una plantilla para definir el formato de un informe.</p>
          </div>
        )
      )}
      {id && !mensaje && <p role="status">Cargando plantilla…</p>}
    </section>
  );
}
const modalidad = (valor: string) => (valor === 'latex' ? 'LaTeX' : 'PDF');

function Formularios({ id }: { id?: string }) {
  const [lista, setLista] = useState<FormularioVersion[]>([]);
  const [v, setV] = useState<FormularioVersion | null>(null);
  const [mensaje, setMensaje] = useState('');
  const nav = useNavigate();
  useEffect(() => {
    if (id === 'nuevo') return;
    (id
      ? api('/ing/formularios/' + id).then(setV)
      : api('/ing/formularios').then((d) => setLista(d.formularios))
    ).catch((e) => setMensaje(e.message));
  }, [id]);
  if (id === 'nuevo' || v) return <Constructor inicial={v} />;
  return (
    <section className="panel catalogo-ingenieria">
      <Mensaje texto={mensaje} />
      <h2>Formularios de terreno</h2>
      <Herramientas>
        <button className="herramienta" onClick={() => nav('/ing/formularios/nuevo')}>
          <Icono nombre="agregar" /> Nuevo formulario
        </button>
      </Herramientas>
      {lista.length ? (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Formulario</th>
                <th>Versión</th>
                <th>Estado</th>
                <th>Abrir</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((f) => (
                <tr key={f.id}>
                  <td>{f.nombre}</td>
                  <td>{f.version}</td>
                  <td>
                    <Estado tipo="version" valor={f.estado} />
                  </td>
                  <td>
                    <NavLink to={'/ing/formularios/' + f.id}>
                      Abrir {f.nombre} v{f.version}
                    </NavLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !mensaje &&
        (id ? (
          <p role="status">Cargando formulario…</p>
        ) : (
          <div className="vacio">
            <p>Agrega un formulario para registrar actividades y mediciones en terreno.</p>
          </div>
        ))
      )}
    </section>
  );
}
