import { spawn } from 'node:child_process';
const url = 'http://127.0.0.1:8787';
for (let i = 0; i < 180; i++) {
  try {
    const r = await fetch(url + '/api/auth/yo', { signal: AbortSignal.timeout(1000) });
    if (r.status === 401 || r.status === 200) {
      spawn('cmd.exe', ['/d', '/c', 'start', '', url], {
        windowsHide: true,
        stdio: 'ignore',
      }).unref();
      break;
    }
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
