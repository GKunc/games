// Service worker Sudoku: zapisuje grę na urządzeniu, żeby działała bez internetu.
// Po każdej zmianie plików gry podbij VERSION, żeby telefony pobrały nową wersję.

const VERSION = "sudoku-v1";
const FONTS = "sudoku-fonts";

const FILES = [
  "./",
  "index.html",
  "sudoku.css",
  "engine.js",
  "sudoku.js",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "../../assets/css/base.css",
  "../../assets/css/game.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("sudoku-v") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Strona po pierwszym załadowaniu podaje adresy czcionek, które już pobrała.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache-fonts") return;
  const urls = (event.data.urls || []).filter((url) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url));
  event.waitUntil(
    caches.open(FONTS).then((cache) =>
      Promise.all(
        urls.map(async (url) => {
          if (await cache.match(url)) return;
          // Arkusz stylów strona ładuje bez CORS, pliki czcionek z CORS: zapisujemy tak samo.
          const mode = url.includes("fonts.gstatic.com") ? "cors" : "no-cors";
          const response = await fetch(url, { mode }).catch(() => null);
          if (response && (response.ok || response.type === "opaque")) await cache.put(url, response);
        }),
      ),
    ),
  );
});

// Pliki gry: najpierw sieć (świeża wersja), a gdy jej nie ma albo odpowiada zbyt długo, pamięć.
async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  const fromNetwork = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  try {
    const response = await Promise.race([fromNetwork, timeout]);
    if (response) return response;
  } catch {
    // Brak sieci: sięgamy do pamięci.
  }
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return fromNetwork;
}

// Czcionki: najpierw pamięć, bo się nie zmieniają.
async function cacheFirst(request) {
  const cache = await caches.open(FONTS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request));
  }
});
