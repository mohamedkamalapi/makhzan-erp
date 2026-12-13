p = 'views-3.js'
s = open(p, encoding='utf-8').read()

# 1) light buttons
old_btn = '''      html += '<div class="xl-bar" style="margin-top:14px"><button class="btn" data-act="xl-stock-pdf">' + icon("receipt") + "طباعة PDF</button>" +
        '<button class="btn" data-act="xl-stock-export">' + icon("download") + "تصدير إكسل</button></div>";'''
assert s.count(old_btn) == 1, 'xl buttons'
new_btn = '''      /* اختيار شكل العرض: كروت أو صفوف */
      var sv = S.ui.stockView === "cards" ? "cards" : "rows";
      html += '<div class="tabs-row" style="margin-top:14px"><div class="seg stock-seg">' +
        '<button type="button" class="' + (sv === "cards" ? "active" : "") + '" data-act="stock-view" data-v="cards">كروت</button>' +
        '<button type="button" class="' + (sv === "rows" ? "active" : "") + '" data-act="stock-view" data-v="rows">صفوف</button></div></div>';
      html += '<div class="xl-bar" style="margin-top:12px"><button class="btn ghost" data-act="xl-stock-pdf">' + icon("receipt") + "طباعة PDF</button>" +
        '<button class="btn ghost" data-act="xl-stock-export">' + icon("download") + "تصدير إكسل</button></div>";'''
s = s.replace(old_btn, new_btn)

# 2) cards branch before the table card
old_card = '''      html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>كل صنف على المخازن</h2><span class="spacer"></span>' +'''
assert s.count(old_card) == 1, 'stock card start'
new_card = '''      if (sv === "cards") {
        html += '<div class="stock-cards">' + (rows.length ? rows.map(function (g) {
          var it = (g.items && g.items[0]) || null;
          var p2 = it ? A.parts(it, g.bal) : { cartons: 0, boxes: 0, pieces: 0 };
          var ex = it ? A.expState(it) : null;
          return '<div class="st-card"><div class="st-top"><div><div class="st-nm">' + esc(g.name) + '</div>' +
            '<div class="st-cd num">' + esc(g.code || "—") + '</div></div>' +
            (ex && ex.cls && ex.cls !== "green" ? '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span>" : "") + "</div>" +
            '<div class="st-bal num">' + fmt(g.bal) + "<i>قطعة</i></div>" +
            '<div class="st-parts"><span>كرتونة <b class="num">' + fmt(p2.cartons) + "</b></span>" +
            "<span>علبة <b class=\"num\">" + fmt(p2.boxes) + "</b></span>" +
            "<span>قطعة <b class=\"num\">" + fmt(p2.pieces) + "</b></span></div>" +
            '<div class="st-foot"><span>' + (it ? A.fmtDateShort(it.exp) : "—") + "</span>" +
            "<span>وارد <b class=\"num\">" + fmt(g.inQ) + "</b> · صادر <b class=\"num\">" + fmt(g.outQ) + "</b></span></div></div>";
        }).join("") : '<div class="empty">مفيش أصناف في الفلتر ده</div>') + "</div>";
      } else {
      html += '<div class="card stock-card" style="margin-top:14px"><div class="card-head"><h2>كل صنف على المخازن</h2><span class="spacer"></span>' +'''
s = s.replace(old_card, new_card)

# 3) close the else after the table card
old_tail = '''          "</tbody></table></div>" : '<div class="empty">\\u0645\\u0641\\u064a\\u0634 \\u0623\\u0635\\u0646\\u0627\\u0641 \\u0641\\u064a \\u0627\\u0644\\u0641\\u0644\\u062a\\u0631 \\u062f\\u0647</div>') + "</div>";'''
assert s.count(old_tail) == 1, 'table tail'
s = s.replace(old_tail, old_tail + "\n      }")

open(p, 'w', encoding='utf-8').write(s)
print('views-3 ok')

for p2, old, new in [('index.html', '?v=276', '?v=277'), ('sw.js', 'makhzan-erp-v276', 'makhzan-erp-v277')]:
    s2 = open(p2, encoding='utf-8').read()
    s2 = s2.replace(old, new)
    open(p2, 'w', encoding='utf-8').write(s2)
print('bumped 277')
