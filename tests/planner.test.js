const { test, expect } = require('bun:test');
const path = require('path');
require(path.join(__dirname, '..', 'data', 'flowers.js'));
require(path.join(__dirname, '..', 'data', 'recipes.js'));
require(path.join(__dirname, '..', 'data', 'mechanics.js'));
const P = require(path.join(__dirname, '..', 'js', 'planner.js'));
const model = P.buildDefaultModel();
const id = (s) => s;

test('数据规模：14 花种 / 93 花色 / 48 已证实 + 1 备选 + 3 候选', () => {
  expect(model.species.size).toBe(14);
  expect(model.colors.size).toBe(93);
  const by = (s) => model.recipes.filter((r) => r.status === s).length;
  expect(by('verified')).toBe(48);
  expect(by('alt')).toBe(1);
  expect(by('candidate')).toBe(3);
});

test('花色 id 唯一，配方引用的花色都存在且同花种', () => {
  const seen = new Set();
  model.colors.forEach((c) => { expect(seen.has(c.id)).toBe(false); seen.add(c.id); });
  model.recipes.forEach((r) => {
    expect(model.colors.has(r.a)).toBe(true);
    expect(model.colors.has(r.b)).toBe(true);
    expect(model.colors.has(r.out)).toBe(true);
    expect(r.a.startsWith(r.species + '-')).toBe(true);
    expect(r.b.startsWith(r.species + '-')).toBe(true);
    expect(r.out.startsWith(r.species + '-')).toBe(true);
  });
});

test('每条配方：子代品质 = 更稀有亲本品质 + 1，且子代不是基础色', () => {
  model.recipes.forEach((r) => {
    const a = model.colors.get(r.a), b = model.colors.get(r.b), o = model.colors.get(r.out);
    expect(o.base).toBe(false);
    expect(o.tier).toBe(Math.max(a.tier, b.tier) + 1);
  });
});

test('除矮牵牛 3 个杂交色外，每个花色都有已证实配方', () => {
  model.colors.forEach((c) => {
    if (c.base) return;
    const rec = P.primaryRecipe(model, c.id, {});
    if (c.species === 'petunia') expect(rec).toBe(null);
    else expect(rec).not.toBe(null);
  });
});

test('从零开始都能培育出全部 48 个已证实杂交色；矮牵牛 3 色需打开待验证配方', () => {
  let okCount = 0;
  model.colors.forEach((c) => {
    if (c.base) return;
    const res = P.plan(model, c.id, {}, {});
    if (c.species === 'petunia') {
      expect(res.ok).toBe(false);
      expect(P.plan(model, c.id, {}, { includeUnverified: true }).ok).toBe(true);
    } else {
      expect(res.ok).toBe(true);
      expect(res.steps[res.steps.length - 1].out).toBe(c.id);
      okCount++;
    }
  });
  expect(okCount).toBe(48);
});

test('黑绒百合：青×2 → 紫霞×2 → 黑绒，买 2 株青百合', () => {
  const res = P.plan(model, 'lily-K', {}, {});
  expect(res.ok).toBe(true);
  expect(res.gen).toBe(2);
  expect(res.buys.map((b) => [b.id, b.count])).toEqual([['lily-C', 2]]);
  expect(res.steps.map((s) => [s.out, s.count, s.gen, s.self])).toEqual([
    ['lily-V', 2, 1, true],
    ['lily-K', 1, 2, true]
  ]);
});

test('奶桃小丽花：橙×黄→淡粉，青×黄→奶黄，淡粉+奶黄→奶桃；黄需要 2 株', () => {
  const res = P.plan(model, 'dahlia-T', {}, {});
  expect(res.ok).toBe(true);
  const buys = Object.fromEntries(res.buys.map((b) => [b.id, b.count]));
  expect(buys).toEqual({ 'dahlia-O': 1, 'dahlia-Y': 2, 'dahlia-C': 1 });
  expect(res.steps.map((s) => s.out)).toEqual(['dahlia-P', 'dahlia-H', 'dahlia-T']);
});

test('已有 1 株紫霞百合时，只需再凑 1 株紫霞百合', () => {
  const res = P.plan(model, 'lily-K', { 'lily-V': 1 }, {});
  expect(res.ok).toBe(true);
  const buys = Object.fromEntries(res.buys.map((b) => [b.id, b.count]));
  expect(buys).toEqual({ 'lily-C': 2 });
  expect(res.steps.find((s) => s.out === 'lily-V').count).toBe(1);
});

test('已有目标花色时 alreadyOwned 为 true 且不需要任何步骤', () => {
  const res = P.plan(model, 'lily-K', { 'lily-K': 1 }, {});
  expect(res.ok).toBe(true);
  expect(res.alreadyOwned).toBe(true);
  expect(res.steps.length).toBe(0);
  expect(res.buys.length).toBe(0);
});

test('星漫风铃草全流程：淡蓝需 黄+青，绯粉需 黄+浅粉，浅粉需 白×2', () => {
  const res = P.plan(model, 'bell-G', {}, {});
  expect(res.ok).toBe(true);
  const buys = Object.fromEntries(res.buys.map((b) => [b.id, b.count]));
  expect(buys).toEqual({ 'bell-W': 2, 'bell-Y': 2, 'bell-C': 1 });
  expect(res.steps.map((s) => [s.out, s.gen])).toEqual([
    ['bell-B', 1], ['bell-P', 1], ['bell-F', 2], ['bell-G', 3]
  ]);
});

test('代数：寒霜冰凌花 / 星什紫罗兰 / 雾绒紫罗兰 / 香槟美人蕉 为 3 代', () => {
  ['ice-G', 'violet-S', 'violet-K', 'canna-G'].forEach((cid) => {
    expect(P.generation(model, cid, {})).toBe(3);
    expect(P.plan(model, cid, {}, {}).ok).toBe(true);
  });
  expect(P.generation(model, 'lily-W', {})).toBe(0);
});

test('canBreedNow / nextTargets 只认已证实配方（除非打开开关）', () => {
  const inv = { 'lily-C': 2, 'lily-W': 1, 'petunia-W': 1, 'petunia-R': 1 };
  const now = P.canBreedNow(model, inv, {});
  expect(now.map((x) => x.out)).toEqual(['lily-V']);
  const next = P.nextTargets(model, inv, {});
  expect(next.map((x) => x.out)).toEqual(['lily-V']);
  const nextAll = P.nextTargets(model, inv, { includeUnverified: true });
  expect(nextAll.map((x) => x.out).sort()).toEqual(['lily-V', 'petunia-M']);
});

test('今日上限：默认 10/10/8/6，并给出剩余', () => {
  const st = P.capStatus({ 1: 10, 2: 3 });
  expect(st.map((x) => [x.tier, x.cap, x.used, x.left, x.reached])).toEqual([
    [0, 10, 0, 10, false],
    [1, 10, 10, 0, true],
    [2, 8, 3, 5, false],
    [3, 6, 0,6, false]
  ]);
});

test('搜索：别名也能命中，如 香槟雏菊 / 炽夏帝王花 / 松叶牡丹', () => {
  expect(P.searchColors(model, '香槟').some((c) => c.id === 'daisy-P')).toBe(true);
  expect(P.searchColors(model, '炽夏').some((c) => c.id === 'protea-S')).toBe(true);
  expect(P.searchColors(model, '松叶牡丹').some((c) => c.id === 'ice-G')).toBe(false);
  expect(P.searchColors(model, '松叶牡丹').length).toBe(8);
});
