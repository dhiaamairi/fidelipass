// Service worker du comptoir (portée /counter) : garde la page et les fichiers de l'application,
// pour qu'une tablette rechargée sans réseau rouvre le comptoir. Les appels à l'API ne sont jamais
// gardés : hors ligne, les tampons partent de la file locale de la tablette (lib/client/offline.ts).
const CACHE = "fp-counter-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function remember(key, response) {
  if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Page du comptoir : le réseau d'abord (nouvelle version), la dernière gardée sans réseau.
  if (request.mode === "navigate" && url.pathname.startsWith("/counter")) {
    event.respondWith(
      fetch(request)
        .then((response) => remember("/counter", response))
        .catch(async () => (await caches.match("/counter")) ?? Response.error()),
    );
    return;
  }

  // Fichiers versionnés de l'application, manifeste et icônes : le cache d'abord.
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/counter.webmanifest" || url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => remember(request, response))));
  }
});
