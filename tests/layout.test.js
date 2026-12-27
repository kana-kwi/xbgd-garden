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
