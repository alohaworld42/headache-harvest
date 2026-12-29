/* Offline shell for this exact build. Vite injects the content-integrity manifest. */
const BUILD_ID = __PWA_BUILD_ID__;
const BUILD_FILES = __PWA_BUILD_FILES__;
const SCOPE = new URL('./', self.registration.scope);
const BASE = SCOPE.pathname;
const PREFIX = 'schmerzverlauf-offline:' + encodeURIComponent(BASE) + ':';
const CACHE = PREFIX + BUILD_ID;
const SHELL = new URL('index.html', SCOPE).href;
const FILES = new Set(BUILD_FILES.map(({ path }) => new URL(path, SCOPE).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      // addAll fails the installation (including integrity mismatches) instead
      // of activating an incomplete build. Reload bypasses a stale HTTP cache.
      await cache.addAll(BUILD_FILES.map(({ path, integrity }) => new Request(new URL(path, SCOPE), {
        cache: 'reload', mode: 'same-origin', credentials: 'same-origin', integrity,
      })));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Do not touch unrelated applications or a different Pages scope.
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(BASE)) return;
  // Payment, licence and any other API calls remain network-only.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') ||
      url.pathname === `${BASE}api` || url.pathname.startsWith(`${BASE}api/`)) return;

  if (request.mode === 'navigate') {
    // A successful network navigation can pick up an updated deployment. Never
    // replace this build's precached shell with a response from another build,
    // a non-OK response, or a redirect. Offline uses its matching static assets.
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(SHELL)) ?? Response.error();
    }));
    return;
  }

  // Only serve the exact declared assets from this app's build-specific cache.
  if (FILES.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(request)) ?? fetch(request);
    })());
  }
});
