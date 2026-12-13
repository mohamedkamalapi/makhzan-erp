p = 'cloud.js'
s = open(p, encoding='utf-8').read()
old = 'if (!cfg() || !authTok) return Promise.reject(new Error("محتاج اتصال بالإنترنت"));'
new = 'if (!cfg() || !authTok) return Promise.reject(new Error("الجلسة محتاجة تسجيل دخول للسيرفر تاني — اعمل خروج ودخول"));'
n = s.count(old)
s = s.replace(old, new)
open(p, 'w', encoding='utf-8').write(s)
print('cloud.js messages:', n)

p = 'views-1.js'
s = open(p, encoding='utf-8').read()
old2 = '''    var done = function () {
      S.user = user;
      A.setSession(user.id);
      if (A.startSync) A.startSync();
      A.go("#/");'''
new2 = '''    var done = function () {
      S.user = user;
      A.setSession(user.id);
      if (A.startSync) A.startSync();
      /* توكن السيرفر: من غيره أي إضافة أو تعديل لمورد/عميل بيرجع «الجلسة محتاجة تسجيل دخول».
         بنجيبه بهدوء وقت الدخول، ولو مش متاح (باسورد السيرفر مختلف) البرنامج بيكمل عادي. */
      try {
        var cs1 = window.CloudSync;
        if (cs1 && cs1.login && cs1.ensureToken) {
          cs1.ensureToken().then(function (t) {
            if (t) return;
            cs1.login(String(user.username).toLowerCase() + "@makhzan.app", p).catch(function () {});
          }).catch(function () {});
        }
      } catch (e1) {}
      A.go("#/");'''
assert s.count(old2) == 1, 'done block'
s = s.replace(old2, new2)
open(p, 'w', encoding='utf-8').write(s)
print('views-1 patched')

# bump versions to 269
p = 'index.html'
s = open(p, encoding='utf-8').read()
print('bumped', s.count('?v=268'))
s = s.replace('?v=268', '?v=269')
open(p, 'w', encoding='utf-8').write(s)

p = 'sw.js'
s = open(p, encoding='utf-8').read()
s = s.replace('makhzan-erp-v268', 'makhzan-erp-v269')
open(p, 'w', encoding='utf-8').write(s)
print('sw 269')
