var CACHE = "makhzan-erp-v102";
var ASSETS = [
  "./", "./index.html", "./styles.css", "./barcode.js", "./seed.js", "./supabase-config.js", "./cloud.js", "./app-core.js",
  "./views-1.js", "./views-2.js", "./views-3.js", "./excel.js", "./print-sheet.js", "./xlsx-write.js", "./xlsx.mini.min.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./favicon.svg",
  "./almarai-400-arabic.woff2", "./almarai-700-arabic.woff2", "./almarai-800-arabic.woff2",
  "./almarai-400-latin.woff2", "./almarai-700-latin.woff2", "./almarai-800-latin.woff2"
];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ASSETS.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;
  var isNav = req.mode === "navigate";
  var isCode = /\.(?:js|css|html|webmanifest)$/.test(url.pathname) || url.pathname === "/";
  if (isNav || isCode) {
    e.respondWith(fetch(req, { cache: "no-store" }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  }));
});
