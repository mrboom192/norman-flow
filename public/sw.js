/* Norman Flow service worker: makes the web build installable and usable offline.
 * - Pages: network first, cached copy when offline (falls back to the home page).
 * - Hashed bundles and assets (/_expo/static, /assets): cache first; they never change in place.
 * - Other same-origin files: stale-while-revalidate.
 * Cross-origin requests (Google Maps, the chat proxy) are never intercepted or cached:
 *   Google Maps hosts (googleapis, gstatic, google, ggpht, googleusercontent) are
 *   skipped by name first, so the browser fetches them straight from the network.
 * Bump VERSION to drop old caches after a breaking change. */
const VERSION = "v7";
const SHELL = `norman-flow-shell-${VERSION}`;
const RUNTIME = `norman-flow-runtime-${VERSION}`;
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
];

const GOOGLE_HOST =
  /(^|\.)(googleapis|gstatic|google|ggpht|googleusercontent)\.com$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL && key !== RUNTIME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    return (
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match("/")) ||
      Response.error()
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request);
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || fresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Google Maps (script, modules, tiles, fonts): never touched by the worker.
  if (GOOGLE_HOST.test(url.hostname)) return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  } else if (
    url.pathname.startsWith("/_expo/static/") ||
    url.pathname.startsWith("/assets/")
  ) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});
