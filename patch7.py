p = 'views-2.js'
s = open(p, encoding='utf-8').read()
old = '''  V.parties = function (r) {
    var tab = r.q.tab === "customers" ? "customers" : "suppliers";
    var html = '<div class="seg" style="margin-bottom:16px">' +
      segLink("#/parties", "الموردون", tab === "suppliers") +
      segLink("#/parties?tab=customers", "العملاء", tab === "customers") + "</div>";
    html += partiesView(tab === "suppliers" ? "supplier" : "customer");
    return { html: A.shell("الموردون والعملاء", "", html) };
  };'''
new = '''  /* شاشتين مستقلتين: الموردون لوحدهم، والعملاء لوحدهم — مفيش تبديل جوه الشاشة */
  V.parties = function (r) {
    var isCust = r.q.tab === "customers";
    var html = partiesView(isCust ? "customer" : "supplier");
    return { html: A.shell(isCust ? "العملاء" : "الموردون", "", html) };
  };'''
assert s.count(old) == 1, 'parties view'
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('parties patched')

p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bump', s.count('?v=271'))
s = s.replace('?v=271', '?v=272')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v271', 'makhzan-erp-v272')
open(p, 'w', encoding='utf-8').write(s)
print('sw 272')
