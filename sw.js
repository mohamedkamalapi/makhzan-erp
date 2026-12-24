var CACHE = "makhzan-erp-v370";
var ASSETS = [
  "./", "./index.html", "./styles.css", "./sale-layout.css", "./barcode.js", "./seed.js", "./supabase-config.js", "./cloud.js", "./app-core.js",
  "./views-1.js", "./views-2.js", "./views-3.js", "./print-fix.js", "./excel.js", "./html2pdf.bundle.min.js", "./print-sheet.js", "./xlsx-write2.js", "./doc-sheet-xlsx4.js", "./xlsx.mini.min.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png", "./logo-mark.png", "./logo-lockup.png",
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
/* every code file and the page itself always comes from the network first.
   the cache is only a fallback for when the device is offline, so an update
   can never be hidden behind a stored copy. */
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;
  var isCode = /\.(js|css|html|webmanifest)$/.test(url.pathname) || url.pathname === "/" || /\/$/.test(url.pathname);
  if (req.mode === "navigate" || isCode) {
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
  /* images and fonts: cached first, they never change inside a release */
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) { return put(req, res); });
  }));
});

