/* Cloud sync layer (Firestore). Inert until firebase-config.js defines window.FIREBASE_CONFIG. */
(function () {
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var db = null, fs = null, authMod = null;
  var S = null, rerender = null;
  var last = {};        // sliceKey -> JSON string already written
  var pending = null;   // debounce timer
  var ready = false;
  function appKey() { return window.APP_KEY || ""; }

  function cfg() { return window.FIREBASE_CONFIG || null; }

  /* ---------- slice helpers (pure) ---------- */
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
    var byWh = {};
    (d.items || []).forEach(function (i) { (byWh[i.wh] = byWh[i.wh] || []).push(i); });
    (d.warehouses || []).forEach(function (w) { out["items/" + w.id] = byWh[w.id] || []; });
    var byMonth = {};
    (d.docs || []).forEach(function (x) {
      var k = String(x.date || "").slice(0, 7) || "0000-00";
      (byMonth[k] = byMonth[k] || []).push(x);
    });
    Object.keys(byMonth).forEach(function (k) { out["months/" + k] = byMonth[k]; });
    out["state/counts"] = d.counts || [];
    out["state/transfers"] = d.transfers || [];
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
      items: [], docs: [], counts: [], transfers: []
    };
    Object.keys(parts).forEach(function (k) {
      if (k.indexOf("items/") === 0) out.items = out.items.concat(parts[k] || []);
      else if (k.indexOf("months/") === 0) out.docs = out.docs.concat(parts[k] || []);
      else if (k === "state/counts") out.counts = parts[k] || [];
      else if (k === "state/transfers") out.transfers = parts[k] || [];
    });
    return out;
  }

  function parseKey(k) { var p = k.split("/"); return { coll: p[0], id: p[1] }; }

  /* ---------- firebase boot ---------- */
  function init() {
    var c = cfg();
    return import(SDK + "firebase-app.js").then(function (appMod) {
      return Promise.all([import(SDK + "firebase-firestore.js"), import(SDK + "firebase-auth.js")]).then(function (mods) {
        fs = mods[0]; authMod = mods[1];
        var app = appMod.initializeApp(c);
        try {
          db = fs.initializeFirestore(app, {
            localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
          });
        } catch (e) {
          db = fs.getFirestore(app);
        }
        if (c.useAuth) {
          return authMod.getAuth(app).authStateReady().then(function () {
            var au = authMod.getAuth(app);
            if (au.currentUser) return null;
            return authMod.signInAnonymously(au).catch(function () { return null; });
          });
        }
        return null;
      });
    });
  }

  function readAll() {
    var getDoc = fs.getDoc, getDocs = fs.getDocs, doc = fs.doc, coll = fs.collection;
    var keys = ["state/meta", "state/counts", "state/transfers"];
    return Promise.all([
      getDoc(doc(db, "state", "meta")),
      getDoc(doc(db, "state", "counts")),
      getDoc(doc(db, "state", "transfers")),
      appKey() ? getDocs(fs.query(coll(db, "items"), fs.where("k", "==", appKey()))) : getDocs(coll(db, "items")),
      appKey() ? getDocs(fs.query(coll(db, "months"), fs.where("k", "==", appKey()))) : getDocs(coll(db, "months"))
    ]).then(function (res) {
      var parts = {};
      res.slice(0, 3).forEach(function (snap, ix) {
        if (snap.exists()) parts[keys[ix]] = snap.data().v;
      });
      res[3].forEach(function (d) { parts["items/" + d.id] = d.data().v || []; });
      res[4].forEach(function (d) { parts["months/" + d.id] = d.data().v || []; });
      return parts;
    });
  }

  function writeChanged(d) {
    var now = slices(d);
    var stamp = Date.now();
    now["state/meta"].stamp = stamp;
    var jobs = [];
    var setDoc = fs.setDoc, doc = fs.doc, deleteDoc = fs.deleteDoc;
    Object.keys(now).forEach(function (k) {
      var json = JSON.stringify(now[k]);
      if (last[k] === json) return;
      last[k] = json;
      var pk = parseKey(k);
      jobs.push(setDoc(doc(db, pk.coll, pk.id), { v: now[k], at: Date.now(), k: appKey() }));
    });
    Object.keys(last).forEach(function (k) {
      if (now[k] !== undefined) return;
      var pk = parseKey(k);
      jobs.push(deleteDoc(doc(db, pk.coll, pk.id)));
      delete last[k];
    });
    return Promise.all(jobs).then(function (r) {
      d.cloudStamp = stamp;
      return r;
    });
  }

  function push(d) {
    if (!ready) return;
    if (pending) clearTimeout(pending);
    pending = setTimeout(function () {
      pending = null;
      writeChanged(d).catch(function (e) {
        if (window.console) console.warn("cloud push failed", e && e.message);
      });
    }, 900);
  }

  function start(state, rerenderFn) {
    S = state; rerender = rerenderFn;
    if (!cfg()) return;
    init().then(function () {
      ready = true;
      return readAll().then(function (parts) {
        var remote = assemble(parts);
        var remoteHas = (remote.items || []).length || (remote.docs || []).length ||
          (remote.users || []).length || (remote.warehouses || []).length;
        var localHas = (S.db.items || []).length || (S.db.docs || []).length;
        if (remoteHas) {
          var localStamp = Number(S.db.cloudStamp || 0);
          var remoteStamp = Number((parts["state/meta"] || {}).stamp || 0);
          if (!localHas || remoteStamp >= localStamp) {
            var merged = remote;
            merged.cloudStamp = remoteStamp;
            S.db = merged;
            if (S.user) {
              S.user = (S.db.users || []).filter(function (u) { return u.id === S.user.id; })[0] || null;
            }
            try { localStorage.setItem("makhzan_erp_v1", JSON.stringify(merged)); } catch (e) {}
            if (rerender) rerender();
          }
        } else if (localHas) {
          writeChanged(S.db).catch(function () {});
        }
      });
    }).catch(function (e) {
      if (window.console) console.warn("cloud start failed", e && e.message);
    });
  }

  window.CloudSync = { start: start, push: push, enabled: function () { return !!cfg(); }, ready: function () { return ready; }, _slices: slices, _assemble: assemble };
})();
