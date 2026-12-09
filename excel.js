/* excel export/import for stock counts + owner-only quantity reset */
(function () {
  var A = window.App, S = A.S, ACT = A.ACTIONS, esc = A.esc, fmt = A.fmt, icon = A.icon;
  var HEAD = ["كود الصنف", "اسم الصنف", "الفئة", "الباركود", "الكمية", "تاريخ الإنتاج", "تاريخ الانتهاء"];

  function loadXL() {
    return new Promise(function (res, rej) {
      if (window.XLSX) return res(window.XLSX);
      var s = document.createElement("script");
      s.src = "xlsx.mini.min.js?v=23";
      s.onload = function () { res(window.XLSX); };
      s.onerror = function () { rej(new Error("xlsx")); };
      document.head.appendChild(s);
    });
  }
  function nextNo(type) {
    var n = 0;
    S.db.docs.forEach(function (d) { if (d.type === type && (d.no || 0) > n) n = d.no; });
    return n + 1;
  }
  function norm(s) {
    return String(s == null ? "" : s).replace(/[\u064B-\u065F\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();
  }
  function digits(s) {
    return String(s == null ? "" : s).replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 1632; })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return c.charCodeAt(0) - 1776; }).trim();
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function parseDate(v) {
    if (v === null || v === undefined || v === "") return { empty: true };
    if (v instanceof Date && !isNaN(v)) return { ok: v.getFullYear() + "-" + pad(v.getMonth() + 1) + "-" + pad(v.getDate()) };
    if (typeof v === "number" && v > 20000 && v < 80000) {
      var d = new Date(Math.round((v - 25569) * 86400000));
      return { ok: d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) };
    }
    var t = digits(v), m;
    if ((m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/))) return { ok: m[1] + "-" + pad(m[2]) + "-" + pad(m[3]) };
    if ((m = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))) return { ok: m[3] + "-" + pad(m[2]) + "-" + pad(m[1]) };
    return { bad: true };
  }

  /* ---------- export ---------- */
  ACT["xl-export"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh"));
    if (!wh) return;
    loadXL().then(function (X) {
      var items = A.whItems(wh.id).slice().sort(function (a, b) {
        return (a.kind === b.kind ? 0 : a.kind === "raw" ? 1 : -1) || String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar");
      });
      var rows = [HEAD].concat(items.map(function (i) {
        return [i.code, i.name, i.cat, i.barcode || "", A.itemStock(i), i.prod || "", i.exp || ""];
      }));
      var ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 18 }, { wch: 10 }, { wch: 16 }, { wch: 16 }];
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, "الأصناف");
      wb.Workbook = { Views: [{ RTL: true }] };
      X.writeFile(wb, "جرد-" + wh.short + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل الشيت", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  /* ---------- import ---------- */
  var pending = null;
  function analyse(rows, wh) {
    var hi = -1, col = {};
    for (var r = 0; r < Math.min(rows.length, 10) && hi < 0; r++) {
      var c = {};
      rows[r].forEach(function (h, i) {
        var t = norm(h);
        if (/^كود/.test(t)) c.code = i;
        else if (/اسم/.test(t)) c.name = i;
        else if (/باركود/.test(t)) c.bar = i;
        else if (/كميه/.test(t)) c.qty = i;
        else if (/انتاج/.test(t)) c.prod = i;
        else if (/انتهاء|صلاحيه/.test(t)) c.exp = i;
      });
      if (c.qty !== undefined && (c.code !== undefined || c.name !== undefined || c.bar !== undefined)) { hi = r; col = c; }
    }
    if (hi < 0) return { fatal: "الشيت مش بنفس شكل شيت التصدير. نزّل شيت «تصدير» واملأ عليه." };
    var items = A.whItems(wh.id), byCode = {}, byBar = {}, byName = {};
    items.forEach(function (i) { byCode[norm(i.code)] = i; if (i.barcode) byBar[digits(i.barcode)] = i; byName[norm(i.name)] = i; });
    var seen = {}, upd = [], same = 0, errs = [], skipped = 0;
    for (var k = hi + 1; k < rows.length; k++) {
      var row = rows[k], n = k + 1;
      var vals = function (x) { return x === undefined ? "" : row[x]; };
      if (!row.some(function (x) { return String(x == null ? "" : x).trim() !== ""; })) continue;
      var code = norm(digits(vals(col.code))), bar = digits(vals(col.bar)), nm = norm(vals(col.name));
      var it = (code && byCode[code]) || (bar && byBar[bar]) || (nm && byName[nm]);
      if (!it) { errs.push("سطر " + n + ": الصنف مش موجود في المخزن"); continue; }
      if (seen[it.id]) { errs.push("سطر " + n + ": الصنف متكرر (" + it.name + ")"); continue; }
      seen[it.id] = 1;
      var qraw = digits(vals(col.qty)).replace(/,/g, ""), q = null;
      if (qraw !== "") {
        q = Number(qraw);
        if (isNaN(q) || q < 0 || Math.floor(q) !== q) { errs.push("سطر " + n + ": الكمية مش رقم صحيح (" + it.name + ")"); continue; }
      }
      var pd = parseDate(vals(col.prod)), ed = parseDate(vals(col.exp));
      if (pd.bad || ed.bad) { errs.push("سطر " + n + ": التاريخ مش مفهوم (" + it.name + ")"); continue; }
      var cur = A.itemStock(it), u = { item: it, from: cur, to: q === null ? cur : q };
      if (pd.ok && pd.ok !== it.prod) u.prod = pd.ok;
      if (ed.ok && ed.ok !== it.exp) u.exp = ed.ok;
      if (u.to !== cur || u.prod || u.exp) upd.push(u); else same++;
    }
    return { upd: upd, same: same, errs: errs, wh: wh };
  }
  document.addEventListener("change", function (e) {
    var t = e.target.closest ? e.target.closest('[data-chg="xl-import"]') : null;
    if (!t) return;
    var file = t.files && t.files[0], wh = A.whById(t.getAttribute("data-wh"));
    if (!file || !wh) return;
    if (!A.canEditWh(wh.id)) { A.toast("الاستيراد للمالك أو أمين المخزن", "err"); t.value = ""; return; }
    var rd = new FileReader();
    rd.onload = function () {
      loadXL().then(function (X) {
        var wb = X.read(rd.result, { type: "array", cellDates: true });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var rows = X.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });
        var res = analyse(rows, wh);
        t.value = "";
        if (res.fatal) { A.openModal({ title: "استيراد الشيت", body: '<div class="err-msg">' + res.fatal + "</div>", footer: '<button class="btn ghost" data-act="modal-close">تمام</button>' }); return; }
        pending = res;
        var qtyUp = res.upd.filter(function (u) { return u.to !== u.from; }).length;
        var body = '<div class="xl-prev">' +
          '<div class="xl-n ok"><b class="num">' + fmt(res.upd.length) + "</b><span>صنف هيتحدّث</span></div>" +
          '<div class="xl-n"><b class="num">' + fmt(res.same) + "</b><span>من غير تغيير</span></div>" +
          '<div class="xl-n' + (res.errs.length ? " bad" : "") + '"><b class="num">' + fmt(res.errs.length) + "</b><span>أخطاء</span></div></div>";
        if (res.upd.length) body += '<div class="xl-list">' + res.upd.slice(0, 6).map(function (u) {
          return '<div class="xl-row"><span>' + esc(u.item.name) + '</span><b class="num">' + fmt(u.from) + " ← " + fmt(u.to) + "</b></div>";
        }).join("") + (res.upd.length > 6 ? '<div class="small muted" style="padding-top:6px">و ' + fmt(res.upd.length - 6) + " صنف تاني</div>" : "") + "</div>";
        if (res.errs.length) body += '<div class="xl-errs">' + res.errs.slice(0, 6).map(function (m) { return "<div>" + esc(m) + "</div>"; }).join("") +
          (res.errs.length > 6 ? "<div>و " + fmt(res.errs.length - 6) + " أخطاء تانية</div>" : "") + "</div>";
        A.openModal({
          title: "معاينة الاستيراد · " + esc(wh.name),
          body: body,
          footer: '<button class="btn primary" data-act="xl-apply"' + (res.upd.length ? "" : " disabled") + ">تأكيد الاستيراد</button>" +
            '<button class="btn ghost" data-act="modal-close">إلغاء</button>'
        });
      }).catch(function () { A.toast("الملف مش مقروء", "err"); t.value = ""; });
    };
    rd.readAsArrayBuffer(file);
  });
  ACT["xl-apply"] = function () {
    var p = pending; if (!p) return;
    pending = null;
    var lines = [];
    p.upd.forEach(function (u) {
      if (u.to !== u.from) lines.push({ item: u.item.id, qty: Math.abs(u.to - u.from), dir: u.to > u.from ? 1 : -1 });
      if (u.prod) u.item.prod = u.prod;
      if (u.exp) u.item.exp = u.exp;
    });
    if (lines.length) {
      S.db.docs.push({ id: "d" + Date.now(), no: nextNo("adjust"), type: "adjust", wh: p.wh.id, party: null, date: A.todayISO(),
        note: "استيراد شيت إكسيل", by: S.user.name, lines: lines });
    }
    A.save(); A.invalidate(); A.closeModal();
    A.toast("اتحدّث " + p.upd.length + " صنف", "ok");
    A.render();
  };

  /* ---------- owner-only quantity reset ---------- */
  window.__zeroCard = function () {
    if (!S.user || S.user.role !== "owner") return "";
    return '<div class="card pad zero-card" style="margin-top:14px"><div class="exp-head"><b>تصفير الجرد</b></div>' +
      '<button class="btn danger" data-act="zero-open">' + icon("trash") + "تصفير الكميات</button></div>";
  };
  ACT["zero-open"] = function () {
    if (!S.user || S.user.role !== "owner") return;
    A.openModal({
      title: "تصفير الكميات",
      body: '<p style="font-size:13.5px;line-height:1.8;color:var(--ink-2)">كل كميات الأصناف في المخازن التلاتة هتبقى صفر. الفواتير وحركات الوارد والصادر مش هتتمسح.</p>' +
        '<p style="font-size:13px;margin:12px 0 6px;font-weight:700">اكتب كلمة <b style="color:var(--red)">تصفير</b> للتأكيد</p>' +
        '<input class="input" id="zero-word" autocomplete="off" placeholder="تصفير">',
      footer: '<button class="btn danger" id="zero-go" disabled>تصفير الكميات</button><button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () {
        var inp = document.getElementById("zero-word"), go = document.getElementById("zero-go");
        inp.addEventListener("input", function () { go.disabled = inp.value.trim() !== "تصفير"; });
        go.addEventListener("click", function () {
          if (inp.value.trim() !== "تصفير") return;
          var n = 0;
          S.db.warehouses.forEach(function (w) {
            var lines = [];
            A.whItems(w.id).forEach(function (i) { var q = A.itemStock(i); if (q > 0) lines.push({ item: i.id, qty: q, dir: -1 }); });
            if (lines.length) {
              n += lines.length;
              S.db.docs.push({ id: "d" + Date.now() + w.id, no: nextNo("adjust"), type: "adjust", wh: w.id, party: null, date: A.todayISO(),
                note: "تصفير الكميات", by: S.user.name, lines: lines });
            }
          });
          A.save(); A.invalidate(); A.closeModal();
          A.toast(n ? "اتصفّرت كميات " + n + " صنف" : "الكميات كلها صفر أصلًا", "ok");
          A.render();
        });
      }
    });
  };
})();
