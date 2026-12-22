/* ================================================================
   Odin Dev Toolkit — Service Worker
   Network-first, with the cache as offline fallback
   ================================================================ */

const CACHE_NAME = 'odin-toolkit-v17';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/valhalla.css',
  './css/ios-glass.css',
  './js/odin.js',
  './js/tailwind-config.js',
  './js/register-sw.js',
  './vendor/alpine.min.js',
  './vendor/tailwindcss.js',
  './vendor/prism.js',
  './vendor/prism.css',
  './vendor/prism-json.min.js',
  './vendor/prism-csharp.min.js',
  './vendor/prism-go.min.js',
  './vendor/prism-python.min.js',
  './vendor/prism-php.min.js',
  './vendor/js-yaml.min.js',
  './vendor/qrcode.min.js',
  './vendor/fonts/inter-latin-ext.woff2',
  './vendor/fonts/inter-latin.woff2',
  './vendor/fonts/jetbrains-mono-latin-ext.woff2',
  './vendor/fonts/jetbrains-mono-latin.woff2',
  './vendor/lucide.min.js',
  './icons/icon-odin.png'
];

// Install — cache all assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate — clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch — network first, so that a stale or tampered cache is replaced whenever
// we are online. Other pages on this origin can write to Cache Storage.
const NETWORK_WAIT_MS = 5000;

self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  const request = event.request;
  const cache = caches.open(CACHE_NAME);
  const network = fetch(request, { cache: 'no-cache' });
  // Clone before anyone reads the body
  const copy = network.then((response) => (response.status === 200 ? response.clone() : null));

  // Keep the worker alive until the cache is written, even if we answered from it
  event.waitUntil(copy.then(async (fresh) => fresh && (await cache).put(request, fresh)).catch(() => {}));
  const answered = copy.then(() => network);

  event.respondWith(cache.then(async (c) => {
    const cached = await c.match(request) ||
      (request.mode === 'navigate' ? await c.match('./index.html') : undefined);
    if (!cached) return answered;

    const slow = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_WAIT_MS));
    const fresh = answered.then((response) => (response.ok ? response : cached), () => cached);
    return Promise.race([fresh, slow]);
  }));
});
