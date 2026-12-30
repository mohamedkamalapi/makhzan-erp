/* doc-xlsx.js — «تصدير شيت إكسل» على صفحة المستند:
   بيقرا الورقة اللي على الشاشة نفسها (نفس الأعمدة والكلام والألوان) ويكتبها .xlsx
   بنفس الترتيب، والخلفيات بتتحط كتلوين خلية (مش لون خط). */
(function () {
  "use strict";

  /* ---------------- أدوات ---------------- */
  function rgbHex(v) {
    var m = /rgba?\(([^)]+)\)/.exec(String(v || ""));
    if (!m) return null;
    var p = m[1].split(",").map(function (x) { return parseFloat(x); });
    if (p.length > 3 && !(p[3] > 0.05)) return null;
    if (p.length === 3) p.push(1);
    if (!(p[3] > 0.05)) return null;
    return "FF" + [p[0], p[1], p[2]].map(function (n) {
      var h = Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase();
      return h.length < 2 ? "0" + h : h;
    }).join("");
  }
  /* الأرقام لازم تطلع إنجليزي 0-9 مهما كان مصدرها */
  function latinDigits(v) {
    return String(v == null ? "" : v).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function xmlEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/\u0000/g, "");
  }
  function colName(n) {
    var s = "";
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  /* ---------------- أنماط ديناميكية ---------------- */
  function Styles() { this.fills = []; this.fonts = []; this.borders = []; this.xfs = []; }
  Styles.prototype.fillId = function (rgb) {
    if (!rgb) return 0;
    var i = this.fills.indexOf(rgb);
    if (i < 0) { this.fills.push(rgb); i = this.fills.length - 1; }
    return i + 2;
  };
  Styles.prototype.fontId = function (f) {
    var key = [f.bold ? 1 : 0, f.size || 11, f.color || "FF1F2937", f.family || "Calibri"].join("|");
    for (var i = 0; i < this.fonts.length; i++) if (this.fonts[i].key === key) return i;
    this.fonts.push({ key: key, bold: !!f.bold, size: f.size || 11, color: f.color || "FF1F2937" });
    return this.fonts.length - 1;
  };
  Styles.prototype.borderId = function (color) {
    if (!color) return 0;
    var i = this.borders.indexOf(color);
    if (i < 0) { this.borders.push(color); i = this.borders.length - 1; }
    return i + 1;
  };
  Styles.prototype.xf = function (o) {
    var f = this.fontId({ bold: o.bold, size: o.size, color: o.color });
    var nf = 164; /* كل الخلايا على صيغة en-US مقفولة عشان الأرقام تطلع لاتيني دايمًا */
    var fl = this.fillId(o.fill);
    var b = this.borderId(o.border);
    var al = o.align || "right";
    var wrap = o.wrap === false ? 0 : 1;
    var key = [f, fl, b, al, wrap, nf].join("|");
    for (var i = 0; i < this.xfs.length; i++) if (this.xfs[i].key === key) return i + 1;
    this.xfs.push({ key: key, f: f, fl: fl, b: b, al: al, wrap: wrap, nf: nf });
    /* +1 لأن أول xf في الملف هو الافتراضي (s="0") */
    return this.xfs.length;
  };
  Styles.prototype.xml = function () {
    var fills = '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      this.fills.map(function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join("");
    var fonts = this.fonts.map(function (f) {
      return "<font>" + (f.bold ? "<b/>" : "") + '<sz val="' + f.size + '"/><color rgb="' + f.color + '"/><name val="Calibri"/></font>';
    }).join("");
    var borders = '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      this.borders.map(function (c) {
        return '<border><left style="thin"><color rgb="' + c + '"/></left><right style="thin"><color rgb="' + c + '"/></right>' +
          '<top style="thin"><color rgb="' + c + '"/></top><bottom style="thin"><color rgb="' + c + '"/></bottom><diagonal/></border>';
      }).join("");
    var xfs = '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + this.xfs.map(function (x) {
      return '<xf numFmtId="' + (x.nf || 0) + '" fontId="' + x.f + '" fillId="' + x.fl + '" borderId="' + x.b + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1">' +
        '<alignment horizontal="' + x.al + '" vertical="center" wrapText="' + (x.wrap ? 1 : 0) + '" readingOrder="2"/></xf>';
    }).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="@"/></numFmts>' +
      '<fonts count="' + (this.fonts.length || 1) + '">' + (fonts || '<font><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font>') + "</fonts>" +
      '<fills count="' + (this.fills.length + 2) + '">' + fills + "</fills>" +
      '<borders count="' + (this.borders.length + 1) + '">' + borders + "</borders>" +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + (this.xfs.length + 1) + '">' + xfs + "</cellXfs>" +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>";
  };

  /* ---------------- ZIP ---------------- */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function enc(s) { return new TextEncoder().encode(s); }
  function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  function u16(n) { return [n & 255, (n >>> 8) & 255]; }
  function deflate(u8) {
    return new Promise(function (res) {
      if (typeof CompressionStream === "undefined") return res(null);
      try {
        var cs = new CompressionStream("deflate-raw"), w = cs.writable.getWriter();
        w.write(u8); w.close();
        new Response(cs.readable).arrayBuffer().then(function (b) { res(new Uint8Array(b)); }).catch(function () { res(null); });
      } catch (e) { res(null); }
    });
  }
  async function zip(files) {
    var parts = [], central = [], offset = 0;
    for (var i = 0; i < files.length; i++) {
      var name = enc(files[i].name), data = files[i].data, comp = await deflate(data);
      var method = comp ? 8 : 0, body = comp || data, crc = crc32(data);
      var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(0), u16(0), u32(crc), u32(body.length), u32(data.length), u16(name.length), u16(0));
      var local = new Uint8Array(head.length + name.length + body.length);
      local.set(head, 0); local.set(name, head.length); local.set(body, head.length + name.length);
      parts.push(local);
      central.push({ name: name, crc: crc, csize: body.length, usize: data.length, method: method, offset: offset });
      offset += local.length;
    }
    var cdSize = 0;
    central.forEach(function (c) { cdSize += 46 + c.name.length; });
    var cd = new Uint8Array(cdSize), p = 0;
    central.forEach(function (c) {
      var h = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(c.method), u16(0), u16(0), u32(c.crc), u32(c.csize), u32(c.usize), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      cd.set(h, p); cd.set(c.name, p + h.length); p += h.length + c.name.length;
    });
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(offset), u16(0)));
    return new Blob(parts.concat([cd, end]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  /* ---------------- بناء الورقة ---------------- */
  var GREEN = "FF0F9D58", NAVY = "FF0F3168", LINE = "FFC9D8EF", ZEBRA = "FFF6FAF8", GREEN_SOFT = "FFE6F4EA";
  function buildSheet(grid, styles, widths, freezeRows, hasLogo) {
    var rowsXml = grid.map(function (row, ri) {
      var h = row.h ? ' ht="' + row.h + '" customHeight="1"' : "";
      var cells = row.cells.map(function (c, ci) {
        if (!c || (c.v === "" && !c.s)) return "";
        var ref = colName(ci + 1) + (ri + 1);
        var s = c.s ? ' s="' + c.s + '"' : "";
        if (c.v === "" || c.v == null) return '<c r="' + ref + '"' + s + "/>";
        if (c.n) return '<c r="' + ref + '"' + s + "><v>" + c.v + "</v></c>";
        return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(c.v) + "</t></is></c>";
      }).join("");
      return '<row r="' + (ri + 1) + '"' + h + ">" + cells + "</row>";
    }).join("");
    var colsXml = "<cols>" + widths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join("") + "</cols>";
    var merges = [];
    grid.forEach(function (row, ri) {
      row.cells.forEach(function (c, ci) {
        if (c && c.span && c.span > 1) merges.push([ri + 1, ci + 1, ri + 1, ci + c.span]);
      });
    });
    var mergeXml = merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(function (m) {
      return '<mergeCell ref="' + colName(m[1]) + m[0] + ":" + colName(m[3]) + m[2] + '"/>';
    }).join("") + "</mergeCells>" : "";
    var pane = freezeRows ? '<pane ySplit="' + freezeRows + '" topLeftCell="A' + (freezeRows + 1) + '" activePane="bottomLeft" state="frozen"/>' : "";
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><tabColor rgb="' + GREEN + '"/><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0">' + pane + "</sheetView></sheetViews>" +
      '<sheetFormatPr defaultRowHeight="15"/>' + colsXml +
      "<sheetData>" + rowsXml + "</sheetData>" + mergeXml +
      '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>' +
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '<ignoredErrors><ignoredError sqref="A1:Z400" numberStoredAsText="1"/></ignoredErrors>' +
      (hasLogo ? '<drawing r:id="rId1"/>' : "") +
      "</worksheet>";
  }

  function workbookXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="المستند" sheetId="1" r:id="rId1"/></sheets></workbook>';
  }
  function contentTypes(withLogo) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      (withLogo ? '<Default Extension="png" ContentType="image/png"/>' : "") +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      (withLogo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : "") +
      "</Types>";
  }
  function rootRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>";
  }
  function wbRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      "</Relationships>";
  }

  /* ---------------- اللوجو ---------------- */
  function drawingXml() {
    var emu = 400050; /* 42px */
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      "<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>" +
      '<xdr:ext cx="' + emu + '" cy="' + emu + '"/>' +
      "<xdr:pic><xdr:nvPicPr><xdr:cNvPr id=\"2\" name=\"logo\"/><xdr:cNvPicPr><a:picLocks noChangeAspect=\"1\"/></xdr:cNvPicPr></xdr:nvPicPr>" +
      '<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
      '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + emu + '" cy="' + emu + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>' +
      "</xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>";
  }
  function drawingRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>' +
      "</Relationships>";
  }
  function sheetRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
      "</Relationships>";
  }
  function logoBytes(src) {
    if (!src) return Promise.resolve(null);
    try {
      if (/^data:/.test(src)) {
        var b64 = src.split(",")[1] || "";
        var bin = atob(b64), u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return Promise.resolve(u8);
      }
      return fetch(src, { cache: "force-cache" }).then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (b) { return b ? new Uint8Array(b) : null; }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  /* ---------------- قراءة الورقة من الشاشة ---------------- */
  function collect() {
    var sheet = document.querySelector(".doc-screen .sheet");
    if (!sheet) return null;
    var st = new Styles();
    var BD = LINE; /* حدود خفيفة زي الشيت الأخضر */
    function xf(o) { return st.xf({ bold: !!o.bold, size: o.size || 10, color: o.color || "FF1F2937", align: o.align || "center", fill: o.fill || null, border: o.border === undefined ? BD : o.border }); }

    var ths = [].slice.call(sheet.querySelectorAll(".inv-table thead th"));
    var n = Math.max(ths.length, 6);
    var widths = ths.map(function (t) { return Math.max(8, Math.round(t.getBoundingClientRect().width / 7 * 10) / 10); });
    while (widths.length < n) widths.push(10);

    var grid = [];
    function blankRow(h) { var cells = []; for (var i = 0; i < n; i++) cells.push({ v: "", s: 0 }); return { cells: cells, h: h || 0 }; }
    function put(row, col, v, style, span) {
      /* كل خلية نص لاتيني: الباركود بيفضل زي ما هو (100010) من غير فواصل ولا صفر زيادة،
         والأرقام مابتتقلبش عربي في أي برنامج لأن الخلية نص مش رقم */
      var txt = latinDigits(v);
      row.cells[col] = { v: txt, s: style, span: span || 0 };
    }
    function putText(row, col, v, style, span) { row.cells[col] = { v: latinDigits(v), s: style, span: span || 0 }; }

    var brandB = sheet.querySelector(".inv-brand b");
    var brandS = sheet.querySelector(".inv-brand span");
    var title = sheet.querySelector(".inv-title h2");
    var codeEl = sheet.querySelector(".inv-code");
    var logoEl = sheet.querySelector(".inv-logo img");

    /* سطر 1: شريط كحلي زي الشيت الأخضر · اسم الشركة + وصفها */
    var org = ((brandB ? brandB.textContent.trim() : "") + " · " + (brandS ? brandS.textContent.trim() : "")).replace(/\s+/g, " ").trim();
    var r1 = blankRow(20);
    put(r1, 0, org, xf({ bold: true, size: 10, color: "FFFFFFFF", fill: NAVY, border: null, align: "center" }), n);
    grid.push(r1);

    /* سطر 2: عنوان المستند أخضر كبير + الكود */
    var codeTxt = "";
    if (codeEl) {
      var cSp = codeEl.querySelector("span"), cB = codeEl.querySelector("b");
      codeTxt = cSp && cB ? (cSp.textContent.trim() + " " + cB.textContent.trim()) : codeEl.textContent.replace(/\s+/g, " ").trim();
    }
    var codeNo = codeEl && codeEl.querySelector("b") ? codeEl.querySelector("b").textContent.trim() : codeTxt;
    var docTitle = (title ? title.textContent.trim() : "") + (codeNo ? " · " + codeNo : "");
    var r2 = blankRow(26);
    put(r2, 0, docTitle, xf({ bold: true, size: 16, color: GREEN, border: null, align: "center" }), n);
    grid.push(r2);
    grid.push(blankRow(6));

    /* خانات الرأس: عنوان + قيمة، بحدود خفيفة على أبيض زي الشيت الأخضر */
    var blocks = [].slice.call(sheet.querySelectorAll(".inv-block"));
    if (blocks.length) {
      var labRow = blankRow(30), valRow = blankRow(30), used = 0;
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0);
      var perTarget = totalW / blocks.length;
      blocks.forEach(function (b, i) {
        var remain = blocks.length - i - 1;
        var start = used, wsum = 0;
        while (used < n - remain) { wsum += widths[used]; used++; if (wsum >= perTarget - 0.01) break; }
        var span = used - start;
        if (span < 1) { span = 1; used = start + 1; }
        var lab = b.querySelector("span"), val = b.querySelector("b");
        put(labRow, start, lab ? lab.textContent.trim() : "", xf({ bold: true, size: 9, color: NAVY, align: "center" }), span);
        put(valRow, start, val ? val.textContent.trim() : "", xf({ bold: true, size: 11, color: "FF1F2937", align: "center" }), span);
      });
      grid.push(labRow); grid.push(valRow); grid.push(blankRow(6));
    }

    /* رأس الجدول: أخضر + كلام أبيض زي الشيت الأخضر */
    var headRow = blankRow(26);
    ths.forEach(function (t, i) { put(headRow, i, t.textContent.trim(), xf({ bold: true, size: 10, color: "FFFFFFFF", fill: GREEN, align: "center" })); });
    grid.push(headRow);
    var freeze = grid.length;

    /* صفوف الأصناف: حدود خفيفة + تظليل بالتبادل */
    var trs = [].slice.call(sheet.querySelectorAll(".inv-table tbody tr"));
    trs.forEach(function (tr, ri) {
      var row = blankRow(18);
      var zebra = ri % 2 === 1 ? ZEBRA : null;
      [].slice.call(tr.children).forEach(function (td, i) {
        if (i >= n) return;
        var nm = td.classList.contains("nm");
        put(row, i, td.textContent.replace(/\s+/g, " ").trim(), xf({ bold: nm, size: 9, color: "FF1F2937", fill: zebra, align: nm ? "right" : "center" }));
      });
      grid.push(row);
    });

    /* الإجمالي: شريط كحلي زي الشيت الأخضر */
    var tot = sheet.querySelector(".inv-total");
    if (tot) {
      var tLabel = tot.querySelector("span") || tot;
      var tVal = tot.querySelector("b");
      var tRow = blankRow(24);
      put(tRow, 0, (tLabel.textContent || "").trim(), xf({ bold: true, size: 11, color: "FFFFFFFF", fill: NAVY, border: null, align: "center" }), Math.max(1, n - 2));
      put(tRow, Math.max(1, n - 2), tVal ? tVal.textContent.trim() : "", xf({ bold: true, size: 11, color: "FFFFFFFF", fill: NAVY, border: null, align: "center" }), 2);
      grid.push(tRow);
    }

    /* الملاحظة */
    var note = sheet.querySelector(".inv-note");
    if (note) {
      var nb = note.querySelector("b");
      var noteTxt = note.textContent.replace(/\s+/g, " ").trim();
      if (nb) {
        var lab = nb.textContent.replace(/\s+/g, " ").trim();
        var rest = noteTxt.replace(lab, "").trim();
        noteTxt = rest ? (lab + " " + rest) : lab;
      }
      var nRow = blankRow(20);
      put(nRow, 0, noteTxt, xf({ bold: false, size: 10, color: "FF374151", border: null, align: "right" }), n);
      grid.push(nRow);
    }

    /* التوقيعات */
    var signs = [].slice.call(sheet.querySelectorAll(".inv-sign > div"));
    if (signs.length) {
      grid.push(blankRow(8));
      var sRow = blankRow(20);
      var spanEach = Math.max(1, Math.floor(n / signs.length));
      signs.forEach(function (d, i) {
        var span = (i === signs.length - 1) ? (n - i * spanEach) : spanEach;
        put(sRow, i * spanEach, d.textContent.trim(), xf({ bold: false, size: 9, color: "FF7D8FA8", border: null, align: "center" }), span);
      });
      grid.push(sRow);
    }

    /* سطر التذييل */
    var foot = sheet.querySelector(".inv-foot");
    if (foot) {
      var fRow = blankRow(16);
      put(fRow, 0, foot.textContent.replace(/\s+/g, " ").trim(), xf({ bold: false, size: 8, color: "FF7D8FA8", border: null, align: "center" }), n);
      grid.push(fRow);
    }

    var logoSrc = logoEl ? (logoEl.getAttribute("src") || "") : "";
    /* اسم الملف: كود المستند الأول وبعده الفرع/الجهة اللي الحركة رايحة لها */
    var branch = "", whName = "";
    blocks.forEach(function (b) {
      var lb = b.querySelector("span"), vb = b.querySelector("b");
      var lab = lb ? lb.textContent.replace(/\s+/g, " ").trim() : "";
      var val = vb ? vb.textContent.replace(/\s+/g, " ").trim() : "";
      if (!val) return;
      if (lab === "إلى" || lab === "الى" || lab === "العميل" || lab === "المورد") { if (!branch) branch = val; }
      else if (!whName && (lab === "من المخازن" || lab === "المخزن" || lab === "من المخزن")) whName = val;
    });
    if (!branch) branch = whName;
    var name = (codeNo ? (codeNo + (branch ? " " + branch : "")) : (title ? title.textContent.trim() : "مستند"));
    return { grid: grid, styles: st, widths: widths, freeze: freeze, name: name || "مستند", logo: logoSrc };
  }

  /* ---------------- التصدير ---------------- */
  async function exportCurrent() {
    var d = collect();
    if (!d) { if (window.App && App.toast) App.toast("افتح المستند الأول", "err"); return; }
    var logo = await logoBytes(d.logo);
    var files = [
      { name: "[Content_Types].xml", data: enc(contentTypes(!!logo)) },
      { name: "_rels/.rels", data: enc(rootRels()) },
      { name: "xl/workbook.xml", data: enc(workbookXml()) },
      { name: "xl/_rels/workbook.xml.rels", data: enc(wbRels()) },
      { name: "xl/styles.xml", data: enc(d.styles.xml()) },
      { name: "xl/worksheets/sheet1.xml", data: enc(buildSheet(d.grid, d.styles, d.widths, d.freeze, !!logo)) }
    ];
    if (logo) {
      files.push({ name: "xl/worksheets/_rels/sheet1.xml.rels", data: enc(sheetRels()) });
      files.push({ name: "xl/drawings/drawing1.xml", data: enc(drawingXml()) });
      files.push({ name: "xl/drawings/_rels/drawing1.xml.rels", data: enc(drawingRels()) });
      files.push({ name: "xl/media/image1.png", data: logo });
    }
    var blob = await zip(files);
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = d.name.replace(/[\\/:*?"<>|]+/g, "-") + ".xlsx";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    if (window.App && App.toast) App.toast("تم تنزيل شيت الإكسل", "ok");
    return d.name;
  }

  /* ---------------- الزرار جنب «طباعة» ---------------- */
  var ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-inline-end:5px"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>';
  function ensureButton() {
    if (!/^#\/doc\//.test(location.hash)) return;
    var printLink = document.querySelector('.page-actions a[href^="#/print/doc/"]');
    if (!printLink) return;
    if (document.getElementById("doc-xlsx-btn")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.id = "doc-xlsx-btn";
    b.className = "btn ok";
    b.innerHTML = ICON + "تصدير شيت إكسل";
    b.addEventListener("click", function (ev) {
      ev.preventDefault();
      b.disabled = true;
      Promise.resolve(exportCurrent()).catch(function (e) {
        if (window.App && App.toast) App.toast("مش قادر أصدّر: " + e.message, "err");
      }).then(function () { setTimeout(function () { b.disabled = false; }, 800); });
    });
    printLink.insertAdjacentElement("afterend", b);
  }

  function hook() {
    try {
      if (window.App && typeof App.render === "function" && !App.__docXlsxHooked) {
        var orig = App.render;
        App.render = function () {
          var r = orig.apply(this, arguments);
          try { ensureButton(); } catch (e) {}
          return r;
        };
        App.__docXlsxHooked = true;
      }
    } catch (e) {}
    try { ensureButton(); } catch (e) {}
  }
  window.addEventListener("hashchange", function () { setTimeout(hook, 30); setTimeout(hook, 300); });
  document.addEventListener("DOMContentLoaded", function () { setTimeout(hook, 60); });
  setTimeout(hook, 300);
  setTimeout(hook, 900);
  /* الزرار لازم يظهر مهما اتعملت الصفحة من جديد (لينك مباشر أو بعد تحديث) */
  setInterval(function () { try { ensureButton(); } catch (e) {} }, 500);

  window.DocXLSX = { export: exportCurrent, collect: collect };
})();
