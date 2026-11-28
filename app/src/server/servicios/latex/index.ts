import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, copyFile, readdir, stat, rm } from 'node:fs/promises';
import { join, resolve, basename } from 'node:path';
import { APP_DIR } from '../../config.ts';
import { generarDatos } from '../../../shared/latex-datos.ts';
import { analizarLatex, type MensajeLatex } from '../../../shared/latex-refs.ts';
import type { PortadaRender } from '../../../shared/portada.ts';
import type { EsquemaV2, RespuestasV2, Esquema, Respuestas } from '../../../shared/modelo.ts';
import type { DatosSistema } from '../../../shared/datos-sistema.ts';
import { buscarMotor, argumentosMotor, CACHE_TECTONIC, type MotorDetectado } from './motor.ts';
import { muestraInspeccion } from './muestra.ts';
export { argumentosMotor, type Motor } from './motor.ts';
import { paquetesNoAprobados } from '../../../shared/paquetes-latex.ts';
export function entornoLatex(carpeta: string, miktex = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    TECTONIC_CACHE_DIR: CACHE_TECTONIC,
    TECTONIC_UNTRUSTED_MODE: '1',
    TEMP: carpeta,
    TMP: carpeta,
    TMPDIR: carpeta,
    HOME: carpeta,
    USERPROFILE: carpeta,
    openin_any: 'p',
    openout_any: 'p',
  };
  for (const k of ['SystemRoot', 'WINDIR', 'PATH', 'LOCALAPPDATA'])
    if (process.env[k]) env[k] = process.env[k];
  // MiKTeX reutiliza su configuración y caché de fuentes entre trabajos.
  // El perfil temporal de la compilación sigue aislado.
  if (miktex && process.platform === 'win32') {
    if (process.env.APPDATA) env.APPDATA = process.env.APPDATA;
    env.MIKTEX_USERCONFIG =
      process.env.MIKTEX_USERCONFIG || (env.APPDATA ? join(env.APPDATA, 'MiKTeX') : undefined);
    env.MIKTEX_USERDATA =
      process.env.MIKTEX_USERDATA ||
      (env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'MiKTeX') : undefined);
  }
  return env;
}
export function ejecutar(
  comando: string,
  args: string[],
  cwd: string,
  limite = 30000,
  opciones: {
    salida?: { entradas: Map<string, number>; limite: number };
    mensajeTiempo?: () => string;
    miktex?: boolean;
  } = {},
): Promise<{ codigo: number; log: string }> {
  const { salida, mensajeTiempo = () => 'Tiempo límite de compilación', miktex } = opciones;
  return new Promise((resolveResult) => {
    const p = spawn(comando, args, {
      cwd,
      env: entornoLatex(cwd, miktex),
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
    });
    let log = '',
      terminado = false,
      motivoCorte = '';
    const matar = (motivo: string) => {
      if (motivoCorte) return;
      motivoCorte = motivo;
      if (p.pid && process.platform === 'win32') {
        const task = spawn(
          join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'),
          ['/PID', String(p.pid), '/T', '/F'],
          { shell: false, windowsHide: true },
        );
        task.on('error', () => p.kill());
        task.on('exit', (code) => {
          if (code !== 0) p.kill('SIGKILL');
        });
        const respaldo = setTimeout(() => p.kill('SIGKILL'), 500);
        respaldo.unref();
      } else if (p.pid) {
        try {
          process.kill(-p.pid, 'SIGKILL');
        } catch {
          p.kill('SIGKILL');
        }
      }
    };
    const timer = setTimeout(() => matar(mensajeTiempo()), limite);
    const vigilancia = args.includes('main.tex')
      ? setInterval(() => {
          void medirSalida(cwd, salida?.entradas ?? new Map())
            .then((n) => {
              if (n > (salida?.limite ?? limiteSalida(0)))
                matar('Salida del motor supera el límite (20 MB + 1,2 × imágenes de entrada)');
            })
            .catch(() => {});
        }, 100)
      : undefined;
    const recoger = (b: Buffer) => {
      log += b.toString();
      if (Buffer.byteLength(log) > 20 * 1024 * 1024)
        matar('Registro del motor supera el límite de 20 MB');
    };
    p.stdout.on('data', recoger);
    p.stderr.on('data', recoger);
    const fin = (codigo: number) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      clearInterval(vigilancia);
      resolveResult({
        codigo: motivoCorte ? -1 : codigo,
        log: (motivoCorte ? `main.tex:1: ${motivoCorte}\n` : '') + log.slice(-200000),
      });
    };
    p.on('error', (e) => {
      log += e.message;
      fin(-1);
    });
    p.on('close', (c) => fin(c ?? -1));
  });
}
export async function detectarMotor(): Promise<MotorDetectado | null> {
  return buscarMotor((comando) => ejecutar(comando, ['--version'], APP_DIR, 5000));
}
export function analizarLog(log: string): MensajeLatex[] {
  const mensajes: MensajeLatex[] = [];
  for (const l of log.split(/\r?\n/)) {
    const m = l.match(/(?:^|[(/])([^():]*\.tex):(\d+):\s*(.*)/);
    if (m)
      mensajes.push({
        tipo: 'Error',
        archivo: basename(m[1]),
        linea: Number(m[2]),
        columna: 1,
        mensaje: m[3],
      });
    else if (/^!/.test(l))
      mensajes.push({ tipo: 'Error', linea: 1, columna: 1, mensaje: l.slice(1).trim() });
    else if (/Warning|Overfull|Underfull|Rerun/.test(l))
      mensajes.push({
        tipo: 'Advertencia',
        linea: Number(l.match(/line[s]? (\d+)/)?.[1] ?? 1),
        columna: 1,
        mensaje: l,
      });
    else if (/^l\.\d+/.test(l) && mensajes.at(-1)?.tipo === 'Error')
      mensajes.at(-1)!.linea = Number(l.match(/^l\.(\d+)/)![1]);
  }
  const vistos = new Set<string>();
  return mensajes.filter((m) => {
    const clave = JSON.stringify([m.archivo ?? '', m.linea, m.mensaje]);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}
export type EntradaLatex = PortadaRender & {
  multi?: { esquema: EsquemaV2; respuestas: RespuestasV2 };
  fuente: string;
  esquema: Esquema;
  respuestas: Respuestas;
  leerFoto: (id: string) => Promise<Uint8Array>;
  recursos?: Record<string, Uint8Array>;
  sistema?: DatosSistema;
  paquete?: { estilo: Uint8Array; regular: Uint8Array; negrita: Uint8Array };
};
export async function prepararCarpeta(carpeta: string, entrada: EntradaLatex) {
  if (Buffer.byteLength(entrada.fuente) > 200 * 1024) throw new Error('Fuente LaTeX supera 200 KB');
  await mkdir(carpeta, { recursive: true });
  await mkdir(join(carpeta, 'fotos'));
  await mkdir(join(carpeta, 'fuentes'));
  await writeFile(join(carpeta, 'main.tex'), entrada.fuente);
  if (entrada.paquete) await writeFile(join(carpeta, 'bitacora.sty'), entrada.paquete.estilo);
  else await copyFile(join(APP_DIR, 'assets/latex/bitacora.sty'), join(carpeta, 'bitacora.sty'));
  for (const f of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'])
    if (entrada.paquete)
      await writeFile(
        join(carpeta, 'fuentes', f),
        f.includes('Bold') ? entrada.paquete.negrita : entrada.paquete.regular,
      );
    else await copyFile(join(APP_DIR, 'assets/fonts', f), join(carpeta, 'fuentes', f));
  for (const [nombre, bytes] of Object.entries(entrada.recursos ?? {})) {
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|pdf|tex)$/.test(nombre) || bytes.byteLength > 20 * 1024 * 1024)
      throw new Error('Recurso inválido');
    await writeFile(join(carpeta, nombre), bytes);
  }
  if (entrada.logo)
    await writeFile(
      join(carpeta, entrada.logo[0] === 0xff ? 'logo.jpg' : 'logo.png'),
      entrada.logo,
    );
  const fotos: Record<string, string[]> = {};
  let n = 0;
  for (const c of entrada.esquema.pasos.flatMap((p) => p.campos).filter((c) => c.tipo === 'foto')) {
    fotos[c.id] = [];
    const r = entrada.respuestas[c.id];
    if (r?.estado === 'valor' && Array.isArray(r.valor))
      for (const id of r.valor) {
        const bytes = await entrada.leerFoto(id);
        if (bytes.byteLength > 20 * 1024 * 1024) throw new Error('Foto demasiado grande');
        const ruta = `fotos/${++n}.jpg`;
        await writeFile(join(carpeta, ruta), bytes);
        fotos[c.id].push(ruta);
      }
  }
  for (const a of entrada.multi?.esquema.actividades ?? [])
    for (const i of entrada.multi!.respuestas.actividades[a.id] ?? [])
      for (const c of a.campos.filter((c) => c.tipo === 'foto')) {
        const key = `${a.id}/${i.instanciaId}/${c.id}`;
        fotos[key] = [];
        const r = i.campos[c.id];
        if (r?.estado === 'valor' && Array.isArray(r.valor))
          for (const id of r.valor) {
            const bytes = await entrada.leerFoto(id);
            const ruta = `fotos/${++n}.${bytes[0] === 0xff ? 'jpg' : 'png'}`;
            await writeFile(join(carpeta, ruta), bytes);
            fotos[key].push(ruta);
          }
      }
  await writeFile(
    join(carpeta, 'bitacora-datos.tex'),
    generarDatos(
      entrada.esquema,
      entrada.respuestas,
      fotos,
      entrada.sistema,
      entrada.multi,
      entrada,
    ),
  );
}
export function limiteSalida(bytesImagenes: number): number {
  return 20 * 1024 * 1024 + 1.2 * bytesImagenes;
}
export async function instantanea(carpeta: string): Promise<Map<string, number>> {
  const archivos = new Map<string, number>();
  for (const f of await readdir(carpeta, { withFileTypes: true }))
    if (f.isDirectory()) {
      for (const [ruta, bytes] of await instantanea(join(carpeta, f.name)))
        archivos.set(ruta, bytes);
    } else archivos.set(join(carpeta, f.name), (await stat(join(carpeta, f.name))).size);
  return archivos;
}
export async function medirSalida(carpeta: string, entradas: Map<string, number>): Promise<number> {
  let total = 0;
  for (const [ruta, bytes] of await instantanea(carpeta))
    total += Math.max(0, bytes - (entradas.get(ruta) ?? 0));
  return total;
}
type EstadoMotor = {
  estado: 'preparando' | 'listo' | 'error';
  motor: MotorDetectado | null;
  mensaje?: string;
};
let estadoMotor: EstadoMotor = { estado: 'preparando', motor: null };
let preparacion: Promise<void> | undefined;

export function estadoLatex() {
  const motor = estadoMotor.motor;
  return {
    estado: estadoMotor.estado,
    motor: motor?.nombre ?? null,
    version: motor?.version ?? null,
    cache: motor?.tipo === 'tectonic' ? CACHE_TECTONIC : null,
    mensaje: estadoMotor.mensaje,
  };
}

export function paquetesFaltantesMiKTeX(log: string): string[] {
  const paquetes = new Set<string>();
  for (const m of log.matchAll(
    /^[ \t]*package(?:Name|Id)?[ \t]*[:=][ \t]*([\w.-]+)[ \t]*\r?$|(?:The required file|File|archivo)\s+[`'"]([^'`"\s]+\.(?:sty|cls|def|fd|tex))['`"]\s+(?:not found|is missing|no encontrado)/gim,
  )) {
    paquetes.add(m[1] ?? m[2]);
  }
  return [...paquetes];
}

export const LIMITE_CALENTAMIENTO_MS = 300_000;
export async function calentarLatex(motor: MotorDetectado) {
  return compilar(
    await muestraInspeccion(),
    LIMITE_CALENTAMIENTO_MS,
    () => 'Tiempo límite de preparación de LaTeX (300 s)',
    motor,
  );
}

export function iniciarPreparacionLatex() {
  preparacion ??= (async () => {
    const inicio = Date.now();
    try {
      const motor = await detectarMotor();
      estadoMotor = { estado: 'preparando', motor };
      if (!motor) throw new Error('No hay motor LaTeX disponible');
      const r = await calentarLatex(motor);
      if (!r.pdf) {
        const errores = r.mensajes.filter((m) => m.tipo === 'Error');
        throw new Error(errores.map((m) => m.mensaje).join(' · '));
      }
      estadoMotor = { estado: 'listo', motor };
      console.log(
        `Preparación LaTeX OK (${motor.nombre} · ${motor.version}, ${Date.now() - inicio} ms)`,
      );
    } catch (e) {
      const mensaje = (e as Error).message;
      estadoMotor = { ...estadoMotor, estado: 'error', mensaje };
      console.error(`Preparación LaTeX falló (${Date.now() - inicio} ms). ${mensaje}`);
    }
  })();
  return preparacion;
}

let cola = Promise.resolve();
export async function compilarLatex(entrada: EntradaLatex, motor?: MotorDetectado) {
  const anterior = cola;
  let liberar!: () => void;
  cola = new Promise<void>((r) => {
    liberar = r;
  });
  await anterior;
  try {
    const segundos = Number(process.env.LATEX_TIEMPO_LIMITE_S);
    const limite = segundos > 0 && segundos <= 2_147_483 ? segundos * 1000 : 60_000;
    return await compilar(
      entrada,
      limite,
      () =>
        preparacion && estadoMotor.estado === 'preparando'
          ? 'LaTeX se está preparando por primera vez; reintente en unos minutos'
          : 'Tiempo límite de compilación LaTeX',
      motor,
    );
  } finally {
    liberar();
  }
}

async function compilar(
  entrada: EntradaLatex,
  limite: number,
  mensajeTiempo: () => string,
  motorElegido?: MotorDetectado,
) {
  let carpeta: string | undefined;
  try {
    if (Buffer.byteLength(entrada.fuente) > 200 * 1024)
      return {
        estado: 'error' as const,
        mensajes: [
          { tipo: 'Error' as const, linea: 1, columna: 1, mensaje: 'Fuente LaTeX supera 200 KB' },
        ],
        log: 'Fuente excesiva',
      };
    const validacion = analizarLatex(entrada.fuente, entrada.esquema, entrada.multi?.esquema);
    if (validacion.mensajes.some((m) => m.tipo === 'Error'))
      return {
        estado: 'error' as const,
        mensajes: validacion.mensajes,
        log: 'Validación estática',
      };
    const fuentesAdicionales = [
      ...Object.entries(entrada.recursos ?? {})
        .filter(([n]) => n.endsWith('.tex'))
        .map(([nombre, b]) => ({ nombre, fuente: Buffer.from(b).toString('utf8') })),
      {
        nombre: 'bitacora.sty',
        fuente: entrada.paquete
          ? Buffer.from(entrada.paquete.estilo).toString('utf8')
          : await readFile(join(APP_DIR, 'assets/latex/bitacora.sty'), 'utf8'),
      },
    ];
    const erroresPaquetes = fuentesAdicionales.flatMap((f) =>
      paquetesNoAprobados(f.fuente).map((m) => ({ ...m, archivo: f.nombre })),
    );
    if (erroresPaquetes.length)
      return { estado: 'error' as const, mensajes: erroresPaquetes, log: 'Validación de paquetes' };
    const motor = motorElegido ?? (await detectarMotor());
    if (!motor)
      return {
        estado: 'error' as const,
        mensajes: [
          {
            tipo: 'Error' as const,
            linea: 1,
            columna: 1,
            mensaje: 'No hay motor LaTeX disponible',
          },
        ],
        log: 'Sin motor',
      };
    if (motor.tipo === 'tectonic') await mkdir(CACHE_TECTONIC, { recursive: true });
    const raiz = resolve(APP_DIR, '.tmp/latex');
    await mkdir(raiz, { recursive: true });
    carpeta = await mkdtemp(join(raiz, 'trabajo-'));
    await prepararCarpeta(carpeta, entrada);
    const entradas = await instantanea(carpeta);
    const bytesImagenes = [...entradas].reduce(
      (total, [ruta, bytes]) => total + (/\.(?:jpe?g|png)$/i.test(ruta) ? bytes : 0),
      0,
    );
    const salida = { entradas, limite: limiteSalida(bytesImagenes) };
    const inicio = Date.now();
    let log = `Motor: ${motor.tipo} (${motor.comando})\n`,
      logFinal = '',
      codigo = 0;
    for (let pasada = 0; pasada < 3; pasada++) {
      const r = await ejecutar(
        motor.comando,
        argumentosMotor(motor),
        carpeta,
        Math.max(1, limite - (Date.now() - inicio)),
        { salida, mensajeTiempo, miktex: motor.miktex },
      );
      let archivoLog = '';
      try {
        archivoLog = await readFile(join(carpeta, 'main.log'), 'utf8');
      } catch {
        /* fallo antes del log */
      }
      const actual = r.log + '\n' + archivoLog;
      log += actual;
      logFinal = actual;
      codigo = r.codigo;
      if ((await medirSalida(carpeta, entradas)) > salida.limite) {
        codigo = -1;
        const mensaje =
          '\nmain.tex:1: Salida del motor supera el límite (20 MB + 1,2 × imágenes de entrada)';
        log += mensaje;
        logFinal += mensaje;
      }
      if (codigo !== 0 || !/Rerun|undefined references|Label\(s\) may have changed/i.test(actual))
        break;
    }
    const mensajes = analizarLog(logFinal);
    mensajes.unshift({
      tipo: 'Información',
      linea: 1,
      columna: 1,
      mensaje: 'Motor LaTeX: ' + motor.tipo,
    });
    if (codigo && motor.miktex) {
      const paquetes = paquetesFaltantesMiKTeX(log);
      if (paquetes.length)
        mensajes.unshift({
          tipo: 'Error',
          linea: 1,
          columna: 1,
          mensaje: `MiKTeX requiere instalar estos paquetes o archivos: ${paquetes.join(', ')}`,
        });
    }
    if (codigo && /fontconfig initialization failed/i.test(log))
      mensajes.unshift({
        tipo: 'Error',
        linea: 1,
        columna: 1,
        mensaje: `No se pudo inicializar Fontconfig (${motor.nombre})`,
      });
    if (codigo && /CreateDirectoryW|RegCreateKeyExW|access.denied|acceso denegado/i.test(log))
      mensajes.unshift({
        tipo: 'Error',
        linea: 1,
        columna: 1,
        mensaje: 'No hay motor LaTeX disponible: el entorno impide ejecutar MiKTeX',
      });
    let pdf: Uint8Array | undefined;
    if (!codigo && !mensajes.some((m) => m.tipo === 'Error'))
      try {
        pdf = await readFile(join(carpeta, 'main.pdf'));
      } catch {
        /* no produjo PDF */
      }
    if (!pdf && !mensajes.some((m) => m.tipo === 'Error'))
      mensajes.push({
        tipo: 'Error',
        linea: 1,
        columna: 1,
        mensaje: 'El motor no produjo un PDF utilizable',
      });
    return {
      motor: motor.tipo,
      estado: pdf ? ('correcta' as const) : ('error' as const),
      pdf,
      mensajes,
      log: log.slice(-20000),
    };
  } finally {
    if (
      carpeta &&
      resolve(carpeta).startsWith(
        resolve(APP_DIR, '.tmp/latex') + (process.platform === 'win32' ? '\\' : '/'),
      )
    )
      await rm(carpeta, { recursive: true, force: true });
  }
}
