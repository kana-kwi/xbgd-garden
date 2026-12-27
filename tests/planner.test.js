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

test('拼音搜索：全拼、首字母、花种拼音都能命中', () => {
  expect(P.searchColors(model, 'qingbaihe').map((c) => c.id)).toContain('lily-C');
  expect(P.searchColors(model, 'qbh').map((c) => c.id)).toContain('lily-C');
  const lily = P.searchColors(model, 'baihe').map((c) => c.id);
  expect(lily.length).toBe(6);
  expect(P.searchColors(model, 'xiangbinchuju').map((c) => c.id)).toEqual(['daisy-P']);
  expect(P.searchColors(model, 'xiangbin').map((c) => c.id)).toContain('daisy-P');
  expect(P.searchColors(model, 'songyemudan').length).toBe(8);
  expect(P.searchColors(model, 'aiqianniu').length).toBe(6);
  expect(P.searchColors(model, 'qingbaihe').length).toBe(1);
  expect(model.colors.get('lily-K').py).toBe('heirongbaihe');
  expect(model.colors.get('lily-K').pyi).toBe('hrbh');
});

test('采摘退化次数：蓝 7 / 紫 6 / 金 5，基础色无退化', () => {
  expect([0, 1, 2, 3].map((t) => P.degradationTimes(t))).toEqual([0, 7, 6, 5]);
});

test('多目标规划：紫霞百合 + 黑绒百合共用库存池', () => {
  const res = P.planMulti(model, ['lily-V', 'lily-K'], {}, {});
  expect(res.ok).toBe(true);
  expect(res.targets.map((t) => [t.id, t.ok, t.gen, t.alreadyOwned])).toEqual([
    ['lily-V', true, 1, false],
    ['lily-K', true, 2, false]
  ]);
  // 紫霞：2 株给黑绒当亲本 + 1 株留下 = 3 株；每株紫霞要 2 株青百合
  expect(res.steps.map((s) => [s.out, s.count])).toEqual([['lily-V', 3], ['lily-K', 1]]);
  expect(res.buys.map((b) => [b.id, b.count])).toEqual([['lily-C', 6]]);
});

test('多目标规划：已有 1 株紫霞百合时，会补足当亲本和被留下的份', () => {
  const res = P.planMulti(model, ['lily-V', 'lily-K'], { 'lily-V': 1 }, {});
  expect(res.ok).toBe(true);
  expect(res.targets[0].alreadyOwned).toBe(true);
  expect(res.steps.map((s) => [s.out, s.count])).toEqual([['lily-V', 2], ['lily-K', 1]]);
  expect(res.buys.map((b) => [b.id, b.count])).toEqual([['lily-C', 4]]);
});

test('多目标规划：重复目标只算一次；不可达目标单独标失败', () => {
  const dup = P.planMulti(model, ['lily-V', 'lily-V', 'lily-V'], {}, {});
  expect(dup.targets.length).toBe(1);
  expect(dup.steps.map((s) => [s.out, s.count])).toEqual([['lily-V', 1]]);

  const mixed = P.planMulti(model, ['lily-V', 'petunia-M'], {}, {});
  expect(mixed.ok).toBe(false);
  expect(mixed.partial).toBe(true);
  expect(mixed.targets.map((t) => [t.id, t.ok])).toEqual([['lily-V', true], ['petunia-M', false]]);
  expect(mixed.missing.map((m) => m.id)).toEqual(['petunia-M']);
  expect(P.planMulti(model, ['petunia-M'], {}, { includeUnverified: true }).ok).toBe(true);
});

test('多目标规划：两个目标共用同一个中间色时不会重复生产', () => {
  // 星漫风铃草（走 淡蓝+绯粉）需要 淡蓝 和 绯粉；同时把 绯粉 当目标：绯粉已被用掉，需要再生产 1 株留着
  const res = P.planMulti(model, ['bell-F', 'bell-G'], {}, {});
  expect(res.ok).toBe(true);
  const counts = Object.fromEntries(res.steps.map((s) => [s.out, s.count]));
  // 绯粉要做两份（一份留着、一份给星漫当亲本），每份绯粉各要一株浅粉
  expect(counts['bell-P']).toBe(2);
  expect(counts['bell-B']).toBe(1);
  expect(counts['bell-F']).toBe(2);
  expect(counts['bell-G']).toBe(1);
  const buys = Object.fromEntries(res.buys.map((b) => [b.id, b.count]));
  expect(buys).toEqual({ 'bell-W': 4, 'bell-Y': 3, 'bell-C': 1 });
});

test('最早天数估算：默认今天名额充足时全部第 1 天', () => {
  const res = P.plan(model, 'bell-G', {}, {});
  const sch = P.schedule(model, res.steps, {});
  expect(sch.days).toEqual([1, 1, 1, 1]);
  expect(sch.totalDays).toBe(1);
  expect(P.schedule(model, [], {}).totalDays).toBe(0);
});

test('最早天数估算：蓝色今天已达上限 → 第 2 天', () => {
  const res = P.plan(model, 'bell-G', {}, {});
  const sch = P.schedule(model, res.steps, { 1: 10 });
  expect(sch.days).toEqual([2, 2, 2, 2]);
  expect(sch.totalDays).toBe(2);
});

