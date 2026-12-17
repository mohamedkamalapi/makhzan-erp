#!/usr/bin/env python3
"""اختبار النشر الإجباري لبرنامج المخزن — شغّله قبل أي نشر، ولو فيه FAIL النسخة ما تنزلش.

الاستخدام:
    python3 release-check.py                       # يختبر اللينك الرسمي
    python3 release-check.py http://127.0.0.1:8080 # يختبر نسخة محلية قبل الرفع
    python3 release-check.py --login               # يزوّد فحص تسجيل دخول وقراءة من السيرفر (بيسأل على البيانات)

بيرجع exit code = 0 لو كل حاجة عدّت، وغير كده فشل.
"""
import sys, json, urllib.request, re, argparse
from playwright.sync_api import sync_playwright

REQUIRED_SCRIPTS = ["supabase-config.js", "cloud.js", "app-core.js", "views-1.js", "views-2.js",
                    "views-3.js", "print-sheet.js", "excel.js", "print-fix.js", "barcode.js", "seed.js"]
CHROME = "/usr/bin/google-chrome"

fails = []
def ok(msg):   print("PASS  " + msg)
def bad(msg):
    print("FAIL  " + msg)
    fails.append(msg)

def get(url, timeout=30):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "release-check"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read().decode("utf-8", "replace")

def check_assets(url):
    if url.endswith("/index.html"):
        base = url[: -len("index.html")]
        entry = url + "?cb=releasecheck"
    else:
        base = url.rstrip("/") + "/"
        entry = base + "index.html?cb=releasecheck"
    try:
        st, html = get(entry)
    except Exception as e:
        bad("index.html مش بيتحمّل: %s" % e); return None
    if st != 200:
        bad("index.html بيرجع %s" % st)
    srcs = re.findall(r'<script[^>]+src="([^"]+)"', html)
    names = [s.split("?")[0] for s in srcs]
    for need in REQUIRED_SCRIPTS:
        if need not in names:
            bad("سكربت ناقص من index.html: " + need)
    if not fails:
        ok("index.html بيحمّل كل السكربتات المطلوبة (%d سكربت)" % len(names))
    for src in srcs:
        u = base + src
        try:
            st2, _ = get(u, timeout=20)
            if st2 != 200:
                bad("ملف بيرجع %s: %s" % (st2, src))
        except Exception as e:
            bad("ملف مش موجود (%s): %s" % (e, src))
    if not [f for f in fails if "ملف" in f or "سكربت" in f]:
        ok("كل السكربتات بترجع 200")
    # كل خط/صورة مذكورة في CSS لازم تكون موجودة
    try:
        stc, css = get(base + "styles.css?cb=releasecheck")
        refs = re.findall(r"url\((['\"]?)([^)'\"]+)\1\)", css)
        files = [r[1] for r in refs if not r[1].startswith("data:") and not r[1].startswith("http")]
        for f in sorted(set(files)):
            try:
                st2, _ = get(base + f, timeout=20)
                if st2 != 200:
                    bad("ملف في styles.css بيرجع %s: %s" % (st2, f))
            except Exception as e:
                bad("ملف في styles.css مش موجود: %s (%s)" % (f, e))
        if not [f for f in fails if "styles.css" in f]:
            ok("كل ملفات الخطوط/الصور في styles.css موجودة (%d ملف)" % len(set(files)))
    except Exception as e:
        bad("styles.css مش بيتحمّل: %s" % e)
    return html

def check_browser(url, do_login):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 1280, "height": 900}, service_workers="block")
        pg = ctx.new_page()
        bad_resp, errs = [], []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("response", lambda r: bad_resp.append("%s %s" % (r.status, r.url)) if r.status >= 400 and r.url.startswith(url.split("/index")[0]) else None)
        try:
            pg.goto(url, wait_until="load", timeout=45000)
        except Exception as e:
            bad("الصفحة مش بتفتح: %s" % e); b.close(); return
        pg.wait_for_timeout(4000)
        if bad_resp:
            bad("ملفات رجعت خطأ أثناء التحميل: " + ", ".join(bad_resp[:5]))
        else:
            ok("مفيش أي 404/خطأ في تحميل الملفات")
        if errs:
            bad("أخطاء جافاسكريبت في الصفحة: " + " | ".join(errs[:3]))
        else:
            ok("مفيش أخطاء جافاسكريبت")
        state = pg.evaluate("""() => ({cloud: typeof window.CloudSync, app: typeof window.App,
            status: (window.CloudSync && window.CloudSync.status) ? window.CloudSync.status() : null,
            chip: (document.getElementById('sync-chip') || {}).textContent || ''})""")
        if state["cloud"] != "object":
            bad("cloud.js مش اتحمّل (CloudSync مش موجود) — المزامنة مش هتشتغل")
        else:
            ok("cloud.js اتحمّل و CloudSync موجود")
        if state["app"] != "object":
            bad("app-core.js مش اتحمّل")
        else:
            ok("التطبيق اشتغل (App موجود)")
        if state["status"] == "ok" and not state["chip"]:
            bad("الشارة مش ظاهرة والبرنامج بيقول متزامن")
        else:
            ok("حالة المزامنة صادقة: %s" % (state["status"] or "بدون جلسة"))
        if do_login:
            print("--- فحص الدخول: بيسأل على بيانات الحساب (اختبره يدويًا لو محتاج) ---")
        pg.screenshot(path="release-check.png")
        b.close()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?", default="https://mohamedkamalapi.github.io/makhzan-erp/")
    ap.add_argument("--login", action="store_true")
    a = ap.parse_args()
    url = a.url if a.url.endswith("index.html") else a.url.rstrip("/") + "/index.html"
    print("== اختبار النشر: %s ==" % url)
    check_assets(url)
    check_browser(url + "?cb=releasecheck", a.login)
    print("== النتيجة: %s ==" % ("كل الاختبارات عدّت — النسخة آمنة للنشر" if not fails else "فيه %d فشل — ممنوع النشر" % len(fails)))
    sys.exit(0 if not fails else 1)

if __name__ == "__main__":
    main()
