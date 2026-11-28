import { Herramientas } from './estilo/herramientas.tsx';
import { Estado } from './estilo/estado.tsx';
import { Icono } from './estilo/icono.tsx';
import { MarcaAcceso } from './estilo/marca.tsx';
import { useEffect, useState } from 'react';
import { etiquetasRol } from '../shared/etiquetas.ts';
import { api } from './api.ts';
import { Dato } from './componentes.tsx';
import type { Usuario } from '../shared/tipos.ts';

export function Usuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [mensaje, setMensaje] = useState('');
  const [temporal, setTemporal] = useState<{ clave: string; nombre: string }>();
  const [copiada, setCopiada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const bloquearAcciones = ocupado || !!temporal;
  const cargar = () =>
    api('/ing/usuarios')
      .then((d) => setUsuarios(d.usuarios))
      .catch((e) => setMensaje(e.message));
  useEffect(() => {
    void cargar();
  }, []);
  async function accion(ruta: string, datos: unknown, nombre = '') {
    setOcupado(true);
    setMensaje('');
    setCopiada(false);
    try {
      const r = await api('/ing/usuarios' + ruta, datos);
      if (r.temporal) setTemporal({ clave: r.temporal, nombre });
      await cargar();
      return true;
    } catch (e) {
      setMensaje((e as Error).message);
      return false;
    } finally {
      setOcupado(false);
    }
  }
  async function copiar(clave: string) {
    try {
      await navigator.clipboard.writeText(clave);
      setCopiada(true);
    } catch {
      setMensaje('Seleccione y copie la contraseña manualmente');
    }
  }
  return (
    <section className="panel usuarios">
      <Herramientas>
        <button
          className="herramienta"
          type="submit"
          form="form-nuevo-usuario"
          disabled={bloquearAcciones}
        >
          <Icono nombre="usuario" /> Crear usuario
        </button>
      </Herramientas>
      {mensaje && (
        <p className="aviso error" role="alert">
          {mensaje}
        </p>
      )}
      {temporal && (
        <aside className="aviso" aria-labelledby="titulo-clave-temporal">
          <h2 id="titulo-clave-temporal">Contraseña temporal de {temporal.nombre}</h2>
          <p>No se volverá a mostrar. Cópiela y entréguela al usuario por un medio seguro.</p>
          <div className="acciones">
            <output className="mono" aria-label="Contraseña temporal">
              {temporal.clave}
            </output>
            <button className="herramienta" onClick={() => void copiar(temporal.clave)}>
              <Icono nombre="duplicar" /> Copiar
            </button>
            <button
              className="herramienta"
              onClick={() => {
                setTemporal(undefined);
                setMensaje('');
              }}
            >
              <Icono nombre="aprobado" /> Listo
            </button>
            {copiada && <span role="status">Contraseña copiada</span>}
          </div>
        </aside>
      )}
      <form
        id="form-nuevo-usuario"
        className="crear-inline"
        aria-labelledby="titulo-nuevo-usuario"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          const datos = Object.fromEntries(new FormData(f));
          if (await accion('', datos, String(datos.nombre).trim())) f.reset();
        }}
      >
        <h2 id="titulo-nuevo-usuario">Nuevo usuario</h2>
        <Dato nombre="Nombre">
          <input name="nombre" required maxLength={200} />
        </Dato>
        <Dato nombre="Nombre de usuario">
          <input name="nombre_usuario" required maxLength={100} />
        </Dato>
        <Dato nombre="Rol">
          <select name="rol">
            <option value="tecnico">{etiquetasRol.tecnico}</option>
            <option value="ingeniero">{etiquetasRol.ingeniero}</option>
          </select>
        </Dato>
      </form>
      <h2>Registro de usuarios</h2>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              {[
                'Nombre',
                'Usuario',
                'Rol',
                'Estado',
                'Último ingreso',
                'Contraseña temporal',
                'Acciones',
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => {
              const estado = u.activo ? 'Desactivar' : 'Reactivar';
              return (
                <tr key={u.id}>
                  <td>{u.nombre}</td>
                  <td>
                    <code>{u.nombre_usuario}</code>
                  </td>
                  <td>{etiquetasRol[u.rol]}</td>
                  <td>
                    <Estado tipo="registro" valor={u.activo ? 'Activo' : 'Inactivo'} />
                  </td>
                  <td>
                    {u.ultimo_ingreso ? new Date(u.ultimo_ingreso).toLocaleString() : 'Nunca'}
                  </td>
                  <td>{u.contrasena_temporal ? 'Sí' : 'No'}</td>
                  <td>
                    <div className="acciones acciones-fila">
                      <button
                        className="herramienta"
                        aria-label={`Restablecer contraseña de ${u.nombre_usuario}`}
                        disabled={bloquearAcciones}
                        onClick={() => void accion('/' + u.id + '/restablecer', {}, u.nombre)}
                      >
                        <Icono nombre="clave" /> Restablecer contraseña
                      </button>
                      <button
                        className={u.activo ? 'herramienta peligro' : 'herramienta'}
                        aria-label={`${estado} ${u.nombre_usuario}`}
                        disabled={bloquearAcciones}
                        onClick={() => void accion('/' + u.id + '/estado', { activo: !u.activo })}
                      >
                        <Icono nombre={u.activo ? 'cerrar' : 'aprobado'} /> {estado}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Contrasena({ temporal, terminar }: { temporal: boolean; terminar: () => void }) {
  const [mensaje, setMensaje] = useState('');
  return (
    <main className="acceso">
      <section className="login">
        <MarcaAcceso />
        <div className="loginhead">
          <h1>{temporal ? 'Definir contraseña' : 'Cambiar contraseña'}</h1>
          <p>
            Mínimo 10 caracteres, distinta de la actual. Al guardar se cerrarán todas sus sesiones.
          </p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('/auth/contrasena', Object.fromEntries(new FormData(e.currentTarget)));
              terminar();
            } catch (e) {
              setMensaje((e as Error).message);
            }
          }}
        >
          <label>
            Contraseña {temporal ? 'temporal' : 'actual'}
            <input
              name="actual"
              type="password"
              autoComplete="current-password"
              required
              maxLength={1024}
            />
          </label>
          <label>
            Nueva contraseña
            <input
              name="nueva"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={1024}
            />
          </label>
          <label>
            Confirmar contraseña
            <input
              name="confirmacion"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={1024}
            />
          </label>
          {mensaje && (
            <p className="aviso error" role="alert">
              {mensaje}
            </p>
          )}
          <button className="primary">Guardar contraseña</button>
        </form>
      </section>
    </main>
  );
}
