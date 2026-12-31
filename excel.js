/* excel export/import for stock counts + owner-only quantity reset */
(function () {
  var A = window.App, S = A.S, ACT = A.ACTIONS, esc = A.esc, fmt = A.fmt, icon = A.icon;
  var HEAD = ["كود الصنف", "اسم الصنف", "الفئة", "الباركود", "رقم الباتش", "الكمية", "تاريخ الإنتاج", "تاريخ الانتهاء"];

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

  /* ---------- empty template ---------- */
  ACT["xl-template"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh"));
    if (!wh) return;
    loadXL().then(function (X) {
      var ws = X.utils.aoa_to_sheet([HEAD]);
      ws["!cols"] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 18 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 16 }];
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, "الأصناف");
      wb.Workbook = { Views: [{ RTL: true }] };
      X.writeFile(wb, "نموذج-أصناف.xlsx");
      A.toast("اتنزّل النموذج", "ok");
    }).catch(function () { A.toast("تعذر تجهيز النموذج", "err"); });
  };

  /* ---------- export all items ---------- */
  ACT["xl-export"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh"));
    if (!wh) return;
    if (window.__xlItemsExport) { window.__xlItemsExport(wh.id, { all: true }); return; }
    loadXL().then(function (X) {
      var items = A.whItems(wh.id).slice().sort(function (a, b) {
        return (a.kind === b.kind ? 0 : a.kind === "raw" ? 1 : -1) || String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar");
      });
      var rows = [HEAD].concat(items.map(function (i) {
        return [i.code, i.name, i.cat, i.barcode || "", i.batch || "", A.itemStock(i), i.prod || "", i.exp || ""];
      }));
      var ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 18 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 16 }];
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
        else if (/فئه|فئة|تصنيف/.test(t)) c.cat = i;
        else if (/انتاج/.test(t)) c.prod = i;
        else if (/انتهاء|صلاحيه/.test(t)) c.exp = i;
        else if (/باتش|batch/.test(t)) c.batch = i;
      });
      if (c.qty !== undefined && (c.code !== undefined || c.name !== undefined || c.bar !== undefined)) { hi = r; col = c; }
    }
    if (hi < 0) return { fatal: "الشيت مش بنفس شكل النموذج. نزّل «نموذج إكسل» واملأ عليه." };
    var items = A.whItems(wh.id), byCode = {}, byBar = {}, byName = {};
    items.forEach(function (i) { byCode[norm(i.code)] = i; if (i.barcode) byBar[digits(i.barcode)] = i; byName[norm(i.name)] = i; });
    var seen = {}, upd = [], add = [], same = 0, errs = [], skipped = 0;
    var maxId = 0;
    S.db.items.forEach(function (i) { var n = parseInt(String(i.id).replace(/\D/g, ""), 10); if (n > maxId) maxId = n; });
    for (var k = hi + 1; k < rows.length; k++) {
      var row = rows[k], n = k + 1;
      var vals = function (x) { return x === undefined ? "" : row[x]; };
      if (!row.some(function (x) { return String(x == null ? "" : x).trim() !== ""; })) continue;
      var code = norm(digits(vals(col.code))), bar = digits(vals(col.bar)), nm = norm(vals(col.name));
      var it = (code && byCode[code]) || (bar && byBar[bar]) || (nm && byName[nm]);
      var qraw = digits(vals(col.qty)).replace(/,/g, ""), q = null;
      if (qraw !== "") {
        q = Number(qraw);
        if (isNaN(q) || q < 0 || Math.floor(q) !== q) { errs.push("سطر " + n + ": الكمية مش رقم صحيح" + (it ? " (" + it.name + ")" : "")); continue; }
      }
      var pd = parseDate(vals(col.prod)), ed = parseDate(vals(col.exp));
      if (pd.bad || ed.bad) { errs.push("سطر " + n + ": التاريخ مش مفهوم" + (it ? " (" + it.name + ")" : "")); continue; }
      if (!it) {
        var newName = String(vals(col.name) || "").trim();
        if (!newName) { errs.push("سطر " + n + ": صنف جديد من غير اسم"); continue; }
        if (q === null) { errs.push("سطر " + n + ": صنف جديد من غير كمية (" + newName + ")"); continue; }
        if (!ed.ok) { errs.push("سطر " + n + ": صنف جديد من غير تاريخ انتهاء (" + newName + ")"); continue; }
        var key = "new:" + (code || bar || nm);
        if (seen[key]) { errs.push("سطر " + n + ": الصنف متكرر (" + newName + ")"); continue; }
        seen[key] = 1;
        add.push({ name: newName, code: String(digits(vals(col.code)) || "").trim(), barcode: String(bar || "").trim(),
          cat: String(vals(col.cat) || "").trim(), batch: String(vals(col.batch) || "").trim(), qty: q, prod: pd.ok || "", exp: ed.ok || "", id: "it" + (++maxId) });
        continue;
      }
      if (seen[it.id]) { errs.push("سطر " + n + ": الصنف متكرر (" + it.name + ")"); continue; }
      seen[it.id] = 1;
      var cur = A.itemStock(it), u = { item: it, from: cur, to: q === null ? cur : q };
      if (pd.ok && pd.ok !== it.prod) u.prod = pd.ok;
      if (ed.ok && ed.ok !== it.exp) u.exp = ed.ok;
      var bt = String(vals(col.batch) || "").trim();
      if (bt && bt !== (it.batch || "")) u.batch = bt;
      if (u.to !== cur || u.prod || u.exp || u.batch) upd.push(u); else same++;
    }
    return { upd: upd, add: add, same: same, errs: errs, wh: wh };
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
        var body = '<div class="xl-prev">' +
          '<div class="xl-n ok"><b class="num">' + fmt(res.upd.length) + "</b><span>صنف هيتحدّث</span></div>" +
          '<div class="xl-n new"><b class="num">' + fmt(res.add.length) + "</b><span>صنف جديد</span></div>" +
          '<div class="xl-n' + (res.errs.length ? " bad" : "") + '"><b class="num">' + fmt(res.errs.length) + "</b><span>أخطاء</span></div></div>";
        if (res.add.length) body += '<div class="xl-list">' + res.add.slice(0, 6).map(function (u) {
          return '<div class="xl-row"><span>+ ' + esc(u.name) + (u.cat ? ' <span class="small muted">' + esc(u.cat) + "</span>" : "") + '</span><b class="num">' + fmt(u.qty) + "</b></div>";
        }).join("") + (res.add.length > 6 ? '<div class="small muted" style="padding-top:6px">و ' + fmt(res.add.length - 6) + " صنف جديد تاني</div>" : "") + "</div>";
        if (res.upd.length) body += '<div class="xl-list">' + res.upd.slice(0, 6).map(function (u) {
          return '<div class="xl-row"><span>' + esc(u.item.name) + '</span><b class="num">' + fmt(u.from) + " ← " + fmt(u.to) + "</b></div>";
        }).join("") + (res.upd.length > 6 ? '<div class="small muted" style="padding-top:6px">و ' + fmt(res.upd.length - 6) + " صنف تاني</div>" : "") + "</div>";
        if (res.errs.length) body += '<div class="xl-errs">' + res.errs.slice(0, 6).map(function (m) { return "<div>" + esc(m) + "</div>"; }).join("") +
          (res.errs.length > 6 ? "<div>و " + fmt(res.errs.length - 6) + " أخطاء تانية</div>" : "") + "</div>";
        A.openModal({
          title: "معاينة الاستيراد · " + esc(wh.name),
          body: body,
          footer: '<button class="btn primary" data-act="xl-apply"' + (res.upd.length || res.add.length ? "" : " disabled") + ">تأكيد الاستيراد</button>" +
            '<button class="btn ghost" data-act="modal-close">إلغاء</button>'
        });
      }).catch(function () { A.toast("الملف مش مقروء", "err"); t.value = ""; });
    };
    rd.readAsArrayBuffer(file);
  });
  ACT["xl-apply"] = function () {
    var p = pending; if (!p) return;
    pending = null;
    var lines = [], newCount = 0;
    function unitDefault(cat) {
      var tally = {};
      S.db.items.forEach(function (i) {
        if (!cat || i.cat !== cat) return;
        var k = (i.ppb || 1) + "|" + (i.bpc || 1);
        tally[k] = (tally[k] || 0) + 1;
      });
      var best = "", n = 0;
      Object.keys(tally).forEach(function (k) { if (tally[k] > n) { n = tally[k]; best = k; } });
      var pr = best ? best.split("|").map(Number) : [1, 1];
      return { ppb: pr[0] || 1, bpc: pr[1] || 1 };
    }
    (p.add || []).forEach(function (u) {
      var un = unitDefault(u.cat);
      var item = { id: u.id, code: u.code || "", barcode: u.barcode || "", name: u.name, cat: u.cat || "",
        wh: p.wh.id, ppb: un.ppb, bpc: un.bpc, batch: u.batch || "", prod: u.prod || "", exp: u.exp || "", min: 0, kind: "final" };
      if (item.cat && !(S.db.categories || []).some(function (c) { return (typeof c === "string" ? c : c.name) === item.cat; })) {
        S.db.categories = S.db.categories || [];
        S.db.categories.push({ id: A.uid("cx"), name: item.cat, kind: "final" });
      }
      S.db.items.push(item);
      newCount++;
      if (u.qty > 0) lines.push({ item: item.id, qty: u.qty, dir: 1 });
    });
    p.upd.forEach(function (u) {
      if (u.to !== u.from) lines.push({ item: u.item.id, qty: Math.abs(u.to - u.from), dir: u.to > u.from ? 1 : -1 });
      if (u.prod) u.item.prod = u.prod;
      if (u.exp) u.item.exp = u.exp;
      if (u.batch) u.item.batch = u.batch;
    });
    if (lines.length) {
      S.db.docs.push({ id: A.uid("d"), at: A.nowStamp(), no: null, type: "adjust", wh: p.wh.id, party: null, date: A.todayISO(),
        note: "استيراد شيت إكسيل", by: S.user.name, lines: lines });
    }
    A.save(); A.invalidate(); A.closeModal();
    A.toast("اتحدّث " + p.upd.length + (newCount ? " واتضاف " + newCount + " صنف" : " صنف"), "ok");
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
              S.db.docs.push({ id: A.uid("d" + w.id), at: A.nowStamp(), no: null, type: "adjust", wh: w.id, party: null, date: A.todayISO(),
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

/* ---------- items tab: filtered PDF + styled Excel ---------- */
(function () {
  var A = window.App, S = A.S, ACT = A.ACTIONS, esc = A.esc, fmt = A.fmt;
  function qs() {
    var h = location.hash, i = h.indexOf("?");
    var o = {};
    if (i < 0) return o;
    h.slice(i + 1).split("&").forEach(function (p) { var kv = p.split("="); o[kv[0]] = decodeURIComponent(kv[1] || ""); });
    return o;
  }
  /* كل شيت إكسيل بينزل باللوجو جوه الملف نفسه (مش رابط) */
  function withLogo(opts) {
    var uri = (window.PS && window.PS.logoData) ? window.PS.logoData() : "";
    if (uri) { opts.logo = uri; return Promise.resolve(opts); }
    var wait = (window.PS && window.PS.logoPromise) ? window.PS.logoPromise() : Promise.resolve("");
    return Promise.resolve(wait).then(function (u) { opts.logo = u || ""; return opts; });
  }
  function filtered(whId, all) {
    var q = qs(), kind = q.kind === "raw" ? "raw" : "final";
    if (all) return { list: A.whItems(whId).slice().sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); }), kind: "all", q: "" };
    /* exactly what the screen shows: the same kind, the same filters, the same balance filter, the same live search */
    var list = A.whItems(whId).filter(function (i) { return (i.kind === "raw" ? "raw" : "final") === kind; })
      .filter(A.itemPass).filter(A.stockPass);
    var s = String((A.uiQ && A.uiQ()) || q.q || "").trim();
    if (s) {
      var ts = s.toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter(function (i) {
        var hay = ((i.name || "") + " " + (i.code || "") + " " + (i.barcode || "") + " " + (i.cat || "")).toLowerCase();
        return ts.every(function (t) { return hay.indexOf(t) > -1; });
      });
    }
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return { list: list, kind: kind, q: s };
  }
  function filterText(f, wh) {
    if (f.kind === "all") return "كل الأصناف";
    var fl = S.ui.flt, bits = [(f.kind === "raw" ? "مواد خام" : "منتج نهائي")];
    if (fl.stock === "has") bits.push("الرصيد: اللي عليه رصيد");
    else if (fl.stock === "zero") bits.push("الرصيد: بدون رصيد");
    if (fl.cat) bits.push("الفئة: " + fl.cat);
    if (fl.item) { var it = A.itemById(fl.item); bits.push("الصنف: " + (it ? it.name : "")); }
    if (fl.from) bits.push("من " + A.fmtDate(fl.from));
    if (fl.to) bits.push("إلى " + A.fmtDate(fl.to));
    if (f.q) bits.push("بحث: " + f.q);
    return bits.join(" · ");
  }
  var HEAD = ["كود الصنف", "اسم الصنف", "الفئة", "الباركود", "الباتش", "الكمية", "تاريخ الإنتاج", "تاريخ الانتهاء", "الحالة"];
  var ST = { green: 6, lime: 7, orange: 8, deep: 9, red: 10, dead: 11 };

  function exportItems(whId, opts) {
    var wh = A.whById(whId); if (!wh) return;
    var f = filtered(wh.id, opts && opts.all);
    if (!f.list.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var rows = [
      { h: 26, cells: [{ v: wh.name + " · " + (f.kind === "raw" ? "مواد خام" : f.kind === "all" ? "كل الأصناف" : "منتج نهائي"), s: 2 }] },
      { h: 20, cells: [{ v: A.fmtDate(A.todayISO()) + " · " + filterText(f, wh) + " · " + fmt(f.list.length) + " صنف", s: 5 }] },
      { h: 30, cells: HEAD.map(function (h) { return { v: h, s: 1 }; }) }
    ];
    f.list.forEach(function (i) {
      var ex = A.expState(i);
      var bs = A.batchInfo(i.id, wh.id) || [];
      var multi = bs.length > 1, one = bs.length === 1 ? bs[0] : null;
      rows.push({ h: 20, cells: [
        { v: i.code || "", s: 3 },
        { v: i.name, s: 3 },
        { v: i.cat || "", s: 3 },
        { v: i.barcode || "", s: 3 },
        { v: multi ? "متعدد · " + bs.length + " باتش" : (one ? one.batch : (i.batch || "")), s: 3 },
        { v: A.itemStock(i), t: "n", s: 12 },
        { v: A.fmtDate(multi ? "" : (one ? one.pdate : i.prod)), s: 12 },
        { v: A.fmtDate(multi ? "" : (one ? one.pexp : i.exp)), s: 12 },
        { v: ex.days < 0 ? "منتهي" : "باقي " + ex.days + " يوم", s: ST[ex.cls] || 6 }
      ] });
      if (multi) bs.forEach(function (b) {
        rows.push({ h: 18, cells: [
          { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 },
          { v: b.batch, s: 3 },
          { v: b.qty, t: "n", s: 12 },
          { v: A.fmtDate(b.pdate), s: 12 },
          { v: A.fmtDate(b.pexp), s: 12 },
          { v: "", s: 3 }
        ] });
      });
    });
    rows.push({ h: 22, cells: [{ v: "إجمالي القطع", s: 13 }, { v: f.list.reduce(function (s, i) { return s + A.itemStock(i); }, 0), t: "n", s: 12 }] });
    withLogo({ cols: [12, 34, 22, 18, 16, 12, 16, 16, 18], rows: rows, freeze: 3 }).then(function (o) { return window.XW.build(o); }).then(function (blob) {
      window.XW.save(blob, "أصناف-" + wh.short + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل شيت الأصناف", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  }
  window.__xlItemsExport = exportItems;
  ACT["xl-items-export"] = function (el) { exportItems(el.getAttribute("data-wh")); };

  /* one place builds the sheet of the items list, so the paper, the preview and the PDF are identical */
  function itemsSheet(wh) {
    var f = filtered(wh.id);
    if (!f.list.length) { A.toast("\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647", "err"); return null; }
    var cfg = (window.__display ? window.__display().list : {});
    function on(k) { return cfg[k] !== false; }

    var cols = ["#", "الصنف"];
    if (on("code")) cols.push("كود الصنف");
    if (on("barcode")) cols.push("الباركود");
    if (on("prod")) cols.push("الإنتاج");
    if (on("exp")) cols.push("الانتهاء");
    if (on("qty")) cols.push("الكمية (قطعة)");
    if (on("units")) cols.push("كرتونة", "علبة", "قطعة");

    var tQ = 0, tC = 0, tB = 0, tP = 0;
    var rows = f.list.map(function (it, i) {
      var qty = A.itemStock(it), pr = A.parts(it, qty);
      tQ += qty; tC += pr.cartons; tB += pr.boxes; tP += pr.pieces;
      var cells = ["<td class='c n'>" + (i + 1) + "</td>", "<td class='nm'>" + esc(it.name) + "</td>"];
      if (on("code")) cells.push("<td class='c n'>" + esc(it.code || "\u2014") + "</td>");
      if (on("barcode")) cells.push("<td class='c n'>" + esc(it.barcode || "\u2014") + "</td>");
      if (on("prod")) cells.push("<td class='c'>" + A.fmtDate(it.prod) + "</td>");
      if (on("exp")) cells.push("<td class='c'>" + A.fmtDate(it.exp) + "</td>");
      if (on("qty")) cells.push("<td class='c b'>" + fmt(qty) + "</td>");
      if (on("units")) cells.push("<td class='c'>" + fmt(pr.cartons) + "</td><td class='c'>" + fmt(pr.boxes) + "</td><td class='c'>" + fmt(pr.pieces) + "</td>");
      return "<tr>" + cells.join("") + "</tr>";
    });

    var numCols = (on("qty") ? 1 : 0) + (on("units") ? 3 : 0);
    var lead = cols.length - numCols;
    var foot = "<tr><td class='b' colspan='" + lead + "'>\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</td>" +
      (on("qty") ? "<td class='c b'>" + fmt(tQ) + "</td>" : "") +
      (on("units") ? "<td class='c b'>" + fmt(tC) + "</td><td class='c b'>" + fmt(tB) + "</td><td class='c b'>" + fmt(tP) + "</td>" : "") +
      "</tr>";

    var opts = {
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: window.PS ? window.PS.logoImg() : "",
      title: esc(wh.name) + " \u00b7 " + (f.kind === "raw" ? "\u0645\u0648\u0627\u062f \u062e\u0627\u0645" : "\u0645\u0646\u062a\u062c \u0646\u0647\u0627\u0626\u064a"),
      codeLabel: "\u0643\u0648\u062f \u0627\u0644\u0645\u062e\u0632\u0646", code: esc(wh.code || wh.short || wh.name),
      blocks: [["\u0627\u0644\u0645\u062e\u0632\u0646", esc(wh.name)],
        ["\u0639\u062f\u062f \u0627\u0644\u0623\u0635\u0646\u0627\u0641", fmt(f.list.length) + " \u0635\u0646\u0641"],
        ["\u0627\u0644\u062a\u0627\u0631\u064a\u062e", A.nowText()],
        ["\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0642\u0637\u0639", fmt(tQ) + " \u0642\u0637\u0639\u0629"]],
      cols: cols, rows: rows, total: fmt(tQ) + " \u0642\u0637\u0639\u0629",
      sign: ["\u0623\u0645\u064a\u0646 \u0627\u0644\u0645\u062e\u0627\u0632\u0646", "\u0627\u0644\u0645\u0631\u0627\u062c\u0639"],
      footLine: esc(S.db.org.name) + " \u00b7 " + esc(wh.name) + " \u00b7 " + A.nowText(),
      perPage: 20
    };
    return opts;
  }
  ACT["xl-items-pdf"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh")); if (!wh) return;
    var o = itemsSheet(wh); if (!o) return;
    window.PS.print(o);
  };

  /* PDF: the same sheet saved as a file he opens and prints from */
  function loadPdfLib() {
    /* المكتبة اللي في الموقع بتعرّف window.html2pdf بس، مش html2canvas ولا jspdf */
    if (window.html2pdf) return Promise.resolve();
    if (window.__pdfLib) return window.__pdfLib;
    window.__pdfLib = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = "html2pdf.bundle.min.js";
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error("pdf lib")); };
      document.head.appendChild(s);
    });
    return window.__pdfLib;
  }
  function sheetFileName(wh) {
    var nm = String(wh.name || wh.short || "\u0627\u0644\u0645\u062e\u0632\u0646").replace(/\s+/g, "-");
    return "\u062c\u0631\u062f-" + nm + "-" + A.todayISO() + ".pdf";
  }
  function loadFontCss() {
    if (window.PS && window.PS.fonts) return window.PS.fonts().catch(function () { return ""; });
    return Promise.resolve("");
  }

  /* الورقة بتترسم بمحرّك المتصفح نفسه (SVG + foreignObject) وبعدين تتحوّل صورة:
     كده العربي بيتوصل ويتظبط اتجاهه زي الشاشة بالظبط، بدل ما html2canvas يبعكسه */
  function rasterSheet(sheet, cssText, fontCss) {
    return new Promise(function (res, rej) {
      var W = 794;
      var h = Math.ceil(sheet.getBoundingClientRect().height || 0);
      if (!h) return rej(new Error("empty sheet"));
      var box = document.createElement("div");
      box.setAttribute("style", "width:" + W + "px;background:#fff;direction:rtl;font-family:Almarai,sans-serif");
      var st = document.createElement("style");
      st.textContent = fontCss + cssText;
      box.appendChild(st);
      box.appendChild(sheet.cloneNode(true));
      var xml = new XMLSerializer().serializeToString(box);
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + h + '">' +
        '<foreignObject x="0" y="0" width="100%" height="100%">' + xml + "</foreignObject></svg>";
      var img = new Image();
      img.onload = function () {
        try {
          var S = 2, cv = document.createElement("canvas");
          cv.width = W * S; cv.height = Math.round(h * S);
          var cx = cv.getContext("2d");
          cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
          cx.scale(S, S); cx.drawImage(img, 0, 0, W, h);
          cv.toDataURL("image/png"); /* لو الـcanvas اتلوّث هيرمي هنا */
          res(cv);
        } catch (e) { rej(e); }
      };
      img.onerror = function () { rej(new Error("raster")); };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }

  function saveSheetPdf(o, filename) {
    A.toast("\u0628\u0646\u062c\u0647\u0632 \u0627\u0644\u0640PDF...", "ok");
    loadPdfLib().then(function () {
      var html = window.PS.html(o);
      var body = html.replace(/^[\s\S]*<body>/i, "").replace(/<\/body>[\s\S]*$/i, "");
      var wrap = document.createElement("div");
      wrap.style.cssText = "position:absolute;top:0;left:-99999px;width:794px";
      var host = document.createElement("div");
      host.style.cssText = "width:794px;background:#fff";
      host.innerHTML = "<style>" + window.PS.css(o.landscape) + ".inv-code{display:inline-block!important}</style>" + body;
      wrap.appendChild(host);
      document.body.appendChild(wrap);
      var land = !!o.landscape;
      var pw = land ? 297 : 210, ph = land ? 210 : 297;
      var sheets = Array.prototype.slice.call(host.querySelectorAll(".sheet"));
      if (!sheets.length) sheets = [host];
      var cfg = {
        margin: 0,
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false },
        jsPDF: { unit: "mm", format: "a4", orientation: land ? "l" : "p" }
      };
      var probe = document.createElement("div");
      probe.style.cssText = "width:10px;height:10px";
      wrap.appendChild(probe);
      var w0 = window.html2pdf().set(cfg).from(probe);
      var pdf = null;
      var sheetCss = window.PS.css(o.landscape);
      var fontReady = loadFontCss();
      var logoReady = (window.PS.logoPromise ? window.PS.logoPromise() : Promise.resolve(""));
      return Promise.all([w0.toPdf(), fontReady, logoReady]).then(function (r) {
        pdf = w0.prop.pdf;
        var fontCss = r[1] || "";
        try { pdf.deletePage(1); } catch (e) {}
        probe.remove();
        var chain = Promise.resolve();
        sheets.forEach(function (sh) {
          chain = chain.then(function () {
            var put = function (cv) {
              var img = cv.toDataURL("image/jpeg", 0.96);
              pdf.addPage();
              var ww = pw, hh = cv.height * pw / cv.width;
              if (hh > ph) { hh = ph; ww = cv.width * ph / cv.height; }
              pdf.addImage(img, "JPEG", (pw - ww) / 2, 0, ww, hh);
            };
            return rasterSheet(sh, sheetCss, fontCss).then(put).catch(function () {
              /* لو الرسم بـSVG فشل على جهاز معيّن، نرجع للطريقة القديمة بدل ما نقف */
              var w = window.html2pdf().set(cfg).from(sh);
              return w.toCanvas().then(function () { put(w.prop.canvas); });
            });
          });
        });
        return chain;
      }).then(function () {
        if (pdf.getNumberOfPages() > sheets.length) {
          try { pdf.deletePage(1); } catch (e) {}
        }
        wrap.remove();
        pdf.save(filename);
        A.toast("\u0627\u062a\u0646\u0632\u0644 \u0627\u0644\u0640PDF", "ok");
      });
    }).catch(function (e) {
      if (window.console) console.warn("pdf failed", e && e.message);
      A.toast("\u062a\u0639\u0630\u0631 \u062a\u062c\u0647\u064a\u0632 \u0627\u0644\u0640PDF", "err");
    });
  }
  ACT["xl-items-pdf-file"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh")); if (!wh) return;
    var o = itemsSheet(wh); if (!o) return;
    saveSheetPdf(o, sheetFileName(wh));
  };
  /* تقرير الجرد بيتبني في ملف تاني، فبيلزمه الهيدر باللوجو من هنا */
  window.__withLogo = withLogo;
})();

/* ---------- reports: per-item stock sheet + PDF ---------- */
(function () {
  var A = window.App, S = A.S, ACT = A.ACTIONS, esc = A.esc, fmt = A.fmt;
  function rows() { return (window.__stockRows ? window.__stockRows() : []); }
  function scopeName() {
    if ((S.ui.repWh || "all") === "all") return "الإجمالي · كل المخازن";
    var w = A.whById(S.ui.repWh); return w ? w.name : "الإجمالي";
  }
  function head() { return ["الكود", "الصنف", "الباركود", "الفئة", "الإنتاج", "الانتهاء", "الوارد", "الصادر", "الرصيد"].concat(S.db.warehouses.map(function (w) { return w.short || w.name; })).concat(["إجمالي المخازن"]); }

  ACT["xl-stock-export"] = function () {
    var list = rows();
    if (!list.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var H = head();
    var body = [
      { h: 26, cells: [{ v: "الأصناف على المخازن · " + scopeName(), s: 2 }] },
      { h: 20, cells: [{ v: A.fmtDate(A.todayISO()) + " · " + list.length + " صنف", s: 5 }] },
      { h: 30, cells: H.map(function (h) { return { v: h, s: 1 }; }) }
    ];
    list.forEach(function (g) {
      var it0 = (g.items && g.items[0]) || {};
      var c = [{ v: g.code || "", s: 3 }, { v: g.name, s: 3 }, { v: it0.barcode ? String(it0.barcode) : "", s: 3 }, { v: g.cat || "", s: 3 },
        { v: it0.prod ? A.fmtDateShort(it0.prod) : "", s: 3 }, { v: it0.exp ? A.fmtDateShort(it0.exp) : "", s: 3 },
        { v: g.inQ, t: "n", s: 12 }, { v: g.outQ, t: "n", s: 12 }, { v: g.bal, t: "n", s: 12 }];
      S.db.warehouses.forEach(function (w) { c.push({ v: g.by[w.id] || 0, t: "n", s: 12 }); });
      c.push({ v: g.bal, t: "n", s: 12 });
      body.push({ h: 20, cells: c });
    });
    body.push({ h: 22, cells: [{ v: "الإجمالي", s: 13 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 },
      { v: list.reduce(function (s, g) { return s + g.inQ; }, 0), t: "n", s: 12 },
      { v: list.reduce(function (s, g) { return s + g.outQ; }, 0), t: "n", s: 12 },
      { v: list.reduce(function (s, g) { return s + g.bal; }, 0), t: "n", s: 12 }].concat(
      S.db.warehouses.map(function (w) { return { v: list.reduce(function (s, g) { return s + (g.by[w.id] || 0); }, 0), t: "n", s: 12 }; })).concat(
      [{ v: list.reduce(function (s, g) { return s + g.bal; }, 0), t: "n", s: 12 }]) });
    var cols = [12, 32, 18, 20, 12, 12, 11, 11, 11].concat(S.db.warehouses.map(function () { return 12; })).concat([14]);
    (window.__withLogo || function (o) { return Promise.resolve(o); })({ cols: cols, rows: body, freeze: 3 }).then(function (o) { return window.XW.build(o); }).then(function (blob) {
      window.XW.save(blob, "الأصناف-على-المخازن-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل الشيت", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  ACT["xl-stock-pdf"] = function () {
    var list = rows();
    if (!list.length) { A.toast("\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647", "err"); return; }
    var cols = ["#", "الصنف", "الكود", "الباركود", "الإنتاج", "الانتهاء", "القطعة", "كرتونة", "علبة", "قطعة"];
    var whs = S.db.warehouses;
    whs.forEach(function (w) { cols.push(w.short || w.name); });
    cols.push("وارد", "صادر");

    var tQ = 0, tC = 0, tB = 0, tP = 0, tIn = 0, tOut = 0;
    var body = list.map(function (g, i) {
      var it = (g.items && g.items[0]) || null;
      var pr = it ? A.parts(it, g.bal) : { cartons: 0, boxes: 0, pieces: 0 };
      tQ += g.bal; tC += pr.cartons; tB += pr.boxes; tP += pr.pieces; tIn += g.inQ; tOut += g.outQ;
      var cells = ["<td class='c n'>" + (i + 1) + "</td>", "<td class='nm'>" + esc(g.name) + "</td>",
        "<td class='c n'>" + esc(g.code || "\u2014") + "</td>",
        "<td class='c n'>" + esc(it && it.barcode ? it.barcode : "\u2014") + "</td>",
        "<td class='c'>" + (it ? A.fmtDate(it.prod) : "\u2014") + "</td>",
        "<td class='c'>" + (it ? A.fmtDate(it.exp) : "\u2014") + "</td>",
        "<td class='c b'>" + fmt(g.bal) + "</td>",
        "<td class='c'>" + fmt(pr.cartons) + "</td><td class='c'>" + fmt(pr.boxes) + "</td><td class='c'>" + fmt(pr.pieces) + "</td>"];
      whs.forEach(function (w) { cells.push("<td class='c'>" + fmt(g.by[w.id] || 0) + "</td>"); });
      cells.push("<td class='c'>" + fmt(g.inQ) + "</td><td class='c'>" + fmt(g.outQ) + "</td>");
      return "<tr>" + cells.join("") + "</tr>";
    });

    var foot = "<tr><td class='b' colspan='6'>\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</td>" +
      "<td class='c b'>" + fmt(tQ) + "</td><td class='c b'>" + fmt(tC) + "</td><td class='c b'>" + fmt(tB) + "</td><td class='c b'>" + fmt(tP) + "</td>" +
      whs.map(function (w) { return "<td class='c b'>" + fmt(list.reduce(function (s, g) { return s + (g.by[w.id] || 0); }, 0)) + "</td>"; }).join("") +
      "<td class='c b'>" + fmt(tIn) + "</td><td class='c b'>" + fmt(tOut) + "</td></tr>";

    window.PS.print({
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: window.icon ? window.icon("layers") : "",
      title: "\u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0639\u0644\u0649 \u0627\u0644\u0645\u062e\u0627\u0632\u0646",
      codeLabel: "\u0627\u0644\u0646\u0637\u0627\u0642", code: esc(scopeName()),
      blocks: [["\u0627\u0644\u0646\u0637\u0627\u0642", esc(scopeName())],
        ["\u0639\u062f\u062f \u0627\u0644\u0623\u0635\u0646\u0627\u0641", fmt(list.length) + " \u0635\u0646\u0641"],
        ["\u0627\u0644\u062a\u0627\u0631\u064a\u062e", A.nowText()],
        ["\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0642\u0637\u0639", fmt(tQ) + " \u0642\u0637\u0639\u0629"]],
      cols: cols, rows: body, total: fmt(tQ) + " \u0642\u0637\u0639\u0629",
      sign: ["\u0623\u0645\u064a\u0646 \u0627\u0644\u0645\u062e\u0627\u0632\u0646", "\u0627\u0644\u0645\u0631\u0627\u062c\u0639"],
      footLine: esc(S.db.org.name) + " \u00b7 " + esc(scopeName()) + " \u00b7 " + A.nowText(),
      landscape: true, perPage: 18
    });
  };
})();
