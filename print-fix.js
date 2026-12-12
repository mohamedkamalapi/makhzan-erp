/* print-fix.js — the company logo must be on the paper, not still loading when the print dialog opens.
   The logo is turned into a data URI once, then every picture in the printed page is awaited before
   window.print() runs, so a slow phone or a cold cache can no longer print an empty logo box. */
(function () {
  var nativePrint = window.print ? window.print.bind(window) : null;
  if (!nativePrint) return;
  var LOGO = "";
  function prime() {
    if (LOGO) return Promise.resolve(LOGO);
    return fetch("logo-mark.png", { cache: "force-cache" })
      .then(function (r) { if (!r.ok) throw new Error("logo " + r.status); return r.blob(); })
      .then(function (b) {
        return new Promise(function (res) {
          var f = new FileReader();
          f.onload = function () { LOGO = String(f.result || ""); res(LOGO); };
          f.onerror = function () { res(""); };
          f.readAsDataURL(b);
        });
      })
      .catch(function () { return ""; });
  }
  function pics() {
    return Array.prototype.slice.call(document.querySelectorAll(
      ".print-view img, .print-sheet img, .print-logo img, .inv-logo img"
    ));
  }
  function ready() {
    return Promise.all(pics().map(function (im) {
      if (im.complete && im.naturalWidth) return 0;
      return new Promise(function (res) {
        var done = function () { res(0); };
        im.addEventListener("load", done, { once: true });
        im.addEventListener("error", done, { once: true });
        setTimeout(done, 1500);
      });
    }));
  }
  window.print = function () {
    prime().then(function (uri) {
      if (uri) {
        pics().forEach(function (im) {
          if (String(im.getAttribute("src") || "").indexOf("data:") !== 0) im.setAttribute("src", uri);
        });
      }
      return ready();
    }).then(function () {
      setTimeout(function () { nativePrint(); }, 120);
    });
  };
  /* have it ready before anyone presses print */
  try { prime(); } catch (e) {}
  try {
    var st = document.createElement("style");
    st.textContent = "@media print{.print-logo,.print-logo img,.inv-logo,.inv-logo img{display:block!important;visibility:visible!important;opacity:1!important}}";
    (document.head || document.documentElement).appendChild(st);
  } catch (e2) {}
})();
