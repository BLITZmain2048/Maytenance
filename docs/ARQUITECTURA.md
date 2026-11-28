# Arquitectura y contratos — Bitácora de mantenimiento v0.1

Responsable de alcance y arquitectura: Claude. Implementación: Codex. Este documento es el contrato; si algo no encaja, Codex lo propone en `docs/PREGUNTAS.md` y continúa con la opción más conservadora.

## 1. Entorno y ejecución
- Node 22.23 (portátil en `.herramientas/node/`, sin red). TypeScript ejecutado directamente por Node (type stripping): **solo sintaxis borrable** (nada de `enum`, `namespace`, parameter properties); importaciones con extensión `.ts`.
- Dependencias fijas en `app/package.json` (ya instaladas). **No agregar dependencias**: si una es imprescindible, pedirla en `docs/PREGUNTAS.md` (Claude la instala desde otra máquina).
- `node_modules/.bin` no existe (instalado sin bin-links). Los scripts de `package.json` deben invocar `node node_modules/<pkg>/...` explícitamente, y además existir `scripts/*.mjs` ejecutables con `node.exe` para Windows.
- Estructura:
  ```
  app/
    src/shared/      tipos, validación de formularios, motor de render (PDF y LaTeX), escape LaTeX, manifiesto ZIP — sin dependencias de servidor
    src/server/      Fastify: auth, rutas /api, repositorio (PGlite), almacenamiento, compilador LaTeX, retención
    src/web/         React + react-router (Vite). PWA: service worker propio + IndexedDB (idb)
    tools/regenerar.ts   regenera el informe desde un ZIP sin servidor ni BD
    assets/fonts/    DejaVu Sans (regular, bold) + licencia — usadas por pdf-lib y por LaTeX
    migrations/      SQL compatible con PostgreSQL (numeradas)
    datos/           (gitignored) BD PGlite, archivos privados, credenciales demo
    tests/           vitest
  docs/  propuestas/  .herramientas/
  ```
- Un solo proceso servidor en `127.0.0.1:8787` (configurable `HOST`, `PORT`) sirve `/api` y el frontend compilado. En desarrollo, Vite en 5173 con proxy `/api`.

## 2. Persistencia
- PGlite (PostgreSQL en WASM) con directorio `app/datos/db`. Todo acceso pasa por una interfaz `Repositorio` para poder cambiar a PostgreSQL/Supabase. SQL en `migrations/` sin funciones específicas de PGlite.
- Archivos privados en `app/datos/archivos/<org>/<uuid>` mediante la interfaz `AlmacenArchivos { guardar, leer, eliminar, existe }` (implementación local; Supabase Storage pendiente). Nunca servidos estáticamente.
- Una organización en v1 (`org_id` presente en todas las tablas y comprobado en cada consulta).

## 3. Modelo de datos (cinco entidades separadas + soporte)
- `usuarios(id uuid, org_id, nombre_usuario unique, nombre, rol 'ingeniero'|'tecnico', hash_contrasena, es_demo bool, activo, creado_en)`
- `sesiones(id_hash pk, usuario_id, creada_en, expira_en, ultimo_uso)` — token aleatorio de 32 bytes en cookie `bm_sesion` httpOnly, SameSite=Strict, Secure si HTTPS; en BD solo su SHA-256.
- `intentos_acceso(clave pk, fallos, bloqueado_hasta, ultimo_fallo)` — clave = nombre_usuario normalizado; además límite por IP en memoria.
- **Plantilla del informe**: `plantillas(id, org_id, nombre, modalidad 'pdf'|'latex', ...)` + `plantilla_versiones(id, plantilla_id, version int, estado 'borrador'|'publicada', pdf_base_archivo_id, fuente_latex text, config jsonb, recursos jsonb, creada_en, publicada_en)`.
  - `config` PDF: `{ paginas:[{numero, ancho, alto, rotacion}], zonas:[Zona] }`.
