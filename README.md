# 星布谷地 · 花圃

《星布谷地》（Petit Planet）鲜花杂交的纯静态玩家工具：**图鉴 · 配方反查 · 培育规划 · 花圃校验**。

没有后端、没有构建步骤、不收集任何数据。双击 `index.html` 就能用，也可以直接托管到 GitHub Pages。

> 非官方玩家工具，与米哈游 / HoYoverse 无关。《星布谷地》及相关名称、图片、文字著作权归官方所有。

## 预览

| 图鉴 | 配方反查 |
| --- | --- |
| ![图鉴](docs/atlas.png) | ![配方反查](docs/lookup.png) |
| **培育规划** | **花圃校验** |
| ![培育规划](docs/planner.png) | ![花圃校验](docs/garden.png) |

## 功能

| 页面 | 能做什么 |
| --- | --- |
| **图鉴** | 14 个花种、93 个花色的完整列表。按花种 / 品质筛选，搜索支持别名（香槟、松叶牡丹、孤挺花、炽夏…）。点卡片上的按钮记录自己有几株（未拥有 → 1 株 → 2 株及以上）。 |
| **配方反查** | 任选一个花色，查看它的亲本、需要准备的基础色数量、按代数排好的培育顺序。 |
| **培育规划** | 标记库存后选目标花色：优先用掉已有植株，算出还要买哪些基础色、每一步配什么。每株花只当一次亲本，不会重复计数。附带「今日品质上限」记录与「现在就能开配」清单。 |
| **花圃校验** | 按格子摆放花圃（鼠标可按住拖动连画），自动找出：有效配对、周围没有空位、不是配方的相邻、一株挨着多种花色的串色风险，并用热力数字标出哪些空地能冒新芽。 |
| **说明** | 杂交规则速查、数据口径、来源、社区说法冲突时的取舍、许可与隐私说明。 |

所有进度（已拥有、今日已得、棋盘、筛选条件）只保存在本机浏览器的 `localStorage`（键名 `xbgd-garden-v1`），不会上传。

## 直接使用

- **本机**：双击 `index.html`（经典 `<script>` 标签，`file://` 下可正常运行）。
- **GitHub Pages**（或任意静态托管）：
  1. 把整个目录推到仓库默认分支；
  2. 仓库 Settings → Pages → Source 选 `Deploy from a branch`，分支选 `main`、目录选 `/`；
  3. 根目录已带 `.nojekyll`，无需任何构建配置。

## 数据口径

- **规模**：14 个花种、93 个花色 = 42 个基础色 + 51 个杂交色（90 个来自 Biligame 的 13 个花种 + 矮牵牛 3 个候选杂交色）。
- **配方状态**：
  - `verified`（48 条）：Biligame Wiki「杂交 / 杂交图谱」与社区实测一致，默认参与计算；
  - `alt`（1 条）：星漫风铃草的备选写法 `绯粉 × 绯粉`，待实机确认，默认不参与；
  - `candidate`（3 条）：矮牵牛的朝颜 / 浅紫 / 浅蓝，仅见于 gamewith.ai，默认不参与。
  - 打开页面右上角「含待验证配方」后，`alt` 与 `candidate` 才会进入规划、反查与校验。
- **品质**：白（普通）0 / 蓝（优质）1 / 紫（珍稀）2 / 金（特等）3；子代品质恒为更稀有的亲本 +1。
- **每日新增上限**：默认 白 10 / 蓝 10 / 紫 8 / 金 6，取自 kazari-qwp 社区实测，页面标注「社区实测」。Biligame 只明确写了蓝色 10、紫金「推测不超过 10」。
- **采集退化**：蓝 7 / 紫 6 / 金 5 次后跌回普通色，且退化结果不固定。
- **不编造成功率**：官方只说访客浇水会提高概率，没有给出数值，所以工具不显示任何成功率。
- **命名**：以 Biligame 为准，社区 / 旧译写法收作别名。

### 来源

1. [Biligame Wiki · 杂交](https://wiki.biligame.com/xbgd/杂交) 与「杂交图谱」（配方、品质、退化次数）
2. [kazari-qwp/petit-planet-flower-breeding](https://github.com/kazari-qwp/petit-planet-flower-breeding)（每日上限实测、机制与浇水统计）
3. 星布谷地攻略 Wiki（starnook）— 交叉核对
4. [gamewith.ai · 鲜花指南](https://gamewith.ai/petitplanet/zh-hans/articles/flower-guide)（矮牵牛候选配方的唯一来源）

第三方仓库仅作机制与数据参考，未复制其代码（`wrnm0321/flower-hybrid-calculator` 无许可证，`architect9331/MaaPetit` 为 AGPL，均未引用代码）。

## 更新数据

数据与逻辑是分开的，改文案 / 加配方不需要碰算法：

```
data/flowers.js     花种与花色（[code, 短标签, 全名, 品质, 主色, 副色?, 别名?]）
data/recipes.js     配方（{s, a, b, out, status, note?}，status: verified | alt | candidate）
data/mechanics.js   上限、退化、规则文案、来源链接、数据版本
js/planner.js       纯函数：模型、代数、培育树、规划、今日上限、搜索（不依赖 DOM）
js/layout.js        纯函数：花圃校验（八格相邻配对、空位、热力、问题清单）
js/app.js           界面、状态、事件（无框架）
```

修改数据后跑一遍测试：

```bash
bun test
```

测试会检查数据规模、花色 id 唯一性、配方引用合法、品质推导、全部已证实杂交色从零可达、几个典型培育方案、库存优先规划、上限计算、别名搜索，以及花圃校验的配对 / 空位 / 串色 / 待验证开关等行为。

## 目录结构

```
index.html      页面骨架（五个视图 + 脚本顺序）
styles.css      全部样式
data/           数据层（全局变量 XBGD_SPECIES / XBGD_RECIPES / XBGD_MECHANICS）
js/             逻辑与界面
tests/          bun test 单元测试
docs/           README 用的界面截图
```

## 贡献

- 发现配方写错、漏了花色、别名不全，或者游戏更新了机制：欢迎提 Issue / PR，最好附上来源截图或链接。
- 标注「待验证」的配方请先自己实机确认后再改成 `verified`，并写明来源。
- 改动数据请同步更新 `data/mechanics.js` 里的 `dataVersion` 与 `updated`，并保证 `bun test` 通过。

## 许可

- **代码**（`js/`、`tests/`、`index.html`、`styles.css`）：MIT，见 [LICENSE](LICENSE)。
- **数据与文案**（`data/`、README 及页面说明文字）：CC BY-NC-SA 4.0，见 [LICENSE-DATA.md](LICENSE-DATA.md)。转载或二次整理请署名「星布谷地 · 花圃」并保持相同方式共享，不得用于商业用途。

## 隐私

不加载第三方脚本、统计或字体；不发送网络请求。游戏窗口 / 内存 / 账号一概不接触，也不提供任何自动化功能。
