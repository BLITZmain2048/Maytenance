import { Contrasena } from './usuarios.tsx';
import React, { useEffect, useState, createContext, useContext, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation } from 'react-router';
import type { Usuario } from '../shared/tipos.ts';
import { APP_NAME } from './config.ts';
import { Logo, MarcaAcceso } from './estilo/marca.tsx';
import './estilo/tokens.css';
import './estilo/base.css';
import './tema.css';
import './inc3.css';
import './estilo/marco.css';
import './estilo/ingenieria.css';
import './estilo/terreno.css';
const Ingenieria = lazy(() => import('./ingenieria.tsx').then((m) => ({ default: m.Ingenieria })));
const Trabajo = lazy(() => import('./trabajo.tsx').then((m) => ({ default: m.Trabajo })));
import { local } from './local.ts';
document.title = APP_NAME;
if ('serviceWorker' in navigator && import.meta.env.PROD)
  void navigator.serviceWorker.register('/sw.js');
async function api(ruta: string, body?: unknown) {
  const res = await fetch('/api' + ruta, {
    credentials: 'same-origin',
    ...(body !== undefined
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const datos = await res.json();
  if (!res.ok) throw Object.assign(new Error(datos.mensaje), { status: res.status, ...datos });
  return datos;
}
const Sesion = createContext<{ usuario: Usuario | null; actualizar: (u: Usuario | null) => void }>({
  usuario: null,
  actualizar: () => {},
});
function Inicio() {
  const [usuario, actualizar] = useState<Usuario | null>(null),
    [cargando, cargar] = useState(true),
    [error, setError] = useState(false),
    [revision, revisar] = useState(0);
  useEffect(() => {
    api('/auth/yo')
      .then(async (d) => {
        actualizar(d.usuario);
        await local.guardar('borradores', 'sesion', {
          usuario: d.usuario,
          expira: Date.now() + 12 * 3600000,
        });
      })
      .catch(async (e) => {
        if (e.status === 401) {
          await local.eliminar('borradores', 'sesion');
          return;
        }
        const guardada = await local.leer<{ usuario: Usuario; expira: number }>(
          'borradores',
          'sesion',
        );
        if (!e.status && guardada?.usuario.rol === 'tecnico' && guardada.expira > Date.now())
          actualizar(guardada.usuario);
        else setError(true);
      })
      .finally(() => cargar(false));
  }, [revision]);
  if (cargando)
    return (
      <p className="espera" role="status">
        Comprobando sesión…
      </p>
    );
  if (error)
    return (
      <main className="login">
        <h1>Sin conexión con el servidor</h1>
        <p>Comprueba que el servidor esté iniciado y vuelve a intentarlo.</p>
        <button
          onClick={() => {
            setError(false);
            cargar(true);
            revisar(revision + 1);
          }}
        >
          Reintentar
        </button>
      </main>
    );
  return (
    <Sesion.Provider value={{ usuario, actualizar }}>
      <Routes>
        <Route
          path="/contrasena"
          element={
            usuario ? (
              <Cambiar temporal={!!usuario.contrasena_temporal} />
            ) : (
              <Navigate to="/acceso" />
            )
          }
        />
        <Route
          path="/acceso"
          element={usuario ? <Navigate replace to={destino(usuario)} /> : <Acceso />}
        />
        <Route
          path="/ing/*"
          element={
            <Protegida rol="ingeniero">
              <Taller />
            </Protegida>
          }
        />
        <Route
          path="/tec/*"
          element={
            <Protegida rol="tecnico">
              <Tecnico />
            </Protegida>
          }
        />
        <Route
          path="*"
          element={<Navigate replace to={usuario ? destino(usuario) : '/acceso'} />}
        />
      </Routes>
    </Sesion.Provider>
  );
}
function destino(u: Usuario) {
  return u.rol === 'ingeniero' ? '/ing/plantillas' : '/tec/ordenes';
}
function Protegida({ rol, children }: { rol: string; children: React.ReactNode }) {
  const { usuario } = useContext(Sesion);
  const location = useLocation();
  if (!usuario) return <Navigate to="/acceso" replace state={{ desde: location.pathname }} />;
  if (usuario.contrasena_temporal) return <Cambiar temporal />;
  if (usuario.rol !== rol)
    return (
      <>
        <Cabecera />
        <main className="login">
          <h1>No autorizado</h1>
          <p>Tu cuenta no tiene permiso para acceder a este espacio.</p>
          <NavLink to={destino(usuario)}>Volver a mi espacio</NavLink>
        </main>
      </>
    );
  return children;
}
function Acceso() {
  const { actualizar } = useContext(Sesion);
  const [mostrar, setMostrar] = useState(false),
    [mensaje, setMensaje] = useState(''),
    [ocupado, setOcupado] = useState(false);
  const location = useLocation();
  const [desde, setDesde] = useState<string | null>(null);
  async function ingresar(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setMensaje('');
    const f = new FormData(e.currentTarget);
    try {
      const d = await api('/auth/ingresar', {
        nombreUsuario: f.get('usuario'),
        contrasena: f.get('clave'),
      });
      setDesde(location.state?.desde ?? destino(d.usuario));
      actualizar(d.usuario);
      await local.guardar('borradores', 'sesion', {
        usuario: d.usuario,
        expira: Date.now() + 12 * 3600000,
      });
    } catch (e) {
      const err = e as Error & { status?: number; reintentarEn?: number };
      setMensaje(
        err.status === 429
          ? `Acceso bloqueado. Vuelve a intentarlo en ${Math.ceil((err.reintentarEn ?? 900) / 60)} minutos.`
          : err.status === 401
            ? 'Nombre de usuario o contraseña incorrectos. Revisa tus datos.'
            : err.status
              ? 'No se pudo ingresar. Inténtalo de nuevo.'
              : 'Sin conexión con el servidor. Comprueba la conexión e inténtalo de nuevo.',
      );
    } finally {
      setOcupado(false);
    }
  }
  if (desde) return <Navigate replace to={desde} />;
  return (
    <main className="acceso">
      <section className="login">
        <MarcaAcceso />
        <div className="loginhead">
          <h1>Iniciar sesión</h1>
          <p>Ingresa con tu cuenta de trabajo.</p>
        </div>
        <form onSubmit={ingresar}>
          <label htmlFor="usuario">Nombre de usuario</label>
          <input id="usuario" name="usuario" autoComplete="username" required maxLength={100} />
          <label htmlFor="clave">Contraseña</label>
          <div className="password">
            <input
              id="clave"
              name="clave"
              type={mostrar ? 'text' : 'password'}
              autoComplete="current-password"
              required
              maxLength={1024}
            />
            <button type="button" aria-pressed={mostrar} onClick={() => setMostrar(!mostrar)}>
              {mostrar ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
          {mensaje && (
            <p className="aviso error" role="alert">
              {mensaje}
            </p>
          )}
          <button className="primary full" disabled={ocupado}>
            {ocupado ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
        <div className="loginfoot">El espacio disponible depende de los permisos de tu cuenta.</div>
      </section>
    </main>
  );
}
function Cabecera() {
  return (
    <header className="top">
      <Logo />
    </header>
  );
}
function Cambiar({ temporal = false }: { temporal?: boolean }) {
  const { actualizar } = useContext(Sesion);
  return (
    <Contrasena
      temporal={temporal}
      terminar={() => {
        void local.eliminar('borradores', 'sesion');
        actualizar(null);
      }}
    />
  );
}
function Salir() {
  const { actualizar } = useContext(Sesion);
  const [error, setError] = useState('');
  return (
    <>
      <NavLink to="/contrasena">Cambiar contraseña</NavLink>
      <button
        onClick={async () => {
          try {
            await api('/auth/salir', {});
            await local.eliminar('borradores', 'sesion');
            actualizar(null);
          } catch {
            setError('No se pudo cerrar la sesión. Inténtalo de nuevo.');
          }
        }}
      >
        Cerrar sesión
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
function Taller() {
  const { usuario } = useContext(Sesion);
  return <Ingenieria nombre={usuario!.nombre} pie={<Salir />} />;
}
function Tecnico() {
  const { usuario } = useContext(Sesion);
  return <Trabajo nombre={usuario!.nombre} usuarioId={usuario!.id} pie={<Salir />} />;
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <Suspense fallback={<p role="status">Cargando espacio de trabajo…</p>}>
      <Inicio />
    </Suspense>
  </BrowserRouter>,
);