- **Formulario de terreno**: `formularios(id, org_id, nombre)` + `formulario_versiones(id, formulario_id, version, estado, esquema jsonb)`.
- **Vinculaciones**: `vinculacion_versiones(id, org_id, plantilla_version_id, formulario_version_id, version, estado, vinculos jsonb, no_impresos jsonb)`.
- **Publicación** (conjunto congelado): `publicaciones(id, org_id, nombre, plantilla_version_id, formulario_version_id, vinculacion_version_id, publicada_en, publicada_por)`. Las versiones publicadas son inmutables (el servidor rechaza modificarlas; editar crea un borrador nuevo).
- **Ejecución de la orden**: `ordenes(id, org_id, codigo 'OT-125', titulo, equipo, ubicacion, tecnico_id, publicacion_id, inicio_previsto, fin_previsto, duracion_prevista_min, estado_trabajo, creada_por, creada_en)` y `ejecuciones(id, orden_id unique, respuestas jsonb, revision int, primera_recepcion_en, respuestas_vencen_en, entregada_en, ...)` + `ejecucion_eventos(id, ejecucion_id, op_id unique, tipo 'inicio'|'pausa'|'reanudacion'|'impedimento'|'entrega'|'devolucion', motivo, ocurrido_en, recibido_en)`.
  - `estado_trabajo`: asignada → en_ejecucion ⇄ pausada → terminada_en_terreno → en_revision → aprobada (o devuelta → en_ejecucion). **Estado de envío** se calcula aparte: completo / con archivos pendientes.
- **Informe generado**: `informes(id, orden_id, publicacion_id, archivo_id, revision_respuestas, generado_en, generado_por, vence_en, advertencias jsonb)`.
- `archivos(id uuid, org_id, propietario_id, tipo 'evidencia'|'pdf_base'|'recurso_plantilla'|'informe'|'respaldo', orden_id, campo_id, indice, clave_almacen, mime, bytes, sha256, estado 'pendiente'|'recibido'|'vencido'|'eliminado'|'error_eliminacion', recibido_en, vence_en, eliminado_en, intentos_eliminacion, ultimo_error)`.
- `registro_retencion(id, archivo_id|ejecucion_id, accion, resultado, detalle, en)`.

## 4. Formulario: esquema
```ts
type Campo = {
  id: string;            // estable, /^[a-z][a-z0-9_]{1,47}$/, nunca cambia al editar la etiqueta
  etiqueta: string; tipo: 'instruccion'|'texto'|'texto_largo'|'numero'|'seleccion'|'casilla'|'fecha'|'foto';
  obligatorio: boolean; ayuda?: string; unidad?: string;   // numero
  min?: number; max?: number;                               // criterio configurado (no límite técnico real)
  opciones?: string[];                                      // seleccion
  fotos?: { min: number; max: number };                     // foto
  permiteNoAplica?: boolean;
  uso: 'informe'|'operativo';                               // operativo = no se imprime (explícito)
};
type Esquema = { pasos: { id: string; titulo: string; campos: Campo[] }[] };
```
Respuestas: `{ [campoId]: { estado: 'valor', valor: string|number|boolean|string[] } | { estado: 'vacio' } | { estado: 'no_aplica' } }`. Clave ausente = campo ausente. `0` es un valor. Fotos: `valor` = lista ordenada de ids de archivo.

## 5. Plantilla PDF: geometría y render
```ts
type Zona = { id: string; pagina: number; x: number; y: number; ancho: number; alto: number;   // puntos PDF
  tipo: 'texto'|'imagen'; campoId: string;
  texto?: { tamano: number; tamanoMin?: number; alineacion: 'izquierda'|'centro'|'derecha'; negrita?: boolean; color?: string; prefijo?: string; mostrarUnidad?: boolean };
  imagen?: { ajuste: 'encajar'|'recortar'; indice?: number; modo?: 'unica'|'galeria'|'anexo' };
  desborde: 'anexo'|'advertir' };
```
- Coordenadas en puntos, **origen arriba-izquierda de la página tal como se ve** (con rotación aplicada), relativas al CropBox. Independientes del zoom. Conversión al espacio PDF de pdf-lib (origen abajo-izquierda, sin rotar) en una única función `aEspacioPdf(zona, pagina)` con pruebas para rotación 0/90/180/270 y CropBox desplazado.
- Desborde de texto: se reduce hasta `tamanoMin`; si no cabe → `anexo`: en la zona se imprime lo que cabe + «(continúa en Anexo N)» y el texto completo va a páginas anexas; `advertir`: no se genera hasta que el ingeniero confirme. Siempre se informa en `informes.advertencias` y en la UI. Nunca recorte silencioso.
- Fotos: proporción conservada; `encajar` (contain) o `recortar` (cover centrado); varias fotos por `indice`, `galeria` (rejilla dentro de la zona) o `anexo`.
- Fuente DejaVu Sans incrustada (subconjunto) → tildes, ñ, Ω, °C.
- PDF cifrado o ilegible → error claro «El PDF está cifrado o no es compatible» (servidor y cliente).

