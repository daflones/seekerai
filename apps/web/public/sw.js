/* SeekerAI service worker — push + install. Sem cache de app shell:
   o app é todo autenticado e dinâmico; o SW existe pra notificações
   e pra tornar o site instalável (PWA). */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "SeekerAI", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "SeekerAI";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    image: data.image || undefined,
    data: { url: data.url || "/app" },
    tag: data.tag || "seeker-" + Date.now(),
    renotify: true,
    silent: false,
    vibrate: [80, 40, 80],
  };
  event.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    // Avisa abas abertas — o sino toca o chime e recarrega o feed
    // sem esperar o próximo poll de 45s.
    const list = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of list) client.postMessage({ type: "seeker-push", title });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return clients.openWindow(url);
    }),
  );
});
