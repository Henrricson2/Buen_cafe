// Permite que la caja funcione sin internet una vez instalada en el celular.
const CACHE = "caja-buen-cafe-v12";
importScripts("js/fotos.js"); // lista de fotos de los productos
const ARCHIVOS = ["./", "index.html", "css/estilos.css", "js/app.js", "js/menu.js", "js/fotos.js", "js/base-datos.js", "js/nube.js", "img/logo.png", "img/icono.png", "img/icono-192.png", "img/icono-512.png", "manifest.webmanifest"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)
  // las fotos no son indispensables: si alguna falla, la caja se instala igual
  .then(() => Promise.allSettled(self.FotosCaja.archivos().map((f) => c.add(f)))))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // las fotos no cambian: se usa la copia guardada para no gastar datos
  if (new URL(e.request.url).pathname.includes("/img/productos/")) {
    e.respondWith(caches.match(e.request).then((g) => g || fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
      return r;
    })));
    return;
  }
  // primero la red (para recibir actualizaciones); si no hay internet usa la copia guardada
  e.respondWith(
    fetch(e.request)
      .then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request))
  );
});
