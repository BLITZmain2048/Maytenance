import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'bitacora-shell',
      async transformIndexHtml() {
        const manifiesto = JSON.parse(
          await readFile(
            new URL('./src/web/estilo/pwa/manifest.webmanifest', import.meta.url),
            'utf8',
          ),
        );
        return [{ tag: 'meta', attrs: { name: 'theme-color', content: manifiesto.theme_color } }];
      },
      async closeBundle() {
        const archivos = [
          '/index.html',
          ...(await readdir('dist/assets'))
            .filter(
              (n) =>
                /^(index|trabajo|local|campo-entrada|sincronizador|detalle|vencimiento|cola|crypto-local|api|componentes|marca|estado|icono|terreno)[-.]/.test(
                  n,
                ) && !n.endsWith('.map'),
            )
            .map((n) => '/assets/' + n),
          '/manifest.webmanifest',
          '/icon.svg',
          '/icon-32.png',
          '/icon-192.png',
          '/icon-512.png',
        ];
        const version = createHash('sha256')
          .update(await readFile('dist/index.html'))
          .digest('hex')
          .slice(0, 16);
        await writeFile(
          'dist/sw.js',
          `const CACHE='bitacora-shell-${version}';const FILES=${JSON.stringify(archivos)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bitacora-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));return;}if(FILES.includes(u.pathname))e.respondWith(caches.open(CACHE).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)));});`,
        );
      },
    },
  ],
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
  publicDir: 'src/web/estilo/pwa',
  build: { outDir: 'dist' },
  test: {
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
} as Parameters<typeof defineConfig>[0]);
