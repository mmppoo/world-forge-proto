/**
 * 全部轻量古风抽屉与弹窗（public/js/drawers.js）
 * 所有次要面板（家底、界域投入配置、化身4招、鉴·16/16门禁与1v1切磋、界史、残碑黑市、结算大礼屏）
 * 全部优雅收进此抽屉层，绝不污染主屏！
 */

import {
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  RESOURCE_KEYS,
  RESOURCE_META,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  WORLD_TIERS,
  INVEST_TIERS,
  resolveTierInvest,
} from '../../src/engine/laws.js';
import { SIMPLE_MOVE_IDS, MOVES, buildFighterSpec, createRng, createYidaoSession } from '../../src/engine/yidaoKernel.js';
import { BOARD_SIZE, BOARD_CARD_BY_ID, REALM_LADDER_BY_TIER } from '../../src/engine/boardData.js';
import {
  createCreatorProfile,
  createBoardWorld,
  advanceBoardClock,
  enterBoardWorld,
  buyCoordIntel,
  evaluateBoard,
  applyBoardPreset,
} from '../../src/engine/boardSim.js';
import {
  BOARD_CREATOR_STRATEGIES,
  BOARD_EXPLORER_ARCHETYPE_IDS,
  buildBoardBotConfig,
  runBoardExplorerLoop,
} from '../../src/engine/boardBots.js';
import {
  getState,
  notify,
  closeDrawer,
  showToast,
  findWorldEntryById,
  loadSimReport,
  fmtYi,
  fmtYears,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const FEINT_TELL_OPTIONS = [
  { id: 'heavy', label: '假装蓄力重击' },
  { id: 'shield', label: '假装凝盾硬守' },
  { id: 'control', label: '假装控制暗算' },
  { id: 'heal', label: '假装运功回气' },
];

const GATE_LABELS = {
  mirror48to52: '对称镜像 48~52%',
  lawBalance43to57Spread14: '十法则极差 ≤14%',
  blindAiFair60to72vs42to52: '零透视盲推胜率',
  interactiveNoLeak: '手打零透视校验',
  board10ChecksAllPassed: '沙盘 10 项单测',
  tribCapsStrictlyHeld: '真假劫云限流',
  balancedBeatsTurtleAndGreedy: '均衡局收益最优',
  turtleProfitableAndGreedyLoses: '稳守赚·裸奔必亏',
  balancedDefend55to75: '均衡守界 55~75%',
  turtleDefend68to88: '铁壁守界 68~88%',
  greedyDefend10to48: '裸奔守界 10~48%',
  detectivePositiveRoi: '推理劫主正收益',
  assassinPositiveRoi: '潜行刺客正收益',
  rangerRiskySmallProfit: '游侠有险微赚',
  recklessAndGreedyLose: '莽夫贪财必亏',
  noRunawayPrinting: '零空气印钞闭环',
};

let sandboxTab = 'report'; // 'report' | 'duel'
let duelCfg = { styleA: 'sword_rush', styleB: 'iron_array', useDarkLaw: false };

/** 1. 家底 & 永寂界碑抽屉 */
function renderAssetsDrawer() {
  const { creator } = getState();
  const weeklyCap = creator.harvestAuthority?.weeklyKarmaCap ?? 440;
  const weeklyUsed = creator.weeklyKarmaHarvested || 0;
  const weeklyPct = Math.min(100, Math.round((weeklyUsed / weeklyCap) * 100));

  const commonCards = COMMON_RESOURCE_KEYS.map((k) => `
    <div class="kv-card">
      <div class="kv-label">${RESOURCE_META[k].name}</div>
      <div class="kv-val">${RESOURCE_META[k].fmt(creator.assets[k])}</div>
    </div>
  `).join('');

  const rareCards = RARE_RESOURCE_KEYS.map((k) => `
    <div class="kv-card rare">
      <div class="kv-label">${RESOURCE_META[k].name} · 稀缺</div>
      <div class="kv-val">${RESOURCE_META[k].fmt(creator.assets[k])}</div>
    </div>
  `).join('');

  const monumentHtml = creator.monument.length > 0
    ? creator.monument.slice().reverse().map((m) => `
        <div class="formula-box">
          <div><b>${esc(m.worldName)}</b>（${esc(m.tierName)} · ${esc(m.investTierName)}）</div>
          <div>${esc(m.inscription)}</div>
        </div>
      `).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">尚未炼化世界道果，首界大成后将永刻《永寂界碑》。</div>`;

  return {
    title: `超脱家底 · ${creator.title}`,
    body: `
      <div class="kv-grid cols-3">
        <div class="kv-card"><div class="kv-label">超脱道位</div><div class="kv-val" style="color:var(--gold)">${creator.daoFruitLevel} 界道果</div></div>
        <div class="kv-card"><div class="kv-label">已炼成 / 遭劫</div><div class="kv-val">${creator.stats.extracted} / ${creator.stats.plundered}</div></div>
        <div class="kv-card"><div class="kv-label">坑杀外敌</div><div class="kv-val">${creator.stats.fallenInvaders} 盏灯</div></div>
      </div>

      <div class="kv-card">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px">
          <span>司命殿周收割轮回点上限</span>
          <b style="color:var(--gold)">${weeklyUsed} / ${weeklyCap}</b>
        </div>
        <div class="phase-bar-shell"><div class="phase-bar-fill" style="width:${weeklyPct}%"></div></div>
      </div>

      <div class="side-section-title"><span>稀缺硬通货（铭刻暗法则唯一货币 · 0 仙晶）</span></div>
      <div class="kv-grid">${rareCards}</div>

      <div class="side-section-title"><span>大宗建材（基建山河牌 & 催熟池底盘）</span></div>
      <div class="kv-grid cols-3">${commonCards}</div>

      <div class="side-section-title"><span>《永寂界碑》（${creator.monument.length} 座）</span></div>
      ${monumentHtml}
    `,
    foot: `<button type="button" class="main-btn gold" data-close-drawer>收起家底</button>`,
  };
}

/** 2. 界域封门时长 × 5 档投入 & 稀缺加注配置弹层 */
function renderWorldConfigDrawer() {
  const { draft } = getState();
  const ev = evaluateBoard(draft.grid, draft.tierId, draft.investTierId, draft.extraRareBoost);
  const ti = ev.tierInvest;

  const tierCards = WORLD_TIERS.map((t) => `
    <button type="button" class="choice-card ${draft.tierId === t.id ? 'selected' : ''}" data-cfg-tier="${t.id}">
      <div class="choice-card-title">${esc(t.shortName)}（${t.totalHours}h）</div>
      <div class="choice-card-sub">封门${t.sealHours}h+开放${t.openHours}h · 暗律${t.maxDarkLaws}槽</div>
      <div class="choice-card-sub" style="color:var(--gold)">老祖终局：${esc(REALM_LADDER_BY_TIER[t.id][5])}</div>
    </button>
  `).join('');

  const investPills = INVEST_TIERS.map((inv) => `
    <button type="button" class="pill-btn ${draft.investTierId === inv.id ? 'selected' : ''}" data-cfg-invest="${inv.id}">
      ${esc(inv.name)}
    </button>
  `).join('');

  const boostRows = RARE_RESOURCE_KEYS.map((k) => {
    const val = draft.extraRareBoost[k] || 0;
    const step = k === 'reincarnation' ? 20 : 5;
    return `
      <div class="stepper-row">
        <span>${RESOURCE_META[k].name} 加注</span>
        <div class="stepper-ctrls">
          <button type="button" class="step-btn" data-boost-dec="${k}" data-step="${step}">-</button>
          <b style="min-width:28px;text-align:center;color:var(--purple)">${val}</b>
          <button type="button" class="step-btn" data-boost-inc="${k}" data-step="${step}">+</button>
        </div>
      </div>
    `;
  }).join('');

  return {
    title: '封门养界时长 × 投入配置',
    body: `
      <div class="side-section-title"><span>1. 选择封门养界时长（越久老祖越强、回报越厚）</span></div>
      <div class="choice-grid">${tierCards}</div>

      <div class="side-section-title"><span>2. 选择 5 档投入（动态锚定域外准入上限）</span></div>
      <div class="pill-row">${investPills}</div>

      <div class="side-section-title"><span>3. 单项稀缺硬通货加注（可选）</span></div>
      <div style="display:flex;flex-direction:column;gap:5px">${boostRows}</div>

      <div class="formula-box">
        <div><b>透明预期：</b>${esc(ti.formulaBreakdown)}</div>
        <div style="margin-top:4px">
          催熟池 <b>${fmtYi(ev.costs.prizePoolValueYi)}</b> · 基建大宗 <b>${fmtYi(ev.costs.infraCostValueYi)}</b> · 暗法则稀缺 <b>${fmtYi(ev.costs.darkLawCostValueYi)}</b> · 合计 <b>${fmtYi(ev.costs.totalSpentValueYi)}</b>
        </div>
      </div>
    `,
    foot: `<button type="button" class="main-btn gold" data-close-drawer>确认配置</button>`,
  };
}

/** 3. 极简化身 4 招配招弹层（造物主/降临者共用） */
function renderAvatarConfigDrawer(target = 'creator') {
  const st = getState();
  const isCreator = target === 'creator';
  const cfg = isCreator
    ? { styleId: st.draft.avatarStyleId, slots: st.draft.avatarSlots, feintSlot: st.draft.avatarFeintSlot, feintTell: st.draft.avatarFeintTell }
    : { styleId: st.explorer.styleId, slots: st.explorer.slots, feintSlot: st.explorer.feintSlot, feintTell: st.explorer.feintTell };

  const styleCards = COMBAT_STYLES.map((s) => `
    <button type="button" class="choice-card ${cfg.styleId === s.id ? 'selected' : ''}" data-av-style="${s.id}">
      <div class="choice-card-title">${esc(s.name)}</div>
      <div class="choice-card-sub">${esc(s.tagline.slice(0, 22))}</div>
    </button>
  `).join('');

  const slotCards = cfg.slots.map((mvId, idx) => `
    <button type="button" class="choice-card ${cfg.feintSlot === idx ? 'selected' : ''}" data-av-slot-cycle="${idx}">
      <div class="choice-card-sub">第 ${idx + 1} 招（点切换）</div>
      <div class="choice-card-title">${esc(MOVES[mvId]?.name || mvId)}</div>
      <div class="choice-card-sub" style="color:${cfg.feintSlot === idx ? 'var(--gold)' : 'var(--text-muted)'}">${cfg.feintSlot === idx ? '★ 已藏假架势' : '常规明暗轮转'}</div>
    </button>
  `).join('');

  const feintSlotPills = [0, 1, 2, 3].map((idx) => `
    <button type="button" class="pill-btn ${cfg.feintSlot === idx ? 'selected' : ''}" data-av-feint-slot="${idx}">第 ${idx + 1} 招藏暗</button>
  `).join('');

  const feintTellPills = FEINT_TELL_OPTIONS.map((opt) => `
    <button type="button" class="pill-btn ${cfg.feintTell === opt.id ? 'selected' : ''}" data-av-feint-tell="${opt.id}">${opt.label}</button>
  `).join('');

  return {
    title: isCreator ? '造物主化身 · 极简 4 招配招' : '分神斗法 · 极简 4 招配招',
    body: `
      <div class="side-section-title"><span>1. 选 1 个化身打法（共 8 派）</span></div>
      <div class="choice-grid">${styleCards}</div>

      <div class="side-section-title"><span>2. 排 4 招出招顺序（点击格子循环切换）</span></div>
      <div class="choice-grid">${slotCards}</div>

      <div class="side-section-title"><span>3. 藏 1 手杀招与假架势前兆</span></div>
      <div class="pill-row">${feintSlotPills}</div>
      <div class="pill-row">${feintTellPills}</div>
    `,
    foot: `<button type="button" class="main-btn gold" data-close-drawer>配招完成</button>`,
  };
}

/** 4. 鉴 · 16/16 门禁实测与 1v1 弈道盘切磋弹窗 */
function renderSandboxDrawer() {
  const st = getState();
  const rep = st.simReport;

  let tabBody = '';
  if (sandboxTab === 'report') {
    if (!rep) {
      tabBody = `<div class="formula-box">正在加载 16/16 引擎验收报告（sim-report.json）...</div>`;
    } else {
      const gates = Object.entries(rep.gates || {});
      const passedCnt = gates.filter(([, v]) => v).length;
      const gateHtml = gates.map(([k, v]) => `
        <div class="gate-item ${v ? '' : 'fail'}">${v ? '✓' : '✗'} ${esc(GATE_LABELS[k] || k)}</div>
      `).join('');

      const stratRows = Object.values(rep.boardSim?.strategySummary || {}).map((s) => `
        <tr>
          <td>${esc(s.name.slice(0, 6))}</td>
          <td>${s.defendRate}%</td>
          <td style="color:${s.avgNetProfitYi >= 0 ? 'var(--jade)' : 'var(--crimson)'}">${s.avgNetProfitYi >= 0 ? '+' : ''}${s.avgNetProfitYi}亿</td>
          <td>${s.roiPct}%</td>
        </tr>
      `).join('');

      const archRows = Object.values(rep.boardSim?.archetypeSummary || {}).map((a) => `
        <tr>
          <td>${esc(a.name.slice(0, 6))}</td>
          <td>${a.coreBreakRate}%</td>
          <td>${a.retreatRate}%</td>
          <td style="color:${a.roiPct >= 0 ? 'var(--jade)' : 'var(--crimson)'}">${a.roiPct}%</td>
        </tr>
      `).join('');

      const liveHtml = st.liveSimResult
        ? `<div class="formula-box"><b>浏览器现场真跑 ${st.liveSimResult.games} 局结果（${st.liveSimResult.ms}ms）：</b>均衡守界 ${st.liveSimResult.balancedDefend}%（净${st.liveSimResult.balancedProfit}亿） ｜ 铁壁守界 ${st.liveSimResult.turtleDefend}% ｜ 裸奔守界 ${st.liveSimResult.greedyDefend}%（净${st.liveSimResult.greedyProfit}亿）</div>`
        : '';

      tabBody = `
        <div class="kv-grid cols-3">
          <div class="kv-card"><div class="kv-label">自动化硬门禁</div><div class="kv-val" style="color:var(--jade)">${passedCnt} / ${gates.length}</div></div>
          <div class="kv-card"><div class="kv-label">弈道盘校准</div><div class="kv-val">${(rep.yidao.mirrorGames + rep.yidao.roundRobinGames).toLocaleString()} 场</div></div>
          <div class="kv-card"><div class="kv-label">活沙盘实测</div><div class="kv-val">${rep.boardSim.totalGames} 局</div></div>
        </div>
        <div class="gate-grid">${gateHtml}</div>
        <div class="side-section-title"><span>3 类造物主策略实测</span></div>
        <table class="mini-table">
          <thead><tr><th>策略</th><th>守界率</th><th>均净利</th><th>ROI</th></tr></thead>
          <tbody>${stratRows}</tbody>
        </table>
        <div class="side-section-title"><span>5 类迷雾探索者实测</span></div>
        <table class="mini-table">
          <thead><tr><th>流派</th><th>破核率</th><th>撤离率</th><th>ROI</th></tr></thead>
          <tbody>${archRows}</tbody>
        </table>
        ${liveHtml}
      `;
    }
  } else {
    const stylePillsA = COMBAT_STYLES.map((s) => `
      <button type="button" class="pill-btn ${duelCfg.styleA === s.id ? 'selected' : ''}" data-duel-a="${s.id}">${esc(s.name)}</button>
    `).join('');
    const stylePillsB = COMBAT_STYLES.map((s) => `
      <button type="button" class="pill-btn ${duelCfg.styleB === s.id ? 'selected' : ''}" data-duel-b="${s.id}">${esc(s.name)}</button>
    `).join('');

    tabBody = `
      <div class="formula-box">独立 1v1 弈道盘切磋：无视造界进度，随时亲手体验 4 招轨道、真假前兆、3 颗真气金珠与临场拆招！</div>
      <div class="side-section-title"><span>我方化身打法</span></div>
      <div class="pill-row">${stylePillsA}</div>
      <div class="side-section-title"><span>对手化身打法</span></div>
      <div class="pill-row">${stylePillsB}</div>
      <div class="stepper-row">
        <span>切磋附带「逆丹毒 + 逆锋劫」暗法则环境</span>
        <button type="button" class="pill-btn ${duelCfg.useDarkLaw ? 'selected' : ''}" id="btn-duel-darklaw">${duelCfg.useDarkLaw ? '已开启' : '纯公平无暗律'}</button>
      </div>
    `;
  }

  return {
    title: '鉴 · 弈道盘切磋与 16/16 门禁沙盘',
    wide: true,
    body: `
      <div class="sub-tabs">
        <button type="button" class="sub-tab ${sandboxTab === 'report' ? 'active' : ''}" data-sb-tab="report">16/16 门禁沙盘</button>
        <button type="button" class="sub-tab ${sandboxTab === 'duel' ? 'active' : ''}" data-sb-tab="duel">1v1 弈道盘切磋</button>
      </div>
      ${tabBody}
    `,
    foot: sandboxTab === 'report'
      ? `<button type="button" class="main-btn" id="btn-run-live-sim">现场真跑 30 局实时模拟</button><button type="button" class="main-btn gold" data-close-drawer>关闭</button>`
      : `<button type="button" class="main-btn gold" id="btn-launch-duel">⚔ 拉起 4 招弈道盘切磋</button>`,
  };
}

/** 5. 界史快讯抽屉 */
function renderChronicleDrawer() {
  const { creatorWorld } = getState();
  const items = creatorWorld?.chronicle || [];
  const listHtml = items.length > 0
    ? items.slice().reverse().map((c) => `
        <div class="mini-list-item">
          <span>${esc(c.text)}</span>
          <span style="font-size:11px;color:var(--text-muted);flex-shrink:0">${c.hour}h</span>
        </div>
      `).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">暂无界史记录。</div>`;

  const bones = creatorWorld ? creatorWorld.tiles.flat().filter((t) => t.bones.length > 0) : [];
  const boneHtml = bones.length > 0
    ? bones.map((t) => `<div class="mini-list-item"><span>🕯 (${t.row + 1},${t.col + 1}) ${esc(t.bones[t.bones.length - 1].cause)}</span></div>`).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">尚无外敌点亮白骨残灯。</div>`;

  return {
    title: `《界史快讯》· ${creatorWorld?.name || ''}`,
    body: `
      <div class="side-section-title"><span>白骨残灯录（${bones.length} 处）</span></div>
      ${boneHtml}
      <div class="side-section-title"><span>全界演化纪事（共 ${items.length} 条）</span></div>
      ${listHtml}
    `,
    foot: `<button type="button" class="main-btn gold" data-close-drawer>合卷</button>`,
  };
}

/** 6. 降临者残碑与情报黑市抽屉 */
function renderMarketDrawer(payload) {
  const entry = payload?.worldId ? findWorldEntryById(payload.worldId) : null;
  const world = entry?.world;
  const exp = world?.explorers.find((e) => e.id === payload?.explorerId);

  const bones = world ? world.tiles.flat().filter((t) => t.bones.length > 0) : [];
  const boneHtml = bones.length > 0
    ? bones.map((t) => `<div class="mini-list-item"><span>🕯 坐标(${t.row + 1},${t.col + 1})：${esc(t.bones[t.bones.length - 1].cause)}</span></div>`).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">此界尚无前人残灯遗言。</div>`;

  const listings = world?.intelMarket || [];
  const marketHtml = listings.length > 0
    ? listings.map((l) => {
        const owned = exp && (l.sellerId === exp.id || l.buyers.includes(exp.id) || exp.explored.includes(l.coord));
        return `
          <div class="mini-list-item">
            <div>
              <b>${owned ? esc(l.label) : '神秘高价值坐标'}</b>
              <div style="font-size:11px;color:var(--text-sub)">卖家：${esc(l.sellerName)} · 标价 ${fmtYi(l.priceYi)}（含10%税）</div>
            </div>
            <button type="button" class="act-btn ${owned ? '' : 'primary'}" data-buy-intel="${l.id}" ${owned || !exp || exp.status !== 'active' ? 'disabled' : ''}>
              ${owned ? `(${l.row + 1},${l.col + 1})` : '购买坐标'}
            </button>
          </div>
        `;
      }).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">黑市暂无坐标挂牌。选中已探索格可点「卖此格情报」挂牌赚佣金！</div>`;

  return {
    title: '白骨残碑 & 游侠坐标黑市',
    body: `
      <div class="side-section-title"><span>前人白骨残灯遗言（推理周边陷阱）</span></div>
      ${boneHtml}
      <div class="side-section-title"><span>游侠坐标黑市（${listings.length} 条）</span></div>
      ${marketHtml}
    `,
    foot: `<button type="button" class="main-btn gold" data-close-drawer>返回迷雾沙盘</button>`,
  };
}

/** 7. 震撼结算大礼屏（炼界大成 / 界心被劫 / 降临者战果） */
function renderSettlementDrawer(payload) {
  const { mode, world, exp } = payload || {};

  if (mode === 'creator_extracted' && world?.result) {
    const r = world.result;
    const bundleCards = RESOURCE_KEYS
      .filter((k) => (r.returnBundle?.[k] || 0) > 0)
      .map((k) => `
        <div class="kv-card ${RESOURCE_META[k].rare ? 'rare' : ''}">
          <div class="kv-label">${RESOURCE_META[k].name}</div>
          <div class="kv-val">+${RESOURCE_META[k].fmt(r.returnBundle[k])}</div>
        </div>
      `).join('');

    return {
      title: '一界坍缩 · 炼化道果大成',
      wide: true,
      body: `
        <div class="settle-banner">
          <div class="settle-big">炼界大成 · 超脱道位 +${r.daoFruitGain} 级</div>
          <div style="font-size:12px;color:var(--text-sub)">「${esc(world.name)}」历 ${fmtYears(world.evolvedYears)} · 凝就第 ${r.daoFruitLevel} 界道果</div>
        </div>
        <div class="kv-grid cols-3">
          <div class="kv-card"><div class="kv-label">总净利</div><div class="kv-val" style="color:${r.creatorNetProfitYi >= 0 ? 'var(--jade)' : 'var(--crimson)'}">${r.creatorNetProfitYi >= 0 ? '+' : ''}${fmtYi(r.creatorNetProfitYi)}</div></div>
          <div class="kv-card"><div class="kv-label">白骨押金反哺</div><div class="kv-val" style="color:var(--gold)">+${fmtYi(r.depositCompYi)}</div></div>
          <div class="kv-card rare"><div class="kv-label">周上限轮回点</div><div class="kv-val">+${r.karmaPointsHarvested}</div></div>
        </div>
        <div class="side-section-title"><span>9 项珍贵资源回流账单</span></div>
        <div class="kv-grid cols-3">${bundleCards}</div>
        <div class="formula-box"><b>《永寂界碑》铭文：</b>${esc(r.monumentEntry?.inscription || '')}</div>
      `,
      foot: `
        <button type="button" class="main-btn" data-close-drawer>留看沙盘</button>
        <button type="button" class="main-btn gold" id="btn-settle-new-world">再辟新界</button>
      `,
    };
  }

  if (mode === 'creator_plundered' && world?.result) {
    const r = world.result;
    return {
      title: '界心崩碎 · 催熟池遭劫',
      body: `
        <div class="settle-banner crimson">
          <div class="settle-big">界心失守！</div>
          <div style="font-size:12px;color:var(--text-sub)">劫主【${esc(r.breakerName)}】强破真界心，掠走催熟池 100%！</div>
        </div>
        <div class="kv-grid">
          <div class="kv-card"><div class="kv-label">白骨押金挽回</div><div class="kv-val">+${fmtYi(r.depositCompYi)}</div></div>
          <div class="kv-card"><div class="kv-label">本界净损</div><div class="kv-val" style="color:var(--crimson)">${fmtYi(r.creatorNetProfitYi)}</div></div>
        </div>
        <div class="formula-box">被劫走催熟池明细：${esc(r.stolenSummary)}</div>
      `,
      foot: `<button type="button" class="main-btn gold" id="btn-settle-new-world">总结阵法 · 再辟新界</button>`,
    };
  }

  // 降临者结算
  const isPlunderWin = exp?.status === 'broke_core';
  const isRetreat = exp?.status === 'retreated';
  const stolenBundle = isPlunderWin ? world?.result?.stolenBundle : null;
  const stolenCards = stolenBundle
    ? RESOURCE_KEYS.filter((k) => (stolenBundle[k] || 0) > 0).map((k) => `
        <div class="kv-card ${RESOURCE_META[k].rare ? 'rare' : ''}">
          <div class="kv-label">${RESOURCE_META[k].name}</div>
          <div class="kv-val">+${RESOURCE_META[k].fmt(stolenBundle[k])}</div>
        </div>
      `).join('')
    : '';

  return {
    title: isPlunderWin ? '破核掠界 · 满载而归' : isRetreat ? '撕裂界膜 · 携宝安撤' : '身陨异界 · 化白骨灯',
    wide: isPlunderWin,
    body: `
      <div class="settle-banner ${isPlunderWin ? '' : isRetreat ? '' : 'crimson'}">
        <div class="settle-big">${isPlunderWin ? '破核大捷 · 100% 掠走催熟池！' : isRetreat ? '见好就收 · 安然撤离' : '道身陨落 · 点亮白骨灯'}</div>
        <div style="font-size:12px;color:var(--text-sub)">${isPlunderWin ? `击碎「${esc(world?.name)}」真界心！` : isRetreat ? `扣除 15% 过界折损后携宝归来` : esc(exp?.deathReason || '陨落于迷雾险境')}</div>
      </div>
      <div class="kv-grid cols-3">
        <div class="kv-card"><div class="kv-label">本趟收获</div><div class="kv-val" style="color:var(--gold)">${fmtYi(exp?.lootValueYi || 0)}</div></div>
        <div class="kv-card"><div class="kv-label">黑市情报收入</div><div class="kv-val">${fmtYi(exp?.intelEarnedYi || 0)}</div></div>
        <div class="kv-card"><div class="kv-label">净盈亏</div><div class="kv-val" style="color:${(exp?.netProfitYi || 0) >= 0 ? 'var(--jade)' : 'var(--crimson)'}">${(exp?.netProfitYi || 0) >= 0 ? '+' : ''}${fmtYi(exp?.netProfitYi || 0)}</div></div>
      </div>
      ${stolenCards ? `<div class="side-section-title"><span>9 项珍贵资源 100% 掠夺大账单</span></div><div class="kv-grid cols-3">${stolenCards}</div>` : ''}
    `,
    foot: `
      <button type="button" class="main-btn" data-close-drawer>留看复盘</button>
      <button type="button" class="main-btn gold" id="btn-settle-back-star">再闯诸天星图</button>
    `,
  };
}

/** 浏览器现场真跑 30 局实时模拟 */
function runLiveBoardSim30() {
  const t0 = performance.now();
  const strats = ['balanced_bait_creator', 'turtle_iron_creator', 'greedy_naked_creator'];
  const summary = {};
  let totalGames = 0;

  for (const sid of strats) {
    const strat = BOARD_CREATOR_STRATEGIES[sid];
    let defends = 0;
    let profitSum = 0;
    for (let i = 0; i < 10; i++) {
      const tierId = i % 2 === 0 ? 'tier2' : 'tier3';
      const seed = `live-sim-${sid}-${i}`;
      const creator = createCreatorProfile('推演道主');
      const opts = strat.buildOptions(tierId, seed);
      const created = createBoardWorld(creator, opts);
      if (!created.ok) continue;
      const w = created.world;
      advanceBoardClock(w, creator, w.sealHours);
      const rng = createRng(`${seed}|run`);
      for (let b = 0; b < BOARD_EXPLORER_ARCHETYPE_IDS.length; b++) {
        if (w.phase === 'plundered') break;
        const cfg = buildBoardBotConfig(BOARD_EXPLORER_ARCHETYPE_IDS[b], b, `${seed}|${b}`);
        const ent = enterBoardWorld(w, cfg);
        if (ent.ok) runBoardExplorerLoop(w, creator, ent.explorer, strat, rng);
      }
      if (w.phase !== 'plundered') advanceBoardClock(w, creator, w.totalHours - w.clockHour);
      if (w.phase === 'extracted') defends += 1;
      profitSum += w.result?.creatorNetProfitYi || 0;
      totalGames += 1;
    }
    summary[sid] = {
      defend: Math.round((defends / 10) * 100),
      profit: Number((profitSum / 10).toFixed(1)),
    };
  }

  return {
    games: totalGames,
    ms: Math.max(1, Math.round(performance.now() - t0)),
    balancedDefend: summary.balanced_bait_creator.defend,
    balancedProfit: summary.balanced_bait_creator.profit,
    turtleDefend: summary.turtle_iron_creator.defend,
    greedyDefend: summary.greedy_naked_creator.defend,
    greedyProfit: summary.greedy_naked_creator.profit,
  };
}

/** 总抽屉渲染器 */
export function renderDrawerModal() {
  const modal = document.getElementById('drawer-modal');
  const st = getState();
  if (!modal) return;

  if (!st.drawer) {
    modal.hidden = true;
    modal.innerHTML = '';
    return;
  }

  const { kind, payload } = st.drawer;
  let spec = null;

  if (kind === 'assets') spec = renderAssetsDrawer();
  else if (kind === 'worldConfig') spec = renderWorldConfigDrawer();
  else if (kind === 'avatarConfig') spec = renderAvatarConfigDrawer(payload?.target || 'creator');
  else if (kind === 'sandbox') {
    if (!st.simReport) loadSimReport();
    spec = renderSandboxDrawer();
  } else if (kind === 'chronicle') spec = renderChronicleDrawer();
  else if (kind === 'market') spec = renderMarketDrawer(payload);
  else if (kind === 'settlement') spec = renderSettlementDrawer(payload);

  if (!spec) {
    modal.hidden = true;
    return;
  }

  modal.hidden = false;
  modal.innerHTML = `
    <div class="modal-sheet ${spec.wide ? 'wide' : ''}">
      <div class="modal-head">
        <div class="modal-title">${esc(spec.title)}</div>
        <button type="button" class="modal-close" data-close-drawer aria-label="关闭">✕</button>
      </div>
      <div class="modal-body">${spec.body}</div>
      ${spec.foot ? `<div class="modal-foot">${spec.foot}</div>` : ''}
    </div>
  `;

  // 点遮罩背景关闭
  modal.onclick = (ev) => {
    if (ev.target === modal) closeDrawer();
  };

  modal.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => closeDrawer());
  });

  // 界域与投入配置交互
  modal.querySelectorAll('[data-cfg-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.draft.tierId = btn.getAttribute('data-cfg-tier');
      // 若暗法则数超出新档位限额，自动友好裁剪提示
      const ti = resolveTierInvest(st.draft.tierId, st.draft.investTierId, st.draft.extraRareBoost);
      let darkCnt = 0;
      let trimmed = 0;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const id = st.draft.grid[r][c];
          if (id && BOARD_CARD_BY_ID[id]?.category === 'dark_law') {
            darkCnt += 1;
            if (darkCnt > ti.allowedDarkLaws) {
              st.draft.grid[r][c] = null;
              trimmed += 1;
            }
          }
        }
      }
      if (trimmed > 0) showToast(`已自动撤回 ${trimmed} 张超出新档上限的暗法则`);
      notify();
    });
  });

  modal.querySelectorAll('[data-cfg-invest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.draft.investTierId = btn.getAttribute('data-cfg-invest');
      const ti = resolveTierInvest(st.draft.tierId, st.draft.investTierId, st.draft.extraRareBoost);
      let darkCnt = 0;
      let trimmed = 0;
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const id = st.draft.grid[r][c];
          if (id && BOARD_CARD_BY_ID[id]?.category === 'dark_law') {
            darkCnt += 1;
            if (darkCnt > ti.allowedDarkLaws) {
              st.draft.grid[r][c] = null;
              trimmed += 1;
            }
          }
        }
      }
      if (trimmed > 0) showToast(`已自动撤回 ${trimmed} 张超出新档上限的暗法则`);
      notify();
    });
  });

  modal.querySelectorAll('[data-boost-inc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-boost-inc');
      const step = Number(btn.getAttribute('data-step')) || 5;
      st.draft.extraRareBoost[k] = Math.min(200, (st.draft.extraRareBoost[k] || 0) + step);
      notify();
    });
  });

  modal.querySelectorAll('[data-boost-dec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-boost-dec');
      const step = Number(btn.getAttribute('data-step')) || 5;
      st.draft.extraRareBoost[k] = Math.max(0, (st.draft.extraRareBoost[k] || 0) - step);
      notify();
    });
  });

  // 化身 4 招配置交互
  if (kind === 'avatarConfig') {
    const isCreator = (payload?.target || 'creator') === 'creator';
    modal.querySelectorAll('[data-av-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-av-style');
        const style = COMBAT_STYLE_BY_ID[sid];
        if (!style) return;
        if (isCreator) {
          st.draft.avatarStyleId = sid;
          st.draft.avatarSlots = [...style.defaultSlots];
          st.draft.avatarFeintSlot = style.defaultFeintSlot;
          st.draft.avatarFeintTell = style.defaultFeintTell;
        } else {
          st.explorer.styleId = sid;
          st.explorer.slots = [...style.defaultSlots];
          st.explorer.feintSlot = style.defaultFeintSlot;
          st.explorer.feintTell = style.defaultFeintTell;
        }
        notify();
      });
    });

    modal.querySelectorAll('[data-av-slot-cycle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-av-slot-cycle'));
        const arr = isCreator ? st.draft.avatarSlots : st.explorer.slots;
        const curPos = SIMPLE_MOVE_IDS.indexOf(arr[idx]);
        arr[idx] = SIMPLE_MOVE_IDS[(curPos + 1) % SIMPLE_MOVE_IDS.length];
        notify();
      });
    });

    modal.querySelectorAll('[data-av-feint-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-av-feint-slot'));
        if (isCreator) st.draft.avatarFeintSlot = idx;
        else st.explorer.feintSlot = idx;
        notify();
      });
    });

    modal.querySelectorAll('[data-av-feint-tell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tell = btn.getAttribute('data-av-feint-tell');
        if (isCreator) st.draft.avatarFeintTell = tell;
        else st.explorer.feintTell = tell;
        notify();
      });
    });
  }

  // 鉴 · 沙盘 & 1v1 切磋交互
  modal.querySelectorAll('[data-sb-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sandboxTab = btn.getAttribute('data-sb-tab');
      notify(false);
    });
  });

  modal.querySelector('#btn-run-live-sim')?.addEventListener('click', () => {
    st.liveSimResult = runLiveBoardSim30();
    showToast(`现场实测 ${st.liveSimResult.games} 局完成（仅耗时 ${st.liveSimResult.ms}ms）！`);
    notify(false);
  });

  modal.querySelectorAll('[data-duel-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      duelCfg.styleA = btn.getAttribute('data-duel-a');
      notify(false);
    });
  });

  modal.querySelectorAll('[data-duel-b]').forEach((btn) => {
    btn.addEventListener('click', () => {
      duelCfg.styleB = btn.getAttribute('data-duel-b');
      notify(false);
    });
  });

  modal.querySelector('#btn-duel-darklaw')?.addEventListener('click', () => {
    duelCfg.useDarkLaw = !duelCfg.useDarkLaw;
    notify(false);
  });

  modal.querySelector('#btn-launch-duel')?.addEventListener('click', () => {
    const sA = COMBAT_STYLE_BY_ID[duelCfg.styleA] || COMBAT_STYLES[0];
    const sB = COMBAT_STYLE_BY_ID[duelCfg.styleB] || COMBAT_STYLES[1];
    const session = createYidaoSession({
      specA: buildFighterSpec({
        id: 'duel-a',
        name: `我方 · ${sA.name}`,
        styleId: sA.id,
        feintSlot: sA.defaultFeintSlot,
        feintTell: sA.defaultFeintTell,
        power: 1.0,
        interventions: 3,
      }),
      specB: buildFighterSpec({
        id: 'duel-b',
        name: `异界镇守老祖 · ${sB.name}`,
        styleId: sB.id,
        feintSlot: sB.defaultFeintSlot,
        feintTell: sB.defaultFeintTell,
        power: 1.0,
        interventions: 2,
        isWorldGuard: true,
      }),
      seed: `sandbox-duel-${Date.now()}`,
      interactive: true,
      darkLaws: duelCfg.useDarkLaw ? ['ni_dan_du', 'ni_feng_jie'] : [],
      tieBreak: 'fair',
      keepLog: true,
    });
    closeDrawer();
    openYidaoModal({
      title: '弈道盘 · 1v1 手打切磋',
      session,
      onFinish: (res) => {
        showToast(res.winner === 'A' ? '切磋大胜！' : '切磋惜败，可复盘调招再战！');
      },
    });
  });

  // 黑市购买坐标
  modal.querySelectorAll('[data-buy-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.getAttribute('data-buy-intel');
      const entry = findWorldEntryById(payload.worldId);
      if (!entry) return;
      const res = buyCoordIntel(entry.world, payload.explorerId, lid);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      showToast(`已购得情报：(${res.listing.row + 1},${res.listing.col + 1}) 为「${res.listing.label}」！`);
      notify();
    });
  });

  // 结算大屏主钮
  modal.querySelector('#btn-settle-new-world')?.addEventListener('click', () => {
    st.creatorWorld = null;
    st.creatorSelectedCell = null;
    closeDrawer();
    notify();
  });

  modal.querySelector('#btn-settle-back-star')?.addEventListener('click', () => {
    st.explorer.activeWorldId = null;
    st.explorer.playerId = null;
    st.explorer.selectedCell = null;
    closeDrawer();
    notify();
  });
}
