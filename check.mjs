#!/usr/bin/env node
/* فحص سريع قبل أي نشر لبرنامج المخزن (ثواني، من غير أي مكتبات).
   الاستخدام:
     node check.mjs                 # بيفحص ملفات المشروع نفسه قبل الرفع
     node check.mjs --url https://mohamedkamalapi.github.io/makhzan-erp/   # بيفحص اللينك بعد الرفع
   أي فشل = exit code 1 = ممنوع النشر. */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const REQUIRED = [
  "supabase-config.js", "cloud.js", "app-core.js", "views-1.js", "views-2.js", "views-3.js",
  "print-sheet.js", "excel.js", "doc-import.js", "print-fix.js", "barcode.js", "seed.js", "styles.css"
];
const urlArg = process.argv.indexOf("--url");
const BASE = urlArg > -1 ? process.argv[urlArg + 1] : null;

let fails = 0;
const ok = (m) => console.log("  ✅ " + m);
const bad = (m) => { fails++; console.log("  ❌ " + m); };

function readLocal(p) {
  const f = join(ROOT, p);
  if (!existsSync(f)) return null;
  return readFileSync(f, "utf8");
}
async function fetchText(url) {
  const r = await fetch(url, { headers: { "cache-control": "no-cache" } });
  if (!r.ok) return null;
  return await r.text();
}
async function statusOf(url) {
  try {
    const r = await fetch(url, { method: "GET", headers: { "cache-control": "no-cache" } });
    return r.status;
  } catch { return 0; }
}

const src = BASE ? `${BASE.replace(/\/+$/, "")}/` : null;
const indexPath = src ? src + "index.html" : "index.html";
const html = src ? await fetchText(indexPath + "?cb=" + Date.now()) : readLocal("index.html");

console.log("فحص النشر: " + (src ? indexPath : "ملفات المشروع"));
if (!html) { bad("index.html مش موجود/مش بيتحمّل"); process.exit(1); }

/* 1) كل السكربتات المطلوبة موجودة في index.html */
const refs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
const names = refs.map((r) => r.split("?")[0]);
const missing = REQUIRED.filter((r) => r !== "styles.css" && !names.includes(r));
if (missing.length) bad("سكربتات ناقصة من index.html: " + missing.join(" · "));
else ok(`index.html بيشير لكل السكربتات المطلوبة (${names.length} سكربت)`);

/* 2) سطر الإصدار متسق في كل الملفات */
const versions = [...new Set(refs.map((r) => (r.match(/[?&]v=(\d+)/) || [])[1]).filter(Boolean))];
if (versions.length === 1) ok("كل السكربتات على نفس رقم الإصدار v" + versions[0]);
else bad("أرقام إصدارات مختلفة في index.html: " + (versions.join(", ") || "مفيش"));

/* 3) كل ملف مذكور موجود وبيرجع 200 */
const css = src ? await fetchText(src + "styles.css?cb=" + Date.now()) : readLocal("styles.css");
if (!css) bad("styles.css مش موجود");
else {
  const cssFiles = [...css.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)].map((m) => m[2]).filter((u) => !/^(data:|https?:)/.test(u));
  const all = [...new Set([...names.filter((n) => n !== "index.html"), ...cssFiles])];
  const dead = [];
  for (const f of all) {
    const st = src ? await statusOf(src + f) : (existsSync(join(ROOT, f)) ? 200 : 404);
    if (st !== 200) dead.push(`${f} (${st || "مش موجود"})`);
  }
  if (dead.length) bad("ملفات ناقصة: " + dead.join(" · "));
  else ok(`كل الملفات موجودة وبترجع 200 (${all.length} ملف، منها ${cssFiles.length} خط/صورة)`);
}

/* 4) المزامنة بالذات */
if (!names.includes("supabase-config.js") || !names.includes("cloud.js"))
  bad("supabase-config.js أو cloud.js مش في index.html — المزامنة هتوقف");
else ok("supabase-config.js و cloud.js موجودين (المزامنة شغالة)");

/* 5) كاش الـservice worker */
const sw = src ? await fetchText(src + "sw.js?cb=" + Date.now()) : readLocal("sw.js");
const swv = sw && (sw.match(/makhzan-erp-v(\d+)/) || [])[1];
if (!swv) bad("مش لاقي رقم الكاش في sw.js");
else if (versions.length === 1 && swv !== versions[0]) bad(`كاش sw.js (v${swv}) مش متساوي مع إصدار index.html (v${versions[0]})`);
else ok("كاش sw.js متساوي مع الإصدار (v" + swv + ")");

console.log(fails ? `\n❌ فشل ${fails} فحص — ممنوع النشر` : "\n✅ كله تمام — النسخة آمنة للنشر");
process.exit(fails ? 1 : 0);