## 6. Plantilla LaTeX: contrato
- Motor: el que indique `LATEX_CMD` (por defecto busca `tectonic`, luego `xelatex` en PATH y en `%LOCALAPPDATA%\Programs\MiKTeX\miktex\bin\x64`).
- El servidor crea una carpeta de trabajo aislada por compilación con: `main.tex` (fuente del ingeniero), `bitacora.sty`, `bitacora-datos.tex` (generado), `fotos/`, `fuentes/` y recursos de la plantilla. Nada más.
- La plantilla usa `\usepackage{bitacora}` y:
  - `\campo{id}` → valor escapado; vacío → `\bitacoravacio` (por defecto «—»); no aplica → «No aplica»; número con unidad → `68,5~°C`.
  - `\campounidad{id}` / `\camposinunidad{id}` opcionales.
  - `\foto{id}{ancho}` (primera foto), `\foto[n]{id}{ancho}` (n-ésima), `\fotos{id}{ancho}` (todas).
  - Referencia inexistente → `\PackageError` (y antes, validación estática).
- `bitacora-datos.tex` se genera con un escape implementado en TS (`\ { } $ & # ^ _ % ~`, saltos de línea, caracteres de control eliminados) — no se sustituye texto en la fuente con expresiones regulares.
- Validación estática antes de publicar: tokenizador que ignora comentarios `%` y encuentra `\campo`, `\foto`, `\fotos` con número de línea; compara con el formulario y las vinculaciones.
- Ejecución: `spawn` sin shell, argumentos `-no-shell-escape -halt-on-error -interaction=nonstopmode -file-line-error`; MiKTeX además `--disable-installer`; TeX Live `openin_any=p`, `openout_any=p`; tectonic `--untrusted -C` (solo caché). Entorno mínimo sin variables secretas; `TEMP/TMP` dentro de la carpeta de trabajo; tiempo límite 30 s (mata árbol de procesos), fuente ≤ 200 KB, salida ≤ 20 MB, cola de 1 compilación simultánea. Documentar honestamente que esto **no es un sandbox completo** (sin límite de memoria del SO en Windows).
- Cada compilación tiene número de revisión. Si falla: estado `error`, errores (archivo:línea:mensaje) y **sin PDF**; la UI nunca muestra el PDF anterior como resultado de la revisión fallida (puede mostrarse aparte rotulado «Última compilación correcta: revisión N»).

## 7. Vinculación
`vinculos: [{ campoId, destino: { tipo: 'zona', zonaId } | { tipo: 'latex', ref: 'campo'|'foto'|'fotos', linea } }]` — un campo puede tener varios destinos; campos `uso: 'operativo'` no requieren destino. Estados: vinculado / sin destino / incompatible (p. ej. foto en zona de texto) / referencia inexistente. Publicar exige cero errores.

## 8. API (cookies de sesión, JSON)
- `POST /api/auth/ingresar {nombreUsuario, contrasena}` → 200 `{usuario}` | 401 «Nombre de usuario o contraseña incorrectos» | 429 `{reintentarEn}`. `POST /api/auth/salir`, `GET /api/auth/yo`.
- `/api/ing/*` solo rol ingeniero (preHandler en servidor); `/api/tec/*` solo técnico y solo sus órdenes. Todo filtrado por `org_id`. Mutaciones exigen cabecera `Origin` coincidente (CSRF).
- `/api/archivos/:id` (GET): autoriza por org, rol, propietario/asignación; vencido → 410.
- Técnico: `PUT /api/tec/ordenes/:id/respuestas {opId, revisionBase, respuestas}` idempotente por `opId`; `PUT /api/tec/archivos/:archivoId?orden&campo&indice&sha256` (cuerpo binario) idempotente por id+sha256; `POST /api/tec/ordenes/:id/eventos {opId, tipo, motivo, ocurridoEn}`; `POST /api/tec/ordenes/:id/entregar {opId}` → rechaza con lista de faltantes si hay obligatorios sin respuesta.

## 9. Offline y sincronización (técnico)
IndexedDB: `borradores`, `cola` (operaciones con `opId` uuid v4 e intentos), `fotos` (blob + metadatos). La foto se reduce en el cliente a JPEG ≤ 2000 px. Estados visibles: «Guardado en este equipo», «Pendiente de envío», «Recibido en servidor». Reintento al abrir, al evento `online` y cada 30 s mientras la app está abierta. No se promete envío con la app cerrada.

