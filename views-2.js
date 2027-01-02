/* views part 2: item form, purchases, sales, damages, new document */
(function () {
  var A = window.App, S = A.S, V = A.VIEWS, ACT = A.ACTIONS;
  var esc = A.esc, fmt = A.fmt, icon = A.icon;
  var denied = window.__deniedCard;

  /* كود الصنف بيتولّد من السيرفر (رقم قصير زي 100001) وفريد على النظام كله.
     لو السيرفر مش متاح بنحسب من أكبر كود موجود في كل المخازن، والتكرار بيترفض عند الحفظ */
  function nextCode() {
    var max = 100000;
    S.db.items.forEach(function (i) { max = Math.max(max, parseInt(i.code, 10) || 0); });
    return String(max + 1);
  }
  function askCode() {
    var cs = window.CloudSync;
    if (cs && cs.itemNextCode) {
      return cs.itemNextCode().then(function (n) { return n ? String(n) : nextCode(); }).catch(function () { return nextCode(); });
    }
    return Promise.resolve(nextCode());
  }
  /* كل مخزن عالم لوحده: نفس الكود في مخزنين = صنفين منفصلين، لكل واحد رصيده وباتشاته وتواريخه.
     التكرار بيترفض جوه المخزن الواحد بس. */
  function codeTaken(code, exceptId, wh) {
    return S.db.items.some(function (i) {
      if (String(i.code) !== String(code) || i.id === exceptId) return false;
      return wh ? i.wh === wh : true;
    });
  }
  function barcodeTaken(bc, exceptId, wh) {
    if (!bc) return false;
    return S.db.items.some(function (i) {
      if (String(i.barcode) !== String(bc) || i.id === exceptId) return false;
      return wh ? i.wh === wh : true;
    });
  }

  /* ---------------- item form ---------------- */
  V["item-new"] = function (r) {
    if (!A.canEdit("stock")) return { html: A.shell("غير متاح", "", denied("تعديل المخزون مش ضمن صلاحياتك")) };
    var wh = A.whById(r.id) || A.editableWarehouses()[0];
    if (!wh || !A.canEditWh(wh.id)) return { html: A.shell("غير متاح", "", denied("الإضافة في المخزن ده مش من صلاحياتك")) };
    var kind = r.q.kind === "raw" ? "raw" : "final";
    var it = {
      id: "", code: "", barcode: "", name: "", cat: (A.cats(kind)[0] || {}).name || "",
      wh: wh.id, ppb: 12, bpc: 10, prod: A.todayISO(), exp: "", min: 0, kind: kind
    };
    return { html: itemForm(it, true), after: formAfter };
  };
  V["item-edit"] = function (r) {
    var it = A.itemById(r.id);
    if (!it) return { html: A.shell("غير موجود", "", denied("الصنف مش موجود")) };
    if (!A.canEditWh(it.wh)) return { html: A.shell("غير متاح", "", denied("التعديل على المخزن ده مش من صلاحياتك")) };
    return { html: itemForm(it, false), after: formAfter };
  };

  function itemForm(it, isNew) {
    var whs = A.editableWarehouses();
    var html = '<div class="page-head"><div class="ttl">' +
      '<a class="back-link" href="' + (isNew ? "#/wh/" + it.wh : "#/item/" + it.id) + '" data-nav>' + icon("arrowRight") + (isNew ? "رجوع للمخزن" : "رجوع للصنف") + "</a>" +
      "<h1>" + (isNew ? "صنف جديد" : "تعديل الصنف") + "</h1><p>البيانات الأساسية والوحدات والتواريخ</p></div></div>";

    html += '<form data-form="item-save" data-id="' + it.id + '" data-new="' + (isNew ? 1 : 0) + '">';
    html += '<div class="card pad">' +
      '<div class="row-2">' +
        '<div class="field"><label>اسم الصنف</label><input class="input" name="name" dir="auto" value="' + esc(it.name) + '" placeholder="مثال: برطمان بلاستيك 250 مل" required></div>' +
        '<div class="field"><label>النوع</label><div class="seg" style="height:40px">' +
          '<button type="button" class="kind-btn' + (it.kind !== "raw" ? " active" : "") + '" data-act="set-kind" data-kind="final">منتج نهائي</button>' +
          '<button type="button" class="kind-btn' + (it.kind === "raw" ? " active" : "") + '" data-act="set-kind" data-kind="raw">مواد خام</button>' +
        "</div><input type=\"hidden\" name=\"kind\" value=\"" + (it.kind === "raw" ? "raw" : "final") + '"></div>' +
      "</div>" +
      '<div class="row-2" style="margin-top:12px">' +
        '<div class="field"><label>المخزن</label><select class="select" name="wh">' + whs.map(function (w) {
          return '<option value="' + w.id + '"' + (w.id === it.wh ? " selected" : "") + ">" + esc(w.name) + "</option>";
        }).join("") + "</select></div>" +
        '<div class="field"><label>التصنيف</label><select class="select" name="cat">' + A.cats(it.kind).map(function (c) {
          return '<option' + (c.name === it.cat ? " selected" : "") + ' value="' + esc(c.name) + '">' + esc(c.name) + "</option>";
        }).join("") + "</select></div>" +
      "</div>" +
      '<div class="row-2" style="margin-top:12px">' +
        '<div class="field"><label>كود الصنف</label><input class="input num" name="code" value="' + (isNew ? "" : esc(it.code)) + '" placeholder="' + (isNew ? "يتحدد من السيرفر عند الحفظ" : "") + '"' + (isNew ? " readonly" : "") + "></div>" +
        '<div class="field"><label>الباركود</label><input class="input num" name="barcode" inputmode="numeric" autocomplete="off" value="' + esc(it.barcode) + '" placeholder="امسح الباركود بالاسكانر"></div>' +
      "</div></div>";

    html += '<div class="card pad" style="margin-top:14px"><div class="section-title" style="margin:0 0 12px"><h2>الوحدات والتحويل</h2></div>' +
      '<div class="row-2">' +
        '<div class="field"><label>عدد القطع في العلبة</label><input class="input num" name="ppb" type="number" min="1" value="' + it.ppb + '" required></div>' +
        '<div class="field"><label>عدد العلب في الكرتونة</label><input class="input num" name="bpc" type="number" min="1" value="' + it.bpc + '" required></div>' +
      "</div>" +
      "</div>";

    html += '<div class="card pad" style="margin-top:14px"><div class="section-title" style="margin:0 0 12px"><h2>وحدة التعبئة في الورق</h2><span class="spacer"></span><span class="small muted">اختياري</span></div>' +
      '<div class="row-3">' +
        '<div class="field"><label>اسم الوحدة</label><input class="input" name="uom" value="' + esc(it.uom || "") + '" placeholder="شكارة / كرتونة"></div>' +
        '<div class="field"><label>الجمع (من ٣ لـ ١٠)</label><input class="input" name="uomPl" value="' + esc(it.uomPl || "") + '" placeholder="شكاير / كراتين"></div>' +
        '<div class="field"><label>الوحدة = كام قطعة</label><input class="input num" name="ppu" type="number" min="1" value="' + (it.ppu || 1) + '"></div>' +
      "</div>" +
      '<div class="notice grey" style="margin-top:12px">' + icon("box") + '<div id="uom-preview"></div></div></div>';

    html += '<div class="card pad" style="margin-top:14px"><div class="section-title" style="margin:0 0 12px"><h2>التواريخ والحد الأدنى</h2></div>' +
      '<div class="row-3">' +
        '<div class="field"><label>تاريخ الإنتاج</label>' + A.dateField('name="prod" required', it.prod) + '</div>' +
        '<div class="field"><label>تاريخ الانتهاء</label>' + A.dateField('name="exp" required', it.exp) + '</div>' +
        '<div class="field"><label>حد الطلب (قطعة)</label><input class="input num" name="min" type="number" min="0" value="' + it.min + '"></div>' +
      "</div>";

    if (isNew) {
      html += '<div class="section-title" style="margin:18px 0 10px"><h2>رصيد افتتاحي</h2><span class="spacer"></span><span class="small muted">اختياري</span></div>' +
        '<div class="row-3">' +
          '<div class="field"><label>كرتونة</label><input class="input num" name="oc" type="number" min="0" value="0" data-calc="1"></div>' +
          '<div class="field"><label>علبة</label><input class="input num" name="ob" type="number" min="0" value="0" data-calc="1"></div>' +
          '<div class="field"><label>قطعة</label><input class="input num" name="op" type="number" min="0" value="0" data-calc="1"></div>' +
        "</div>" +
        '<div class="notice grey" style="margin-top:12px">' + icon("box") + '<div id="open-preview">0 قطعة</div></div>';
    }
    html += "</div>";

    html += '<div style="display:flex;gap:8px;margin-top:16px">' +
      '<button class="btn primary" type="submit">' + icon("check") + "حفظ الصنف</button>" +
      '<a class="btn ghost" href="' + (isNew ? "#/wh/" + it.wh : "#/item/" + it.id) + '" data-nav>إلغاء</a></div>';
    html += "</form>";
    return A.shell(isNew ? "صنف جديد" : "تعديل الصنف", A.whById(it.wh).name, html);
  }

  function formAfter() {
    var f = document.querySelector('form[data-form="item-save"]');
    if (!f) return;
    function recalc() {
      var ppb = Math.max(1, parseInt(f.ppb.value, 10) || 1);
      var bpc = Math.max(1, parseInt(f.bpc.value, 10) || 1);
      var up = document.getElementById("uom-preview");
      if (up && f.uom) {
        var nm = String(f.uom.value || "").trim(), pl = String(f.uomPl.value || "").trim(), pu = Math.max(1, parseInt(f.ppu.value, 10) || 1);
        if (!nm) up.textContent = "من غير وحدة: الكميات بتتكتب وتتطبع بالقطع";
        else up.textContent = "مثال: 7 " + nm + " = " + fmt(7 * pu) + " قطعة · 8 " + (pl || nm) + " = " + fmt(8 * pu) + " قطعة";
      }
      var op = document.getElementById("open-preview");
      if (op && f.oc) {
        var q = (parseInt(f.oc.value, 10) || 0) * ppb * bpc + (parseInt(f.ob.value, 10) || 0) * ppb + (parseInt(f.op.value, 10) || 0);
        op.innerHTML = fmt(q) + " قطعة" + (q ? " " + A.qtyEqBig({ ppb: ppb, bpc: bpc }, q) : "");
      }
    }
    f.addEventListener("input", recalc);
    recalc();
  }
  ACT["set-kind"] = function (el) {
    var f = el.closest("form");
    var kind = el.getAttribute("data-kind");
    f.kind.value = kind;
    f.querySelectorAll(".kind-btn").forEach(function (b) { b.classList.toggle("active", b === el); });
    var sel = f.cat;
    if (sel) sel.innerHTML = A.cats(kind).map(function (c) {
      return '<option value="' + esc(c.name) + '">' + esc(c.name) + "</option>";
    }).join("");
  };
  ACT["form:item-save"] = async function (f) {
    if (!A.canEditWh(f.wh.value)) { A.toast("المخزن ده مش من صلاحياتك", "err"); return; }
    var isNew = f.getAttribute("data-new") === "1";
    var id = f.getAttribute("data-id");
    if (isNew) {
      var got = await askCode();
      if (f.code) f.code.value = got;
      if (codeTaken(got, id, f.wh.value)) { A.toast("الكود " + got + " مستخدم بالفعل في المخزن ده · جرّب تحفظ تاني", "err"); return; }
    }
    var data = {
      name: f.name.value.trim(),
      kind: f.kind.value,
      wh: f.wh.value,
      cat: f.cat.value,
      code: f.code.value.trim(),
      barcode: f.barcode.value.trim(),
      ppb: Math.max(1, parseInt(f.ppb.value, 10) || 1),
      bpc: Math.max(1, parseInt(f.bpc.value, 10) || 1),
      uom: String(f.uom && f.uom.value || "").trim(),
      uomPl: String(f.uomPl && f.uomPl.value || "").trim(),
      ppu: Math.max(1, parseInt(f.ppu && f.ppu.value, 10) || 1),
      prod: f.prod.value,
      exp: f.exp.value,
      min: parseInt(f.min.value, 10) || 0
    };
    if (!data.name) { A.toast("اكتب اسم الصنف", "err"); return; }
    /* التكرار بيترفض على النظام كله، مش على المخزن بس */
    if (codeTaken(data.code, id, data.wh)) { A.toast("كود الصنف " + data.code + " مستخدم بالفعل في المخزن ده", "err"); return; }
    if (barcodeTaken(data.barcode, id, data.wh)) { A.toast("الباركود مستخدم بالفعل في المخزن ده", "err"); return; }

    if (isNew) {
      data.id = A.uid("it");
      S.db.items.push(data);
      var q = (parseInt(f.oc.value, 10) || 0) * data.ppb * data.bpc + (parseInt(f.ob.value, 10) || 0) * data.ppb + (parseInt(f.op.value, 10) || 0);
      if (q > 0) {
        S.db.docs.push({
          id: A.uid("d"), no: null, type: "purchase", wh: data.wh, party: null,
          at: A.nowStamp(), date: A.todayISO(), note: "رصيد افتتاحي", by: S.user.name, lines: [{ item: data.id, qty: q }]
        });
      }
      A.save(); A.invalidate();
      A.toast("تم إضافة الصنف", "ok");
      A.go("#/item/" + data.id);
    } else {
      var it = A.itemById(id);
      Object.keys(data).forEach(function (k) { it[k] = data[k]; });
      A.save(); A.invalidate();
      A.toast("تم حفظ التعديلات", "ok");
      A.go("#/item/" + id);
    }
  };

  /* ---------------- document lists ---------------- */
  function docsOf(type, whFilter) {
    return S.db.docs.filter(function (d) {
      var inWh = !whFilter || d.wh === whFilter || (d.type === "transfer" && d.party === whFilter) || (d.lines || []).some(function (l) { return l.wh === whFilter; });
      return d.type === type && inWh;
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no; });
  }
  function docsTable(docs, emptyMsg, key) {
    key = key || "docs";
    if (!docs.length) return '<div class="empty"><div class="ico">' + icon("receipt") + "</div>" + (emptyMsg || "مفيش حركات لسه") + "</div>";
    var total = docs.reduce(function (s, d) { return s + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); }, 0);
    /* القايمة بتتعرض ٤٠ حركة في المرة، والزيادة بتيجي لما يدوس «عرض المزيد» */
    var shown = A.pager.count(key, docs.length);
    var page = docs.slice(0, shown);
    A.pageTotal[key] = docs.length;
    var head = '<div class="table-wrap desktop-only"><table class="table"><thead><tr><th>الرقم</th><th>الطرف</th><th>المخزن</th><th>الأصناف</th><th>الكمية</th><th>التاريخ</th><th></th></tr></thead><tbody>';
    var body = page.map(function (d) {
      var w = A.whById(d.wh);
      var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      return '<tr data-act="doc-open" data-id="' + d.id + '" style="cursor:pointer">' +
        '<td class="num" style="font-weight:800">' + A.docNo(d) + (d.cancelled ? ' <span class="chip red">\u0645\u0644\u063a\u064a</span>' : "") + "</td>" +
        "<td>" + esc(A.docTitle(d)) + "</td>" +
        "<td class=\"small muted\">" + esc(w ? w.name : "") + "</td>" +
        '<td class="num">' + d.lines.length + "</td>" +
        '<td class="num" style="font-weight:800">' + fmt(q) + "</td>" +
        '<td class="num small muted">' + A.docWhen(d) + "</td>" +
        '<td class="faint">' + icon("chevron") + "</td></tr>";
    }).join("");
    var cards = '<div class="rows doc-grid">' + page.map(function (d) {
      var q = d.lines.reduce(function (x, l) { return x + l.qty; }, 0);
      var m = A.docMeta(d.type);
      return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico ' + m.tone + '">' + icon(m.icon) + "</span>" +
        '<div class="grow"><div class="title">' + esc(A.docTitle(d)) + '</div><div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + esc(A.docItems(d)) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div></div>" +
        '<div class="end"><b class="num">' + fmt(q) + '</b><span>قطعة</span></div></div>';
    }).join("") + "</div>";
    return '<div class="stat-strip" style="padding:12px 16px;border-bottom:1px solid var(--line-2)">' +
      '<span class="pill-stat"><span class="dot" style="background:var(--brand)"></span><b class="num">' + docs.length + "</b> حركة</span>" +
      '<span class="pill-stat">إجمالي <b class="num">' + fmt(total) + "</b> قطعة</span></div>" +
      head + body + "</tbody></table></div>" + cards + A.pager.html(key, shown, docs.length);
  }

  /* ---------------- suppliers & customers ---------------- */
  function partyListOf(kind) { return kind === "supplier" ? S.db.suppliers : S.db.customers; }
  function partyWord(kind) { return kind === "supplier" ? "مورد" : "عميل"; }
  function partyPerm(kind) { return kind === "supplier" ? "purchases" : "sales"; }
  function canEditParties(kind) {
    return !!S.user && S.user.role !== "accountant" && A.can(partyPerm(kind));
  }
  function partyById(kind, id) { return partyListOf(kind).filter(function (x) { return x.id === id; })[0] || null; }
  function visibleParties(kind) { return partyListOf(kind).filter(function (p) { return !p.hidden; }); }

  function partiesView(kind) {
    var isSupplier = kind === "supplier";
    var list = visibleParties(kind);
    var title = isSupplier ? "الموردين" : "العملاء";
    var canAdd = canEditParties(kind);
    var edit = canAdd;
    var html = '<div class="tabs-row"><h2>' + title + '</h2><span class="chip line num">' + list.length + "</span><span class=\"spacer\"></span>" +
      (canAdd ? '<button class="btn primary" data-act="add-party" data-kind="' + kind + '">' + icon("plus") + "إضافة " + partyWord(kind) + "</button>" : "") + "</div>";
    if (!list.length) {
      return html + '<div class="card"><div class="empty"><div class="ico">' + icon(isSupplier ? "truck" : "users") + "</div>مفيش " +
        (isSupplier ? "موردين" : "عملاء") + ' مسجلين<br><span class="small">' + (canAdd ? 'اضغط «إضافة ' + partyWord(kind) + "»" : "") + "</span></div></div>";
    }
    /* مرة واحدة لكل الحركات بدل ما نلف على كل الحركات لكل طرف (كان بيكبر مع العدد) */
    var byParty = {};
    (S.db.docs || []).forEach(function (d) {
      if (!d || !d.party) return;
      var x = byParty[d.party] || (byParty[d.party] = { n: 0, q: 0 });
      x.n++;
      x.q += (d.lines || []).reduce(function (sum, l) { return sum + l.qty; }, 0);
    });
    var pKey = "party|" + kind;
    var pShown = A.pager.count(pKey, list.length);
    A.pageTotal[pKey] = list.length;
    html += '<div class="card"><div class="rows">' + list.slice(0, pShown).map(function (p) {
      var aggP = byParty[p.id] || { n: 0, q: 0 };
      var docs = { length: aggP.n };
      var qty = aggP.q;
      var sub = [p.phone, p.address].filter(Boolean).join(" · ") || "—";
      return '<div class="row"' + (edit ? ' data-act="edit-party" data-kind="' + kind + '" data-id="' + p.id + '" style="cursor:pointer"' : "") + ">" +
        '<span class="row-ico">' + icon(isSupplier ? "truck" : "users") + "</span>" +
        '<div class="grow"><div class="title">' + esc(p.name) + '</div><div class="sub num">' + esc(sub) + "</div></div>" +
        '<div class="end"><b class="num">' + docs.length + '</b><span>حركة</span></div>' +
        '<div class="end" style="min-width:66px"><b class="num">' + fmt(qty) + '</b><span>قطعة</span></div>' +
        (edit ? '<span class="faint">' + icon("chevron") + "</span>" : "") + "</div>";
    }).join("") + "</div></div>" + A.pager.html(pKey, pShown, list.length);
    return html;
  }

  function partyModal(kind, party) {
    var p = party || { name: "", phone: "", address: "", notes: "" };
    A.openModal({
      title: (party ? "تعديل " : "إضافة ") + partyWord(kind),
      body: '<form id="party-form">' +
        '<div class="field"><label>الاسم</label><input class="input" name="name" dir="auto" value="' + esc(p.name || "") + '" required autofocus></div>' +
        '<div class="field" style="margin-top:12px"><label>رقم الهاتف</label><input class="input num" name="phone" inputmode="tel" value="' + esc(p.phone || "") + '"></div>' +
        '<div class="field" style="margin-top:12px"><label>العنوان</label><input class="input" name="address" dir="auto" value="' + esc(p.address || "") + '"></div>' +
        '<div class="field" style="margin-top:12px"><label>ملاحظات</label><input class="input" name="notes" dir="auto" value="' + esc(p.notes || "") + '"></div></form>',
      footer: '<button class="btn primary" data-act="save-party" data-kind="' + kind + '" data-id="' + (party ? party.id : "") + '">حفظ</button>' +
        (party ? '<button class="btn danger" data-act="del-party" data-kind="' + kind + '" data-id="' + party.id + '">حذف</button>' : "") +
        '<button class="btn ghost" data-act="modal-close">إلغاء</button>',
      after: function () { var i = document.querySelector("#party-form input"); if (i) i.focus(); }
    });
  }
  ACT["add-party"] = function (el) { partyModal(el.getAttribute("data-kind")); };
  ACT["edit-party"] = function (el) {
    var kind = el.getAttribute("data-kind"), p = partyById(kind, el.getAttribute("data-id"));
    if (p) partyModal(kind, p);
  };
  ACT["save-party"] = function (el) {
    var kind = el.getAttribute("data-kind"), id = el.getAttribute("data-id") || "";
    var f = document.getElementById("party-form");
    var name = f.name.value.trim();
    if (!name) { A.toast("اكتب الاسم", "err"); return; }
    var data = { name: name, phone: f.phone.value.trim(), address: f.address.value.trim(), notes: f.notes.value.trim() };
    /* every add and edit goes through the server function, for every role */
    if (window.CloudSync && window.CloudSync.enabled()) {
      if (el) el.disabled = true;
      var call = id ? window.CloudSync.updateParty(kind, id, data) : window.CloudSync.addParty(kind, data);
      call.then(function (party) {
        if (!id && draft && draft.type && location.hash.indexOf("#/new-doc/") === 0) {
          var want = (draft.type === "purchase" || draft.type === "ret_supplier") ? "supplier" : "customer";
          if (want === kind) draft.party = party.id;
        }
        A.save(); A.closeModal(); A.render();
        A.toast(id ? "تم التعديل" : "تمت الإضافة", "ok");
      }).catch(function (err) {
        if (el) el.disabled = false;
        A.toast((err && err.message) || "مش قادر يحفظ دلوقتي", "err");
      });
      return;
    }
    var list = partyListOf(kind);
    var target = id ? partyById(kind, id) : null;
    var savedId = id;
    if (target) {
      target.name = data.name; target.phone = data.phone; target.address = data.address; target.notes = data.notes;
    } else {
      savedId = (kind === "supplier" ? A.uid("s") : A.uid("c"));
      data.id = savedId;
      list.push(data);
    }
    A.save(); A.closeModal();
    A.toast(target ? "تم التعديل" : "تمت الإضافة", "ok");
    if (draft && draft.type && location.hash.indexOf("#/new-doc/") === 0) {
      var want = (draft.type === "purchase" || draft.type === "ret_supplier") ? "supplier" : "customer";
      if (want === kind) draft.party = savedId;
    }
    A.render();
  };
  ACT["del-party"] = function (el) {
    var kind = el.getAttribute("data-kind"), id = el.getAttribute("data-id");
    var p = partyById(kind, id);
    if (!p) return;
    var used = S.db.docs.filter(function (d) { return d.party === id; }).length;
    A.confirm({
      title: "حذف " + partyWord(kind),
      text: used
        ? "«" + esc(p.name) + "» عليه " + used + " حركة. هيتشال من القوايم والاختيار، والحركات القديمة بتفضل باسمه زي ما هي."
        : "هتحذف «" + esc(p.name) + "» نهائي.",
      ok: "حذف"
    }).then(function (ok) {
      if (!ok) return;
      if (window.CloudSync && window.CloudSync.enabled()) {
        window.CloudSync.deleteParty(kind, id).then(function () {
          A.save(); A.closeModal(); A.toast("اتحذف", "ok"); A.render();
        }).catch(function (err) {
          A.toast((err && err.message) || "مش قادر يحذف دلوقتي", "err");
        });
        return;
      }
      var list = partyListOf(kind), i = list.indexOf(p);
      if (used) { p.hidden = true; }
      else if (i > -1) { list.splice(i, 1); }
      A.save(); A.closeModal(); A.toast("اتحذف", "ok"); A.render();
    });
  };

  /* combined page: suppliers & customers */
  /* شاشتين مستقلتين: الموردون لوحدهم، والعملاء لوحدهم — مفيش تبديل جوه الشاشة */
  V.parties = function (r) {
    var isCust = r.q.tab === "customers";
    var html = partiesView(isCust ? "customer" : "supplier");
    return { html: A.shell(isCust ? "العملاء" : "الموردون", "", html) };
  };

  /* purchases */
  V.purchases = function (r) {
    if (!A.can("purchases")) return { html: A.shell("غير متاح", "", denied("الوارد مش ضمن صلاحياتك")) };
    var tab = r.tab || "suppliers";
    var html = '<div class="page-head"><div class="ttl"><h1>إدارة الوارد</h1><p>الموردين والوارد والمرتجعات</p></div>' +
      (A.canEdit("purchases") ? '<div><a class="btn primary" href="#/new-doc/purchase">' + icon("plus") + "مستند وارد</a></div>" : "") + "</div>";
    html += '<div class="seg" style="margin-bottom:16px">' +
      segLink("#/purchases/suppliers", "الموردين", tab === "suppliers") +
      segLink("#/purchases/in", "الوارد", tab === "in") +
      segLink("#/purchases/returns", "مرتجع موردين", tab === "returns") + "</div>";
    if (tab === "suppliers") html += partiesView("supplier");
    else if (tab === "in") html += '<div class="card">' + docsTable(docsOf("purchase"), "مفيش مستندات وارد", "pur") + "</div>";
    else html += '<div class="card"><div class="card-head"><h2>مرتجع موردين</h2><span class="spacer"></span><a class="btn sm" href="#/new-doc/ret_supplier">' + icon("ret") + "مرتجع جديد</a></div>" + docsTable(docsOf("ret_supplier"), "مفيش مرتجعات", "pret") + "</div>";
    return { html: A.shell("إدارة الوارد", "", html) };
  };

  /* sales */
  V.sales = function (r) {
    if (!A.can("sales")) return { html: A.shell("غير متاح", "", denied("الصادر مش ضمن صلاحياتك")) };
    var tab = r.tab || "customers";
    var html = '<div class="page-head"><div class="ttl"><h1>إدارة الصادر</h1><p>العملاء والصادر ومرتجعات العملاء</p></div>' +
      (A.canEdit("sales") ? '<div><a class="btn primary" href="#/new-doc/sale">' + icon("plus") + "مستند صادر</a></div>" : "") + "</div>";
    html += '<div class="seg" style="margin-bottom:16px">' +
      segLink("#/sales/customers", "العملاء", tab === "customers") +
      segLink("#/sales/out", "الصادر", tab === "out") +
      segLink("#/sales/returns", "مرتجع عملاء", tab === "returns") + "</div>";
    if (tab === "customers") html += partiesView("customer");
    else if (tab === "out") html += '<div class="card">' + docsTable(docsOf("sale"), "مفيش مستندات صادر", "sal") + "</div>";
    else html += '<div class="card"><div class="card-head"><h2>مرتجع عملاء</h2><span class="spacer"></span><a class="btn sm" href="#/new-doc/ret_customer">' + icon("ret") + "مرتجع جديد</a></div>" + docsTable(docsOf("ret_customer"), "مفيش مرتجعات", "sret") + "</div>";
    return { html: A.shell("إدارة الصادر", "", html, { fixed: true }) };
  };

  function segLink(href, label, on) {
    return '<a href="' + href + '" data-nav class="' + (on ? "active" : "") + '">' + label + "</a>";
  }

  /* damages */
  V.damages = function (r) {
    if (!A.can("stock")) return { html: A.shell("غير متاح", "", denied("المخزون مش ضمن صلاحياتك")) };
    var whFilter = (r && r.q && r.q.wh) || "";
    var all = docsOf("damage");
    var docs = whFilter ? all.filter(function (d) { return d.wh === whFilter; }) : all;
    var qtyOf = function (d) { return d.lines.reduce(function (x, l) { return x + l.qty; }, 0); };
    var total = docs.reduce(function (s, d) { return s + qtyOf(d); }, 0);

    var html = '<div class="page-head"><div class="ttl"><h1>الهوالك</h1></div>' +
      (A.canEdit("stock") ? '<div><a class="btn danger" href="#/new-doc/damage">' + icon("damage") + "تسجيل هوالك</a></div>" : "") + "</div>";

    html += '<div class="tabs-row"><div class="seg">' +
      '<a href="#/damages" data-nav class="' + (!whFilter ? "active" : "") + '">كل المخازن <span class="num">' + all.length + "</span></a>" +
      A.visibleWarehouses().map(function (w) {
        var n = all.filter(function (d) { return d.wh === w.id; }).length;
        return '<a href="#/damages?wh=' + w.id + '" data-nav class="' + (whFilter === w.id ? "active" : "") + '">' + esc(w.name) + ' <span class="num">' + n + "</span></a>";
      }).join("") + "</div></div>";

    html += '<div class="kpis">' +
      '<div class="kpi"><div class="lbl">إجمالي الهوالك</div><div class="val num" style="color:var(--red)">' + fmt(total) + '</div><div class="sub">قطعة</div></div>' +
      '<div class="kpi"><div class="lbl">عدد العمليات</div><div class="val num">' + docs.length + '</div><div class="sub">عملية</div></div>' +
      '<div class="kpi"><div class="lbl">آخر 30 يوم</div><div class="val num">' + fmt(docs.filter(function (d) { return A.daysLeft(d.date) > -30; }).reduce(function (s, d) { return s + qtyOf(d); }, 0)) + '</div><div class="sub">قطعة</div></div>' +
      '<div class="kpi"><div class="lbl">أكثر مخزن</div><div class="val" style="font-size:16px">' + esc(topWh(docs)) + '</div><div class="sub">هوالك</div></div>' +
      "</div>";

    var list = whFilter ? A.visibleWarehouses().filter(function (w) { return w.id === whFilter; }) : A.visibleWarehouses();
    var any = false;
    list.forEach(function (w) {
      var wd = docs.filter(function (d) { return d.wh === w.id; });
      if (!wd.length) return;
      any = true;
      var wq = wd.reduce(function (s, d) { return s + qtyOf(d); }, 0);
      html += '<div class="card" style="margin-top:16px"><div class="card-head"><span class="kind-dot" style="background:' + w.color + '"></span>' +
        "<h2>" + esc(w.name) + '</h2><span class="chip line num">' + fmt(wq) + ' قطعة</span><span class="spacer"></span>' +
        '<span class="small muted num">' + wd.length + ' عملية</span></div><div class="rows">' +
        wd.sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (d) {
          var items = d.lines.map(function (l) {
            var it = A.itemById(l.item);
            return it ? esc(it.name) + ' <span class="num muted small">' + esc(it.barcode) + "</span>" : "";
          }).join(" · ");
          return '<div class="row" data-act="doc-open" data-id="' + d.id + '"><span class="doc-ico red">' + icon("damage") + "</span>" +
            '<div class="grow"><div class="title">' + esc(d.note || "هوالك") + "</div>" +
            '<div class="sub"><span class="num">' + A.docNo(d) + "</span><span>·</span><span>" + A.docWhen(d) + "</span></div>" +
            '<div class="sub" style="margin-top:3px">' + items + "</div></div>" +
            '<div class="end"><b class="num">' + fmt(qtyOf(d)) + "</b><span>قطعة</span></div></div>";
        }).join("") + "</div></div>";
    });
    if (!any) html += '<div class="card" style="margin-top:16px"><div class="empty"><div class="ico">' + icon("damage") + "</div>مفيش هوالك هنا</div></div>";
    return { html: A.shell("الهوالك", "", html) };
  };
  function topWh(docs) {
    var m = {};
    docs.forEach(function (d) { m[d.wh] = (m[d.wh] || 0) + d.lines.reduce(function (x, l) { return x + l.qty; }, 0); });
    var best = null;
    Object.keys(m).forEach(function (k) { if (!best || m[k] > m[best]) best = k; });
    var w = best ? A.whById(best) : null;
    return w ? w.name : "—";
  }

  /* ---------------- new document ---------------- */
  var draft = null;

  var savedDrafts = Object.create(null), syncingDrafts = Object.create(null);
  function draftOwner() { return S.user && S.user.username ? String(S.user.username).toLowerCase() : ""; }
  function draftStore(owner) { return "makhzan_drafts_v1:" + owner; }
  function getDraftStore(owner) {
    if (!savedDrafts[owner]) {
      try { savedDrafts[owner] = JSON.parse(localStorage.getItem(draftStore(owner)) || "{}"); }
      catch (err) { savedDrafts[owner] = {}; }
    }
    return savedDrafts[owner];
  }
  function storeDrafts(owner, rows) {
    localStorage.setItem(draftStore(owner), JSON.stringify(rows));
    savedDrafts[owner] = rows;
  }
  function revisionId() { return window.crypto.randomUUID(); }
  /* عدد المسودات المعلقة لنوع معيّن في مخزن: بيستخدمه زر «معلقة» جوه أقسام المخزن */
  window.__draftCount = function (wh, types) {
    try {
      var owner = draftOwner(); if (!owner) return 0;
      var rows = getDraftStore(owner);
      return Object.keys(rows).filter(function (k) {
        var r = rows[k];
        return r && !r.closed && r.payload && r.payload.wh === wh && types.indexOf(r.payload.type) > -1;
      }).length;
    } catch (e) { return 0; }
  };
  function draftAllowed(d) {
    if (!d || !A.canEditWh(d.wh)) return false;
    var perm = { purchase: "purchases", ret_supplier: "purchases", sale: d.wh === "wprod" ? "stock" : "sales", ret_customer: "sales", damage: "stock" }[d.type];
    return !!(perm && A.canEdit(perm) && Array.isArray(d.lines) && d.lines.length && d.lines.every(function (l) { return l && (!l.wh || l.wh === d.wh); }));
  }
  function mergeDraftRows(owner, server) {
    var local = getDraftStore(owner), merged = {};
    server.forEach(function (row) {
      row.prior = row.revision; row.pending = false;
      if (!row.closed) merged[row.id] = row;
    });
    Object.keys(local).forEach(function (id) {
      var row = local[id];
      if (!row.pending) return;
      var remote = server.find(function (r) { return r.id === id; });
      if (remote && remote.revision === row.revision) return;
      if (remote && remote.closed) return;
      if (remote && remote.revision !== row.prior) {
        if (!row.closed) {
          var copyId = A.uid("draft");
          merged[copyId] = Object.assign({}, row, { id: copyId, revision: revisionId(), prior: null, conflict: true });
        }
        return;
      }
      merged[id] = row;
    });
    storeDrafts(owner, merged);
  }
  var draftStatus = Object.create(null);
  function syncDrafts(owner) {
    if (!owner || !window.CloudSync || !CloudSync.readDrafts) return Promise.resolve(false);
    if (syncingDrafts[owner]) return syncingDrafts[owner];
    syncingDrafts[owner] = (async function () {
      try {
        var server = await CloudSync.readDrafts();
        if (owner !== draftOwner()) return false;
        mergeDraftRows(owner, server);
        var local = getDraftStore(owner);
        for (var id of Object.keys(local)) {
          var row = local[id];
          if (!row.pending || owner !== draftOwner()) continue;
          var res = await CloudSync.writeDraft(row, row.prior);
          if (!res) throw new Error("stale");
          var latest = getDraftStore(owner);
          var current = latest[id];
          if (current && current.revision === row.revision) {
            var next = Object.assign({}, latest);
            if (res.closed) delete next[id];
            else next[id] = Object.assign({}, res, { prior: res.revision, conflict: row.conflict });
            storeDrafts(owner, next);
          }
        }
        return true;
      } catch (err) { return false; }
    })().then(function (ok) {
      delete syncingDrafts[owner]; draftStatus[owner] = ok;
      return ok;
    });
    return syncingDrafts[owner];
  }
  function showDraftList() { if (A.route().name === "drafts") A.render(); }
  V.drafts = function (r) {
    var owner = draftOwner();
    var fWh = r && r.q ? (r.q.wh || "") : "";
    var fTypes = r && r.q && r.q.type ? String(r.q.type).split(",").filter(Boolean) : [];
    var rows = Object.values(getDraftStore(owner)).filter(function (x) {
      if (x.closed || !draftAllowed(x.payload)) return false;
      if (fWh && x.payload.wh !== fWh) return false;
      if (fTypes.length && fTypes.indexOf(x.payload.type) < 0) return false;
      return true;
    });
    rows.sort(function (a,b) { return String(b.updated_at).localeCompare(String(a.updated_at)); });
    var html = '<div class="card"><div class="card-head"><h2>المستندات المعلّقة</h2></div>' +
      '<div class="card-body"><p>المعلّق مش حركة مخزون، ملوش رقم ومبيغيّرش الرصيد. المسودات تظهر على أجهزتك بنفس الحساب بعد المزامنة.</p>' +
      (draftStatus[owner] === false ? '<p class="muted">المزامنة مش متاحة دلوقتي؛ دي النسخ الموجودة على الجهاز ده.</p>' : "") + '</div>';
    /* كل مسودة بتظهر بشكل مستند من برّه وجنبه قلم، والقلم بيفتحها للتعديل */
    html += rows.length ? '<div class="draft-cards">' + rows.map(function (r) {
      var d = r.payload, w = A.whById(d.wh);
      var its = (d.lines || []).map(function (l) { var it = A.itemById(l.item); return (it ? it.name : "—") + " × " + fmt(l.qty || 0); });
      var totQty = (d.lines || []).reduce(function (x, l) { return x + (l.qty || 0); }, 0);
      var party = d.type === "damage" ? "" : (A.partyName(d) || "");
      return '<div class="draft-doc">' +
        '<div class="dd-head"><span class="chip line">معلّق</span><b>' + esc(A.docMeta(d.type).full) + '</b>' +
          '<span class="dd-no">بدون رقم</span><span class="spacer"></span>' +
          '<button class="btn icon sm primary" data-act="draft-open" data-id="' + esc(r.id) + '" title="تعديل المستند" aria-label="تعديل المستند">' + icon("edit") + "</button></div>" +
        '<div class="dd-meta"><span>' + esc(w ? w.name : "") + '</span><span class="num">' + esc(d.date || "") + "</span>" +
          (party ? "<span>" + esc(party) + "</span>" : "") + '<span class="num">' + fmt(totQty) + " قطعة</span></div>" +
        '<div class="dd-lines">' + its.slice(0, 4).map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") +
          (its.length > 4 ? '<span class="muted">+' + (its.length - 4) + " صنف</span>" : "") + "</div>" +
        '<div class="dd-foot"><span class="small muted">' + (r.pending ? "على الجهاز، في انتظار المزامنة" : "متزامن") +
          (r.conflict ? " · نسخة إضافية بعد تعديل من جهاز تاني" : "") + '</span><span class="spacer"></span>' +
          '<button class="btn sm" data-act="draft-open" data-id="' + esc(r.id) + '">كمّل</button></div>' +
      "</div>";
    }).join("") + "</div>" : '<div class="empty">مفيش مستندات معلّقة</div>';
    return { html: A.shell("المعلّق", "", html + '</div>', { fixed: true }) };
  };
  ACT["draft-reload"] = function () { syncDrafts(draftOwner()).then(showDraftList); };
  ACT["draft-open"] = function (el) {
    var row = getDraftStore(draftOwner())[el.getAttribute("data-id")];
    if (!row || row.closed || !draftAllowed(row.payload)) return;
    A.go("#/new-doc/" + row.payload.type + "?wh=" + encodeURIComponent(row.payload.wh) + "&draft=" + encodeURIComponent(row.id));
  };
  function retryPendingDrafts() {
    var owner = draftOwner();
    if (owner && Object.values(getDraftStore(owner)).some(function (r) { return r.pending; })) syncDrafts(owner).then(showDraftList);
  }
  window.addEventListener("online", retryPendingDrafts);
  window.addEventListener("storage", function (e) {
    var owner = draftOwner();
    if (owner && e.key === draftStore(owner)) { delete savedDrafts[owner]; showDraftList(); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) retryPendingDrafts(); });
  window.addEventListener("hashchange", function () { if (A.route().name === "drafts") syncDrafts(draftOwner()).then(showDraftList); });
  window.addEventListener("DOMContentLoaded", function () { if (A.route().name === "drafts") syncDrafts(draftOwner()).then(showDraftList); });

  /* بنود إذن الصرف ومعاها: خرج كام · رجع كام قبل كده · الباقي القابل للإرجاع */
  function srcReturnLines(srcDoc) {
    var back = {};
    (S.db.docs || []).forEach(function (d) {
      if (d.type !== "ret_customer" || d.cancelled || d.srcDoc !== srcDoc.id) return;
      (d.lines || []).forEach(function (l) { back[l.item] = (back[l.item] || 0) + (l.qty || 0); });
    });
    var rows = [], seen = {};
    (srcDoc.lines || []).forEach(function (l) {
      if (!l.item) return;
      if (seen[l.item]) { seen[l.item].srcQty += l.qty || 0; return; }
      var it = A.itemById(l.item) || {};
      var row = { item: l.item, qty: 0, q: it.name || "", batch: l.batch || "", srcQty: l.qty || 0 };
      seen[l.item] = row; rows.push(row);
    });
    rows.forEach(function (row) {
      row.srcBack = back[row.item] || 0;
      row.srcLeft = Math.max(0, row.srcQty - row.srcBack);
    });
    return rows;
  }
  V["new-doc"] = function (r) {
    var type = ["purchase", "sale", "ret_supplier", "ret_customer", "damage"].indexOf(r.parts[1]) > -1 ? r.parts[1] : "purchase";
    var needPerm = (type === "purchase" || type === "ret_supplier") ? "purchases" : type === "damage" ? "stock" : "sales";

    /* مرتجع مربوط بإذن صرف: المستند الأصلي هو اللي بيحدد العميل والمخزن والبنود */
    if (r.q.from && A.needAllDocs) A.needAllDocs();
    var srcDoc = (type === "ret_customer" && r.q.from)
      ? (S.db.docs.filter(function (x) { return x.id === r.q.from && x.type === "sale" && !x.cancelled; })[0] || null)
      : null;
    var preItem = r.q.item ? A.itemById(r.q.item) : null;
    /* تعديل مستند قائم: نفس الشاشة معبّية، والحفظ بيحدّث نفس المستند مش بيعمل واحد جديد */
    var editDoc = r.q.edit ? (S.db.docs.filter(function (x) { return x.id === r.q.edit && !x.cancelled; })[0] || null) : null;
    if (editDoc) type = editDoc.type;
    var whs = A.editableWarehouses();
    if (!whs.length) return { html: A.shell("غير متاح", "", denied("مفيش مخزن مسموح لك بالتسجيل فيه")) };
    var wh = (srcDoc ? A.whById(srcDoc.wh) : null) || (r.q.wh ? A.whById(r.q.wh) : null) || (preItem ? A.whById(preItem.wh) : null) || A.defaultWh() || whs[0];
    if (!A.canEditWh(wh.id) || (r.q.wh && r.q.wh !== wh.id)) return { html: A.shell("غير متاح", "", denied("المخزن ده مش من صلاحياتك")) };
    if (preItem && preItem.wh !== wh.id) preItem = null;
    var isProdOut = type === "sale" && wh.id === "wprod";
    if (!A.canEdit(isProdOut ? "stock" : needPerm)) return { html: A.shell("غير متاح", "", denied("العملية دي مش ضمن صلاحياتك")) };
    var owner = draftOwner();
    var existing = r.q.draft ? getDraftStore(owner)[r.q.draft] : null;
    if (r.q.draft && (!existing || existing.closed || !draftAllowed(existing.payload) || existing.payload.type !== type || existing.payload.wh !== wh.id)) {
      return { html: A.shell("المعلّق", "", denied("المسودة مش متاحة. ارجع للمعلّق واضغط تحديث.") + '<a class="btn" href="#/drafts" data-nav>المعلّق</a>') };
    }
    var meta = A.docMeta(type);
    var keep = draft && draft.owner === owner && draft.routeKey === location.hash;
    if (!keep && existing) draft = Object.assign(JSON.parse(JSON.stringify(existing.payload)), { id: existing.id, owner: owner, revision: existing.revision });
    else if (!keep && editDoc) {
      draft = {
        id: "", owner: owner, type: type, wh: editDoc.wh,
        party: editDoc.party || null, date: editDoc.date || A.todayISO(), note: editDoc.note || "",
        lines: (editDoc.lines || []).map(function (l) {
          var it = A.itemById(l.item);
          return { item: l.item, qty: l.qty || 0, wh: l.wh || editDoc.wh, q: it ? it.name : "" };
        }),
        editId: editDoc.id, editNo: A.docNo(editDoc)
      };
    }
    else if (!keep) {
      var dests0 = S.db.warehouses.filter(function (x) { return x.id !== "wprod"; });
      draft = {
        id: "", owner: owner,
        type: type,
        wh: wh.id,
        party: type === "damage" ? null : (srcDoc ? srcDoc.party : (isProdOut ? ((dests0[0] || {}).id || "") : "")),
        date: A.todayISO(),
        note: "",
        lines: srcDoc ? srcReturnLines(srcDoc) : [{ item: preItem ? preItem.id : "", qty: 0, q: preItem ? preItem.name : "" }]
      };
      if (srcDoc) {
        draft.srcDoc = srcDoc.id;
        draft.srcNo = A.docNo(srcDoc);
        draft.srcParty = A.partyName(srcDoc);
      }
    }
    draft.routeKey = location.hash;
    return { html: docForm(meta), after: docAfter };
  };

  function destField() {
    var dests = S.db.warehouses.filter(function (w) { return w.id !== "wprod"; });
    return '<div class="field"><label>المخزن المستلم</label><select class="input" data-role="dest">' +
      dests.map(function (w) { return '<option value="' + w.id + '"' + (draft.party === w.id ? " selected" : "") + ">" + esc(w.name) + "</option>"; }).join("") +
      "</select></div>";
  }
  function partyKindOf(type) { return (type === "purchase" || type === "ret_supplier") ? "supplier" : "customer"; }
  function partySel() { return draft && draft.party ? partyById(partyKindOf(draft.type), draft.party) : null; }
  function partyField(type) {
    var kind = partyKindOf(type);
    var sel = partySel();
    return '<div class="field"><label>' + (kind === "supplier" ? "المورد" : "العميل") + '</label>' +
      '<div class="pick"><input class="input" data-role="party-search" value="' + esc(draft.partyQuery != null ? draft.partyQuery : (sel ? sel.name : "")) + '" placeholder="ابحث بالاسم أو التليفون" autocomplete="off">' +
      '<div class="pick-list" data-role="party-list"></div></div>' +
      "</div>";
  }
  /* بحث الأطراف: بيوحّد الحروف العربية (أ/إ/آ = ا، ى = ي، ة = ه، ؤ = و، ئ = ي) وبيشيل التشكيل،
     عشان الاسم يتلاقى لو اتكتب بأي شكل أو لو كتب جزء منه */
  function arNorm(v) {
    return String(v || "")
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ـ/g, "")
      .toLowerCase().trim();
  }
  /* للمطابقة: نشيل «ال» من أول كل كلمة، عشان «فرع المعادي» تلاقي «فرع معادي» والعكس */
  function arKey(v) {
    return arNorm(v).replace(/(^|\s)ال(?=\S)/g, "$1").replace(/\s+/g, " ");
  }
  function partyPickList(term) {
    var box = document.querySelector('[data-role="party-list"]');
    if (!box) return;
    var kind = partyKindOf(draft.type);
    var t = arKey(term), tn = arNorm(term);
    var hits = visibleParties(kind).filter(function (p) {
      if (!t) return true;
      return arKey(p.name).indexOf(t) > -1 || arNorm(p.name).indexOf(tn) > -1 ||
        String(p.phone || "").replace(/\s/g, "").indexOf(tn.replace(/\s/g, "")) > -1;
    }).slice(0, 12);
    box.innerHTML = hits.length ? hits.map(function (p) {
      return '<button type="button" class="pick-row" data-act="party-pick" data-id="' + p.id + '">' +
        '<span class="pick-name">' + esc(p.name) + '</span><span class="pick-code num">' + esc(p.phone || "") + "</span></button>";
    }).join("") : '<div class="pick-empty">مفيش نتائج</div>';
    box.classList.add("open");
  }
  ACT["party-pick"] = function (el) {
    var p = partyById(partyKindOf(draft.type), el.getAttribute("data-id"));
    if (!p) return;
    draft.party = p.id; draft.partyQuery = p.name;
    var ps = document.querySelector('[data-role="party-search"]');
    if (ps) ps.value = p.name;
    var box = document.querySelector('[data-role="party-list"]');
    if (box) { box.innerHTML = ""; box.classList.remove("open"); }
  };
  function itemOptions(wh, selected) {
    /* فئة فئة: كل فئة في مجموعة لوحدها بترتيب الفئات، والأصناف جواها بالاسم */
    var list = S.db.items.filter(function (i) { return i.wh === wh; });
    var order = (S.db.categories || []).map(function (c) { return A.catName(c); });
    var map = {}, groups = [];
    list.forEach(function (i) {
      var nm = i.cat || "بدون تصنيف";
      var g = map[nm];
      if (!g) { g = { name: nm, items: [] }; map[nm] = g; groups.push(g); }
      g.items.push(i);
    });
    groups.sort(function (a, b) {
      var ia = order.indexOf(a.name), ib = order.indexOf(b.name);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || String(a.name).localeCompare(String(b.name), "ar");
    });
    var opt = function (i) {
      return '<option value="' + i.id + '"' + (i.id === selected ? " selected" : "") + ">" + esc(i.name) + " · " + (i.kind === "raw" ? "مواد خام" : "منتج نهائي") + "</option>";
    };
    return '<option value="">اختر الصنف</option>' + groups.map(function (g) {
      g.items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); });
      return '<optgroup label="' + esc(g.name) + ' · ' + fmt(g.items.length) + '">' + g.items.map(opt).join("") + "</optgroup>";
    }).join("");
  }

  /* تصدير شيت الإكسل اللي بيرفع على نارد: الكمية · اسم الصنف · التاريخ · الباركود بس */
  ACT["sale-xl"] = function () {
    var lines = (draft && draft.lines ? draft.lines : []).filter(function (l) { return l.item && (parseInt(l.qty, 10) || 0) > 0; });
    if (!lines.length) { A.toast("مفيش كميات في الصادر", "err"); return; }
    var rows = [{ h: 24, cells: [{ v: "الكمية", s: 1 }, { v: "اسم الصنف", s: 1 }, { v: "التاريخ", s: 1 }, { v: "الباركود", s: 1 }] }];
    lines.forEach(function (l) {
      var it = A.itemById(l.item) || {};
      var bc = it.barcode || (String(it.name || "").match(/(\d{3,})\s*$/) || [])[1] || "";
      var bts = A.batchInfo(l.item, draft.wh).filter(function (b) { return b.qty > 0; });
      var sel = l.batch ? bts.filter(function (b) { return b.batch === l.batch; })[0] : null;
      var exp = (sel && sel.pexp) || it.exp || "";
      rows.push({ h: 20, cells: [
        { v: parseInt(l.qty, 10) || 0, t: "n", s: 12 },
        { v: it.name || "", s: 3 },
        { v: exp ? A.fmtDMY(exp) : "", s: 3 },
        { v: bc, s: 3 }
      ] });
    });
    window.XW.build({ cols: [12, 46, 16, 22], rows: rows }).then(function (blob) {
      window.XW.save(blob, "صادر-" + A.todayISO() + ".xlsx");
      A.toast("اتنزّل شيت الإكسل", "ok");
    }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); });
  };

  /* «طباعة فقط»: يطبع المسودة زي ما هي من غير ما يسجلها */
  A.ACTIONS["doc-print-only"] = function () {
    if (!draft) return;
    var lines = draft.lines.filter(function (l) { return l.item && (l.qty || 0) > 0; })
      .map(function (l) { return { item: l.item, qty: l.qty || 0, wh: l.wh || draft.wh, batch: l.batch || "", pexp: l.pexp || "", pdate: l.pdate || "" }; });
    if (!lines.length) { A.toast("مفيش أصناف بكمية في المستند", "err"); return; }
    if (!window.PS) { A.toast("تعذر تجهيز الطباعة", "err"); return; }
    var doc = { id: "preview", type: draft.type, wh: draft.wh, party: draft.party, date: draft.date, note: draft.note, lines: lines };
    try { window.PS.print(A.docSheet(doc)); } catch (e) { A.toast("تعذر تجهيز الطباعة", "err"); }
  };
  window.addEventListener("hashchange", function () {
    if (location.hash.indexOf("#/new-doc/") !== 0) draft = null;
  });

  var finalizing = false;
  function docForm(meta) {
    var type = draft.type;
    var isProdOut = type === "sale" && draft.wh === "wprod";
    /* العنوان بنفس كلمة الشاشة اللي هو واقف فيها: الصادر جواه «صادر جديد»، والوارد جواه «وارد جديد» */
    var title = draft.editId ? "تعديل " + draft.editNo : (type === "purchase" ? "وارد جديد" : type === "sale" ? "صادر جديد" : "تسجيل " + meta.full);
    var code = "يتحدد عند الحفظ";
    /* الصادر: مفيش «رجوع» مكرر (السهم اللي فوق كفاية) والصفحة بتبدأ أعلى */
    var headHtml = type === "sale"
      ? '<div class="page-head sale-head"><div class="ttl"><h1>' + title + "</h1></div></div>"
      : '<div class="page-head"><div class="ttl">' +
        '<a class="back-link" href="#/wh/' + draft.wh + '?tab=' + (type === "purchase" ? "in" : type === "damage" ? "damages" : "ret") + '" data-nav>' + icon("arrowRight") + "رجوع</a>" +
        "<h1>" + title + "</h1></div></div>";
    var html = headHtml;

    html += '<form data-form="doc-save">';
    /* الصادر: أزرار الحفظ والطباعة والتعليق فوق، مش تحت */
    /* أزرار الصادر جوه البلوك المثبّت فوق، فتفضل ظاهرة وهو بينزل في قايمة الأصناف */
    var saleBar = "";
    if (type === "sale") {
      saleBar = '<div class="doc-save-row top-row">' +
        '<button class="btn print-btn" type="button" data-act="doc-print-only">' + icon("receipt") + "طباعة</button>" +
        '<button class="btn primary" type="button" data-act="doc-final" data-print="1">' + icon("receipt") + "حفظ وطباعة</button>" +
        '<button class="btn save-btn" type="button" data-act="doc-final">' + icon("check") + "حفظ</button>" +
        (draft.wh !== "wprod" ? '<button class="btn warn" type="button" data-act="doc-hold">' + icon("clock") + "تعليق</button>" : "") +
        '<button class="btn ok" type="button" data-act="sale-xl">' + icon("download") + "تصدير إكسل</button>" +
        '<a class="btn ghost" href="#/" data-nav>إلغاء</a></div>';
    }
    if (draft.srcDoc) {
      html += '<div class="notice grey" style="margin:0 0 10px">' + icon("ret") + "<div>مرتجع من إذن صرف <b>" + esc(draft.srcNo || "") + "</b>" +
        (draft.srcParty ? " · " + esc(draft.srcParty) : "") +
        " — البنود والكميات اللي خرجت جاية من الإذن، والكمية الافتراضية صفر.</div></div>";
    }
    var fieldsHtml = '<div class="card pad doc-fields"><div class="row-3">' +
      (type === "damage"
        ? '<div class="field"><label>السبب</label><input class="input" name="note" value="' + esc(draft.note) + '" placeholder="كسر / تلف / رطوبة"></div>'
        : isProdOut ? destField() : partyField(type)) +
      '<div class="field"><label>التاريخ</label>' + A.dateField('name="date"', draft.date) + '</div>' +
      (type === "sale" ? '<div class="field sale-counts"><div class="stat-strip" id="doc-summary">' + summaryHTML() + "</div></div>" : "") +
      "</div></div>";

    if (type === "sale") {
      /* الصادر: كل الأصناف تحت بعض، كل واحد قدامه خانة كمية، والفلاتر فوق */
      var cats0 = [];
      A.cats("final").concat(A.cats("raw")).forEach(function (c) {
        var nm = A.catName(c);
        if (nm && cats0.indexOf(nm) < 0) cats0.push(nm);
      });
      /* العميل والتاريخ والفلاتر بيفضلوا مثبتين فوق وانت بتنزل في القائمة */
      html += '<div class="sale-sticky">' + saleBar + fieldsHtml + '<div class="sale-filters">' +
          '<input class="input" data-role="sale-q" placeholder="ابحث بالاسم أو الباركود" autocomplete="off">' +
          '<label class="sf"><span class="sf-l">' + icon("layers") + " الفئة</span>" +
          '<select class="select" data-role="sale-cat"><option value="">كل الفئات</option>' +
            cats0.map(function (c) { return '<option value="' + esc(c) + '"' + (saleF.cat === c ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") +
          "</select></label>" +
          '<label class="sf"><span class="sf-l">' + icon("box") + " الرصيد</span>" +
          '<select class="select" data-role="sale-stock">' +
            [["all", "كل الأرصدة"], ["has", "فيه رصيد"], ["none", "بدون رصيد"]].map(function (o) {
              return '<option value="' + o[0] + '"' + (saleF.stock === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
            }).join("") +
          "</select></label>" +
          '<label class="sf"><span class="sf-l">' + icon("clock") + " الانتهاء</span>" +
          '<select class="select" data-role="sale-exp">' +
            [["all", "كل التواريخ"], ["dead", "منتهي"], ["30", "خلال 30 يوم"], ["60", "خلال 60 يوم"], ["90", "خلال 90 يوم"], ["120", "خلال 120 يوم"], ["none", "بدون تاريخ"]].map(function (o) {
              return '<option value="' + o[0] + '"' + (saleF.exp === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
            }).join("") +
          "</select>" +
        "</div></div>" +
        '<div class="card" style="margin-top:10px"><div class="card-head"><h2>الأصناف</h2><span class="spacer"></span>' +
        '<span class="chip line num" id="sale-count">' + fmt(draft.lines.filter(function (x) { return x.item && x.qty > 0; }).length) + "</span></div>" +
        '<div class="card-body">' +
        '<div class="sale-list" id="sale-list">' + saleListHTML() + "</div>" +
        "</div></div>";
    } else {
      html += fieldsHtml;
      html += '<div class="card" style="margin-top:14px"><div class="card-head"><h2>الأصناف</h2></div>' +
        '<div class="card-body"><div class="lines" id="lines">' + linesHTML() + "</div>" +
        '<div class="line-add-row"><button class="btn" type="button" data-act="line-add">' + icon("plus") + "إضافة صنف" + "</button>" +
          (draft.type === "purchase" && !draft.editId
            ? '<button class="btn ghost" type="button" data-act="doc-xl-template">' + icon("download") + "تصدير قالب</button>" +
              '<label class="btn ghost doc-xl-btn">' + icon("download") + "استيراد شيت<input type=\"file\" accept=\".xlsx,.xls,.csv\" data-chg=\"doc-xl-import\" hidden></label>"
            : "") + "</div>" +
        '<div class="divider"></div><div class="stat-strip" id="doc-summary">' + summaryHTML() + "</div></div></div>";
    }

    if (type !== "damage") {
      html += '<div class="card pad" style="margin-top:14px"><div class="field"><label>ملاحظة</label>' +
        '<textarea class="textarea" name="note" placeholder="ملاحظة على الحركة (اختياري)">' + esc(draft.note) + "</textarea></div></div>";
    }

    html += (type === "sale" ? "" : '<div class="doc-save-row">' +
      '<button class="btn primary" type="button" data-act="doc-final" data-print="1">' + icon("receipt") + "حفظ وطباعة</button>" +
      '<button class="btn" type="button" data-act="doc-final">' + icon("check") + "حفظ فقط</button>" +
      (draft.wh !== "wprod" ? '<button class="btn" type="button" data-act="doc-hold">' + icon("clock") + "تعليق</button>" : "") +
      '<a class="btn ghost" href="#/" data-nav>إلغاء</a></div>') + "</form>";
    return A.shell(title, "", html, { wh: draft.wh, fixed: type === "sale" });
  }

  function unitText(it, q) {
    var u0 = A.uomOf(it);
    if (u0.on) return A.uomText(it, q);
    var p = A.parts(it, q), bits = [];
    if (p.cartons) bits.push(fmt(p.cartons) + " كرتونة");
    if (p.boxes) bits.push(fmt(p.boxes) + " علبة");
    bits.push(fmt(p.pieces) + " قطعة");
    return bits.join(" · ");
  }
  function availHTML(i) {
    var l = draft.lines[i];
    var it = l.item ? A.itemById(l.item) : null;
    if (!it) return "";
    var out = A.docMeta(draft.type).sign < 0;
    var lwh = l.wh || draft.wh;
    var avail = A.stockOf(it.id, lwh);
    var others = draft.lines.reduce(function (s, x, k) { return s + (k !== i && x.item === it.id && (x.wh || draft.wh) === lwh ? (x.qty || 0) : 0); }, 0);
    var qty = l.qty || 0;
    var rem = out ? avail - others - qty : avail + others + qty;
    var bad = out && rem < 0;
    var dateChip = "";
    if (out) {
      var sibs = siblings(it, lwh);
      if (sibs.length > 1) {
        var near = fefoOf(it, lwh);
        var isNear = near.id === it.id;
        dateChip = '<span class="avail-chip date' + (isNear ? "" : " far") + '"><span class="ac-lbl">تاريخ السحب</span>' +
          '<b class="num">' + (it.exp ? A.fmtDate(it.exp) : "—") + "</b>" +
          '<span class="dim">' + (isNear ? "الأقرب انتهاءً" : "مش الأقرب · الأقرب " + A.fmtDate(near.exp)) + "</span></span>";
      }
    }
    /* المخزن التاني بيظهر كمعلومة بس، واللي في نفس المخزن مش محتاج تكرار */
    var otherWh = lwh !== draft.wh ? '<span class="avail-chip"><span class="ac-lbl">في</span><b>' + esc((A.whById(lwh) || {}).name || "") + "</b></span>" : "";
    return otherWh + dateChip + '<span class="avail-chip"><span class="ac-lbl">المتاح</span><b class="num">' + fmt(avail) + '</b><span class="ac-u">قطعة</span></span>' +
      '<span class="avail-chip rest' + (bad ? " bad" : "") + '"><span class="ac-lbl">' + (out ? "هيتبقى" : "هيبقى بعد الإضافة") + '</span><b class="num">' + fmt(Math.abs(rem)) + '</b><span class="ac-u">قطعة</span>' +
      '<span class="dim">' + unitText(it, Math.abs(rem)) + "</span></span>" +
      (bad ? '<span class="avail-warn">' + icon("alert") + " الكمية أكبر من المتاح</span>" : "");
  }
  function refreshAvail() {
    var outDir = A.docMeta(draft.type).sign < 0;
    draft.lines.forEach(function (l, k) {
      var box = document.querySelector('[data-role="avail"][data-i="' + k + '"]');
      if (box) box.innerHTML = availHTML(k);
      /* تحذير فوري على خانة الكمية نفسها لو هتنزل بالرصيد تحت الصفر */
      var qEl = document.querySelector('[data-role="qty"][data-i="' + k + '"]');
      if (!qEl) return;
      var it = l.item ? A.itemById(l.item) : null;
      if (!it) { qEl.classList.remove("over"); return; }
      var lwh = l.wh || draft.wh;
      var avail = A.stockOf(it.id, lwh);
      var others = draft.lines.reduce(function (s2, x, kk) { return s2 + (kk !== k && x.item === it.id && (x.wh || draft.wh) === lwh ? (x.qty || 0) : 0); }, 0);
      var bad = outDir && (avail - others - (l.qty || 0)) < 0;
      qEl.classList.toggle("over", bad);
    });
  }

  function batchFieldHTML(l, i, it) {
    var out = A.docMeta(draft.type).sign < 0;
    if (!out || !it) return "";
    var bts = A.batchInfo(it.id, l.wh || draft.wh).filter(function (b) { return b.qty > 0; });
    if (!bts.length) return "";
    /* first expired first: the batch that ends soonest comes first and is picked automatically */
    bts.sort(function (a, b) {
      if (!a.pexp && !b.pexp) return 0;
      if (!a.pexp) return 1;
      if (!b.pexp) return -1;
      return String(a.pexp).localeCompare(String(b.pexp));
    });
    if (!l.batch) l.batch = bts[0].batch;
    return '<div class="field field-batch"><label>الباتش</label><select class="input" data-role="batch" data-i="' + i + '">' +
      bts.map(function (b) {
        return '<option value="' + esc(b.batch) + '"' + (l.batch === b.batch ? " selected" : "") + ">" +
          esc(b.batch || "—") + " · متاح " + fmt(b.qty) + (b.pexp ? " · ينتهي " + A.fmtDate(b.pexp) : "") + "</option>";
      }).join("") + "</select></div>";
  }

  function lineWhs() {
    if (draft.type === "sale" && draft.wh === "wprod") return [A.whById("wprod")].filter(Boolean);
    var visible = new Set(A.visibleWarehouses().map(function (w) { return w.id; }));
    return A.editableWarehouses().filter(function (w) { return w.id !== "wprod" && visible.has(w.id); });
  }
  function renderLines() {
    var box = document.getElementById("lines");
    if (!box) return;
    box.innerHTML = linesHTML();
    bindLines();
    var sum = document.getElementById("doc-summary");
    if (sum) sum.innerHTML = summaryHTML();
  }
  function convHTML(it, l) {
    if (!it) return '<span class="small muted">اختار الصنف</span>';
    var u = A.uomOf(it), q = (l && l.qty) || 0;
    if (u.on) {
      var n = q / u.ppu;
      return '<div class="small num" style="font-weight:800">' + esc(fmt(n) + " " + u.label(n)) + "</div>" +
        '<div class="small muted num">' + fmt(q) + " قطعة</div>";
    }
    return A.lineMeta({ it: it, qty: q }) + A.convNote(it);
  }
  function linesHTML() {
    return draft.lines.map(function (l, i) {
      var it = l.item ? A.itemById(l.item) : null;
      /* بند جاي من إذن صرف: ثابت بالاسم، وقدامه خرج / رجع / الباقي وخانة الكمية */
      if (draft.srcDoc) {
        var left = l.srcLeft != null ? l.srcLeft : 0;
        return '<div class="line-edit linked" data-line="' + i + '">' +
          '<div class="lnk-name"><b>' + esc(it ? it.name : "—") + '</b><span class="small muted num">' + esc(it ? (it.code || "") : "") + "</span></div>" +
          '<div class="lnk-cols">' +
            '<div class="lnk-c"><span>خرج في الإذن</span><b class="num">' + fmt(l.srcQty || 0) + "</b></div>" +
            '<div class="lnk-c"><span>رجع قبل كده</span><b class="num">' + fmt(l.srcBack || 0) + "</b></div>" +
            '<div class="lnk-c"><span>الباقي</span><b class="num">' + fmt(left) + "</b></div>" +
            '<div class="lnk-c qty"><label>الكمية المرتجعة</label>' +
              '<input class="input num" type="number" min="0" max="' + left + '" step="1" data-role="qty" data-i="' + i + '" value="' + (l.qty ? l.qty : "") + '" placeholder="0"></div>' +
          "</div></div>";
      }
      var u = it ? A.uomOf(it) : null;
      var qty = l.qty || 0;
      var lwh = l.wh || draft.wh;
      var shown = (u && u.on) ? (qty / u.ppu) : qty;
      return '<div class="line-edit' + (draft.type === "purchase" ? " has-new" : "") + '" data-line="' + i + '">' +
        '<div class="field pick"><label>الصنف بالاسم أو الباركود</label>' +
          '<input class="input" data-role="search" data-i="' + i + '" value="' + esc(l.q || "") + '" placeholder="اكتب الاسم أو امسح الباركود" autocomplete="off">' +
          '<div class="pick-list" data-role="list" data-i="' + i + '"></div></div>' +
        '<div class="field qty-in"><label>' + ((u && u.on) ? "الكمية (" + esc(u.name) + ")" : "الكمية بالقطع") + '</label>' +
          '<input class="input num" type="number" min="0" step="1" data-role="qty" data-i="' + i + '" value="' + (shown || "") + '" placeholder="0"></div>' +
        '<div class="conv" data-role="conv" data-i="' + i + '">' + convHTML(it, l) + "</div>" +
        batchFieldHTML(l, i, it) +
        '<div class="avail" data-role="avail" data-i="' + i + '">' + availHTML(i) + "</div>" +
        (draft.type === "purchase" ? '<button type="button" class="add-mini" data-act="item-quick" data-i="' + i + '">+ صنف جديد</button>' : "") +
        '<button class="del-btn" type="button" data-act="line-del" data-i="' + i + '" title="\u062d\u0630\u0641">' + icon("trash") + "</button>" +
        "</div>";
    }).join("");
  }
  /* same product, several expiry dates: one group */
  function sibKey(it) { return it.code || it.barcode || it.name; }
  function siblings(it, wh) {
    var key = sibKey(it);
    return S.db.items.filter(function (x) { return x.wh === wh && sibKey(x) === key; });
  }
  function fefoOf(it, wh) {
    var list = siblings(it, wh);
    if (list.length < 2) return it;
    var today = A.todayISO();
    var live = list.filter(function (x) { return x.exp && x.exp >= today; });
    var pool = (live.length ? live : list).slice();
    pool.sort(function (a, b) { return String(a.exp || "9999-12-31").localeCompare(String(b.exp || "9999-12-31")); });
    return pool[0] || it;
  }
  function searchLine(i, term) {
    var local = A.findItems(A.whItems(draft.wh), term);
    if (!String(term || "").trim() || local.items.length) return local;
    var allowed = new Set(lineWhs().map(function (w) { return w.id; }));
    var other = A.findItems(S.db.items.filter(function (it) { return it.wh !== draft.wh && allowed.has(it.wh); }), term);
    return { kind: "other", items: other.items };
  }
  function pickList(i, term) {
    var box = document.querySelector('[data-role="list"][data-i="' + i + '"]');
    if (!box) return;
    var out = A.docMeta(draft.type).sign < 0;
    if (!String(term || "").trim()) { box.innerHTML = ""; box.classList.remove("open"); return; }
    var hits = searchLine(i, term).items;
    box.innerHTML = hits.length ? hits.map(function (it) {
      var w = A.whById(it.wh);
      var near = out ? fefoOf(it, it.wh) : it;
      var many = siblings(it, it.wh).length > 1;
      var local = it.wh === draft.wh;
      return (local ? '<button type="button" class="pick-row" data-act="line-pick" data-i="' + i + '" data-id="' + esc(it.id) + '">' : '<div class="pick-row" aria-disabled="true">') +
        '<span class="pick-name">' + esc(it.name) +
          (it.exp ? ' <span class="pick-exp num">' + A.fmtDate(it.exp) + "</span>" : "") +
          (many && near.id === it.id ? ' <span class="pick-near">الأقرب</span>' : "") +
        '<br><span class="small muted">' + (local ? "" : "موجود في " ) + esc(w ? w.name : "") + " · متاح " + fmt(A.stockOf(it.id, it.wh)) + " قطعة</span>" +
        '</span><span class="pick-code num">' + esc(it.barcode || it.code || "") + "</span>" + (local ? "</button>" : "</div>");
    }).join("") : '<div class="pick-empty">مفيش نتائج</div>';
    box.classList.add("open");
  }
  function pickItem(i, id) {
    var it = A.itemById(id);
    if (!it) return;
    var lwh = it.wh;
    var out = A.docMeta(draft.type).sign < 0;
    if (lwh !== draft.wh || !A.canEditWh(lwh)) return;
    draft.lines[i].item = it.id;
    draft.lines[i].q = it.name;
    draft.lines[i].wh = lwh;
    draft.lines[i].fromExp = "";
    var bts0 = A.batchInfo(it.id, lwh).filter(function (b) { return b.qty > 0; });
    draft.lines[i].batch = (out && bts0.length === 1) ? bts0[0].batch : "";
    renderLines();
    var qEl = document.querySelector('[data-role="qty"][data-i="' + i + '"]');
    if (qEl) qEl.focus();
  }
  function bindLines() {
    document.querySelectorAll('[data-role="search"]').forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      el.addEventListener("focus", function () { if (!draft.lines[i].item) pickList(i, el.value); });
      el.addEventListener("input", function () {
        var l = draft.lines[i], value = el.value;
        l.q = value;
        if (l.item) {
          l.item = ""; l.qty = 0; l.batch = ""; l.fromExp = ""; l.wh = draft.wh;
          var start = el.selectionStart, end = el.selectionEnd;
          renderLines();
          var fresh = document.querySelector('[data-role="search"][data-i="' + i + '"]');
          if (fresh) { fresh.focus(); fresh.setSelectionRange(start, end); }
        }
        var result = searchLine(i, value);
        if (result.kind === "barcode" && result.items.length === 1 && result.items[0].wh === draft.wh) { pickItem(i, result.items[0].id); return; }
        pickList(i, value);
      });
      el.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown" && !e.isComposing) {
          var openList = el.closest(".pick").querySelector(".pick-list");
          if (!openList || !openList.classList.contains("open")) {
            e.preventDefault();
            var searches = [].slice.call(document.querySelectorAll('[data-role="search"]'));
            var k2 = searches.indexOf(el);
            if (searches[k2 + 1]) { searches[k2 + 1].focus(); searches[k2 + 1].select(); }
            return;
          }
        }
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        if (draft.lines[i].item) return;
        var result = searchLine(i, el.value);
        if (result.kind === "barcode" && result.exact.length === 1) pickItem(i, result.exact[0].id);
        else if (result.kind === "name-exact" && result.items.length === 1) pickItem(i, result.items[0].id);
        else pickList(i, el.value);
      });
      var pick = el.closest(".pick"), list = pick.querySelector(".pick-list");
      pick.addEventListener("focusout", function () {
        setTimeout(function () {
          if (!pick.contains(document.activeElement)) { list.innerHTML = ""; list.classList.remove("open"); }
        }, 200);
      });
    });
    document.querySelectorAll('[data-role="batch"]').forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      el.addEventListener("change", function () {
        var l = draft.lines[i]; if (!l) return;
        var prev = l.batch || "", next = el.value;
        var it0 = l.item ? A.itemById(l.item) : null;
        if (!it0 || next === prev) { l.batch = next; return; }
        window.__confirmFefo({ it: it0, wh: l.wh || draft.wh, batch: next,
          onYes: function () { l.batch = next; },
          onNo: function () { el.value = prev; } });
      });
    });
    document.querySelectorAll('[data-role="qty"]').forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      /* Enter أو السهم ↓ ينقل المؤشر للخانة اللي تحت، و↑ للخانة اللي فوق */
      el.addEventListener("keydown", function (e) {
        var down = e.key === "Enter" || e.key === "ArrowDown";
        var up = e.key === "ArrowUp";
        if (!down && !up) return;
        e.preventDefault();
        var inputs = [].slice.call(document.querySelectorAll('[data-role="qty"]'));
        var k = inputs.indexOf(el);
        var nxt = down ? inputs[k + 1] : inputs[k - 1];
        if (nxt) { nxt.focus(); nxt.select(); }
      });
      el.addEventListener("input", function () {
        var l = draft.lines[i];
        var it = l.item ? A.itemById(l.item) : null;
        var u = it ? A.uomOf(it) : null;
        var v = Math.max(0, parseInt(el.value, 10) || 0);
        if (l.srcLeft != null && v > l.srcLeft) { v = l.srcLeft; el.value = String(v); }
        l.qty = (l.srcLeft != null) ? v : ((u && u.on) ? v * u.ppu : v);
        refreshLine(i);
      });
    });
  }

  /* ---------- quick add a brand-new item without leaving the invoice ---------- */
  function nextItemCode() {
    var max = 0;
    S.db.items.forEach(function (x) { var n = parseInt(x.code, 10); if (n > max) max = n; });
    return String(max + 1);
  }
  var quickCtx = null;
  function itemQuickModal(i) {
    quickCtx = { wh: draft.lines[i].wh || draft.wh, onSaved: function (id) { pickItem(i, id); } };
    openItemQuick();
  }
  window.__itemQuick = function (wh, cb) {
    quickCtx = { wh: wh, onSaved: cb };
    openItemQuick();
  };
  function openItemQuick() {
    var code = "";
    var cats = S.db.categories || [];
    var catOpts = cats.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("");
    A.openModal({
      title: "\u0635\u0646\u0641 \u062c\u062f\u064a\u062f \u00b7 " + esc(A.whById(quickCtx.wh).name),
      body: '<form id="item-quick-form">' +
        '<div class="field"><label>\u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641</label><input class="input" name="name" dir="auto" required autofocus></div>' +
        '<div class="two-fields" style="margin-top:12px">' +
          '<div class="field"><label>\u0627\u0644\u0641\u0626\u0629</label><select class="input" name="cat">' + catOpts + "</select></div>" +
          '<div class="field"><label>\u0627\u0644\u0646\u0648\u0639</label><select class="input" name="kind"><option value="final">\u0645\u0646\u062a\u062c \u0646\u0647\u0627\u0626\u064a</option><option value="raw">\u0645\u0648\u0627\u062f \u062e\u0627\u0645</option></select></div>' +
        "</div>" +
        '<div class="two-fields" style="margin-top:12px">' +
          '<div class="field"><label>\u0643\u0648\u062f \u0627\u0644\u0635\u0646\u0641</label><input class="input num" name="code" value="" placeholder="\u064a\u062a\u062d\u062f\u062f \u0645\u0646 \u0627\u0644\u0633\u064a\u0631\u0641\u0631" readonly></div>' +
          '<div class="field"><label>\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f</label><input class="input num" name="barcode" value="" inputmode="numeric" autocomplete="off" placeholder="\u0627\u0645\u0633\u062d \u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f"></div>' +
        "</div>" +
        '<div class="two-fields" style="margin-top:12px">' +
          '<div class="field"><label>\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0625\u0646\u062a\u0627\u062c</label>' + A.dateField('name="prod"', A.todayISO()) + '</div>' +
          '<div class="field"><label>\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621</label>' + A.dateField('name="exp"', "") + '</div>' +
        "</div>" +
        '<div class="two-fields" style="margin-top:12px">' +
          '<div class="field"><label>\u0627\u0644\u0643\u0631\u062a\u0648\u0646\u0629 \u0641\u064a\u0647\u0627 \u0643\u0627\u0645 \u0639\u0644\u0628\u0629</label><input class="input num" type="number" min="0" name="ppb" value="12"></div>' +
          '<div class="field"><label>\u0627\u0644\u0639\u0644\u0628\u0629 \u0641\u064a\u0647\u0627 \u0643\u0627\u0645 \u0642\u0637\u0639\u0629</label><input class="input num" type="number" min="0" name="bpc" value="12"></div>' +
        "</div>" +
        '<div class="field" style="margin-top:12px"><label>\u0623\u0642\u0644 \u062d\u062f</label><input class="input num" type="number" min="0" name="min" value="0"></div>' +
        "</form>",
      footer: '<button class="btn primary" data-act="save-item-quick" data-i="0">\u062d\u0641\u0638 \u0648\u0627\u062e\u062a\u064a\u0627\u0631</button>' +
        '<button class="btn ghost" data-act="modal-close">\u0625\u0644\u063a\u0627\u0621</button>',
      after: function () { var x = document.querySelector("#item-quick-form input"); if (x) x.focus(); }
    });
  }
  ACT["item-quick"] = function (el) { itemQuickModal(parseInt(el.getAttribute("data-i"), 10)); };
  ACT["save-item-quick"] = async function (el) {
    var i = parseInt(el.getAttribute("data-i"), 10);
    var f = document.getElementById("item-quick-form");
    if (!f) return;
    var name = f.name.value.trim();
    if (!name) { A.toast("\u0627\u0643\u062a\u0628 \u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641", "err"); return; }
    var code = f.code.value.trim() || await askCode();
    f.code.value = code;
    if (codeTaken(code, null, quickCtx.wh)) { A.toast("\u0627\u0644\u0643\u0648\u062f " + code + " \u0645\u0633\u062a\u062e\u062f\u0645 \u0641\u064a \u0627\u0644\u0645\u062e\u0632\u0646 \u062f\u0647", "err"); return; }
    var bc = f.barcode.value.trim();
    if (barcodeTaken(bc, null, quickCtx.wh)) { A.toast("\u0627\u0644\u0628\u0627\u0631\u0643\u0648\u062f \u0645\u0633\u062a\u062e\u062f\u0645 \u0641\u064a \u0627\u0644\u0645\u062e\u0632\u0646 \u062f\u0647", "err"); return; }
    var id = A.uid("it");
    var it = {
      id: id, code: code, barcode: bc, name: name,
      cat: f.cat.value, wh: quickCtx.wh, ppb: parseInt(f.ppb.value, 10) || 0, bpc: parseInt(f.bpc.value, 10) || 0,
      prod: f.prod.value || A.todayISO(), exp: f.exp.value || "", min: parseInt(f.min.value, 10) || 0,
      kind: f.kind.value
    };
    S.db.items.push(it);
    A.save();
    if (A.invalidate) A.invalidate();
    A.closeModal();
    var cb = quickCtx && quickCtx.onSaved;
    quickCtx = null;
    if (cb) cb(id);
    A.toast("\u0627\u062a\u0636\u0627\u0641 \u0627\u0644\u0635\u0646\u0641 \u0648\u0627\u062a\u062e\u062a\u0627\u0631", "ok");
  };

  ACT["line-pick"] = function (el) {
    pickItem(parseInt(el.getAttribute("data-i"), 10), el.getAttribute("data-id"));
  };

  function summaryHTML() {
    var total = 0, count = 0;
    draft.lines.forEach(function (l) {
      var it = l.item ? A.itemById(l.item) : null;
      if (!it) return;
      total += l.qty || 0;
      count++;
    });
    return '<span class="pill-stat"><span class="dot" style="background:var(--brand)"></span><b class="num">' + count + "</b> صنف</span>" +
      '<span class="pill-stat">إجمالي <b class="num">' + fmt(total) + "</b> قطعة</span>" +
      (draft.type === "damage" ? '<span class="pill-stat" style="color:var(--red)">خصم من المخزن</span>' : "");
  }
  function refreshLine(i) {
    var l = draft.lines[i];
    var it = l.item ? A.itemById(l.item) : null;
    var conv = document.querySelector('[data-role="conv"][data-i="' + i + '"]');
    if (conv) conv.innerHTML = convHTML(it, l);
    refreshAvail();
    var sum = document.getElementById("doc-summary");
    if (sum) sum.innerHTML = summaryHTML();
  }
  ACT["line-add"] = function () {
    var last = draft.lines[draft.lines.length - 1] || {};
    draft.lines.push({ item: "", qty: 0, q: "", wh: last.wh || draft.wh });
    document.getElementById("lines").innerHTML = linesHTML();
    bindLines();
  };
  ACT["line-del"] = function (el) {
    if (draft.lines.length === 1) { draft.lines[0] = { item: "", qty: 0, q: "" }; }
    else draft.lines.splice(parseInt(el.getAttribute("data-i"), 10), 1);
    document.getElementById("lines").innerHTML = linesHTML();
    bindLines();
    var sum = document.getElementById("doc-summary");
    if (sum) sum.innerHTML = summaryHTML();
  };

  function bindParty() {
    var ps = document.querySelector('[data-role="party-search"]');
    if (!ps) return;
    ps.addEventListener("focus", function () { partyPickList(ps.value); });
    ps.addEventListener("input", function () { draft.party = ""; draft.partyQuery = ps.value; partyPickList(ps.value); });
    ps.addEventListener("blur", function () {
      setTimeout(function () {
        var box = document.querySelector('[data-role="party-list"]');
        if (box) { box.innerHTML = ""; box.classList.remove("open"); }

      }, 180);
    });
  }

  /* ---------- شاشة الصادر: كل الأصناف تحت بعض وكل واحد قدامه خانة كمية ---------- */
  var saleF = { q: "", cat: "", stock: "all", exp: "all" };
  function saleLineOf(id) {
    for (var i = 0; i < draft.lines.length; i++) if (draft.lines[i].item === id) return draft.lines[i];
    return null;
  }
  /* الأقرب انتهاءً هو الافتراضي عند الصرف */
  function fefoBatch(bts) {
    var x = (bts || []).slice().sort(function (a, b) {
      if (!a.pexp && !b.pexp) return 0;
      if (!a.pexp) return 1;
      if (!b.pexp) return -1;
      return String(a.pexp).localeCompare(String(b.pexp));
    });
    return x[0] || null;
  }
  /* لو اختار تاريخ مش الأقرب انتهاءً: رسالة تأكيد أه / لا */
  var fefoPending = null;
  window.__confirmFefo = function (o) {
    var it = o.it, wh = o.wh, chosen = o.batch;
    var bts = (A.batchInfo(it.id, wh) || []).filter(function (b) { return b.qty > 0; });
    var near = fefoBatch(bts);
    if (!near || !chosen || chosen === near.batch) { if (o.onYes) o.onYes(); return true; }
    var pick = bts.filter(function (b) { return b.batch === chosen; })[0] || null;
    var d = function (b) { return b && b.pexp ? A.fmtDate(b.pexp) : (b && b.batch ? b.batch : "—"); };
    fefoPending = o;
    A.openModal({
      title: "متأكد؟",
      body: "<div style='line-height:2'>الصنف: <b>" + A.esc(it.name) + "</b></div>" +
        "<div style='line-height:2'>انت اختارت تاريخ <b>" + A.esc(d(pick || { batch: chosen })) + "</b>" +
        (pick ? " · متاح " + fmt(pick.qty) + " قطعة" : "") + "</div>" +
        "<div style='line-height:2'>الأقرب انتهاءً: <b>" + A.esc(d(near)) + "</b> · متاح " + fmt(near.qty) + " قطعة</div>" +
        "<div class='small muted' style='margin-top:10px'>تكمّل بالتاريخ اللي انت اخترته؟</div>",
      footer: '<button class="btn primary" data-act="fefo-yes">أه</button>' +
        '<button class="btn ghost" data-act="fefo-no">لا / إلغاء</button>'
    });
    return false;
  };
  A.ACTIONS["fefo-yes"] = function () { var o = fefoPending; fefoPending = null; A.closeModal(); if (o && o.onYes) o.onYes(); };
  A.ACTIONS["fefo-no"] = function () { var o = fefoPending; fefoPending = null; A.closeModal(); if (o && o.onNo) o.onNo(); };
  function saleSetQty(id, qty) {
    var it = A.itemById(id); if (!it) return;
    var l = saleLineOf(id);
    var q = Math.max(0, parseInt(qty, 10) || 0);
    if (q <= 0) {
      if (l) draft.lines = draft.lines.filter(function (x) { return x.item !== id; });
    } else if (l) { l.qty = q; }
    else {
      var bts = A.batchInfo(id, draft.wh).filter(function (b) { return b.qty > 0; });
      var fb = fefoBatch(bts);
      draft.lines.push({ item: id, qty: q, q: it.name, wh: draft.wh, batch: fb ? fb.batch : "" });
    }
    var box = document.getElementById("doc-summary");
    if (box) box.innerHTML = summaryHTML();
    var cnt = document.getElementById("sale-count");
    if (cnt) cnt.textContent = fmt(draft.lines.filter(function (x) { return x.item && x.qty > 0; }).length);
  }
  function saleRowHTML(it) {
    var avail = A.stockOf(it.id, draft.wh);
    var l = saleLineOf(it.id);
    var q = l ? (l.qty || 0) : 0;
    var u = A.uomOf(it);
    var bts = A.batchInfo(it.id, draft.wh).filter(function (b) { return b.qty > 0; });
    /* القايمة بتبدأ بالأقرب انتهاءً، ولو مفيش باتش مختار بنختار الأقرب */
    bts.sort(function (a, b) {
      if (!a.pexp && !b.pexp) return 0;
      if (!a.pexp) return 1;
      if (!b.pexp) return -1;
      return String(a.pexp).localeCompare(String(b.pexp));
    });
    var selB = l && l.batch ? bts.filter(function (b) { return b.batch === l.batch; })[0] : (bts[0] || null);
    var bc = it.barcode || (String(it.name || "").match(/(\d{3,})\s*$/) || [])[1] || "";
    var exp = (selB && selB.pexp) || it.exp || "";
    var leftQty = Math.max(0, avail - q);
    var over = q > avail;
    /* ترتيب الأعمدة زي ما اتطلب بالظبط:
       الباركود · اسم الصنف · الكمية · الرصيد الحالي · التفصيلي · التاريخ · التنبيه */
    return '<tr class="sale-row' + (q > 0 ? " on" : "") + '" data-id="' + esc(it.id) + '">' +
      '<td class="num st-bc"><span class="bc">' + esc(bc || "—") + "</span></td>" +
      '<td class="st-nm">' + esc(it.name) +
        (bts.length > 1 ? '<select class="input sr-batch" data-role="sale-batch" data-id="' + esc(it.id) + '">' +
          bts.map(function (b) { return '<option value="' + esc(b.batch) + '"' + ((l && l.batch ? l.batch === b.batch : b === bts[0]) ? " selected" : "") + ">" + esc(b.batch) + (b.pexp ? " · " + A.fmtDate(b.pexp) : "") + "</option>"; }).join("") + "</select>" : "") +
      "</td>" +
      '<td class="st-q"><div class="q-wrap"><input class="input num sr-qty' + (over ? " over" : "") + '" type="number" min="0" step="1" inputmode="numeric" data-role="sale-qty" data-id="' + esc(it.id) + '" value="' + (q || "") + '" placeholder="0"><span class="sr-unit">' + esc(u.on ? u.name : "قطعة") + "</span></div></td>" +
      '<td class="num st-pcs' + (leftQty <= 0 ? " zero" : (over ? " over" : "")) + '"><span class="pcs-box">' + fmt(leftQty) + "</span></td>" +
      '<td class="st-br"><div class="qty-units">' + A.qtyChips(it, leftQty) + "</div></td>" +
      '<td class="num st-exp">' + esc(exp ? A.fmtDate(exp) : "—") + "</td>" +
      /* التنبيه: نفس كلام لوحة التحكم بالظبط (باقي كام يوم / منتهي) وبنفس اللون */
      '<td class="num st-min">' + (function () {
        /* صف رصيده صفر: «بدون رصيد» بدل تنبيه انتهاء، عشان الشاشة واللوحة يقولوا نفس المعنى */
        if (!(avail > 0)) return '<span class="chip line exp-chip no-stock">بدون رصيد</span>';
        if (!exp) return '<span class="min-badge none">—</span>';
        var ex1 = A.expState({ exp: exp });
        return '<span class="chip ' + ex1.cls + ' exp-chip">' + esc(ex1.label) + "</span>";
      })() + "</td>" +
      "</tr>";
  }
  function saleListHTML() {
    var t = (saleF.q || "").trim().toLowerCase();
    var items = A.whItems(draft.wh).filter(function (it) {
      var st = A.stockOf(it.id, draft.wh);
      if (saleF.stock === "has" && !(st > 0)) return false;
      if (saleF.stock === "none" && st > 0) return false;
      if (saleF.cat && !A.catPass(it, saleF.cat)) return false;
      /* فلتر التواريخ: منتهي / خلال 30-120 يوم / بدون تاريخ */
      if (saleF.exp && saleF.exp !== "all") {
        if (saleF.exp === "none") { if (it.exp) return false; }
        else if (!it.exp) return false;
        else {
          var dd = A.daysLeft(it.exp);
          if (saleF.exp === "dead") { if (dd >= 0) return false; }
          else if (!(dd >= 0 && dd <= Number(saleF.exp))) return false;
        }
      }
      if (t && (String(it.name) + " " + String(it.code || "") + " " + String(it.barcode || "")).toLowerCase().indexOf(t) < 0) return false;
      return true;
    });
    if (!items.length) return '<div class="empty">مفيش أصناف مطابقة للفلتر ده</div>';
    /* فئة فئة: كل فئة مع بعضها بترتيب الفئات، والأصناف جواها بالاسم */
    var order = (S.db.categories || []).map(function (c) { return A.catName(c); });
    var map = {}, groups = [];
    items.forEach(function (it) {
      var nm = it.cat || "بدون تصنيف";
      var g = map[nm];
      if (!g) { g = { name: nm, items: [] }; map[nm] = g; groups.push(g); }
      g.items.push(it);
    });
    groups.sort(function (a, b) {
      var ia = order.indexOf(a.name), ib = order.indexOf(b.name);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || String(a.name).localeCompare(String(b.name), "ar");
    });
    groups.forEach(function (g) { g.items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); }); });
    var bandStyle = "background:#EEF2F8;font-weight:800;text-align:right;padding:6px 10px;color:#334155";
    var body = groups.map(function (g) {
      return '<tr><td colspan="7" style="' + bandStyle + '">' + A.esc(g.name) + " · " + fmt(g.items.length) + " صنف</td></tr>" +
        g.items.map(saleRowHTML).join("");
    }).join("");
    /* نفس شكل الفاتورة المطبوعة: عمود لكل حاجة، وسطر لكل صنف */
    return '<div class="sale-table-wrap"><table class="sale-table"><thead><tr>' +
      '<th class="st-bc">الباركود</th><th class="st-nm">اسم الصنف</th><th class="st-q">الكمية</th>' +
      '<th class="st-pcs">الرصيد الحالي</th><th class="st-br">تفصيلي</th><th class="st-exp">التاريخ</th>' +
      '<th class="st-min">التنبيه</th></tr></thead><tbody>' +
      body + "</tbody></table></div>";
  }
  function bindSale() {
    var box = document.getElementById("sale-list");
    if (!box) return;
    /* ارتفاع البلوك المثبت فوق: عناوين الأعمدة بتثبت تحته بالظبط */
    var sticky0 = document.querySelector(".sale-sticky");
    var tb0 = document.querySelector(".topbar");
    var topOff = 64;
    if (tb0) {
      var cs0 = window.getComputedStyle(tb0);
      if (cs0.position === "fixed" || cs0.position === "sticky") topOff = Math.round(tb0.getBoundingClientRect().height);
    }
    document.documentElement.style.setProperty("--sale-top", topOff + "px");
    if (sticky0) document.documentElement.style.setProperty("--sale-stick-h", sticky0.offsetHeight + "px");
    /* إنتر في خانة الكمية ينزّل على خانة الصنف اللي بعده، والقيمة تفضل زي ما هي */
    box.addEventListener("keydown", function (e) {
      var el = e.target;
      if (el.getAttribute("data-role") !== "sale-qty") return;
      var down = e.key === "Enter" || e.key === "ArrowDown";
      var up = e.key === "ArrowUp";
      if (!down && !up) return;
      e.preventDefault();
      var all = [].slice.call(box.querySelectorAll('[data-role="sale-qty"]'));
      var i = all.indexOf(el);
      var nxt = down ? all[i + 1] : all[i - 1];
      if (nxt) { nxt.focus(); nxt.select(); }
    });
    box.addEventListener("input", function (e) {
      var el = e.target;
      if (el.getAttribute("data-role") !== "sale-qty") return;
      saleSetQty(el.getAttribute("data-id"), el.value);
      var row = el.closest(".sale-row");
      if (row) row.classList.toggle("on", (parseInt(el.value, 10) || 0) > 0);
      /* تحذير فوري: الكمية أكتر من الرصيد أو الصنف رصيده صفر */
      var avNow = A.stockOf(el.getAttribute("data-id"), draft.wh);
      var qNow = Math.max(0, parseInt(el.value, 10) || 0);
      var overNow = qNow > avNow;
      el.classList.toggle("over", overNow);
      var pcsCell = row && row.querySelector(".st-pcs");
      if (pcsCell) {
        /* الرصيد الحالي بينقص مع كل كمية بيكتبها، وأحمر أول ما يوصل صفر */
        var remNow = Math.max(0, avNow - qNow);
        pcsCell.classList.toggle("zero", remNow <= 0);
        pcsCell.classList.toggle("over", avNow > 0 && overNow);
        var pcsBox = pcsCell.querySelector(".pcs-box");
        if (pcsBox) pcsBox.textContent = fmt(remNow);
      }
      /* المتبقي بيتحدّث مع كل رقم بيكتبه */
      var it0 = A.itemById(el.getAttribute("data-id"));
      var leftCell = row && row.querySelector(".st-br");
      if (it0 && leftCell) {
        var q0 = Math.max(0, parseInt(el.value, 10) || 0);
        var left0 = Math.max(0, A.stockOf(it0.id, draft.wh) - q0);
        leftCell.innerHTML = '<div class="qty-units">' + A.qtyChips(it0, left0) + "</div>";
      }
    });
    box.addEventListener("change", function (e) {
      var el = e.target;
      if (el.getAttribute("data-role") !== "sale-batch") return;
      var l = saleLineOf(el.getAttribute("data-id"));
      if (!l) return;
      var prev = l.batch || "", next = el.value;
      var it0 = l.item ? A.itemById(l.item) : null;
      if (!it0 || next === prev) { l.batch = next; return; }
      window.__confirmFefo({ it: it0, wh: draft.wh, batch: next,
        onYes: function () { l.batch = next; box.innerHTML = saleListHTML(); },
        onNo: function () { el.value = prev; } });
    });
    var q = document.querySelector("[data-role=sale-q]");
    if (q) q.addEventListener("input", function () { saleF.q = q.value; box.innerHTML = saleListHTML(); });
    var c = document.querySelector("[data-role=sale-cat]");
    if (c) c.addEventListener("change", function () { saleF.cat = c.value; box.innerHTML = saleListHTML(); });
    var st = document.querySelector("[data-role=sale-stock]");
    if (st) st.addEventListener("change", function () { saleF.stock = st.value; box.innerHTML = saleListHTML(); });
    var ex = document.querySelector("[data-role=sale-exp]");
    if (ex) ex.addEventListener("change", function () { saleF.exp = ex.value; box.innerHTML = saleListHTML(); });
  }

  function docAfter() {
    var f = document.querySelector('form[data-form="doc-save"]');
    if (!f) return;
    bindParty();
    var dsel = f.querySelector("[data-role='dest']");
    if (dsel) dsel.addEventListener("change", function () { draft.party = dsel.value; });
    if (draft.dateText != null) f.querySelector(".dtf-txt").value = draft.dateText;
    f.querySelector(".dtf-txt").addEventListener("input", function (e) { draft.dateText = e.target.value; });
    if (f.note) f.note.addEventListener("input", function () { draft.note = f.note.value; });
    f.date.addEventListener("change", function () { draft.date = f.date.value; if (f.date.value) draft.dateText = null; });
    if (draft.type === "sale") bindSale(); else bindLines();
  }
  function readDocForm(f) {
    if (!f || !draft || draft.owner !== draftOwner()) return false;
    draft.date = f.date.value; draft.note = f.note ? f.note.value : "";
    return draftAllowed(draft);
  }
  ACT["doc-hold"] = function (el) {
    if (finalizing || !readDocForm(el.closest("form")) || draft.wh === "wprod") return;
    var owner = draftOwner(), local = getDraftStore(owner);
    var id = draft.id || A.uid("draft"), prev = local[id];
    if (draft.id && (!prev || prev.revision !== draft.revision)) { A.toast("المسودة اتغيّرت. افتحها تاني من المعلّق", "err"); return; }
    var payload = { type: draft.type, wh: draft.wh, date: draft.date, dateText: draft.dateText, party: draft.party, partyQuery: draft.partyQuery, note: draft.note, lines: draft.lines, srcDoc: draft.srcDoc || null, srcNo: draft.srcNo || "", srcParty: draft.srcParty || "" };
    var row = { id: id, revision: revisionId(), prior: prev ? (prev.prior || null) : null, updated_at: new Date().toISOString(), payload: JSON.parse(JSON.stringify(payload)), pending: true };
    try { storeDrafts(owner, Object.assign({}, local, { [id]: row })); }
    catch (err) { A.toast("الحفظ المحلي فشل؛ المسودة لسه مفتوحة", "err"); return; }
    draft = null;
    A.toast("اتحفظ في المعلّق من غير تسجيل حركة", "ok");
    A.go("#/drafts");
    syncDrafts(owner).then(showDraftList);
  };
  ACT["doc-final"] = async function (el) {
    var f = el.closest("form");
    if (finalizing || !readDocForm(f)) return;
    var doPrint = el.hasAttribute("data-print");
    finalizing = true;
    try { await finalizeDoc(f, doPrint); }
    catch (err) { A.toast("تعذر حفظ الحركة. راجع الحركات قبل إعادة المحاولة", "err"); }
    finally { finalizing = false; }
  };
  async function finalizeDoc(f, doPrint) {
    draft.date = f.date.value;
    draft.note = f.note ? f.note.value.trim() : "";

    if (!draft.date) { A.toast("اكتب تاريخ صحيح", "err"); return; }
    var lines = draft.lines.filter(function (l) {
      var it = l.item ? A.itemById(l.item) : null;
      return it && (l.qty || 0) > 0;
    }).map(function (l) {
      var row = { item: l.item, qty: l.qty || 0, wh: l.wh || draft.wh };
      if (l.batch) row.batch = l.batch;
      var lIt = A.itemById(l.item);
      var lU = lIt ? A.uomOf(lIt) : null;
      if (lU && lU.on) { row.uq = Math.round((l.qty || 0) / lU.ppu); row.unit = lU.name; }
      /* كل سطر بيحفظ تاريخه هو: الإنتاج والانتهاء — الطباعة بتقرا من السطر مش من كارت الصنف */
      var lB = (l.batch && lIt) ? (A.batchInfo(l.item, row.wh).filter(function (b) { return b.batch === l.batch; })[0] || null) : null;
      var lp = l.pdate || l.pprod || (lB && lB.pdate) || (lIt && lIt.prod) || "";
      var le = l.pexp || (lB && lB.pexp) || (lIt && lIt.exp) || "";
      if (lp) row.pdate = lp;
      if (le) row.pexp = le;
      /* الوارد: كل تاريخ (دفعة) بيتخزن لوحده بكميته — الباتش بيبقى تاريخ الانتهاء */
      var mSign = A.docMeta(draft.type).sign;
      var dir = (draft.type === "adjust" && l.dir) ? l.dir : mSign;
      if (!row.batch && dir > 0 && le) row.batch = le;
      return row;
    });
    if (!lines.length) { A.toast("ضيف صنف وكمية", "err"); return; }
    if (draft.srcDoc) {
      var overRet = draft.lines.filter(function (l) { return l.item && l.srcLeft != null && (l.qty || 0) > l.srcLeft; })[0];
      if (overRet) { A.toast("الكمية المرتجعة أكبر من الباقي في " + (A.itemById(overRet.item) || {}).name, "err"); return; }
    }
    if (lines.some(function (l) { return l.wh !== draft.wh || !A.canEditWh(l.wh) || A.itemById(l.item).wh !== l.wh; })) {
      A.toast("راجع المخزن الخاص بكل صنف", "err"); return;
    }
    if (draft.type !== "damage" && !draft.party) { A.toast("اختار الطرف", "err"); return; }

    if (A.docMeta(draft.type).sign < 0) {
      var needBatch = draft.lines.filter(function (l) {
        if (!l.item || !(l.qty > 0)) return false;
        var bb = A.batchInfo(l.item, l.wh || draft.wh).filter(function (b) { return b.qty > 0; });
        return bb.length > 1 && !l.batch;
      })[0];
      if (needBatch) { A.toast("اختار الباتش اللي هتخرج منه " + (A.itemById(needBatch.item) || {}).name, "err"); return; }
      var overBatch = draft.lines.filter(function (l) {
        if (!l.item || !(l.qty > 0) || !l.batch) return false;
        return (l.qty || 0) > A.batchQty(l.item, l.wh || draft.wh, l.batch);
      })[0];
      if (overBatch) {
        A.toast("الكمية في الباتش " + overBatch.batch + " هي " + fmt(A.batchQty(overBatch.item, draft.wh, overBatch.batch)) + " قطعة", "err");
        return;
      }
      var need = {};
      lines.forEach(function (l) { var k = l.item + "|" + (l.wh || draft.wh); need[k] = (need[k] || 0) + l.qty; });
      var promised = {};
      (A.transfers() || []).forEach(function (t) { if (t.status !== "pending") return; (t.lines || []).forEach(function (l) { promised[l.item] = (promised[l.item] || 0) + l.qty; }); });
      var bad = Object.keys(need).filter(function (k) { var pp = k.split("|"); return need[k] > (A.stockOf(pp[0], pp[1]) - (promised[pp[0]] || 0)); })[0];
      if (bad) {
        var pp = bad.split("|");
        var it = A.itemById(pp[0]);
        var wnm = (A.whById(pp[1]) || {}).name || "";
        A.toast("الكمية المتاحة من " + it.name + " في " + wnm + " هي " + fmt(A.stockOf(pp[0], pp[1])) + " قطعة", "err");
        return;
      }
    }
    var snapshot = draft;
    var owner = draftOwner();
    if (snapshot.id) {
      var committed;
      var cached = getDraftStore(owner)[snapshot.id];
      if (cached && cached.pending) {
        if (!await syncDrafts(owner) || owner !== draftOwner() || draft !== snapshot) {
          A.toast("وصّل النت عشان تزامن المسودة قبل تسجيل الحركة", "err"); return;
        }
        cached = getDraftStore(owner)[snapshot.id];
        if (!cached || cached.revision !== snapshot.revision) {
          A.toast("المسودة اتغيّرت. راجع قائمة المعلّق قبل الحفظ", "err"); return;
        }
      }
      var commitWh = snapshot.wh;
      try {
        committed = await CloudSync.finishDocDraft(snapshot.id, snapshot.revision, {
          type: snapshot.type, wh: commitWh, party: snapshot.party, date: snapshot.date, note: snapshot.note, by: S.user.name, lines: lines
        });
      } catch (err) {
        A.toast("ما اتأكدش حفظ الحركة؛ جرّب تاني من نفس الشاشة، أو راجع المعلّق بعد المزامنة", "err");
        return;
      }
      if (owner !== draftOwner()) return;
      try { var next = Object.assign({}, getDraftStore(owner)); delete next[snapshot.id]; storeDrafts(owner, next); } catch (err) {}
      if (draft === snapshot) {
        draft = null;
        A.toast("تم تسجيل الحركة · " + A.docNo(committed), "ok");
        A.go(doPrint ? "#/print/doc/" + committed.id : "#/doc/" + committed.id);
      }
      return;
    }
    if (draft.type === "sale" && draft.wh === "wprod") {
      var destW = A.whById(draft.party);
      if (!destW) { A.toast("اختار المخزن المستلم", "err"); return; }
      var tl = A.transfers();
      var tno = 0;
      tl.forEach(function (t) { if ((t.no || 0) > tno) tno = t.no; });
      var snap = function (id) { var it = A.itemById(id) || {}; return { code: it.code || "", name: it.name || "", bc: it.barcode || "", cat: it.cat || "", kind: it.kind || "final", ppb: it.ppb || 1, bpc: it.bpc || 1, prod: it.prod || "", exp: it.exp || "", min: it.min || 0 }; };
      var tr = { id: A.uid("t"), at: A.nowStamp(), no: tno + 1, from: "wprod", to: draft.party, date: draft.date, by: S.user.name, status: "pending", note: draft.note || "", lines: lines.map(function (l) { var row = { item: l.item, qty: l.qty, batch: l.batch || "" }, sn = snap(l.item); for (var k in sn) row[k] = sn[k]; return row; }) };
      tl.push(tr);
      var outNo = await A.assignNo("transfer", "wprod");
      if (owner !== draftOwner() || draft !== snapshot) { var ix = tl.indexOf(tr); if (ix >= 0) tl.splice(ix, 1); return; }
      var outDoc = { id: A.uid("dT"), at: A.nowStamp(), no: outNo || null, type: "transfer", wh: "wprod", party: draft.party, date: draft.date, note: "تحويل إلى " + destW.name, by: S.user.name, trStatus: "pending", transferId: tr.id, lines: lines.map(function (l) { return { item: l.item, qty: l.qty, batch: l.batch || "" }; }) };
      tr.docId = outDoc.id;
      S.db.docs.push(outDoc);
      A.save(); A.invalidate();
      A.toast("اتسجل التحويل · منتظر استلام " + destW.name, "ok");
      if (doPrint) { location.replace("#/print/doc/" + outDoc.id); return; }
      A.go("#/transfers");
      return;
    }
    var docWh = draft.wh;
    var gotNo = await A.assignNo(draft.type, docWh);
    if (owner !== draftOwner() || draft !== snapshot) return;
    var doc = {
      id: A.uid("d"), at: A.nowStamp(), no: gotNo || null, type: draft.type, wh: docWh,
      party: draft.type === "damage" ? null : draft.party, date: draft.date, note: draft.note,
      by: S.user.name, lines: lines
    };
    if (draft.srcDoc) { doc.srcDoc = draft.srcDoc; doc.srcNo = draft.srcNo || ""; }
    /* تعديل: بنحدّث نفس المستند (نفس الرقم ونفس التاريخ الأصلي)، والسيرفر بيحسب فرق الرصيد لوحده */
    if (draft.editId) {
      var old = S.db.docs.filter(function (x) { return x.id === draft.editId; })[0];
      if (!old) { A.toast("المستند مش موجود — حدّث الصفحة", "err"); return; }
      old.lines = doc.lines; old.date = doc.date; old.note = doc.note; old.party = doc.party;
      old.editedBy = S.user.name; old.editedAt = A.nowStamp(); old.edits = (old.edits || 0) + 1;
      A.save(); A.invalidate();
      A.toast("اتعدل " + A.docNo(old), "ok");
      A.go("#/doc/" + old.id);
      return;
    }
    if (snapshot.expUpdates && snapshot.expUpdates.length) {
      snapshot.expUpdates.forEach(function (u) {
        var uIt = A.itemById(u.item);
        if (uIt && u.exp && uIt.exp !== u.exp) uIt.exp = u.exp;
      });
    }
    S.db.docs.push(doc);
    A.save(); A.invalidate();
    A.toast(doc.no
      ? "تم تسجيل " + A.docMeta(draft.type).full + " · " + A.docNo(doc)
      : "اتحفظ " + A.docMeta(draft.type).full + " — بانتظار الرقم، هياخده أول ما النت يرجع", "ok");
    var back = draft.type === "purchase" ? "#/purchases/in" : draft.type === "sale" ? "#/sales/out"
      : draft.type === "ret_supplier" ? "#/purchases/returns" : draft.type === "ret_customer" ? "#/sales/returns" : "#/damages";
    if (doPrint) { location.replace("#/print/doc/" + doc.id); return; }
    A.go(back);
  }
  /* استيراد شيت فاتورة داخل شاشة «وارد جديد»: بيملأ المسودة زي الإدخال اليدوي بالظبط */
  window.__docImportWh = function () { return draft && draft.type === "purchase" ? draft.wh : null; };
  window.__docImportHeader = function () {
    if (!draft) return {};
    var m = String(draft.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var sel = partySel();
    var inv = String(draft.note || "").match(/فاتورة المورد\s*([0-9,.]+)/);
    return {
      supplier: draft.partyQuery || (sel ? sel.name : ""),
      dateText: m ? m[3] + "/" + m[2] + "/" + m[1] : "",
      invoiceNo: inv ? inv[1] : ""
    };
  };
  window.__docImportApply = function (plan) {
    if (!draft || draft.type !== "purchase") { A.toast("افتح شاشة وارد جديد الأول", "err"); return false; }
    if (plan.supplier) {
      var kind = partyKindOf(draft.type);
      var want = arNorm(plan.supplier);
      var all = visibleParties(kind);
      var hit = all.filter(function (p) { return arNorm(p.name) === want; })[0] ||
                all.filter(function (p) { return arNorm(p.name).indexOf(want) >= 0 || want.indexOf(arNorm(p.name)) >= 0; })[0];
      if (hit) { draft.party = hit.id; draft.partyQuery = hit.name; }
    }
    if (plan.date) draft.date = plan.date;
    if (plan.invoiceNo && !draft.note) draft.note = "فاتورة المورد " + plan.invoiceNo;
    draft.lines = (plan.lines || []).map(function (l) {
      return { item: l.item, qty: l.qty, q: l.q, wh: draft.wh, batch: "", pexp: l.pexp || "", pdate: l.pdate || "" };
    });
    draft.lines.push({ item: "", qty: 0, q: "", wh: draft.wh });
    draft.expUpdates = plan.expUpdates || [];
    A.render();
    A.toast("اتحمّل " + (plan.lines || []).length + " صنف من الشيت — راجع واضغط حفظ", "ok");
    return true;
  };
})();
