/* 星布谷地 · 花圃 — 核心逻辑（纯函数，浏览器与 bun test 共用）
 * 不依赖 DOM。数据来自 globalThis.XBGD_SPECIES / XBGD_RECIPES / XBGD_MECHANICS。
 */
(function (root, factory) {
  var api = factory(root.XBGD_SPECIES || [], root.XBGD_RECIPES || [], root.XBGD_MECHANICS || {});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XBGDPlanner = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SPECIES, RECIPES, MECH) {
  'use strict';

  var TIER_NAME = ['白', '蓝', '紫', '金'];
  var TIER_LABEL = ['普通', '优质', '珍稀', '特等'];
  var STATUS_RANK = { verified: 0, alt: 1, candidate: 2 };

  function pairKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }

  function buildModel(speciesList, recipeList) {
    var model = {
      species: new Map(),        // id -> species
      speciesOrder: [],
      colors: new Map(),         // fullId -> color
      colorsBySpecies: new Map(),
      recipes: [],
      recipesByOut: new Map(),
      recipeByPair: new Map()
    };
    (speciesList || []).forEach(function (sp) {
      model.species.set(sp.id, sp);
      model.speciesOrder.push(sp.id);
      var list = [];
      sp.colors.forEach(function (row) {
        var c = {
          id: sp.id + '-' + row[0],
          species: sp.id,
          speciesName: sp.name,
          code: row[0],
          label: row[1],
          full: row[2],
          tier: row[3],
          hex: row[4],
          hex2: row[5] || null,
          alias: row[6] || '',
          base: row[3] === 0
        };
        model.colors.set(c.id, c);
        list.push(c);
      });
      model.colorsBySpecies.set(sp.id, list);
    });
    (recipeList || []).forEach(function (r, i) {
      var rec = {
        id: 'r' + i,
        species: r.s,
        a: r.s + '-' + r.a,
        b: r.s + '-' + r.b,
        out: r.s + '-' + r.out,
        status: r.status || 'verified',
        note: r.note || ''
      };
      model.recipes.push(rec);
      if (!model.recipesByOut.has(rec.out)) model.recipesByOut.set(rec.out, []);
      model.recipesByOut.get(rec.out).push(rec);
      model.recipeByPair.set(pairKey(rec.a, rec.b), rec);
    });
    // 同一子代有多个配方时，按可信度排序（verified 优先）
    model.recipesByOut.forEach(function (arr) {
      arr.sort(function (x, y) { return STATUS_RANK[x.status] - STATUS_RANK[y.status]; });
    });
    model.recipeForPair = function (a, b, o) { return recipeForPair(model, a, b, o); };
    model.primaryRecipe = function (id, o) { return primaryRecipe(model, id, o); };
    return model;
  }

  function allowed(rec, opts) {
    if (!rec) return false;
    if (rec.status === 'verified') return true;
    return !!(opts && opts.includeUnverified);
  }

  // 某花色“主配方”：优先已证实，其次（若允许）备选/候选
  function primaryRecipe(model, colorId, opts) {
    var arr = model.recipesByOut.get(colorId) || [];
    for (var i = 0; i < arr.length; i++) if (allowed(arr[i], opts)) return arr[i];
    return null;
  }

  function recipeForPair(model, aId, bId, opts) {
    var rec = model.recipeByPair.get(pairKey(aId, bId)) || null;
    return allowed(rec, opts) ? rec : null;
  }

  // 代数：基础色 0；子代 = max(亲本) + 1；无配方（或不允许）返回 -1
  function generation(model, colorId, opts, seen) {
    var c = model.colors.get(colorId);
    if (!c) return -1;
    if (c.base) return 0;
    var rec = primaryRecipe(model, colorId, opts);
    if (!rec) return -1;
    seen = seen || new Set();
    if (seen.has(colorId)) return -1;
    seen.add(colorId);
    var ga = generation(model, rec.a, opts, seen);
    var gb = generation(model, rec.b, opts, seen);
    seen.delete(colorId);
    if (ga < 0 || gb < 0) return -1;
    return Math.max(ga, gb) + 1;
  }

  // 目标花色的完整培育树
  // 返回 { id, ok, nodes: Map(id -> { id, color, gen, recipe, depth }), steps: [...], bases: [...] }
  function getTree(model, targetId, opts) {
    var nodes = new Map();
    var steps = [];
    var bases = new Map();
    var visiting = new Set();

    function visit(id, depth) {
      if (nodes.has(id)) { if (depth > nodes.get(id).depth) nodes.get(id).depth = depth; return true; }
      var color = model.colors.get(id);
      if (!color) return false;
      var node = { id: id, color: color, gen: 0, recipe: null, depth: depth };
      nodes.set(id, node);
      if (color.base) {
        node.gen = 0;
        bases.set(id, (bases.get(id) || 0) + 1);
        return true;
      }
      var rec = primaryRecipe(model, id, opts);
      if (!rec || visiting.has(id)) return false;
      visiting.add(id);
      node.recipe = rec;
      var okA = visit(rec.a, depth + 1);
      var okB = rec.a === rec.b ? okA : visit(rec.b, depth + 1);
      visiting.delete(id);
      if (!okA || !okB) return false;
      node.gen = Math.max(nodes.get(rec.a).gen, nodes.get(rec.b).gen) + 1;
      steps.push({ out: id, a: rec.a, b: rec.b, self: rec.a === rec.b, gen: node.gen, status: rec.status, note: rec.note });
      return true;
    }

    var ok = visit(targetId, 0);
    // 按代数从小到大 = 先培育中间色，再培育目标色
    steps.sort(function (x, y) { return x.gen - y.gen; });
    var baseList = [];
    bases.forEach(function (count, id) { baseList.push({ id: id, count: count }); });
    // 自交亲本需要 2 株
    steps.forEach(function (st) {
      st.parentNeed = {};
      st.parentNeed[st.a] = (st.parentNeed[st.a] || 0) + (st.self ? 2 : 1);
      if (!st.self) st.parentNeed[st.b] = (st.parentNeed[st.b] || 0) + 1;
    });
    return { id: targetId, ok: ok, nodes: nodes, steps: steps, bases: baseList };
  }

  // 培育规划：给定库存（fullId -> 0/1/2，2 表示 2 株及以上），算出买什么、按什么顺序培育
  // 每株花只能占一个“亲本位”：同一花色若出现在两对不同的亲本里，需要两株（池子会被占用）。
  function plan(model, targetId, invIn, opts) {
    var pool = {};
    Object.keys(invIn || {}).forEach(function (k) { pool[k] = Number(invIn[k]) || 0; });
    var steps = new Map();
    var buys = new Map();
    var missing = new Map();
    var visiting = new Set();

    // 保证池子里有 n 株 id（不够就买种子或安排繁育）
    function supply(id, n) {
      var have = pool[id] || 0;
      if (have >= n) return true;
      var c = model.colors.get(id);
      if (!c) return false;
      if (c.base) {
        buys.set(id, (buys.get(id) || 0) + (n - have));
        pool[id] = n;
        return true;
      }
      if (visiting.has(id)) return false;
      var rec = primaryRecipe(model, id, opts);
      if (!rec) { missing.set(id, Math.max(missing.get(id) || 0, n - have)); return false; }
      visiting.add(id);
      var okA = useParent(rec.a, rec.a === rec.b ? 2 : 1);
      var okB = rec.a === rec.b ? okA : useParent(rec.b, 1);
      visiting.delete(id);
      if (!okA || !okB) { missing.set(id, Math.max(missing.get(id) || 0, n - have)); return false; }
      var gen = generation(model, id, opts);
      var prev = steps.get(id);
      steps.set(id, {
        out: id, count: (prev ? prev.count : 0) + (n - have), a: rec.a, b: rec.b, self: rec.a === rec.b,
        gen: gen, status: rec.status, note: rec.note
      });
      pool[id] = n;
      return true;
    }

    // 占用 n 株 id 作为某一对亲本的成员（占用后不再可用于另一对）
    function useParent(id, n) {
      if (!supply(id, n)) return false;
      pool[id] = (pool[id] || 0) - n;
      return true;
    }

    var ok = supply(targetId, 1);
    var stepList = Array.from(steps.values()).sort(function (x, y) {
      return x.gen - y.gen || model.colors.get(x.out).tier - model.colors.get(y.out).tier;
    });
    var buyList = [];
    buys.forEach(function (count, id) { buyList.push({ id: id, count: count }); });
    buyList.sort(function (x, y) {
      var cx = model.colors.get(x.id), cy = model.colors.get(y.id);
      return cx.species.localeCompare(cy.species) || cx.tier - cy.tier;
    });
    var missingList = [];
    missing.forEach(function (need, id) { missingList.push({ id: id, need: need }); });
    return {
      target: targetId, ok: ok, steps: stepList, buys: buyList, missing: missingList,
      alreadyOwned: (Number(invIn && invIn[targetId]) || 0) > 0,
      gen: ok ? generation(model, targetId, opts) : -1
    };
  }

  // 当前库存能直接开配的配方（父母都齐，自交需 2 株）
  function canBreedNow(model, inv, opts) {
    var out = [];
    model.recipes.forEach(function (rec) {
      if (!allowed(rec, opts)) return;
      var a = Number(inv[rec.a]) || 0, b = Number(inv[rec.b]) || 0;
      var hasParents = rec.a === rec.b ? a >= 2 : (a >= 1 && b >= 1);
      if (!hasParents) return;
      out.push({ recipe: rec, out: rec.out, outOwned: (Number(inv[rec.out]) || 0) > 0, status: rec.status });
    });
    out.sort(function (x, y) {
      return (x.outOwned ? 1 : 0) - (y.outOwned ? 1 : 0) || STATUS_RANK[x.status] - STATUS_RANK[y.status] ||
        model.colors.get(x.out).tier - model.colors.get(y.out).tier;
    });
    return out;
  }

  // 现在就能冲的新花色（亲本齐全且尚未拥有）
  function nextTargets(model, inv, opts) {
    var seen = new Set();
    return canBreedNow(model, inv, opts).filter(function (x) {
      if (x.outOwned || seen.has(x.out)) return false;
      seen.add(x.out);
      return true;
    });
  }

  // 今日品质上限：today 形如 {0: 已得, 1: 已得, 2: 已得, 3: 已得}
  function capStatus(today) {
    var caps = (MECH && MECH.caps && MECH.caps.value) || { 0: 10, 1: 10, 2: 8, 3: 6 };
    return [0, 1, 2, 3].map(function (tier) {
      var cap = caps[tier];
      var used = Math.max(0, Number(today && today[tier]) || 0);
      return { tier: tier, used: used, cap: cap, left: Math.max(0, cap - used), reached: used >= cap };
    });
  }

  // 文本：青百合 × 青百合 → 紫霞百合
  function formulaText(model, rec) {
    var a = model.colors.get(rec.a), b = model.colors.get(rec.b), o = model.colors.get(rec.out);
    if (!a || !b || !o) return '';
    return a.full + ' × ' + b.full + ' → ' + o.full;
  }

  function tierName(t) { return TIER_NAME[t] || '?'; }
  function tierLabel(t) { return TIER_LABEL[t] || ''; }

  // 搜索：按名称/别名/拼音首字母不处理；简单包含匹配
  function searchColors(model, q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    model.colors.forEach(function (c) {
      var hay = (c.full + ' ' + c.speciesName + ' ' + c.label + ' ' + (c.alias || '')).toLowerCase();
      if (hay.indexOf(q) >= 0) out.push(c);
    });
    return out;
  }

  function buildDefaultModel() { return buildModel(SPECIES, RECIPES); }

  return {
    TIER_NAME: TIER_NAME, TIER_LABEL: TIER_LABEL,
    buildModel: buildModel, buildDefaultModel: buildDefaultModel,
    pairKey: pairKey, allowed: allowed, primaryRecipe: primaryRecipe, recipeForPair: recipeForPair,
    generation: generation, getTree: getTree, plan: plan, canBreedNow: canBreedNow, nextTargets: nextTargets,
    capStatus: capStatus, formulaText: formulaText, tierName: tierName, tierLabel: tierLabel, searchColors: searchColors
  };
});
