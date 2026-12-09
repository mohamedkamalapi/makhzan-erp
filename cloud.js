/* Cloud sync layer (Supabase REST). Inert until supabase-config.js defines window.SUPABASE_CONFIG. */
(function () {
  var TABLE = "kv";
  var S = null, rerender = null;
  var last = {};        // sliceKey -> JSON string already written
  var pending = null;   // debounce timer
  var ready = false;

  function appKey() { return window.APP_KEY || ""; }
  function cfg() { return window.SUPABASE_CONFIG || null; }

  function base() {
    var c = cfg();
    return c ? String(c.url).replace(/\/+$/, "") + "/rest/v1/" + TABLE : "";
  }
  function headers(extra) {
    var c = cfg();
    var h = { apikey: c.key, "x-app-key": appKey(), "Content-Type": "application/json" };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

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

  /* ---------- transport ---------- */
  function readAll() {
    return fetch(base() + "?select=k,v", { headers: headers() }).then(function (r) {
      if (!r.ok) throw new Error("read " + r.status);
      return r.json();
    }).then(function (rows) {
      var parts = {};
      (rows || []).forEach(function (row) {
        if (row && row.k) parts[row.k] = row.v;
        last[row.k] = JSON.stringify(row.v);
      });
      return parts;
    });
  }

  function upsert(rows) {
    if (!rows.length) return Promise.resolve();
    return fetch(base(), {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify(rows)
    }).then(function (r) { if (!r.ok) throw new Error("write " + r.status); });
  }

  function remove(keys) {
    if (!keys.length) return Promise.resolve();
    var q = "?k=in.(" + keys.map(function (k) { return '"' + k.replace(/"/g, '\\"') + '"'; }).join(",") + ")";
    return fetch(base() + q, { method: "DELETE", headers: headers({ Prefer: "return=minimal" }) })
      .then(function (r) { if (!r.ok) throw new Error("delete " + r.status); });
  }

  function writeChanged(d) {
    var now = slices(d);
    var stamp = Date.now();
    now["state/meta"].stamp = stamp;
    var rows = [], dead = [];
    Object.keys(now).forEach(function (k) {
      var json = JSON.stringify(now[k]);
      if (last[k] === json) return;
      last[k] = json;
      rows.push({ k: k, v: now[k], at: new Date().toISOString() });
    });
    Object.keys(last).forEach(function (k) {
      if (now[k] !== undefined) return;
      dead.push(k);
      delete last[k];
    });
    return Promise.all([upsert(rows), remove(dead)]).then(function () {
      d.cloudStamp = stamp;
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
    readAll().then(function (parts) {
      ready = true;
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
    }).catch(function (e) {
      if (window.console) console.warn("cloud start failed", e && e.message);
    });
  }

  window.CloudSync = {
    start: start, push: push,
    enabled: function () { return !!cfg(); },
    ready: function () { return ready; },
    _slices: slices, _assemble: assemble
  };
})();