test('最早天数估算：受每日上限约束时按天累加，后续步骤顺延', () => {
  const res = P.plan(model, 'lily-K', {}, {});
  // 紫霞百合每次 2 株，蓝色上限每天只有 1 → 分两天，黑绒顺延到第 2 天
  const sch = P.schedule(model, res.steps, {}, { 0: 10, 1: 1, 2: 8, 3: 6 });
  expect(sch.days).toEqual([2, 2]);
  expect(sch.totalDays).toBe(2);
  // 今天蓝色已得 9（还剩 1 个名额）→ 同样 2 天
  expect(P.schedule(model, res.steps, { 1: 9 }).totalDays).toBe(2);
  // 今天蓝色已得 8（还剩 2 个名额）→ 今天就能完成紫霞，黑绒也在今天
  expect(P.schedule(model, res.steps, { 1: 8 }).days).toEqual([1, 1]);
});

test('库存按实际株数：青百合 1 株只缺 1 株，2 株及以上不用再买', () => {
  expect(P.plan(model, 'lily-K', {}, {}).buys).toEqual([{ id: 'lily-C', count: 2 }]);
  expect(P.plan(model, 'lily-K', { 'lily-C': 1 }, {}).buys).toEqual([{ id: 'lily-C', count: 1 }]);
  expect(P.plan(model, 'lily-K', { 'lily-C': 2 }, {}).buys).toEqual([]);
  // 多出来的库存留着，不会被多算成步骤
  const r5 = P.plan(model, 'lily-K', { 'lily-C': 5 }, {});
  expect(r5.steps.map((s) => [s.out, s.count])).toEqual([['lily-V', 2], ['lily-K', 1]]);
  expect(r5.buys).toEqual([]);
  expect(r5.ok).toBe(true);
});

test('现在能开几对：把库存尽量用上、按步骤顺序占用，后代今天不算', () => {
  const steps = P.plan(model, 'lily-K', {}, {}).steps; // 紫霞：青×青；黑绒：紫霞×紫霞
  expect(P.startNow(model, steps, {})).toEqual({ pairs: [0, 0], totalPairs: 0, plants: 0 });
  expect(P.startNow(model, steps, { 'lily-C': 1 })).toEqual({ pairs: [0, 0], totalPairs: 0, plants: 0 });
  // 2 株青百合只能开 1 对青×青；3 株也是 1 对（剩下 1 株不够一对）
  expect(P.startNow(model, steps, { 'lily-C': 2 })).toEqual({ pairs: [1, 0], totalPairs: 1, plants: 2 });
  expect(P.startNow(model, steps, { 'lily-C': 3 })).toEqual({ pairs: [1, 0], totalPairs: 1, plants: 2 });
  // 5 株青百合 → 2 对青×青（用掉 4 株）；紫霞要等长出来，今天黑绒还开不了
  expect(P.startNow(model, steps, { 'lily-C': 5 })).toEqual({ pairs: [2, 0], totalPairs: 2, plants: 4 });
  // 青 5 + 紫霞 2 → 2 对青×青 + 1 对紫霞×紫霞
  expect(P.startNow(model, steps, { 'lily-C': 5, 'lily-V': 2 })).toEqual({ pairs: [2, 1], totalPairs: 3, plants: 6 });
  // 只有紫霞 2 株 → 只能开 1 对紫霞×紫霞
  expect(P.startNow(model, steps, { 'lily-V': 2 })).toEqual({ pairs: [0, 1], totalPairs: 1, plants: 2 });
  // 只有目标本身 → 一对也开不了
  expect(P.startNow(model, steps, { 'lily-K': 1 }).totalPairs).toBe(0);
});

test('现在能开几对：风铃草四步，同一步可多开、后面的步骤等子代', () => {
  const res = P.plan(model, 'bell-G', { 'bell-C': 3, 'bell-Y': 4, 'bell-W': 4 }, {});
  // 淡蓝（青×黄）、浅粉（白×白）、绯粉（黄×浅粉）、星漫（淡蓝×绯粉）
  expect(res.steps.map((s) => s.out)).toEqual(['bell-B', 'bell-P', 'bell-F', 'bell-G']);
  // 青 3 + 黄 4 → 3 对淡蓝；白 4 → 2 对浅粉；绯粉、星漫要等前面的子代
  expect(P.startNow(model, res.steps, { 'bell-C': 3, 'bell-Y': 4, 'bell-W': 4 })).toEqual({ pairs: [3, 2, 0, 0], totalPairs: 5, plants: 10 });
  expect(P.startNow(model, res.steps, { 'bell-C': 2, 'bell-W': 2 })).toEqual({ pairs: [0, 1, 0, 0], totalPairs: 1, plants: 2 });
});

test('现在能开几对：多目标合并步骤时也按库存占用', () => {
  const res = P.planMulti(model, ['lily-V', 'lily-K'], {}, {});
  expect(res.steps.map((s) => [s.out, s.count])).toEqual([['lily-V', 3], ['lily-K', 1]]);
  expect(P.startNow(model, res.steps, { 'lily-C': 6 })).toEqual({ pairs: [3, 0], totalPairs: 3, plants: 6 });
  expect(P.startNow(model, res.steps, { 'lily-C': 4, 'lily-V': 2 })).toEqual({ pairs: [2, 1], totalPairs: 3, plants: 6 });
});
