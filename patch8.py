p = 'views-1.js'
s = open(p, encoding='utf-8').read()

old_block = '''      '<div class="divider"></div>' +
      '<div class="exp-head">أقرب أصناف للانتهاء · حدود التنبيه ' + fmt(A.expiryLimits()[0]) + ' يوم</div>' +
      (soon.length ? "" : '<div class="small muted" style="margin-bottom:6px">مفيش أصناف جوه حدود التنبيه دلوقتي. ' + expNote() + '</div>') +
      (soon.length ? '<div class="list-plain">' + soon.map(function (i) {
        var ex = A.expState(i), q = A.itemStock(i), uq = A.uomQty(i, q);
        return '<a class="kv-row" href="#/item/' + i.id + '" data-nav style="text-decoration:none">' +
          '<span class="k" style="min-width:0;flex:1;color:var(--ink);font-weight:700">' + esc(i.name) +
            '<span class="small muted num" style="display:block;font-weight:600">' + esc(i.code || "") + "</span></span>" +
          '<span class="exp-qty num" style="min-width:110px;text-align:center">' + fmt(uq.n) + "<i>" + esc(uq.label) + "</i></span>" +
          '<span class="small muted num" style="min-width:92px;text-align:center">' + A.expDate(i) + "</span>" +
          '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span></a>";
      }).join("") + "</div>" : "") + "</div></div>";'''
assert s.count(old_block) == 1, 'quick reports exp block'
new_block = '''      "</div></div>";'''
s = s.replace(old_block, new_block)

old_alerts = '''    html += '<div class="card"><div class="card-head"><h2>تنبيهات المخزون</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + (low.length + nearExp.length) + "</span></div><div class='rows'>" +
      (low.concat(nearExp).slice(0, 6).map(function (i) {
        var w = A.whById(i.wh);
        var st = A.stockState(i), ex = A.expState(i);
        var chip = st.cls !== "green" ? st : ex;
        return '<a class="row" href="#/item/' + i.id + '" data-nav><span class="row-ico">' + icon("box") + "</span>" +
          '<div class="grow"><div class="title">' + esc(i.name) + "</div>" +
          '<div class="sub"><span class="num">' + esc(i.code) + "</span><span>·</span><span>" + esc(w.name) + "</span></div></div>" +
          '<span class="chip ' + chip.cls + '">' + chip.label + "</span></a>";
      }).join("") || '<div class="empty">مفيش تنبيهات</div>') + "</div></div>";'''
assert s.count(old_alerts) == 1, 'alerts card'
new_alerts = '''    /* الأصناف اللي قربت تنتهي هي محتوى مربع التنبيهات نفسه: نفس الألوان والأرقام والوحدات */
    html += '<div class="card"><div class="card-head"><h2>تنبيهات المخزون</h2><span class="spacer"></span>' +
      '<span class="chip line num">' + fmt(soon.length) + "</span></div><div class='rows'>" +
      (soon.length ? '<div class="list-plain">' + soon.map(function (i) {
        var ex = A.expState(i), q = A.itemStock(i), uq = A.uomQty(i, q);
        return '<a class="kv-row" href="#/item/' + i.id + '" data-nav style="text-decoration:none">' +
          '<span class="k" style="min-width:0;flex:1;color:var(--ink);font-weight:700">' + esc(i.name) +
            '<span class="small muted num" style="display:block;font-weight:600">' + esc(i.code || "") + "</span></span>" +
          '<span class="exp-qty num" style="min-width:110px;text-align:center">' + fmt(uq.n) + "<i>" + esc(uq.label) + "</i></span>" +
          '<span class="small muted num" style="min-width:92px;text-align:center">' + A.expDate(i) + "</span>" +
          '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span></a>";
      }).join("") + "</div>"
        : '<div class="empty"><div class="small muted">مفيش أصناف جوه حدود التنبيه دلوقتي. ' + expNote() + "</div></div>") + "</div></div>";'''
s = s.replace(old_alerts, new_alerts)

open(p, 'w', encoding='utf-8').write(s)
print('views-1 patched')

p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bump', s.count('?v=272'))
s = s.replace('?v=272', '?v=273')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v272', 'makhzan-erp-v273')
open(p, 'w', encoding='utf-8').write(s)
print('sw 273')
