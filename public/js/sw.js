// Service worker: permite abrir la tarjeta sin cobertura (muestra la última versión vista).
const CACHE = 'fideliza-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/state')) return; // siempre en directo

  const cacheable = url.pathname.startsWith('/c/') || url.pathname.startsWith('/static/')
    || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/uploads/');
  if (!cacheable) return;

  // Primero la red; si no hay conexión, la copia guardada.
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: url.pathname.startsWith('/c/') })),
  );
});
