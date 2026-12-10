var CACHE = "makhzan-erp-v146";
var ASSETS = [
  "./", "./index.html", "./styles.css", "./barcode.js", "./seed.js", "./supabase-config.js", "./cloud.js", "./app-core.js",
  "./views-1.js", "./views-2.js", "./views-3.js", "./excel.js", "./print-sheet.js", "./xlsx-write.js", "./xlsx.mini.min.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png", "./logo-mark.png", "./logo-lockup.png", "./favicon.svg",
  "./almarai-400-arabic.woff2", "./almarai-700-arabic.woff2", "./almarai-800-arabic.woff2",
  "./almarai-400-latin.woff2", "./almarai-700-latin.woff2", "./almarai-800-latin.woff2"
];
function put(req, res) {
  if (res && res.ok) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(req, copy); });
  }
  return res;
}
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
/* the page itself: try the network for at most 4s, then fall back to the stored page.
   never wait on a stalled mobile connection. */
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;
  var isNav = req.mode === "navigate";
  if (isNav) {
    /* always ask the network for the page itself. the old 4s race could lose on a
       slow connection and hand back the previous release's page, which then kept
       showing the old app for good. the stored page is only for when the network fails. */
    e.respondWith(
      fetch(req, { cache: "no-store" })
        .then(function (res) { return put(req, res); })
        .catch(function () {
          return caches.match(req).then(function (hit) {
            return hit || caches.match("./index.html");
          }).then(function (hit) { return hit || fetch(req); });
        })
    );
    return;
  }
  /* code files carry ?v=<release> and never change for a given release: serve from cache first,
     so a repeat visit does not wait on the network at all */
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) { return put(req, res); });
  }));
});
