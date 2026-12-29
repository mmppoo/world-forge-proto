/**
 * 《这仙我修定了》造世界 · 16-bit 国风像素美术引擎（public/js/pixelArt.js）
 *
 * 与本体 `pixelScene.js` & `relicArt-worlds.js` 100% 同源：
 * - 零外部图片，纯代码锐利像素 SVG + Canvas 2D Bayer 2×2 抖动点绘
 * - 26 枚 16×16 锐利像素 SVG 图标（shape-rendering="crispEdges"）
 * - 16-bit 像素修士小人头像生成器（正道/魔道/老祖/劫主/游侠差异化道冠与袍色）
 * - 四大 16-bit 实时像素画布：
 *   1. 界海·古界镜（创世页单主镜+双虚镜 / 星图页三镜并立可点击）
 *   2. 六域山河像素地形图（造物主上帝视角 / 降临者迷雾视角）
 *   3. 异界实景横幅（当前域风景 + 持剑/打坐分神小人 + 暗律天象）
 *   4. 16-bit 像素斗法舞台（左右持剑交锋 + 剑光/碧盾/紫霄天雷/毒雾特效）
 */

const pxSvg = (body, cls = 'px-icon') =>
  `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;

export const PIXEL_ICONS = Object.freeze({
  // 洞府/闭关：碧玉葫芦
  cave: pxSvg(
    '<rect x="6" y="1" width="4" height="1" fill="#e6b95c"/>' +
    '<rect x="7" y="2" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="5" y="4" width="6" height="3" fill="#58b98a"/>' +
    '<rect x="6" y="4" width="2" height="2" fill="#9ef0c8"/>' +
    '<rect x="6" y="7" width="4" height="1" fill="#e6b95c"/>' +
    '<rect x="4" y="8" width="8" height="5" fill="#58b98a"/>' +
    '<rect x="5" y="9" width="2" height="3" fill="#9ef0c8"/>' +
    '<rect x="9" y="10" width="2" height="2" fill="#2e7556"/>' +
    '<rect x="5" y="13" width="6" height="2" fill="#3a8a67"/>' +
    '<rect x="12" y="2" width="1" height="2" fill="#fff0b8"/>'
  ),

  // 演世/六域：罗盘金环 + 朱砂指针
  region: pxSvg(
    '<rect x="5" y="1" width="6" height="1" fill="#e6b95c"/>' +
    '<rect x="3" y="2" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="11" y="2" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="2" y="3" width="1" height="2" fill="#e6b95c"/>' +
    '<rect x="13" y="3" width="1" height="2" fill="#e6b95c"/>' +
    '<rect x="1" y="5" width="1" height="6" fill="#e6b95c"/>' +
    '<rect x="14" y="5" width="1" height="6" fill="#e6b95c"/>' +
    '<rect x="2" y="11" width="1" height="2" fill="#e6b95c"/>' +
    '<rect x="13" y="11" width="1" height="2" fill="#e6b95c"/>' +
    '<rect x="3" y="13" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="11" y="13" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="5" y="14" width="6" height="1" fill="#e6b95c"/>' +
    '<rect x="7" y="3" width="2" height="4" fill="#d44d38"/>' +
    '<rect x="6" y="7" width="4" height="2" fill="#fff0b8"/>' +
    '<rect x="7" y="9" width="2" height="4" fill="#58b98a"/>' +
    '<rect x="3" y="7" width="3" height="2" fill="#a88743"/>' +
    '<rect x="10" y="7" width="3" height="2" fill="#a88743"/>'
  ),

  // 宗门：朱檐重楼飞檐
  sect: pxSvg(
    '<rect x="7" y="1" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="3" width="8" height="2" fill="#d44d38"/>' +
    '<rect x="2" y="4" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="12" y="4" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="5" y="5" width="6" height="2" fill="#323d52"/>' +
    '<rect x="2" y="7" width="12" height="2" fill="#d44d38"/>' +
    '<rect x="1" y="7" width="1" height="1" fill="#e6b95c"/>' +
    '<rect x="14" y="7" width="1" height="1" fill="#e6b95c"/>' +
    '<rect x="4" y="9" width="2" height="5" fill="#e6b95c"/>' +
    '<rect x="10" y="9" width="2" height="5" fill="#e6b95c"/>' +
    '<rect x="6" y="10" width="4" height="4" fill="#fff0b8"/>' +
    '<rect x="2" y="14" width="12" height="1" fill="#a88743"/>'
  ),

  // 黑市：朱砂商行灯笼
  market: pxSvg(
    '<rect x="7" y="1" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="5" y="3" width="6" height="1" fill="#e6b95c"/>' +
    '<rect x="4" y="4" width="8" height="7" fill="#d44d38"/>' +
    '<rect x="3" y="5" width="1" height="5" fill="#b83826"/>' +
    '<rect x="12" y="5" width="1" height="5" fill="#b83826"/>' +
    '<rect x="6" y="5" width="4" height="5" fill="#f7c868"/>' +
    '<rect x="7" y="6" width="2" height="3" fill="#fff4cc"/>' +
    '<rect x="5" y="11" width="6" height="1" fill="#e6b95c"/>' +
    '<rect x="7" y="12" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="6" y="14" width="1" height="1" fill="#e6b95c"/>' +
    '<rect x="9" y="14" width="1" height="1" fill="#e6b95c"/>'
  ),

  // 历练/行动：金色星芒
  action: pxSvg(
    '<rect x="7" y="1" width="2" height="3" fill="#e6b95c"/>' +
    '<rect x="7" y="12" width="2" height="3" fill="#e6b95c"/>' +
    '<rect x="1" y="7" width="3" height="2" fill="#e6b95c"/>' +
    '<rect x="12" y="7" width="3" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="4" width="8" height="8" fill="#d44d38"/>' +
    '<rect x="5" y="5" width="6" height="6" fill="#e6b95c"/>' +
    '<rect x="7" y="5" width="2" height="6" fill="#fff4cc"/>' +
    '<rect x="5" y="7" width="6" height="2" fill="#fff4cc"/>' +
    '<rect x="3" y="3" width="1" height="1" fill="#fff0b8"/>' +
    '<rect x="12" y="3" width="1" height="1" fill="#fff0b8"/>' +
    '<rect x="3" y="12" width="1" height="1" fill="#fff0b8"/>' +
    '<rect x="12" y="12" width="1" height="1" fill="#fff0b8"/>'
  ),

  // 入侵/争锋/出剑：寒光长剑
  sword: pxSvg(
    '<rect x="12" y="1" width="3" height="2" fill="#ffffff"/>' +
    '<rect x="11" y="2" width="3" height="2" fill="#dce8f5"/>' +
    '<rect x="9" y="4" width="3" height="2" fill="#dce8f5"/>' +
    '<rect x="7" y="6" width="3" height="2" fill="#b4cce3"/>' +
    '<rect x="5" y="8" width="3" height="2" fill="#b4cce3"/>' +
    '<rect x="3" y="8" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="6" y="11" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="10" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="2" y="12" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="1" y="13" width="2" height="2" fill="#e6b95c"/>'
  ),

  // 活人/道躯：青袍道髻修士
  char: pxSvg(
    '<rect x="7" y="1" width="2" height="2" fill="#1d1c24"/>' +
    '<rect x="5" y="2" width="6" height="1" fill="#e6b95c"/>' +
    '<rect x="5" y="3" width="6" height="2" fill="#1d1c24"/>' +
    '<rect x="5" y="5" width="6" height="4" fill="#edd1b4"/>' +
    '<rect x="6" y="6" width="1" height="1" fill="#182030"/>' +
    '<rect x="9" y="6" width="1" height="1" fill="#182030"/>' +
    '<rect x="3" y="9" width="10" height="6" fill="#2c4e59"/>' +
    '<rect x="7" y="9" width="2" height="6" fill="#e6b95c"/>' +
    '<rect x="4" y="12" width="8" height="1" fill="#58b98a"/>'
  ),

  // 编年：朱笔竹简
  log: pxSvg(
    '<rect x="2" y="3" width="3" height="10" fill="#c49b56"/>' +
    '<rect x="6" y="3" width="3" height="10" fill="#e6b95c"/>' +
    '<rect x="10" y="3" width="3" height="10" fill="#c49b56"/>' +
    '<rect x="2" y="5" width="11" height="1" fill="#d44d38"/>' +
    '<rect x="2" y="10" width="11" height="1" fill="#d44d38"/>' +
    '<rect x="7" y="6" width="1" height="3" fill="#182030"/>' +
    '<rect x="3" y="7" width="1" height="2" fill="#182030"/>'
  ),

  // 法术/打断：道门符印
  spell: pxSvg(
    '<rect x="4" y="1" width="8" height="14" fill="#e6b95c"/>' +
    '<rect x="5" y="2" width="6" height="12" fill="#f7e2a8"/>' +
    '<rect x="6" y="3" width="4" height="1" fill="#d44d38"/>' +
    '<rect x="7" y="4" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="6" y="6" width="4" height="1" fill="#d44d38"/>' +
    '<rect x="7" y="7" width="2" height="3" fill="#d44d38"/>' +
    '<rect x="6" y="10" width="4" height="1" fill="#d44d38"/>' +
    '<rect x="7" y="11" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="2" y="4" width="1" height="2" fill="#58b98a"/>' +
    '<rect x="13" y="9" width="1" height="2" fill="#58b98a"/>'
  ),

  // 破盾/神通：交叉金碧剑光
  art: pxSvg(
    '<rect x="2" y="2" width="3" height="2" fill="#fff4cc"/>' +
    '<rect x="4" y="4" width="3" height="2" fill="#e6b95c"/>' +
    '<rect x="6" y="6" width="4" height="4" fill="#ffffff"/>' +
    '<rect x="9" y="10" width="3" height="2" fill="#e6b95c"/>' +
    '<rect x="11" y="12" width="3" height="2" fill="#d44d38"/>' +
    '<rect x="11" y="2" width="3" height="2" fill="#9ef0c8"/>' +
    '<rect x="9" y="4" width="3" height="2" fill="#58b98a"/>' +
    '<rect x="4" y="10" width="3" height="2" fill="#58b98a"/>' +
    '<rect x="2" y="12" width="3" height="2" fill="#58b98a"/>'
  ),

  // 防守/硬挡：碧金玄盾
  guard: pxSvg(
    '<rect x="3" y="2" width="10" height="2" fill="#e6b95c"/>' +
    '<rect x="2" y="3" width="12" height="5" fill="#58b98a"/>' +
    '<rect x="3" y="8" width="10" height="3" fill="#3a8a67"/>' +
    '<rect x="5" y="11" width="6" height="2" fill="#3a8a67"/>' +
    '<rect x="7" y="13" width="2" height="2" fill="#e6b95c"/>' +
    '<rect x="6" y="5" width="4" height="4" fill="#e6b95c"/>' +
    '<rect x="7" y="6" width="2" height="2" fill="#fff4cc"/>'
  ),

  // 丹药：金光灵丹
  pill: pxSvg(
    '<rect x="6" y="3" width="4" height="1" fill="#e6b95c"/>' +
    '<rect x="4" y="4" width="8" height="2" fill="#58b98a"/>' +
    '<rect x="3" y="6" width="10" height="4" fill="#58b98a"/>' +
    '<rect x="4" y="10" width="8" height="2" fill="#3a8a67"/>' +
    '<rect x="6" y="12" width="4" height="1" fill="#2e7556"/>' +
    '<rect x="5" y="5" width="3" height="2" fill="#b8ffe0"/>' +
    '<rect x="5" y="7" width="1" height="1" fill="#ffffff"/>' +
    '<rect x="2" y="2" width="2" height="1" fill="#e6b95c"/>' +
    '<rect x="13" y="3" width="1" height="2" fill="#fff0b8"/>'
  ),

  // 闪避/迁徙：风行青云
  flee: pxSvg(
    '<rect x="3" y="3" width="8" height="2" fill="#58b98a"/>' +
    '<rect x="10" y="2" width="3" height="2" fill="#9ef0c8"/>' +
    '<rect x="1" y="7" width="12" height="2" fill="#e6b95c"/>' +
    '<rect x="12" y="6" width="3" height="2" fill="#fff4cc"/>' +
    '<rect x="4" y="11" width="7" height="2" fill="#58b98a"/>' +
    '<rect x="10" y="12" width="3" height="2" fill="#9ef0c8"/>'
  ),

  // 家底/离界：束口乾坤囊
  bag: pxSvg(
    '<rect x="5" y="2" width="6" height="2" fill="#a88743"/>' +
    '<rect x="6" y="4" width="4" height="1" fill="#d44d38"/>' +
    '<rect x="4" y="5" width="8" height="2" fill="#c49b56"/>' +
    '<rect x="3" y="7" width="10" height="5" fill="#c49b56"/>' +
    '<rect x="4" y="12" width="8" height="2" fill="#8f6b32"/>' +
    '<rect x="6" y="8" width="4" height="2" fill="#58b98a"/>' +
    '<rect x="10" y="4" width="2" height="2" fill="#e6b95c"/>'
  ),

  // 图鉴：星象典册
  codex: pxSvg(
    '<rect x="1" y="3" width="6" height="10" fill="#e6b95c"/>' +
    '<rect x="9" y="3" width="6" height="10" fill="#e6b95c"/>' +
    '<rect x="7" y="4" width="2" height="9" fill="#a88743"/>' +
    '<rect x="2" y="4" width="5" height="8" fill="#182438"/>' +
    '<rect x="9" y="4" width="5" height="8" fill="#182438"/>' +
    '<rect x="4" y="6" width="1" height="3" fill="#fff0b8"/>' +
    '<rect x="3" y="7" width="3" height="1" fill="#fff0b8"/>' +
    '<rect x="10" y="6" width="3" height="1" fill="#58b98a"/>' +
    '<rect x="10" y="8" width="3" height="1" fill="#58b98a"/>' +
    '<rect x="10" y="10" width="2" height="1" fill="#d44d38"/>'
  ),

  // 骨骰：随机赐名
  dice: pxSvg(
    '<rect x="3" y="1" width="10" height="1" fill="#18120c"/>' +
    '<rect x="2" y="2" width="1" height="1" fill="#18120c"/>' +
    '<rect x="13" y="2" width="1" height="1" fill="#18120c"/>' +
    '<rect x="1" y="3" width="1" height="10" fill="#18120c"/>' +
    '<rect x="14" y="3" width="1" height="10" fill="#18120c"/>' +
    '<rect x="2" y="13" width="1" height="1" fill="#18120c"/>' +
    '<rect x="13" y="13" width="1" height="1" fill="#18120c"/>' +
    '<rect x="3" y="14" width="10" height="1" fill="#18120c"/>' +
    '<rect x="3" y="2" width="10" height="12" fill="#f5ead2"/>' +
    '<rect x="2" y="3" width="12" height="10" fill="#f5ead2"/>' +
    '<rect x="4" y="4" width="2" height="2" fill="#262c3a"/>' +
    '<rect x="10" y="4" width="2" height="2" fill="#262c3a"/>' +
    '<rect x="7" y="7" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="4" y="10" width="2" height="2" fill="#262c3a"/>' +
    '<rect x="10" y="10" width="2" height="2" fill="#262c3a"/>'
  ),

  // 雷劫/降劫：紫霄雷电
  thunder: pxSvg(
    '<rect x="8" y="1" width="4" height="2" fill="#fff4cc"/>' +
    '<rect x="6" y="3" width="4" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="5" width="7" height="2" fill="#c792ff"/>' +
    '<rect x="7" y="7" width="5" height="2" fill="#ffffff"/>' +
    '<rect x="6" y="9" width="4" height="2" fill="#c792ff"/>' +
    '<rect x="5" y="11" width="3" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="13" width="2" height="2" fill="#fff4cc"/>'
  ),

  // 灵脉/灵潮：晶簇
  vein: pxSvg(
    '<rect x="7" y="2" width="2" height="10" fill="#58b98a"/>' +
    '<rect x="6" y="4" width="4" height="8" fill="#58b98a"/>' +
    '<rect x="7" y="3" width="1" height="6" fill="#b8ffe0"/>' +
    '<rect x="3" y="6" width="2" height="6" fill="#6cb4db"/>' +
    '<rect x="11" y="7" width="2" height="5" fill="#6cb4db"/>' +
    '<rect x="2" y="12" width="12" height="2" fill="#e6b95c"/>' +
    '<rect x="4" y="11" width="8" height="1" fill="#fff0b8"/>'
  ),

  // 玉冠/老祖点化
  promote: pxSvg(
    '<rect x="7" y="1" width="2" height="2" fill="#fff4cc"/>' +
    '<rect x="5" y="3" width="6" height="2" fill="#e6b95c"/>' +
    '<rect x="3" y="5" width="10" height="2" fill="#e6b95c"/>' +
    '<rect x="6" y="7" width="4" height="5" fill="#e6b95c"/>' +
    '<rect x="7" y="5" width="2" height="6" fill="#fff4cc"/>' +
    '<rect x="4" y="12" width="8" height="2" fill="#d44d38"/>' +
    '<rect x="2" y="14" width="12" height="1" fill="#e6b95c"/>'
  ),

  // 宝匣/催熟池
  treasury: pxSvg(
    '<rect x="2" y="4" width="12" height="3" fill="#a86832"/>' +
    '<rect x="3" y="3" width="10" height="1" fill="#e6b95c"/>' +
    '<rect x="2" y="7" width="12" height="1" fill="#e6b95c"/>' +
    '<rect x="2" y="8" width="12" height="5" fill="#734522"/>' +
    '<rect x="2" y="13" width="12" height="1" fill="#e6b95c"/>' +
    '<rect x="6" y="6" width="4" height="4" fill="#e6b95c"/>' +
    '<rect x="7" y="7" width="2" height="2" fill="#58b98a"/>'
  ),

  // 卷轴/风闻
  fate: pxSvg(
    '<rect x="2" y="2" width="12" height="2" fill="#e6b95c"/>' +
    '<rect x="3" y="4" width="10" height="8" fill="#efe6cf"/>' +
    '<rect x="5" y="5" width="6" height="1" fill="#3d495c"/>' +
    '<rect x="5" y="7" width="4" height="1" fill="#3d495c"/>' +
    '<rect x="5" y="9" width="5" height="1" fill="#3d495c"/>' +
    '<rect x="10" y="8" width="2" height="2" fill="#d44d38"/>' +
    '<rect x="2" y="12" width="12" height="2" fill="#e6b95c"/>'
  ),

  // 秘籍/功法
  book: pxSvg(
    '<rect x="3" y="2" width="10" height="12" fill="#294866"/>' +
    '<rect x="3" y="2" width="2" height="12" fill="#e6b95c"/>' +
    '<rect x="5" y="2" width="8" height="1" fill="#6cb4db"/>' +
    '<rect x="7" y="4" width="4" height="5" fill="#efe6cf"/>' +
    '<rect x="8" y="5" width="2" height="3" fill="#d44d38"/>'
  ),
});

export function iconHtml(name, cls = '') {
  const raw = PIXEL_ICONS[name] || PIXEL_ICONS.action;
  if (!cls) return raw;
  return raw.replace('class="px-icon"', `class="px-icon ${cls}"`);
}

// =========================================================================
// 确定性哈希与 Bayer 2×2 抖动工具（直接复刻本体 relicArt-px.js）
// =========================================================================

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const BAYER2 = [0.125, 0.625, 0.875, 0.375];

function ditherQ(val, x, y, levels) {
  const s = val * levels;
  const f = Math.floor(s);
  const b = BAYER2[((y & 1) << 1) | (x & 1)];
  return Math.min(levels, f + (s - f > b ? 1 : 0)) / levels;
}

function hash2(ix, iy) {
  const x = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hashStr(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

function fbm(x, y, oct = 3) {
  let v = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    v += vnoise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return v / norm;
}

function makeBuf(W, H) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < d.length; i += 4) d[i] = 255;

  const px = (x, y, r, g, b) => {
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const o = (iy * W + ix) << 2;
    d[o] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
    d[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
    d[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    d[o + 3] = 255;
  };

  const add = (x, y, r, g, b, a) => {
    if (a <= 0.006) return;
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const o = (iy * W + ix) << 2;
    d[o] = Math.min(255, (d[o] + r * a) | 0);
    d[o + 1] = Math.min(255, (d[o + 1] + g * a) | 0);
    d[o + 2] = Math.min(255, (d[o + 2] + b * a) | 0);
  };

  const rect = (x, y, w, h, r, g, b, a = 1) => {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    if (x0 >= x1 || y0 >= y1) return;
    if (a >= 0.994) {
      const cr = clamp(r | 0, 0, 255), cg = clamp(g | 0, 0, 255), cb = clamp(b | 0, 0, 255);
      for (let yy = y0; yy < y1; yy++) {
        let o = (yy * W + x0) << 2;
        for (let xx = x0; xx < x1; xx++, o += 4) {
          d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255;
        }
      }
    } else {
      const ia = 1 - a;
      for (let yy = y0; yy < y1; yy++) {
        let o = (yy * W + x0) << 2;
        for (let xx = x0; xx < x1; xx++, o += 4) {
          d[o] = (d[o] * ia + r * a) | 0;
          d[o + 1] = (d[o + 1] * ia + g * a) | 0;
          d[o + 2] = (d[o + 2] * ia + b * a) | 0;
        }
      }
    }
  };

  const addGlow = (cx, cy, rx, ry, r, g, b, a, levels = 6) => {
    if (a <= 0.006 || rx <= 0 || ry <= 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(H - 1, Math.ceil(cy + ry));
    for (let yy = y0; yy <= y1; yy++) {
      const ny = (yy - cy) / ry;
      for (let xx = x0; xx <= x1; xx++) {
        const nx = (xx - cx) / rx;
        const d2 = nx * nx + ny * ny;
        if (d2 >= 1) continue;
        const att = 1 - Math.sqrt(d2);
        const f = levels > 0 ? ditherQ(att * att, xx, yy, levels) : att * att;
        add(xx, yy, r, g, b, a * f);
      }
    }
  };

  const brackets = (l, t, rEdge, bot, arm = 5, br = 1) => {
    const gr = (255 * br) | 0, gg = (218 * br) | 0, gb = (118 * br) | 0;
    const corners = [[l, t, 1, 1], [rEdge, t, -1, 1], [l, bot, 1, -1], [rEdge, bot, -1, -1]];
    for (const [cx0, cy0, sx, sy] of corners) {
      for (let k = 0; k < arm; k++) {
        px(cx0 + sx * k, cy0 - sy, 8, 10, 18);
        px(cx0 - sx, cy0 + sy * k, 8, 10, 18);
      }
      for (let k = 0; k < arm; k++) {
        px(cx0 + sx * k, cy0, gr, gg, gb);
        px(cx0, cy0 + sy * k, gr, gg, gb);
      }
      px(cx0, cy0, 255, 248, 212);
    }
  };

  return { W, H, d, px, add, rect, addGlow, brackets };
}

// =========================================================================
// 一、16-bit 像素小人头像生成器（对标本体 03-实机-同道阵势与名录）
// =========================================================================

const AVATAR_ROBES = [
  { main: '#2c5464', trim: '#e6b95c', bg: '#131d2c' }, // 玄青正道
  { main: '#3c527a', trim: '#dce8f5', bg: '#141a2e' }, // 剑修月蓝
  { main: '#2e6b54', trim: '#9ef0c8', bg: '#10211c' }, // 药修碧绿
  { main: '#5a3e78', trim: '#e2b8ff', bg: '#1b1429' }, // 紫霄道袍
  { main: '#6b4a2b', trim: '#f2c76a', bg: '#1f1812' }, // 古宗褐金
];
const AVATAR_HAIRS = ['#1a1a24', '#26212e', '#382a24', '#d8dce8', '#1f2836'];

/**
 * 生成本体同款 16×16 锐利像素修士小人头像 SVG
 * @param {string} seed 名称或 ID
 * @param {object} opts { isPeakElder, isDemon, isInvader, isRanger, isPlayer }
 */
export function renderPixelAvatar(seed, opts = {}) {
  const h = hashStr(seed || 'cultivator');
  const isPeak = Boolean(opts.isPeakElder);
  const isDemon = Boolean(opts.isDemon);
  const isInvader = Boolean(opts.isInvader);
  const isRanger = Boolean(opts.isRanger);
  const isPlayer = Boolean(opts.isPlayer);

  let pal = AVATAR_ROBES[h % AVATAR_ROBES.length];
  if (isDemon) pal = { main: '#6b1d28', trim: '#f06a5a', bg: '#241016' };
  else if (isInvader && !isRanger) pal = { main: '#4e276e', trim: '#f2c76a', bg: '#1d122b' };
  else if (isRanger) pal = { main: '#22595e', trim: '#7de8d4', bg: '#0f2024' };
  else if (isPeak) pal = { main: '#3d2f1a', trim: '#ffd875', bg: '#21190e' };
  else if (isPlayer) pal = { main: '#2a4d66', trim: '#ffd875', bg: '#111b2e' };

  const hair = isPeak ? '#e6e8f0' : AVATAR_HAIRS[(h >> 3) % AVATAR_HAIRS.length];
  const skin = (h & 4) ? '#f0d5b8' : '#e5c4a2';
  const eye = isDemon ? '#ff5c4d' : isInvader ? '#e0aaff' : '#181a24';
  const blush = (h & 8) && !isDemon && !isPeak ? '<rect x="5" y="8" width="1" height="1" fill="#e69e9e"/><rect x="10" y="8" width="1" height="1" fill="#e69e9e"/>' : '';

  // 头饰：老祖金冠 / 魔修赤角 / 劫主紫金冠 / 普通道髻
  let crown =
    `<rect x="6" y="1" width="4" height="2" fill="${hair}"/>` +
    `<rect x="5" y="2" width="6" height="1" fill="${pal.trim}"/>`;
  if (isPeak) {
    crown =
      '<rect x="5" y="1" width="6" height="1" fill="#ffe999"/>' +
      '<rect x="4" y="2" width="8" height="2" fill="#e6b95c"/>' +
      '<rect x="7" y="1" width="2" height="2" fill="#d44d38"/>';
  } else if (isDemon) {
    crown =
      '<rect x="4" y="1" width="2" height="2" fill="#d44d38"/>' +
      '<rect x="10" y="1" width="2" height="2" fill="#d44d38"/>' +
      `<rect x="5" y="2" width="6" height="2" fill="${hair}"/>`;
  } else if (isInvader && !isRanger) {
    crown =
      '<rect x="6" y="1" width="4" height="1" fill="#d69eff"/>' +
      '<rect x="5" y="2" width="6" height="2" fill="#e6b95c"/>';
  }

  const border = isPeak ? '#e6b95c' : isDemon ? '#b8402e' : isInvader ? '#9e72d4' : '#586884';
  const glowCorner = isPeak
    ? '<rect x="1" y="1" width="1" height="1" fill="#ffe999"/><rect x="14" y="1" width="1" height="1" fill="#ffe999"/>'
    : '';

  return pxSvg(
    `<rect x="0" y="0" width="16" height="16" fill="${border}"/>` +
    `<rect x="1" y="1" width="14" height="14" fill="${pal.bg}"/>` +
    glowCorner +
    crown +
    `<rect x="4" y="3" width="8" height="2" fill="${hair}"/>` +
    `<rect x="4" y="5" width="1" height="3" fill="${hair}"/>` +
    `<rect x="11" y="5" width="1" height="3" fill="${hair}"/>` +
    `<rect x="5" y="5" width="6" height="5" fill="${skin}"/>` +
    `<rect x="6" y="7" width="1" height="1" fill="${eye}"/>` +
    `<rect x="9" y="7" width="1" height="1" fill="${eye}"/>` +
    blush +
    (isPeak ? '<rect x="6" y="9" width="4" height="2" fill="#dce2ec"/>' : '') +
    `<rect x="3" y="10" width="10" height="5" fill="${pal.main}"/>` +
    `<rect x="7" y="10" width="2" height="5" fill="${pal.trim}"/>` +
    `<rect x="4" y="13" width="8" height="1" fill="${pal.trim}"/>`,
    'px-avatar'
  );
}

// =========================================================================
// 二、画布 1：界海 · 古界镜（创世页 & 星图页，直接致敬本体 relicArt-worlds.js）
// =========================================================================

const ECO_STAGE_MAP = {
  lingqi_abundant: 1, // 苍翠仙峰金云海
  ancient_ruins: 2,   // 紫电残碑劫云
  demonic_rise: 3,    // 血月魔峰赤霞
  sword_flourish: 4,  // 寒峰飞剑仙青
};

const ECO_GLOW = {
  1: [110, 218, 178],
  2: [188, 132, 248],
  3: [236, 98, 76],
  4: [122, 206, 246],
  0: [120, 150, 210],
};

function inMirrorGlass(dx, dy, hw = 18, topH = 44) {
  if (dy > -2 || dy < -topH) return false;
  const archBase = -topH + 13;
  if (dy >= archBase) return Math.abs(dx) <= hw;
  const ny = (dy - archBase) / 13;
  const nx = dx / hw;
  return nx * nx + ny * ny <= 1;
}

function inMirrorFrame(dx, dy, hw = 22, topH = 48) {
  if (dy > 1 || dy < -topH) return false;
  const archBase = -topH + 17;
  if (dy >= archBase) return Math.abs(dx) <= hw;
  const ny = (dy - archBase) / 17;
  const nx = dx / hw;
  return nx * nx + ny * ny <= 1;
}

function mirrorWorldPixel(stage, lx, ly, hw, topH, seed) {
  const u = (lx + hw) / (hw * 2);
  const v = (ly + topH) / (topH - 2);

  if (stage === 0) {
    const sw = fbm(u * 3.4 + seed, v * 3.6 + seed * 0.6, 3);
    const d = Math.hypot(u - 0.5, v - 0.5);
    const c = clamp01(1 - d * 2) * sw;
    return [14 + sw * 16 + c * 24, 18 + sw * 22 + c * 32, 34 + sw * 38 + c * 52];
  }
  if (stage === 1) {
    // 灵气丰沛：青峰金云飞檐殿
    let r = lerp(24, 72, v), g = lerp(34, 88, v), b = lerp(62, 86, v);
    const p2 = -18 + Math.abs(lx + 7) * 1.1 - Math.sin(u * 8) * 1.5;
    if (ly > p2) { r = 34; g = 58; b = 66; }
    const p1 = -28 + Math.abs(lx - 2) * 1.35 - vnoise(u * 6 + seed, v * 6) * 2.5;
    if (ly > p1) {
      const lit = lx < 2;
      r = lit ? 54 : 26; g = lit ? 104 : 52; b = lit ? 92 : 58;
    }
    if (ly >= -31 && ly <= -29 && Math.abs(lx - 2) <= 3) return [228, 92, 56];
    if (ly >= -28 && ly <= -26 && Math.abs(lx - 2) <= 2) return lx === 2 ? [255, 236, 150] : [200, 176, 130];
    const cl = fbm(u * 4.5 + seed, v * 5.2, 3);
    if (v > 0.60 && cl > 0.40) {
      const w = clamp01((v - 0.60) / 0.35) * clamp01((cl - 0.40) * 2.2);
      r = lerp(r, 240, w * 0.68); g = lerp(g, 206, w * 0.68); b = lerp(b, 142, w * 0.68);
    }
    return [r, g, b];
  }
  if (stage === 2) {
    // 荒古残破：紫电劫云 + 金光断碑
    let r = lerp(22, 48, v), g = lerp(16, 28, v), b = lerp(52, 86, v);
    const st = fbm(u * 4.2 + seed, v * 4.2, 3);
    if (v < 0.5 && st > 0.44) { r += 34; g += 20; b += 60; }
    const beam = Math.abs(lx) / (2.8 + (1 - v) * 2.6);
    if (beam < 1.2) {
      const bw = clamp01(1 - beam / 1.2);
      r += 190 * bw; g += 150 * bw; b += 110 * bw;
    }
    if (ly > -14 + Math.abs(lx) * 0.65) { r = 26; g = 22; b = 42; }
    if (Math.abs(lx - 4) <= 2 && ly > -22 && ly < -6) return [116, 108, 134];
    return [r, g, b];
  }
  if (stage === 3) {
    // 魔道兴盛：血月 + 暗红峰峦 + 剑影
    let r = lerp(42, 92, v), g = lerp(12, 24, v), b = lerp(24, 34, v);
    if (Math.hypot(lx - 5, ly + 33) < 4.0) return [246, 108, 86];
    const pk = -17 + Math.abs(lx + 4) * 1.15 - Math.sin(u * 7 + seed) * 2;
    if (ly > pk) { r = 34; g = 14; b = 22; if (ly - pk < 1.4) { r += 62; g += 22; b += 18; } }
    if (Math.abs(lx - 3) <= 1 && ly > -24 && ly < -7) return [236, 186, 110];
    return [r, g, b];
  }
  // stage === 4 剑道昌隆：星蓝寒峰 + 浮空仙剑光
  let r = lerp(14, 36, v), g = lerp(28, 68, v), b = lerp(56, 98, v);
  const pk = -20 + Math.abs(lx) * 1.2 - vnoise(u * 6 + seed, v * 5) * 2;
  if (ly > pk) {
    r = lx < 0 ? 48 : 26; g = lx < 0 ? 78 : 48; b = lx < 0 ? 104 : 74;
    if (ly < -13 && Math.abs(lx) < 5) { r = 216; g = 232; b = 248; }
  }
  if (Math.abs((ly + 32) - lx * 0.6) < 0.8 && Math.abs(lx) < 9) return [220, 248, 255];
  return [r, g, b];
}

const MIRROR_CACHE = new Map();

export function drawSeaMirrors(canvas, opts = {}, t = 0) {
  const W = 192, H = 112;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mode = opts.mode || 'genesis'; // 'genesis' | 'starmap'
  const items = opts.items || []; // [{ ecoId, active, ended, darkLawCount }]
  const selIdx = opts.selIdx ?? 0;
  const SEA_Y = 86;

  // 3 面古界镜排布（创世页中镜大、左右虚镜；星图页三镜均分可点击）
  const slots = mode === 'genesis'
    ? [
        { cx: 34, y: 82, hw: 14, topH: 38, stage: 0, active: false, isMain: false },
        { cx: 96, y: 84, hw: 24, topH: 52, stage: ECO_STAGE_MAP[opts.ecoId] || 1, active: true, isMain: true },
        { cx: 158, y: 82, hw: 14, topH: 38, stage: 0, active: false, isMain: false },
      ]
    : [0, 1, 2].map((i) => {
        const it = items[i];
        return {
          cx: 36 + i * 60,
          y: i === 1 ? 82 : 84,
          hw: 18,
          topH: 46,
          stage: it ? (ECO_STAGE_MAP[it.ecoId] || ((i % 4) + 1)) : 0,
          active: Boolean(it && !it.ended),
          isMain: i === selIdx,
        };
      });

  const cacheKey = `${mode}|${slots.map((s) => `${s.stage}${s.active ? 1 : 0}${s.isMain ? 1 : 0}`).join('_')}`;
  let base = MIRROR_CACHE.get(cacheKey);
  if (!base) {
    const S = makeBuf(W, H);
    // 夜空 + 界海星云
    for (let y = 0; y < SEA_Y; y++) {
      const fy = y / SEA_Y;
      for (let x = 0; x < W; x++) {
        let r = lerp(7, 16, fy), g = lerp(10, 22, fy), b = lerp(22, 42, fy);
        const neb = fbm(x * 0.025 + 1.1, y * 0.04 + 0.7, 3);
        if (neb > 0.46) {
          const q = ditherQ((neb - 0.46) / 0.45, x, y, 5);
          r += 16 * q; g += 20 * q; b += 38 * q;
        }
        for (const sl of slots) {
          if (!sl.active && sl.stage === 0) continue;
          const col = ECO_GLOW[sl.stage] || ECO_GLOW[1];
          const dx = (x - sl.cx) / (sl.hw * 2.1);
          const dy = (y - (sl.y - sl.topH * 0.5)) / (sl.topH * 0.9);
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const att = 1 - Math.sqrt(d2);
            const q = ditherQ(att * att, x, y, 6);
            const w = (sl.isMain ? 0.34 : 0.16) * q;
            r += col[0] * w; g += col[1] * w; b += col[2] * w;
          }
        }
        S.px(x, y, r, g, b);
      }
    }
    // 静水倒影底
    for (let y = SEA_Y; y < H; y++) {
      const fy = (y - SEA_Y) / (H - SEA_Y);
      for (let x = 0; x < W; x++) {
        let r = lerp(13, 6, fy), g = lerp(19, 8, fy), b = lerp(36, 15, fy);
        if (y === SEA_Y) { r += 12; g += 16; b += 28; }
        S.px(x, y, r, g, b);
      }
    }
    // 画每一面拱形古界镜
    slots.forEach((sl, idx) => {
      const fhw = sl.hw + 4, ftop = sl.topH + 4;
      S.rect(sl.cx - fhw - 2, sl.y, (fhw + 2) * 2 + 1, 3, sl.isMain ? 84 : 42, sl.isMain ? 70 : 48, sl.isMain ? 56 : 64);
      S.rect(sl.cx - fhw - 2, sl.y, (fhw + 2) * 2 + 1, 1, sl.isMain ? 168 : 88, sl.isMain ? 142 : 96, sl.isMain ? 92 : 114);
      S.rect(sl.cx - fhw + 2, sl.y + 3, (fhw - 2) * 2 + 1, 2, 16, 20, 32);

      for (let dy = -ftop; dy <= 1; dy++) {
        for (let dx = -fhw; dx <= fhw; dx++) {
          if (!inMirrorFrame(dx, dy, fhw, ftop)) continue;
          const gx = sl.cx + dx, gy = sl.y + dy;
          if (inMirrorGlass(dx, dy, sl.hw, sl.topH)) {
            let [r, g, b] = mirrorWorldPixel(sl.stage, dx, dy, sl.hw, sl.topH, idx * 2.1 + 1.3);
            if (!sl.active && sl.stage > 0) { r *= 0.55; g *= 0.55; b *= 0.62; }
            if (!sl.isMain && sl.stage > 0) { r *= 0.84; g *= 0.84; b *= 0.88; }
            if (!inMirrorGlass(dx - 1, dy, sl.hw, sl.topH) || !inMirrorGlass(dx, dy - 1, sl.hw, sl.topH)) {
              r *= 0.6; g *= 0.6; b *= 0.68;
            }
            S.px(gx, gy, r, g, b);
          } else {
            const lit = clamp01(-dx / (fhw + 2) + 0.58);
            const outer = !inMirrorFrame(dx + (dx >= 0 ? 1 : -1), dy, fhw, ftop) || !inMirrorFrame(dx, dy - 1, fhw, ftop);
            let r, g, b;
            if (sl.isMain) {
              r = lerp(128, 250, lit); g = lerp(94, 214, lit); b = lerp(38, 118, lit);
            } else if (sl.stage > 0) {
              r = lerp(70, 154, lit); g = lerp(72, 140, lit); b = lerp(76, 114, lit);
            } else {
              r = lerp(30, 64, lit); g = lerp(36, 74, lit); b = lerp(54, 102, lit);
            }
            if (outer) { r *= 0.54; g *= 0.54; b *= 0.62; }
            S.px(gx, gy, r, g, b);
          }
        }
      }
      if (sl.isMain) {
        S.rect(sl.cx - 2, sl.y - ftop - 2, 5, 2, 252, 224, 134);
        S.px(sl.cx, sl.y - ftop - 3, 255, 248, 214);
      }
    });
    base = new Uint8ClampedArray(S.d);
    if (MIRROR_CACHE.size > 24) MIRROR_CACHE.clear();
    MIRROR_CACHE.set(cacheKey, base);
  }

  const S = makeBuf(W, H);
  S.d.set(base);

  // 动态星辰
  for (let i = 0; i < 42; i++) {
    const sx = Math.floor(hash2(i, 11) * W);
    const sy = Math.floor(hash2(i, 23) * (SEA_Y - 6));
    if (slots.some((sl) => Math.abs(sx - sl.cx) < sl.hw + 5 && sy > sl.y - sl.topH - 5 && sy < sl.y + 4)) continue;
    const tw = 0.4 + 0.6 * Math.sin(t * 2.2 + i * 1.7);
    S.add(sx, sy, 196, 216, 255, tw * 0.85);
  }

  // 镜面水倒影与涟漪
  for (let y = SEA_Y + 1; y < H - 2; y++) {
    const fy = (y - SEA_Y) / (H - SEA_Y);
    const fade = clamp01(1 - fy * 0.85);
    const waveX = Math.sin(t * 2.3 + y * 0.65) * (0.9 + fy * 1.6);
    if (((y + ((t * 2.4) | 0)) & 1) !== 0 && y > SEA_Y + 3) continue;
    for (const sl of slots) {
      if (sl.stage === 0) continue;
      const col = ECO_GLOW[sl.stage] || ECO_GLOW[1];
      const hw = (sl.isMain ? sl.hw * 0.85 : sl.hw * 0.6) * (1 - fy * 0.45);
      const str = sl.isMain ? 0.34 : 0.16;
      for (let dx = -hw; dx <= hw; dx++) {
        const att = clamp01(1 - Math.abs(dx) / (hw + 1));
        S.add(sl.cx + dx + waveX, y, col[0], col[1], col[2], att * fade * str);
      }
    }
  }

  // 创世页暗法则悬浮朱砂/幽紫符印
  const darkCnt = opts.darkLawCount || 0;
  if (mode === 'genesis' && darkCnt > 0) {
    const main = slots[1];
    for (let i = 0; i < darkCnt; i++) {
      const ang = t * 1.1 + (i * Math.PI * 2) / Math.max(1, darkCnt);
      const fx = Math.round(main.cx + Math.cos(ang) * 34);
      const fy = Math.round(main.y - 28 + Math.sin(ang) * 14);
      S.addGlow(fx, fy, 6, 6, 226, 76, 56, 0.42, 4);
      S.rect(fx - 1, fy - 2, 3, 5, 212, 68, 48);
      S.px(fx, fy, 255, 232, 168);
    }
  }

  // 选中鎏金四角框
  const activeSlot = mode === 'genesis' ? slots[1] : slots[clamp(selIdx, 0, 2)];
  if (activeSlot) {
    const br = 0.82 + 0.18 * Math.sin(t * 4.2);
    S.brackets(activeSlot.cx - activeSlot.hw - 6, activeSlot.y - activeSlot.topH - 6, activeSlot.cx + activeSlot.hw + 6, activeSlot.y + 4, 5, br);
  }

  const img = new ImageData(S.d, W, H);
  ctx.putImageData(img, 0, 0);
}

// =========================================================================
// 三、画布 2：六域山河 16-bit 像素地形图（淘汰旧版 Web 方块连线）
// =========================================================================

// 精准 6 域中心百分比（供像素绘制与上层透明交互热区 100% 对齐！）
export const SIX_REGION_POS = Object.freeze({
  jinyuan:   { px: 0.18, py: 0.25 },
  beijing:   { px: 0.50, py: 0.20 },
  donghai:   { px: 0.82, py: 0.44 },
  zhongzhou: { px: 0.50, py: 0.47 },
  ximo:      { px: 0.18, py: 0.69 },
  nanhuang:  { px: 0.53, py: 0.74 },
});

const MAP_EDGES = [
  ['jinyuan', 'beijing'], ['jinyuan', 'zhongzhou'], ['jinyuan', 'ximo'],
  ['beijing', 'zhongzhou'], ['beijing', 'donghai'],
  ['zhongzhou', 'donghai'], ['zhongzhou', 'ximo'], ['zhongzhou', 'nanhuang'],
  ['ximo', 'nanhuang'], ['donghai', 'nanhuang'],
];

function pxFill(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawMiniPagoda(ctx, cx, cy, roofCol, wallCol) {
  pxFill(ctx, cx - 7, cy - 3, 14, 2, roofCol);
  pxFill(ctx, cx - 5, cy - 5, 10, 2, roofCol);
  pxFill(ctx, cx - 1, cy - 7, 2, 2, '#f2c76a');
  pxFill(ctx, cx - 4, cy - 1, 8, 5, wallCol);
  pxFill(ctx, cx - 1, cy + 1, 2, 3, '#fff0b8');
}

export function drawSixRegionsMap(canvas, opts = {}, t = 0) {
  const W = 220, H = 140;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const regions = opts.regions || [];
  const regById = Object.fromEntries(regions.map((r) => [r.id, r]));
  const selectedId = opts.selectedId || 'zhongzhou';
  const mode = opts.mode || 'creator'; // 'creator' | 'explorer'
  const darkLaws = opts.darkLaws || [];
  const hasNiDan = darkLaws.includes('ni_dan');

  // 1. 深邃夜海山河底色 + 阶梯海纹
  pxFill(ctx, 0, 0, W, H, '#0a1220');
  for (let y = 0; y < H; y += 6) {
    pxFill(ctx, 0, y, W, 2, y % 12 === 0 ? '#0d1829' : '#0b1524');
  }
  // 东海侧碧波浪纹
  for (let i = 0; i < 10; i++) {
    const wx = 152 + ((i * 19 + Math.floor(t * 4)) % 62);
    const wy = 18 + i * 11;
    pxFill(ctx, wx, wy, 7, 1, 'rgba(90,192,198,0.28)');
  }

  // 2. 六片像素大陆岛屿地形（各具地貌配色）
  const drawIsland = (cx, cy, rx, ry, baseCol, topCol, rimCol) => {
    for (let dy = -ry; dy <= ry; dy += 2) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      if (span <= 0) continue;
      const jitter = Math.round(Math.sin(dy * 0.7 + cx) * 2);
      pxFill(ctx, cx - span + jitter, cy + dy + 2, span * 2, 3, '#050810');
      pxFill(ctx, cx - span + jitter, cy + dy, span * 2, 2, dy < -ry * 0.25 ? topCol : baseCol);
    }
    pxFill(ctx, cx - rx * 0.6, cy - ry + 2, rx * 1.2, 1, rimCol);
  };

  // 太古禁渊（幽紫裂谷）
  const pJin = { x: W * SIX_REGION_POS.jinyuan.px, y: H * SIX_REGION_POS.jinyuan.py };
  drawIsland(pJin.x, pJin.y, 28, 16, '#231738', '#332252', '#7a58a8');
  pxFill(ctx, pJin.x - 10, pJin.y - 3, 20, 2, '#0b0614');
  pxFill(ctx, pJin.x - 6, pJin.y - 2, 12, 1, '#a970ff');

  // 北境（断剑雪峰）
  const pBei = { x: W * SIX_REGION_POS.beijing.px, y: H * SIX_REGION_POS.beijing.py };
  drawIsland(pBei.x, pBei.y, 32, 15, '#24354a', '#354e6b', '#cfe0f5');
  // 雪峰剪影 + 断剑
  pxFill(ctx, pBei.x - 14, pBei.y - 10, 8, 8, '#4e6c8c');
  pxFill(ctx, pBei.x - 12, pBei.y - 12, 4, 4, '#eef6ff');
  pxFill(ctx, pBei.x + 8, pBei.y - 11, 2, 10, '#dce8f5');
  pxFill(ctx, pBei.x + 6, pBei.y - 4, 6, 1, '#e6b95c');

  // 东海（碧波仙岛）
  const pDong = { x: W * SIX_REGION_POS.donghai.px, y: H * SIX_REGION_POS.donghai.py };
  drawIsland(pDong.x, pDong.y, 27, 16, '#18424d', '#24606b', '#7be3d8');
  drawMiniPagoda(ctx, pDong.x + 6, pDong.y - 5, '#58b98a', '#264452');

  // 中州（玄黄帝峰金顶殿）
  const pZhong = { x: W * SIX_REGION_POS.zhongzhou.px, y: H * SIX_REGION_POS.zhongzhou.py };
  drawIsland(pZhong.x, pZhong.y, 36, 18, '#383024', '#524430', '#e6b95c');
  drawMiniPagoda(ctx, pZhong.x, pZhong.y - 5, '#d44d38', '#423628');

  // 西漠（血墟残碑）
  const pXi = { x: W * SIX_REGION_POS.ximo.px, y: H * SIX_REGION_POS.ximo.py };
  drawIsland(pXi.x, pXi.y, 28, 16, '#4d231e', '#6e3226', '#d97654');
  pxFill(ctx, pXi.x - 10, pXi.y - 9, 4, 8, '#8a5248');
  pxFill(ctx, pXi.x - 9, pXi.y - 7, 2, 4, '#d44d38');

  // 南荒（药谷翠林 / 逆丹黑雾）
  const pNan = { x: W * SIX_REGION_POS.nanhuang.px, y: H * SIX_REGION_POS.nanhuang.py };
  drawIsland(pNan.x, pNan.y, 34, 16, hasNiDan ? '#1c2b26' : '#1b4032', hasNiDan ? '#283d33' : '#295e47', hasNiDan ? '#87cf74' : '#6be09f');
  for (let i = -2; i <= 2; i++) {
    pxFill(ctx, pNan.x + i * 8, pNan.y - 7 - (Math.abs(i) % 2) * 2, 4, 5, hasNiDan ? '#2b5442' : '#3ea372');
  }

  // 3. 灵脉像素阵线（点虚线）
  for (const [aId, bId] of MAP_EDGES) {
    const a = SIX_REGION_POS[aId], b = SIX_REGION_POS[bId];
    const ax = W * a.px, ay = H * a.py, bx = W * b.px, by = H * b.py;
    const isHi = aId === selectedId || bId === selectedId;
    const steps = 14;
    for (let s = 2; s < steps - 1; s++) {
      if (!isHi && s % 2 === 1) continue;
      const frac = s / steps;
      const lx = ax + (bx - ax) * frac;
      const ly = ay + (by - ay) * frac;
      const pulse = isHi && ((s + Math.floor(t * 4)) % 3 === 0);
      pxFill(ctx, lx, ly, pulse ? 2 : 1, pulse ? 2 : 1, pulse ? '#fff0b8' : isHi ? '#e6b95c' : 'rgba(148,168,196,0.45)');
    }
  }

  // 4. 每域状态动态特效（界心金柱、入侵者小红点、玩家青点、选中金框）
  for (const r of regions) {
    const pos = SIX_REGION_POS[r.id];
    if (!pos) continue;
    const cx = Math.round(W * pos.px);
    const cy = Math.round(H * pos.py);
    const isCoreShow = mode === 'creator' ? r.isCoreRegion : r.isConfirmedCore;
    const isSel = mode === 'creator' ? (r.id === selectedId) : r.isCurrent;

    // 冲天界心金柱
    if (isCoreShow) {
      const glow = 0.25 + 0.12 * Math.sin(t * 3.5);
      pxFill(ctx, cx - 3, cy - 28, 6, 26, `rgba(242,199,106,${glow.toFixed(2)})`);
      pxFill(ctx, cx - 1, cy - 30, 2, 28, '#fff2ba');
    }

    // 选中 / 当前所在域的闪烁金角框
    if (isSel) {
      const blink = Math.sin(t * 4.5) > -0.3 ? '#ffe28a' : '#c99336';
      pxFill(ctx, cx - 22, cy - 14, 5, 1, blink);
      pxFill(ctx, cx - 22, cy - 14, 1, 5, blink);
      pxFill(ctx, cx + 18, cy - 14, 5, 1, blink);
      pxFill(ctx, cx + 22, cy - 14, 1, 5, blink);
      pxFill(ctx, cx - 22, cy + 12, 5, 1, blink);
      pxFill(ctx, cx - 22, cy + 8, 1, 5, blink);
      pxFill(ctx, cx + 18, cy + 12, 5, 1, blink);
      pxFill(ctx, cx + 22, cy + 8, 1, 5, blink);
    }

    // 造物主视角：活跃入侵者红/青像素小人点
    if (mode === 'creator' && (r.activeInvaders || []).length > 0) {
      r.activeInvaders.slice(0, 4).forEach((inv, i) => {
        const ix = cx - 10 + i * 7;
        const iy = cy + 4 + Math.round(Math.sin(t * 5 + i) * 1);
        pxFill(ctx, ix - 1, iy - 1, 4, 4, '#080b12');
        pxFill(ctx, ix, iy, 2, 2, inv.isRanger ? '#66e3cf' : '#ff5647');
      });
    }

    // 降临者视角：身在此域闪亮青金小人 + 可迁徙绿脉标
    if (mode === 'explorer') {
      if (r.isCurrent) {
        const bob = Math.round(Math.sin(t * 4) * 1);
        pxFill(ctx, cx - 2, cy - 6 + bob, 4, 4, '#edd1b4');
        pxFill(ctx, cx - 2, cy - 8 + bob, 4, 2, '#1d1c24');
        pxFill(ctx, cx - 3, cy - 2 + bob, 6, 5, '#58b98a');
        pxFill(ctx, cx + 4, cy - 7 + bob, 1, 7, '#ffffff');
      } else if (r.isReachable) {
        const p = Math.sin(t * 3.8) > 0 ? '#7de8b8' : '#3a8a67';
        pxFill(ctx, cx - 2, cy + 5, 4, 2, p);
      }
    }
  }

  // 飘浮像素灵气微尘
  for (let i = 0; i < 10; i++) {
    const mx = ((i * 29 + Math.floor(t * 5)) % W);
    const my = ((i * 17 + Math.floor(Math.sin(t + i) * 4)) % H + H) % H;
    pxFill(ctx, mx, my, 1, 1, i % 2 ? 'rgba(242,199,106,0.55)' : 'rgba(110,232,190,0.45)');
  }
}

// =========================================================================
// 四、画布 3：异界实景 16-bit 横幅画布（降临者历练页上半屏）
// =========================================================================

const REGION_PALETTES = {
  zhongzhou: { sky: ['#0c162b', '#1b3154', '#395575'], mtn: '#1b2c44', gnd: '#181e2c', top: '#8a6d38', accent: '#f2c76a' },
  beijing:   { sky: ['#0d1522', '#1f2d42', '#3d516b'], mtn: '#23344a', gnd: '#1a2330', top: '#9ab6d4', accent: '#dce8f5' },
  donghai:   { sky: ['#061524', '#0d2e47', '#1a506b'], mtn: '#103445', gnd: '#0d2a38', top: '#58b9a8', accent: '#6be8df' },
  nanhuang:  { sky: ['#071414', '#0f2b26', '#1c463c'], mtn: '#133029', gnd: '#0e241e', top: '#4da876', accent: '#62e09b' },
  ximo:      { sky: ['#1c0d16', '#4a1e24', '#8c4434'], mtn: '#36181c', gnd: '#291514', top: '#b85a3a', accent: '#f0945a' },
  jinyuan:   { sky: ['#110a21', '#261442', '#3e2166'], mtn: '#1e1136', gnd: '#150d26', top: '#7e52b8', accent: '#c598f7' },
};

function drawPixelHero(ctx, cx, cy, t, opts = {}) {
  const dir = opts.dir ?? 1;
  const pose = opts.pose || 'stand';
  const robe = opts.robe || '#2c5464';
  const trim = opts.trim || '#e6b95c';
  const sash = opts.sash || '#58b98a';
  const hitFlash = opts.hitFlash || 0;
  const attackAnim = opts.attackAnim || 0;
  const breathe = Math.round(Math.sin(t * 2.6) * 0.6);
  const y = cy + (opts.float ? Math.round(Math.sin(t * 3.1) * 1.5) : 0);
  const c = (col) => (hitFlash > 0 ? '#ffffff' : col);

  // 脚下阴影与灵环
  pxFill(ctx, cx - 7, cy + 1, 14, 2, 'rgba(0,0,0,0.45)');
  pxFill(ctx, cx - 9, cy + 1, 18, 1, 'rgba(230,185,92,0.35)');

  // 飘带
  const wave = Math.round(Math.sin(t * 4.8) * 1.5);
  pxFill(ctx, cx - dir * 5, y - 10, 4, 2, c(sash));
  pxFill(ctx, cx - dir * 8, y - 9 + wave, 4, 2, c(sash));

  if (pose === 'meditate') {
    pxFill(ctx, cx - 7, y - 3, 14, 4, c(robe));
    pxFill(ctx, cx - 5, y - 10, 10, 8, c(robe));
    pxFill(ctx, cx - 1, y - 10, 2, 8, c(trim));
    pxFill(ctx, cx - 5, y - 4, 10, 1, c(sash));
  } else {
    pxFill(ctx, cx - 4, y - 11 + breathe, 8, 8, c(robe));
    pxFill(ctx, cx - 5, y - 3, 10, 4, c(robe));
    pxFill(ctx, cx - 1, y - 11 + breathe, 2, 11, c(trim));
    pxFill(ctx, cx - 4, y - 6 + breathe, 8, 1, c(sash));
    pxFill(ctx, cx - 3, y + 1, 2, 1, '#1a1a22');
    pxFill(ctx, cx + 1, y + 1, 2, 1, '#1a1a22');
  }

  // 头与道髻
  const hy = y + breathe;
  pxFill(ctx, cx - 3, hy - 16, 6, 5, c('#edd1b4'));
  pxFill(ctx, cx - 3, hy - 18, 6, 2, c(opts.hair || '#1d1c24'));
  pxFill(ctx, cx - 1, hy - 20, 3, 2, c(opts.hair || '#1d1c24'));
  pxFill(ctx, cx - 2, hy - 19, 5, 1, c(trim));
  const blink = (t % 4.3) < 0.14;
  if (!blink) pxFill(ctx, cx + (dir > 0 ? 1 : -2), hy - 14, 1, 1, opts.eye || '#181a24');

  // 浮空飞剑
  const swX = cx + (attackAnim > 0 ? dir * Math.round(attackAnim * 24) : dir * 9);
  const swY = y - 13 + Math.round(Math.cos(t * 3.2) * 1.5);
  pxFill(ctx, swX - 1, swY, 2, 10, '#dce8f5');
  pxFill(ctx, swX - 1, swY, 2, 2, '#ffffff');
  pxFill(ctx, swX - 2, swY + 8, 4, 1, '#e6b95c');
  pxFill(ctx, swX - 1, swY + 9, 2, 2, '#8a4b2a');
}

export function drawRegionScene(canvas, opts = {}, t = 0) {
  const W = 220, H = 104;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const regId = opts.regionId || 'zhongzhou';
  const pal = REGION_PALETTES[regId] || REGION_PALETTES.zhongzhou;
  const groundY = 76;

  // 1. 阶梯像素天幕
  const bands = 10;
  for (let i = 0; i < bands; i++) {
    const y0 = Math.floor((i * groundY) / bands);
    const h = Math.ceil(groundY / bands) + 1;
    const col = i < 3 ? pal.sky[0] : i < 7 ? pal.sky[1] : pal.sky[2];
    pxFill(ctx, 0, y0, W, h, col);
  }
  // 星星与明月
  for (let i = 0; i < 20; i++) {
    const sx = Math.floor(hash2(i, 7) * W);
    const sy = Math.floor(hash2(i, 19) * 38);
    if (Math.sin(t * 2.5 + i) > -0.2) pxFill(ctx, sx, sy, 1, 1, 'rgba(240,244,255,0.65)');
  }
  const mx = 172, my = 20;
  pxFill(ctx, mx - 6, my - 6, 12, 12, 'rgba(255,240,200,0.14)');
  pxFill(ctx, mx - 4, my - 4, 8, 8, regId === 'ximo' ? '#e8765c' : '#f2e6c8');
  pxFill(ctx, mx - 3, my - 3, 5, 5, regId === 'ximo' ? '#ffc4a8' : '#fffaf0');

  // 飘动像素云
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 84 + Math.floor(t * (3 + i))) % (W + 40)) - 24;
    const cy = 14 + i * 10;
    pxFill(ctx, cx, cy, 24, 3, 'rgba(230,236,250,0.12)');
    pxFill(ctx, cx + 4, cy - 2, 14, 2, 'rgba(230,236,250,0.16)');
  }

  // 2. 远山像素剪影
  for (let x = 0; x < W; x += 2) {
    const mh = Math.floor(14 + Math.sin(x * 0.045 + 1.2) * 10 + Math.cos(x * 0.09) * 5);
    pxFill(ctx, x, groundY - mh, 2, mh, pal.mtn);
  }

  // 3. 域专属地标建筑
  const lx = 114;
  if (regId === 'zhongzhou') {
    // 宏伟金顶重楼
    pxFill(ctx, lx - 22, groundY - 26, 44, 3, '#c89232');
    pxFill(ctx, lx - 16, groundY - 30, 32, 4, '#f2c76a');
    pxFill(ctx, lx - 14, groundY - 23, 28, 23, '#2b2420');
    pxFill(ctx, lx - 12, groundY - 23, 3, 23, '#d49a38');
    pxFill(ctx, lx + 9, groundY - 23, 3, 23, '#d49a38');
    pxFill(ctx, lx - 5, groundY - 16, 10, 16, '#fff0b8');
  } else if (regId === 'beijing') {
    // 巨型断剑插峰
    pxFill(ctx, lx - 3, groundY - 36, 6, 36, '#cad8e8');
    pxFill(ctx, lx - 1, groundY - 36, 2, 36, '#ffffff');
    pxFill(ctx, lx - 10, groundY - 24, 20, 3, '#e6b95c');
  } else if (regId === 'donghai') {
    // 海上玉阁与拱桥
    drawMiniPagoda(ctx, lx, groundY - 14, '#58b98a', '#1b3d4a');
    pxFill(ctx, 0, groundY + 4, W, 2, 'rgba(107,232,223,0.35)');
  } else if (regId === 'nanhuang') {
    // 丹鼎草庐与灵木
    pxFill(ctx, lx - 14, groundY - 14, 28, 14, '#26382f');
    pxFill(ctx, lx - 17, groundY - 18, 34, 4, '#3d7055');
    pxFill(ctx, lx - 3, groundY - 9, 6, 9, '#f2c76a');
  } else if (regId === 'ximo') {
    // 血墟残碑与古旗
    pxFill(ctx, lx - 8, groundY - 28, 12, 28, '#543532');
    pxFill(ctx, lx - 4, groundY - 22, 4, 14, '#d44d38');
    pxFill(ctx, lx + 14, groundY - 24, 2, 24, '#8a6b48');
    pxFill(ctx, lx + 16, groundY - 23, 10, 7, '#b83826');
  } else {
    // 禁渊浮空紫晶阵
    const fy = Math.round(Math.sin(t * 2.5) * 3);
    pxFill(ctx, lx - 5, groundY - 30 + fy, 10, 14, '#7a4bc2');
    pxFill(ctx, lx - 2, groundY - 27 + fy, 4, 8, '#e3c7ff');
    pxFill(ctx, lx - 18, groundY - 6, 36, 6, '#261a3d');
  }

  // 4. 地面玄石与青苔/沙纹
  pxFill(ctx, 0, groundY, W, H - groundY, pal.gnd);
  pxFill(ctx, 0, groundY, W, 2, pal.top);
  for (let x = 8; x < W; x += 24) {
    pxFill(ctx, x, groundY + 6, 12, 2, 'rgba(255,255,255,0.06)');
  }

  // 5. 若预警雷劫：空中绘紫霄劫云与闪电
  if (opts.hasTribulation) {
    for (let i = 0; i < 6; i++) {
      pxFill(ctx, 18 + i * 32, 6 + (i % 2) * 4, 34, 9, '#190e30');
    }
    if (Math.sin(t * 8) > 0.2) {
      pxFill(ctx, 64, 14, 3, groundY - 24, '#c792ff');
      pxFill(ctx, 65, 14, 1, groundY - 24, '#ffffff');
    }
  }

  // 6. 前景分神像素修士小人
  drawPixelHero(ctx, 62, groundY - 1, t, {
    dir: 1,
    pose: opts.pose || 'stand',
    robe: opts.isRanger ? '#22595e' : '#2a4d66',
    trim: '#f2c76a',
    sash: '#58b98a',
  });

  // 飘升灵气微粒
  for (let i = 0; i < 12; i++) {
    const px = ((i * 37 + Math.floor(Math.sin(t + i) * 5)) % W + W) % W;
    const py = H - ((Math.floor(t * (7 + (i % 3) * 3) + i * 19)) % H);
    pxFill(ctx, px, py, i % 3 === 0 ? 2 : 1, 1, pal.accent);
  }
}

// =========================================================================
// 五、画布 4：16-bit 像素斗法舞台（对标 04-万道偷天牒-像素斗法无缝融入）
// =========================================================================

export function drawBattleStage(canvas, opts = {}, t = 0) {
  const W = 220, H = 96;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const groundY = 74;
  const fxKind = opts.fxKind || 'idle'; // 'idle' | 'slash' | 'shield' | 'thunder' | 'break' | 'interrupt' | 'step'
  const fxAge = opts.fxAge ?? 99;
  const fxOn = fxAge < 0.85;

  // 1. 深邃星穹斗法夜幕
  pxFill(ctx, 0, 0, W, 24, '#090b1a');
  pxFill(ctx, 0, 24, W, 26, '#14132e');
  pxFill(ctx, 0, 50, W, 24, '#21183c');
  for (let i = 0; i < 28; i++) {
    const sx = Math.floor(hash2(i, 31) * W);
    const sy = Math.floor(hash2(i, 47) * 58);
    if (Math.sin(t * 2.8 + i) > -0.1) pxFill(ctx, sx, sy, 1, 1, i % 3 ? '#c8d6ff' : '#ffe299');
  }

  // 远山与古法阵石台
  for (let x = 0; x < W; x += 3) {
    const mh = Math.floor(8 + Math.sin(x * 0.05) * 6);
    pxFill(ctx, x, groundY - mh, 3, mh, '#120f24');
  }
  pxFill(ctx, 0, groundY, W, H - groundY, '#141124');
  pxFill(ctx, 18, groundY - 2, W - 36, 4, '#3a3254');
  pxFill(ctx, 22, groundY - 2, W - 44, 1, '#7c6aa8');
  // 阵纹金点
  for (let x = 32; x < W - 32; x += 20) {
    pxFill(ctx, x, groundY + 4, 8, 2, 'rgba(230,185,92,0.28)');
  }

  // 2. 两侧悬浮符印光框（致敬本体 04 图）
  const glowY = 34 + Math.round(Math.sin(t * 3) * 2);
  pxFill(ctx, 12, glowY, 12, 16, 'rgba(230,185,92,0.18)');
  pxFill(ctx, 14, glowY + 2, 8, 12, '#241b38');
  pxFill(ctx, 14, glowY + 2, 8, 1, '#f2c76a');
  pxFill(ctx, 14, glowY + 13, 8, 1, '#f2c76a');
  pxFill(ctx, 17, glowY + 5, 2, 6, '#fff0b8');

  // 3. 左右双雄像素立阵
  const myAtk = fxOn && (fxKind === 'slash' || fxKind === 'break' || fxKind === 'interrupt') ? (1 - fxAge / 0.85) : 0;
  const foeHit = myAtk > 0.3 ? 1 : 0;
  const myX = 56 + (fxOn && fxKind === 'step' ? -8 : 0);
  const foeX = 164 + (foeHit ? 4 : 0);

  drawPixelHero(ctx, myX, groundY - 2, t, {
    dir: 1,
    pose: 'combat',
    robe: '#255259',
    trim: '#f2c76a',
    sash: '#62e09b',
    attackAnim: myAtk,
  });

  drawPixelHero(ctx, foeX, groundY - 2, t + 1.1, {
    dir: -1,
    pose: 'combat',
    robe: '#5e1e36',
    trim: '#d69eff',
    sash: '#d44d38',
    hair: opts.foeIsElder ? '#e4e8f2' : '#1b1424',
    eye: '#ff5c4d',
    hitFlash: foeHit,
    float: true,
  });

  // 4. 实时战斗招式特效
  if (fxOn) {
    if (fxKind === 'shield') {
      // 碧金玄盾光罩
      pxFill(ctx, myX + 10, groundY - 24, 3, 22, '#62e09b');
      pxFill(ctx, myX + 13, groundY - 22, 2, 18, '#fff4cc');
    } else if (fxKind === 'thunder' || fxKind === 'interrupt') {
      // 紫霄天雷柱劈落敌方
      for (let ly = 4; ly < groundY - 4; ly += 5) {
        const jx = foeX + Math.round(Math.sin(ly * 0.5 + t * 28) * 4);
        pxFill(ctx, jx - 3, ly, 7, 6, 'rgba(186,120,255,0.45)');
        pxFill(ctx, jx - 1, ly, 3, 6, '#c792ff');
        pxFill(ctx, jx, ly, 1, 6, '#ffffff');
      }
    } else if (fxKind === 'break' || fxKind === 'slash') {
      // 金红剑气贯阵
      const beamX = myX + 14;
      const beamW = Math.max(12, foeX - myX - 24);
      pxFill(ctx, beamX, groundY - 16, beamW, 4, fxKind === 'break' ? '#f2c76a' : '#7be8ff');
      pxFill(ctx, beamX + 4, groundY - 15, beamW - 8, 2, '#ffffff');
    }
  } else {
    // 待机交锋火星粒子
    const midX = 110;
    for (let i = 0; i < 6; i++) {
      const sx = midX + Math.round(Math.sin(t * 7 + i * 1.6) * 18);
      const sy = groundY - 14 + Math.round(Math.cos(t * 5 + i * 2.1) * 8);
      pxFill(ctx, sx, sy, 2, 2, i % 2 ? '#f2c76a' : '#c792ff');
    }
  }

  // 真气满格光环
  if ((opts.myQi || 0) >= 3) {
    pxFill(ctx, myX - 10, groundY - 24, 20, 1, '#ffe28a');
    pxFill(ctx, myX - 12, groundY - 12, 2, 10, '#ffe28a');
  }
  if ((opts.foeQi || 0) >= 3) {
    pxFill(ctx, foeX - 10, groundY - 24, 20, 1, '#d69eff');
    pxFill(ctx, foeX + 10, groundY - 12, 2, 10, '#d69eff');
  }
}

// =========================================================================
// 六、统一轻量动画循环管理器（页面局部重绘自动清理，0 泄漏）
// =========================================================================

const activeCanvases = new Map(); // id -> { canvas, drawFn, getOpts }
let rafId = 0;
let lastTick = 0;
const tStart = performance.now();

function tickLoop(now) {
  // 自动清理已脱离 DOM 的画布
  for (const [key, rec] of activeCanvases.entries()) {
    if (!rec.canvas || !rec.canvas.isConnected) {
      activeCanvases.delete(key);
    }
  }
  if (activeCanvases.size === 0) {
    rafId = 0;
    return;
  }
  if (now - lastTick >= 72) {
    lastTick = now;
    const t = (now - tStart) / 1000;
    for (const rec of activeCanvases.values()) {
      try {
        rec.drawFn(rec.canvas, rec.getOpts ? rec.getOpts() : {}, t);
      } catch { /* ignore */ }
    }
  }
  rafId = requestAnimationFrame(tickLoop);
}

/**
 * 挂载一个 16-bit 像素画布并立即绘制第 1 帧（保证截图/无动效环境也 100% 锐利渲染）
 */
export function mountPixelCanvas(key, canvas, drawFn, getOpts) {
  if (!canvas) return;
  const t = (performance.now() - tStart) / 1000;
  try {
    drawFn(canvas, getOpts ? getOpts() : {}, t);
  } catch { /* ignore */ }
  activeCanvases.set(key, { canvas, drawFn, getOpts });
  if (!rafId && typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tickLoop);
  }
}

export function unmountPixelCanvas(key) {
  activeCanvases.delete(key);
}
