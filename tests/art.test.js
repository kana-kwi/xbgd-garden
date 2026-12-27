const { test, expect } = require('bun:test');
const path = require('path');
require(path.join(__dirname, '..', 'data', 'flowers.js'));
require(path.join(__dirname, '..', 'data', 'recipes.js'));
require(path.join(__dirname, '..', 'data', 'mechanics.js'));
const P = require(path.join(__dirname, '..', 'js', 'planner.js'));
require(path.join(__dirname, '..', 'js', 'art.js'));
const model = P.buildDefaultModel();
const Art = globalThis.XBGDArt;

test('自绘插图：14 种花型，93 个花色都能生成合法 SVG 且各不相同', () => {
  expect(Art.shapes.length).toBe(14);
  model.speciesOrder.forEach((sid) => expect(Art.shapes).toContain(sid));
  const seen = new Set();
  model.colors.forEach((c) => {
    const s = Art.svg(c, 'sm');
    expect(s.startsWith('<svg class="fl t' + c.tier + ' sm" viewBox="0 0 48 48"')).toBe(true);
    expect(s.endsWith('</svg>')).toBe(true);
    expect(/undefined|NaN|null/.test(s)).toBe(false);
    expect(s.includes('<path') || s.includes('<circle') || s.includes('<ellipse')).toBe(true);
    seen.add(s);
  });
  expect(seen.size).toBe(model.colors.size);
});

test('自绘插图：每个花种的花型骨架不同；同花种不同颜色颜色不同', () => {
  const skeleton = {};
  model.speciesOrder.forEach((sid) => {
    const c = model.colorsBySpecies.get(sid)[0];
    skeleton[sid] = Art.svg(c, '').replace(/#[0-9a-f]{6}/gi, '#').replace(/(fill|stroke)-opacity="[^"]*"/g, '');
  });
  expect(new Set(Object.values(skeleton)).size).toBe(14);
  expect(Art.svg(model.colors.get('lily-C'))).not.toBe(Art.svg(model.colors.get('lily-V')));
});

test('自绘插图：尺寸类名、品质类名与兜底', () => {
  // 黑绒百合是紫色（tier 2）
  expect(Art.svg(model.colors.get('lily-K'), 'lg').startsWith('<svg class="fl t2 lg"')).toBe(true);
  expect(Art.svg(model.colors.get('lily-K'), '').startsWith('<svg class="fl t2"')).toBe(true);
  // 空输入 / 未知花种 / 坏色值都不抛错，退回默认花型与灰色
  expect(Art.svg(null, 'md').startsWith('<svg class="fl t0 md"')).toBe(true);
  const unk = Art.svg({ species: 'unknown', hex: 'not-a-color' }, 'xs');
  expect(unk.startsWith('<svg class="fl t0 xs"')).toBe(true);
  expect(/undefined|NaN/.test(unk)).toBe(false);
  expect(() => Art.svg({ species: 'rose', hex: '#12', hex2: '' })).not.toThrow();
});
