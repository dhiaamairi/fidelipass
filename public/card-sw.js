// Service worker de la carte web (portée /c/) : affiche les notifications envoyées par le serveur
// (lib/notify/web-push.ts) et ouvre la carte quand le client touche la notification. Il ne garde
// rien en cache : la carte affiche toujours le solde à jour.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "FidéliPass";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag: typeof data.tag === "string" ? data.tag : undefined,
      icon: "/wallet/logo.png",
      data: { url: typeof data.url === "string" && data.url.startsWith("/c/") ? data.url : "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => client.url.split("#")[0] === url);
      if (open) return open.focus();
      return self.clients.openWindow(url);
    })(),
  );
});
