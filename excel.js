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

  /* ---------- empty template ---------- */
  ACT["xl-template"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh"));
    if (!wh) return;
    loadXL().then(function (X) {
      var ws = X.utils.aoa_to_sheet([HEAD]);
      ws["!cols"] = [{ wch: 12 }, { wch: 34 }, { wch: 22 }, { wch: 18 }, { wch: 10 }, { wch: 16 }, { wch: 16 }];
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
        else if (/فئه|فئة|تصنيف/.test(t)) c.cat = i;
        else if (/انتاج/.test(t)) c.prod = i;
        else if (/انتهاء|صلاحيه/.test(t)) c.exp = i;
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
          cat: String(vals(col.cat) || "").trim(), qty: q, prod: pd.ok || "", exp: ed.ok || "", id: "it" + (++maxId) });
        continue;
      }
      if (seen[it.id]) { errs.push("سطر " + n + ": الصنف متكرر (" + it.name + ")"); continue; }
      seen[it.id] = 1;
      var cur = A.itemStock(it), u = { item: it, from: cur, to: q === null ? cur : q };
      if (pd.ok && pd.ok !== it.prod) u.prod = pd.ok;
      if (ed.ok && ed.ok !== it.exp) u.exp = ed.ok;
      if (u.to !== cur || u.prod || u.exp) upd.push(u); else same++;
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
        wh: p.wh.id, ppb: un.ppb, bpc: un.bpc, prod: u.prod || "", exp: u.exp || "", min: 0, kind: "final" };
      if (item.cat && !(S.db.categories || []).some(function (c) { return (typeof c === "string" ? c : c.name) === item.cat; })) {
        S.db.categories = S.db.categories || [];
        S.db.categories.push({ id: "cx" + Date.now() + newCount, name: item.cat, kind: "final" });
      }
      S.db.items.push(item);
      newCount++;
      if (u.qty > 0) lines.push({ item: item.id, qty: u.qty, dir: 1 });
    });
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
  function filtered(whId, all) {
    var q = qs(), kind = q.kind === "raw" ? "raw" : "final";
    if (all) return { list: A.whItems(whId).slice().sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); }), kind: "all", q: "" };
    var list = A.whItems(whId).filter(function (i) { return (i.kind === "raw" ? "raw" : "final") === kind; }).filter(A.itemPass);
    var s = (q.q || "").trim();
    if (s) list = list.filter(function (i) { return (i.name + " " + i.code + " " + i.barcode).indexOf(s) > -1; });
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return { list: list, kind: kind, q: s };
  }
  function filterText(f, wh) {
    if (f.kind === "all") return "كل الأصناف";
    var fl = S.ui.flt, bits = [(f.kind === "raw" ? "مواد خام" : "منتج نهائي")];
    if (fl.cat) bits.push("الفئة: " + fl.cat);
    if (fl.item) { var it = A.itemById(fl.item); bits.push("الصنف: " + (it ? it.name : "")); }
    if (fl.from) bits.push("من " + A.fmtDate(fl.from));
    if (fl.to) bits.push("إلى " + A.fmtDate(fl.to));
    if (f.q) bits.push("بحث: " + f.q);
    return bits.join(" · ");
  }
  var HEAD = ["كود الصنف", "اسم الصنف", "الفئة", "الباركود", "الكمية", "تاريخ الإنتاج", "تاريخ الانتهاء", "الحالة"];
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
      rows.push({ h: 20, cells: [
        { v: i.code || "", s: 3 },
        { v: i.name, s: 3 },
        { v: i.cat || "", s: 3 },
        { v: i.barcode || "", s: 3 },
        { v: A.itemStock(i), t: "n", s: 12 },
        { v: A.fmtDate(i.prod), s: 12 },
        { v: A.fmtDate(i.exp), s: 12 },
        { v: ex.days < 0 ? "منتهي" : "باقي " + ex.days + " يوم", s: ST[ex.cls] || 6 }
      ] });
    });
    rows.push({ h: 22, cells: [{ v: "إجمالي القطع", s: 13 }, { v: f.list.reduce(function (s, i) { return s + A.itemStock(i); }, 0), t: "n", s: 12 }] });
    window.XW.build({ cols: [12, 34, 22, 18, 12, 16, 16, 18], rows: rows, freeze: 3 }).then(function (blob) {
      window.XW.save(blob, "أصناف-" + wh.short + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل شيت الأصناف", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  }
  window.__xlItemsExport = exportItems;
  ACT["xl-items-export"] = function (el) { exportItems(el.getAttribute("data-wh")); };

  ACT["xl-items-pdf"] = function (el) {
    var wh = A.whById(el.getAttribute("data-wh")); if (!wh) return;
    var f = filtered(wh.id);
    if (!f.list.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var cfg = (window.__display ? window.__display().list : {});
    function on(k) { return cfg[k] !== false; }
    var tone = { green: "#0B7A45", lime: "#5E8A10", orange: "#C46A0A", deep: "#C2410C", red: "#C0313A", dead: "#8B1A22" };
    var soft = { green: "#E9F9EF", lime: "#EAF5D3", orange: "#FFF0E4", deep: "#FBD9C8", red: "#FAD3D5", dead: "#FAD3D5" };

    function block(it) {
      var ex = A.expState(it), st = A.stockState(it), qty = A.itemStock(it);
      var fields = [];
      if (on("code")) fields.push("<span>كود الصنف <b>" + esc(it.code || "—") + "</b></span>");
      if (on("barcode")) fields.push("<span>الباركود <b>" + esc(it.barcode || "—") + "</b></span>");
      if (on("prod")) fields.push("<span>الإنتاج <b>" + A.fmtDate(it.prod) + "</b></span>");
      if (on("exp")) fields.push("<span>الانتهاء <b>" + A.fmtDate(it.exp) + "</b></span>");
      var p = A.parts(it, qty);
      var units = "<div class='cu'><span><b>" + fmt(p.cartons) + "</b>كرتونة</span><span><b>" + fmt(p.boxes) + "</b>علبة</span><span><b>" + fmt(p.pieces) + "</b>قطعة</span></div>";
      var st1 = on("status")
        ? "<div class='cs'><span style='color:" + (tone[ex.cls] || "#0B7A45") + ";background:" + (soft[ex.cls] || "#E9F9EF") + "'>" + (ex.days < 0 ? "منتهي" : "باقي " + ex.days + " يوم") + "</span>" +
          (st.cls !== "green" ? "<span style='color:#B94F26;background:#FFF0E4'>" + st.label + "</span>" : "") + "</div>"
        : "";
      return "<div class='it'><div class='cr'><div class='cn'>" + esc(it.name) + "</div>" +
        (on("qty") ? "<div class='cq'><b>" + fmt(qty) + "</b><i>قطعة</i></div>" : "") + "</div>" +
        (fields.length ? "<div class='cf'>" + fields.join("") + "</div>" : "") + units + st1 + "</div>";
    }

    var body = "";
    if (on("cat")) {
      var order = (S.db.categories || []).map(function (c) { return A.catName(c); });
      var groups = [];
      f.list.forEach(function (i) {
        var nm = i.cat || "بدون تصنيف";
        var g = groups.filter(function (x) { return x.name === nm; })[0];
        if (!g) { g = { name: nm, items: [] }; groups.push(g); }
        g.items.push(i);
      });
      groups.sort(function (a, b) { return order.indexOf(a.name) - order.indexOf(b.name); });
      groups.forEach(function (g) {
        body += "<div class='cat'><span>" + esc(g.name) + "</span><i>" + g.items.length + " صنف</i></div>" + g.items.map(block).join("");
      });
    } else {
      body = f.list.map(block).join("");
    }
    var total = f.list.reduce(function (s, i) { return s + A.itemStock(i); }, 0);
    var html = "<!doctype html><html dir='rtl' lang='ar'><head><meta charset='utf-8'><title>أصناف " + esc(wh.name) + "</title><style>" +
      "@page{size:A4;margin:10mm}*{box-sizing:border-box}" +
      "body{font-family:Almarai,Segoe UI,Arial,sans-serif;color:#0B1F3A;margin:0}" +
      "h1{font-size:18px;margin:0 0 3px}p.m{font-size:10.5px;color:#64748B;margin:0 0 8px}" +
      ".cat{display:flex;align-items:center;gap:8px;background:#EFF5FF;color:#0A4FCB;border-radius:8px;padding:5px 9px;margin:8px 0 4px;font-size:11.5px;font-weight:800}" +
      ".cat i{font-style:normal;font-size:10px;color:#5B76A8;font-weight:700}" +
      ".it{border:1px solid #E2EAF6;border-radius:10px;padding:8px 10px;margin-bottom:6px;page-break-inside:avoid;break-inside:avoid}" +
      ".cr{display:flex;align-items:baseline;justify-content:space-between;gap:10px}" +
      ".cn{font-size:12px;font-weight:800;line-height:1.4}" +
      ".cq{white-space:nowrap}.cq b{font-size:16px;font-weight:800;color:#0A6BFF}.cq i{font-style:normal;font-size:9.5px;color:#64748B;margin-inline-start:3px}" +
      ".cf{display:flex;flex-wrap:wrap;gap:3px 14px;margin-top:5px;font-size:10px;color:#64748B}.cf b{color:#0B1F3A;font-weight:700}" +
      ".cu{display:flex;gap:6px;margin-top:6px}.cu span{border:1px solid #DCE9FF;background:#F4F8FF;border-radius:7px;padding:2px 8px;font-size:10px;font-weight:700;color:#12305F}" +
      ".cu b{font-size:12.5px;font-weight:800;margin-inline-end:3px}" +
      ".cs{display:flex;gap:5px;margin-top:6px;flex-wrap:wrap}.cs span{font-size:9.5px;font-weight:800;padding:1.5px 6px;border-radius:5px}" +
      ".tot{border-top:2px solid #0A6BFF;margin-top:8px;padding-top:7px;font-size:11.5px;font-weight:800}" +
      "</style></head><body>" +
      "<h1>" + esc(wh.name) + " · " + (f.kind === "raw" ? "مواد خام" : "منتج نهائي") + "</h1>" +
      "<p class='m'>" + A.fmtDate(A.todayISO()) + " · " + esc(filterText(f, wh)) + " · " + fmt(f.list.length) + " صنف</p>" +
      body +
      "<div class='tot'>إجمالي القطع: " + fmt(total) + "</div>" +
      "</body></html>";
    var fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;inset:0;width:0;height:0;border:0;opacity:0";
    document.body.appendChild(fr);
    fr.onload = function () {
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {}
      setTimeout(function () { fr.remove(); }, 60000);
    };
    var d = fr.contentWindow.document;
    d.open(); d.write(html); d.close();
  };
})();

/* ---------- reports: per-item stock sheet + PDF ---------- */
(function () {
  var A = window.App, S = A.S, ACT = A.ACTIONS, esc = A.esc, fmt = A.fmt;
  function rows() { return (window.__stockRows ? window.__stockRows() : []); }
  function scopeName() {
    if ((S.ui.repWh || "all") === "all") return "الإجمالي · كل المخازن";
    var w = A.whById(S.ui.repWh); return w ? w.name : "الإجمالي";
  }
  function head() { return ["الكود", "الصنف", "الفئة", "الوارد", "الصادر", "الرصيد"].concat(S.db.warehouses.map(function (w) { return w.short || w.name; })).concat(["إجمالي المخازن"]); }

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
      var c = [{ v: g.code || "", s: 3 }, { v: g.name, s: 3 }, { v: g.cat || "", s: 3 },
        { v: g.inQ, t: "n", s: 12 }, { v: g.outQ, t: "n", s: 12 }, { v: g.bal, t: "n", s: 12 }];
      S.db.warehouses.forEach(function (w) { c.push({ v: g.by[w.id] || 0, t: "n", s: 12 }); });
      c.push({ v: g.bal, t: "n", s: 12 });
      body.push({ h: 20, cells: c });
    });
    body.push({ h: 22, cells: [{ v: "الإجمالي", s: 13 }, { v: "", s: 3 }, { v: "", s: 3 },
      { v: list.reduce(function (s, g) { return s + g.inQ; }, 0), t: "n", s: 12 },
      { v: list.reduce(function (s, g) { return s + g.outQ; }, 0), t: "n", s: 12 },
      { v: list.reduce(function (s, g) { return s + g.bal; }, 0), t: "n", s: 12 }].concat(
      S.db.warehouses.map(function (w) { return { v: list.reduce(function (s, g) { return s + (g.by[w.id] || 0); }, 0), t: "n", s: 12 }; })).concat(
      [{ v: list.reduce(function (s, g) { return s + g.bal; }, 0), t: "n", s: 12 }]) });
    var cols = [12, 32, 20, 11, 11, 11].concat(S.db.warehouses.map(function () { return 12; })).concat([14]);
    window.XW.build({ cols: cols, rows: body, freeze: 3 }).then(function (blob) {
      window.XW.save(blob, "الأصناف-على-المخازن-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل الشيت", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  ACT["xl-stock-pdf"] = function () {
    var list = rows();
    if (!list.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var H = head();
    var tBal = list.reduce(function (s, g) { return s + g.bal; }, 0);
    var body = list.map(function (g) {
      var it = (g.items && g.items[0]) || null;
      var p = it ? A.parts(it, g.bal) : null;
      var units = p ? "<div class='cu'><span><b>" + fmt(p.cartons) + "</b>كرتونة</span><span><b>" + fmt(p.boxes) + "</b>علبة</span><span><b>" + fmt(p.pieces) + "</b>قطعة</span></div>" : "";
      var whs = "<div class='whs'>" + S.db.warehouses.map(function (w) {
        return "<span>" + esc(w.short || w.name) + ": <b>" + fmt(g.by[w.id] || 0) + "</b></span>";
      }).join("") + "</div>";
      return "<div class='it'><div class='cr'><div class='cn'>" + esc(g.name) + "</div><div class='cq'><b>" + fmt(g.bal) + "</b><i>قطعة</i></div></div>" +
        "<div class='cf'><span>كود الصنف <b>" + esc(g.code || "—") + "</b></span>" +
        (it && it.barcode ? "<span>الباركود <b>" + esc(it.barcode) + "</b></span>" : "") +
        "<span>الفئة <b>" + esc(g.cat || "—") + "</b></span>" +
        (it ? "<span>الإنتاج <b>" + A.fmtDate(it.prod) + "</b></span><span>الانتهاء <b>" + A.fmtDate(it.exp) + "</b></span>" : "") +
        "</div>" +
        units + whs +
        "<div class='whs'><span>وارد <b>" + fmt(g.inQ) + "</b></span><span>صادر <b>" + fmt(g.outQ) + "</b></span></div></div>";
    }).join("");
    var html = "<!doctype html><html dir='rtl' lang='ar'><head><meta charset='utf-8'><title>الأصناف على المخازن</title>" +
      "<style>@page{size:A4;margin:10mm}*{box-sizing:border-box}" +
      "body{font-family:Almarai,Segoe UI,Arial,sans-serif;color:#0B1F3A;margin:0}" +
      "h1{font-size:18px;margin:0 0 3px}p.m{font-size:10.5px;color:#64748B;margin:0 0 8px}" +
      ".it{border:1px solid #E2EAF6;border-radius:10px;padding:8px 10px;margin-bottom:6px;page-break-inside:avoid;break-inside:avoid}" +
      ".cr{display:flex;align-items:baseline;justify-content:space-between;gap:10px}" +
      ".cn{font-size:12px;font-weight:800;line-height:1.4}" +
      ".cq{white-space:nowrap}.cq b{font-size:16px;font-weight:800;color:#0A6BFF}.cq i{font-style:normal;font-size:9.5px;color:#64748B;margin-inline-start:3px}" +
      ".cf{display:flex;flex-wrap:wrap;gap:3px 14px;margin-top:5px;font-size:10px;color:#64748B}.cf b{color:#0B1F3A;font-weight:700}" +
      ".cu{display:flex;gap:6px;margin-top:6px}.cu span{border:1px solid #DCE9FF;background:#F4F8FF;border-radius:7px;padding:2px 8px;font-size:10px;font-weight:700;color:#12305F}" +
      ".cu b{font-size:12.5px;font-weight:800;margin-inline-end:3px}" +
      ".whs{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:9.5px;color:#64748B}" +
      ".whs span{display:inline-flex;align-items:center;gap:4px;border:1px solid #E2EAF6;background:#F8FAFF;border-radius:7px;padding:1.5px 7px}" +
      ".whs b{color:#12305F;font-weight:800;margin-inline-start:3px}" +
      ".tot{border-top:2px solid #0A6BFF;margin-top:8px;padding-top:7px;font-size:11.5px;font-weight:800}" +
      "</style></head><body>" +
      "<h1>الأصناف على المخازن · " + esc(scopeName()) + "</h1>" +
      "<p class='m'>" + A.fmtDate(A.todayISO()) + " · " + list.length + " صنف</p>" +
      body +
      "<div class='tot'>إجمالي القطع: " + fmt(tBal) + "</div></body></html>";
    var fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;inset:0;width:0;height:0;border:0;opacity:0";
    document.body.appendChild(fr);
    fr.onload = function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { fr.remove(); }, 60000); };
    var d = fr.contentWindow.document; d.open(); d.write(html); d.close();
  };
})();
