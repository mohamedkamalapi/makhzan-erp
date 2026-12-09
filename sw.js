var CACHE = "makhzan-erp-v1";
var ASSETS = [
  "./", "./index.html", "./styles.css", "./barcode.js", "./seed.js", "./app-core.js",
  "./views-1.js", "./views-2.js", "./views-3.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./favicon.svg",
  "./almarai-400-arabic.woff2", "./almarai-700-arabic.woff2", "./almarai-800-arabic.woff2",
  "./almarai-400-latin.woff2", "./almarai-700-latin.woff2", "./almarai-800-latin.woff2"
];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request).then(function (hit) {
    if (hit) return hit;
    return fetch(e.request).then(function (res) {
      if (res && res.ok && e.request.url.indexOf(location.origin) === 0) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () { return caches.match("./index.html"); });
  }));
});
