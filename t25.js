(function () {
  function log(x) { (window.__t25 = window.__t25 || []).push(x); }
  function done() { document.title = "T25 " + (window.__t25 || []).join(" | "); }
  setTimeout(function () {
    try {
      location.hash = "#/item-edit/it1";
      setTimeout(function () {
        var f = document.querySelector('form[data-form="item-save"]');
        log("form=" + !!f);
        var txt = document.querySelectorAll(".dtf-txt");
        txt[0].value = "05/03/2027"; txt[0].dispatchEvent(new Event("change", { bubbles: true }));
        txt[1].value = "05/03/2029"; txt[1].dispatchEvent(new Event("change", { bubbles: true }));
        log("fprod=" + (f && f.prod && f.prod.value) + " fexp=" + (f && f.exp && f.exp.value));
        var btns = [].slice.call(document.querySelectorAll("button")).map(function (b) { return b.textContent.trim().slice(0, 12); });
        log("btns=" + btns.join(","));
        var btn = [].slice.call(document.querySelectorAll("button")).filter(function (b) { return /حفظ/.test(b.textContent); })[0];
        if (btn) btn.click();
        setTimeout(function () {
          var toast = document.querySelector(".toast, .toast-wrap");
          var db = JSON.parse(localStorage.getItem("makhzan_erp_v1") || "{}");
          var it = (db.items || []).filter(function (i) { return i.id === "it1"; })[0];
          log("hash=" + location.hash + " toast=" + (toast ? toast.textContent.trim().slice(0, 30) : "-") + " saved=" + (it && it.prod) + "/" + (it && it.exp));
          done();
        }, 1200);
      }, 800);
    } catch (e) { log("ERR " + e.message); done(); }
  }, 800);
})();
