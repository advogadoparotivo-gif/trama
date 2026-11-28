/* Trama: funciona sem internet depois da primeira abertura */
const V = "trama-v4";
const FILES = [
  "./",
  "chapters/ch1.json",
  "chapters/ch2.json",
  "chapters/ch3.json",
  "chapters/index.json",
  "courses/en/en1.json",
  "courses/en/en2.json",
  "courses/en/en3.json",
  "courses/en/index.json",
  "courses/es/es1.json",
  "courses/es/es2.json",
  "courses/es/es3.json",
  "courses/es/index.json",
  "courses/index.json",
  "engine.js",
  "icons/icon-192.png",
  "icons/icon-512-mask.png",
  "icons/icon-512.png",
  "index.html",
  "manifest.webmanifest",
];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("trama-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
/* Rede primeiro (pega atualizações); sem rede, usa a cópia guardada */
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("./"))));
});
