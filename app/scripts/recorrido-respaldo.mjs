import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
export async function respaldarYRegenerar({ p, base, repo, appDir, data, env, servidor, paso }) {
  const destino = join(repo, '_temporales/evidencias/final/respaldo');
  await mkdir(destino, { recursive: true });
  const ordenes = (await (await p.request.get(base + '/api/ing/ordenes')).json()).ordenes;
  const respaldos = [];
  for (const o of ordenes) {
    const d = await (await p.request.get(base + '/api/ing/ordenes/' + o.id)).json();
    if (!d.informes.length) continue;
    await p.goto(base + '/ing/ordenes/' + o.id);
    const prom = p.waitForEvent('download');
    await p.getByRole('link', { name: 'Descargar respaldo ZIP', exact: true }).click();
    const ruta = join(
      destino,
      o.codigo === 'OT-125' ? 'respaldo_ejemplo.zip' : 'respaldo_latex.zip',
    );
    await (await prom).saveAs(ruta);
    const zip = await JSZip.loadAsync(await readFile(ruta));
    for (const nombre of [
      'manifiesto.json',
      'respuestas.json',
      'formulario.json',
      'vinculaciones.json',
      'informe.pdf',
    ])
      assert.ok(zip.file(nombre), nombre);
    assert.ok(Object.keys(zip.files).some((n) => n.startsWith('fotos/') && n.endsWith('.jpg')));
    const purge = await p.request.post(base + '/api/ing/desarrollo/ordenes/' + o.id + '/vencer', {
      data: {},
      headers: { Origin: base, 'x-retencion-token': env.DEV_RETENCION_TOKEN },
    });
    assert.equal(purge.status(), 200, await purge.text());
    for (const a of d.archivos)
      assert.equal((await p.request.get(base + '/api/archivos/' + a.id)).status(), 410);
    respaldos.push({ orden: o.codigo, ruta, archivos: Object.keys(zip.files) });
  }
  assert.ok(respaldos.some((r) => r.orden === 'OT-125'));
  paso(
    15,
    'ZIP descargado desde la misma OT; datos, informe y fotos comprobados; originales purgados',
  );
  servidor.kill('SIGTERM');
  await new Promise((r) =>
    servidor.exitCode !== null || servidor.signalCode ? r() : servidor.once('exit', r),
  );
  for (const r of respaldos) {
    const salida = join(data, r.orden + '-regenerado.pdf');
    const child = spawn(process.execPath, ['tools/regenerar.ts', r.ruta, salida], {
      cwd: appDir,
      env: { ...env, DATA_DIR: join(data, 'inexistente') },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    child.stdout.on('data', (b) => (log += b));
    child.stderr.on('data', (b) => (log += b));
    assert.equal(await new Promise((done) => child.once('exit', done)), 0, log);
    assert.equal((await readFile(salida)).subarray(0, 4).toString(), '%PDF');
    r.regenerado = true;
  }
  paso(16, 'Informes regenerados desde ZIP con servidor detenido y archivos originales purgados');
  await writeFile(
    join(destino, 'resultado.json'),
    JSON.stringify({ dataDir: data, respaldos }, null, 2),
  );
}
