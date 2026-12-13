import re

# ---- views-3.js: reports filter bar gets the stock filter; stockRows honours it
p = 'views-3.js'
s = open(p, encoding='utf-8').read()

old = '''    html += A.filterBar("", true);'''
assert s.count(old) == 1, 'reports filterBar'
s = s.replace(old, '''    html += A.filterBar("", true, true);''')

old2 = '''    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return list;'''
assert s.count(old2) == 1, 'stockRows list'
new2 = '''    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    /* فلتر الرصيد: الكل / فيه رصيد / بدون رصيد — على إجمالي رصيد الصنف في كل المخازن */
    var st = A.stockFilterGet ? A.stockFilterGet() : "all";
    if (st && st !== "all") list = list.filter(function (g) { return st === "zero" ? g.bal <= 0 : g.bal > 0; });
    list.sort(function (a, b) { return String(a.cat).localeCompare(String(b.cat), "ar") || a.name.localeCompare(b.name, "ar"); });
    return list;'''
s = s.replace(old2, new2)
open(p, 'w', encoding='utf-8').write(s)
print('views-3 ok')

# ---- app-core.js: expose stockFilterGet on A (used by views)
p = 'app-core.js'
s = open(p, encoding='utf-8').read()
if 'stockFilterGet: stockFilterGet' not in s:
    # find the export object that exposes itemPass etc.
    m = re.search(r'\n(\s*)itemPass: itemPass,', s)
    if m:
        s = s[:m.start()] + '\n' + m.group(1) + 'stockFilterGet: stockFilterGet,' + s[m.start():]
        open(p, 'w', encoding='utf-8').write(s)
        print('exported stockFilterGet')
    else:
        print('EXPORT ANCHOR NOT FOUND')
else:
    print('already exported')
