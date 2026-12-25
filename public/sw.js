/* eslint-disable no-restricted-globals */
/**
 * Faclis PWA service worker — online-first, no financial or authenticated caching.
 * Precache list must stay in sync with src/lib/pwa/constants.ts documentation.
 */
const CACHE = "faclis-pwa-shell-v1";
const PRECACHE = [
  "/offline.html",
  "/faclis-icons/icon-192.png",
  "/faclis-icons/icon-512.png",
  "/faclis-icons/icon-maskable-192.png",
  "/faclis-icons/icon-maskable-512.png",
  "/faclis-icons/apple-touch-icon.png",
  "/faclis-icons/favicon.ico",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("faclis-pwa-") && key !== CACHE)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isPrecachePath(pathname) {
  return PRECACHE.includes(pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/")) return;

  if (isPrecachePath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("/offline.html").then((page) => page || Response.error()),
      ),
    );
  }
});