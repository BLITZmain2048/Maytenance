import { Herramientas } from './estilo/herramientas.tsx';
import { Icono } from './estilo/icono.tsx';
import { Mensaje } from './componentes.tsx';
import { Estado } from './estilo/estado.tsx';
import { decimalEditable, formatearDecimal } from '../shared/numeros.ts';
import { etiquetasTipo } from '../shared/etiquetas.ts';
import { useState } from 'react';
import type { Actividad, Campo, EsquemaV2, FormularioVersion } from '../shared/modelo.ts';
import { validarEsquemaV2 } from '../shared/multiactividad.ts';
import { CampoEntrada } from './campo-entrada.tsx';
import { api } from './api.ts';
import { proponerId } from '../shared/formularios.ts';
const tipos: Campo['tipo'][] = [
  'texto',
  'texto_largo',
  'numero',
  'seleccion',
  'casilla',
  'fecha',
  'foto',
  'instruccion',
];
export function ConstructorV2({ inicial }: { inicial: FormularioVersion | null }) {
  const [v, setV] = useState(inicial),
    [nombre, setNombre] = useState(inicial?.nombre ?? ''),
    [e, setE] = useState<EsquemaV2>(
      inicial?.esquemaV2 ?? { formato: 2, generales: [], actividades: [], cierre: [] },
    ),
    [mensaje, setMensaje] = useState(''),
    [vista, setVista] = useState(false),
    [campoSeleccionado, setCampoSeleccionado] = useState<string | null>(null),
    [seccion, setSeccion] = useState('generales'),
    [etiqueta, setEtiqueta] = useState(''),
    [tipo, setTipo] = useState<Campo['tipo']>('texto');
  const publicada = v?.estado === 'publicada';
  const a = e.actividades.find((a) => a.id === seccion);
  const campos = a ? a.campos : seccion === 'generales' ? e.generales : e.cierre;
  function editarA(c: Partial<Actividad>) {
    setE({ ...e, actividades: e.actividades.map((x) => (x.id === seccion ? { ...x, ...c } : x)) });
  }
  function ponerCampos(campos: Campo[]) {
    if (a) editarA({ campos });
    else setE({ ...e, [seccion]: campos });
  }
  function editarC(id: string, c: Partial<Campo>) {
    ponerCampos(campos.map((x) => (x.id === id ? { ...x, ...c } : x)));
  }
  function idLibre(titulo: string, ids: string[]) {
    const base = proponerId(titulo);
    let id = base,
      n = 2;
    while (ids.includes(id)) id = base.slice(0, 40) + '_' + n++;
    return id;
  }
  function agregarActividad() {
    const id = idLibre(
      'actividad',
      [
        ...e.generales,
        ...e.cierre,
        ...e.actividades,
        ...e.actividades.flatMap((a) => a.campos),
      ].map((x) => x.id),
    );
    setE({
      ...e,
      actividades: [
        ...e.actividades,
        { id, titulo: 'Nueva actividad', tipo: 'fija', permiteNoAplica: false, campos: [] },
      ],
    });
    setSeccion(id);
  }
  function moverActividad(delta: number) {
    const items = [...e.actividades],
      n = items.findIndex((x) => x.id === seccion),
      destino = n + delta;
    if (destino < 0 || destino >= items.length) return;
    [items[n], items[destino]] = [items[destino], items[n]];
    setE({ ...e, actividades: items });
  }
  function duplicarActividad() {
    if (!a) return;
    const copia = structuredClone(a);
    copia.id = idLibre(
      a.id,
      [
        ...e.actividades,
        ...e.generales,
        ...e.cierre,
        ...e.actividades.flatMap((a) => a.campos),
      ].map((x) => x.id),
    );
    copia.titulo += ' (copia)';
    setE({ ...e, actividades: [...e.actividades, copia] });
    setSeccion(copia.id);
  }
  function agregarCampo() {
    if (!etiqueta.trim()) return;
    const id = idLibre(
      etiqueta,
      [...campos, ...e.actividades].map((c) => c.id),
    );
    ponerCampos([
      ...campos,
      {
        id,
        etiqueta: etiqueta.trim(),
        tipo,
        obligatorio: tipo !== 'instruccion',
        uso: tipo === 'instruccion' ? 'operativo' : 'informe',
        ...(tipo === 'foto' ? { fotos: { min: 0 } } : {}),
        ...(tipo === 'seleccion' ? { opciones: ['Conforme', 'Revisar'] } : {}),
      },
    ]);
    setCampoSeleccionado(id);
    setEtiqueta('');
  }
  async function guardar() {
    const errores = validarEsquemaV2(e);
    if (errores.length) {
      setMensaje(errores.join('; '));
      return;
    }
    try {
      const nueva = v
        ? await api('/ing/formularios/' + v.id, { esquema: e }, 'PUT')
        : await api('/ing/formularios', { nombre, esquema: e });
      setV(nueva);
      setMensaje('Formulario guardado');
    } catch (error) {
      setMensaje((error as Error).message);
    }
  }
  return (
    <section className={'constructor-v2' + (vista ? ' con-preview' : '')}>
      <Herramientas>
        <button className="herramienta" disabled={publicada} onClick={() => void guardar()}>
          <Icono nombre="guardar" /> Guardar formulario
        </button>
        <button className="herramienta" aria-pressed={vista} onClick={() => setVista(!vista)}>
          <Icono nombre="vista-previa" /> Vista previa móvil
        </button>
        {publicada && (
          <button
            className="herramienta"
            onClick={() => void api('/ing/formularios/' + v.id + '/borrador', {}).then(setV)}
          >
            <Icono nombre="duplicar" /> Crear borrador
          </button>
        )}
      </Herramientas>
      <Mensaje texto={mensaje} />
      <div className="acciones cabecera-editor">
        <label>
          Nombre del formulario
          <input disabled={!!v} value={nombre} onChange={(ev) => setNombre(ev.target.value)} />
        </label>
        {v && <Estado tipo="version" valor={v.estado} />}
      </div>
      <div className="constructor-layout">
        <nav className="arbol-secciones" aria-label="Secciones">
          <h3>Secciones</h3>
          <button
            className="fila-seleccionable"
            aria-pressed={seccion === 'generales'}
            onClick={() => {
              setSeccion('generales');
              setCampoSeleccionado(null);
            }}
          >
            Generales
          </button>
          <strong>Actividades</strong>
          {e.actividades.map((a) => (
            <button
              className="fila-seleccionable actividad-arbol"
              aria-pressed={seccion === a.id}
              key={a.id}
              onClick={() => {
                setSeccion(a.id);
                setCampoSeleccionado(null);
              }}
            >
              {a.titulo}
            </button>
          ))}
          <button
            className="fila-seleccionable"
            aria-pressed={seccion === 'cierre'}
            onClick={() => {
              setSeccion('cierre');
              setCampoSeleccionado(null);
            }}
          >
            Cierre
          </button>
          <div className="acciones acciones-secciones">
            <button className="herramienta" disabled={publicada} onClick={agregarActividad}>
              <Icono nombre="agregar" /> Agregar actividad
            </button>
          </div>
          {a && (
            <fieldset disabled={publicada} className="acciones-arbol">
              <div className="acciones">
                <button className="herramienta" onClick={() => moverActividad(-1)}>
                  <Icono nombre="subir" /> Subir actividad
                </button>
                <button className="herramienta" onClick={() => moverActividad(1)}>
                  <Icono nombre="bajar" /> Bajar actividad
                </button>
                <button className="herramienta" onClick={duplicarActividad}>
                  <Icono nombre="duplicar" /> Duplicar actividad
                </button>
                <button
                  className="herramienta peligro"
                  onClick={() => {
                    if (confirm('¿Eliminar actividad y sus campos del borrador?')) {
                      setE({ ...e, actividades: e.actividades.filter((x) => x.id !== a.id) });
                      setSeccion('generales');
                    }
                  }}
                >
                  <Icono nombre="eliminar" /> Eliminar actividad
                </button>
              </div>
            </fieldset>
          )}
        </nav>
        <fieldset className="propiedades-v2" disabled={publicada}>
          <h2>{a?.titulo ?? (seccion === 'generales' ? 'Generales' : 'Cierre')}</h2>
          {a && (
            <>
              <h3>Actividad</h3>
              <p className="muted">
                Identificador estable <code>{a.id}</code>
              </p>
              <label>
                Título
                <input value={a.titulo} onChange={(ev) => editarA({ titulo: ev.target.value })} />
              </label>
              <label>
                Instrucciones
                <textarea
                  value={a.instrucciones ?? ''}
                  onChange={(ev) => editarA({ instrucciones: ev.target.value })}
                />
              </label>
              <label>
                Tipo de actividad
                <select
                  value={a.tipo}
                  onChange={(ev) =>
                    editarA(
                      ev.target.value === 'fija'
                        ? { tipo: 'fija', repeticion: undefined }
                        : { tipo: 'repetible', repeticion: { min: 1, rotulo: 'Equipo {n}' } },
                    )
                  }
                >
                  <option value="fija">Fija</option>
                  <option value="repetible">Repetible</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={a.permiteNoAplica}
                  onChange={(ev) => editarA({ permiteNoAplica: ev.target.checked })}
                />
                Permitir No aplica
              </label>
              {a.repeticion && (
                <div className="grupo-propiedades">
                  <h3>Repetición</h3>
                  <label>
                    Mínimo de repeticiones
                    <input
                      type="number"
                      min="0"
                      value={a.repeticion.min}
                      onChange={(ev) =>
                        editarA({ repeticion: { ...a.repeticion!, min: Number(ev.target.value) } })
                      }
                    />
                  </label>
                  <label>
                    Máximo (vacío = sin límite)
                    <input
                      type="number"
                      min={a.repeticion.min}
                      value={a.repeticion.max ?? ''}
                      onChange={(ev) =>
                        editarA({
                          repeticion: {
                            ...a.repeticion!,
                            max: ev.target.value === '' ? undefined : Number(ev.target.value),
                          },
                        })
                      }
                    />
                  </label>
                  <label>
                    Rótulo de repetición
                    <input
                      value={a.repeticion.rotulo}
                      onChange={(ev) =>
                        editarA({ repeticion: { ...a.repeticion!, rotulo: ev.target.value } })
                      }
                    />
                  </label>
                  <label>
                    Campo de rótulo
                    <select
                      value={a.rotuloCampoId ?? ''}
                      onChange={(ev) => editarA({ rotuloCampoId: ev.target.value || undefined })}
                    >
                      <option value="">Usar patrón de rótulo</option>
                      {a.campos
                        .filter((c) => ['texto', 'numero', 'seleccion'].includes(c.tipo))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.etiqueta}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              )}
            </>
          )}
          <h3>Campos</h3>
          <div className="tabla-campos">
            <table>
              <thead>
                <tr>
                  <th>Identificador</th>
                  <th>Etiqueta</th>
                  <th>Tipo</th>
                  <th>Obligatorio</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {campos.map((c) => (
                  <tr key={c.id} className={campoSeleccionado === c.id ? 'seleccionada' : ''}>
                    <td>
                      <code>{c.id}</code>
                    </td>
                    <td>{c.etiqueta}</td>
                    <td>{etiquetasTipo[c.tipo]}</td>
                    <td>{c.obligatorio ? 'Sí' : 'No'}</td>
                    <td>
                      <div className="acciones acciones-fila">
                        <button
                          className="herramienta"
                          aria-pressed={campoSeleccionado === c.id}
                          aria-label={'Editar ' + c.etiqueta}
                          onClick={() => setCampoSeleccionado(c.id)}
                        >
                          <Icono nombre="editar" /> Editar
                        </button>
                        <button
                          className="herramienta peligro"
                          aria-label={'Eliminar campo ' + c.etiqueta}
                          onClick={() => ponerCampos(campos.filter((x) => x.id !== c.id))}
                        >
                          <Icono nombre="eliminar" /> Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {campos.map(
            (c, n) =>
              campoSeleccionado === c.id && (
                <article className="revision-paso" key={c.id}>
                  <small>{c.id}</small>
                  <label>
                    Etiqueta
                    <input
                      value={c.etiqueta}
                      onChange={(ev) => editarC(c.id, { etiqueta: ev.target.value })}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={c.obligatorio}
                      onChange={(ev) => editarC(c.id, { obligatorio: ev.target.checked })}
                    />
                    Obligatorio
                  </label>
                  <label>
                    Ayuda
                    <input
                      value={c.ayuda ?? ''}
                      onChange={(ev) => editarC(c.id, { ayuda: ev.target.value })}
                    />
                  </label>
                  <label>
                    Uso
                    <select
                      value={c.uso}
                      onChange={(ev) => editarC(c.id, { uso: ev.target.value as Campo['uso'] })}
                    >
                      <option value="informe">Informe</option>
                      <option value="operativo">Operativo — no se imprime</option>
                    </select>
                  </label>
                  {c.tipo === 'numero' && (
                    <>
                      <label>
                        Unidad
                        <input
                          value={c.unidad ?? ''}
                          onChange={(ev) => editarC(c.id, { unidad: ev.target.value })}
                        />
                      </label>
                      {(['min', 'max'] as const).map((k) => (
                        <label key={k}>
                          {k === 'min' ? 'Mínimo' : 'Máximo'}
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              c[(k + 'Texto') as 'minTexto' | 'maxTexto'] ??
                              (c[k] === undefined ? '' : formatearDecimal(c[k]!))
                            }
                            onChange={(ev) =>
                              editarC(c.id, {
                                [k]: decimalEditable(ev.target.value),
                                [k + 'Texto']: ev.target.value,
                              })
                            }
                          />
                        </label>
                      ))}
                    </>
                  )}
                  {c.tipo === 'seleccion' && (
                    <label>
                      Opciones (una por línea)
                      <textarea
                        value={c.opciones?.join('\n') ?? ''}
                        onChange={(ev) => editarC(c.id, { opciones: ev.target.value.split('\n') })}
                      />
                    </label>
                  )}
                  {c.tipo === 'foto' && (
                    <>
                      {(['min', 'max'] as const).map((k) => (
                        <label key={k}>
                          Fotos: {k === 'min' ? 'Mínimo' : 'Máximo'}
                          {k === 'max' ? ' (vacío = sin límite)' : ''}
                          <input
                            type="number"
                            min="0"
                            value={c.fotos?.[k] ?? ''}
                            onChange={(ev) =>
                              editarC(c.id, {
                                fotos: {
                                  min: c.fotos?.min ?? 0,
                                  ...c.fotos,
                                  [k]:
                                    ev.target.value === ''
                                      ? k === 'min'
                                        ? 0
                                        : undefined
                                      : Number(ev.target.value),
                                },
                              })
                            }
                          />
                        </label>
                      ))}
                    </>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={!!c.permiteNoAplica}
                      onChange={(ev) => editarC(c.id, { permiteNoAplica: ev.target.checked })}
                    />
                    Permitir No aplica al campo
                  </label>
                  <div className="acciones">
                    <button
                      disabled={!n}
                      onClick={() => {
                        const items = [...campos];
                        [items[n - 1], items[n]] = [items[n], items[n - 1]];
                        ponerCampos(items);
                      }}
                    >
                      Subir campo
                    </button>
                    <button
                      disabled={n === campos.length - 1}
                      onClick={() => {
                        const items = [...campos];
                        [items[n + 1], items[n]] = [items[n], items[n + 1]];
                        ponerCampos(items);
                      }}
                    >
                      Bajar campo
                    </button>
                    <button
                      onClick={() =>
                        ponerCampos([
                          ...campos,
                          {
                            ...structuredClone(c),
                            id: idLibre(
                              c.id,
                              campos.map((c) => c.id),
                            ),
                            etiqueta: c.etiqueta + ' (copia)',
                          },
                        ])
                      }
                    >
                      Duplicar campo
                    </button>
                    <button onClick={() => ponerCampos(campos.filter((x) => x.id !== c.id))}>
                      Eliminar campo
                    </button>
                  </div>
                </article>
              ),
          )}
          <label>
            Etiqueta de nuevo campo
            <input value={etiqueta} onChange={(ev) => setEtiqueta(ev.target.value)} />
          </label>
          <label>
            Tipo de campo
            <select value={tipo} onChange={(ev) => setTipo(ev.target.value as Campo['tipo'])}>
              {tipos.map((t) => (
                <option key={t} value={t}>
                  {etiquetasTipo[t]}
                </option>
              ))}
            </select>
          </label>
          <button className="herramienta" onClick={agregarCampo}>
            <Icono nombre="agregar" /> Agregar campo
          </button>
        </fieldset>
        {vista && (
          <aside className="tecnico preview-v2">
            <h2>Vista previa móvil</h2>
            <h3>{a?.titulo ?? seccion}</h3>
            <p>{a?.instrucciones}</p>
            {a && (
              <div className="acciones">
                <button>Realizada</button>
                <button>No realizada</button>
                {a.permiteNoAplica && <button>No aplica</button>}
              </div>
            )}
            {campos.map((c) => (
              <CampoEntrada key={c.id} campo={c} cambiar={() => {}} />
            ))}
          </aside>
        )}
      </div>
    </section>
  );
}
