/* 星布谷地 · 花圃 — 自绘花色插图（纯函数，输出内联 SVG）
 * 14 个花种各用一种花型，颜色由花色数据的 hex / hex2 推导；是项目自绘的示意图，不是游戏原图。
 * 用法：XBGDArt.svg(colorObj, 'sm' | 'lg' | '') -> '<svg class="fl ..." ...>'
 */
(function (root) {
  'use strict';
  function parseHex(h) {
    h = String(h || '').replace('#', '').trim();
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return [204, 204, 204];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return s.length < 2 ? '0' + s : s;
    }).join('');
  }
  function mix(a, b, t) {
    var x = parseHex(a), y = parseHex(b), out = [];
    for (var i = 0; i < 3; i++) out.push(x[i] + (y[i] - x[i]) * t);
    return toHex(out);
  }
  function lighten(c, t) { return mix(c, '#ffffff', t); }
  function darken(c, t) { return mix(c, '#2b1c22', t); }
  function lum(c) { var x = parseHex(c); return (0.299 * x[0] + 0.587 * x[1] + 0.114 * x[2]) / 255; }
  function n2(v) { return Math.round(v * 100) / 100; }

  // 通用画笔：主色填充 + 按明暗决定描边深浅
  function P(fill, w) {
    var light = lum(fill) > 0.7;
    return 'fill="' + fill + '" stroke="' + (light ? '#4a3a36' : '#2b1c22') + '" stroke-opacity="' + (light ? '.4' : '.24') + '" stroke-width="' + (w || 1.1) + '" stroke-linejoin="round"';
  }
  function rot(angle, cx, cy, inner) { return '<g transform="rotate(' + n2(angle) + ' ' + cx + ' ' + cy + ')">' + inner + '</g>'; }
  function stem(d, w) { return '<path d="' + d + '" fill="none" stroke="#4f8660" stroke-width="' + (w || 2.4) + '" stroke-linecap="round"/>'; }
  function leaf(x, y, angle, len, w, fill) {
    fill = fill || '#6aa476';
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + n2(w) + '" ry="' + n2(len) + '" transform="rotate(' + angle + ' ' + x + ' ' + y + ')" fill="' + fill + '" stroke="#3f6f4e" stroke-opacity=".38" stroke-width=".8"/>';
  }
  function pointedPetal(cx, cy, len, w, fill) {
    return '<path d="M' + cx + ' ' + cy + ' C' + n2(cx - w) + ' ' + n2(cy - len * 0.35) + ' ' + n2(cx - w * 0.8) + ' ' + n2(cy - len * 0.85) + ' ' + cx + ' ' + n2(cy - len) +
      ' C' + n2(cx + w * 0.8) + ' ' + n2(cy - len * 0.85) + ' ' + n2(cx + w) + ' ' + n2(cy - len * 0.35) + ' ' + cx + ' ' + cy + ' Z" ' + P(fill) + '/>';
  }
  function widePetal(cx, cy, len, w, fill) {
    return '<path d="M' + cx + ' ' + cy + ' C' + n2(cx - w * 1.3) + ' ' + n2(cy - len * 0.3) + ' ' + n2(cx - w * 1.15) + ' ' + n2(cy - len * 0.86) + ' ' + cx + ' ' + n2(cy - len) +
      ' C' + n2(cx + w * 1.15) + ' ' + n2(cy - len * 0.86) + ' ' + n2(cx + w * 1.3) + ' ' + n2(cy - len * 0.3) + ' ' + cx + ' ' + cy + ' Z" ' + P(fill) + '/>';
  }
  function roundPetal(cx, cy, len, w, fill) {
    return '<ellipse cx="' + cx + '" cy="' + n2(cy - len * 0.55) + '" rx="' + n2(w) + '" ry="' + n2(len * 0.55) + '" ' + P(fill) + '/>';
  }
  function ring(cx, cy, n, len, w, fill, fn, offset) {
    var out = '';
    for (var i = 0; i < n; i++) out += rot((offset || 0) + i * 360 / n, cx, cy, fn(cx, cy, len, w, fill));
    return out;
  }
  function centerDot(cx, cy, r, fill, w) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" ' + P(fill, w || 1) + '/>'; }
  function sparkle(x, y, s, fill) {
    return '<path d="M' + x + ' ' + n2(y - 3 * s) + ' Q' + n2(x + 0.5 * s) + ' ' + n2(y - 0.5 * s) + ' ' + n2(x + 3 * s) + ' ' + y + ' Q' + n2(x + 0.5 * s) + ' ' + n2(y + 0.5 * s) + ' ' + x + ' ' + n2(y + 3 * s) +
      ' Q' + n2(x - 0.5 * s) + ' ' + n2(y + 0.5 * s) + ' ' + n2(x - 3 * s) + ' ' + y + ' Q' + n2(x - 0.5 * s) + ' ' + n2(y - 0.5 * s) + ' ' + x + ' ' + n2(y - 3 * s) + ' Z" fill="' + fill + '" stroke="' + darken(fill, 0.3) + '" stroke-opacity=".35" stroke-width=".6"/>';
  }

  /* ---------- 14 个花种造型 ---------- */
  function lily(c, a) {
    var s = stem('M24 45 C23 37 25 29 24 18');
    s += leaf(15, 36, -38, 8.5, 3.4) + leaf(33, 37, 36, 8.5, 3.4);
    s += ring(24, 16, 6, 14, 4.3, c, pointedPetal);
    s += '<circle cx="24" cy="16" r="2.8" ' + P(a) + '/>';
    s += '<circle cx="24" cy="16" r="1" fill="' + darken(a, 0.3) + '"/>';
    return s;
  }
  function daisy(c, a) {
    var s = stem('M24 45 C23 36 25 29 24 21');
    s += leaf(16, 37, -40, 8, 3.2) + leaf(32, 38, 38, 8, 3.2);
    s += ring(24, 18, 12, 15, 3.8, c, roundPetal);
    s += centerDot(24, 18, 5.6, a);
    s += '<circle cx="24" cy="18" r="3" fill="' + darken(a, 0.16) + '" opacity=".55"/>';
    s += '<circle cx="22.4" cy="16.4" r="1.2" fill="#fff" opacity=".45"/>';
    return s;
  }
  function rose(c) {
    var s = stem('M24 45 C23 38 25 31 24 24');
    s += leaf(15, 36, -42, 8, 3.6) + leaf(33, 36, 42, 8, 3.6);
    s += ring(24, 19, 5, 15, 6.2, c, widePetal, 0);
    s += ring(24, 19, 5, 9.6, 4.5, lighten(c, 0.18), widePetal, 36);
    s += centerDot(24, 19, 3.6, darken(c, 0.12));
    s += '<path d="M24 17.2 A1.8 1.8 0 1 1 22.2 19 A3.2 3.2 0 1 1 25.4 15.8" fill="none" stroke="' + (lum(c) > 0.7 ? '#4a3a36' : '#2b1c22') + '" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>';
    return s;
  }
  function protea(c, a) {
    var s = stem('M24 45 L24 30', 2.8);
    s += leaf(15, 37, -42, 9, 3.8) + leaf(33, 37, 42, 9, 3.8);
    var i, ang;
    for (i = -4; i <= 4; i++) { ang = i * 20; s += rot(ang, 24, 25, pointedPetal(24, 25, 19, 5.2, c)); }
    for (i = -3; i <= 3; i++) { ang = i * 21; s += rot(ang, 24, 25, pointedPetal(24, 25, 12, 3.7, lighten(c, 0.2))); }
    s += '<ellipse cx="24" cy="25" rx="7" ry="5.6" ' + P(mix(c, a, 0.55)) + '/>';
    s += '<path d="M19 25 Q24 21 29 25 M20.5 27.5 Q24 24.6 27.5 27.5" fill="none" stroke="' + darken(c, 0.35) + '" stroke-opacity=".5" stroke-width="1" stroke-linecap="round"/>';
    s += '<circle cx="21" cy="23.6" r=".9" fill="#fff" opacity=".5"/><circle cx="27" cy="23.4" r=".8" fill="#fff" opacity=".4"/>';
    return s;
  }
  function amaryllis(c, a) {
    var s = stem('M24 45 L24 22', 2.8);
    s += leaf(14, 39, -24, 11, 2.8) + leaf(34, 39, 24, 11, 2.8);
    s += ring(24, 19, 6, 16, 5.6, c, widePetal, 0);
    s += ring(24, 19, 6, 8.2, 2.3, lighten(c, 0.42), pointedPetal, 30);
    s += '<path d="M24 19 Q21 13 19.5 9 M24 19 Q24 12 24 7.5 M24 19 Q27 13 28.5 9" fill="none" stroke="' + darken(a, 0.25) + '" stroke-opacity=".65" stroke-width="1.1" stroke-linecap="round"/>';
    s += '<circle cx="19.5" cy="9" r="1.2" fill="' + a + '" stroke="' + darken(a, 0.3) + '" stroke-opacity=".4" stroke-width=".6"/><circle cx="24" cy="7.5" r="1.2" fill="' + a + '" stroke="' + darken(a, 0.3) + '" stroke-opacity=".4" stroke-width=".6"/><circle cx="28.5" cy="9" r="1.2" fill="' + a + '" stroke="' + darken(a, 0.3) + '" stroke-opacity=".4" stroke-width=".6"/>';
    s += centerDot(24, 19, 2.3, a);
    return s;
  }
  function sunflower(c) {
    var s = stem('M24 45 C23 37 25 31 24 25', 2.8);
    s += leaf(14, 37, -46, 10, 4.4) + leaf(34, 38, 42, 9.5, 4.2);
    s += ring(24, 19, 14, 15.5, 3.3, c, roundPetal);
    s += '<circle cx="24" cy="19" r="6.6" ' + P('#70492d') + '/>';
    s += '<circle cx="24" cy="19" r="4.7" fill="#55351f" opacity=".7"/>';
    var dots = [[21, 16.6], [24, 15.6], [27, 16.6], [20.4, 19.6], [24, 19.2], [27.6, 19.6], [21.6, 22.2], [24, 22.8], [26.4, 22.2]];
    s += dots.map(function (d) { return '<circle cx="' + d[0] + '" cy="' + d[1] + '" r=".85" fill="#d2a25e" opacity=".8"/>'; }).join('');
    return s;
  }
  function bell(c) {
    var s = stem('M17 45 C18 37 24 33 24 22 M24 33 C27 29 30 26 33 25 M22 35 C21 33 19 30 17 25', 2.2);
    s += leaf(32, 38, 38, 8, 3.2) + leaf(15, 39, -40, 7, 3);
    function b(x, y, k, ang, fill) {
      return '<g transform="translate(' + x + ' ' + y + ') rotate(' + ang + ') scale(' + k + ')">' +
        '<path d="M0 -3 L0 1" stroke="#4f8660" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M0 0 C-6 0 -7 8 -6.5 11 Q-4.5 15 -2.2 11.5 Q0 15.5 2.2 11.5 Q4.5 15 6.5 11 C7 8 6 0 0 0 Z" ' + P(fill) + '/>' +
        '<path d="M-4.4 9 Q-2.2 12.4 0 9.4 Q2.2 12.4 4.4 9" fill="none" stroke="' + darken(fill, 0.35) + '" stroke-opacity=".4" stroke-width=".9" stroke-linecap="round"/>' +
        '<ellipse cx="-2.4" cy="4.2" rx="1.2" ry="2.6" fill="#fff" opacity=".28" transform="rotate(-14 -2.4 4.2)"/>' +
      '</g>';
    }
    s += b(16, 15, 1.05, -16, c) + b(29.5, 17.5, 0.95, 14, c) + b(21, 27, 0.82, -6, lighten(c, 0.1));
    return s;
  }
  function dahlia(c, a) {
    var s = stem('M24 45 C23 37 25 30 24 23');
    s += leaf(15, 37, -42, 8.5, 3.6) + leaf(33, 37, 40, 8.5, 3.6);
    s += ring(24, 18, 12, 15, 3.6, c, roundPetal);
    s += ring(24, 18, 10, 9.8, 3.1, lighten(c, 0.2), roundPetal, 18);
    s += ring(24, 18, 6, 5.8, 2.4, lighten(c, 0.36), roundPetal, 0);
    s += centerDot(24, 18, 2.7, a);
    s += '<circle cx="24" cy="18" r="1.1" fill="' + darken(a, 0.25) + '"/>';
    return s;
  }
  function floret(x, y, k, fill, a) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' +
      ring(0, 0, 5, 5.6, 2.5, fill, roundPetal) +
      '<circle cx="0" cy="0" r="1.8" ' + P(a, 0.7) + '/><circle cx="-.5" cy="-.5" r=".6" fill="#fff" opacity=".5"/></g>';
  }
  function violet(c, a) {
    var s = stem('M24 45 L24 23 M24 32 L14 27 M24 29 L34 26', 2.2);
    s += leaf(15, 39, -36, 7.5, 3.8) + leaf(33, 40, 34, 7.5, 3.8);
    s += floret(13.5, 24.5, 0.62, lighten(c, 0.12), a) + floret(34.5, 24, 0.62, lighten(c, 0.12), a);
    s += floret(24, 14.5, 0.98, c, a);
    return s;
  }
  function canna(c, a) {
    var s = stem('M24 45 L24 21', 2.8);
    s += leaf(13, 34, -44, 12, 4.2) + leaf(35, 35, 38, 11.5, 4);
    var c0 = 24, cy = 21, angs = [-62, -26, 26, 62], i, fills = [c, lighten(c, 0.14), lighten(c, 0.14), c];
    s += rot(180, c0, cy, widePetal(c0, cy, 11, 4.4, darken(c, 0.08)));
    for (i = 0; i < angs.length; i++) s += rot(angs[i], c0, cy, pointedPetal(c0, cy, 18, 5, fills[i]));
    s += rot(-6, c0, cy, '<path d="M' + c0 + ' ' + cy + ' C' + (c0 - 2.2) + ' ' + (cy - 6) + ' ' + (c0 - 1.6) + ' ' + (cy - 12) + ' ' + (c0 + 1.5) + ' ' + (cy - 15) + ' C' + (c0 + 2.4) + ' ' + (cy - 9) + ' ' + (c0 + 2) + ' ' + (cy - 4) + ' ' + c0 + ' ' + cy + ' Z" ' + P(a) + '/>');
    s += centerDot(c0, cy, 2.2, darken(a, 0.15));
    return s;
  }
  function starFloret(x, y, k, fill, a) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' +
      ring(0, 0, 5, 5.6, 1.75, fill, roundPetal) +
      '<circle cx="0" cy="0" r="1.25" fill="' + a + '"/></g>';
  }
  function agapanthus(c, a) {
    var s = stem('M24 45 C23 36 25 28 24 19', 2.6);
    s += leaf(14, 39, -22, 12, 2.5) + leaf(34, 39, 22, 12, 2.5);
    var i, ang, x, y;
    for (i = 0; i < 8; i++) {
      ang = (i * 45 - 90) * Math.PI / 180;
      x = 24 + Math.cos(ang) * 6.6; y = 14.5 + Math.sin(ang) * 6.4;
      s += starFloret(n2(x), n2(y), 0.92, i % 2 ? c : lighten(c, 0.14), a);
    }
    s += starFloret(24, 14.5, 0.98, lighten(c, 0.08), a);
    return s;
  }
  function ma(c, a) {
    var s = stem('M24 44 L24 22', 2.2);
    s += leaf(24, 38, -52, 8, 1.7) + leaf(24, 38, -24, 8.5, 1.7) + leaf(24, 38, 24, 8.5, 1.7) + leaf(24, 38, 52, 8, 1.7);
    s += ring(24, 17.5, 8, 15, 4.5, c, roundPetal, 0);
    s += ring(24, 17.5, 8, 9.6, 3.3, lighten(c, 0.22), roundPetal, 22.5);
    var i, ang;
    for (i = 0; i < 8; i++) { ang = i * Math.PI / 4; s += '<circle cx="' + n2(24 + Math.cos(ang) * 4.7) + '" cy="' + n2(17.5 + Math.sin(ang) * 4.7) + '" r=".9" fill="' + darken(a, 0.25) + '"/>'; }
    s += centerDot(24, 17.5, 3.1, a);
    s += '<circle cx="23.2" cy="16.7" r="1" fill="#fff" opacity=".5"/>';
    return s;
  }
  function ice(c, a) {
    var s = stem('M24 45 L24 28', 2.2);
    s += leaf(17, 39, -36, 6, 2.2) + leaf(31, 38, 32, 6, 2.2);
    var angs = [-66, -33, 0, 33, 66], i;
    for (i = 0; i < angs.length; i++) s += rot(angs[i], 24, 28, widePetal(24, 28, 18, 5.2, i % 2 ? c : lighten(c, 0.1)));
    for (i = 1; i < 4; i++) s += rot(angs[i], 24, 28, pointedPetal(24, 28, 10.5, 3, a)) .replace(P(a), P(a).replace('stroke-width="1.1"', 'stroke-width=".8"'));
    s += centerDot(24, 26.2, 2.7, a);
    s += sparkle(8.5, 9, 0.95, a) + sparkle(39.5, 7, 0.72, a) + sparkle(40.5, 24, 0.55, a);
    return s;
  }
  function petunia(c, a) {
    var s = stem('M24 45 C23 38 25 31 24 24', 2.4);
    s += leaf(14, 37, -48, 8, 4.6) + leaf(34, 37, 46, 8, 4.6);
    s += ring(24, 17.5, 5, 15.5, 6.4, c, roundPetal, 0);
    s += ring(24, 17.5, 5, 8.2, 3.7, lighten(c, 0.32), widePetal, 36);
    s += centerDot(24, 17.5, 2.5, a);
    s += '<path d="M24 17.5 L24 13 M24 17.5 L20.2 20.5 M24 17.5 L27.8 20.5" stroke="' + darken(a, 0.35) + '" stroke-opacity=".55" stroke-width=".9" stroke-linecap="round"/>';
    s += '<circle cx="24" cy="12.6" r=".9" fill="' + lighten(a, 0.3) + '"/>';
    return s;
  }

  var SHAPES = { lily: lily, daisy: daisy, rose: rose, protea: protea, amaryllis: amaryllis, sunflower: sunflower, bell: bell, dahlia: dahlia, violet: violet, canna: canna, agapanthus: agapanthus, ma: ma, ice: ice, petunia: petunia };
  var DEFAULT_ACCENT = { lily: '#f1c64a', daisy: '#f0b93c', rose: '#f1c64a', protea: '#f2cf7a', amaryllis: '#f6df8a', sunflower: '#f1c64a', bell: '#f1c64a', dahlia: '#f0b93c', violet: '#f4c542', canna: '#f6df8a', agapanthus: '#f0b93c', ma: '#f0b93c', ice: '#f3cf55', petunia: '#f6df8a' };

  function svg(color, cls) {
    color = color || {};
    var species = SHAPES[color.species] ? color.species : 'daisy';
    var main = toHex(parseHex(color.hex || '#cccccc'));
    var accent = toHex(parseHex(color.hex2 || DEFAULT_ACCENT[species] || '#f1c64a'));
    var tier = typeof color.tier === 'number' ? color.tier : 0;
    var inner = SHAPES[species](main, accent);
    return '<svg class="fl t' + tier + (cls ? ' ' + cls : '') + '" viewBox="0 0 48 48" role="img" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }

  root.XBGDArt = { svg: svg, shapes: Object.keys(SHAPES), _utils: { parseHex: parseHex, mix: mix, lighten: lighten, darken: darken } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
