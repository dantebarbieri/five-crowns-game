// Part of the service worker. Copies of the site from before party links and shared
// replays answer every address themselves, so they say there is no page at /party/<id>
// or /shared/<token>. This replaces such a copy at once, without the usual prompt, and
// only that one time.
const DONE = 'shared-replays';
const BEFORE = 'before-party-links';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (!self.registration.active || (await caches.has(DONE))) return;
      // Tabs that are open keep running the old version, which loads parts of itself late.
      const kept = await caches.open(BEFORE);
      for (const name of (await caches.keys()).filter((n) => n.includes('-precache-'))) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          if (!new URL(request.url).pathname.startsWith('/assets/')) continue;
          await kept.put(request, await cache.match(request, { ignoreVary: true }));
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (await caches.has(DONE)) return;
      await caches.open(DONE);
      if (!(await caches.has(BEFORE))) return;
      await self.clients.claim();
      for (const client of await self.clients.matchAll({ type: 'window' })) {
        const url = new URL(client.url);
        if (!/^\/(party|shared)\//.test(url.pathname)) continue;
        // WebKit would only scroll if nothing but the name after the # were there to load.
        url.search = '?new';
        // Not awaited: the page cannot load until this worker is active.
        void client.navigate(url.href);
      }
    })(),
  );
});

// Names under /assets/ change with their contents, so a copy from any version is right.
self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (origin !== self.location.origin || !pathname.startsWith('/assets/')) return;
  event.respondWith(
    caches.match(event.request, { ignoreVary: true }).then((found) => found ?? fetch(event.request)),
  );
});
