p = 'styles.css'
s = open(p, encoding='utf-8').read()
old = '''input[name="name"],input[name="address"],input[name="notes"],input[data-itemq],.input.auto-dir{direction:ltr;text-align:start;unicode-bidi:plaintext}
input[name="name"]:placeholder-shown,input[name="address"]:placeholder-shown,input[name="notes"]:placeholder-shown,input[data-itemq]:placeholder-shown{direction:inherit;text-align:start}'''
assert s.count(old) == 1, 'css input rule'
new = '''input[name="name"],input[name="address"],input[name="notes"],input[data-itemq],.input.auto-dir{text-align:start;unicode-bidi:plaintext}'''
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('css fixed')

p = 'views-2.js'
s = open(p, encoding='utf-8').read()
old2 = '''<input class="input" name="name" required autofocus>'''
if s.count(old2) == 1:
    s = s.replace(old2, '''<input class="input" name="name" dir="auto" required autofocus>''')
    open(p, 'w', encoding='utf-8').write(s)
print('views-2 quick add:', s.count(old2))

p = 'views-3.js'
s = open(p, encoding='utf-8').read()
a = '''<input class="input" name="name" value="' + esc(u.name) + '" required>'''
b = '''<input class="input" name="name" dir="auto" value="' + esc(u.name) + '" required>'''
n1 = s.count(a)
s = s.replace(a, b)
c = '''<input class="input" name="name" placeholder="مثال: مخزن المعادي"'''
d = '''<input class="input" name="name" dir="auto" placeholder="مثال: مخزن المعادي"'''
n2 = s.count(c)
s = s.replace(c, d)
open(p, 'w', encoding='utf-8').write(s)
print('views-3 patched', n1, n2)

p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bumped', s.count('?v=267'))
s = s.replace('?v=267', '?v=268')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v267', 'makhzan-erp-v268')
open(p, 'w', encoding='utf-8').write(s)

# picker input gets dir=auto
p = 'app-core.js'
s = open(p, encoding='utf-8').read()
old3 = '''<input class="input" data-itemq="1" autocomplete="off"'''
assert s.count(old3) == 1
s = s.replace(old3, '''<input class="input" data-itemq="1" dir="auto" autocomplete="off"''')
open(p, 'w', encoding='utf-8').write(s)
print('picker dir ok')
