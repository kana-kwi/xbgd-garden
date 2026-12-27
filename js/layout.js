/* 星布谷地 · 花圃 — 花圃校验（纯函数）
 * grid: 二维数组，单元格取值：
 *   null       可长花的空地
 *   'X'        不能长花的地面（铺路/装饰/边界）
 *   '<花色 fullId>'  一株花，如 'lily-C'
 * 判定口径：同种花以八格（横竖斜，Chebyshev 距离 1）相邻即算配对；新芽可长在任一亲本八格内可长花的空地上。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XBGDGarden = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BLOCK = 'X';

  function inBounds(grid, r, c) { return r >= 0 && c >= 0 && r < grid.length && c < grid[r].length; }

  function isPlant(v) { return typeof v === 'string' && v.length > 0 && v !== BLOCK; }

  function neighbors8(grid, r, c) {
    var out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      var nr = r + dr, nc = c + dc;
      if (inBounds(grid, nr, nc)) out.push({ r: nr, c: nc });
    }
    return out;
  }

  function keyOf(r, c) { return r + ',' + c; }

  function analyze(model, grid, opts) {
    opts = opts || {};
    var rows = grid.length, cols = rows ? grid[0].length : 0;
    var plants = [], plantAt = new Map();
    var openCells = 0, blocked = 0;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var v = grid[r][c];
      if (v === null || v === undefined) openCells++;
      else if (v === BLOCK) blocked++;
      else if (isPlant(v) && model.colors.has(v)) {
        var p = { r: r, c: c, id: v, color: model.colors.get(v), species: model.colors.get(v).species };
        plants.push(p);
        plantAt.set(keyOf(r, c), p);
      }
    }

    // 同种相邻配对（只和八格内同种花配对）
    var pairMap = new Map();
    plants.forEach(function (p) {
      neighbors8(grid, p.r, p.c).forEach(function (q) {
        var other = plantAt.get(keyOf(q.r, q.c));
        if (!other || other.species !== p.species) return;
        var k1 = keyOf(p.r, p.c), k2 = keyOf(other.r, other.c);
        var key = k1 < k2 ? k1 + '#' + k2 : k2 + '#' + k1;
        if (pairMap.has(key)) return;
        pairMap.set(key, { a: p, b: other });
      });
    });

    var pairs = [];
    var issues = [];
    pairMap.forEach(function (pair) {
      var rec = model.recipeForPair(pair.a.id, pair.b.id, opts);
      var spaces = new Map();
      [pair.a, pair.b].forEach(function (p) {
        neighbors8(grid, p.r, p.c).forEach(function (q) {
          if (grid[q.r][q.c] === null || grid[q.r][q.c] === undefined) spaces.set(keyOf(q.r, q.c), q);
        });
      });
      var valid = !!rec;
      pairs.push({
        a: pair.a, b: pair.b, recipe: rec, valid: valid, self: pair.a.id === pair.b.id,
        openSpaces: Array.from(spaces.values())
      });
    });

    // 每株花与哪些同种花色相邻（用于串色风险与提示）
    var partnerInfo = new Map();
    plants.forEach(function (p) {
      var set = new Set();
      neighbors8(grid, p.r, p.c).forEach(function (q) {
        var other = plantAt.get(keyOf(q.r, q.c));
        if (other && other.species === p.species) set.add(other.id);
      });
      partnerInfo.set(keyOf(p.r, p.c), set);
    });

    var multi = [];
    plants.forEach(function (p) {
      var set = partnerInfo.get(keyOf(p.r, p.c));
      if (set.size >= 2) multi.push(p);
    });

    // 问题清单
    pairs.forEach(function (pair) {
      var a = pair.a.color, b = pair.b.color;
      var label = pair.self ? a.full + ' × ' + a.full : a.full + ' × ' + b.full;
      if (!pair.valid) {
        issues.push({
          level: 'info', code: 'no-recipe', cells: [[pair.a.r, pair.a.c], [pair.b.r, pair.b.c]],
          text: pair.self
            ? a.full + ' 同色种在一起不会产生新花色（配方表里没有「' + a.label + ' + ' + a.label + '」）。'
            : label + ' 不是有效配方，长不出新花色；可以把两株移开或换组合。'
        });
      } else if (pair.openSpaces.length === 0) {
        issues.push({
          level: 'warn', code: 'no-space', cells: [[pair.a.r, pair.a.c], [pair.b.r, pair.b.c]],
          text: label + ' 周围没有可长花的空格，新芽没地方冒出来。把旁边一格清成空地（不能是铺路/装饰）。'
        });
      }
    });
    multi.forEach(function (p) {
      issues.push({
        level: 'warn', code: 'ambiguous', cells: [[p.r, p.c]],
        text: p.color.full + ' 同时挨着 ' + Array.from(partnerInfo.get(keyOf(p.r, p.c))).map(function (id) { return model.colors.get(id).full; }).join('、') + '，分不清新芽来自哪一对；建议一株只配一个对象。'
      });
    });

    var validPairs = pairs.filter(function (p) { return p.valid; });
    var growable = validPairs.filter(function (p) { return p.openSpaces.length > 0; });

    // 新芽落点热力：每个空地格被几对有效配对“够得着”
    var heat = [];
    for (var hr = 0; hr < rows; hr++) { heat.push(new Array(cols).fill(0)); }
    growable.forEach(function (p) { p.openSpaces.forEach(function (q) { heat[q.r][q.c]++; }); });

    // 这一盘能配出哪些花色：把有效配对按子代花色归并
    var outMap = new Map();
    validPairs.forEach(function (pair) {
      var oid = pair.recipe.out;
      if (!outMap.has(oid)) outMap.set(oid, { id: oid, recipe: pair.recipe, pairs: [], canGrow: 0 });
      var entry = outMap.get(oid);
      entry.pairs.push(pair);
      if (pair.openSpaces.length > 0) entry.canGrow++;
    });
    var outputs = Array.from(outMap.values());

    return {
      grid: grid, rows: rows, cols: cols, plants: plants, pairs: pairs, issues: issues,
      heat: heat, outputs: outputs,
      stats: {
        plants: plants.length, openCells: openCells, blocked: blocked,
        pairs: pairs.length, validPairs: validPairs.length, growablePairs: growable.length,
        noSpacePairs: validPairs.length - growable.length, noRecipePairs: pairs.length - validPairs.length,
        ambiguousPlants: multi.length, outputs: outputs.length
      }
    };
  }

  return { BLOCK: BLOCK, isPlant: isPlant, neighbors8: neighbors8, analyze: analyze };
});
