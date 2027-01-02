/* products-xlsx.js — «بيان منتجات»: شيت إكسل جاهز للإرسال بنفس شكل الورقة المعتمدة.
   بيتبني من الأصناف المفلترة اللي على الشاشة: باركود · اسم · كمية (فاضية) · انتهاء · تنبيه ·
   كرتونة · علبة · قطعة، والكرتونة/العلبة/القطعة بمعادلات من مقاس التعبئة، والشيت محمي ما عدا الكمية. */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function colName(n) { var s = ""; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  /* ---------- zip ---------- */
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
    for (var j = 0; j < central.length; j++) cdSize += 46 + central[j].name.length;
    var cd = new Uint8Array(cdSize), p = 0;
    central.forEach(function (c) {
      var h = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(c.method), u16(0), u16(0), u32(c.crc), u32(c.csize), u32(c.usize), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
      cd.set(new Uint8Array(h), p); p += h.length;
      cd.set(c.name, p); p += c.name.length;
    });
    var end = [].concat(u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(offset), u16(0));
    var out = new Uint8Array(offset + cdSize + end.length);
    var at = 0;
    parts.forEach(function (x) { out.set(x, at); at += x.length; });
    out.set(cd, at); at += cdSize;
    out.set(new Uint8Array(end), at);
    return out;
  }

  /* ---------- styles ----------
     fonts: 0 عادي · 1 أبيض عريض 11 · 2 عنوان 15 · 3 رمادي 10 · 4 كحلي عريض 10 · 5 كحلي عريض 11 · 6 أبيض عريض 12
     fills: 2 أخضر النظام · 3 أخضر فاتح · 4 تبادل خفيف · 5 أبيض
     borders: 1 رفيع · 2 إطار خارجي أعرض + رفيع فوق/تحت · 3 أعلى تخين · 4 أسفل تخين */
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="7">' +
    '<font><sz val="10"/><color rgb="FF17395F"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="18"/><color rgb="FF0F3168"/><name val="Calibri"/></font>' +
    '<font><sz val="10"/><color rgb="FF7D8FA8"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FF0F3168"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF0F3168"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F9D58"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8F7EF"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF6FAF8"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="5">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFC9D8EF"/></left><right style="thin"><color rgb="FFC9D8EF"/></right><top style="thin"><color rgb="FFC9D8EF"/></top><bottom style="thin"><color rgb="FFC9D8EF"/></bottom><diagonal/></border>' +
    '<border><left style="medium"><color rgb="FF0F9D58"/></left><right style="medium"><color rgb="FF0F9D58"/></right><top style="thin"><color rgb="FFC9D8EF"/></top><bottom style="thin"><color rgb="FFC9D8EF"/></bottom><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFC9D8EF"/></left><right style="thin"><color rgb="FFC9D8EF"/></right><top style="medium"><color rgb="FF0F9D58"/></top><bottom style="thin"><color rgb="FFC9D8EF"/></bottom><diagonal/></border>' +
    '<border><left style="medium"><color rgb="FF0F9D58"/></left><right style="medium"><color rgb="FF0F9D58"/></right><top style="thin"><color rgb="FFC9D8EF"/></top><bottom style="medium"><color rgb="FF0F9D58"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="16">' +
    /* 0  */ '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    /* 1  */ '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    /* 2  */ '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    /* 3  */ '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    /* 4  */ '<xf numFmtId="0" fontId="6" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    /* 5  */ '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="right" vertical="center"/><protection locked="0"/></xf>' +
    /* 6  */ '<xf numFmtId="0" fontId="5" fillId="3" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    /* 7  */ '<xf numFmtId="0" fontId="1" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    /* 8  */ '<xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>' +
    /* 9  */ '<xf numFmtId="0" fontId="0" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    /* 10 */ '<xf numFmtId="0" fontId="0" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    /* 11 */ '<xf numFmtId="0" fontId="4" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>' +
    /* 12 */ '<xf numFmtId="0" fontId="0" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="center" vertical="center"/><protection locked="0"/></xf>' +
    /* 13 */ '<xf numFmtId="0" fontId="0" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="center" vertical="center"/><protection locked="0"/></xf>' +
    /* 14 */ '<xf numFmtId="0" fontId="4" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>' +
    /* 15 */ '<xf numFmtId="0" fontId="0" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  function cellXml(ref, c) {
    var s = c.s ? ' s="' + c.s + '"' : "";
    if (c.f) return '<c r="' + ref + '"' + s + '><f>' + esc(c.f) + '</f></c>';
    if (c.v === null || c.v === undefined || c.v === "") return '<c r="' + ref + '"' + s + '/>';
    if (c.t === "n") return '<c r="' + ref + '"' + s + '><v>' + Number(c.v) + '</v></c>';
    return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + esc(c.v) + '</t></is></c>';
  }

  function sheetXml(o) {
    var rows = o.rows.map(function (r, ri) {
      var h = r.h ? ' ht="' + r.h + '" customHeight="1"' : "";
      return '<row r="' + (ri + 1) + '"' + h + ">" + r.cells.map(function (c, ci) {
        if (!c) return "";
        return cellXml(colName(ci + 1) + (ri + 1), c);
      }).join("") + "</row>";
    }).join("");
    var cols = '<cols>' + o.cols.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + "</cols>";
    var views = '<sheetViews><sheetView rightToLeft="1" workbookViewId="0" showGridLines="0">' +
      '<pane ySplit="' + o.freeze + '" topLeftCell="A' + (o.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' +
      '<selection pane="bottomLeft" activeCell="C' + (o.freeze + 1) + '" sqref="C' + (o.freeze + 1) + '"/></sheetView></sheetViews>';
    var merges = (o.merges && o.merges.length) ? '<mergeCells count="' + o.merges.length + '">' +
      o.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join("") + "</mergeCells>" : "";
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      views + cols + "<sheetData>" + rows + "</sheetData>" +
      '<sheetProtection sheet="1" objects="1" scenarios="1" selectLockedCells="0" selectUnlockedCells="0" formatCells="1" formatColumns="1" formatRows="1" insertColumns="1" insertRows="1" deleteColumns="1" deleteRows="1" sort="1" autoFilter="1" pivotTables="1"/>' +
      merges +
      '<printOptions horizontalCentered="1"/>' +
      '<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
      (o.logo ? '<drawing r:id="rId1"/>' : "") +
      '</worksheet>';
  }

  function dataUriBytes(uri) {
    var m = String(uri || "").match(/^data:image\/png;base64,(.*)$/);
    if (!m) return null;
    try {
      var bin = atob(m[1]), u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return u8;
    } catch (e) { return null; }
  }
  function drawingXml(cx, cy) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>20000</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>10000</xdr:rowOff></xdr:from>' +
      '<xdr:ext cx="' + cx + '" cy="' + cy + '"/>' +
      '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
      '<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
      '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>' +
      '<xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
  }

  function build(o) {
    var png = dataUriBytes(o.logo);
    var sheetName = o.sheetName || "منتجات صناع السعادة";
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      (png ? '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : "") +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';
    var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + esc(sheetName) + '" sheetId="1" r:id="rId1"/></sheets>' +
      '<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\'' + esc(sheetName) + '\'!$' + o.headerRow + ':$' + o.headerRow + '</definedName></definedNames>' +
      '<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>';
    var wbr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
    var files = [
      { name: "[Content_Types].xml", data: enc(ct) },
      { name: "_rels/.rels", data: enc(rels) },
      { name: "xl/workbook.xml", data: enc(wb) },
      { name: "xl/_rels/workbook.xml.rels", data: enc(wbr) },
      { name: "xl/styles.xml", data: enc(STYLES) },
      { name: "xl/worksheets/sheet1.xml", data: enc(sheetXml(o)) }
    ];
    if (png) {
      files.push({ name: "xl/worksheets/_rels/sheet1.xml.rels", data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>') });
      files.push({ name: "xl/drawings/drawing1.xml", data: enc(drawingXml(500000, 500000)) });
      files.push({ name: "xl/drawings/_rels/drawing1.xml.rels", data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>') });
      files.push({ name: "xl/media/image1.png", data: png });
    }
    return zip(files);
  }

  function dmy(iso) {
    if (!iso) return "";
    var p = String(iso).split("-");
    return p.length === 3 ? (p[2] + "/" + p[1] + "/" + p[0]) : String(iso);
  }

  /* الأصناف بترتيب الشاشة: تصنيف تصنيف، وجوه كل تصنيف زي ما هو */
  function groupsOf(items) {
    var A = window.App, S = A.S;
    var order = (S.db.categories || []).map(function (c) { return A.catName(c); });
    var map = {}, groups = [];
    items.forEach(function (i) {
      var name = i.cat || "بدون تصنيف";
      var g = map[name];
      if (!g) { g = { name: name, items: [] }; map[name] = g; groups.push(g); }
      g.items.push(i);
    });
    /* نفس ترتيب شاشة الصادر بالظبط: الفئات بترتيب الفئات، وجوه كل فئة الأصناف بالاسم */
    groups.sort(function (a, b) {
      var ia = order.indexOf(a.name), ib = order.indexOf(b.name);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || String(a.name).localeCompare(String(b.name), "ar");
    });
    groups.forEach(function (g) {
      g.items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); });
    });
    return groups;
  }

  /* opts: {items, logo, org, title} */
  function rowsFor(o) {
    var A = window.App;
    var rows = [], merges = [];
    var now = new Date();
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var today = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear();

    /* 1-3: الهيدر */
    rows.push({ h: 46, cells: [null, { v: "جلاسبي فارما", s: 1 }, { v: "", s: 1 }, null, null, null, null, null] });
    merges.push("B1:C1");
    rows.push({ h: 18, cells: [null, { v: "منتجات صناع السعادة · اكتب الكمية بس والباقي بيتحسب لوحده", s: 2 }, { v: "", s: 2 }, null, null, null, null, null] });
    merges.push("B2:C2");
    var count = o.items.length;
    rows.push({ h: 20, cells: [{ v: "التاريخ: " + today + "  ·  عدد الأصناف: " + count, s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }, { v: "", s: 3 }] });
    merges.push("A3:H3");
    /* 4: اسم الفرع */
    rows.push({ h: 26, cells: [{ v: "اسم الفرع:", s: 4 }, { v: "", s: 5 }, { v: "", s: 5 }, { v: "", s: 5 }, { v: "", s: 5 }, { v: "", s: 5 }, { v: "", s: 5 }, { v: "", s: 5 }] });
    merges.push("B4:H4");
    /* 5: رأس الجدول */
    var head = ["باركود الصنف", "اسم الصنف", "الكمية", "تاريخ الانتهاء", "التنبيه", "كرتونة", "علبة", "قطعة"];
    rows.push({ h: 26, cells: head.map(function (t) { return { v: t, s: 7 }; }) });
    var HEADER_ROW = 5;

    var groups = groupsOf(o.items);
    var r = HEADER_ROW;
    var lastRow = HEADER_ROW + groups.reduce(function (s, g) { return s + g.items.length + 1; }, 0);
    groups.forEach(function (g) {
      r++;
      /* سطر فاصل باسم التصنيف */
      var band = [{ v: g.name + "  ·  " + g.items.length + " صنف", s: 6 }];
      for (var k = 1; k < 8; k++) band.push({ v: "", s: 6 });
      rows.push({ h: 22, cells: band });
      merges.push("A" + r + ":H" + r);

      g.items.forEach(function (it, idx) {
        r++;
        var ppb = Math.max(1, parseInt(it.ppb, 10) || 1);
        var bpc = Math.max(1, parseInt(it.bpc, 10) || 1);
        var per = ppb * bpc;
        var alt = idx % 2 === 1;
        var nameS = r === lastRow ? 14 : (alt ? 11 : 8);
        var cellS = r === lastRow ? 15 : (alt ? 10 : 9);
        var qtyS = alt ? 13 : 12;
        var exp = it.exp ? dmy(it.exp) : "";
        var alert = "";
        try { alert = it.exp ? (A.expState({ exp: it.exp }).label || "") : ""; } catch (e) { alert = ""; }
        var f6 = per > 1 ? 'IFERROR(IF($C' + r + '="","",INT($C' + r + '/' + per + ')),"")' : 'IFERROR(IF($C' + r + '="","",0),"")';
        var f7 = per > 1 ? 'IFERROR(IF($C' + r + '="","",INT(MOD($C' + r + ',' + per + ')/' + ppb + ')),"")' : 'IFERROR(IF($C' + r + '="","",0),"")';
        var f8 = per > 1 ? 'IFERROR(IF($C' + r + '="","",MOD(MOD($C' + r + ',' + per + '),' + ppb + ')),"")' : 'IFERROR(IF($C' + r + '="","",$C' + r + '),"")';
        /* ارتفاع الصف على قد سطور الاسم عشان مفيش كلام يتراكب في الطباعة */
        var nameLen = String(it.name || "").length;
        var lineCount = Math.max(1, Math.ceil(nameLen / 38));
        rows.push({
          h: 15 * lineCount + 5, cells: [
            { v: it.barcode || "", s: cellS },
            { v: it.name || "", s: nameS },
            { v: "", s: qtyS },
            { v: exp, s: cellS },
            { v: alert, s: cellS },
            { f: f6, s: cellS },
            { f: f7, s: cellS },
            { f: f8, s: cellS }
          ]
        });
      });
    });

    return { rows: rows, merges: merges, headerRow: HEADER_ROW, lastRow: lastRow };
  }

  window.ProductsXlsx = {
    export: function (items, opts) {
      opts = opts || {};
      var A = window.App;
      if (!items || !items.length) { A.toast("مفيش أصناف في الفلتر ده", "err"); return Promise.resolve(false); }
      var r = rowsFor({ items: items });
      var logo = "";
      try { logo = (window.PS && window.PS.logoData) ? window.PS.logoData() : ""; } catch (e) { logo = ""; }
      var spec = {
        rows: r.rows, merges: r.merges, headerRow: r.headerRow, freeze: r.headerRow,
        cols: [17, 50, 11, 14, 15, 9, 8, 8],
        logo: logo,
        sheetName: "منتجات صناع السعادة"
      };
      return build(spec).then(function (u8) {
        var blob = new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "منتجات صناع السعادة.xlsx";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        A.toast("اتنزّل بيان المنتجات · " + items.length + " صنف", "ok");
        return true;
      }).catch(function () { A.toast("تعذر تجهيز الشيت", "err"); return false; });
    }
  };
})();
