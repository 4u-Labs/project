// Service Worker para ProjectClone - Suporte Offline de ativos estáticos locais
const CACHE_PREFIX = 'projectclone-';
const CACHE_NAME = 'projectclone-v2.1';

const ASSETS_TO_CACHE = [
  './',
  './index.php',
  './style.css',
  './icon.svg',
  './manifest.json',
  './js/i18n.js',
  './js/state.js',
  './js/engine.js',
  './js/gantt.js',
  './js/wbs-grid.js',
  './js/kanban.js',
  './js/resources.js',
  './js/dashboard.js',
  './js/calendar-view.js',
  './js/curva-s-eva.js',
  './js/io-msproject.js',
  './js/templates.js',
  './js/local-ai-engine.js',
  './js/ai-assistant.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('[SW] Cache parcial:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.headers && event.request.headers.get('Authorization')) return;
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.includes('/api/') ||
    url.pathname.includes('auth') ||
    url.pathname.includes('mp_') ||
    url.pathname.includes('paypal')
  ) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Retorna cache e atualiza em background
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const cc = (networkResponse.headers.get('Cache-Control') || '').toLowerCase();
              if (!cc.includes('no-store') && !cc.includes('private')) {
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(event.request, networkResponse);
                });
              }
            }
          })
          .catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('./index.php');
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
