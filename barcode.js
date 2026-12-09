/* Code 128B barcode -> SVG */
(function () {
  var C128 = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];

  function encode(text) {
    var vals = [104];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 32 || c > 126) c = 63; // '?'
      vals.push(c - 32);
    }
    var sum = 104;
    for (var j = 1; j < vals.length; j++) sum += vals[j] * j;
    vals.push(sum % 103);
    vals.push(106); // stop
    var pattern = vals.map(function (v) { return C128[v]; }).join("");
    return pattern;
  }

  function toSvg(text, opts) {
    opts = opts || {};
    var pattern = encode(String(text));
    var x = 0, bars = "";
    for (var i = 0; i < pattern.length; i++) {
      var w = parseInt(pattern[i], 10);
      if (i % 2 === 0) bars += '<rect x="' + x + '" y="0" width="' + w + '" height="100"/>';
      x += w;
    }
    var pad = 6;
    var total = x + pad * 2;
    var h = opts.height || 100;
    return '<svg viewBox="0 0 ' + total + ' ' + h + '" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="باركود ' + text + '" shape-rendering="crispEdges">' +
      '<g fill="#0C1526" transform="translate(' + pad + ',0)">' + bars + "</g></svg>";
  }

  function block(text, opts) {
    return '<div class="barcode">' + toSvg(text, opts) + '<div class="digits num">' + String(text).replace(/(.{4})/g, "$1 ").trim() + "</div></div>";
  }

  window.Barcode = { toSvg: toSvg, block: block };
})();
