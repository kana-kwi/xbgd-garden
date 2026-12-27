/* 星布谷地 · 花圃 — 界面逻辑（无框架，经典脚本，file:// 可运行） */
(function () {
  'use strict';
  var P = window.XBGDPlanner, G = window.XBGDGarden, MECH = window.XBGD_MECHANICS, ART = window.XBGDArt;
  var model = P.buildDefaultModel();
  var STORE = 'xbgd-garden-v1';
  var MAX_COUNT = 99;
  var TABS = ['atlas', 'lookup', 'vault', 'planner', 'garden', 'about'];

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function C(id) { return model.colors.get(id); }
  function S(id) { return model.species.get(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sw(id, cls) {
    var c = C(id); if (!c) return '';
    return '<span class="sw ' + (c.hex2 ? 'two ' : '') + 't' + c.tier + ' ' + (cls || '') + '" style="--c1:' + c.hex + (c.hex2 ? ';--c2:' + c.hex2 : '') + '"></span>';
  }
  // 花色插图（自绘 SVG）；art.js 没加载时退回色块
  function art(id, cls) { var c = C(id); if (!c) return ''; return ART ? ART.svg(c, cls || '') : sw(id, cls === 'lg' ? 'lg' : (cls === 'sm' ? 'sm' : '')); }
  // 库存数量：0–99 的整数
  function clampCount(v) { var n = Math.floor(Number(v) || 0); if (!(n > 0)) return 0; return Math.min(MAX_COUNT, n); }
  function totalOwned() { var t = 0; Object.keys(state.owned).forEach(function (k) { t += state.owned[k] || 0; }); return t; }
  function tierBadge(t) { return '<span class="tier t' + t + '">' + P.tierName(t) + ' ' + P.tierLabel(t) + '</span>'; }
  function pairHTML(aId, bId) {
    return '<span class="pair">' + sw(aId, 'xs') + '<span>' + esc(C(aId).full) + '</span><span class="op">×</span>' + sw(bId, 'xs') + '<span>' + esc(C(bId).full) + '</span></span>';
  }
  function formulaHTML(aId, bId, outId) {
    return '<span class="formula">' + pairHTML(aId, bId.length ? bId : aId) + '<span class="op">→</span><span class="pair">' + sw(outId, 'xs') + '<span>' + esc(C(outId).full) + '</span></span></span>';
  }

  /* ---------- 状态 ---------- */
  function defaultGrid(rows, cols) {
    var g = [];
    for (var r = 0; r < rows; r++) { g.push(new Array(cols).fill(null)); }
    return g;
  }
  function defaultState() {
    return {
      tab: 'atlas', includeUnverified: false, owned: {}, today: { 0: 0, 1: 0, 2: 0, 3: 0 },
      atlas: { species: 'all', tier: 'all', missing: false, q: '' },
      lookup: { species: 'lily', target: 'lily-K' },
      vault: { species: 'all', ownedOnly: false, q: '' },
      planner: { species: 'lily', target: 'lily-K', multi: [], multiOn: false, done: {}, autoInv: true, deltas: {}, layRows: null, layCols: null },
      garden: { rows: 6, cols: 8, grid: defaultGrid(6, 8), species: 'lily', tool: 'lily-C', showHeat: true, schemes: [], active: null }
    };
  }
  // 把存档/导入里的花圃数据整理成合法结构；不合法返回 null
  function normalizeGarden(gr) {
    if (!gr || typeof gr !== 'object') return null;
    var rows = Math.max(3, Math.min(12, gr.rows | 0 || 6)), cols = Math.max(3, Math.min(14, gr.cols | 0 || 8));
    var grid = defaultGrid(rows, cols);
    if (Array.isArray(gr.grid)) for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var v = gr.grid[r] && gr.grid[r][c];
      grid[r][c] = (v === 'X' || model.colors.has(v)) ? v : null;
    }
    return { rows: rows, cols: cols, grid: grid, species: model.species.has(gr.species) ? gr.species : 'lily', showHeat: gr.showHeat !== false };
  }
  // 步骤记账记录：{ [key]: { minus: {花色id: 扣掉的数量}, plus: {花色id: 记入的数量} } }
  function normalizeDeltas(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var d = raw[k]; if (!d || typeof d !== 'object') return;
      var m = {}, p = {};
      ['minus', 'plus'].forEach(function (side) {
        var src = d[side]; if (!src || typeof src !== 'object') return;
        Object.keys(src).forEach(function (id) { var n = clampCount(src[id]); if (model.colors.has(id) && n > 0) (side === 'minus' ? m : p)[id] = n; });
      });
      out[String(k)] = { minus: m, plus: p };
    });
    return out;
  }
  function load() {
    var st = defaultState();
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return st;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        st.includeUnverified = !!saved.includeUnverified;
        if (saved.owned && typeof saved.owned === 'object') {
          Object.keys(saved.owned).forEach(function (k) { var n = clampCount(saved.owned[k]); if (model.colors.has(k) && n > 0) st.owned[k] = n; });
        }
        if (saved.today) [0, 1, 2, 3].forEach(function (t) { st.today[t] = Math.max(0, saved.today[t] | 0); });
        if (saved.atlas) { st.atlas.species = model.species.has(saved.atlas.species) || saved.atlas.species === 'all' ? saved.atlas.species : 'all'; st.atlas.tier = ['all', '0', '1', '2', '3'].indexOf(String(saved.atlas.tier)) >= 0 ? String(saved.atlas.tier) : 'all'; st.atlas.missing = !!saved.atlas.missing; st.atlas.q = String(saved.atlas.q || ''); }
        if (saved.vault) { st.vault.species = (saved.vault.species === 'all' || model.species.has(saved.vault.species)) ? saved.vault.species : 'all'; st.vault.ownedOnly = !!saved.vault.ownedOnly; st.vault.q = String(saved.vault.q || ''); }
        if (saved.lookup && model.colors.has(saved.lookup.target)) { st.lookup.target = saved.lookup.target; st.lookup.species = C(saved.lookup.target).species; }
        if (saved.planner) {
          if (model.colors.has(saved.planner.target)) { st.planner.target = saved.planner.target; st.planner.species = C(saved.planner.target).species; }
          if (Array.isArray(saved.planner.multi)) st.planner.multi = saved.planner.multi.filter(function (id, i, arr) { return model.colors.has(id) && !C(id).base && arr.indexOf(id) === i; }).slice(0, 5);
          st.planner.multiOn = !!saved.planner.multiOn;
          st.planner.layRows = (saved.planner.layRows >= 3 && saved.planner.layRows <= 12) ? (saved.planner.layRows | 0) : null;
          st.planner.layCols = (saved.planner.layCols >= 3 && saved.planner.layCols <= 14) ? (saved.planner.layCols | 0) : null;
          if (saved.planner.done && typeof saved.planner.done === 'object') {
            Object.keys(saved.planner.done).forEach(function (k) { if (saved.planner.done[k]) st.planner.done[String(k)] = true; });
          }
          st.planner.autoInv = saved.planner.autoInv !== false;
          st.planner.deltas = normalizeDeltas(saved.planner.deltas);
        }
        if (saved.garden) {
          var gr = saved.garden;
          var norm = normalizeGarden(gr);
          if (norm) {
            st.garden.rows = norm.rows; st.garden.cols = norm.cols; st.garden.grid = norm.grid;
            st.garden.species = norm.species; st.garden.showHeat = norm.showHeat;
            var t = gr.tool;
            st.garden.tool = (t === 'open' || t === 'block' || model.colors.has(t)) ? t : 'lily-C';
            if (Array.isArray(gr.schemes)) {
              gr.schemes.forEach(function (sc) {
                var ns = normalizeGarden(sc);
                if (!ns) return;
                var sid = String(sc.id || '');
                if (!sid || st.garden.schemes.some(function (x) { return x.id === sid; })) sid = 's' + Date.now().toString(36) + st.garden.schemes.length;
                st.garden.schemes.push({ id: sid, name: String(sc.name || '未命名方案').slice(0, 24), rows: ns.rows, cols: ns.cols, grid: ns.grid });
              });
              if (gr.active && st.garden.schemes.some(function (x) { return x.id === gr.active; })) st.garden.active = gr.active;
            }
          }
        }
      }
    } catch (e) { /* 本地存储不可用或数据损坏时用默认状态 */ }
    return st;
  }
  var state = load();
  var ui = { atlasSpecies: 'lily', plannerSpecies: state.planner.species, highlight: null, highlightTimer: null, gardenUndo: [], gardenRedo: [], plannerFlash: null, stepMap: {}, vaultFlash: null, vaultPasteOpen: false };
  var saveTimer = null;
  function cloneGrid(grid) { return grid.map(function (row) { return row.slice(); }); }
  function schemeById(id) {
    if (!id) return null;
    var list = state.garden.schemes;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  // 当前棋盘如果正对应某个已保存方案，改动会同步回方案
  function syncActiveScheme() {
    var g = state.garden, sc = schemeById(g.active);
    if (sc) { sc.rows = g.rows; sc.cols = g.cols; sc.grid = cloneGrid(g.grid); }
  }
  function save() {
    syncActiveScheme();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }, 120);
  }

  function setTab(tab) {
    if (TABS.indexOf(tab) < 0) tab = 'atlas';
    state.tab = tab;
    ui.invFlash = null; ui.multiFlash = null; ui.invQuickText = ''; ui.plannerFlash = null; ui.vaultFlash = null; ui.vaultPasteOpen = false;
    try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; }
    render();
  }
  function opts() { return { includeUnverified: state.includeUnverified }; }

  function render() {
    $all('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === state.tab); });
    TABS.forEach(function (t) { var el = $('#view-' + t); if (el) el.hidden = (t !== state.tab); });
    var unv = $('#incUnv'); if (unv) unv.checked = !!state.includeUnverified;
    if (state.tab === 'atlas') renderAtlas();
    else if (state.tab === 'lookup') renderLookup();
    else if (state.tab === 'vault') renderVault();
    else if (state.tab === 'planner') renderPlanner();
    else if (state.tab === 'garden') renderGarden();
    else if (state.tab === 'about') renderAbout();
    save();
  }

  /* ---------- 图鉴 ---------- */
  function allRecipesOf(colorId) { return model.recipesByOut.get(colorId) || []; }
  function successorsOf(colorId) {
    var out = [];
    model.recipes.forEach(function (r) {
      if ((r.a === colorId || r.b === colorId) && P.allowed(r, opts())) out.push(r);
    });
    return out;
  }
  function ownedCount(speciesId) {
    return model.colorsBySpecies.get(speciesId).filter(function (c) { return (state.owned[c.id] || 0) > 0; }).length;
  }
  function renderAtlas() {
    var a = state.atlas;
    var html = '<div class="card"><div class="filters">' +
      '<div class="filter-line"><label>花种</label><div class="chips" id="atlas-species">' +
      '<button class="chip' + (a.species === 'all' ? ' on' : '') + '" data-atlas-species="all">全部</button>' +
      model.speciesOrder.map(function (sid) {
        var sp = S(sid);
        return '<button class="chip' + (a.species === sid ? ' on' : '') + '" data-atlas-species="' + sid + '">' + esc(sp.name) + '<span class="n">' + ownedCount(sid) + '/' + sp.colors.length + '</span></button>';
      }).join('') +
      '</div></div>' +
      '<div class="filter-line"><label>品质</label><div class="chips" id="atlas-tier">' +
      '<button class="chip' + (a.tier === 'all' ? ' on' : '') + '" data-atlas-tier="all">全部</button>' +
      [0, 1, 2, 3].map(function (t) { return '<button class="chip' + (a.tier === String(t) ? ' on' : '') + '" data-atlas-tier="' + t + '">' + tierBadge(t) + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="filter-line"><label>查找</label>' +
      '<input type="text" id="atlas-q" placeholder="名称 / 别名 / 拼音，如 qingbaihe、qbh、香槟" value="' + esc(a.q) + '" style="flex:1;min-width:180px;max-width:320px">' +
      '<button class="btn sm' + (a.missing ? ' on' : '') + '" id="atlas-missing" data-act="atlas-missing">只看未拥有</button>' +
      '<span class="small muted" id="atlas-sum"></span></div>' +
      '</div></div>' +
      '<div id="atlas-list"></div>';
    $('#view-atlas').innerHTML = html;
    renderAtlasList();
  }
  function renderAtlasList() {
    var a = state.atlas, box = $('#atlas-list'); if (!box) return;
    var q = a.q.trim().toLowerCase();
    var total = 0, shown = 0;
    var html = '';
    model.speciesOrder.forEach(function (sid) {
      if (a.species !== 'all' && a.species !== sid) return;
      var sp = S(sid);
      var list = model.colorsBySpecies.get(sid).filter(function (c) {
        if (a.tier !== 'all' && c.tier !== Number(a.tier)) return false;
        if (a.missing && (state.owned[c.id] || 0) > 0) return false;
        if (q && P.searchText(c).indexOf(q) < 0) return false;
        return true;
      });
      total += sp.colors.length;
      if (!list.length) return;
      shown += 1;
      html += '<section class="species-block"><div class="species-head"><h2>' + esc(sp.name) + '</h2><span class="origin">' + esc(sp.category) + '</span><span class="origin">' + esc(sp.origin) + '</span>' +
        '<span class="prog">已拥有 ' + ownedCount(sid) + ' / ' + sp.colors.length + '</span></div><div class="cards">' +
        list.map(cardHTML).join('') + '</div></section>';
    });
    box.innerHTML = html || '<div class="empty">没有符合条件的花色。试试清空搜索或切换筛选。</div>';
    var sum = $('#atlas-sum');
    if (sum) {
      var allOwned = 0; model.colors.forEach(function (c) { if ((state.owned[c.id] || 0) > 0) allOwned++; });
      sum.textContent = '共 ' + model.colors.size + ' 种花色，已拥有 ' + allOwned + ' 种；当前显示 ' + shown + ' 个花种';
    }
  }
  // 采摘退化提示：蓝 7 / 紫 6 / 金 5 次后跌回普通色；基础色没有
  function degradeTag(tier) {
    var n = P.degradationTimes(tier);
    if (!n) return '';
    return '<span class="tag" title="' + esc('社区实测：' + P.tierName(tier) + '色花累计采摘约 ' + n + ' 次后退回普通色，退化结果不固定；想留种就别摘。') + '">采 ' + n + ' 次后退化</span>';
  }
  function degradeNote(c) {
    var n = P.degradationTimes(c.tier);
    if (!n) return '';
    return '<div class="note" style="margin-top:8px">采摘退化：' + P.tierName(c.tier) + '色花（' + P.tierLabel(c.tier) + '）累计采摘约 <b>' + n + ' 次</b>后会退回普通色，退化结果不固定。想留种就留着亲本别摘。</div>';
  }
  function cardHTML(c) {
    var own = state.owned[c.id] || 0;
    var recs = allRecipesOf(c.id);
    var verified = recs.filter(function (r) { return r.status === 'verified'; });
    var others = recs.filter(function (r) { return r.status !== 'verified'; });
    var recipeHTML;
    if (c.base) {
      recipeHTML = '基础色 · 来源：' + esc(S(c.species).origin);
    } else if (verified.length) {
      recipeHTML = verified.map(function (r) {
        return (r.a === r.b ? '自交：' : '亲本：') + '<b>' + esc(C(r.a).full) + '</b> × <b>' + esc(C(r.b).full) + '</b>' + (r.a === r.b ? '（需 2 株）' : '');
      }).join('<br>') + (others.length ? '<br><span class="tag warn">另有 ' + others.length + ' 条待验证写法</span>' : '');
    } else if (others.length) {
      recipeHTML = '<span class="tag warn">配方待验证</span> ' + others.map(function (r) { return '候选：' + esc(C(r.a).full) + ' × ' + esc(C(r.b).full); }).join('；');
    } else {
      recipeHTML = '<span class="tag info">配方尚未发现</span> 花色存在，社区暂无可靠配方';
    }
    var succ = successorsOf(c.id);
    var succHTML = succ.length ? '<div class="small muted">可配出：' + succ.map(function (r) { return esc(C(r.out).full); }).join('、') + '</div>' : '';
    var pending = !c.base && !verified.length;
    var nextLabel = own === 0 ? '未拥有' : (own === 1 ? '1 株' : own + ' 株');
    var ownCls = own === 0 ? 0 : (own === 1 ? 1 : 2);
    return '<article class="fcard' + (own ? ' own' : '') + (pending ? ' pending' : '') + '" data-card="' + c.id + '" tabindex="0">' +
      '<div class="fc-top">' + art(c.id, 'lg') + '<div><div class="fc-name">' + esc(c.full) + '</div><div class="fc-sub">' + tierBadge(c.tier) +
      (c.base ? '<span class="tag">基础色</span>' : '') + (pending ? '<span class="tag warn">待验证</span>' : '') +
      degradeTag(c.tier) + (c.alias ? '<span class="tag">又称 ' + esc(c.alias) + '</span>' : '') + '</div></div></div>' +
      '<div class="fc-recipe">' + recipeHTML + '</div>' + succHTML +
      '<div class="fc-foot"><button class="own-btn c' + ownCls + '" data-act="own" data-id="' + c.id + '" title="点击切换：未拥有 → 1 株 → 2 株 → 未拥有；更多数量请到「种子库」填">' + nextLabel + '</button>' +
      '<span class="spacer"></span>' +
      (c.base ? '' : '<button class="btn sm ghost" data-go-plan="' + c.id + '">规划</button>') +
      '<button class="btn sm ghost" data-go-lookup="' + c.id + '">反查</button></div>' +
      '</article>';
  }
  function cycleOwn(id) {
    var cur = state.owned[id] || 0;
    var next = cur === 0 ? 1 : (cur === 1 ? 2 : 0);
    if (next === 0) delete state.owned[id]; else state.owned[id] = next;
  }

  /* ---------- 配方反查 ---------- */
  function speciesColorPicker(prefix, speciesId, targetId, opts2) {
    opts2 = opts2 || {};
    var sp = S(speciesId);
    return '<div class="picker">' +
      '<div class="filter-line"><span class="lbl small muted" style="min-width:44px">花种</span><div class="chips">' +
      model.speciesOrder.map(function (sid) {
        return '<button class="chip' + (sid === speciesId ? ' on' : '') + '" data-' + prefix + '-species="' + sid + '">' + esc(S(sid).name) + '</button>';
      }).join('') + '</div></div>' +
      '<div class="filter-line"><span class="lbl small muted" style="min-width:44px">花色</span><div class="color-chips">' +
      model.colorsBySpecies.get(speciesId).map(function (c) {
        var own = (state.owned[c.id] || 0) > 0;
        var inMulti = opts2.multi && opts2.multi.indexOf(c.id) >= 0;
        var on = inMulti || (!opts2.multi && c.id === targetId);
        return '<button class="cchip' + (on ? ' on' : '') + (own && !opts2.noOwnMark ? ' own' : '') + '" data-' + prefix + '-color="' + c.id + '" title="' + esc(c.full + ' · ' + P.tierName(c.tier) + P.tierLabel(c.tier)) + '">' +
          sw(c.id, 'sm') + esc(c.label) + '</button>';
      }).join('') + '</div></div></div>';
  }
  function stepKey(s) { return s.out + ':' + s.count; }
  function dayLabel(d) { return d <= 1 ? '最早今天' : '最早第 ' + d + ' 天'; }
  // sch：P.schedule() 的返回（可选，给出每步最早第几天）；checkable：是否显示可勾选的完成标记
  function stepsHTML(steps, buys, sch, checkable, nowPairs) {
    var out = '';
    if (buys && buys.length) {
      out += '<div class="need-line" style="margin:10px 0 4px">' + buys.map(function (b) {
        return '<span class="need-item">' + sw(b.id, 'sm') + esc(C(b.id).full) + ' <b>×' + b.count + '</b></span>';
      }).join('') + '</div>';
    }
    if (steps.length) {
      out += '<ol class="step-list">' + steps.map(function (s, i) {
        var tag = s.status === 'verified' ? '' : ' <span class="tag warn">待验证</span>';
        var day = sch && sch.days && sch.days[i] ? '<span class="tag good">' + dayLabel(sch.days[i]) + '</span>' : '';
        var key = stepKey(s);
        if (checkable) ui.stepMap[key] = s;
        var done = checkable && !!state.planner.done[key];
        var tip = done ? '已完成，点击取消' : (state.planner.autoInv ? '标记这一步已完成，并自动记账：用掉亲本、收进子代' : '标记这一步已完成（不改库存）');
        var mark = checkable
          ? '<button type="button" class="step-check' + (done ? ' on' : '') + '" data-pl-done="' + esc(key) + '" aria-pressed="' + (done ? 'true' : 'false') + '" title="' + esc(tip) + '">' + (done ? '✓' : '') + '</button>'
          : '<span class="no">' + (i + 1) + '</span>';
        return '<li class="step' + (done ? ' done' : '') + '">' + mark + '<div class="body">' +
          formulaHTML(s.a, s.b, s.out) +
          '<div class="meta"><span class="tag">第 ' + s.gen + ' 代</span>' + day + (s.self ? '<span class="tag">同色自交 · 需 2 株</span>' : '') +
          '<span>这一对亲本可收 <b>' + s.count + '</b> 株</span>' + (nowPairs && nowPairs[i] > 0 ? '<span class="tag good now-tag">现在可开 ' + nowPairs[i] + ' 对</span>' : '') + tag + (s.note ? '<span>' + esc(s.note) + '</span>' : '') + '</div></div></li>';
      }).join('') + '</ol>';
    }
    return out;
  }
  // 把用户输入的「花名 数量」逐行解析；同时兼容扫描工具导出的「花名[品质]：数量」
  var TIER_WORDS = { '白': 0, '蓝': 1, '紫': 2, '金': 3, '普通': 0, '优质': 1, '珍稀': 2, '特等': 3 };
  function resolveFlowerName(rawName, hint) {
    var name = String(rawName || '').trim();
    if (!name) return null;
    if (model.colors.has(name)) return name;
    var cands = [];
    model.colors.forEach(function (c) { if (c.full === name || (c.alias && c.alias === name)) cands.push(c); });
    if (!cands.length) {
      var compact = name.replace(/[\s·・]/g, '');
      model.colors.forEach(function (c) { if (c.full === compact) cands.push(c); });
    }
    if (!cands.length) return null;
    if (cands.length === 1) return cands[0].id;
    var byTier = cands.filter(function (c) { return hint !== undefined && hint >= 0 && c.tier === hint; });
    return (byTier[0] || cands[0]).id;
  }
  function parseQuickInventory(text) {
    var counts = {}, unknown = [], lines = 0;
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      line = line.replace(/^[-*+•]\s*/, '').replace(/\*\*/g, '').trim();
      var m = line.match(/^(.*?)[\s:：×xX*]+(\d+)\s*(?:株|朵|个|份)?\s*$/);
      if (!m) return;
      lines++;
      var rawName = m[1].trim(), hint = -1;
      var bm = rawName.match(/[\[【(（]\s*(普通|优质|珍稀|特等|白|蓝|紫|金)\s*[\]】)）]/);
      if (bm) hint = TIER_WORDS[bm[1]];
      rawName = rawName.replace(/[\[【(（].*$/, '').trim();
      var n = parseInt(m[2], 10) || 0;
      if (!rawName || n <= 0) return;
      var cid = resolveFlowerName(rawName, hint);
      if (!cid) { unknown.push(rawName); return; }
      counts[cid] = (counts[cid] || 0) + n;
    });
    return { counts: counts, unknown: unknown, lines: lines };
  }
  function applyQuickInventory(replaceAll) {
    var ta = $('#inv-quick-text'); if (!ta) return;
    var inVault = state.tab === 'vault';
    ui.invQuickText = ta.value; ui.plannerFlash = null; ui.invFlash = null; ui.vaultFlash = null;
    if (inVault) ui.vaultPasteOpen = true;
    var parsed = parseQuickInventory(ta.value);
    var ids = Object.keys(parsed.counts);
    if (!ids.length) {
      var msg0 = '没有认出任何花色。每行写成「花名 数量」，例如：青百合 3';
      if (inVault) { ui.vaultFlash = msg0; renderVault(); } else { ui.invFlash = msg0; renderPlanner(); }
      return;
    }
    if (replaceAll) state.owned = {};
    state.planner.deltas = {};
    ids.forEach(function (id) {
      var before = replaceAll ? 0 : (state.owned[id] || 0);
      state.owned[id] = Math.min(MAX_COUNT, before + parsed.counts[id]);
    });
    var detail = ids.slice(0, 6).map(function (id) { return C(id).full + ' ' + parsed.counts[id] + ' 株'; }).join('、') + (ids.length > 6 ? ' 等' : '');
    var msg = (replaceAll ? '已按识别结果重填 ' : '已加入 ') + ids.length + ' 种花色：' + detail +
      (parsed.unknown.length ? '。未认出：' + parsed.unknown.slice(0, 4).join('、') + (parsed.unknown.length > 4 ? ' 等' : '') : '');
    if (inVault) { ui.vaultFlash = msg; ui.vaultPasteOpen = true; renderVault(); } else { ui.invFlash = msg; renderPlanner(); }
    save();
  }
  // 直接设置某种花的库存数量（0 表示清掉）；手工改库存后不能撤销上一次记账
  function setOwned(id, n) {
    if (!C(id)) return;
    var v = clampCount(n);
    if (v > 0) state.owned[id] = v; else delete state.owned[id];
    state.planner.deltas = {}; ui.plannerFlash = null; ui.invFlash = null; ui.vaultFlash = null;
    if (state.tab === 'vault') renderVault(); else renderPlanner();
    save();
  }
  // 库存步进行：− [数量] +（图鉴里的小色块→这里用自绘插图）
  function invEditorHTML(id) {
    var c = C(id), n = state.owned[id] || 0;
    return '<div class="vrow' + (n > 0 ? ' own' : '') + '" data-inv="' + id + '">' + art(id, 'md') +
      '<div class="vinfo"><div class="vname">' + esc(c.full) + '</div><div class="vsub">' + tierBadge(c.tier) +
      (c.base ? '<span class="tag">基础色</span>' : '') + (c.alias ? '<span class="tag">又称 ' + esc(c.alias) + '</span>' : '') + '</div></div>' +
      '<div class="stepper"><button type="button" class="st-btn" data-inv-dec="' + id + '" aria-label="' + esc(c.full) + ' 减 1 株"' + (n <= 0 ? ' disabled' : '') + '>−</button>' +
      '<input type="number" min="0" max="' + MAX_COUNT + '" inputmode="numeric" data-inv-set="' + id + '" value="' + n + '" aria-label="' + esc(c.full) + ' 库存数量（0–' + MAX_COUNT + '）">' +
      '<button type="button" class="st-btn" data-inv-inc="' + id + '" aria-label="' + esc(c.full) + ' 加 1 株"' + (n >= MAX_COUNT ? ' disabled' : '') + '>+</button>' +
      '<span class="unit">株</span></div></div>';
  }
  function invQuickHTML(scope, open) {
    var inVault = scope === 'vault';
    var flash = inVault ? ui.vaultFlash : ui.invFlash;
    return '<details class="inv-quick"' + (inVault ? ' id="vault-paste"' : '') + (open || flash ? ' open' : '') + '><summary>' + (inVault ? '批量粘贴 / 一行一种花' : '快捷录入 / 粘贴仓库') + '</summary>' +
      '<p class="small muted" style="margin:8px 0 6px">一行一种：<code>青百合 3</code>、<code>青百合：4</code> 或 <code>青百合×2</code>；也可以整段粘贴仓库文本（例如扫描工具导出的 <code>inventory_latest.md</code> 里带「花名[品质]：数量」的行，认得的会算进去，其他行自动忽略）。同名多行会累加，每种最多记 ' + MAX_COUNT + ' 株。</p>' +
      '<textarea id="inv-quick-text" rows="3" placeholder="例：&#10;青百合 4&#10;白风铃草 ×2&#10;黄百合：1">' + esc(ui.invQuickText || '') + '</textarea>' +
      '<div class="row" style="margin-top:6px"><button type="button" class="btn sm pri" data-act="inv-quick-apply">识别并加入库存</button><button type="button" class="btn sm" data-act="inv-quick-replace">' + (inVault ? '清空种子库后按它重填' : '清空库存后按它重填') + '</button></div>' +
      (flash ? '<div class="note" style="margin-top:8px;background:var(--accent-soft);color:var(--accent-deep)">' + esc(flash) + '</div>' : '') +
    '</details>';
  }

  /* ---------- 种子库 ---------- */
  function vaultMatches(c, v) {
    if (v.species !== 'all' && c.species !== v.species) return false;
    if (v.ownedOnly && !((state.owned[c.id] || 0) > 0)) return false;
    var q = String(v.q || '').trim().toLowerCase();
    if (q && P.searchText(c).indexOf(q) < 0) return false;
    return true;
  }
  function vaultListHTML() {
    var v = state.vault, speciesList = v.species === 'all' ? model.speciesOrder : [v.species];
    var html = '';
    speciesList.forEach(function (sid) {
      var sp = S(sid), all = model.colorsBySpecies.get(sid);
      var list = all.filter(function (c) { return vaultMatches(c, v); });
      if (!list.length) return;
      var kinds = 0, sum = 0;
      all.forEach(function (c) { var n = state.owned[c.id] || 0; if (n > 0) { kinds++; sum += n; } });
      html += '<section class="vgroup" data-vgroup="' + sid + '"><div class="vgroup-head"><h3>' + esc(sp.name) + '</h3><span class="small muted">' + esc(sp.origin) + '</span><span class="spacer"></span>' +
        '<span class="small muted">库存 ' + kinds + ' / ' + all.length + ' 种 · 共 ' + sum + ' 株' + (list.length < all.length ? ' · 当前显示 ' + list.length + ' 种' : '') + '</span></div>' +
        '<div class="inv-rows">' + list.map(function (c) { return invEditorHTML(c.id); }).join('') + '</div></section>';
    });
    return html || '<div class="card empty">没有符合条件的花色。可以清空搜索，或关掉「只看有库存的」。</div>';
  }
  function renderVault() {
    var v = state.vault || (state.vault = { species: 'all', ownedOnly: false, q: '' });
    var totalKinds = 0, totalPlants = 0, tierKinds = [0, 0, 0, 0], tierPlants = [0, 0, 0, 0];
    model.colors.forEach(function (c) {
      var n = state.owned[c.id] || 0;
      if (n > 0) { totalKinds++; totalPlants += n; tierKinds[c.tier]++; tierPlants[c.tier] += n; }
    });
    var html = '<div class="card">' +
      '<div class="vault-head"><div><h2>种子库</h2><p class="small muted" style="margin:0">照着游戏仓库，把每种花有多少株填进来（0–' + MAX_COUNT + ' 株）。这里和图鉴的「已拥有」、培育规划的「我的库存」是同一份数据，填一次，规划、「现在就能开配」和自动记账都会用它。</p></div>' +
        '<div class="vault-total"><b>' + totalPlants + '</b><span>株 · 已收集 ' + totalKinds + ' / ' + model.colors.size + ' 种</span></div></div>' +
      '<div class="vault-tiers">' + [0, 1, 2, 3].map(function (t) { return '<span class="vtier">' + tierBadge(t) + ' ' + tierKinds[t] + ' 种 / ' + tierPlants[t] + ' 株</span>'; }).join('') + '</div>' +
      '<div class="vault-tools">' +
        '<input type="text" id="vault-q" placeholder="搜索花名、别名或拼音（如 香槟 / qingbaihe）" value="' + esc(v.q) + '" aria-label="搜索花色" autocomplete="off">' +
        '<button type="button" class="btn sm' + (v.ownedOnly ? ' on' : '') + '" data-act="vault-owned-only" aria-pressed="' + (v.ownedOnly ? 'true' : 'false') + '">只看有库存的</button>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="btn sm ghost" data-act="inv-clear">清空种子库</button>' +
      '</div>' +
      '<div class="chips" id="vault-species">' +
        '<button class="chip' + (v.species === 'all' ? ' on' : '') + '" data-vault-species="all">全部<span class="n">' + totalKinds + '/' + model.colors.size + '</span></button>' +
        model.speciesOrder.map(function (sid) {
          var sp = S(sid);
          return '<button class="chip' + (v.species === sid ? ' on' : '') + '" data-vault-species="' + sid + '">' + esc(sp.name) + '<span class="n">' + ownedCount(sid) + '/' + sp.colors.length + '</span></button>';
        }).join('') +
      '</div>' +
      invQuickHTML('vault', ui.vaultPasteOpen || !!ui.vaultFlash) +
    '</div>' +
    '<div id="vault-list" style="margin-top:14px">' + vaultListHTML() + '</div>';
    $('#view-vault').innerHTML = html;
  }
  function renderLookup() {
    var lk = state.lookup, c = C(lk.target), o = opts();
    var html = '<div class="grid2">' +
      '<div class="card"><h2>① 选一个目标花色</h2>' + speciesColorPicker('lk', lk.species, lk.target) +
      '<p class="small muted" style="margin:12px 0 0">带绿色小点的是你已拥有的花色（在图鉴、种子库或培育规划里标记）。</p></div>' +
      '<div class="card" id="lookup-result">' + lookupResultHTML(c, o) + '</div></div>';
    $('#view-lookup').innerHTML = html;
  }
  // 「它能配出什么」：把该花色当亲本的所有已采用配方列出来（基础色和杂交色都适用）
  function successorsHTML(c, o) {
    var succ = successorsOf(c.id);
    if (!succ.length) return '';
    return '<h3 style="margin-top:14px">它能配出（做其中一个亲本）</h3><ol class="step-list">' + succ.map(function (r) {
      return '<li class="step"><div class="body">' + formulaHTML(r.a, r.b, r.out) + '<div class="meta"><span class="tag">' + P.tierName(C(r.out).tier) + P.tierLabel(C(r.out).tier) + '</span>' + (r.a === r.b ? '<span class="tag">自交 · 需 2 株</span>' : '') + (r.status !== 'verified' ? '<span class="tag warn">待验证</span>' : '') + '</div></div></li>';
    }).join('') + '</ol>';
  }
  function lookupResultHTML(c, o) {
    var recs = allRecipesOf(c.id);
    var verified = recs.filter(function (r) { return r.status === 'verified'; });
    var others = recs.filter(function (r) { return r.status !== 'verified'; });
    var head = '<div class="result-head">' + art(c.id, 'lg') + '<div><div class="big">' + esc(c.full) + '</div><div class="row" style="gap:6px;margin-top:3px">' +
      tierBadge(c.tier) + '<span class="tag">' + esc(c.speciesName) + '</span>' + (c.alias ? '<span class="tag">又称 ' + esc(c.alias) + '</span>' : '') + '</div></div></div>';
    if (c.base) {
      return head + '<div class="note" style="margin-top:12px">这是基础色，不需要培育。来源：' + esc(S(c.species).origin) + '。</div>' + successorsHTML(c, o);
    }
    // 有已证实配方（或打开待验证后有配方）
    var plan = P.plan(model, c.id, {}, o);
    if (plan.ok) {
      var tree = P.getTree(model, c.id, o);
      var parentsLine = (verified.length ? verified : others).map(function (r) {
        return pairHTML(r.a, r.b) + (r.a === r.b ? '<span class="tag">自交 · 需 2 株</span>' : '') + (r.status !== 'verified' ? '<span class="tag warn">待验证</span>' : '');
      }).join(' ');
      return head +
        '<div class="note" style="margin-top:12px">亲本：' + parentsLine + '</div>' + degradeNote(c) +
        '<div class="row" style="margin-top:10px"><span class="tag good">需要 ' + plan.gen + ' 代</span><span class="tag">按「每对亲本独立占 2 株」计算</span><span class="tag">新芽是概率长出，时间看运气</span></div>' +
        '<h3 style="margin-top:14px">要准备的基础色</h3>' + stepsHTML([], plan.buys) +
        '<h3 style="margin-top:14px">培育顺序</h3>' + stepsHTML(plan.steps, []) +
        successorsHTML(c, o) +
        '<div class="row" style="margin-top:14px"><button class="btn pri" data-lk-plan="' + c.id + '">按我的库存规划 →</button>' +
        (others.filter(function (r) { return r.status !== 'verified'; }).length && !o.includeUnverified ? '<span class="small muted">另有未采用的待验证配方</span>' : '') + '</div>';
    }
    // 不可达：没有可用配方
    var cand = others.filter(function (r) { return r.status !== 'verified'; });
    if (cand.length) {
      return head + degradeNote(c) + '<div class="note warn" style="margin-top:12px">这个花色目前只有<b>待验证</b>配方（' + cand.map(function (r) { return esc(r.note || '待验证'); }).join('；') + '）：</div>' +
        '<ol class="step-list">' + cand.map(function (r) {
          return '<li class="step"><div class="body">' + formulaHTML(r.a, r.b, r.out) + '<div class="meta"><span class="tag warn">待验证</span><span>' + esc(r.note || '') + '</span></div></div></li>';
        }).join('') + '</ol>' +
        '<div class="row" style="margin-top:12px"><button class="btn" data-lk-enable="1">打开「含待验证配方」并按它计算</button></div>' + successorsHTML(c, o);
    }
    return head + degradeNote(c) + '<div class="note info" style="margin-top:12px">社区目前还没有发现这个花色的可靠配方；它确实存在，可能来自星海探索或尚未公开的组合。</div>' + successorsHTML(c, o);
  }
  /* ---------- 培育规划 ---------- */
  function range(a, b) { var out = []; for (var i = a; i <= b; i++) out.push(i); return out; }
  function firstColorOf(speciesId, preferHybrid) {
    var list = model.colorsBySpecies.get(speciesId) || [];
    var pick = preferHybrid ? list.filter(function (c) { return !c.base; })[0] : null;
    return (pick || list[0]).id;
  }
  function invInput() {
    var inv = {};
    Object.keys(state.owned).forEach(function (k) { if (state.owned[k] > 0) inv[k] = state.owned[k]; });
    return inv;
  }
  function capHTML(st) {
    var pct = st.cap > 0 ? Math.min(100, Math.round(st.used / st.cap * 100)) : 0;
    return '<div class="cap' + (st.reached ? ' full' : '') + '" data-cap-tier="' + st.tier + '">' +
      '<div class="cap-top">' + tierBadge(st.tier) + '<span>已得</span>' +
      '<input type="number" min="0" max="99" inputmode="numeric" data-today-tier="' + st.tier + '" value="' + st.used + '" aria-label="今日已得 ' + P.tierName(st.tier) + '数量">' +
      '<span class="cap-num">/ ' + st.cap + '</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="cap-num">' + (st.reached ? '已达上限，今天不再新增' + P.tierName(st.tier) + '色子代' : '今天还能新增 ' + st.left + ' 株') + '</div></div>';
  }
  function capsHTML() { return '<div class="caps">' + P.capStatus(state.today).map(capHTML).join('') + '</div>'; }

  function plannerFlashHTML() {
    if (!ui.plannerFlash) return '';
    var canUndo = Object.keys(state.planner.deltas || {}).length > 0;
    return '<div class="note pl-flash" style="margin-top:10px;background:var(--accent-soft);color:var(--accent-deep)">' + esc(ui.plannerFlash) +
      (canUndo ? ' <button type="button" class="btn sm ghost" data-act="pl-undo-book" style="margin-left:6px">撤销这一步记账</button>' : '') + '</div>';
  }
  // 撤销最近一次自动记账：把用掉的亲本放回、收进的收获收回
  function undoLastBooking() {
    var pl = state.planner, keys = Object.keys(pl.deltas || {});
    if (!keys.length) return false;
    keys.forEach(function (k) { rollbackDelta(pl.deltas[k]); });
    pl.deltas = {}; pl.done = {};
    ui.plannerFlash = '已撤销上一步记账：用掉的亲本放回库存，收进的收获收回，培育计划已重新计算。';
    return true;
  }
  // 把库存按记账记录回滚
  function rollbackDelta(d) {
    Object.keys(d.plus || {}).forEach(function (id) {
      var n = d.plus[id] || 0; if (!n) return;
      var left = Math.max(0, (state.owned[id] || 0) - n);
      if (left > 0) state.owned[id] = left; else delete state.owned[id];
    });
    Object.keys(d.minus || {}).forEach(function (id) {
      var n = d.minus[id] || 0; if (!n) return;
      state.owned[id] = Math.min(MAX_COUNT, (state.owned[id] || 0) + n);
    });
  }
  // 点击步骤前的圆圈：
  //  - 自动记账开：扣掉这一步用掉的亲本、把收获记进库存，然后清空勾选（计划会按新库存重算）
  //  - 自动记账关：只切换完成标记，不动库存
  function toggleStepDone(key) {
    var pl = state.planner, s = ui.stepMap && ui.stepMap[key];
    if (pl.done[key]) { delete pl.done[key]; ui.plannerFlash = null; return; }
    if (!pl.autoInv || !s) { pl.done[key] = true; ui.plannerFlash = null; return; }
    var need = {};
    if (s.a === s.b) need[s.a] = 2; else { need[s.a] = 1; need[s.b] = 1; }
    var minus = {}, plus = {}, usedTxt = [], lack = [];
    Object.keys(need).forEach(function (id) {
      var have = state.owned[id] || 0, take = Math.min(have, need[id]);
      if (take > 0) { minus[id] = take; state.owned[id] = have - take; if (!state.owned[id]) delete state.owned[id]; }
      if (take < need[id]) lack.push(C(id).full + ' 缺 ' + (need[id] - take) + ' 株');
      usedTxt.push(C(id).full + '×' + need[id]);
    });
    var before = state.owned[s.out] || 0;
    var after = Math.min(MAX_COUNT, before + (s.count || 0));
    if (after > before) plus[s.out] = after - before;
    if (after > 0) state.owned[s.out] = after;
    if (!Object.keys(minus).length && !Object.keys(plus).length) {
      ui.plannerFlash = '这一步没有改动库存：亲本不在库存里，' + C(s.out).full + ' 也已经记到上限（' + MAX_COUNT + ' 株）。先在「我的库存」里把亲本补上再勾；不需要记账的话，可以关掉上面的「完成后自动记账」。';
      return;
    }
    // 计划马上会按新库存重算，之前的勾选清空；这次的变动记下来，方便在提示条上撤销
    pl.done = {}; pl.deltas = {};
    pl.deltas[key] = { minus: minus, plus: plus };
    var gotTxt = plus[s.out] ? '收进 ' + C(s.out).full + '×' + plus[s.out] : C(s.out).full + ' 已经记到上限（' + MAX_COUNT + ' 株），不再多记';
    ui.plannerFlash = '已记账：用掉 ' + usedTxt.join('、') + (lack.length ? '（' + lack.join('、') + '，只扣了库存里有的）' : '') + ' → ' + gotTxt + '。库存和培育计划已按实际更新。';
  }

  function renderPlanner() {
    var pl = state.planner, o = opts(), inv = invInput();
    ui.stepMap = {}; ui.layout = null;
    var c = C(pl.target), invSp = ui.plannerSpecies;
    var picker = pl.multiOn
      ? speciesColorPicker('pl', pl.species, '', { multi: pl.multi })
      : speciesColorPicker('pl', pl.species, pl.target);
    var multiBox = pl.multiOn
      ? '<div class="multi-box"><div class="row"><b class="small">已选目标（' + pl.multi.length + ' / 5）</b><span class="small muted">点上面的花色加入或移除</span><span class="spacer"></span>' +
        (pl.multi.length ? '<button class="btn sm ghost" data-act="pl-multi-clear">清空目标</button>' : '') + '</div>' +
        (pl.multi.length
          ? '<div class="row" style="margin-top:6px">' + pl.multi.map(function (id) {
              return '<span class="need-item">' + sw(id, 'sm') + esc(C(id).full) + '<button type="button" class="xbtn" data-pl-multi-remove="' + id + '" aria-label="移除 ' + esc(C(id).full) + '" title="移除">×</button></span>';
            }).join('') + '</div>'
          : '<div class="small muted" style="margin-top:6px">还没有选目标。点上面的花色就会加入；再点一次移除，最多 5 个。</div>') +
        (ui.multiFlash ? '<div class="small" style="color:var(--warn);margin-top:5px">' + esc(ui.multiFlash) + '</div>' : '') + '</div>'
      : '';
    var html = '<div class="grid2">' +
      '<div>' +
        '<div class="card"><h2>① 选目标花色</h2>' +
          '<div class="row" style="margin-bottom:10px"><button type="button" class="btn sm' + (pl.multiOn ? ' on' : '') + '" data-act="pl-multi-toggle" aria-pressed="' + (pl.multiOn ? 'true' : 'false') + '">多目标一起规划</button>' +
          '<span class="small muted">' + (pl.multiOn ? '同时规划 1–5 个花色，共用一份库存，不重复占用同一株花' : '打开后可以同时规划多个目标花色') + '</span></div>' +
          picker + multiBox + '</div>' +
        '<div class="card"><h2>② 我的库存</h2>' +
          '<p class="small muted" style="margin:0 0 8px">填游戏仓库里每种花有多少株（0–' + MAX_COUNT + ' 株）。规划会优先用掉库存里的每一株；和图鉴、种子库是同一份数据，想一次填全部花色可以打开种子库。</p>' +
          '<div class="chips" id="pl-inv-species">' + model.speciesOrder.map(function (sid) {
            return '<button class="chip' + (sid === invSp ? ' on' : '') + '" data-pl-inv-species="' + sid + '">' + esc(S(sid).name) + '<span class="n">' + ownedCount(sid) + '/' + S(sid).colors.length + '</span></button>';
          }).join('') + '</div>' +
          '<div class="inv-rows" id="pl-inv-rows" style="margin-top:10px">' + model.colorsBySpecies.get(invSp).map(function (x) { return invEditorHTML(x.id); }).join('') + '</div>' +
          '<div class="row" style="margin-top:10px"><span class="small muted">已填 ' + Object.keys(inv).length + ' 种花色、共 ' + totalOwned() + ' 株</span><span class="spacer"></span><button type="button" class="btn sm ghost" data-go-vault="1">去种子库填全部 →</button><button class="btn sm ghost" data-act="inv-clear">清空库存</button></div>' +
          '<div class="row" style="margin-top:8px"><button type="button" class="btn sm' + (pl.autoInv ? ' on' : '') + '" data-act="pl-auto-inv" aria-pressed="' + (pl.autoInv ? 'true' : 'false') + '">完成后自动记账：' + (pl.autoInv ? '开' : '关') + '</button>' +
          '<span class="small muted">' + (pl.autoInv ? '在培育步骤前打勾，会自动用掉亲本、收进子代，并按新库存重算剩下的步骤' : '打勾只做完成标记，不改库存') + '</span></div>' +
          invQuickHTML('planner', !!ui.invFlash) +
        '</div>' +
        '<div class="card"><h2>③ 今日已得（可选）</h2>' +
          '<p class="small muted" style="margin:0 0 8px">记下今天每种品质已经新增了几株，到上限时规划页会提醒。上限口径：' + esc(MECH.caps.basis) + '。</p>' + capsHTML() +
        '</div>' +
      '</div>' +
      '<div class="card" id="planner-result">' + (pl.multiOn ? plannerMultiHTML(pl.multi, inv, o) : plannerResultHTML(c, inv, o)) + '</div>' +
    '</div>';
    $('#view-planner').innerHTML = html;
  }

  /* ---------- 排布建议（用 layout.js 的 suggest 生成棋盘，再在规划结果里预览） ---------- */
  // 用「现在能开的对数」来排：今天能种下的先摆，后代长出来之前不排后面的步骤
  function layoutJobs(steps, now) {
    var out = [];
    (steps || []).forEach(function (s, i) {
      var n = now && now.pairs ? (now.pairs[i] | 0) : 0;
      if (s && n > 0) out.push({ a: s.a, b: s.b, pairs: n, out: s.out });
    });
    return out;
  }
  function layoutDims() {
    var pl = state.planner;
    return { rows: pl.layRows || state.garden.rows, cols: pl.layCols || state.garden.cols };
  }
  function layoutPreviewHTML(sug) {
    var map = {};
    sug.placed.forEach(function (p, i) {
      map[p.r + ',' + p.c] = { id: p.a, n: i + 1 };
      map[p.r + ',' + (p.c + 1)] = { id: p.b, n: i + 1 };
    });
    var cells = '';
    for (var r = 0; r < sug.rows; r++) for (var c = 0; c < sug.cols; c++) {
      var it = map[r + ',' + c];
      if (it) cells += '<span class="lcell plant" title="第 ' + it.n + ' 对 · ' + esc(C(it.id).full) + '"><span class="lnum">' + it.n + '</span>' + art(it.id, 'xs') + '</span>';
      else cells += '<span class="lcell"></span>';
    }
    var label = '排布预览：' + sug.rows + ' 行 ' + sug.cols + ' 列，共排了 ' + sug.placed.length + ' 对亲本，编号相同的两株是一对，其余是空地。';
    return '<div class="lay-board" style="grid-template-columns:repeat(' + sug.cols + ',minmax(0,1fr))" role="img" aria-label="' + esc(label) + '">' + cells + '</div>';
  }
  function layoutSectionHTML(steps, o, now) {
    var pl = state.planner, jobs = layoutJobs(steps, now);
    if (!jobs.length) return '';
    var dims = layoutDims();
    var sug = G.suggest(model, jobs, dims.rows, dims.cols, o);
    ui.layout = { grid: sug.grid, rows: sug.rows, cols: sug.cols };
    var want = 0; jobs.forEach(function (j) { want += j.pairs; });
    var put = sug.placed.length, skip = want - put;
    return '<div class="lay-box" id="pl-layout">' +
      '<h3>怎么摆：更利于长新芽的排布建议</h3>' +
      '<p class="small muted" style="margin:0 0 8px">下面排的是「按现有库存今天能开的对」：把要配的亲本横着并排，每对之间空出 2 列、上下两排之间空出 2 行，每对亲本都有 10 个专属空格，一株花只挨着自己的伴侣，不会串色，也不会几对挤在一起抢空位。按培育顺序从第 1 步往后摆，摆满为止；这一批收完后在步骤前打勾记账，库存和计划更新后这里会按新库存重排。</p>' +
      '<div class="lay-wrap">' + layoutPreviewHTML(sug) +
        '<div class="lay-side">' +
          '<div class="lay-stat"><b>' + put + ' / ' + want + '</b><span>盘里已排 / 今天能开的对数（这盘最多 ' + sug.capacity + ' 对）</span></div>' +
          (skip > 0
            ? '<div class="note warn" style="margin-top:8px">今天能开的 ' + want + ' 对里有 <b>' + skip + '</b> 对摆不下：先配盘里这 ' + put + ' 对，收完后记账再来排下一批；急的话可以把下面的棋盘调大。</div>'
            : '<div class="note" style="margin-top:8px">今天能开的 ' + want + ' 对全部摆得下，每一对都是有效配方、周围有 10 个空格、互不串色。</div>') +
          '<div class="row" style="margin-top:8px"><span class="small muted">排布棋盘</span>' +
            '<select id="pl-lay-rows" aria-label="排布行数"><option value=""' + (pl.layRows == null ? ' selected' : '') + '>跟随花圃（' + state.garden.rows + ' 行）</option>' + range(3, 12).map(function (n) { return '<option value="' + n + '"' + (pl.layRows === n ? ' selected' : '') + '>' + n + ' 行</option>'; }).join('') + '</select>' +
            '<span class="small muted">×</span>' +
            '<select id="pl-lay-cols" aria-label="排布列数"><option value=""' + (pl.layCols == null ? ' selected' : '') + '>跟随花圃（' + state.garden.cols + ' 列）</option>' + range(3, 14).map(function (n) { return '<option value="' + n + '"' + (pl.layCols === n ? ' selected' : '') + '>' + n + ' 列</option>'; }).join('') + '</select>' +
          '</div>' +
          '<div class="row" style="margin-top:8px"><button type="button" class="btn sm pri" data-act="pl-apply-layout"' + (put ? '' : ' disabled') + '>把排布载入花圃</button>' +
          '<span class="small muted">会替换花圃当前棋盘，载入后可用「撤销」恢复</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="note" style="margin-top:10px"><b>关于「成功率」：</b>官方没有公布杂交成功率的具体数值，只说明每天给两株亲本都浇水是必须的、访客 / 友邻帮浇会提高概率（数值未知）。这个排布把已知条件拉满：' + put + ' 对都是有效配方、每对周围都有 10 个空格、互不串色，而且尽量把今天的库存都用上、多开几对并行攒子代；剩下的看每天浇水和运气。每日新增上限（白 10 / 蓝 10 / 紫 8 / 金 6）也会限制一天能收多少，所以优先排培育顺序里靠前的步骤。</div>' +
    '</div>';
  }
  function startNowNoteHTML(now) {
    if (!now) return '';
    if (now.totalPairs > 0) {
      return '<div class="note" style="margin-top:10px;background:var(--accent-soft);color:var(--accent-deep)"><b>现在就能开 ' + now.totalPairs + ' 对</b>：把现有库存都用上，按培育顺序今天最多能种下 ' + now.totalPairs + ' 对亲本（占用 ' + now.plants + ' 株，同一株只当一次亲本）。多开几对可以并行多攒子代、更快凑齐下一步；标了「现在可开 N 对」的步骤可以先摆进花圃，剩下的要等前面的子代长出来再配。</div>';
    }
    return '<div class="note" style="margin-top:10px">按当前库存还开不了任何一对：先按「要准备的基础色」补齐缺的亲本，填进「我的库存」或种子库，这里会立刻标出每一步现在能开几对。</div>';
  }

  function plannerResultHTML(c, inv, o) {
    var head = '<div class="result-head">' + art(c.id, 'lg') + '<div><div class="big">' + esc(c.full) + '</div><div class="row" style="gap:6px;margin-top:3px">' +
      tierBadge(c.tier) + '<span class="tag">' + esc(c.speciesName) + '</span>' + (c.alias ? '<span class="tag">又称 ' + esc(c.alias) + '</span>' : '') + '</div></div>' +
      '<span class="spacer"></span><button class="btn sm" data-pl-lookup="' + c.id + '">看配方</button></div>';
    var capNote = (!c.base && state.today[c.tier] >= MECH.caps.value[c.tier])
      ? '<div class="note warn" style="margin-top:10px">今日' + P.tierName(c.tier) + '色新增已达上限（' + state.today[c.tier] + ' / ' + MECH.caps.value[c.tier] + '）：就算现在配好，今天也收不到新的' + P.tierName(c.tier) + '色子代，可以先准备前面的步骤。</div>' : '';
    if (c.base) {
      var succ = successorsOf(c.id);
      return head + plannerFlashHTML() + '<div class="note" style="margin-top:12px">这是基础色，可以直接买种子或向朋友要，不需要培育。</div>' +
        (succ.length ? '<h3 style="margin-top:14px">它做亲本能配出</h3><ol class="step-list">' + succ.map(function (r) {
          return '<li class="step"><div class="body">' + formulaHTML(r.a, r.b, r.out) + '<div class="meta"><span class="tag">' + P.tierName(C(r.out).tier) + P.tierLabel(C(r.out).tier) + '</span>' + (r.a === r.b ? '<span class="tag">自交 · 需 2 株</span>' : '') + (r.status !== 'verified' ? '<span class="tag warn">待验证</span>' : '') + '</div></div></li>';
        }).join('') + '</ol>' : '<div class="note" style="margin-top:10px">它目前不是任何已知配方的亲本。</div>') +
        nowSectionHTML(inv, o);
    }
    var res = P.plan(model, c.id, inv, o);
    var body = '';
    if (res.ok) {
      if (res.alreadyOwned) {
        var redo = P.plan(model, c.id, {}, o);
        var redoSch = P.schedule(model, redo.steps, state.today);
        var redoNow = P.startNow(model, redo.steps, inv);
        body = '<div class="note" style="margin-top:12px;background:var(--accent-soft);color:var(--accent-deep)">库存里已经有「' + esc(c.full) + '」，目标已达成。下面是从零再养一株的路线，留种或送人时可参考。</div>' +
          '<h3 style="margin-top:14px">要准备的基础色</h3>' + (redo.buys.length ? stepsHTML([], redo.buys) : '<div class="small muted">不需要额外的基础色。</div>') +
          '<h3 style="margin-top:14px">培育顺序</h3>' + stepsHTML(redo.steps, [], redoSch, true, redoNow.pairs) + startNowNoteHTML(redoNow) + layoutSectionHTML(redo.steps, o, redoNow);
      } else {
        var sch = P.schedule(model, res.steps, state.today);
        var nowR = P.startNow(model, res.steps, inv);
        body = '<div class="row" style="margin-top:10px"><span class="tag good">需要 ' + res.gen + ' 代</span>' +
          (sch.totalDays > 1 ? '<span class="tag good">全部集齐最快约第 ' + sch.totalDays + ' 天</span>' : '<span class="tag good">最快今天就能开配</span>') +
          '<span class="tag">每对亲本独占 2 株</span><span class="tag">优先用已有库存</span></div>' +
          '<h3 style="margin-top:14px">要准备的基础色（买种子 / 向朋友要）</h3>' + (res.buys.length ? stepsHTML([], res.buys) : '<div class="small muted">库存已经凑齐，不需要再买。</div>') +
          '<h3 style="margin-top:14px">培育顺序</h3>' + stepsHTML(res.steps, [], sch, true, nowR.pairs) + startNowNoteHTML(nowR) + layoutSectionHTML(res.steps, o, nowR) +
          '<div class="note" style="margin-top:12px">按「每株花只当一次亲本」计算，同一株不会重复算进两对里，库存会按实际株数（最多 ' + MAX_COUNT + ' 株）占用。新芽是概率长出的：每天给两株亲本都浇水，友邻帮浇概率更高（官方未公布数值）。<br>「最早第几天」是按每日品质上限（白 ' + MECH.caps.value[0] + ' / 蓝 ' + MECH.caps.value[1] + ' / 紫 ' + MECH.caps.value[2] + ' / 金 ' + MECH.caps.value[3] + '）和你在「今日已得」里填的数字估的：第 1 天 = 今天，会把今天的剩余名额算进去；实际还要看新芽有没有长出来。</div>';
      }
    } else {
      var recs = allRecipesOf(c.id);
      var unv = recs.filter(function (r) { return r.status !== 'verified'; });
      if (unv.length && !o.includeUnverified) {
        body = '<div class="note warn" style="margin-top:12px">「' + esc(c.full) + '」目前只有<b>待验证</b>配方（' + unv.map(function (r) { return esc(C(r.a).full + ' × ' + C(r.b).full + (r.note ? '（' + r.note + '）' : '')); }).join('；') + '），默认不计入规划。</div>' +
          '<div class="row" style="margin-top:10px"><button class="btn pri" data-lk-enable="1">含待验证配方，按它计算</button></div>';
      } else {
        var miss = res.missing.map(function (m) { return '<span class="need-item">' + sw(m.id, 'sm') + esc(C(m.id).full) + ' <b>缺 ' + m.need + ' 株</b></span>'; }).join('');
        body = '<div class="note warn" style="margin-top:12px">按当前采用的配方表，还算不出「' + esc(c.full) + '」：</div>' +
          (miss ? '<div class="need-line" style="margin-top:8px">' + miss + '</div>' : '') +
          '<div class="small muted" style="margin-top:8px">可以先看「配方反查」，或等社区验证新配方后更新数据。</div>';
      }
    }
    return head + plannerFlashHTML() + capNote + body + nowSectionHTML(inv, o);
  }

  function plannerMultiHTML(ids, inv, o) {
    var head = '<div class="result-head"><div><div class="big">多目标规划</div><div class="small muted" style="margin-top:3px">所有目标共用同一份库存池：同一株花只当一次亲本，目标之间互相需要时也不会重复占用</div></div></div>';
    if (!ids.length) return head + plannerFlashHTML() + '<div class="note" style="margin-top:12px">在左边点选 1–5 个想要的花色，这里会一起算出要买哪些基础色、按什么顺序配、每个目标最快第几天。</div>' + nowSectionHTML(inv, o);
    var res = P.planMulti(model, ids, inv, o);
    var html = head + '<div class="multi-list">' + res.targets.map(function (t) {
      var tc = C(t.id);
      var badge = !t.ok ? '<span class="tag warn">算不出</span>' : (t.alreadyOwned ? '<span class="tag good">已拥有</span>' : '<span class="tag">' + t.gen + ' 代</span>');
      return '<div class="multi-item">' + art(t.id, 'sm') + '<b>' + esc(tc.full) + '</b>' + tierBadge(tc.tier) + badge + '</div>';
    }).join('') + '</div>';
    if (res.missing.length) {
      html += '<div class="note warn" style="margin-top:10px">下面这些花色按当前采用的配方表算不出来：' + res.missing.map(function (m) { return esc(C(m.id).full); }).join('、') + '。' +
        (res.missing.some(function (m) { return C(m.id).species === 'petunia'; }) && !o.includeUnverified ? '矮牵牛的配方待验证，可在右上角打开「含待验证配方」。' : '') + '</div>';
    }
    if (!res.partial) return html + plannerFlashHTML() + '<div class="note" style="margin-top:10px">这些目标都还算不出培育路线，先把其中一个换成别的花色试试。</div>' + nowSectionHTML(inv, o);
    var sch = P.schedule(model, res.steps, state.today);
    var nowM = P.startNow(model, res.steps, inv);
    html += '<h3 style="margin-top:14px">要准备的基础色（合计）</h3>' + (res.buys.length ? stepsHTML([], res.buys) : '<div class="small muted">库存已经凑齐，不需要再买。</div>');
    html += '<h3 style="margin-top:14px">培育顺序（已合并重复步骤）</h3>' + (res.steps.length ? stepsHTML(res.steps, [], sch, true, nowM.pairs) + startNowNoteHTML(nowM) + layoutSectionHTML(res.steps, o, nowM) : '<div class="small muted">库存里已经有全部目标，不需要额外步骤。</div>');
    html += '<div class="note" style="margin-top:12px">「这一对亲本可收 N 株」是几个目标加起来的数量；「现在可开 N 对」是按当前库存今天能种下的对数。打开自动记账时，勾选左边的圆圈会用掉亲本、收进子代，并按新库存重算。' +
      (sch.totalDays > 1 ? '按每日品质上限估算，全部集齐最快约第 ' + sch.totalDays + ' 天。' : '按每日品质上限估算，最快今天就能开配。') +
      '每天浇水、新芽是否长出都要看运气。</div>';
    return html + plannerFlashHTML() + nowSectionHTML(inv, o);
  }

  function nowSectionHTML(inv, o) {
    var now = P.canBreedNow(model, inv, o);
    var next = P.nextTargets(model, inv, o);
    var out = '<div style="margin-top:18px;border-top:1px solid var(--line);padding-top:14px"><h3>现在就能开配</h3>';
    if (!now.length) {
      return out + '<div class="small muted">库存里还没凑齐任何一组亲本。在图鉴、种子库或上面的「我的库存」里填好已有的花，这里会自动列出现在能配的组合。</div></div>';
    }
    out += '<ol class="step-list">' + now.slice(0, 8).map(function (x) {
      var r = x.recipe;
      var tags = '<span class="tag">' + P.tierName(C(x.out).tier) + P.tierLabel(C(x.out).tier) + '</span>' + (x.outOwned ? '<span class="tag good">已拥有</span>' : '') + (x.status !== 'verified' ? '<span class="tag warn">待验证</span>' : '');
      return '<li class="step"><div class="body">' + formulaHTML(r.a, r.b, x.out) + '<div class="meta">' + tags + '</div></div>' +
        '<button class="btn sm" data-pl-use="' + x.out + '">规划</button></li>';
    }).join('') + '</ol>';
    if (now.length > 8) out += '<div class="small muted" style="margin-top:6px">还有 ' + (now.length - 8) + ' 组未列出。</div>';
    if (next.length) {
      out += '<div class="small muted" style="margin-top:8px">能直接冲的新花色：' + next.map(function (x) { return esc(C(x.out).full) + '（' + P.tierName(C(x.out).tier) + '）'; }).join('、') + '</div>';
    }
    return out + '</div>';
  }

  /* ---------- 花圃校验 ---------- */
  function resizeGrid(grid, rows, cols) {
    var g = defaultGrid(rows, cols);
    for (var r = 0; r < Math.min(rows, grid.length); r++) for (var c = 0; c < Math.min(cols, grid[r].length); c++) g[r][c] = grid[r][c];
    return g;
  }
  function demoGrid(speciesId, minRows, minCols) {
    var rows = Math.max(minRows, 6), cols = Math.max(minCols, 8);
    var g = defaultGrid(rows, cols);
    var recs = model.recipes.filter(function (r) { return r.species === speciesId && r.status === 'verified'; });
    var self = recs.filter(function (r) { return r.a === r.b && P.generation(model, r.a, {}) === 0; })[0];
    var pair = recs.filter(function (r) { return r.a !== r.b && P.generation(model, r.a, {}) === 0 && P.generation(model, r.b, {}) === 0; })[0];
    if (self) {
      g[2][1] = self.a; g[2][2] = self.a;
    } else if (pair) {
      g[2][1] = pair.a; g[2][2] = pair.b;
    } else {
      var list = model.colorsBySpecies.get(speciesId);
      g[2][1] = list[0].id; g[2][2] = list[0].id;
    }
    // 第二组放在右侧，和第一组隔开一列不能长花的地面
    if (self) { g[2][5] = self.a; g[2][6] = self.a; }
    else if (pair) { g[2][5] = pair.a; g[2][6] = pair.b; }
    g[0][0] = 'X'; g[1][0] = 'X'; g[3][0] = 'X'; g[4][0] = 'X';
    g[0][4] = 'X'; g[1][4] = 'X'; g[3][4] = 'X'; g[4][4] = 'X';
    g[5][7] = 'X';
    return g;
  }

  function renderGarden() {
    var g = state.garden, o = opts(), res = G.analyze(model, g.grid, o);
    var hl = ui.highlight;
    var pal = '<button class="pbtn tool open' + (g.tool === 'open' ? ' on' : '') + '" data-gd-tool="open" title="空地：可以冒出花苞"><span class="ico">空</span>空地</button>' +
      '<button class="pbtn tool block' + (g.tool === 'block' ? ' on' : '') + '" data-gd-tool="block" title="不能长花的地面：走道、装饰、花盆外"><span class="ico">×</span>不能长</button>' +
      model.colorsBySpecies.get(g.species).map(function (c) {
        return '<button class="pbtn' + (g.tool === c.id ? ' on' : '') + '" data-gd-tool="' + c.id + '" title="' + esc(c.full + ' · ' + P.tierName(c.tier) + P.tierLabel(c.tier)) + '">' + art(c.id, 'sm') + esc(c.label) + '</button>';
      }).join('');

    // 格子标记
    var badSet = {}, linkSet = {}, warnSet = {}, flowerOf = {};
    res.plants.forEach(function (p) {
      flowerOf[p.r + ',' + p.c] = p;
      var partners = {};
      var hasValid = false, validNoSpace = false;
      res.pairs.forEach(function (pr) {
        var touches = (pr.a.r === p.r && pr.a.c === p.c) || (pr.b.r === p.r && pr.b.c === p.c);
        if (!touches) return;
        var other = (pr.a.r === p.r && pr.a.c === p.c) ? pr.b : pr.a;
        if (pr.valid) { hasValid = true; if (!pr.openSpaces.length) validNoSpace = true; }
        if (other.species === p.species) partners[other.id] = 1;
      });
      if (hasValid) linkSet[p.r + ',' + p.c] = 1;
      if (validNoSpace) badSet[p.r + ',' + p.c] = 1;
      if (Object.keys(partners).length >= 2) warnSet[p.r + ',' + p.c] = 1;
    });
    var hlSet = {};
    if (hl) hl.cells.forEach(function (rc) { hlSet[rc[0] + ',' + rc[1]] = 1; });

    var cells = '';
    for (var r = 0; r < g.rows; r++) for (var c = 0; c < g.cols; c++) {
      var v = g.grid[r][c], k = r + ',' + c, cls = 'cell', inner = '', title = '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列：';
      if (v === null) {
        cls += ' open';
        var h = res.heat[r][c];
        title += '空地' + (h ? '，有 ' + h + ' 对配对够得着' : '');
        if (g.showHeat && h > 0) inner = '<span class="heat' + (h >= 2 ? ' hi' : '') + '" title="有 ' + h + ' 对有效配对可以长到这里">' + h + '</span>';
      } else if (v === G.BLOCK) {
        cls += ' block'; title += '不能长花的地面';
      } else if (C(v)) {
        cls += ' flower';
        if (linkSet[k]) cls += ' link';
        if (warnSet[k]) cls += ' warncell';
        if (badSet[k]) cls += ' badcell';
        title += C(v).full + '（' + P.tierName(C(v).tier) + P.tierLabel(C(v).tier) + '）';
        inner = art(v, 'sm') + '<span class="clabel">' + esc(C(v).label) + '</span>';
      }
      if (hlSet[k]) cls += ' hl';
      cells += '<button type="button" class="' + cls + '" data-r="' + r + '" data-c="' + c + '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + inner + '</button>';
    }

    var st = res.stats;
    var issuesHTML = '';
    if (res.issues.length) {
      issuesHTML = res.issues.map(function (it, i) {
        var dot = it.code === 'no-recipe' ? 'i' : (it.code === 'no-space' ? '!' : '?');
        return '<div class="issue ' + it.level + (hl && hl.idx === i ? ' hl' : '') + '" data-issue-idx="' + i + '" title="点一下在棋盘上标出位置"><span class="dot"></span><span>' + esc(it.text) + '</span></div>';
      }).join('');
    } else if (st.plants === 0) {
      issuesHTML = '<div class="issue info"><span class="dot"></span><span>棋盘还是空的。选一个花色当画笔，在格子上点一下放一株花（鼠标可以按住拖动连放）；再点同一格可以清掉它。</span></div>';
    } else {
      issuesHTML = '<div class="issue good"><span class="dot"></span><span>没有发现问题：现有 ' + st.validPairs + ' 对有效配对' + (st.growablePairs ? '，周围都有地方冒新芽。' : '。') + '</span></div>';
    }

    // 本盘能配出哪些花色
    var outputsHTML = '';
    if (res.outputs.length) {
      outputsHTML = '<div class="out-list"><div class="out-head small muted">本盘能配出的花色（' + res.outputs.length + ' 种）</div>' + res.outputs.map(function (o) {
        var oc = C(o.id), own = (state.owned[o.id] || 0) > 0;
        return '<div class="out-item">' + art(o.id, 'sm') + '<div class="out-body"><b>' + esc(oc.full) + '</b> ' + tierBadge(oc.tier) +
          (own ? ' <span class="tag good">已拥有</span>' : '') + (o.recipe.status !== 'verified' ? ' <span class="tag warn">待验证</span>' : '') +
          '<div class="small muted">' + o.pairs.length + ' 对亲本' + (o.canGrow ? ' · ' + o.canGrow + ' 对有位置冒新芽' : ' · <span class="out-warn">都被围死，没有空位</span>') + '</div></div></div>';
      }).join('') + '</div>';
    }

    var html = '<div class="card">' +
      '<div class="tools">' +
        '<div class="tool-line"><span class="lbl">花种</span><select id="gd-species" aria-label="选择花种">' + model.speciesOrder.map(function (sid) { return '<option value="' + sid + '"' + (sid === g.species ? ' selected' : '') + '>' + esc(S(sid).name) + '</option>'; }).join('') + '</select>' +
        '<span class="spacer"></span>' +
        '<span class="small muted">棋盘</span><select id="gd-rows" aria-label="行数">' + range(3, 12).map(function (n) { return '<option value="' + n + '"' + (n === g.rows ? ' selected' : '') + '>' + n + ' 行</option>'; }).join('') + '</select>' +
        '<span class="small muted">×</span><select id="gd-cols" aria-label="列数">' + range(3, 14).map(function (n) { return '<option value="' + n + '"' + (n === g.cols ? ' selected' : '') + '>' + n + ' 列</option>'; }).join('') + '</select></div>' +
        '<div class="tool-line"><span class="lbl">画笔</span><div class="pal">' + pal + '</div></div>' +
        '<div class="tool-line"><span class="lbl">工具</span>' +
          '<button class="btn sm' + (g.showHeat ? ' on' : '') + '" data-act="gd-heat" title="在空地上显示有几对有效配对能长到这里">新芽落点热力</button>' +
          '<button class="btn sm" data-act="gd-demo">放个示例</button>' +
          '<button class="btn sm" data-act="gd-clear">清空棋盘</button>' +
          '<span class="spacer"></span><span class="small muted">鼠标可按住拖动连放 · 同格再点一次清除</span></div>' +
        '<div class="tool-line"><span class="lbl">历史</span>' +
          '<button type="button" class="btn sm" data-act="gd-undo"' + (ui.gardenUndo.length ? '' : ' disabled') + ' title="撤销上一步（Ctrl+Z）">撤销</button>' +
          '<button type="button" class="btn sm" data-act="gd-redo"' + (ui.gardenRedo.length ? '' : ' disabled') + ' title="重做（Ctrl+Y）">重做</button>' +
          '<span class="small muted">' + (ui.gardenUndo.length ? '可撤销 ' + ui.gardenUndo.length + ' 步' : '还没有可撤销的操作') + '</span></div>' +
        '<div class="tool-line"><span class="lbl">方案</span><div class="chips">' +
          (g.schemes.length ? g.schemes.map(function (sc) {
            return '<span class="scheme-chip"><button type="button" class="chip' + (sc.id === g.active ? ' on' : '') + '" data-gd-scheme="' + esc(sc.id) + '" title="切换到这套布局（' + sc.rows + ' 行 × ' + sc.cols + ' 列）">' + esc(sc.name) + '<span class="n">' + sc.rows + '×' + sc.cols + '</span></button>' +
              '<button type="button" class="scheme-del" data-gd-scheme-del="' + esc(sc.id) + '" title="删除这套方案" aria-label="删除方案 ' + esc(sc.name) + '">×</button></span>';
          }).join('') : '<span class="small muted">还没有保存的方案</span>') +
          '</div>' +
          '<button type="button" class="btn sm" data-act="gd-scheme-save">把当前保存为方案</button>' +
          '<button type="button" class="btn sm" data-act="gd-scheme-new" title="新建一套空白布局并开始编辑，不会改动已有方案">新建空白方案</button>' +
          (g.active ? '<button type="button" class="btn sm ghost" data-act="gd-scheme-rename">重命名</button><button type="button" class="btn sm ghost" data-act="gd-scheme-detach" title="保留当前棋盘，之后改动不再写回该方案">取消关联</button>' : '') +
        '</div>' +
        (g.active ? '<div class="small muted">当前正在编辑方案「' + esc((schemeById(g.active) || {}).name || '') + '」，棋盘改动（包括清空、调整行列）会自动写回该方案。想另外摆一套又不想动它，点「新建空白方案」或先「取消关联」。</div>' : '') +
      '</div>' +
      '<div class="garden-wrap">' +
        '<div><div class="board-scroll"><div class="board" id="gd-board" style="grid-template-columns:repeat(' + g.cols + ',var(--cs,46px))">' + cells + '</div></div>' +
          '<div class="g-legend"><span><i class="cell open" style="width:12px;height:12px;display:inline-grid;position:static;border-radius:4px"></i>空地</span>' +
          '<span><i style="background:repeating-linear-gradient(45deg,#ddd6c8 0 3px,#cfc8b8 3px 6px)"></i>不能长花</span>' +
          '<span><i style="background:#e7f0e9;border-color:#8fb59c"></i>有效配对里的花</span>' +
          '<span><i style="background:#fff;border-color:var(--warn);box-shadow:0 0 0 1px var(--warn) inset"></i>串色风险 / 没空位</span>' +
          '<span>左上数字 = 有几对有效配对能长到这片空地</span></div></div>' +
        '<div>' +
          '<div class="stat-grid">' +
            '<div class="stat"><b>' + st.validPairs + ' / ' + st.pairs + '</b><span>有效配对 / 相邻同种配对</span></div>' +
            '<div class="stat' + (st.growablePairs < st.validPairs ? ' warn' : '') + '"><b>' + st.growablePairs + '</b><span>周围有空位、能冒新芽的配对</span></div>' +
            '<div class="stat' + (st.noSpacePairs ? ' bad' : '') + '"><b>' + st.noSpacePairs + '</b><span>有效但被围死（没空位）</span></div>' +
            '<div class="stat' + (st.ambiguousPlants ? ' warn' : '') + '"><b>' + st.ambiguousPlants + '</b><span>一株挨着多种花色（串色风险）</span></div>' +
          '</div>' +
          outputsHTML +
          issuesHTML +
          '<div class="note" style="margin-top:10px">判定口径：同种花在周围八格（横、竖、斜）内相邻就算配对；新芽长在任一亲本周围八格内可长花的空地上。不同花种挨着不会配对，也不算问题。</div>' +
        '</div>' +
      '</div>' +
    '</div>';
    $('#view-garden').innerHTML = html;
    bindBoard();
  }

  /* ---------- 撤销 / 重做与多方案 ---------- */
  function snapshotGarden() { var g = state.garden; return { rows: g.rows, cols: g.cols, grid: cloneGrid(g.grid) }; }
  function pushGardenUndo() {
    ui.gardenUndo.push(snapshotGarden());
    if (ui.gardenUndo.length > 50) ui.gardenUndo.shift();
    ui.gardenRedo = [];
  }
  function applyGardenSnapshot(s) {
    var g = state.garden;
    g.rows = s.rows; g.cols = s.cols; g.grid = cloneGrid(s.grid);
    ui.highlight = null;
    syncActiveScheme();
    if (state.tab === 'garden') renderGarden();
    save();
  }
  function undoGarden() {
    if (!ui.gardenUndo.length) return;
    ui.gardenRedo.push(snapshotGarden());
    applyGardenSnapshot(ui.gardenUndo.pop());
  }
  function redoGarden() {
    if (!ui.gardenRedo.length) return;
    ui.gardenUndo.push(snapshotGarden());
    applyGardenSnapshot(ui.gardenRedo.pop());
  }

  /* ---------- 棋盘交互 ---------- */
  var painting = false, paintPointer = null, lastPainted = '';
  function toolValue() { return state.garden.tool; }
  function paintCell(r, c) {
    var g = state.garden, k = r + ',' + c;
    if (k === lastPainted) return;
    lastPainted = k;
    var tool = toolValue();
    if (tool === 'open') g.grid[r][c] = null;
    else if (tool === 'block') g.grid[r][c] = G.BLOCK;
    else if (C(tool)) g.grid[r][c] = (g.grid[r][c] === tool) ? null : tool;
    ui.highlight = null;
    renderGarden();
    save();
  }
  function cellFromEvent(e) {
    var el = (e.target && e.target.closest) ? e.target.closest('.cell') : null;
    if (el && el.dataset && el.dataset.r !== undefined) return el;
    var under = document.elementFromPoint(e.clientX, e.clientY);
    return (under && under.closest) ? under.closest('.cell') : null;
  }
  function bindBoard() {
    var board = $('#gd-board');
    if (!board) return;
    board.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      var cell = cellFromEvent(e);
      if (!cell) return;
      e.preventDefault();
      painting = true; paintPointer = e.pointerId; lastPainted = '';
      pushGardenUndo();
      paintCell(Number(cell.dataset.r), Number(cell.dataset.c));
    });
    board.addEventListener('pointermove', function (e) {
      if (!painting || e.pointerId !== paintPointer) return;
      if (e.pointerType === 'touch') return;
      var cell = cellFromEvent(e);
      if (!cell) return;
      e.preventDefault();
      paintCell(Number(cell.dataset.r), Number(cell.dataset.c));
    });
  }
  function stopPaint(e) { if (paintPointer === null || e.pointerId === paintPointer) { painting = false; paintPointer = null; lastPainted = ''; } }
  window.addEventListener('pointerup', stopPaint);
  window.addEventListener('pointercancel', stopPaint);

  /* ---------- 进度导出 / 导入 ---------- */
  function exportData() {
    syncActiveScheme();
    return {
      app: 'xbgd-garden', version: 1, exportedAt: new Date().toISOString(), dataVersion: MECH.dataVersion,
      includeUnverified: state.includeUnverified, owned: state.owned, today: state.today,
      planner: { species: state.planner.species, target: state.planner.target, multi: state.planner.multi, multiOn: state.planner.multiOn, done: state.planner.done, autoInv: state.planner.autoInv, deltas: state.planner.deltas, layRows: state.planner.layRows, layCols: state.planner.layCols },
      vault: state.vault, atlas: state.atlas, lookup: state.lookup,
      garden: { rows: state.garden.rows, cols: state.garden.cols, grid: state.garden.grid, tool: state.garden.tool, species: state.garden.species, showHeat: state.garden.showHeat, schemes: state.garden.schemes, active: state.garden.active }
    };
  }
  function downloadProgress() {
    var text = JSON.stringify(exportData(), null, 1);
    var name = 'xbgd-garden-' + new Date().toISOString().slice(0, 10) + '.json';
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (err) { /* ignore */ } }, 1000);
      ui.exportMsg = '已导出 ' + name + '（' + Object.keys(state.owned).length + ' 种已拥有花色、今日已得、花圃棋盘' + (state.garden.schemes.length ? '、' + state.garden.schemes.length + ' 套方案' : '') + '）。没有看到下载文件的话，展开下面的「复制文本备份」。';
    } catch (err) {
      ui.exportMsg = '自动下载失败：请展开下面的「复制文本备份」，手动复制保存。';
    }
    renderAbout();
  }
  // 把导入的 JSON 整理进当前状态；成功返回 true
  function importProgress(raw) {
    var d = null;
    try { d = JSON.parse(String(raw || '').replace(/^\uFEFF/, '')); } catch (err) { d = null; }
    if (!d || typeof d !== 'object' || d.app !== 'xbgd-garden' || !d.owned || typeof d.owned !== 'object') {
      ui.exportMsg = '导入失败：这不是本工具导出的进度文件（缺少 xbgd-garden 标记或 owned 字段）。';
      if (state.tab === 'about') renderAbout();
      return false;
    }
    if (!window.confirm('导入会覆盖当前浏览器里的进度（已拥有、今日已得、花圃和方案）。确定恢复吗？')) return false;
    var owned = {};
    Object.keys(d.owned).forEach(function (k) { var n = clampCount(d.owned[k]); if (model.colors.has(k) && n > 0) owned[k] = n; });
    var today = { 0: 0, 1: 0, 2: 0, 3: 0 };
    if (d.today) [0, 1, 2, 3].forEach(function (t) { today[t] = Math.max(0, Math.min(99, d.today[t] | 0)); });
    state.owned = owned;
    state.today = today;
    state.includeUnverified = !!d.includeUnverified;
    state.planner.done = {};
    if (d.planner && d.planner.done && typeof d.planner.done === 'object') Object.keys(d.planner.done).forEach(function (k) { if (d.planner.done[k]) state.planner.done[String(k)] = true; });
    state.planner.multi = (d.planner && Array.isArray(d.planner.multi)) ? d.planner.multi.filter(function (id, i, arr) { return model.colors.has(id) && !C(id).base && arr.indexOf(id) === i; }).slice(0, 5) : [];
    state.planner.multiOn = !!(d.planner && d.planner.multiOn);
    state.planner.autoInv = !(d.planner && d.planner.autoInv === false);
    state.planner.deltas = normalizeDeltas(d.planner && d.planner.deltas);
    state.planner.layRows = (d.planner && d.planner.layRows >= 3 && d.planner.layRows <= 12) ? (d.planner.layRows | 0) : null;
    state.planner.layCols = (d.planner && d.planner.layCols >= 3 && d.planner.layCols <= 14) ? (d.planner.layCols | 0) : null;
    if (d.planner && model.colors.has(d.planner.target)) { state.planner.target = d.planner.target; state.planner.species = C(d.planner.target).species; ui.plannerSpecies = state.planner.species; }
    if (d.lookup && model.colors.has(d.lookup.target)) { state.lookup.target = d.lookup.target; state.lookup.species = C(d.lookup.target).species; }
    if (d.atlas) {
      state.atlas.species = model.species.has(d.atlas.species) || d.atlas.species === 'all' ? d.atlas.species : 'all';
      state.atlas.tier = ['all', '0', '1', '2', '3'].indexOf(String(d.atlas.tier)) >= 0 ? String(d.atlas.tier) : 'all';
      state.atlas.missing = !!d.atlas.missing;
      state.atlas.q = String(d.atlas.q || '');
    }
    state.vault = { species: 'all', ownedOnly: false, q: '' };
    if (d.vault) {
      state.vault.species = (d.vault.species === 'all' || model.species.has(d.vault.species)) ? d.vault.species : 'all';
      state.vault.ownedOnly = !!d.vault.ownedOnly;
      state.vault.q = String(d.vault.q || '');
    }
    if (d.garden) {
      var norm = normalizeGarden(d.garden);
      if (norm) {
        state.garden.rows = norm.rows; state.garden.cols = norm.cols; state.garden.grid = norm.grid;
        state.garden.species = norm.species; state.garden.showHeat = norm.showHeat;
        state.garden.schemes = []; state.garden.active = null;
        if (Array.isArray(d.garden.schemes)) d.garden.schemes.forEach(function (sc) {
          var ns = normalizeGarden(sc); if (!ns) return;
          var sid = String(sc.id || '');
          if (!sid || state.garden.schemes.some(function (x) { return x.id === sid; })) sid = 's' + Date.now().toString(36) + state.garden.schemes.length;
          state.garden.schemes.push({ id: sid, name: String(sc.name || '未命名方案').slice(0, 24), rows: ns.rows, cols: ns.cols, grid: ns.grid });
        });
        if (d.garden.active && state.garden.schemes.some(function (x) { return x.id === d.garden.active; })) state.garden.active = d.garden.active;
        var gt = d.garden.tool;
        if (gt === 'open' || gt === 'block' || model.colors.has(gt)) state.garden.tool = gt;
      }
    }
    ui.gardenUndo = []; ui.gardenRedo = []; ui.highlight = null; ui.invFlash = null; ui.multiFlash = null; ui.plannerFlash = null; ui.invQuickText = ''; ui.vaultFlash = null; ui.vaultPasteOpen = false;
    ui.exportMsg = '已恢复导入的进度：' + Object.keys(state.owned).length + ' 种已拥有花色' + (state.garden.schemes.length ? '、' + state.garden.schemes.length + ' 套花圃方案' : '') + '。';
    render(); save();
    return true;
  }

  /* ---------- 说明 ---------- */
  function renderAbout() {
    var caps = MECH.caps, tiers = MECH.tiers;
    var html = '<div class="grid2">' +
      '<div class="card"><h2>怎么用</h2><ol class="src-list" style="margin:0;padding-left:20px;line-height:1.75">' +
        '<li><b>图鉴</b>：按花种、品质筛选全部 93 个花色；搜索支持名称、别名和拼音（如 香槟、松叶牡丹、qingbaihe、qbh）。卡片上会标出蓝色以上花色的采摘退化次数（蓝 7 / 紫 6 / 金 5）。点数量按钮可在「未拥有 → 1 株 → 2 株 → 未拥有」之间切换，更多数量请到种子库填；种子库、图鉴、培育规划用的是同一份库存。</li>' +
        '<li><b>配方反查</b>：选一个花色，看它的亲本、需要的基础色和培育顺序；基础色和杂交色都会列出「它能配出什么」。</li>' +
        '<li><b>种子库</b>：照着游戏仓库把每种花有多少株填进来（每种 0–' + MAX_COUNT + ' 株整数）。可以按花种翻页、搜索、只看有库存的，用「− / 数字 / +」改数量，或在一行一种的批量框里写「花名 数量」整段粘贴。顶部汇总总株数、已收集花色数和各品质的种数 / 株数。</li>' +
        '<li><b>培育规划</b>：会按种子库里真实的株数来算：优先用掉手上的全部库存，在培育顺序的每一步上标出「现在可开 N 对」（按现有库存今天最多能种下几对、占用多少株；后代今天还不能当亲本），并给出「怎么摆」的排布建议——每对亲本横着相邻、每对周围留 10 个专属空格、互不串色，可以调棋盘大小，也可以一键「把排布载入花圃」（可撤销）。选好目标后列出要补的基础色、培育顺序、每一步最早第几天能收（结合今日上限估算）。<b>完成后自动记账</b>默认开启：每配完一步，在步骤前打勾，工具会自动从库存里扣掉这一步用掉的亲本、把收获记进库存（超过 ' + MAX_COUNT + ' 株不再多记），再按新库存重算剩下的步骤；配错了可以点提示条上的「撤销这一步记账」。不需要改库存时，可以在「我的库存」下方把自动记账关掉，打勾就只做完成标记。打开「多目标一起规划」可以同时规划 1–5 个花色，共用一份库存，同一株花不会重复使用。</li>' +
        '<li><b>花圃校验</b>：把花圃按格子摆出来，自动找出有效配对、被围死没空位、串色风险，并标出哪些空地能冒新芽；右侧列出「本盘能配出哪些花色」。支持撤销 / 重做（Ctrl+Z / Ctrl+Y），可以把多套布局保存成方案随时切换。</li>' +
      '</ol></div>' +
      '<div class="card"><h2>数据与口径</h2>' +
        '<p class="small muted" style="margin:0 0 8px">数据版本 ' + esc(MECH.dataVersion) + '，更新于 ' + esc(MECH.updated) + '。当前收录 ' + model.species.size + ' 个花种、' + model.colors.size + ' 个花色（' + (function () { var n = 0; model.colors.forEach(function (c) { if (c.base) n++; }); return n; })() + ' 个基础色 + ' + (model.colors.size - (function () { var n = 0; model.colors.forEach(function (c) { if (c.base) n++; }); return n; })()) + ' 个杂交色）。</p>' +
        '<p class="small muted" style="margin:0 0 8px">品质：' + tiers.map(function (t) { return tierBadge(t.id) + ' ' + esc(t.name); }).join(' · ') + '。杂交子代的品质恒为更稀有的那个亲本 +1 级；同一子代可能有多种写法，只采用可信度最高的一条。</p>' +
        '<div class="note warn" style="margin:8px 0">采集退化：' + esc(MECH.degradation.note) + '</div>' +
        '<p class="small muted" style="margin:8px 0">每日新增上限：白 ' + caps.value[0] + ' / 蓝 ' + caps.value[1] + ' / 紫 ' + caps.value[2] + ' / 金 ' + caps.value[3] + '。依据：' + esc(caps.basis) + '。' + esc(caps.biligame) + '。</p>' +
      '</div>' +
    '</div>' +
    '<div class="card" style="margin-top:14px"><h2>杂交规则速查</h2><ul class="rules-list">' + MECH.rules.map(function (r) { return '<li><b>' + esc(r.t) + '</b><p>' + esc(r.d) + '</p></li>'; }).join('') + '</ul></div>' +
    '<div class="card" style="margin-top:14px"><h2>社区说法不一致的地方，我们怎么处理</h2>' +
      '<div class="note info" style="margin-bottom:8px"><b>矮牵牛的 3 个杂交色</b>（朝颜、浅紫、浅蓝）：只在一个来源找到候选配方（白+红、粉×粉、朝颜+浅紫），未在 Biligame 或社区实测里确认。它们在图鉴里照常显示并标「待验证」，但默认不参与培育规划和花圃校验；打开右上角「含待验证配方」后才会计入。</div>' +
      '<div class="note info" style="margin-bottom:8px"><b>每日品质上限</b>：Biligame 只明确写了蓝色 10 朵、紫金「推测不超过 10」；社区实测给出 白 10 / 蓝 10 / 紫 8 / 金 6。工具默认用后者并标注「社区实测」，数字可以在培育规划里改记你自己的今日已得。</div>' +
      '<div class="note info"><b>花色名称</b>：以 Biligame 为准；与社区或旧译不同的地方把另一种写法收作别名，搜索时两种都能命中。</div>' +
    '</div>' +
    '<div class="card" style="margin-top:14px"><h2>数据来源</h2><ul class="src-list">' + MECH.sources.map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.name) + '</a> <span class="muted">— ' + esc(s.note) + '</span></li>';
    }).join('') + '</ul>' +
      '<p class="small muted" style="margin:10px 0 0">本工具的配方与时点数据整理自以上公开资料，<b>不保证与游戏当前版本完全一致，请以游戏内为准</b>。界面里每种花的插图是按花形和花色自绘的 SVG 示意图，不是游戏原图，也没有打包任何官方美术资源。官方只说明「访问 / 友邻帮浇会提高概率」，没有公布杂交成功率的具体数值，所以工具不展示任何成功率数字；排布建议只优化已知条件（有效配方、8 格范围、不串色、空格充足），不能保证一定长出新芽。</p>' +
    '</div>' +
    '<div class="card" style="margin-top:14px"><h2>进度保存与隐私</h2>' +
      '<p class="small muted" style="margin:0 0 8px">种子库里的库存数量、今日已得数量、花圃棋盘与保存的方案、规划的完成勾选、排布棋盘尺寸和筛选条件都保存在当前浏览器的 localStorage 里（键名 xbgd-garden-v1），不会上传到任何服务器，换设备或浏览器不会自动同步。想搬家或备份时用下面的导出 / 导入。</p>' +
      '<div class="row" style="margin-bottom:8px"><button type="button" class="btn sm pri" data-act="export-progress">导出进度（JSON）</button>' +
      '<button type="button" class="btn sm" data-act="import-pick">导入进度文件…</button>' +
      '<input type="file" id="import-file" accept=".json,application/json" hidden>' +
      '<span class="small muted">' + esc(ui.exportMsg || '换设备或换浏览器时，用导出 / 导入搬家；导入会覆盖当前进度') + '</span></div>' +
      '<details class="exp-details"><summary>没有弹出下载？点这里复制文本备份</summary>' +
      '<textarea id="export-text" readonly rows="5">' + esc(JSON.stringify(exportData())) + '</textarea>' +
      '<div class="small muted" style="margin-top:4px">全选复制上面的文本，存成 .json 文件；以后粘贴到下面的导入框即可恢复。</div></details>' +
      '<details class="exp-details"><summary>直接粘贴文本导入</summary>' +
      '<textarea id="import-text" rows="4" placeholder="把之前导出的 JSON 文本粘贴到这里"></textarea>' +
      '<div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-act="import-text-apply">按粘贴内容恢复</button></div></details>' +
      '<div class="row" style="margin-top:10px"><span class="small muted">清空本机保存的全部进度：</span><button type="button" class="btn sm" data-act="reset-all">重置全部数据</button></div>' +
    '</div>' +
    '<div class="card" style="margin-top:14px"><h2>开源与许可</h2>' +
      '<p class="small muted" style="margin:0 0 6px">纯静态页面，没有构建步骤和后端，可以直接双击 index.html 使用，也可以放到 GitHub Pages 等静态托管。界面里的花名、花色插图（自绘 SVG 示意，非游戏原图）和规则文案为本项目整理编写；机制与配方数据整理自公开社区资料（见上），数据与文案采用 CC BY-NC-SA 4.0，代码采用 MIT。</p>' +
      '<p class="small muted" style="margin:0">' + esc(MECH.disclaimer) + '</p>' +
    '</div>';
    $('#view-about').innerHTML = html;
  }

  /* ---------- 事件委托 ---------- */
  function goPlanner(id) {
    if (!C(id)) return;
    state.planner.target = id; state.planner.species = C(id).species; ui.plannerSpecies = C(id).species;
    setTab('planner');
  }
  function goLookup(id) {
    if (!C(id)) return;
    state.lookup.target = id; state.lookup.species = C(id).species;
    setTab('lookup');
  }
  // 把排布建议载入花圃（可撤销）：替换当前棋盘、取消与已保存方案的关联
  function applySuggestedLayout() {
    var lay = ui.layout, g = state.garden;
    if (!lay || !lay.grid || !lay.rows || !lay.cols) return false;
    var hasAny = g.grid.some(function (row) { return row.some(function (v) { return v !== null; }); });
    var act = schemeById(g.active);
    if (hasAny || act) {
      var msg = act
        ? '载入排布会替换花圃当前棋盘，并取消与方案「' + act.name + '」的关联（方案本身不会被改动）。\n载入后可以在花圃里点「撤销」恢复。\n\n确定载入吗？'
        : '载入排布会替换花圃当前棋盘（载入后可以在花圃里点「撤销」恢复）。\n\n确定载入吗？';
      if (!window.confirm(msg)) return false;
    }
    pushGardenUndo();
    g.rows = lay.rows; g.cols = lay.cols; g.grid = lay.grid.map(function (row) { return row.slice(); });
    g.active = null;
    // 顺手把花圃当前花种切到排布里的第一种花
    var first = null;
    for (var r = 0; r < g.rows && !first; r++) for (var c = 0; c < g.cols && !first; c++) if (C(g.grid[r][c])) first = g.grid[r][c];
    if (first) { g.species = C(first).species; if (!C(g.tool) || C(g.tool).species !== g.species) g.tool = first; }
    ui.highlight = null;
    setTab('garden');
    return true;
  }
  function refreshCapsUI() {
    var caps = P.capStatus(state.today);
    caps.forEach(function (st) {
      var el = $('.cap[data-cap-tier="' + st.tier + '"]');
      if (!el) return;
      el.classList.toggle('full', st.reached);
      var bar = $('.bar i', el); if (bar) bar.style.width = Math.min(100, Math.round(st.used / st.cap * 100)) + '%';
      var num = $all('.cap-num', el)[1];
      if (num) num.textContent = st.reached ? '已达上限，今天不再新增' + P.tierName(st.tier) + '色子代' : '今天还能新增 ' + st.left + ' 株';
    });
    // 右侧结果里的上限提示只在切换时重建，避免输入时丢失焦点
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : e.target.parentElement;
    if (!t || !t.closest) return;
    var el;
    if ((el = t.closest('[data-tab]'))) { setTab(el.dataset.tab); return; }

    // 图鉴
    if ((el = t.closest('[data-act="own"]'))) {
      e.stopPropagation();
      cycleOwn(el.dataset.id); renderAtlas(); save(); return;
    }
    if ((el = t.closest('[data-go-plan]'))) { e.stopPropagation(); goPlanner(el.dataset.goPlan); return; }
    if ((el = t.closest('[data-go-lookup]'))) { e.stopPropagation(); goLookup(el.dataset.goLookup); return; }
    if ((el = t.closest('[data-atlas-species]'))) { state.atlas.species = el.dataset.atlasSpecies; renderAtlas(); save(); return; }
    if ((el = t.closest('[data-atlas-tier]'))) { state.atlas.tier = el.dataset.atlasTier; renderAtlas(); save(); return; }
    if ((el = t.closest('[data-act="atlas-missing"]'))) { state.atlas.missing = !state.atlas.missing; renderAtlas(); save(); return; }
    if ((el = t.closest('[data-card]'))) { goLookup(el.dataset.card); return; }

    // 反查
    if ((el = t.closest('[data-lk-species]'))) { var sid = el.dataset.lkSpecies; state.lookup.species = sid; state.lookup.target = firstColorOf(sid, true); renderLookup(); save(); return; }
    if ((el = t.closest('[data-lk-color]'))) { state.lookup.target = el.dataset.lkColor; renderLookup(); save(); return; }
    if ((el = t.closest('[data-lk-plan]'))) { goPlanner(el.dataset.lkPlan); return; }
    if ((el = t.closest('[data-lk-enable]'))) {
      state.includeUnverified = true; render(); save(); return;
    }

    // 规划
    if ((el = t.closest('[data-pl-species]'))) { var ps = el.dataset.plSpecies; state.planner.species = ps; if (!state.planner.multiOn) { state.planner.target = firstColorOf(ps, true); ui.plannerSpecies = ps; } ui.multiFlash = null; ui.plannerFlash = null; renderPlanner(); save(); return; }
    if ((el = t.closest('[data-pl-color]'))) {
      var picked = el.dataset.plColor;
      if (state.planner.multiOn) {
        var mc = C(picked);
        if (!mc || mc.base) return;
        var mi = state.planner.multi.indexOf(picked);
        if (mi >= 0) { state.planner.multi.splice(mi, 1); ui.multiFlash = null; }
        else if (state.planner.multi.length >= 5) ui.multiFlash = '最多同时规划 5 个目标，先移除一个再选。';
        else { state.planner.multi.push(picked); ui.multiFlash = null; }
      } else {
        state.planner.target = picked;
      }
      // 库存卡片跟着目标花种切换，方便直接对着目标填库存
      ui.plannerSpecies = C(picked).species;
      ui.plannerFlash = null; renderPlanner(); save(); return;
    }
    if ((el = t.closest('[data-act="pl-multi-toggle"]'))) {
      state.planner.multiOn = !state.planner.multiOn; ui.multiFlash = null; ui.plannerFlash = null; renderPlanner(); save(); return;
    }
    if ((el = t.closest('[data-pl-multi-remove]'))) {
      var rmId = el.dataset.plMultiRemove;
      state.planner.multi = state.planner.multi.filter(function (x) { return x !== rmId; });
      ui.multiFlash = null; ui.plannerFlash = null; renderPlanner(); save(); return;
    }
    if ((el = t.closest('[data-act="pl-multi-clear"]'))) {
      state.planner.multi = []; ui.multiFlash = null; ui.plannerFlash = null; renderPlanner(); save(); return;
    }
    if ((el = t.closest('[data-pl-done]'))) { toggleStepDone(el.dataset.plDone); renderPlanner(); save(); return; }
    if ((el = t.closest('[data-act="pl-auto-inv"]'))) {
      state.planner.autoInv = !state.planner.autoInv; ui.plannerFlash = null;
      state.planner.done = {}; state.planner.deltas = {};
      renderPlanner(); save(); return;
    }
    if ((el = t.closest('[data-act="pl-undo-book"]'))) { if (undoLastBooking()) { renderPlanner(); save(); } return; }
    if ((el = t.closest('[data-act="inv-quick-apply"]'))) { applyQuickInventory(false); return; }
    if ((el = t.closest('[data-act="inv-quick-replace"]'))) { applyQuickInventory(true); return; }
    if ((el = t.closest('[data-pl-inv-species]'))) { ui.plannerSpecies = el.dataset.plInvSpecies; renderPlanner(); return; }
    if ((el = t.closest('[data-go-vault]'))) { setTab('vault'); return; }
    if ((el = t.closest('[data-inv-inc]'))) { setOwned(el.dataset.invInc, (state.owned[el.dataset.invInc] || 0) + 1); return; }
    if ((el = t.closest('[data-inv-dec]'))) { setOwned(el.dataset.invDec, (state.owned[el.dataset.invDec] || 0) - 1); return; }
    if ((el = t.closest('[data-act="pl-apply-layout"]'))) { applySuggestedLayout(); return; }
    if ((el = t.closest('[data-act="inv-clear"]'))) {
      if (!Object.keys(state.owned).length) return;
      var inVaultTab = state.tab === 'vault';
      if (window.confirm('确定清空' + (inVaultTab ? '种子库' : '库存') + '吗？已填的 ' + Object.keys(state.owned).length + ' 种花色、共 ' + totalOwned() + ' 株会全部归零；图鉴、种子库和培育规划用的是同一份数据。')) {
        state.owned = {}; state.planner.deltas = {}; ui.invFlash = null; ui.vaultFlash = null; ui.invQuickText = ''; ui.plannerFlash = null; ui.vaultPasteOpen = false;
        if (inVaultTab) renderVault(); else renderPlanner();
        save();
      }
      return;
    }
    // 种子库
    if ((el = t.closest('[data-vault-species]'))) { state.vault.species = el.dataset.vaultSpecies; ui.vaultFlash = null; renderVault(); save(); return; }
    if ((el = t.closest('[data-act="vault-owned-only"]'))) { state.vault.ownedOnly = !state.vault.ownedOnly; renderVault(); save(); return; }
    if ((el = t.closest('[data-pl-use]'))) { goPlanner(el.dataset.plUse); return; }
    if ((el = t.closest('[data-pl-lookup]'))) { goLookup(el.dataset.plLookup); return; }

    // 棋盘：撤销 / 重做 / 方案
    if ((el = t.closest('[data-act="gd-undo"]'))) { undoGarden(); return; }
    if ((el = t.closest('[data-act="gd-redo"]'))) { redoGarden(); return; }
    if ((el = t.closest('[data-gd-scheme-del]'))) {
      var delId = el.dataset.gdSchemeDel, delSc = schemeById(delId);
      if (!delSc) return;
      if (!window.confirm('删除方案「' + delSc.name + '」吗？已保存的这套布局会被移除，当前棋盘不变。')) return;
      state.garden.schemes = state.garden.schemes.filter(function (x) { return x.id !== delId; });
      if (state.garden.active === delId) state.garden.active = null;
      renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-gd-scheme]'))) {
      var swId = el.dataset.gdScheme, ssc = schemeById(swId);
      if (!ssc || state.garden.active === swId) return;
      // 切换方案相当于打开另一份棋盘，历史不跨方案，避免撤销把别的方案的布局写进来
      ui.gardenUndo = []; ui.gardenRedo = [];
      var gg = state.garden;
      gg.rows = ssc.rows; gg.cols = ssc.cols; gg.grid = cloneGrid(ssc.grid); gg.active = swId;
      ui.highlight = null; renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-scheme-save"]'))) {
      var sg = state.garden, cur = schemeById(sg.active);
      var defName = (cur ? cur.name + ' 副本' : '方案 ' + (sg.schemes.length + 1));
      var nm = window.prompt('给这套布局起个名字（如「一楼东侧花圃」）：', defName);
      if (nm === null || nm === undefined) return;
      nm = String(nm).trim().slice(0, 24) || defName;
      var nid = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);
      sg.schemes.push({ id: nid, name: nm, rows: sg.rows, cols: sg.cols, grid: cloneGrid(sg.grid) });
      sg.active = nid;
      renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-scheme-new"]'))) {
      var ng = state.garden;
      var ndef = '方案 ' + (ng.schemes.length + 1);
      var nnm = window.prompt('给新方案起个名字（会新建一套空白布局，已有方案不受影响）：', ndef);
      if (nnm === null || nnm === undefined) return;
      nnm = String(nnm).trim().slice(0, 24) || ndef;
      ui.gardenUndo = []; ui.gardenRedo = [];
      var nnid = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);
      ng.schemes.push({ id: nnid, name: nnm, rows: ng.rows, cols: ng.cols, grid: defaultGrid(ng.rows, ng.cols) });
      ng.active = nnid;
      ng.grid = defaultGrid(ng.rows, ng.cols);
      ui.highlight = null; renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-scheme-rename"]'))) {
      var rsc = schemeById(state.garden.active); if (!rsc) return;
      var rn = window.prompt('新的方案名称：', rsc.name);
      if (rn === null || rn === undefined) return;
      rn = String(rn).trim().slice(0, 24);
      if (!rn) return;
      rsc.name = rn; renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-scheme-detach"]'))) {
      state.garden.active = null; renderGarden(); save(); return;
    }

    // 棋盘
    if ((el = t.closest('[data-gd-tool]'))) {
      var tv = el.dataset.gdTool; state.garden.tool = tv;
      if (C(tv)) state.garden.species = C(tv).species;
      renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-heat"]'))) { state.garden.showHeat = !state.garden.showHeat; renderGarden(); save(); return; }
    if ((el = t.closest('[data-act="gd-demo"]'))) {
      var g0 = state.garden;
      pushGardenUndo();
      g0.grid = demoGrid(g0.species, g0.rows, g0.cols);
      g0.rows = g0.grid.length; g0.cols = g0.grid[0].length;
      ui.highlight = null; renderGarden(); save(); return;
    }
    if ((el = t.closest('[data-act="gd-clear"]'))) {
      var hasAny = state.garden.grid.some(function (row) { return row.some(function (v) { return v !== null; }); });
      if (!hasAny) return;
      var act = schemeById(state.garden.active);
      if (window.confirm(act
        ? '当前正在编辑方案「' + act.name + '」，清空棋盘也会把这套已保存的方案一起清空。\n想保留它的话先点取消，再点「新建空白方案」或「取消关联」。\n\n确定清空吗？'
        : '确定清空花圃棋盘吗？')) {
        pushGardenUndo();
        state.garden.grid = defaultGrid(state.garden.rows, state.garden.cols);
        ui.highlight = null; renderGarden(); save();
      }
      return;
    }
    if ((el = t.closest('[data-issue-idx]'))) {
      var idx = Number(el.dataset.issueIdx);
      var view = G.analyze(model, state.garden.grid, opts());
      var issue = view.issues[idx]; if (!issue) return;
      if (ui.highlightTimer) clearTimeout(ui.highlightTimer);
      ui.highlight = { idx: idx, cells: issue.cells, level: issue.level };
      renderGarden(); save();
      var first = document.querySelector('.cell.hl');
      if (first && first.scrollIntoView) first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      ui.highlightTimer = setTimeout(function () {
        ui.highlight = null; ui.highlightTimer = null;
        if (state.tab === 'garden') renderGarden();
      }, 4000);
      return;
    }

    // 说明页：导出 / 导入
    if ((el = t.closest('[data-act="export-progress"]'))) { downloadProgress(); return; }
    if ((el = t.closest('[data-act="import-pick"]'))) { var fi = $('#import-file'); if (fi) fi.click(); return; }
    if ((el = t.closest('[data-act="import-text-apply"]'))) {
      var it = $('#import-text'); if (!it) return;
      if (!String(it.value || '').trim()) { ui.exportMsg = '先把之前导出的 JSON 文本粘贴到上面的输入框里。'; renderAbout(); return; }
      importProgress(it.value);
      return;
    }

    if ((el = t.closest('[data-act="reset-all"]'))) {
      if (window.confirm('确定重置全部本机数据吗？已拥有的花、今日已得、花圃棋盘和筛选条件都会恢复初始状态。')) {
        try { localStorage.removeItem(STORE); } catch (err) { /* ignore */ }
        state = defaultState();
        ui.plannerSpecies = state.planner.species; ui.highlight = null;
        ui.gardenUndo = []; ui.gardenRedo = []; ui.invFlash = null; ui.multiFlash = null; ui.invQuickText = ''; ui.plannerFlash = null; ui.vaultFlash = null; ui.vaultPasteOpen = false; ui.layout = null;
        render(); save();
      }
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.dataset) return;
    if (t.id === 'atlas-q') { state.atlas.q = t.value; renderAtlasList(); save(); return; }
    if (t.id === 'vault-q') { state.vault.q = t.value; var vl = $('#vault-list'); if (vl) vl.innerHTML = vaultListHTML(); save(); return; }
    if (t.dataset.todayTier !== undefined) {
      var tier = Number(t.dataset.todayTier);
      var v = Math.max(0, Math.min(99, parseInt(t.value, 10) || 0));
      state.today[tier] = v; refreshCapsUI(); save(); return;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.dataset) return;
    if (t.id === 'import-file') {
      var f = t.files && t.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () { importProgress(reader.result); };
      reader.onerror = function () { ui.exportMsg = '读取文件失败，请重试。'; renderAbout(); };
      reader.readAsText(f, 'utf-8');
      t.value = '';
      return;
    }
    if (t.id === 'incUnv') { state.includeUnverified = !!t.checked; render(); save(); return; }
    if (t.dataset.todayTier !== undefined) {
      var tier = Number(t.dataset.todayTier);
      state.today[tier] = Math.max(0, Math.min(99, parseInt(t.value, 10) || 0));
      if (state.tab === 'planner') renderPlanner(); save(); return;
    }
    if (t.dataset.invSet !== undefined) { setOwned(t.dataset.invSet, t.value); return; }
    if (t.id === 'pl-lay-rows' || t.id === 'pl-lay-cols') {
      var lv = t.value === '' ? null : Number(t.value);
      if (t.id === 'pl-lay-rows') state.planner.layRows = lv; else state.planner.layCols = lv;
      renderPlanner(); save(); return;
    }
    if (t.id === 'gd-species') {
      var sid = t.value; state.garden.species = sid;
      if (!C(state.garden.tool) || C(state.garden.tool).species !== sid) state.garden.tool = firstColorOf(sid, false);
      renderGarden(); save(); return;
    }
    if (t.id === 'gd-rows' || t.id === 'gd-cols') {
      var g = state.garden;
      var rows = t.id === 'gd-rows' ? Number(t.value) : g.rows;
      var cols = t.id === 'gd-cols' ? Number(t.value) : g.cols;
      if (rows === g.rows && cols === g.cols) return;
      pushGardenUndo();
      g.grid = resizeGrid(g.grid, rows, cols); g.rows = rows; g.cols = cols;
      ui.highlight = null; renderGarden(); save(); return;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (state.tab === 'garden' && (e.ctrlKey || e.metaKey) && !e.altKey) {
      var tag = ((e.target && e.target.tagName) || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      var key = String(e.key || '').toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undoGarden(); return; }
      if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redoGarden(); return; }
    }
    var t = e.target;
    if (e.key === 'Enter' && t && t.dataset && t.dataset.invSet !== undefined) { e.preventDefault(); t.blur(); return; }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (t && t.dataset && t.dataset.card) { e.preventDefault(); goLookup(t.dataset.card); }
  });
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (TABS.indexOf(h) >= 0 && h !== state.tab) setTab(h);
  });

  /* ---------- 启动 ---------- */
  window.addEventListener('beforeunload', function () {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ }
  });
  var verEl = $('#ver');
  if (verEl) verEl.textContent = '数据 v' + MECH.dataVersion;
  var hashTab = (location.hash || '').replace('#', '');
  if (TABS.indexOf(hashTab) >= 0) state.tab = hashTab;
  render();
})();
