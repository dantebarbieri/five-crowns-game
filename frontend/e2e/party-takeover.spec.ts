import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

const DIST = new URL('../dist', import.meta.url).pathname;
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};
/** Like the worker of a version without party links: it answers every address with its own page. */
const OLD_WORKER = `
const page = '<h1>There is no page here</h1><script>navigator.serviceWorker.register("/sw.js")</script>';
addEventListener('install', (e) => e.waitUntil(caches.open('old-precache-').then((c) => c.put('/assets/late.js', new Response('late')))));
addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(new Response(page, { headers: { 'Content-Type': 'text/html' } }));
});`;

for (const [kind, path, heading] of [
  ['party link', '/party/', 'You are not at the table yet'],
  ['shared replay', '/shared/', 'Shared replay'],
]) {
  test(`a ${kind} gets past an old copy of the site`, async ({ context }) => {
    let updated = false;
    const server = createServer((req, res) => {
      const path = new URL(req.url!, 'http://localhost').pathname;
      if (path.startsWith('/api/')) return res.writeHead(503).end('updating');
      if (!updated && path === '/sw.js') return res.writeHead(200, { 'Content-Type': TYPES['.js'] }).end(OLD_WORKER);
      if (!updated) return res.writeHead(200, { 'Content-Type': TYPES['.html'] }).end('<p>Old</p>');
      const file = extname(path) ? path : '/index.html';
      if (!existsSync(DIST + file)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      createReadStream(DIST + file).pipe(res);
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const site = `http://localhost:${(server.address() as AddressInfo).port}`;
    try {
      const other = await context.newPage();
      await other.goto(site);
      await other.evaluate(async () => {
        await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
      });
      await other.reload();
      await expect(other.getByRole('heading', { name: 'There is no page here' })).toBeVisible();

      updated = true;
      const page = await context.newPage();
      await page.goto(`${site}${path}${crypto.randomUUID()}#name=Mom`);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 30_000 });
      expect(new URL(page.url()).hash).toBe('#name=Mom');

      // The other tab was left alone, and still finds the parts of its own version.
      await expect(other.getByRole('heading', { name: 'There is no page here' })).toBeVisible();
      expect(await other.evaluate(async () => (await fetch('/assets/late.js')).text())).toBe('late');
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
}
