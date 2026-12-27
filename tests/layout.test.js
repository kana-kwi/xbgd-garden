const { test, expect } = require('bun:test');
const path = require('path');
require(path.join(__dirname, '..', 'data', 'flowers.js'));
require(path.join(__dirname, '..', 'data', 'recipes.js'));
require(path.join(__dirname, '..', 'data', 'mechanics.js'));
const P = require(path.join(__dirname, '..', 'js', 'planner.js'));
const G = require(path.join(__dirname, '..', 'js', 'layout.js'));
const model = P.buildDefaultModel();

test('孤立的一对青百合：有效配对、有 10 个可达空格、无问题', () => {
  const grid = [
    [null, null, null, null, null],
    [null, 'lily-C', 'lily-C', null, null],
    [null, null, null, null, null]
  ];
  const res = G.analyze(model, grid, {});
  expect(res.stats.plants).toBe(2);
  expect(res.stats.validPairs).toBe(1);
  expect(res.stats.growablePairs).toBe(1);
  expect(res.pairs[0].openSpaces.length).toBe(10);
  expect(res.issues.length).toBe(0);
});

test('相邻但无配方（白百合+青百合）→ info；被围死 → warn', () => {
  const grid = [
    ['X', 'X', 'X', 'X', 'X'],
    ['X', 'lily-W', 'lily-C', 'X', 'X'],
    ['X', 'X', 'X', 'X', 'X']
  ];
  const res = G.analyze(model, grid, {});
  expect(res.stats.validPairs).toBe(0);
  expect(res.issues.map((i) => i.code)).toEqual(['no-recipe', 'no-space'].slice(0, 1));
  const grid2 = [
    ['lily-W', 'X', 'X'],
    ['X', 'X', 'X'],
    ['X', 'X', 'X']
  ];
  const res2 = G.analyze(model, grid2, {});
  expect(res2.stats.validPairs).toBe(0);
});

test('有效配对但周围没有空格 → no-space', () => {
  const grid = [
    ['X', 'X', 'X', 'X'],
    ['X', 'lily-C', 'lily-C', 'X'],
    ['X', 'X', 'X', 'X']
  ];
  const res = G.analyze(model, grid, {});
  expect(res.stats.validPairs).toBe(1);
  expect(res.stats.growablePairs).toBe(0);
  expect(res.issues.map((i) => i.code)).toEqual(['no-space']);
});

test('串色风险：中间那株青百合同时挨着青百合和白百合', () => {
  const grid = [
    [null, null, null, null, null],
    [null, 'lily-C', 'lily-C', 'lily-W', null],
    [null, null, null, null, null]
  ];
  const res = G.analyze(model, grid, {});
  expect(res.stats.ambiguousPlants).toBe(1);
  expect(res.issues.filter((i) => i.code === 'ambiguous').length).toBe(1);
  expect(res.stats.validPairs).toBe(1);
});

test('不同花种相邻不配对也不报问题', () => {
  const grid = [
    ['lily-C', 'daisy-C', null],
    [null, null, null]
  ];
  const res = G.analyze(model, grid, {});
  expect(res.stats.pairs).toBe(0);
  expect(res.issues.length).toBe(0);
});

test('待验证配方默认不参与校验，打开开关后参与', () => {
  const grid = [
    [null, null, null, null],
    [null, 'petunia-W', 'petunia-R', null],
    [null, null, null, null]
  ];
  expect(G.analyze(model, grid, {}).stats.validPairs).toBe(0);
  expect(G.analyze(model, grid, { includeUnverified: true }).stats.validPairs).toBe(1);
});

test('本盘能配出：有效配对按子代花色归并', () => {
  const grid = [
    [null, null, null, null, null, null, null],
    [null, 'lily-C', 'lily-C', 'X', 'lily-C', 'lily-C', null],
    [null, null, null, null, null, null, null]
  ];
  const res = G.analyze(model, grid, {});
  expect(res.outputs.map((o) => o.id)).toEqual(['lily-V']);
  expect(res.outputs[0].pairs.length).toBe(2);
  expect(res.outputs[0].canGrow).toBe(2);
  expect(res.stats.outputs).toBe(1);
});

test('本盘能配出：待验证配方默认不计入，打开开关后计入', () => {
  const grid = [
    [null, null, null, null],
    [null, 'petunia-W', 'petunia-R', null],
    [null, null, null, null]
  ];
  expect(G.analyze(model, grid, {}).outputs).toEqual([]);
  const res = G.analyze(model, grid, { includeUnverified: true });
  expect(res.outputs.map((o) => o.id)).toEqual(['petunia-M']);
});

test('本盘能配出：被围死的有效配对仍列出，但 canGrow 为 0', () => {
  const grid = [
    ['X', 'X', 'X', 'X'],
    ['X', 'lily-C', 'lily-C', 'X'],
    ['X', 'X', 'X', 'X']
  ];
  const res = G.analyze(model, grid, {});
  expect(res.outputs.length).toBe(1);
  expect(res.outputs[0].canGrow).toBe(0);
  expect(res.outputs[0].pairs.length).toBe(1);
});

test('排布建议：6×8 最多 4 对，每对 10 个专属空格、互不串色、无校验问题', () => {
  const sug = G.suggest(model, [{ a: 'lily-C', b: 'lily-C', pairs: 3 }], 6, 8, {});
  expect(sug.capacity).toBe(4);
  expect(sug.perRow).toBe(2);
  expect(sug.bands).toBe(2);
  expect(sug.placed.map((p) => [p.r, p.c, p.a, p.b])).toEqual([[1, 1, 'lily-C', 'lily-C'], [1, 5, 'lily-C', 'lily-C'], [4, 1, 'lily-C', 'lily-C']]);
  expect(sug.skipped).toEqual([]);
  const res = G.analyze(model, sug.grid, {});
  expect(res.stats.plants).toBe(6);
  expect(res.stats.validPairs).toBe(3);
  expect(res.stats.growablePairs).toBe(3);
  expect(res.pairs.map((p) => p.openSpaces.length)).toEqual([10, 10, 10]);
  expect(res.issues).toEqual([]);
  expect(res.outputs.map((o) => o.id)).toEqual(['lily-V']);
  expect(sug.grid.length).toBe(6);
  expect(sug.grid.every((row) => row.length === 8)).toBe(true);
});

