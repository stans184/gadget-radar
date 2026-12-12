// Gadget Radar Dedicated Service Worker (Origin-safe cache namespace)
const CACHE_PREFIX = "gadget-radar-pwa-";
const CACHE_VERSION = "v2";
const STATIC_CACHE = `${CACHE_PREFIX}static-${CACHE_VERSION}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([STATIC_CACHE, DATA_CACHE]);

const CORE_ASSETS = ["./", "./manifest.webmanifest", "./icons/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            // ONLY clean old Gadget Radar caches; never touch sibling GitHub Pages apps on same origin
            .filter(
              (key) =>
                (key.startsWith(CACHE_PREFIX) || key === "gfr-pwa-v1") &&
                !ACTIVE_CACHES.has(key)
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableSuccess(response) {
  return Boolean(response && response.ok && response.status === 200 && response.type === "basic");
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for JSON snapshots: always fresh online, last-known-good offline
  if (url.pathname.includes("/data/") && url.pathname.endsWith(".json")) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (isCacheableSuccess(res)) {
            const clone = res.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set("X-Gadget-Radar-Cache", "offline-fallback");
            return new Response(cached.body, {
              status: cached.status,
              statusText: cached.statusText,
              headers,
            });
          }
          return new Response(
            JSON.stringify({ error: "offline_no_cache" }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        })
    );
    return;
  }

  // Network-first for HTML navigation so fresh deploys load immediately
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (isCacheableSuccess(res)) {
            const clone = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match("./"))
    );
    return;
  }

  // Stale-while-revalidate for versioned static assets & icons
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (isCacheableSuccess(res)) {
            const clone = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
