/* Garde l'interface du dashboard en cache pour un démarrage rapide.
   Les données Supabase ne passent jamais par ce cache. */
const CACHE = 'obsidian-v5';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-180-v3.png', '/icons/icon-192-v3.png', '/vendor/supabase-2.121.0.js'];
const STATIC_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Dashboard : réseau d'abord, pour toujours avoir la dernière version en ligne.
  if (request.mode === 'navigate' && url.origin === location.origin && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put('/', copy)));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Three.js, polices et bibliothèque Supabase : versions fixes, cache d'abord.
  if (STATIC_HOSTS.includes(url.hostname) || (url.origin === location.origin && url.pathname.startsWith('/vendor/'))) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => {
        if (response.ok || response.type === 'opaque') {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      }))
    );
  }
});

// Notifications : une alerte est toujours affichée, l'iPhone l'exige.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data.json(); } catch (e) { /* contenu illisible : texte par défaut */ }
  event.waitUntil(self.registration.showNotification(d.titre || 'Obsidian Capture', {
    body: d.corps || 'Du nouveau dans ton dashboard.',
    tag: d.tag,
    icon: '/icons/icon-192-v3.png'
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const app = list.find((c) => { const p = new URL(c.url).pathname; return p === '/' || p === '/index.html'; });
      return app ? app.focus() : self.clients.openWindow('/');
    })
  );
});
