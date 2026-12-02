// Aforia 360 · service worker del panel de licencias.
// Guarda solo la parte visual (HTML, JS, CSS, íconos) para abrir rápido.
// Los datos de licencias (Supabase) NUNCA se guardan: siempre se consultan en línea.
const CACHE = "aforia-admin-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/admin-icono-192.png", "/simbolo.svg", "/logo-blanco.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // Supabase y demás: directo a la red

  // Páginas: primero la red (siempre la versión más nueva); sin conexión, la copia
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((cc) => cc.put("/", c)); return r; })
        .catch(() => caches.match("/"))
    );
    return;
  }
  // Archivos con huella en el nombre (/assets/…): no cambian, se sirven de la copia
  if (url.pathname.startsWith("/assets/") || /\.(png|svg|webp|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((r) => {
        if (r.ok) { const c = r.clone(); caches.open(CACHE).then((cc) => cc.put(req, c)); }
        return r;
      }))
    );
  }
});
