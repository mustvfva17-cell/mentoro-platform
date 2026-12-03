// Mentoro Endocrinology & Diabetes service worker.
// Caches only the static app shell so the logbook opens without internet. It never touches /api/*
// (licensing) and never reads or writes the logbook data, which lives in IndexedDB on the device.
// Bump CACHE_VERSION when this file's caching rules change; the page itself is refreshed
// network-first, so normal releases reach students without a version bump.
const CACHE_VERSION = 'mentoro-endocrinology-and-diabetes-shell-v1';
const SHELL = ['/', '/manifest.webmanifest', '/pwa-register.js', '/app.js', '/flow.css', '/flow.js', '/mentoro_logo.png', '/shared/license-runtime.js', '/shared/license.css', '/style.css', '/content.json', '/favicon.ico', '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('mentoro-endocrinology-and-diabetes-shell-') && key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // Page: try the network first so updates arrive, fall back to the saved copy when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error()))
    );
    return;
  }

  // Static files (icons, logo, manifest): saved copy first, refreshed in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const refresh = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || refresh;
    })
  );
});
