import { Herramientas } from './estilo/herramientas.tsx';
import { Estado } from './estilo/estado.tsx';
import { Icono } from './estilo/icono.tsx';
import { etiquetaEnumeracion } from '../shared/etiquetas.ts';
import { analizarLatex } from '../shared/latex-refs.ts';
import { camposSistema } from '../shared/datos-sistema.ts';
import { etiquetasTipo } from '../shared/etiquetas.ts';
import { etiquetaZona } from './estilo/etiqueta-zona.ts';
import { useEffect, useState } from 'react';
import {
  camposDe,
  type PlantillaVersion,
  type FormularioVersion,
  type Vinculo,
} from '../shared/modelo.ts';
import { estadosVinculos, validarVinculos } from '../shared/vinculos.ts';
import { api } from './api.ts';
import { Dato, Mensaje } from './componentes.tsx';
export function Vinculacion() {
  const [plantillas, setPlantillas] = useState<PlantillaVersion[]>([]);
  const [formularios, setFormularios] = useState<FormularioVersion[]>([]);
  const [pid, setPid] = useState('');
  const [fid, setFid] = useState('');
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [nombre, setNombre] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [guardada, setGuardada] = useState('');
  const p = plantillas.find((p) => p.id === pid);
  const f = formularios.find((f) => f.id === fid);
  async function cargar() {
    try {
      const [a, b] = await Promise.all([api('/ing/plantillas'), api('/ing/formularios')]);
      setPlantillas(a.plantillas);
      setFormularios(b.formularios);
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  useEffect(() => {
    void cargar();
  }, []);
  useEffect(() => {
    if (!p) return;
    setVinculos(
      p.modalidad === 'latex' && f
        ? analizarLatex(p.fuente_latex ?? '', f.esquema).vinculos
        : p.config.zonas
            .filter((z) => z.campoId)
            .map((z) => ({ campoId: z.campoId, destino: { tipo: 'zona', zonaId: z.id } })),
    );
    setGuardada('');
  }, [pid, fid]);
  const estados =
    p && f
      ? p.modalidad === 'latex'
        ? [
            ...camposDe(f.esquema),
            ...camposSistema.filter((c) => vinculos.some((v) => v.campoId === c.id)),
          ].map((c) => ({
            campoId: c.id,
            estado:
              c.uso === 'operativo'
                ? 'operativo — no se imprime'
                : analizarLatex(p.fuente_latex ?? '', f.esquema).mensajes.some((m) =>
                      m.mensaje.includes(c.id),
                    )
                  ? 'incompatible'
                  : vinculos.some((v) => v.campoId === c.id)
                    ? 'vinculado'
                    : 'sin destino',
          }))
        : estadosVinculos(f.esquema, p.config, vinculos)
      : [];
  const zonasVinculables =
    p?.config.zonas
      .map((z, i) => ({ z, i }))
      .filter(({ z }) => ['texto', 'imagen', 'grilla_fotos'].includes(z.tipo)) ?? [];
  const errores =
    p && f
      ? p.modalidad === 'latex'
        ? analizarLatex(p.fuente_latex ?? '', f.esquema).mensajes.map((m) => m.mensaje)
        : validarVinculos(f.esquema, p.config, vinculos)
      : [];
  async function guardar() {
    if (!p || !f) throw new Error('Selecciona plantilla y formulario');
    // La tabla es la autoridad de vinculación; sincroniza también el campoId de cada zona.
    const config = {
      ...p.config,
      zonas: p.config.zonas.map((z) => ({
        ...z,
        campoId: vinculos.find((v) => v.destino.zonaId === z.id)?.campoId ?? '',
      })),
    };
    if (p.modalidad === 'pdf' && p.estado === 'borrador')
      await api('/ing/plantillas/' + p.id, { config }, 'PUT');
    const r = await api('/ing/vinculaciones', { plantillaId: pid, formularioId: fid, vinculos });
    setPlantillas(plantillas.map((a) => (a.id === pid ? { ...a, config } : a)));
    setGuardada(r.id);
    setMensaje(
      r.errores.length
        ? 'Guardado con errores: ' + r.errores.join('; ')
        : 'Vinculación guardada · cero errores',
    );
    return r.id;
  }
  async function accion(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e) {
      setMensaje((e as Error).message);
    }
  }
  return (
    <section className="panel vinculacion">
      <h2>Vínculo entre formulario e informe</h2>
      <p>
        Un campo puede ocupar varios destinos. Las instrucciones operativas quedan fuera del
        informe.
      </p>
      <Mensaje texto={mensaje} />
      <div className="acciones campos-vinculacion">
        <Dato nombre="Plantilla">
          <select value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">Selecciona plantilla</option>
            {plantillas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · v{p.version} · {etiquetaEnumeracion(p.estado)}
              </option>
            ))}
          </select>
        </Dato>
        <Dato nombre="Formulario">
          <select value={fid} onChange={(e) => setFid(e.target.value)}>
            <option value="">Selecciona formulario</option>
            {formularios.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nombre} · v{f.version} · {etiquetaEnumeracion(f.estado)}
              </option>
            ))}
          </select>
        </Dato>
      </div>
      <Herramientas>
        <button
          className="herramienta"
          disabled={!p || !f}
          onClick={() =>
            void accion(async () => {
              await guardar();
            })
          }
        >
          <Icono nombre="guardar" /> Guardar vinculación
        </button>
        <button
          className="herramienta"
          disabled={!p || !f || !nombre}
          onClick={() =>
            void accion(async () => {
              const id = guardada || (await guardar());
              const r = await api('/ing/publicaciones', { nombre, vinculacionId: id });
              setMensaje('Publicación creada: ' + r.nombre + ' · versiones inmutables');
              await cargar();
            })
          }
        >
          <Icono nombre="publicar" /> Publicar
        </button>
      </Herramientas>
      {p && f && (
        <div className="grupo-propiedades">
          {' '}
          <Dato nombre="Nombre de publicación">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </Dato>
        </div>
      )}
      {p && f && (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Campo</th>
                <th>Tipo</th>
                <th>{p.modalidad === 'latex' ? 'Referencias LaTeX' : 'Destinos PDF'}</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...camposDe(f.esquema),
                ...camposSistema.filter((c) => vinculos.some((v) => v.campoId === c.id)),
              ].map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.etiqueta}</strong>
                  </td>
                  <td>{c.id.startsWith('sistema:') ? 'Dato de sistema' : etiquetasTipo[c.tipo]}</td>
                  <td>
                    {c.uso === 'operativo' ? (
                      'No se imprime'
                    ) : p.modalidad === 'latex' ? (
                      vinculos
                        .filter((v) => v.campoId === c.id)
                        .map((v) => (
                          <code className="destino" key={v.destino.ref + ':' + v.destino.linea}>
                            {'\\' + v.destino.ref} · línea {v.destino.linea}
                          </code>
                        ))
                    ) : zonasVinculables.length ? (
                      <details className="destinos-editables">
                        <summary className="herramienta">
                          <Icono nombre="editar" /> Editar zonas de {c.etiqueta}
                        </summary>
                        <div className="opciones-zonas">
                          {zonasVinculables.map(({ z, i }) => (
                            <label className="destino" key={z.id}>
                              <input
                                type="checkbox"
                                aria-label={c.etiqueta + ' a zona ' + (i + 1)}
                                checked={vinculos.some(
                                  (v) => v.campoId === c.id && v.destino.zonaId === z.id,
                                )}
                                onChange={(e) => {
                                  setGuardada('');
                                  setVinculos([
                                    ...vinculos.filter((v) => v.destino.zonaId !== z.id),
                                    ...(e.target.checked
                                      ? [
                                          {
                                            campoId: c.id,
                                            destino: { tipo: 'zona' as const, zonaId: z.id },
                                          },
                                        ]
                                      : []),
                                  ]);
                                }}
                              />{' '}
                              Zona {i + 1} · pág. {z.pagina} · {etiquetaZona(z.tipo)}
                            </label>
                          ))}
                        </div>
                      </details>
                    ) : (
                      <span className="muted">Sin zonas disponibles</span>
                    )}
                    {p.modalidad === 'pdf' &&
                      c.uso !== 'operativo' &&
                      zonasVinculables
                        .filter(({ z }) =>
                          vinculos.some((v) => v.campoId === c.id && v.destino.zonaId === z.id),
                        )
                        .map(({ z, i }) => (
                          <small key={z.id}>
                            Zona {i + 1} · pág. {z.pagina}
                          </small>
                        ))}
                  </td>
                  <td>
                    <Estado
                      tipo="registro"
                      valor={rotuloEstado(estados.find((e) => e.campoId === c.id)?.estado)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(!p || !f) && (
        <div className="vacio">
          <p>
            {!p
              ? 'Selecciona una plantilla de informe para empezar.'
              : 'Selecciona el formulario que se usará en terreno.'}
          </p>
        </div>
      )}
      {errores.length > 0 && (
        <div className="aviso advertencia">
          <h3>Revisa antes de publicar</h3>
          <ul>
            {errores.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function rotuloEstado(valor = '') {
  return valor.charAt(0).toUpperCase() + valor.slice(1);
}
