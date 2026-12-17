/* SeekerAI service worker — push + install + cache de recursos.
   Estratégia: estáticos imutáveis (/_next/static, /icons, /media) em
   cache-first; páginas em network-first com o cache só de fallback
   offline — dados dinâmicos nunca são servidos velhos estando online. */

const STATIC_CACHE = "sk-static-v1";
const PAGE_CACHE = "sk-pages-v1";
const STATIC_RE = /^\/(_next\/static|icons|media|fonts)\//;
const MAX_PAGES = 40;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  await clients.claim();
  const keys = await caches.keys();
  await Promise.all(
    keys.filter((k) => k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)),
  );
})()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Estáticos versionados/imutáveis: cache-first, popula sob demanda.
  if (STATIC_RE.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        const cache = await caches.open(STATIC_CACHE);
        void cache.put(req, res.clone());
      }
      return res;
    })());
    return;
  }

  // Navegação: network-first — online sempre fresco; cache só como
  // fallback offline. Auth e API nunca passam pelo cache.
  if (req.mode === "navigate" && !url.pathname.startsWith("/api") && !url.pathname.startsWith("/auth")) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(PAGE_CACHE);
          void cache.put(req, res.clone());
          void cache.keys().then((keys) => {
            if (keys.length > MAX_PAGES) void cache.delete(keys[0]);
          });
        }
        return res;
      } catch (err) {
        const hit = await caches.match(req);
        if (hit) return hit;
        throw err;
      }
    })());
  }
});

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
