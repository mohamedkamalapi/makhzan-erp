import re

# ---------- app-core: balance label + actions ----------
p = 'app-core.js'
s = open(p, encoding='utf-8').read()
old = 'opt("all", "الكل", stockFilterGet()) + opt("has", "فيه رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet())'
assert s.count(old) == 1, 'stock labels'
s = s.replace(old, 'opt("all", "الكل", stockFilterGet()) + opt("has", "رصيد", stockFilterGet()) + opt("zero", "بدون رصيد", stockFilterGet())')

anchor = '  ACTIONS["item-clear"] = function () { S.ui.flt.item = ""; S.ui.itemQ = ""; keepScroll = true; render(); };'
assert s.count(anchor) == 1
s = s.replace(anchor, anchor + '\n  ACTIONS["stock-view"] = function (el) { S.ui.stockView = el.getAttribute("data-v") === "cards" ? "cards" : "rows"; keepScroll = true; render(); };')
open(p, 'w', encoding='utf-8').write(s)
print('app-core ok')

# ---------- styles: compact filter row + light action buttons + stock cards ----------
p = 'styles.css'
s = open(p, encoding='utf-8').read()
old_css = '''.flt-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin:12px 0}
.flt{display:flex;flex-direction:column;gap:3px;flex:1 1 44%;min-width:0}
.flt span{font-size:11px;font-weight:700;color:var(--blue-mid)}
.flt .input,.flt .select{height:38px;font-size:12.5px;padding-inline:8px}
.flt-bar .btn{flex:1 1 100%}'''
assert s.count(old_css) == 1, 'flt css'
new_css = '''.flt-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin:12px 0}
.flt{display:flex;flex-direction:column;gap:3px;flex:0 1 auto;min-width:126px;max-width:168px}
.flt-pick{flex:1 1 230px;min-width:196px;max-width:330px}
.flt span{font-size:11px;font-weight:700;color:var(--blue-mid)}
.flt .input,.flt .select{height:36px;font-size:12.5px;padding-inline:8px;width:100%}
.flt-bar .btn{flex:0 0 auto;align-self:flex-end}'''
s = s.replace(old_css, new_css)
s = s.rstrip() + '''

/* ---------- أزرار الطباعة والتصدير: لون هادي ---------- */
.xl-bar .btn.ghost{background:#F2F5F9;color:var(--ink);border:1px solid var(--line-2,#e3e8ef);font-weight:700}
.xl-bar .btn.ghost:hover{background:#E9EEF5}

/* ---------- عرض الأصناف ككروت ---------- */
.stock-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin-top:14px}
.st-card{border:1px solid var(--line-2,#e3e8ef);border-radius:14px;padding:12px 14px;background:#fff;display:flex;flex-direction:column;gap:8px}
.st-card .st-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.st-card .st-nm{font-weight:800;font-size:13.5px;color:var(--ink);unicode-bidi:plaintext;min-width:0}
.st-card .st-cd{font-size:11px;color:var(--muted);font-weight:700}
.st-card .st-bal{font-size:22px;font-weight:800;color:var(--green);letter-spacing:-.4px}
.st-card .st-bal i{font-style:normal;font-size:12px;margin-inline-start:4px;color:var(--muted);font-weight:700}
.st-card .st-parts{display:flex;gap:12px;font-size:12px;color:var(--muted);font-weight:700}
.st-card .st-parts b{color:var(--ink);font-weight:800}
.st-card .st-foot{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--muted);font-weight:700}
'''
open(p, 'w', encoding='utf-8').write(s)
print('css ok')