## 10. Retención (configurable `RETENCION_DIAS=7`)
- Evidencia: `vence_en = recibido_en + 7 d`. Respuestas: `respuestas_vencen_en = primera_recepcion_en + 7 d`, no se extiende con ediciones. Informes/ZIP en servidor: `vence_en = min(vencimientos incluidos)`.
- Configuración permanente (no vence): plantillas, PDF base, fuente LaTeX, recursos, formularios, vinculaciones, usuarios.
- Acceso bloqueado (410) desde `vence_en` aunque la purga no haya corrido. Purga cada 15 min y por CLI (`node src/server/purgar.ts`): elimina archivo físico → marca `eliminado`; fallo → `error_eliminacion` + reintento; registra en `registro_retencion`. Borrar metadatos ≠ desactivar enlace ≠ eliminar archivo.
- UI: vencimiento más próximo de la OT; aviso < 48 h; advertencia al crear una OT cuya duración prevista supera la ventana.
- Descargar no borra nada.

## 11. Respaldo ZIP autosuficiente
`manifiesto.json` (versión de formato, OT, publicación, versiones, lista de archivos con sha256 y bytes, `parcial: bool`, `pendientes: []`, fechas de vencimiento), `respuestas.json`, `formulario.json`, `vinculaciones.json`, `plantilla/` (`base.pdf` + `config.json`, o `main.tex` + recursos), `bitacora/bitacora.sty`, `fuentes/`, `fotos/`, `informe.pdf` (si existe), `LEEME.txt`. `node tools/regenerar.ts respaldo.zip salida.pdf` reconstruye el informe sin servidor ni BD (LaTeX requiere un motor TeX local).

## 12. Cuentas demo
`node scripts/sembrar-demo.ts` (solo si `NODE_ENV !== 'production'`): crea `cingeniera` (ingeniero) y `ltecnico` (técnico) con contraseñas aleatorias, las imprime y las guarda en `app/datos/credenciales-demo.txt` (gitignored). Con `NODE_ENV=production` el servidor rechaza el ingreso de usuarios `es_demo`. Contraseñas con `crypto.scrypt` (N=2^15, r=8, p=1, sal 16 B) y comparación en tiempo constante.

## 13. Interfaz (dirección provisional: A TALLER)
Barra de menús + barra de herramientas, árbol a la izquierda, hoja central, propiedades a la derecha, barra de estado. Fondo #ECEDEB, superficies #FFF, texto #252826, acento #A85D31, Segoe UI/Consolas. Tokens en `src/web/tema.css` (variables CSS) y nombre en `src/web/config.ts` (`APP_NAME`) para cambiar sin rehacer. Interfaz del técnico propia para móvil, con el patrón de C TURNO: «Mi trabajo» → instrucción actual paso a paso, botones ≥ 44 px.

---

# v0.2 — Informes multiactividad, portada y plantillas de ejemplo (27-11-2026)

Solicitud del usuario: plantillas con portada; un informe debe servir para varias actividades, no para una sola; las plantillas de ejemplo deben admitir hasta 4 fotos por actividad (la captura no tiene límite).

## 14. Esquema de formulario v2 (actividades)
```ts
type EsquemaV2 = {
  formato: 2;
  generales: Campo[];                 // datos de la OT que completa el técnico fuera de las actividades (opcional)
  actividades: Actividad[];           // en el orden de ejecución
  cierre: Campo[];                    // conclusiones, recomendaciones (opcional)
};
type Actividad = {
  id: string;                         // estable, mismo patrón que Campo.id, único en todo el formulario
  titulo: string; instrucciones?: string;
  tipo: 'fija' | 'repetible';
  repeticion?: { min: number; max?: number; rotulo: string };   // p. ej. rotulo «Tablero {n}» o usa el campo `rotuloCampoId`
  rotuloCampoId?: string;             // si existe, el título de cada repetición = valor de ese campo (p. ej. «TG-01»)
  campos: Campo[];                    // ids únicos dentro de la actividad; el par (actividad.id, campo.id) es la referencia estable
  permiteNoAplica: boolean;
};
```
- Cada actividad tiene un **estado** obligatorio al entregar: `realizada` | `no_realizada` (exige motivo) | `no_aplica` (si se permite). Los campos obligatorios solo se exigen si la actividad está `realizada`.
- Una actividad fija tiene exactamente una instancia; una repetible tiene entre `min` y `max` (sin `max` = ilimitada). El técnico agrega, renombra y elimina repeticiones; cada instancia tiene un `instanciaId` uuid estable (idempotencia).
- Fotos: sin límite de captura salvo que el ingeniero configure `fotos.max`. Las plantillas de ejemplo muestran **hasta 4 por actividad en cuadrícula 2×2**; si hay más, se imprimen en un anexo con la referencia «Fotos 5–n en Anexo X». Nunca se omiten en silencio.

