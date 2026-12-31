/* views part 1: login, dashboard, warehouse, item */
(function () {
  var A = window.App, S = A.S, V = A.VIEWS, ACT = A.ACTIONS;
  var esc = A.esc, fmt = A.fmt, icon = A.icon;

  /* ---------- shared bits ---------- */
  function pieceSub(whs) {
    var stock = whs.filter(function (w) { return w.id !== "wprod"; });
    var hasProd = whs.some(function (w) { return w.id === "wprod"; });
    if (whs.length === 1) return "\u0641\u064a " + esc(whs[0].name);
    return "\u0641\u064a " + fmt(stock.length) + " \u0645\u062e\u0627\u0632\u0646" + (hasProd ? " + \u0627\u0644\u0625\u0646\u062a\u0627\u062c" : "");
  }
  function batchChip(it) {
    if (!it) return "";
    var bs = A.batchInfo(it.id, it.wh) || [];
    if (bs.length > 1) return ' <span class="chip line num">' + fmt(bs.length) + " \u0628\u0627\u062a\u0634\u0627\u062a</span>";
    return it.batch ? ' <span class="chip line num">\u0628\u0627\u062a\u0634 ' + esc(it.batch) + "</span>" : "";
  }
  function kindChip(kind) {
    return kind === "raw"
      ? '<span class="chip violet"><span class="dot"></span>مواد خام</span>'
      : '<span class="chip blue"><span class="dot"></span>منتج نهائي</span>';
  }
  function whMark(w, size) {
    return '<span class="wh-mark" style="background:' + w.color + ';width:' + (size || 38) + "px;height:" + (size || 38) + 'px">' + icon("layers") + "</span>";
  }
  var KPI_TONES = { blue: "#0A4FCB", green: "#0E8F5B", red: "#D14343", orange: "#C77A16" };
  function kpiTone(tone) {
    if (!tone) return "t-blue";
    if (KPI_TONES[tone]) return "t-" + tone;
    if (/orange/i.test(tone)) return "t-orange";
    if (/red/i.test(tone)) return "t-red";
    if (/green|teal/i.test(tone)) return "t-green";
    return "t-blue";
  }
  function kpi(label, val, sub, tone, href) {
    var color = KPI_TONES[tone] || tone || "";
    var inner = '<div class="lbl">' + label + '</div><div class="val num"' + (color ? ' style="color:' + color + '"' : "") + ">" + val + "</div>" +
      (sub ? '<div class="sub">' + sub + "</div>" : "");
    /* الكارت اللي له صفحة بيفتحها بالضغط */
    if (href) return '<a class="kpi kpi-link ' + kpiTone(tone) + '" href="' + href + '" data-nav>' + inner + "</a>";
    return '<div class="kpi ' + kpiTone(tone) + '">' + inner + "</div>";
  }  window.__kpi = kpi;

  /* compact document card: code, party, date, warehouse, total only */
  function docCardInner(d) {
    var m = A.docMeta(d.type), w = A.whById(d.wh);
    var wids = [];
    (d.lines || []).forEach(function (l) { var id = l.wh || d.wh; if (wids.indexOf(id) === -1) wids.push(id); });
    var wLabel = wids.length > 1 ? wids.length + " \u0645\u062e\u0627\u0632\u0646" : (w ? w.name : "\u2014");
    var net = A.docNet(d);
    var party = A.docHasParty(d) ? '<span>' + A.partyLabel(d) + ' <b>' + esc(A.partyName(d)) + "</b></span>" : "";
    return '<div class="dc-top"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="dc-ttl"><div class="title">' + A.docLabel(d) + ' · <span class="num">' + A.docNo(d) + "</span>" + (d.cancelled ? ' <span class="chip red">\u0645\u0644\u063a\u064a</span>' : "") + "</div></div>" +
        '<div class="dc-total"><b class="num">' + (net > 0 ? "+" : net < 0 ? "\u2212" : "") + fmt(Math.abs(net)) + '</b><span>\u0642\u0637\u0639\u0629</span></div></div>' +
      '<div class="dc-meta">' + party +
        "<span>\u0627\u0644\u0645\u062e\u0632\u0646 <b>" + esc(wLabel) + "</b></span>" +
        "<span>\u0627\u0644\u062a\u0627\u0631\u064a\u062e <b>" + A.docWhen(d) + "</b></span></div>";
  }
  function upgradeDocCards(root) {
    var els = root.querySelectorAll('.doc-grid .row[data-act="doc-open"]');
    Array.prototype.forEach.call(els, function (el) {
      if (el.getAttribute("data-done")) return;
      var d = S.db.docs.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
      if (!d) return;
      el.setAttribute("data-done", "1");
      el.className = "row doc-card";
      el.innerHTML = docCardInner(d);
    });
  }
  window.__upgradeDocCards = upgradeDocCards;

  function docRow(doc, opts) {
    opts = opts || {};
    var m = A.docMeta(doc.type);
    var w = A.whById(doc.wh);
    var wids = [];
    (doc.lines || []).forEach(function (l) { var id = l.wh || doc.wh; if (wids.indexOf(id) === -1) wids.push(id); });
    var wLabel = wids.length > 1 ? wids.length + " \u0645\u062e\u0627\u0632\u0646" : (w ? w.name : "");
    var qty = doc.lines.reduce(function (s, l) { return s + l.qty; }, 0);
    return '<div class="row" data-act="doc-open" data-id="' + doc.id + '">' +
      '<span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
      '<div class="grow"><div class="title">' + esc(A.docHead(doc)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(doc) + "</span>" + (doc.cancelled ? ' <span class="chip red">\u0645\u0644\u063a\u064a</span>' : "") + "<span>·</span>" + (A.docHasParty(doc) ? "<span>" + esc(A.partyName(doc)) + "</span><span>·</span>" : "") + "<span>" + esc(wLabel) + "</span><span>·</span><span>" + A.relDays(doc.date) + "</span></div></div>" +
      '<div class="end"><b class="num">' + fmt(qty) + '</b><span>قطعة</span></div>' +
      "</div>";
  }
  function docModal(doc) {
    var m = A.docMeta(doc.type);
    var w = A.whById(doc.wh);
    var multiWh = doc.lines.some(function (x) { return (x.wh || doc.wh) !== doc.wh; });
    var rows = doc.lines.map(function (l) {
      var it = A.itemById(l.item);
      var lw = A.whById(A.lineWh(doc, l));
      return '<div class="kv-row"><span class="k" style="min-width:0;flex:1;color:var(--ink)">' + esc(it ? it.name : "—") + (multiWh ? ' <span class="faint small">· ' + esc(lw ? lw.name : "") + "</span>" : "") + "</span>" +
        '<span class="v num">' + (it && A.uomOf(it).on ? A.uomText(it, l.qty) : fmt(l.qty) + " قطعة") + "</span>" +
        '<span class="faint small num" style="min-width:104px;text-align:end">' + (it ? A.qtyWords(it, l.qty) : "") + "</span></div>";
    }).join("");
    A.openModal({
      title: A.docLabel(doc) + " · " + A.docNo(doc),
      body:
        '<div class="dl" style="margin-bottom:14px"><dt>' + (multiWh ? "المخازن" : "المخزن") + "</dt><dd>" + esc(multiWh ? doc.lines.map(function (l) { return (A.whById(A.lineWh(doc, l)) || {}).name || ""; }).filter(function (x, k, a) { return a.indexOf(x) === k; }).join(" · ") : (w ? w.name : "")) + "</dd>" +
        "<dt>" + A.partyLabel(doc) + "</dt><dd>" + esc(A.partyName(doc)) + "</dd>" +
        "<dt>التاريخ</dt><dd>" + A.docWhen(doc) + "</dd>" +
        "<dt>الملاحظة</dt><dd>" + esc(doc.note || "—") + "</dd>" +
        "<dt>بواسطة</dt><dd>" + esc(doc.by || "—") + "</dd></div>" +
        '<div class="section-title" style="margin-top:4px"><h2>الأصناف</h2><span class="chip line num">' + doc.lines.length + " صنف</span></div>" + rows,
      footer: '<a class="btn primary" href="#/print/doc/' + doc.id + '" data-act="modal-close">' + icon("receipt") + "طباعة</a>" +
        '<button class="btn ghost" data-act="modal-close">إغلاق</button>'
    });
  }
  ACT["doc-open"] = function (el) {
    var id = el.getAttribute("data-id");
    if (id) location.hash = "#/doc/" + id;
  };

  /* ---------- login ---------- */
  V.login = function () {
    return {
      html: '<div class="login-wrap"><div class="login-card">' +
        '<div class="login-head"><img class="login-logo" src="logo-lockup.png" alt="' + esc(S.db.org.name) + '">' +
        "<h1>" + esc(S.db.org.name) + "</h1><p>" + esc(S.db.org.sub) + "</p></div>" +
        '<div class="login-box">' +
          '<div id="login-err"></div>' +
          '<form data-form="login">' +
            '<div class="field"><label for="u">اسم المستخدم</label><input class="input" id="u" name="username" autocomplete="username" autofocus></div>' +
            '<div class="field"><label for="p">كلمة المرور</label><input class="input" id="p" name="password" type="password" autocomplete="current-password"></div>' +
            '<button class="btn primary block" style="margin-top:16px;height:44px" type="submit">دخول</button>' +
          "</form>" +
        "</div>" +
        '<div class="login-foot">' +
          '<a class="btn ghost sm" style="margin-top:10px" href="#/forgot" data-nav>نسيت كلمة المرور</a>' +
          '<br><button class="btn ghost sm" style="margin-top:6px" data-act="toggle-lang">' + (A.lang() === "en" ? "العربية" : "English") + "</button></div>" +
      "</div></div>"
    };
  };
  function sha256hex(str) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    });
  }
  function same(a, b) {
    a = String(a || ""); b = String(b || "");
    if (a.length !== b.length) return false;
    var r = 0;
    for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }
  /* the login check always uses the users exactly as they are on the server right now:
     a device holding an old copy must never reject a password that was changed since */
  function freshUsers() {
    var cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url || !cfg.key) return Promise.resolve(null);
    var url = String(cfg.url).replace(/\/+$/, "") + "/rest/v1/kv?select=v&k=eq." + encodeURIComponent("state/meta");
    return fetch(url, { headers: { apikey: cfg.key, "x-app-key": window.APP_KEY || "" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) { var v = rows && rows[0] && rows[0].v; return (v && v.users) || null; })
      .catch(function () { return null; });
  }
  ACT["form:login"] = function (form) {
    var u = form.username.value.trim(), p = form.password.value;
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; }
    freshUsers().then(function (list) {
      if (list && list.length) { S.db.users = list; }
      if (btn) { btn.disabled = false; }
      loginCheck(form, u, p);
    });
  };
  function loginCheck(form, u, p) {
    var user = S.db.users.filter(function (x) { return x.username.toLowerCase() === u.toLowerCase(); })[0];
    var fail = function () {
      document.getElementById("login-err").innerHTML = '<div class="err-msg">اسم المستخدم أو كلمة المرور غلط</div>';
    };
    var done = function () {
      S.user = user;
      A.setSession(user.id);
      if (A.startSync) A.startSync();
      /* توكن السيرفر: من غيره أي إضافة أو تعديل لمورد/عميل بيرجع «الجلسة محتاجة تسجيل دخول».
         بنجيبه بهدوء وقت الدخول، ولو مش متاح (باسورد السيرفر مختلف) البرنامج بيكمل عادي. */
      try {
        var cs1 = window.CloudSync;
        if (cs1 && cs1.login && cs1.ensureToken) {
          cs1.ensureToken().then(function (t) {
            if (t) return;
            cs1.login(String(user.username).toLowerCase() + "@makhzan.app", p).catch(function () {});
          }).catch(function () {});
        }
      } catch (e1) {}
      A.go("#/");
      /* a device with no server copy yet: the first sync ran before the sign-in token existed,
         so nothing was pulled. One reload starts the sync again, this time signed in. */
      if (!(S.db && S.db.cloudStamp)) {
        setTimeout(function () { location.reload(); }, 250);
      }
    };
    if (!user) {
      /* first sign-in on a device with no local user list: ask the server directly */
      var cs0 = window.CloudSync;
      if (!cs0 || !cs0.login) { fail(); return; }
      cs0.login(u.toLowerCase() + "@makhzan.app", p).then(function (res) {
        if (!res || !res.ok) { fail(); return; }
        var pr = res.profile || {};
        user = {
          id: pr.id || u.toLowerCase(),
          username: (pr.username || u).toLowerCase(),
          name: pr.name || u,
          role: pr.role || "store",
          editWhs: pr.edit_whs || [],
          viewWhs: pr.view_whs || [],
          homeWh: pr.home_wh || null
        };
        if (!S.db.users) S.db.users = [];
        var dup = S.db.users.filter(function (x) { return x.username === user.username; })[0];
        if (dup) { user = dup; } else {
          S.db.users.push(user);
          try { A.save(); } catch (e) {}
          /* the server copy of the user list arrives with the first sync: re-link the session to the real id */
          var want = user.username, tries = 0;
          var relink = function () {
            tries++;
            var real = (S.db.users || []).filter(function (x) { return x.username === want; })[0];
            if (real && real.id !== (S.user && S.user.id)) {
              S.user = real; A.setSession(real.id); try { A.render(); } catch (e) {}
              return;
            }
            if (tries < 8) setTimeout(relink, 900);
          };
          setTimeout(relink, 900);
        }
        done();
      }).catch(fail);
      return;
    }
    /* the local hash stays as the fallback: a server hiccup never locks anyone out */
    var localCheck = function () {
      var check;
      if (user.pwSalt && user.pwHash) {
        check = A.pwHash(p, user.pwSalt).then(function (h) { return same(h, user.pwHash); });
      } else if (user.pwHash) {
        check = sha256hex("makhzan:" + p).then(function (h) { return same(h, user.pwHash); });
      } else {
        check = Promise.resolve(same(p, user.password));
      }
      check.then(function (ok) {
        if (!ok) { fail(); return; }
        if (user.password || (user.pwHash && !user.pwSalt)) {
          A.setPassword(user, p).then(function () { A.save(); done(); });
        } else { done(); }
      });
    };
    /* sign-in is checked on the server first, so permissions live in one place */
    var cs = window.CloudSync;
    if (!cs || !cs.login) { localCheck(); return; }
    cs.login(String(user.username || u).toLowerCase() + "@makhzan.app", p).then(function (res) {
      if (res && res.ok) {
        var pr = res.profile;
        if (pr) {
          if (pr.role) user.role = pr.role;
          if (pr.edit_whs) user.editWhs = pr.edit_whs;
          if (pr.view_whs) user.viewWhs = pr.view_whs;
          if (pr.home_wh) user.homeWh = pr.home_wh;
          if (pr.name) user.name = pr.name;
        }
        done();
        return;
      }
      /* the sign-in account may not exist on the auth server while the app's own user list does:
         a rejected auth attempt falls back to the user list that was just read from the server */
      if (res && res.badCredentials) { localCheck(); return; }
      localCheck();
    }).catch(function () { localCheck(); });
  };

  /* ---------- نسيت كلمة المرور ---------- */
  V.forgot = function () {
    return {
      html: '<div class="login-wrap"><div class="login-card">' +
        '<div class="login-head"><img class="login-logo" src="logo-lockup.png" alt="' + esc(S.db.org.name) + '">' +
        "<h1>" + esc(S.db.org.name) + "</h1><p>" + esc(S.db.org.sub) + "</p></div>" +
        '<div class="login-box">' +
          '<div id="forgot-msg"></div>' +
          '<form data-form="forgot">' +
            '<div class="field"><label for="fu">اسم المستخدم</label><input class="input" id="fu" name="username" autocomplete="username" autofocus></div>' +
            '<button class="btn primary block" style="margin-top:16px;height:44px" type="submit">إرسال طلب للمالك</button>' +
          "</form>" +
        "</div>" +
        '<div class="login-foot"><a class="btn ghost sm" style="margin-top:10px" href="#/login" data-nav>رجوع للدخول</a></div>' +
      "</div></div>"
    };
  };
  ACT["form:forgot"] = function (form) {
    var box = document.getElementById("forgot-msg");
    var name = form.username.value.trim();
    var fail = function (msg) { if (box) box.innerHTML = '<div class="err-msg">' + msg + "</div>"; };
    if (!name) { fail("اكتب اسم المستخدم"); return; }
    var user = S.db.users.filter(function (x) { return x.username.toLowerCase() === name.toLowerCase(); })[0];
    if (!user) { fail("اسم المستخدم غير صحيح"); return; }
    if (!A.pwReqFor(user.username)) {
      A.pwreqs().push({ id: A.uid("pr"), username: user.username, at: Date.now() });
      A.save();
    }
    A.toast("تم إرسال الطلب للمالك", "ok");
    A.go("#/login");
  };

  /* ---------- dashboard ---------- */

  /* ---------- رسوم بيانية (SVG بدون مكتبات) ---------- */
  function donutSVG(segs, opts) {
    opts = opts || {};
    var size = opts.size || 148, stroke = opts.stroke || 17;
    var r = (size - stroke) / 2, c = size / 2, circ = 2 * Math.PI * r;
    var total = segs.reduce(function (a, x) { return a + (x.v || 0); }, 0);
    var out = '<svg class="donut" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img">';
    out += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="#EEF2F8" stroke-width="' + stroke + '"></circle>';
    if (total > 0) {
      var off = 0;
      segs.forEach(function (x) {
        var frac = (x.v || 0) / total;
        if (frac <= 0) return;
        var len = frac * circ;
        out += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + x.color + '" stroke-width="' + stroke + '"' +
          ' stroke-dasharray="' + len.toFixed(2) + " " + (circ - len).toFixed(2) + '"' +
          ' stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + c + " " + c + ')" stroke-linecap="butt"></circle>';
        off += len;
      });
    }
    out += '<text x="' + c + '" y="' + (c + 1) + '" text-anchor="middle" class="dn-v">' + esc(opts.center || "") + "</text>";
    out += '<text x="' + c + '" y="' + (c + 17) + '" text-anchor="middle" class="dn-l">' + esc(opts.label || "") + "</text>";
    out += "</svg>";
    return out;
  }
  function legendHTML(segs, unit) {
    var total = segs.reduce(function (a, x) { return a + (x.v || 0); }, 0);
    return '<div class="ch-legend">' + segs.map(function (x) {
      var pct = total > 0 ? Math.round((x.v / total) * 100) : 0;
      return '<div class="ch-leg"><span class="ch-dot" style="background:' + x.color + '"></span><span>' + esc(x.label) + "</span>" +
        '<b class="num">' + fmt(x.v) + '</b><i class="num">' + pct + "%</i></div>";
    }).join("") + "</div>";
  }
  function barRows(rows) {
    var max = rows.reduce(function (m, r) { return Math.max(m, r.v); }, 0) || 1;
    return '<div class="ch-bars">' + rows.map(function (r) {
      var w = Math.max(1.5, (r.v / max) * 100);
      return '<div class="ch-bar-row"><span class="ch-bar-lbl" title="' + esc(r.label) + '">' + esc(r.label) + "</span>" +
        '<span class="ch-bar-track"><span class="ch-bar-fill" style="width:' + w.toFixed(1) + "%;background:" + r.color + '"></span></span>' +
        '<b class="ch-bar-val num">' + fmt(r.v) + "</b></div>";
    }).join("") + "</div>";
  }

  V.home = function () {
    var u = S.user;
    var whs = A.visibleWarehouses();
    var inScope = function (d) { return whs.some(function (w) { return w.id === d.wh; }); };
    var all = whs.length ? S.db.items.filter(function (i) { return whs.some(function (w) { return w.id === i.wh; }); }) : S.db.items;
    var totalPieces = all.reduce(function (s, i) { return s + A.itemStock(i); }, 0);
    var low = all.filter(function (i) { return (i.min || 0) > 0 && A.availByCode(i.code || i.barcode || i.name) < i.min; });
    var nearExp = all.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; });
    var monthDamages = S.db.docs.filter(function (d) {
      return d.type === "damage" && A.daysLeft(d.date) > -30 && inScope(d);
    }).reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
    /* آخر الحركات = آخر اللي اتسجل فعلاً، مش آخر تاريخ مستند: فاتورة وارد بتاريخ قديم
       لسه متسجلة النهاردة لازم تظهر فوق، وإلا تختفي ورا حركات أحدث منها بتاريخها */
    var stampOf = function (d) { return String(d.at || (d.date ? d.date + "T00:00:00" : "")); };
    var recent = S.db.docs.filter(inScope).sort(function (a, b) {
      var x = stampOf(a), y = stampOf(b);
      return x < y ? 1 : x > y ? -1 : 0;
    }).slice(0, 7);
    var stockItems = all.filter(function (i) { return i.wh !== "wprod"; });
    var prodItems = all.filter(function (i) { return i.wh === "wprod"; });
    var mainItems = stockItems.length ? stockItems : all;
    var rawCount = mainItems.filter(function (i) { return i.kind === "raw"; }).length;
    var itemSub = fmt(mainItems.length - rawCount) + " منتج نهائي · " + fmt(rawCount) + " مواد خام" +
      (stockItems.length && prodItems.length ? " · " + fmt(prodItems.length) + " في الإنتاج" : "");

    var d = new Date();
    var dateLine = A.fmtDate(A.todayISO()) + " · " + ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"][d.getDay()];

    var hiName = u.name.split(" ")[0] === "محمد" ? "أ/ محمد كمال" : (u.role === "accountant" ? "حسابات" : u.name);
    var html = '<div class="home-sticky">';
    html += '<div class="page-head"><div class="ttl"><h1><span class="hi-tab">أهلاً <span class="hi-name">' + esc(hiName) + "</span></span></h1>" +
      "</div>" +
      '<div style="display:flex;gap:8px">' +
        (A.canEdit("purchases") ? '<a class="btn ok" href="#/new-doc/purchase">' + icon("in") + "وارد جديد</a>" : "") +
        (A.canEdit("sales") ? '<a class="btn warn" href="#/new-doc/sale">' + icon("out") + "صادر جديد</a>" : "") +
      "</div></div>";

    html += '<div class="home-date">' + dateLine + '</div>';
    html += '<div class="kpis">' +
      kpi("إجمالي الأصناف", fmt(mainItems.length), itemSub, "blue") +
      kpi("إجمالي القطع", fmt(totalPieces), pieceSub(whs), "green") +
      kpi("أصناف محتاجة متابعة", fmt(low.length), "قرب النفاد أو نفدت", "orange", "#/reports?tab=stock") +
      kpi("هوالك آخر 30 يوم", fmt(monthDamages), "قطعة", "red", "#/damages") +
      "</div>";
    /* الترحيب والتاريخ والكروت بيفضلوا ثابتين فوق وانت بتنزل في الصفحة */
    html += "</div>";

    if (S.user && S.user.role === "accountant" && window.__whCards) {
      html += '<div class="section-title" style="margin:18px 0 10px"><h2>المخازن</h2></div>' + window.__whCards();
    }

    /* quick reports */
    var inDocs = S.db.docs.filter(function (d) { return d.type === "purchase" && inScope(d); });
    var outDocs = S.db.docs.filter(function (d) { return d.type === "sale" && inScope(d); });
    var retDocs = S.db.docs.filter(function (d) { return (d.type === "ret_customer" || d.type === "ret_supplier") && inScope(d); });
    var dmgDocs = S.db.docs.filter(function (d) { return d.type === "damage" && inScope(d); });
    function sumQty(list) { return list.reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0); }
    /* أقرب انتهاء: كل اللي داخل حدود التنبيه (120/90/60/30 يوم)، ولو مفيش بنقول أقرب تاريخ عندنا */
    var soon = all.filter(function (i) {
      return A.expAlert(i).alert && A.itemStock(i) > 0;
    }).sort(function (a, b) { return A.expState(a).days - A.expState(b).days; }).slice(0, 10);
    var nearestExp = all.filter(function (i) { return i.exp; }).sort(function (a, b) { return A.expState(a).days - A.expState(b).days; })[0] || null;
    function expNote() {
      if (!nearestExp) return "مفيش أي صنف مسجل له تاريخ انتهاء.";
      var ex = A.expState(nearestExp);
      return "أقرب انتهاء عندنا: " + esc(nearestExp.name) + " — " + A.expDate(nearestExp) + " (باقي " + fmt(ex.days) + " يوم)، ورصيده " + fmt(A.itemStock(nearestExp)) + " قطعة.";
    }

    html += '<div class="section-title"><h2>تقارير سريعة</h2></div>';
    html += '<div class="card"><div class="card-body"><div class="rep-grid">' +
      '<a class="rep r-green" href="#/purchases/in" data-nav><span class="rep-lbl">' + icon("in") + 'مستندات الوارد</span><b class="num">' + fmt(inDocs.length) + '</b><i class="num">' + fmt(sumQty(inDocs)) + ' قطعة دخلت</i></a>' +
      '<a class="rep r-blue" href="#/sales/out" data-nav><span class="rep-lbl">' + icon("out") + 'مستندات الصادر</span><b class="num">' + fmt(outDocs.length) + '</b><i class="num">' + fmt(sumQty(outDocs)) + ' قطعة خرجت</i></a>' +
      '<a class="rep r-violet" href="#/purchases/returns" data-nav><span class="rep-lbl">' + icon("ret") + 'المرتجعات</span><b class="num">' + fmt(retDocs.length) + '</b><i class="num">' + fmt(sumQty(retDocs)) + ' قطعة</i></a>' +
      '<a class="rep r-red" href="#/damages" data-nav><span class="rep-lbl">' + icon("damage") + 'الهوالك</span><b class="num">' + fmt(dmgDocs.length) + '</b><i class="num">' + fmt(sumQty(dmgDocs)) + ' قطعة</i></a>' +
      "</div>" +
      "</div></div>";


    /* ---------- رسوم بيانية: جدول + رسم بياني + دوائر ---------- */
    var whRows = whs.map(function (w) {
      return { label: w.name, v: A.whStock(w.id), color: w.color || "#0A6BFF", items: A.whItems(w.id).length };
    });
    var whTotal = whRows.reduce(function (a, r) { return a + r.v; }, 0);
    var finP = 0, rawP = 0;
    mainItems.forEach(function (i) { var q = A.itemStock(i); if (i.kind === "raw") rawP += q; else finP += q; });
    var cAvail = 0, cLow = 0, cZero = 0;
    mainItems.forEach(function (i) { var cl = A.stockState(i).cls; if (cl === "red") cZero++; else if (cl === "orange") cLow++; else cAvail++; });
    var kindSegs = [
      { label: "منتج نهائي", v: finP, color: "#0A6BFF" },
      { label: "مواد خام", v: rawP, color: "#6E56CF" }
    ];
    var stateSegs = [
      { label: "متاح", v: cAvail, color: "#0F9D58" },
      { label: "قرب النفاد", v: cLow, color: "#E2673A" },
      { label: "نفد", v: cZero, color: "#E5484D" }
    ];
    html += '<div class="section-title"><h2>نظرة على المخزون</h2><span class="spacer"></span><span class="small muted">بالقطع</span></div>';
    html += '<div class="ch-grid">';
    html += '<div class="card ch-card"><div class="card-head"><h2>القطع في كل مخزن</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(whTotal) + ' قطعة</span></div><div class="card-body">' +
      barRows(whRows) +
      '<table class="ch-table"><thead><tr><th>المخزن</th><th class="num">أصناف</th><th class="num">قطع</th><th class="num">النسبة</th></tr></thead><tbody>' +
      whRows.map(function (r) {
        var pct = whTotal > 0 ? Math.round((r.v / whTotal) * 100) : 0;
        return "<tr><td>" + esc(r.label) + '</td><td class="num">' + fmt(r.items) + '</td><td class="num">' + fmt(r.v) + '</td><td class="num">' + pct + "%</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    html += '<div class="card ch-card"><div class="card-head"><h2>منتج نهائي ومواد خام</h2></div><div class="card-body">' +
      '<div class="ch-donut-wrap">' + donutSVG(kindSegs, { center: fmt(finP + rawP), label: "قطعة" }) + legendHTML(kindSegs) + "</div></div></div>";
    html += '<div class="card ch-card"><div class="card-head"><h2>حالة الأصناف</h2></div><div class="card-body">' +
      '<div class="ch-donut-wrap">' + donutSVG(stateSegs, { center: fmt(mainItems.length), label: "صنف" }) + legendHTML(stateSegs) + "</div></div></div>";
    html += "</div>";


    /* ---------- مين بيسحب إيه: أكتر الفروع، وكل فرع بيسحب إيه، وأكتر المنتجات خروجًا ---------- */
    var csAll = (window.__custStats ? window.__custStats({}) : []).filter(function (c) { return c.docs > 0; });
    var csTop = csAll.filter(function (c) { return c.qty > 0; }).slice(0, 6);
    var outTop = (window.__topOutItems ? window.__topOutItems(6) : []).filter(function (x) { return x.qty > 0; });
    if (csTop.length || outTop.length) {
      var csTot = csTop.reduce(function (s, c) { return s + c.qty; }, 0);
      var PAL = ["#0A6BFF", "#0F9D58", "#6E56CF", "#E2673A", "#0891B2", "#B45309"];
      html += '<div class="section-title"><h2>مين بيسحب إيه</h2><span class="spacer"></span><a class="small muted" href="#/reports?tab=cust" data-nav>التقرير الكامل</a></div>';
      html += '<div class="ch-grid">';
      html += '<div class="card ch-card"><div class="card-head"><h2>أكتر الفروع سحبًا</h2><span class="spacer"></span><span class="chip line num">' + fmt(csTot) + ' قطعة</span></div><div class="card-body">' +
        barRows(csTop.map(function (c, i) { return { label: c.name, v: c.qty, color: PAL[i % PAL.length] }; })) +
        '<table class="ch-table"><thead><tr><th>العميل</th><th class="num">أذون</th><th class="num">قطع</th><th class="num">آخر حركة</th></tr></thead><tbody>' +
        csTop.map(function (c) {
          return "<tr><td>" + esc(c.name) + '</td><td class="num">' + fmt(c.docs) + '</td><td class="num">' + fmt(c.qty) + '</td><td class="num">' + (c.last ? A.fmtDateShort(c.last) : "—") + "</td></tr>";
        }).join("") + "</tbody></table></div></div>";
      html += '<div class="card ch-card"><div class="card-head"><h2>أكتر المنتجات تصديرًا</h2></div><div class="card-body">' +
        (outTop.length ? barRows(outTop.map(function (g, i) { return { label: g.name, v: g.qty, color: PAL[i % PAL.length] }; })) : '<div class="empty small muted">مفيش صادر لسه</div>') +
        "</div></div>";
      html += '<div class="card ch-card"><div class="card-head"><h2>مسحوبات الفروع</h2></div><div class="card-body"><div class="ch-wh-items">' +
        csTop.slice(0, 3).map(function (c) {
          return '<div class="ch-fh"><div class="ch-fh-top"><b>' + esc(c.name) + '</b><span class="num">' + fmt(c.qty) + " قطعة</span></div>" +
            (c.itemsList || []).filter(function (x) { return x.qty > 0; }).slice(0, 3).map(function (g) {
              var it0 = A.itemById(g.item) || {};
              return '<div class="ch-fh-row"><span>' + esc(it0.name || "—") + '</span><b class="num">' + fmt(g.qty) + "</b></div>";
            }).join("") + "</div>";
        }).join("") + "</div></div></div>";
      html += "</div>";
    }

    html += '<div class="section-title"><h2>المخازن</h2><span class="spacer"></span><span class="small muted">' + whs.length + " مخازن</span></div>";
    html += '<div class="wh-grid">' + whs.map(function (w) {
      var items = A.whItems(w.id);
      var fin = items.filter(function (i) { return i.kind !== "raw"; });
      var raw = items.filter(function (i) { return i.kind === "raw"; });
      var exp = items.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; }).length;
      return '<a class="wh-card" href="#/wh/' + w.id + '" data-nav><span class="bar" style="background:' + w.color + '"></span>' +
        '<div class="top">' + whMark(w) + '<div><div class="nm">' + esc(w.name) + '</div><div class="cd num">' + esc(w.code) + "</div></div>" +
        (exp ? '<span class="chip orange" style="margin-inline-start:auto">' + exp + " تنبيه</span>" : "") + "</div>" +
        '<div class="stats"><div><b class="num">' + fmt(fin.length) + "</b><span>منتج نهائي</span></div>" +
        '<div><b class="num">' + fmt(raw.length) + "</b><span>مواد خام</span></div>" +
        '<div><b class="num">' + fmt(A.whStock(w.id)) + "</b><span>إجمالي القطع</span></div></div></a>";
    }).join("") + "</div>";

    html += '<div class="two-col" style="margin-top:18px">';
    html += '<div class="card"><div class="card-head"><h2>آخر الحركات</h2><span class="spacer"></span>' +
      '<a class="btn ghost sm" href="#/movements">الكل</a></div><div class="rows doc-grid">' +
      recent.map(function (doc) { return docRow(doc); }).join("") + "</div></div>";

    /* الأصناف اللي قربت تنتهي هي محتوى مربع التنبيهات نفسه: نفس الألوان والأرقام والوحدات */
    html += '<div class="card"><div class="card-head"><h2>تنبيهات المخزون</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(soon.length) + "</span></div><div class='rows'>" +
      (soon.length ? '<div class="alert-list">' + soon.map(function (i) {
        var ex = A.expState(i), q = A.itemStock(i), uq = A.uomQty(i, q);
        return '<a class="alert-row" href="#/item/' + i.id + '" data-nav>' +
          '<span class="ar-name">' + esc(i.name) + '<span class="ar-code num">' + esc(i.code || "") + "</span></span>" +
          '<span class="ar-qty num">' + fmt(uq.n) + "<i>" + esc(uq.label) + "</i></span>" +
          '<span class="ar-date num">' + A.expDate(i) + "</span>" +
          '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span></a>";
      }).join("") + "</div>"
        : '<div class="empty"><div class="small muted">مفيش أصناف جوه حدود التنبيه دلوقتي. ' + expNote() + "</div></div>") + "</div></div>";
    html += "</div>";

    return { html: A.shell("لوحة التحكم", "", html) };
  };

  /* ---------- warehouse (its own purchases, sales, movements, damages) ---------- */
  V.wh = function (r) {
    var visW = A.visibleWarehouses();
    var asked = r.id ? A.whById(r.id) : null;
    /* a keeper may only open the warehouses assigned to him, even by typing the link */
    if (r.id && (!asked || !visW.some(function (x) { return x.id === asked.id; }))) {
      return { html: A.shell("غير متاح", "", deniedCard("المخزن ده مش من صلاحياتك")) };
    }
    var w = asked || A.defaultWh() || visW[0];
    if (!w) return { html: A.shell("غير متاح", "", deniedCard("مفيش مخازن")) };
    var canEdit = A.canEditWh(w.id);
    var isProdWh = w.id === "wprod";
    var tab = r.q.tab || "items";
    /* اسم الشاشة اللي بيتكتب في الشريط العلوي — نفس أسماء القائمة الجانبية بالظبط */
    var TAB_LABEL = isProdWh
      ? { items: "الأصناف", in: "وارد", out: "صادر", ret: "مرتجعات", moves: "سجل الحركات", count: "الجرد", damages: "الهوالك" }
      : { items: "الأصناف", in: "وارد", out: "صادر", ret: "مرتجعات", moves: "سجل الحركات", count: "الجرد", damages: "الهوالك" };
    var tabLabel = TAB_LABEL[tab] || "الأصناف";
    var kind = r.q.kind === "raw" ? "raw" : "final";
    var items = A.whItems(w.id);
    var fin = items.filter(function (i) { return i.kind !== "raw"; });
    var raw = items.filter(function (i) { return i.kind === "raw"; });
    var finVis = fin.filter(A.stockPass), rawVis = raw.filter(A.stockPass);
    var shown = (kind === "raw" ? rawVis : finVis).filter(A.itemPass);
    var q = A.uiQ();
    if (q.trim()) shown = A.findItems(shown, q).items;
    /* اللي على الشاشة بالظبط — زر «بيان منتجات» بيصدّر نفس القايمة دي */
    window.__whShown = shown;

    var prodQty = A.whStock("wprod");
    var whQty = S.db.warehouses.filter(function (x) { return x.id !== "wprod"; }).reduce(function (t2, x) { return t2 + A.whStock(x.id); }, 0);
    var segHtml = (tab === "items")
      ? '<div class="wh-seg-row"><div class="seg">' +
          '<a href="#/wh/' + w.id + '?tab=items&kind=final" data-nav class="' + (kind === "final" ? "active" : "") + '">منتج نهائي <span class="num">' + fmt(fin.length) + "</span></a>" +
          '<a href="#/wh/' + w.id + '?tab=items&kind=raw" data-nav class="' + (kind === "raw" ? "active" : "") + '">مواد خام <span class="num">' + fmt(raw.length) + "</span></a>" +
        "</div></div>"
      : "";
    var html = '<div class="wh-sticky"><div class="wh-banner compact">' +
      '<div class="wh-banner-row">' + whMark(w, 34) +
        '<div class="wh-banner-txt"><h1>' + esc(w.name) + '</h1>' +
        '<p class="num">' + esc(w.code) + " · " + fmt(items.length) + " صنف</p></div>" +
        '<span class="spacer"></span>' +
        (S.user && S.user.role === "keeper" ? "" :
          '<span class="chip line num">' + (w.id === "wprod" ? "المخازن " + fmt(whQty) : "الإنتاج " + fmt(prodQty)) + "</span>") +
      "</div></div>";
    var xlMini = (tab === "items")
      ? '<div class="xl-mini">' +
          '<button class="btn sm ghost" data-act="items-view" title="تبديل العرض">' + icon("layers") + (A.itemsView() === "cards" ? "عرض صفوف" : "عرض كروت") + "</button>" +
          '<button class="btn sm primary" data-act="xl-items-pdf" data-wh="' + w.id + '">' + icon("receipt") + "طباعة</button>" +
          '<button class="btn sm" data-act="xl-items-pdf-file" data-wh="' + w.id + '">' + icon("download") + "PDF</button>" +
          '<button class="btn sm ghost" data-act="xl-items-export" data-wh="' + w.id + '">' + icon("download") + "إكسل</button>" +
          '<button class="btn sm ghost" data-act="products-xlsx" data-wh="' + w.id + '">' + icon("receipt") + "بيان منتجات</button>" +
        "</div>"
      : "";
    /* اختصارات المخازن اتشالت من الشاشات: المخازن في القايمة الجانبية بس */
    if (xlMini) html += '<div class="wh-tabs-row">' + xlMini + "</div>";
    /* الفلاتر فوق شرائط الفئة عشان تبان كلها في صف واحد واضح */
    html += (tab === "items" ? A.filterBarCompact(w.id, kind) : "") + segHtml + "</div>";

    var canStock = A.can("stock"), canBuy = A.can("purchases"), canSell = A.can("sales");
    var allTabs = isProdWh
      ? [["items", "الأصناف", "layers", canStock], ["in", "وارد", "in", canStock], ["out", "صادر", "out", canStock], ["moves", "سجل الحركات", "list", canStock], ["count", "الجرد", "check", canStock], ["damages", "الهوالك", "damage", canStock]]
      : [["items", "الأصناف", "layers", canStock], ["in", "وارد", "in", canBuy], ["out", "صادر", "out", canSell], ["ret", "مرتجعات", "ret", canBuy || canSell], ["moves", "سجل الحركات", "list", canStock || canBuy || canSell], ["damages", "هوالك", "damage", canStock], ["count", "الجرد", "check", canStock]];
    var tabs = allTabs.filter(function (t) { return t[3]; });
    function tabHref(t) { return "#/wh/" + w.id + "?tab=" + t[0] + (t[0] === "items" ? "&kind=" + kind : ""); }
    html += '<div class="wh-layout"><div class="wh-main">';
    if (tab === "items") {
      var nearExp = items.filter(function (i) { return A.expAlert(i).alert && A.itemStock(i) > 0; }).length;
      var low = items.filter(function (i) { return A.stockState(i).cls !== "green"; }).length;
      /* إجمالي القطع: إجمالي الفئة المختارة، أو إجمالي المخزن لما تكون واقف على «كل الفئات» */
      var catNow = (S.ui.flt && S.ui.flt.cat) || "";
      var kpiQty = catNow ? shown.reduce(function (s2, i) { return s2 + A.itemStock(i); }, 0) : A.whStock(w.id);
      var kpiSub = catNow ? "في فئة " + esc(catNow) : "في المخزن";
      html += '<div class="kpis compact4">' +
        kpi("إجمالي القطع", fmt(kpiQty), kpiSub, "green") +
        kpi("منتج نهائي", fmt(fin.length) + " صنف", fmt(fin.reduce(function (s, i) { return s + A.itemStock(i); }, 0)) + " قطعة", "blue") +
        kpi("مواد خام", fmt(raw.length) + " صنف", fmt(raw.reduce(function (s, i) { return s + A.itemStock(i); }, 0)) + " قطعة", "blue") +
        kpi("تنبيهات", fmt(nearExp + low), "انتهاء " + nearExp + " · نفاد " + low, nearExp + low ? "orange" : "") +
        "</div>";
      /* the filters, the search, the dates and the print/export buttons all live in the sticky row above */
      html += '<div class="card"><div class="card-head">' +
        '<span class="kind-dot ' + (kind === "raw" ? "violet" : "blue") + '"></span>' +
        "<h2>" + (kind === "raw" ? "مواد خام" : "منتج نهائي") + "</h2>" +
        '<span class="chip line num">' + shown.length + " صنف" + ((kind === "raw" ? raw.length - rawVis.length : fin.length - finVis.length) ? " · " + (kind === "raw" ? raw.length - rawVis.length : fin.length - finVis.length) + " مخفي" : "") + "</span><span class=\"spacer\"></span>" +
        (canEdit && A.canEdit("stock") ? '<a class="btn sm primary" href="#/item-new/' + w.id + '?kind=' + kind + '">' + icon("plus") + "صنف جديد</a>" : "") +
        "</div>" +
        itemsTable(shown) + "</div>";
    }

    if (tab === "count") {
      var counts = (S.db.counts || []).filter(function (c) { return c.wh === w.id; })
        .sort(function (a, b) { return a.id < b.id ? 1 : -1; });
      var last = counts[0];
      var lastStats = last ? A.countStats(last) : null;
      html += '<div class="kpis">' +
        kpi("عدد الجردات", fmt(counts.length), "جرد") +
        kpi("آخر جرد", last ? A.fmtDateShort(last.date) : "—", last ? (last.status === "settled" ? "اتسوى" : "مسودة") : "لسه مفيش") +
        kpi("أصناف المخزن", fmt(items.length), "صنف") +
        kpi("صافي آخر جرد", lastStats ? ((lastStats.net > 0 ? "+" : lastStats.net < 0 ? "−" : "") + fmt(Math.abs(lastStats.net))) : "—",
            lastStats ? ("زيادة " + fmt(lastStats.plus) + " · عجز " + fmt(lastStats.minus)) : "—", lastStats && lastStats.net < 0 ? "var(--red)" : "") +
        "</div>";
      html += '<div class="xl-bar">' +
        '<button class="btn" data-act="xl-template" data-wh="' + w.id + '">' + icon("download") + "تحميل نموذج إكسيل</button>" +
        '<button class="btn" data-act="xl-export" data-wh="' + w.id + '">' + icon("download") + "تصدير الأصناف</button>" +
        (canEdit ? '<label class="btn primary xl-wide" style="position:relative;overflow:hidden">' + icon("upload") + "استيراد إكسيل" +
          '<input type="file" accept=".xlsx,.xls,.csv" data-chg="xl-import" data-wh="' + w.id + '" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>' : "") + "</div>";
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>جردات المخزن</h2><span class="spacer"></span>' +
        (canEdit && A.canEdit("stock") ? '<button class="btn sm primary" data-act="count-new" data-wh="' + w.id + '">' + icon("plus") + "جرد جديد</button>" : "") +
        "</div>" + (counts.length ? '<div class="rows">' + counts.map(function (c) {
          var st = A.countStats(c);
          return '<a class="row" href="#/count/' + c.id + '" data-nav>' +
            '<span class="doc-ico ' + (c.status === "settled" ? "green" : "blue") + '">' + icon("check") + "</span>" +
            '<div class="grow"><div class="title">جرد رقم ' + c.no + ' <span class="chip ' + (c.status === "settled" ? "green" : "line") + '">' + (c.status === "settled" ? "اتسوى" : "مسودة") + "</span></div>" +
            '<div class="sub"><span class="num">' + A.fmtDate(c.date) + "</span><span>·</span><span>" + esc(c.by) + "</span><span>·</span><span>" + st.done + " من " + st.total + " صنف</span></div></div>" +
            '<div class="end"><b class="num">' + (st.net > 0 ? "+" : st.net < 0 ? "−" : "") + fmt(Math.abs(st.net)) + '</b><span>فرق</span></div></a>';
        }).join("") + "</div>" : '<div class="empty"><div class="ico">' + icon("check") + '</div>مفيش جرد لسه<br><span class="small">اضغط «جرد جديد» تبدأ أول جرد للمخزن</span></div>') + "</div>";
    }

    if (tab === "in" || tab === "out" || tab === "ret" || tab === "moves" || tab === "damages") {
      if (isProdWh && tab === "out") {
        var tlist = (A.transfers() || []).slice().sort(function (a, b) { return (b.no || 0) - (a.no || 0); });
        var tq = tlist.reduce(function (s, t) { return s + t.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
        var tpend = tlist.filter(function (t) { return t.status === "pending"; }).length;
        html += '<div class="kpis">' +
          kpi("عدد الأذون", fmt(tlist.length), "إذن صرف") +
          kpi("إجمالي القطع", fmt(tq), "قطعة") +
          kpi("منتظر الاستلام", fmt(tpend), "عند المخازن") +
          kpi("آخر صادر", tlist.length ? A.fmtDateShort(tlist[0].date) : "—", tlist.length ? ("ت-" + tlist[0].no) : "مفيش") +
          "</div>";
        html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>صادر للمخازن</h2><span class="spacer"></span>' +
          (canEdit && A.canEdit("stock") ? '<a class="btn sm primary" href="#/new-doc/sale?wh=wprod">' + icon("out") + "صادر جديد</a>" : "") +
          "</div>" + (tlist.length ? '<div class="rows doc-grid">' + tlist.map(function (t) {
            var dw = A.whById(t.to);
            var q = t.lines.reduce(function (x, l) { return x + l.qty; }, 0);
            var chip = (t.status === "received" || t.status === "approved") ? '<span class="chip green">تم الاستلام</span>' : t.status === "rejected" ? '<span class="chip red">مرفوض</span>' : '<span class="chip orange">منتظر</span>';
            return '<div class="row" data-act="doc-open-t" data-id="' + t.id + '"><span class="doc-ico green">' + icon("out") + "</span>" +
              '<div class="grow"><div class="title">تحويل إلى · ' + esc(dw ? dw.name : "") + "</div>" +
              '<div class="sub"><span class="num">ت-' + t.no + "</span><span>·</span><span>" + A.docWhen(t) + "</span><span>·</span><span>" + t.lines.length + " صنف</span></div></div>" +
              '<div class="end">' + chip + '<b class="num" style="margin-top:4px">' + fmt(q) + '</b><span>قطعة</span></div></div>';
          }).join("") + "</div>" : '<div class="empty"><div class="ico">' + icon("out") + '</div>مفيش صادر لسه</div>') + "</div>";
        html += "</div></div>";
        /* شاشة الأصناف بتمرر عادي (عندها هيدر جدول لازق)، والقوايم بتاعة المستندات بتفضل مثبتة فوق */
    return { html: A.shell(tabLabel, esc(w.name), html, { fixed: tab !== "items" }) };
      }
      /* كل الأنواع اللي بتأثر على المخزن: شراء وبيع ومرتجعات وهوالك وتسويات وتحويلات المخازن */
      var MOVES_TYPES = ["purchase", "sale", "ret_supplier", "ret_customer", "damage", "adjust", "transfer", "transfer_out", "transfer_in"];
      var types = tab === "in" ? ["purchase", "transfer_in", "transfer"] : tab === "out" ? ["sale", "transfer_out", "transfer"] : tab === "ret" ? ["ret_supplier", "ret_customer"] : tab === "damages" ? ["damage"] : MOVES_TYPES;
      var tf = r.q.t || "";
      if (tab === "moves" && tf) types = tf === "transfer" ? ["transfer_in", "transfer_out"] : [tf];
      /* كل حركات المخزن مهما كان نوعها: الكروت فوق بتتحسب من كل الحركات مش من النوع المفلتر */
      var allDocs = S.db.docs.filter(function (d) {
        var touch = d.wh === w.id || (d.lines || []).some(function (l) { return l.wh === w.id; });
        return touch && A.docPass(d);
      })
        .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });
      var docs = allDocs.filter(function (d) {
        if (isProdWh) {
          var dn = A.docNet(d);
          if (tab === "in") return dn > 0;
          if (tab === "damages") return d.type === "damage";
          return true;
        }
        return types.indexOf(d.type) > -1;
      })
      var qty = docs.reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + ((l.wh || d.wh) === w.id ? l.qty : 0); }, 0); }, 0);

      var titles = isProdWh
        ? { in: "وارد من التصنيع", out: "صادر للمخازن", moves: "سجل حركات الإنتاج", damages: "هوالك الإنتاج" }
        : { in: "وارد المخزن", out: "صادر المخزن", ret: "مرتجعات المخزن", moves: "سجل حركات المخزن", damages: "هوالك المخزن" };
      var adds = isProdWh
        ? { damages: ["#/new-doc/damage?wh=" + w.id, "damage", "تسجيل هوالك"] }
        : { in: ["#/new-doc/purchase?wh=" + w.id, "plus", "وارد جديد"], out: ["#/new-doc/sale?wh=" + w.id, "plus", "صادر جديد"], ret: ["#/new-doc/ret_customer?wh=" + w.id, "ret", "مرتجع جديد"], damages: ["#/new-doc/damage?wh=" + w.id, "damage", "تسجيل هوالك"] };
      var addOk = { in: A.canEdit("purchases"), out: A.canEdit("sales"), ret: A.canEdit("sales") || A.canEdit("purchases"), damages: A.canEdit("stock") };

      if (tab === "moves") {
        html += '<div class="tabs-row"><div class="seg">' +
          [["", "الكل"], ["sale", "صادر"], ["purchase", "وارد"], ["ret_supplier", "مرتجع موردين"], ["ret_customer", "مرتجع عملاء"], ["adjust", "تسوية جرد"], ["damage", "هوالك"], ["transfer", "تحويلات"]].map(function (c) {
            return '<a href="#/wh/' + w.id + '?tab=moves' + (c[0] ? "&t=" + c[0] : "") + '" data-nav class="' + (tf === c[0] ? "active" : "") + '">' + c[1] + "</a>";
          }).join("") + "</div></div>";
      }

      /* تبويبات المستندات: فلتر بالطرف والتاريخ بس، مفيش فئات ولا أصناف */
      html += (tab === "items") ? A.filterBar(w.id)
        : A.filterBar(w.id, false, false, tab === "in" || tab === "ret" ? "supplier" : tab === "out" ? "customer" : "both");
      html += '<div class="kpis">' +
        kpi("عدد الحركات", fmt(allDocs.length), "عملية") +
        kpi("إجمالي القطع", fmt(A.whStock(w.id)), "في المخزن", "green") +
        kpi("آخر حركة", allDocs.length ? A.fmtDateShort(allDocs[0].date) : "—", allDocs.length ? A.docLabel(allDocs[0]) : "مفيش") +
        kpi("المخزن", esc(w.name), esc(w.code)) +
        "</div>";

      /* زر «معلقة»: مستندات معلقة من نوع القسم ده في المخزن ده */
      var draftTypes = { in: ["purchase"], out: ["sale"], ret: ["ret_customer", "ret_supplier"], damages: ["damage"] }[tab];
      var dCount = (draftTypes && window.__draftCount) ? window.__draftCount(w.id, draftTypes) : 0;
      var draftBtn = draftTypes ? '<a class="btn sm" href="#/drafts?wh=' + w.id + '&type=' + draftTypes.join(",") + '" data-nav>' + icon("clock") + "معلقة <span class=\"num\">" + fmt(dCount) + "</span></a>" : "";
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>' + titles[tab] + '</h2>' +
        '<span class="chip line num">' + fmt(docs.length) + " حركة" +
          (A.filterActive && A.filterActive() && allDocs.length !== docs.length ? " · من " + fmt(allDocs.length) : "") + '</span><span class="spacer"></span>' +
        draftBtn +
        (isProdWh && tab === "in" && canEdit && A.canEdit("stock") ? '<button class="btn sm primary" data-act="prod-in">' + icon("in") + "إضافة وارد</button>" : "") +
        (tab === "out" && canEdit && A.canEdit("stock") && A.canEditWh(w.id) ? '<a class="btn sm primary" href="#/transfer-new?from=' + w.id + '" data-nav>' + icon("plus") + "تحويل لمخزن</a>" : "") +
        (canEdit && adds[tab] && (isProdWh || addOk[tab]) ? '<a class="btn sm primary" href="' + adds[tab][0] + '">' + icon(adds[tab][1]) + adds[tab][2] + "</a>" : "") +
        "</div>" + whDocs(docs, "مفيش حركات في المخزن ده", "wh|" + w.id + "|" + tab + "|" + tf) + "</div>";
    }

    html += "</div></div>";
    /* شاشة الأصناف بتمرر عادي (عندها هيدر جدول لازق)، والقوايم بتاعة المستندات بتفضل مثبتة فوق */
    return { html: A.shell(tabLabel, esc(w.name), html, { fixed: tab !== "items" }) };
  };

  function whDocs(docs, emptyMsg, key) {
    key = key || "whdocs";
    if (!docs.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + emptyMsg + "</div>";
    var shown = A.pager.count(key, docs.length);
    A.pageTotal[key] = docs.length;
    return '<div class="rows doc-grid">' + docs.slice(0, shown).map(function (d) {
      var m = A.docMeta(d.type);
      var net = A.docNet(d);
      var names = d.lines.map(function (l) { var it = A.itemById(l.item); return it ? esc(it.name) : ""; }).join(" · ");
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docHead(d)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
        '<div class="sub" style="margin-top:3px">' + names + "</div></div>" +
        '<div class="end"><b class="num">' + (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>" + A.pager.html(key, shown, docs.length);
  }

  ACT["form:wh-search"] = function (form) {
    var q = form.q.value.trim();
    if (A.setUiQ) A.setUiQ(q);
    var wh = form.getAttribute("data-wh"), kind = form.getAttribute("data-kind");
    A.go("#/wh/" + wh + "?tab=items&kind=" + kind + (q ? "&q=" + encodeURIComponent(q) : ""));
  };

  /* ---------- the items list: first screenful only, the rest comes with the scroll ---------- */
  var ITEMS_PAGE = 40;
  var curItems = null;
  var __itemsMemo = { sig: "", html: "", cursor: null, shown: 0, done: false };

  function itemGroups(items) {
    var order = (S.db.categories || []).map(function (c) { return A.catName(c); });
    var map = {}, groups = [];
    items.forEach(function (i) {
      var name = i.cat || "بدون تصنيف";
      var g = map[name];
      if (!g) { g = { name: name, items: [] }; map[name] = g; groups.push(g); }
      g.items.push(i);
    });
    groups.sort(function (a, b) { return order.indexOf(a.name) - order.indexOf(b.name); });
    /* جوه كل فئة: بالاسم */
    groups.forEach(function (g) { g.items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); }); });
    return groups;
  }

  /* بيقسم الأصناف دفعات، وعنوان الفئة بيتكتب مرة واحدة بس حتى لو الفئة اتقسمت على دفعتين */
  function itemBlocks(groups, cursor, budget) {
    var blocks = [], n = 0, g = cursor.g, i = cursor.i;
    while (g < groups.length && n < budget) {
      if (!groups[g].items.length) { g++; i = 0; continue; }
      var list = groups[g].items;
      if (i === 0) blocks.push({ cat: groups[g].name, count: list.length });
      while (i < list.length && n < budget) { blocks.push({ item: list[i] }); i++; n++; }
      if (i >= list.length) { g++; i = 0; }
    }
    return { blocks: blocks, cursor: { g: g, i: i }, done: g >= groups.length, shown: n };
  }

  function catRowHtml(b, cols) {
    return '<tr class="cat-row"><td colspan="' + cols + '"><span class="cname">' + esc(b.cat) + '</span><span class="ccount">' + b.count + " صنف</span></td></tr>";
  }
  function catHeadHtml(b) {
    return '<div class="cat-head"><span class="bar"></span>' + esc(b.cat) + '<span class="ccount">' + b.count + "</span></div>";
  }
  /* صنف له أكتر من تاريخ (باتش) = سطر لوحده لكل تاريخ بكميته، مرتب بالأقرب انتهاءً */
  function rowsOfItem(it) {
    var bs = [];
    try { bs = (A.batchInfo(it.id, it.wh) || []).filter(function (b) { return b.qty > 0; }); } catch (e) { bs = []; }
    if (bs.length < 2) return null;
    bs.sort(function (a, b) {
      if (!a.pexp && !b.pexp) return 0;
      if (!a.pexp) return 1;
      if (!b.pexp) return -1;
      return String(a.pexp).localeCompare(String(b.pexp));
    });
    return bs;
  }
  function itemRowHtml(i, on, cols, b) {
    var qty = b ? b.qty : A.itemStock(i);
    var st = b ? null : A.stockState(i);
    var ex = b ? A.expState({ exp: b.pexp }) : A.expState(i);
    return '<tr data-act="open-item" data-id="' + i.id + '" style="cursor:pointer">' +
      '<td><div class="name">' + esc(i.name) + "</div></td>" +
      (on("barcode") ? '<td class="num small muted">' + esc(i.barcode) + "</td>" : "") +
      (on("code") ? '<td class="num">' + esc(i.code) + (b ? (b.batch ? ' <span class="chip line num">' + esc(b.batch) + "</span>" : "") : batchChip(i)) + "</td>" : "") +
      (on("units") ? '<td style="white-space:nowrap">' + A.qtyEq(i, qty) + "</td>" : "") +
      (on("qty") ? '<td class="num q-num" style="font-weight:800">' + fmt(qty) + "</td>" : "") +
      (on("prod") ? '<td class="num small muted">' + (b ? (b.pdate ? A.fmtDateShort(b.pdate) : "—") : A.fmtDateShort(i.prod)) + "</td>" : "") +
      (on("exp") ? '<td class="num small muted">' + (b ? (b.pexp ? A.fmtDate(b.pexp) : "—") : A.expDate(i)) + "</td>" : "") +
      (on("status") ? '<td style="white-space:nowrap"><span class="chip ' + ex.cls + '">' + ex.label + "</span>" +
        (st && st.cls !== "green" ? ' <span class="chip ' + st.cls + '">' + st.label + "</span>" : "") + "</td>" : "") +
      '<td class="faint ih-cell"><button type="button" class="btn ghost sm icon" data-act="item-hist" data-id="' + i.id + '" title="سجل الحركة" aria-label="سجل الحركة">' + icon("list") + "</button></td></tr>";
  }
  function itemCardHtml(i, on, b) {
    var st = b ? null : A.stockState(i), ex = b ? A.expState({ exp: b.pexp }) : A.expState(i), qty = b ? b.qty : A.itemStock(i);
    /* الكود والباركود جوّه الكارت نفسه، مش بره */
    var cardMeta = '<div class="ir-meta num">' +
      (on("code") ? "<span>كود " + esc(i.code) + "</span>" : "") +
      (on("barcode") && i.barcode ? '<span class="bc">' + esc(i.barcode) + "</span>" : "") +
      "</div>";
    return '<div class="icell">' +
      '<a class="item-row" href="#/item/' + i.id + '" data-nav>' +
      '<div class="ir-top"><div class="ir-name">' + esc(i.name) + "</div>" +
        '<div class="ir-qty"><b class="num q-num">' + fmt(qty) + "</b><span>قطعة</span></div></div>" +
      cardMeta +
      '<div class="ir-fields">' +
        (on("prod") ? '<div class="ir-f"><span>الإنتاج</span><b class="num">' + (b ? (b.pdate ? A.fmtDateShort(b.pdate) : "—") : A.fmtDateShort(i.prod)) + "</b></div>" : "") +
        (on("exp") ? '<div class="ir-f"><span>الانتهاء</span><b class="num">' + (b ? (b.pexp ? A.fmtDate(b.pexp) : "—") : A.expDate(i)) + "</b></div>" : "") +
      "</div>" +
      '<div class="ir-foot">' +
        (on("units") ? A.qtyEqBig(i, qty) : "") +
        '<span class="ir-chips">' +
          (on("status") ? '<span class="chip ' + ex.cls + '">' + ex.label + "</span>" : "") +
          (on("status") && st.cls !== "green" ? '<span class="chip ' + st.cls + '">' + st.label + "</span>" : "") +
        "</span></div></a></div>";
  }
  function moreHtml(shown, total, act) {
    return '<div class="more-wrap"><button type="button" class="btn more-row" data-act="' + act + '">عرض المزيد · ظاهر <b class="num">' +
      fmt(shown) + '</b> من <b class="num">' + fmt(total) + "</b></button></div>";
  }
  function moreLabel(shown, total, act) {
    return "عرض المزيد · ظاهر <b class=\"num\">" + fmt(shown) + "</b> من <b class=\"num\">" + fmt(total) + "</b>";
  }
  /* ---------- قايمة على دفعات: ٤٠ صف في المرة، ولكل شاشة مفتاحها ---------- */
  var PAGE_STEP = 40;
  var pageShown = {};
  A.pager = {
    STEP: PAGE_STEP,
    count: function (key, total) {
      var n = pageShown[key];
      if (n == null) n = PAGE_STEP;
      return Math.min(n, total);
    },
    bump: function (key, total) {
      pageShown[key] = Math.min(A.pager.count(key, total) + PAGE_STEP, total);
      return pageShown[key];
    },
    reset: function (key) { delete pageShown[key]; },
    html: function (key, shown, total) {
      if (shown >= total) return "";
      return '<div class="more-wrap"><button type="button" class="btn more-row" data-act="page-more" data-key="' + esc(key) +
        '">عرض المزيد · ظاهر <b class="num">' + fmt(shown) + '</b> من <b class="num">' + fmt(total) + "</b></button></div>";
    }
  };
  A.pageTotal = A.pageTotal || {};
  ACT["page-more"] = function (el) {
    var key = el.getAttribute("data-key") || "";
    var total = A.pageTotal[key] || 0;
    if (!total || A.pager.count(key, total) >= total) return;
    A.pager.bump(key, total);
    A.renderKeep();
  };

  /* بصمة الشاشة: لو ما اتغيرش حاجة، الصفحة الأولى بترجع من الكاش فورًا */
  function itemsSig(items, cardMode, phone) {
    var h = 0;
    for (var k = 0; k < items.length; k++) {
      var i = items[k];
      h = (h * 31 + String(i.id).length + String(i.name || "").length + String(i.code || "").length + String(i.barcode || "").length + String(i.exp || "").length) | 0;
    }
    return [items.length, h, cardMode, phone, (A.stateRev ? A.stateRev() : 0),
      (window.__display ? JSON.stringify(window.__display().list) : "")].join("|");
  }

  function itemsTable(items) {
    var cardMode = (A.itemsView && A.itemsView() === "cards");
    var cfg = (window.__display ? window.__display().list : {});
    function on(k) { return cfg[k] !== false; }
    if (!items.length) {
      var filtered = A.filterActive && A.filterActive();
      if (filtered) {
        return '<div class="empty"><div class="ico">' + icon("search") + '</div>مفيش أصناف مطابقة للفلتر أو البحث<br>' +
          '<span class="small">جرّب «كل الفئات» و«الكل» في الرصيد</span></div>';
      }
      return '<div class="empty"><div class="ico">' + icon("box") + '</div>مفيش أصناف هنا لسه<br><span class="small">اضغط «صنف جديد» عشان تضيف أول صنف</span></div>';
    }
    var cols = 1 + (on("barcode") ? 1 : 0) + (on("code") ? 1 : 0) + (on("units") ? 1 : 0) + (on("qty") ? 1 : 0) +
      (on("prod") ? 1 : 0) + (on("exp") ? 1 : 0) + (on("status") ? 1 : 0) + 1;
    var phone = window.matchMedia("(max-width: 920px)").matches;
    var groups = itemGroups(items);
    var page = itemBlocks(groups, { g: 0, i: 0 }, ITEMS_PAGE);
    curItems = { groups: groups, on: on, cols: cols, cursor: page.cursor, shown: page.shown, total: items.length, cardMode: cardMode, phone: phone };

    var sig = itemsSig(items, cardMode, phone);
    if (__itemsMemo.sig === sig && __itemsMemo.html) {
      curItems.cursor = __itemsMemo.cursor;
      curItems.shown = __itemsMemo.shown;
      return __itemsMemo.html;
    }

    var out;
    if (cardMode || phone) {
      out = '<div class="mobile-cards mc-grid' + (cardMode ? " items-cards" : "") + '" data-more-host="cards">' +
        page.blocks.map(function (b) {
          if (b.cat) return catHeadHtml(b);
          var bs = rowsOfItem(b.item);
          if (!bs) return itemCardHtml(b.item, on);
          return bs.map(function (x) { return itemCardHtml(b.item, on, x); }).join("");
        }).join("") + "</div>" +
        (page.done ? "" : moreHtml(page.shown, items.length, "items-more"));
    } else {
      var head = '<div class="table-wrap desktop-only items-table-wrap"><table class="table items-table"><thead><tr>' +
        "<th>الصنف</th>" +
        (on("barcode") ? "<th>الباركود</th>" : "") +
        (on("code") ? "<th>الكود</th>" : "") +
        (on("units") ? "<th>كرتونة · علبة · قطعة</th>" : "") +
        (on("qty") ? "<th>الكمية بالقطعة</th>" : "") +
        (on("prod") ? "<th>الإنتاج</th>" : "") +
        (on("exp") ? "<th>الانتهاء</th>" : "") +
        (on("status") ? "<th>الحالة</th>" : "") +
        "<th></th></tr></thead><tbody>";
      out = head + page.blocks.map(function (b) {
        if (b.cat) return catRowHtml(b, cols);
        var bs = rowsOfItem(b.item);
        if (!bs) return itemRowHtml(b.item, on, cols);
        return bs.map(function (x) { return itemRowHtml(b.item, on, cols, x); }).join("");
      }).join("") +
        "</tbody></table></div>" + (page.done ? "" : moreHtml(page.shown, items.length, "items-more"));
    }
    __itemsMemo = { sig: sig, html: out, cursor: page.cursor, shown: page.shown, done: page.done };
    return out;
  }

  /* الدفعة الجديدة بتتضاف تحت القديمة، فمافيش إعادة رسم للصفحة كلها ولا القايمة بتقفز */
  ACT["items-more"] = function () {
    if (!curItems) return;
    var page = itemBlocks(curItems.groups, curItems.cursor, ITEMS_PAGE);
    if (!page.shown) return;
    var host = document.querySelector('[data-more-host="cards"]');
    var tbody = document.querySelector(".items-table tbody");
    if (tbody) {
      tbody.insertAdjacentHTML("beforeend", page.blocks.map(function (b) {
        if (b.cat) return catRowHtml(b, curItems.cols);
        var bs = rowsOfItem(b.item);
        if (!bs) return itemRowHtml(b.item, curItems.on, curItems.cols);
        return bs.map(function (x) { return itemRowHtml(b.item, curItems.on, curItems.cols, x); }).join("");
      }).join(""));
    }
    if (host) {
      host.insertAdjacentHTML("beforeend", page.blocks.map(function (b) {
        if (b.cat) return catHeadHtml(b);
        var bs = rowsOfItem(b.item);
        if (!bs) return itemCardHtml(b.item, curItems.on);
        return bs.map(function (x) { return itemCardHtml(b.item, curItems.on, x); }).join("");
      }).join(""));
    }
    curItems.cursor = page.cursor;
    curItems.shown += page.shown;
    __itemsMemo.sig = "";
    var btn = document.querySelector('[data-act="items-more"]');
    if (page.done) { if (btn && btn.parentNode) btn.parentNode.remove(); }
    else if (btn) btn.innerHTML = moreLabel(curItems.shown, curItems.total, "items-more");
  };

  /* لما يقرّب من آخر القايمة، الدفعة الجديدة بتيجي لوحدها */
  var __moreLock = false;
  window.addEventListener("scroll", function () {
    if (__moreLock) return;
    var b = document.querySelector('[data-act="items-more"],[data-act="count-more"]');
    if (!b) return;
    var r = b.getBoundingClientRect();
    if (r.top > window.innerHeight + 600) return;
    __moreLock = true;
    setTimeout(function () { __moreLock = false; }, 120);
    b.click();
  }, { passive: true });

  ACT["open-item"] = function (el) { A.go("#/item/" + el.getAttribute("data-id")); };
  ACT["item-hist"] = function (el, e) { if (e && e.preventDefault) e.preventDefault(); A.go("#/item/" + el.getAttribute("data-id") + "/history"); };

  /* بيان منتجات: شيت إكسل جاهز للإرسال بنفس شكل الورقة المعتمدة، من الأصناف المفلترة على الشاشة */
  ACT["products-xlsx"] = function (el) {
    var list = (window.__whShown || []).slice();
    if (!list.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return; }
    if (!window.ProductsXlsx) { A.toast("الشيت مش محمّل، اعمل تحديث للصفحة", "err"); return; }
    window.ProductsXlsx.export(list);
  };

  /* ---------- item page ---------- */

  /* ---------- حركات صنف واحد: مصدر واحد لكارت الصنف ولشاشة سجل الحركة ----------
     التحويلات بتتحسب على الجهتين (خارج من المخزن وداخل للمخزن التاني) بعد ما تتحول لـ«مستلم»،
     والتسوية بتاخد اتجاهها من السطر نفسه (dir) مش من نوع المستند. */
  function itemMoves(it) {
    var out = [];
    (S.db.docs || []).forEach(function (doc) {
      if (doc.cancelled) return;
      if (doc.type === "transfer") {
        if (doc.trStatus !== "received") return;
        (doc.lines || []).forEach(function (l) {
          if (l.item === it.id && doc.wh === it.wh) out.push({ doc: doc, qty: l.qty, signed: -l.qty, wh: doc.wh });
          else if (l.dst === it.id && doc.party === it.wh) out.push({ doc: doc, qty: l.qty, signed: l.qty, wh: doc.party });
        });
        return;
      }
      var sign = A.docMeta(doc.type).sign;
      (doc.lines || []).forEach(function (l) {
        if (l.item !== it.id) return;
        var wh = l.wh || doc.wh;
        if (wh !== it.wh) return;
        var sg = (doc.type === "adjust" && l.dir) ? l.dir : sign;
        out.push({ doc: doc, qty: l.qty, signed: sg * l.qty, wh: wh });
      });
    });
    out.sort(function (a, b) {
      if (a.doc.date !== b.doc.date) return a.doc.date < b.doc.date ? -1 : 1;
      return (Number(a.doc.no) || 0) - (Number(b.doc.no) || 0);
    });
    return out;
  }
  /* الكمية بالإشارة: الأرقام والعلامة بتتقري من الشمال لليمين جوه النص العربي */
  function signedQty(n) {
    return '<b class="num imv-q" style="color:' + (n > 0 ? "var(--green)" : "var(--red)") + '">' +
      '<bdi dir="ltr">' + (n > 0 ? "+" : "−") + fmt(Math.abs(n)) + "</bdi></b>";
  }
  function rawStock(it) {
    var m = A.stockMap();
    return Number(m[it.id + "|" + it.wh] || 0);
  }
  /* الرصيد بعد كل حركة من أول حركة لآخرها، وكمان الرصيد اللي قبل أول حركة */
  function itemMoveLedger(it) {
    var all = itemMoves(it);
    var total = all.reduce(function (s2, m) { return s2 + m.signed; }, 0);
    var bal = rawStock(it) - total, opening = bal;
    all.forEach(function (m) { m.balBefore = bal; bal += m.signed; m.balAfter = bal; });
    return { all: all, opening: opening, closing: bal };
  }

  V.item = function (r) {
    if (r.parts[2] === "edit") return V["item-edit"](r);
    if (r.parts[2] === "history") return itemHistory(r);
    var it = A.itemById(r.id);
    if (!it) return { html: A.shell("غير موجود", "", deniedCard("الصنف مش موجود")) };
    var w = A.whById(it.wh);
    var qty = A.itemStock(it);
    var p = A.parts(it, qty);
    var ex = A.expState(it), st = A.stockState(it);

    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/wh/' + w.id + "?tab=items&kind=" + (it.kind === "raw" ? "raw" : "final") + '" data-nav>' + icon("arrowRight") + esc(w.name) + "</a>" +
      "<h1>" + esc(it.name) + "</h1>" +
      '<p>' + kindChip(it.kind) + " · " + esc(it.cat) + "</p></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<a class="btn" href="#/print/item/' + it.id + '">' + icon("receipt") + "طباعة</a>" +
        '<a class="btn primary" href="#/item/' + it.id + '/history">' + icon("list") + "سجل الحركة</a>" +
        (A.canEditWh(it.wh) ? '<a class="btn" href="#/item/' + it.id + '/edit">' + icon("edit") + "تعديل</a>" : "") +
        (A.canEditWh(it.wh) ? '<a class="btn" href="#/new-doc/purchase?item=' + it.id + '">' + icon("in") + "وارد</a>" : "") +
        (A.canEditWh(it.wh) ? '<a class="btn" href="#/new-doc/sale?item=' + it.id + '">' + icon("out") + "صادر</a>" : "") +
        (A.canEditWh(it.wh) ? '<a class="btn danger" href="#/new-doc/damage?item=' + it.id + '">' + icon("damage") + "هوالك</a>" : "") +
      "</div></div>";

    /* the card, in the exact order of the sketch */
    html += '<div class="card pad spec-card">' +
      '<div class="spec-row spec-barcode"><span class="spec-label">الباركود</span>' +
        '<div class="spec-value">' + window.Barcode.block(it.barcode) + "</div></div>" +
      '<div class="spec-row"><span class="spec-label">كود الصنف</span><span class="spec-value big num">' + esc(it.code) + batchChip(it) + "</span></div>" +
      '<div class="spec-row"><span class="spec-label">اسم الصنف</span><span class="spec-value big">' + esc(it.name) + "</span></div>" +
      '<div class="spec-row"><span class="spec-label">الكمية بالقطعة</span><span class="spec-value qty-line"><b class="num huge">' + fmt(qty) + "</b>" + A.qtyEqBig(it, qty) + "</span></div>" +
      '<div class="spec-row"><span class="spec-label">تاريخ الإنتاج</span><span class="spec-value num">' + A.fmtDate(it.prod) + "</span></div>" +
      '<div class="spec-row"><span class="spec-label">تاريخ الانتهاء</span><span class="spec-value num">' + A.expDate(it, 1) + " " +
        '<span class="chip ' + ex.cls + '">' + ex.label + "</span>" + "</span></div>" +
      '<div class="unit-strip">' + A.qtyEqBig(it, qty) + "</div></div>";

    /* batches: the item stays one line everywhere; the detail lives here */
    var bts = A.batchInfo(it.id, it.wh);
    if (bts.length && bts.some(function (b) { return b.batch; })) {
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>الباتشات</h2><span class="spacer"></span>' +
        '<span class="small muted num">' + fmt(bts.length) + " باتش · " + fmt(qty) + " قطعة</span></div>" +
        '<div class="rows">' + bts.map(function (b) {
          var bx = b.pexp ? A.expState({ exp: b.pexp }) : null;
          return '<div class="row"><span class="chip line num">' + esc(b.batch || "—") + "</span>" +
            '<div class="grow"><div class="title small muted" style="font-weight:700">' +
              (b.pdate ? "إنتاج " + A.fmtDate(b.pdate) : "—") + " · " + (b.pexp ? "انتهاء " + A.fmtDate(b.pexp) : "—") +
            "</div>" + (bx && bx.cls !== "green" ? '<div class="sub"><span class="chip ' + bx.cls + '">' + bx.label + "</span></div>" : "") + "</div>" +
            '<div class="end"><b class="num q-num">' + fmt(b.qty) + "</b><span>قطعة</span></div></div>";
        }).join("") + "</div></div>";
    }

    html += '<div class="two-col" style="margin-top:16px">';
    html += '<div class="card"><div class="card-head"><h2>الوحدات والتحويل</h2><span class="spacer"></span><span class="chip line">' + esc(it.name) + "</span></div>" +
      '<div class="card-body"><div class="dl">' +
        "<dt>العلبة</dt><dd class=\"num\">" + fmt(it.ppb) + " قطعة</dd>" +

        (it.uom ? "<dt>الوحدة في الورق</dt><dd>" + esc(it.uom) + (it.uomPl ? " / " + esc(it.uomPl) : "") + " = " + fmt(it.ppu || 1) + " قطعة</dd>" : "") +
        "<dt>الكمية الحالية</dt><dd class=\"num\">" + A.qtyWords(it, qty) + "</dd>" +
        "<dt>حد الطلب</dt><dd class=\"num\">" + fmt(it.min) + " قطعة</dd>" +
      "</div>" +
      "</div></div>";

    html += '<div class="card"><div class="card-head"><h2>بيانات الصنف</h2><span class="spacer"></span></div>' +
      '<div class="card-body"><div class="dl">' +
        "<dt>المخزن</dt><dd>" + esc(w.name) + "</dd>" +
        "<dt>النوع</dt><dd>" + (it.kind === "raw" ? "مواد خام" : "منتج نهائي") + "</dd>" +
        "<dt>التصنيف</dt><dd>" + esc(it.cat) + "</dd>" +
        "<dt>الحالة</dt><dd><span class=\"chip " + st.cls + '">' + st.label + "</span></dd>" +
        "<dt>الباقي للانتهاء</dt><dd class=\"num\">" + (A.daysLeft(it.exp) < 0 ? "منتهي" : fmt(A.daysLeft(it.exp)) + " يوم") + "</dd>" +
      "</div></div></div>";
    html += "</div>";

    /* ledger: the item card counts every movement of this item, so older ones are pulled in first */
    if (A.needAllDocs) A.needAllDocs();
    var lg = itemMoveLedger(it);
    var moves = lg.all.slice().reverse();
    var rows = moves.slice(0, 8).map(function (m) {
      var meta = A.docMeta(m.doc.type);
      return '<div class="row"><span class="doc-ico ' + meta.tone + '">' + icon(meta.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docHead(m.doc)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(m.doc) + "</span><span>·</span><span>" + A.docWhen(m.doc) + "</span></div></div>" +
        '<div class="end">' + signedQty(m.signed) +
        '<span class="num">الرصيد ' + fmt(m.balAfter) + "</span></div></div>";
    }).join("");
    html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>حركة الصنف</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + moves.length + " حركة</span>" +
      '<a class="btn ghost sm" href="#/item/' + it.id + '/history" style="margin-inline-start:8px">السجل الكامل</a></div><div class="rows">' +
      (rows || '<div class="empty">مفيش حركات على الصنف</div>') + "</div>" +
      (moves.length > 8 ? '<div class="more-wrap"><a class="btn more-row" href="#/item/' + it.id + '/history">عرض كل الحركات · <b class="num">' + fmt(moves.length) + "</b></a></div>" : "") +
      "</div>";

    return { html: A.shell(esc(it.name), esc(w.name), html) };
  };


  /* ---------- سجل حركة صنف واحد: شاشة مستقلة بفلتر تاريخ ونوع ومخزن + طباعة وتصدير ---------- */
  var IMV_TYPES = [["all", "الكل"], ["purchase", "وارد"], ["sale", "صادر"], ["ret_customer", "مرتجع عميل"],
    ["ret_supplier", "مرتجع مورد"], ["adjust", "تسوية جرد"], ["damage", "هوالك"], ["transfer", "تحويلات"]];
  function imvMatch(doc, type) {
    if (!type || type === "all") return true;
    if (type === "transfer") return doc.type === "transfer" || doc.type === "transfer_in" || doc.type === "transfer_out";
    return doc.type === type;
  }
  function imvCollect(r) {
    var it = A.itemById(r.id);
    if (!it) return null;
    if (A.needAllDocs) A.needAllDocs();
    var lg = itemMoveLedger(it);
    var type = r.q.type || "all", from = r.q.from || "", to = r.q.to || "", wh = r.q.wh || "";
    var whs = [];
    lg.all.forEach(function (m) { if (m.wh && whs.indexOf(m.wh) === -1) whs.push(m.wh); });
    if (!whs.length) whs.push(it.wh);
    var list = lg.all.filter(function (m) {
      if (!imvMatch(m.doc, type)) return false;
      if (from && m.doc.date < from) return false;
      if (to && m.doc.date > to) return false;
      if (wh && m.wh !== wh) return false;
      return true;
    });
    var inQ = 0, outQ = 0;
    list.forEach(function (m) { if (m.signed > 0) inQ += m.signed; else outQ += -m.signed; });
    return { it: it, lg: lg, list: list, whs: whs, type: type, from: from, to: to, wh: wh,
      inQ: inQ, outQ: outQ, cur: rawStock(it), open: list.length ? list[0].balBefore : null };
  }
  function imvQS(o) {
    var q = [];
    if (o.from) q.push("from=" + encodeURIComponent(o.from));
    if (o.to) q.push("to=" + encodeURIComponent(o.to));
    if (o.type && o.type !== "all") q.push("type=" + encodeURIComponent(o.type));
    if (o.wh) q.push("wh=" + encodeURIComponent(o.wh));
    return q.length ? "?" + q.join("&") : "";
  }
  function itemHistory(r) {
    if (!A.can("stock") && !A.can("reports")) return { html: A.shell("غير متاح", "", deniedCard("سجل الحركة مش ضمن صلاحياتك")) };
    var d = imvCollect(r);
    if (!d) return { html: A.shell("غير موجود", "", deniedCard("الصنف مش موجود")) };
    var it = d.it, w = A.whById(it.wh), p = A.parts(it, d.cur);
    var base = "#/item/" + it.id + "/history";

    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="#/item/' + it.id + '" data-nav>' + icon("arrowRight") + "كارت الصنف</a>" +
      "<h1>سجل حركة الصنف</h1>" +
      '<p>' + esc(it.name) + " · <span class=\"num\">" + esc(it.code) + "</span> · " + esc(w ? w.name : "") + "</p></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn primary" type="button" data-act="imv-print" data-id="' + it.id + '">' + icon("receipt") + "طباعة</button>" +
        '<button class="btn ghost" type="button" data-act="imv-xlsx" data-id="' + it.id + '">' + icon("download") + "تصدير إكسل</button>" +
        '<a class="btn ghost" href="#/item/' + it.id + '" data-nav>' + icon("box") + "الصنف</a>" +
      "</div></div>";

    /* الفلتر */
    html += '<div class="card pad" style="margin-top:12px"><div class="imv-filters">' +
      '<div class="field"><label>من تاريخ</label><input class="input num" type="date" id="imv-from" value="' + esc(d.from) + '"></div>' +
      '<div class="field"><label>إلى تاريخ</label><input class="input num" type="date" id="imv-to" value="' + esc(d.to) + '"></div>' +
      '<div class="field"><label>نوع الحركة</label><select class="select" id="imv-type">' +
        IMV_TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (d.type === t[0] ? " selected" : "") + ">" + t[1] + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="field"><label>المخزن</label><select class="select" id="imv-wh"><option value="">كل المخازن</option>' +
        d.whs.map(function (id) { var ww = A.whById(id); return '<option value="' + id + '"' + (d.wh === id ? " selected" : "") + ">" + esc(ww ? ww.name : id) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="imv-btns"><button class="btn primary" type="button" data-act="imv-apply" data-id="' + it.id + '">عرض</button>' +
        '<button class="btn ghost" type="button" data-act="imv-clear" data-id="' + it.id + '">مسح الفلاتر</button></div>' +
      "</div></div>";

    /* الأرقام */
    html += '<div class="kpis imv-kpis" style="margin-top:12px">' +
      kpi("عدد الحركات", fmt(d.list.length), "في الفترة المختارة") +
      kpi("وارد", fmt(d.inQ), "قطعة دخلت", "green") +
      kpi("صادر", fmt(d.outQ), "قطعة خرجت", "red") +
      kpi("الصافي", '<bdi dir="ltr">' + fmt(d.inQ - d.outQ) + "</bdi>", "قطعة", "orange") +
      kpi("الرصيد الحالي", fmt(d.cur), p.cartons + " كرتونة · " + p.boxes + " علبة · " + p.pieces + " قطعة") +
      "</div>";

    /* الحركات */
    var rowsHtml = d.list.slice().reverse().map(function (m) {
      var meta = A.docMeta(m.doc.type), mw = A.whById(m.wh);
      var party = A.docHasParty(m.doc) ? A.partyLabel(m.doc) : "—";
      return '<div class="row"><span class="doc-ico ' + meta.tone + '">' + icon(meta.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docHead(m.doc)) + "</div>" +
        '<div class="sub"><span class="num">' + A.docNo(m.doc) + "</span><span>·</span><span class=\"num\">" + A.fmtDate(m.doc.date) + "</span>" +
          (party && party !== "—" ? "<span>·</span><span>" + esc(party) + "</span>" : "") +
          (mw ? "<span>·</span><span>" + esc(mw.name) + "</span>" : "") +
          (m.doc.by ? "<span>·</span><span>" + esc(m.doc.by) + "</span>" : "") + "</div></div>" +
        '<div class="end">' + signedQty(m.signed) +
        '<span class="num">الرصيد ' + fmt(m.balAfter) + "</span></div></div>";
    }).join("");
    html += '<div class="card" style="margin-top:12px"><div class="card-head"><h2>الحركات</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(d.list.length) + " حركة</span>" +
      (d.open !== null ? '<span class="chip line num">رصيد أول الفترة ' + fmt(d.open) + "</span>" : "") + "</div>" +
      '<div class="rows">' + (rowsHtml || '<div class="empty"><div class="ico">' + icon("list") + "</div>مفيش حركات في الفترة دي</div>") + "</div></div>";

    return { html: A.shell("سجل حركة · " + esc(it.name), esc(w ? w.name : ""), html) };
  }

  ACT["imv-apply"] = function (el) {
    function g(id) { var e = document.getElementById(id); return e ? e.value : ""; }
    A.go("#/item/" + (el.getAttribute("data-id") || "") + "/history" + imvQS({ from: g("imv-from"), to: g("imv-to"), type: g("imv-type"), wh: g("imv-wh") }));
  };
  ACT["imv-clear"] = function (el) { A.go("#/item/" + (el.getAttribute("data-id") || "") + "/history"); };

  function imvRows(d) {
    return d.list.slice().reverse().map(function (m, k) {
      return { n: k + 1, date: A.fmtDateShort(m.doc.date), type: A.docLabel(m.doc), no: A.docNo(m.doc),
        party: A.docHasParty(m.doc) ? A.partyLabel(m.doc) : "—", wh: (A.whById(m.wh) || {}).name || "",
        inq: m.signed > 0 ? m.signed : 0, outq: m.signed < 0 ? -m.signed : 0, bal: m.balAfter };
    });
  }
  ACT["imv-print"] = function (el) {
    var d = imvCollect(A.route());
    if (!d) return;
    if (!d.list.length) { A.toast("مفيش حركات في الفترة دي", "err"); return; }
    var rows = imvRows(d).map(function (r2) {
      return "<tr><td class='c n'>" + r2.n + "</td><td class='c n'>" + r2.date + "</td><td class='c'>" + esc(r2.type) + "</td>" +
        "<td class='c n'>" + esc(r2.no) + "</td><td class='c'>" + esc(r2.party) + "</td><td class='c'>" + esc(r2.wh) + "</td>" +
        "<td class='c b'>" + (r2.inq ? fmt(r2.inq) : "—") + "</td><td class='c b'>" + (r2.outq ? fmt(r2.outq) : "—") + "</td>" +
        "<td class='c n'>" + fmt(r2.bal) + "</td></tr>";
    });
    window.PS.print({
      title: "سجل حركة صنف", org: (S.db.org && S.db.org.name) || "", sub: (S.db.org && S.db.org.sub) || "",
      code: d.it.code + " · " + d.it.name, codeLabel: "الصنف",
      blocks: [["عدد الحركات", fmt(d.list.length)], ["وارد", fmt(d.inQ) + " قطعة"], ["صادر", fmt(d.outQ) + " قطعة"],
        ["الصافي", fmt(d.inQ - d.outQ) + " قطعة"], ["الرصيد الحالي", fmt(d.cur) + " قطعة"]],
      cols: ["#", "التاريخ", "نوع الحركة", "رقم المستند", "الجهة", "المخزن", "وارد", "صادر", "الرصيد"],
      rows: rows, total: "الرصيد الحالي " + fmt(d.cur) + " قطعة",
      footLine: "سجل حركة · " + d.it.name + " · " + A.fmtDate(A.todayISO()),
      sign: ["توقيع أمين المخزن", "توقيع المراجع"],
      perPage: 20, landscape: true
    });
  };
  ACT["imv-xlsx"] = function (el) {
    var d = imvCollect(A.route());
    if (!d) return;
    if (!d.list.length) { A.toast("مفيش حركات في الفترة دي", "err"); return; }
    if (!window.XW) { A.toast("الشيت مش محمّل، اعمل تحديث للصفحة", "err"); return; }
    var body = [
      { h: 26, cells: [{ v: "سجل حركة صنف · " + d.it.code + " · " + d.it.name, s: 2 }] },
      { h: 20, cells: [{ v: A.fmtDate(A.todayISO()) + " · " + d.list.length + " حركة · الرصيد الحالي " + fmt(d.cur) + " قطعة", s: 5 }] },
      { h: 30, cells: ["#", "التاريخ", "نوع الحركة", "رقم المستند", "الجهة", "المخزن", "وارد", "صادر", "الرصيد"].map(function (h) { return { v: h, s: 1 }; }) }
    ];
    imvRows(d).forEach(function (r2) {
      body.push({ h: 20, cells: [{ v: r2.n, t: "n", s: 12 }, { v: r2.date, s: 3 }, { v: r2.type, s: 3 }, { v: r2.no, s: 3 },
        { v: r2.party, s: 3 }, { v: r2.wh, s: 3 }, { v: r2.inq, t: "n", s: 12 }, { v: r2.outq, t: "n", s: 12 }, { v: r2.bal, t: "n", s: 12 }] });
    });
    body.push({ h: 22, cells: [{ v: "الرصيد الحالي", s: 13 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 },
      { v: "", s: 3 }, { v: d.inQ, t: "n", s: 12 }, { v: d.outQ, t: "n", s: 12 }, { v: d.cur, t: "n", s: 12 }] });
    window.XW.build({ cols: [6, 14, 16, 16, 22, 18, 10, 10, 12], rows: body, freeze: 3 }).then(function (blob) {
      window.XW.save(blob, "سجل-" + String(d.it.code) + "-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل السجل", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  function deniedCard(msg) {
    return '<div class="card pad" style="text-align:center;padding:40px 20px">' +
      '<div class="empty" style="padding:0"><div class="ico">' + icon("lock") + "</div>" +
      '<div style="font-weight:800;color:var(--ink);margin-bottom:4px">الصفحة مش متاحة لحسابك</div>' +
      '<div class="small">' + esc(msg) + "</div></div>" +
      '<a class="btn" href="#/" data-nav style="margin-top:18px">رجوع للوحة التحكم</a></div>';
  }
  window.__deniedCard = deniedCard;
})();
