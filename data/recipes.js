/* 星布谷地 · 花圃 — 杂交配方
 * 亲本 a × b → 子代 out（同花种内用花色 code 表示；a === b 表示同色自交，需要两株同色花）
 * status:
 *   verified  — 48 条，Biligame Wiki 杂交图谱(2026-12-16)、杂交页(2026-12-23) 与 kazari-qwp 实测(2026-12-27) 一致
 *   alt       — 1 条，社区补充/待实机确认（默认不参与规划）
 *   candidate — 3 条，矮牵牛候选配方，仅 gamewith.ai 一家来源（默认不参与规划）
 */
globalThis.XBGD_RECIPES = [
  // 百合
  { s: 'lily', a: 'W', b: 'Y', out: 'H', status: 'verified' },
  { s: 'lily', a: 'C', b: 'C', out: 'V', status: 'verified' },
  { s: 'lily', a: 'V', b: 'V', out: 'K', status: 'verified' },
  // 雏菊
  { s: 'daisy', a: 'Y', b: 'W', out: 'P', status: 'verified' },
  { s: 'daisy', a: 'C', b: 'C', out: 'S', status: 'verified' },
  { s: 'daisy', a: 'S', b: 'P', out: 'V', status: 'verified' },
  // 月季
  { s: 'rose', a: 'P', b: 'B', out: 'C', status: 'verified' },
  { s: 'rose', a: 'T', b: 'T', out: 'H', status: 'verified' },
  { s: 'rose', a: 'C', b: 'C', out: 'K', status: 'verified' },
  // 帝王花
  { s: 'protea', a: 'P', b: 'W', out: 'T', status: 'verified' },
  { s: 'protea', a: 'R', b: 'R', out: 'M', status: 'verified' },
  { s: 'protea', a: 'M', b: 'M', out: 'S', status: 'verified' },
  // 朱顶红
  { s: 'amaryllis', a: 'R', b: 'W', out: 'T', status: 'verified' },
  { s: 'amaryllis', a: 'O', b: 'O', out: 'Y', status: 'verified' },
  { s: 'amaryllis', a: 'Y', b: 'Y', out: 'S', status: 'verified' },
  // 向日葵
  { s: 'sunflower', a: 'R', b: 'Y', out: 'O', status: 'verified' },
  { s: 'sunflower', a: 'G', b: 'G', out: 'H', status: 'verified' },
  { s: 'sunflower', a: 'H', b: 'O', out: 'P', status: 'verified' },
  // 风铃草
  { s: 'bell', a: 'W', b: 'W', out: 'P', status: 'verified' },
  { s: 'bell', a: 'C', b: 'Y', out: 'B', status: 'verified' },
  { s: 'bell', a: 'Y', b: 'P', out: 'F', status: 'verified' },
  { s: 'bell', a: 'B', b: 'F', out: 'G', status: 'verified' },
  { s: 'bell', a: 'F', b: 'F', out: 'G', status: 'alt', note: '社区补充，待实机确认；与 淡蓝+绯粉 二选一即可' },
  // 小丽花
  { s: 'dahlia', a: 'O', b: 'Y', out: 'P', status: 'verified' },
  { s: 'dahlia', a: 'C', b: 'Y', out: 'H', status: 'verified' },
  { s: 'dahlia', a: 'P', b: 'P', out: 'V', status: 'verified' },
  { s: 'dahlia', a: 'P', b: 'H', out: 'T', status: 'verified' },
  // 紫罗兰
  { s: 'violet', a: 'P', b: 'V', out: 'R', status: 'verified' },
  { s: 'violet', a: 'P', b: 'C', out: 'Y', status: 'verified' },
  { s: 'violet', a: 'R', b: 'V', out: 'N', status: 'verified' },
  { s: 'violet', a: 'Y', b: 'N', out: 'S', status: 'verified' },
  { s: 'violet', a: 'N', b: 'N', out: 'K', status: 'verified' },
  // 美人蕉
  { s: 'canna', a: 'O', b: 'R', out: 'T', status: 'verified' },
  { s: 'canna', a: 'Y', b: 'Y', out: 'F', status: 'verified' },
  { s: 'canna', a: 'F', b: 'F', out: 'J', status: 'verified' },
  { s: 'canna', a: 'T', b: 'J', out: 'G', status: 'verified' },
  // 大花马齿苋
  { s: 'ma', a: 'W', b: 'P', out: 'E', status: 'verified' },
  { s: 'ma', a: 'Y', b: 'P', out: 'A', status: 'verified' },
  { s: 'ma', a: 'W', b: 'E', out: 'T', status: 'verified' },
  { s: 'ma', a: 'Y', b: 'T', out: 'G', status: 'verified' },
  { s: 'ma', a: 'T', b: 'T', out: 'F', status: 'verified' },
  // 百子莲
  { s: 'agapanthus', a: 'W', b: 'B', out: 'L', status: 'verified' },
  { s: 'agapanthus', a: 'W', b: 'P', out: 'T', status: 'verified' },
  { s: 'agapanthus', a: 'T', b: 'P', out: 'K', status: 'verified' },
  { s: 'agapanthus', a: 'W', b: 'L', out: 'S', status: 'verified' },
  // 冰凌花
  { s: 'ice', a: 'W', b: 'O', out: 'H', status: 'verified' },
  { s: 'ice', a: 'W', b: 'R', out: 'T', status: 'verified' },
  { s: 'ice', a: 'W', b: 'H', out: 'B', status: 'verified' },
  { s: 'ice', a: 'W', b: 'B', out: 'G', status: 'verified' },
  // 矮牵牛（候选，待验证）
  { s: 'petunia', a: 'W', b: 'R', out: 'M', status: 'candidate', note: '来源 gamewith.ai，社区尚未实机确认' },
  { s: 'petunia', a: 'P', b: 'P', out: 'L', status: 'candidate', note: '来源 gamewith.ai，社区尚未实机确认' },
  { s: 'petunia', a: 'M', b: 'L', out: 'B', status: 'candidate', note: '来源 gamewith.ai，社区尚未实机确认' }
];