Respuestas v2:
```ts
type RespuestasV2 = {
  formato: 2;
  generales: Record<string, Respuesta>;
  actividades: Record<string /*actividadId*/, { instanciaId: string; orden: number; titulo?: string;
                  estado?: 'realizada'|'no_realizada'|'no_aplica'; motivo?: string; campos: Record<string, Respuesta> }[]>;
  cierre: Record<string, Respuesta>;
};
```
- **Compatibilidad:** los esquemas/respuestas v1 (pasos) se convierten en lectura a v2 (cada paso → actividad fija con estado `realizada`) mediante una función pura con pruebas; las OT y publicaciones existentes deben generar exactamente el mismo informe que antes.

## 15. Datos de portada (configuración y OT)
- `organizacion`: nombre de empresa, logo (archivo permanente PNG/JPG), dirección opcional. Pantalla «Organización» para el ingeniero.
- OT: se agregan `cliente`, `planta` (además de ubicación), `equipos` (texto libre) y `responsable_revision`.
- Control de revisiones del informe: cada informe generado tiene `version` (1, 2, …), `fecha`, `elaboro` (técnico), `reviso` (ingeniero que genera), `aprobo` + `aprobado_en` (acción «Aprobar informe» del ingeniero; la versión aprobada queda congelada). La tabla de la portada lista todas las versiones de la OT, con espacio para firmas.
- Datos de sistema nuevos: `empresa_nombre`, `empresa_logo`, `cliente`, `planta`, `equipos`, `informe_version`, `aprobo`, `aprobado_en`, `total_actividades`, `actividades_realizadas`.

## 16. Render multiactividad
**LaTeX** (`bitacora.sty` v2, compatible con v1):
- `\logo{alto}`, `\orden{...}` (ya existe), `\tablarevisiones`, `\indiceactividades` (tabla: n.º, actividad/instancia, estado con palabra).
- `\paracadaactividad{actId}{cuerpo}`: repite el cuerpo por instancia; dentro: `\actitulo`, `\acnumero`, `\acestado`, `\acmotivo`, `\ac{campo}`, `\acunidad{campo}`, `\acfoto[n]{campo}{ancho}`, `\acfotos{campo}{ancho}`, `\acgrilla{campo}` (2×2, hasta 4; el resto a `\anexofotos`), `\siactividad{realizada}{…}{…}`.
- `\todasactividades{cuerpo}` recorre todas las actividades en orden.
- `\anexofotos` imprime al final las fotos que no cupieron en las grillas.
- Validación estática ampliada: referencias `\ac*` deben estar dentro de `\paracadaactividad` y pertenecer a esa actividad.

**PDF sobre base** (secciones de página):
- La plantilla PDF define **secciones** sobre páginas del PDF base: `portada` (página(s) fijas), `fija` (páginas fijas con zonas de campos generales/cierre), `actividad` (una página modelo que se **clona por cada instancia** de la actividad indicada; sus zonas se vinculan a campos de esa actividad) y `anexo` (generado).
- Tipos de zona nuevos: `indice_actividades` (tabla generada con estado; desborde → continúa en página siguiente/anexo), `grilla_fotos` (2×2 dentro del recuadro, hasta 4, resto a anexo), `estado_actividad`, `tabla_revisiones`, `logo`.
- Geometría y conversiones de §5 sin cambios.

## 17. Biblioteca de plantillas de ejemplo
Seis conjuntos, cada uno con **formulario v2 + plantilla LaTeX + plantilla PDF sobre base** (base PDF generada por script) y vinculaciones listas para publicar: Genérica multiactividad, Tableros eléctricos, Transformadores, Motores, Bancos de baterías, Paneles solares. Todos con portada completa (§15), índice de actividades, actividades fijas + al menos un bloque repetible, mediciones con unidad y criterios **de ejemplo** (sin atribuir límites técnicos reales ni procedimientos normativos), observaciones por actividad, grilla de hasta 4 fotos por actividad, conclusiones/recomendaciones y control de revisiones. En la UI: «Nueva plantilla → Desde ejemplo» crea copias editables (borradores) del conjunto elegido.
