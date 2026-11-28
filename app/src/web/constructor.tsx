import { Herramientas } from './estilo/herramientas.tsx';
import { Icono } from './estilo/icono.tsx';
import { decimalEditable, formatearDecimal } from '../shared/numeros.ts';
import { ConstructorV2 } from './constructor-v2.tsx';
import { etiquetasTipo } from '../shared/etiquetas.ts';
import { useState } from 'react';
import { camposDe, type Campo, type Esquema, type FormularioVersion } from '../shared/modelo.ts';
import { proponerId } from '../shared/formularios.ts';
import { api } from './api.ts';
import { Dato, Mensaje } from './componentes.tsx';
import { CampoEntrada } from './campo-entrada.tsx';
const tipos = [
  'instruccion',
  'texto',
  'texto_largo',
  'numero',
  'seleccion',
  'casilla',
  'fecha',
  'foto',
] as const;
function ConstructorV1({ inicial }: { inicial: FormularioVersion | null }) {
  const [v, setV] = useState(inicial);
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [esquema, setEsquema] = useState<Esquema>(
    inicial?.esquema ?? { pasos: [{ id: crypto.randomUUID(), titulo: 'Inspección', campos: [] }] },
  );
  const [etiqueta, setEtiqueta] = useState('');
  const [tipo, setTipo] = useState<Campo['tipo']>('texto');
  const [paso, setPaso] = useState(0);
  const [mensaje, setMensaje] = useState('');
  const [activo, setActivo] = useState('');
  const publicada = v?.estado === 'publicada';
  function editar(id: string, cambio: Partial<Campo>) {
    setEsquema((e) => ({
      pasos: e.pasos.map((p) => ({
        ...p,
        campos: p.campos.map((c) => (c.id === id ? { ...c, ...cambio } : c)),
      })),
    }));
    if (cambio.id) {
      setActivo(cambio.id);
      setMensaje(
        'Cambiar el identificador puede romper vínculos existentes. Revisa la tabla de vinculación.',
      );
    }
  }
  function agregar() {
    if (!etiqueta.trim()) return;
    let id = proponerId(etiqueta);
    let numero = 2;
    while (camposDe(esquema).some((c) => c.id === id))
      id = proponerId(etiqueta).slice(0, 44) + '_' + numero++;
    const c: Campo = {
      id,
      etiqueta: etiqueta.trim(),
      tipo,
      obligatorio: tipo !== 'instruccion',
      uso: tipo === 'instruccion' ? 'operativo' : 'informe',
      ...(tipo === 'foto' ? { fotos: { min: 1, max: 3 } } : {}),
      ...(tipo === 'seleccion' ? { opciones: ['Conforme', 'Requiere atención'] } : {}),
    };
    setEsquema((e) => ({
      pasos: e.pasos.map((p, i) => (i === paso ? { ...p, campos: [...p.campos, c] } : p)),
    }));
    setActivo(id);
    setEtiqueta('');
  }
  function mover(id: string, destinoPaso: number, indice: number) {
    const c = camposDe(esquema).find((c) => c.id === id);
    if (!c) return;
    setEsquema((e) => ({
      pasos: e.pasos.map((p, i) => {
        const campos = p.campos.filter((c) => c.id !== id);
        if (i === destinoPaso) campos.splice(Math.max(0, Math.min(indice, campos.length)), 0, c);
        return { ...p, campos };
      }),
    }));
  }
  async function guardar() {
    try {
      const nueva = v
        ? await api('/ing/formularios/' + v.id, { esquema }, 'PUT')
        : await api('/ing/formularios', { nombre, esquema });
      setV(nueva);
      setMensaje('Formulario guardado');
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  const c = camposDe(esquema).find((c) => c.id === activo);
  return (
    <section>
      <h2>{v ? 'Formulario · v' + v.version : 'Nuevo formulario'}</h2>
      <Herramientas>
        {publicada ? (
          <button
            className="herramienta"
            onClick={async () => {
              try {
                const nueva = await api('/ing/formularios/' + v!.id + '/borrador', {});
                setV(nueva);
                setMensaje('Nuevo borrador creado');
              } catch (e) {
                setMensaje((e as Error).message);
              }
            }}
          >
            <Icono nombre="duplicar" /> Editar en nuevo borrador
          </button>
        ) : (
          <button className="herramienta" onClick={() => void guardar()}>
            <Icono nombre="guardar" /> Guardar formulario
          </button>
        )}
      </Herramientas>
      <Mensaje texto={mensaje} />
      <div className="constructor-grid">
        <div>
          <fieldset disabled={publicada}>
            <Dato nombre="Nombre del formulario">
              <input value={nombre} disabled={!!v} onChange={(e) => setNombre(e.target.value)} />
            </Dato>
            <div className="acciones">
              <Dato nombre="Etiqueta inicial">
                <input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />
              </Dato>
              <Dato nombre="Tipo de campo nuevo">
                <select value={tipo} onChange={(e) => setTipo(e.target.value as Campo['tipo'])}>
                  {tipos.map((t) => (
                    <option key={t} value={t}>
                      {etiquetasTipo[t]}
                    </option>
                  ))}
                </select>
              </Dato>
              <button onClick={agregar}>Agregar campo</button>
            </div>
            <div className="acciones">
              <Dato nombre="Paso de destino">
                <select value={paso} onChange={(e) => setPaso(Number(e.target.value))}>
                  {esquema.pasos.map((p, i) => (
                    <option key={p.id} value={i}>
                      {p.titulo}
                    </option>
                  ))}
                </select>
              </Dato>
              <button
                onClick={() => {
                  setEsquema({
                    ...esquema,
                    pasos: [
                      ...esquema.pasos,
                      { id: crypto.randomUUID(), titulo: 'Nuevo paso', campos: [] },
                    ],
                  });
                  setPaso(esquema.pasos.length);
                }}
              >
                Agregar paso
              </button>
            </div>
            {esquema.pasos.map((p, pi) => (
              <section className="paso-constructor" key={p.id}>
                <Dato nombre={'Título del paso ' + (pi + 1)}>
                  <input
                    value={p.titulo}
                    onChange={(e) =>
                      setEsquema({
                        pasos: esquema.pasos.map((a, i) =>
                          i === pi ? { ...a, titulo: e.target.value } : a,
                        ),
                      })
                    }
                  />
                </Dato>
                {p.campos.map((c, ci) => (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      mover(e.dataTransfer.getData('text/plain'), pi, ci);
                    }}
                    className={'fila-campo ' + (activo === c.id ? 'activa' : '')}
                  >
                    <button className="campo-seleccionar" onClick={() => setActivo(c.id)}>
                      {c.etiqueta}
                      <small>
                        {etiquetasTipo[c.tipo]} · {c.uso}
                      </small>
                    </button>
                    <button
                      aria-label={'Subir ' + c.etiqueta}
                      disabled={ci === 0}
                      onClick={() => mover(c.id, pi, ci - 1)}
                    >
                      Subir
                    </button>
                    <button
                      aria-label={'Bajar ' + c.etiqueta}
                      disabled={ci === p.campos.length - 1}
                      onClick={() => mover(c.id, pi, ci + 1)}
                    >
                      Bajar
                    </button>
                    <button
                      aria-label={'Eliminar ' + c.etiqueta}
                      onClick={() =>
                        setEsquema({
                          pasos: esquema.pasos.map((p) => ({
                            ...p,
                            campos: p.campos.filter((a) => a.id !== c.id),
                          })),
                        })
                      }
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
                <div
                  className="soltar"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    mover(e.dataTransfer.getData('text/plain'), pi, p.campos.length);
                  }}
                >
                  Arrastra aquí para mover al final del paso
                </div>
              </section>
            ))}
            {c && (
              <section className="edicion-campo">
                <h3>Editar campo</h3>
                <Dato nombre="Etiqueta">
                  <input
                    value={c.etiqueta}
                    onChange={(e) => editar(c.id, { etiqueta: e.target.value })}
                  />
                </Dato>
                <Dato nombre="Identificador estable">
                  <input value={c.id} onChange={(e) => editar(c.id, { id: e.target.value })} />
                </Dato>
                <Dato nombre="Tipo">
                  <select
                    value={c.tipo}
                    onChange={(e) =>
                      editar(c.id, {
                        tipo: e.target.value as Campo['tipo'],
                        ...(e.target.value === 'foto' ? { fotos: { min: 1, max: 3 } } : {}),
                        ...(e.target.value === 'seleccion'
                          ? { opciones: ['Conforme', 'Requiere atención'] }
                          : {}),
                      })
                    }
                  >
                    {tipos.map((t) => (
                      <option key={t} value={t}>
                        {etiquetasTipo[t]}
                      </option>
                    ))}
                  </select>
                </Dato>
                <Dato nombre="Ayuda">
                  <textarea
                    value={c.ayuda ?? ''}
                    onChange={(e) => editar(c.id, { ayuda: e.target.value })}
                  />
                </Dato>
                <Dato nombre="Uso">
                  <select
                    value={c.uso}
                    onChange={(e) => editar(c.id, { uso: e.target.value as 'informe' })}
                  >
                    <option value="informe">Informe</option>
                    <option value="operativo">Operativo — no se imprime</option>
                  </select>
                </Dato>
                <label>
                  <input
                    type="checkbox"
                    checked={c.obligatorio}
                    onChange={(e) => editar(c.id, { obligatorio: e.target.checked })}
                  />{' '}
                  Obligatorio
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!c.permiteNoAplica}
                    onChange={(e) => editar(c.id, { permiteNoAplica: e.target.checked })}
                  />{' '}
                  Permite No aplica
                </label>
                {c.tipo === 'numero' && (
                  <>
                    <Dato nombre="Unidad">
                      <input
                        value={c.unidad ?? ''}
                        onChange={(e) => editar(c.id, { unidad: e.target.value })}
                      />
                    </Dato>
                    {(['min', 'max'] as const).map((k) => (
                      <Dato
                        key={k}
                        nombre={k === 'min' ? 'Mínimo del criterio' : 'Máximo del criterio'}
                      >
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            c[(k + 'Texto') as 'minTexto' | 'maxTexto'] ??
                            (c[k] === undefined ? '' : formatearDecimal(c[k]!))
                          }
                          onChange={(e) =>
                            editar(c.id, {
                              [k]: decimalEditable(e.target.value),
                              [k + 'Texto']: e.target.value,
                            })
                          }
                        />
                      </Dato>
                    ))}
                  </>
                )}
                {c.tipo === 'seleccion' && (
                  <Dato nombre="Opciones (una por línea)">
                    <textarea
                      value={c.opciones?.join('\n') ?? ''}
                      onChange={(e) => editar(c.id, { opciones: e.target.value.split('\n') })}
                    />
                  </Dato>
                )}
                {c.tipo === 'foto' &&
                  (['min', 'max'] as const).map((k) => (
                    <Dato key={k} nombre={k === 'min' ? 'Fotos mínimas' : 'Fotos máximas'}>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={c.fotos?.[k] ?? 1}
                        onChange={(e) =>
                          editar(c.id, {
                            fotos: {
                              min: c.fotos?.min ?? 1,
                              max: c.fotos?.max ?? 1,
                              [k]: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </Dato>
                  ))}
              </section>
            )}
          </fieldset>
        </div>
        <aside className="movil-preview">
          <div className="movil-cabecera">Vista previa móvil · formulario</div>
          {esquema.pasos.map((p, i) => (
            <section key={p.id}>
              <h3>
                Paso {i + 1} · {p.titulo}
              </h3>
              {p.campos.map((c) => (
                <CampoEntrada key={c.id} campo={c} cambiar={() => {}} deshabilitado />
              ))}
            </section>
          ))}
        </aside>
      </div>
    </section>
  );
}

export function Constructor(props: { inicial: FormularioVersion | null }) {
  return !props.inicial || props.inicial.nativaV2 ? (
    <ConstructorV2 {...props} />
  ) : (
    <ConstructorV1 {...props} />
  );
}
