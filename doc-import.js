/* استيراد شيت فاتورة داخل «وارد جديد»: يقرأ الأعمدة (كود/باركود/اسم/كمية/انتهاء/فئة)
   ويملأ مسودة الوارد بنفس بيانات الإدخال اليدوي، ويحدّث تواريخ الانتهاء على كروت الأصناف عند الحفظ. */
(function () {
  var A = window.App;
  if (!A) return;
  var pending = null;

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
    return String(s == null ? "" : s)
      .replace(/[\u064B-\u065F\u0640]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/\s+/g, " ").trim().toLowerCase();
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
  function fmtDMY(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
  }

  /* أعمدة الجدول: نفس منطق استيراد الأصناف الموجود */
  function findTable(rows) {
    for (var r = 0; r < Math.min(rows.length, 15); r++) {
      var row = rows[r] || [], c = {};
      row.forEach(function (h, i) {
        var t = norm(h);
        if (!t) return;
        if (/^كود/.test(t)) c.code = i;
        else if (/اسم/.test(t)) c.name = i;
        else if (/باركود/.test(t)) c.bar = i;
        else if (/كميه/.test(t)) c.qty = i;
        else if (/فئه|تصنيف/.test(t)) c.cat = i;
        else if (/انتهاء|صلاحيه/.test(t)) c.exp = i;
        else if (/^كرتونه|^كراتين/.test(t)) c.cart = i;
        else if (/^علبه|^علب/.test(t)) c.box = i;
        else if (/^قطعه|^قطع$/.test(t)) c.pc = i;
      });
      if (c.qty !== undefined && (c.code !== undefined || c.name !== undefined || c.bar !== undefined)) return { hi: r, col: c };
    }
    return null;
  }
  /* رأس الفاتورة: المورد / رقم الفاتورة / التاريخ (الليبل في خانة والقيمة في اللي بعده) */
  function headInfo(rows, hi) {
    var out = {};
    for (var r = 0; r < hi; r++) {
      var row = rows[r] || [];
      for (var i = 0; i < row.length; i++) {
        var t = norm(row[i]);
        var key = t === "المورد" || t === "اسم المورد" ? "المورد"
          : (/^رقم فاتوره/.test(t) || /فاتوره المورد/.test(t) ? "رقم الفاتوره"
          : (t === "التاريخ" || t === "تاريخ الفاتوره" ? "التاريخ" : ""));
        if (!key) continue;
        for (var j = i + 1; j < row.length; j++) {
          if (String(row[j] == null ? "" : row[j]).trim() !== "") { out[key] = row[j]; break; }
        }
      }
    }
    return out;
  }

  function build(rows, whId) {
    var t = findTable(rows);
    if (!t) return { fatal: "الشيت مش فيه صف عناوين فيه «الكمية» مع «كود» أو «باركود» أو «اسم الصنف»." };
    var head = headInfo(rows, t.hi);
    var items = A.whItems(whId) || [];
    var byCode = {}, byBar = {}, byName = {}, barCount = {};
    items.forEach(function (it) {
      if (it.code) byCode[norm(digits(it.code))] = it;
      if (it.barcode) { var b = digits(it.barcode); byBar[b] = it; barCount[b] = (barCount[b] || 0) + 1; }
      if (it.name) byName[norm(it.name)] = it;
    });
    /* باركود مشترك بين أكتر من صنف (زي 100010 في السعادات): مينفعش نطابقه، لازم كود السيستم أو الاسم */
    var sharedBar = {};
    Object.keys(barCount).forEach(function (b) { if (barCount[b] > 1) sharedBar[b] = true; });
    var lines = [], expUpdates = [], unknown = [], errs = [], seen = {};
    for (var k = t.hi + 1; k < rows.length; k++) {
      var row = rows[k] || [], n = k + 1;
      var val = function (x) { return x === undefined ? "" : row[x]; };
      if (!row.some(function (x) { return String(x == null ? "" : x).trim() !== ""; })) continue;
      var code = norm(digits(val(t.col.code))), bar = digits(val(t.col.bar)), nm = norm(val(t.col.name));
      /* صف الإجماليات أو صف فاضي: مش بند */
      if (!code && !bar && !nm) continue;
      var it = (code && byCode[code]) || (nm && byName[nm]) || (bar && !sharedBar[bar] && byBar[bar]) || null;
      var qraw = digits(val(t.col.qty)).replace(/,/g, "");
      var q = qraw === "" ? null : Number(qraw);
      /* لو عمود الكمية فاضي: بنحسبها من كرتونة/علبة/قطعة بتعبئة الصنف نفسه */
      if ((q === null || isNaN(q)) && it && t.col.cart !== undefined) {
        var cc = Number(digits(val(t.col.cart)) || 0) || 0;
        var bb = t.col.box !== undefined ? (Number(digits(val(t.col.box)) || 0) || 0) : 0;
        var pp = t.col.pc !== undefined ? (Number(digits(val(t.col.pc)) || 0) || 0) : 0;
        var per = (it.ppb || 1) * (it.bpc || 1);
        if (cc || bb || pp) q = cc * per + bb * (it.ppb || 1) + pp;
      }
      if (q === null || isNaN(q) || q < 0 || Math.floor(q) !== q) { errs.push("سطر " + n + ": الكمية مش رقم صحيح"); continue; }
      if (q === 0) continue;
      if (!it) {
        var lbl = String(val(t.col.name) || val(t.col.code) || val(t.col.bar) || "—").trim();
        if (bar && sharedBar[bar]) lbl += " — الباركود " + bar + " مشترك بين أصناف، اكتب كود السيستم";
        unknown.push("سطر " + n + ": " + lbl);
        continue;
      }
      if (seen[it.id]) { lines[seen[it.id] - 1].qty += q; }
      else { seen[it.id] = lines.length + 1; lines.push({ item: it.id, qty: q, q: it.name }); }
      var ed = parseDate(val(t.col.exp));
      if (ed.ok && it.exp !== ed.ok) expUpdates.push({ item: it.id, exp: ed.ok });
      else if (ed.bad) errs.push("سطر " + n + ": تاريخ الانتهاء مش مفهوم (" + it.name + ")");
    }
    var d = parseDate(head["التاريخ"]);
    var invNo = head["رقم الفاتوره"] == null ? "" : digits(head["رقم الفاتوره"]);
    return {
      wh: whId,
      supplier: head["المورد"] ? String(head["المورد"]).trim() : "",
      invoiceNo: invNo,
      date: d.ok || "",
      dateText: d.ok ? fmtDMY(d.ok) : "",
      lines: lines,
      expUpdates: expUpdates,
      unknown: unknown,
      errs: errs
    };
  }

  function preview(p) {
    var body = '<div class="xl-prev">' +
      '<div class="xl-n ok"><b class="num">' + A.fmt(p.lines.length) + "</b><span>صنف هيدخل الوارد</span></div>" +
      '<div class="xl-n"><b class="num">' + A.fmt(p.lines.reduce(function (s, l) { return s + l.qty; }, 0)) + "</b><span>قطعة</span></div>" +
      '<div class="xl-n"><b class="num">' + A.fmt(p.expUpdates.length) + "</b><span>كارت هيتحدّث تاريخه</span></div>" +
      "</div>" +
      "<div class='xl-info'>" +
      "<div>المورد: <b>" + A.esc(p.supplier || "—") + "</b></div>" +
      "<div>رقم فاتورة المورد: <b>" + A.esc(p.invoiceNo || "—") + "</b></div>" +
      "<div>التاريخ: <b>" + A.esc(p.dateText || "—") + "</b></div>" +
      "</div>";
    if (p.unknown.length) {
      body += "<div class='err-msg'><b>أصناف مش موجودة في المخزن (" + p.unknown.length + ") — مش هتتضاف، سجّلها يدوي:</b>" +
        p.unknown.slice(0, 8).map(function (m) { return "<div>" + A.esc(m) + "</div>"; }).join("") +
        (p.unknown.length > 8 ? "<div>و " + (p.unknown.length - 8) + " كمان</div>" : "") + "</div>";
    }
    if (p.errs.length) {
      body += "<div class='err-msg'>" + p.errs.slice(0, 6).map(function (m) { return "<div>" + A.esc(m) + "</div>"; }).join("") + "</div>";
    }
    if (!p.lines.length) body += "<div class='err-msg'>مفيش سطر صالح في الشيت.</div>";
    A.openModal({
      title: "معاينة استيراد الشيت",
      body: body,
      footer: '<button class="btn primary" data-act="doc-xl-apply"' + (p.lines.length ? "" : " disabled") + ">تأكيد الاستيراد</button>" +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>'
    });
  }

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute("data-chg") !== "doc-xl-import") return;
    var file = t.files && t.files[0];
    t.value = "";
    if (!file) return;
    var whId = window.__docImportWh ? window.__docImportWh() : null;
    if (!whId) { A.toast("افتح شاشة وارد جديد الأول", "err"); return; }
    var rd = new FileReader();
    rd.onload = function () {
      loadXL().then(function (X) {
        var wb = X.read(rd.result, { type: "array", cellDates: true });
   ويملأ مسودة الوارد بنفس بيانات الإدخال اليدوي، ويحدّث تواريخ الانتهاء على كروت الأصناف عند الحفظ. */
(function () {
  var A = window.App;
  if (!A) return;
  var pending = null;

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
    return String(s == null ? "" : s)
      .replace(/[\u064B-\u065F\u0640]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/\s+/g, " ").trim().toLowerCase();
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
  function fmtDMY(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
  }

  /* أعمدة الجدول: نفس منطق استيراد الأصناف الموجود */
  function findTable(rows) {
    for (var r = 0; r < Math.min(rows.length, 15); r++) {
      var row = rows[r] || [], c = {};
      row.forEach(function (h, i) {
        var t = norm(h);
        if (!t) return;
        if (/^كود/.test(t)) c.code = i;
        else if (/اسم/.test(t)) c.name = i;
        else if (/باركود/.test(t)) c.bar = i;
        else if (/كميه/.test(t)) c.qty = i;
        else if (/فئه|تصنيف/.test(t)) c.cat = i;
        else if (/انتهاء|صلاحيه/.test(t)) c.exp = i;
        else if (/^كرتونه|^كراتين/.test(t)) c.cart = i;
        else if (/^علبه|^علب/.test(t)) c.box = i;
        else if (/^قطعه|^قطع$/.test(t)) c.pc = i;
      });
      if (c.qty !== undefined && (c.code !== undefined || c.name !== undefined || c.bar !== undefined)) return { hi: r, col: c };
    }
    return null;
  }
  /* رأس الفاتورة: المورد / رقم الفاتورة / التاريخ (الليبل في خانة والقيمة في اللي بعده) */
  function headInfo(rows, hi) {
    var out = {};
    for (var r = 0; r < hi; r++) {
      var row = rows[r] || [];
      for (var i = 0; i < row.length; i++) {
        var t = norm(row[i]);
        var key = t === "المورد" || t === "اسم المورد" ? "المورد"
          : (/^رقم فاتوره/.test(t) || /فاتوره المورد/.test(t) ? "رقم الفاتوره"
          : (t === "التاريخ" || t === "تاريخ الفاتوره" ? "التاريخ" : ""));
        if (!key) continue;
        for (var j = i + 1; j < row.length; j++) {
          if (String(row[j] == null ? "" : row[j]).trim() !== "") { out[key] = row[j]; break; }
        }
      }
    }
    return out;
  }

  function build(rows, whId) {
    var t = findTable(rows);
    if (!t) return { fatal: "الشيت مش فيه صف عناوين فيه «الكمية» مع «كود» أو «باركود» أو «اسم الصنف»." };
    var head = headInfo(rows, t.hi);
    var items = A.whItems(whId) || [];
    var byCode = {}, byBar = {}, byName = {}, barCount = {};
    items.forEach(function (it) {
      if (it.code) byCode[norm(digits(it.code))] = it;
      if (it.barcode) { var b = digits(it.barcode); byBar[b] = it; barCount[b] = (barCount[b] || 0) + 1; }
      if (it.name) byName[norm(it.name)] = it;
    });
    /* باركود مشترك بين أكتر من صنف (زي 100010 في السعادات): مينفعش نطابقه، لازم كود السيستم أو الاسم */
    var sharedBar = {};
    Object.keys(barCount).forEach(function (b) { if (barCount[b] > 1) sharedBar[b] = true; });
    var lines = [], expUpdates = [], unknown = [], errs = [], seen = {};
    for (var k = t.hi + 1; k < rows.length; k++) {
      var row = rows[k] || [], n = k + 1;
      var val = function (x) { return x === undefined ? "" : row[x]; };
      if (!row.some(function (x) { return String(x == null ? "" : x).trim() !== ""; })) continue;
      var code = norm(digits(val(t.col.code))), bar = digits(val(t.col.bar)), nm = norm(val(t.col.name));
      /* صف الإجماليات أو صف فاضي: مش بند */
      if (!code && !bar && !nm) continue;
      var it = (code && byCode[code]) || (nm && byName[nm]) || (bar && !sharedBar[bar] && byBar[bar]) || null;
      var qraw = digits(val(t.col.qty)).replace(/,/g, "");
      var q = qraw === "" ? null : Number(qraw);
      /* لو عمود الكمية فاضي: بنحسبها من كرتونة/علبة/قطعة بتعبئة الصنف نفسه */
      if ((q === null || isNaN(q)) && it && t.col.cart !== undefined) {
        var cc = Number(digits(val(t.col.cart)) || 0) || 0;
        var bb = t.col.box !== undefined ? (Number(digits(val(t.col.box)) || 0) || 0) : 0;
        var pp = t.col.pc !== undefined ? (Number(digits(val(t.col.pc)) || 0) || 0) : 0;
        var per = (it.ppb || 1) * (it.bpc || 1);
        if (cc || bb || pp) q = cc * per + bb * (it.ppb || 1) + pp;
      }
      if (q === null || isNaN(q) || q < 0 || Math.floor(q) !== q) { errs.push("سطر " + n + ": الكمية مش رقم صحيح"); continue; }
      if (q === 0) continue;
      if (!it) {
        var lbl = String(val(t.col.name) || val(t.col.code) || val(t.col.bar) || "—").trim();
        if (bar && sharedBar[bar]) lbl += " — الباركود " + bar + " مشترك بين أصناف، اكتب كود السيستم";
        unknown.push("سطر " + n + ": " + lbl);
        continue;
      }
      if (seen[it.id]) { lines[seen[it.id] - 1].qty += q; }
      else { seen[it.id] = lines.length + 1; lines.push({ item: it.id, qty: q, q: it.name }); }
      var ed = parseDate(val(t.col.exp));
      if (ed.ok && it.exp !== ed.ok) expUpdates.push({ item: it.id, exp: ed.ok });
      else if (ed.bad) errs.push("سطر " + n + ": تاريخ الانتهاء مش مفهوم (" + it.name + ")");
    }
    var d = parseDate(head["التاريخ"]);
    var invNo = head["رقم الفاتوره"] == null ? "" : digits(head["رقم الفاتوره"]);
    return {
      wh: whId,
      supplier: head["المورد"] ? String(head["المورد"]).trim() : "",
      invoiceNo: invNo,
      date: d.ok || "",
      dateText: d.ok ? fmtDMY(d.ok) : "",
      lines: lines,
      expUpdates: expUpdates,
      unknown: unknown,
      errs: errs
    };
  }

  function preview(p) {
    var body = '<div class="xl-prev">' +
      '<div class="xl-n ok"><b class="num">' + A.fmt(p.lines.length) + "</b><span>صنف هيدخل الوارد</span></div>" +
      '<div class="xl-n"><b class="num">' + A.fmt(p.lines.reduce(function (s, l) { return s + l.qty; }, 0)) + "</b><span>قطعة</span></div>" +
      '<div class="xl-n"><b class="num">' + A.fmt(p.expUpdates.length) + "</b><span>كارت هيتحدّث تاريخه</span></div>" +
      "</div>" +
      "<div class='xl-info'>" +
      "<div>المورد: <b>" + A.esc(p.supplier || "—") + "</b></div>" +
      "<div>رقم فاتورة المورد: <b>" + A.esc(p.invoiceNo || "—") + "</b></div>" +
      "<div>التاريخ: <b>" + A.esc(p.dateText || "—") + "</b></div>" +
      "</div>";
    if (p.unknown.length) {
      body += "<div class='err-msg'><b>أصناف مش موجودة في المخزن (" + p.unknown.length + ") — مش هتتضاف، سجّلها يدوي:</b>" +
        p.unknown.slice(0, 8).map(function (m) { return "<div>" + A.esc(m) + "</div>"; }).join("") +
        (p.unknown.length > 8 ? "<div>و " + (p.unknown.length - 8) + " كمان</div>" : "") + "</div>";
    }
    if (p.errs.length) {
      body += "<div class='err-msg'>" + p.errs.slice(0, 6).map(function (m) { return "<div>" + A.esc(m) + "</div>"; }).join("") + "</div>";
    }
    if (!p.lines.length) body += "<div class='err-msg'>مفيش سطر صالح في الشيت.</div>";
    A.openModal({
      title: "معاينة استيراد الشيت",
      body: body,
      footer: '<button class="btn primary" data-act="doc-xl-apply"' + (p.lines.length ? "" : " disabled") + ">تأكيد الاستيراد</button>" +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>'
    });
  }

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute("data-chg") !== "doc-xl-import") return;
    var file = t.files && t.files[0];
    t.value = "";
    if (!file) return;
    var whId = window.__docImportWh ? window.__docImportWh() : null;
    if (!whId) { A.toast("افتح شاشة وارد جديد الأول", "err"); return; }
    var rd = new FileReader();
    rd.onload = function () {
      loadXL().then(function (X) {
        var wb = X.read(rd.result, { type: "array", cellDates: true });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var rows = X.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });
        var p = build(rows, whId);
        if (p.fatal) { A.openModal({ title: "استيراد الشيت", body: '<div class="err-msg">' + A.esc(p.fatal) + "</div>", footer: '<button class="btn ghost" data-act="modal-close">تمام</button>' }); return; }
        pending = p;
        preview(p);
      }).catch(function () { A.toast("الملف مش مقروء", "err"); });
    };
    rd.readAsArrayBuffer(file);
  });


  /* تصدير قالب بنفس أعمدة الاستيراد — الهيدر من الشاشة والسطور فاضية */
  A.ACTIONS["doc-xl-template"] = function () {
    if (!window.XW) { A.toast("تعذر تجهيز القالب", "err"); return; }
    var head = window.__docImportHeader ? window.__docImportHeader() : {};
    var COLS = ["م", "الباركود", "اسم الصنف", "الفئة", "الكمية", "سعر الوحدة", "الإجمالي", "تاريخ الانتهاء", "كرتونة", "علبة", "قطعة", "كود السيستم"];
    function row(arr) {
      return { cells: arr.map(function (v) {
        if (typeof v === "number") return { v: v, t: "n" };
        return { v: v == null ? "" : String(v) };
      }) };
    }
    var rows = [
      row(["المورد", "", "", head.supplier || ""]),
      row(["رقم فاتورة المورد", "", "", head.invoiceNo || ""]),
      row(["التاريخ", "", "", head.dateText || ""]),
      row([]),
      row(COLS)
    ];
    for (var i = 1; i <= 25; i++) rows.push(row([i]));
    window.XW.build({ cols: [5, 14, 38, 9, 13, 12, 13, 15, 10, 9, 9, 14], rows: rows, freeze: 5 })
      .then(function (blob) {
        window.XW.save(blob, "قالب-وارد-" + (head.dateText || "").replace(/\//g, "-") + ".xlsx");
        A.toast("اتنزّل قالب الوارد", "ok");
      })
      .catch(function () { A.toast("تعذر تجهيز القالب", "err"); });
  };

  A.ACTIONS["doc-xl-apply"] = function () {
    var p = pending;
    if (!p) return;
    if (!window.__docImportApply || !window.__docImportApply(p)) return;
    pending = null;
    A.closeModal();
  };
})();
