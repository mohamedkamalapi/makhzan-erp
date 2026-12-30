/* views part 3: accounting, movements, settings, print */
(function () {
  var A = window.App, S = A.S, V = A.VIEWS, ACT = A.ACTIONS;
  var esc = A.esc, fmt = A.fmt, icon = A.icon;
  var denied = window.__deniedCard;
  var kpi = window.__kpi || function () { return ""; };
  function bchip(it) {
    if (!it) return "";
    var bs = A.batchInfo(it.id, it.wh) || [];
    if (bs.length > 1) return ' <span class="chip line num">' + fmt(bs.length) + " \u0628\u0627\u062a\u0634\u0627\u062a</span>";
    return it.batch ? ' <span class="chip line num">\u0628\u0627\u062a\u0634 ' + esc(it.batch) + "</span>" : "";
  }

  /* ---------------- accounting (observer, read only) ---------------- */
  function acctTotals() {
    var t = { in: { c: 0, q: 0 }, out: { c: 0, q: 0 }, ret: { c: 0, q: 0 }, dmg: { c: 0, q: 0 }, adj: { c: 0, q: 0 } };
    S.db.docs.filter(A.docPass).forEach(function (d) {
      var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      var k = d.type === "purchase" ? "in" : d.type === "sale" ? "out" : (d.type === "ret_supplier" || d.type === "ret_customer") ? "ret" : d.type === "adjust" ? "adj" : "dmg";
      t[k].c += 1; t[k].q += q;
    });
    return t;
  }
  function whAcctCard(w) {
    var items = A.whItems(w.id).filter(A.itemPass);
    var pieces = items.reduce(function (s, i) { return s + A.itemStock(i); }, 0);
    var docs = S.db.docs.filter(function (d) { return d.wh === w.id && A.docPass(d); });
    var q = function (types) {
      return docs.filter(function (d) { return types.indexOf(d.type) > -1; }).reduce(function (s, d) {
        return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      }, 0);
    };
    var low = items.filter(function (i) { return A.stockState(i).cls !== "green"; }).length;
    var exp = items.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; }).length;
    return '<a class="wh-card" href="#/wh/' + w.id + '?tab=items" data-nav>' +
      '<div class="wh-card-top"><span class="wh-dot" style="background:' + w.color + '"></span><b>' + esc(w.name) + "</b><span class=\"spacer\"></span>" + icon("chevron") + "</div>" +
      '<div class="wh-card-num"><b class="num">' + fmt(pieces) + "</b><span>قطعة في المخزن</span></div>" +
      '<div class="wh-card-fields">' +
        '<div><span>أصناف</span><b class="num">' + items.length + "</b></div>" +
        '<div><span>وارد</span><b class="num">' + fmt(q(["purchase"])) + "</b></div>" +
        '<div><span>صادر</span><b class="num">' + fmt(q(["sale"])) + "</b></div>" +
        '<div><span>مرتجع</span><b class="num">' + fmt(q(["ret_supplier", "ret_customer"])) + "</b></div>" +
        '<div><span>هوالك</span><b class="num">' + fmt(q(["damage"])) + "</b></div>" +
        '<div><span>تنبيهات</span><b class="num">' + (low + exp) + "</b></div>" +
      "</div></a>";
  }
  window.__whCards = function () {
    return '<div class="wh-cards">' + A.visibleWarehouses().map(whAcctCard).join("") + "</div>";
  };
  window.__acctDash = function () {
    var t = acctTotals();
    var all = S.db.items.filter(A.itemPass);
    var low = all.filter(function (i) { return A.stockState(i).cls !== "green"; });
    /* قرب الانتهاء: بس اللي له رصيد فعلي، زي قسم أقرب انتهاء في المخزن */
    var exp = all.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; });
    var html = '<div class="kpis">' +
      kpi("مستندات الصادر", fmt(t.out.c) + " إذن", fmt(t.out.q) + " قطعة خرجت") +
      kpi("مستندات الوارد", fmt(t.in.c) + " فاتورة", fmt(t.in.q) + " قطعة دخلت") +
      kpi("مرتجعات", fmt(t.ret.c) + " مرتجع", fmt(t.ret.q) + " قطعة") +
      kpi("هوالك", fmt(t.dmg.c) + " تسجيل", fmt(t.dmg.q) + " قطعة", t.dmg.q ? "var(--red)" : "") +
      "</div>";
    html += '<div class="kpis" style="margin-top:12px">' +
      kpi("نواقص", fmt(low.length) + " صنف", "قرب النفاد أو نفدت", low.length ? "var(--orange)" : "") +
      kpi("قرب الانتهاء", fmt(exp.length) + " صنف", "محتاجة متابعة", exp.length ? "var(--red)" : "") +
      kpi("تسويات الجرد", fmt(t.adj.c) + " تسوية", fmt(t.adj.q) + " قطعة اتعّدلت") +
      "</div>";
    html += '<div class="section-title" style="margin:18px 0 10px"><h2>المخازن</h2></div>';
    html += window.__whCards();
    return html;
  };

  V.accounting = function (r) {
    var tab = r.tab || "";
    if (!A.can("accounting")) return { html: A.shell("غير متاح", "", denied("الحسابات مش ضمن صلاحياتك")) };
    var html = '<div class="page-head"><div class="ttl"><h1>الحسابات</h1></div></div>' + A.filterBar();
    if (tab === "returns" || tab === "damages") {
      html += '<a class="back-link" href="#/accounting" data-nav>' + icon("arrowRight") + "الحسابات</a>";
    } else {
      html += window.__acctDash();
    }

    function itemLine(l) {
      var it = A.itemById(l.item);
      if (!it) return "";
      return '<div class="sub" style="margin-top:3px">' + esc(it.name) + ' <span class="num muted small">' + esc(it.barcode) + "</span></div>";
    }

    if (tab === "returns") {
      var rets = S.db.docs.filter(function (d) { return (d.type === "ret_supplier" || d.type === "ret_customer") && A.docPass(d); })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var totIn = rets.filter(function (d) { return d.type === "ret_customer"; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      var totOut = rets.filter(function (d) { return d.type === "ret_supplier"; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      html += '<div class="kpis"><div class="kpi"><div class="lbl">مرتجع من عملاء</div><div class="val num" style="color:var(--teal)">' + fmt(totIn) + '</div><div class="sub">قطعة دخلت</div></div>' +
        '<div class="kpi"><div class="lbl">مرتجع لموردين</div><div class="val num" style="color:var(--violet)">' + fmt(totOut) + '</div><div class="sub">قطعة خرجت</div></div>' +
        '<div class="kpi"><div class="lbl">عدد المرتجعات</div><div class="val num">' + rets.length + '</div><div class="sub">حركة</div></div>' +
        '<div class="kpi"><div class="lbl">الصافي</div><div class="val num">' + fmt(totIn - totOut) + '</div><div class="sub">قطعة</div></div></div>';
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>سجل المرتجعات</h2></div>' +
        '<div class="rows">' + (rets.map(function (d) {
          var m = A.docMeta(d.type);
          var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
            '<div class="grow"><div class="title">' + esc(A.docHead(d)) + "</div>" +
            '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
            d.lines.map(itemLine).join("") + "</div>" +
            '<div class="end"><b class="num">' + fmt(q) + '</b><span>قطعة</span></div></div>';
        }).join("") || '<div class="empty">مفيش مرتجعات</div>') + "</div></div>";
    }

    if (tab === "damages") {
      var dmg = S.db.docs.filter(function (d) { return d.type === "damage" && A.docPass(d); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var tot = dmg.reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      html += '<div class="kpis"><div class="kpi"><div class="lbl">إجمالي الهوالك</div><div class="val num" style="color:var(--red)">' + fmt(tot) + '</div><div class="sub">قطعة</div></div>' +
        '<div class="kpi"><div class="lbl">عدد العمليات</div><div class="val num">' + dmg.length + '</div><div class="sub">حركة</div></div>' +
        '<div class="kpi"><div class="lbl">آخر 30 يوم</div><div class="val num">' + fmt(dmg.filter(function (d) { return A.daysLeft(d.date) > -30; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0)) + '</div><div class="sub">قطعة</div></div>' +
        '<div class="kpi"><div class="lbl">متوسط العملية</div><div class="val num">' + fmt(dmg.length ? Math.round(tot / dmg.length) : 0) + '</div><div class="sub">قطعة</div></div></div>';
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>سجل الهوالك</h2></div>' +
        '<div class="rows">' + (dmg.map(function (d) {
          var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico red">' + icon("damage") + "</span>" +
            '<div class="grow"><div class="title">' + esc(d.note || "هوالك") + "</div>" +
            '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
            d.lines.map(itemLine).join("") + "</div>" +
            '<div class="end"><b class="num">' + fmt(q) + '</b><span>قطعة</span></div></div>';
        }).join("") || '<div class="empty">مفيش هوالك</div>') + "</div></div>";
    }

    return { html: A.shell("الحسابات", "", html) };
  };

  /* ---------------- inventory count (الجرد) ---------------- */
  /* the count screen remembers its filters and view, and never jumps to the top */
  var cCat = "", cStock = "all";
  var cQ = "", cQTimer = null, cQFocus = false;
  var cView = (function () { try { return localStorage.getItem("makhzan_count_view") || "rows"; } catch (e) { return "rows"; } })();
  var cScrollY = 0, cRestore = false;
  function cReRender() { cScrollY = window.scrollY; cRestore = true; A.render(); }
  function countById(id) { return (S.db.counts || []).filter(function (c) { return c.id === id; })[0]; }
  /* نسخة أمان محلية من اللي بيكتبه: لو الصفحة اتقفلت أو اتحدّثت، اللي كتبه يرجع بدل ما يضيع */
  function rescueKey(id) { return "makhzan_count_rescue_" + id; }
  function saveRescue(c) {
    try {
      var v = {}, m = {};
      (c.lines || []).forEach(function (l) {
        if (l.act !== null && l.act !== undefined) v[l.item] = l.act;
        if (l.mk) m[l.item] = 1;
      });
      localStorage.setItem(rescueKey(c.id), JSON.stringify({ ts: Date.now(), v: v, m: m }));
    } catch (e) {}
  }
  function clearRescue(id) { try { localStorage.removeItem(rescueKey(id)); } catch (e) {} }
  function restoreRescue(c) {
    var raw = null;
    try { raw = localStorage.getItem(rescueKey(c.id)); } catch (e) {}
    if (!raw) return 0;
    var o = null;
    try { o = JSON.parse(raw); } catch (e) { return 0; }
    if (!o || !o.v) return 0;
    var back = 0;
    (c.lines || []).forEach(function (l) {
      if ((l.act === null || l.act === undefined) && o.v[l.item] !== undefined && o.v[l.item] !== null) {
        l.act = o.v[l.item];
        back++;
      } else if (o.m && o.m[l.item] && !l.mk && (l.act === null || l.act === undefined)) {
        l.mk = true;
      }
    });
    if (back) { try { A.save(); } catch (e) {} }
    return back;
  }

  function countDiff(l) { return l.act === null || l.act === undefined ? null : (l.act - l.sys); }
  function countStats(c) {
    var done = 0, plus = 0, minus = 0, marked = 0;
    (c.lines || []).forEach(function (l) {
      var d = countDiff(l);
      /* «اتجرد» يعني هو علّم الصنف بإيده — مش إنه كتب رقم */
      if (l.mk) marked++;
      if (d === null) return;
      done++;
      if (d > 0) plus += d; else if (d < 0) minus += -d;
    });
    return { done: marked, counted: done, marked: marked, plus: plus, minus: minus, total: (c.lines || []).length, net: plus - minus, act: actTotalOf(c) };
  }
  A.countStats = countStats;
  function diffText(d) { return d === null ? "—" : d > 0 ? "+" + fmt(d) : d < 0 ? "−" + fmt(-d) : "0"; }
  /* a count line reads in cartons, boxes and pieces, like the items screen */
  function countEq(it, qty) {
    var p = A.parts(it, Number(qty) || 0);
    return fmt(p.cartons) + " كرتونة · " + fmt(p.boxes) + " علبة · " + fmt(p.pieces) + " قطعة";
  }
  /* the same number in cartons, boxes and pieces, with the labels he uses */
  function eqChips(it, qty, tone) {
    var p = A.parts(it || {}, Number(qty) || 0);
    return '<div class="cr-units' + (tone ? " tone-" + tone : "") + '">' +
      '<span class="u"><b class="num">' + fmt(p.cartons) + "</b>كرتونة</span>" +
      '<span class="u"><b class="num">' + fmt(p.boxes) + "</b>علبة</span>" +
      '<span class="u"><b class="num">' + fmt(p.pieces) + "</b>قطعة</span></div>";
  }
  /* a total across lines only has one breakdown when every line packs the same way */
  function sumUnits(c, dir, netTotal) {
    var pairs = {}, tot = 0;
    (c.lines || []).forEach(function (l) {
      var d = countDiff(l);
      if (d === null || !d) return;
      if (dir === "plus" && d < 0) return;
      if (dir === "minus" && d > 0) return;
      var it = A.itemById(l.item) || {};
      pairs[(it.ppb || 1) + "x" + (it.bpc || 1)] = 1;
      if (dir !== "net") tot += Math.abs(d);
    });
    if (dir === "net") tot = Math.abs(Number(netTotal) || 0);
    if (!tot) return "";
    var keys = Object.keys(pairs);
    if (keys.length !== 1) return '<div class="kpi-eq muted">أصناف بأحجام كرتونة مختلفة</div>';
    var ppb = Number(keys[0].split("x")[0]) || 1, bpc = Number(keys[0].split("x")[1]) || 1;
    return eqChips({ ppb: ppb, bpc: bpc }, tot, dir === "plus" ? "green" : dir === "minus" ? "red" : "blue");
  }
  /* إجمالي القطع اللي اتعدّت فعلاً (الفعلي) وشدّتها */
  function actTotalOf(c) {
    var t = 0;
    (c.lines || []).forEach(function (l) { if (l.act !== null && l.act !== undefined) t += Number(l.act) || 0; });
    return t;
  }
  function sumUnitsAct(c) {
    var pairs = {}, tot = 0;
    (c.lines || []).forEach(function (l) {
      if (l.act === null || l.act === undefined) return;
      var it = A.itemById(l.item) || {};
      pairs[(it.ppb || 1) + "x" + (it.bpc || 1)] = 1;
      tot += Number(l.act) || 0;
    });
    if (!tot) return "";
    var keys = Object.keys(pairs);
    if (keys.length !== 1) return '<div class="kpi-eq muted">أصناف بأحجام كرتونة مختلفة</div>';
    var ppb = Number(keys[0].split("x")[0]) || 1, bpc = Number(keys[0].split("x")[1]) || 1;
    return eqChips({ ppb: ppb, bpc: bpc }, tot, "teal");
  }

  /* ---------- الجرد: بيتعرض أول 40 صنف بس، والباقي بينزل مع النزول ---------- */
  var COUNT_PAGE = 40;
  var curCount = null;

  function countRowHtml(l, c, canEdit, cardMode) {
    var it = A.itemById(l.item) || { name: "—", barcode: "", code: "" };
    var d = countDiff(l);
    var mk = !!l.mk;
    /* الكود والباركود جوه الكارت نفسه (كانوا بره الكارت في عرض الكروت) */
    var cMeta = (it.code || it.barcode)
      ? '<div class="cr-meta num">' + (it.code ? "كود " + esc(it.code) : "") + (it.barcode ? (it.code ? " · " : "") + esc(it.barcode) : "") + "</div>"
      : "";
    return '<div class="ccell"><div class="count-row' + (mk ? " ckd" : "") + '" data-item="' + l.item + '">' +
      '<button type="button" class="ck' + (mk ? " on" : "") + '" data-act="count-mark" data-id="' + c.id + '" data-item="' + l.item + '" title="تم جرده" aria-pressed="' + (mk ? "true" : "false") + '">' + icon("check") + "</button>" +
      '<div class="cr-main"><div class="cr-name">' + esc(it.name) + '</div>' +
      (cardMode ? cMeta : "") +
      '<div class="cr-dates">' +
        '<span class="d' + (it.prod ? "" : " none") + '"><i>إنتاج</i><b class="num">' + (it.prod ? A.fmtDateShort(it.prod) : "غير مسجل") + "</b></span>" +
        '<span class="d' + (it.exp ? "" : " none") + '"><i>انتهاء</i><b class="num">' + (it.exp ? A.fmtDateShort(it.exp) : "غير مسجل") + "</b></span>" +
      "</div>" +
      (cardMode ? "" : cMeta) +
      eqChips(it, l.sys) + "</div>" +
      '<div class="cr-sys"><span>النظام</span><b class="num">' + fmt(l.sys) + "</b></div>" +
      (canEdit
        ? '<div class="cr-in-wrap"><input class="input num count-in" data-item="' + l.item + '" inputmode="numeric" autocomplete="off" value="' + (d === null ? "" : l.act) + '" placeholder="—">' +
          '<div class="cr-eq num" data-eq="' + l.item + '">' + (l.act === null || l.act === undefined ? "—" : countEq(it, l.act)) + "</div></div>"
        : '<div class="cr-in-wrap"><div class="cr-act num">' + (l.act === null || l.act === undefined ? "—" : fmt(l.act)) + "</div>" +
          '<div class="cr-eq num">' + (l.act === null || l.act === undefined ? "—" : countEq(it, l.act)) + "</div></div>") +
      '<div class="count-diff ' + diffCls(d) + '">' + diffText(d) + "</div></div></div>";
  }

  function countMoreHtml(shown, total) {
    return '<div class="more-wrap"><button type="button" class="btn more-row" data-act="count-more">عرض المزيد · ظاهر <b class="num">' +
      fmt(shown) + '</b> من <b class="num">' + fmt(total) + "</b></button></div>";
  }

  /* كل صندوق بيتكتب فيه الرقم بيفضل مربوط بالجرد، حتى اللي بينزل بعدين */
  function onCountInput(c, el) {
    var id = el.getAttribute("data-item");
    var line = c.lines.filter(function (x) { return x.item === id; })[0];
    if (!line) return;
    var raw = el.value.replace(/[^\d]/g, "");
    line.act = raw === "" ? null : parseInt(raw, 10);
    var row = el.parentNode.parentNode;
    var eqEl = el.parentNode.querySelector(".cr-eq");
    if (eqEl) eqEl.textContent = raw === "" ? "—" : countEq(A.itemById(line.item) || {}, parseInt(raw, 10) || 0);
    var dEl = row.querySelector(".count-diff");
    var d = countDiff(line);
    dEl.className = "count-diff " + diffCls(d);
    dEl.textContent = diffText(d);
    var s2 = countStats(c);
    var set = function (id2, v) { var e2 = document.getElementById(id2); if (e2) e2.textContent = v; };
    A.markDirty(true);
    saveRescue(c);
    set("k-done", fmt(s2.done));
    set("k-act", fmt(s2.act));
    var setEq = function (eid, html) { var e2 = document.getElementById(eid); if (e2) e2.innerHTML = html; };
    setEq("k-plus-eq", sumUnits(c, "plus"));
    setEq("k-minus-eq", sumUnits(c, "minus"));
    setEq("k-net-eq", sumUnits(c, "net", s2.net));
    setEq("k-act-eq", sumUnitsAct(c));
    var pb = document.getElementById("k-prog");
    if (pb) pb.style.width = (s2.total ? Math.round(s2.done * 100 / s2.total) : 0) + "%";
    set("k-plus", fmt(s2.plus));
    set("k-minus", fmt(s2.minus));
    set("k-net", (s2.net > 0 ? "+" : s2.net < 0 ? "−" : "") + fmt(Math.abs(s2.net)));
    A.save();
  }
  function bindCountInputs(c, canEdit, root) {
    if (!canEdit || !root || !root.querySelectorAll) return;
    var ins = root.querySelectorAll(".count-in");
    for (var i = 0; i < ins.length; i++) {
      if (ins[i].__bound) continue;
      ins[i].__bound = 1;
      (function (el) { el.addEventListener("input", function () { onCountInput(c, el); }); })(ins[i]);
    }
  }

  ACT["count-more"] = function () {
    if (!curCount) return;
    var host = document.querySelector('[data-more-host="count"]');
    if (!host) return;
    var from = curCount.shown, to = Math.min(from + COUNT_PAGE, curCount.lines.length);
    if (to <= from) return;
    host.insertAdjacentHTML("beforeend", curCount.lines.slice(from, to).map(function (l) {
      return countRowHtml(l, curCount.c, curCount.canEdit, curCount.cardMode);
    }).join(""));
    curCount.shown = to;
    bindCountInputs(curCount.c, curCount.canEdit, host);
    var btn = document.querySelector('[data-act="count-more"]');
    if (to >= curCount.lines.length) { if (btn && btn.parentNode) btn.parentNode.remove(); }
    else if (btn) btn.innerHTML = "عرض المزيد · ظاهر <b class=\"num\">" + fmt(to) + "</b> من <b class=\"num\">" + fmt(curCount.lines.length) + "</b>";
  };

  function diffCls(d) { return d === null ? "none" : d > 0 ? "plus" : d < 0 ? "minus" : "zero"; }

  V.count = function (r) {
    var c = countById(r.id);
    if (!c) return { html: A.shell("غير موجود", "", denied("الجرد مش موجود")) };
    if (!A.visibleWarehouses().some(function (x) { return x.id === c.wh; })) {
      return { html: A.shell("غير متاح", "", denied("الجرد ده مش من صلاحياتك")) };
    }
    var w = A.whById(c.wh);
    var draft = c.status === "draft";
    if (draft) {
      var back = restoreRescue(c);
      if (back) setTimeout(function () { A.toast("اترجعت " + back + " صنف كنت كتبتهم قبل تحديث الصفحة", "ok"); }, 400);
    }
    var canEdit = A.canEditWh(c.wh) && draft;
    /* the box keeps exactly what he typed (spaces too); trimming and word-splitting happen only for matching */
    var qRaw = String(cQ || "");
    var q = qRaw.trim();
    var qTok = q ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    var st = countStats(c);
    var lines = (c.lines || []).filter(function (l) {
      var it = A.itemById(l.item) || {};
      if (cCat && !A.catPass(it, cCat)) return false;
      var sysQty = Number(l.sys || 0);
      var typed = l.act !== null && l.act !== undefined;
      /* في الجرد: أي صنف مكتوب فيه رقم بيفضل ظاهر مهما كان فلتر الرصيد */
      if (cStock === "has" && !(sysQty > 0) && !typed) return false;
      if (cStock === "zero" && sysQty > 0 && !typed) return false;
      if (!qTok.length) return true;
      var hay = ((it.name || "") + " " + (it.code || "") + " " + (it.barcode || "") + " " + (it.cat || "")).toLowerCase();
      return qTok.every(function (t) { return hay.indexOf(t) > -1; });
    });

    /* كام صنف الفلتر خبّاهم؟ لازم يبان، مش يختفي في صمت */
    var hiddenN = (c.lines || []).length - lines.length;

    /* everything above the items stays pinned; only the count table scrolls */
    var html = '<div class="c-top">' +
      '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/wh/' + w.id + '?tab=count" data-nav>' + icon("arrowRight") + esc(w.name) + "</a>" +
      "<h1>جرد رقم " + c.no + "</h1>" +
      '<p><span class="num">' + A.fmtDate(c.date) + "</span> · " + esc(c.by) +
      ' · <span class="chip ' + (draft ? "line" : "green") + '">' + (draft ? "مسودة" : "اتسوى") + "</span></p></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn" data-act="count-print" data-id="' + c.id + '">' + icon("receipt") + "طباعة الجرد</button>" +
        (canEdit ? '<button class="btn" data-act="count-save" data-id="' + c.id + '">' + icon("check") + "حفظ الجرد</button>" +
        '<button class="btn primary" data-act="count-settle" data-id="' + c.id + '">' + icon("download") + "تسوية</button>" +
        "" : "") +
        "</div></div>";

    html += '<div class="kpis compact4">' +
      '<div class="kpi"><div class="lbl">زيادة</div><div class="val num" id="k-plus" style="color:var(--green)">' + fmt(st.plus) + '</div><div class="sub">قطعة</div><span id="k-plus-eq">' + sumUnits(c, "plus") + "</span></div>" +
      '<div class="kpi"><div class="lbl">عجز</div><div class="val num" id="k-minus" style="color:var(--red)">' + fmt(st.minus) + '</div><div class="sub">قطعة</div><span id="k-minus-eq">' + sumUnits(c, "minus") + "</span></div>" +
      '<div class="kpi"><div class="lbl">صافي الفرق</div><div class="val num" id="k-net" style="color:var(--brand)">' + ((st.net > 0 ? "+" : st.net < 0 ? "−" : "") + fmt(Math.abs(st.net))) + '</div><div class="sub">قطعة</div><span id="k-net-eq">' + sumUnits(c, "net", st.net) + "</span></div>" +
      '<div class="kpi"><div class="lbl">إجمالي القطع (الفعلي)</div><div class="val num" id="k-act" style="color:var(--teal)">' + fmt(st.act) + '</div><div class="sub">قطعة</div><span id="k-act-eq">' + sumUnitsAct(c) + "</span></div>" +
      "</div>" +
      '<div class="c-prog-line"><span>اتجرد <b class="num" id="k-done">' + fmt(st.done) + '</b> من <b class="num">' + fmt(st.total) + '</b> صنف</span>' +
        '<span class="ck-prog"><i id="k-prog" style="width:' + (st.total ? Math.round(st.done * 100 / st.total) : 0) + '%"></i></span></div>';

    html += '<div class="t-sticky"><div class="card"><div class="card-body">' +
      '<div class="c-filters">' +
        '<div class="search">' + icon("search") +
          '<input class="input" data-role="c-q" placeholder="ابحث بالاسم أو الكود أو الباركود" value="' + esc(qRaw) + '" autocomplete="off"></div>' +
        '<div class="field"><label>الفئة</label><select class="input" data-role="c-cat">' +
          '<option value="">كل الفئات</option>' +
          A.CAT_FILTERS.map(function (cc) { return '<option value="' + esc(cc) + '"' + (cCat === cc ? " selected" : "") + ">" + esc(cc) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>الرصيد</label><select class="input" data-role="c-stock">' +
          '<option value="all"' + (cStock === "all" ? " selected" : "") + ">الكل</option>" +
          '<option value="has"' + (cStock === "has" ? " selected" : "") + ">رصيد</option>" +
          '<option value="zero"' + (cStock === "zero" ? " selected" : "") + ">بدون رصيد</option>" +
        "</select></div>" +
        '<button class="btn sm ghost" type="button" data-act="count-view" title="تبديل العرض">' + icon("layers") + (cView === "cards" ? "عرض صفوف" : "عرض كروت") + "</button>" +
      "</div>" +
      '<div class="small muted t-count">' + fmt(lines.length) + " صنف" + (cCat ? " في فئة «" + esc(cCat) + "»" : "") + " · من " + fmt(st.total) +
        (hiddenN ? ' · <button type="button" class="hid-chip" data-act="count-clear-flt" data-id="' + c.id + '">مخفي بالفلتر: ' + fmt(hiddenN) + " — اضغط للعرض الكامل</button>" : "") + "</div>" +
    "</div></div></div></div>";

    var COUNT_PAGE = 40;
    var pageLines = lines.slice(0, COUNT_PAGE);
    curCount = { c: c, canEdit: canEdit, lines: lines, shown: pageLines.length, cardMode: cView === "cards" };
    html += '<div class="card"><div class="count-rows ' + (cView === "cards" ? "cards" : "rows") + '" data-more-host="count">' +
      (lines.length ? pageLines.map(function (l) { return countRowHtml(l, c, canEdit, cView === "cards"); }).join("") : '<div class="empty">مفيش أصناف بالبحث ده</div>') + "</div>" +
      (lines.length > pageLines.length ? countMoreHtml(pageLines.length, lines.length) : "") + "</div>";

    var after = function () {
      var qi = document.querySelector('[data-role="c-q"]');
      if (qi) {
        qi.addEventListener("input", function () {
          cQ = qi.value;
          cQFocus = true;
          clearTimeout(cQTimer);
          cQTimer = setTimeout(function () { cReRender(); }, 220);
        });
        if (cQFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} }
      }
      var sCat = document.querySelector('[data-role="c-cat"]');
      if (sCat) sCat.addEventListener("change", function () { cCat = sCat.value; cReRender(); });
      var sStk = document.querySelector('[data-role="c-stock"]');
      if (sStk) sStk.addEventListener("change", function () { cStock = sStk.value; cReRender(); });
      if (cRestore) {
        cRestore = false;
        var cy = cScrollY;
        requestAnimationFrame(function () { window.scrollTo(0, cy); });
      }
      bindCountInputs(c, canEdit, document);
    };
    return { html: A.shell("الجرد", esc(w.name), html), after: after };
  };

  /* علامة «تم جرده» على الصنف: بتتحفظ مع المسودة وتظهر على الموبايل والديسكتوب */
  ACT["count-clear-flt"] = function () {
    cCat = "";
    cStock = "all";
    cQ = "";
    cReRender();
  };

  ACT["count-mark"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c || c.status !== "draft") return;
    var itemId = el.getAttribute("data-item");
    var line = (c.lines || []).filter(function (x) { return x.item === itemId; })[0];
    if (!line) return;
    line.mk = !line.mk;
    A.markDirty(true);
    saveRescue(c);
    A.save();
    cReRender();
  };

  ACT["count-item-quick"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    if (!window.__itemQuick) { A.toast("مش متاح دلوقتي", "err"); return; }
    window.__itemQuick(c.wh, function (itemId) {
      c.lines.push({ item: itemId, sys: 0, act: null });
      A.save();
      cReRender();
    });
  };
  ACT["count-view"] = function () {
    cView = (cView === "cards") ? "rows" : "cards";
    try { localStorage.setItem("makhzan_count_view", cView); } catch (e) {}
    cReRender();
  };
  ACT["count-new"] = function (el) {
    var wh = el.getAttribute("data-wh");
    if (!A.canEditWh(wh)) { A.toast("الجرد للمالك أو أمين المخزن المسموح له", "err"); return; }
    if (!S.db.counts) S.db.counts = [];
    var items = A.whItems(wh);
    if (!items.length) { A.toast("المخزن مفيهوش أصناف", "err"); return; }
    var no = 0;
    S.db.counts.forEach(function (x) { if (x.wh === wh && x.no > no) no = x.no; });
    var c = {
      id: A.uid("c"), no: no + 1, wh: wh, date: A.todayISO(), by: S.user.name, status: "draft",
      lines: items.map(function (i) { return { item: i.id, sys: A.itemStock(i), act: null }; })
    };
    S.db.counts.push(c);
    A.save();
    A.go("#/count/" + c.id);
  };
  ACT["count-save"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    A.save();
    A.markDirty(false);
    clearRescue(c.id);
    A.toast("اتحفظ الجرد كمسودة", "ok");
    A.go("#/wh/" + c.wh + "?tab=count");
  };
  ACT["count-settle"] = async function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c || c.status !== "draft") return;
    if (!A.canEditWh(c.wh)) { A.toast("التسوية للمالك أو أمين المخزن المسموح له", "err"); return; }
    var lines = [];
    c.lines.forEach(function (l) {
      var d = countDiff(l);
      if (!d) return;
      lines.push({ item: l.item, qty: Math.abs(d), dir: d > 0 ? 1 : -1 });
    });
    if (!lines.length) { A.toast("مفيش فروق عشان تتسجل", "err"); return; }
    var doc = {
      id: A.uid("d"), at: A.nowStamp(), no: (await A.assignNo("adjust", c.wh)) || null, type: "adjust", wh: c.wh, party: null,
      date: c.date, note: "تسوية جرد رقم " + c.no, by: S.user.name, lines: lines
    };
    S.db.docs.push(doc);
    c.status = "settled"; c.docId = doc.id;
    A.markDirty(false);
    clearRescue(c.id);
    A.save(); A.invalidate();
    A.toast("اتعملت التسوية " + A.docNo(doc), "ok");
    A.go("#/wh/" + c.wh + "?tab=count");
  };
  ACT["form:count-search"] = function (f) {
    var q = f.q.value.trim();
    A.go("#/count/" + f.getAttribute("data-id") + (q ? "?q=" + encodeURIComponent(q) : ""));
  };

  /* ---------------- reports (owner + accountant) ---------------- */
  var REP_TABS = [["overview", "نظرة عامة"], ["stock", "الأصناف"], ["out", "مستندات الصادر"], ["in", "مستندات الوارد"], ["ret", "المرتجعات"], ["damage", "الهوالك"], ["cust", "العملاء"]];
  var REP_GROUPS = {
    out: { label: "مستندات الصادر", types: ["sale"], word: "قطعة خرجت" },
    in: { label: "مستندات الوارد", types: ["purchase"], word: "قطعة دخلت" },
    ret: { label: "المرتجعات", types: ["ret_customer", "ret_supplier"], word: "قطعة" },
    damage: { label: "الهوالك", types: ["damage"], word: "قطعة" }
  };
  function repScope() {
    var vw = A.visibleWarehouses();
    if (!vw.length) return "__none";
    if (vw.length === 1) return vw[0].id;
    return S.ui.repWh || "all";
  }
  function repDocs(types) {
    var scope = repScope();
    /* المستند الملغي مابيدخلش في أي إجمالي في التقارير */
    return S.db.docs.filter(function (d) { return !d.cancelled && types.indexOf(d.type) > -1 && A.docPass(d) && (scope === "all" || d.wh === scope); })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });
  }
  function repQty(list) {
    return list.reduce(function (s, d) { return s + Math.abs(A.docQty(d)); }, 0);
  }
  /* per item across warehouses, grouped by code/barcode/name */
  /* صفوف تقرير المخزون: سطر لكل سجل صنف فعّال (اللي له رصيد) — من غير أي دمج أو اختيار «أول سجل»،
     عشان كل تاريخ (باتش) يظهر لوحده تحت بعضه، والإجماليات تتحسب مرة واحدة لكل سجل. */
  /* صفوف تقرير المخزون: صنف واحد = صف واحد مجمّع (مهما كان له تواريخ/باتشات كتير)،
     والتفصيل بيتفتح بالضغط على الصف. أي صنف رصيده صفر مبيظهرش خالص. */
  function stockRows() {
    var scope = repScope();
    var groups = {}, ids = {};
    S.db.items.filter(function (i) { return A.itemPass(i) && (scope === "all" || i.wh === scope); }).forEach(function (i) {
      var key = i.code || i.barcode || i.name;
      var g = groups[key];
      if (!g) g = groups[key] = { key: key, name: i.name, code: i.code || "", cat: i.cat || "", inQ: 0, outQ: 0, bal: 0, by: {}, items: [] };
      g.items.push(i);
      ids[i.id] = g;
      g.by[i.wh] = (g.by[i.wh] || 0) + A.itemStock(i);
      g.bal += A.itemStock(i);
    });
    S.db.docs.forEach(function (d) {
      if (d.cancelled) return;
      var sg = A.docMeta(d.type).sign;
      d.lines.forEach(function (l) {
        var g = ids[l.item];
        if (!g) return;
        if (!A.kindPass(A.itemById(l.item))) return;
        var x = (d.type === "adjust" && l.dir) ? l.dir : sg;
        if (x > 0) g.inQ += l.qty; else g.outQ += l.qty;
      });
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    list = list.filter(function (g) { return g.bal > 0; });
    var st = A.stockFilterGet ? A.stockFilterGet() : "all";
    if (st === "zero") list = [];
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return list;
  }
  window.__stockRows = stockRows;

  /* كاش لصفوف تقرير المخزون: نفس الفلاتر + نفس إصدار البيانات = نفس النتيجة،
     فمش بنعيد حساب الأصناف والحركات في كل رسمة (ده كان أبطأ جزء في التقارير) */
  var _repCache = { sig: "", rows: null, dmap: null };
  function repCacheSig(scope) {
    var f = (S.ui && S.ui.flt) || {};
    return [scope, f.kind || "", f.stock || "", f.cat || "", f.item || "", f.from || "", f.to || "",
      (S.ui && S.ui.q) || "", (S.ui && S.ui.itemQ) || "", A.stateRev()].join("|");
  }
  function repCacheGet(scope) {
    var sig = repCacheSig(scope);
    if (_repCache.sig === sig && _repCache.rows) return _repCache;
    _repCache = { sig: sig, rows: stockRows(), dmap: repDateMap() };
    return _repCache;
  }

  /* تواريخ الإنتاج والانتهاء في التقارير: بتتجاب من الباتشات (سطور الحركات) زي شاشة المخزن،
     وبعدها تاريخ الصنف نفسه. خريطة واحدة لكل رسمة عشان تفضل سريعة. */
  function repDateMap() {
    var map = {};
    (S.db.docs || []).forEach(function (d) {
      var lines = d.lines || [];
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i];
        if (!l || !l.item) continue;
        var m = map[l.item] || (map[l.item] = {});
        if (l.pdate && (!m.pdate || l.pdate < m.pdate)) m.pdate = l.pdate;
        if (l.pexp && (!m.pexp || l.pexp < m.pexp)) m.pexp = l.pexp;
      }
    });
    return map;
  }
  function repDates(g, dmap) {
    var list = (g && g.items) || [], prod = "", exp = "";
    for (var i = 0; i < list.length; i++) {
      var it = list[i], m = (dmap && dmap[it.id]) || {};
      var pd = m.pdate || it.prod || "", ed = m.pexp || it.exp || "";
      if (ed && (!exp || ed < exp)) { exp = ed; if (pd) prod = pd; }
      if (!prod && pd) prod = pd;
    }
    return { prod: prod, exp: exp };
  }

  /* الصنف اللي بيتعرض في التقارير: اللي له تاريخ إنتاج أو انتهاء (وأكبر رصيد لو فيه أكتر من واحد) */
  function repItemOf(g) {
    var list = (g && g.items) || [], best = null, bestQ = -1;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (!x || (!x.prod && !x.exp)) continue;
      var q = A.itemStock(x);
      if (!best || q > bestQ) { best = x; bestQ = q; }
    }
    return best || list[0] || null;
  }

  function repRows(list, emptyMsg, key) {
    key = key || "rep";
    if (!list.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + emptyMsg + "</div>";
    var shown = A.pager.count(key, list.length);
    A.pageTotal[key] = list.length;
    return '<div class="rows doc-grid">' + list.slice(0, shown).map(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      var net = A.docNet(d);
      var names = d.lines.map(function (l) { var it = A.itemById(l.item); return it ? esc(it.name) : ""; }).join(" · ");
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + m.label + " · " + esc(A.docTitle(d)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(w ? w.name : "") + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
        '<div class="sub" style="margin-top:3px">' + names + "</div></div>" +
        '<div class="end"><b class="num">' + (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>" + A.pager.html(key, shown, list.length);
  }
  function repLink(id, label, val, sub, tone) {
    return '<a class="kpi kpi-link" href="#/reports?tab=' + id + '" data-nav><div class="lbl">' + label + "</div>" +
      '<div class="val num"' + (tone ? ' style="color:' + tone + '"' : "") + ">" + val + "</div>" +
      '<div class="sub">' + sub + '</div><span class="kpi-go">' + icon("chevron") + "</span></a>";
  }
  /* per-item aggregation for returns / damages */
  function aggRows(types, rt) {
    var scope = repScope();
    var map = {};
    S.db.docs.forEach(function (d) {
      if (types.indexOf(d.type) < 0) return;
      if (rt && rt !== "all" && d.type !== rt) return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      d.lines.forEach(function (l) {
        var g = map[l.item];
        if (!g) { g = map[l.item] = { item: l.item, qty: 0, by: {}, docs: {} }; }
        g.qty += l.qty;
        g.by[d.wh] = (g.by[d.wh] || 0) + l.qty;
        g.docs[d.id] = 1;
      });
    });
    var list = Object.keys(map).map(function (k) { return map[k]; });
    list.forEach(function (g) { g.count = Object.keys(g.docs).length; });
    list.sort(function (a, b) { return b.qty - a.qty; });
    return list;
  }
  function aggTable(list, emptyMsg, key) {
    key = key || "agg";
    if (!list.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + emptyMsg + "</div>";
    var shown = A.pager.count(key, list.length);
    A.pageTotal[key] = list.length;
    return '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
      '<th class="st-name">\u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</th><th>\u0643\u0648\u062f \u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f</th><th>\u0627\u0644\u0625\u0646\u062a\u0627\u062c</th><th>\u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621</th>' +
      '<th>\u0643\u0631\u062a\u0648\u0646\u0629</th><th>\u0639\u0644\u0628\u0629</th><th>\u0642\u0637\u0639\u0629</th>' +
      A.visibleWarehouses().map(function (w) { return '<th><i class="wh-dot" style="background:' + w.color + '"></i>' + esc(w.short || w.name) + "</th>"; }).join("") +
      '<th>\u0639\u062f\u062f \u0627\u0644\u062d\u0631\u0643\u0627\u062a</th></tr></thead><tbody>' +
      list.slice(0, shown).map(function (g) {
        var it = A.itemById(g.item) || {};
        var p = A.parts(it, g.qty);
        return "<tr><td class='st-name'>" + esc(it.name || "\u2014") + "</td>" +
          "<td class='b'>" + fmt(g.qty) + "</td>" +
          "<td class='n'>" + esc(it.code || "\u2014") + "</td>" +
          "<td class='n'>" + esc(it.barcode || "\u2014") + "</td>" +
          "<td>" + (it.prod ? A.fmtDateShort(it.prod) : "\u2014") + "</td>" +
          "<td>" + (it.exp ? A.fmtDateShort(it.exp) : "\u2014") + "</td>" +
          "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
          A.visibleWarehouses().map(function (w) { return "<td>" + fmt(g.by[w.id] || 0) + "</td>"; }).join("") +
          "<td>" + fmt(g.count) + "</td></tr>";
      }).join("") + "</tbody></table></div>" + A.pager.html(key, shown, list.length);
  }

  /* totals here cover all time, so fill in any movements older than the opening window first */
  function needAll() {
    if (!window.CloudSync || !CloudSync.ensureAllDocs) return;
    var have = CloudSync.docsFrom ? CloudSync.docsFrom() : "";
    if (have && have <= "1971-01-01") return;
    CloudSync.ensureAllDocs(function (ok) { if (ok) { A.invalidate(); A.render(); } });
  }

  /* تفصيل الصف: كل سجل للصنف (مخزن + تواريخ) وكل باتش جواه وكميته */
  function repDetailHtml(g) {
    var rows = (g.items || []).map(function (it) {
      var w = A.whById(it.wh) || { name: it.wh || "—" };
      var bts = [];
      try { bts = (A.batchInfo(it.id, it.wh) || []).filter(function (b) { return b.qty > 0; }); } catch (e) {}
      var bHtml = bts.length ? '<div class="rd-bts">' + bts.map(function (b) {
        return '<span class="rd-bt"><b class="num">' + esc(b.batch || "—") + "</b> · متاح " + fmt(b.qty) +
          (b.pexp ? " · ينتهي " + A.fmtDate(b.pexp) : "") + (b.pdate ? " · إنتاج " + A.fmtDate(b.pdate) : "") + "</span>";
      }).join("") + "</div>" : "";
      return '<div class="rd-rec"><div class="rd-line"><b>' + esc(w.name) + "</b>" +
        '<span class="num">الكمية ' + fmt(A.itemStock(it)) + "</span>" +
        "<span>إنتاج " + (it.prod ? A.fmtDate(it.prod) : "—") + "</span>" +
        "<span>انتهاء " + (it.exp ? A.fmtDate(it.exp) : "—") + "</span>" +
        '<a class="rd-open" href="#/item/' + esc(it.id) + '" data-nav>افتح الصنف</a></div>' + bHtml + "</div>";
    }).join("");
    return '<div class="rd-wrap">' + rows + "</div>";
  }
  /* إجماليات التقرير: بتتحسب على كل أصناف النطاق زي الأول بالظبط، عشان أرقام الوارد/الصادر/الرصيد
     ماتتغيرش لما نخفي الأصناف اللي رصيدها صفر من الجدول */
  function repTotals() {
    var scope = repScope(), ids = {}, inQ = 0, outQ = 0, bal = 0;
    S.db.items.forEach(function (i) {
      if (!A.itemPass(i) || (scope !== "all" && i.wh !== scope)) return;
      ids[i.id] = 1; bal += A.itemStock(i);
    });
    S.db.docs.forEach(function (d) {
      if (d.cancelled) return;
      var sg = A.docMeta(d.type).sign;
      (d.lines || []).forEach(function (l) {
        if (!ids[l.item]) return;
        if (!A.kindPass(A.itemById(l.item))) return;
        var x = (d.type === "adjust" && l.dir) ? l.dir : sg;
        if (x > 0) inQ += l.qty; else outQ += l.qty;
      });
    });
    return { inQ: inQ, outQ: outQ, bal: bal };
  }
  V.reports = function (r) {
    if (!A.canReports()) return { html: A.shell("غير متاح", "", '<div class="empty"><div class="ico">' + icon("lock") + '</div>التقارير مش ضمن صلاحياتك</div>') };
    needAll();
    var tab = r.q.tab || "overview";
    if (tab !== "overview" && tab !== "stock" && tab !== "cust" && !REP_GROUPS[tab]) tab = "overview";
    var html = '';
    var scope = repScope();
    html += '<div class="tabs-row" style="margin-bottom:10px"><div class="seg rep-seg">' + REP_TABS.map(function (t) {
      var cls = (tab === t[0] ? "active" : "") + (t[0] === "stock" ? " stock-tab" : "");
      return '<a href="#/reports?tab=' + t[0] + '" data-nav class="' + cls.trim() + '">' + t[1] + "</a>";
    }).join("") + "</div></div>";
    if (A.visibleWarehouses().length > 1) html += '<div class="rep-wh-row">' +
      '<button class="rep-wh' + (scope === "all" ? " on" : "") + '" data-act="rep-wh" data-w="all">' + icon("layers") + "الإجمالي</button>" +
      A.visibleWarehouses().map(function (w) {
        return '<button class="rep-wh' + (scope === w.id ? " on" : "") + '" data-act="rep-wh" data-w="' + w.id + '"><span class="wh-dot" style="background:' + w.color + '"></span>' + esc(w.short || w.name) + "</button>";
      }).join("") + "</div>";
    html += A.filterBar("", true, true);

    var vItems = r.q.view === "items";
    var rtSel = r.q.rt || "all";
    if (tab === "ret" || tab === "damage") {
      html += '<div class="tabs-row" style="margin:10px 0 0"><div class="seg">' +
        '<a href="#/reports?tab=' + tab + '" data-nav class="' + (vItems ? "" : "active") + '">\u0627\u0644\u062d\u0631\u0643\u0627\u062a</a>' +
        '<a href="#/reports?tab=' + tab + '&view=items" data-nav class="' + (vItems ? "active" : "") + '">\u0627\u0644\u0623\u0635\u0646\u0627\u0641</a></div></div>';
      if (tab === "ret") {
        html += '<div class="tabs-row" style="margin:8px 0 0"><div class="seg">' +
          [["all", "\u0627\u0644\u0643\u0644"], ["ret_customer", "\u0645\u0631\u062a\u062c\u0639 \u0639\u0645\u064a\u0644"], ["ret_supplier", "\u0645\u0631\u062a\u062c\u0639 \u0645\u0648\u0631\u062f"]].map(function (c) {
            return '<a href="#/reports?tab=ret' + (vItems ? "&view=items" : "") + '&rt=' + c[0] + '" data-nav class="' + (rtSel === c[0] ? "active" : "") + '">' + c[1] + "</a>";
          }).join("") + "</div></div>";
      }
    }

    if (tab === "overview") {
      var g = { out: repDocs(REP_GROUPS.out.types), inn: repDocs(REP_GROUPS.in.types), ret: repDocs(REP_GROUPS.ret.types), damage: repDocs(REP_GROUPS.damage.types) };
      html += '<div class="kpis">' +
        repLink("out", "مستندات الصادر", fmt(g.out.length) + " إذن", fmt(repQty(g.out)) + " قطعة خرجت") +
        repLink("in", "مستندات الوارد", fmt(g.inn.length) + " فاتورة", fmt(repQty(g.inn)) + " قطعة دخلت") +
        repLink("ret", "المرتجعات", fmt(g.ret.length) + " مرتجع", fmt(repQty(g.ret)) + " قطعة") +
        repLink("damage", "الهوالك", fmt(g.damage.length) + " تسجيل", fmt(repQty(g.damage)) + " قطعة", g.damage.length ? "var(--red)" : "") +
        "</div>";
      var inAll = repQty(g.inn) + repQty(g.ret.filter(function (d) { return d.type === "ret_customer"; }));
      var outAll = repQty(g.out) + repQty(g.ret.filter(function (d) { return d.type === "ret_supplier"; }));
      var scopedItems = S.db.items.filter(function (i) { return A.itemPass(i) && (repScope() === "all" || i.wh === repScope()); });
      var stockNow = scopedItems.reduce(function (s, i) { return s + A.itemStock(i); }, 0);
      var scopedDocs = S.db.docs.filter(function (d) { return A.docPass(d) && (repScope() === "all" || d.wh === repScope()); });
      var lowItems = scopedItems.filter(function (i) { return A.stockState(i).cls !== "green"; });
      var nearItems = scopedItems.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; });
      var adjDocs = repDocs(["adjust"]);
      html += '<div class="kpis" style="margin-top:12px">' +
        kpi("الداخل للمخازن", fmt(inAll), "قطعة") +
        kpi("الخارج من المخازن", fmt(outAll), "قطعة") +
        kpi("في المخازن دلوقتي", fmt(stockNow), "قطعة") +
        kpi("عدد الحركات", fmt(scopedDocs.length), "عملية") +
        "</div>";
      html += '<div class="kpis" style="margin-top:12px">' +
        kpi("نواقص", fmt(lowItems.length) + " صنف", "قرب النفاد أو نفدت", lowItems.length ? "var(--orange)" : "") +
        kpi("قرب الانتهاء", fmt(nearItems.length) + " صنف", "محتاجة متابعة", nearItems.length ? "var(--red)" : "") +
        kpi("تسويات الجرد", fmt(adjDocs.length) + " تسوية", fmt(repQty(adjDocs)) + " قطعة اتعّدلت") +
        "</div>";
      html += '<div class="section-title" style="margin:20px 0 10px"><h2>حسب المخزن</h2></div>' + (window.__whCards ? window.__whCards() : "");
    } else if (tab === "stock") {
      var _rc = repCacheGet(scope);
      var rows = _rc.rows;
      var dmap = _rc.dmap;
      var tt = repTotals();
      var totIn = tt.inQ, totOut = tt.outQ, totBal = tt.bal;
      html += '<div class="kpis rep-kpis">' +
        kpi("الوارد الإجمالي", fmt(totIn), "قطعة") +
        kpi("الصادر الإجمالي", fmt(totOut), "قطعة") +
        kpi("الرصيد الحالي", fmt(totBal), "قطعة") +
        kpi("أصناف لها رصيد", fmt(rows.length), "صنف") +
        "</div>";
      /* اختيار شكل العرض: كروت أو صفوف */
      var sv = S.ui.stockView === "cards" ? "cards" : "rows";
      /* جدول المخزون بيعرض ٤٠ صنف في المرة: ٣٠٠٠ صنف مرة واحدة كانوا بيوصلوا ٣٠ ثانية على الموبايل */
      var stKey = "stock|" + scope + "|" + sv;
      var stShown = A.pager.count(stKey, rows.length);
      var stPage = rows.slice(0, stShown);
      A.pageTotal[stKey] = rows.length;
      html += '<div class="tabs-row" style="margin-top:14px"><div class="seg stock-seg">' +
        '<button type="button" class="' + (sv === "cards" ? "active" : "") + '" data-act="stock-view" data-v="cards">كروت</button>' +
        '<button type="button" class="' + (sv === "rows" ? "active" : "") + '" data-act="stock-view" data-v="rows">صفوف</button></div></div>';
      html += '<div class="xl-bar" style="margin-top:12px"><button class="btn ghost rep-soft" data-act="xl-stock-pdf">' + icon("receipt") + "طباعة PDF</button>" +
        '<button class="btn ghost rep-soft" data-act="xl-stock-export">' + icon("download") + "تصدير إكسل</button></div>";
      if (sv === "cards") {
        /* نفس كارت الأصناف اللي في شاشة المخازن بالحرف: نفس الكلاسات والتصميم */
        html += '<div class="mobile-cards mc-grid items-cards">' + (stPage.length ? stPage.map(function (g) {
          var it = repItemOf(g);
          var rd = repDates(g, dmap);
          var ex = it ? A.expState(it) : null;
          return '<div class="icell"><a class="item-row" href="#/item/' + (it ? it.id : "") + '" data-nav>' +
            '<div class="ir-top"><div class="ir-name">' + esc(g.name) + "</div>" +
              '<div class="ir-qty"><b class="num q-num">' + fmt(g.bal) + "</b><span>قطعة</span></div></div>" +
            '<div class="ir-meta num"><span>كود ' + esc(g.code || "—") + "</span>" +
              (it && it.barcode ? '<span class="bc">' + esc(it.barcode) + "</span>" : "") + "</div>" +
            '<div class="ir-fields">' +
              '<div class="ir-f"><span>الإنتاج</span><b class="num">' + (A.fmtDateShort(rd.prod) || "—") + "</b></div>" +
              '<div class="ir-f"><span>الانتهاء</span><b class="num">' + (A.fmtDateShort(rd.exp) || "—") + "</b></div>" +
            "</div>" +
            '<div class="ir-foot">' + (it ? A.qtyEqBig(it, g.bal) : "") +
              '<span class="ir-chips">' + (ex ? '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span>" : "") + "</span></div>" +
            "</a></div>";
        }).join("") : '<div class="empty">مفيش أصناف في الفلتر ده</div>') + "</div>" + A.pager.html(stKey, stShown, rows.length);
      } else {
      html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>كل صنف على المخازن</h2><span class="spacer"></span>' +
        '<span class="chip line num">' + rows.length + " صنف</span></div>" +
        (rows.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
          '<th class="st-name">\u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0642\u0637\u0639\u0629</th><th>\u0643\u0648\u062f \u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f</th><th>\u0627\u0644\u0625\u0646\u062a\u0627\u062c</th><th>\u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621</th>' +
          '<th>\u0643\u0631\u062a\u0648\u0646\u0629</th><th>\u0639\u0644\u0628\u0629</th><th>\u0642\u0637\u0639\u0629</th>' +
          A.visibleWarehouses().map(function (w) { return '<th><i class="wh-dot" style="background:' + w.color + '"></i>' + esc(w.short || w.name) + "</th>"; }).join("") +
          '<th>\u0648\u0627\u0631\u062f</th><th>\u0635\u0627\u062f\u0631</th><th>الإجمالي المتاح</th></tr></thead><tbody>' +
          stPage.map(function (g) {
            var it = repItemOf(g);
            var rd = repDates(g, dmap);
            var p = it ? A.parts(it, g.bal) : { cartons: 0, boxes: 0, pieces: 0 };
            var nRec = (g.items || []).length;
            var open = !!(S.ui.repOpen && S.ui.repOpen[g.key]);
            var colspan = 12 + A.visibleWarehouses().length;
            return "<tr class='rep-row" + (open ? " open" : "") + "' data-act='rep-expand' data-key='" + esc(g.key) + "'>" +
              "<td class='st-name'>" + esc(g.name) + (nRec > 1 ? " <span class='chip line num'>" + nRec + " تواريخ</span>" : "") + "</td>" +
              "<td class='b'>" + fmt(g.bal) + "</td>" +
              "<td class='n'>" + esc(g.code || "\u2014") + bchip(it) + "</td>" +
              "<td class='n'>" + esc(it && it.barcode ? it.barcode : "\u2014") + "</td>" +
              "<td>" + (A.fmtDateShort(rd.prod) || "\u2014") + "</td>" +
              "<td>" + (A.fmtDateShort(rd.exp) || "\u2014") + "</td>" +
              "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
              A.visibleWarehouses().map(function (w) { return "<td>" + fmt(g.by[w.id] || 0) + "</td>"; }).join("") +
              "<td>" + fmt(g.inQ) + "</td><td>" + fmt(g.outQ) + "</td><td class='b'>" + fmt(g.bal) + "</td>" +
              "</tr>" + (open ? "<tr class='rep-detail'><td colspan='" + colspan + "'>" + repDetailHtml(g) + "</td></tr>" : "");
          }).join("") +
          "</tbody></table></div>" : '<div class="empty">\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647</div>') + "</div>" + A.pager.html(stKey, stShown, rows.length);
      }
    } else if (tab === "cust") {
      html += custReportHTML();
    } else {
      var grp = REP_GROUPS[tab];
      var list = repDocs(tab === "ret" && rtSel !== "all" ? [rtSel] : grp.types);
      var perWh = {};
      list.forEach(function (d) { perWh[d.wh] = (perWh[d.wh] || 0) + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); });
      html += '<div class="kpis">' +
        kpi("عدد الحركات", fmt(list.length), grp.label) +
        kpi("إجمالي القطع", fmt(repQty(list)), grp.word) +
        kpi("آخر حركة", list.length ? A.fmtDateShort(list[0].date) : "—", list.length ? A.docLabel(list[0]) : "مفيش") +
        kpi("مخازن فيها حركة", fmt(Object.keys(perWh).length), "مخزن") +
        "</div>";
      if (vItems) {
        var agg = aggRows(grp.types, tab === "ret" ? rtSel : "all");
        var aggTotal = agg.reduce(function (x, g) { return x + g.qty; }, 0);
        html += '<div class="card stock-card" style="margin-top:16px"><div class="card-head"><h2>' + grp.label + ' \u00b7 \u0627\u0644\u0623\u0635\u0646\u0627\u0641</h2><span class="spacer"></span>' +
          '<span class="chip line num">' + agg.length + " \u0635\u0646\u0641 \u00b7 " + fmt(aggTotal) + " \u0642\u0637\u0639\u0629</span></div>" +
          aggTable(agg, "\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647", "agg|" + tab + "|" + (tab === "ret" ? rtSel : "all") + "|" + scope) + "</div>";
      } else {
        html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>' + grp.label + '</h2><span class="spacer"></span>' +
          '<span class="chip line num">' + list.length + " \u062d\u0631\u0643\u0629</span></div>" + repRows(list, "\u0645\u0641\u064a\u0634 " + grp.label + " \u0644\u0633\u0647", "rep|" + tab + "|" + rtSel + "|" + scope) + "</div>";
      }
      var whTab = tab === "out" ? "out" : tab === "in" ? "in" : tab === "ret" ? "ret" : "damages";
      html += '<div class="card" style="margin-top:14px"><div class="card-head"><h2>التوزيع على المخازن</h2></div><div class="rows">' +
        A.visibleWarehouses().map(function (w) {
          return '<a class="row" href="#/wh/' + w.id + '?tab=' + whTab + '" data-nav><span class="wh-dot" style="background:' + w.color + '"></span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div></div>' +
            '<div class="end"><b class="num">' + fmt(perWh[w.id] || 0) + '</b><span>قطعة</span></div></a>';
        }).join("") + "</div></div>";
    }
    /* أرقام المخازن التانية للأمين: أصناف وكميات بس، قراءة من السيرفر */
    try {
      var visIds = A.visibleWarehouses().map(function (w) { return w.id; });
      var others = (S.db.warehouses || []).filter(function (w) { return visIds.indexOf(w.id) < 0; });
      var wr = (A.whReport && A.whReport()) || [];
      if (others.length && wr.length) {
        html += '<div class="section-title" style="margin:20px 0 10px"><h2>أرقام المخازن التانية</h2></div>';
        html += '<div class="small muted" style="margin:-4px 0 10px">الأصناف والكميات بس · قراءة</div>';
        others.forEach(function (w) {
          var rows = wr.filter(function (x) { return x.wh === w.id; });
          var tot = rows.reduce(function (s, x) { return s + Number(x.qty || 0); }, 0);
          html += '<div class="card" style="margin-bottom:10px"><div class="card-head"><h2>' + esc(w.name) + '</h2><span class="spacer"></span><span class="chip num">' + fmt(tot) + ' قطعة</span></div>';
          html += rows.length ? '<div class="rows">' + rows.map(function (x) {
            return '<div class="row"><div class="grow"><div class="title">' + esc(x.name) + '</div><div class="sub"><span class="num">' + esc(x.code || "") + '</span></div></div><div class="num b">' + fmt(Number(x.qty || 0)) + '</div></div>';
          }).join("") + "</div>" : '<div class="pad muted small">مفيش كميات</div>';
          html += "</div>";
        });
      }
    } catch (e) {}
    return { html: A.shell("التقارير", "", html) };
  };

  V.movements = function (r) {
    if (!A.can("stock") && !A.can("accounting")) return { html: A.shell("غير متاح", "", denied("سجل الحركات مش ضمن صلاحياتك")) };
    var filter = r.q.type || "all";
    var whFilter = r.q.wh || "";
    var docs = S.db.docs.filter(function (d) {
      if (d.type === "damage") return false;
      if (filter !== "all" && d.type !== filter) return false;
      if (whFilter && d.wh !== whFilter) return false;
      return A.docPass(d);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });

    var html = '<div class="page-head"><div class="ttl"><h1>سجل الحركات</h1></div></div>' + A.filterBar("");
    var chips = [["all", "الكل"], ["sale", "صادر"], ["purchase", "وارد"], ["ret_supplier", "مرتجع موردين"], ["ret_customer", "مرتجع عملاء"], ["adjust", "تسوية جرد"]];
    html += '<div class="tabs-row"><div class="seg">' + chips.map(function (c) {
      return '<a href="#/movements?type=' + c[0] + (whFilter ? "&wh=" + whFilter : "") + '" data-nav class="' + (filter === c[0] ? "active" : "") + '">' + c[1] + "</a>";
    }).join("") + "</div><span class=\"spacer\"></span>" +
      '<select class="select" style="max-width:180px" data-act="filter-wh"><option value="">كل المخازن</option>' +
      A.visibleWarehouses().map(function (w) { return '<option value="' + w.id + '"' + (whFilter === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") + "</select></div>";
    html += '<div class="card">' + docsTableLocal(docs, "mov|" + filter + "|" + whFilter) + "</div>";
    return { html: A.shell("سجل الحركات", "", html) };
  };
  ACT["filter-wh"] = function (el) {
    var r = A.route();
    A.go("#/movements?type=" + (r.q.type || "all") + (el.value ? "&wh=" + el.value : ""));
  };
  function docsTableLocal(docs, key) {
    key = key || "mov";
    if (!docs.length) return '<div class="empty"><div class="ico">' + icon("list") + "</div>مفيش حركات بالفلتر ده</div>";
    var shown = A.pager.count(key, docs.length);
    A.pageTotal[key] = docs.length;
    return '<div class="rows doc-grid">' + docs.slice(0, shown).map(function (d) {
      var m = A.docMeta(d.type);
      var net = A.docNet(d);
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docHead(d)) + '</div>' +
        '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div></div>" +
        '<div class="end"><b class="num">' + (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>" + A.pager.html(key, shown, docs.length);
  }

  /* ---------------- settings ---------------- */
  /* ---------------- change log (owner only) ---------------- */
  var AR_M = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var EN_M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var AUDIT_PER = 20;
  var auditState = { from: "", to: "", uid: "", op: "", page: 0, rows: [], total: 0, loaded: false, loading: false, users: null, err: "" };

  function auditWhen(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "—";
    var h = d.getHours(), ap = h < 12 ? "AM" : "PM", hh = h % 12;
    if (!hh) hh = 12;
    return d.getDate() + " " + (A.lang() === "en" ? EN_M : AR_M)[d.getMonth()] + " " + d.getFullYear() + " · " + hh + ":" +
      String(d.getMinutes()).padStart(2, "0") + " " + ap;
  }
  function auditOp(op) {
    if (op === "insert") return "إضافة";
    if (op === "delete") return "حذف";
    if (op === "update") return "تعديل";
    return op || "—";
  }
  function auditKind(k) {
    k = String(k || "");
    if (k.indexOf("doc/") === 0) return "مستند";
    if (k.indexOf("it/") === 0) return "صنف";
    if (k.indexOf("state/") === 0) return "بيانات";
    return "أخرى";
  }
  function auditKey(k) { return String(k || "").replace(/^(doc|it|state)\//, ""); }

  function loadAudit() {
    if (!window.CloudSync || !window.CloudSync.auditFeed) return;
    auditState.loading = true;
    window.CloudSync.auditFeed({
      from: auditState.from ? auditState.from + "T00:00:00" : null,
      to: auditState.to ? auditState.to + "T23:59:59" : null,
      uid: auditState.uid || null,
      op: auditState.op || null,
      limit: AUDIT_PER,
      offset: auditState.page * AUDIT_PER
    }).then(function (rows) {
      auditState.rows = rows || [];
      auditState.total = auditState.rows.length ? Number(auditState.rows[0].total || auditState.rows.length) : 0;
      auditState.loaded = true; auditState.loading = false; auditState.err = "";
      A.render();
    }).catch(function (err) {
      auditState.rows = []; auditState.loaded = true; auditState.loading = false;
      auditState.err = (err && err.message) || "مش قادر أجيب السجل";
      A.render();
    });
  }
  function loadAuditUsers() {
    if (!window.CloudSync || !window.CloudSync.auditUsers) { auditState.users = []; return; }
    window.CloudSync.auditUsers().then(function (u) { auditState.users = u || []; A.render(); })
      .catch(function () { auditState.users = []; });
  }

  function auditView() {
    if (auditState.users === null) loadAuditUsers();
    if (!auditState.loaded && !auditState.loading) loadAudit();

    var pages = Math.max(1, Math.ceil(auditState.total / AUDIT_PER));
    var html = '<div class="tabs-row"><h2>سجل التغييرات</h2><span class="chip line num">' + fmt(auditState.total) + "</span></div>";
    html += '<div class="card pad">' +
      '<div class="field"><label>من تاريخ</label><input class="input num" type="date" id="af-from" value="' + esc(auditState.from) + '"></div>' +
      '<div class="field" style="margin-top:12px"><label>إلى تاريخ</label><input class="input num" type="date" id="af-to" value="' + esc(auditState.to) + '"></div>' +
      '<div class="field" style="margin-top:12px"><label>المستخدم</label><select class="select" id="af-uid"><option value="">الكل</option>' +
        (auditState.users || []).map(function (u) {
          return '<option value="' + esc(u.uid) + '"' + (auditState.uid === u.uid ? " selected" : "") + ">" +
            esc(u.uname || "غير معروف") + " (" + fmt(u.n) + ")</option>";
        }).join("") + "</select></div>" +
      '<div class="field" style="margin-top:12px"><label>نوع العملية</label><select class="select" id="af-op">' +
        ["", "insert", "update", "delete"].map(function (o) {
          return '<option value="' + o + '"' + (auditState.op === o ? " selected" : "") + ">" +
            (o ? auditOp(o) : "الكل") + "</option>";
        }).join("") + "</select></div>" +
      '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">' +
        '<button class="btn primary" data-act="audit-apply">عرض</button>' +
        '<button class="btn ghost" data-act="audit-clear">مسح الفلاتر</button>' +
      "</div></div>";

    if (auditState.err) {
      html += '<div class="notice grey" style="margin-top:14px">' + icon("alert") + "<div>" + esc(auditState.err) + "</div></div>";
    } else if (!auditState.rows.length) {
      html += '<div class="card" style="margin-top:14px"><div class="empty"><div class="ico">' + icon("list") +
        "</div>مفيش حركات في الفترة دي</div></div>";
    } else {
      html += '<div class="card" style="margin-top:14px"><div class="rows">' + auditState.rows.map(function (r) {
        var ico = r.op === "delete" ? "trash" : (r.op === "insert" ? "plus" : "edit");
        return '<div class="row"><span class="row-ico">' + icon(ico) + "</span>" +
          '<div class="grow"><div class="title">' + esc(r.uname || "غير معروف") + " · " + auditOp(r.op) + "</div>" +
            '<div class="sub num">' + auditWhen(r.at) + " · " + auditKind(r.k) +
            (r.wh ? " · " + esc(r.wh) : "") + "</div></div>" +
          '<div class="end"><b class="num" style="font-size:11px">' + esc(auditKey(r.k)) + "</b></div></div>";
      }).join("") + "</div></div>";
      html += '<div class="tabs-row" style="margin-top:12px"><span class="small">صفحة ' + (auditState.page + 1) + " من " + pages + '</span><span class="spacer"></span>' +
        '<button class="btn ghost" data-act="audit-page" data-page="-1"' + (auditState.page <= 0 ? " disabled" : "") + ">السابق</button>" +
        '<button class="btn ghost" data-act="audit-page" data-page="1"' + (auditState.page + 1 >= pages ? " disabled" : "") + ">التالي</button></div>";
    }
    return html;
  }

  ACT["audit-apply"] = function () {
    function g(id) { var e = document.getElementById(id); return e ? e.value : ""; }
    auditState.from = g("af-from");
    auditState.to = g("af-to");
    auditState.uid = g("af-uid");
    auditState.op = g("af-op");
    auditState.page = 0; auditState.loaded = false;
    loadAudit();
  };
  ACT["audit-clear"] = function () {
    auditState.from = ""; auditState.to = ""; auditState.uid = ""; auditState.op = "";
    auditState.page = 0; auditState.loaded = false;
    loadAudit();
  };
  ACT["audit-page"] = function (el) {
    var p = parseInt(el.getAttribute("data-page"), 10) || 0;
    auditState.page = Math.max(0, auditState.page + p);
    auditState.loaded = false;
    loadAudit();
  };

  V.settings = function (r) {
    if (!A.can("settings")) return { html: A.shell("غير متاح", "", denied("الإعدادات للمالك بس")) };
    var tab = r.tab || "users";
    var html = '<div class="page-head"><div class="ttl"><h1>الإعدادات</h1><p>المستخدمين والصلاحيات والعرض والطباعة</p></div></div>';
    html += '<div class="seg" style="margin-bottom:16px">' +
      '<a href="#/settings/users" data-nav class="' + (tab === "users" ? "active" : "") + '">المستخدمون</a>' +
      '<a href="#/settings/display" data-nav class="' + (tab === "display" ? "active" : "") + '">العرض والطباعة</a>' +
      '<a href="#/settings/backup" data-nav class="' + (tab === "backup" ? "active" : "") + '">نسخة احتياطية</a>' +
      '<a href="#/settings/audit" data-nav class="' + (tab === "audit" ? "active" : "") + '">سجل التغييرات</a>' +
      '<a href="#/settings/transfers" data-nav class="' + (tab === "transfers" ? "active" : "") + '">التحويل بين المخازن</a>' +
      '<a href="#/parties" data-nav>الموردون والعملاء</a>' +
      "</div>";

    html += '<div class="card pad lang-card"><div class="lang-row"><span>لغة التطبيق</span>' +
      '<div class="seg lang-seg">' +
        '<button type="button" class="' + (A.lang() !== "en" ? "active" : "") + '" data-act="set-lang" data-lang="ar">العربية</button>' +
        '<button type="button" class="' + (A.lang() === "en" ? "active" : "") + '" data-act="set-lang" data-lang="en">English</button>' +
      "</div></div></div>";

    html += '<div class="card pad lang-card"><div class="lang-row"><span>تحديث النظام</span>' +
      '<div style="display:flex;align-items:center;gap:10px">' +
        '<button type="button" class="btn sm" data-act="app-refresh">تحديث</button>' +
      '</div></div>' +
      '<div style="font-size:12px;color:#6b7280;margin-top:8px">لو الشاشة مش بتظهر آخر نسخة، اضغط «تحديث» عشان يمسح الكاش وينزّل النسخة الجديدة. رقم الإصدار ظاهر جنب شارة «متزامن» فوق.</div></div>';

    if (tab === "users") html += usersView();
    if (tab === "display") html += displayView();
    if (tab === "backup") html += backupView();
    if (tab === "audit") html += auditView();
    if (tab === "transfers") html += transfersView();

    return { html: A.shell("الإعدادات", "", html) };
  };

  /* التحويل بين المخازن: مكان واحد واضح في الإعدادات + شاشة التحويل نفسها */
  function transfersView() {
    var editable = S.db.warehouses.filter(function (w) { return A.canEditWh(w.id); });
    var pend = (A.transfers() || []).filter(function (t) { return trStatusOf(t) === "pending"; });
    var html = '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>تحويل جديد</h2><span class="spacer"></span><span class="chip line num">' + fmt(pend.length) + ' منتظر</span></div>' +
      '<div class="card-body"><div class="field"><label>من مخزن</label><select class="input" data-role="ts-from">' +
        editable.map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + " · متاح " + fmt(A.whStock(w.id)) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="small muted" style="margin:8px 0 12px">التحويل بين أي مخزنين: تختار المخزن اللي بيطلع منه والمخزن اللي بيستلم، والكمية بتتحول بعد الاستلام بس. الباتش بيتنقل زي ما هو مع تاريخ الانتهاء.</div>' +
      '<button class="btn primary" type="button" data-act="ts-open">' + icon("in") + "فتح شاشة التحويل</button>" +
      '<a class="btn" href="#/transfers" data-nav style="margin-inline-start:8px">كل التحويلات</a>' +
      "</div></div>";
    if (!editable.length) html = '<div class="empty"><div class="ico">' + icon("box") + "</div>مش من صلاحياتك تحوّل من أي مخزن</div>";
    return html;
  }
  ACT["ts-open"] = function () {
    var el = document.querySelector('[data-role="ts-from"]');
    A.go("#/transfer-new?from=" + (el ? el.value : ""));
  };
  var PERMS = [
    ["stock", "إدارة المخزون", "box"],
    ["purchases", "الوارد", "truck"],
    ["sales", "الصادر", "cart"],
    ["accounting", "الحسابات", "wallet"],
    ["settings", "الإعدادات", "settings"]
  ];
  var ROLES = [["owner", "مالك"], ["whmgr", "مدير المخازن"], ["keeper", "أمين مخزن"], ["accountant", "محاسب"], ["production", "إنتاج"]];

  function secTags(u) {
    if (u.role === "owner") return '<span class="tag">كل الأقسام · يعدل</span>';
    var out = [];
    A.SECTIONS.forEach(function (s) {
      var lv = A.secLevel(u, s[0]);
      if (lv === "none") return;
      out.push('<span class="tag">' + s[1] + (lv === "edit" ? " · يعدل" : " · يشوف") + "</span>");
    });
    return out.join("") || '<span class="tag">بدون أقسام</span>';
  }
  function whTags(u) {
    if (u.role === "owner") return '<span class="tag">كل المخازن · يعدل</span>';
    var vw = (u.viewWhs || []).map(function (id) { return A.whById(id); }).filter(Boolean);
    var ew = (u.editWhs || []).map(function (id) { return A.whById(id); }).filter(Boolean);
    function names(list) { return list.map(function (w) { return esc(w.name); }).join(" · "); }
    return '<span class="tag">يشوف: ' + (vw.length ? names(vw) : "مفيش") + "</span>" +
      '<span class="tag">يعدل: ' + (ew.length ? names(ew) : "مفيش") + "</span>";
  }
  function pwReqRows() {
    var list = A.pwreqs();
    if (!list.length) return "";
    var rows = list.map(function (q) {
      var u = S.db.users.filter(function (x) { return String(x.username).toLowerCase() === String(q.username).toLowerCase(); })[0];
      var d = new Date(Number(q.at) || Date.now());
      var iso = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      var hh = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
      var nm = u ? esc(u.name) : esc(q.username);
      var col = A.userColor(u || {});
      return '<div class="row"><span class="avatar brand" style="background:color-mix(in srgb,' + col + ' 12%,#fff);color:' + col + ';border-color:color-mix(in srgb,' + col + ' 24%,#fff)">' + esc((u ? u.name : q.username).trim().charAt(0)) + "</span>" +
        '<div class="grow"><div class="title">' + nm + ' <span class="chip line num">' + esc(q.username) + "</span></div>" +
        '<div class="sub">طلب تغيير كلمة المرور · ' + A.fmtDate(iso) + " · " + hh + "</div></div>" +
        '<div class="end">' + (u ? '<button class="btn sm" data-act="user-edit" data-id="' + u.id + '">' + icon("edit") + "تغيير الباسورد</button>" : "") + "</div></div>";
    }).join("");
    return '<div class="card" style="margin-bottom:16px"><div class="rows">' + rows + "</div></div>";
  }
  function usersView() {
    var html = pwReqRows();
    html += '<div class="tabs-row"><h2>المستخدمون والصلاحيات</h2><span class="chip line num">' + S.db.users.length + '</span><span class="spacer"></span>' +
      '<button class="btn" data-act="wh-add">' + icon("plus") + "إضافة مخزن</button>" +
      '<button class="btn primary" data-act="user-add">' + icon("plus") + "مستخدم جديد</button></div>";
    html += '<div class="card"><div class="rows">' + S.db.users.map(function (u) {
      return '<div class="row"><span class="avatar brand" style="background:color-mix(in srgb,' + A.userColor(u) + ' 12%,#fff);color:' + A.userColor(u) + ';border-color:color-mix(in srgb,' + A.userColor(u) + ' 24%,#fff)">' + esc(u.name.trim().charAt(0)) + "</span>" +
        '<div class="grow"><div class="title">' + esc(u.name) + ' <span class="chip line num">' + esc(u.username) + "</span></div>" +
        '<div class="sub" style="margin-top:6px"><span class="role-badge role-' + esc(u.role || "keeper") + '">' + A.roleLabel(u) + "</span></div>" +
        '<div class="sub" style="margin-top:5px;gap:5px">' + secTags(u) + "</div>" +
        '<div class="sub" style="margin-top:4px;gap:5px">' + whTags(u) + "</div></div>" +
        '<div class="end" style="display:flex;gap:6px;align-items:center">' +
        '<button class="btn sm" data-act="user-edit" data-id="' + u.id + '">' + icon("edit") + "تعديل</button>" +
        (u.role === "owner" ? "" : '<button class="btn sm danger" data-act="user-del" data-id="' + u.id + '">' + icon("trash") + "</button>") +
        "</div></div>";
    }).join("") + "</div></div>";
    html += '<div class="tabs-row" style="margin-top:18px"><h2>المخازن</h2><span class="chip line num">' + S.db.warehouses.length + '</span></div>' +
      '<div class="card"><div class="rows">' + S.db.warehouses.map(function (w) {
        return '<div class="row"><span class="wh-dot" style="background:' + w.color + '"></span>' +
          '<div class="grow"><div class="title">' + esc(w.name) + ' <span class="chip line num">' + esc(w.code) + '</span></div></div>' +
          '<div class="end" style="display:flex;gap:6px;align-items:center">' +
          '<button class="btn sm" data-act="wh-edit" data-id="' + w.id + '">' + icon("edit") + "تعديل</button>" +
          '<button class="btn sm danger" data-act="wh-del" data-id="' + w.id + '">' + icon("trash") + "</button></div></div>";
      }).join("") + "</div></div>";
    html += '<div class="notice grey" style="margin-top:14px">' + icon("shield") +
      "<div>أنت كمالك بتحدد مين يشوف إيه: كل مستخدم بياخد أقسام ومخازن محددة. أمين المخزن بيشوف مخزنه بس، والمحاسب بيشوف الحسابات من غير تعديل.</div></div>";
    return html;
  }

  function userModal(u) {
    var isNew = !u;
    u = u || { id: "", name: "", username: "", password: "", role: "keeper", perms: ["stock"], homeWh: (S.db.warehouses[0] || {}).id || null, editWhs: [(S.db.warehouses[0] || {}).id].filter(Boolean), whs: [], branch: null };
    var body = '<form id="user-form">' +
      '<div class="row-2"><div class="field"><label>الاسم</label><input class="input" name="name" dir="auto" value="' + esc(u.name) + '" required></div>' +
      '<div class="field"><label>الدور</label><select class="select" name="role">' + ROLES.map(function (r) {
        return '<option value="' + r[0] + '"' + (u.role === r[0] ? " selected" : "") + ">" + r[1] + "</option>";
      }).join("") + "</select></div></div>" +
      '<div class="row-2" style="margin-top:12px"><div class="field"><label>اسم المستخدم</label><input class="input num" name="username" value="' + esc(u.username) + '" required></div>' +
      '<div class="field"><label>' + (u.id ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور") + '</label><input class="input num" name="password" type="text" autocomplete="new-password" value="" placeholder="' + (u.id ? "سيبها فاضية لو مش هتتغير" : "") + '"' + (u.id ? "" : " required") + "></div></div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخازن اللي يشوفها</h2></div>' +
      '<div class="perm-grid">' + S.db.warehouses.map(function (w) {
        var on = (u.viewWhs || []).indexOf(w.id) > -1;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" name="viewwh" value="' + w.id + '"' + (on ? " checked" : "") + ">" + esc(w.name) + "</label>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخازن اللي يعدل فيها</h2></div>' +
      '<div class="perm-grid">' + S.db.warehouses.map(function (w) {
        var on = (u.editWhs || []).indexOf(w.id) > -1;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" name="editwh" value="' + w.id + '"' + (on ? " checked" : "") + ">" + esc(w.name) + "</label>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>الأقسام: يشوف ولا يعدل</h2></div>' +
      '<div class="perm-sec">' + A.SECTIONS.map(function (s) {
        var lv = A.secLevel(u, s[0]);
        function op(v, l) { return '<option value="' + v + '"' + (lv === v ? " selected" : "") + ">" + l + "</option>"; }
        return '<div class="perm-line"><span>' + s[1] + "</span>" +
          '<select class="select sm" name="sec_' + s[0] + '">' + op("none", "مفيش") + op("view", "يشوف بس") + op("edit", "يعدل") + "</select></div>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>لون المستخدم</h2></div>' +
      '<div class="swatches">' + A.USER_COLORS.map(function (c) {
        var on = ((u.color || "") === c[0]);
        return '<label class="swatch' + (on ? " on" : "") + '" title="' + c[1] + '"><input type="radio" name="ucolor" value="' + c[0] + '"' + (on ? " checked" : "") + '><span style="background:' + c[2] + '"></span></label>';
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخزن الأساسي (اللي بيفتح أول حاجة)</h2></div>' +
      '<select class="select" name="homeWh"><option value="">بدون مخزن (مشاهدة فقط)</option>' + S.db.warehouses.map(function (w) {
        return '<option value="' + w.id + '"' + (u.homeWh === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>";
      }).join("") + "</select>" +
      "</form>";
    A.openModal({
      title: isNew ? "مستخدم جديد" : "تعديل مستخدم",
      body: body,
      footer: '<button class="btn primary" data-act="user-save" data-id="' + u.id + '">حفظ</button>' +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () {
        document.querySelectorAll("#user-form .check input").forEach(function (cb) {
          cb.addEventListener("change", function () { cb.closest(".check").classList.toggle("on", cb.checked); });
        });
        document.querySelectorAll("#user-form .swatch input").forEach(function (r) {
          r.addEventListener("change", function () {
            document.querySelectorAll("#user-form .swatch").forEach(function (s) { s.classList.remove("on"); });
            r.closest(".swatch").classList.add("on");
          });
        });
      }
    });
  }
  ACT["user-add"] = function () { userModal(null); };
  ACT["user-edit"] = function (el) { userModal(A.userById(el.getAttribute("data-id"))); };
  ACT["user-save"] = function (el) {
    var id = el.getAttribute("data-id");
    var f = document.getElementById("user-form");
    var perms = [].slice.call(f.querySelectorAll('input[name="perm"]:checked')).map(function (c) { return c.value; });
    var homeWh = f.homeWh ? (f.homeWh.value || null) : null;
    var viewWhs = [].slice.call(f.querySelectorAll('input[name="viewwh"]:checked')).map(function (c) { return c.value; });
    var editWhs = [].slice.call(f.querySelectorAll('input[name="editwh"]:checked')).map(function (c) { return c.value; });
    editWhs.forEach(function (id) { if (viewWhs.indexOf(id) < 0) viewWhs.push(id); });
    var sections = {};
    A.SECTIONS.forEach(function (s) {
      var sel = f.querySelector('select[name="sec_' + s[0] + '"]');
      var v = sel ? sel.value : "none";
      if (v === "view" || v === "edit") sections[s[0]] = v;
    });
    var secPerms = A.SECTIONS.filter(function (s) { return sections[s[0]]; }).map(function (s) { return s[0]; });
    if (f.role.value === "owner") {
      editWhs = S.db.warehouses.map(function (w) { return w.id; });
      viewWhs = editWhs.slice();
      sections = {}; A.SECTIONS.forEach(function (s) { sections[s[0]] = "edit"; });
      secPerms = A.SECTIONS.map(function (s) { return s[0]; });
    }
    var newPw = f.password.value;
    var data = {
      name: f.name.value.trim(), username: f.username.value.trim(),
      role: f.role.value, perms: secPerms, sections: sections, viewWhs: viewWhs, homeWh: homeWh,
      editWhs: editWhs, whs: homeWh ? [homeWh] : [], branch: null,
      color: (function () { var c = f.querySelector('input[name="ucolor"]:checked'); return c ? c.value : ""; })()
    };
    if (!data.name || !data.username) { A.toast("كمّل البيانات", "err"); return; }
    if (!id && !newPw) { A.toast("كمّل البيانات", "err"); return; }
    if (S.db.users.some(function (u) { return u.username.toLowerCase() === data.username.toLowerCase() && u.id !== id; })) {
      A.toast("اسم المستخدم مستخدم بالفعل", "err"); return;
    }
    if (data.role === "owner") data.perms = PERMS.map(function (p) { return p[0]; });
    var target;
    if (id) {
      target = A.userById(id);
      Object.keys(data).forEach(function (k) { target[k] = data[k]; });
      delete target.password;
    } else {
      data.id = A.uid("u");
      target = data;
      S.db.users.push(target);
    }
    var finish = function () {
      if (newPw && target && target.username) A.closePwReq(target.username);
      A.save();
      A.closeModal();
      A.toast("تم الحفظ", "ok");
      A.render();
    };
    /* a new password is stored as salt + hash, never as text */
    if (newPw) A.setPassword(target, newPw).then(finish); else finish();
  };
  ACT["user-del"] = function (el) {
    var id = el.getAttribute("data-id");
    var u = A.userById(id);
    A.confirm({ title: "حذف مستخدم", text: "متأكد إنك عايز تحذف <b>" + esc(u.name) + "</b>؟ الحساب هيقف عن الدخول على طول.", ok: "حذف" }).then(function (ok) {
      if (!ok) return;
      S.db.users = S.db.users.filter(function (x) { return x.id !== id; });
      A.save();
      A.toast("تم الحذف", "ok");
      A.render();
    });
  };

  /* ---- add warehouse ---- */
  var WH_COLORS = ["#2A5CD6", "#6B5ACD", "#128C9B", "#12885B", "#CF6239", "#D6444B", "#1E45A3", "#0F766E"];
  function whModal(ew) {
    var n = S.db.warehouses.length;
    var code = ew ? ew.code : "WH-" + (n + 1);
    var body = '<form id="wh-form">' +
      '<div class="field"><label>اسم المخزن</label><input class="input" name="name" dir="auto" placeholder="مثال: مخزن المعادي" value="' + esc(ew ? ew.name : "") + '" required></div>' +
      '<div class="field" style="margin-top:12px"><label>الكود</label><input class="input num" name="code" value="' + esc(code) + '"></div>' +
      '<div class="section-title" style="margin:16px 0 8px"><h2>اللون</h2></div>' +
      '<div class="wh-colors">' + WH_COLORS.map(function (c, i) {
        var sel = ew ? ew.color === c : i === 0;
        return '<label class="wh-color' + (sel ? " on" : "") + '" style="background:' + c + ';color:' + c + '">' +
          '<input type="radio" name="whcolor" value="' + c + '"' + (sel ? " checked" : "") + "></label>";
      }).join("") + "</div>" +
      '<div class="notice grey" style="margin-top:16px">' + icon("info") +
      "<div>المخزن الجديد بيبقى لوحده: أصنافه ومشترياته ومبيعاته ومرتجعاته وسجل حركاته وهوالكه وجرده. وبعد ما تحفظ تقدر تروح لشاشة المستخدمين وتخلي أمين المخزن بتاعه يشوفه.</div></div>" +
      "</form>";
    A.openModal({
      title: ew ? "تعديل مخزن" : "إضافة مخزن",
      body: body,
      footer: '<button class="btn primary" data-act="wh-save" data-id="' + (ew ? ew.id : "") + '">حفظ المخزن</button>' +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () {
        document.querySelectorAll("#wh-form .wh-color input").forEach(function (r) {
          r.addEventListener("change", function () {
            document.querySelectorAll("#wh-form .wh-color").forEach(function (l) { l.classList.remove("on"); });
            r.closest(".wh-color").classList.add("on");
          });
        });
      }
    });
  }
  ACT["wh-add"] = function () { whModal(); };
  ACT["wh-edit"] = function (el) { whModal(A.whById(el.getAttribute("data-id"))); };
  ACT["wh-del"] = function (el) {
    var id = el.getAttribute("data-id");
    var w = A.whById(id); if (!w) return;
    var used = S.db.items.some(function (i) { return i.wh === id; }) ||
      S.db.docs.some(function (d) { return d.wh === id; }) ||
      (S.db.counts || []).some(function (c) { return c.wh === id; });
    if (used) { A.toast("المخزن فيه بيانات (أصناف أو حركات أو جرد). لازم يفضى الأول", "err"); return; }
    if (S.db.warehouses.length <= 1) { A.toast("لازم يفضل مخزن واحد على الأقل", "err"); return; }
    A.confirm({ title: "حذف المخزن", text: "هتحذف " + w.name + " نهائيًا. متأكد؟", ok: "حذف" }).then(function (yes) {
      if (!yes) return;
      S.db.warehouses = S.db.warehouses.filter(function (x) { return x.id !== id; });
      S.db.users.forEach(function (u) {
        u.editWhs = (u.editWhs || []).filter(function (x) { return x !== id; });
        u.whs = (u.whs || []).filter(function (x) { return x !== id; });
        if (u.homeWh === id) u.homeWh = null;
      });
      A.save(); A.toast("اتحذف " + w.name, "ok"); A.render();
    });
  };
  ACT["wh-save"] = function (btn) {
    var f = document.getElementById("wh-form");
    var name = f.name.value.trim();
    var eid = btn && btn.getAttribute ? btn.getAttribute("data-id") : "";
    if (!name) { A.toast("اكتب اسم المخزن", "err"); return; }
    if (eid) {
      var ex = A.whById(eid);
      if (S.db.warehouses.some(function (w) { return w.name === name && w.id !== eid; })) { A.toast("فيه مخزن بالاسم ده", "err"); return; }
      var ce = f.querySelector('input[name="whcolor"]:checked');
      ex.name = name; ex.short = name.replace(/^مخزن\s*/, ""); ex.code = (f.code.value || "").trim() || ex.code;
      if (ce) ex.color = ce.value;
      A.save(); A.closeModal(); A.toast("اتحفظ التعديل", "ok"); A.render(); return;
    }
    var dup = S.db.warehouses.filter(function (w) { return w.name === name; })[0];
    if (dup) { A.toast("فيه مخزن بالاسم ده", "err"); return; }
    var code = (f.code.value || "").trim() || ("WH-" + (S.db.warehouses.length + 1));
    var cEl = f.querySelector('input[name="whcolor"]:checked');
    var color = cEl ? cEl.value : WH_COLORS[0];
    var id = A.uid("w");
    S.db.warehouses.push({ id: id, name: name, short: name.replace(/^مخزن\s*/, ""), color: color, code: code });
    S.db.users.forEach(function (u) {
      if (u.role === "owner") {
        u.editWhs = (u.editWhs || []).concat([id]);
        u.whs = (u.whs || []).concat([id]);
      }
    });
    A.save();
    A.closeModal();
    A.toast("اتضاف " + name, "ok");
    A.go("#/wh/" + id + "?tab=items");
  };

  /* display + print settings */
  var LIST_FIELDS = [["barcode", "الباركود"], ["code", "الكود"], ["units", "كرتونة · علبة · قطعة"], ["qty", "الكمية بالقطعة"], ["prod", "تاريخ الإنتاج"], ["exp", "تاريخ الانتهاء"], ["status", "الحالة والتنبيه"], ["cat", "التصنيف"]];
  var PRINT_FIELDS = [["org", "اسم المؤسسة والترويسة"], ["docno", "كود الفاتورة"], ["wh", "اسم المخزن"], ["party", "العميل / المورد"], ["date", "تاريخ الفاتورة"], ["name", "اسم الصنف"], ["code", "الكود"], ["barcode", "الباركود"], ["dates", "الإنتاج والانتهاء"], ["qty", "الكمية بالقطعة"], ["units", "كرتونة · علبة · قطعة"], ["sign", "خطوط التوقيع"]];

  function getDisplay() {
    if (!S.db.settings.display) {
      S.db.settings.display = {
        list: { barcode: true, code: true, units: true, qty: true, prod: true, exp: true, status: true, cat: false },
        print: { org: true, docno: true, wh: true, party: true, date: true, name: true, code: true, barcode: true, dates: true, qty: true, units: true, sign: true }
      };
      A.save();
    }
    return S.db.settings.display;
  }

  function displayView() {
    var d = getDisplay();
    var html = '<div class="tabs-row"><h2>العرض والطباعة</h2><span class="spacer"></span><span class="small muted">بيتحفظ تلقائي</span></div>';
    var ex = A.expiryLimits();
    var tones = ["c-lime", "c-orange", "c-deep", "c-red"];
    html += '<div class="card pad" style="margin-bottom:14px"><div class="exp-head"><b>تواريخ الصلاحية</b><span class="small muted">التنبيه واللون</span></div>' +
      '<div class="exp-two">' +
        '<label class="exp-field"><span>التنبيه يبدأ قبل الانتهاء بـ</span>' +
          '<span class="exp-cell"><input class="input num exp-in" type="number" min="1" inputmode="numeric" data-chg="expwarn" value="' + A.expiryWarnDays() + '"><span class="exp-u">يوم</span></span></label>' +
        '<label class="exp-field"><span>لون تاريخ الانتهاء</span>' +
          '<span class="exp-cell exp-color-cell"><input type="color" class="exp-color" data-chg="expcolor" value="' + A.expiryColor() + '"><b class="num" dir="ltr" style="color:' + A.expiryColor() + ';unicode-bidi:isolate">' + A.expiryColor().toUpperCase() + '</b></span></label>' +
      "</div>" +
      '<div class="small muted" style="margin-top:8px">أي صنف باقي له ' + A.expiryWarnDays() + ' يوم أو أقل يظهر تاريخه باللون اللي تختاره.</div></div>';
    html += '<div class="card pad" style="margin-bottom:14px"><div class="exp-head"><b>حدود الصلاحية</b><span class="small muted">بالأيام</span></div><div class="exp-row">' +
      ex.map(function (v, i) {
        return '<div class="exp-cell ' + (tones[i] || "c-red") + '"><span class="exp-dot"></span>' +
          '<input class="input num exp-in" type="number" min="1" inputmode="numeric" data-chg="exp" data-i="' + i + '" value="' + v + '">' +
          '<span class="exp-u">يوم</span></div>';
      }).join("") + "</div></div>";
    html += '<div class="two-col">';
    html += '<div class="card"><div class="card-head"><h2>كارت الصنف في القائمة</h2><span class="spacer"></span>' + icon("grid", "muted") + "</div>" +
      '<div class="card-body"><div class="perm-grid">' + LIST_FIELDS.map(function (f) {
        var on = d.list[f[0]] !== false;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" data-act="toggle-field" data-scope="list" data-key="' + f[0] + '"' + (on ? " checked" : "") + ">" + f[1] + "</label>";
      }).join("") + "</div></div></div>";
    html += '<div class="card"><div class="card-head"><h2>ورقة الطباعة</h2><span class="spacer"></span>' + icon("receipt", "muted") + "</div>" +
      '<div class="card-body"><div class="perm-grid">' + PRINT_FIELDS.map(function (f) {
        var on = d.print[f[0]] !== false;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" data-act="toggle-field" data-scope="print" data-key="' + f[0] + '"' + (on ? " checked" : "") + ">" + f[1] + "</label>";
      }).join("") + "</div></div></div>";
    html += "</div>";
    html += '<div class="notice grey" style="margin-top:14px">' + icon("info") +
      "<div>دي إعدادات للعرض والطباعة بس، مش بتأثر على البيانات. أي حقل تشيله بيختفي من الشاشة أو من الورقة المطبوعة.</div></div>";
    return html;
  }
  document.addEventListener("change", function (e) {
    var w = e.target.closest ? e.target.closest('[data-chg="expwarn"]') : null;
    if (w) {
      var n = parseInt(w.value, 10);
      S.db.settings.expiryWarnDays = isNaN(n) || n < 1 ? 30 : n;
      A.save(); A.toast("اتحفظ عدد أيام التنبيه", "ok"); A.render();
      return;
    }
    var c = e.target.closest ? e.target.closest('[data-chg="expcolor"]') : null;
    if (c) {
      var v = String(c.value || "").trim();
      if (/^#[0-9A-Fa-f]{6}$/.test(v)) S.db.settings.expiryColor = v;
      A.save(); A.toast("اتحفظ لون تاريخ الانتهاء", "ok"); A.render();
      return;
    }
    var t = e.target.closest ? e.target.closest('[data-chg="exp"]') : null;
    if (!t) return;
    var arr = A.expiryLimits().slice();
    arr[parseInt(t.getAttribute("data-i"), 10)] = parseInt(t.value, 10) || 1;
    arr.sort(function (a, b) { return b - a; });
    S.db.settings.expiry = arr; A.save(); A.toast("اتحفظت حدود الصلاحية", "ok"); A.render();
  });
  ACT["toggle-field"] = function (el) {
    var d = getDisplay();
    var scope = el.getAttribute("data-scope"), key = el.getAttribute("data-key");
    d[scope][key] = el.checked;
    el.closest(".check").classList.toggle("on", el.checked);
    A.save();
    A.toast("تم الحفظ", "ok");
  };
  window.__display = getDisplay;

  function backupView() {
    var items = S.db.items.length, docs = S.db.docs.length;
    var html = '<div class="tabs-row"><h2>النسخة الاحتياطية</h2></div>';
    html += '<div class="card pad"><div class="dl"><dt>الأصناف</dt><dd class="num">' + fmt(items) + "</dd>" +
      "<dt>الحركات</dt><dd class=\"num\">" + fmt(docs) + "</dd>" +
      "<dt>المستخدمون</dt><dd class=\"num\">" + fmt(S.db.users.length) + "</dd>" +
      "<dt>المخازن</dt><dd class=\"num\">" + fmt(S.db.warehouses.length) + "</dd></div>" +
      '<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">' +
        '<button class="btn primary" data-act="export-backup">' + icon("download") + "تنزيل نسخة</button>" +
        '<label class="btn" style="position:relative;overflow:hidden">' + icon("upload") + "استرجاع نسخة" +
          '<input type="file" accept="application/json" data-act="import-backup" style="position:absolute;inset:0;opacity:0"></label>' +
        '<button class="btn danger" data-act="reset-demo">' + icon("trash") + "إرجاع البيانات التجريبية</button>" +
      "</div></div>";
    html += (window.__zeroCard ? window.__zeroCard() : "");
    html += '<div class="notice grey" style="margin-top:14px">' + icon("info") +
      "<div>البيانات محفوظة على الجهاز ده. النسخة الاحتياطية بتنزّل ملف تقدر ترجعه في أي وقت.</div></div>";
    return html;
  }
  ACT["export-backup"] = function () {
    var blob = new Blob([JSON.stringify(S.db, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "makhzan-backup-" + A.todayISO() + ".json";
    a.click();
    A.toast("تم تنزيل النسخة", "ok");
  };
  ACT["import-backup"] = function (el) {
    var file = el.files && el.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data.items || !data.docs) throw new Error("bad");
        S.db = data;
        A.save(); A.invalidate();
        A.toast("تم استرجاع النسخة", "ok");
        A.go("#/");
      } catch (e) { A.toast("الملف مش صالح", "err"); }
    };
    reader.readAsText(file);
  };
  ACT["reset-demo"] = function () {
    A.confirm({ title: "إرجاع البيانات التجريبية", text: "هيتم مسح كل التعديلات اللي عملتها وترجع بيانات العرض الأصلية. متأكد؟", ok: "إرجاع" }).then(function (ok) {
      if (!ok) return;
      S.db = window.buildSeed();
      A.save(); A.invalidate();
      A.toast("رجعت البيانات التجريبية", "ok");
      A.go("#/");
    });
  };

  /* ---------- one sheet definition shared by print + screen ---------- */
  /* عامل المخزن اللي اسمه بيتطبع على إذن الصرف: محمد كمال على مخزن البلاستيك (كلام أ. محمد)،
     ولو مخزن تاني من غير اسم معروف بنكتب اللي سجّل الحركة */
  var WH_WORKER = { wplastic: "محمد كمال" };
  function signLines(doc) {
    if (doc.type === "sale") {
      var who = WH_WORKER[doc.wh] || doc.by || "";
      return ["أمين المخزن" + (who ? ": <b>" + esc(who) + "</b>" : ""), "المراجع", "المستلم"];
    }
    return ["أمين المخازن", "المراجع", "المستلم"];
  }
  A.docSheet = function (doc) {
    var d = getDisplay().print;
    var show = function (k) { return d[k] !== false; };
    var dwh = A.whById(doc.wh);
    var totQty = doc.lines.reduce(function (x, l) { return x + l.qty; }, 0);
    /* تسوية الجرد: كل سطر ليه اتجاه (زيادة + / عجز -)، فبنطبع الإشارة والإجمالي صافي */
    var isAdj = doc.type === "adjust";
    var sgn = function (l) { return (isAdj && l.dir < 0) ? -1 : 1; };
    var netQty = doc.lines.reduce(function (x, l) { return x + sgn(l) * l.qty; }, 0);
    var signedQty = function (n) { return (n < 0 ? "-" : "+") + fmt(Math.abs(n)); };
    /* إذن الصرف (صادر): العناوين بتتقري «من المخازن / إلى»، والخانات دي بتتطبع بلون البرنامج */
    var isSale = doc.type === "sale";
    var blocks = [];
    var whIds = [];
    doc.lines.forEach(function (l) { var w0 = A.lineWh(doc, l); if (whIds.indexOf(w0) === -1) whIds.push(w0); });
    var multiWh = whIds.length > 1;

    if (doc.type === "transfer" || doc.type === "transfer_out" || doc.type === "transfer_in") {
      /* a transfer always names both sides the same way: من مخزن / إلى مخزن */
      var srcWh = doc.type === "transfer_in" ? doc.party : doc.wh;
      var dstWh = doc.type === "transfer_in" ? doc.wh : doc.party;
      var nm = function (id) { var w = A.whById(id); return w ? w.name : (A.partyName(doc) || "—"); };
      blocks.push(["من مخزن", nm(srcWh)]);
      blocks.push(["إلى مخزن", nm(dstWh)]);
    } else {
      if (!multiWh && show("wh")) blocks.push([isSale ? "من المخازن" : "المخزن", dwh ? dwh.name : "—", isSale]);
      if (A.docHasParty(doc) && show("party")) blocks.push([isSale ? "إلى" : A.partyLabel(doc), A.partyName(doc), isSale]);
    }
    if (doc.type === "transfer") blocks.push(["الحالة", trLabel(doc.trStatus)]);
    if (doc.srcDoc) blocks.push(["من إذن صرف", doc.srcNo || doc.srcDoc, false]);
    if (show("date")) blocks.push(["التاريخ", A.plainWhen(doc), isSale]);
    blocks.push(["عدد الأصناف", fmt(doc.lines.length) + " صنف", isSale]);
    blocks.push(isAdj ? ["صافي القطع", signedQty(netQty) + " قطعة"] : ["إجمالي القطع", fmt(totQty) + " قطعة", isSale]);

    var anyBatch = doc.lines.some(function (l) { var it0 = A.itemById(l.item); return !!((l.batch || (it0 && it0.batch))); });
    var cols = ["#"];
    if (show("name")) cols.push("اسم الصنف");
    cols.push("باركود الصنف");
    cols.push("تاريخ الانتهاء");
    /* إجمالي قطع السطر الأول، وبعده التفصيل (كرتونة / علبة / قطعة) */
    cols.push("الكمية (قطعة)");
    cols.push("كرتونة");
    cols.push("علبة");
    cols.push("قطعة");
    cols.push("التنبيه");

    /* الباركود: باركود الصنف نفسه؛ لو الخانة فاضية بنقرا الرقم اللي هو كاتبه في آخر اسم الصنف.
       مش بنستخدم كود البرنامج، ومش بنغيّر أي بيانات. */
    var barcodeOf = function (it) {
      if (!it) return "";
      if (it.barcode) return it.barcode;
      var m = String(it.name || "").match(/(\d{3,})\s*$/);
      return m ? m[1] : "";
    };
    /* تاريخ الانتهاء: تاريخ السطر لو محفوظ، وإلا تاريخ الباتش اللي الحركة شايلاه، وإلا تاريخ الصنف */
    var expCache = {};
    var expOf = function (l, it) {
      if (l && l.pexp) return l.pexp;
      if (l && l.batch) {
        var k = l.item + "|" + A.lineWh(doc, l);
        if (!(k in expCache)) {
          var b = A.batchInfo(l.item, A.lineWh(doc, l)).filter(function (x) { return x.batch === l.batch; })[0];
          expCache[k] = (b && b.pexp) || "";
        }
        if (expCache[k]) return expCache[k];
      }
      return (it && it.exp) || "";
    };
    var rowOf = function (l, i) {
      var it = A.itemById(l.item);
      var u = it ? A.uomOf(it) : { on: false, ppu: 1, label: function () { return "قطعة"; } };
      var uq = u.on ? (l.uq != null ? l.uq : l.qty / u.ppu) : l.qty;
      var cells = ["<td class='c n'>" + (i + 1) + "</td>"];
      if (show("name")) cells.push("<td class='nm'>" + esc(it ? it.name : "—") + "</td>");
      cells.push("<td class='c n'>" + esc(barcodeOf(it)) + "</td>");
      var expv = expOf(l, it);
      cells.push("<td class='c n'>" + esc(expv ? A.fmtDate(expv) : "") + "</td>");
      var br = (it && it.ppb && it.bpc) ? A.parts(it, l.qty) : { cartons: 0, boxes: 0, pieces: l.qty };
      var qtyCell = "<td class='c n b'>" + fmt(l.qty) + "</td>";
      if (isAdj) qtyCell = "<td class='c n b'><span dir='ltr' style='unicode-bidi:isolate'>" + signedQty(sgn(l) * l.qty) + "</span> " + (sgn(l) < 0 ? "عجز" : "زيادة") + "</td>";
      cells.push(qtyCell);
      cells.push("<td class='c n'>" + fmt(br.cartons) + "</td>");
      cells.push("<td class='c n'>" + fmt(br.boxes) + "</td>");
      cells.push("<td class='c n b'>" + fmt(br.pieces) + "</td>");
      /* عمود التنبيه: نفس كلام لوحة التحكم (باقي كام يوم / منتهي) بدل رقم الحد الأدنى */
      var expLbl = "—";
      if (expv) { var exv = A.expState({ exp: expv }); expLbl = exv.label; }
      cells.push("<td class='c n'>" + esc(expLbl) + "</td>");
      return "<tr>" + cells.join("") + "</tr>";
    };

    var rows = doc.lines.map(rowOf);
    /* a voucher that touches more than one warehouse prints one table per warehouse, each with its name */
    var groups = null;
    if (multiWh) {
      groups = whIds.map(function (id) {
        var gl = doc.lines.filter(function (l) { return A.lineWh(doc, l) === id; });
        return { title: (A.whById(id) || {}).name || "—", rows: gl.map(function (l, k) { return rowOf(l, k); }) };
      });
    }

    return {
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: '<img class="inv-logo-img" src="logo-mark.png" alt="">',
      title: A.docLabel(doc), codeLabel: "كود " + A.docLabel(doc), code: A.docNo(doc),
      blocks: blocks.map(function (b) { return [b[0], esc(b[1]), !!b[2]]; }),
      note: doc.note ? esc(doc.note) : "",
      cols: cols, rows: rows, groups: groups, total: isAdj ? ("صافي " + signedQty(netQty) + " قطعة") : (fmt(totQty) + " قطعة"),
      sign: show("sign") ? signLines(doc) : [],
      footLine: esc(S.db.org.name) + " · " + A.docNo(doc) + " · " + A.plainWhen(doc) + (doc.by ? " · " + esc(doc.by) : ""),
      perPage: 999
    };
  };

  function docCanCancel(doc) {
    return doc && !doc.cancelled && ["sale", "ret_supplier", "ret_customer"].indexOf(doc.type) < 0;
  }

  /* ---------- full-screen invoice (same sheet as the paper) ---------- */
  V.doc = function (r) {
    var id = r.parts[1] || "";
    var doc = S.db.docs.filter(function (x) { return x.id === id; })[0];
    if (!doc) { needAll(); return { html: A.shell("\u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f", "", denied("\u0627\u0644\u062d\u0631\u0643\u0629 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629")) }; }
    var m = A.docMeta(doc.type);
    var inner = (doc.cancelled ? '<div class="notice grey" style="margin-bottom:10px">' + icon("info") + '<div>\u0645\u0644\u063a\u064a \u00b7 ' + esc(doc.cancelReason || "") + (doc.cancelledBy ? " \u00b7 " + esc(doc.cancelledBy) : "") + "</div></div>" : "") +
      '<div class="doc-screen"><style>' + window.PS.css(false) + "</style>" + window.PS.body(A.docSheet(doc)) + "</div>";
    var actions = '<a class="btn primary" href="#/print/doc/' + doc.id + '">' + icon("receipt") + "\u0637\u0628\u0627\u0639\u0629</a>" +
      (doc.type === "sale" ? '<a class="btn" href="#/new-doc/ret_customer?from=' + doc.id + '">' + icon("ret") + "مرتجع</a>" : "") +
      ((doc.type === "purchase" && A.canEdit("purchases")) || (doc.type === "sale" && A.canEdit("sales"))
        ? (!doc.cancelled && A.canEditWh(doc.wh)
          ? '<a class="btn" href="#/new-doc/' + doc.type + '?wh=' + doc.wh + '&edit=' + doc.id + '">' + icon("edit") + "تعديل</a>"
          : "")
        : "") +
      (S.user && S.user.role === "owner" && docCanCancel(doc)
        ? '<button class="btn danger" data-act="doc-cancel" data-id="' + doc.id + '">إلغاء</button>'
        : "") +
      (S.user && S.user.role === "owner" && doc.cancelled
        ? '<button class="btn danger" data-act="doc-delete" data-id="' + doc.id + '">حذف نهائي</button>'
        : "");
    return { html: A.shell(A.docLabel(doc) + " \u00b7 " + A.docNo(doc), A.docLabel(doc), inner, { actions: actions }) };
  };

  ACT["doc-cancel"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0644\u0644\u0645\u0627\u0644\u0643 \u0628\u0633", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!docCanCancel(doc)) return;
    A.openModal({
      title: "\u0625\u0644\u063a\u0627\u0621 " + A.docNo(doc),
      body: '<div class="notice grey" style="margin-bottom:12px">' + icon("info") +
        '<div>\u0627\u0644\u0631\u0642\u0645 \u0641\u0636\u0644 \u0645\u062d\u062c\u0648\u0632 \u0648\u0627\u0644\u0645\u0633\u062a\u0646\u062f \u0641\u0636\u0644 \u0641\u064a \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0628\u0639\u0644\u0627\u0645\u0629 \u00ab\u0645\u0644\u063a\u064a\u00bb\u060c \u0648\u0627\u0644\u0643\u0645\u064a\u0629 \u062a\u0631\u062c\u0639 \u0644\u0644\u0645\u062e\u0632\u0648\u0646.</div></div>' +
        '<form id="cancel-form"><div class="field"><label>\u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063a\u0627\u0621</label><input class="input" name="reason" required autofocus placeholder="\u0645\u062b\u0627\u0644: \u062e\u0637\u0623 \u0641\u064a \u0627\u0644\u0643\u0645\u064a\u0629"></div></form>',
      footer: '<button class="btn danger" data-act="doc-cancel-do" data-id="' + doc.id + '">\u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0625\u0644\u063a\u0627\u0621</button>' +
        '<button class="btn ghost" data-act="modal-close">\u0631\u062c\u0648\u0639</button>'
    });
  };
  ACT["doc-cancel-do"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0644\u0644\u0645\u0627\u0644\u0643 \u0628\u0633", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!docCanCancel(doc)) return;
    var f = document.getElementById("cancel-form");
    var reason = f && f.reason ? String(f.reason.value || "").trim() : "";
    if (!reason) { A.toast("\u0627\u0643\u062a\u0628 \u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063a\u0627\u0621", "err"); return; }
    doc.cancelled = true;
    doc.cancelReason = reason;
    doc.cancelledBy = S.user.name;
    doc.cancelledAt = A.todayISO();
    A.save(); if (A.invalidate) A.invalidate();
    A.closeModal();
    A.toast("\u0627\u062a\u0644\u063a\u0649 " + A.docNo(doc) + " \u0648\u0627\u0644\u0643\u0645\u064a\u0629 \u0631\u062c\u0639\u062a", "ok");
    A.render();
  };

  /* حذف نهائي: للمالك بس، وللمستند الملغي بس. الرقم بيفضل محجوز (doc_seq ما بيتلمسش)
     والكمية أصلاً رجعت وقت الإلغاء، فالحذف مش بيغيّر أي رصيد */
  ACT["doc-delete"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("الحذف النهائي للمالك بس", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!doc) return;
    if (!doc.cancelled) { A.toast("الحذف النهائي للمستندات الملغية بس — الغي المستند الأول", "err"); return; }
    A.openModal({
      title: "حذف نهائي · " + A.docNo(doc),
      body: '<div class="notice grey" style="margin-bottom:12px">' + icon("info") +
        "<div>المستند هيتشال من كل القوائم نهائي ومش هينفع ترجعه من البرنامج. رقمه " + esc(A.docNo(doc)) +
        " فضل محجوز ومش هيتوزّع لمستند تاني. الكمية رجعت للمخزون وقت الإلغاء، فالحذف مش هيغيّر أي رصيد.</div></div>" +
        '<div class="small muted">لو محتاج ترجع المستند بعدين، اعمل نسخة احتياطية من الإعدادات قبل الحذف.</div>',
      footer: '<button class="btn danger" data-act="doc-delete-do" data-id="' + doc.id + '">امسح نهائي</button>' +
        '<button class="btn ghost" data-act="modal-close">رجوع</button>'
    });
  };
  ACT["doc-delete-do"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("الحذف النهائي للمالك بس", "err"); return; }
    var id = el.getAttribute("data-id"), at = -1;
    S.db.docs.forEach(function (d, ix) { if (d.id === id) at = ix; });
    if (at < 0) return;
    var doc = S.db.docs[at];
    if (!doc.cancelled) { A.toast("الحذف النهائي للمستندات الملغية بس", "err"); return; }
    var no = A.docNo(doc), wh = doc.wh || "";
    S.db.docs.splice(at, 1);
    A.save(); if (A.invalidate) A.invalidate();
    A.closeModal();
    A.toast("اتمسح نهائي · " + no, "ok");
    A.go(wh ? "#/wh/" + wh + "?tab=moves" : "#/movements");
  };
  /* طباعة الجرد: نفس ورقة فواتير المشتريات، بنفس الفلاتر اللي على الشاشة */
  ACT["count-print"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    var w = A.whById(c.wh);
    var qRaw = String(cQ || ""), q = qRaw.trim();
    var qTok = q ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    var lines = (c.lines || []).filter(function (l) {
      var it = A.itemById(l.item) || {};
      if (cCat && !A.catPass(it, cCat)) return false;
      var sysQty = Number(l.sys || 0);
      if (cStock === "has" && !(sysQty > 0)) return false;
      if (cStock === "zero" && sysQty > 0) return false;
      if (!qTok.length) return true;
      var hay = ((it.name || "") + " " + (it.code || "") + " " + (it.barcode || "") + " " + (it.cat || "")).toLowerCase();
      return qTok.every(function (t) { return hay.indexOf(t) > -1; });
    });
    if (!lines.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var st = countStats(c);
    var tSys = 0, tAct = 0, tDiff = 0, tC = 0, tB = 0, tP = 0;
    var rows = lines.map(function (l, i) {
      var it = A.itemById(l.item) || { name: "—" };
      var d = countDiff(l);
      var act = l.act === null || l.act === undefined ? null : Number(l.act) || 0;
      var pr = A.parts(it, act === null ? 0 : act);
      tSys += Number(l.sys || 0);
      if (act !== null) { tAct += act; tC += pr.cartons; tB += pr.boxes; tP += pr.pieces; }
      if (d !== null) tDiff += d;
      return "<tr>" +
        "<td class='c n'>" + (i + 1) + "</td>" +
        "<td class='nm'>" + esc(it.name) + "</td>" +
        "<td class='c n'>" + esc(it.code || "—") + "</td>" +
        "<td class='c n'>" + esc(it.barcode || "—") + "</td>" +
        "<td class='c'>" + (it.prod ? A.fmtDateShort(it.prod) : "—") + "</td>" +
        "<td class='c'>" + (it.exp ? A.fmtDateShort(it.exp) : "—") + "</td>" +
        "<td class='c b'>" + fmt(l.sys || 0) + "</td>" +
        "<td class='c b'>" + (act === null ? "—" : fmt(act)) + "</td>" +
        "<td class='c b'>" + diffText(d) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.cartons)) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.boxes)) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.pieces)) + "</td>" +
        "</tr>";
    });
    rows.push("<tr><td class='b' colspan='6'>الإجمالي · " + fmt(lines.length) + " صنف</td>" +
      "<td class='c b'>" + fmt(tSys) + "</td><td class='c b'>" + (tAct ? fmt(tAct) : "—") + "</td><td class='c b'>" + diffText(tDiff) + "</td>" +
      "<td class='c b'>" + fmt(tC) + "</td><td class='c b'>" + fmt(tB) + "</td><td class='c b'>" + fmt(tP) + "</td></tr>");
    var filt = [];
    if (cCat) filt.push("الفئة: " + cCat);
    if (cStock === "has") filt.push("الرصيد: اللي عليه رصيد");
    else if (cStock === "zero") filt.push("الرصيد: بدون رصيد");
    if (q) filt.push("بحث: " + q);
    window.PS.print({
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: window.PS ? window.PS.logoImg() : "",
      title: "جرد رقم " + c.no, codeLabel: "المخزن", code: esc(w ? w.name : ""),
      blocks: [["المخزن", esc(w ? w.name : "")], ["التاريخ", A.fmtDate(c.date) + " · " + A.fmtClock()], ["عدد الأصناف", fmt(lines.length) + " صنف"],
        ["زيادة", fmt(st.plus) + " قطعة"], ["عجز", fmt(st.minus) + " قطعة"], ["صافي الفرق", diffText(st.net) + " قطعة"]],
      cols: ["#", "الصنف", "الكود", "الباركود", "الإنتاج", "الانتهاء", "النظام", "الفعلي", "الفرق", "كرتونة", "علبة", "قطعة"],
      rows: rows, total: "صافي الفرق " + diffText(st.net) + " قطعة",
      footLine: esc(S.db.org.name) + " · جرد رقم " + c.no + " · " + A.fmtDate(c.date) + " · " + A.fmtClock(),
      landscape: true, perPage: 18
    });
  };

  /* ---------------- print ---------------- */
  V.print = function (r) {
    var what = r.parts[1] || "item";
    var id = r.parts[2] || "";
    var d = getDisplay().print;
    var body = "";
    if (what === "item") {
      var it = A.itemById(id);
      if (!it) return { html: A.shell("غير موجود", "", denied("الصنف مش موجود")) };
      var qty = A.itemStock(it);
      var p = A.parts(it, qty);
      body = '<div class="print-sheet">' +
        (d.org ? '<div class="print-head"><div class="print-logo"><img class="print-logo-img" src="logo-mark.png" alt=""></div><div><b>' + esc(S.db.org.name) + "</b><span>" + esc(S.db.org.sub) + "</span></div>" +
          '<div class="print-meta">' + A.fmtDate(A.todayISO()) + "</div></div>" : "") +
        '<h2 class="print-title">بطاقة صنف</h2>' +
        '<table class="print-table">' +
        (d.barcode ? "<tr><th>الباركود</th><td>" + window.Barcode.block(it.barcode) + "</td></tr>" : "") +
        (d.code ? '<tr><th>كود الصنف</th><td class="num big">' + esc(it.code) + bchip(it) + "</td></tr>" : "") +
        (d.name ? "<tr><th>اسم الصنف</th><td class=\"big\">" + esc(it.name) + "</td></tr>" : "") +
        (d.qty ? '<tr><th>الكمية بالقطعة</th><td class="num big">' + fmt(qty) + "</td></tr>" : "") +
        (d.dates ? "<tr><th>تاريخ الإنتاج</th><td class=\"num\">" + A.fmtDate(it.prod) + "</td></tr>" +
          "<tr><th>تاريخ الانتهاء</th><td class=\"num\">" + A.expDate(it, 1) + "</td></tr>" : "") +
        (d.wh ? "<tr><th>المخزن</th><td>" + esc(A.whById(it.wh).name) + "</td></tr>" : "") +
        "</table>" +
        (d.units ? '<div class="print-units"><div><span>ر</span><b class="num">' + fmt(p.cartons) + "</b><i>كرتونة</i></div>" +
          "<div><span>ع</span><b class=\"num\">" + fmt(p.boxes) + "</b><i>علبة</i></div>" +
          "<div><span>ق</span><b class=\"num\">" + fmt(p.pieces) + "</b><i>قطعة</i></div></div>" : "") +
        (d.sign ? '<div class="print-sign"><div>أمين المخزن</div><div>المراجع</div></div>' : "") +
        "</div>";
    } else if (what === "doc") {
      var doc0 = S.db.docs.filter(function (x) { return x.id === id; })[0];
      if (!doc0) { needAll(); return { html: A.shell("\u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f", "", denied("\u0627\u0644\u062d\u0631\u0643\u0629 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629")) }; }
      body = "<style>" + window.PS.css(false) + "</style>" + window.PS.body(A.docSheet(doc0));
    } else {
      var w = A.whById(id) || S.db.warehouses[0];
      var items = A.whItems(w.id).filter(function (i) { return i.kind === (r.q.kind === "raw" ? "raw" : "final"); });
      body = '<div class="print-sheet">' +
        (d.org ? '<div class="print-head"><div class="print-logo"><img class="print-logo-img" src="logo-mark.png" alt=""></div><div><b>' + esc(S.db.org.name) + "</b><span>" + esc(S.db.org.sub) + "</span></div>" +
          '<div class="print-meta">' + A.fmtDate(A.todayISO()) + "</div></div>" : "") +
        '<h2 class="print-title">' + esc(w.name) + " · " + (r.q.kind === "raw" ? "مواد خام" : "منتج نهائي") + "</h2>" +
        '<table class="print-table print-list"><thead><tr>' +
        (d.barcode ? "<th>الباركود</th>" : "") + (d.code ? "<th>الكود</th>" : "") + (d.name ? "<th>الصنف</th>" : "") +
        "<th>الكمية</th>" + (d.dates ? "<th>الإنتاج</th><th>الانتهاء</th>" : "") + "</tr></thead><tbody>" +
        items.map(function (i) {
          var q = A.itemStock(i);
          return "<tr>" + (d.barcode ? '<td class="num tiny">' + esc(i.barcode) + "</td>" : "") +
            (d.code ? '<td class="num">' + esc(i.code) + bchip(i) + "</td>" : "") +
            (d.name ? "<td>" + esc(i.name) + "</td>" : "") +
            '<td class="num"><b>' + fmt(q) + "</b><br><span class=\"tiny muted\">" + A.qtyWords(i, q) + "</span></td>" +
            (d.dates ? '<td class="num tiny">' + A.fmtDateShort(i.prod) + '</td><td class="num tiny">' + A.expDate(i) + "</td>" : "") +
            "</tr>";
        }).join("") + "</tbody></table>" +
        (d.sign ? '<div class="print-sign"><div>أمين المخزن</div><div>المراجع</div></div>' : "") +
        "</div>";
    }
    var bar = '<div class="print-bar no-print"><button type="button" class="btn ghost" data-act="go-back">' + icon("arrowRight") + "رجوع</button>" +
      '<span class="spacer" style="flex:1"></span>' +
      '<button class="btn primary" data-act="do-print">' + icon("receipt") + "طباعة</button></div>";
    return {
      html: '<div class="print-view">' + bar + body + "</div>",
      after: function () {
        /* مستند لسه ماخدش رقم: بنجيبله رقمه من السيرفر الأول، وبعدين نعيد الرسم ونطبع */
        var dd = what === "doc" ? S.db.docs.filter(function (x) { return x.id === id; })[0] : null;
        if (dd && (dd.no === null || dd.no === undefined) && window.CloudSync && CloudSync.assignNo) {
          A.toast("بنجيب رقم المستند قبل الطباعة...", "ok");
          CloudSync.assignNo(dd.id).then(function () { A.save(); A.render(); })
            .catch(function () { setTimeout(function () { window.print(); }, 350); });
          return;
        }
        setTimeout(function () { window.print(); }, 350);
      }
    };
  };
  ACT["do-print"] = function () { window.print(); };

  /* ---------------- وارد الإنتاج ---------------- */
  ACT["prod-in"] = function () {
    var items = S.db.items.filter(function (i) { return i.wh !== "wprod" && i.kind !== "raw"; });
    var seen = {}, opts = "";
    items.forEach(function (i) {
      if (seen[i.code]) return; seen[i.code] = 1;
      opts += '<option value="' + esc(i.code) + '">' + esc(i.name) + " · " + esc(i.code) + "</option>";
    });
    A.openModal({
      title: "وارد من التصنيع",
      body: '<form id="prodin-form"><div class="field"><label>الصنف</label><select class="select" name="code">' + opts + "</select></div>" +
        '<div class="field" style="margin-top:12px"><label>الكمية بالقطعة</label><input class="input num" name="qty" type="number" min="1" placeholder="0"></div>' +
        '<div class="field" style="margin-top:12px"><label>رقم الباتش</label><input class="input num" name="batch" type="text" placeholder="رقم الباتش · اختياري" autocomplete="off"></div>' +
        '<div class="field" style="margin-top:12px"><label>تاريخ الإنتاج</label>' + A.dateField('name="pdate"', "") + '</div>' +
        '<div class="field" style="margin-top:12px"><label>تاريخ الانتهاء</label>' + A.dateField('name="pexp"', "") + '</div></form>',
      footer: '<button class="btn primary" data-act="prod-in-save">حفظ</button><button class="btn" data-act="prod-in-new">' + icon("plus") + 'صنف جديد</button><button class="btn ghost" data-act="modal-close">إلغاء</button>'
    });
  };
  ACT["prod-in-new"] = function () {
    A.closeModal();
    window.__itemQuick("wprod", function (id) {
      var it = A.itemById(id);
      if (!it) return;
      ACT["prod-in"]();
      setTimeout(function () {
        var f = document.getElementById("prodin-form");
        if (!f) return;
        var opt = document.createElement("option");
        opt.value = it.code;
        opt.textContent = it.name + " · " + it.code;
        opt.selected = true;
        f.code.appendChild(opt);
        if (f.qty) f.qty.focus();
      }, 80);
    });
  };
  ACT["prod-in-save"] = async function () {
    var f = document.getElementById("prodin-form");
    var code = f.code.value, qty = parseInt(f.qty.value, 10);
    var batch = f.batch ? String(f.batch.value || "").trim() : "";
    var pdate = f.pdate ? String(f.pdate.value || "").trim() : "";
    var pexp = f.pexp ? String(f.pexp.value || "").trim() : "";
    if (!qty || qty < 1) { A.toast("اكتب كمية صحيحة", "err"); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pdate)) { A.toast("اكتب تاريخ الإنتاج", "err"); return; }
    if (pexp && !/^\d{4}-\d{2}-\d{2}$/.test(pexp)) { A.toast("تاريخ الانتهاء مش مظبوط", "err"); return; }
    var src = S.db.items.filter(function (i) { return i.code === code && i.wh !== "wprod"; })[0];
    if (!src) { A.toast("الصنف مش موجود", "err"); return; }
    var target = S.db.items.filter(function (i) { return i.code === code && i.wh === "wprod"; })[0];
    if (!target) {
      target = JSON.parse(JSON.stringify(src));
      target.id = A.uid("itP");
      target.wh = "wprod";
      S.db.items.push(target);
    }
    if (batch) target.batch = batch;
    target.prod = pdate;
    if (pexp) target.exp = pexp;
    S.db.docs.push({ id: A.uid("dP"), at: A.nowStamp(), type: "adjust", no: (await A.assignNo("adjust", "wprod")) || null, wh: "wprod", party: null, date: pdate, note: "وارد من التصنيع", by: S.user.name, lines: [{ item: target.id, qty: qty, dir: 1, batch: batch || target.batch || "", pdate: pdate, pexp: pexp || "" }] });
    A.invalidate();
    A.save();
    A.closeModal();
    A.toast("اتسجل الوارد", "ok");
    A.go("#/wh/wprod?tab=in");
  };

  /* ---------------- تحويلات الإنتاج ---------------- */
  var tDraft = null;
  function transferById(id) { return (A.transfers() || []).filter(function (t) { return t.id === id; })[0]; }
  function trLabel(st) {
    if (st === "received" || st === "approved") return "تم الاستلام";
    if (st === "rejected") return "تم الرفض";
    return "منتظر";
  }
  function transferDoc(t) { return (S.db.docs || []).filter(function (d) { return d.type === "transfer" && d.transferId === t.id; })[0] || null; }
  /* one status everywhere: the movement itself (the document) is the truth; the request row follows it */
  function trStatusOf(t) {
    var d = transferDoc(t);
    var st = (d && d.trStatus) || t.status || "pending";
    if (d && d.trStatus && t.status !== d.trStatus) { t.status = d.trStatus; }
    return st;
  }
  function tStatusChip(st) {
    var base = 'class="chip tst" style="font-size:13.5px;padding:7px 16px;font-weight:800;border-radius:999px;display:inline-flex;align-items:center;gap:6px;line-height:1;';
    if (st === "received" || st === "approved") return "<span " + base + 'background:#E7F6EC;color:#0F7B3F;border:1px solid #B7E3C6">' + icon("check") + " تم الاستلام</span>";
    if (st === "rejected") return "<span " + base + 'background:#FDECEC;color:#B42318;border:1px solid #F5C2BE">' + icon("x") + " تم الرفض</span>";
    return "<span " + base + 'background:#FFF4E5;color:#B54708;border:1px solid #FAD7A6">' + icon("clock") + " منتظر</span>";
  }
  function prodStockItems() {
    return A.whItems("wprod").filter(function (i) { return A.itemStock(i) > 0; });
  }
  var tView = (function () { try { return localStorage.getItem("makhzan_transfer_view") || "rows"; } catch (e) { return "rows"; } })();
  var tScrollY = 0, tRestore = false;
  /* the transfer page is rebuilt after every edit, so keep the reader where he was */
  function tReRender() { tScrollY = window.scrollY; tRestore = true; A.render(); }
  V["transfer-new"] = function (r) {
    var editable = S.db.warehouses.filter(function (w) { return A.canEditWh(w.id); });
    var from = (r && r.q && r.q.from) || (tDraft && tDraft.from) || (editable[0] || {}).id || "";
    if (!from || !A.canEditWh(from)) return { html: A.shell("غير متاح", "", denied("التحويل من مخزن مش من صلاحياتك")) };
    var wFrom = A.whById(from) || {};
    var whs = S.db.warehouses.filter(function (w) { return w.id !== from; });
    if (!tDraft || tDraft.from !== from) tDraft = { from: from, to: (whs[0] || {}).id || "", lines: [{ item: "", qty: 0 }] };
    var tcat = tDraft.cat || "";
    var tstock = tDraft.stock || "has";
    var itemsAll = A.whItems(from);
    var items = itemsAll.filter(function (i) {
      var q = A.itemStock(i);
      if (tstock === "has") return q > 0;
      if (tstock === "zero") return q <= 0;
      return true;
    });
    if (tcat) items = items.filter(function (i) { return A.catPass(i, tcat); });
    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/wh/' + from + '" data-nav>' + icon("arrowRight") + esc(wFrom.name || "") + "</a>" +
      "<h1>تحويل بين المخازن</h1></div></div>";
    html += '<div class="t-sticky"><div class="card"><div class="card-body">' +
      '<div class="t-top">' +
        '<div class="field"><label>من مخزن</label><select class="input" data-role="t-from">' +
          editable.map(function (w) { return '<option value="' + w.id + '"' + (from === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>إلى مخزن</label><select class="input" data-role="t-wh">' +
          whs.map(function (w) { return '<option value="' + w.id + '"' + (tDraft.to === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") +
        "</select></div>" +
      "</div>" +
      '<div class="t-filters">' +
        '<div class="field t-cat-f"><label>الفئة</label><select class="input" data-role="t-cat">' +
          '<option value="">كل الفئات</option>' +
          A.CAT_FILTERS.map(function (cc) { return '<option value="' + esc(cc) + '"' + (tcat === cc ? " selected" : "") + ">" + esc(cc) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>الرصيد</label><select class="input" data-role="t-stock">' +
          '<option value="has"' + (tstock === "has" ? " selected" : "") + ">رصيد</option>" +
          '<option value="zero"' + (tstock === "zero" ? " selected" : "") + ">بدون رصيد</option>" +
          '<option value="all"' + (tstock === "all" ? " selected" : "") + ">الكل</option>" +
        "</select></div>" +
        '<button class="btn sm ghost t-view-btn" type="button" data-act="t-view" title="تبديل العرض">' + icon("layers") + (tView === "cards" ? "عرض صفوف" : "عرض كروت") + "</button>" +
      "</div>" +
      '<div class="small muted t-count">' + fmt(items.length) + " صنف" + (tcat ? " في فئة «" + esc(tcat) + "»" : "") + " · " + esc(wFrom.name || "المخزن") + "</div>" +
    "</div></div></div>";
    html += '<div class="card t-items-card"><div class="card-body">' +
      '<div class="section-title" style="margin:4px 0 10px"><h2>الأصناف</h2></div>';
    if (!items.length) {
      html += '<div class="empty"><div class="ico">' + icon("box") + "</div>" +
        ((tcat || tstock !== "has") ? "مفيش أصناف بالفلاتر دي<br><span class=\"small\">غيّر الفئة أو الرصيد</span>"
          : "مفيش رصيد في " + esc(wFrom.name || "المخزن") + " للتحويل<br><span class=\"small\">التحويل بيبدأ من صنف عنده رصيد</span>") + "</div>";
    } else {
      html += '<div class="t-lines ' + (tView === "cards" ? "cards" : "rows") + '">';
      html += tDraft.lines.map(function (l, i) {
        var it = l.item ? A.itemById(l.item) : null;
        var av = it ? A.itemStock(it) : 0;
        return '<div class="line-edit tline" data-tline="' + i + '">' +
          '<div class="field t-item-f"><label>الصنف</label><select class="input" data-role="t-item" data-i="' + i + '">' +
            '<option value="">اختر الصنف</option>' +
            (function () {
              /* the chosen item stays visible even when the category filter hides it */
              if (!l.item) return "";
              if (items.some(function (x) { return x.id === l.item; })) return "";
              var ex = A.itemById(l.item);
              return ex ? '<option value="' + ex.id + '" selected>' + esc(ex.name) + " · متاح " + fmt(A.itemStock(ex)) + "</option>" : "";
            })() +
            items.map(function (x) { return '<option value="' + x.id + '"' + (x.id === l.item ? " selected" : "") + ">" + esc(x.name) + " · متاح " + fmt(A.itemStock(x)) + "</option>"; }).join("") +
          "</select>" +
            (it ? '<div class="small" style="margin-top:6px;font-weight:800;color:#12305F">المتاح في ' + esc(wFrom.name || "المخزن") + ': <span class="num">' + fmt(av) + '</span> قطعة</div>' : "") +
          "</div>" +
          '<div class="field qty-in t-qty-f"><label>الكمية</label><input class="input num" type="number" min="0" data-role="t-qty" data-i="' + i + '" value="' + (l.qty || "") + '" placeholder="0"></div>' +
          '<div class="conv small muted t-conv">' + (it ? A.lineMeta({ it: it, qty: l.qty || 0 }) : "اختار الصنف") + "</div>" +
          (function () {
            if (!it) return "";
            var bts = A.batchInfo(it.id, from).filter(function (b) { return b.qty > 0; });
            if (!bts.length) return "";
            if (bts.length === 1 && !l.batch) l.batch = bts[0].batch;
            var cur = bts.filter(function (b) { return b.batch === (l.batch || ""); })[0] || (bts.length === 1 ? bts[0] : null);
            return '<div class="field t-batch-f"><label>الباتش اللي بيتحوّل</label><select class="input" data-role="t-batch" data-i="' + i + '">' +
              (bts.length > 1 ? '<option value=""' + (l.batch ? "" : " selected") + '>اختر الباتش</option>' : "") +
              bts.map(function (b) {
                return '<option value="' + esc(b.batch) + '"' + (l.batch === b.batch ? " selected" : "") + ">" +
                  esc(b.batch || "—") + " · متاح " + fmt(b.qty) +
                  (b.pdate ? " · إنتاج " + A.fmtDate(b.pdate) : "") +
                  (b.pexp ? " · انتهاء " + A.fmtDate(b.pexp) : "") + "</option>";
              }).join("") + "</select>" +
              (cur ? '<div class="small muted" style="margin-top:6px">' +
                'باتش <b>' + esc(cur.batch || "—") + '</b>' +
                ' · إنتاج ' + (cur.pdate ? A.fmtDate(cur.pdate) : "—") +
                ' · انتهاء ' + (cur.pexp ? A.fmtDate(cur.pexp) : "—") +
                ' · متاح في الباتش <span class="num">' + fmt(cur.qty) + '</span> قطعة</div>' : "") +
              "</div>";
          })() +
          '<button class="del-btn" type="button" data-act="t-del" data-i="' + i + '" title="حذف">' + icon("trash") + "</button></div>";
      }).join("");
      html += "</div>";
      html += '<div class="xl-bar" style="margin-top:12px"><button class="btn" type="button" data-act="t-add">' + icon("plus") + "صنف تاني</button>" +
        '<button class="btn primary" type="button" data-act="t-send">' + icon("in") + "إرسال التحويل</button></div>";
    }
    html += "</div></div>";
    return { html: A.shell("تحويل بين المخازن", "", html), after: function () {
      var sel = document.querySelector('[data-role="t-wh"]');
      if (sel) sel.addEventListener("change", function () { tDraft.to = sel.value; });
      var scat = document.querySelector('[data-role="t-cat"]');
      if (scat) scat.addEventListener("change", function () {
        tDraft.cat = scat.value;
        tReRender();
      });
      var sstock = document.querySelector('[data-role="t-stock"]');
      if (sstock) sstock.addEventListener("change", function () {
        tDraft.stock = sstock.value;
        tReRender();
      });
      if (tRestore) {
        tRestore = false;
        var ty = tScrollY;
        requestAnimationFrame(function () { window.scrollTo(0, ty); });
      }
      var sfrom = document.querySelector('[data-role="t-from"]');
      if (sfrom) sfrom.addEventListener("change", function () {
        var v = sfrom.value;
        tDraft = null;
        A.go("#/transfer-new?from=" + v);
      });
      document.querySelectorAll('[data-role="t-item"]').forEach(function (el) {
        el.addEventListener("change", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].item = el.value;
          var bb = el.value ? A.batchInfo(el.value, from).filter(function (b) { return b.qty > 0; }) : [];
          tDraft.lines[i].batch = bb.length === 1 ? bb[0].batch : "";
          tReRender();
        });
      });
      document.querySelectorAll('[data-role="t-batch"]').forEach(function (el) {
        el.addEventListener("change", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].batch = el.value;
          tReRender();
        });
      });
      document.querySelectorAll('[data-role="t-qty"]').forEach(function (el) {
        el.addEventListener("input", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].qty = Math.max(0, parseInt(el.value, 10) || 0);
        });
      });
    } };
  };
  ACT["t-add"] = function () { tDraft.lines.push({ item: "", qty: 0 }); tReRender(); };
  ACT["t-view"] = function () {
    tView = (tView === "cards") ? "rows" : "cards";
    try { localStorage.setItem("makhzan_transfer_view", tView); } catch (e) {}
    tReRender();
  };
  ACT["t-del"] = function (el) {
    var i = parseInt(el.getAttribute("data-i"), 10);
    if (tDraft.lines.length === 1) tDraft.lines[0] = { item: "", qty: 0 };
    else tDraft.lines.splice(i, 1);
    tReRender();
  };
  /* snapshot of the source item, so the receiving warehouse can match or create its own item */
  function lineSnap(itemId) {
    var it = A.itemById(itemId);
    if (!it) return {};
    return { code: it.code || "", name: it.name || "", bc: it.barcode || "", cat: it.cat || "",
      kind: it.kind || "final", ppb: it.ppb || 1, bpc: it.bpc || 1, prod: it.prod || "", exp: it.exp || "", min: it.min || 0 };
  }
  ACT["t-send"] = async function () {
    var from = (tDraft && tDraft.from) || "wprod";
    var lines = tDraft.lines.filter(function (l) { return l.item && l.qty > 0; });
    if (!lines.length) { A.toast("اختار صنف وكمية", "err"); return; }
    var committed = {};
    (A.transfers() || []).forEach(function (t) { if (t.status !== "pending") return; (t.lines || []).forEach(function (l) { committed[l.item] = (committed[l.item] || 0) + l.qty; }); });
    var bad = lines.filter(function (l) { var it = A.itemById(l.item); return !it || l.qty > (A.itemStock(it) - (committed[l.item] || 0)); })[0];
    if (bad) { A.toast("الكمية أكبر من المتاح في المخزن المصدر", "err"); return; }
    var needB = lines.filter(function (l) {
      var bb = A.batchInfo(l.item, from).filter(function (b) { return b.qty > 0; });
      return bb.length > 1 && !l.batch;
    })[0];
    if (needB) { A.toast("اختار الباتش اللي هيتحول", "err"); return; }
    var overB = lines.filter(function (l) { return l.batch && l.qty > A.batchQty(l.item, from, l.batch); })[0];
    if (overB) { A.toast("الكمية في الباتش " + overB.batch + " أقل من كده", "err"); return; }
    var list = A.transfers();
    var no = 0;
    list.forEach(function (t) { if ((t.no || 0) > no) no = t.no; });
    var trNew = {
      id: A.uid("t"), at: A.nowStamp(), no: no + 1, from: from, to: tDraft.to, date: A.todayISO(),
      by: S.user.name, status: "pending",
      lines: lines.map(function (l) {
        var row = { item: l.item, qty: l.qty, batch: l.batch || "" };
        var sn = lineSnap(l.item); for (var k in sn) row[k] = sn[k];
        return row;
      })
    };
    list.push(trNew);
    var wDst = A.whById(tDraft.to);
    var tdoc = { id: A.uid("dT"), at: A.nowStamp(), type: "transfer", no: (await A.assignNo("transfer", from)) || null, wh: from, party: tDraft.to, date: A.todayISO(), note: "تحويل من " + (A.whById(from) || {}).name + " إلى " + (wDst ? wDst.name : ""), by: S.user.name, trStatus: "pending", transferId: trNew.id, lines: lines.map(function (l) {
      var bi = (A.batchInfo(l.item, from) || []).filter(function (b) { return b.batch === (l.batch || ""); })[0] || {};
      var row = { item: l.item, qty: l.qty, batch: l.batch || "" };
      if (bi.pdate) row.pdate = bi.pdate;
      if (bi.pexp) row.pexp = bi.pexp;
      return row;
    }) };
    trNew.docId = tdoc.id;
    S.db.docs.push(tdoc);
    A.save();
    tDraft = null;
    A.toast("اترسل التحويل للمخزن المستلم", "ok");
    A.go("#/transfers");
  };

  V.transfers = function (r) {
    var list = (A.transfers() || []).slice().sort(function (a, b) { return (b.no || 0) - (a.no || 0); });
    var mine = list.filter(function (t) { return S.user.role === "owner" || A.canEditWh(t.to) || A.canEditWh(t.from || "wprod"); });
    var pend = mine.filter(function (t) { return trStatusOf(t) === "pending"; });
    var html = '<div class="page-head"><div class="ttl"><h1>التحويلات بين المخازن</h1><p>' + fmt(pend.length) + " منتظر موافقة</p></div>" +
      "</div>";
    var incoming = mine.filter(function (t) { return trStatusOf(t) === "pending" && A.canEditWh(t.to); });
    if (incoming.length) {
      html += '<div class="card" style="margin-bottom:12px"><div class="card-head"><h2>تحويل وارد</h2><span class="small muted">' + fmt(incoming.length) + ' منتظر استلام</span></div><div class="rows">' +
        incoming.map(function (t) {
          var iw = A.whById(t.to);
          var iq = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row"><span class="doc-ico green">' + icon("in") + '</span><div class="grow"><div class="title">تحويل وارد ت-' + t.no + ' · ' + esc(iw ? iw.name : "") + '</div><div class="sub"><span>' + esc(t.by || "") + '</span><span>·</span><span>' + fmt(iq) + ' قطعة</span></div></div><a class="btn primary" href="#/transfer/' + t.id + '" data-nav>استلام</a></div>';
        }).join("") + '</div></div>';
    }
    html += '<div class="card"><div class="tr-list">' + (mine.length ? mine.map(function (t) {
      var w = A.whById(t.to);
      var q = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      return '<div class="tr-row" data-act="doc-open-t" data-id="' + t.id + '">' +
        '<div class="tr-top"><span class="doc-ico green">' + icon("in") + '</span><div class="tr-title">تحويل ت-' + t.no + " · " + esc(w ? w.name : "") + "</div>" +
        '<div class="tr-chip">' + tStatusChip(trStatusOf(t)) + "</div></div>" +
        '<div class="tr-meta">' + esc(t.by || "") + " · " + A.docWhen(t) + " · " + t.lines.length + " صنف</div>" +
        '<div class="tr-qty"><b class="num">' + fmt(q) + '</b> قطعة</div>' +
        "</div>";
    }).join("") : '<div class="empty"><div class="ico">' + icon("in") + "</div>مفيش تحويلات لسه</div>") + "</div></div>";
    return { html: A.shell("التحويلات بين المخازن", "", html) };
  };
  ACT["doc-open-t"] = function (el) { location.hash = "#/transfer/" + el.getAttribute("data-id"); };

  V.transfer = function (r) {
    var t = transferById(r.parts[1] || "");
    if (!t) return { html: A.shell("غير موجود", "", denied("التحويل مش موجود")) };
    var w = A.whById(t.to);
    var q = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
    var trSt = trStatusOf(t);
    var canAct = trSt === "pending" && A.canEditWh(t.to);
    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/transfers" data-nav>' + icon("arrowRight") + "التحويلات</a>" +
      "<h1>تحويل ت-" + t.no + "</h1><p>" + esc(w ? w.name : "") + " · " + A.docWhen(t) + "</p></div>" +
      (canAct ? '<div style="display:flex;gap:8px"><button class="btn primary" data-act="t-approve" data-id="' + t.id + '">' + icon("check") + "موافقة واستلام</button>" +
        '<button class="btn danger" data-act="t-reject" data-id="' + t.id + '">' + icon("x") + "رفض</button></div>" : "") + "</div>";
    html += '<div class="kpis"><div class="kpi t-orange"><div class="lbl">الحالة</div><div class="val">' + trLabel(t.status) + '</div><div class="sub">' + esc(t.by || "") + "</div></div>" +
      kpi("عدد الأصناف", fmt(t.lines.length), "صنف") + kpi("إجمالي القطع", fmt(q), "قطعة") +
      kpi("المخزن المستلم", esc(w ? w.short || w.name : "—"), "الوجهة") + "</div>";
    html += '<div class="card stock-card" style="margin-top:16px"><div class="card-head"><h2>الأصناف</h2></div><div class="stock-scroll"><table class="stock-table"><thead><tr>' +
      '<th class="st-name">الصنف</th><th>الكود</th><th>الباتش</th><th>كمية</th><th>كرتونة</th><th>علبة</th><th>قطعة</th><th>الإنتاج</th><th>الانتهاء</th></tr></thead><tbody>' +
      t.lines.map(function (l) {
        var it = A.itemById(l.item) || {};
        var pr = A.parts(it, l.qty || 0);
        return "<tr><td class='st-name'>" + esc(it.name || "—") + "</td>" +
          "<td class='n'>" + esc(it.code || "—") + "</td>" +
          "<td class='n'>" + esc(l.batch || it.batch || "—") + "</td>" +
          "<td class='b num'>" + fmt(l.qty || 0) + "</td>" +
          "<td class='n num'>" + fmt(pr.cartons) + "</td><td class='n num'>" + fmt(pr.boxes) + "</td><td class='n num'>" + fmt(pr.pieces) + "</td>" +
          "<td class='n'>" + (it.prod ? A.fmtDateShort(it.prod) : "—") + "</td>" +
          "<td class='n'>" + (it.exp ? A.fmtDateShort(it.exp) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    if (trSt !== "pending") {
      html += '<div class="small muted" style="margin-top:12px">' + (trSt === "received" ? "تم الاستلام بواسطة " + esc(t.by2 || "") : "تم الرفض بواسطة " + esc(t.by2 || "")) +
        (t.actAt ? " · " + A.fmtDate(t.actAt) + (t.actTime ? " · " + A.fmtTime(t.actTime) : "") : "") + "</div>";
    }
    return { html: A.shell("تحويل ت-" + t.no, "", html) };
  };
  ACT["t-approve"] = async function (el) {
    var t = transferById(el.getAttribute("data-id"));
    if (!t || t.status !== "pending") return;
    if (!A.canEditWh(t.to)) { A.toast("مش من صلاحياتك", "err"); return; }
    /* المستند بتاع التحويل مخزنه المصدر (الإنتاج) وممكن مايكونش محمّل على جهاز اللي بيستلم،
       فبنجيبه من السيرفر الأول: من غيره الكمية ما بتتحركش والرصيد بيفضل زي ما هو */
    if (!transferDoc(t) && window.CloudSync && CloudSync.ensureAllDocs) {
      await new Promise(function (res) {
        var done = false, fin = function () { if (!done) { done = true; res(); } };
        try { CloudSync.ensureAllDocs(fin); } catch (e) { fin(); }
        setTimeout(fin, 8000);
      });
    }
    var w = A.whById(t.to);
    var mapped = t.lines.map(function (l, k) {
      var src = A.itemById(l.item);
      var key = (src && (src.code || src.barcode || src.name)) || l.code || l.bc || l.name;
      var twin = S.db.items.filter(function (x) { return x.wh === t.to && (x.code || x.barcode || x.name) === key; })[0];
      if (!twin) {
        if (src) {
          twin = JSON.parse(JSON.stringify(src));
        } else if (l.code || l.name) {
          twin = { name: l.name || "", code: l.code || "", barcode: l.bc || "", cat: l.cat || "",
            kind: l.kind || "final", ppb: l.ppb || 1, bpc: l.bpc || 1,
            prod: l.prod || "", exp: l.exp || "", min: l.min || 0, batch: "" };
        }
        if (!twin) return l.item;
        twin.id = A.uid("itT" + k);
        twin.wh = t.to;
        S.db.items.push(twin);
      }
      return twin.id;
    });
    var tdoc = transferDoc(t);
    if (!tdoc && window.CloudSync && CloudSync.transferReceive) {
      /* المستند مسجل على المخزن المصدر، وأمين المخزن الوجهة مش مسموح له يقراه أو يكتبه،
         فالاستلام بيتم على السيرفر نفسه بصلاحية الأمين المستلم */
      A.toast("بنسجل الاستلام على السيرفر...", "ok");
      try {
        await CloudSync.transferReceive(t.id);
      } catch (e) {
        A.toast("مش قادر أستلم التحويل · الكمية ما اتحركتش · جرّب تاني", "err");
        return;
      }
      A.toast("تم الاستلام · اتحولت الكمية للمخزن", "ok");
      setTimeout(function () { location.reload(); }, 1300);
      return;
    }
    if (!tdoc) {
      /* مفيش مستند = مفيش حركة في الرصيد، فبنقولها صريحة بدل "تم الاستلام" */
      A.toast("مش قادر أوصل لمستند التحويل · الكمية ما اتحركتش · جرّب تاني", "err");
      return;
    }
    if (tdoc) {
      tdoc.trStatus = "received";
      tdoc.receivedAt = A.nowStamp();
      /* the batch travels with its own production and expiry dates, not the destination item's */
      tdoc.lines = tdoc.lines.map(function (l, k) {
        var row = { item: l.item, dst: mapped[k] || l.item, qty: l.qty, batch: l.batch || "" };
        if (l.pdate) row.pdate = l.pdate;
        if (l.pexp) row.pexp = l.pexp;
        return row;
      });
    }
    t.status = "received"; t.by2 = S.user.name; t.actAt = A.todayISO(); t.actTime = A.nowStamp();
    A.save(); if (A.invalidate) A.invalidate();
    A.toast("تم الاستلام · اتحولت الكمية للمخزن", "ok");
    A.render();
  };
  ACT["t-reject"] = async function (el) {
    var t = transferById(el.getAttribute("data-id"));
    if (!t || t.status !== "pending") return;
    if (!A.canEditWh(t.to)) { A.toast("مش من صلاحياتك", "err"); return; }
    var rdoc = transferDoc(t);
    if (!rdoc && window.CloudSync && CloudSync.ensureAllDocs) {
      await new Promise(function (res) {
        var done = false, fin = function () { if (!done) { done = true; res(); } };
        try { CloudSync.ensureAllDocs(fin); } catch (e) { fin(); }
        setTimeout(fin, 8000);
      });
      rdoc = transferDoc(t);
    }
    if (!rdoc) { A.toast("مش قادر أوصل لمستند التحويل · جرّب تاني", "err"); return; }
    t.status = "rejected"; t.by2 = S.user.name; t.actAt = A.todayISO(); t.actTime = A.nowStamp();
    rdoc.trStatus = "rejected";
    A.save(); if (A.invalidate) A.invalidate(); A.toast("اترفض التحويل · مفيش أي تغيير في الأرصدة", "ok"); A.render();
  };
  ACT["rep-expand"] = function (el) {
    var k = el.getAttribute("data-key");
    S.ui.repOpen = S.ui.repOpen || {};
    S.ui.repOpen[k] = !S.ui.repOpen[k];
    A.render();
  };

  /* ================= سجل العملاء: كل عميل خد إيه وامتى ================= */
  function custName(id) {
    var c = (S.db.customers || []).filter(function (x) { return x.id === id; })[0];
    if (c) return c.name;
    return id ? "عميل محذوف" : "بدون عميل";
  }
  function custPhone(id) {
    var c = (S.db.customers || []).filter(function (x) { return x.id === id; })[0];
    return c ? (c.phone || "") : "";
  }
  /* صافي اللي كل عميل خده: الصادر ناقص مرتجع العميل، صنف صنف وحركة حركة */
  function custStats(opts) {
    opts = opts || {};
    var scope = opts.scope || repScope();
    var map = {}, order = [];
    function get(id) {
      var k = id || "__none";
      if (!map[k]) {
        map[k] = { id: id || "", name: custName(id), phone: custPhone(id), qty: 0, outQ: 0, retQ: 0, docs: 0, outDocs: 0, retDocs: 0, first: "", last: "", items: {}, list: [] };
        order.push(k);
      }
      return map[k];
    }
    (S.db.docs || []).forEach(function (d) {
      if (!d || d.cancelled) return;
      if (d.type !== "sale" && d.type !== "ret_customer") return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      if (opts.from && String(d.date) < opts.from) return;
      if (opts.to && String(d.date) > opts.to) return;
      var g = get(d.party);
      var sign = d.type === "sale" ? 1 : -1;
      g.docs++;
      if (sign > 0) g.outDocs++; else g.retDocs++;
      var dq = 0;
      (d.lines || []).forEach(function (l) {
        var q = Math.abs(Number(l.qty) || 0);
        dq += q;
        var im = g.items[l.item] || (g.items[l.item] = { item: l.item, qty: 0, count: 0, first: "", last: "" });
        im.qty += sign * q; im.count++;
        if (!im.first || d.date < im.first) im.first = d.date;
        if (!im.last || d.date > im.last) im.last = d.date;
      });
      g.qty += sign * dq;
      if (sign > 0) g.outQ += dq; else g.retQ += dq;
      if (!g.first || d.date < g.first) g.first = d.date;
      if (!g.last || d.date > g.last) g.last = d.date;
      g.list.push(d);
    });
    var list = order.map(function (k) { return map[k]; });
    list.forEach(function (g) {
      g.itemsList = Object.keys(g.items).map(function (k) { return g.items[k]; })
        .sort(function (a, b) { return b.qty - a.qty; });
      g.list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.no || 0) - (a.no || 0); });
    });
    list.sort(function (a, b) { return b.qty - a.qty || String(a.name).localeCompare(String(b.name), "ar"); });
    return list;
  }
  window.__custStats = custStats;
  /* أكتر المنتجات اللي بتخرج (صافي) — للوحة التحكم والتقارير */
  window.__topOutItems = function (limit) {
    var scope = repScope(), map = {};
    (S.db.docs || []).forEach(function (d) {
      if (!d || d.cancelled) return;
      var sign = d.type === "sale" ? 1 : d.type === "ret_customer" ? -1 : 0;
      if (!sign) return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item);
        if (!it) return;
        var key = it.code || it.barcode || it.name;
        var g = map[key] || (map[key] = { key: key, name: it.name, item: it, qty: 0, count: 0 });
        g.qty += sign * Math.abs(Number(l.qty) || 0);
        g.count++;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.qty - a.qty; }).slice(0, limit || 10);
  };

  /* جدول العملاء: مين بيسحب أكتر، وكام، وآخر حركة */
  function custTableHTML(list, opts) {
    opts = opts || {};
    var rows = list.filter(function (c) { return c.docs > 0; });
    if (!rows.length) return '<div class="empty"><div class="ico">' + icon("users") + "</div>مفيش حركات صادر على العملاء لسه</div>";
    var shown = A.pager.count("cust|" + (opts.key || ""), rows.length);
    A.pageTotal["cust|" + (opts.key || "")] = rows.length;
    return '<div class="stock-scroll"><table class="stock-table cust-table"><thead><tr>' +
      '<th class="st-name">العميل</th><th>أذون</th><th>صادر</th><th>مرتجعات</th><th>الصافي</th><th>آخر حركة</th><th></th></tr></thead><tbody>' +
      rows.slice(0, shown).map(function (c) {
        return "<tr><td class='st-name'>" + esc(c.name) + (c.phone ? " <span class='small muted' dir='ltr' style='unicode-bidi:embed'>" + esc(c.phone) + "</span>" : "") + "</td>" +
          "<td class='b'>" + fmt(c.docs) + "</td>" +
          "<td>" + fmt(c.outQ) + "</td>" +
          "<td>" + (c.retQ ? fmt(c.retQ) : "—") + "</td>" +
          "<td class='b'>" + fmt(c.qty) + "</td>" +
          "<td class='n'>" + (c.last ? A.fmtDateShort(c.last) : "—") + "</td>" +
          "<td class='c'><a class='btn ghost sm' href='#/ledger?c=" + encodeURIComponent(c.id) + "' data-nav>كشف</a></td></tr>";
      }).join("") + "</tbody></table></div>" + A.pager.html("cust|" + (opts.key || ""), shown, rows.length);
  }

  /* تفاصيل عميل واحد: أصنافه وحركاته */
  function custLedgerHTML(c) {
    var tot = c.itemsList.reduce(function (s, x) { return s + (x.qty > 0 ? x.qty : 0); }, 0);
    var html = "";
    html += '<div class="kpis">' +
      kpi("القطع المسحوبة", fmt(c.outQ), "صادر", "blue") +
      kpi("مرتجعات", fmt(c.retQ), "قطعة رجعت", c.retQ ? "orange" : "") +
      kpi("الصافي", fmt(c.qty), "قطعة", "green") +
      kpi("عدد الأذون", fmt(c.docs), c.retDocs ? c.outDocs + " صادر · " + c.retDocs + " مرتجع" : "صادر") +
      "</div>";
    html += '<div class="xl-bar" style="margin:14px 0 0">' +
      '<button class="btn primary" type="button" data-act="ledger-print" data-id="' + esc(c.id) + '">' + icon("receipt") + "طباعة كشف</button>" +
      '<button class="btn ghost" type="button" data-act="ledger-xlsx" data-id="' + esc(c.id) + '">' + icon("download") + "تصدير إكسل</button>" +
      "</div>";
    /* الأصناف اللي خدها */
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>الأصناف المسحوبة</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(c.itemsList.length) + " صنف</span></div>" +
      (c.itemsList.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
        '<th class="st-name">الصنف</th><th>الكمية</th><th>كرتونة</th><th>علبة</th><th>قطعة</th><th>مرات</th><th>أول مرة</th><th>آخر مرة</th></tr></thead><tbody>' +
        c.itemsList.map(function (g) {
          var it = A.itemById(g.item) || {};
          var p = A.parts(it, Math.abs(g.qty));
          return "<tr><td class='st-name'>" + esc(it.name || "—") + (it.code ? " <span class='small muted num'>" + esc(it.code) + "</span>" : "") + "</td>" +
            "<td class='b'>" + fmt(g.qty) + "</td>" +
            "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
            "<td>" + fmt(g.count) + "</td>" +
            "<td class='n'>" + (g.first ? A.fmtDateShort(g.first) : "—") + "</td>" +
            "<td class='n'>" + (g.last ? A.fmtDateShort(g.last) : "—") + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">مفيش أصناف</div>') + "</div>";
    /* الحركات نفسها */
    html += '<div class="card" style="margin-top:14px"><div class="card-head"><h2>كل حركاته</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(c.docs) + " حركة</span></div>" + repRows(c.list, "مفيش حركات", "ledger|" + c.id) + "</div>";
    return html;
  }

  V.ledger = function (r) {
    if (!A.canReports()) return { html: A.shell("غير متاح", "", '<div class="empty"><div class="ico">' + icon("lock") + '</div>سجل العملاء مش ضمن صلاحياتك</div>') };
    A.needAllDocs();
    var stats = custStats({});
    var sel = (r.q && r.q.c) || "";
    var cur = sel ? stats.filter(function (x) { return x.id === sel; })[0] : null;
    var withDocs = stats.filter(function (c) { return c.docs > 0; });
    var html = '<div class="page-head"><div class="ttl"><h1>سجل العملاء</h1><p>كل عميل أو فرع، وكل اللي خده بكمياته وتواريخه</p></div></div>';
    html += '<div class="card pad" style="margin-bottom:12px"><div class="field"><label>اختار العميل</label>' +
      '<select class="input" data-role="ledger-cust">' +
      '<option value="">— كل العملاء —</option>' +
      withDocs.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === sel ? " selected" : "") + ">" + esc(c.name) + "</option>";
      }).join("") + "</select></div></div>";
    if (cur) {
      html += '<div class="section-title" style="margin:6px 0 10px"><h2>' + esc(cur.name) + "</h2><span class=\"spacer\"></span>" +
        '<a class="btn ghost sm" href="#/ledger" data-nav>كل العملاء</a></div>';
      html += custLedgerHTML(cur);
    } else {
      html += '<div class="section-title" style="margin:6px 0 10px"><h2>أكتر العملاء سحبًا</h2><span class="spacer"></span>' +
        '<span class="small muted num">' + fmt(withDocs.length) + " عميل</span></div>";
      html += '<div class="card stock-card">' + custTableHTML(stats, { key: "all" }) + "</div>";
    }
    return {
      html: A.shell("سجل العملاء", "", html),
      after: function () {
        var s = document.querySelector('[data-role="ledger-cust"]');
        if (s) s.addEventListener("change", function () {
          var v = s.value;
          A.go(v ? "#/ledger?c=" + encodeURIComponent(v) : "#/ledger");
        });
      }
    };
  };

  /* كشف حساب عميل: ورقة فيها كل الأصناف اللي خدها */
  function ledgerSheetRows(c) {
    var rows = [], n = 0, tq = 0;
    c.list.forEach(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item) || {};
        var q = Math.abs(Number(l.qty) || 0);
        var p = A.parts(it, q);
        n++; tq += q;
        rows.push("<tr><td class='c n'>" + n + "</td>" +
          "<td class='c'>" + A.fmtDateShort(d.date) + "</td>" +
          "<td class='c'>" + esc(m.label) + (d.srcNo ? " · " + esc(d.srcNo) : "") + "</td>" +
          "<td class='c n'>" + esc(A.docNo(d)) + "</td>" +
          "<td class='c'>" + esc(w ? w.name : "") + "</td>" +
          "<td class='nm'>" + esc(it.name || "—") + "</td>" +
          "<td class='c b'>" + fmt(q) + "</td>" +
          "<td class='c'>" + fmt(p.cartons) + "</td><td class='c'>" + fmt(p.boxes) + "</td><td class='c'>" + fmt(p.pieces) + "</td></tr>");
      });
    });
    return { rows: rows, total: tq, net: c.qty, n: n };
  }
  ACT["ledger-print"] = function (el) {
    var id = el.getAttribute("data-id") || "";
    var c = custStats({}).filter(function (x) { return x.id === id; })[0];
    if (!c) { A.toast("اختار العميل الأول", "err"); return; }
    var o = ledgerSheetRows(c);
    if (!o.rows.length) { A.toast("مفيش حركات للعميل ده", "err"); return; }
    window.PS.print({
      title: "كشف حساب عميل", org: (S.db.org && S.db.org.name) || "", sub: (S.db.org && S.db.org.sub) || "",
      code: c.name, codeLabel: "العميل",
      blocks: [["عدد الأذون", fmt(c.docs)], ["القطع المسحوبة", fmt(c.outQ)], ["المرتجعات", fmt(c.retQ)], ["الصافي", fmt(c.qty) + " قطعة"], ["آخر حركة", c.last ? A.fmtDate(c.last) : "—"]],
      cols: ["#", "التاريخ", "نوع الحركة", "رقم الإذن", "المخزن", "الصنف", "الكمية", "كرتونة", "علبة", "قطعة"],
      rows: o.rows, total: fmt(o.net) + " قطعة (الصافي بعد المرتجعات)",
      footLine: "كشف حساب · " + c.name + " · " + A.fmtDate(A.todayISO()),
      sign: ["توقيع المستلم", "توقيع أمين المخزن"],
      perPage: 20, landscape: true
    });
  };
  ACT["ledger-xlsx"] = function (el) {
    var id = el.getAttribute("data-id") || "";
    var c = custStats({}).filter(function (x) { return x.id === id; })[0];
    if (!c) { A.toast("اختار العميل الأول", "err"); return; }
    var o = ledgerSheetRows(c);
    if (!o.rows.length) { A.toast("مفيش حركات للعميل ده", "err"); return; }
    var body = [
      { h: 26, cells: [{ v: "كشف حساب عميل · " + c.name, s: 2 }] },
      { h: 20, cells: [{ v: A.fmtDate(A.todayISO()) + " · " + c.docs + " حركة · الصافي " + fmt(c.qty) + " قطعة", s: 5 }] },
      { h: 30, cells: ["#", "التاريخ", "نوع الحركة", "رقم الإذن", "المخزن", "الصنف", "الكمية", "كرتونة", "علبة", "قطعة"].map(function (h) { return { v: h, s: 1 }; }) }
    ];
    var n = 0, tq = 0;
    c.list.forEach(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item) || {};
        var q = Math.abs(Number(l.qty) || 0);
        var p = A.parts(it, q);
        n++; tq += q;
        body.push({ h: 20, cells: [{ v: n, t: "n", s: 12 }, { v: A.fmtDateShort(d.date), s: 3 }, { v: m.label, s: 3 },
          { v: A.docNo(d), s: 3 }, { v: w ? w.name : "", s: 3 }, { v: it.name || "", s: 3 },
          { v: q, t: "n", s: 12 }, { v: p.cartons, t: "n", s: 12 }, { v: p.boxes, t: "n", s: 12 }, { v: p.pieces, t: "n", s: 12 }] });
      });
    });
    body.push({ h: 22, cells: [{ v: "الإجمالي (صافي)", s: 13 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: c.qty, t: "n", s: 12 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }] });
    window.XW.build({ cols: [6, 14, 16, 14, 18, 38, 12, 10, 10, 10], rows: body, freeze: 3 }).then(function (blob) {
      window.XW.save(blob, "كشف-" + String(c.name).replace(/\s+/g, "-") + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل الكشف", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  /* تقرير العملاء جوه شاشة التقارير */
  function custReportHTML() {
    var stats = custStats({});
    var withDocs = stats.filter(function (c) { return c.docs > 0; });
    var tot = withDocs.reduce(function (s, c) { return s + c.qty; }, 0);
    var retTot = withDocs.reduce(function (s, c) { return s + c.retQ; }, 0);
    var top = withDocs[0];
    var topItems = window.__topOutItems(8).filter(function (x) { return x.qty > 0; });
    var html = '<div class="kpis">' +
      kpi("عملاء سحبوا", fmt(withDocs.length), "عميل") +
      kpi("إجمالي الصادر", fmt(tot), "قطعة (صافي)") +
      kpi("مرتجعات", fmt(retTot), "قطعة رجعت", retTot ? "orange" : "") +
      kpi("أكتر عميل", top ? top.name : "—", top ? fmt(top.qty) + " قطعة" : "") +
      "</div>";
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>العملاء والفروع</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(withDocs.length) + " عميل</span></div>" + custTableHTML(stats, { key: "rep" }) + "</div>";
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>أكتر المنتجات تصديرًا</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(topItems.length) + " صنف</span></div>" +
      (topItems.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr><th class="st-name">الصنف</th><th>الكمية</th><th>مرات الخروج</th></tr></thead><tbody>' +
        topItems.map(function (g) {
          return "<tr><td class='st-name'>" + esc(g.name) + "</td><td class='b'>" + fmt(g.qty) + "</td><td>" + fmt(g.count) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">مفيش صادر لسه</div>') + "</div>";
    return html;
  }

})();
      '<div class="wh-card-num"><b class="num">' + fmt(pieces) + "</b><span>قطعة في المخزن</span></div>" +
      '<div class="wh-card-fields">' +
        '<div><span>أصناف</span><b class="num">' + items.length + "</b></div>" +
        '<div><span>وارد</span><b class="num">' + fmt(q(["purchase"])) + "</b></div>" +
        '<div><span>صادر</span><b class="num">' + fmt(q(["sale"])) + "</b></div>" +
        '<div><span>مرتجع</span><b class="num">' + fmt(q(["ret_supplier", "ret_customer"])) + "</b></div>" +
        '<div><span>هوالك</span><b class="num">' + fmt(q(["damage"])) + "</b></div>" +
        '<div><span>تنبيهات</span><b class="num">' + (low + exp) + "</b></div>" +
      "</div></a>";
  }
  window.__whCards = function () {
    return '<div class="wh-cards">' + A.visibleWarehouses().map(whAcctCard).join("") + "</div>";
  };
  window.__acctDash = function () {
    var t = acctTotals();
    var all = S.db.items.filter(A.itemPass);
    var low = all.filter(function (i) { return A.stockState(i).cls !== "green"; });
    /* قرب الانتهاء: بس اللي له رصيد فعلي، زي قسم أقرب انتهاء في المخزن */
    var exp = all.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; });
    var html = '<div class="kpis">' +
      kpi("مستندات الصادر", fmt(t.out.c) + " إذن", fmt(t.out.q) + " قطعة خرجت") +
      kpi("مستندات الوارد", fmt(t.in.c) + " فاتورة", fmt(t.in.q) + " قطعة دخلت") +
      kpi("مرتجعات", fmt(t.ret.c) + " مرتجع", fmt(t.ret.q) + " قطعة") +
      kpi("هوالك", fmt(t.dmg.c) + " تسجيل", fmt(t.dmg.q) + " قطعة", t.dmg.q ? "var(--red)" : "") +
      "</div>";
    html += '<div class="kpis" style="margin-top:12px">' +
      kpi("نواقص", fmt(low.length) + " صنف", "قرب النفاد أو نفدت", low.length ? "var(--orange)" : "") +
      kpi("قرب الانتهاء", fmt(exp.length) + " صنف", "محتاجة متابعة", exp.length ? "var(--red)" : "") +
      kpi("تسويات الجرد", fmt(t.adj.c) + " تسوية", fmt(t.adj.q) + " قطعة اتعّدلت") +
      "</div>";
    html += '<div class="section-title" style="margin:18px 0 10px"><h2>المخازن</h2></div>';
    html += window.__whCards();
    return html;
  };

  V.accounting = function (r) {
    var tab = r.tab || "";
    if (!A.can("accounting")) return { html: A.shell("غير متاح", "", denied("الحسابات مش ضمن صلاحياتك")) };
    var html = '<div class="page-head"><div class="ttl"><h1>الحسابات</h1></div></div>' + A.filterBar();
    if (tab === "returns" || tab === "damages") {
      html += '<a class="back-link" href="#/accounting" data-nav>' + icon("arrowRight") + "الحسابات</a>";
    } else {
      html += window.__acctDash();
    }

    function itemLine(l) {
      var it = A.itemById(l.item);
      if (!it) return "";
      return '<div class="sub" style="margin-top:3px">' + esc(it.name) + ' <span class="num muted small">' + esc(it.barcode) + "</span></div>";
    }

    if (tab === "returns") {
      var rets = S.db.docs.filter(function (d) { return (d.type === "ret_supplier" || d.type === "ret_customer") && A.docPass(d); })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var totIn = rets.filter(function (d) { return d.type === "ret_customer"; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      var totOut = rets.filter(function (d) { return d.type === "ret_supplier"; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      html += '<div class="kpis"><div class="kpi"><div class="lbl">مرتجع من عملاء</div><div class="val num" style="color:var(--teal)">' + fmt(totIn) + '</div><div class="sub">قطعة دخلت</div></div>' +
        '<div class="kpi"><div class="lbl">مرتجع لموردين</div><div class="val num" style="color:var(--violet)">' + fmt(totOut) + '</div><div class="sub">قطعة خرجت</div></div>' +
        '<div class="kpi"><div class="lbl">عدد المرتجعات</div><div class="val num">' + rets.length + '</div><div class="sub">حركة</div></div>' +
        '<div class="kpi"><div class="lbl">الصافي</div><div class="val num">' + fmt(totIn - totOut) + '</div><div class="sub">قطعة</div></div></div>';
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>سجل المرتجعات</h2></div>' +
        '<div class="rows">' + (rets.map(function (d) {
          var m = A.docMeta(d.type);
          var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
            '<div class="grow"><div class="title">' + esc(A.docHead(d)) + "</div>" +
            '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
            d.lines.map(itemLine).join("") + "</div>" +
            '<div class="end"><b class="num">' + fmt(q) + '</b><span>قطعة</span></div></div>';
        }).join("") || '<div class="empty">مفيش مرتجعات</div>') + "</div></div>";
    }

    if (tab === "damages") {
      var dmg = S.db.docs.filter(function (d) { return d.type === "damage" && A.docPass(d); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var tot = dmg.reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
      html += '<div class="kpis"><div class="kpi"><div class="lbl">إجمالي الهوالك</div><div class="val num" style="color:var(--red)">' + fmt(tot) + '</div><div class="sub">قطعة</div></div>' +
        '<div class="kpi"><div class="lbl">عدد العمليات</div><div class="val num">' + dmg.length + '</div><div class="sub">حركة</div></div>' +
        '<div class="kpi"><div class="lbl">آخر 30 يوم</div><div class="val num">' + fmt(dmg.filter(function (d) { return A.daysLeft(d.date) > -30; }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0)) + '</div><div class="sub">قطعة</div></div>' +
        '<div class="kpi"><div class="lbl">متوسط العملية</div><div class="val num">' + fmt(dmg.length ? Math.round(tot / dmg.length) : 0) + '</div><div class="sub">قطعة</div></div></div>';
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>سجل الهوالك</h2></div>' +
        '<div class="rows">' + (dmg.map(function (d) {
          var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico red">' + icon("damage") + "</span>" +
            '<div class="grow"><div class="title">' + esc(d.note || "هوالك") + "</div>" +
            '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
            d.lines.map(itemLine).join("") + "</div>" +
            '<div class="end"><b class="num">' + fmt(q) + '</b><span>قطعة</span></div></div>';
        }).join("") || '<div class="empty">مفيش هوالك</div>') + "</div></div>";
    }

    return { html: A.shell("الحسابات", "", html) };
  };

  /* ---------------- inventory count (الجرد) ---------------- */
  /* the count screen remembers its filters and view, and never jumps to the top */
  var cCat = "", cStock = "all";
  var cQ = "", cQTimer = null, cQFocus = false;
  var cView = (function () { try { return localStorage.getItem("makhzan_count_view") || "rows"; } catch (e) { return "rows"; } })();
  var cScrollY = 0, cRestore = false;
  function cReRender() { cScrollY = window.scrollY; cRestore = true; A.render(); }
  function countById(id) { return (S.db.counts || []).filter(function (c) { return c.id === id; })[0]; }
  /* نسخة أمان محلية من اللي بيكتبه: لو الصفحة اتقفلت أو اتحدّثت، اللي كتبه يرجع بدل ما يضيع */
  function rescueKey(id) { return "makhzan_count_rescue_" + id; }
  function saveRescue(c) {
    try {
      var v = {}, m = {};
      (c.lines || []).forEach(function (l) {
        if (l.act !== null && l.act !== undefined) v[l.item] = l.act;
        if (l.mk) m[l.item] = 1;
      });
      localStorage.setItem(rescueKey(c.id), JSON.stringify({ ts: Date.now(), v: v, m: m }));
    } catch (e) {}
  }
  function clearRescue(id) { try { localStorage.removeItem(rescueKey(id)); } catch (e) {} }
  function restoreRescue(c) {
    var raw = null;
    try { raw = localStorage.getItem(rescueKey(c.id)); } catch (e) {}
    if (!raw) return 0;
    var o = null;
    try { o = JSON.parse(raw); } catch (e) { return 0; }
    if (!o || !o.v) return 0;
    var back = 0;
    (c.lines || []).forEach(function (l) {
      if ((l.act === null || l.act === undefined) && o.v[l.item] !== undefined && o.v[l.item] !== null) {
        l.act = o.v[l.item];
        back++;
      } else if (o.m && o.m[l.item] && !l.mk && (l.act === null || l.act === undefined)) {
        l.mk = true;
      }
    });
    if (back) { try { A.save(); } catch (e) {} }
    return back;
  }

  function countDiff(l) { return l.act === null || l.act === undefined ? null : (l.act - l.sys); }
  function countStats(c) {
    var done = 0, plus = 0, minus = 0, marked = 0;
    (c.lines || []).forEach(function (l) {
      var d = countDiff(l);
      /* «اتجرد» يعني هو علّم الصنف بإيده — مش إنه كتب رقم */
      if (l.mk) marked++;
      if (d === null) return;
      done++;
      if (d > 0) plus += d; else if (d < 0) minus += -d;
    });
    return { done: marked, counted: done, marked: marked, plus: plus, minus: minus, total: (c.lines || []).length, net: plus - minus, act: actTotalOf(c) };
  }
  A.countStats = countStats;
  function diffText(d) { return d === null ? "—" : d > 0 ? "+" + fmt(d) : d < 0 ? "−" + fmt(-d) : "0"; }
  /* a count line reads in cartons, boxes and pieces, like the items screen */
  function countEq(it, qty) {
    var p = A.parts(it, Number(qty) || 0);
    return fmt(p.cartons) + " كرتونة · " + fmt(p.boxes) + " علبة · " + fmt(p.pieces) + " قطعة";
  }
  /* the same number in cartons, boxes and pieces, with the labels he uses */
  function eqChips(it, qty, tone) {
    var p = A.parts(it || {}, Number(qty) || 0);
    return '<div class="cr-units' + (tone ? " tone-" + tone : "") + '">' +
      '<span class="u"><b class="num">' + fmt(p.cartons) + "</b>كرتونة</span>" +
      '<span class="u"><b class="num">' + fmt(p.boxes) + "</b>علبة</span>" +
      '<span class="u"><b class="num">' + fmt(p.pieces) + "</b>قطعة</span></div>";
  }
  /* a total across lines only has one breakdown when every line packs the same way */
  function sumUnits(c, dir, netTotal) {
    var pairs = {}, tot = 0;
    (c.lines || []).forEach(function (l) {
      var d = countDiff(l);
      if (d === null || !d) return;
      if (dir === "plus" && d < 0) return;
      if (dir === "minus" && d > 0) return;
      var it = A.itemById(l.item) || {};
      pairs[(it.ppb || 1) + "x" + (it.bpc || 1)] = 1;
      if (dir !== "net") tot += Math.abs(d);
    });
    if (dir === "net") tot = Math.abs(Number(netTotal) || 0);
    if (!tot) return "";
    var keys = Object.keys(pairs);
    if (keys.length !== 1) return '<div class="kpi-eq muted">أصناف بأحجام كرتونة مختلفة</div>';
    var ppb = Number(keys[0].split("x")[0]) || 1, bpc = Number(keys[0].split("x")[1]) || 1;
    return eqChips({ ppb: ppb, bpc: bpc }, tot, dir === "plus" ? "green" : dir === "minus" ? "red" : "blue");
  }
  /* إجمالي القطع اللي اتعدّت فعلاً (الفعلي) وشدّتها */
  function actTotalOf(c) {
    var t = 0;
    (c.lines || []).forEach(function (l) { if (l.act !== null && l.act !== undefined) t += Number(l.act) || 0; });
    return t;
  }
  function sumUnitsAct(c) {
    var pairs = {}, tot = 0;
    (c.lines || []).forEach(function (l) {
      if (l.act === null || l.act === undefined) return;
      var it = A.itemById(l.item) || {};
      pairs[(it.ppb || 1) + "x" + (it.bpc || 1)] = 1;
      tot += Number(l.act) || 0;
    });
    if (!tot) return "";
    var keys = Object.keys(pairs);
    if (keys.length !== 1) return '<div class="kpi-eq muted">أصناف بأحجام كرتونة مختلفة</div>';
    var ppb = Number(keys[0].split("x")[0]) || 1, bpc = Number(keys[0].split("x")[1]) || 1;
    return eqChips({ ppb: ppb, bpc: bpc }, tot, "teal");
  }

  /* ---------- الجرد: بيتعرض أول 40 صنف بس، والباقي بينزل مع النزول ---------- */
  var COUNT_PAGE = 40;
  var curCount = null;

  function countRowHtml(l, c, canEdit, cardMode) {
    var it = A.itemById(l.item) || { name: "—", barcode: "", code: "" };
    var d = countDiff(l);
    var mk = !!l.mk;
    /* الكود والباركود جوه الكارت نفسه (كانوا بره الكارت في عرض الكروت) */
    var cMeta = (it.code || it.barcode)
      ? '<div class="cr-meta num">' + (it.code ? "كود " + esc(it.code) : "") + (it.barcode ? (it.code ? " · " : "") + esc(it.barcode) : "") + "</div>"
      : "";
    return '<div class="ccell"><div class="count-row' + (mk ? " ckd" : "") + '" data-item="' + l.item + '">' +
      '<button type="button" class="ck' + (mk ? " on" : "") + '" data-act="count-mark" data-id="' + c.id + '" data-item="' + l.item + '" title="تم جرده" aria-pressed="' + (mk ? "true" : "false") + '">' + icon("check") + "</button>" +
      '<div class="cr-main"><div class="cr-name">' + esc(it.name) + '</div>' +
      (cardMode ? cMeta : "") +
      '<div class="cr-dates">' +
        '<span class="d' + (it.prod ? "" : " none") + '"><i>إنتاج</i><b class="num">' + (it.prod ? A.fmtDateShort(it.prod) : "غير مسجل") + "</b></span>" +
        '<span class="d' + (it.exp ? "" : " none") + '"><i>انتهاء</i><b class="num">' + (it.exp ? A.fmtDateShort(it.exp) : "غير مسجل") + "</b></span>" +
      "</div>" +
      (cardMode ? "" : cMeta) +
      eqChips(it, l.sys) + "</div>" +
      '<div class="cr-sys"><span>النظام</span><b class="num">' + fmt(l.sys) + "</b></div>" +
      (canEdit
        ? '<div class="cr-in-wrap"><input class="input num count-in" data-item="' + l.item + '" inputmode="numeric" autocomplete="off" value="' + (d === null ? "" : l.act) + '" placeholder="—">' +
          '<div class="cr-eq num" data-eq="' + l.item + '">' + (l.act === null || l.act === undefined ? "—" : countEq(it, l.act)) + "</div></div>"
        : '<div class="cr-in-wrap"><div class="cr-act num">' + (l.act === null || l.act === undefined ? "—" : fmt(l.act)) + "</div>" +
          '<div class="cr-eq num">' + (l.act === null || l.act === undefined ? "—" : countEq(it, l.act)) + "</div></div>") +
      '<div class="count-diff ' + diffCls(d) + '">' + diffText(d) + "</div></div></div>";
  }

  function countMoreHtml(shown, total) {
    return '<div class="more-wrap"><button type="button" class="btn more-row" data-act="count-more">عرض المزيد · ظاهر <b class="num">' +
      fmt(shown) + '</b> من <b class="num">' + fmt(total) + "</b></button></div>";
  }

  /* كل صندوق بيتكتب فيه الرقم بيفضل مربوط بالجرد، حتى اللي بينزل بعدين */
  function onCountInput(c, el) {
    var id = el.getAttribute("data-item");
    var line = c.lines.filter(function (x) { return x.item === id; })[0];
    if (!line) return;
    var raw = el.value.replace(/[^\d]/g, "");
    line.act = raw === "" ? null : parseInt(raw, 10);
    var row = el.parentNode.parentNode;
    var eqEl = el.parentNode.querySelector(".cr-eq");
    if (eqEl) eqEl.textContent = raw === "" ? "—" : countEq(A.itemById(line.item) || {}, parseInt(raw, 10) || 0);
    var dEl = row.querySelector(".count-diff");
    var d = countDiff(line);
    dEl.className = "count-diff " + diffCls(d);
    dEl.textContent = diffText(d);
    var s2 = countStats(c);
    var set = function (id2, v) { var e2 = document.getElementById(id2); if (e2) e2.textContent = v; };
    A.markDirty(true);
    saveRescue(c);
    set("k-done", fmt(s2.done));
    set("k-act", fmt(s2.act));
    var setEq = function (eid, html) { var e2 = document.getElementById(eid); if (e2) e2.innerHTML = html; };
    setEq("k-plus-eq", sumUnits(c, "plus"));
    setEq("k-minus-eq", sumUnits(c, "minus"));
    setEq("k-net-eq", sumUnits(c, "net", s2.net));
    setEq("k-act-eq", sumUnitsAct(c));
    var pb = document.getElementById("k-prog");
    if (pb) pb.style.width = (s2.total ? Math.round(s2.done * 100 / s2.total) : 0) + "%";
    set("k-plus", fmt(s2.plus));
    set("k-minus", fmt(s2.minus));
    set("k-net", (s2.net > 0 ? "+" : s2.net < 0 ? "−" : "") + fmt(Math.abs(s2.net)));
    A.save();
  }
  function bindCountInputs(c, canEdit, root) {
    if (!canEdit || !root || !root.querySelectorAll) return;
    var ins = root.querySelectorAll(".count-in");
    for (var i = 0; i < ins.length; i++) {
      if (ins[i].__bound) continue;
      ins[i].__bound = 1;
      (function (el) { el.addEventListener("input", function () { onCountInput(c, el); }); })(ins[i]);
    }
  }

  ACT["count-more"] = function () {
    if (!curCount) return;
    var host = document.querySelector('[data-more-host="count"]');
    if (!host) return;
    var from = curCount.shown, to = Math.min(from + COUNT_PAGE, curCount.lines.length);
    if (to <= from) return;
    host.insertAdjacentHTML("beforeend", curCount.lines.slice(from, to).map(function (l) {
      return countRowHtml(l, curCount.c, curCount.canEdit, curCount.cardMode);
    }).join(""));
    curCount.shown = to;
    bindCountInputs(curCount.c, curCount.canEdit, host);
    var btn = document.querySelector('[data-act="count-more"]');
    if (to >= curCount.lines.length) { if (btn && btn.parentNode) btn.parentNode.remove(); }
    else if (btn) btn.innerHTML = "عرض المزيد · ظاهر <b class=\"num\">" + fmt(to) + "</b> من <b class=\"num\">" + fmt(curCount.lines.length) + "</b>";
  };

  function diffCls(d) { return d === null ? "none" : d > 0 ? "plus" : d < 0 ? "minus" : "zero"; }

  V.count = function (r) {
    var c = countById(r.id);
    if (!c) return { html: A.shell("غير موجود", "", denied("الجرد مش موجود")) };
    if (!A.visibleWarehouses().some(function (x) { return x.id === c.wh; })) {
      return { html: A.shell("غير متاح", "", denied("الجرد ده مش من صلاحياتك")) };
    }
    var w = A.whById(c.wh);
    var draft = c.status === "draft";
    if (draft) {
      var back = restoreRescue(c);
      if (back) setTimeout(function () { A.toast("اترجعت " + back + " صنف كنت كتبتهم قبل تحديث الصفحة", "ok"); }, 400);
    }
    var canEdit = A.canEditWh(c.wh) && draft;
    /* the box keeps exactly what he typed (spaces too); trimming and word-splitting happen only for matching */
    var qRaw = String(cQ || "");
    var q = qRaw.trim();
    var qTok = q ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    var st = countStats(c);
    var lines = (c.lines || []).filter(function (l) {
      var it = A.itemById(l.item) || {};
      if (cCat && !A.catPass(it, cCat)) return false;
      var sysQty = Number(l.sys || 0);
      var typed = l.act !== null && l.act !== undefined;
      /* في الجرد: أي صنف مكتوب فيه رقم بيفضل ظاهر مهما كان فلتر الرصيد */
      if (cStock === "has" && !(sysQty > 0) && !typed) return false;
      if (cStock === "zero" && sysQty > 0 && !typed) return false;
      if (!qTok.length) return true;
      var hay = ((it.name || "") + " " + (it.code || "") + " " + (it.barcode || "") + " " + (it.cat || "")).toLowerCase();
      return qTok.every(function (t) { return hay.indexOf(t) > -1; });
    });

    /* كام صنف الفلتر خبّاهم؟ لازم يبان، مش يختفي في صمت */
    var hiddenN = (c.lines || []).length - lines.length;

    /* everything above the items stays pinned; only the count table scrolls */
    var html = '<div class="c-top">' +
      '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/wh/' + w.id + '?tab=count" data-nav>' + icon("arrowRight") + esc(w.name) + "</a>" +
      "<h1>جرد رقم " + c.no + "</h1>" +
      '<p><span class="num">' + A.fmtDate(c.date) + "</span> · " + esc(c.by) +
      ' · <span class="chip ' + (draft ? "line" : "green") + '">' + (draft ? "مسودة" : "اتسوى") + "</span></p></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn" data-act="count-print" data-id="' + c.id + '">' + icon("receipt") + "طباعة الجرد</button>" +
        (canEdit ? '<button class="btn" data-act="count-save" data-id="' + c.id + '">' + icon("check") + "حفظ الجرد</button>" +
        '<button class="btn primary" data-act="count-settle" data-id="' + c.id + '">' + icon("download") + "تسوية</button>" +
        "" : "") +
        "</div></div>";

    html += '<div class="kpis compact4">' +
      '<div class="kpi"><div class="lbl">زيادة</div><div class="val num" id="k-plus" style="color:var(--green)">' + fmt(st.plus) + '</div><div class="sub">قطعة</div><span id="k-plus-eq">' + sumUnits(c, "plus") + "</span></div>" +
      '<div class="kpi"><div class="lbl">عجز</div><div class="val num" id="k-minus" style="color:var(--red)">' + fmt(st.minus) + '</div><div class="sub">قطعة</div><span id="k-minus-eq">' + sumUnits(c, "minus") + "</span></div>" +
      '<div class="kpi"><div class="lbl">صافي الفرق</div><div class="val num" id="k-net" style="color:var(--brand)">' + ((st.net > 0 ? "+" : st.net < 0 ? "−" : "") + fmt(Math.abs(st.net))) + '</div><div class="sub">قطعة</div><span id="k-net-eq">' + sumUnits(c, "net", st.net) + "</span></div>" +
      '<div class="kpi"><div class="lbl">إجمالي القطع (الفعلي)</div><div class="val num" id="k-act" style="color:var(--teal)">' + fmt(st.act) + '</div><div class="sub">قطعة</div><span id="k-act-eq">' + sumUnitsAct(c) + "</span></div>" +
      "</div>" +
      '<div class="c-prog-line"><span>اتجرد <b class="num" id="k-done">' + fmt(st.done) + '</b> من <b class="num">' + fmt(st.total) + '</b> صنف</span>' +
        '<span class="ck-prog"><i id="k-prog" style="width:' + (st.total ? Math.round(st.done * 100 / st.total) : 0) + '%"></i></span></div>';

    html += '<div class="t-sticky"><div class="card"><div class="card-body">' +
      '<div class="c-filters">' +
        '<div class="search">' + icon("search") +
          '<input class="input" data-role="c-q" placeholder="ابحث بالاسم أو الكود أو الباركود" value="' + esc(qRaw) + '" autocomplete="off"></div>' +
        '<div class="field"><label>الفئة</label><select class="input" data-role="c-cat">' +
          '<option value="">كل الفئات</option>' +
          A.CAT_FILTERS.map(function (cc) { return '<option value="' + esc(cc) + '"' + (cCat === cc ? " selected" : "") + ">" + esc(cc) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>الرصيد</label><select class="input" data-role="c-stock">' +
          '<option value="all"' + (cStock === "all" ? " selected" : "") + ">الكل</option>" +
          '<option value="has"' + (cStock === "has" ? " selected" : "") + ">رصيد</option>" +
          '<option value="zero"' + (cStock === "zero" ? " selected" : "") + ">بدون رصيد</option>" +
        "</select></div>" +
        '<button class="btn sm ghost" type="button" data-act="count-view" title="تبديل العرض">' + icon("layers") + (cView === "cards" ? "عرض صفوف" : "عرض كروت") + "</button>" +
      "</div>" +
      '<div class="small muted t-count">' + fmt(lines.length) + " صنف" + (cCat ? " في فئة «" + esc(cCat) + "»" : "") + " · من " + fmt(st.total) +
        (hiddenN ? ' · <button type="button" class="hid-chip" data-act="count-clear-flt" data-id="' + c.id + '">مخفي بالفلتر: ' + fmt(hiddenN) + " — اضغط للعرض الكامل</button>" : "") + "</div>" +
    "</div></div></div></div>";

    var COUNT_PAGE = 40;
    var pageLines = lines.slice(0, COUNT_PAGE);
    curCount = { c: c, canEdit: canEdit, lines: lines, shown: pageLines.length, cardMode: cView === "cards" };
    html += '<div class="card"><div class="count-rows ' + (cView === "cards" ? "cards" : "rows") + '" data-more-host="count">' +
      (lines.length ? pageLines.map(function (l) { return countRowHtml(l, c, canEdit, cView === "cards"); }).join("") : '<div class="empty">مفيش أصناف بالبحث ده</div>') + "</div>" +
      (lines.length > pageLines.length ? countMoreHtml(pageLines.length, lines.length) : "") + "</div>";

    var after = function () {
      var qi = document.querySelector('[data-role="c-q"]');
      if (qi) {
        qi.addEventListener("input", function () {
          cQ = qi.value;
          cQFocus = true;
          clearTimeout(cQTimer);
          cQTimer = setTimeout(function () { cReRender(); }, 220);
        });
        if (cQFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (e) {} }
      }
      var sCat = document.querySelector('[data-role="c-cat"]');
      if (sCat) sCat.addEventListener("change", function () { cCat = sCat.value; cReRender(); });
      var sStk = document.querySelector('[data-role="c-stock"]');
      if (sStk) sStk.addEventListener("change", function () { cStock = sStk.value; cReRender(); });
      if (cRestore) {
        cRestore = false;
        var cy = cScrollY;
        requestAnimationFrame(function () { window.scrollTo(0, cy); });
      }
      bindCountInputs(c, canEdit, document);
    };
    return { html: A.shell("الجرد", esc(w.name), html), after: after };
  };

  /* علامة «تم جرده» على الصنف: بتتحفظ مع المسودة وتظهر على الموبايل والديسكتوب */
  ACT["count-clear-flt"] = function () {
    cCat = "";
    cStock = "all";
    cQ = "";
    cReRender();
  };

  ACT["count-mark"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c || c.status !== "draft") return;
    var itemId = el.getAttribute("data-item");
    var line = (c.lines || []).filter(function (x) { return x.item === itemId; })[0];
    if (!line) return;
    line.mk = !line.mk;
    A.markDirty(true);
    saveRescue(c);
    A.save();
    cReRender();
  };

  ACT["count-item-quick"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    if (!window.__itemQuick) { A.toast("مش متاح دلوقتي", "err"); return; }
    window.__itemQuick(c.wh, function (itemId) {
      c.lines.push({ item: itemId, sys: 0, act: null });
      A.save();
      cReRender();
    });
  };
  ACT["count-view"] = function () {
    cView = (cView === "cards") ? "rows" : "cards";
    try { localStorage.setItem("makhzan_count_view", cView); } catch (e) {}
    cReRender();
  };
  ACT["count-new"] = function (el) {
    var wh = el.getAttribute("data-wh");
    if (!A.canEditWh(wh)) { A.toast("الجرد للمالك أو أمين المخزن المسموح له", "err"); return; }
    if (!S.db.counts) S.db.counts = [];
    var items = A.whItems(wh);
    if (!items.length) { A.toast("المخزن مفيهوش أصناف", "err"); return; }
    var no = 0;
    S.db.counts.forEach(function (x) { if (x.wh === wh && x.no > no) no = x.no; });
    var c = {
      id: A.uid("c"), no: no + 1, wh: wh, date: A.todayISO(), by: S.user.name, status: "draft",
      lines: items.map(function (i) { return { item: i.id, sys: A.itemStock(i), act: null }; })
    };
    S.db.counts.push(c);
    A.save();
    A.go("#/count/" + c.id);
  };
  ACT["count-save"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    A.save();
    A.markDirty(false);
    clearRescue(c.id);
    A.toast("اتحفظ الجرد كمسودة", "ok");
    A.go("#/wh/" + c.wh + "?tab=count");
  };
  ACT["count-settle"] = async function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c || c.status !== "draft") return;
    if (!A.canEditWh(c.wh)) { A.toast("التسوية للمالك أو أمين المخزن المسموح له", "err"); return; }
    var lines = [];
    c.lines.forEach(function (l) {
      var d = countDiff(l);
      if (!d) return;
      lines.push({ item: l.item, qty: Math.abs(d), dir: d > 0 ? 1 : -1 });
    });
    if (!lines.length) { A.toast("مفيش فروق عشان تتسجل", "err"); return; }
    var doc = {
      id: A.uid("d"), at: A.nowStamp(), no: (await A.assignNo("adjust", c.wh)) || null, type: "adjust", wh: c.wh, party: null,
      date: c.date, note: "تسوية جرد رقم " + c.no, by: S.user.name, lines: lines
    };
    S.db.docs.push(doc);
    c.status = "settled"; c.docId = doc.id;
    A.markDirty(false);
    clearRescue(c.id);
    A.save(); A.invalidate();
    A.toast("اتعملت التسوية " + A.docNo(doc), "ok");
    A.go("#/wh/" + c.wh + "?tab=count");
  };
  ACT["form:count-search"] = function (f) {
    var q = f.q.value.trim();
    A.go("#/count/" + f.getAttribute("data-id") + (q ? "?q=" + encodeURIComponent(q) : ""));
  };

  /* ---------------- reports (owner + accountant) ---------------- */
  var REP_TABS = [["overview", "نظرة عامة"], ["stock", "الأصناف"], ["out", "مستندات الصادر"], ["in", "مستندات الوارد"], ["ret", "المرتجعات"], ["damage", "الهوالك"], ["cust", "العملاء"]];
  var REP_GROUPS = {
    out: { label: "مستندات الصادر", types: ["sale"], word: "قطعة خرجت" },
    in: { label: "مستندات الوارد", types: ["purchase"], word: "قطعة دخلت" },
    ret: { label: "المرتجعات", types: ["ret_customer", "ret_supplier"], word: "قطعة" },
    damage: { label: "الهوالك", types: ["damage"], word: "قطعة" }
  };
  function repScope() {
    var vw = A.visibleWarehouses();
    if (!vw.length) return "__none";
    if (vw.length === 1) return vw[0].id;
    return S.ui.repWh || "all";
  }
  function repDocs(types) {
    var scope = repScope();
    /* المستند الملغي مابيدخلش في أي إجمالي في التقارير */
    return S.db.docs.filter(function (d) { return !d.cancelled && types.indexOf(d.type) > -1 && A.docPass(d) && (scope === "all" || d.wh === scope); })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });
  }
  function repQty(list) {
    return list.reduce(function (s, d) { return s + Math.abs(A.docQty(d)); }, 0);
  }
  /* per item across warehouses, grouped by code/barcode/name */
  /* صفوف تقرير المخزون: سطر لكل سجل صنف فعّال (اللي له رصيد) — من غير أي دمج أو اختيار «أول سجل»،
     عشان كل تاريخ (باتش) يظهر لوحده تحت بعضه، والإجماليات تتحسب مرة واحدة لكل سجل. */
  /* صفوف تقرير المخزون: صنف واحد = صف واحد مجمّع (مهما كان له تواريخ/باتشات كتير)،
     والتفصيل بيتفتح بالضغط على الصف. أي صنف رصيده صفر مبيظهرش خالص. */
  function stockRows() {
    var scope = repScope();
    var groups = {}, ids = {};
    S.db.items.filter(function (i) { return A.itemPass(i) && (scope === "all" || i.wh === scope); }).forEach(function (i) {
      var key = i.code || i.barcode || i.name;
      var g = groups[key];
      if (!g) g = groups[key] = { key: key, name: i.name, code: i.code || "", cat: i.cat || "", inQ: 0, outQ: 0, bal: 0, by: {}, items: [] };
      g.items.push(i);
      ids[i.id] = g;
      g.by[i.wh] = (g.by[i.wh] || 0) + A.itemStock(i);
      g.bal += A.itemStock(i);
    });
    S.db.docs.forEach(function (d) {
      if (d.cancelled) return;
      var sg = A.docMeta(d.type).sign;
      d.lines.forEach(function (l) {
        var g = ids[l.item];
        if (!g) return;
        if (!A.kindPass(A.itemById(l.item))) return;
        var x = (d.type === "adjust" && l.dir) ? l.dir : sg;
        if (x > 0) g.inQ += l.qty; else g.outQ += l.qty;
      });
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    list = list.filter(function (g) { return g.bal > 0; });
    var st = A.stockFilterGet ? A.stockFilterGet() : "all";
    if (st === "zero") list = [];
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return list;
  }
  window.__stockRows = stockRows;

  /* كاش لصفوف تقرير المخزون: نفس الفلاتر + نفس إصدار البيانات = نفس النتيجة،
     فمش بنعيد حساب الأصناف والحركات في كل رسمة (ده كان أبطأ جزء في التقارير) */
  var _repCache = { sig: "", rows: null, dmap: null };
  function repCacheSig(scope) {
    var f = (S.ui && S.ui.flt) || {};
    return [scope, f.kind || "", f.stock || "", f.cat || "", f.item || "", f.from || "", f.to || "",
      (S.ui && S.ui.q) || "", (S.ui && S.ui.itemQ) || "", A.stateRev()].join("|");
  }
  function repCacheGet(scope) {
    var sig = repCacheSig(scope);
    if (_repCache.sig === sig && _repCache.rows) return _repCache;
    _repCache = { sig: sig, rows: stockRows(), dmap: repDateMap() };
    return _repCache;
  }

  /* تواريخ الإنتاج والانتهاء في التقارير: بتتجاب من الباتشات (سطور الحركات) زي شاشة المخزن،
     وبعدها تاريخ الصنف نفسه. خريطة واحدة لكل رسمة عشان تفضل سريعة. */
  function repDateMap() {
    var map = {};
    (S.db.docs || []).forEach(function (d) {
      var lines = d.lines || [];
      for (var i = 0; i < lines.length; i++) {
        var l = lines[i];
        if (!l || !l.item) continue;
        var m = map[l.item] || (map[l.item] = {});
        if (l.pdate && (!m.pdate || l.pdate < m.pdate)) m.pdate = l.pdate;
        if (l.pexp && (!m.pexp || l.pexp < m.pexp)) m.pexp = l.pexp;
      }
    });
    return map;
  }
  function repDates(g, dmap) {
    var list = (g && g.items) || [], prod = "", exp = "";
    for (var i = 0; i < list.length; i++) {
      var it = list[i], m = (dmap && dmap[it.id]) || {};
      var pd = m.pdate || it.prod || "", ed = m.pexp || it.exp || "";
      if (ed && (!exp || ed < exp)) { exp = ed; if (pd) prod = pd; }
      if (!prod && pd) prod = pd;
    }
    return { prod: prod, exp: exp };
  }

  /* الصنف اللي بيتعرض في التقارير: اللي له تاريخ إنتاج أو انتهاء (وأكبر رصيد لو فيه أكتر من واحد) */
  function repItemOf(g) {
    var list = (g && g.items) || [], best = null, bestQ = -1;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (!x || (!x.prod && !x.exp)) continue;
      var q = A.itemStock(x);
      if (!best || q > bestQ) { best = x; bestQ = q; }
    }
    return best || list[0] || null;
  }

  function repRows(list, emptyMsg, key) {
    key = key || "rep";
    if (!list.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + emptyMsg + "</div>";
    var shown = A.pager.count(key, list.length);
    A.pageTotal[key] = list.length;
    return '<div class="rows doc-grid">' + list.slice(0, shown).map(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      var net = A.docNet(d);
      var names = d.lines.map(function (l) { var it = A.itemById(l.item); return it ? esc(it.name) : ""; }).join(" · ");
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + m.label + " · " + esc(A.docTitle(d)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(w ? w.name : "") + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
        '<div class="sub" style="margin-top:3px">' + names + "</div></div>" +
        '<div class="end"><b class="num">' + (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>" + A.pager.html(key, shown, list.length);
  }
  function repLink(id, label, val, sub, tone) {
    return '<a class="kpi kpi-link" href="#/reports?tab=' + id + '" data-nav><div class="lbl">' + label + "</div>" +
      '<div class="val num"' + (tone ? ' style="color:' + tone + '"' : "") + ">" + val + "</div>" +
      '<div class="sub">' + sub + '</div><span class="kpi-go">' + icon("chevron") + "</span></a>";
  }
  /* per-item aggregation for returns / damages */
  function aggRows(types, rt) {
    var scope = repScope();
    var map = {};
    S.db.docs.forEach(function (d) {
      if (types.indexOf(d.type) < 0) return;
      if (rt && rt !== "all" && d.type !== rt) return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      d.lines.forEach(function (l) {
        var g = map[l.item];
        if (!g) { g = map[l.item] = { item: l.item, qty: 0, by: {}, docs: {} }; }
        g.qty += l.qty;
        g.by[d.wh] = (g.by[d.wh] || 0) + l.qty;
        g.docs[d.id] = 1;
      });
    });
    var list = Object.keys(map).map(function (k) { return map[k]; });
    list.forEach(function (g) { g.count = Object.keys(g.docs).length; });
    list.sort(function (a, b) { return b.qty - a.qty; });
    return list;
  }
  function aggTable(list, emptyMsg, key) {
    key = key || "agg";
    if (!list.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + emptyMsg + "</div>";
    var shown = A.pager.count(key, list.length);
    A.pageTotal[key] = list.length;
    return '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
      '<th class="st-name">\u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a</th><th>\u0643\u0648\u062f \u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f</th><th>\u0627\u0644\u0625\u0646\u062a\u0627\u062c</th><th>\u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621</th>' +
      '<th>\u0643\u0631\u062a\u0648\u0646\u0629</th><th>\u0639\u0644\u0628\u0629</th><th>\u0642\u0637\u0639\u0629</th>' +
      A.visibleWarehouses().map(function (w) { return '<th><i class="wh-dot" style="background:' + w.color + '"></i>' + esc(w.short || w.name) + "</th>"; }).join("") +
      '<th>\u0639\u062f\u062f \u0627\u0644\u062d\u0631\u0643\u0627\u062a</th></tr></thead><tbody>' +
      list.slice(0, shown).map(function (g) {
        var it = A.itemById(g.item) || {};
        var p = A.parts(it, g.qty);
        return "<tr><td class='st-name'>" + esc(it.name || "\u2014") + "</td>" +
          "<td class='b'>" + fmt(g.qty) + "</td>" +
          "<td class='n'>" + esc(it.code || "\u2014") + "</td>" +
          "<td class='n'>" + esc(it.barcode || "\u2014") + "</td>" +
          "<td>" + (it.prod ? A.fmtDateShort(it.prod) : "\u2014") + "</td>" +
          "<td>" + (it.exp ? A.fmtDateShort(it.exp) : "\u2014") + "</td>" +
          "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
          A.visibleWarehouses().map(function (w) { return "<td>" + fmt(g.by[w.id] || 0) + "</td>"; }).join("") +
          "<td>" + fmt(g.count) + "</td></tr>";
      }).join("") + "</tbody></table></div>" + A.pager.html(key, shown, list.length);
  }

  /* totals here cover all time, so fill in any movements older than the opening window first */
  function needAll() {
    if (!window.CloudSync || !CloudSync.ensureAllDocs) return;
    var have = CloudSync.docsFrom ? CloudSync.docsFrom() : "";
    if (have && have <= "1971-01-01") return;
    CloudSync.ensureAllDocs(function (ok) { if (ok) { A.invalidate(); A.render(); } });
  }

  /* تفصيل الصف: كل سجل للصنف (مخزن + تواريخ) وكل باتش جواه وكميته */
  function repDetailHtml(g) {
    var rows = (g.items || []).map(function (it) {
      var w = A.whById(it.wh) || { name: it.wh || "—" };
      var bts = [];
      try { bts = (A.batchInfo(it.id, it.wh) || []).filter(function (b) { return b.qty > 0; }); } catch (e) {}
      var bHtml = bts.length ? '<div class="rd-bts">' + bts.map(function (b) {
        return '<span class="rd-bt"><b class="num">' + esc(b.batch || "—") + "</b> · متاح " + fmt(b.qty) +
          (b.pexp ? " · ينتهي " + A.fmtDate(b.pexp) : "") + (b.pdate ? " · إنتاج " + A.fmtDate(b.pdate) : "") + "</span>";
      }).join("") + "</div>" : "";
      return '<div class="rd-rec"><div class="rd-line"><b>' + esc(w.name) + "</b>" +
        '<span class="num">الكمية ' + fmt(A.itemStock(it)) + "</span>" +
        "<span>إنتاج " + (it.prod ? A.fmtDate(it.prod) : "—") + "</span>" +
        "<span>انتهاء " + (it.exp ? A.fmtDate(it.exp) : "—") + "</span>" +
        '<a class="rd-open" href="#/item/' + esc(it.id) + '" data-nav>افتح الصنف</a></div>' + bHtml + "</div>";
    }).join("");
    return '<div class="rd-wrap">' + rows + "</div>";
  }
  /* إجماليات التقرير: بتتحسب على كل أصناف النطاق زي الأول بالظبط، عشان أرقام الوارد/الصادر/الرصيد
     ماتتغيرش لما نخفي الأصناف اللي رصيدها صفر من الجدول */
  function repTotals() {
    var scope = repScope(), ids = {}, inQ = 0, outQ = 0, bal = 0;
    S.db.items.forEach(function (i) {
      if (!A.itemPass(i) || (scope !== "all" && i.wh !== scope)) return;
      ids[i.id] = 1; bal += A.itemStock(i);
    });
    S.db.docs.forEach(function (d) {
      if (d.cancelled) return;
      var sg = A.docMeta(d.type).sign;
      (d.lines || []).forEach(function (l) {
        if (!ids[l.item]) return;
        if (!A.kindPass(A.itemById(l.item))) return;
        var x = (d.type === "adjust" && l.dir) ? l.dir : sg;
        if (x > 0) inQ += l.qty; else outQ += l.qty;
      });
    });
    return { inQ: inQ, outQ: outQ, bal: bal };
  }
  V.reports = function (r) {
    if (!A.canReports()) return { html: A.shell("غير متاح", "", '<div class="empty"><div class="ico">' + icon("lock") + '</div>التقارير مش ضمن صلاحياتك</div>') };
    needAll();
    var tab = r.q.tab || "overview";
    if (tab !== "overview" && tab !== "stock" && tab !== "cust" && !REP_GROUPS[tab]) tab = "overview";
    var html = '';
    var scope = repScope();
    html += '<div class="tabs-row" style="margin-bottom:10px"><div class="seg rep-seg">' + REP_TABS.map(function (t) {
      var cls = (tab === t[0] ? "active" : "") + (t[0] === "stock" ? " stock-tab" : "");
      return '<a href="#/reports?tab=' + t[0] + '" data-nav class="' + cls.trim() + '">' + t[1] + "</a>";
    }).join("") + "</div></div>";
    if (A.visibleWarehouses().length > 1) html += '<div class="rep-wh-row">' +
      '<button class="rep-wh' + (scope === "all" ? " on" : "") + '" data-act="rep-wh" data-w="all">' + icon("layers") + "الإجمالي</button>" +
      A.visibleWarehouses().map(function (w) {
        return '<button class="rep-wh' + (scope === w.id ? " on" : "") + '" data-act="rep-wh" data-w="' + w.id + '"><span class="wh-dot" style="background:' + w.color + '"></span>' + esc(w.short || w.name) + "</button>";
      }).join("") + "</div>";
    html += A.filterBar("", true, true);

    var vItems = r.q.view === "items";
    var rtSel = r.q.rt || "all";
    if (tab === "ret" || tab === "damage") {
      html += '<div class="tabs-row" style="margin:10px 0 0"><div class="seg">' +
        '<a href="#/reports?tab=' + tab + '" data-nav class="' + (vItems ? "" : "active") + '">\u0627\u0644\u062d\u0631\u0643\u0627\u062a</a>' +
        '<a href="#/reports?tab=' + tab + '&view=items" data-nav class="' + (vItems ? "active" : "") + '">\u0627\u0644\u0623\u0635\u0646\u0627\u0641</a></div></div>';
      if (tab === "ret") {
        html += '<div class="tabs-row" style="margin:8px 0 0"><div class="seg">' +
          [["all", "\u0627\u0644\u0643\u0644"], ["ret_customer", "\u0645\u0631\u062a\u062c\u0639 \u0639\u0645\u064a\u0644"], ["ret_supplier", "\u0645\u0631\u062a\u062c\u0639 \u0645\u0648\u0631\u062f"]].map(function (c) {
            return '<a href="#/reports?tab=ret' + (vItems ? "&view=items" : "") + '&rt=' + c[0] + '" data-nav class="' + (rtSel === c[0] ? "active" : "") + '">' + c[1] + "</a>";
          }).join("") + "</div></div>";
      }
    }

    if (tab === "overview") {
      var g = { out: repDocs(REP_GROUPS.out.types), inn: repDocs(REP_GROUPS.in.types), ret: repDocs(REP_GROUPS.ret.types), damage: repDocs(REP_GROUPS.damage.types) };
      html += '<div class="kpis">' +
        repLink("out", "مستندات الصادر", fmt(g.out.length) + " إذن", fmt(repQty(g.out)) + " قطعة خرجت") +
        repLink("in", "مستندات الوارد", fmt(g.inn.length) + " فاتورة", fmt(repQty(g.inn)) + " قطعة دخلت") +
        repLink("ret", "المرتجعات", fmt(g.ret.length) + " مرتجع", fmt(repQty(g.ret)) + " قطعة") +
        repLink("damage", "الهوالك", fmt(g.damage.length) + " تسجيل", fmt(repQty(g.damage)) + " قطعة", g.damage.length ? "var(--red)" : "") +
        "</div>";
      var inAll = repQty(g.inn) + repQty(g.ret.filter(function (d) { return d.type === "ret_customer"; }));
      var outAll = repQty(g.out) + repQty(g.ret.filter(function (d) { return d.type === "ret_supplier"; }));
      var scopedItems = S.db.items.filter(function (i) { return A.itemPass(i) && (repScope() === "all" || i.wh === repScope()); });
      var stockNow = scopedItems.reduce(function (s, i) { return s + A.itemStock(i); }, 0);
      var scopedDocs = S.db.docs.filter(function (d) { return A.docPass(d) && (repScope() === "all" || d.wh === repScope()); });
      var lowItems = scopedItems.filter(function (i) { return A.stockState(i).cls !== "green"; });
      var nearItems = scopedItems.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; });
      var adjDocs = repDocs(["adjust"]);
      html += '<div class="kpis" style="margin-top:12px">' +
        kpi("الداخل للمخازن", fmt(inAll), "قطعة") +
        kpi("الخارج من المخازن", fmt(outAll), "قطعة") +
        kpi("في المخازن دلوقتي", fmt(stockNow), "قطعة") +
        kpi("عدد الحركات", fmt(scopedDocs.length), "عملية") +
        "</div>";
      html += '<div class="kpis" style="margin-top:12px">' +
        kpi("نواقص", fmt(lowItems.length) + " صنف", "قرب النفاد أو نفدت", lowItems.length ? "var(--orange)" : "") +
        kpi("قرب الانتهاء", fmt(nearItems.length) + " صنف", "محتاجة متابعة", nearItems.length ? "var(--red)" : "") +
        kpi("تسويات الجرد", fmt(adjDocs.length) + " تسوية", fmt(repQty(adjDocs)) + " قطعة اتعّدلت") +
        "</div>";
      html += '<div class="section-title" style="margin:20px 0 10px"><h2>حسب المخزن</h2></div>' + (window.__whCards ? window.__whCards() : "");
    } else if (tab === "stock") {
      var _rc = repCacheGet(scope);
      var rows = _rc.rows;
      var dmap = _rc.dmap;
      var tt = repTotals();
      var totIn = tt.inQ, totOut = tt.outQ, totBal = tt.bal;
      html += '<div class="kpis rep-kpis">' +
        kpi("الوارد الإجمالي", fmt(totIn), "قطعة") +
        kpi("الصادر الإجمالي", fmt(totOut), "قطعة") +
        kpi("الرصيد الحالي", fmt(totBal), "قطعة") +
        kpi("أصناف لها رصيد", fmt(rows.length), "صنف") +
        "</div>";
      /* اختيار شكل العرض: كروت أو صفوف */
      var sv = S.ui.stockView === "cards" ? "cards" : "rows";
      /* جدول المخزون بيعرض ٤٠ صنف في المرة: ٣٠٠٠ صنف مرة واحدة كانوا بيوصلوا ٣٠ ثانية على الموبايل */
      var stKey = "stock|" + scope + "|" + sv;
      var stShown = A.pager.count(stKey, rows.length);
      var stPage = rows.slice(0, stShown);
      A.pageTotal[stKey] = rows.length;
      html += '<div class="tabs-row" style="margin-top:14px"><div class="seg stock-seg">' +
        '<button type="button" class="' + (sv === "cards" ? "active" : "") + '" data-act="stock-view" data-v="cards">كروت</button>' +
        '<button type="button" class="' + (sv === "rows" ? "active" : "") + '" data-act="stock-view" data-v="rows">صفوف</button></div></div>';
      html += '<div class="xl-bar" style="margin-top:12px"><button class="btn ghost rep-soft" data-act="xl-stock-pdf">' + icon("receipt") + "طباعة PDF</button>" +
        '<button class="btn ghost rep-soft" data-act="xl-stock-export">' + icon("download") + "تصدير إكسل</button></div>";
      if (sv === "cards") {
        /* نفس كارت الأصناف اللي في شاشة المخازن بالحرف: نفس الكلاسات والتصميم */
        html += '<div class="mobile-cards mc-grid items-cards">' + (stPage.length ? stPage.map(function (g) {
          var it = repItemOf(g);
          var rd = repDates(g, dmap);
          var ex = it ? A.expState(it) : null;
          return '<div class="icell"><a class="item-row" href="#/item/' + (it ? it.id : "") + '" data-nav>' +
            '<div class="ir-top"><div class="ir-name">' + esc(g.name) + "</div>" +
              '<div class="ir-qty"><b class="num q-num">' + fmt(g.bal) + "</b><span>قطعة</span></div></div>" +
            '<div class="ir-meta num"><span>كود ' + esc(g.code || "—") + "</span>" +
              (it && it.barcode ? '<span class="bc">' + esc(it.barcode) + "</span>" : "") + "</div>" +
            '<div class="ir-fields">' +
              '<div class="ir-f"><span>الإنتاج</span><b class="num">' + (A.fmtDateShort(rd.prod) || "—") + "</b></div>" +
              '<div class="ir-f"><span>الانتهاء</span><b class="num">' + (A.fmtDateShort(rd.exp) || "—") + "</b></div>" +
            "</div>" +
            '<div class="ir-foot">' + (it ? A.qtyEqBig(it, g.bal) : "") +
              '<span class="ir-chips">' + (ex ? '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span>" : "") + "</span></div>" +
            "</a></div>";
        }).join("") : '<div class="empty">مفيش أصناف في الفلتر ده</div>') + "</div>" + A.pager.html(stKey, stShown, rows.length);
      } else {
      html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>كل صنف على المخازن</h2><span class="spacer"></span>' +
        '<span class="chip line num">' + rows.length + " صنف</span></div>" +
        (rows.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
          '<th class="st-name">\u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0642\u0637\u0639\u0629</th><th>\u0643\u0648\u062f \u0627\u0644\u0635\u0646\u0641</th><th>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f</th><th>\u0627\u0644\u0625\u0646\u062a\u0627\u062c</th><th>\u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621</th>' +
          '<th>\u0643\u0631\u062a\u0648\u0646\u0629</th><th>\u0639\u0644\u0628\u0629</th><th>\u0642\u0637\u0639\u0629</th>' +
          A.visibleWarehouses().map(function (w) { return '<th><i class="wh-dot" style="background:' + w.color + '"></i>' + esc(w.short || w.name) + "</th>"; }).join("") +
          '<th>\u0648\u0627\u0631\u062f</th><th>\u0635\u0627\u062f\u0631</th><th>الإجمالي المتاح</th></tr></thead><tbody>' +
          stPage.map(function (g) {
            var it = repItemOf(g);
            var rd = repDates(g, dmap);
            var p = it ? A.parts(it, g.bal) : { cartons: 0, boxes: 0, pieces: 0 };
            var nRec = (g.items || []).length;
            var open = !!(S.ui.repOpen && S.ui.repOpen[g.key]);
            var colspan = 12 + A.visibleWarehouses().length;
            return "<tr class='rep-row" + (open ? " open" : "") + "' data-act='rep-expand' data-key='" + esc(g.key) + "'>" +
              "<td class='st-name'>" + esc(g.name) + (nRec > 1 ? " <span class='chip line num'>" + nRec + " تواريخ</span>" : "") + "</td>" +
              "<td class='b'>" + fmt(g.bal) + "</td>" +
              "<td class='n'>" + esc(g.code || "\u2014") + bchip(it) + "</td>" +
              "<td class='n'>" + esc(it && it.barcode ? it.barcode : "\u2014") + "</td>" +
              "<td>" + (A.fmtDateShort(rd.prod) || "\u2014") + "</td>" +
              "<td>" + (A.fmtDateShort(rd.exp) || "\u2014") + "</td>" +
              "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
              A.visibleWarehouses().map(function (w) { return "<td>" + fmt(g.by[w.id] || 0) + "</td>"; }).join("") +
              "<td>" + fmt(g.inQ) + "</td><td>" + fmt(g.outQ) + "</td><td class='b'>" + fmt(g.bal) + "</td>" +
              "</tr>" + (open ? "<tr class='rep-detail'><td colspan='" + colspan + "'>" + repDetailHtml(g) + "</td></tr>" : "");
          }).join("") +
          "</tbody></table></div>" : '<div class="empty">\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647</div>') + "</div>" + A.pager.html(stKey, stShown, rows.length);
      }
    } else if (tab === "cust") {
      html += custReportHTML();
    } else {
      var grp = REP_GROUPS[tab];
      var list = repDocs(tab === "ret" && rtSel !== "all" ? [rtSel] : grp.types);
      var perWh = {};
      list.forEach(function (d) { perWh[d.wh] = (perWh[d.wh] || 0) + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); });
      html += '<div class="kpis">' +
        kpi("عدد الحركات", fmt(list.length), grp.label) +
        kpi("إجمالي القطع", fmt(repQty(list)), grp.word) +
        kpi("آخر حركة", list.length ? A.fmtDateShort(list[0].date) : "—", list.length ? A.docLabel(list[0]) : "مفيش") +
        kpi("مخازن فيها حركة", fmt(Object.keys(perWh).length), "مخزن") +
        "</div>";
      if (vItems) {
        var agg = aggRows(grp.types, tab === "ret" ? rtSel : "all");
        var aggTotal = agg.reduce(function (x, g) { return x + g.qty; }, 0);
        html += '<div class="card stock-card" style="margin-top:16px"><div class="card-head"><h2>' + grp.label + ' \u00b7 \u0627\u0644\u0623\u0635\u0646\u0627\u0641</h2><span class="spacer"></span>' +
          '<span class="chip line num">' + agg.length + " \u0635\u0646\u0641 \u00b7 " + fmt(aggTotal) + " \u0642\u0637\u0639\u0629</span></div>" +
          aggTable(agg, "\u0645\u0641\u064a\u0634 \u0623\u0635\u0646\u0627\u0641 \u0641\u064a \u0627\u0644\u0641\u0644\u062a\u0631 \u062f\u0647", "agg|" + tab + "|" + (tab === "ret" ? rtSel : "all") + "|" + scope) + "</div>";
      } else {
        html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>' + grp.label + '</h2><span class="spacer"></span>' +
          '<span class="chip line num">' + list.length + " \u062d\u0631\u0643\u0629</span></div>" + repRows(list, "\u0645\u0641\u064a\u0634 " + grp.label + " \u0644\u0633\u0647", "rep|" + tab + "|" + rtSel + "|" + scope) + "</div>";
      }
      var whTab = tab === "out" ? "out" : tab === "in" ? "in" : tab === "ret" ? "ret" : "damages";
      html += '<div class="card" style="margin-top:14px"><div class="card-head"><h2>التوزيع على المخازن</h2></div><div class="rows">' +
        A.visibleWarehouses().map(function (w) {
          return '<a class="row" href="#/wh/' + w.id + '?tab=' + whTab + '" data-nav><span class="wh-dot" style="background:' + w.color + '"></span>' +
            '<div class="grow"><div class="title">' + esc(w.name) + '</div></div>' +
            '<div class="end"><b class="num">' + fmt(perWh[w.id] || 0) + '</b><span>قطعة</span></div></a>';
        }).join("") + "</div></div>";
    }
    /* أرقام المخازن التانية للأمين: أصناف وكميات بس، قراءة من السيرفر */
    try {
      var visIds = A.visibleWarehouses().map(function (w) { return w.id; });
      var others = (S.db.warehouses || []).filter(function (w) { return visIds.indexOf(w.id) < 0; });
      var wr = (A.whReport && A.whReport()) || [];
      if (others.length && wr.length) {
        html += '<div class="section-title" style="margin:20px 0 10px"><h2>أرقام المخازن التانية</h2></div>';
        html += '<div class="small muted" style="margin:-4px 0 10px">الأصناف والكميات بس · قراءة</div>';
        others.forEach(function (w) {
          var rows = wr.filter(function (x) { return x.wh === w.id; });
          var tot = rows.reduce(function (s, x) { return s + Number(x.qty || 0); }, 0);
          html += '<div class="card" style="margin-bottom:10px"><div class="card-head"><h2>' + esc(w.name) + '</h2><span class="spacer"></span><span class="chip num">' + fmt(tot) + ' قطعة</span></div>';
          html += rows.length ? '<div class="rows">' + rows.map(function (x) {
            return '<div class="row"><div class="grow"><div class="title">' + esc(x.name) + '</div><div class="sub"><span class="num">' + esc(x.code || "") + '</span></div></div><div class="num b">' + fmt(Number(x.qty || 0)) + '</div></div>';
          }).join("") + "</div>" : '<div class="pad muted small">مفيش كميات</div>';
          html += "</div>";
        });
      }
    } catch (e) {}
    return { html: A.shell("التقارير", "", html) };
  };

  V.movements = function (r) {
    if (!A.can("stock") && !A.can("accounting")) return { html: A.shell("غير متاح", "", denied("سجل الحركات مش ضمن صلاحياتك")) };
    var filter = r.q.type || "all";
    var whFilter = r.q.wh || "";
    var docs = S.db.docs.filter(function (d) {
      if (d.type === "damage") return false;
      if (filter !== "all" && d.type !== filter) return false;
      if (whFilter && d.wh !== whFilter) return false;
      return A.docPass(d);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });

    var html = '<div class="page-head"><div class="ttl"><h1>سجل الحركات</h1></div></div>' + A.filterBar("");
    var chips = [["all", "الكل"], ["sale", "صادر"], ["purchase", "وارد"], ["ret_supplier", "مرتجع موردين"], ["ret_customer", "مرتجع عملاء"], ["adjust", "تسوية جرد"]];
    html += '<div class="tabs-row"><div class="seg">' + chips.map(function (c) {
      return '<a href="#/movements?type=' + c[0] + (whFilter ? "&wh=" + whFilter : "") + '" data-nav class="' + (filter === c[0] ? "active" : "") + '">' + c[1] + "</a>";
    }).join("") + "</div><span class=\"spacer\"></span>" +
      '<select class="select" style="max-width:180px" data-act="filter-wh"><option value="">كل المخازن</option>' +
      A.visibleWarehouses().map(function (w) { return '<option value="' + w.id + '"' + (whFilter === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") + "</select></div>";
    html += '<div class="card">' + docsTableLocal(docs, "mov|" + filter + "|" + whFilter) + "</div>";
    return { html: A.shell("سجل الحركات", "", html) };
  };
  ACT["filter-wh"] = function (el) {
    var r = A.route();
    A.go("#/movements?type=" + (r.q.type || "all") + (el.value ? "&wh=" + el.value : ""));
  };
  function docsTableLocal(docs, key) {
    key = key || "mov";
    if (!docs.length) return '<div class="empty"><div class="ico">' + icon("list") + "</div>مفيش حركات بالفلتر ده</div>";
    var shown = A.pager.count(key, docs.length);
    A.pageTotal[key] = docs.length;
    return '<div class="rows doc-grid">' + docs.slice(0, shown).map(function (d) {
      var m = A.docMeta(d.type);
      var net = A.docNet(d);
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docHead(d)) + '</div>' +
        '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.whById(d.wh).name) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div></div>" +
        '<div class="end"><b class="num">' + (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>" + A.pager.html(key, shown, docs.length);
  }

  /* ---------------- settings ---------------- */
  /* ---------------- change log (owner only) ---------------- */
  var AR_M = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var EN_M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var AUDIT_PER = 20;
  var auditState = { from: "", to: "", uid: "", op: "", page: 0, rows: [], total: 0, loaded: false, loading: false, users: null, err: "" };

  function auditWhen(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return "—";
    var h = d.getHours(), ap = h < 12 ? "AM" : "PM", hh = h % 12;
    if (!hh) hh = 12;
    return d.getDate() + " " + (A.lang() === "en" ? EN_M : AR_M)[d.getMonth()] + " " + d.getFullYear() + " · " + hh + ":" +
      String(d.getMinutes()).padStart(2, "0") + " " + ap;
  }
  function auditOp(op) {
    if (op === "insert") return "إضافة";
    if (op === "delete") return "حذف";
    if (op === "update") return "تعديل";
    return op || "—";
  }
  function auditKind(k) {
    k = String(k || "");
    if (k.indexOf("doc/") === 0) return "مستند";
    if (k.indexOf("it/") === 0) return "صنف";
    if (k.indexOf("state/") === 0) return "بيانات";
    return "أخرى";
  }
  function auditKey(k) { return String(k || "").replace(/^(doc|it|state)\//, ""); }

  function loadAudit() {
    if (!window.CloudSync || !window.CloudSync.auditFeed) return;
    auditState.loading = true;
    window.CloudSync.auditFeed({
      from: auditState.from ? auditState.from + "T00:00:00" : null,
      to: auditState.to ? auditState.to + "T23:59:59" : null,
      uid: auditState.uid || null,
      op: auditState.op || null,
      limit: AUDIT_PER,
      offset: auditState.page * AUDIT_PER
    }).then(function (rows) {
      auditState.rows = rows || [];
      auditState.total = auditState.rows.length ? Number(auditState.rows[0].total || auditState.rows.length) : 0;
      auditState.loaded = true; auditState.loading = false; auditState.err = "";
      A.render();
    }).catch(function (err) {
      auditState.rows = []; auditState.loaded = true; auditState.loading = false;
      auditState.err = (err && err.message) || "مش قادر أجيب السجل";
      A.render();
    });
  }
  function loadAuditUsers() {
    if (!window.CloudSync || !window.CloudSync.auditUsers) { auditState.users = []; return; }
    window.CloudSync.auditUsers().then(function (u) { auditState.users = u || []; A.render(); })
      .catch(function () { auditState.users = []; });
  }

  function auditView() {
    if (auditState.users === null) loadAuditUsers();
    if (!auditState.loaded && !auditState.loading) loadAudit();

    var pages = Math.max(1, Math.ceil(auditState.total / AUDIT_PER));
    var html = '<div class="tabs-row"><h2>سجل التغييرات</h2><span class="chip line num">' + fmt(auditState.total) + "</span></div>";
    html += '<div class="card pad">' +
      '<div class="field"><label>من تاريخ</label><input class="input num" type="date" id="af-from" value="' + esc(auditState.from) + '"></div>' +
      '<div class="field" style="margin-top:12px"><label>إلى تاريخ</label><input class="input num" type="date" id="af-to" value="' + esc(auditState.to) + '"></div>' +
      '<div class="field" style="margin-top:12px"><label>المستخدم</label><select class="select" id="af-uid"><option value="">الكل</option>' +
        (auditState.users || []).map(function (u) {
          return '<option value="' + esc(u.uid) + '"' + (auditState.uid === u.uid ? " selected" : "") + ">" +
            esc(u.uname || "غير معروف") + " (" + fmt(u.n) + ")</option>";
        }).join("") + "</select></div>" +
      '<div class="field" style="margin-top:12px"><label>نوع العملية</label><select class="select" id="af-op">' +
        ["", "insert", "update", "delete"].map(function (o) {
          return '<option value="' + o + '"' + (auditState.op === o ? " selected" : "") + ">" +
            (o ? auditOp(o) : "الكل") + "</option>";
        }).join("") + "</select></div>" +
      '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">' +
        '<button class="btn primary" data-act="audit-apply">عرض</button>' +
        '<button class="btn ghost" data-act="audit-clear">مسح الفلاتر</button>' +
      "</div></div>";

    if (auditState.err) {
      html += '<div class="notice grey" style="margin-top:14px">' + icon("alert") + "<div>" + esc(auditState.err) + "</div></div>";
    } else if (!auditState.rows.length) {
      html += '<div class="card" style="margin-top:14px"><div class="empty"><div class="ico">' + icon("list") +
        "</div>مفيش حركات في الفترة دي</div></div>";
    } else {
      html += '<div class="card" style="margin-top:14px"><div class="rows">' + auditState.rows.map(function (r) {
        var ico = r.op === "delete" ? "trash" : (r.op === "insert" ? "plus" : "edit");
        return '<div class="row"><span class="row-ico">' + icon(ico) + "</span>" +
          '<div class="grow"><div class="title">' + esc(r.uname || "غير معروف") + " · " + auditOp(r.op) + "</div>" +
            '<div class="sub num">' + auditWhen(r.at) + " · " + auditKind(r.k) +
            (r.wh ? " · " + esc(r.wh) : "") + "</div></div>" +
          '<div class="end"><b class="num" style="font-size:11px">' + esc(auditKey(r.k)) + "</b></div></div>";
      }).join("") + "</div></div>";
      html += '<div class="tabs-row" style="margin-top:12px"><span class="small">صفحة ' + (auditState.page + 1) + " من " + pages + '</span><span class="spacer"></span>' +
        '<button class="btn ghost" data-act="audit-page" data-page="-1"' + (auditState.page <= 0 ? " disabled" : "") + ">السابق</button>" +
        '<button class="btn ghost" data-act="audit-page" data-page="1"' + (auditState.page + 1 >= pages ? " disabled" : "") + ">التالي</button></div>";
    }
    return html;
  }

  ACT["audit-apply"] = function () {
    function g(id) { var e = document.getElementById(id); return e ? e.value : ""; }
    auditState.from = g("af-from");
    auditState.to = g("af-to");
    auditState.uid = g("af-uid");
    auditState.op = g("af-op");
    auditState.page = 0; auditState.loaded = false;
    loadAudit();
  };
  ACT["audit-clear"] = function () {
    auditState.from = ""; auditState.to = ""; auditState.uid = ""; auditState.op = "";
    auditState.page = 0; auditState.loaded = false;
    loadAudit();
  };
  ACT["audit-page"] = function (el) {
    var p = parseInt(el.getAttribute("data-page"), 10) || 0;
    auditState.page = Math.max(0, auditState.page + p);
    auditState.loaded = false;
    loadAudit();
  };

  V.settings = function (r) {
    if (!A.can("settings")) return { html: A.shell("غير متاح", "", denied("الإعدادات للمالك بس")) };
    var tab = r.tab || "users";
    var html = '<div class="page-head"><div class="ttl"><h1>الإعدادات</h1><p>المستخدمين والصلاحيات والعرض والطباعة</p></div></div>';
    html += '<div class="seg" style="margin-bottom:16px">' +
      '<a href="#/settings/users" data-nav class="' + (tab === "users" ? "active" : "") + '">المستخدمون</a>' +
      '<a href="#/settings/display" data-nav class="' + (tab === "display" ? "active" : "") + '">العرض والطباعة</a>' +
      '<a href="#/settings/backup" data-nav class="' + (tab === "backup" ? "active" : "") + '">نسخة احتياطية</a>' +
      '<a href="#/settings/audit" data-nav class="' + (tab === "audit" ? "active" : "") + '">سجل التغييرات</a>' +
      '<a href="#/settings/transfers" data-nav class="' + (tab === "transfers" ? "active" : "") + '">التحويل بين المخازن</a>' +
      '<a href="#/parties" data-nav>الموردون والعملاء</a>' +
      "</div>";

    html += '<div class="card pad lang-card"><div class="lang-row"><span>لغة التطبيق</span>' +
      '<div class="seg lang-seg">' +
        '<button type="button" class="' + (A.lang() !== "en" ? "active" : "") + '" data-act="set-lang" data-lang="ar">العربية</button>' +
        '<button type="button" class="' + (A.lang() === "en" ? "active" : "") + '" data-act="set-lang" data-lang="en">English</button>' +
      "</div></div></div>";

    html += '<div class="card pad lang-card"><div class="lang-row"><span>تحديث النظام</span>' +
      '<div style="display:flex;align-items:center;gap:10px">' +
        '<button type="button" class="btn sm" data-act="app-refresh">تحديث</button>' +
      '</div></div>' +
      '<div style="font-size:12px;color:#6b7280;margin-top:8px">لو الشاشة مش بتظهر آخر نسخة، اضغط «تحديث» عشان يمسح الكاش وينزّل النسخة الجديدة. رقم الإصدار ظاهر جنب شارة «متزامن» فوق.</div></div>';

    if (tab === "users") html += usersView();
    if (tab === "display") html += displayView();
    if (tab === "backup") html += backupView();
    if (tab === "audit") html += auditView();
    if (tab === "transfers") html += transfersView();

    return { html: A.shell("الإعدادات", "", html) };
  };

  /* التحويل بين المخازن: مكان واحد واضح في الإعدادات + شاشة التحويل نفسها */
  function transfersView() {
    var editable = S.db.warehouses.filter(function (w) { return A.canEditWh(w.id); });
    var pend = (A.transfers() || []).filter(function (t) { return trStatusOf(t) === "pending"; });
    var html = '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>تحويل جديد</h2><span class="spacer"></span><span class="chip line num">' + fmt(pend.length) + ' منتظر</span></div>' +
      '<div class="card-body"><div class="field"><label>من مخزن</label><select class="input" data-role="ts-from">' +
        editable.map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + " · متاح " + fmt(A.whStock(w.id)) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="small muted" style="margin:8px 0 12px">التحويل بين أي مخزنين: تختار المخزن اللي بيطلع منه والمخزن اللي بيستلم، والكمية بتتحول بعد الاستلام بس. الباتش بيتنقل زي ما هو مع تاريخ الانتهاء.</div>' +
      '<button class="btn primary" type="button" data-act="ts-open">' + icon("in") + "فتح شاشة التحويل</button>" +
      '<a class="btn" href="#/transfers" data-nav style="margin-inline-start:8px">كل التحويلات</a>' +
      "</div></div>";
    if (!editable.length) html = '<div class="empty"><div class="ico">' + icon("box") + "</div>مش من صلاحياتك تحوّل من أي مخزن</div>";
    return html;
  }
  ACT["ts-open"] = function () {
    var el = document.querySelector('[data-role="ts-from"]');
    A.go("#/transfer-new?from=" + (el ? el.value : ""));
  };
  var PERMS = [
    ["stock", "إدارة المخزون", "box"],
    ["purchases", "الوارد", "truck"],
    ["sales", "الصادر", "cart"],
    ["accounting", "الحسابات", "wallet"],
    ["settings", "الإعدادات", "settings"]
  ];
  var ROLES = [["owner", "مالك"], ["whmgr", "مدير المخازن"], ["keeper", "أمين مخزن"], ["accountant", "محاسب"], ["production", "إنتاج"]];

  function secTags(u) {
    if (u.role === "owner") return '<span class="tag">كل الأقسام · يعدل</span>';
    var out = [];
    A.SECTIONS.forEach(function (s) {
      var lv = A.secLevel(u, s[0]);
      if (lv === "none") return;
      out.push('<span class="tag">' + s[1] + (lv === "edit" ? " · يعدل" : " · يشوف") + "</span>");
    });
    return out.join("") || '<span class="tag">بدون أقسام</span>';
  }
  function whTags(u) {
    if (u.role === "owner") return '<span class="tag">كل المخازن · يعدل</span>';
    var vw = (u.viewWhs || []).map(function (id) { return A.whById(id); }).filter(Boolean);
    var ew = (u.editWhs || []).map(function (id) { return A.whById(id); }).filter(Boolean);
    function names(list) { return list.map(function (w) { return esc(w.name); }).join(" · "); }
    return '<span class="tag">يشوف: ' + (vw.length ? names(vw) : "مفيش") + "</span>" +
      '<span class="tag">يعدل: ' + (ew.length ? names(ew) : "مفيش") + "</span>";
  }
  function pwReqRows() {
    var list = A.pwreqs();
    if (!list.length) return "";
    var rows = list.map(function (q) {
      var u = S.db.users.filter(function (x) { return String(x.username).toLowerCase() === String(q.username).toLowerCase(); })[0];
      var d = new Date(Number(q.at) || Date.now());
      var iso = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      var hh = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
      var nm = u ? esc(u.name) : esc(q.username);
      var col = A.userColor(u || {});
      return '<div class="row"><span class="avatar brand" style="background:color-mix(in srgb,' + col + ' 12%,#fff);color:' + col + ';border-color:color-mix(in srgb,' + col + ' 24%,#fff)">' + esc((u ? u.name : q.username).trim().charAt(0)) + "</span>" +
        '<div class="grow"><div class="title">' + nm + ' <span class="chip line num">' + esc(q.username) + "</span></div>" +
        '<div class="sub">طلب تغيير كلمة المرور · ' + A.fmtDate(iso) + " · " + hh + "</div></div>" +
        '<div class="end">' + (u ? '<button class="btn sm" data-act="user-edit" data-id="' + u.id + '">' + icon("edit") + "تغيير الباسورد</button>" : "") + "</div></div>";
    }).join("");
    return '<div class="card" style="margin-bottom:16px"><div class="rows">' + rows + "</div></div>";
  }
  function usersView() {
    var html = pwReqRows();
    html += '<div class="tabs-row"><h2>المستخدمون والصلاحيات</h2><span class="chip line num">' + S.db.users.length + '</span><span class="spacer"></span>' +
      '<button class="btn" data-act="wh-add">' + icon("plus") + "إضافة مخزن</button>" +
      '<button class="btn primary" data-act="user-add">' + icon("plus") + "مستخدم جديد</button></div>";
    html += '<div class="card"><div class="rows">' + S.db.users.map(function (u) {
      return '<div class="row"><span class="avatar brand" style="background:color-mix(in srgb,' + A.userColor(u) + ' 12%,#fff);color:' + A.userColor(u) + ';border-color:color-mix(in srgb,' + A.userColor(u) + ' 24%,#fff)">' + esc(u.name.trim().charAt(0)) + "</span>" +
        '<div class="grow"><div class="title">' + esc(u.name) + ' <span class="chip line num">' + esc(u.username) + "</span></div>" +
        '<div class="sub" style="margin-top:6px"><span class="role-badge role-' + esc(u.role || "keeper") + '">' + A.roleLabel(u) + "</span></div>" +
        '<div class="sub" style="margin-top:5px;gap:5px">' + secTags(u) + "</div>" +
        '<div class="sub" style="margin-top:4px;gap:5px">' + whTags(u) + "</div></div>" +
        '<div class="end" style="display:flex;gap:6px;align-items:center">' +
        '<button class="btn sm" data-act="user-edit" data-id="' + u.id + '">' + icon("edit") + "تعديل</button>" +
        (u.role === "owner" ? "" : '<button class="btn sm danger" data-act="user-del" data-id="' + u.id + '">' + icon("trash") + "</button>") +
        "</div></div>";
    }).join("") + "</div></div>";
    html += '<div class="tabs-row" style="margin-top:18px"><h2>المخازن</h2><span class="chip line num">' + S.db.warehouses.length + '</span></div>' +
      '<div class="card"><div class="rows">' + S.db.warehouses.map(function (w) {
        return '<div class="row"><span class="wh-dot" style="background:' + w.color + '"></span>' +
          '<div class="grow"><div class="title">' + esc(w.name) + ' <span class="chip line num">' + esc(w.code) + '</span></div></div>' +
          '<div class="end" style="display:flex;gap:6px;align-items:center">' +
          '<button class="btn sm" data-act="wh-edit" data-id="' + w.id + '">' + icon("edit") + "تعديل</button>" +
          '<button class="btn sm danger" data-act="wh-del" data-id="' + w.id + '">' + icon("trash") + "</button></div></div>";
      }).join("") + "</div></div>";
    html += '<div class="notice grey" style="margin-top:14px">' + icon("shield") +
      "<div>أنت كمالك بتحدد مين يشوف إيه: كل مستخدم بياخد أقسام ومخازن محددة. أمين المخزن بيشوف مخزنه بس، والمحاسب بيشوف الحسابات من غير تعديل.</div></div>";
    return html;
  }

  function userModal(u) {
    var isNew = !u;
    u = u || { id: "", name: "", username: "", password: "", role: "keeper", perms: ["stock"], homeWh: (S.db.warehouses[0] || {}).id || null, editWhs: [(S.db.warehouses[0] || {}).id].filter(Boolean), whs: [], branch: null };
    var body = '<form id="user-form">' +
      '<div class="row-2"><div class="field"><label>الاسم</label><input class="input" name="name" dir="auto" value="' + esc(u.name) + '" required></div>' +
      '<div class="field"><label>الدور</label><select class="select" name="role">' + ROLES.map(function (r) {
        return '<option value="' + r[0] + '"' + (u.role === r[0] ? " selected" : "") + ">" + r[1] + "</option>";
      }).join("") + "</select></div></div>" +
      '<div class="row-2" style="margin-top:12px"><div class="field"><label>اسم المستخدم</label><input class="input num" name="username" value="' + esc(u.username) + '" required></div>' +
      '<div class="field"><label>' + (u.id ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور") + '</label><input class="input num" name="password" type="text" autocomplete="new-password" value="" placeholder="' + (u.id ? "سيبها فاضية لو مش هتتغير" : "") + '"' + (u.id ? "" : " required") + "></div></div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخازن اللي يشوفها</h2></div>' +
      '<div class="perm-grid">' + S.db.warehouses.map(function (w) {
        var on = (u.viewWhs || []).indexOf(w.id) > -1;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" name="viewwh" value="' + w.id + '"' + (on ? " checked" : "") + ">" + esc(w.name) + "</label>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخازن اللي يعدل فيها</h2></div>' +
      '<div class="perm-grid">' + S.db.warehouses.map(function (w) {
        var on = (u.editWhs || []).indexOf(w.id) > -1;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" name="editwh" value="' + w.id + '"' + (on ? " checked" : "") + ">" + esc(w.name) + "</label>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>الأقسام: يشوف ولا يعدل</h2></div>' +
      '<div class="perm-sec">' + A.SECTIONS.map(function (s) {
        var lv = A.secLevel(u, s[0]);
        function op(v, l) { return '<option value="' + v + '"' + (lv === v ? " selected" : "") + ">" + l + "</option>"; }
        return '<div class="perm-line"><span>' + s[1] + "</span>" +
          '<select class="select sm" name="sec_' + s[0] + '">' + op("none", "مفيش") + op("view", "يشوف بس") + op("edit", "يعدل") + "</select></div>";
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>لون المستخدم</h2></div>' +
      '<div class="swatches">' + A.USER_COLORS.map(function (c) {
        var on = ((u.color || "") === c[0]);
        return '<label class="swatch' + (on ? " on" : "") + '" title="' + c[1] + '"><input type="radio" name="ucolor" value="' + c[0] + '"' + (on ? " checked" : "") + '><span style="background:' + c[2] + '"></span></label>';
      }).join("") + "</div>" +
      '<div class="section-title" style="margin:16px 0 8px"><h2>المخزن الأساسي (اللي بيفتح أول حاجة)</h2></div>' +
      '<select class="select" name="homeWh"><option value="">بدون مخزن (مشاهدة فقط)</option>' + S.db.warehouses.map(function (w) {
        return '<option value="' + w.id + '"' + (u.homeWh === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>";
      }).join("") + "</select>" +
      "</form>";
    A.openModal({
      title: isNew ? "مستخدم جديد" : "تعديل مستخدم",
      body: body,
      footer: '<button class="btn primary" data-act="user-save" data-id="' + u.id + '">حفظ</button>' +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () {
        document.querySelectorAll("#user-form .check input").forEach(function (cb) {
          cb.addEventListener("change", function () { cb.closest(".check").classList.toggle("on", cb.checked); });
        });
        document.querySelectorAll("#user-form .swatch input").forEach(function (r) {
          r.addEventListener("change", function () {
            document.querySelectorAll("#user-form .swatch").forEach(function (s) { s.classList.remove("on"); });
            r.closest(".swatch").classList.add("on");
          });
        });
      }
    });
  }
  ACT["user-add"] = function () { userModal(null); };
  ACT["user-edit"] = function (el) { userModal(A.userById(el.getAttribute("data-id"))); };
  ACT["user-save"] = function (el) {
    var id = el.getAttribute("data-id");
    var f = document.getElementById("user-form");
    var perms = [].slice.call(f.querySelectorAll('input[name="perm"]:checked')).map(function (c) { return c.value; });
    var homeWh = f.homeWh ? (f.homeWh.value || null) : null;
    var viewWhs = [].slice.call(f.querySelectorAll('input[name="viewwh"]:checked')).map(function (c) { return c.value; });
    var editWhs = [].slice.call(f.querySelectorAll('input[name="editwh"]:checked')).map(function (c) { return c.value; });
    editWhs.forEach(function (id) { if (viewWhs.indexOf(id) < 0) viewWhs.push(id); });
    var sections = {};
    A.SECTIONS.forEach(function (s) {
      var sel = f.querySelector('select[name="sec_' + s[0] + '"]');
      var v = sel ? sel.value : "none";
      if (v === "view" || v === "edit") sections[s[0]] = v;
    });
    var secPerms = A.SECTIONS.filter(function (s) { return sections[s[0]]; }).map(function (s) { return s[0]; });
    if (f.role.value === "owner") {
      editWhs = S.db.warehouses.map(function (w) { return w.id; });
      viewWhs = editWhs.slice();
      sections = {}; A.SECTIONS.forEach(function (s) { sections[s[0]] = "edit"; });
      secPerms = A.SECTIONS.map(function (s) { return s[0]; });
    }
    var newPw = f.password.value;
    var data = {
      name: f.name.value.trim(), username: f.username.value.trim(),
      role: f.role.value, perms: secPerms, sections: sections, viewWhs: viewWhs, homeWh: homeWh,
      editWhs: editWhs, whs: homeWh ? [homeWh] : [], branch: null,
      color: (function () { var c = f.querySelector('input[name="ucolor"]:checked'); return c ? c.value : ""; })()
    };
    if (!data.name || !data.username) { A.toast("كمّل البيانات", "err"); return; }
    if (!id && !newPw) { A.toast("كمّل البيانات", "err"); return; }
    if (S.db.users.some(function (u) { return u.username.toLowerCase() === data.username.toLowerCase() && u.id !== id; })) {
      A.toast("اسم المستخدم مستخدم بالفعل", "err"); return;
    }
    if (data.role === "owner") data.perms = PERMS.map(function (p) { return p[0]; });
    var target;
    if (id) {
      target = A.userById(id);
      Object.keys(data).forEach(function (k) { target[k] = data[k]; });
      delete target.password;
    } else {
      data.id = A.uid("u");
      target = data;
      S.db.users.push(target);
    }
    var finish = function () {
      if (newPw && target && target.username) A.closePwReq(target.username);
      A.save();
      A.closeModal();
      A.toast("تم الحفظ", "ok");
      A.render();
    };
    /* a new password is stored as salt + hash, never as text */
    if (newPw) A.setPassword(target, newPw).then(finish); else finish();
  };
  ACT["user-del"] = function (el) {
    var id = el.getAttribute("data-id");
    var u = A.userById(id);
    A.confirm({ title: "حذف مستخدم", text: "متأكد إنك عايز تحذف <b>" + esc(u.name) + "</b>؟ الحساب هيقف عن الدخول على طول.", ok: "حذف" }).then(function (ok) {
      if (!ok) return;
      S.db.users = S.db.users.filter(function (x) { return x.id !== id; });
      A.save();
      A.toast("تم الحذف", "ok");
      A.render();
    });
  };

  /* ---- add warehouse ---- */
  var WH_COLORS = ["#2A5CD6", "#6B5ACD", "#128C9B", "#12885B", "#CF6239", "#D6444B", "#1E45A3", "#0F766E"];
  function whModal(ew) {
    var n = S.db.warehouses.length;
    var code = ew ? ew.code : "WH-" + (n + 1);
    var body = '<form id="wh-form">' +
      '<div class="field"><label>اسم المخزن</label><input class="input" name="name" dir="auto" placeholder="مثال: مخزن المعادي" value="' + esc(ew ? ew.name : "") + '" required></div>' +
      '<div class="field" style="margin-top:12px"><label>الكود</label><input class="input num" name="code" value="' + esc(code) + '"></div>' +
      '<div class="section-title" style="margin:16px 0 8px"><h2>اللون</h2></div>' +
      '<div class="wh-colors">' + WH_COLORS.map(function (c, i) {
        var sel = ew ? ew.color === c : i === 0;
        return '<label class="wh-color' + (sel ? " on" : "") + '" style="background:' + c + ';color:' + c + '">' +
          '<input type="radio" name="whcolor" value="' + c + '"' + (sel ? " checked" : "") + "></label>";
      }).join("") + "</div>" +
      '<div class="notice grey" style="margin-top:16px">' + icon("info") +
      "<div>المخزن الجديد بيبقى لوحده: أصنافه ومشترياته ومبيعاته ومرتجعاته وسجل حركاته وهوالكه وجرده. وبعد ما تحفظ تقدر تروح لشاشة المستخدمين وتخلي أمين المخزن بتاعه يشوفه.</div></div>" +
      "</form>";
    A.openModal({
      title: ew ? "تعديل مخزن" : "إضافة مخزن",
      body: body,
      footer: '<button class="btn primary" data-act="wh-save" data-id="' + (ew ? ew.id : "") + '">حفظ المخزن</button>' +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () {
        document.querySelectorAll("#wh-form .wh-color input").forEach(function (r) {
          r.addEventListener("change", function () {
            document.querySelectorAll("#wh-form .wh-color").forEach(function (l) { l.classList.remove("on"); });
            r.closest(".wh-color").classList.add("on");
          });
        });
      }
    });
  }
  ACT["wh-add"] = function () { whModal(); };
  ACT["wh-edit"] = function (el) { whModal(A.whById(el.getAttribute("data-id"))); };
  ACT["wh-del"] = function (el) {
    var id = el.getAttribute("data-id");
    var w = A.whById(id); if (!w) return;
    var used = S.db.items.some(function (i) { return i.wh === id; }) ||
      S.db.docs.some(function (d) { return d.wh === id; }) ||
      (S.db.counts || []).some(function (c) { return c.wh === id; });
    if (used) { A.toast("المخزن فيه بيانات (أصناف أو حركات أو جرد). لازم يفضى الأول", "err"); return; }
    if (S.db.warehouses.length <= 1) { A.toast("لازم يفضل مخزن واحد على الأقل", "err"); return; }
    A.confirm({ title: "حذف المخزن", text: "هتحذف " + w.name + " نهائيًا. متأكد؟", ok: "حذف" }).then(function (yes) {
      if (!yes) return;
      S.db.warehouses = S.db.warehouses.filter(function (x) { return x.id !== id; });
      S.db.users.forEach(function (u) {
        u.editWhs = (u.editWhs || []).filter(function (x) { return x !== id; });
        u.whs = (u.whs || []).filter(function (x) { return x !== id; });
        if (u.homeWh === id) u.homeWh = null;
      });
      A.save(); A.toast("اتحذف " + w.name, "ok"); A.render();
    });
  };
  ACT["wh-save"] = function (btn) {
    var f = document.getElementById("wh-form");
    var name = f.name.value.trim();
    var eid = btn && btn.getAttribute ? btn.getAttribute("data-id") : "";
    if (!name) { A.toast("اكتب اسم المخزن", "err"); return; }
    if (eid) {
      var ex = A.whById(eid);
      if (S.db.warehouses.some(function (w) { return w.name === name && w.id !== eid; })) { A.toast("فيه مخزن بالاسم ده", "err"); return; }
      var ce = f.querySelector('input[name="whcolor"]:checked');
      ex.name = name; ex.short = name.replace(/^مخزن\s*/, ""); ex.code = (f.code.value || "").trim() || ex.code;
      if (ce) ex.color = ce.value;
      A.save(); A.closeModal(); A.toast("اتحفظ التعديل", "ok"); A.render(); return;
    }
    var dup = S.db.warehouses.filter(function (w) { return w.name === name; })[0];
    if (dup) { A.toast("فيه مخزن بالاسم ده", "err"); return; }
    var code = (f.code.value || "").trim() || ("WH-" + (S.db.warehouses.length + 1));
    var cEl = f.querySelector('input[name="whcolor"]:checked');
    var color = cEl ? cEl.value : WH_COLORS[0];
    var id = A.uid("w");
    S.db.warehouses.push({ id: id, name: name, short: name.replace(/^مخزن\s*/, ""), color: color, code: code });
    S.db.users.forEach(function (u) {
      if (u.role === "owner") {
        u.editWhs = (u.editWhs || []).concat([id]);
        u.whs = (u.whs || []).concat([id]);
      }
    });
    A.save();
    A.closeModal();
    A.toast("اتضاف " + name, "ok");
    A.go("#/wh/" + id + "?tab=items");
  };

  /* display + print settings */
  var LIST_FIELDS = [["barcode", "الباركود"], ["code", "الكود"], ["units", "كرتونة · علبة · قطعة"], ["qty", "الكمية بالقطعة"], ["prod", "تاريخ الإنتاج"], ["exp", "تاريخ الانتهاء"], ["status", "الحالة والتنبيه"], ["cat", "التصنيف"]];
  var PRINT_FIELDS = [["org", "اسم المؤسسة والترويسة"], ["docno", "كود الفاتورة"], ["wh", "اسم المخزن"], ["party", "العميل / المورد"], ["date", "تاريخ الفاتورة"], ["name", "اسم الصنف"], ["code", "الكود"], ["barcode", "الباركود"], ["dates", "الإنتاج والانتهاء"], ["qty", "الكمية بالقطعة"], ["units", "كرتونة · علبة · قطعة"], ["sign", "خطوط التوقيع"]];

  function getDisplay() {
    if (!S.db.settings.display) {
      S.db.settings.display = {
        list: { barcode: true, code: true, units: true, qty: true, prod: true, exp: true, status: true, cat: false },
        print: { org: true, docno: true, wh: true, party: true, date: true, name: true, code: true, barcode: true, dates: true, qty: true, units: true, sign: true }
      };
      A.save();
    }
    return S.db.settings.display;
  }

  function displayView() {
    var d = getDisplay();
    var html = '<div class="tabs-row"><h2>العرض والطباعة</h2><span class="spacer"></span><span class="small muted">بيتحفظ تلقائي</span></div>';
    var ex = A.expiryLimits();
    var tones = ["c-lime", "c-orange", "c-deep", "c-red"];
    html += '<div class="card pad" style="margin-bottom:14px"><div class="exp-head"><b>تواريخ الصلاحية</b><span class="small muted">التنبيه واللون</span></div>' +
      '<div class="exp-two">' +
        '<label class="exp-field"><span>التنبيه يبدأ قبل الانتهاء بـ</span>' +
          '<span class="exp-cell"><input class="input num exp-in" type="number" min="1" inputmode="numeric" data-chg="expwarn" value="' + A.expiryWarnDays() + '"><span class="exp-u">يوم</span></span></label>' +
        '<label class="exp-field"><span>لون تاريخ الانتهاء</span>' +
          '<span class="exp-cell exp-color-cell"><input type="color" class="exp-color" data-chg="expcolor" value="' + A.expiryColor() + '"><b class="num" dir="ltr" style="color:' + A.expiryColor() + ';unicode-bidi:isolate">' + A.expiryColor().toUpperCase() + '</b></span></label>' +
      "</div>" +
      '<div class="small muted" style="margin-top:8px">أي صنف باقي له ' + A.expiryWarnDays() + ' يوم أو أقل يظهر تاريخه باللون اللي تختاره.</div></div>';
    html += '<div class="card pad" style="margin-bottom:14px"><div class="exp-head"><b>حدود الصلاحية</b><span class="small muted">بالأيام</span></div><div class="exp-row">' +
      ex.map(function (v, i) {
        return '<div class="exp-cell ' + (tones[i] || "c-red") + '"><span class="exp-dot"></span>' +
          '<input class="input num exp-in" type="number" min="1" inputmode="numeric" data-chg="exp" data-i="' + i + '" value="' + v + '">' +
          '<span class="exp-u">يوم</span></div>';
      }).join("") + "</div></div>";
    html += '<div class="two-col">';
    html += '<div class="card"><div class="card-head"><h2>كارت الصنف في القائمة</h2><span class="spacer"></span>' + icon("grid", "muted") + "</div>" +
      '<div class="card-body"><div class="perm-grid">' + LIST_FIELDS.map(function (f) {
        var on = d.list[f[0]] !== false;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" data-act="toggle-field" data-scope="list" data-key="' + f[0] + '"' + (on ? " checked" : "") + ">" + f[1] + "</label>";
      }).join("") + "</div></div></div>";
    html += '<div class="card"><div class="card-head"><h2>ورقة الطباعة</h2><span class="spacer"></span>' + icon("receipt", "muted") + "</div>" +
      '<div class="card-body"><div class="perm-grid">' + PRINT_FIELDS.map(function (f) {
        var on = d.print[f[0]] !== false;
        return '<label class="check' + (on ? " on" : "") + '"><input type="checkbox" data-act="toggle-field" data-scope="print" data-key="' + f[0] + '"' + (on ? " checked" : "") + ">" + f[1] + "</label>";
      }).join("") + "</div></div></div>";
    html += "</div>";
    html += '<div class="notice grey" style="margin-top:14px">' + icon("info") +
      "<div>دي إعدادات للعرض والطباعة بس، مش بتأثر على البيانات. أي حقل تشيله بيختفي من الشاشة أو من الورقة المطبوعة.</div></div>";
    return html;
  }
  document.addEventListener("change", function (e) {
    var w = e.target.closest ? e.target.closest('[data-chg="expwarn"]') : null;
    if (w) {
      var n = parseInt(w.value, 10);
      S.db.settings.expiryWarnDays = isNaN(n) || n < 1 ? 30 : n;
      A.save(); A.toast("اتحفظ عدد أيام التنبيه", "ok"); A.render();
      return;
    }
    var c = e.target.closest ? e.target.closest('[data-chg="expcolor"]') : null;
    if (c) {
      var v = String(c.value || "").trim();
      if (/^#[0-9A-Fa-f]{6}$/.test(v)) S.db.settings.expiryColor = v;
      A.save(); A.toast("اتحفظ لون تاريخ الانتهاء", "ok"); A.render();
      return;
    }
    var t = e.target.closest ? e.target.closest('[data-chg="exp"]') : null;
    if (!t) return;
    var arr = A.expiryLimits().slice();
    arr[parseInt(t.getAttribute("data-i"), 10)] = parseInt(t.value, 10) || 1;
    arr.sort(function (a, b) { return b - a; });
    S.db.settings.expiry = arr; A.save(); A.toast("اتحفظت حدود الصلاحية", "ok"); A.render();
  });
  ACT["toggle-field"] = function (el) {
    var d = getDisplay();
    var scope = el.getAttribute("data-scope"), key = el.getAttribute("data-key");
    d[scope][key] = el.checked;
    el.closest(".check").classList.toggle("on", el.checked);
    A.save();
    A.toast("تم الحفظ", "ok");
  };
  window.__display = getDisplay;

  function backupView() {
    var items = S.db.items.length, docs = S.db.docs.length;
    var html = '<div class="tabs-row"><h2>النسخة الاحتياطية</h2></div>';
    html += '<div class="card pad"><div class="dl"><dt>الأصناف</dt><dd class="num">' + fmt(items) + "</dd>" +
      "<dt>الحركات</dt><dd class=\"num\">" + fmt(docs) + "</dd>" +
      "<dt>المستخدمون</dt><dd class=\"num\">" + fmt(S.db.users.length) + "</dd>" +
      "<dt>المخازن</dt><dd class=\"num\">" + fmt(S.db.warehouses.length) + "</dd></div>" +
      '<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">' +
        '<button class="btn primary" data-act="export-backup">' + icon("download") + "تنزيل نسخة</button>" +
        '<label class="btn" style="position:relative;overflow:hidden">' + icon("upload") + "استرجاع نسخة" +
          '<input type="file" accept="application/json" data-act="import-backup" style="position:absolute;inset:0;opacity:0"></label>' +
        '<button class="btn danger" data-act="reset-demo">' + icon("trash") + "إرجاع البيانات التجريبية</button>" +
      "</div></div>";
    html += (window.__zeroCard ? window.__zeroCard() : "");
    html += '<div class="notice grey" style="margin-top:14px">' + icon("info") +
      "<div>البيانات محفوظة على الجهاز ده. النسخة الاحتياطية بتنزّل ملف تقدر ترجعه في أي وقت.</div></div>";
    return html;
  }
  ACT["export-backup"] = function () {
    var blob = new Blob([JSON.stringify(S.db, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "makhzan-backup-" + A.todayISO() + ".json";
    a.click();
    A.toast("تم تنزيل النسخة", "ok");
  };
  ACT["import-backup"] = function (el) {
    var file = el.files && el.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data.items || !data.docs) throw new Error("bad");
        S.db = data;
        A.save(); A.invalidate();
        A.toast("تم استرجاع النسخة", "ok");
        A.go("#/");
      } catch (e) { A.toast("الملف مش صالح", "err"); }
    };
    reader.readAsText(file);
  };
  ACT["reset-demo"] = function () {
    A.confirm({ title: "إرجاع البيانات التجريبية", text: "هيتم مسح كل التعديلات اللي عملتها وترجع بيانات العرض الأصلية. متأكد؟", ok: "إرجاع" }).then(function (ok) {
      if (!ok) return;
      S.db = window.buildSeed();
      A.save(); A.invalidate();
      A.toast("رجعت البيانات التجريبية", "ok");
      A.go("#/");
    });
  };

  /* ---------- one sheet definition shared by print + screen ---------- */
  /* عامل المخزن اللي اسمه بيتطبع على إذن الصرف: محمد كمال على مخزن البلاستيك (كلام أ. محمد)،
     ولو مخزن تاني من غير اسم معروف بنكتب اللي سجّل الحركة */
  var WH_WORKER = { wplastic: "محمد كمال" };
  function signLines(doc) {
    if (doc.type === "sale") {
      var who = WH_WORKER[doc.wh] || doc.by || "";
      return ["أمين المخزن" + (who ? ": <b>" + esc(who) + "</b>" : ""), "المراجع", "المستلم"];
    }
    return ["أمين المخازن", "المراجع", "المستلم"];
  }
  A.docSheet = function (doc) {
    var d = getDisplay().print;
    var show = function (k) { return d[k] !== false; };
    var dwh = A.whById(doc.wh);
    var totQty = doc.lines.reduce(function (x, l) { return x + l.qty; }, 0);
    /* تسوية الجرد: كل سطر ليه اتجاه (زيادة + / عجز -)، فبنطبع الإشارة والإجمالي صافي */
    var isAdj = doc.type === "adjust";
    var sgn = function (l) { return (isAdj && l.dir < 0) ? -1 : 1; };
    var netQty = doc.lines.reduce(function (x, l) { return x + sgn(l) * l.qty; }, 0);
    var signedQty = function (n) { return (n < 0 ? "-" : "+") + fmt(Math.abs(n)); };
    /* إذن الصرف (صادر): العناوين بتتقري «من المخازن / إلى»، والخانات دي بتتطبع بلون البرنامج */
    var isSale = doc.type === "sale";
    var blocks = [];
    var whIds = [];
    doc.lines.forEach(function (l) { var w0 = A.lineWh(doc, l); if (whIds.indexOf(w0) === -1) whIds.push(w0); });
    var multiWh = whIds.length > 1;

    if (doc.type === "transfer" || doc.type === "transfer_out" || doc.type === "transfer_in") {
      /* a transfer always names both sides the same way: من مخزن / إلى مخزن */
      var srcWh = doc.type === "transfer_in" ? doc.party : doc.wh;
      var dstWh = doc.type === "transfer_in" ? doc.wh : doc.party;
      var nm = function (id) { var w = A.whById(id); return w ? w.name : (A.partyName(doc) || "—"); };
      blocks.push(["من مخزن", nm(srcWh)]);
      blocks.push(["إلى مخزن", nm(dstWh)]);
    } else {
      if (!multiWh && show("wh")) blocks.push([isSale ? "من المخازن" : "المخزن", dwh ? dwh.name : "—", isSale]);
      if (A.docHasParty(doc) && show("party")) blocks.push([isSale ? "إلى" : A.partyLabel(doc), A.partyName(doc), isSale]);
    }
    if (doc.type === "transfer") blocks.push(["الحالة", trLabel(doc.trStatus)]);
    if (doc.srcDoc) blocks.push(["من إذن صرف", doc.srcNo || doc.srcDoc, false]);
    if (show("date")) blocks.push(["التاريخ", A.plainWhen(doc), isSale]);
    blocks.push(["عدد الأصناف", fmt(doc.lines.length) + " صنف", isSale]);
    blocks.push(isAdj ? ["صافي القطع", signedQty(netQty) + " قطعة"] : ["إجمالي القطع", fmt(totQty) + " قطعة", isSale]);

    var anyBatch = doc.lines.some(function (l) { var it0 = A.itemById(l.item); return !!((l.batch || (it0 && it0.batch))); });
    var cols = ["#"];
    if (show("name")) cols.push("اسم الصنف");
    cols.push("باركود الصنف");
    cols.push("تاريخ الانتهاء");
    /* إجمالي قطع السطر الأول، وبعده التفصيل (كرتونة / علبة / قطعة) */
    cols.push("الكمية (قطعة)");
    cols.push("كرتونة");
    cols.push("علبة");
    cols.push("قطعة");
    cols.push("التنبيه");

    /* الباركود: باركود الصنف نفسه؛ لو الخانة فاضية بنقرا الرقم اللي هو كاتبه في آخر اسم الصنف.
       مش بنستخدم كود البرنامج، ومش بنغيّر أي بيانات. */
    var barcodeOf = function (it) {
      if (!it) return "";
      if (it.barcode) return it.barcode;
      var m = String(it.name || "").match(/(\d{3,})\s*$/);
      return m ? m[1] : "";
    };
    /* تاريخ الانتهاء: تاريخ السطر لو محفوظ، وإلا تاريخ الباتش اللي الحركة شايلاه، وإلا تاريخ الصنف */
    var expCache = {};
    var expOf = function (l, it) {
      if (l && l.pexp) return l.pexp;
      if (l && l.batch) {
        var k = l.item + "|" + A.lineWh(doc, l);
        if (!(k in expCache)) {
          var b = A.batchInfo(l.item, A.lineWh(doc, l)).filter(function (x) { return x.batch === l.batch; })[0];
          expCache[k] = (b && b.pexp) || "";
        }
        if (expCache[k]) return expCache[k];
      }
      return (it && it.exp) || "";
    };
    var rowOf = function (l, i) {
      var it = A.itemById(l.item);
      var u = it ? A.uomOf(it) : { on: false, ppu: 1, label: function () { return "قطعة"; } };
      var uq = u.on ? (l.uq != null ? l.uq : l.qty / u.ppu) : l.qty;
      var cells = ["<td class='c n'>" + (i + 1) + "</td>"];
      if (show("name")) cells.push("<td class='nm'>" + esc(it ? it.name : "—") + "</td>");
      cells.push("<td class='c n'>" + esc(barcodeOf(it)) + "</td>");
      var expv = expOf(l, it);
      cells.push("<td class='c n'>" + esc(expv ? A.fmtDate(expv) : "") + "</td>");
      var br = (it && it.ppb && it.bpc) ? A.parts(it, l.qty) : { cartons: 0, boxes: 0, pieces: l.qty };
      var qtyCell = "<td class='c n b'>" + fmt(l.qty) + "</td>";
      if (isAdj) qtyCell = "<td class='c n b'><span dir='ltr' style='unicode-bidi:isolate'>" + signedQty(sgn(l) * l.qty) + "</span> " + (sgn(l) < 0 ? "عجز" : "زيادة") + "</td>";
      cells.push(qtyCell);
      cells.push("<td class='c n'>" + fmt(br.cartons) + "</td>");
      cells.push("<td class='c n'>" + fmt(br.boxes) + "</td>");
      cells.push("<td class='c n b'>" + fmt(br.pieces) + "</td>");
      /* عمود التنبيه: نفس كلام لوحة التحكم (باقي كام يوم / منتهي) بدل رقم الحد الأدنى */
      var expLbl = "—";
      if (expv) { var exv = A.expState({ exp: expv }); expLbl = exv.label; }
      cells.push("<td class='c n'>" + esc(expLbl) + "</td>");
      return "<tr>" + cells.join("") + "</tr>";
    };

    var rows = doc.lines.map(rowOf);
    /* a voucher that touches more than one warehouse prints one table per warehouse, each with its name */
    var groups = null;
    if (multiWh) {
      groups = whIds.map(function (id) {
        var gl = doc.lines.filter(function (l) { return A.lineWh(doc, l) === id; });
        return { title: (A.whById(id) || {}).name || "—", rows: gl.map(function (l, k) { return rowOf(l, k); }) };
      });
    }

    return {
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: '<img class="inv-logo-img" src="logo-mark.png" alt="">',
      title: A.docLabel(doc), codeLabel: "كود " + A.docLabel(doc), code: A.docNo(doc),
      blocks: blocks.map(function (b) { return [b[0], esc(b[1]), !!b[2]]; }),
      note: doc.note ? esc(doc.note) : "",
      cols: cols, rows: rows, groups: groups, total: isAdj ? ("صافي " + signedQty(netQty) + " قطعة") : (fmt(totQty) + " قطعة"),
      sign: show("sign") ? signLines(doc) : [],
      footLine: esc(S.db.org.name) + " · " + A.docNo(doc) + " · " + A.plainWhen(doc) + (doc.by ? " · " + esc(doc.by) : ""),
      perPage: 999
    };
  };

  function docCanCancel(doc) {
    return doc && !doc.cancelled && ["sale", "ret_supplier", "ret_customer"].indexOf(doc.type) < 0;
  }

  /* ---------- full-screen invoice (same sheet as the paper) ---------- */
  V.doc = function (r) {
    var id = r.parts[1] || "";
    var doc = S.db.docs.filter(function (x) { return x.id === id; })[0];
    if (!doc) { needAll(); return { html: A.shell("\u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f", "", denied("\u0627\u0644\u062d\u0631\u0643\u0629 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629")) }; }
    var m = A.docMeta(doc.type);
    var inner = (doc.cancelled ? '<div class="notice grey" style="margin-bottom:10px">' + icon("info") + '<div>\u0645\u0644\u063a\u064a \u00b7 ' + esc(doc.cancelReason || "") + (doc.cancelledBy ? " \u00b7 " + esc(doc.cancelledBy) : "") + "</div></div>" : "") +
      '<div class="doc-screen"><style>' + window.PS.css(false) + "</style>" + window.PS.body(A.docSheet(doc)) + "</div>";
    var actions = '<a class="btn primary" href="#/print/doc/' + doc.id + '">' + icon("receipt") + "\u0637\u0628\u0627\u0639\u0629</a>" +
      (doc.type === "sale" ? '<a class="btn" href="#/new-doc/ret_customer?from=' + doc.id + '">' + icon("ret") + "مرتجع</a>" : "") +
      (doc.type === "purchase" && !doc.cancelled && A.canEdit("purchases") && A.canEditWh(doc.wh)
        ? '<a class="btn" href="#/new-doc/purchase?wh=' + doc.wh + '&edit=' + doc.id + '">' + icon("edit") + "تعديل</a>"
        : "") +
      (S.user && S.user.role === "owner" && docCanCancel(doc)
        ? '<button class="btn danger" data-act="doc-cancel" data-id="' + doc.id + '">إلغاء</button>'
        : "") +
      (S.user && S.user.role === "owner" && doc.cancelled
        ? '<button class="btn danger" data-act="doc-delete" data-id="' + doc.id + '">حذف نهائي</button>'
        : "");
    return { html: A.shell(A.docLabel(doc) + " \u00b7 " + A.docNo(doc), A.docLabel(doc), inner, { actions: actions }) };
  };

  ACT["doc-cancel"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0644\u0644\u0645\u0627\u0644\u0643 \u0628\u0633", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!docCanCancel(doc)) return;
    A.openModal({
      title: "\u0625\u0644\u063a\u0627\u0621 " + A.docNo(doc),
      body: '<div class="notice grey" style="margin-bottom:12px">' + icon("info") +
        '<div>\u0627\u0644\u0631\u0642\u0645 \u0641\u0636\u0644 \u0645\u062d\u062c\u0648\u0632 \u0648\u0627\u0644\u0645\u0633\u062a\u0646\u062f \u0641\u0636\u0644 \u0641\u064a \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0628\u0639\u0644\u0627\u0645\u0629 \u00ab\u0645\u0644\u063a\u064a\u00bb\u060c \u0648\u0627\u0644\u0643\u0645\u064a\u0629 \u062a\u0631\u062c\u0639 \u0644\u0644\u0645\u062e\u0632\u0648\u0646.</div></div>' +
        '<form id="cancel-form"><div class="field"><label>\u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063a\u0627\u0621</label><input class="input" name="reason" required autofocus placeholder="\u0645\u062b\u0627\u0644: \u062e\u0637\u0623 \u0641\u064a \u0627\u0644\u0643\u0645\u064a\u0629"></div></form>',
      footer: '<button class="btn danger" data-act="doc-cancel-do" data-id="' + doc.id + '">\u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0625\u0644\u063a\u0627\u0621</button>' +
        '<button class="btn ghost" data-act="modal-close">\u0631\u062c\u0648\u0639</button>'
    });
  };
  ACT["doc-cancel-do"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("\u0627\u0644\u0625\u0644\u063a\u0627\u0621 \u0644\u0644\u0645\u0627\u0644\u0643 \u0628\u0633", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!docCanCancel(doc)) return;
    var f = document.getElementById("cancel-form");
    var reason = f && f.reason ? String(f.reason.value || "").trim() : "";
    if (!reason) { A.toast("\u0627\u0643\u062a\u0628 \u0633\u0628\u0628 \u0627\u0644\u0625\u0644\u063a\u0627\u0621", "err"); return; }
    doc.cancelled = true;
    doc.cancelReason = reason;
    doc.cancelledBy = S.user.name;
    doc.cancelledAt = A.todayISO();
    A.save(); if (A.invalidate) A.invalidate();
    A.closeModal();
    A.toast("\u0627\u062a\u0644\u063a\u0649 " + A.docNo(doc) + " \u0648\u0627\u0644\u0643\u0645\u064a\u0629 \u0631\u062c\u0639\u062a", "ok");
    A.render();
  };

  /* حذف نهائي: للمالك بس، وللمستند الملغي بس. الرقم بيفضل محجوز (doc_seq ما بيتلمسش)
     والكمية أصلاً رجعت وقت الإلغاء، فالحذف مش بيغيّر أي رصيد */
  ACT["doc-delete"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("الحذف النهائي للمالك بس", "err"); return; }
    var doc = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
    if (!doc) return;
    if (!doc.cancelled) { A.toast("الحذف النهائي للمستندات الملغية بس — الغي المستند الأول", "err"); return; }
    A.openModal({
      title: "حذف نهائي · " + A.docNo(doc),
      body: '<div class="notice grey" style="margin-bottom:12px">' + icon("info") +
        "<div>المستند هيتشال من كل القوائم نهائي ومش هينفع ترجعه من البرنامج. رقمه " + esc(A.docNo(doc)) +
        " فضل محجوز ومش هيتوزّع لمستند تاني. الكمية رجعت للمخزون وقت الإلغاء، فالحذف مش هيغيّر أي رصيد.</div></div>" +
        '<div class="small muted">لو محتاج ترجع المستند بعدين، اعمل نسخة احتياطية من الإعدادات قبل الحذف.</div>',
      footer: '<button class="btn danger" data-act="doc-delete-do" data-id="' + doc.id + '">امسح نهائي</button>' +
        '<button class="btn ghost" data-act="modal-close">رجوع</button>'
    });
  };
  ACT["doc-delete-do"] = function (el) {
    if (!S.user || S.user.role !== "owner") { A.toast("الحذف النهائي للمالك بس", "err"); return; }
    var id = el.getAttribute("data-id"), at = -1;
    S.db.docs.forEach(function (d, ix) { if (d.id === id) at = ix; });
    if (at < 0) return;
    var doc = S.db.docs[at];
    if (!doc.cancelled) { A.toast("الحذف النهائي للمستندات الملغية بس", "err"); return; }
    var no = A.docNo(doc), wh = doc.wh || "";
    S.db.docs.splice(at, 1);
    A.save(); if (A.invalidate) A.invalidate();
    A.closeModal();
    A.toast("اتمسح نهائي · " + no, "ok");
    A.go(wh ? "#/wh/" + wh + "?tab=moves" : "#/movements");
  };
  /* طباعة الجرد: نفس ورقة فواتير المشتريات، بنفس الفلاتر اللي على الشاشة */
  ACT["count-print"] = function (el) {
    var c = countById(el.getAttribute("data-id"));
    if (!c) return;
    var w = A.whById(c.wh);
    var qRaw = String(cQ || ""), q = qRaw.trim();
    var qTok = q ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
    var lines = (c.lines || []).filter(function (l) {
      var it = A.itemById(l.item) || {};
      if (cCat && !A.catPass(it, cCat)) return false;
      var sysQty = Number(l.sys || 0);
      if (cStock === "has" && !(sysQty > 0)) return false;
      if (cStock === "zero" && sysQty > 0) return false;
      if (!qTok.length) return true;
      var hay = ((it.name || "") + " " + (it.code || "") + " " + (it.barcode || "") + " " + (it.cat || "")).toLowerCase();
      return qTok.every(function (t) { return hay.indexOf(t) > -1; });
    });
    if (!lines.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    var st = countStats(c);
    var tSys = 0, tAct = 0, tDiff = 0, tC = 0, tB = 0, tP = 0;
    var rows = lines.map(function (l, i) {
      var it = A.itemById(l.item) || { name: "—" };
      var d = countDiff(l);
      var act = l.act === null || l.act === undefined ? null : Number(l.act) || 0;
      var pr = A.parts(it, act === null ? 0 : act);
      tSys += Number(l.sys || 0);
      if (act !== null) { tAct += act; tC += pr.cartons; tB += pr.boxes; tP += pr.pieces; }
      if (d !== null) tDiff += d;
      return "<tr>" +
        "<td class='c n'>" + (i + 1) + "</td>" +
        "<td class='nm'>" + esc(it.name) + "</td>" +
        "<td class='c n'>" + esc(it.code || "—") + "</td>" +
        "<td class='c n'>" + esc(it.barcode || "—") + "</td>" +
        "<td class='c'>" + (it.prod ? A.fmtDateShort(it.prod) : "—") + "</td>" +
        "<td class='c'>" + (it.exp ? A.fmtDateShort(it.exp) : "—") + "</td>" +
        "<td class='c b'>" + fmt(l.sys || 0) + "</td>" +
        "<td class='c b'>" + (act === null ? "—" : fmt(act)) + "</td>" +
        "<td class='c b'>" + diffText(d) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.cartons)) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.boxes)) + "</td>" +
        "<td class='c'>" + (act === null ? "—" : fmt(pr.pieces)) + "</td>" +
        "</tr>";
    });
    rows.push("<tr><td class='b' colspan='6'>الإجمالي · " + fmt(lines.length) + " صنف</td>" +
      "<td class='c b'>" + fmt(tSys) + "</td><td class='c b'>" + (tAct ? fmt(tAct) : "—") + "</td><td class='c b'>" + diffText(tDiff) + "</td>" +
      "<td class='c b'>" + fmt(tC) + "</td><td class='c b'>" + fmt(tB) + "</td><td class='c b'>" + fmt(tP) + "</td></tr>");
    var filt = [];
    if (cCat) filt.push("الفئة: " + cCat);
    if (cStock === "has") filt.push("الرصيد: اللي عليه رصيد");
    else if (cStock === "zero") filt.push("الرصيد: بدون رصيد");
    if (q) filt.push("بحث: " + q);
    window.PS.print({
      org: esc(S.db.org.name), sub: esc(S.db.org.sub), logo: window.PS ? window.PS.logoImg() : "",
      title: "جرد رقم " + c.no, codeLabel: "المخزن", code: esc(w ? w.name : ""),
      blocks: [["المخزن", esc(w ? w.name : "")], ["التاريخ", A.fmtDate(c.date) + " · " + A.fmtClock()], ["عدد الأصناف", fmt(lines.length) + " صنف"],
        ["زيادة", fmt(st.plus) + " قطعة"], ["عجز", fmt(st.minus) + " قطعة"], ["صافي الفرق", diffText(st.net) + " قطعة"]],
      cols: ["#", "الصنف", "الكود", "الباركود", "الإنتاج", "الانتهاء", "النظام", "الفعلي", "الفرق", "كرتونة", "علبة", "قطعة"],
      rows: rows, total: "صافي الفرق " + diffText(st.net) + " قطعة",
      footLine: esc(S.db.org.name) + " · جرد رقم " + c.no + " · " + A.fmtDate(c.date) + " · " + A.fmtClock(),
      landscape: true, perPage: 18
    });
  };

  /* ---------------- print ---------------- */
  V.print = function (r) {
    var what = r.parts[1] || "item";
    var id = r.parts[2] || "";
    var d = getDisplay().print;
    var body = "";
    if (what === "item") {
      var it = A.itemById(id);
      if (!it) return { html: A.shell("غير موجود", "", denied("الصنف مش موجود")) };
      var qty = A.itemStock(it);
      var p = A.parts(it, qty);
      body = '<div class="print-sheet">' +
        (d.org ? '<div class="print-head"><div class="print-logo"><img class="print-logo-img" src="logo-mark.png" alt=""></div><div><b>' + esc(S.db.org.name) + "</b><span>" + esc(S.db.org.sub) + "</span></div>" +
          '<div class="print-meta">' + A.fmtDate(A.todayISO()) + "</div></div>" : "") +
        '<h2 class="print-title">بطاقة صنف</h2>' +
        '<table class="print-table">' +
        (d.barcode ? "<tr><th>الباركود</th><td>" + window.Barcode.block(it.barcode) + "</td></tr>" : "") +
        (d.code ? '<tr><th>كود الصنف</th><td class="num big">' + esc(it.code) + bchip(it) + "</td></tr>" : "") +
        (d.name ? "<tr><th>اسم الصنف</th><td class=\"big\">" + esc(it.name) + "</td></tr>" : "") +
        (d.qty ? '<tr><th>الكمية بالقطعة</th><td class="num big">' + fmt(qty) + "</td></tr>" : "") +
        (d.dates ? "<tr><th>تاريخ الإنتاج</th><td class=\"num\">" + A.fmtDate(it.prod) + "</td></tr>" +
          "<tr><th>تاريخ الانتهاء</th><td class=\"num\">" + A.expDate(it, 1) + "</td></tr>" : "") +
        (d.wh ? "<tr><th>المخزن</th><td>" + esc(A.whById(it.wh).name) + "</td></tr>" : "") +
        "</table>" +
        (d.units ? '<div class="print-units"><div><span>ر</span><b class="num">' + fmt(p.cartons) + "</b><i>كرتونة</i></div>" +
          "<div><span>ع</span><b class=\"num\">" + fmt(p.boxes) + "</b><i>علبة</i></div>" +
          "<div><span>ق</span><b class=\"num\">" + fmt(p.pieces) + "</b><i>قطعة</i></div></div>" : "") +
        (d.sign ? '<div class="print-sign"><div>أمين المخزن</div><div>المراجع</div></div>' : "") +
        "</div>";
    } else if (what === "doc") {
      var doc0 = S.db.docs.filter(function (x) { return x.id === id; })[0];
      if (!doc0) { needAll(); return { html: A.shell("\u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f", "", denied("\u0627\u0644\u062d\u0631\u0643\u0629 \u0645\u0634 \u0645\u0648\u062c\u0648\u062f\u0629")) }; }
      body = "<style>" + window.PS.css(false) + "</style>" + window.PS.body(A.docSheet(doc0));
    } else {
      var w = A.whById(id) || S.db.warehouses[0];
      var items = A.whItems(w.id).filter(function (i) { return i.kind === (r.q.kind === "raw" ? "raw" : "final"); });
      body = '<div class="print-sheet">' +
        (d.org ? '<div class="print-head"><div class="print-logo"><img class="print-logo-img" src="logo-mark.png" alt=""></div><div><b>' + esc(S.db.org.name) + "</b><span>" + esc(S.db.org.sub) + "</span></div>" +
          '<div class="print-meta">' + A.fmtDate(A.todayISO()) + "</div></div>" : "") +
        '<h2 class="print-title">' + esc(w.name) + " · " + (r.q.kind === "raw" ? "مواد خام" : "منتج نهائي") + "</h2>" +
        '<table class="print-table print-list"><thead><tr>' +
        (d.barcode ? "<th>الباركود</th>" : "") + (d.code ? "<th>الكود</th>" : "") + (d.name ? "<th>الصنف</th>" : "") +
        "<th>الكمية</th>" + (d.dates ? "<th>الإنتاج</th><th>الانتهاء</th>" : "") + "</tr></thead><tbody>" +
        items.map(function (i) {
          var q = A.itemStock(i);
          return "<tr>" + (d.barcode ? '<td class="num tiny">' + esc(i.barcode) + "</td>" : "") +
            (d.code ? '<td class="num">' + esc(i.code) + bchip(i) + "</td>" : "") +
            (d.name ? "<td>" + esc(i.name) + "</td>" : "") +
            '<td class="num"><b>' + fmt(q) + "</b><br><span class=\"tiny muted\">" + A.qtyWords(i, q) + "</span></td>" +
            (d.dates ? '<td class="num tiny">' + A.fmtDateShort(i.prod) + '</td><td class="num tiny">' + A.expDate(i) + "</td>" : "") +
            "</tr>";
        }).join("") + "</tbody></table>" +
        (d.sign ? '<div class="print-sign"><div>أمين المخزن</div><div>المراجع</div></div>' : "") +
        "</div>";
    }
    var bar = '<div class="print-bar no-print"><button type="button" class="btn ghost" data-act="go-back">' + icon("arrowRight") + "رجوع</button>" +
      '<span class="spacer" style="flex:1"></span>' +
      '<button class="btn primary" data-act="do-print">' + icon("receipt") + "طباعة</button></div>";
    return {
      html: '<div class="print-view">' + bar + body + "</div>",
      after: function () {
        /* مستند لسه ماخدش رقم: بنجيبله رقمه من السيرفر الأول، وبعدين نعيد الرسم ونطبع */
        var dd = what === "doc" ? S.db.docs.filter(function (x) { return x.id === id; })[0] : null;
        if (dd && (dd.no === null || dd.no === undefined) && window.CloudSync && CloudSync.assignNo) {
          A.toast("بنجيب رقم المستند قبل الطباعة...", "ok");
          CloudSync.assignNo(dd.id).then(function () { A.save(); A.render(); })
            .catch(function () { setTimeout(function () { window.print(); }, 350); });
          return;
        }
        setTimeout(function () { window.print(); }, 350);
      }
    };
  };
  ACT["do-print"] = function () { window.print(); };

  /* ---------------- وارد الإنتاج ---------------- */
  ACT["prod-in"] = function () {
    var items = S.db.items.filter(function (i) { return i.wh !== "wprod" && i.kind !== "raw"; });
    var seen = {}, opts = "";
    items.forEach(function (i) {
      if (seen[i.code]) return; seen[i.code] = 1;
      opts += '<option value="' + esc(i.code) + '">' + esc(i.name) + " · " + esc(i.code) + "</option>";
    });
    A.openModal({
      title: "وارد من التصنيع",
      body: '<form id="prodin-form"><div class="field"><label>الصنف</label><select class="select" name="code">' + opts + "</select></div>" +
        '<div class="field" style="margin-top:12px"><label>الكمية بالقطعة</label><input class="input num" name="qty" type="number" min="1" placeholder="0"></div>' +
        '<div class="field" style="margin-top:12px"><label>رقم الباتش</label><input class="input num" name="batch" type="text" placeholder="رقم الباتش · اختياري" autocomplete="off"></div>' +
        '<div class="field" style="margin-top:12px"><label>تاريخ الإنتاج</label>' + A.dateField('name="pdate"', "") + '</div>' +
        '<div class="field" style="margin-top:12px"><label>تاريخ الانتهاء</label>' + A.dateField('name="pexp"', "") + '</div></form>',
      footer: '<button class="btn primary" data-act="prod-in-save">حفظ</button><button class="btn" data-act="prod-in-new">' + icon("plus") + 'صنف جديد</button><button class="btn ghost" data-act="modal-close">إلغاء</button>'
    });
  };
  ACT["prod-in-new"] = function () {
    A.closeModal();
    window.__itemQuick("wprod", function (id) {
      var it = A.itemById(id);
      if (!it) return;
      ACT["prod-in"]();
      setTimeout(function () {
        var f = document.getElementById("prodin-form");
        if (!f) return;
        var opt = document.createElement("option");
        opt.value = it.code;
        opt.textContent = it.name + " · " + it.code;
        opt.selected = true;
        f.code.appendChild(opt);
        if (f.qty) f.qty.focus();
      }, 80);
    });
  };
  ACT["prod-in-save"] = async function () {
    var f = document.getElementById("prodin-form");
    var code = f.code.value, qty = parseInt(f.qty.value, 10);
    var batch = f.batch ? String(f.batch.value || "").trim() : "";
    var pdate = f.pdate ? String(f.pdate.value || "").trim() : "";
    var pexp = f.pexp ? String(f.pexp.value || "").trim() : "";
    if (!qty || qty < 1) { A.toast("اكتب كمية صحيحة", "err"); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pdate)) { A.toast("اكتب تاريخ الإنتاج", "err"); return; }
    if (pexp && !/^\d{4}-\d{2}-\d{2}$/.test(pexp)) { A.toast("تاريخ الانتهاء مش مظبوط", "err"); return; }
    var src = S.db.items.filter(function (i) { return i.code === code && i.wh !== "wprod"; })[0];
    if (!src) { A.toast("الصنف مش موجود", "err"); return; }
    var target = S.db.items.filter(function (i) { return i.code === code && i.wh === "wprod"; })[0];
    if (!target) {
      target = JSON.parse(JSON.stringify(src));
      target.id = A.uid("itP");
      target.wh = "wprod";
      S.db.items.push(target);
    }
    if (batch) target.batch = batch;
    target.prod = pdate;
    if (pexp) target.exp = pexp;
    S.db.docs.push({ id: A.uid("dP"), at: A.nowStamp(), type: "adjust", no: (await A.assignNo("adjust", "wprod")) || null, wh: "wprod", party: null, date: pdate, note: "وارد من التصنيع", by: S.user.name, lines: [{ item: target.id, qty: qty, dir: 1, batch: batch || target.batch || "", pdate: pdate, pexp: pexp || "" }] });
    A.invalidate();
    A.save();
    A.closeModal();
    A.toast("اتسجل الوارد", "ok");
    A.go("#/wh/wprod?tab=in");
  };

  /* ---------------- تحويلات الإنتاج ---------------- */
  var tDraft = null;
  function transferById(id) { return (A.transfers() || []).filter(function (t) { return t.id === id; })[0]; }
  function trLabel(st) {
    if (st === "received" || st === "approved") return "تم الاستلام";
    if (st === "rejected") return "تم الرفض";
    return "منتظر";
  }
  function transferDoc(t) { return (S.db.docs || []).filter(function (d) { return d.type === "transfer" && d.transferId === t.id; })[0] || null; }
  /* one status everywhere: the movement itself (the document) is the truth; the request row follows it */
  function trStatusOf(t) {
    var d = transferDoc(t);
    var st = (d && d.trStatus) || t.status || "pending";
    if (d && d.trStatus && t.status !== d.trStatus) { t.status = d.trStatus; }
    return st;
  }
  function tStatusChip(st) {
    var base = 'class="chip tst" style="font-size:13.5px;padding:7px 16px;font-weight:800;border-radius:999px;display:inline-flex;align-items:center;gap:6px;line-height:1;';
    if (st === "received" || st === "approved") return "<span " + base + 'background:#E7F6EC;color:#0F7B3F;border:1px solid #B7E3C6">' + icon("check") + " تم الاستلام</span>";
    if (st === "rejected") return "<span " + base + 'background:#FDECEC;color:#B42318;border:1px solid #F5C2BE">' + icon("x") + " تم الرفض</span>";
    return "<span " + base + 'background:#FFF4E5;color:#B54708;border:1px solid #FAD7A6">' + icon("clock") + " منتظر</span>";
  }
  function prodStockItems() {
    return A.whItems("wprod").filter(function (i) { return A.itemStock(i) > 0; });
  }
  var tView = (function () { try { return localStorage.getItem("makhzan_transfer_view") || "rows"; } catch (e) { return "rows"; } })();
  var tScrollY = 0, tRestore = false;
  /* the transfer page is rebuilt after every edit, so keep the reader where he was */
  function tReRender() { tScrollY = window.scrollY; tRestore = true; A.render(); }
  V["transfer-new"] = function (r) {
    var editable = S.db.warehouses.filter(function (w) { return A.canEditWh(w.id); });
    var from = (r && r.q && r.q.from) || (tDraft && tDraft.from) || (editable[0] || {}).id || "";
    if (!from || !A.canEditWh(from)) return { html: A.shell("غير متاح", "", denied("التحويل من مخزن مش من صلاحياتك")) };
    var wFrom = A.whById(from) || {};
    var whs = S.db.warehouses.filter(function (w) { return w.id !== from; });
    if (!tDraft || tDraft.from !== from) tDraft = { from: from, to: (whs[0] || {}).id || "", lines: [{ item: "", qty: 0 }] };
    var tcat = tDraft.cat || "";
    var tstock = tDraft.stock || "has";
    var itemsAll = A.whItems(from);
    var items = itemsAll.filter(function (i) {
      var q = A.itemStock(i);
      if (tstock === "has") return q > 0;
      if (tstock === "zero") return q <= 0;
      return true;
    });
    if (tcat) items = items.filter(function (i) { return A.catPass(i, tcat); });
    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/wh/' + from + '" data-nav>' + icon("arrowRight") + esc(wFrom.name || "") + "</a>" +
      "<h1>تحويل بين المخازن</h1></div></div>";
    html += '<div class="t-sticky"><div class="card"><div class="card-body">' +
      '<div class="t-top">' +
        '<div class="field"><label>من مخزن</label><select class="input" data-role="t-from">' +
          editable.map(function (w) { return '<option value="' + w.id + '"' + (from === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>إلى مخزن</label><select class="input" data-role="t-wh">' +
          whs.map(function (w) { return '<option value="' + w.id + '"' + (tDraft.to === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") +
        "</select></div>" +
      "</div>" +
      '<div class="t-filters">' +
        '<div class="field t-cat-f"><label>الفئة</label><select class="input" data-role="t-cat">' +
          '<option value="">كل الفئات</option>' +
          A.CAT_FILTERS.map(function (cc) { return '<option value="' + esc(cc) + '"' + (tcat === cc ? " selected" : "") + ">" + esc(cc) + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field"><label>الرصيد</label><select class="input" data-role="t-stock">' +
          '<option value="has"' + (tstock === "has" ? " selected" : "") + ">رصيد</option>" +
          '<option value="zero"' + (tstock === "zero" ? " selected" : "") + ">بدون رصيد</option>" +
          '<option value="all"' + (tstock === "all" ? " selected" : "") + ">الكل</option>" +
        "</select></div>" +
        '<button class="btn sm ghost t-view-btn" type="button" data-act="t-view" title="تبديل العرض">' + icon("layers") + (tView === "cards" ? "عرض صفوف" : "عرض كروت") + "</button>" +
      "</div>" +
      '<div class="small muted t-count">' + fmt(items.length) + " صنف" + (tcat ? " في فئة «" + esc(tcat) + "»" : "") + " · " + esc(wFrom.name || "المخزن") + "</div>" +
    "</div></div></div>";
    html += '<div class="card t-items-card"><div class="card-body">' +
      '<div class="section-title" style="margin:4px 0 10px"><h2>الأصناف</h2></div>';
    if (!items.length) {
      html += '<div class="empty"><div class="ico">' + icon("box") + "</div>" +
        ((tcat || tstock !== "has") ? "مفيش أصناف بالفلاتر دي<br><span class=\"small\">غيّر الفئة أو الرصيد</span>"
          : "مفيش رصيد في " + esc(wFrom.name || "المخزن") + " للتحويل<br><span class=\"small\">التحويل بيبدأ من صنف عنده رصيد</span>") + "</div>";
    } else {
      html += '<div class="t-lines ' + (tView === "cards" ? "cards" : "rows") + '">';
      html += tDraft.lines.map(function (l, i) {
        var it = l.item ? A.itemById(l.item) : null;
        var av = it ? A.itemStock(it) : 0;
        return '<div class="line-edit tline" data-tline="' + i + '">' +
          '<div class="field t-item-f"><label>الصنف</label><select class="input" data-role="t-item" data-i="' + i + '">' +
            '<option value="">اختر الصنف</option>' +
            (function () {
              /* the chosen item stays visible even when the category filter hides it */
              if (!l.item) return "";
              if (items.some(function (x) { return x.id === l.item; })) return "";
              var ex = A.itemById(l.item);
              return ex ? '<option value="' + ex.id + '" selected>' + esc(ex.name) + " · متاح " + fmt(A.itemStock(ex)) + "</option>" : "";
            })() +
            items.map(function (x) { return '<option value="' + x.id + '"' + (x.id === l.item ? " selected" : "") + ">" + esc(x.name) + " · متاح " + fmt(A.itemStock(x)) + "</option>"; }).join("") +
          "</select>" +
            (it ? '<div class="small" style="margin-top:6px;font-weight:800;color:#12305F">المتاح في ' + esc(wFrom.name || "المخزن") + ': <span class="num">' + fmt(av) + '</span> قطعة</div>' : "") +
          "</div>" +
          '<div class="field qty-in t-qty-f"><label>الكمية</label><input class="input num" type="number" min="0" data-role="t-qty" data-i="' + i + '" value="' + (l.qty || "") + '" placeholder="0"></div>' +
          '<div class="conv small muted t-conv">' + (it ? A.lineMeta({ it: it, qty: l.qty || 0 }) : "اختار الصنف") + "</div>" +
          (function () {
            if (!it) return "";
            var bts = A.batchInfo(it.id, from).filter(function (b) { return b.qty > 0; });
            if (!bts.length) return "";
            if (bts.length === 1 && !l.batch) l.batch = bts[0].batch;
            var cur = bts.filter(function (b) { return b.batch === (l.batch || ""); })[0] || (bts.length === 1 ? bts[0] : null);
            return '<div class="field t-batch-f"><label>الباتش اللي بيتحوّل</label><select class="input" data-role="t-batch" data-i="' + i + '">' +
              (bts.length > 1 ? '<option value=""' + (l.batch ? "" : " selected") + '>اختر الباتش</option>' : "") +
              bts.map(function (b) {
                return '<option value="' + esc(b.batch) + '"' + (l.batch === b.batch ? " selected" : "") + ">" +
                  esc(b.batch || "—") + " · متاح " + fmt(b.qty) +
                  (b.pdate ? " · إنتاج " + A.fmtDate(b.pdate) : "") +
                  (b.pexp ? " · انتهاء " + A.fmtDate(b.pexp) : "") + "</option>";
              }).join("") + "</select>" +
              (cur ? '<div class="small muted" style="margin-top:6px">' +
                'باتش <b>' + esc(cur.batch || "—") + '</b>' +
                ' · إنتاج ' + (cur.pdate ? A.fmtDate(cur.pdate) : "—") +
                ' · انتهاء ' + (cur.pexp ? A.fmtDate(cur.pexp) : "—") +
                ' · متاح في الباتش <span class="num">' + fmt(cur.qty) + '</span> قطعة</div>' : "") +
              "</div>";
          })() +
          '<button class="del-btn" type="button" data-act="t-del" data-i="' + i + '" title="حذف">' + icon("trash") + "</button></div>";
      }).join("");
      html += "</div>";
      html += '<div class="xl-bar" style="margin-top:12px"><button class="btn" type="button" data-act="t-add">' + icon("plus") + "صنف تاني</button>" +
        '<button class="btn primary" type="button" data-act="t-send">' + icon("in") + "إرسال التحويل</button></div>";
    }
    html += "</div></div>";
    return { html: A.shell("تحويل بين المخازن", "", html), after: function () {
      var sel = document.querySelector('[data-role="t-wh"]');
      if (sel) sel.addEventListener("change", function () { tDraft.to = sel.value; });
      var scat = document.querySelector('[data-role="t-cat"]');
      if (scat) scat.addEventListener("change", function () {
        tDraft.cat = scat.value;
        tReRender();
      });
      var sstock = document.querySelector('[data-role="t-stock"]');
      if (sstock) sstock.addEventListener("change", function () {
        tDraft.stock = sstock.value;
        tReRender();
      });
      if (tRestore) {
        tRestore = false;
        var ty = tScrollY;
        requestAnimationFrame(function () { window.scrollTo(0, ty); });
      }
      var sfrom = document.querySelector('[data-role="t-from"]');
      if (sfrom) sfrom.addEventListener("change", function () {
        var v = sfrom.value;
        tDraft = null;
        A.go("#/transfer-new?from=" + v);
      });
      document.querySelectorAll('[data-role="t-item"]').forEach(function (el) {
        el.addEventListener("change", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].item = el.value;
          var bb = el.value ? A.batchInfo(el.value, from).filter(function (b) { return b.qty > 0; }) : [];
          tDraft.lines[i].batch = bb.length === 1 ? bb[0].batch : "";
          tReRender();
        });
      });
      document.querySelectorAll('[data-role="t-batch"]').forEach(function (el) {
        el.addEventListener("change", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].batch = el.value;
          tReRender();
        });
      });
      document.querySelectorAll('[data-role="t-qty"]').forEach(function (el) {
        el.addEventListener("input", function () {
          var i = parseInt(el.getAttribute("data-i"), 10);
          tDraft.lines[i].qty = Math.max(0, parseInt(el.value, 10) || 0);
        });
      });
    } };
  };
  ACT["t-add"] = function () { tDraft.lines.push({ item: "", qty: 0 }); tReRender(); };
  ACT["t-view"] = function () {
    tView = (tView === "cards") ? "rows" : "cards";
    try { localStorage.setItem("makhzan_transfer_view", tView); } catch (e) {}
    tReRender();
  };
  ACT["t-del"] = function (el) {
    var i = parseInt(el.getAttribute("data-i"), 10);
    if (tDraft.lines.length === 1) tDraft.lines[0] = { item: "", qty: 0 };
    else tDraft.lines.splice(i, 1);
    tReRender();
  };
  /* snapshot of the source item, so the receiving warehouse can match or create its own item */
  function lineSnap(itemId) {
    var it = A.itemById(itemId);
    if (!it) return {};
    return { code: it.code || "", name: it.name || "", bc: it.barcode || "", cat: it.cat || "",
      kind: it.kind || "final", ppb: it.ppb || 1, bpc: it.bpc || 1, prod: it.prod || "", exp: it.exp || "", min: it.min || 0 };
  }
  ACT["t-send"] = async function () {
    var from = (tDraft && tDraft.from) || "wprod";
    var lines = tDraft.lines.filter(function (l) { return l.item && l.qty > 0; });
    if (!lines.length) { A.toast("اختار صنف وكمية", "err"); return; }
    var committed = {};
    (A.transfers() || []).forEach(function (t) { if (t.status !== "pending") return; (t.lines || []).forEach(function (l) { committed[l.item] = (committed[l.item] || 0) + l.qty; }); });
    var bad = lines.filter(function (l) { var it = A.itemById(l.item); return !it || l.qty > (A.itemStock(it) - (committed[l.item] || 0)); })[0];
    if (bad) { A.toast("الكمية أكبر من المتاح في المخزن المصدر", "err"); return; }
    var needB = lines.filter(function (l) {
      var bb = A.batchInfo(l.item, from).filter(function (b) { return b.qty > 0; });
      return bb.length > 1 && !l.batch;
    })[0];
    if (needB) { A.toast("اختار الباتش اللي هيتحول", "err"); return; }
    var overB = lines.filter(function (l) { return l.batch && l.qty > A.batchQty(l.item, from, l.batch); })[0];
    if (overB) { A.toast("الكمية في الباتش " + overB.batch + " أقل من كده", "err"); return; }
    var list = A.transfers();
    var no = 0;
    list.forEach(function (t) { if ((t.no || 0) > no) no = t.no; });
    var trNew = {
      id: A.uid("t"), at: A.nowStamp(), no: no + 1, from: from, to: tDraft.to, date: A.todayISO(),
      by: S.user.name, status: "pending",
      lines: lines.map(function (l) {
        var row = { item: l.item, qty: l.qty, batch: l.batch || "" };
        var sn = lineSnap(l.item); for (var k in sn) row[k] = sn[k];
        return row;
      })
    };
    list.push(trNew);
    var wDst = A.whById(tDraft.to);
    var tdoc = { id: A.uid("dT"), at: A.nowStamp(), type: "transfer", no: (await A.assignNo("transfer", from)) || null, wh: from, party: tDraft.to, date: A.todayISO(), note: "تحويل من " + (A.whById(from) || {}).name + " إلى " + (wDst ? wDst.name : ""), by: S.user.name, trStatus: "pending", transferId: trNew.id, lines: lines.map(function (l) {
      var bi = (A.batchInfo(l.item, from) || []).filter(function (b) { return b.batch === (l.batch || ""); })[0] || {};
      var row = { item: l.item, qty: l.qty, batch: l.batch || "" };
      if (bi.pdate) row.pdate = bi.pdate;
      if (bi.pexp) row.pexp = bi.pexp;
      return row;
    }) };
    trNew.docId = tdoc.id;
    S.db.docs.push(tdoc);
    A.save();
    tDraft = null;
    A.toast("اترسل التحويل للمخزن المستلم", "ok");
    A.go("#/transfers");
  };

  V.transfers = function (r) {
    var list = (A.transfers() || []).slice().sort(function (a, b) { return (b.no || 0) - (a.no || 0); });
    var mine = list.filter(function (t) { return S.user.role === "owner" || A.canEditWh(t.to) || A.canEditWh(t.from || "wprod"); });
    var pend = mine.filter(function (t) { return trStatusOf(t) === "pending"; });
    var html = '<div class="page-head"><div class="ttl"><h1>التحويلات بين المخازن</h1><p>' + fmt(pend.length) + " منتظر موافقة</p></div>" +
      "</div>";
    var incoming = mine.filter(function (t) { return trStatusOf(t) === "pending" && A.canEditWh(t.to); });
    if (incoming.length) {
      html += '<div class="card" style="margin-bottom:12px"><div class="card-head"><h2>تحويل وارد</h2><span class="small muted">' + fmt(incoming.length) + ' منتظر استلام</span></div><div class="rows">' +
        incoming.map(function (t) {
          var iw = A.whById(t.to);
          var iq = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
          return '<div class="row"><span class="doc-ico green">' + icon("in") + '</span><div class="grow"><div class="title">تحويل وارد ت-' + t.no + ' · ' + esc(iw ? iw.name : "") + '</div><div class="sub"><span>' + esc(t.by || "") + '</span><span>·</span><span>' + fmt(iq) + ' قطعة</span></div></div><a class="btn primary" href="#/transfer/' + t.id + '" data-nav>استلام</a></div>';
        }).join("") + '</div></div>';
    }
    html += '<div class="card"><div class="tr-list">' + (mine.length ? mine.map(function (t) {
      var w = A.whById(t.to);
      var q = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      return '<div class="tr-row" data-act="doc-open-t" data-id="' + t.id + '">' +
        '<div class="tr-top"><span class="doc-ico green">' + icon("in") + '</span><div class="tr-title">تحويل ت-' + t.no + " · " + esc(w ? w.name : "") + "</div>" +
        '<div class="tr-chip">' + tStatusChip(trStatusOf(t)) + "</div></div>" +
        '<div class="tr-meta">' + esc(t.by || "") + " · " + A.docWhen(t) + " · " + t.lines.length + " صنف</div>" +
        '<div class="tr-qty"><b class="num">' + fmt(q) + '</b> قطعة</div>' +
        "</div>";
    }).join("") : '<div class="empty"><div class="ico">' + icon("in") + "</div>مفيش تحويلات لسه</div>") + "</div></div>";
    return { html: A.shell("التحويلات بين المخازن", "", html) };
  };
  ACT["doc-open-t"] = function (el) { location.hash = "#/transfer/" + el.getAttribute("data-id"); };

  V.transfer = function (r) {
    var t = transferById(r.parts[1] || "");
    if (!t) return { html: A.shell("غير موجود", "", denied("التحويل مش موجود")) };
    var w = A.whById(t.to);
    var q = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
    var trSt = trStatusOf(t);
    var canAct = trSt === "pending" && A.canEditWh(t.to);
    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/transfers" data-nav>' + icon("arrowRight") + "التحويلات</a>" +
      "<h1>تحويل ت-" + t.no + "</h1><p>" + esc(w ? w.name : "") + " · " + A.docWhen(t) + "</p></div>" +
      (canAct ? '<div style="display:flex;gap:8px"><button class="btn primary" data-act="t-approve" data-id="' + t.id + '">' + icon("check") + "موافقة واستلام</button>" +
        '<button class="btn danger" data-act="t-reject" data-id="' + t.id + '">' + icon("x") + "رفض</button></div>" : "") + "</div>";
    html += '<div class="kpis"><div class="kpi t-orange"><div class="lbl">الحالة</div><div class="val">' + trLabel(t.status) + '</div><div class="sub">' + esc(t.by || "") + "</div></div>" +
      kpi("عدد الأصناف", fmt(t.lines.length), "صنف") + kpi("إجمالي القطع", fmt(q), "قطعة") +
      kpi("المخزن المستلم", esc(w ? w.short || w.name : "—"), "الوجهة") + "</div>";
    html += '<div class="card stock-card" style="margin-top:16px"><div class="card-head"><h2>الأصناف</h2></div><div class="stock-scroll"><table class="stock-table"><thead><tr>' +
      '<th class="st-name">الصنف</th><th>الكود</th><th>الباتش</th><th>كمية</th><th>كرتونة</th><th>علبة</th><th>قطعة</th><th>الإنتاج</th><th>الانتهاء</th></tr></thead><tbody>' +
      t.lines.map(function (l) {
        var it = A.itemById(l.item) || {};
        var pr = A.parts(it, l.qty || 0);
        return "<tr><td class='st-name'>" + esc(it.name || "—") + "</td>" +
          "<td class='n'>" + esc(it.code || "—") + "</td>" +
          "<td class='n'>" + esc(l.batch || it.batch || "—") + "</td>" +
          "<td class='b num'>" + fmt(l.qty || 0) + "</td>" +
          "<td class='n num'>" + fmt(pr.cartons) + "</td><td class='n num'>" + fmt(pr.boxes) + "</td><td class='n num'>" + fmt(pr.pieces) + "</td>" +
          "<td class='n'>" + (it.prod ? A.fmtDateShort(it.prod) : "—") + "</td>" +
          "<td class='n'>" + (it.exp ? A.fmtDateShort(it.exp) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    if (trSt !== "pending") {
      html += '<div class="small muted" style="margin-top:12px">' + (trSt === "received" ? "تم الاستلام بواسطة " + esc(t.by2 || "") : "تم الرفض بواسطة " + esc(t.by2 || "")) +
        (t.actAt ? " · " + A.fmtDate(t.actAt) + (t.actTime ? " · " + A.fmtTime(t.actTime) : "") : "") + "</div>";
    }
    return { html: A.shell("تحويل ت-" + t.no, "", html) };
  };
  ACT["t-approve"] = async function (el) {
    var t = transferById(el.getAttribute("data-id"));
    if (!t || t.status !== "pending") return;
    if (!A.canEditWh(t.to)) { A.toast("مش من صلاحياتك", "err"); return; }
    /* المستند بتاع التحويل مخزنه المصدر (الإنتاج) وممكن مايكونش محمّل على جهاز اللي بيستلم،
       فبنجيبه من السيرفر الأول: من غيره الكمية ما بتتحركش والرصيد بيفضل زي ما هو */
    if (!transferDoc(t) && window.CloudSync && CloudSync.ensureAllDocs) {
      await new Promise(function (res) {
        var done = false, fin = function () { if (!done) { done = true; res(); } };
        try { CloudSync.ensureAllDocs(fin); } catch (e) { fin(); }
        setTimeout(fin, 8000);
      });
    }
    var w = A.whById(t.to);
    var mapped = t.lines.map(function (l, k) {
      var src = A.itemById(l.item);
      var key = (src && (src.code || src.barcode || src.name)) || l.code || l.bc || l.name;
      var twin = S.db.items.filter(function (x) { return x.wh === t.to && (x.code || x.barcode || x.name) === key; })[0];
      if (!twin) {
        if (src) {
          twin = JSON.parse(JSON.stringify(src));
        } else if (l.code || l.name) {
          twin = { name: l.name || "", code: l.code || "", barcode: l.bc || "", cat: l.cat || "",
            kind: l.kind || "final", ppb: l.ppb || 1, bpc: l.bpc || 1,
            prod: l.prod || "", exp: l.exp || "", min: l.min || 0, batch: "" };
        }
        if (!twin) return l.item;
        twin.id = A.uid("itT" + k);
        twin.wh = t.to;
        S.db.items.push(twin);
      }
      return twin.id;
    });
    var tdoc = transferDoc(t);
    if (!tdoc && window.CloudSync && CloudSync.transferReceive) {
      /* المستند مسجل على المخزن المصدر، وأمين المخزن الوجهة مش مسموح له يقراه أو يكتبه،
         فالاستلام بيتم على السيرفر نفسه بصلاحية الأمين المستلم */
      A.toast("بنسجل الاستلام على السيرفر...", "ok");
      try {
        await CloudSync.transferReceive(t.id);
      } catch (e) {
        A.toast("مش قادر أستلم التحويل · الكمية ما اتحركتش · جرّب تاني", "err");
        return;
      }
      A.toast("تم الاستلام · اتحولت الكمية للمخزن", "ok");
      setTimeout(function () { location.reload(); }, 1300);
      return;
    }
    if (!tdoc) {
      /* مفيش مستند = مفيش حركة في الرصيد، فبنقولها صريحة بدل "تم الاستلام" */
      A.toast("مش قادر أوصل لمستند التحويل · الكمية ما اتحركتش · جرّب تاني", "err");
      return;
    }
    if (tdoc) {
      tdoc.trStatus = "received";
      tdoc.receivedAt = A.nowStamp();
      /* the batch travels with its own production and expiry dates, not the destination item's */
      tdoc.lines = tdoc.lines.map(function (l, k) {
        var row = { item: l.item, dst: mapped[k] || l.item, qty: l.qty, batch: l.batch || "" };
        if (l.pdate) row.pdate = l.pdate;
        if (l.pexp) row.pexp = l.pexp;
        return row;
      });
    }
    t.status = "received"; t.by2 = S.user.name; t.actAt = A.todayISO(); t.actTime = A.nowStamp();
    A.save(); if (A.invalidate) A.invalidate();
    A.toast("تم الاستلام · اتحولت الكمية للمخزن", "ok");
    A.render();
  };
  ACT["t-reject"] = async function (el) {
    var t = transferById(el.getAttribute("data-id"));
    if (!t || t.status !== "pending") return;
    if (!A.canEditWh(t.to)) { A.toast("مش من صلاحياتك", "err"); return; }
    var rdoc = transferDoc(t);
    if (!rdoc && window.CloudSync && CloudSync.ensureAllDocs) {
      await new Promise(function (res) {
        var done = false, fin = function () { if (!done) { done = true; res(); } };
        try { CloudSync.ensureAllDocs(fin); } catch (e) { fin(); }
        setTimeout(fin, 8000);
      });
      rdoc = transferDoc(t);
    }
    if (!rdoc) { A.toast("مش قادر أوصل لمستند التحويل · جرّب تاني", "err"); return; }
    t.status = "rejected"; t.by2 = S.user.name; t.actAt = A.todayISO(); t.actTime = A.nowStamp();
    rdoc.trStatus = "rejected";
    A.save(); if (A.invalidate) A.invalidate(); A.toast("اترفض التحويل · مفيش أي تغيير في الأرصدة", "ok"); A.render();
  };
  ACT["rep-expand"] = function (el) {
    var k = el.getAttribute("data-key");
    S.ui.repOpen = S.ui.repOpen || {};
    S.ui.repOpen[k] = !S.ui.repOpen[k];
    A.render();
  };

  /* ================= سجل العملاء: كل عميل خد إيه وامتى ================= */
  function custName(id) {
    var c = (S.db.customers || []).filter(function (x) { return x.id === id; })[0];
    if (c) return c.name;
    return id ? "عميل محذوف" : "بدون عميل";
  }
  function custPhone(id) {
    var c = (S.db.customers || []).filter(function (x) { return x.id === id; })[0];
    return c ? (c.phone || "") : "";
  }
  /* صافي اللي كل عميل خده: الصادر ناقص مرتجع العميل، صنف صنف وحركة حركة */
  function custStats(opts) {
    opts = opts || {};
    var scope = opts.scope || repScope();
    var map = {}, order = [];
    function get(id) {
      var k = id || "__none";
      if (!map[k]) {
        map[k] = { id: id || "", name: custName(id), phone: custPhone(id), qty: 0, outQ: 0, retQ: 0, docs: 0, outDocs: 0, retDocs: 0, first: "", last: "", items: {}, list: [] };
        order.push(k);
      }
      return map[k];
    }
    (S.db.docs || []).forEach(function (d) {
      if (!d || d.cancelled) return;
      if (d.type !== "sale" && d.type !== "ret_customer") return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      if (opts.from && String(d.date) < opts.from) return;
      if (opts.to && String(d.date) > opts.to) return;
      var g = get(d.party);
      var sign = d.type === "sale" ? 1 : -1;
      g.docs++;
      if (sign > 0) g.outDocs++; else g.retDocs++;
      var dq = 0;
      (d.lines || []).forEach(function (l) {
        var q = Math.abs(Number(l.qty) || 0);
        dq += q;
        var im = g.items[l.item] || (g.items[l.item] = { item: l.item, qty: 0, count: 0, first: "", last: "" });
        im.qty += sign * q; im.count++;
        if (!im.first || d.date < im.first) im.first = d.date;
        if (!im.last || d.date > im.last) im.last = d.date;
      });
      g.qty += sign * dq;
      if (sign > 0) g.outQ += dq; else g.retQ += dq;
      if (!g.first || d.date < g.first) g.first = d.date;
      if (!g.last || d.date > g.last) g.last = d.date;
      g.list.push(d);
    });
    var list = order.map(function (k) { return map[k]; });
    list.forEach(function (g) {
      g.itemsList = Object.keys(g.items).map(function (k) { return g.items[k]; })
        .sort(function (a, b) { return b.qty - a.qty; });
      g.list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.no || 0) - (a.no || 0); });
    });
    list.sort(function (a, b) { return b.qty - a.qty || String(a.name).localeCompare(String(b.name), "ar"); });
    return list;
  }
  window.__custStats = custStats;
  /* أكتر المنتجات اللي بتخرج (صافي) — للوحة التحكم والتقارير */
  window.__topOutItems = function (limit) {
    var scope = repScope(), map = {};
    (S.db.docs || []).forEach(function (d) {
      if (!d || d.cancelled) return;
      var sign = d.type === "sale" ? 1 : d.type === "ret_customer" ? -1 : 0;
      if (!sign) return;
      if (!A.docPass(d)) return;
      if (scope !== "all" && d.wh !== scope) return;
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item);
        if (!it) return;
        var key = it.code || it.barcode || it.name;
        var g = map[key] || (map[key] = { key: key, name: it.name, item: it, qty: 0, count: 0 });
        g.qty += sign * Math.abs(Number(l.qty) || 0);
        g.count++;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.qty - a.qty; }).slice(0, limit || 10);
  };

  /* جدول العملاء: مين بيسحب أكتر، وكام، وآخر حركة */
  function custTableHTML(list, opts) {
    opts = opts || {};
    var rows = list.filter(function (c) { return c.docs > 0; });
    if (!rows.length) return '<div class="empty"><div class="ico">' + icon("users") + "</div>مفيش حركات صادر على العملاء لسه</div>";
    var shown = A.pager.count("cust|" + (opts.key || ""), rows.length);
    A.pageTotal["cust|" + (opts.key || "")] = rows.length;
    return '<div class="stock-scroll"><table class="stock-table cust-table"><thead><tr>' +
      '<th class="st-name">العميل</th><th>أذون</th><th>صادر</th><th>مرتجعات</th><th>الصافي</th><th>آخر حركة</th><th></th></tr></thead><tbody>' +
      rows.slice(0, shown).map(function (c) {
        return "<tr><td class='st-name'>" + esc(c.name) + (c.phone ? " <span class='small muted' dir='ltr' style='unicode-bidi:embed'>" + esc(c.phone) + "</span>" : "") + "</td>" +
          "<td class='b'>" + fmt(c.docs) + "</td>" +
          "<td>" + fmt(c.outQ) + "</td>" +
          "<td>" + (c.retQ ? fmt(c.retQ) : "—") + "</td>" +
          "<td class='b'>" + fmt(c.qty) + "</td>" +
          "<td class='n'>" + (c.last ? A.fmtDateShort(c.last) : "—") + "</td>" +
          "<td class='c'><a class='btn ghost sm' href='#/ledger?c=" + encodeURIComponent(c.id) + "' data-nav>كشف</a></td></tr>";
      }).join("") + "</tbody></table></div>" + A.pager.html("cust|" + (opts.key || ""), shown, rows.length);
  }

  /* تفاصيل عميل واحد: أصنافه وحركاته */
  function custLedgerHTML(c) {
    var tot = c.itemsList.reduce(function (s, x) { return s + (x.qty > 0 ? x.qty : 0); }, 0);
    var html = "";
    html += '<div class="kpis">' +
      kpi("القطع المسحوبة", fmt(c.outQ), "صادر", "blue") +
      kpi("مرتجعات", fmt(c.retQ), "قطعة رجعت", c.retQ ? "orange" : "") +
      kpi("الصافي", fmt(c.qty), "قطعة", "green") +
      kpi("عدد الأذون", fmt(c.docs), c.retDocs ? c.outDocs + " صادر · " + c.retDocs + " مرتجع" : "صادر") +
      "</div>";
    html += '<div class="xl-bar" style="margin:14px 0 0">' +
      '<button class="btn primary" type="button" data-act="ledger-print" data-id="' + esc(c.id) + '">' + icon("receipt") + "طباعة كشف</button>" +
      '<button class="btn ghost" type="button" data-act="ledger-xlsx" data-id="' + esc(c.id) + '">' + icon("download") + "تصدير إكسل</button>" +
      "</div>";
    /* الأصناف اللي خدها */
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>الأصناف المسحوبة</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(c.itemsList.length) + " صنف</span></div>" +
      (c.itemsList.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr>' +
        '<th class="st-name">الصنف</th><th>الكمية</th><th>كرتونة</th><th>علبة</th><th>قطعة</th><th>مرات</th><th>أول مرة</th><th>آخر مرة</th></tr></thead><tbody>' +
        c.itemsList.map(function (g) {
          var it = A.itemById(g.item) || {};
          var p = A.parts(it, Math.abs(g.qty));
          return "<tr><td class='st-name'>" + esc(it.name || "—") + (it.code ? " <span class='small muted num'>" + esc(it.code) + "</span>" : "") + "</td>" +
            "<td class='b'>" + fmt(g.qty) + "</td>" +
            "<td>" + fmt(p.cartons) + "</td><td>" + fmt(p.boxes) + "</td><td>" + fmt(p.pieces) + "</td>" +
            "<td>" + fmt(g.count) + "</td>" +
            "<td class='n'>" + (g.first ? A.fmtDateShort(g.first) : "—") + "</td>" +
            "<td class='n'>" + (g.last ? A.fmtDateShort(g.last) : "—") + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">مفيش أصناف</div>') + "</div>";
    /* الحركات نفسها */
    html += '<div class="card" style="margin-top:14px"><div class="card-head"><h2>كل حركاته</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(c.docs) + " حركة</span></div>" + repRows(c.list, "مفيش حركات", "ledger|" + c.id) + "</div>";
    return html;
  }

  V.ledger = function (r) {
    if (!A.canReports()) return { html: A.shell("غير متاح", "", '<div class="empty"><div class="ico">' + icon("lock") + '</div>سجل العملاء مش ضمن صلاحياتك</div>') };
    A.needAllDocs();
    var stats = custStats({});
    var sel = (r.q && r.q.c) || "";
    var cur = sel ? stats.filter(function (x) { return x.id === sel; })[0] : null;
    var withDocs = stats.filter(function (c) { return c.docs > 0; });
    var html = '<div class="page-head"><div class="ttl"><h1>سجل العملاء</h1><p>كل عميل أو فرع، وكل اللي خده بكمياته وتواريخه</p></div></div>';
    html += '<div class="card pad" style="margin-bottom:12px"><div class="field"><label>اختار العميل</label>' +
      '<select class="input" data-role="ledger-cust">' +
      '<option value="">— كل العملاء —</option>' +
      withDocs.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === sel ? " selected" : "") + ">" + esc(c.name) + "</option>";
      }).join("") + "</select></div></div>";
    if (cur) {
      html += '<div class="section-title" style="margin:6px 0 10px"><h2>' + esc(cur.name) + "</h2><span class=\"spacer\"></span>" +
        '<a class="btn ghost sm" href="#/ledger" data-nav>كل العملاء</a></div>';
      html += custLedgerHTML(cur);
    } else {
      html += '<div class="section-title" style="margin:6px 0 10px"><h2>أكتر العملاء سحبًا</h2><span class="spacer"></span>' +
        '<span class="small muted num">' + fmt(withDocs.length) + " عميل</span></div>";
      html += '<div class="card stock-card">' + custTableHTML(stats, { key: "all" }) + "</div>";
    }
    return {
      html: A.shell("سجل العملاء", "", html),
      after: function () {
        var s = document.querySelector('[data-role="ledger-cust"]');
        if (s) s.addEventListener("change", function () {
          var v = s.value;
          A.go(v ? "#/ledger?c=" + encodeURIComponent(v) : "#/ledger");
        });
      }
    };
  };

  /* كشف حساب عميل: ورقة فيها كل الأصناف اللي خدها */
  function ledgerSheetRows(c) {
    var rows = [], n = 0, tq = 0;
    c.list.forEach(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item) || {};
        var q = Math.abs(Number(l.qty) || 0);
        var p = A.parts(it, q);
        n++; tq += q;
        rows.push("<tr><td class='c n'>" + n + "</td>" +
          "<td class='c'>" + A.fmtDateShort(d.date) + "</td>" +
          "<td class='c'>" + esc(m.label) + (d.srcNo ? " · " + esc(d.srcNo) : "") + "</td>" +
          "<td class='c n'>" + esc(A.docNo(d)) + "</td>" +
          "<td class='c'>" + esc(w ? w.name : "") + "</td>" +
          "<td class='nm'>" + esc(it.name || "—") + "</td>" +
          "<td class='c b'>" + fmt(q) + "</td>" +
          "<td class='c'>" + fmt(p.cartons) + "</td><td class='c'>" + fmt(p.boxes) + "</td><td class='c'>" + fmt(p.pieces) + "</td></tr>");
      });
    });
    return { rows: rows, total: tq, net: c.qty, n: n };
  }
  ACT["ledger-print"] = function (el) {
    var id = el.getAttribute("data-id") || "";
    var c = custStats({}).filter(function (x) { return x.id === id; })[0];
    if (!c) { A.toast("اختار العميل الأول", "err"); return; }
    var o = ledgerSheetRows(c);
    if (!o.rows.length) { A.toast("مفيش حركات للعميل ده", "err"); return; }
    window.PS.print({
      title: "كشف حساب عميل", org: (S.db.org && S.db.org.name) || "", sub: (S.db.org && S.db.org.sub) || "",
      code: c.name, codeLabel: "العميل",
      blocks: [["عدد الأذون", fmt(c.docs)], ["القطع المسحوبة", fmt(c.outQ)], ["المرتجعات", fmt(c.retQ)], ["الصافي", fmt(c.qty) + " قطعة"], ["آخر حركة", c.last ? A.fmtDate(c.last) : "—"]],
      cols: ["#", "التاريخ", "نوع الحركة", "رقم الإذن", "المخزن", "الصنف", "الكمية", "كرتونة", "علبة", "قطعة"],
      rows: o.rows, total: fmt(o.net) + " قطعة (الصافي بعد المرتجعات)",
      footLine: "كشف حساب · " + c.name + " · " + A.fmtDate(A.todayISO()),
      sign: ["توقيع المستلم", "توقيع أمين المخزن"],
      perPage: 20, landscape: true
    });
  };
  ACT["ledger-xlsx"] = function (el) {
    var id = el.getAttribute("data-id") || "";
    var c = custStats({}).filter(function (x) { return x.id === id; })[0];
    if (!c) { A.toast("اختار العميل الأول", "err"); return; }
    var o = ledgerSheetRows(c);
    if (!o.rows.length) { A.toast("مفيش حركات للعميل ده", "err"); return; }
    var body = [
      { h: 26, cells: [{ v: "كشف حساب عميل · " + c.name, s: 2 }] },
      { h: 20, cells: [{ v: A.fmtDate(A.todayISO()) + " · " + c.docs + " حركة · الصافي " + fmt(c.qty) + " قطعة", s: 5 }] },
      { h: 30, cells: ["#", "التاريخ", "نوع الحركة", "رقم الإذن", "المخزن", "الصنف", "الكمية", "كرتونة", "علبة", "قطعة"].map(function (h) { return { v: h, s: 1 }; }) }
    ];
    var n = 0, tq = 0;
    c.list.forEach(function (d) {
      var m = A.docMeta(d.type), w = A.whById(d.wh);
      (d.lines || []).forEach(function (l) {
        var it = A.itemById(l.item) || {};
        var q = Math.abs(Number(l.qty) || 0);
        var p = A.parts(it, q);
        n++; tq += q;
        body.push({ h: 20, cells: [{ v: n, t: "n", s: 12 }, { v: A.fmtDateShort(d.date), s: 3 }, { v: m.label, s: 3 },
          { v: A.docNo(d), s: 3 }, { v: w ? w.name : "", s: 3 }, { v: it.name || "", s: 3 },
          { v: q, t: "n", s: 12 }, { v: p.cartons, t: "n", s: 12 }, { v: p.boxes, t: "n", s: 12 }, { v: p.pieces, t: "n", s: 12 }] });
      });
    });
    body.push({ h: 22, cells: [{ v: "الإجمالي (صافي)", s: 13 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: c.qty, t: "n", s: 12 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }] });
    window.XW.build({ cols: [6, 14, 16, 14, 18, 38, 12, 10, 10, 10], rows: body, freeze: 3 }).then(function (blob) {
      window.XW.save(blob, "كشف-" + String(c.name).replace(/\s+/g, "-") + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل الكشف", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  /* تقرير العملاء جوه شاشة التقارير */
  function custReportHTML() {
    var stats = custStats({});
    var withDocs = stats.filter(function (c) { return c.docs > 0; });
    var tot = withDocs.reduce(function (s, c) { return s + c.qty; }, 0);
    var retTot = withDocs.reduce(function (s, c) { return s + c.retQ; }, 0);
    var top = withDocs[0];
    var topItems = window.__topOutItems(8).filter(function (x) { return x.qty > 0; });
    var html = '<div class="kpis">' +
      kpi("عملاء سحبوا", fmt(withDocs.length), "عميل") +
      kpi("إجمالي الصادر", fmt(tot), "قطعة (صافي)") +
      kpi("مرتجعات", fmt(retTot), "قطعة رجعت", retTot ? "orange" : "") +
      kpi("أكتر عميل", top ? top.name : "—", top ? fmt(top.qty) + " قطعة" : "") +
      "</div>";
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>العملاء والفروع</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(withDocs.length) + " عميل</span></div>" + custTableHTML(stats, { key: "rep" }) + "</div>";
    html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>أكتر المنتجات تصديرًا</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(topItems.length) + " صنف</span></div>" +
      (topItems.length ? '<div class="stock-scroll"><table class="stock-table"><thead><tr><th class="st-name">الصنف</th><th>الكمية</th><th>مرات الخروج</th></tr></thead><tbody>' +
        topItems.map(function (g) {
          return "<tr><td class='st-name'>" + esc(g.name) + "</td><td class='b'>" + fmt(g.qty) + "</td><td>" + fmt(g.count) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">مفيش صادر لسه</div>') + "</div>";
    return html;
  }

})();
