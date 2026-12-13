p = 'styles.css'
s = open(p, encoding='utf-8').read()

old = '''.stock-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.stock-table{width:100%;border-collapse:separate;border-spacing:0;font-size:11px;min-width:780px}
.stock-table th{background:#F1EEFF;color:#4B2FBF;font-size:10px;font-weight:800;padding:7px 6px;text-align:center;white-space:nowrap;border-bottom:1px solid #DED6FF}
.stock-table td{padding:7px 6px;border-bottom:1px solid var(--line-2);text-align:center;white-space:nowrap;color:var(--ink-2)}
.stock-table td.b{font-weight:800;color:#4B2FBF;font-size:12.5px}'''
assert s.count(old) == 1, 'stock css'
new = '''.stock-scroll{overflow:auto;max-height:66vh;-webkit-overflow-scrolling:touch}
.stock-table{width:100%;border-collapse:separate;border-spacing:0;font-size:12.5px;min-width:820px}
.stock-table thead th{position:sticky;top:0;z-index:3;background:#F1EEFF;color:#4B2FBF;font-size:11.5px;font-weight:400;padding:9px 6px;text-align:center;white-space:nowrap;border-bottom:1px solid #DED6FF}
.stock-table td{padding:8px 6px;border-bottom:1px solid var(--line-2);text-align:center;white-space:nowrap;color:var(--ink-2);font-weight:400;font-size:12.5px}
.stock-table td.b{font-weight:400;color:#4B2FBF;font-size:13px}'''
s = s.replace(old, new)

old2 = '''.stock-table .st-name{text-align:start;font-weight:800;color:var(--ink);position:sticky;inset-inline-start:0;background:#fff;z-index:1;min-width:118px;max-width:150px;white-space:normal;line-height:1.3}'''
assert s.count(old2) == 1, 'st-name css'
new2 = '''.stock-table .st-name{text-align:start;font-weight:400;font-size:13px;color:var(--ink);position:sticky;inset-inline-start:0;background:#fff;z-index:1;min-width:130px;max-width:170px;white-space:normal;line-height:1.35}'''
s = s.replace(old2, new2)

old3 = '''.stock-table th.st-name{position:sticky;inset-inline-start:0;z-index:2;background:#F1EEFF;text-align:start}'''
assert s.count(old3) == 1, 'th st-name'
new3 = '''.stock-table th.st-name{position:sticky;inset-inline-start:0;top:0;z-index:4;background:#F1EEFF;text-align:start}'''
s = s.replace(old3, new3)

old4 = '''.st-card .st-nm{font-weight:800;font-size:13.5px;color:var(--ink);unicode-bidi:plaintext;min-width:0}'''
assert s.count(old4) == 1, 'card nm'
s = s.replace(old4, '''.st-card .st-nm{font-weight:400;font-size:14px;color:var(--ink);unicode-bidi:plaintext;min-width:0}''')

old5 = '''.st-card .st-bal{font-size:22px;font-weight:800;color:var(--green);letter-spacing:-.4px}'''
assert s.count(old5) == 1, 'card bal'
s = s.replace(old5, '''.st-card .st-bal{font-size:23px;font-weight:600;color:var(--green);letter-spacing:-.4px}''')

s = s.rstrip() + '''

/* جدول التقارير على الموبايل: الهيدر ثابت والصفوف بس هي اللي تتحرك */
@media (max-width:760px){
  .stock-scroll{max-height:60vh}
  .stock-table{font-size:13px}
  .stock-table td{font-size:13px}
}
'''
open(p, 'w', encoding='utf-8').write(s)
print('css ok')

# ---- move the item column to the end of the table
p = 'views-3.js'
s = open(p, encoding='utf-8').read()
old_head = '''          '<th class="st-name">\\u0627\\u0644\\u0635\\u0646\\u0641</th><th>\\u0627\\u0644\\u0642\\u0637\\u0639\\u0629</th>'''
assert s.count(old_head) == 1, 'head start'
s = s.replace(old_head, '''          '<th>\\u0627\\u0644\\u0642\\u0637\\u0639\\u0629</th>''')

old_head2 = '''          '<th>\\u0648\\u0627\\u0631\\u062f</th><th>\\u0635\\u0627\\u062f\\u0631</th><th>الإجمالي المتاح</th></tr></thead><tbody>' +'''
assert s.count(old_head2) == 1, 'head end'
s = s.replace(old_head2, '''          '<th>\\u0648\\u0627\\u0631\\u062f</th><th>\\u0635\\u0627\\u062f\\u0631</th><th>الإجمالي المتاح</th><th class="st-name">\\u0627\\u0644\\u0635\\u0646\\u0641</th></tr></thead><tbody>' +''')

old_row = '''            return "<tr><td class='st-name'>" + esc(g.name) + "</td>" +
              "<td class='b'>" + fmt(g.bal) + "</td>" +'''
assert s.count(old_row) == 1, 'row start'
s = s.replace(old_row, '''            return "<tr>" +
              "<td class='b'>" + fmt(g.bal) + "</td>" +''')

old_row2 = '''              "<td>" + fmt(g.inQ) + "</td><td>" + fmt(g.outQ) + "</td><td class='b'>" + fmt(g.bal) + "</td></tr>";'''
assert s.count(old_row2) == 1, 'row end'
s = s.replace(old_row2, '''              "<td>" + fmt(g.inQ) + "</td><td>" + fmt(g.outQ) + "</td><td class='b'>" + fmt(g.bal) + "</td>" +
              "<td class='st-name'>" + esc(g.name) + "</td></tr>";''')
open(p, 'w', encoding='utf-8').write(s)
print('views-3 ok')

for p2, old, new in [('index.html', '?v=277', '?v=278'), ('sw.js', 'makhzan-erp-v277', 'makhzan-erp-v278')]:
    s2 = open(p2, encoding='utf-8').read()
    s2 = s2.replace(old, new)
    open(p2, 'w', encoding='utf-8').write(s2)
print('bumped 278')
