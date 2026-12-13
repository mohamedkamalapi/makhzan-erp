import sys
p = 'app-core.js'
s = open(p, encoding='utf-8').read()
orig = s

old1 = '''        opt("has", "رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet()) + opt("all", "الكل", stockFilterGet()) + "</select></label>" : "") +'''
new1 = '''        opt("all", "الكل", stockFilterGet()) + opt("has", "فيه رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet()) + "</select></label>" : "") +'''
assert s.count(old1) == 1, 'old1'
s = s.replace(old1, new1)

anchor = '''    function opt(v, l, cur) { return '<option value="' + esc(v) + '"' + (cur === v ? " selected" : "") + ">" + esc(l) + "</option>"; }
    return '<div class="flt-bar">' +'''
assert s.count(anchor) == 1, 'anchor'
picker = '''    function opt(v, l, cur) { return '<option value="' + esc(v) + '"' + (cur === v ? " selected" : "") + ">" + esc(l) + "</option>"; }
    /* الصنف: خانة بحث بالكود أو الاسم بدل قائمة طويلة */
    var curItem = f.item ? (its.filter(function (i) { return i.id === f.item; })[0] || null) : null;
    var typed = (S.ui.itemQ != null && S.ui.itemQ !== "") ? S.ui.itemQ : (curItem ? curItem.name : "");
    var pickQ = String(S.ui.itemQ || "").trim();
    var pickQl = pickQ.toLowerCase();
    var picks = [];
    if (pickQl && !curItem) {
      var seenP = {};
      its.forEach(function (i) {
        if (picks.length >= 8) return;
        var code = String(i.code || "").toLowerCase(), bc = String(i.barcode || ""), nm = String(i.name || "").toLowerCase();
        if (code.indexOf(pickQl) >= 0 || (bc && bc.indexOf(pickQ) >= 0) || nm.indexOf(pickQl) >= 0) {
          if (!seenP[i.id]) { seenP[i.id] = 1; picks.push(i); }
        }
      });
    }
    var pickHtml = '<div class="item-pick">' +
      '<input class="input" data-itemq="1" autocomplete="off" placeholder="اكتب كود أو اسم الصنف" value="' + esc(typed) + '">' +
      (curItem ? '<button type="button" class="ip-x" data-act="item-clear" title="مسح">' + icon("x") + "</button>" : "") +
      (picks.length ? '<div class="ip-list">' + picks.map(function (i) {
        return '<button type="button" class="ip-row" data-act="pick-item" data-id="' + esc(i.id) + '"><span class="ip-nm">' + esc(i.name) + '</span><span class="ip-cd num">' + esc(i.code || i.barcode || "") + "</span></button>";
      }).join("") + "</div>" : (pickQl && !curItem ? '<div class="ip-list"><div class="ip-none">مفيش صنف بالكود أو الاسم ده</div></div>' : "")) +
      "</div>";
    return '<div class="flt-bar">' +'''
s = s.replace(anchor, picker)

old3 = '''      '<label class="flt"><span>الصنف</span><select class="select" data-chg="flt" data-k="item">' + opt("", "كل الأصناف", f.item) + its.map(function (i) { return opt(i.id, i.name, f.item); }).join("") + "</select></label>" +'''
new3 = '''      '<label class="flt flt-pick"><span>الصنف</span>' + pickHtml + "</label>" +'''
assert s.count(old3) == 1, 'old3'
s = s.replace(old3, new3)

anchor4 = '''  document.addEventListener("change", function (e) {
    var t = e.target.closest ? e.target.closest("[data-chg=\\"flt\\"]") : null;'''
assert s.count(anchor4) == 1, 'anchor4'
handler = '''  var _iqTimer = null;
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches("[data-itemq]")) return;
    clearTimeout(_iqTimer);
    var v = t.value;
    _iqTimer = setTimeout(function () {
      S.ui.itemQ = v;
      if (!String(v).trim()) S.ui.flt.item = "";
      keepScroll = true;
      render();
      var el = document.querySelector("[data-itemq]");
      if (el) { try { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } catch (e2) {} }
    }, 220);
  });
''' + anchor4
s = s.replace(anchor4, handler)

old5 = '''  ACTIONS["flt-clear"] = function () { S.ui.flt = { from: "", to: "", cat: "", item: "", kind: "all", stock: "all" }; keepScroll = true; render(); };'''
new5 = '''  ACTIONS["flt-clear"] = function () { S.ui.flt = { from: "", to: "", cat: "", item: "", kind: "all", stock: "all" }; S.ui.itemQ = ""; keepScroll = true; render(); };
  ACTIONS["pick-item"] = function (el) { S.ui.flt.item = el.getAttribute("data-id"); S.ui.itemQ = ""; keepScroll = true; render(); };
  ACTIONS["item-clear"] = function () { S.ui.flt.item = ""; S.ui.itemQ = ""; keepScroll = true; render(); };'''
assert s.count(old5) == 1, 'old5'
s = s.replace(old5, new5)

old6 = '''    if (can("purchases") || can("sales")) {
      html += '<div class="nav-group"><a class="nav-item' + (r.name === "parties" ? " active" : "") + '" href="#/parties" data-nav>' +
        '<span class="ico">' + icon("users") + "</span><span>الموردون والعملاء</span></a></div>";
    }'''
new6 = '''    if (can("purchases") || can("sales")) {
      var pTab = r.name === "parties" ? (r.q.tab === "customers" ? "customers" : "suppliers") : "";
      if (can("purchases")) html += '<div class="nav-group"><a class="nav-item' + (pTab === "suppliers" ? " active" : "") + '" href="#/parties" data-nav>' +
        '<span class="ico">' + icon("truck") + "</span><span>الموردون</span></a></div>";
      if (can("sales")) html += '<div class="nav-group"><a class="nav-item' + (pTab === "customers" ? " active" : "") + '" href="#/parties?tab=customers" data-nav>' +
        '<span class="ico">' + icon("users") + "</span><span>العملاء</span></a></div>";
    }'''
assert s.count(old6) == 1, 'old6'
s = s.replace(old6, new6)

open(p, 'w', encoding='utf-8').write(s)
print('app-core ok', len(orig), '->', len(s))
