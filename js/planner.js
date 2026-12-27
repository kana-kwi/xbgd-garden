/* 星布谷地 · 花圃 — 核心逻辑（纯函数，浏览器与 bun test 共用）
 * 不依赖 DOM。数据来自 globalThis.XBGD_SPECIES / XBGD_RECIPES / XBGD_MECHANICS / XBGD_PINYIN。
 */
(function (root, factory) {
  var api = factory(root.XBGD_SPECIES || [], root.XBGD_RECIPES || [], root.XBGD_MECHANICS || {}, root.XBGD_PINYIN || {});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XBGDPlanner = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SPECIES, RECIPES, MECH, PINYIN) {
  'use strict';

  var TIER_NAME = ['白', '蓝', '紫', '金'];
  var TIER_LABEL = ['普通', '优质', '珍稀', '特等'];
  var STATUS_RANK = { verified: 0, alt: 1, candidate: 2 };

  // 汉字 → 拼音（不带声调）；表里没有的字忽略
  function pyOf(text) {
    var out = '';
    String(text || '').split('').forEach(function (ch) { if (PINYIN[ch]) out += PINYIN[ch]; });
    return out;
  }
  function pyInitials(text) {
    var out = '';
    String(text || '').split('').forEach(function (ch) { if (PINYIN[ch]) out += PINYIN[ch].charAt(0); });
    return out;
  }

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
        // 拼音检索字段：全名/别名的连写拼音、首字母，以及花种名的拼音
        c.py = (pyOf(c.full) + ' ' + pyOf(c.alias)).trim();
        c.pyi = (pyInitials(c.full) + ' ' + pyInitials(c.alias)).trim();
        c.speciesPy = pyOf(sp.name) + ' ' + pyInitials(sp.name);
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

  // 规划用的“共享库存池”：库存只在这里被占用和补充，
  // 每株花只能占一个亲本位（占用后不再可用于另一对）。
  function createEngine(model, invIn, opts) {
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

    return { pool: pool, steps: steps, buys: buys, missing: missing, supply: supply };
  }

  function sortedSteps(model, stepsMap) {
    return Array.from(stepsMap.values()).sort(function (x, y) {
      return x.gen - y.gen || model.colors.get(x.out).tier - model.colors.get(y.out).tier;
    });
  }
  function sortedBuys(model, buysMap) {
    var buyList = [];
    buysMap.forEach(function (count, id) { buyList.push({ id: id, count: count }); });
    buyList.sort(function (x, y) {
      var cx = model.colors.get(x.id), cy = model.colors.get(y.id);
      return cx.species.localeCompare(cy.species) || cx.tier - cy.tier;
    });
    return buyList;
  }
  function sortedMissing(missingMap) {
    var missingList = [];
    missingMap.forEach(function (need, id) { missingList.push({ id: id, need: need }); });
    return missingList;
  }

  // 培育规划：给定库存（fullId -> 实际株数，0–99 的整数），算出买什么、按什么顺序培育
  // 每株花只能占一个“亲本位”：同一花色若出现在两对不同的亲本里，需要两株（池子会被占用）。
  function plan(model, targetId, invIn, opts) {
    var eng = createEngine(model, invIn, opts);
    var ok = eng.supply(targetId, 1);
    return {
      target: targetId, ok: ok, steps: sortedSteps(model, eng.steps), buys: sortedBuys(model, eng.buys),
      missing: sortedMissing(eng.missing),
      alreadyOwned: (Number(invIn && invIn[targetId]) || 0) > 0,
      gen: ok ? generation(model, targetId, opts) : -1
    };
  }

  // 多目标规划：所有目标共用同一份库存池，同一株花不会被两个目标重复占用。
  // 目标本身也会被当作“要留下的花”：如果它作为另一个目标的亲本被用掉，会再补一株。
  function planMulti(model, targetIds, invIn, opts) {
    var eng = createEngine(model, invIn, opts);
    var seen = new Set();
    var targets = [];
    (targetIds || []).forEach(function (id) {
      if (seen.has(id) || !model.colors.has(id)) return;
      seen.add(id);
      targets.push({
        id: id, ok: eng.supply(id, 1),
        alreadyOwned: (Number(invIn && invIn[id]) || 0) > 0,
        gen: 0
      });
    });
    // 补一遍：目标花色若刚才被当作别的目标的亲本用掉，再备一株留下
    targets.forEach(function (t) { if (t.ok) t.ok = eng.supply(t.id, 1); });
    targets.forEach(function (t) { t.gen = t.ok ? generation(model, t.id, opts) : -1; });
    return {
      ok: targets.length > 0 && targets.every(function (t) { return t.ok; }),
      partial: targets.some(function (t) { return t.ok; }),
      targets: targets, steps: sortedSteps(model, eng.steps), buys: sortedBuys(model, eng.buys),
      missing: sortedMissing(eng.missing)
    };
  }

  // 结合每日品质上限，估算每一步“最早第几天能收完”（第 1 天 = 今天）。
  // steps 需按培育顺序排列（gen 升序；亲本步骤一定排在子代之前）；today 同 capStatus 入参。
  // 口径：当天还没用完的品质名额可以马上用；同一天多对亲本争同一品质名额时按步骤顺序先到先得。
  // 返回 { days: [与 steps 对齐的最早天数], totalDays }
  function schedule(model, steps, today, capsOverride) {
    var caps = capsOverride || (MECH && MECH.caps && MECH.caps.value) || { 0: 10, 1: 10, 2: 8, 3: 6 };
    var used = { 1: {} };
    [0, 1, 2, 3].forEach(function (t) { used[1][t] = Math.max(0, Number(today && today[t]) || 0); });
    function usedOn(day, tier) { if (!used[day]) used[day] = {}; return used[day][tier] || 0; }
    var finish = new Map();
    var days = [];
    var total = 0;
    (steps || []).forEach(function (st) {
      var start = 1;
      if (finish.has(st.a)) start = Math.max(start, finish.get(st.a));
      if (finish.has(st.b)) start = Math.max(start, finish.get(st.b));
      var color = model.colors.get(st.out);
      var tier = color ? color.tier : 0;
      var cap = Number(caps[tier]) || 0;
      var need = Math.max(1, Number(st.count) || 1);
      var day = start;
      while (day < 400) {
        var avail = Math.max(0, cap - usedOn(day, tier));
        if (avail > 0) {
          var take = Math.min(avail, need);
          used[day][tier] = usedOn(day, tier) + take;
          need -= take;
          if (need <= 0) break;
        }
        day++;
      }
      finish.set(st.out, day);
      days.push(day);
      if (day > total) total = day;
    });
    return { days: days, totalDays: total };
  }

  // 采摘退化次数：蓝 7 / 紫 6 / 金 5；基础色返回 0
  function degradationTimes(tier) {
    var d = MECH && MECH.degradation;
    var n = d ? Number(d[tier]) : 0;
    return n > 0 ? n : 0;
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

  // 按当前库存（真实数量）算每一步「现在最多能开几对」：把现有库存尽量用上、按步骤顺序占用，
  // 同一株只当一次亲本；后代今天还不能当亲本，所以不计入。多开几对 = 并行多攒子代、更快凑齐下一步。
  // steps 与 plan().steps 相同（按代数升序）；返回 { pairs: [与 steps 对齐], totalPairs, plants }（plants = 用到的亲本株数）
  function startNow(model, steps, invIn) {
    var pool = {};
    Object.keys(invIn || {}).forEach(function (k) { pool[k] = Math.max(0, Math.floor(Number(invIn[k]) || 0)); });
    var pairs = [], total = 0, plants = 0;
    (steps || []).forEach(function (st) {
      var can = st.a === st.b ? Math.floor((pool[st.a] || 0) / 2) : Math.min(pool[st.a] || 0, pool[st.b] || 0);
      var n = Math.max(0, can | 0);
      if (n > 0) {
        if (st.a === st.b) pool[st.a] -= n * 2; else { pool[st.a] -= n; pool[st.b] -= n; }
        total += n; plants += n * 2;
      }
      pairs.push(n);
    });
    return { pairs: pairs, totalPairs: total, plants: plants };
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

  // 一个花色用于搜索的全部文本：名称、花种、短标签、别名、拼音（连写 + 首字母）
  function searchText(c) {
    return (c.full + ' ' + c.speciesName + ' ' + c.label + ' ' + (c.alias || '') + ' ' +
      (c.py || '') + ' ' + (c.pyi || '') + ' ' + (c.speciesPy || '')).toLowerCase();
  }

  // 搜索：名称 / 别名 / 花种 / 拼音（全拼或首字母）包含匹配
  function searchColors(model, q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    model.colors.forEach(function (c) {
      if (searchText(c).indexOf(q) >= 0) out.push(c);
    });
    return out;
  }

  function buildDefaultModel() { return buildModel(SPECIES, RECIPES); }

  return {
    TIER_NAME: TIER_NAME, TIER_LABEL: TIER_LABEL,
    buildModel: buildModel, buildDefaultModel: buildDefaultModel,
    pairKey: pairKey, allowed: allowed, primaryRecipe: primaryRecipe, recipeForPair: recipeForPair,
    generation: generation, getTree: getTree, plan: plan, planMulti: planMulti, schedule: schedule,
    canBreedNow: canBreedNow, nextTargets: nextTargets, startNow: startNow,
    capStatus: capStatus, formulaText: formulaText, tierName: tierName, tierLabel: tierLabel,
    searchColors: searchColors, searchText: searchText, degradationTimes: degradationTimes,
    pyOf: pyOf, pyInitials: pyInitials
  };
});
