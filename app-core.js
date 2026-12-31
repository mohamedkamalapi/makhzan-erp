/* ================= store + helpers + shell ================= */
(function () {
  var DB_KEY = "makhzan_erp_v1";
  /* the account list is kept on the device even after logout: it is the only place the login
     screen can read usernames and password hashes from (the server copy needs a session) */
  var USERS_KEY = "makhzan_erp_users_v1";
  var SESSION_KEY = "makhzan_erp_session";
  var SESSION_NAME_KEY = "makhzan_erp_session_name";

  var S = {
    db: null,
    user: null,
    ui: { navOpen: false, groupOpen: {} }
  };

  /* ---------- storage ---------- */
  function fixNames(o) {
    if (!o || typeof o !== "object") return;
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (typeof v === "string") { if (v.indexOf("جلاس بي") > -1) o[k] = v.split("جلاس بي").join("جلاسبي"); }
      else if (v && typeof v === "object") fixNames(v);
    });
  }
  /* a saved copy can arrive incomplete (an older release, a write cut short, a row the browser dropped).
     Fill what is missing instead of trusting it: every list is an array, every map is an object,
     so no page dies on a list that is not there. Whatever the server has replaces these on the first sync. */
  var DB_LISTS = ["warehouses", "users", "categories", "items", "docs", "counts", "transfers", "pwreq", "suppliers", "customers"];
  function ensureShape(db) {
    if (!db || typeof db !== "object") return db;
    DB_LISTS.forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
    if (!db.bal || typeof db.bal !== "object" || Array.isArray(db.bal)) db.bal = {};
    if (!db.settings || typeof db.settings !== "object" || Array.isArray(db.settings)) db.settings = {};
    if (!db.org || typeof db.org !== "object" || Array.isArray(db.org)) db.org = {};
    if (typeof db.org.name !== "string") db.org.name = "جلاسبي فارما";
    if (typeof db.org.sub !== "string") db.org.sub = "نظام المخازن والحسابات";
    /* a document with no lines is shown empty instead of breaking the list around it */
    (db.docs || []).forEach(function (d) { if (!d || typeof d !== "object") return; if (!Array.isArray(d.lines)) d.lines = []; });
    (db.users || []).forEach(function (u) { if (!u || typeof u !== "object") return; if (!Array.isArray(u.perms)) u.perms = []; });
    return db;
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(DB_KEY); } catch (e) { raw = null; }
    if (raw) {
      try { S.db = JSON.parse(raw); } catch (e) { S.db = null; }
    }
    if (S.db && S.db.org && /صناع السعادة/.test(S.db.org.name || "")) { S.db.org.name = "جلاسبي فارما"; }
    if (S.db) fixNames(S.db);
    if (S.db) ensureShape(S.db);
    if (S.db) {
      if (S.db.users) S.db.users = S.db.users.filter(function (u) { return u.role !== "branch"; });
      if (S.db.branches) delete S.db.branches;
    }
    if (S.db && S.db.warehouses && !S.db.warehouses.some(function (w) { return w.id === "wprod"; })) {
      S.db.warehouses.push({ id: "wprod", name: "الإنتاج", short: "الإنتاج", color: "#C2410C", code: "WH-PR", prod: true });
      save();
    }
    if (S.db && S.db.users) {
      S.db.users.forEach(function (u) {
        if (u.username === "prod" && u.name === "مسؤول الإنتاج") { u.name = "إدارة الإنتاج"; save(); }
      });
      S.db.users.forEach(function (u) {
        if (!u.viewWhs) { u.viewWhs = defaultViewWhs(u); save(); }
        if (!u.sections) {
          var sm = {};
          (u.perms || []).forEach(function (k) { sm[k] = "edit"; });
          if (u.role === "accountant") { sm = { stock: "view", accounting: "view" }; }
          if (can("stock") && u.role === "production") { sm = { stock: "edit" }; }
          u.sections = sm;
          save();
        }
      });
      S.db.users.forEach(function (u) {
        if (!u.editWhs) {
          if (u.role === "owner") u.editWhs = S.db.warehouses.map(function (w) { return w.id; });
          else if (u.role === "accountant" || u.role === "branch") u.editWhs = [];
          else u.editWhs = u.homeWh ? [u.homeWh] : [];
        }
      });
    }
    if (S.db && S.db.items) {
      var kmap = {};
      (S.db.categories || []).forEach(function (c) {
        var nm = typeof c === "string" ? c : c.name;
        kmap[nm] = typeof c === "string" ? "final" : (c.kind || "final");
      });
      var fixed = 0;
      S.db.items.forEach(function (i) { if (!i.kind) { i.kind = kmap[i.cat] || "final"; fixed++; } });
      if (fixed) save();
    }
    if (S.db && S.db.dataReset !== "v50") {
      S.db.docs = [];
      S.db.counts = [];
      S.db.transfers = [];
      S.db.dataReset = "v50";
      save();
    }
    if (S.db && !S.db.counts) { S.db.counts = []; }
    if (S.db && !S.db.transfers) { S.db.transfers = []; }
    if (S.db) { if (!S.db.settings) S.db.settings = {}; if (!S.db.settings.expiry) S.db.settings.expiry = [120, 90, 60, 30]; }
    if (!S.db || !S.db.items || (S.db.version || 1) < (window.__SEED_VERSION || 2)) {
      S.db = window.buildSeed();
      /* the rebuilt seed carries the factory account list: put back the real one kept on this
         device, otherwise every account made on the server (and its password) disappears here */
      try {
        var cu = JSON.parse(localStorage.getItem(USERS_KEY) || "null");
        if (cu && cu.length) {
          /* the kept list is the real one: use it whole, so factory accounts never come back */
          var seen = {}, real = [];
          cu.forEach(function (u) {
            if (!u || !u.username) return;
            var k = String(u.username).toLowerCase();
            if (seen[k]) return;
            seen[k] = 1; real.push(u);
          });
          if (real.length) S.db.users = real;
        }
      } catch (e9) {}
      /* the demo seed never goes to the server, whether or not someone is signed in: a device that
         rebuilt it (logged-out browser, lost local copy) would otherwise push demo items into the real
         data. The server copy arrives with the first sync and replaces this one. */
      save({ localOnly: true });
    }
    upgradePasswords();
    var uid = null, uname = null;
    try { uid = localStorage.getItem(SESSION_KEY); uname = localStorage.getItem(SESSION_NAME_KEY); } catch (e) {}
    if (uid) S.user = (S.db.users || []).filter(function (u) { return u.id === uid; })[0] || null;
    /* the local copy can be a seed or an older user list: match by username too so a signed-in
       person is never thrown out to the login screen because an id changed */
    if (!S.user && uname) {
      S.user = (S.db.users || []).filter(function (u) { return String(u.username || "").toLowerCase() === String(uname).toLowerCase(); })[0] || null;
      if (S.user) setSession(S.user.id);
    }
  }
  function save(opts) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(S.db)); } catch (e) {}
    /* only a signed-in session knows the real account list: never cache the factory one */
    try { if (S.user && S.db && S.db.users && S.db.users.length) localStorage.setItem(USERS_KEY, JSON.stringify(S.db.users)); } catch (e8) {}
    if (opts && opts.localOnly) return;   /* never push a rebuilt local copy over the server */
    if (window.CloudSync) window.CloudSync.push(S.db);
    /* any document saved without a number takes one from the server now */
    if (window.CloudSync && window.CloudSync.assignPending) { try { window.CloudSync.assignPending(); } catch (e) {} }
  }
  function setSession(uid) {
    try {
      if (uid) {
        localStorage.setItem(SESSION_KEY, uid);
        if (S.user && S.user.id === uid && S.user.username) localStorage.setItem(SESSION_NAME_KEY, S.user.username);
      } else {
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(SESSION_NAME_KEY);
      }
    } catch (e) {}
  }

  /* ---------- helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  function dayName(i) { return LANG === "en" ? DAYS_EN[i] : DAYS[i]; }
  var MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function parseD(s) { var p = String(s).split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  /* الساعة دلوقتي بصيغة عربية مختصرة: 2:20 م (اسم مختلف عن fmtTime اللي بيقرا توقيت مستند) */
  function fmtClock() {
    var x = new Date();
    var h = x.getHours(), m = x.getMinutes();
    var ap = h < 12 ? "ص" : "م";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ":" + (m < 10 ? "0" : "") + m + " " + ap;
  }
  function nowText() { return fmtDate(todayISO()) + " · " + fmtClock(); }

  function fmtDate(s) {
    if (!s) return "—";
    var d = parseD(s);
    if (LANG === "en") return d.getDate() + " " + MONTHS_EN[d.getMonth()] + " " + d.getFullYear();
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }
  function fmtDateShort(s) {
    if (!s) return "—";
    var d = parseD(s);
    var mn = LANG === "en" ? MONTHS_EN[d.getMonth()] : MONTHS[d.getMonth()];
    return d.getDate() + " " + mn + " " + String(d.getFullYear()).slice(2);
  }
  /* ---- time of day: every movement is stamped with the moment it was saved ---- */
  function nowStamp() { return new Date().toISOString(); }
  function fmtTime(at) {
    if (!at) return "";
    /* a date-only stamp (an older document) carries no time: never show a made-up clock */
    if (!/[T:]/.test(String(at))) return "";
    var d = new Date(at);
    if (isNaN(d.getTime())) return "";
    var h = d.getHours(), m = d.getMinutes(), ap = h < 12 ? (LANG === "en" ? "AM" : "ص") : (LANG === "en" ? "PM" : "م"), h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ":" + (m < 10 ? "0" : "") + m + " " + ap;
  }
  /* a movement shows its date, and its time when it carries one (documents saved before this stay date-only) */
  /* a movement saved by an older copy of the app carries no "at", but its id was built
     as the prefix plus the moment it was created. take the clock from there only when
     that moment falls on the same day the movement is dated, so no made-up time appears. */
  function stampFromId(id) {
    var m = /^[A-Za-z]{1,3}(\d{13})$/.exec(String(id == null ? "" : id));
    if (!m) return "";
    var n = parseInt(m[1], 10);
    if (!(n > 1600000000000 && n < 4000000000000)) return "";
    var d = new Date(n);
    return isNaN(d.getTime()) ? "" : d;
  }
  function docStamp(o) {
    if (!o) return "";
    if (o.at) return o.at;
    var d = stampFromId(o.id);
    if (!d) return "";
    var day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return day === String(o.date || "").slice(0, 10) ? d.toISOString() : "";
  }
  function docWhen(o) {
    if (!o) return "";
    var t = fmtTime(docStamp(o));
    return t ? fmtDate(o.date) + ' · <span class="num">' + t + "</span>" : fmtDate(o.date);
  }
  function plainWhen(o) {
    var t = fmtTime(docStamp(o));
    return fmtDate(o && o.date) + (t ? " · " + t : "");
  }
  function daysBetween(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
  function daysLeft(dateStr) { return daysBetween(todayISO(), dateStr); }
  function relDays(dateStr) {
    var d = daysBetween(dateStr, todayISO());
    if (d === 0) return "اليوم";
    if (d === 1) return "أمس";
    if (d < 30) return "من " + d + " يوم";
    return fmtDateShort(dateStr);
  }

  function whById(id) { return (S.db.warehouses || []).filter(function (w) { return w.id === id; })[0]; }
  /* فهرس بالأصناف: البحث الخطي كان بيتنادى لكل سطر حركة، فمع آلاف الأصناف والحركات بيبطّأ الشاشات.
     الفهرس بيتبني مرة وبيتبني تاني لو القايمة اتغيرت أو البيانات اتغيرت. */
  var _itemIdx = null, _itemIdxSrc = null, _itemIdxLen = -1, _itemIdxRev = -1;
  function itemIdx() {
    var arr = S.db.items || [];
    if (!_itemIdx || _itemIdxSrc !== arr || _itemIdxLen !== arr.length || _itemIdxRev !== __rev) {
      _itemIdx = {};
      for (var i = 0; i < arr.length; i++) { var it = arr[i]; if (it && it.id) _itemIdx[it.id] = it; }
      _itemIdxSrc = arr; _itemIdxLen = arr.length; _itemIdxRev = __rev;
    }
    return _itemIdx;
  }
  function itemById(id) { return id ? itemIdx()[id] : undefined; }
  function userById(id) { return (S.db.users || []).filter(function (u) { return u.id === id; })[0]; }
  function partyName(doc) {
    if (doc.type === "purchase" || doc.type === "ret_supplier") {
      var s = (S.db.suppliers || []).filter(function (x) { return x.id === doc.party; })[0];
      return s ? s.name : "—";
    }
    if (doc.type === "sale" || doc.type === "ret_customer") {
      var c = (S.db.customers || []).filter(function (x) { return x.id === doc.party; })[0];
      return c ? c.name : "—";
    }
    if (doc.type === "transfer" || doc.type === "transfer_out" || doc.type === "transfer_in") {
      var tw = (S.db.warehouses || []).filter(function (x) { return x.id === doc.party; })[0];
      return tw ? tw.name : "—";
    }
    if (doc.type === "damage") return "هوالك داخلية";
    /* a stock adjustment (including «وارد من التصنيع») has no supplier or customer: show its warehouse */
    var aw = whById(doc.wh);
    return aw ? aw.name : "—";
  }
  function partyLabel(doc) {
    if (doc.type === "purchase" || doc.type === "ret_supplier") return "المورد";
    if (doc.type === "sale" || doc.type === "ret_customer") return "العميل";
    if (doc.type === "transfer" || doc.type === "transfer_out") return "إلى مخزن";
    if (doc.type === "transfer_in") return "من مخزن";
    return "المخزن";
  }

  /* a damage or a stock adjustment has no supplier/customer: its card names the warehouse only */
  function docHasParty(doc) { return !(doc && (doc.type === "damage" || doc.type === "adjust")); }
  var USER_COLORS = [["", "أساسي", "#0A6BFF"], ["green", "أخضر", "#059669"], ["red", "أحمر", "#DC2626"], ["orange", "برتقالي", "#EA580C"], ["purple", "بنفسجي", "#7C3AED"], ["teal", "تركواز", "#0D9488"], ["grey", "رمادي", "#475569"]];
  function userColor(u) {
    var k = (u && u.color) || "";
    var hit = USER_COLORS.filter(function (c) { return c[0] === k; })[0];
    return hit ? hit[2] : "#0A6BFF";
  }

  var DOC_META = {
    purchase: { label: "وارد", full: "مستند وارد", tone: "green", sign: 1, prefix: "و", icon: "in" },
    sale: { label: "صادر", full: "مستند صادر", tone: "blue", sign: -1, prefix: "ص", icon: "out" },
    ret_supplier: { label: "مرتجع مورد", full: "مرتجع للمورد", tone: "violet", sign: -1, prefix: "رم", icon: "ret" },
    ret_customer: { label: "مرتجع عميل", full: "مرتجع من عميل", tone: "teal", sign: 1, prefix: "رع", icon: "ret" },
    damage: { label: "هوالك", full: "هوالك", tone: "red", sign: -1, prefix: "هـ", icon: "damage" },
    adjust: { label: "تسوية جرد", full: "تسوية جرد", tone: "violet", sign: 1, prefix: "ج", icon: "check" },
    transfer: { label: "تحويل", full: "تحويل بين المخازن", tone: "orange", sign: 0, prefix: "ت", icon: "out" },
    transfer_out: { label: "صادر للمخزن", full: "تحويل من الإنتاج للمخزن", tone: "orange", sign: -1, prefix: "ت", icon: "out" },
    transfer_in: { label: "استلام من الإنتاج", full: "استلام من الإنتاج", tone: "green", sign: 1, prefix: "س", icon: "in" }
  };
  /* the release the browser actually loaded, read from the script tag (?v=NNN) */
  function appVersion() {
    try {
      var el = document.querySelector('script[src*="app-core.js?v="]');
      var m = el && String(el.getAttribute("src") || "").match(/[?&]v=(\d+)/);
      if (m) return "v" + m[1];
    } catch (e) {}
    return "";
  }

  function docMeta(t) { return DOC_META[t] || DOC_META.purchase; }
  function docNo(doc) {
    if (!doc || doc.no === null || doc.no === undefined || doc.no === "") return "بانتظار الرقم";
    return docMeta(doc.type).prefix + "-" + doc.no;
  }

  /* the document number comes from the server at the moment the document is saved.
     null means the network is down: the document is saved without a number and takes one later. */
  function assignNo(type, wh) {
    if (window.CloudSync && window.CloudSync.nextNumber) return window.CloudSync.nextNumber(type, wh);
    return Promise.resolve(null);
  }
  /* a document that carries its own name in its note (وارد من التصنيع) shows that name, not the generic type label */
  var NOTE_LABELS = [["adjust", "وارد من التصنيع", "وارد من التصنيع"]];
  function docLabel(doc) {
    if (!doc) return "";
    var note = String(doc.note || "").trim();
    for (var i = 0; i < NOTE_LABELS.length; i++) {
      if (doc.type === NOTE_LABELS[i][0] && note === NOTE_LABELS[i][1]) return NOTE_LABELS[i][2];
    }
    return docMeta(doc.type).label;
  }
  /* heading for one document: its own name when it has one, otherwise type label plus party/title */
  function docHead(doc) {
    var lbl = docLabel(doc), ttl = docTitle(doc);
    if (!ttl || ttl === "—" || ttl === lbl) return lbl;
    return lbl + " · " + ttl;
  }

  function docTitle(doc) {
    if (doc.type === "damage") return doc.note || "هوالك";
    if (doc.type === "transfer" || doc.type === "transfer_in") { var tw2 = whById(doc.type === "transfer" ? doc.party : doc.wh); return tw2 ? tw2.name : partyName(doc); }
    return partyName(doc);
  }
  function docItems(doc) {
    var names = (doc.lines || []).map(function (l) { var it = itemById(l.item); return it ? it.name : ""; }).filter(Boolean);
    if (doc.type === "damage" && names.length) return names[0] + (names.length > 1 ? " +" + (names.length - 1) : "");
    return names.slice(0, 2).join(" · ") + (names.length > 2 ? " +" + (names.length - 2) : "");
  }

  /* stock: a stored balance per item + warehouse + batch (state/bal in the cloud).
     Each movement updates it inside the same database transaction, so two movements at the same
     moment can never lose or double a quantity. If the balance is ever missing, we fall back to
     counting the movements, and the periodic check repairs the stored one. */
  /* unique id per device: two devices must never generate the same document id,
     otherwise one movement silently overwrites the other one. */
  var _devTag = Math.random().toString(36).slice(2, 6), _uidN = 0;
  function uid(prefix) { _uidN++; return (prefix || "") + Date.now().toString(36) + "-" + _devTag + _uidN.toString(36); }

  /* passwords are never stored as text: each user keeps a random salt plus a
     PBKDF2-SHA256 hash of the password. Nothing can be read back from it. */
  var PW_ITER = 150000;
  function pwSalt() {
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function pwHash(pw, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(String(pw)), { name: "PBKDF2" }, false, ["deriveBits"])
      .then(function (k) {
        return crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(String(salt)), iterations: PW_ITER, hash: "SHA-256" }, k, 256);
      })
      .then(hex);
  }
  function setPassword(u, pw) {
    var salt = pwSalt();
    return pwHash(pw, salt).then(function (h) {
      u.pwSalt = salt; u.pwHash = h; u.pwAlgo = "pbkdf2-sha256:" + PW_ITER;
      delete u.password;
      return u;
    });
  }
  function needsUpgrade(u) { return !!(u && (u.password || (u.pwHash && !u.pwSalt))); }
  /* any password still stored as text becomes salt + hash, once */
  var _pwUpgrading = false;
  function upgradePasswords() {
    if (_pwUpgrading || !S.db || !S.db.users) return;
    var legacy = S.db.users.filter(function (u) { return u.password; });
    if (!legacy.length) return;
    _pwUpgrading = true;
    Promise.all(legacy.map(function (u) { return setPassword(u, u.password); })).then(function () {
      _pwUpgrading = false;
      save();
    }).catch(function () { _pwUpgrading = false; });
  }

  var _stockCache = null;
  /* كل تغيير في البيانات بيزوّد الرقم ده، فاللي بيعمل كاش للشاشة يعرف إن النسخة اللي عنده قديمة */
  var __rev = 0;
  function invalidate() { _stockCache = null; __rev++; _itemIdx = null; }
  function renderKeep() { keepScroll = true; render(); }
  function stateRev() { return __rev; }
  function balKey(item, wh, batch) { return item + "|" + wh + "|" + (batch || ""); }
  function docInc(doc) {
    var m = {};
    if (!doc || !doc.lines) return m;
    if (doc.cancelled) return m;   /* a cancelled document stops moving stock */
    if (doc.type === "transfer") {
      /* one movement: nothing leaves the sender and nothing reaches the receiver until it is received */
      if (doc.trStatus !== "received") return m;
      doc.lines.forEach(function (l) {
        var kFrom = balKey(l.item, doc.wh, l.batch), kTo = balKey(l.dst || l.item, doc.party, l.batch);
        m[kFrom] = (m[kFrom] || 0) - l.qty;
        m[kTo] = (m[kTo] || 0) + l.qty;
      });
      return m;
    }
    var sign = docMeta(doc.type).sign;
    doc.lines.forEach(function (l) {
      var sg = (doc.type === "adjust" && l.dir) ? l.dir : sign;
      var k = balKey(l.item, (l.wh || doc.wh), l.batch);
      m[k] = (m[k] || 0) + sg * l.qty;
    });
    return m;
  }
  function balDelta(oldDoc, newDoc) {
    var a = docInc(oldDoc), b = docInc(newDoc), out = {};
    Object.keys(a).forEach(function (k) { var d = (b[k] || 0) - a[k]; if (d) out[k] = d; });
    Object.keys(b).forEach(function (k) { if (a[k] === undefined && b[k]) out[k] = b[k]; });
    return out;
  }
  function balFromDocs() {
    var m = {};
    (S.db.docs || []).forEach(function (doc) {
      var inc = docInc(doc);
      Object.keys(inc).forEach(function (k) { m[k] = (m[k] || 0) + inc[k]; });
    });
    Object.keys(m).forEach(function (k) { if (!m[k]) delete m[k]; });
    return m;
  }
  function balNormalize(b) {
    var m = {}, src = b || {};
    Object.keys(src).forEach(function (k) { var q = Number(src[k] || 0); if (q) m[k] = q; });
    return m;
  }
  function stockMap() {
    if (_stockCache) return _stockCache;
    var m = {}, src = S.db.bal;
    var useStored = !!(src && Object.keys(src).length);
    var base = useStored ? src : balFromDocs();
    Object.keys(base).forEach(function (k) {
      var p = k.split("|");
      var ik = p[0] + "|" + p[1];
      var q = Number(base[k] || 0);
      if (q) m[ik] = (m[ik] || 0) + q;
    });
    _stockCache = m;
    return m;
  }
  /* one batch inside one item/warehouse: quantity plus its production and expiry dates */
  function batchInfo(itemId, whId) {
    var list = balBatches(itemId, whId), it = itemById(itemId) || {}, meta = {};
    (S.db.docs || []).forEach(function (d) {
      var isTr = d.type === "transfer" && d.trStatus === "received";
      (d.lines || []).forEach(function (l) {
        if (!l.batch) return;
        /* the source side of a movement, and the receiving side of a transfer:
           a batch keeps its production and expiry dates in the warehouse it moved to */
        var mine = (l.item === itemId && (l.wh || d.wh) === whId) ||
                   (isTr && l.dst && l.dst === itemId && d.party === whId);
        if (!mine) return;
        var m = meta[l.batch] || (meta[l.batch] = {});
        if (l.pdate) m.pdate = l.pdate;
        if (l.pexp) m.pexp = l.pexp;
      });
    });
    return list.map(function (b) {
      var m = meta[b.batch] || {};
      return { batch: b.batch, qty: b.qty, pdate: m.pdate || it.prod || "", pexp: m.pexp || it.exp || "" };
    });
  }
  function batchQty(itemId, whId, batch) {
    var src = balNormalize(S.db.bal), k = balKey(itemId, whId, batch);
    return Number(src[k] || 0);
  }

  /* batches of one item inside one warehouse, largest first: [{batch, qty}] */
  function balBatches(itemId, whId) {
    var src = balNormalize(S.db.bal), out = [];
    Object.keys(src).forEach(function (k) {
      var p = k.split("|");
      if (p[0] !== itemId || p[1] !== whId) return;
      out.push({ batch: p.slice(2).join("|"), qty: src[k] });
    });
    out.sort(function (a, b) { return b.qty - a.qty; });
    return out;
  }
  function docNet(doc) {
    if (doc && doc.type === "transfer") return doc.lines.reduce(function (s, l) { return s + l.qty; }, 0);
    var sg = docMeta(doc.type).sign;
    return doc.lines.reduce(function (s, l) {
      var x = (doc.type === "adjust" && l.dir) ? l.dir : sg;
      return s + x * l.qty;
    }, 0);
  }
  function stockOf(itemId, whId) { return Math.max(0, stockMap()[itemId + "|" + whId] || 0); }
  function itemStock(item) { return stockOf(item.id, item.wh); }
  function whStock(whId) {
    var m = stockMap(), total = 0;
    Object.keys(m).forEach(function (k) {
      if (k.split("|")[1] === whId) total += m[k];
    });
    return Math.max(0, total);
  }
  function whItems(whId) { return S.db.items.filter(function (i) { return i.wh === whId; }); }
  function transfers() { return S.db.transfers || (S.db.transfers = []); }
  /* طلبات تغيير كلمة المرور: وجودها في القائمة يعني إنها مفتوحة ولسه ما اتغيرتش */
  function pwreqs() { return S.db.pwreq || (S.db.pwreq = []); }
  function pwReqFor(username) {
    var u = String(username || "").toLowerCase();
    return pwreqs().filter(function (r) { return String(r.username || "").toLowerCase() === u; })[0] || null;
  }
  function closePwReq(username) {
    var u = String(username || "").toLowerCase();
    var before = pwreqs().length;
    S.db.pwreq = pwreqs().filter(function (r) { return String(r.username || "").toLowerCase() !== u; });
    if (S.db.pwreq.length !== before) { save(); return true; }
    return false;
  }
  function pendingTransfers() {
    if (!S.user) return 0;
    return transfers().filter(function (t) {
      if (t.status !== "pending") return false;
      if (S.user.role === "owner") return true;
      return canEditWh(t.to);
    }).length;
  }
  /* إجمالي المتاح للصنف في كل الأماكن (المخازن + الإنتاج) */
  function availByCode(code) {
    var m = stockMap(), total = 0;
    S.db.items.forEach(function (i) {
      if ((i.code || i.barcode || i.name) !== code) return;
      total += m[i.id + "|" + i.wh] || 0;
    });
    return Math.max(0, total);
  }

  /* quantity breakdown */
  function parts(item, qty) {
    var perCarton = item.ppb * item.bpc;
    var cartons = Math.floor(qty / perCarton);
    var rest = qty % perCarton;
    var boxes = Math.floor(rest / item.ppb);
    var pieces = rest % item.ppb;
    return { cartons: cartons, boxes: boxes, pieces: pieces, perCarton: perCarton };
  }
  /* a named packing unit on an item (شكارة / كرتونة ...) and how many pieces it holds */
  function uomOf(it) {
    it = it || {};
    var ppu = Math.max(1, parseInt(it.ppu, 10) || 1);
    var name = String(it.uom || "").trim();
    var pl = String(it.uomPl || "").trim();
    return {
      on: !!name, ppu: ppu, name: name, plural: pl,
      label: function (n) { return (name && n >= 3 && n <= 10 && pl) ? pl : (name || "قطعة"); }
    };
  }
  function uomQty(it, pieces) {
    var u = uomOf(it), q = Number(pieces || 0);
    if (!u.on) return { n: q, label: "قطعة", units: q, pieces: q, on: false };
    return { n: q / u.ppu, label: u.label(q / u.ppu), units: q / u.ppu, pieces: q, on: true };
  }
  function uomText(it, pieces) {
    var q = uomQty(it, pieces);
    return fmt(q.n) + " " + q.label;
  }
  /* which warehouse a document line moves: the line's own, or the document's */
  function lineWh(doc, l) { return (l && l.wh) || (doc && doc.wh) || ""; }
  /* quantity as an icon equation: [carton] 1 [box] 2 [piece] 1 */
  function qtyEq(item, qty) {
    var p = parts(item, qty);
    var cells = [
      { n: p.cartons, ico: "carton" },
      { n: p.boxes, ico: "boxSmall" },
      { n: p.pieces, ico: "piece" }
    ];
    return '<span class="qty-eq">' + cells.map(function (c) {
      return '<span class="q' + (c.n ? "" : " zero") + '">' + icon(c.ico) + '<b class="num">' + fmt(c.n) + "</b></span>";
    }).join("") + "</span>";
  }
  /* big labelled unit boxes for the voucher form */
  function qtyEqBig(item, qty) {
    var p = parts(item, qty);
    var cells = [["carton", "كرتونة", p.cartons], ["boxSmall", "علبة", p.boxes], ["piece", "قطعة", p.pieces]];
    return '<span class="qty-eq qty-eq-lg">' + cells.map(function (c) {
      return '<span class="q' + (c[2] ? "" : " zero") + '"><em>' + c[1] + '</em><b class="num">' + fmt(c[2]) + '</b><span class="ic">' + icon(c[0]) + "</span></span>";
    }).join("") + "</span>";
  }
  /* one row pattern for an item line: batch · pieces · cartons/boxes/pieces · production · expiry */
  function lineMeta(o) {
    var it = o && o.it ? o.it : {};
    var q = (o && o.qty) || 0;
    var p = parts(it, q);
    var batch = (o && o.batch) || it.batch || "";
    var prod = (o && o.prod) || it.prod || "";
    var exp = (o && o.exp) || it.exp || "";
    return '<div class="lm-row">' +
      '<span class="lm-b num">' + (batch ? "\u0628\u0627\u062a\u0634 " + esc(batch) : "\u0628\u0627\u062a\u0634 \u2014") + "</span>" +
      '<span class="lm-b num">' + fmt(q) + " \u0642\u0637\u0639\u0629</span>" +
      '<span class="lm-u"><i>\u0643\u0631\u062a\u0648\u0646\u0629</i><b class="num">' + fmt(p.cartons) + "</b></span>" +
      '<span class="lm-u"><i>\u0639\u0644\u0628\u0629</i><b class="num">' + fmt(p.boxes) + "</b></span>" +
      '<span class="lm-u"><i>\u0642\u0637\u0639\u0629</i><b class="num">' + fmt(p.pieces) + "</b></span>" +
      '<span class="lm-d num">' + (prod ? fmtDate(prod) : "\u2014") + "</span>" +
      '<span class="lm-d num">' + (exp ? fmtDate(exp) : "\u2014") + "</span>" +
      "</div>";
  }
  function convNote(item) {
    /* removed on the owner's request: the numbers were fixed and wrong for items with other units */
    return "";
  }
  function qtyWords(item, qty) { return qtyEq(item, qty); }
  function qtyChips(item, qty) {
    var p = parts(item, qty);
    var cells = [
      { n: p.cartons, l: "كرتونة" },
      { n: p.boxes, l: "علبة" },
      { n: p.pieces, l: "قطعة" }
    ];
    return cells.map(function (c) {
      return '<div class="qty-unit"><b class="num">' + fmt(c.n) + "</b><span>" + c.l + "</span></div>";
    }).join("");
  }

  /* item states */
  function expiryLimits() {
    var e = (S.db && S.db.settings && S.db.settings.expiry) || [120, 90, 60, 30];
    var a = [0, 1, 2, 3].map(function (i) { var n = parseInt(e[i], 10); return isNaN(n) || n < 1 ? [120, 90, 60, 30][i] : n; });
    return a.sort(function (x, y) { return y - x; });
  }
  function expiryWarnDays() {
    var n = parseInt(S.db && S.db.settings && S.db.settings.expiryWarnDays, 10);
    return isNaN(n) || n < 1 ? 30 : n;
  }
  function expiryColor() {
    var c = S.db && S.db.settings && S.db.settings.expiryColor;
    return /^#[0-9A-Fa-f]{6}$/.test(c || "") ? c : "#C0313A";
  }
  /* حد التنبيه واحد للكل: أكبر حد في الإعدادات (120 يوم).
     الصنف يظهر في تنبيهات الانتهاء لو فاضل له الحد ده أو أقل، وكان فيه كمية أكبر من صفر */
  function expAlert(item) {
    var w = expiryLimits()[0];
    if (!item || !item.exp) return { alert: false, w: w, days: null };
    var d = daysLeft(item.exp);
    return { alert: d <= w && itemStock(item) > 0, w: w, days: d };
  }
  function expState(item) {
    /* صنف من غير تاريخ انتهاء: حالة عربية واضحة، مش NaN */
    if (!item || !item.exp) return { tone: "muted", label: "بدون تاريخ انتهاء", cls: "line", days: null };
    var d = daysLeft(item.exp);
    var T = expiryLimits();
    var W = expiryWarnDays();
    var lbl = "باقي " + dayWord(d);
    if (d < 0) return { tone: "red", label: "منتهي", cls: "dead", days: d };
    if (d <= W) return { tone: "orange", label: lbl, cls: "warn", days: d };
    if (d <= T[2]) return { tone: "orange", label: lbl, cls: "deep", days: d };
    if (d <= T[1]) return { tone: "orange", label: lbl, cls: "orange", days: d };
    if (d <= T[0]) return { tone: "green", label: lbl, cls: "lime", days: d };
    return { tone: "green", label: "سليم · " + dayWord(d), cls: "green", days: d };
  }
  /* عربي مظبوط: يوم / يومين / 3 أيام / 102 يوم */
  function dayWord(d) {
    var n = Math.abs(parseInt(d, 10) || 0);
    if (n === 1) return "يوم";
    if (n === 2) return "يومين";
    if (n >= 3 && n <= 10) return n + " أيام";
    return n + " يوم";
  }
  var __dtSeq = 0;
  function fmtDMY(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
  }
  function isoFromDMY(txt) {
    var t = String(txt || "").trim().replace(/[^0-9]/g, "/").replace(/\/+/g, "/");
    var p = t.split("/").filter(Boolean);
    if (p.length !== 3) return "";
    var d = parseInt(p[0], 10), mo = parseInt(p[1], 10), y = parseInt(p[2], 10);
    if (y < 100) y += 2000;
    if (!(d >= 1 && d <= 31) || !(mo >= 1 && mo <= 12) || y < 1900 || y > 2200) return "";
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return "";
    return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  /* dd/mm/yyyy text field + calendar button, while the real value stays ISO in a native date input */
  function dateField(attrs, value) {
    var id = "dt" + (++__dtSeq);
    return '<span class="dtf">' +
      '<input class="input num dtf-txt" type="text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/yyyy" value="' + (value ? fmtDMY(value) : "") + '" data-dt-txt="' + id + '">' +
      '<button type="button" class="dtf-cal" data-act="dt-open" data-dt="' + id + '" aria-label="تقويم">' + icon("calendar") + "</button>" +
      '<input class="dtf-native" id="' + id + '" type="date" value="' + esc(value || "") + '" ' + (attrs || "") + ">" +
      "</span>";
  }
  function expDate(item, full) {
    if (!item || !item.exp) return "—";
    var ex = expState(item);
    var tint = ex.cls === "warn" ? ' style="color:' + expiryColor() + '"' : "";
    return '<span class="xd xd-' + ex.cls + '"' + tint + "><i></i>" + (full ? fmtDate(item.exp) : fmtDateShort(item.exp)) + "</span>";
  }
  function stockState(item) {
    var q = itemStock(item);
    if (q === 0) return { cls: "red", label: "نفد" };
    if (q < item.min) return { cls: "orange", label: "قرب النفاد" };
    return { cls: "green", label: "متاح" };
  }

  /* categories */
  function cats(kind) {
    var list = S.db.categories || [];
    return list.filter(function (c) { return !kind || c.kind === kind; });
  }
  function catKind(name) {
    var c = (S.db.categories || []).filter(function (x) { return x.name === name; })[0];
    return c ? c.kind : "final";
  }
  function catName(c) { return typeof c === "string" ? c : c.name; }

  /* permissions */
  var SECTIONS = [["stock", "المخزون"], ["purchases", "الوارد"], ["sales", "الصادر"], ["accounting", "الحسابات"], ["settings", "الإعدادات"]];
  function secLevel(u, key) {
    if (!u) return "none";
    if (u.role === "owner") return "edit";
    var lvl = "none";
    if (u.sections) {
      var v = u.sections[key];
      lvl = v === "edit" ? "edit" : (v === "view" ? "view" : "none");
    } else {
      lvl = (u.perms || []).indexOf(key) > -1 ? "edit" : "none";
    }
    /* المحاسب عرض بس: مايقدرش يعدل ولا يضيف، بيفتح ويقرأ */
    if (u.role === "accountant" && lvl === "edit") return "view";
    return lvl;
  }
  function can(perm) { return secLevel(S.user, perm) !== "none"; }
  /* التقارير: المالك والمحاسب والإنتاج (قرار أستاذ محمد) — أمين المخزن مايشوفهاش */
  function canReports() {
    var u = S.user;
    if (!u) return false;
    if (u.role === "owner" || u.role === "accountant" || u.role === "production") return true;
    return secLevel(u, "accounting") !== "none";
  }
  function canEdit(perm) { return secLevel(S.user, perm) === "edit"; }
  function canWh(whId) {
    return !!S.user;
  }
  function defaultViewWhs(u) {
    var all = S.db.warehouses.map(function (w) { return w.id; });
    if (!u) return all;
    if (u.role === "keeper" || u.role === "whmgr") return u.homeWh ? [u.homeWh] : [];
    return all;
  }
  function visibleWarehouses() {
    var all = S.db.warehouses;
    if (!S.user) return all;
    if (S.user.role === "owner") return all;
    var ids = S.user.viewWhs || defaultViewWhs(S.user);
    return all.filter(function (w) { return ids.indexOf(w.id) > -1; });
  }
  /* the warehouse a user lands on: his own, else the first one he can see */
  function defaultWh() {
    var vis = visibleWarehouses();
    if (!vis.length) return null;
    var h = S.user && S.user.homeWh;
    var hit = h ? vis.filter(function (x) { return x.id === h; })[0] : null;
    if (hit) return hit;
    /* the owner opens on the plastic warehouse unless he chose another one */
    if (S.user && S.user.role === "owner") {
      var plast = vis.filter(function (x) { return x.id === "wplastic"; })[0];
      if (plast) return plast;
    }
    return vis[0];
  }
  /* writing is limited to the user's own warehouse */
  function canEditWh(whId) {
    if (!S.user || !whId) return false;
    if (S.user.role === "owner") return true;
    if (S.user.role === "accountant") return false;
    var list = S.user.editWhs || (S.user.homeWh ? [S.user.homeWh] : []);
    return list.indexOf(whId) > -1;
  }
  function editableWarehouses() {
    return S.db.warehouses.filter(function (w) { return canEditWh(w.id); });
  }

  /* ---------- language ---------- */
  var LANG_KEY = "makhzan_erp_lang";
  var LANG = "ar";
  try { LANG = localStorage.getItem(LANG_KEY) || "ar"; } catch (e) { LANG = "ar"; }
  try {
    var qlang = new URLSearchParams(location.search).get("lang");
    if (qlang === "en" || qlang === "ar") { LANG = qlang; localStorage.setItem(LANG_KEY, qlang); }
  } catch (e) {}
  var EN = {
    "لوحة التحكم": "Dashboard", "إدارة المخزون": "Inventory", "الحسابات": "Accounts", "الإعدادات": "Settings",
    "خروج": "Sign out", "المخازن": "Inventory", "الحركات": "Movements", "الرئيسية": "Home",
    "الأصناف": "Items", "مرتجعات": "Returns", "حركات": "Log", "هوالك": "Waste",
    "الإصدار": "Version", "تحديث": "Refresh", "بيتم التحديث…": "Refreshing…",
    "لو الشاشة مش بتظهر آخر نسخة، اضغط «تحديث» عشان يمسح الكاش وينزّل النسخة الجديدة.": "If the app is not showing the latest release, press Refresh to clear the cache and download the new one.",
    "منتج نهائي": "Finished goods", "مواد خام": "Raw materials", "إجمالي القطع": "Total pieces", "في المخزن": "In stock",
    "تنبيهات": "Alerts", "إجمالي الأصناف": "Total items", "أصناف محتاجة متابعة": "Items to watch",
    "هوالك آخر 30 يوم": "Waste, last 30 days", "تقارير سريعة": "Quick reports", "مستندات الصادر": "Supply invoices",
    "مستندات الوارد": "Issue notes", "المرتجعات": "Returns", "الهوالك": "Waste", "أقرب أصناف للانتهاء": "Nearest expiry",
    "آخر الحركات": "Recent movements", "تنبيهات المخزون": "Stock alerts", "الكل": "All", "صنف جديد": "New item",
    "طباعة": "Print", "تعديل": "Edit", "وارد": "In", "صادر": "Out", "الباركود": "Barcode", "كود الصنف": "Item code",
    "اسم الصنف": "Item name", "الكمية بالقطعة": "Quantity (pieces)", "تاريخ الإنتاج": "Production date",
    "تاريخ الانتهاء": "Expiry date", "المخزن": "Inventory", "الحالة": "Status", "الوحدات": "Units", "الإنتاج": "Production",
    "الانتهاء": "Expiry", "الصنف": "Item", "كرتونة": "Carton", "علبة": "Box", "قطعة": "Piece", "سليم": "OK",
    "قرب النفاد": "Low stock", "نفد": "Out of stock", "منتهي": "Expired", "مرتجع موردين": "Supplier return",
    "مرتجع عملاء": "Customer return", "تسجيل هوالك": "Record waste", "عدد الحركات": "Movements",
    "آخر حركة": "Last movement", "الأرصدة": "Balances", "سجل المرتجعات": "Returns log", "سجل الهوالك": "Waste log",
    "المستخدمون": "Users", "العرض والطباعة": "Display & printing", "نسخ احتياطي": "Backup",
    "اسم المستخدم": "Username", "كلمة المرور": "Password", "الدور": "Role", "حفظ": "Save", "إلغاء": "Cancel",
    "بحث": "Search", "مشتريات المخزن": "Inventory purchases", "مبيعات المخزن": "Inventory sales",
    "مرتجعات المخزن": "Inventory returns", "سجل حركات المخزن": "Inventory movement log", "هوالك المخزن": "Inventory waste",
    "توريد جديد": "New supply", "صادر جديد": "New issue", "مرتجع جديد": "New return", "لوحة": "Board",
    "دخول": "Sign in", "الكمية": "Qty", "المخزون": "Stock", "العميل": "Customer",
    "المورد": "Supplier", "التاريخ": "Date", "الأصناف": "Items", "الإجمالي": "Total", "النوع": "Type",
    "التصنيف": "Category", "الوحدات والتحويل": "Units & conversion", "بيانات الصنف": "Item details",
    "حركة الصنف": "Item movements", "حد الطلب": "Reorder point", "العلبة": "Box", "الكرتونة": "Carton",
    "الكمية الحالية": "Current quantity", "الباقي للانتهاء": "Days left", "حفظ الصنف": "Save item",
    "رصيد افتتاحي": "Opening balance", "تسجيل مستند صادر": "New supply invoice", "تسجيل صادر": "New issue note",
    "تسجيل مرتجع": "New return", "رجوع": "Back", "الكل": "All", "عملية": "operations", "حركة": "movements",
    "مفيش حركات": "No movements", "قطعة دخلت": "pieces in", "قطعة خرجت": "pieces out", "الصافي": "Net",
    "مرتجع من عملاء": "From customers", "مرتجع لموردين": "To suppliers", "عدد المرتجعات": "Returns",
    "عدد العمليات": "Operations", "آخر 30 يوم": "Last 30 days", "متوسط العملية": "Average", "أكثر مخزن": "Top warehouse",
    "نظرة سريعة على المخازن": "A quick look at the inventories", "دخول المالك أو حساب المخزن أو الإنتاج": "Owner, warehouse or production login",
    "اسم المستخدم أو كلمة المرور غلط": "Wrong username or password", "أهلاً أ/ محمد كمال": "Welcome, Mohamed Kamal",
    "وارد جديد": "New supply", "صادر جديد": "New issue", "كل الأرقام بالقطعة": "All numbers in pieces", "مخازن": "warehouses",
    "الصفحة مش متاحة لحسابك": "Not available for your account", "رجوع للوحة التحكم": "Back to dashboard",
    "الموردون والعملاء": "Suppliers & Customers",
    "الموردون": "Suppliers",
    "الموردين": "Suppliers",
    "العملاء": "Customers",
    "العميل / المورد": "Customer / Supplier",
    "المورد": "Supplier",
    "العميل": "Customer",
    "المخازن 0": "Inventory 0",
    "المخزن الافتراضي": "Default inventory",
    "المخزن المستلم": "Receiving inventory",
    "اسم المخزن": "Inventory name",
    "إضافة مخزن": "Add inventory",
    "حسب المخزن": "By inventory",
    "صادر المخزن": "Inventory issue",
    "وارد المخزن": "Inventory receipt",
    "في المخازن دلوقتي": "In inventory now",
    "قطعة في المخزن": "pieces in inventory",
    "خصم من المخزن": "Issue from inventory",
    "تحويل للمخزن": "Transfer to inventory",
    "كل المخازن · يعدل": "All inventories · edit",
    "الخارج من المخازن": "Out of inventory",
    "الداخل للمخازن": "Into inventory",
    "التقارير": "Reports",
    "التحويلات": "Transfers",
    "تحويلات": "Transfers",
    "تحويلات الإنتاج": "Production transfers",
    "الجرد": "Stock count",
    "تسوية جرد": "Stock count adjustment",
    "تسويات الجرد": "Stock count adjustments",
    "تصفير الجرد": "Reset count",
    "تصفير الكميات": "Reset quantities",
    "الحالة والتنبيه": "Status and alert",
    "التنبيه واللون": "Alert and colour",
    "التنبيه يبدأ قبل الانتهاء بـ": "Alert starts before expiry by",
    "لون تاريخ الانتهاء": "Expiry date colour",
    "تواريخ الصلاحية": "Expiry dates",
    "حدود الصلاحية": "Expiry limits",
    "قرب الانتهاء": "Expiring soon",
    "البيانات محفوظة على الجهاز ده. النسخة الاحتياطية بتنزّل ملف تقدر ترجعه في أي وقت.": "The data is saved on this device. A backup downloads a file you can restore at any time.",
    "النسخة الاحتياطية": "Backup",
    "نسخة احتياطية": "Backup",
    "تنزيل نسخة": "Download a copy",
    "استرجاع نسخة": "Restore a copy",
    "إرجاع البيانات التجريبية": "Restore demo data",
    "إصدار النظام": "System version",
    "تحديث النظام": "Update the system",
    "إضافة": "Add",
    "إضافة صنف": "Add item",
    "إضافة مورد": "Add supplier",
    "حذف": "Delete",
    "عرض": "View",
    "القائمة": "List",
    "إلى": "To",
    "من": "From",
    "إلى تاريخ": "To date",
    "من تاريخ": "From date",
    "تقويم": "Calendar",
    "إجمالي": "Total",
    "إنتاج": "Production",
    "الإنتاج 0": "Production 0",
    "الإنتاج والانتهاء": "Production & expiry",
    "ابحث بالاسم أو التليفون": "Search by name or phone",
    "ابحث بالاسم أو الكود أو الباركود": "Search by name, code or barcode",
    "اختار الصنف": "Choose item",
    "الصنف بالاسم أو الباركود": "Item by name or barcode",
    "اكتب الاسم أو امسح الباركود": "Type the name or scan the barcode",
    "اسم المؤسسة والترويسة": "Company name and header",
    "السبب": "Reason",
    "الفئة": "Group",
    "كل الفئات": "All groups",
    "الكمية بالقطع": "Quantity in pieces",
    "الكود": "Code",
    "كود الفاتورة": "Invoice code",
    "تاريخ الفاتورة": "Invoice date",
    "المالك · كل الصلاحيات": "Owner · all permissions",
    "المبيعات · يعدل": "Sales · edit",
    "المشتريات · يعدل": "Purchases · edit",
    "المخزون · يعدل": "Stock · edit",
    "الحسابات · يعدل": "Accounts · edit",
    "كل الأقسام · يعدل": "All sections · edit",
    "المحاسب": "Accountant",
    "محاسب": "Accountant",
    "أمين مخزن": "Storekeeper",
    "المستخدم": "User",
    "مستخدم جديد": "New user",
    "المستخدمون والصلاحيات": "Users & permissions",
    "المستخدمين والصلاحيات والعرض والطباعة": "Users, permissions, display & printing",
    "بالأيام": "In days",
    "بيتحفظ تلقائي": "Saves automatically",
    "تسجيل مستند وارد": "New issue note",
    "تسجيل مرتجع للمورد": "New supplier return",
    "تسجيل مرتجع من عميل": "New customer return",
    "تصدير إكسل": "Export Excel",
    "حركة مخزنية": "Stock movement",
    "حفظ فقط": "Save only",
    "حفظ وطباعة": "Save & print",
    "خطوط التوقيع": "Signature lines",
    "سجل التغييرات": "Change log",
    "سجل الحركات": "Movement log",
    "ضيف أصناف من شاشة الإنتاج الأول": "Add items from the Production screen first",
    "طباعة PDF": "Print PDF",
    "قرب النفاد أو نفدت": "Low or out of stock",
    "كارت الصنف في القائمة": "Item card in the list",
    "كرتونة · علبة · قطعة": "Carton · Box · Piece",
    "كسر / تلف / رطوبة": "Breakage / damage / moisture",
    "كل الأصناف": "All items",
    "لغة التطبيق": "App language",
    "متزامن": "Synced",
    "محتاجة متابعة": "Need attention",
    "مرتجع": "Return",
    "مسح الفلاتر": "Clear filters",
    "مفيش": "None",
    "مفيش تحويلات لسه": "No transfers yet",
    "مفيش حركات على الصنف": "No movements for this item",
    "مفيش حركات في الفترة دي": "No movements in this period",
    "مفيش حركات في المخزن ده": "No movements in this inventory",
    "مفيش رصيد عند الإنتاج للتحويل": "No production balance to transfer",
    "ملاحظة": "Note",
    "ملاحظة على الحركة (اختياري)": "Movement note (optional)",
    "نظرة عامة": "Overview",
    "نواقص": "Shortages",
    "نوع العملية": "Operation type",
    "ورقة الطباعة": "Print sheet",
    "يتحدد عند الحفظ": "Set on save",
    "يوم": "day",
    "أصناف": "Items",
    "صنف": "Item",
    "أهلاً": "Welcome",
    "أ/ محمد كمال": "Mr. Mohamed Kamal",
    "العربية": "Arabic",
    "نظام المخازن والحسابات": "Inventory & Accounts System",
    "جلاسبي فارما": "Glassby Pharma",
    "جلاسبي فارما · نظام المخازن والحسابات": "Glassby Pharma · Inventory & Accounts System",
    "يشوف: مفيش": "View: none",
    "يعدل: مفيش": "Edit: none",
    "يعدل: الإنتاج": "Edit: Production",
    "يعدل: مخزن الـ5000": "Edit: 5000 inventory",
    "يعدل: مخزن جلاسبي": "Edit: Glassby inventory",
    "تم الاستلام": "Received",
    "تم الرفض": "Rejected",
    "منتظر": "Pending",
    "أنت كمالك بتحدد مين يشوف إيه: كل مستخدم بياخد أقسام ومخازن محددة. أمين المخزن بيشوف مخزنه بس، والباقي زي ما تحدد.": "As the owner you decide who sees what: each user gets specific sections and inventories. A storekeeper sees only his own inventory; the rest is up to you.",
    "أي صنف باقي له 30 يوم أو أقل يظهر تاريخه باللون اللي تختاره.": "Any item with 30 days or less left shows its date in the colour you pick.",
    "دي إعدادات للعرض والطباعة بس، مش بتأثر على البيانات. أي حقل تشيله بيختفي من الشاشة أو من الورق.": "These settings affect display and printing only, not the data. Any field you remove disappears from the screen or the paper.",
    "+ صنف جديد": "+ New item",
    "+ عميل جديد": "+ New customer",
    "+ مورد جديد": "+ New supplier",
    "التالي": "Next",
    "السابق": "Previous",
    "بيانات": "Data",
    "أنت كمالك بتحدد مين يشوف إيه: كل مستخدم بياخد أقسام ومخازن محددة. أمين المخزن بيشوف مخزنه بس، والباقي زي ما تحدد": "As the owner you decide who sees what: each user gets specific sections and inventories. A storekeeper sees only his own inventory; the rest is up to you",
    "الخميس": "Thursday",
    "الأحد": "Sunday",
    "الاثنين": "Monday",
    "الثلاثاء": "Tuesday",
    "الأربعاء": "Wednesday",
    "الجمعة": "Friday",
    "السبت": "Saturday"
  };
  var EN_PATTERNS = [
    [/^([\d,]+) تنبيه$/, "$1 alerts"],
    [/^([\d,]+) مخازن$/, "$1 inventories"],
    [/^([\d,]+) يوم$/, "$1 days"],
    [/^([\d,]+) علبة = ([\d,]+) قطعة$/, "$1 boxes = $2 pieces"],
    [/^([\d,]+) منتج نهائي · ([\d,]+) مواد خام · ([\d,]+) في الإنتاج$/, "$1 finished · $2 raw · $3 in production"],
    [/^WH-([A-Z0-9]+) · ([\d,]+) صنف$/, "WH-$1 · $2 items"],
    [/^انتهاء ([\d,]+) · نفاد ([\d,]+)$/, "Expired $1 · out $2"],
    [/^في ([\d,]+) مخازن \+ الإنتاج$/, "in $1 inventories + Production"],
    [/^آخر ([\d,]+) يوم · كل الأرقام بالقطعة$/, "Last $1 days · all numbers in pieces"],
    [/^([\d,]+) قطعة في المخزن$/, "$1 pieces in inventory"],
    [/^([\d,]+) إذن$/, "$1 notes"],
    [/^([\d,]+) تسجيل$/, "$1 entries"],
    [/^([\d,]+) تسوية$/, "$1 adjustments"],
    [/^([\d,]+) فاتورة$/, "$1 invoices"],
    [/^([\d,]+) مرتجع$/, "$1 returns"],
    [/^([\d,]+) منتظر موافقة$/, "$1 pending approval"],
    [/^([\d,]+) قطعة اتعّدلت$/, "$1 pieces adjusted"],
    [/^في ([\d,]+) مخازن$/, "in $1 warehouses"],
    [/^([\d,]+) منتج نهائي · ([\d,]+) مواد خام$/, "$1 finished · $2 raw"],
    [/^باقي ([\d,]+) يوم$/, "$1 days left"],
    [/^سليم · ([\d,]+) يوم$/, "OK · $1 days"],
    [/^([\d,]+) صنف$/, "$1 items"],
    [/^([\d,]+) قطعة$/, "$1 pieces"],
    [/^([\d,]+) عملية$/, "$1 operations"],
    [/^([\d,]+) حركة$/, "$1 movements"],
    [/^([\d,]+) قطعة دخلت$/, "$1 pieces in"],
    [/^([\d,]+) قطعة خرجت$/, "$1 pieces out"]
  ];
  function tr(str) {
    if (LANG !== "en") return str;
    var hit = EN[str];
    if (hit) return hit;
    for (var i = 0; i < EN_PATTERNS.length; i++) if (EN_PATTERNS[i][0].test(str)) return str.replace(EN_PATTERNS[i][0], EN_PATTERNS[i][1]);
    return str;
  }
  function applyLang() {
    var en = LANG === "en";
    document.documentElement.lang = en ? "en" : "ar";
    document.documentElement.dir = en ? "ltr" : "rtl";
    if (!en) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node, list = [];
    while ((node = walker.nextNode())) list.push(node);
    list.forEach(function (n) {
      var t = n.nodeValue.trim();
      if (!t) return;
      var out = tr(t);
      if (out !== t) n.nodeValue = n.nodeValue.replace(t, out);
    });
    document.querySelectorAll("[placeholder]").forEach(function (el) {
      var p = el.getAttribute("placeholder");
      var out = tr(p);
      if (out !== p) el.setAttribute("placeholder", out);
    });
    document.querySelectorAll("[aria-label]").forEach(function (el) {
      var p = el.getAttribute("aria-label");
      var out = tr(p);
      if (out !== p) el.setAttribute("aria-label", out);
    });
  }
  function setLang(l) {
    LANG = l === "en" ? "en" : "ar";
    try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {}
    render();
  }
  function toggleLang() { setLang(LANG === "en" ? "ar" : "en"); }

  /* ---------- icons ---------- */
  var ICONS = {
    refresh: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5v5h-5"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9.5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 16.5 9 5 9-5"/>',
    box: '<path d="M21 8.5 12 3.5 3 8.5v7l9 5 9-5v-7Z"/><path d="m3 8.5 9 5 9-5"/><path d="M12 13.5v7"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h2.6l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.7a1.6 1.6 0 0 0 1.6-1.3L21 7.5H6"/>',
    wallet: '<path d="M20 8.5V6.8a1.8 1.8 0 0 0-1.8-1.8H5.5A2.5 2.5 0 0 0 3 7.5v9A2.5 2.5 0 0 0 5.5 19h13a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18.5 9H6"/><circle cx="16.5" cy="13.5" r="1.1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    users: '<path d="M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H6.4A3.4 3.4 0 0 0 3 18.4V20"/><circle cx="9.5" cy="8" r="3.4"/><path d="M21 20v-1.6a3.4 3.4 0 0 0-2.6-3.3"/><path d="M15.5 4.8a3.4 3.4 0 0 1 0 6.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    truck: '<path d="M3 6.5h11v10H3z"/><path d="M14 9.5h4l3 3v4h-7z"/><circle cx="7" cy="18.5" r="1.6"/><circle cx="17.5" cy="18.5" r="1.6"/>',
    receipt: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    alert: '<path d="M10.3 4.3 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4.5 19.5h15"/>',
    upload: '<path d="M12 19V8"/><path d="m7.5 12 4.5-4.5L16.5 12"/><path d="M4.5 4.5h15"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    building: '<path d="M4 21V6a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v15"/><path d="M15 10h4a1 1 0 0 1 1 1v10"/><path d="M8 9h3M8 13h3M8 17h3M2.5 21h19"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    in: '<path d="M12 3.5v12"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4.5 20.5h15"/>',
    out: '<path d="M12 20.5v-12"/><path d="m7.5 13 4.5-4.5L16.5 13"/><path d="M4.5 3.5h15"/>',
    ret: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    damage: '<path d="M12 3.5 3.5 20.5h17z"/><path d="M12 9.5v5"/><path d="M12 17.5h.01"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.8h.01"/>',
    logout: '<path d="M9 20H5.5A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4H9"/><path d="M15.5 8 20 12l-4.5 4"/><path d="M20 12H9"/>',
    barcode: '<path d="M4 5v14M7.5 5v14M11 5v10M14.5 5v14M18 5v10M20.5 5v14"/>',
    carton: '<path d="M3.5 7.5h17v11.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M3.5 7.5 6 3.5h12l2.5 4"/><path d="M12 3.5v17"/>',
    boxSmall: '<path d="M20 8.2 12 4 4 8.2v7.6L12 20l8-4.2z"/><path d="m4 8.2 8 4.2 8-4.2"/><path d="M12 12.4V20"/>',
    piece: '<path d="m12 5.5 6 3v7l-6 3-6-3v-7z"/><path d="m6 8.5 6 3 6-3"/><path d="M12 11.5v7"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-2.5Z"/><path d="m9 12 2 2 4-4"/>'
  };
  function icon(name, cls) {
    var p = ICONS[name] || ICONS.box;
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>";
  }

  /* ---------- toast / modal ---------- */
  function toast(msg, tone) {
    var wrap = $(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    var el = document.createElement("div");
    el.className = "toast " + (tone || "");
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.transition = "opacity .25s ease, transform .25s ease";
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      setTimeout(function () { el.remove(); }, 260);
    }, 2600);
  }

  var modalState = null;
  function openModal(opts) {
    modalState = opts;
    var root = document.getElementById("modal-root");
    root.innerHTML =
      '<div class="overlay" data-act="modal-overlay">' +
        '<div class="modal" role="dialog" aria-modal="true">' +
          '<div class="modal-head"><h2>' + opts.title + '</h2><button class="x-btn" data-act="modal-close" aria-label="إغلاق">' + icon("x") + "</button></div>" +
          '<div class="modal-body">' + opts.body + "</div>" +
          (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "") +
        "</div>" +
      "</div>";
    document.body.style.overflow = "hidden";
    if (opts.after) opts.after();
  }
  function closeModal() {
    document.getElementById("modal-root").innerHTML = "";
    document.body.style.overflow = "";
    modalState = null;
  }
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      openModal({
        title: opts.title || "تأكيد",
        body: '<p style="font-size:13.5px;line-height:1.7;color:var(--ink-2)">' + opts.text + "</p>",
        footer:
          '<button class="btn danger" data-act="confirm-yes">' + (opts.ok || "تأكيد") + "</button>" +
          '<button class="btn ghost" data-act="confirm-no">إلغاء</button>' +
          '<div class="spacer"></div>',
        after: function () {
          $('[data-act="confirm-yes"]').onclick = function () { closeModal(); resolve(true); };
          $('[data-act="confirm-no"]').onclick = function () { closeModal(); resolve(false); };
        }
      });
    });
  }

  /* ---------- filters (dates / item / category) ---------- */
  S.ui.flt = S.ui.flt || { from: "", to: "", cat: "", item: "", kind: "all" };
  try { S.ui.itemsView = localStorage.getItem("makhzan_items_view") || "list"; } catch (e) { S.ui.itemsView = "list"; }
  S.ui.q = "";
  if (!S.ui.flt.kind) S.ui.flt.kind = "all";
  S.ui.repWh = S.ui.repWh || "all";
  function kindPass(i) { var k = S.ui.flt.kind || "all"; return k === "all" || (i && (i.kind || "final") === k); }
  function lineKind(l) { var it = itemById(l.item); return it ? (it.kind || "final") : "final"; }
  function docQty(d) {
    var sg = docMeta(d.type).sign;
    return d.lines.reduce(function (s, l) {
      if (!kindPass({ kind: lineKind(l) })) return s;
      var x = (d.type === "adjust" && l.dir) ? l.dir : sg;
      return s + x * l.qty;
    }, 0);
  }
  function docAnyKind(d) { return d.lines.some(function (l) { return kindPass({ kind: lineKind(l) }); }); }
  function fltActive() { var f = S.ui.flt; return !!(f.from || f.to || f.cat || f.item || (f.stock && f.stock !== "all")); }
  function stockFilterGet() { return (S.ui.flt && S.ui.flt.stock) || "all"; }
  function stockPass(i) {
    var st = stockFilterGet();
    if (st === "all") return true;
    var q = itemStock(i);
    return st === "zero" ? q <= 0 : q > 0;
  }
  function docPass(d) {
    var f = S.ui.flt;
    if (f.from && d.date < f.from) return false;
    if (f.to && d.date > f.to) return false;
    if (f.party && d.party !== f.party) return false;
    if ((f.kind || "all") !== "all" && !docAnyKind(d)) return false;
    if (f.cat || f.item) {
      return d.lines.some(function (l) {
        var it = itemById(l.item);
        if (!it) return false;
        if (f.item && it.id !== f.item) return false;
        if (f.cat && it.cat !== f.cat) return false;
        return true;
      });
    }
    return true;
  }
  /* the categories the list offers: these seven, and nothing else */
  /* أسماء الفئات نضيفة: القهوة والبن فئة واحدة، ومفيش «فقط» ولا بادئة «مواد خام / منتج نهائي» */
  var CAT_FILTERS = ["شيكولاتة", "جيلي", "قهوة / بن", "مياه", "مستلزمات", "مواد خام", "منتج نهائي"];
  function catPass(i, c) {
    if (!c) return true;
    var cat = String(i.cat || ""), nm = String(i.name || "");
    if (c === "مواد خام" || c === "مواد خام فقط") return (i.kind || "final") === "raw";
    if (c === "منتج نهائي" || c === "منتج نهائي فقط") return (i.kind || "final") !== "raw";
    if (c === "مستلزمات" || c === "مستلزمات فقط") return /مسلتزمات|مستلزمات/.test(cat);
    if (c === "قهوة / بن") return /قهوة|(^|[\s/])بن([\s/]|$)/.test(cat) || /قهوة|(^|\s)بن(\s|$)/.test(nm);
    if (c === "مياه") return /مياه|مياة/.test(cat) || /مياه|مياة/.test(nm);
    return cat.indexOf(c) >= 0 || nm.indexOf(c) >= 0;
  }
  function itemPass(i) {
    var f = S.ui.flt;
    if (!kindPass(i)) return false;
    if (f.cat && !catPass(i, f.cat)) return false;
    if (f.item && i.id !== f.item) return false;
    if (f.from && i.exp < f.from) return false;
    if (f.to && i.exp > f.to) return false;
    return true;
  }
  /* a compact filter row that sits in the sticky header of the items list */
  function filterBarCompact(whId, kind) {
    var f = S.ui.flt;
    function opt(v, l, cur) { return '<option value="' + esc(v) + '"' + (cur === v ? " selected" : "") + ">" + esc(l) + "</option>"; }
    /* the box keeps what was typed: the live search stores it in S.ui.q, so a re-render never empties it */
    var curQ = warehouseQuery();
    return '<div class="flt-compact">' +
      '<select class="flt-sel" data-chg="flt" data-k="stock" title="الرصيد">' +
        opt("all", "الكل", stockFilterGet()) + opt("has", "رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet()) + "</select>" +
      '<select class="flt-sel" data-chg="flt" data-k="cat" title="الفئة">' +
        opt("", "كل الفئات", f.cat) + CAT_FILTERS.map(function (c) { return opt(c, c, f.cat); }).join("") + "</select>" +
      '<form class="search-mini" data-form="wh-search" data-wh="' + esc(whId) + '" data-kind="' + esc(kind || "final") + '">' + icon("search") +
        '<input class="input" name="q" placeholder="الصنف أو الكود أو الباركود" autocomplete="off" value="' + esc(curQ) + '"></form>' +
      '<input class="flt-dt" type="date" data-chg="flt" data-k="from" value="' + esc(f.from || "") + '" title="من">' +
      '<input class="flt-dt" type="date" data-chg="flt" data-k="to" value="' + esc(f.to || "") + '" title="إلى">' +
      "</div>";
  }
  function searchText(value) {
    return String(value == null ? "" : value).trim().toLowerCase().replace(/[٠-٩۰-۹]/g, function (d) {
      return String(d.charCodeAt(0) - (d <= "٩" ? 1632 : 1776));
    }).replace(/\s+/g, " ");
  }
  function findItems(items, query) {
    var q = searchText(query);
    if (!q) return { kind: "all", items: items };
    var matched = items.filter(function (it) { return searchText(it.barcode) === q; });
    var numeric = /^[0-9]+$/.test(q);
    function longerBarcode(it) {
      var barcode = searchText(it.barcode);
      return barcode.length > q.length && barcode.indexOf(q) === 0;
    }
    if (matched.length) {
      var longer = numeric ? items.filter(longerBarcode) : [];
      return { kind: "barcode", items: matched.concat(longer), exact: matched };
    }
    matched = items.filter(function (it) { return searchText(it.code) === q; });
    if (numeric) return { kind: "partial-id", items: matched.concat(items.filter(function (it) {
      var code = searchText(it.code);
      return code !== q && (longerBarcode(it) || code.indexOf(q) === 0);
    })) };
    if (matched.length) return { kind: "code", items: matched };
    matched = items.filter(function (it) { return searchText(it.name) === q; });
    if (matched.length) return { kind: "name-exact", items: matched };
    return { kind: "name", items: items.filter(function (it) { return searchText(it.name).indexOf(q) !== -1; }) };
  }
  function itemPicksFor(whId, q) {
    if (!String(q || "").trim()) return [];
    return findItems(whId ? whItems(whId) : (S.db.items || []), q).items.slice(0, 8);
  }
  function pickListHtml(picks, q) {
    if (!picks || !picks.length) return String(q || "").trim() ? '<div class="ip-list"><div class="ip-none">\u0645\u0641\u064a\u0634 \u0635\u0646\u0641 \u0628\u0627\u0644\u0643\u0648\u062f \u0623\u0648 \u0627\u0644\u0627\u0633\u0645 \u062f\u0647</div></div>' : "";
    return '<div class="ip-list">' + picks.map(function (i) {
      return '<button type="button" class="ip-row" data-act="pick-item" data-id="' + esc(i.id) + '"><span class="ip-nm">' + esc(i.name) + '</span><span class="ip-cd num">' + esc(i.code || i.barcode || "") + "</span></button>";
    }).join("") + "</div>";
  }
  function filterBar(whId, withKind, withStock, withParty) {
    var f = S.ui.flt;
    var its = whId ? whItems(whId) : S.db.items;
    /* the list's categories come from the items themselves first, then the saved category list:
       a category that no item carries would only ever filter down to an empty list */
    var catNames = (function () {
      var seen = {}, out = [], have = {};
      (its || []).forEach(function (i) { have[i.cat || "غير مصنف"] = 1; });
      var anyItems = (its || []).length > 0;
      /* a saved category that no item in this warehouse carries is left out:
         choosing it could only ever show an empty list */
      (S.db.categories || []).forEach(function (c) {
        var n = catName(c);
        if (n && !seen[n] && (!anyItems || have[n])) { seen[n] = 1; out.push(n); }
      });
      (its || []).forEach(function (i) { var n = i.cat || "غير مصنف"; if (!seen[n]) { seen[n] = 1; out.push(n); } });
      return out;
    })();
    function opt(v, l, cur) { return '<option value="' + esc(v) + '"' + (cur === v ? " selected" : "") + ">" + esc(l) + "</option>"; }
    /* الصنف: خانة بحث بالكود أو الاسم بدل قائمة طويلة */
    var curItem = f.item ? (its.filter(function (i) { return i.id === f.item; })[0] || null) : null;
    var typed = (S.ui.itemQ != null && S.ui.itemQ !== "") ? S.ui.itemQ : (curItem ? curItem.name : "");
    var pickQ = String(S.ui.itemQ || "").trim();
    var picks = curItem ? [] : itemPicksFor(whId, pickQ);
    var pickHtml = '<div class="item-pick" data-wh="' + esc(whId || "") + '">' +
      '<span class="ip-ico">' + icon("search") + "</span>" +
      '<input class="input" data-itemq="1" dir="auto" autocomplete="off" placeholder="اكتب كود أو اسم الصنف" value="' + esc(typed) + '">' +
      (curItem ? '<button type="button" class="ip-x" data-act="item-clear" title="مسح">' + icon("x") + "</button>" : "") +
      (curItem ? "" : pickListHtml(picks, pickQ)) +
      "</div>";
    return '<div class="flt-bar">' +
      (withKind && !withParty ? '<label class="flt"><span>النوع</span><select class="select" data-chg="flt" data-k="kind">' +
        opt("all", "الكل", S.ui.flt.kind || "all") + opt("final", "منتج نهائي", S.ui.flt.kind) + opt("raw", "مواد خام", S.ui.flt.kind) + "</select></label>" : "") +
      (withStock && !withParty ? '<label class="flt"><span>الرصيد</span><select class="select" data-chg="flt" data-k="stock">' +
        opt("all", "الكل", stockFilterGet()) + opt("has", "رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet()) + "</select></label>" : "") +
      '<label class="flt"><span>من</span>' + dateField('data-chg="flt" data-k="from"', f.from) + "</label>" +
      '<label class="flt"><span>إلى</span>' + dateField('data-chg="flt" data-k="to"', f.to) + "</label>" +
      (withParty ? (function () {
        /* المستندات بتتفلتر بالطرف مش بالفئة: الوارد بالموردين بس، والصادر بالعملاء بس */
        var kindP = typeof withParty === "string" ? withParty : "both";
        var all = [];
        if (kindP === "supplier" || kindP === "both") all = all.concat((S.db.suppliers || []).map(function (p) { return { id: p.id, name: p.name, k: "مورد" }; }));
        if (kindP === "customer" || kindP === "both") all = all.concat((S.db.customers || []).map(function (p) { return { id: p.id, name: p.name, k: "عميل" }; }));
        all.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); });
        var lbl = kindP === "supplier" ? "المورد" : kindP === "customer" ? "العميل" : "المورد / العميل";
        return '<label class="flt"><span>' + lbl + '</span><select class="select" data-chg="flt" data-k="party">' +
          opt("", "كل " + (kindP === "supplier" ? "الموردين" : kindP === "customer" ? "العملاء" : "الأطراف"), f.party) +
          all.map(function (p) { return opt(p.id, p.name + (kindP === "both" ? " · " + p.k : ""), f.party); }).join("") + "</select></label>";
      })() : "") +
      (withParty ? "" : '<label class="flt"><span>الفئة</span><select class="select" data-chg="flt" data-k="cat">' + opt("", "كل الفئات", f.cat) + catNames.map(function (c) { return opt(c, c, f.cat); }).join("") + "</select></label>" +
      '<label class="flt flt-pick"><span>الصنف</span>' + pickHtml + "</label>") +
      "</div>";
  }
  function warehouseQuery() { return S.ui.qHash === location.hash ? S.ui.q : (route().q.q || ""); }
  var _qTimer = null;
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches('.search-mini input[name="q"]')) return;
    clearTimeout(_qTimer);
    var v = t.value;
    if (!v.trim() && route().q.q) {
      var hash = location.hash.replace(/([?&])q=[^&]*&?/, function (m, prefix) { return /&$/.test(m) ? prefix : ""; });
      history.replaceState(history.state, "", hash);
    }
    S.ui.q = v; S.ui.qHash = location.hash;
    var h = location.hash;
    _qTimer = setTimeout(function () {
      if (location.hash !== h) return;
      keepScroll = true;
      render();
      var el = document.querySelector('.search-mini input[name="q"]');
      if (el) { try { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } catch (e2) {} }
    }, 220);
  });
  var _iqTimer = null;
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches("[data-itemq]")) return;
    clearTimeout(_iqTimer);
    var v = t.value;
    _iqTimer = setTimeout(function () {
      S.ui.itemQ = v;
      if (!t.isConnected) return;
      if (S.ui.flt.item) {
        S.ui.flt.item = ""; keepScroll = true; render();
        var field = document.querySelector("[data-itemq]");
        if (field) { field.focus(); field.setSelectionRange(v.length, v.length); }
        return;
      }
      /* تحديث قائمة الاقتراحات بس، من غير إعادة رسم الصفحة كلها */
      var host = document.querySelector(".item-pick");
      if (!host) { keepScroll = true; render(); return; }
      var oldList = host.querySelector(".ip-list");
      if (oldList && oldList.parentNode) oldList.parentNode.removeChild(oldList);
      var html2 = pickListHtml(itemPicksFor(host.getAttribute("data-wh") || "", v), v);
      if (html2) host.insertAdjacentHTML("beforeend", html2);
      try { t.focus(); } catch (e3) {}
    }, 140);
  });
  document.addEventListener("change", function (e) {
    var t = e.target.closest ? e.target.closest("[data-chg=\"flt\"]") : null;
    if (!t) return;
    var k = t.getAttribute("data-k");
    S.ui.flt[k] = t.value;
    keepScroll = true; render();
    if (k === "from" && t.value) ensureDocsBack(t.value);
  });

  /* the app opens with the recent movements only; asking for an older range fetches just that range */
  function ensureDocsBack(fromISO) {
    if (!window.CloudSync || !CloudSync.ensureDocs) return;
    var have = CloudSync.docsFrom ? CloudSync.docsFrom() : "";
    if (!have || fromISO >= have) return;
    CloudSync.ensureDocs(fromISO, function (ok) { if (ok) { invalidate(); render(); } });
  }

  /* screens that show totals across all time call this first: it fills in the older movements once */
  function needAllDocs() {
    if (!window.CloudSync || !CloudSync.ensureAllDocs) return false;
    var have = CloudSync.docsFrom ? CloudSync.docsFrom() : "";
    if (have && have <= "1971-01-01") return false;
    CloudSync.ensureAllDocs(function (ok) { if (ok) { invalidate(); render(); } });
    return true;
  }
  var keepScroll = false, backFlag = false, scrollMem = {};
  window.addEventListener("scroll", function () { scrollMem[location.hash] = window.pageYOffset; }, { passive: true });

  /* ---------- routing ---------- */
  function route() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    var parts = h.split("?")[0].split("/").filter(Boolean);
    var q = {};
    var qs = h.split("?")[1];
    if (qs) qs.split("&").forEach(function (kv) { var p = kv.split("="); q[p[0]] = decodeURIComponent(p[1] || ""); });
    return { parts: parts, q: q, name: parts[0] || "home", id: parts[1] || "", tab: parts[1] || "" };
  }
  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* ---------- nav ---------- */
  function navItem(href, ico, label, active, badge) {
    return '<a class="nav-item' + (active ? " active" : "") + '" href="' + href + '" data-nav>' +
      '<span class="ico">' + icon(ico) + "</span><span>" + label + "</span>" +
      (badge ? '<span class="badge num">' + badge + "</span>" : "") + "</a>";
  }
  function navGroup(key, ico, label, children, activeChild) {
    var open = S.ui.groupOpen[key] === true;
    var dot = key === "stock" ? '<span class="dot" style="background:#C2410C"></span>' : "";
    return '<div class="nav-group' + (open ? "" : " collapsed") + '">' +
      '<div class="nav-label" data-act="toggle-group" data-key="' + key + '"><span style="display:flex;align-items:center;gap:8px">' + dot + '<span style="width:16px;height:16px;display:inline-flex">' + icon(ico) + "</span>" + label + '</span><span class="chev">' + icon("chevron") + "</span></div>" +
      '<div class="nav-children">' + children + "</div></div>";
  }

  function whTabDefs(w) {
    var canStock = can("stock"), canBuy = can("purchases"), canSell = can("sales");
    var defs = w.prod
      ? [["items", "الأصناف", "layers", canStock], ["in", "وارد", "in", canStock], ["out", "صادر", "out", canStock], ["moves", "سجل الحركات", "list", canStock], ["count", "الجرد", "check", canStock], ["damages", "الهوالك", "damage", canStock]]
      : [["items", "الأصناف", "layers", canStock], ["in", "وارد", "in", canBuy], ["out", "صادر", "out", canSell], ["ret", "مرتجعات", "ret", canBuy || canSell], ["moves", "سجل الحركات", "list", canStock || canBuy || canSell], ["damages", "هوالك", "damage", canStock], ["count", "الجرد", "check", canStock]];
    return defs.filter(function (t) { return t[3]; });
  }
  function whChildren(w, active) {
    return whTabDefs(w).map(function (t) {
      return '<a class="nav-item sub' + (active === t[0] ? " active" : "") + '" href="#/wh/' + w.id + '?tab=' + t[0] + '" data-nav><span class="ico">' + icon(t[2]) + "</span><span>" + t[1] + "</span></a>";
    }).join("");
  }
  function whGroup(w, active) {
    var open = S.ui.groupOpen['wh-' + w.id] === true;
    return '<div class="nav-group' + (open ? '' : ' collapsed') + '"><div class="nav-label" data-act="toggle-group" data-key="wh-' + w.id + '">' +
      '<span style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:' + w.color + '"></span>' + esc(w.name) + '</span><span class="chev">' + icon("chevron") + "</span></div>" +
      '<div class="nav-children">' + whChildren(w, active) + "</div></div>";
  }

  function sidebar() {
    var r = route();
    var u = S.user;
    var whs = visibleWarehouses();
    var stockActive = whs.some(function (w) { return r.name === "wh" && r.id === w.id; }) || r.name === "item" || r.name === "item-new";
    var html = "";
    html += '<div class="brand"><img class="brand-logo" src="logo-mark.png" alt="">' +
      '<div class="brand-txt"><strong>' + esc(S.db.org.name) + "</strong><span>" + esc(S.db.org.sub) + "</span></div></div>" +
      '<div class="nav-scroll">';

    html += navItem("#/", "home", "لوحة التحكم", r.name === "home");

    if (can("stock") && u.role === "production") {
      var pw = whs.filter(function (w) { return w.id === "wprod"; })[0] || whs[0];
      if (pw) html += whGroup(pw, r.name === "wh" && r.id === pw.id ? (r.q.tab || "items") : "");
    } else if (can("stock") && u.role !== "accountant" && whs.length) {
      var kids = "";
      whs.forEach(function (w) {
        kids += whGroup(w, r.name === "wh" && r.id === w.id ? (r.q.tab || "items") : "");
      });
      html += navGroup("stock", "layers", "إدارة المخزون", kids, stockActive);
    }

    if (canReports()) html += '<div class="nav-group"><a class="nav-item' + (r.name === "reports" ? " active" : "") + '" href="#/reports" data-nav>' +
      '<span class="ico">' + icon("receipt") + "</span><span>التقارير</span></a></div>";
    if (canReports()) html += '<div class="nav-group"><a class="nav-item' + (r.name === "ledger" ? " active" : "") + '" href="#/ledger" data-nav>' +
      '<span class="ico">' + icon("users") + "</span><span>سجل العملاء</span></a></div>";

    if (can("purchases") || can("sales")) {
      var pTab = r.name === "parties" ? (r.q.tab === "customers" ? "customers" : "suppliers") : "";
      if (can("purchases")) html += '<div class="nav-group"><a class="nav-item' + (pTab === "suppliers" ? " active" : "") + '" href="#/parties" data-nav>' +
        '<span class="ico">' + icon("truck") + "</span><span>الموردون</span></a></div>";
      if (can("sales")) html += '<div class="nav-group"><a class="nav-item' + (pTab === "customers" ? " active" : "") + '" href="#/parties?tab=customers" data-nav>' +
        '<span class="ico">' + icon("users") + "</span><span>العملاء</span></a></div>";
    }

    /* الحسابات: للمالك والمحاسب ومين ما عندهوش صلاحية الحسابات مايشوفهاش */
    if (can("accounting")) {
      html += '<div class="nav-group"><a class="nav-item' + (r.name === "accounting" ? " active" : "") + '" href="#/accounting" data-nav>' +
        '<span class="ico">' + icon("wallet") + "</span><span>الحسابات</span></a></div>";
    }

    if (can("settings")) {
      html += '<div class="nav-group"><a class="nav-item' + (r.name === "settings" ? " active" : "") + '" href="#/settings/users" data-nav>' +
        '<span class="ico">' + icon("settings") + "</span><span>الإعدادات</span></a></div>";
    }

    html += "</div>"; /* /nav-scroll */
    html += '<div class="sidebar-foot">' +
      (can("settings")
        ? '<a class="user-mini" href="#/settings/users" data-nav>' +
            '<span class="avatar brand">' + esc((u.name || "م").trim().charAt(0)) + "</span>" +
            '<span class="who"><b>' + esc(u.name) + "</b><span class=\"role-badge role-" + esc(u.role || "keeper") + "\">" + roleLabel(u) + "</span></span>" +
            icon("chevron", "") +
          "</a>"
        : '<div class="user-mini">' +
            '<span class="avatar brand">' + esc((u.name || "م").trim().charAt(0)) + "</span>" +
            '<span class="who"><b>' + esc(u.name) + "</b><span class=\"role-badge role-" + esc(u.role || "keeper") + "\">" + roleLabel(u) + "</span></span>" +
          "</div>") +
      '<a class="nav-item" data-act="logout" href="#/login" style="margin-top:4px">' + icon("logout", "ico") + "<span>خروج</span></a>" +
      "</div>";
    return html;
  }

  function roleLabel(u) {
    if (u.role === "owner") return "المالك · كل الصلاحيات";
    if (u.role === "whmgr") return "مدير المخازن";
    if (u.role === "keeper") return "أمين مخزن";
    if (u.role === "accountant") return "محاسب";
    if (u.role === "production") return "إنتاج";
    return "مستخدم";
  }

  function whBar(w) {
    var cur = route().q.tab || "items";
    return '<nav class="mobile-nav prod-nav">' + whTabDefs(w).map(function (t) {
      return '<a href="#/wh/' + w.id + '?tab=' + t[0] + '" data-nav class="' + (cur === t[0] ? "active" : "") + '">' + icon(t[2]) + "<span>" + t[1] + "</span></a>";
    }).join("") + "</nav>";
  }

  /* القايمة السفلية اتشالت: على الموبايل بنستخدم قايمة النظام نفسها (الدرج) زي الديسكتوب */
  function mobileNav() {
    return "";
  }
  function mobileNavOld() {
    var r = route();
    if (r.name === "wh" && can("stock")) {
      var cw = visibleWarehouses().filter(function (w) { return w.id === r.id; })[0];
      if (cw) return whBar(cw);
    }
    var own = (defaultWh() || {}).id || "w5000";
    var items = [
      { href: "#/", ico: "home", label: "الرئيسية", on: r.name === "home" },
      { href: "#/wh/" + own, ico: "layers", label: (S.user && S.user.role === "production") ? "الإنتاج" : "المخازن", on: r.name === "wh" || r.name === "item" || r.name === "item-new" },
      { href: "#/reports", ico: "receipt", label: "التقارير", on: r.name === "reports" },
      { href: "#/accounting", ico: "wallet", label: "الحسابات", on: r.name === "accounting" },
      { href: "#/settings/users", ico: "settings", label: "الإعدادات", on: r.name === "settings" }
    ].filter(function (i) {
      if (i.href.indexOf("#/accounting") === 0) return can("accounting");
      if (i.href.indexOf("#/settings") === 0) return S.user && can("settings");
      if (i.href.indexOf("#/wh/") === 0) return !(S.user && S.user.role === "accountant") && visibleWarehouses().length > 0;
      return true;
    });
    return '<nav class="mobile-nav">' + items.map(function (i) {
      return '<a href="' + i.href + '" data-nav class="' + (i.on ? "active" : "") + '">' + icon(i.ico) + "<span>" + i.label + "</span></a>";
    }).join("") + "</nav>";
  }

  /* على الموبايل القايمة لازم تبدأ مقفولة وتقفل لوحدها بعد أي تنقّل */
  function isNarrow() {
    try { return !!(window.matchMedia && window.matchMedia("(max-width: 920px)").matches); } catch (e) { return false; }
  }
  /* ---------- الفون: كل الفلاتر والقوايم بشكل البرنامج مش قايمة النظام ---------- */
  function isPhone() {
    try { return !!(window.matchMedia && window.matchMedia("(max-width: 720px)").matches); } catch (e) { return false; }
  }
  function skinOneSelect(sel) {
    if (!sel || sel.getAttribute("data-mzsel")) return;
    sel.setAttribute("data-mzsel", "1");
    var wrap = document.createElement("span");
    wrap.className = "mz-sel";
    if (sel.parentNode) sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = (sel.className || "") + " mz-sel-btn";
    wrap.appendChild(btn);
    function sync() {
      var o = sel.options[sel.selectedIndex];
      btn.textContent = o ? o.textContent : "";
      btn.disabled = !!sel.disabled;
    }
    sync();
    sel.addEventListener("change", sync);
    btn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      openSelectSheet(sel, sync);
    });
  }
  function skinSelects() {
    if (!isPhone()) return;
    var sels = document.querySelectorAll("select:not([data-mzsel])");
    for (var i = 0; i < sels.length; i++) skinOneSelect(sels[i]);
  }
  function openSelectSheet(sel, sync) {
    var old = document.querySelector(".mz-sheet-wrap");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var wrap = document.createElement("div");
    wrap.className = "mz-sheet-wrap";
    var sheet = document.createElement("div");
    sheet.className = "mz-sheet";
    sheet.setAttribute("role", "listbox");
    for (var i = 0; i < sel.options.length; i++) {
      (function (o) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "mz-opt" + (o.selected ? " on" : "");
        b.setAttribute("role", "option");
        b.innerHTML = "<span>" + esc(o.textContent) + '</span>' + (o.selected ? '<span class="mz-chk">' + icon("check") + "</span>" : "");
        b.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          sel.value = o.value;
          try { sel.dispatchEvent(new Event("change", { bubbles: true })); } catch (e1) {}
          try { sel.dispatchEvent(new Event("input", { bubbles: true })); } catch (e2) {}
          if (sync) sync();
          close();
        });
        sheet.appendChild(b);
      })(sel.options[i]);
    }
    wrap.appendChild(sheet);
    document.body.appendChild(wrap);
    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    setTimeout(function () { wrap.classList.add("on"); }, 10);
  }

  /* ---------- zoom ---------- */
  var ZOOM_KEY = "makhzan_zoom", ZOOM_STEPS = [0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.5, 1.6];
  function zoomGet() {
    var z = 1;
    try { z = parseFloat(localStorage.getItem(ZOOM_KEY)) || 1; } catch (e) {}
    return Math.min(1.6, Math.max(0.7, z));
  }
  function zoomPaint() {
    var el = document.getElementById("zoom-val");
    if (el) el.textContent = Math.round(zoomGet() * 100) + "%";
  }
  function zoomApply(z) {
    z = Math.min(1.6, Math.max(0.7, Math.round(z * 100) / 100));
    try { localStorage.setItem(ZOOM_KEY, String(z)); } catch (e) {}
    document.documentElement.style.zoom = (z === 1) ? "" : String(z);
    try { document.documentElement.style.setProperty("--mz-zoom", String(z)); } catch (e) {}
    zoomPaint();
  }
  function zoomStep(dir) {
    var z = zoomGet(), i = 0, k;
    for (k = 0; k < ZOOM_STEPS.length; k++) { if (Math.abs(ZOOM_STEPS[k] - z) < 0.001) { i = k; break; } }
    i = Math.min(ZOOM_STEPS.length - 1, Math.max(0, i + dir));
    zoomApply(ZOOM_STEPS[i]);
  }

  /* ---------- manual refresh ---------- */
  var SYNC_WHEN_KEY = "makhzan_last_sync";
  function syncWhenGet() { try { return localStorage.getItem(SYNC_WHEN_KEY) || ""; } catch (e) { return ""; } }
  function syncWhenSet(v) { try { localStorage.setItem(SYNC_WHEN_KEY, v); } catch (e) {} }
  function clockText(d) {
    try { return d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function paintSyncWhen() {
    var el = document.getElementById("sync-when");
    if (!el) return;
    var t = syncWhenGet();
    el.textContent = t ? "آخر تحديث " + t : "";
  }
  function doRefresh() {
    var btn = document.getElementById("refresh-btn");
    if (btn) btn.classList.add("spin");
    function finish(ok) {
      if (btn) btn.classList.remove("spin");
      if (ok) syncWhenSet(clockText(new Date()));
      paintSyncWhen();
      if (!ok) toast("مفيش اتصال بالسيرفر", "bad");
    }
    if (!(window.CloudSync && window.CloudSync.refreshNow)) { finish(true); render(); return; }
    window.CloudSync.refreshNow().then(function () {
      finish(true);
      render();
      return forceReleaseCheck();
    }).then(function (reloaded) {
      if (!reloaded) toast("تم التحديث", "ok");
    }).catch(function () {
      finish(false);
    });
  }

  /* اسم المخزن بيتكتب فوق كعنوان في كل صفحة، والسطر اللي جوه المستند بقى للطرف والتاريخ بس */
  function activeWhName(opts) {
    try {
      var r = route();
      if (r.name === "login") return "";
      var id = (opts && opts.wh) || r.q.wh || (r.name === "wh" ? r.id : "");
      var w = id ? whById(id) : null;
      if (!w) w = defaultWh();
      return w ? w.name : "";
    } catch (e) { return ""; }
  }
  function crumbHTML(subtitle, opts) {
    var name = activeWhName(opts);
    var sub = subtitle || "";
    if (sub && (sub === name || sub === esc(name))) sub = "";
    if (!name) return sub;
    return "<b>" + esc(name) + "</b>" + (sub ? ' <span style="color:var(--muted)">· ' + sub + "</span>" : "");
  }
  function shell(title, subtitle, inner, opts) {
    opts = opts || {};
    var html = '<div class="shell' + (opts.fixed ? " fixed-shell" : "") + '">' +
        '<aside class="sidebar' + (S.ui.navOpen ? " open" : "") + '" id="sidebar">' + sidebar() + "</aside>" +
        '<div class="main">' +
          '<header class="topbar">' +
            '<button class="btn icon ghost menu-btn" data-act="open-nav" aria-label="القائمة">' + icon("menu") + "</button>" +
            "<div>" + (crumbHTML(subtitle, opts) ? '<div class="crumb">' + crumbHTML(subtitle, opts) + "</div>" : "") + "<h1>" + title + "</h1></div>" +
            '<div class="spacer"></div>' +
            '<div class="topbar-actions">' +
              '<span class="sync-when num" id="sync-when"></span>' +
              '<span class="zoom-ctl">' +
                '<button class="btn icon ghost zoom-btn" data-act="zoom-out" aria-label="تصغير الشاشة" title="تصغير">' + icon("minus") + "</button>" +
                '<button class="btn ghost zoom-val num" id="zoom-val" data-act="zoom-reset" title="رجوع إلى 100%">100%</button>' +
                '<button class="btn icon ghost zoom-btn" data-act="zoom-in" aria-label="تكبير الشاشة" title="تكبير">' + icon("plus") + "</button>" +
              "</span>" +
              '<button class="btn icon ghost refresh-btn" id="refresh-btn" data-act="refresh" aria-label="تحديث" title="تحديث البيانات">' + icon("refresh") + "</button>" +
              syncChipHtml() +
              (appVersion() ? '<span class="ver-chip num" id="ver-chip" title="إصدار النظام">' + esc(appVersion()) + "</span>" : "") +
              (function () {
                var n = pendingTransfers();
                var pw = (S.user && S.user.role === "owner") ? pwreqs().length : 0;
                var total = n + pw;
                var href = (!n && pw) ? "#/settings/users" : "#/transfers";
                return '<a class="btn icon ghost bell-btn" href="' + href + '" data-nav aria-label="التحويلات">' + icon("bell") +
                  (total ? '<span class="bell-dot num">' + total + "</span>" : "") + "</a>";
              })() +
              "</div>" +
            (opts.actions ? '<div class="page-actions">' + opts.actions + "</div>" : "") +
            (route().name !== "home" && route().name !== "login" ? '<button class="btn icon ghost back-btn" data-act="go-back" aria-label="رجوع">' + icon("arrowRight") + "</button>" : "") +
          "</header>" +
          '<div class="content">' + inner + "</div>" +
        "</div>" +
      "</div>" + mobileNav();
    return html;
  }

  /* ---------- render ---------- */
  var VIEWS = {};
  /* ---------- a new deploy reaches every open device by itself ---------- */
  /* the running page knows its own version from the script URL; a small check compares it with the
     version the server is serving now and reloads once when they differ */
  function runningVersion() {
    try {
      var s = document.querySelector('script[src*="app-core.js"]');
      var m = s && String(s.src).match(/[?&]v=(\d+)/);
      return m ? Number(m[1]) : 0;
    } catch (e) { return 0; }
  }
  /* anything the user is in the middle of typing: a new version must never throw it away */
  var __dirty = false;
  function markDirty(v) { __dirty = v !== false; }
  function isEditing() {
    try { if (__dirty) return true; var r = route(); return r && (r.name === "count" || r.name === "item-new" || r.name === "new-doc"); } catch (e) { return __dirty; }
  }
  function markNewVersion() {
    var btn = document.getElementById("refresh-btn");
    if (btn && !btn.classList.contains("has-new")) {
      btn.classList.add("has-new");
      btn.setAttribute("title", "فيه نسخة جديدة من البرنامج — اضغط تحديث");
    }
  }
  function showVersionBanner(v) {
    markNewVersion();
    if (document.getElementById("ver-banner")) return;
    var d = document.createElement("div");
    d.id = "ver-banner";
    d.className = "ver-banner no-print";
    d.innerHTML = '<span>في نسخة جديدة من البرنامج (' + esc(String(v)) + ') — التحديث دلوقتي هيقفل الشاشة اللي بتشتغل فيها.</span>' +
      '<button type="button" class="btn sm primary" onclick="location.reload()">تحديث الآن</button>';
    document.body.appendChild(d);
  }
  var _verBusy = false;
  function checkNewVersion() {
    if (_verBusy || document.hidden) return;
    var cur = runningVersion();
    if (!cur) return;
    _verBusy = true;
    fetch("index.html?ts=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        if (!t) return;
        var m = t.match(/app-core\.js\?v=(\d+)/);
        if (!m) return;
        if (Number(m[1]) <= cur) return;
        /* مفيش reload لوحده خلاص: التحديث بيقفل الشاشة اللي هو واقف فيها،
           فبنعرض شريط وزرار «تحديث الآن» وهو اللي يقرر */
        showVersionBanner(m[1]);
      })
      .catch(function () {})
      .then(function () { _verBusy = false; });
  }

  setInterval(checkNewVersion, 20000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkNewVersion(); });
  setTimeout(checkNewVersion, 6000);

  /* إعادة الرسم (مزامنة أو تحديث بيانات) مالهاش حق تقفل القايمة ولا ترجّع الصفحة لفوق:
     بناخد مكان الوقوف وفتح القايمة قبل ما نستبدل الـDOM ونرجّعهم زي ما كانوا */
  var __lastRenderHash = null;
  function render() {
    try { trackRoute(); } catch (e) {}
    var app = document.getElementById("app");
    var r = route();
    var __y0 = 0, __navY0 = 0, __sb0 = null;
    try { __y0 = window.pageYOffset || document.documentElement.scrollTop || 0; } catch (e1) {}
    try { __sb0 = document.getElementById("sidebar"); __navY0 = __sb0 ? __sb0.scrollTop : 0; } catch (e2) {}
    var __sameView = (__lastRenderHash !== null && __lastRenderHash === location.hash);

    if (!S.user && r.name !== "login" && r.name !== "forgot") {
      location.replace("#/login");
      return;
    }
    if (S.user && r.name === "login") {
      location.replace("#/");
      return;
    }
    var LEGACY = { movements: "moves", damages: "damages", purchases: "in", sales: "out" };
    if (LEGACY[r.name]) {
      var own = (defaultWh() || {}).id;
      location.replace("#/wh/" + own + "?tab=" + LEGACY[r.name]);
      return;
    }
    var view = VIEWS[r.name] || VIEWS.home;
    var out = view(r);
    if (out && out.html) app.innerHTML = out.html;
    else app.innerHTML = out;
    if (window.__upgradeDocCards) window.__upgradeDocCards(app);
    if (out && out.after) out.after();
    try { var __sb1 = document.getElementById("sidebar"); if (__sb1 && __navY0) __sb1.scrollTop = __navY0; } catch (e3) {}
    __lastRenderHash = location.hash;
    applyLang();
    try { skinSelects(); } catch (eSel) {}
    if (S.user) document.documentElement.style.setProperty("--user-accent", userColor(S.user));
    if (keepScroll) { keepScroll = false; }
    else if (backFlag) { backFlag = false; var y = scrollMem[location.hash] || 0; window.scrollTo(0, y); setTimeout(function () { window.scrollTo(0, y); }, 60); }
    else if (__sameView && __y0 > 4) {
      /* نفس الصفحة بتترسم تاني: نرجع لمكان الوقوف بدل ما نطير لفوق */
      var __restore = function () { try { window.scrollTo(0, __y0); } catch (e4) {} };
      __restore();
      if (window.requestAnimationFrame) window.requestAnimationFrame(__restore);
      setTimeout(__restore, 90);
      setTimeout(__restore, 260);
    }
    else window.scrollTo(0, 0);
    paintSyncWhen();
    zoomPaint();
    /* the items list keeps its header row on screen: it sits right under the sticky warehouse block */
    try {
      var ws = document.querySelector(".wh-sticky");
      document.documentElement.style.setProperty("--wh-sticky-h", (ws ? ws.offsetHeight : 0) + "px");
    } catch (e0) {}
  }

  /* ---------- global click / submit ---------- */
  var ACTIONS = {};
  /* الشريحة لازم تقول الحقيقة من أول رسم: من غير جلسة سيرفر البرنامج شغال محلي بس */
  function syncChipHtml() {
    var st = window.CloudSync ? "ok" : "local";
    try { if (window.CloudSync && window.CloudSync.status) st = String(window.CloudSync.status()) || "ok"; } catch (e) {}
    var txt = st === "local" ? "بدون مزامنة · محلي"
      : st === "auth" ? "انتهت الجلسة · سجّل دخول"
      : st === "offline" ? "غير متصل · شغال محلي"
      : st === "syncing" ? "بيزامن…" : "متزامن";
    return '<span class="sync-chip ' + st + '" id="sync-chip">' + txt + "</span>";
  }
  document.addEventListener("click", function (e) {
    /* القايمة بتفضل مفتوحة لحد ما هو يقفلها بنفسه (ضغطة بره القايمة أو زر الإغلاق):
       التنقّل بين الصفحات مش بيقفلها */
    var nav = e.target.closest("[data-nav]");
    if (nav) { try { S.ui.navOpen = !!S.ui.navOpen; } catch (eNav) {} }
    /* the menu has no layer behind it: a tap anywhere outside the panel closes it */
    if (S.ui && S.ui.navOpen && isNarrow()) {
      var panel = document.getElementById("sidebar");
      if (panel && !panel.contains(e.target) && !e.target.closest('[data-act="open-nav"]')) {
        S.ui.navOpen = false;
        panel.classList.remove("open");
      }
    }
    var t = e.target.closest("[data-act]");
    if (!t) return;
    var act = t.getAttribute("data-act");
    if (act === "modal-overlay") {
      /* الضغط بره الفورم مبيقفلوش: الإغلاق بـ X أو إلغاء بس */
      return;
    }
    if (act === "modal-close") { closeModal(); return; }
    if (act === "refresh") { doRefresh(); return; }
    if (act === "zoom-in") { zoomStep(1); return; }
    if (act === "zoom-out") { zoomStep(-1); return; }
    if (act === "zoom-reset") { zoomApply(1); return; }
    if (act === "open-nav") {
      S.ui.navOpen = true;
      var so = document.getElementById("sidebar");
      if (so) so.classList.add("open");
      return;
    }
    if (act === "close-nav") {
      S.ui.navOpen = false;
      var sx = document.getElementById("sidebar");
      if (sx) sx.classList.remove("open");
      return;
    }
    if (act === "toggle-group") {
      var key = t.getAttribute("data-key");
      var wasOpen = S.ui.groupOpen[key] === true;
      S.ui.groupOpen = {};
      if (!wasOpen) {
        S.ui.groupOpen[key] = true;
        if (key.indexOf("wh-") === 0) S.ui.groupOpen["stock"] = true;
      }
      var sb = $("#sidebar");
      if (sb) sb.innerHTML = sidebar();
      return;
    }
    if (act === "logout") {
      if (e && e.preventDefault) e.preventDefault();
      var pendOut = 0;
      try { pendOut = (window.CloudSync && CloudSync.pending) ? CloudSync.pending() : 0; } catch (e8) { pendOut = 0; }
      var outTxt = pendOut
        ? " وفي <b>" + pendOut + " حركة</b> لسه ماوصلتش للسيرفر. هتتحفط على الجهاز وترجع تترفع أول ما تدخل تاني بنفس الحساب."
        : "";
      confirmDialog({ title: "تسجيل الخروج", text: "متأكد إنك عايز تسجل الخروج من <b>" + esc(S.user ? S.user.name : "") + "</b>؟" + outTxt, ok: "تسجيل الخروج" }).then(function (ok) {
        if (!ok) return;
        /* keep the account list before the local copy goes: it is what the login screen reads */
        try { if (S.db && S.db.users && S.db.users.length) localStorage.setItem(USERS_KEY, JSON.stringify(S.db.users)); } catch (e7) {}
        /* anything not yet delivered is kept, not thrown away with the local copy */
        try { if (window.CloudSync && CloudSync.parkOutbox) CloudSync.parkOutbox(); } catch (e9) {}
        setSession(null);
        S.user = null;
        /* cloud is the only source on load: drop the local copy, the queue and the server session, then boot fresh */
        try {
          localStorage.removeItem(DB_KEY);
          localStorage.removeItem("makhzan_outbox_v2");
          localStorage.removeItem("makhzan_auth");
        } catch (e3) {}
        if (window.CloudSync && window.CloudSync.signOut) window.CloudSync.signOut();
        location.replace("#/login");
        location.reload();
        return;
      });
      return;
    }
    var fn = ACTIONS[act];
    if (fn) { fn(t, e); }
  });

  document.addEventListener("submit", function (e) {
    var f = e.target.closest("form[data-form]");
    if (!f) return;
    e.preventDefault();
    var fn = ACTIONS["form:" + f.getAttribute("data-form")];
    if (fn) fn(f, e);
  });

  /* رجوع خطوة واحدة بالظبط: بنمسك مسار الشاشات اللي مشي فيها، ولو شاشة اتعادت مرتين (زي الحفظ)
     بنشيل التكرار، فدوسة واحدة بترجع للشاشة اللي قبلها فعلاً ومابتخرجش من البرنامج */
  var __routeStack = [];
  function trackRoute() {
    var h = location.hash || "#/";
    if (!__routeStack.length) { __routeStack.push(h); return; }
    var n = __routeStack.length;
    if (__routeStack[n - 1] === h) return;
    if (n > 1 && __routeStack[n - 2] === h) { __routeStack.pop(); return; }
    __routeStack.push(h);
  }
  ACTIONS["go-back"] = function () {
    if (__routeStack.length > 1) {
      var left = __routeStack.pop();
      /* من شاشة تعديل الصنف الرجوع بيروح لصفحة الأصناف مباشرة، مش لصفحة الصنف */
      var mm = String(left || "").match(/^#\/item\/([^\/]+)\/edit$/);
      if (mm && __routeStack.length > 1 && __routeStack[__routeStack.length - 1] === "#/item/" + mm[1]) __routeStack.pop();
      var target = __routeStack[__routeStack.length - 1] || "#/";
      backFlag = true;
      go(target);
      return;
    }
    if (history.length > 1) { backFlag = true; history.back(); } else go("#/");
  };
  ACTIONS["dt-open"] = function (el) {
    var n = document.getElementById(el.getAttribute("data-dt"));
    if (!n) return;
    try { if (n.showPicker) n.showPicker(); else n.click(); } catch (e) { try { n.click(); } catch (e2) {} }
  };
  function dtSyncFromText(el) {
    var n = document.getElementById(el.getAttribute("data-dt-txt"));
    if (!n) return;
    var iso = isoFromDMY(el.value);
    n.value = iso;
    n.dispatchEvent(new Event("change", { bubbles: true }));
    if (iso) el.value = fmtDMY(iso);
  }
  document.addEventListener("blur", function (e) {
    if (e.target && e.target.classList && e.target.classList.contains("dtf-txt")) dtSyncFromText(e.target);
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("dtf-txt")) {
      e.preventDefault();
      dtSyncFromText(e.target);
    }
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains("dtf-txt")) { dtSyncFromText(t); return; }
    if (!t || !t.classList || !t.classList.contains("dtf-native")) return;
    var txt = t.parentNode && t.parentNode.querySelector(".dtf-txt");
    if (txt) txt.value = fmtDMY(t.value);
  });
  ACTIONS["rep-wh"] = function (el) { S.ui.repWh = el.getAttribute("data-w"); keepScroll = true; render(); };
  ACTIONS["items-view"] = function () {
    S.ui.itemsView = (S.ui.itemsView === "cards") ? "list" : "cards";
    try { localStorage.setItem("makhzan_items_view", S.ui.itemsView); } catch (e) {}
    keepScroll = true; render();
  };
  ACTIONS["flt-clear"] = function () { S.ui.flt = { from: "", to: "", cat: "", item: "", kind: "all", stock: "all" }; S.ui.itemQ = ""; keepScroll = true; render(); };
  ACTIONS["pick-item"] = function (el) { S.ui.flt.item = el.getAttribute("data-id"); S.ui.itemQ = ""; keepScroll = true; render(); };
  ACTIONS["item-clear"] = function () { S.ui.flt.item = ""; S.ui.itemQ = ""; keepScroll = true; render(); };
  ACTIONS["stock-view"] = function (el) { S.ui.stockView = el.getAttribute("data-v") === "cards" ? "cards" : "rows"; keepScroll = true; render(); };
  ACTIONS["toggle-lang"] = function () { toggleLang(); };
  ACTIONS["set-lang"] = function (el) { setLang(el.getAttribute("data-lang")); };
  /* wipe the stored copy and the worker, then load the page from the network.
     the way out for a browser that is still showing an older release. */
  ACTIONS["app-refresh"] = function () {
    var jobs = [];
    toast(tr("بيتم التحديث…"));
    try {
      if ("serviceWorker" in navigator) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
        return Promise.all(rs.map(function (r) { return r.unregister(); }));
      }).catch(function () {}));
    } catch (e) {}
    try {
      if (window.caches && caches.keys) jobs.push(caches.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { return caches.delete(k); }));
      }).catch(function () {}));
    } catch (e) {}
    Promise.all(jobs).catch(function () {}).then(function () {
      var url = location.pathname + "?u=" + Date.now() + (location.hash || "");
      setTimeout(function () { location.replace(url); }, 400);
    });
  };

  window.addEventListener("hashchange", render);

  /* ---------- expose ---------- */
  window.App = {
    startSync: function () {
      if (window.CloudSync && window.CloudSync.start) window.CloudSync.start(S, render);
      if (window.CloudSync && window.CloudSync.loadWhReport) { try { window.CloudSync.loadWhReport(); } catch (e) {} }
    },
    S: S, load: load, save: save, setSession: setSession, invalidate: invalidate,
    $: $, esc: esc, fmt: fmt, fmtDate: fmtDate, fmtDateShort: fmtDateShort, todayISO: todayISO, fmtTime: fmtTime, fmtClock: fmtClock, nowText: nowText,
    daysLeft: daysLeft, relDays: relDays, parseD: parseD,
    whById: whById, itemById: itemById, userById: userById, partyName: partyName, partyLabel: partyLabel,
    uid: uid, assignNo: assignNo, nowStamp: nowStamp, fmtTime: fmtTime, docStamp: docStamp, docWhen: docWhen, plainWhen: plainWhen, whReport: function () { return (window.CloudSync && window.CloudSync.whReport) ? window.CloudSync.whReport() : null; }, appVersion: appVersion, docMeta: docMeta, docNo: docNo, docHasParty: docHasParty, docTitle: docTitle, docLabel: docLabel, docHead: docHead, docItems: docItems, stockOf: stockOf, itemStock: itemStock, whStock: whStock, whItems: whItems,
    docPass: docPass, itemPass: itemPass, stockPass: stockPass, stockFilterGet: stockFilterGet, filterBar: filterBar, filterBarCompact: filterBarCompact, itemsView: function () { return S.ui.itemsView || "list"; }, uiQ: warehouseQuery, findItems: findItems, setUiQ: function (v) { S.ui.q = v || ""; S.ui.qHash = location.hash; }, filterActive: function () { return fltActive() || !!(route().q.q); }, catPass: catPass, CAT_FILTERS: CAT_FILTERS, docQty: docQty, uomOf: uomOf, uomQty: uomQty, uomText: uomText, lineWh: lineWh, kindPass: kindPass, lineKind: lineKind, expiryLimits: expiryLimits, expiryWarnDays: expiryWarnDays, dateField: dateField, lineMeta: lineMeta, fmtDMY: fmtDMY, isoFromDMY: isoFromDMY, expiryColor: expiryColor, stockMap: stockMap, stateRev: stateRev, docNet: docNet, balKey: balKey, docInc: docInc, balDelta: balDelta, balFromDocs: balFromDocs, balNormalize: balNormalize, balBatches: balBatches, batchInfo: batchInfo, batchQty: batchQty, parts: parts, qtyWords: qtyWords, qtyEq: qtyEq, qtyEqBig: qtyEqBig, qtyChips: qtyChips, convNote: convNote,
    cats: cats, catKind: catKind, catName: catName, USER_COLORS: USER_COLORS, userColor: userColor,
    pwHash: pwHash, pwSalt: pwSalt, setPassword: setPassword, needsUpgrade: needsUpgrade, upgradePasswords: upgradePasswords,
    pwreqs: pwreqs, pwReqFor: pwReqFor, closePwReq: closePwReq,
    expState: expState, expAlert: expAlert, expDate: expDate, stockState: stockState, can: can, canWh: canWh, canEditWh: canEditWh, editableWarehouses: editableWarehouses, visibleWarehouses: visibleWarehouses, defaultWh: defaultWh,
    icon: icon, toast: toast, openModal: openModal, closeModal: closeModal, confirm: confirmDialog, markDirty: markDirty, isEditing: isEditing,
    ensureDocsBack: ensureDocsBack, needAllDocs: needAllDocs, route: route, go: go, shell: shell, navItem: navItem, VIEWS: VIEWS, ACTIONS: ACTIONS, render: render, renderKeep: renderKeep,
    roleLabel: roleLabel, secLevel: secLevel, canEdit: canEdit, canReports: canReports, SECTIONS: SECTIONS, availByCode: availByCode, transfers: transfers, pendingTransfers: pendingTransfers, modalState: function () { return modalState; }, tr: tr, lang: function () { return LANG; }
  };

  /* ---------- boot ---------- */
  /* A device can keep an old release for days (an installed app that never reloads), and then every fix
     looks like it never arrived. One quiet check of the live index.html at boot, and a single reload when
     the server is serving a newer release. */
  /* a real reload that bypasses every cache layer (page, service worker, HTTP) */
  function hardReload() {
    var u = location.pathname + "?u=" + Date.now() + (location.hash || "");
    try { location.replace(u); } catch (e) { location.reload(); }
  }
  function forceReleaseCheck() {
    var mine = Number((appVersion() || "").replace(/^v/, ""));
    if (!mine) return Promise.resolve(false);
    return fetch("./index.html?rel=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        var m = /app-core\.js\?v=(\d+)/.exec(t || "");
        if (m && Number(m[1]) > mine) { hardReload(); return true; }
        return false;
      })
      .catch(function () { return false; });
  }

  function checkRelease() {
    /* one automatic reload per session, so a newer release can never loop */
    try {
      if (sessionStorage.getItem("makhzan_rel_reloaded") === "1") return;
    } catch (e) {}
    var mine = Number((appVersion() || "").replace(/^v/, ""));
    if (!mine) return;
    fetch("./index.html?rel=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        var m = /app-core\.js\?v=(\d+)/.exec(t || "");
        if (!m) return;
        if (Number(m[1]) > mine) { showVersionBanner(m[1]); }
      })
      .catch(function () {});
  }

  function boot() {
    load();
    if (!location.hash) location.hash = S.user ? "#/" : "#/login";
    /* a render error must never stop the sync: the server copy is what repairs an incomplete local one */
    try { render(); } catch (e) { if (window.console) console.warn("render failed", e && e.message); }
    /* nothing is pulled from the server before sign-in: the data is per user now */
    var _hasAuth = false;
    try { _hasAuth = !!localStorage.getItem("makhzan_auth"); } catch (e) {}
    if (window.CloudSync && _hasAuth) window.CloudSync.start(S, render);
    checkRelease();
    if ("serviceWorker" in navigator && location.protocol === "https:") {
      /* the worker's URL carries the release, so a new release is a new script:
         the browser installs it at once instead of waiting on its 24h check */
      var swUrl = "sw.js" + (appVersion() ? "?v=" + appVersion().replace(/^v/, "") : "");
      navigator.serviceWorker.register(swUrl, { updateViaCache: "none" }).then(function (reg) {
        reg.update().catch(function () {});
        window.addEventListener("load", function () { reg.update().catch(function () {}); });
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") reg.update().catch(function () {});
        });
      }).catch(function () {});
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  /* keep checking for a newer release: on boot, when the app comes back to the
     front, when the network returns, and every 5 minutes while it stays open */
  function watchRelease() {
    checkRelease();
    setInterval(checkRelease, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") checkRelease();
    });
    window.addEventListener("online", function () { checkRelease(); });
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.update) r.update(); }).catch(function () {});
      }
    } catch (e) {}
  }
  try { watchRelease(); } catch (e) {}

  /* zoom: restore on boot + Ctrl +/-/0 */
  try { zoomApply(zoomGet()); } catch (e) {}
  document.addEventListener("keydown", function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    var k = e.key;
    if (k === "+" || k === "=") { e.preventDefault(); zoomStep(1); }
    else if (k === "-" || k === "_") { e.preventDefault(); zoomStep(-1); }
    else if (k === "0") { e.preventDefault(); zoomApply(1); }
  });
})();
