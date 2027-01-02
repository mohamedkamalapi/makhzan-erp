/* print-sheet.js — one invoice design for every printed page (matches أمر صرف ص-1018) */
(function () {
  var BASE = [
    "*{box-sizing:border-box}",
    "body{font-family:Almarai,'Segoe UI',Arial,sans-serif;color:#0F3168;margin:0;background:#F7FAFF;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    ".sheet{background:#fff;border:1px solid #E6EDF7;border-radius:16px;padding:22px 24px;margin:0 auto}",
    ".sheet+.sheet{page-break-before:always;margin-top:14px}",
    ".inv-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:13px;border-bottom:2px solid #0F3168}",
    ".inv-brand{display:flex;gap:10px;align-items:center}",
    ".inv-logo{width:42px;height:42px;display:grid;place-items:center}",
    ".inv-logo img,.inv-logo .inv-logo-img{width:42px;height:42px;object-fit:contain;display:block}",
    ".inv-brand b{display:block;font-size:15px;color:#0F3168}",
    ".inv-brand span{display:block;font-size:11px;color:#7D8FA8;margin-top:1px}",
    ".inv-title{text-align:end}",
    ".inv-title h2{margin:0 0 7px;font-size:19px;color:#0F3168}",
    ".inv-code{display:inline-flex;align-items:center;gap:8px;background:#E6F0FF;border:1px solid #C9DCFF;border-radius:10px;padding:5px 10px;font-size:10.5px;font-weight:700;color:#12305F}",
    ".inv-code b{font-size:13.5px;color:#0A4FCB}",
    ".inv-blocks{display:grid;gap:9px;margin:14px 0}",
    ".inv-block{background:#F8FAFC;border:1px solid #E6EDF7;border-radius:12px;padding:8px 10px;text-align:center}",
    ".inv-block span{display:block;font-size:10px;font-weight:700;color:#7D8FA8}",
    ".inv-block b{display:block;font-size:12.5px;color:#0F3168;margin-top:3px}",
    ".inv-block.hl{background:#0F3168;border-color:#0F3168}",
    ".inv-block.hl span{color:rgba(255,255,255,.92)}",
    ".inv-block.hl b{color:#fff}",
    ".inv-table{width:100%;border-collapse:collapse;font-size:11px}",
    ".inv-table th{background:#EAF2FF;color:#12305F;font-size:10.5px;font-weight:800;padding:8px 6px;border:1px solid #DCE8FF;text-align:start;white-space:nowrap}",
    ".inv-table td{padding:8px 6px;border:1px solid #E6EDF7;vertical-align:middle;white-space:nowrap;color:#17395F}",
    ".inv-table td.nm{white-space:normal;font-weight:800;color:#0F3168}",
    ".inv-table td.min-low{color:#B91C1C;font-weight:800}",
    ".inv-table td.min-ok{color:#047857;font-weight:700}",
    ".inv-table td.min-none{color:#94A3B8}",
    ".inv-table tbody tr:nth-child(even) td{background:#FAFCFF}",
    ".inv-table tr{break-inside:avoid;page-break-inside:avoid}",
    ".inv-table thead{display:table-header-group}",
    ".c{text-align:center}",
    ".n{font-variant-numeric:tabular-nums}",
    ".b{font-weight:800;color:#0F3168}",
    ".inv-total{display:flex;justify-content:space-between;align-items:center;background:#0F3168;color:#fff;border-radius:12px;padding:10px 14px;margin-top:12px;font-size:12.5px;font-weight:800}",
    ".inv-total b{font-size:15px;color:#fff}",
    ".inv-note{display:flex;gap:6px;margin:10px 0 0;font-size:11px;color:#7D8FA8}",
    ".inv-note b{color:#0F3168}",
    ".inv-sign{display:flex;gap:34px;margin-top:26px;font-size:10.5px;color:#7D8FA8}",
    ".inv-sign>div{flex:1;border-top:1px dashed #B8C2D3;padding-top:7px;text-align:center}",
    ".inv-foot{margin-top:14px;padding-top:10px;border-top:1px dashed #CFE0FF;font-size:10px;color:#7D8FA8;text-align:center}",
    ".inv-group{margin-top:12px}",
    ".inv-group:first-child{margin-top:0}",
    ".inv-group-title{background:#EAF2FF;border:1px solid #DCE8FF;border-radius:10px;padding:6px 10px;font-size:11.5px;font-weight:800;color:#12305F;margin-bottom:6px}",
    ".inv-group .inv-table{margin:0}",
    /* الورق: أي خانة أو شريط غامق بيتطبع بخلفية بيضا وكلام أسود وحدود كحلي،
       عشان لو الطابعة مش بتطبع الخلفيات الكلام يفضل مقروء */
    "@media print{body{background:#fff}.sheet{border:0;border-radius:0;padding:0;margin:0}.sheet+.sheet{margin-top:0}" +
      ".inv-block.hl{background:#fff!important;border:1px solid #0F3168!important}" +
      ".inv-block.hl span{color:#1F2937!important}" +
      ".inv-block.hl b{color:#000!important}" +
      ".inv-total{background:#fff!important;color:#000!important;border:2px solid #0F3168!important}" +
      ".inv-total b{color:#000!important}" +
      ".inv-table th{background:#fff!important;color:#000!important;border:1px solid #0F3168!important}" +
      ".inv-table td{color:#000!important}" +
      ".inv-block{background:#fff!important;border:1px solid #C7D2E4!important}" +
      ".inv-block span{color:#374151!important}" +
      ".inv-block b{color:#000!important}" +
      "}"
  ].join("");

  function css(landscape) {
    return "@page{size:A4" + (landscape ? " landscape" : "") + ";margin:9mm}" + BASE;
  }

  /* اللوجو بيتحول مرة واحدة لـdata URI ويتحط جوه الورقة نفسها:
     كده بيطلع في الطباعة وفي الـPDF مهما كان النت أو المسار */
  var LOGO_URI = "";
  function primeLogo() {
    if (LOGO_URI) return Promise.resolve(LOGO_URI);
    return fetch("logo-mark.png", { cache: "force-cache" })
      .then(function (r) { if (!r.ok) throw new Error("logo " + r.status); return r.blob(); })
      .then(function (b) {
        return new Promise(function (res) {
          var f = new FileReader();
          f.onload = function () { LOGO_URI = String(f.result || ""); res(LOGO_URI); };
          f.onerror = function () { res(""); };
          f.readAsDataURL(b);
        });
      })
      .catch(function () { return ""; });
  }
  /* الخطوط جوه ورقة الطباعة نفسها: الإطار بيتكتب لوحده فمش شايف @font-face بتاع الموقع،
     ومن غيرها الموبايل بيطبع بخط تاني (وأحياناً بيعكس العربي) */
  var FONT_CSS = "";
  var FONT_P = null;
  function primeFonts() {
    if (FONT_P) return FONT_P;
    var fams = [[400, "almarai-400-arabic.woff2"], [700, "almarai-700-arabic.woff2"], [800, "almarai-800-arabic.woff2"]];
    FONT_P = Promise.all(fams.map(function (f) {
      return fetch(f[1], { cache: "force-cache" })
        .then(function (r) { if (!r.ok) throw new Error("font " + r.status); return r.blob(); })
        .then(function (b) {
          return new Promise(function (res) {
            var fr = new FileReader();
            fr.onload = function () {
              res("@font-face{font-family:'Almarai';font-weight:" + f[0] + ";font-style:normal;font-display:block;src:url(" + fr.result + ") format('woff2')}");
            };
            fr.onerror = function () { res(""); };
            fr.readAsDataURL(b);
          });
        })
        .catch(function () { return ""; });
    })).then(function (parts) { FONT_CSS = parts.join(""); return FONT_CSS; });
    return FONT_P;
  }

  function logoImg() {
    return '<img class="inv-logo-img" src="' + (LOGO_URI || "logo-mark.png") + '" width="42" height="42" alt="" ' +
      'style="width:42px;height:42px;object-fit:contain;display:block">';
  }
  function head(o) {
    return '<div class="inv-top"><div class="inv-brand"><div class="inv-logo">' + (o.logo || logoImg()) + "</div>" +
      "<div><b>" + (o.org || "") + "</b><span>" + (o.sub || "") + "</span></div></div>" +
      '<div class="inv-title"><h2>' + (o.title || "") + "</h2>" +
      (o.code ? '<div class="inv-code"><span>' + (o.codeLabel || "كود") + "</span><b>" + o.code + "</b></div>" : "") +
      "</div></div>";
  }

  function blocks(o) {
    if (!o.blocks || !o.blocks.length) return "";
    return '<div class="inv-blocks" style="grid-template-columns:repeat(' + o.blocks.length + ',minmax(0,1fr))">' +
      o.blocks.map(function (b) {
        return '<div class="inv-block' + (b[2] ? " hl" : "") + '"><span>' + b[0] + "</span><b>" + b[1] + "</b></div>";
      }).join("") + "</div>";
  }

  function sign(o) {
    if (!o.sign || !o.sign.length) return "";
    return '<div class="inv-sign">' + o.sign.map(function (s) { return "<div>" + s + "</div>"; }).join("") + "</div>";
  }

  function table(o, rows) {
    return '<table class="inv-table"><thead><tr>' + (o.cols || []).map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr></thead>" +
      "<tbody>" + rows.join("") + "</tbody></table>";
  }

  function build(o) {
    var per = o.perPage || 18;
    var rows = o.rows || [];
    var pages = [];
    var grouped = false;
    if (o.groups && o.groups.length) {
      var tot = o.groups.reduce(function (s, g) { return s + g.rows.length; }, 0);
      if (tot <= per) { pages = [null]; grouped = true; }
    }
    if (!pages.length) {
      for (var i = 0; i < rows.length; i += per) pages.push(rows.slice(i, i + per));
    }
    if (!pages.length) pages = [[]];
    var n = pages.length;
    return pages.map(function (pr, pi) {
      var last = pi === n - 1;
      var body = (grouped && pr === null)
        ? o.groups.map(function (g) {
            return '<div class="inv-group"><div class="inv-group-title">' + g.title + "</div>" + table(o, g.rows) + "</div>";
          }).join("")
        : table(o, pr);
      return '<div class="sheet">' + head(o) + (pi === 0 ? blocks(o) : "") +
        (pi === 0 && o.note ? '<div class="inv-note"><span>ملاحظة:</span><b>' + o.note + "</b></div>" : "") +
        body +
        (last && o.total ? '<div class="inv-total"><span>الإجمالي</span><b>' + o.total + "</b></div>" : "") +
        (last ? sign(o) : "") +
        '<div class="inv-foot">' + (o.footLine || "") + " · صفحة " + (pi + 1) + " من " + n + "</div></div>";
    }).join("");
  }

  /* الطباعة الحقيقية: بنطبع الورقة لوحدها في إطار مخفي، من غير أي حاجة من الشاشة */
  function realPrint(o) {
    var go = function () { realPrintNow(o); };
    primeFonts().then(go).catch(go);
  }
  /* الإطار اللي بيتطبع لازم يتخطّط بعرض ورقة A4 نفسه (210مم − هوامش 9مم = 192مم).
     زمان كان بيتعمل بعرض صفر، فالجدول جوه الإطار كان بيتزنق في ~567px وكل اسم صنف
     كان بيلفّ 3-5 سطور — وده اللي كان بيطلع على الورق مختلف عن المعاينة. */
  function frameCss() {
    /* نفس مقاسات الطباعة على شاشة الإطار: كده اللي بيتطبع = اللي اتخطّط */
    return "@media screen{html,body{background:#fff!important;overflow:hidden!important}" +
      ".sheet{border:0!important;border-radius:0!important;padding:0!important;margin:0!important;box-shadow:none!important}" +
      ".sheet+.sheet{margin-top:0!important}}";
  }
  function realPrintNow(o) {
    var html = window.PS.html(o).replace("</head>", "<style>" + frameCss() + "</style></head>");
    var land = !!o.landscape;
    var pw = land ? "279mm" : "192mm";
    var ph = land ? "192mm" : "279mm";
    var fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;left:-10000px;top:0;width:" + pw + ";height:" + ph + ";border:0;opacity:0";
    document.body.appendChild(fr);
    var printed = false;
    var go = function () {
      if (printed) return;
      printed = true;
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {}
      setTimeout(function () { fr.remove(); }, 60000);
    };
    fr.onload = function () {
      /* بنستنى الخط يتحمّل جوه الإطار قبل الطباعة: لو طبع قبل كده بيطلع بخط تاني أعرض */
      try { fr.contentWindow.document.fonts.ready.then(go).catch(go); } catch (e) { go(); }
      setTimeout(go, 1500);
    };
    var d = fr.contentWindow.document;
    d.open(); d.write(html); d.close();
  }

  /* معاينة الطباعة: الورقة زي ما هي هتطلع، صفحة صفحة، وبعدها بس يدوس «طباعة» */
  function preview(o) {
    var old = document.getElementById("ps-preview");
    if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.id = "ps-preview";
    wrap.className = "ps-preview";
    wrap.innerHTML =
      '<div class="ps-bar">' +
        '<div class="ps-bar-ttl"><b>معاينة الطباعة</b><span>دي الورقة اللي هتطلع بالظبط · ' + (o.title || "") + "</span></div>" +
        '<span class="ps-bar-sp"></span>' +
        '<button type="button" class="ps-btn primary" data-ps="do">طباعة</button>' +
        '<button type="button" class="ps-btn ghost" data-ps="close">رجوع</button>' +
      "</div>" +
      '<div class="ps-pages"><style>' + css(o.landscape) + "</style>" + build(o) + "</div>";
    document.body.appendChild(wrap);
    document.documentElement.style.overflow = "hidden";
    function close() { wrap.remove(); document.documentElement.style.overflow = ""; }
    wrap.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-ps]") : null;
      if (!t) return;
      var a = t.getAttribute("data-ps");
      if (a === "do") { realPrint(o); }
      else if (a === "close") { close(); }
    });
  }

  window.PS = {
    css: css,
    body: build,
    html: function (o) {
      return "<!doctype html><html dir='rtl' lang='ar'><head><meta charset='utf-8'><title>" + (o.docTitle || o.title || "") +
        "</title><style>" + FONT_CSS + css(o.landscape) + "</style></head><body>" + build(o) + "</body></html>";
    },
    print: function (o) { preview(o); },
    preview: preview,
    printNow: realPrint,
    logoImg: logoImg,
    logo: function () { return LOGO_URI || logoImg(); },
    logoData: function () { return LOGO_URI; },
    fonts: primeFonts,
    fontCss: function () { return FONT_CSS; },
    logoPromise: primeLogo
  };
  try { primeLogo(); } catch (e) {}
  try { primeFonts(); } catch (e) {}
})();
