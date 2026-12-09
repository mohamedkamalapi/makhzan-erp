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
      { id: "wglass", name: "مخزن جلاس", short: "جلاس", color: "#6E56CF", code: "WH-GL" },
      { id: "wplastic", name: "مخزن البلاستيك", short: "بلاستيك", color: "#0E9AA7", code: "WH-PL" }
    ];

    var categories = ["برطمانات", "أغطية", "زجاجات", "عبوات", "تغليف", "مواد خام"];

    /* [name, cat, wh, piecesPerBox, boxesPerCarton, prodDaysAgo, shelfDays, minQty, kind] */
    var itemSpec = [
      /* ---- مخزن البلاستيك · منتج نهائي ---- */
      ["برطمان بلاستيك 250 مل", "برطمانات", "wplastic", 12, 12, 120, 900, 1440, "final"],
      ["برطمان بلاستيك 500 مل", "برطمانات", "wplastic", 12, 12, 95, 900, 1440, "final"],
      ["برطمان بلاستيك 1000 مل", "برطمانات", "wplastic", 6, 12, 700, 720, 720, "final"],
      ["غطاء برطمان 250 مل", "أغطية", "wplastic", 24, 10, 60, 1200, 960, "final"],
      ["غطاء برطمان 500 مل", "أغطية", "wplastic", 24, 10, 60, 1200, 960, "final"],
      ["زجاجة PET 1 لتر", "زجاجات", "wplastic", 12, 8, 110, 800, 480, "final"],
      ["زجاجة PET نصف لتر", "زجاجات", "wplastic", 12, 10, 110, 800, 480, "final"],
      ["قطارة بلاستيك 30 مل", "عبوات", "wplastic", 50, 10, 80, 1000, 1500, "final"],
      ["عبوة شامبو 500 مل", "عبوات", "wplastic", 12, 8, 30, 60, 480, "final"],
      /* ---- مخزن جلاس · منتج نهائي ---- */
      ["برطمان زجاج 100 مل", "برطمانات", "wglass", 24, 12, 200, 1500, 1000, "final"],
      ["برطمان زجاج 250 مل", "برطمانات", "wglass", 12, 12, 180, 1500, 900, "final"],
      ["زجاجة زجاج 500 مل أمبر", "زجاجات", "wglass", 12, 10, 210, 1500, 600, "final"],
      ["زجاجة زجاج 250 مل أمبر", "زجاجات", "wglass", 12, 10, 300, 340, 720, "final"],
      ["أمبول زجاج 5 مل", "عبوات", "wglass", 100, 10, 140, 1200, 2000, "final"],
      ["برطمان زجاج 500 مل", "برطمانات", "wglass", 12, 8, 70, 1500, 480, "final"],
      /* ---- مخزن الـ5000 · منتج نهائي ---- */
      ["كرتونة تغليف 12×12", "تغليف", "w5000", 25, 20, 45, 2000, 2000, "final"],
      ["شريط لاصق طباعة", "تغليف", "w5000", 36, 12, 40, 1500, 800, "final"],
      ["ملصقات لاصقة رول", "تغليف", "w5000", 10, 20, 38, 1800, 400, "final"],
      ["كيس بولي إيثيلين 20×30", "تغليف", "w5000", 100, 10, 36, 1800, 1500, "final"],
      ["صندوق شحن 5 طبقات", "تغليف", "w5000", 20, 25, 30, 2000, 800, "final"],
      /* ---- مواد خام ---- */
      ["حبيبات HDPE أبيض", "مواد خام", "wplastic", 5, 8, 40, 1100, 800, "raw"],
      ["حبيبات PET شفاف", "مواد خام", "wplastic", 5, 8, 35, 1100, 600, "raw"],
      ["ماستر باتش لون أزرق", "مواد خام", "wplastic", 4, 6, 25, 900, 200, "raw"],
      ["كسر زجاج (كسارة)", "مواد خام", "wglass", 10, 10, 30, 1500, 2000, "raw"],
      ["صودا آش", "مواد خام", "wglass", 4, 5, 28, 1200, 400, "raw"],
      ["رمل زجاجي", "مواد خام", "wglass", 10, 10, 26, 1500, 1500, "raw"],
      ["رول كرتون 3 طبقات", "مواد خام", "w5000", 6, 10, 24, 1500, 300, "raw"],
      ["شرائط لاصق خام", "مواد خام", "w5000", 12, 10, 22, 1200, 240, "raw"],
      ["فلين حماية 5 مم", "مواد خام", "w5000", 50, 10, 730, 720, 500, "raw"]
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
      { id: "s1", name: "شركة النيل للبلاستيك", phone: "0100 234 5566" },
      { id: "s2", name: "مصنع الدلتا للزجاج", phone: "0122 887 4410" },
      { id: "s3", name: "العربية للتغليف", phone: "0111 552 9034" },
      { id: "s4", name: "الدولية للمواد الخام", phone: "0106 771 2288" }
    ];

    var customers = [
      { id: "c1", name: "مصنع الشفاء للأدوية", phone: "0100 998 1122" },
      { id: "c2", name: "فارما ميد", phone: "0128 445 7712" },
      { id: "c3", name: "النور للعطارة", phone: "0114 220 3344" },
      { id: "c4", name: "العربية للمستحضرات", phone: "0109 663 8877" }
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
        id: "u1", name: "محمد كمال", username: "owner", password: "1234", role: "owner",
        perms: ["stock", "purchases", "sales", "accounting", "settings"], whs: ["w5000", "wglass", "wplastic"], branch: null
      },
      {
        id: "u2", name: "أمين مخزن الـ5000", username: "store", password: "1234", role: "keeper",
        perms: ["stock"], whs: ["w5000"], branch: null
      },
      {
        id: "u3", name: "أمين مخزن جلاس", username: "glass", password: "1234", role: "keeper",
        perms: ["stock"], whs: ["wglass"], branch: null
      },
      {
        id: "u4", name: "المحاسب", username: "acc", password: "1234", role: "accountant",
        perms: ["accounting", "stock"], whs: ["w5000", "wglass", "wplastic"], branch: null
      },
      {
        id: "u5", name: "فرع الرحاب", username: "branch", password: "1234", role: "branch",
        perms: ["sales"], whs: ["w5000", "wglass", "wplastic"], branch: "b1"
      }
    ];

    return {
      version: 1,
      org: { name: "المخازن", sub: "نظام إدارة المخازن والحسابات" },
      warehouses: warehouses,
      categories: categories,
      items: items,
      suppliers: suppliers,
      customers: customers,
      branches: branches,
      docs: docs,
      users: users,
      settings: { accountingLive: false }
    };
  };
})();
