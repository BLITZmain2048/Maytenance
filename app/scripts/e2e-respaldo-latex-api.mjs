import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const app = fileURLToPath(new URL('..', import.meta.url));
const repo = resolve(app, '..');
await mkdir(join(repo, '_temporales'), { recursive: true });
const data = await mkdtemp(join(repo, '_temporales/latex-api-'));
const port = await new Promise((done) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => done(p));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  DATA_DIR: data,
  DEV_RETENCION_TOKEN: 'prueba-local-latex',
  PORT: String(port),
  HOST: '127.0.0.1',
  TEMP: data,
  TMP: data,
};
async function run(args) {
  const p = spawn(process.execPath, args, {
    cwd: app,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  p.stdout.on('data', (b) => (output += b));
  p.stderr.on('data', (b) => (output += b));
  assert.equal(await new Promise((r) => p.once('exit', r)), 0, output);
}
await run(['scripts/sembrar-demo.ts', '--con-ejemplo']);
const cuentas = Object.fromEntries(
  (await readFile(join(data, 'credenciales-demo.txt'), 'utf8'))
    .trim()
    .split('\n')
    .map((l) => l.trim().split(': ')),
);
const server = spawn(process.execPath, ['src/server/index.ts'], {
  cwd: app,
  env,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (b) => (log += b));
server.stderr.on('data', (b) => (log += b));
async function request(cookie, path, body, method = 'POST', mime = 'application/json') {
  return fetch(base + '/api' + path, {
    method,
    headers: { Origin: base, Cookie: cookie, 'Content-Type': mime },
    body:
      body === undefined ? undefined : mime === 'application/json' ? JSON.stringify(body) : body,
  });
}
async function json(cookie, path, body, method = 'POST') {
  const r = await request(cookie, path, body, method);
  const text = await r.text();
  assert.equal(r.status, 200, text);
  return JSON.parse(text);
}
async function login(nombreUsuario) {
  const r = await request('', '/auth/ingresar', {
    nombreUsuario,
    contrasena: cuentas[nombreUsuario],
  });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}
try {
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(base + '/api/auth/yo')).status === 401) break;
    } catch {}
    assert.equal(server.exitCode, null, log);
    if (i === 199) throw Error(log || 'Servidor no disponible');
    await new Promise((r) => setTimeout(r, 200));
  }
  const ing = await login('cingeniera'),
    tec = await login('ltecnico');
  const anteriores = (await json(tec, '/tec/ordenes', undefined, 'GET')).ordenes;
  const anterior = anteriores.find((o) => o.codigo === 'OT-125');
  assert.ok(anterior);
  const previo = await json(ing, '/ing/ordenes/' + anterior.id, undefined, 'GET');
  assert.equal(previo.plantilla.modalidad, 'pdf');
  const ids = [
    'equipo_codigo',
    'estado_general',
    'temperatura_carcasa',
    'limpieza_ok',
    'fecha_inspeccion',
    'foto_placa',
    'foto_resultado',
    'observaciones',
  ];
  const esquema = {
    pasos: [
      {
        id: 'inspeccion',
        titulo: 'Inspección',
        campos: ids.map((id) => ({
          id,
          etiqueta: id,
          tipo: id.startsWith('foto')
            ? 'foto'
            : id === 'temperatura_carcasa'
              ? 'numero'
              : id === 'estado_general'
                ? 'seleccion'
                : id === 'limpieza_ok'
                  ? 'casilla'
                  : id === 'fecha_inspeccion'
                    ? 'fecha'
                    : 'texto',
          obligatorio: true,
          uso: 'informe',
          ...(id.startsWith('foto') ? { fotos: { min: 1, max: 1 } } : {}),
          ...(id === 'temperatura_carcasa' ? { unidad: '°C' } : {}),
          ...(id === 'estado_general' ? { opciones: ['Correcto', 'Revisar'] } : {}),
        })),
      },
    ],
  };
  const f = await json(ing, '/ing/formularios', { nombre: 'Inspección API LaTeX', esquema });
  const p = await json(ing, '/ing/plantillas', {
    nombre: 'Informe técnico API',
    modalidad: 'latex',
  });
  const fuente = await readFile(join(app, 'assets/ejemplos/plantilla_inspeccion.tex'), 'utf8');
  const config = { paginas: [], zonas: [], formularioId: f.id };
  await json(ing, '/ing/plantillas/' + p.id, { fuente_latex: fuente, config }, 'PUT');
  const v = await json(ing, '/ing/vinculaciones', {
    plantillaId: p.id,
    formularioId: f.id,
    vinculos: [],
  });
  const publicada = await request(ing, '/ing/publicaciones', {
    nombre: 'Publicación API LaTeX',
    vinculacionId: v.id,
  });
  if (!publicada.ok) {
    const error = await publicada.json();
    assert.match(error.mensaje, /No hay motor LaTeX disponible/);
    console.log('requiere motor');
    process.exitCode = 2;
  } else {
    const pub = await publicada.json();
    const tecnico = (await json(ing, '/ing/tecnicos', undefined, 'GET')).tecnicos[0];
    const o = await json(ing, '/ing/ordenes', {
      codigo: 'OT-LATEX-API',
      titulo: 'Inspección API',
      equipo: 'M-204',
      ubicacion: 'Taller',
      tecnico_id: tecnico.id,
      publicacion_id: pub.id,
      inicio_previsto: '2026-11-26',
      fin_previsto: '2026-11-27',
      duracion_prevista_min: 60,
    });
    const bytes = await readFile(join(app, 'tests/fixtures/placa-caracteristicas.jpg'));
    const sha = createHash('sha256').update(bytes).digest('hex');
    const respuestas = {};
    for (const id of ids) {
      let valor = 'piñón % & _ # ~ ^ \\ { } Ω';
      if (id.startsWith('foto')) {
        const fid = randomUUID();
        const r = await request(
          tec,
          `/tec/archivos/${fid}?orden=${o.id}&campo=${id}&indice=0&sha256=${sha}`,
          bytes,
          'PUT',
          'image/jpeg',
        );
        assert.equal(r.status, 200, await r.text());
        valor = [fid];
      } else if (id === 'temperatura_carcasa') valor = 68.5;
      else if (id === 'estado_general') valor = 'Correcto';
      else if (id === 'limpieza_ok') valor = true;
      else if (id === 'fecha_inspeccion') valor = '2026-11-26';
      respuestas[id] = { estado: 'valor', valor };
    }
    const d = await json(tec, '/tec/ordenes/' + o.id, undefined, 'GET');
    await json(
      tec,
      '/tec/ordenes/' + o.id + '/respuestas',
      { opId: randomUUID(), revisionBase: d.ejecucion.revision, respuestas },
      'PUT',
    );
    await json(tec, '/tec/ordenes/' + o.id + '/eventos', {
      opId: randomUUID(),
      tipo: 'inicio',
      ocurridoEn: new Date().toISOString(),
    });
    await json(tec, '/tec/ordenes/' + o.id + '/entregar', { opId: randomUUID() });
    const informe = await json(ing, '/ing/ordenes/' + o.id + '/informes', {});
    const pdf = await request(ing, '/archivos/' + informe.archivo_id, undefined, 'GET');
    assert.equal(pdf.status, 200);
    const pdfBytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF');
    await mkdir(join(repo, '_temporales/evidencias/inc5'), { recursive: true });
    await writeFile(join(repo, '_temporales/evidencias/inc5/informe_latex_ejemplo.pdf'), pdfBytes);
    const respaldo = await request(ing, '/ing/ordenes/' + o.id + '/respaldo.zip', undefined, 'GET');
    assert.equal(respaldo.status, 200);
    const borrado = await fetch(base + '/api/ing/desarrollo/ordenes/' + o.id + '/vencer', {
      method: 'POST',
      headers: {
        Origin: base,
        Cookie: ing,
        'x-retencion-token': env.DEV_RETENCION_TOKEN,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(borrado.status, 200, await borrado.text());
    for (const id of ids
      .filter((id) => id.startsWith('foto'))
      .flatMap((id) => respuestas[id].valor))
      assert.equal((await request(ing, '/archivos/' + id, undefined, 'GET')).status, 410);
    const { regenerar } = await import('../tools/regenerar.ts');
    const regenerado = await regenerar(new Uint8Array(await respaldo.arrayBuffer()));
    assert.equal(Buffer.from(regenerado).subarray(0, 4).toString(), '%PDF');
    console.log('Respaldo LaTeX regenerado desde ZIP.');
    const b = await json(ing, '/ing/plantillas/' + p.id + '/borrador', {});
    const mala = fuente.replace('\\end{document}', '\\comandoinexistente\n\\end{document}');
    await json(ing, '/ing/plantillas/' + b.id, { fuente_latex: mala, config }, 'PUT');
    const error = await request(ing, '/ing/plantillas/' + b.id + '/preview', {
      formularioId: f.id,
    });
    assert.ok(!error.ok);
    assert.match(error.headers.get('content-type'), /json/);
    const detalle = await error.json();
    assert.ok(
      detalle.detalles.some(
        (m) =>
          m.linea === mala.split('\n').findIndex((l) => l.includes('comandoinexistente')) + 1 &&
          /Undefined control sequence/.test(m.mensaje),
      ),
      JSON.stringify(detalle),
    );
    assert.equal(detalle.pdf, undefined);
    const despues = await json(ing, '/ing/ordenes/' + anterior.id, undefined, 'GET');
    assert.deepEqual(despues, previo);
    console.log(
      'Pasos 12–13 verificados por API: PDF, dos fotos, especiales, error con línea y OT PDF conservada.',
    );
  }
} finally {
  server.kill('SIGTERM');
  await new Promise((r) =>
    server.exitCode !== null || server.signalCode ? r() : server.once('exit', r),
  );
  console.log('Servidor detenido.');
}
