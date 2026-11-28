import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
const repo = fileURLToPath(new URL("../", import.meta.url));
await mkdir(repo + "_temporales", { recursive: true });
const data = await mkdtemp(repo + "_temporales/inicio-");
await new Promise((done, reject) => {
  const s = createServer();
  s.once("error", reject);
  s.listen(8787, "127.0.0.1", () => s.close(done));
});
const p = spawn("cmd.exe", ["/d", "/c", "iniciar.cmd"], {
  cwd: repo,
  env: {
    ...process.env,
    DATA_DIR: data,
    BITACORA_NO_BROWSER: "1",
    TEMP: data,
    TMP: data,
  },
  windowsHide: true,
  stdio: "ignore",
});
const inicio = Date.now();
let resultado;
try {
  while (Date.now() - inicio < 90000) {
    assert.equal(p.exitCode, null, "iniciar.cmd terminó antes de servir");
    try {
      const yo = await fetch("http://127.0.0.1:8787/api/auth/yo");
      const html = await fetch("http://127.0.0.1:8787/");
      assert.equal(yo.status, 401);
      assert.equal(html.status, 200);
      assert.match(await html.text(), /id="root"/);
      resultado = {
        auth: 401,
        html: 200,
        timeoutMs: 90000,
        duracionMs: Date.now() - inicio,
      };
      break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(resultado, "timeout al iniciar");
} finally {
  // El puerto estaba libre antes de iniciar: este PID pertenece al servidor del ensayo.
  const fila = execFileSync("netstat.exe", ["-ano"], {
    encoding: "utf8",
    windowsHide: true,
  })
    .split("\n")
    .find((l) => /127\.0\.0\.1:8787\s+0\.0\.0\.0:0/.test(l));
  const servidorPid = fila?.trim().split(/\s+/).at(-1);
  for (const pid of [servidorPid, String(p.pid)])
    if (pid && /^\d+$/.test(pid)) {
      const kill = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          `Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue`,
        ],
        { windowsHide: true, stdio: "ignore" },
      );
      await new Promise((r) => kill.once("exit", r));
    }
}
await new Promise((r) => setTimeout(r, 300));
let detenido = false;
for (let i = 0; i < 30; i++) {
  try {
    await fetch("http://127.0.0.1:8787/", { signal: AbortSignal.timeout(500) });
  } catch {
    detenido = true;
    break;
  }
  await new Promise((r) => setTimeout(r, 200));
}
assert.equal(detenido, true);
await writeFile(
  repo + "_temporales/evidencias/iniciar.json",
  JSON.stringify({ ...resultado, servidorDetenido: detenido }, null, 2),
);
console.log("iniciar.cmd: GET /api/auth/yo 401; HTML 200; servidor detenido.");
