/* Service Worker – Gebetszeiten & Quran
   App-Dateien: erst Netz (damit Updates sofort ankommen), offline aus dem Speicher.
   Schriften: aus dem Speicher, im Hintergrund aktualisiert.
   Quran-Texte (API): erst Netz, offline aus dem Speicher.
   Audio wird nicht gespeichert (zu groß). */
const VERSION = "v5";
const SHELL = "shell-" + VERSION;
const RUNTIME = "runtime-" + VERSION;
const FILES = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png", "./kfgqpc-hafs.otf"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = cacheName === SHELL && (req.mode === "navigate" || /\.(html|json|js)$/.test(new URL(req.url).pathname) || new URL(req.url).pathname.endsWith("/"));
    const res = await fetch(fresh ? new Request(req.url, { cache: "no-cache", credentials: "same-origin" }) : req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    if (req.mode === "navigate") {
      const shell = await caches.match("./index.html");
      if (shell) return shell;
    }
    throw err;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
    return res;
  }).catch(() => hit);
  return hit || net;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // APK-Download und Audio nie über den Service Worker
  if (/\.apk$/i.test(url.pathname)) return;
  // Audio nie cachen
  if (url.hostname.includes("islamic.network") || /\.mp3$/i.test(url.pathname)) return;

  // Eigene App-Dateien
  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req, SHELL));
    return;
  }
  // Google Fonts
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(staleWhileRevalidate(req));
    return;
  }
  // Quran-Texte
  if (url.hostname === "api.alquran.cloud" || url.hostname === "raw.githubusercontent.com") {
    e.respondWith(networkFirst(req, RUNTIME));
    return;
  }
});
