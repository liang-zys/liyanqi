/* 核心页面离线可用；音乐保持按需加载，不进入预缓存。 */
const CACHE_NAME = "her-site-v11-20261124";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./birthday.html",
  "./css/style.css",
  "./css/birthday.css",
  "./js/data.js",
  "./js/app.js",
  "./js/memories.js",
  "./js/birthday.js",
  "./manifest.webmanifest",
  "./祝福语.txt",
  "./cover-v3.webp",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") {
      const fallback = await cache.match("./index.html");
      if (fallback) return fallback;
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* 不代理音频或 Range 请求，避免破坏 iOS / 微信播放。 */
  if (request.destination === "audio" || request.headers.has("range") || url.pathname.includes("/music/")) {
    return;
  }

  if (
    request.mode === "navigate" ||
    ["script", "style", "manifest"].includes(request.destination) ||
    url.pathname.endsWith(".txt")
  ) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (request.destination === "image") {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});
