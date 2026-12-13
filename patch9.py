p = 'views-1.js'
s = open(p, encoding='utf-8').read()

old = '''      (soon.length ? '<div class="list-plain">' + soon.map(function (i) {
        var ex = A.expState(i), q = A.itemStock(i), uq = A.uomQty(i, q);
        return '<a class="kv-row" href="#/item/' + i.id + '" data-nav style="text-decoration:none">' +
          '<span class="k" style="min-width:0;flex:1;color:var(--ink);font-weight:700">' + esc(i.name) +
            '<span class="small muted num" style="display:block;font-weight:600">' + esc(i.code || "") + "</span></span>" +
          '<span class="exp-qty num" style="min-width:110px;text-align:center">' + fmt(uq.n) + "<i>" + esc(uq.label) + "</i></span>" +
          '<span class="small muted num" style="min-width:92px;text-align:center">' + A.expDate(i) + "</span>" +
          '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span></a>";
      }).join("") + "</div>"'''
assert s.count(old) == 1, 'alert rows markup'
new = '''      (soon.length ? '<div class="alert-list">' + soon.map(function (i) {
        var ex = A.expState(i), q = A.itemStock(i), uq = A.uomQty(i, q);
        return '<a class="alert-row" href="#/item/' + i.id + '" data-nav>' +
          '<span class="ar-name">' + esc(i.name) + '<span class="ar-code num">' + esc(i.code || "") + "</span></span>" +
          '<span class="ar-qty num">' + fmt(uq.n) + "<i>" + esc(uq.label) + "</i></span>" +
          '<span class="ar-date num">' + A.expDate(i) + "</span>" +
          '<span class="chip ' + ex.cls + '">' + esc(ex.label) + "</span></a>";
      }).join("") + "</div>"'''
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('markup ok')

p = 'styles.css'
s = open(p, encoding='utf-8').read()
s = s.rstrip() + '''

/* ---------- صفوف تنبيهات المخزون: عريضة وموزعة على عرض المربع ---------- */
.alert-list{display:block;padding:2px 0}
.alert-row{display:grid;grid-template-columns:minmax(0,1fr) 104px 112px minmax(88px,auto);align-items:center;gap:14px;
  padding:11px 6px;border-bottom:1px solid var(--line-3,#f1f1f1);text-decoration:none;color:inherit}
.alert-row:last-child{border-bottom:0}
.alert-row:hover{background:#f7f9fc}
.ar-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;color:var(--ink);unicode-bidi:plaintext}
.ar-code{display:block;font-size:11px;font-weight:600;color:var(--muted);unicode-bidi:plaintext}
.ar-qty{text-align:center;color:var(--green);font-weight:800;white-space:nowrap}
.ar-qty i{font-style:normal;margin-inline-start:5px;font-size:13px;font-weight:800}
.ar-date{text-align:center;font-size:12.5px;color:var(--muted);white-space:nowrap}
.alert-row .chip{justify-self:end;white-space:nowrap}
@media (max-width:640px){
  .alert-row{grid-template-columns:minmax(0,1fr) auto;grid-row-gap:6px}
  .ar-qty,.ar-date{text-align:start}
  .alert-row .chip{justify-self:start}
}
'''
open(p, 'w', encoding='utf-8').write(s)
print('css ok')

p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bump', s.count('?v=273'))
s = s.replace('?v=273', '?v=274')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v273', 'makhzan-erp-v274')
open(p, 'w', encoding='utf-8').write(s)
print('sw 274')
