# Verificación ejecutada — incremento 2

26 de noviembre de 2026. Node portátil v22.23.5, Windows, sin instalar dependencias ni usar comandos git. Comandos desde `app/`, con `..\.herramientas\node\node.exe`.

## Resultados reales

```text
node_modules/typescript/bin/tsc --noEmit
Salida vacía, código 0 (también ejecutado dentro de scripts/build.mjs).

scripts/test.mjs
Test Files  1 passed (1)
     Tests  18 passed (18)
  Duration  18.30s

scripts/build.mjs
vite v8.4.0 building client environment for production...
✓ 93 modules transformed.
dist/index.html                   0.36 kB
dist/assets/index-BxnSVnye.css    6.79 kB
dist/assets/index-qlT2SaGB.js    266.34 kB
✓ built in 122ms

scripts/start.mjs
Bitácora disponible en http://127.0.0.1:8787

scripts/verificar-http.mjs
cingeniera: ingresar 200 → yo 200 → ing/resumen 200
ltecnico: ingresar 200 → yo 200 → ing/resumen 403
6 intentos fallidos: 401, 401, 401, 401, 429, 429

scripts/capturas-inc2.mjs
Edge: 6 capturas; recarga conserva ruta y sesión; técnico ve No autorizado;
API 403; sin desborde horizontal ni errores JS.

scripts/dev.mjs + fetch de Node
Desarrollo: Vite 5173 200; proxy /api ingresar 200; yo 200; salir 200

Comprobación final con fetch de Node
8787: detenido
5173: detenido
```

La suite cubre hash scrypt, sal aleatoria, credenciales correctas e incorrectas, normalización, bloqueo de nombre y de IP con reloj inyectado, cookie httpOnly/SameSite, token hasheado, invalidación al salir, roles y actividad consultados desde BD, Origin ausente/ajeno, exclusión demo en producción (también sesión previa), expiración deslizante, migraciones idempotentes, restricciones SQL y almacenamiento local.

Se ejecutó además el sembrado dos veces: la segunda conservó exactamente el archivo de credenciales. La ejecución del sembrado con `NODE_ENV=production` terminó rechazada. Las contraseñas no se incluyen en este informe: están en `app/datos/credenciales-demo.txt` para revisión local.

## Revisión visual

Capturas con Edge headless y playwright-core, revisadas como imágenes:

- `capturas/inc2/acceso-escritorio.png` — 1440 × 900.
- `capturas/inc2/acceso-movil.png` — 390 × 844.
- `capturas/inc2/ingeniero-escritorio.png` — 1440 × 900.
- `capturas/inc2/tecnico-movil.png` — 390 × 844.
- `capturas/inc2/ingeniero-movil.png` — 390 × 844.
- `capturas/inc2/tecnico-no-autorizado.png` — 390 × 844.

Se corrigió el contraste del botón «Cerrar sesión» en la cabecera del técnico y el espaciado de «No autorizado», se reconstruyó, se reinició y se repitieron capturas. Se comprobó mostrar/ocultar contraseña con `aria-pressed`, navegación a Formularios y recarga conservando URL, sesión del técnico tras recargar y denegación directa de la API de ingeniería.

## Límites del incremento

Las pantallas de ingeniería están vacías y no crean documentos; no existen todavía formularios de ejecución, motor PDF/LaTeX, sincronización offline ni purga. La configuración conserva sus variables para incrementos posteriores. HTTPS real y despliegue con proxy TLS no se verificaron. No hay integración de nube. Las adaptaciones del contrato se explican en `PREGUNTAS.md`.

El servidor y Vite se dejaron detenidos. Los datos demo permanecen en `app/datos/` para que Claude pueda iniciar y revisar sin perder credenciales.

Las rutas de evidencias históricas identifican material conservado localmente.
