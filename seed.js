/* Demo seed data for the warehouse ERP */
(function () {
  function iso(d) {
    var y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }
  function daysAgo(n) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - n);
    return iso(d);
  }
  function addDays(dateStr, n) {
    var p = dateStr.split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return iso(d);
  }

  window.buildSeed = function () {
    var warehouses = [
      { id: "w5000", name: "مخزن الـ5000", short: "5000", color: "#0A6BFF", code: "WH-5000" },
      { id: "wglass", name: "مخزن جلاسبي", short: "جلاسبي", color: "#6E56CF", code: "WH-GL" },
      { id: "wplastic", name: "مخزن البلاستيك", short: "بلاستيك", color: "#0E9AA7", code: "WH-PL" },
      { id: "wprod", name: "الإنتاج", short: "الإنتاج", color: "#C2410C", code: "WH-PR", prod: true }
    ];

    var categories = [
      { id: "c150", name: "شيكولاتة 150 جرام", kind: "final" },
      { id: "c90", name: "شيكولاتة 90 جرام", kind: "final" },
      { id: "cjelly", name: "جيلي", kind: "final" },
      { id: "ccoffee", name: "قهوة", kind: "final" },
      { id: "cbean", name: "بن", kind: "final" },
      { id: "craw", name: "مواد خام صناع السعادة", kind: "raw" }
    ];

    /* [name, cat, wh, piecesPerBox, boxesPerCarton, prodDaysAgo, shelfDays, minQty, kind] */
    var itemSpec = [
      /* ---- مخزن البلاستيك · منتج نهائي ---- */
      ["شيكولاتة بالبندق 150 جم", "شيكولاتة 150 جرام", "wplastic", 12, 10, 120, 540, 1440, "final"],
      ["شيكولاتة حليب 150 جم", "شيكولاتة 150 جرام", "wplastic", 12, 10, 95, 540, 1440, "final"],
      ["شيكولاتة وايت 150 جم", "شيكولاتة 150 جرام", "wplastic", 12, 10, 700, 420, 720, "final"],
      ["شيكولاتة دارك 90 جم", "شيكولاتة 90 جرام", "wplastic", 24, 10, 60, 480, 960, "final"],
      ["شيكولاتة كراميل 90 جم", "شيكولاتة 90 جرام", "wplastic", 24, 10, 60, 480, 960, "final"],
      ["شيكولاتة أوريو 90 جم", "شيكولاتة 90 جرام", "wplastic", 24, 10, 110, 400, 480, "final"],
      ["جيلي فراولة", "جيلي", "wplastic", 12, 10, 110, 400, 480, "final"],
      ["جيلي مشمش", "جيلي", "wplastic", 12, 10, 80, 365, 720, "final"],
      ["جيلي ليمون", "جيلي", "wplastic", 12, 8, 30, 60, 480, "final"],
      /* ---- مخزن جلاسبي · منتج نهائي ---- */
      ["شيكولاتة سادة 150 جم برطمان", "شيكولاتة 150 جرام", "wglass", 12, 10, 200, 540, 600, "final"],
      ["شيكولاتة باللبن 90 جم برطمان", "شيكولاتة 90 جرام", "wglass", 24, 8, 180, 480, 480, "final"],
      ["جيلي أناناس", "جيلي", "wglass", 12, 10, 210, 365, 480, "final"],
      ["جيلي تفاح", "جيلي", "wglass", 12, 10, 300, 300, 480, "final"],
      ["قهوة محوجة 250 جم", "قهوة", "wglass", 12, 8, 140, 540, 480, "final"],
      ["بن تركي 500 جم", "بن", "wglass", 12, 8, 70, 540, 360, "final"],
      /* ---- مخزن الـ5000 · منتج نهائي ---- */
      ["شيكولاتة مكسرات 150 جم", "شيكولاتة 150 جرام", "w5000", 12, 10, 45, 540, 1200, "final"],
      ["شيكولاتة دارك 90 جم علبة هدايا", "شيكولاتة 90 جرام", "w5000", 24, 8, 40, 480, 720, "final"],
      ["جيلي كوكتيل", "جيلي", "w5000", 12, 10, 38, 365, 480, "final"],
      ["قهوة تركي محوجة", "قهوة", "w5000", 12, 10, 36, 540, 600, "final"],
      ["بن محمص غامق", "بن", "w5000", 10, 10, 30, 540, 400, "final"],
      /* ---- مواد خام ---- */
      ["كاكاو بودرة", "مواد خام صناع السعادة", "wplastic", 5, 8, 40, 540, 800, "raw"],
      ["زبدة كاكاو", "مواد خام صناع السعادة", "wplastic", 5, 8, 35, 540, 600, "raw"],
      ["سكر ناعم", "مواد خام صناع السعادة", "wplastic", 4, 6, 25, 720, 200, "raw"],
      ["جيلاتين", "مواد خام صناع السعادة", "wglass", 10, 10, 30, 540, 300, "raw"],
      ["بن أخضر", "مواد خام صناع السعادة", "wglass", 4, 5, 28, 540, 200, "raw"],
      ["نكهة فراولة", "مواد خام صناع السعادة", "wglass", 10, 10, 26, 365, 150, "raw"],
      ["حبيبات شيكولاتة", "مواد خام صناع السعادة", "w5000", 6, 10, 24, 400, 300, "raw"],
      ["مسحوق جيلي (قاعدة)", "مواد خام صناع السعادة", "w5000", 12, 10, 22, 540, 240, "raw"],
      ["نكهة مشمش", "مواد خام صناع السعادة", "w5000", 50, 10, 730, 540, 500, "raw"]
    ];

    var items = itemSpec.map(function (s, i) {
      var code = String(100001 + i);
      var prod = daysAgo(s[5]);
      return {
        id: "it" + (i + 1),
        code: code,
        barcode: "6221" + code + String((i * 7 + 3) % 10),
        name: s[0],
        cat: s[1],
        wh: s[2],
        ppb: s[3],
        bpc: s[4],
        prod: prod,
        exp: addDays(prod, s[6]),
        min: s[7],
        kind: s[8]
      };
    });

    var suppliers = [
      { id: "s1", name: "الشرق للكاكاو والشيكولاتة", phone: "0100 234 5566" },
      { id: "s2", name: "الدلتا للسكر والمواد الخام", phone: "0122 887 4410" },
      { id: "s3", name: "العربية للتغليف والعلب", phone: "0111 552 9034" },
      { id: "s4", name: "اليمن للبن والنكهات", phone: "0106 771 2288" }
    ];

    var customers = [
      { id: "c1", name: "سوبر ماركت النور", phone: "0100 998 1122" },
      { id: "c2", name: "بقالة الرحاب", phone: "0128 445 7712" },
      { id: "c3", name: "هايبر الزهور", phone: "0114 220 3344" },
      { id: "c4", name: "كافيه المعادي", phone: "0109 663 8877" }
    ];

    var branches = [
      { id: "b1", name: "فرع الرحاب", code: "RH-01" },
      { id: "b2", name: "فرع الزهور", code: "ZH-02" },
      { id: "b3", name: "فرع المعادي", code: "MA-03" }
    ];

    /* doc lines: [itemIndex(1-based), cartons, boxes, pieces] */
    var spec = [
      /* purchases */
      ["purchase", 42, "wplastic", "s1", [[1, 30, 0, 0], [2, 24, 0, 0], [4, 10, 0, 0], [5, 8, 0, 0]]],
      ["purchase", 40, "wglass", "s2", [[10, 6, 0, 0], [11, 10, 0, 0], [12, 5, 0, 0]]],
      ["purchase", 38, "w5000", "s3", [[16, 10, 0, 0], [17, 4, 0, 0], [18, 5, 0, 0]]],
      ["purchase", 36, "wplastic", "s1", [[3, 10, 0, 0], [6, 5, 0, 0], [7, 4, 0, 0]]],
      ["purchase", 34, "wglass", "s2", [[13, 5, 0, 0], [14, 3, 0, 0]]],
      ["purchase", 33, "w5000", "s4", [[19, 6, 0, 0], [20, 5, 0, 0]]],
      ["purchase", 30, "wplastic", "s4", [[21, 20, 0, 0], [22, 15, 0, 0], [23, 6, 0, 0]]],
      ["purchase", 28, "wglass", "s4", [[24, 30, 0, 0], [25, 10, 0, 0], [26, 12, 0, 0]]],
      ["purchase", 26, "w5000", "s4", [[27, 18, 0, 0], [28, 9, 0, 0], [29, 5, 0, 0]]],
      ["purchase", 18, "wplastic", "s1", [[8, 4, 0, 0], [9, 3, 0, 0]]],
      ["purchase", 12, "wglass", "s2", [[15, 8, 0, 0]]],
      ["purchase", 6, "wplastic", "s1", [[1, 8, 0, 0], [2, 10, 0, 0]]],
      ["purchase", 3, "w5000", "s3", [[16, 6, 0, 0], [19, 2, 0, 0]]],

      /* sales */
      ["sale", 31, "wplastic", "c1", [[1, 5, 0, 0], [2, 4, 0, 0]]],
      ["sale", 29, "wglass", "c2", [[11, 6, 0, 0]]],
      ["sale", 27, "w5000", "c3", [[16, 4, 0, 0], [18, 2, 0, 0]]],
      ["sale", 25, "wplastic", "c1", [[4, 3, 0, 0], [5, 2, 0, 0]]],
      ["sale", 22, "wglass", "c2", [[12, 4, 0, 0]]],
      ["sale", 19, "wplastic", "c2", [[6, 3, 0, 0], [7, 2, 0, 0]]],
      ["sale", 15, "w5000", "c1", [[17, 2, 0, 0], [19, 4, 0, 0]]],
      ["sale", 14, "wglass", "c1", [[10, 5, 0, 0]]],
      ["sale", 12, "wplastic", "c3", [[8, 2, 0, 0]]],
      ["sale", 10, "w5000", "c4", [[20, 3, 0, 0]]],
      ["sale", 8, "wplastic", "c1", [[1, 3, 0, 0], [2, 2, 0, 0]]],
      ["sale", 7, "wglass", "c2", [[14, 2, 0, 0]]],
      ["sale", 5, "wplastic", "c4", [[9, 2, 0, 0]]],
      ["sale", 4, "wglass", "c3", [[11, 3, 0, 0]]],
      ["sale", 2, "w5000", "c2", [[16, 3, 0, 0], [17, 1, 0, 0]]],
      ["sale", 1, "wplastic", "c1", [[2, 2, 0, 0]]],

      /* returns */
      ["ret_customer", 9, "wplastic", "c1", [[1, 0, 0, 12]]],
      ["ret_customer", 6, "wglass", "c2", [[11, 0, 2, 0]]],
      ["ret_customer", 2, "w5000", "c3", [[18, 0, 1, 0]]],
      ["ret_supplier", 11, "wplastic", "s1", [[3, 0, 1, 0]]],
      ["ret_supplier", 5, "wglass", "s2", [[13, 0, 0, 10]]],

      /* damages */
      ["damage", 13, "wplastic", null, [[2, 0, 0, 18]]],
      ["damage", 9, "wplastic", null, [[21, 0, 0, 20]]],
      ["damage", 8, "wglass", null, [[10, 0, 1, 0]]],
      ["damage", 4, "w5000", null, [[29, 0, 0, 6]]],
      ["damage", 1, "wglass", null, [[15, 0, 0, 4]]]
    ];

    var notes = {
      purchase: ["توريد الشهر", "دفعة جديدة", "استكمال مخزون", "توريد حسب الطلب"],
      sale: ["أمر توريد", "طلب عميل", "صرف للعميل"],
      ret_customer: ["مرتجع من العميل", "بضاعة مرتجعة"],
      ret_supplier: ["مرتجع للمورد", "بضاعة تالفة رجعت للمورد"],
      damage: ["كسر أثناء التحميل", "كسر في النقل", "تلف رطوبة", "كسر داخل المخزن"]
    };

    var counters = { purchase: 1000, sale: 1000, ret_supplier: 1000, ret_customer: 1000, damage: 1000 };
    var docs = spec.map(function (d, i) {
      var type = d[0];
      counters[type] += 1;
      var wh = d[2], party = d[3];
      var lines = d[4].map(function (l) {
        var it = items[l[0] - 1];
        var qty = l[1] * it.ppb * it.bpc + l[2] * it.ppb + l[3];
        return { item: it.id, qty: qty };
      });
      var n = notes[type];
      return {
        id: "d" + (i + 1),
        no: counters[type],
        type: type,
        wh: wh,
        party: party,
        date: daysAgo(d[1]),
        note: n[i % n.length],
        by: "محمد كمال",
        lines: lines
      };
    });

    var users = [
      {
        id: "u1", name: "محمد كمال", username: "owner", password: "1234", role: "owner", homeWh: "wplastic", editWhs: ["w5000", "wglass", "wplastic"],
        perms: ["stock", "purchases", "sales", "accounting", "settings"], whs: ["w5000", "wglass", "wplastic"], branch: null
      },
      {
        id: "u2", name: "أمين مخزن الـ5000", username: "store", password: "1234", role: "keeper", homeWh: "w5000", editWhs: ["w5000"],
        perms: ["stock", "purchases", "sales"], whs: ["w5000"], branch: null
      },
      {
        id: "u3", name: "أمين مخزن جلاسبي", username: "glass", password: "1234", role: "keeper", homeWh: "wglass", editWhs: ["wglass"],
        perms: ["stock", "purchases", "sales"], whs: ["wglass"], branch: null
      },
      {
        id: "u4", name: "المحاسب", username: "acc", password: "1234", role: "accountant", homeWh: null, editWhs: [],
        perms: ["accounting", "stock"], whs: ["w5000", "wglass", "wplastic"], branch: null
      },
      {
        id: "u5", name: "فرع الرحاب", username: "branch", password: "1234", role: "branch", homeWh: null, editWhs: [],
        perms: ["sales"], whs: ["w5000", "wglass", "wplastic"], branch: "b1"
      }
    ];

    /* منتج نهائي مركون عند الإنتاج (نفس أكواد المخازن) */
    var prodItems = items.filter(function (i) { return i.code === "100001" || i.code === "100002"; }).map(function (src, ix) {
      var c = JSON.parse(JSON.stringify(src));
      c.id = "itP" + (ix + 1);
      c.wh = "wprod";
      return c;
    });
    items = items.concat(prodItems);

    users.push({
      id: "u6", name: "إدارة الإنتاج", username: "prod", password: "1234", role: "production",
      homeWh: "wprod", editWhs: ["wprod"], perms: ["stock"], whs: ["wprod"], branch: null
    });

    docs.push({
      id: "dP1", type: "adjust", no: 1, wh: "wprod", party: null, date: daysAgo(0), note: "رصيد افتتاحي عند الإنتاج",
      by: "مسؤول الإنتاج", lines: [{ item: "itP1", qty: 240, dir: 1 }, { item: "itP2", qty: 120, dir: 1 }]
    });

    return {
      version: 4,
      org: { name: "جلاسبي فارما", sub: "نظام المخازن والحسابات" },
      warehouses: warehouses,
      categories: categories,
      items: items,
      suppliers: suppliers,
      customers: customers,
      branches: branches,
      docs: docs,
      counts: [],
      users: users,
      settings: { accountingLive: false }
    };
  };
})();
