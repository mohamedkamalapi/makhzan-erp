p = 'cloud.js'
s = open(p, encoding='utf-8').read()

# helper next to setStatus
anchor = '  function toast(msg) {'
assert s.count(anchor) == 1
helper = '''  /* الحالة "متزامن" كانت بتظهر حتى من غير جلسة سيرفر، والقراءة بترجع صفر صفوف بهدوء:
     من غير توكن البرنامج بيشتغل على النسخة المحلية بس، فلازم الشريحة تقول الحقيقة */
  function okStatus() { setStatus(authTok ? "ok" : "auth"); }
  function toast(msg) {'''
s = s.replace(anchor, helper)

n = s.count('setStatus("ok")')
s = s.replace('setStatus("ok")', 'okStatus()')
open(p, 'w', encoding='utf-8').write(s)
print('replaced setStatus ok:', n)

# bump to 270
p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bump', s.count('?v=269'))
s = s.replace('?v=269', '?v=270')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v269', 'makhzan-erp-v270')
open(p, 'w', encoding='utf-8').write(s)
print('sw 270')