test('排布建议：摆满后多出来的对记入 skipped', () => {
  const sug = G.suggest(model, [{ a: 'lily-C', b: 'lily-C', pairs: 6 }], 6, 8, {});
  expect(sug.placed.length).toBe(4);
  expect(sug.skipped).toEqual([{ a: 'lily-C', b: 'lily-C', pairs: 2, job: 0 }]);
  const res = G.analyze(model, sug.grid, {});
  expect(res.stats.validPairs).toBe(4);
  expect(res.stats.growablePairs).toBe(4);
  expect(res.pairs.every((p) => p.openSpaces.length === 10)).toBe(true);
  expect(res.issues).toEqual([]);
});

test('排布建议：棋盘尺寸决定容量（6×6 → 4，8×8 → 4，12×14 → 16，太窄摆不下）', () => {
  const jobs = [{ a: 'lily-C', b: 'lily-C', pairs: 20 }];
  const s66 = G.suggest(model, [{ a: 'lily-C', b: 'lily-C', pairs: 4 }], 6, 6, {});
  expect(s66.capacity).toBe(4);
  expect(s66.placed.map((p) => [p.r, p.c])).toEqual([[1, 0], [1, 4], [4, 0], [4, 4]]);
  const s88 = G.suggest(model, jobs, 8, 8, {});
  expect(s88.capacity).toBe(4);
  expect(s88.placed.map((p) => [p.r, p.c])).toEqual([[2, 1], [2, 5], [5, 1], [5, 5]]);
  expect(G.analyze(model, s88.grid, {}).stats.growablePairs).toBe(4);
  const s1214 = G.suggest(model, jobs, 12, 14, {});
  expect(s1214.capacity).toBe(16);
  expect(s1214.placed.length).toBe(16);
  expect(s1214.skipped).toEqual([{ a: 'lily-C', b: 'lily-C', pairs: 4, job: 0 }]);
  const big = G.analyze(model, s1214.grid, {});
  expect(big.stats.validPairs).toBe(16);
  expect(big.stats.growablePairs).toBe(16);
  expect(big.issues).toEqual([]);
  // 贴边的对周围只有 7 格，仍算可长
  expect(big.pairs.every((p) => p.openSpaces.length >= 7)).toBe(true);
  const s28 = G.suggest(model, jobs, 2, 8, {});
  expect(s28.capacity).toBe(0);
  expect(s28.placed).toEqual([]);
  expect(s28.skipped.length).toBe(1);
  expect(G.suggest(model, jobs, 6, 1, {}).capacity).toBe(0);
  // 3×3 只摆得下 1 对
  const s33 = G.suggest(model, [{ a: 'lily-C', b: 'lily-C', pairs: 3 }], 3, 3, {});
  expect(s33.capacity).toBe(1);
  expect(s33.placed.map((p) => [p.r, p.c])).toEqual([[1, 0]]);
  expect(s33.skipped).toEqual([{ a: 'lily-C', b: 'lily-C', pairs: 2, job: 0 }]);
});

test('排布建议：按优先级排，无效配方跳过，不同花种各排各的', () => {
  const jobs = [
    { a: 'lily-W', b: 'lily-C', pairs: 1 },   // 无配方 → 跳过
    { a: 'lily-C', b: 'lily-C', pairs: 2 },
    { a: 'bell-C', b: 'bell-Y', pairs: 1 }
  ];
  const sug = G.suggest(model, jobs, 6, 8, {});
  expect(sug.placed.map((p) => [p.a, p.b, p.job])).toEqual([['lily-C', 'lily-C', 1], ['lily-C', 'lily-C', 1], ['bell-C', 'bell-Y', 2]]);
  expect(sug.skipped).toEqual([{ a: 'lily-W', b: 'lily-C', pairs: 1, job: 0 }]);
  const res = G.analyze(model, sug.grid, {});
  expect(res.stats.validPairs).toBe(3);
  expect(res.stats.growablePairs).toBe(3);
  expect(res.issues).toEqual([]);
  expect(res.outputs.map((o) => o.id).sort()).toEqual(['bell-B', 'lily-V']);
});

test('排布建议：待验证配方默认跳过，打开开关后参与；空任务返回空盘', () => {
  const jobs = [{ a: 'bell-C', b: 'bell-Y', pairs: 1 }, { a: 'petunia-P', b: 'petunia-P', pairs: 1 }];
  const off = G.suggest(model, jobs, 6, 8, {});
  expect(off.placed.map((p) => [p.a, p.b])).toEqual([['bell-C', 'bell-Y']]);
  expect(off.skipped).toEqual([{ a: 'petunia-P', b: 'petunia-P', pairs: 1, job: 1 }]);
  const on = G.suggest(model, jobs, 6, 8, { includeUnverified: true });
  expect(on.placed.map((p) => [p.a, p.b])).toEqual([['bell-C', 'bell-Y'], ['petunia-P', 'petunia-P']]);
  expect(on.skipped).toEqual([]);
  const empty = G.suggest(model, [], 6, 8, {});
  expect(empty.placed).toEqual([]);
  expect(empty.capacity).toBe(4);
  expect(empty.grid.every((row) => row.every((v) => v === null))).toBe(true);
});
