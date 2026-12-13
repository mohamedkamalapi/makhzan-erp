import re

# ---------- styles.css: item picker + English name direction ----------
p = 'styles.css'
s = open(p, encoding='utf-8').read()
add = '''
/* ---------- خانة بحث الصنف في الفلاتر ---------- */
.flt-pick{position:relative}
.item-pick{position:relative;display:flex;align-items:center;gap:6px;min-width:210px}
.item-pick .input{width:100%;padding-inline-start:10px}
.item-pick .ip-x{position:absolute;inset-inline-start:6px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--muted);cursor:pointer;padding:2px;display:inline-flex}
.ip-list{position:absolute;top:calc(100% + 4px);inset-inline-start:0;inset-inline-end:0;z-index:60;background:#fff;border:1px solid var(--line-2,#e3e3e3);border-radius:12px;box-shadow:0 10px 26px rgba(0,0,0,.14);max-height:270px;overflow:auto}
.ip-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:9px 12px;background:none;border:0;border-bottom:1px solid var(--line-3,#f1f1f1);cursor:pointer;font:inherit;color:inherit;text-align:start}
.ip-row:last-child{border-bottom:0}
.ip-row:hover,.ip-row:focus{background:#f4f8ff}
.ip-nm{unicode-bidi:plaintext;font-weight:700;font-size:13.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ip-cd{unicode-bidi:plaintext;color:var(--muted);font-size:12px;font-weight:700;white-space:nowrap}
.ip-none{padding:11px 12px;color:var(--muted);font-size:13px;text-align:center}

/* ---------- الأسماء الإنجليزية تظهر باتجاهها الصح جوه واجهة عربية ---------- */
.row .title,.row .sub,.st-name,.ip-nm,.ip-cd,.card-head h2,.table td,.table th,
.doc-line .nm,.doc-line .line-name,.line-name,.party-name,.sheet .title,.sheet .st-name,
.item-row .ir-name,.ir-name,.pick-nm{unicode-bidi:plaintext}
.row .title,.st-name,.ip-nm,.line-name,.party-name,.ir-name,.table td,.table th{text-align:start}
input[name="name"],input[name="address"],input[name="notes"],input[data-itemq],.input.auto-dir{direction:ltr;text-align:start;unicode-bidi:plaintext}
input[name="name"]:placeholder-shown,input[name="address"]:placeholder-shown,input[name="notes"]:placeholder-shown,input[data-itemq]:placeholder-shown{direction:inherit;text-align:start}
'''
s = s.rstrip() + '\n' + add
open(p, 'w', encoding='utf-8').write(s)
print('css ok')

# ---------- views-2.js: dir=auto on party name inputs ----------
p = 'views-2.js'
s = open(p, encoding='utf-8').read()
s2 = s.replace('<input class="input" name="name" value="', '<input class="input" name="name" dir="auto" value="')
s2 = s2.replace('<input class="input" name="address" value="', '<input class="input" name="address" dir="auto" value="')
s2 = s2.replace('<input class="input" name="notes" value="', '<input class="input" name="notes" dir="auto" value="')
print('party inputs patched:', s2 != s)
open(p, 'w', encoding='utf-8').write(s2)

# ---------- version bump 266 -> 267 ----------
p = 'index.html'
s = open(p, encoding='utf-8').read()
n = s.count('?v=266')
s = s.replace('?v=266', '?v=267')
open(p, 'w', encoding='utf-8').write(s)
print('index.html bumped', n)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v266', 'makhzan-erp-v267')
open(p, 'w', encoding='utf-8').write(s)
print('sw bumped')
