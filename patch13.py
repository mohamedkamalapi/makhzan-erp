p = 'views-3.js'
s = open(p, encoding='utf-8').read()

start = '''      if (sv === "cards") {'''
end = '''      } else {'''
i1 = s.find(start)
i2 = s.find(end, i1)
assert i1 > 0 and i2 > i1, 'cards block'
old_block = s[i1:i2]

new_block = '''      if (sv === "cards") {
        /* نفس كارت الأصناف اللي في شاشة المخازن بالحرف: نفس الكلاسات والتصميم */
        html += '<div class="mobile-cards mc-grid items-cards">' + (rows.length ? rows.map(function (g) {
          var it = (g.items && g.items[0]) || null;
          var ex = it ? A.expState(it) : null;
          return '<div class="icell"><a class="item-row" href="#/item/' + (it ? it.id : "") + '" data-nav>' +
            '<div class="ir-top"><div class="ir-name">' + esc(g.name) + "</div>" +
              '<div class="ir-qty"><b class="num q-num">' + fmt(g.bal) + "</b><span>قطعة</span></div></div>" +
            '<div class="ir-meta num"><span>كود ' + esc(g.code || "—") + "</span>" +
              (it && it.barcode ? '<span class="bc">' + esc(it.barcode) + "</span>" : "") + "</div>" +
            '<div class="ir-fields">' +
              (it ? '<div class="ir-f"><span>الإنتاج</span><b class="num">' + A.fmtDateShort(it.prod) + "</b></div>" : "") +
              (it ? '<div class="ir-f"><span>الانتهاء</span><b class="num">' + A.expDate(it) + "</b></div>" : "") +
            "</div>" +
            '<div class="ir-foot">' + (it ? A.qtyEqBig(it, g.bal) : "") +
              '<span class="ir-chips">' + (ex ? '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span>" : "") + "</span></div>" +
            "</a></div>";
        }).join("") : '<div class="empty">مفيش أصناف في الفلتر ده</div>') + "</div>";
'''
s = s[:i1] + new_block + s[i2:]
open(p, 'w', encoding='utf-8').write(s)
print('cards markup replaced')

# ---- styles
p = 'styles.css'
s = open(p, encoding='utf-8').read()

old_name = '''.stock-table .st-name{text-align:start;font-weight:400;font-size:13px;color:var(--ink);position:sticky;inset-inline-start:0;background:#fff;z-index:1;min-width:130px;max-width:170px;white-space:normal;line-height:1.35}'''
assert s.count(old_name) == 1, 'st-name'
s = s.replace(old_name, '''.stock-table .st-name{text-align:right;direction:rtl;font-weight:400;font-size:13px;color:var(--ink);position:sticky;inset-inline-start:0;background:#fff;z-index:1;min-width:130px;max-width:170px;white-space:normal;line-height:1.35}''')

old_th = '''.stock-table th.st-name{position:sticky;inset-inline-start:0;top:0;z-index:4;background:#F1EEFF;text-align:start}'''
assert s.count(old_th) == 1, 'th st-name'
s = s.replace(old_th, '''.stock-table th.st-name{position:sticky;inset-inline-start:0;top:0;z-index:4;background:#F1EEFF;text-align:right}''')

old_btn = '''.xl-bar .btn.ghost{background:#F2F5F9;color:var(--ink);border:1px solid var(--line-2,#e3e8ef);font-weight:700}
.xl-bar .btn.ghost:hover{background:#E9EEF5}'''
assert s.count(old_btn) == 1, 'ghost css'
s = s.replace(old_btn, '''.xl-bar .btn.ghost{background:#FFFFFF !important;color:var(--ink) !important;border:1px solid #D8DFE8 !important;font-weight:600 !important;box-shadow:none !important}
.xl-bar .btn.ghost:hover{background:#F4F7FB !important}''')

s = s.rstrip() + '''

/* على الموبايل: خانة بحث الصنف تاخد سطر كامل بدل ما تسيب فراغ */
@media (max-width:760px){
  .flt{flex:1 1 calc(50% - 10px);max-width:none}
  .flt-pick{flex:1 1 100%;max-width:none;min-width:0}
}
'''
open(p, 'w', encoding='utf-8').write(s)
print('css ok')

for p2, old, new in [('index.html', '?v=278', '?v=279'), ('sw.js', 'makhzan-erp-v278', 'makhzan-erp-v279')]:
    s2 = open(p2, encoding='utf-8').read()
    s2 = s2.replace(old, new)
    open(p2, 'w', encoding='utf-8').write(s2)
print('bumped 279')
