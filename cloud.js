/* Cloud sync (Supabase REST + RPC). Concurrency-safe (rev compare-and-set + item-level 3-way merge),
   offline-tolerant (local outbox, retried until delivered), and near-real-time (short poll + toast). */
(function () {
  var S = null, rerender = null;
  var snap = {}, revs = {}, outbox = {}, ready = false;
  var bootItems = {};   /* item ids this device already held when it opened: never push them as new */
  var flushing = false, pushTimer = null, pollTimer = null, pendingRender = false;
  var OB_KEY = "makhzan_outbox_v2";
  var PARK_KEY = "makhzan_parked_v1";   /* movements a device had not delivered when it signed out */
  /* الحركة بين الأجهزة تبان في نفس اللحظة: بنسأل السيرفر عن رقم الإصدار (سطر صغير جدًا) كل ثانية تقريبًا
   والقراءة الفعلية بتحصل بس لما الرقم يتغير. التبويب المخفي مش بيسأل خالص عشان البطارية. */
  var POLL_MS = 1200;
  var lastVer = 0;          /* global change counter: polling checks this one small row */
  var lastAt = "";          /* newest row timestamp we already hold: refreshes read only rows newer than this */
  var lastReconcile = 0;    /* last full read (catches deletions, which a delta read cannot see) */
  var RECONCILE_MS = 180000;
  var hiddenAt = 0;
  var VER_KEY = "state/version";
  var status = "ok";

  function cfg() { return window.SUPABASE_CONFIG || null; }
  function appKey() { return window.APP_KEY || ""; }
  function base() { var c = cfg(); return c ? String(c.url).replace(/\/+$/, "") + "/rest/v1/" : ""; }
  function hdr(extra) {
    var c = cfg();
    var h = { apikey: c.key, "x-app-key": appKey(), "Content-Type": "application/json" };
    if (authTok) h.Authorization = "Bearer " + authTok;
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  /* الحالة "متزامن" كانت بتظهر حتى من غير جلسة سيرفر، والقراءة بترجع صفر صفوف بهدوء:
     من غير توكن البرنامج بيشتغل على النسخة المحلية بس، فلازم الشريحة تقول الحقيقة */
  function okStatus() { setStatus(authTok ? "ok" : "auth"); }
  function toast(msg) {
    try { if (window.A && A.toast) A.toast(msg, "ok"); } catch (e) {}
  }
  function setStatus(s) {
    status = s;
    var el = document.getElementById("sync-chip");
    if (!el) return;
    var pend = 0;
    try { pend = Object.keys(outbox).length; } catch (e) { pend = 0; }
    el.className = "sync-chip " + s;
    if (s === "auth") el.textContent = "انتهت الجلسة · سجّل دخول";
    else if (s === "offline") el.textContent = "غير متصل · شغال محلي" + (pend ? " · " + pend + " حركة لسه" : "");
    else el.textContent = s === "syncing" ? "بيزامن…" : "متزامن";
  }

  /* ---------- document numbers: one at a time, from the server ---------- */
  /* a document takes its number from the server at the moment it is saved: one number per document, in
     one transaction on the server, so two devices can never share a number and the sequence has no gaps */
  /* كود الصنف من السيرفر: رقم قصير متسلسل وفريد على النظام كله (RPC item_next_code) */
  function itemNextCode() {
    if (!cfg() || !authTok || navigator.onLine === false) return Promise.resolve(null);
    return fetch(base() + "rpc/item_next_code", { method: "POST", headers: hdr(), body: "{}" })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) { var n = parseInt(String(t || "").replace(/[^0-9]/g, ""), 10); return (n && !isNaN(n)) ? n : null; })
      .catch(function () { return null; });
  }
  function nextNumber(type, wh) {
    if (!cfg() || !authTok || navigator.onLine === false) return Promise.resolve(null);
    return fetch(base() + "rpc/doc_next", { method: "POST", headers: hdr(), body: JSON.stringify({ p_type: type, p_wh: wh }) })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        var n = parseInt(String(t || "").replace(/[^0-9]/g, ""), 10);
        return (n && !isNaN(n)) ? n : null;
      }).catch(function () { return null; });
  }
  /* a document saved while the network was down has no number yet: it takes one here, from the server,
     and the server writes it into the row itself (the row is locked, so the number is handed out once) */
  function assignNo(id) {
    if (!cfg() || !authTok || navigator.onLine === false) return Promise.resolve(null);
    var k = "doc/" + id;
    return fetch(base() + "rpc/doc_assign_no", { method: "POST", headers: hdr(), body: JSON.stringify({ p_k: k }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        var row = rows && rows[0];
        if (!row || row.no === null || row.no === undefined) return null;
        snap[k] = JSON.stringify(row.v);
        revs[k] = row.rev;
        if (outbox[k]) { delete outbox[k]; saveOB(); }
        applyToDb(k, row.v);
        persistDb(); safeRender();
        return Number(row.no);
      }).catch(function () { return null; });
  }
  function hasPendingNo() {
    return !!(S && S.db && (S.db.docs || []).some(function (d) { return d && (d.no === null || d.no === undefined); }));
  }
  /* every document still waiting for a number takes one, oldest first */
  var lastPendingTry = 0;
  function assignPending(cb, force) {
    if (!cfg() || !authTok || !ready || navigator.onLine === false) { if (cb) cb(0); return; }
    if (!force && Date.now() - lastPendingTry < 30000) { if (cb) cb(0); return; }
    lastPendingTry = Date.now();
    var pend = (S.db && S.db.docs ? S.db.docs : []).filter(function (d) { return d && (d.no === null || d.no === undefined); });
    pend.sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; });
    var got = 0;
    (function step(i) {
      if (i >= pend.length) { if (cb) cb(got); return; }
      assignNo(pend[i].id).then(function (n) { if (n) got++; step(i + 1); });
    })(0);
  }
  try { window.addEventListener("online", function () { try { assignPending(null, true); } catch (e) {} }); } catch (e) {}
  var whrep = null;
  function loadWhReport() {
    if (!cfg() || !authTok || navigator.onLine === false) return;
    fetch(base() + "rpc/wh_report", { method: "POST", headers: hdr(), body: "{}" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.length !== undefined) { whrep = j; try { if (rerender) rerender(); } catch (e) {} } })
      .catch(function () {});
  }

  /* ---------- slices ---------- */
  function slices(d) {
    var out = {};
    out["state/meta"] = {
      version: d.version || 1,
      org: d.org || null,
      warehouses: d.warehouses || [],
      users: d.users || [],
      settings: d.settings || {},
      categories: d.categories || [],
      dataReset: d.dataReset || ""
    };
    out["state/counts"] = d.counts || [];
    out["state/transfers"] = d.transfers || [];
    out["state/pwreq"] = d.pwreq || [];
    out["state/parties"] = { suppliers: d.suppliers || [], customers: d.customers || [] };
    (d.items || []).forEach(function (it) { out["it/" + it.id] = it; });
    (d.docs || []).forEach(function (dc) { out["doc/" + dc.id] = dc; });
    return out;
  }

  function assemble(parts) {
    var meta = parts["state/meta"] || {};
    var out = {
      version: meta.version || 1,
      org: meta.org || null,
      warehouses: meta.warehouses || [],
      users: meta.users || [],
      settings: meta.settings || {},
      categories: meta.categories || [],
      dataReset: meta.dataReset || "",
      items: [], docs: [], counts: [], transfers: [], pwreq: [], bal: {}, suppliers: [], customers: []
    };
    Object.keys(parts).forEach(function (k) {
      if (k.indexOf("it/") === 0) out.items.push(parts[k]);
      else if (k.indexOf("items/") === 0) out.items = out.items.concat(parts[k] || []);   /* legacy whole-warehouse row */
      else if (k.indexOf("doc/") === 0) out.docs.push(parts[k]);
      else if (k.indexOf("months/") === 0) out.docs = out.docs.concat(parts[k] || []);    /* legacy month row */
      else if (k === "state/bal") out.bal = parts[k] || {};
      else if (k === "state/counts") out.counts = parts[k] || [];
      else if (k === "state/transfers") out.transfers = parts[k] || [];
      else if (k === "state/pwreq") out.pwreq = parts[k] || [];
      else if (k === "state/parties") { out.suppliers = (parts[k] || {}).suppliers || []; out.customers = (parts[k] || {}).customers || []; }
    });
    return out;
  }

  /* ---------- local apply ---------- */
  function applyToDb(k, v) {
    if (!S || !S.db) return false;
    if (k.indexOf("it/") === 0) {
      var id = k.slice(3);
      var arr = S.db.items || (S.db.items = []);
      var ix = -1;
      for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) { ix = i; break; }
      if (v === null) { if (ix > -1) arr.splice(ix, 1); return true; }
      if (ix > -1) arr[ix] = v; else arr.push(v);
      return true;
    }
    if (k.indexOf("doc/") === 0) {
      var did = k.slice(4);
      var ds = S.db.docs || (S.db.docs = []);
      var jx = -1;
      for (var j = 0; j < ds.length; j++) if (ds[j] && ds[j].id === did) { jx = j; break; }
      if (v === null) { if (jx > -1) ds.splice(jx, 1); return true; }
      if (jx > -1) ds[jx] = v; else ds.push(v);
      return true;
    }
    if (k === "state/bal") { S.db.bal = v || {}; if (window.App && App.invalidate) App.invalidate(); return true; }
    if (k === "state/counts") { S.db.counts = v || []; return true; }
    if (k === "state/transfers") { S.db.transfers = v || []; return true; }
    if (k === "state/pwreq") { S.db.pwreq = v || []; return true; }
    if (k === "state/parties") { S.db.suppliers = (v && v.suppliers) || []; S.db.customers = (v && v.customers) || []; return true; }
    if (k === "state/meta") {
      var m = v || {};
      if (m.org) S.db.org = m.org;
      if (m.warehouses) S.db.warehouses = m.warehouses;
      if (m.users) S.db.users = m.users;
      if (m.settings) S.db.settings = m.settings;
      if (m.categories) S.db.categories = m.categories;
      if (S.user) S.user = (S.db.users || []).filter(function (u) { return u.id === S.user.id; })[0] || S.user;
      if (window.App && App.upgradePasswords) App.upgradePasswords();
      return true;
    }
    return false;
  }

  function applyBalInc(inc) {
    if (!S || !S.db || !inc) return;
    var bal = S.db.bal || (S.db.bal = {});
    var touched = false;
    Object.keys(inc).forEach(function (k) {
      var nv = Number(bal[k] || 0) + Number(inc[k] || 0);
      if (nv) { bal[k] = nv; } else { delete bal[k]; }
      touched = true;
    });
    if (touched && window.App && App.invalidate) App.invalidate();
  }

  function persistDb() {
    try { localStorage.setItem("makhzan_erp_v1", JSON.stringify(S.db)); } catch (e) {}
  }

  function safeRender() {
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { pendingRender = true; return; }
    if (rerender) rerender();
  }
  document.addEventListener("focusout", function () {
    if (!pendingRender) return;
    pendingRender = false;
    setTimeout(safeRender, 80);
  });

  /* ---------- outbox ---------- */
  function loadOB() {
    try { outbox = JSON.parse(localStorage.getItem(OB_KEY) || "{}") || {}; } catch (e) { outbox = {}; }
    /* a document queued by an older build may carry a movement with no known server copy:
       drop its increment and let flush() read the server first */
    Object.keys(outbox).forEach(function (k) {
      var j = outbox[k];
      if (j && k.indexOf("doc/") === 0 && (j.base === null || j.base === undefined)) { j.needsBase = true; delete j.inc; }
    });
  }
  function saveOB() { try { localStorage.setItem(OB_KEY, JSON.stringify(outbox)); } catch (e) {} }

  function putRow(k, v, rev) {
    return fetch(base() + "rpc/kv_put", {
      method: "POST",
      headers: hdr(),
      body: JSON.stringify({ p_k: k, p_v: v, p_rev: rev })
    }).then(function (r) {
      if (!r.ok) { var e = new Error("rpc " + r.status); e.status = r.status; throw e; }
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function delRow(k, rev) {
    return fetch(base() + "kv?k=eq." + encodeURIComponent(k) + "&rev=eq." + rev, {
      method: "DELETE",
      headers: hdr({ Prefer: "return=representation" })
    }).then(function (r) {
      if (!r.ok) { var e = new Error("del " + r.status); e.status = r.status; throw e; }
      return r.json().then(function (j) { return (j && j.length) ? true : null; });
    });
  }

  function mergeObj(baseObj, localObj, remoteObj) {
    /* lists (transfers, counts) must stay lists: merging them key by key turns an array into an object */
    if (Array.isArray(localObj) || Array.isArray(remoteObj) || Array.isArray(baseObj)) {
      var lc = JSON.stringify(localObj) !== JSON.stringify(baseObj);
      if (lc) return localObj;
      return remoteObj === undefined ? localObj : remoteObj;
    }
    var out = {}, keys = {};
    [baseObj, localObj, remoteObj].forEach(function (o) { for (var k in (o || {})) keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var b = baseObj ? baseObj[k] : undefined;
      var l = localObj ? localObj[k] : undefined;
      var r = remoteObj ? remoteObj[k] : undefined;
      var lc = JSON.stringify(l) !== JSON.stringify(b);
      var rc = JSON.stringify(r) !== JSON.stringify(b);
      out[k] = lc ? l : (rc ? r : b);
    });
    return out;
  }

  /* a queued operation whose document no longer exists is refused as a whole:
     it leaves the queue, it never touches the balance, and the user is told. */
  function rejectJob(k, job) {
    delete outbox[k]; saveOB();
    delete snap[k]; delete revs[k];
    if (job && !job.del) {
      applyToDb(k, null);
      persistDb(); safeRender();
      toast("العملية دي اترفضت — المستند بتاعها اتمسح، والرصيد ما اتغيرش");
    }
    pullAll();
  }

  /* the server refused this row for this user: it is not ours, so it leaves the queue
     and the local copy, and it is never retried. state/meta stays local only. */
  function forbiddenRow(k, job) {
    delete outbox[k]; saveOB();
    delete snap[k]; delete revs[k];
    if (k !== "state/meta" && k !== "state/bal") {
      applyToDb(k, null);
      persistDb(); safeRender();
    }
    if (window.console) console.warn("row refused by server:", k);
  }

  function conflict(k, job, next) {
    return fetch(base() + "kv?select=k,v,rev&k=eq." + encodeURIComponent(k), { headers: hdr() })
      .then(function (r) { return r.json(); })
      .then(function (rows) {
        var row = (rows || [])[0];
        if (!row) {
          if (job.del) { delete outbox[k]; saveOB(); next(); return; }
          revs[k] = 0;
          /* the row is gone: write it again through the same call, so its effect on the balance is applied too */
          var again = (job.inc !== undefined) ? applyDoc(k, job) : putRow(k, job.v, 0);
          return again.then(function (res) {
            if (res && res.gone) { rejectJob(k, job); next(); return; }
            var nv2 = (res && typeof res === "object" && res.bal !== undefined) ? res.rev : res;
            if (res && typeof res === "object" && res.bal) {
              S.db.bal = res.bal; snap["state/bal"] = JSON.stringify(res.bal);
              if (res.brev) revs["state/bal"] = res.brev;
              if (window.App && App.invalidate) App.invalidate();
            }
            if (nv2 === null || nv2 === undefined) { next(); return; }
            revs[k] = nv2;
            snap[k] = JSON.stringify(job.v);
            delete outbox[k]; saveOB();
            persistDb(); safeRender();
            next();
          });
        }
        var merged = mergeObj(job.base, job.v, row.v);
        revs[k] = row.rev;
        if (job.inc !== undefined && window.App && App.balDelta) job.inc = App.balDelta(row.v, job.del ? null : merged);
        var retry = (job.inc !== undefined) ? applyDoc(k, job) : putRow(k, merged, row.rev);
        return retry.then(function (res) {
          if (res && res.gone) { rejectJob(k, job); next(); return; }
          var nv = (res && typeof res === "object" && res.bal !== undefined) ? res.rev : res;
          if (res && typeof res === "object" && res.bal !== undefined && res.bal) {
            S.db.bal = res.bal; snap["state/bal"] = JSON.stringify(res.bal);
            if (res.brev) revs["state/bal"] = res.brev;
            if (window.App && App.invalidate) App.invalidate();
          }
          if (nv === null || nv === undefined) { next(); return; }
          revs[k] = nv;
          snap[k] = JSON.stringify(merged);
          delete outbox[k]; saveOB();
          applyToDb(k, merged); persistDb(); safeRender();
          toast("حد تاني كان بيعدّل نفس البيانات — اتحفظ الدمج");
          next();
        });
      });
  }

  /* A document this device has never read from the server. Its movement is not sent until the server copy
     is read: if the server already has that document, only the difference goes, and if the two copies agree
     nothing goes at all — so a stale device can never add a movement twice. */
  function resolveDocBase(k, job) {
    return fetch(base() + "kv?select=k,v,rev&k=eq." + encodeURIComponent(k), { headers: hdr() })
      .then(function (r) { if (!r.ok) throw new Error("base " + r.status); return r.json(); })
      .then(function (rows) {
        var row = (rows || [])[0];
        delete job.needsBase;
        if (!row) {
          /* the server does not have it: it really is new, so its full movement is the difference */
          job.base = null;
          job.inc = (window.App && App.balDelta) ? App.balDelta(null, job.v) : {};
          applyBalInc(job.inc);
          return;
        }
        revs[k] = row.rev;
        job.base = row.v;
        if (JSON.stringify(job.v) === JSON.stringify(row.v)) {
          /* same document, same numbers: nothing to send, nothing to add */
          snap[k] = JSON.stringify(row.v);
          delete outbox[k]; saveOB();
          return;
        }
        job.inc = (window.App && App.balDelta) ? App.balDelta(row.v, job.v) : {};
        applyBalInc(job.inc);
      });
  }

  /* one call = one database transaction: the movement row and the balance move together */
  function applyDoc(k, job) {
    var rev = revs[k] === undefined ? 0 : revs[k];
    return fetch(base() + "rpc/kv_apply_doc", {
      method: "POST", headers: hdr(),
      body: JSON.stringify({ p_k: k, p_v: job.del ? null : job.v, p_rev: rev, p_del: !!job.del, p_inc: job.inc || {} })
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          try {
            var j = JSON.parse(t);
            if (j && String(j.code) === "40001") return null;
            if (j && String(j.code) === "40009") return { gone: true };
          } catch (e) {}
          throw new Error("apply " + r.status);
        });
      }
      return r.json().then(function (j) { return { rev: j && j.rev, bal: j && j.bal, brev: j && j.brev }; });
    });
  }

  /* periodic audit: the server recounts the movements and compares them with the stored balance,
     inside one transaction, and repairs any difference there. A device never writes the balance
     itself, so a device that is behind can never overwrite a correct number with an old one. */
  function verifyBal(cb) {
    if (!cfg() || !ready) { if (cb) cb(null); return; }
    if (Object.keys(outbox).length) { if (cb) cb(null); return; }
    if (navigator.onLine === false) { if (cb) cb(null); return; }
    fetch(base() + "rpc/kv_audit_bal", { method: "POST", headers: hdr(), body: "{}" })
      .then(function (r) { if (!r.ok) throw new Error("audit " + r.status); return r.json(); })
      .then(function (j) {
        if (!j) { if (cb) cb(null); return; }
        if (j.bal && S && S.db) {
          var nj = JSON.stringify(j.bal), was = JSON.stringify(S.db.bal || {});
          snap["state/bal"] = nj;
          if (j.brev) revs["state/bal"] = j.brev;
          if (nj !== was) {
            S.db.bal = j.bal;
            if (window.App && App.invalidate) App.invalidate();
            persistDb(); safeRender();
          }
        }
        if (j.fixed) toast("اتصلح فرق في الأرصدة");
        if (cb) cb({ ok: !j.fixed, fixed: !!j.fixed, checked: j.keys, diffs: j.diffs });
      })
      .catch(function () { if (cb) cb(null); });
  }

  function flush() {
    if (flushing || !cfg() || !authTok) return;
    var keys = Object.keys(outbox);
    if (!keys.length) { okStatus(); return; }
    if (navigator.onLine === false) { setStatus("offline"); return; }
    flushing = true; setStatus("syncing");
    var i = 0, wrote = false;
    function step() {
      if (i >= keys.length) {
        flushing = false; saveOB();
        if (Object.keys(outbox).length) setStatus("offline"); else okStatus();
        if (wrote) {
          bumpVer(0);
          announce();                              /* الأجهزة التانية تعرف في نفس اللحظة */
          /* المستند اللي كان معلّقًا واترفع دلوقتي: ياخد رقمه حالًا مش بعد ٣٠ ثانية */
          if (hasPendingNo()) { lastPendingTry = 0; setTimeout(function () { try { assignPending(null, true); } catch (e) {} }, 400); }
        }
        return;
      }
      var k = keys[i++];
      var job = outbox[k];
      if (!job) return step();
      if (job.needsBase) {
        /* read the server copy first, then come back to this same row */
        keys.splice(i - 1, 0, k);
        resolveDocBase(k, job).then(step).catch(function () { flushing = false; setStatus("offline"); });
        return;
      }
      var rev = revs[k] === undefined ? 0 : revs[k];
      var call = (job.inc !== undefined) ? applyDoc(k, job) : (job.del ? delRow(k, rev) : putRow(k, job.v, rev));
      call.then(function (res) {
        if (res && res.gone) { rejectJob(k, job); step(); return; }
        if (res === null || res === undefined) { conflict(k, job, step); return; }
        wrote = true;
        if (res && typeof res === "object" && res.bal !== undefined) {
          if (!job.del) { revs[k] = res.rev; snap[k] = JSON.stringify(job.v); }
          else { delete snap[k]; delete revs[k]; }
          if (res.bal) {
            S.db.bal = res.bal; snap["state/bal"] = JSON.stringify(res.bal);
            if (res.brev) revs["state/bal"] = res.brev;
            if (window.App && App.invalidate) App.invalidate();
          }
        } else if (!job.del) { revs[k] = res; snap[k] = JSON.stringify(job.v); }
        else { delete snap[k]; delete revs[k]; }
        delete outbox[k]; saveOB();
        step();
      }).catch(function (err) {
        if (err && err.status === 403) { forbiddenRow(k, job); step(); return; }
        flushing = false; saveOB(); setStatus("offline");
      });
    }
    step();
  }

  /* a device holding an empty copy must never push it over real data on the server */
  function serverHasData() {
    for (var k in snap) { if (k.indexOf("it/") === 0 || k.indexOf("doc/") === 0) return true; }
    try {
      var meta = snap["state/meta"] ? JSON.parse(snap["state/meta"]) : null;
      if (meta && (meta.users || []).length) return true;
    } catch (e) {}
    return false;
  }
  function localIsEmpty() {
    var d = (S && S.db) ? S.db : {};
    return !(d.items || []).length && !(d.users || []).length;
  }
  var emptyRefusedAt = 0;

  function sync() {
    /* never write without a signed-in session: a device that is not signed in holds the demo seed,
       and pushing it put demo items into the real data (the server accepts new rows, not updates) */
    if (!cfg() || !ready || !authTok) return;
    if (localIsEmpty() && serverHasData()) {
      if (Date.now() - emptyRefusedAt > 60000) {
        emptyRefusedAt = Date.now();
        toast("النسخة اللي على الجهاز ده فاضية — اترفض رفعها فوق بيانات السيرفر، وتم التحديث من السيرفر");
        pullAll();
      }
      return;
    }
    var now = slices(S.db);
    /* a device holding an older account list must never wipe a password the server already has */
    try {
      var localMeta = now["state/meta"], snapMeta = snap["state/meta"] ? JSON.parse(snap["state/meta"]) : null;
      if (localMeta && snapMeta && localMeta.users && snapMeta.users) {
        var byName = {};
        snapMeta.users.forEach(function (u) { if (u && u.username) byName[String(u.username).toLowerCase()] = u; });
        localMeta.users = localMeta.users.map(function (u) {
          var sv = u && u.username ? byName[String(u.username).toLowerCase()] : null;
          if (sv && sv.pwHash && !u.pwHash) {
            var cp = JSON.parse(JSON.stringify(u));
            cp.pwHash = sv.pwHash; cp.pwSalt = sv.pwSalt; cp.pwAlgo = sv.pwAlgo;
            return cp;
          }
          return u;
        });
      }
    } catch (eU) {}
    var dirty = false;
    Object.keys(now).forEach(function (k) {
      if (k === "state/meta") return;
      if (JSON.stringify(now[k]) !== snap[k]) dirty = true;
    });
    if (dirty) now["state/meta"].stamp = Date.now();
    Object.keys(now).forEach(function (k) {
      if (k === "state/bal") return;                 /* the server keeps the balance, not the client */
      /* never claim the parties row with an empty list: a fresh device must not overwrite the real one */
      if (k === "state/parties" && snap[k] === undefined && !((now[k].suppliers || []).length) && !((now[k].customers || []).length)) return;
      /* only the owner writes the parties row; everyone else reads it and adds through party_add */
      if (k === "state/parties" && !(S.user && S.user.role === "owner")) return;
      /* parties: never let a device push a shorter list than the server already has.
         a stale copy (or a fresh install with seed data) used to wipe the real suppliers. */
      if (k === "state/parties") {
        var pbase = snap[k] ? JSON.parse(snap[k]) : { suppliers: [], customers: [] };
        var union = function (a, b) {
          var out = [], seen = {};
          (a || []).forEach(function (x) { if (x && x.id && !seen[x.id]) { seen[x.id] = 1; out.push(x); } });
          (b || []).forEach(function (x) { if (x && x.id && !seen[x.id]) { seen[x.id] = 1; out.push(x); } });
          return out;
        };
        var mergedP = {
          suppliers: union(now[k].suppliers, pbase.suppliers),
          customers: union(now[k].customers, pbase.customers)
        };
        if (JSON.stringify(mergedP) !== JSON.stringify(now[k])) {
          now[k] = mergedP;
          S.db.suppliers = mergedP.suppliers;
          S.db.customers = mergedP.customers;
        }
      }
      var json = JSON.stringify(now[k]);
      if (snap[k] === json) return;
      if (outbox[k]) { outbox[k].v = now[k]; return; }
      var job = { v: now[k], base: snap[k] ? JSON.parse(snap[k]) : null };
      /* an item row the server never had, that this device already held when it opened, is a stale or
         demo copy: pushing it put demo items into the real data. Only items created on this device go up. */
      if (k.indexOf("it/") === 0 && revs[k] === undefined && bootItems[k.slice(3)]) return;
      if (k.indexOf("doc/") === 0 && window.App && App.balDelta) {
        if (job.base) { job.inc = App.balDelta(job.base, now[k]); applyBalInc(job.inc); }
        /* a document we never read from the server: never send its movement blind. A device holding an old
           copy would otherwise add the whole quantity to the balance a second time. flush() reads the
           server copy first and sends only the difference. */
        else { job.needsBase = true; }
      }
      outbox[k] = job;
    });
    Object.keys(snap).forEach(function (k) {
      if (k === VER_KEY || k === "state/bal" || k === "state/balcheck" || k === "state/tomb") return;
      if (now[k] !== undefined || outbox[k]) return;
      var djob = { v: null, del: true, base: snap[k] ? JSON.parse(snap[k]) : null };
      if (k.indexOf("doc/") === 0 && window.App && App.balDelta) { djob.inc = App.balDelta(djob.base, null); applyBalInc(djob.inc); }
      outbox[k] = djob;
    });
    saveOB();
    if (Object.keys(outbox).length) { setStatus("syncing"); flush(); }
  }

  function readVer() {
    return fetch(base() + "kv?select=v&k=eq." + encodeURIComponent(VER_KEY), { headers: hdr() })
      .then(function (r) { if (!r.ok) throw new Error("ver " + r.status); return r.json(); })
      .then(function (rows) { return Number(((rows && rows[0] && rows[0].v) || {}).n || 0); });
  }
  function bumpVer(tries) {
    return fetch(base() + "kv?select=v,rev&k=eq." + encodeURIComponent(VER_KEY), { headers: hdr() })
      .then(function (r) { return r.json(); })
      .then(function (rows) {
        var row = (rows || [])[0];
        var cur = Number((row && row.v && row.v.n) || 0);
        var next = { n: cur + 1, at: Date.now() };
        return putRow(VER_KEY, next, row ? row.rev : 0).then(function (nv) {
          if (nv === null || nv === undefined) {
            if ((tries || 0) < 2) return bumpVer((tries || 0) + 1);
            return;
          }
          lastVer = next.n;
        });
      }).catch(function () {});
  }

  var docsFrom = "";        /* earliest movement date held in memory */
  var DOCS_DAYS = 180;      /* how far back the app loads movements when it opens */

  function windowFrom(days) {
    var d = new Date();
    d.setDate(d.getDate() - (days || DOCS_DAYS));
    return d.toISOString().slice(0, 10);
  }

  /* the API returns at most 1000 rows per request, so every read pages until a short page arrives */
  function fetchPaged(qs) {
    var rows = [], off = 0, PAGE = 1000;
    function step() {
      return fetch(base() + "kv?" + qs + "&order=k.asc", {
        cache: "no-store",
        headers: hdr({ "Range-Unit": "items", Range: off + "-" + (off + PAGE - 1) })
      }).then(function (r) {
        if (!r.ok) throw new Error("read " + r.status);
        return r.json();
      }).then(function (chunk) {
        rows = rows.concat(chunk || []);
        if (!chunk || chunk.length < PAGE) return rows;
        off += PAGE;
        return step();
      });
    }
    return step();
  }

  function loadMissingDocs(fromISO, cb) {
    if (!cfg() || !ready) { if (cb) cb(false); return; }
    if (docsFrom && fromISO >= docsFrom) { if (cb) cb(true); return; }
    fetchPaged("select=k,v,rev,at&k=like.doc/*&v-%3E%3Edate=gte." + encodeURIComponent(fromISO))
      .then(function (rows) {
        noteAt(rows);
        var changed = applyRows(rows, false);
        if (!docsFrom || fromISO < docsFrom) docsFrom = fromISO;
        if (changed) { persistDb(); safeRender(); }
        if (cb) cb(true);
      })
      .catch(function () { if (cb) cb(false); });
  }

  /* the API returns at most 1000 rows per request, so the state is read in pages until a short page arrives */
  function fetchAllRows() {
    var rows = [], off = 0, PAGE = 1000;
    function step() {
      return fetch(base() + "kv?select=k,v,rev,at&order=k.asc", {
        headers: hdr({ "Range-Unit": "items", Range: off + "-" + (off + PAGE - 1) })
      }).then(function (r) {
        if (!r.ok) throw new Error("read " + r.status);
        return r.json();
      }).then(function (chunk) {
        rows = rows.concat(chunk || []);
        if (!chunk || chunk.length < PAGE) return rows;
        off += PAGE;
        return step();
      });
    }
    return step();
  }

  function noteAt(rows) {
    var mx = 0;
    (rows || []).forEach(function (r) { var t = Date.parse(r && r.at); if (t > mx) mx = t; });
    if (!mx) return;
    if (lastAt) { var cur = Date.parse(lastAt); if (cur && cur > mx) mx = cur; }
    lastAt = new Date(mx - 3000).toISOString();   /* 3s overlap: a row written while we were reading is never skipped */
  }

  function applyRows(rows, sweep, keepDocs) {
    var seen = {}, changed = false;
    (rows || []).forEach(function (row) {
      seen[row.k] = 1;
      if (row.k === VER_KEY) { lastVer = Number((row.v || {}).n || 0); return; }
      if (outbox[row.k]) return;
      revs[row.k] = row.rev;
      var json = JSON.stringify(row.v);
      if (snap[row.k] === json) return;
      snap[row.k] = json;
      if (applyToDb(row.k, row.v)) changed = true;
    });
    if (sweep) {
      Object.keys(snap).forEach(function (k) {
        if (seen[k] || outbox[k]) return;
        if (keepDocs && k.indexOf("doc/") === 0) return;
        delete snap[k]; delete revs[k];
        if (applyToDb(k, null)) changed = true;
      });
    }
    return changed;
  }

  /* refresh: read only the rows that changed since the last read (a few KB instead of the whole state) */
  function pullDelta() {
    if (!cfg() || !ready || flushing) return;
    if (navigator.onLine === false) { setStatus("offline"); return; }
    var rows = [], off = 0, PAGE = 1000;
    function step() {
      return fetch(base() + "kv?select=k,v,rev,at&at=gt." + encodeURIComponent(lastAt) + "&order=at.asc", {
        headers: hdr({ "Range-Unit": "items", Range: off + "-" + (off + PAGE - 1) })
      }).then(function (r) {
        if (!r.ok) throw new Error("delta " + r.status);
        return r.json();
      }).then(function (chunk) {
        rows = rows.concat(chunk || []);
        if (!chunk || chunk.length < PAGE) return rows;
        off += PAGE;
        return step();
      });
    }
    step().then(function (all) {
      noteAt(all);
      var changed = applyRows(all, false);
      if (changed) { persistDb(); safeRender(); toast("وصل تحديث من مستخدم تاني"); }
      if (Object.keys(outbox).length) { flush(); } else { okStatus(); }
      if (Date.now() - lastReconcile > RECONCILE_MS) pullAll();
    }).catch(function () { pullAll(); });
  }

  /* full pull: the whole state in one request (boot, and an occasional reconcile for deletions) */
  function pullAll() {
    if (!cfg() || !ready || flushing) return;
    if (navigator.onLine === false) { setStatus("offline"); return; }
    fetchPaged("select=k,v,rev,at&k=not.like.doc/*")
      .then(function (rows) {
        noteAt(rows);
        var changed = applyRows(rows, true, true);
        lastReconcile = Date.now();
        if (changed) { persistDb(); safeRender(); toast("وصل تحديث من مستخدم تاني"); }
        if (Object.keys(outbox).length) { flush(); } else { okStatus(); }
      })
      .catch(function () { setStatus("offline"); });
  }

  /* cheap poll: ask one small row whether anything changed; pull everything only when it did */
  function poll() {
    if (!cfg() || !ready || flushing) return;
    if (typeof document !== "undefined" && document.hidden) return;   /* مش بنسأل وإحنا في الخلفية */
    if (navigator.onLine === false) { setStatus("offline"); return; }
    if (hasPendingNo()) assignPending();
    readVer().then(function (n) {
      if (n !== lastVer) { lastVer = n; pullDelta(); return; }
      if (Object.keys(outbox).length) { flush(); } else { okStatus(); }
    }).catch(function () { setStatus("offline"); });
  }

  /* ---------- لحظي بين الأجهزة ---------- */
  /* 1) نفس المتصفح (أكتر من تاب): BroadcastChannel — فوري ومفيش أي طلب شبكة
     2) أجهزة تانية: Supabase Realtime broadcast لو المشروع مفعّله؛ لو مش مفعّل أو قطع،
        البول السريع فوق بيغطي في أقل من ثانية ونص.
     الاتنين قراءة/تنبيه بس: مفيش أي كتابة ومفيش أي إعادة تحميل للصفحة. */
  var rtCh = null, rtWs = null, rtOk = false, rtTries = 0, rtTimer = null, rtTopic = "makhzan-sync";
  var pullSoon = (function () {
    var t = null;
    return function (ms) {
      if (t) clearTimeout(t);
      t = setTimeout(function () { t = null; try { pullDelta(); } catch (e) {} }, ms || 120);
    };
  })();

  function localChannel() {
    if (rtCh || typeof BroadcastChannel === "undefined") return rtCh;
    try {
      rtCh = new BroadcastChannel("makhzan-sync");
      rtCh.onmessage = function (e) { if (e && e.data && e.data.k === "moved") pullSoon(50); };
    } catch (e) { rtCh = null; }
    return rtCh;
  }
  function announce() {
    try { if (localChannel()) rtCh.postMessage({ k: "moved", at: Date.now() }); } catch (e) {}
    try {
      if (rtOk && rtWs && rtWs.readyState === 1) {
        rtWs.send(JSON.stringify({
          topic: "realtime:" + rtTopic, event: "broadcast", payload: { type: "broadcast", event: "moved", payload: { at: Date.now() } }, ref: null
        }));
      }
    } catch (e) {}
  }
  function realtimeConnect() {
    if (rtWs || !cfg() || !authTok || navigator.onLine === false) return;
    if (rtTries >= 3) return;                 /* فشل ٣ مرات: نسيب البول السريع يشتغل وخلاص */
    rtTries++;
    var c = cfg();
    var url = String(c.url).replace(/^http/, "ws").replace(/\/+$/, "") +
      "/realtime/v1/websocket?apikey=" + encodeURIComponent(c.key) + "&vsn=1.0.0";
    try { rtWs = new WebSocket(url); } catch (e) { rtWs = null; return; }
    var joined = false;
    rtWs.onopen = function () {
      try {
        rtWs.send(JSON.stringify({
          topic: "realtime:" + rtTopic, event: "phx_join",
          payload: { config: { broadcast: { self: false }, presence: { key: "" }, postgres_changes: [] }, access_token: authTok },
          ref: "1"
        }));
      } catch (e) {}
    };
    rtWs.onmessage = function (ev) {
      var m = null;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m && m.event === "phx_reply" && m.payload && m.payload.status === "ok") { joined = true; rtOk = true; return; }
      if (m && m.event === "broadcast" && m.payload && m.payload.event === "moved") pullSoon(80);
      if (m && m.event === "phx_error") { rtOk = false; }
    };
    rtWs.onclose = function () {
      rtOk = false; rtWs = null;
      if (rtTimer) clearTimeout(rtTimer);
      rtTimer = setTimeout(realtimeConnect, 15000);   /* إعادة محاولة هادية، من غير ما تزعج */
    };
    rtWs.onerror = function () { try { rtWs.close(); } catch (e) {} };
    setTimeout(function () { if (!joined && rtWs) { try { rtWs.close(); } catch (e) {} } }, 8000);
  }

  function push(d) {
    if (!cfg() || !ready) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { pushTimer = null; sync(); }, 500);
  }

  /* Movements that were still on the device when someone signed out are kept here instead of being
     thrown away with the local copy, and go back into the queue on the next sign-in of the same account. */
  function parkOutbox() {
    var n = 0;
    try {
      var keys = Object.keys(outbox);
      n = keys.length;
      if (!n) return 0;
      localStorage.setItem(PARK_KEY, JSON.stringify({ u: authUid || "", at: Date.now(), jobs: outbox }));
    } catch (e) { return 0; }
    return n;
  }
  function restoreParked() {
    try {
      var raw = localStorage.getItem(PARK_KEY);
      if (!raw) return 0;
      var p = JSON.parse(raw);
      if (!p || !p.jobs) { localStorage.removeItem(PARK_KEY); return 0; }
      if (p.u && authUid && p.u !== authUid) return 0;   /* another account's movements: leave them alone */
      var n = 0;
      Object.keys(p.jobs).forEach(function (k) {
        if (outbox[k]) return;
        var job = p.jobs[k];
        if (!job) return;
        job.needsBase = true;      /* read the server copy first, so nothing is counted twice */
        outbox[k] = job;
        n++;
      });
      localStorage.removeItem(PARK_KEY);
      if (n) saveOB();
      return n;
    } catch (e) { return 0; }
  }
  var started = false;
  function start(state, rerenderFn) {
    S = state; rerender = rerenderFn;
    try { ((state && state.db && state.db.items) || []).forEach(function (it) { if (it && it.id) bootItems[it.id] = 1; }); } catch (eB) {}
    loadOB();
    restoreParked();
    if (!cfg() || started) return;
    started = true;
    var fromISO = windowFrom(DOCS_DAYS);
    Promise.all([
      fetchPaged("select=k,v,rev,at&k=not.like.doc/*"),
      fetchPaged("select=k,v,rev,at&k=like.doc/*&v-%3E%3Edate=gte." + encodeURIComponent(fromISO))
    ])
      .then(function (both) {
        var rows = (both[0] || []).concat(both[1] || []);
        docsFrom = fromISO;
        ready = true;
        var parts = {};
        (rows || []).forEach(function (row) {
          if (row.k === VER_KEY) { lastVer = Number((row.v || {}).n || 0); return; }
          parts[row.k] = row.v;
          revs[row.k] = row.rev;
          snap[row.k] = JSON.stringify(row.v);
        });
        noteAt(rows);
        lastReconcile = Date.now();
        /* حركة اتحفظت على الجهاز في وقت كانت المزامنة فيه واقفة (مفيش نت أو الجلسة خلصت):
           السيرفر مش عنده المستند ده، فلازم يترفع بدل ما تتمسح لما نسخة السيرفر تحل محل نسختنا.
           بنحطه في الطابور قبل الاستبدال، وneedsBase بتخلي الرفع يقرأ نسخة السيرفر الأول
           فمفيش أي احتمال لخصم مرتين. */
        try {
          var __localDocs = (S.db && S.db.docs) || [];
          var __queued = 0;
          __localDocs.forEach(function (d) {
            if (!d || !d.id) return;
            var k = "doc/" + d.id;
            if (parts[k] !== undefined) return;   /* السيرفر عنده المستند ده بالفعل */
            if (outbox[k]) return;
            outbox[k] = { v: d, needsBase: true };
            __queued++;
          });
          if (__queued) { saveOB(); setStatus("syncing"); }
        } catch (eQ) {}
        var remote = assemble(parts);
        /* first load on a device that still holds parties from the browser-only days: merge them into
           the server list once (union by id). After that the server copy is the source of truth. */
        var preDb = S.db || {};
        if (!preDb.partiesStamp) {
          var haveS = {}; (remote.suppliers || []).forEach(function (p) { haveS[p.id] = 1; });
          (preDb.suppliers || []).forEach(function (p) { if (p && p.id && !haveS[p.id]) remote.suppliers.push(p); });
          var haveC = {}; (remote.customers || []).forEach(function (p) { haveC[p.id] = 1; });
          (preDb.customers || []).forEach(function (p) { if (p && p.id && !haveC[p.id]) remote.customers.push(p); });
        }
        remote.partiesStamp = Date.now();
        var remoteHas = (remote.items || []).length || (remote.docs || []).length || (remote.warehouses || []).length;
        var localHas = (S.db.items || []).length || (S.db.docs || []).length;
        if (remoteHas) {
          var localStamp = Number(S.db.cloudStamp || 0);
          var remoteStamp = Number((parts["state/meta"] || {}).stamp || 0);
          if (true) {   /* cloud is the source of truth on every load: a stale device must never push its old copy back */
            var merged = remote;
            merged.cloudStamp = remoteStamp;
            S.db = merged;
            /* a document saved while the network was down is still queued here: keep it on screen until it is sent */
            Object.keys(outbox).forEach(function (k) {
              if (k.indexOf("doc/") === 0 && outbox[k] && outbox[k].v) { try { applyToDb(k, outbox[k].v); } catch (e) {} }
            });
            if (window.App && App.invalidate) App.invalidate();
            /* the server list replaces ours on every load: match the signed-in person by id,
               then by username, so a fresh login is never thrown back to the login screen */
            if (S.user) {
              var me = (S.db.users || []).filter(function (u) { return u.id === S.user.id; })[0];
              if (!me && S.user.username) {
                me = (S.db.users || []).filter(function (u) { return String(u.username || "").toLowerCase() === String(S.user.username).toLowerCase(); })[0];
              }
              S.user = me || S.user;
              if (me && window.App && App.setSession) { try { App.setSession(me.id); } catch (e4) {} }
            }
            try { localStorage.setItem("makhzan_erp_v1", JSON.stringify(merged)); } catch (e) {}
            if (rerender) rerender();
            /* the cloud copy replaced ours: upgrade any password still stored as text */
            if (window.App && App.upgradePasswords) App.upgradePasswords();
          }
        }
        if (!S.db.partiesStamp) S.db.partiesStamp = Date.now();
        persistDb();
        sync();
        pollTimer = setInterval(poll, POLL_MS);
        try { localChannel(); realtimeConnect(); } catch (eRt) {}
        /* a document saved while the network was down takes its number now, oldest first */
        setTimeout(function () { try { assignPending(null, true); } catch (e) {} }, 1500);
        setTimeout(function () { verifyBal(); }, 1200);
        setInterval(function () { if (!flushing) verifyBal(); }, 600000);
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) { hiddenAt = Date.now(); return; }
          if (!rtWs) realtimeConnect();
          poll();   /* رجعت للشاشة: اسأل حالًا */
        });
        window.addEventListener("online", function () { setStatus("syncing"); sync(); flush(); poll(); });
        window.addEventListener("offline", function () { setStatus("offline"); });
        if (navigator.onLine === false) setStatus("offline");
        /* من غير جلسة سيرفر القراءة بترجع صفر صفوف، فالبرنامج بيشتغل محلي:
           الشريحة تقول الحقيقة من أول لحظة بدل «متزامن» */
        if (!authTok) setStatus("auth");
      })
      .catch(function (e) {
        ready = true;
        setStatus("offline");
        if (window.console) console.warn("cloud start failed", e && e.message);
        pollTimer = setInterval(function () { sync(); poll(); }, POLL_MS);
      });
  }

  /* ---------- server login (Supabase Auth) ---------- */
  var AUTH_KEY = "makhzan_auth";
  var authTok = null, authUid = null, authExp = 0, authRef = null;
  function authBase() { var c = cfg(); return c ? String(c.url).replace(/\/+$/, "") : ""; }
  function authHeader() { return authTok ? { Authorization: "Bearer " + authTok } : {}; }
  function loadAuth() {
    try {
      var j = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
      if (j && j.t) { authTok = j.t; authUid = j.u || null; authExp = j.e || 0; authRef = j.r || null; }
    } catch (e) {}
  }
  function saveAuth() {
    try { localStorage.setItem(AUTH_KEY, JSON.stringify({ t: authTok, u: authUid, e: authExp, r: authRef })); } catch (e) {}
  }
  function signOut() {
    authTok = null; authUid = null; authExp = 0; authRef = null;
    try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
  }
  function refreshToken() {
    var c = cfg();
    if (!c || !authRef) return Promise.resolve(authTok);
    return fetch(authBase() + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: c.key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: authRef })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.access_token) {
        authTok = j.access_token;
        authExp = Date.now() + (j.expires_in || 3600) * 1000;
        if (j.refresh_token) authRef = j.refresh_token;
        saveAuth();
        return authTok;
      }
      /* refresh token راح أو انتهى: التوكن القديم ميت، فنسجّل خروج ونقول للمستخدم يسجّل دخول
         بدل ما نفضل نحاول بتوكن منتهي والشريحة تقول «غير متصل» */
      signOut();
      setStatus("auth");
      return null;
    }).catch(function () { return authTok; });
  }
  function ensureToken() {
    if (!authTok) loadAuth();
    if (!authTok) return Promise.resolve(null);
    if (authExp && Date.now() < authExp - 120000) return Promise.resolve(authTok);
    return refreshToken();
  }
  loadAuth();
  if (!authTok) status = "auth";
  setInterval(function () { ensureToken(); }, 600000);

  /* A session that expired used to leave the device on "غير متصل" for ever: the first read failed, the
     device never became ready, and every movement after that stayed on the device. One 401 now refreshes
     the session and repeats the same call once; if the session cannot be refreshed the chip says so
     instead of pretending the network is down. */
  var rawFetch = window.fetch ? window.fetch.bind(window) : null;
  var refreshing = null;
  function refreshOnce() {
    if (!refreshing) {
      refreshing = refreshToken().then(function (t) { refreshing = null; return t; },
                                       function () { refreshing = null; return null; });
    }
    return refreshing;
  }
  if (rawFetch) {
    window.fetch = function (url, opts) {
      var mine = false;
      try { mine = !!base() && String(url).indexOf(base()) === 0; } catch (e) { mine = false; }
      if (!mine) return rawFetch(url, opts);
      return rawFetch(url, opts).then(function (r) {
        if (r.status !== 401) return r;
        return refreshOnce().then(function (t) {
          if (!t) { setStatus("auth"); return r; }
          var o = {};
          for (var k in (opts || {})) o[k] = opts[k];
          o.headers = hdr(o.headers);
          setTimeout(function () { try { flush(); } catch (e) {} }, 60);
          return rawFetch(url, o);
        });
      });
    };
  }
  function profile() {
    if (!authTok || !authUid) return Promise.resolve(null);
    return fetch(base() + "profiles?select=username,name,role,home_wh,edit_whs,view_whs&id=eq." + authUid, { headers: hdr(authHeader()) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) { return rows && rows[0] ? rows[0] : null; })
      .catch(function () { return null; });
  }
  function login(email, password) {
    var c = cfg();
    if (!c) return Promise.resolve(null);
    return fetch(authBase() + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: c.key, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) {
      return r.json().then(function (j) {
        if (r.ok && j && j.access_token) {
          authTok = j.access_token;
          authUid = (j.user && j.user.id) || null;
          authExp = Date.now() + (j.expires_in || 3600) * 1000;
          authRef = j.refresh_token || null;
          saveAuth();
          return profile().then(function (pr) { return { ok: true, profile: pr }; });
        }
        var code = (j && (j.error_code || j.error)) || "";
        var desc = (j && (j.error_description || j.msg)) || "";
        var bad = code === "invalid_credentials" || code === "invalid_grant" || /invalid login credentials/i.test(desc);
        return { ok: false, badCredentials: bad, code: code || null };
      });
    }).catch(function () { return { ok: false, offline: true }; });
  }

  /* ---------- server-side calls that every signed-in role may use ---------- */
  function rpcCall(name, body) {
    return ensureToken().then(function () {
      return fetch(base() + "rpc/" + name, { method: "POST", headers: hdr(), body: JSON.stringify(body || {}) })
        .then(function (r) {
          return r.text().then(function (t) {
            var j = null;
            try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
            if (!r.ok) {
              var err = new Error((j && (j.message || j.details || j.hint)) || ("خطأ " + r.status));
              err.status = r.status;
              err.code = (j && j.code) || null;
              throw err;
            }
            return j;
          });
        });
    });
  }

  /* keep the local parties list in step with a row the server just wrote,
     so the sync does not try to push it back */
  function adoptParty(kind, party) {
    if (!S || !S.db || !party) return;
    var list = kind === "customer" ? (S.db.customers || (S.db.customers = [])) : (S.db.suppliers || (S.db.suppliers = []));
    var found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === party.id) { list[i] = party; found = true; break; }
    }
    if (!found) list.push(party);
    snap["state/parties"] = JSON.stringify({ suppliers: S.db.suppliers || [], customers: S.db.customers || [] });
    if (outbox["state/parties"]) { delete outbox["state/parties"]; saveOB(); }
  }

  function addParty(kind, data) {
    if (!cfg() || !authTok) return Promise.reject(new Error("الجلسة محتاجة تسجيل دخول للسيرفر تاني — اعمل خروج ودخول"));
    return rpcCall("party_add", {
      p_kind: kind === "customer" ? "customer" : "supplier",
      p_name: data.name,
      p_phone: data.phone || null,
      p_address: data.address || null,
      p_notes: data.notes || null
    }).then(function (party) { adoptParty(kind, party); return party; });
  }

  function updateParty(kind, id, data) {
    if (!cfg() || !authTok) return Promise.reject(new Error("الجلسة محتاجة تسجيل دخول للسيرفر تاني — اعمل خروج ودخول"));
    return rpcCall("party_update", {
      p_kind: kind === "customer" ? "customer" : "supplier",
      p_id: id,
      p_name: data.name,
      p_phone: data.phone || null,
      p_address: data.address || null,
      p_notes: data.notes || null
    }).then(function (party) { adoptParty(kind, party); return party; });
  }

  function dropParty(kind, id, mode) {
    if (!S || !S.db) return;
    var list = kind === "customer" ? (S.db.customers || []) : (S.db.suppliers || []);
    if (mode === "hidden") {
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) list[i].hidden = true;
    } else {
      var out = list.filter(function (x) { return !x || x.id !== id; });
      if (kind === "customer") S.db.customers = out; else S.db.suppliers = out;
    }
    snap["state/parties"] = JSON.stringify({ suppliers: S.db.suppliers || [], customers: S.db.customers || [] });
    if (outbox["state/parties"]) { delete outbox["state/parties"]; saveOB(); }
  }

  function deleteParty(kind, id) {
    if (!cfg() || !authTok) return Promise.reject(new Error("الجلسة محتاجة تسجيل دخول للسيرفر تاني — اعمل خروج ودخول"));
    return rpcCall("party_delete", {
      p_kind: kind === "customer" ? "customer" : "supplier",
      p_id: id
    }).then(function (res) {
      dropParty(kind, id, res && res.mode);
      return res;
    });
  }

  function auditFeed(p) {
    p = p || {};
    return rpcCall("audit_feed", {
      p_from: p.from || null, p_to: p.to || null, p_uid: p.uid || null,
      p_op: p.op || null, p_kind: p.kind || null,
      p_limit: p.limit || 20, p_offset: p.offset || 0
    });
  }

  function auditUsers() { return rpcCall("audit_users", {}); }

  /* manual refresh from the topbar button: pull everything now and re-render */
  function refreshNow() {
    if (!cfg()) return Promise.reject(new Error("no-config"));
    if (navigator.onLine === false) { setStatus("offline"); return Promise.reject(new Error("offline")); }
    setStatus("syncing");
    return fetchPaged("select=k,v,rev,at&k=not.like.doc/*").then(function (rows) {
      noteAt(rows);
      applyRows(rows, true, true);
      lastReconcile = Date.now();
      persistDb();
      if (Object.keys(outbox).length) { flush(); } else { okStatus(); }
      return true;
    }).catch(function (err) {
      setStatus("offline");
      throw err;
    });
  }

  function draftRequest(query, options) {
    var uid = authUid;
    if (!cfg() || !uid || navigator.onLine === false) return Promise.reject(new Error("offline"));
    return ensureToken().then(function (token) {
      if (!token || uid !== authUid) throw new Error("auth");
      var opts = options || {};
      return fetch(base() + "drafts?" + query, {
        method: opts.method || "GET", cache: "no-store",
        headers: hdr({ Prefer: "return=representation" }), body: opts.data ? JSON.stringify(opts.data) : undefined
      }).then(function (r) {
        if (!r.ok) { var e = new Error("drafts " + r.status); e.status = r.status; throw e; }
        return r.json();
      });
    });
  }
  function readDrafts() {
    return draftRequest("select=id,payload,revision,closed,updated_at&order=updated_at.desc,id.asc");
  }
  function writeDraft(entry, prior) {
    var data = { revision: entry.revision, payload: entry.closed ? {} : entry.payload,
      closed: !!entry.closed, updated_at: new Date().toISOString() };
    return draftRequest(prior ? "id=eq." + encodeURIComponent(entry.id) + "&revision=eq." + encodeURIComponent(prior) : "", {
      method: prior ? "PATCH" : "POST", data: prior ? data : Object.assign({ id: entry.id }, data)
    }).then(function (rows) { return rows[0] || null; });
  }

  function finishDocDraft(id, revision, doc) {
    var who = authUid;
    if (!who || navigator.onLine === false) return Promise.reject(new Error("offline"));
    return rpcCall("finish_doc_draft", {p_id:id, p_revision:revision, p_doc:doc}).then(function (res) {
      if (!res || !res.doc || who !== authUid) throw new Error("no document returned");
      if (res.bal !== undefined && S && S.db) {
        var k = "doc/" + res.doc.id;
        applyToDb(k, res.doc); snap[k] = JSON.stringify(res.doc); revs[k] = res.rev;
        S.db.bal = res.bal; snap["state/bal"] = JSON.stringify(res.bal); revs["state/bal"] = res.brev;
        persistDb();
        if (window.App) App.invalidate();
        bumpVer();
      } else {
        /* An earlier request succeeded even though its response was lost. */
        var k0 = "doc/" + res.doc.id;
        return fetchPaged("select=k,v,rev,at&k=eq." + encodeURIComponent(k0)).then(function (rows) { applyRows(rows, false, true); return refreshNow(); }).then(function () { return res.doc; });
      }
      return res.doc;
    });
  }

  window.CloudSync = {
    start: start, push: push, refreshNow: refreshNow,
    enabled: function () { return !!cfg(); },
    ready: function () { return ready; },
    status: function () { return status; },
    pending: function () { return Object.keys(outbox).length; },
    flush: flush, poll: poll, verifyBal: verifyBal,
    nextNumber: nextNumber, itemNextCode: itemNextCode, assignNo: assignNo, assignPending: assignPending, hasPendingNo: hasPendingNo,
    whReport: function () { return whrep; }, loadWhReport: loadWhReport,
    ensureDocs: function (fromISO, cb) { loadMissingDocs(fromISO, cb); },
    ensureAllDocs: function (cb) { loadMissingDocs("1970-01-01", cb); },
    docsFrom: function () { return docsFrom; },
    docsWindowDays: function () { return DOCS_DAYS; },
    login: login, profile: profile, signOut: signOut, ensureToken: ensureToken,
    parkOutbox: parkOutbox, restoreParked: restoreParked,
    transferReceive: function (id) { return rpcCall("transfer_receive", { p_id: id }); },
    addParty: addParty, updateParty: updateParty, deleteParty: deleteParty, auditFeed: auditFeed, auditUsers: auditUsers,
    readDrafts: readDrafts, writeDraft: writeDraft, finishDocDraft: finishDocDraft,
    _slices: slices, _assemble: assemble
  };
})();
