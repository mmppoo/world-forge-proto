/**
 * 本体风格抽屉与页内古风弹窗中心（public/js/drawers.js）
 *
 * 严格 0 个 <select>、0 个原生 alert/confirm/prompt！
 * - 家底抽屉（assets）：9 项超脱家底 + 道果/周收割进度 + 《永寂界碑》
 * - 玩家图鉴抽屉（codex）：《六大暗法则》《世界生态与六域》《异界生存指南》+ 最底部低调子页签「弈道切磋与数据校验」
 * - 化身 4 招打法弹窗（avatar）：8 大流派 2 列完整换行（零截断）+ 4 招排布 + 藏杀招设置
 * - 页内古风二次确认弹窗（confirm-reset）
 * - 《一界坍缩 · 炼化道果》结算大屏（extract-result）
 */

import {
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  RESOURCE_META,
  WORLD_DARK_LAWS,
  WORLD_ECOLOGIES,
  REGIONS,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  getDarkLawCost,
} from '../../src/engine/worldConfig.js';
import {
  formatBundleSummary,
  bundleValueYi,
} from '../../src/engine/laws.js';
import {
  SIMPLE_MOVE_IDS,
  MOVES,
  buildFighterSpec,
  createYidaoSession,
} from '../../src/engine/yidaoKernel.js';
import {
  createCreatorProfile,
  createSimWorld,
  advanceWorldClock,
} from '../../src/engine/worldSimCore.js';
import { enterWorldAsInvader } from '../../src/engine/invaderLife.js';
import {
  SIM_CREATOR_STRATEGIES,
  SIM_EXPLORER_ARCHETYPE_IDS,
  buildSimBotConfig,
  runSimExplorerLoop,
} from '../../src/engine/simBots.js';
import { createRng } from '../../src/engine/yidaoKernel.js';
import {
  getState,
  notify,
  closeDrawer,
  setCodexTab,
  resetAllState,
  startNewCreatorCycle,
  showToast,
  fmtYearShort,
  escHtml,
} from './state.js';
import { openYidaoBattleModal } from './yidaoModal.js';

const FAKE_TELL_OPTIONS = [
  { id: 'heavy', label: '假装重击' },
  { id: 'shield', label: '假装起盾' },
  { id: 'control', label: '假装控制' },
  { id: 'heal', label: '假装回血' },
];

function renderAssetsDrawer(st) {
  const c = st.creator;
  const cap = c.harvestAuthority?.weeklyKarmaCap ?? 440;
  const used = c.weeklyKarmaHarvested || 0;
  const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));

  const renderResList = (keys, rare) => keys.map((k) => {
    const meta = RESOURCE_META[k];
    return `
      <div class="res-row ${rare ? 'is-rare' : 'is-common'}">
        <span class="tier-seal ${rare ? 't-仙' : 't-玄'}">${rare ? '稀' : '宗'}</span>
        <span class="res-name">${escHtml(meta.name)}</span>
        <b class="res-val">${escHtml(meta.fmt(c.assets[k] || 0))}</b>
      </div>
    `;
  }).join('');

  const monHtml = (c.monument || []).length === 0
    ? '<p class="empty-note">尚未炼化或终结过世界，首界圆满后将永铭于此碑。</p>'
    : c.monument.slice(0, 12).map((m) => `
        <div class="mon-row is-${m.outcome}">
          <div class="mon-top">
            <b>${escHtml(m.worldName)}</b>
            <span>${m.outcome === 'extracted' ? `炼化道果 +${m.daoFruitGain}` : `遭「${escHtml(m.plunderedBy || '域外客')}」破核`}</span>
          </div>
          <div class="mon-meta">
            <span>历 ${escHtml(fmtYearShort(m.yearsEvolved))} · 净利 ${m.creatorNetProfitYi >= 0 ? '+' : ''}${m.creatorNetProfitYi} 亿</span>
            <span>轮回点 +${m.karmaAwarded || 0}</span>
          </div>
        </div>
      `).join('');

  return `
    <div class="modal-box drawer-box">
      <div class="modal-head">
        <div>
          <h3>超脱家底 · 《永寂界碑》</h3>
          <small>${escHtml(c.title)} · 已造 ${c.stats.created} / 炼化 ${c.stats.extracted} / 失守 ${c.stats.plundered}</small>
        </div>
        <button type="button" class="mini" data-close-drawer>关闭</button>
      </div>
      <div class="modal-body">
        <div class="karma-cap-card">
          <div class="karma-cap-head">
            <span>司命殿本周轮回点收割上限</span>
            <b>${used} / ${cap}</b>
          </div>
          <div class="mhud-track"><i class="mhud-fill is-xp" style="width:${pct}%"></i></div>
        </div>

        <div class="res-group-title">稀缺硬通货（铭刻暗法则唯一货币）</div>
        <div class="res-grid">${renderResList(RARE_RESOURCE_KEYS, true)}</div>

        <div class="res-group-title">大宗库存建材（养界生态 · 填催熟池）</div>
        <div class="res-grid">${renderResList(COMMON_RESOURCE_KEYS, false)}</div>

        ${(c.explorerLedger || []).length > 0 ? `
          <div class="res-group-title">域外分神收支入账记录</div>
          <div class="mon-list">
            ${c.explorerLedger.slice(0, 6).map((item) => `
              <div class="mon-row ${item.netProfitYi >= 0 ? 'is-extracted' : 'is-plundered'}">
                <div class="mon-top">
                  <b>${escHtml(item.worldName)} · ${escHtml(item.mode)}</b>
                  <span>${item.plundered ? '破核全掠 9 项' : item.status === 'dead' ? '分神陨落' : '抽身离界'}</span>
                </div>
                <div class="mon-meta">
                  <span>实带奇珍 ${Number(item.keepLootYi || 0).toFixed(2)}亿 · 黑市 +${Number(item.intelEarnedYi || 0).toFixed(2)}亿</span>
                  <span>净盈亏 ${item.netProfitYi >= 0 ? '+' : ''}${Number(item.netProfitYi || 0).toFixed(2)} 亿</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="res-group-title">《永寂界碑》历代世界铭刻</div>
        <div class="mon-list">${monHtml}</div>
      </div>
    </div>
  `;
}

function renderCodexVerifyTab(st) {
  const rep = st.simReport;
  const gates = rep?.gates || {};
  const gateKeys = Object.keys(gates);
  const passCount = gateKeys.filter((k) => gates[k]).length;

  const dc = st.duelConfig;
  const styleChips = (sideKey, curVal) => COMBAT_STYLES.map((s) => `
    <button type="button" class="pick-chip sm-chip ${curVal === s.id ? 'is-active' : ''}" data-duel-style="${sideKey}:${s.id}">
      ${escHtml(s.name)}
    </button>
  `).join('');

  const live = st.liveSimSummary;

  return `
    <div class="codex-verify">
      <div class="verify-card">
        <div class="gen-subhead">
          <span>弈道盘 1v1 切磋试招</span>
          <small>即开即打 · 验证 4 招与临场拆招</small>
        </div>
        <div class="duel-pick-lbl">我方流派</div>
        <div class="chip-wrap">${styleChips('styleA', dc.styleA)}</div>
        <div class="duel-pick-lbl">敌方流派</div>
        <div class="chip-wrap">${styleChips('styleB', dc.styleB)}</div>
        <button type="button" class="btn btn-primary full-w" id="btn-launch-duel">开盘切磋（手打弈道盘）</button>
      </div>

      <div class="verify-card">
        <div class="gen-subhead">
          <span>引擎数据校验沙盘（${passCount}/${gateKeys.length || 16} 门禁）</span>
          <small>${rep?.ruleVersion || 'world-sim-v5'}</small>
        </div>
        ${rep ? `
          <div class="gate-summary-grid">
            <div><span>2000 场镜像胜率</span><b>${rep.yidao.mirrorWinRateA}%</b></div>
            <div><span>10 法则极差</span><b>${rep.yidao.lawSpread}%</b></div>
            <div><span>600 场总守界率</span><b>${rep.worldSim.overallDefendRate}%</b></div>
            <div><span>均衡钓鱼 ROI</span><b>+${rep.worldSim.strategySummary.balanced_sim_creator.roiPct}%</b></div>
            <div><span>推理劫主 ROI</span><b>+${rep.worldSim.archetypeSummary.detective_raider.roiPct}%</b></div>
            <div><span>莽夫 / 贪客</span><b>${rep.worldSim.archetypeSummary.reckless_raider.roiPct}% / ${rep.worldSim.archetypeSummary.greedy_looter.roiPct}%</b></div>
          </div>
        ` : '<p class="empty-note">正在读取校验数据…</p>'}
        <button type="button" class="mini full-w" id="btn-run-live-sim">现场实跑 24 局活世界演化抽检</button>
        ${live ? `
          <p class="live-sim-out">
            实时抽检 ${live.games} 局（耗时 ${live.ms}ms）：均衡守界 <b>${live.balDef}%</b>（均净利 ${live.balProfit} 亿）｜豪赌裸奔守界 <b>${live.greedyDef}%</b>（均净利 ${live.greedyProfit} 亿）
          </p>
        ` : ''}
      </div>
    </div>
  `;
}

function renderCodexDrawer(st) {
  const tab = st.codexTab || 'laws';
  let body = '';

  if (tab === 'laws') {
    body = `
      <p class="codex-intro">逆天暗法则<b>严格 0 仙晶</b>、纯耗稀缺硬通货铭刻；写入后将在万载封门演化中真实扭曲宗门与修士命运，并留下茶馆传闻与反利用破法。</p>
      <div class="codex-list">
        ${WORLD_DARK_LAWS.map((lw) => {
          const c = getDarkLawCost(lw.id, 'tier1');
          return `
            <div class="codex-card">
              <div class="codex-card-head">
                <b>${escHtml(lw.name)}</b>
                <small>基础耗：${escHtml(formatBundleSummary(c))}</small>
              </div>
              <p><b>世界异变：</b>${escHtml(lw.shortDesc)}</p>
              <p><b>域外天象：</b>${escHtml(lw.omen)}</p>
              <p class="codex-counter"><b>破律绝招 · ${escHtml(lw.counterName)}：</b>${escHtml(lw.counterDesc)}</p>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (tab === 'ecology') {
    body = `
      <div class="res-group-title">四大世界生态（仅耗大宗库存，0 稀缺）</div>
      <div class="codex-list">
        ${WORLD_ECOLOGIES.map((e) => `
          <div class="codex-card">
            <div class="codex-card-head"><b>${escHtml(e.name)}</b><small>炼界加成 +${Math.round((e.yieldBonus || 0) * 100)}%</small></div>
            <p>${escHtml(e.tagline)}</p>
            <p class="codex-omen">界外天象：${escHtml(e.omen)}</p>
          </div>
        `).join('')}
      </div>
      <div class="res-group-title">六大相连山河疆域</div>
      <div class="codex-list">
        ${REGIONS.map((r) => `
          <div class="codex-card">
            <div class="codex-card-head"><b>${escHtml(r.name)}</b><small>特产：${escHtml(r.specialty)} · 灵气 ${r.baseAura}</small></div>
            <p>${escHtml(r.flavor)}</p>
          </div>
        `).join('')}
      </div>
    `;
  } else if (tab === 'guide') {
    body = `
      <div class="codex-list">
        <div class="codex-card">
          <div class="codex-card-head"><b>一、造物主 · 演世炼界</b></div>
          <p>择定封门时长、投入厚薄、基础生态与暗法则后开界。封门期内六大宗门自主征伐、活修士生老病死破境，演化出巅峰老祖镇守界心。</p>
          <p>界门洞开后外敌降临：可点选疆域对闯入者降真假雷劫、赐法老祖或亲派天道化身截杀；守满倒计时后亲手点【立即炼界萃取】，整界坍缩凝作世界道果！</p>
        </div>
        <div class="codex-card">
          <div class="codex-card-head"><b>二、域外客 · 降生修仙</b></div>
          <p>持【破核劫令】可一路游历听茶馆史传、向活人套话识破暗律并悟出反制绝招，拜宗苦修破境、斩杀镇守老祖削界心护盾，最终直捣界心夺走 100% 催熟池。</p>
          <p>持【游侠行令】押金极轻，专采山河奇珍并将探明的情报挂上黑市卖给后来者，见好就收抽身离界！</p>
        </div>
        <div class="codex-card">
          <div class="codex-card-head"><b>三、弈道盘 · 四招逐合斗法</b></div>
          <p>双方各排 4 招循环（对手 1/3 招初始明牌，暗招打出自动翻开）。每合观敌前兆决定硬挡/破盾/闪避/打断或照原招打，拆招得手 +1 真气，满 3 真气自动释放本派无视护盾绝杀！</p>
        </div>
      </div>
    `;
  } else {
    body = renderCodexVerifyTab(st);
  }

  return `
    <div class="modal-box drawer-box">
      <div class="modal-head">
        <div>
          <h3>造世界图鉴 · 异界生存指南</h3>
          <small>世界生态 · 六大暗法则 · 破律反制全录</small>
        </div>
        <button type="button" class="mini" data-close-drawer>关闭</button>
      </div>
      <div class="tabs codex-tabs">
        <button type="button" class="tab ${tab === 'laws' ? 'is-active' : ''}" data-codex-tab="laws">六大暗法则</button>
        <button type="button" class="tab ${tab === 'ecology' ? 'is-active' : ''}" data-codex-tab="ecology">生态与六域</button>
        <button type="button" class="tab ${tab === 'guide' ? 'is-active' : ''}" data-codex-tab="guide">生存指南</button>
      </div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot codex-foot">
        <button type="button" class="link-quiet ${tab === 'verify' ? 'is-active' : ''}" id="btn-codex-verify">
          ${tab === 'verify' ? '← 返回玩家图鉴' : '弈道切磋与数据校验 ▸'}
        </button>
      </div>
    </div>
  `;
}

function renderAvatarDrawer(st) {
  const isCreator = st.drawer?.payload?.target !== 'explorer';
  const curStyleId = isCreator ? st.draft.avatarStyleId : st.explorerStyleConfig.styleId;
  const curSlots = isCreator ? st.draft.avatarSlots : st.explorerStyleConfig.slots;
  const curFeint = isCreator ? st.draft.avatarFeintSlot : st.explorerStyleConfig.feintSlot;
  const curTell = isCreator ? st.draft.avatarFeintTell : st.explorerStyleConfig.feintTell;

  return `
    <div class="modal-box drawer-box">
      <div class="modal-head">
        <div>
          <h3>${isCreator ? '天道化身 · 4 招打法配置' : '域外分神 · 4 招打法配置'}</h3>
          <small>选 1 流派 + 排 4 招顺序 + 选 1 暗藏杀招（放假前兆诱敌）</small>
        </div>
        <button type="button" class="mini" data-close-drawer>完成</button>
      </div>
      <div class="modal-body">
        <div class="res-group-title">① 择八大化身流派（2 列完整展示）</div>
        <div class="style-grid-2">
          ${COMBAT_STYLES.map((s) => `
            <button type="button" class="style-card ${curStyleId === s.id ? 'is-active' : ''}" data-av-style="${s.id}">
              <b>${escHtml(s.name)}</b>
              <p>${escHtml(s.tagline)}</p>
            </button>
          `).join('')}
        </div>

        <div class="res-group-title">② 排 4 招出招顺序（点击切换该位招式）</div>
        <div class="slot-editor-grid">
          ${curSlots.map((mvId, idx) => {
            const mv = MOVES[mvId] || MOVES.basic;
            return `
              <button type="button" class="slot-edit-btn" data-cycle-slot="${idx}">
                <small>第 ${idx + 1} 招${curFeint === idx ? ' · 藏杀招' : ''}</small>
                <b>${escHtml(mv.name)}</b>
              </button>
            `;
          }).join('')}
        </div>

        <div class="res-group-title">③ 暗藏杀招位与假架势</div>
        <div class="chip-grid cols-5">
          ${[-1, 0, 1, 2, 3].map((i) => `
            <button type="button" class="pick-chip ${curFeint === i ? 'is-active' : ''}" data-av-feint="${i}">
              ${i < 0 ? '不藏' : `第${i + 1}招`}
            </button>
          `).join('')}
        </div>
        ${curFeint >= 0 ? `
          <div class="chip-grid cols-4 mt-6">
            ${FAKE_TELL_OPTIONS.map((opt) => `
              <button type="button" class="pick-chip ${curTell === opt.id ? 'is-active' : ''}" data-av-tell="${opt.id}">
                ${opt.label}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-primary full-w" data-close-drawer>确认这套 4 招打法</button>
      </div>
    </div>
  `;
}

function renderConfirmResetDrawer() {
  return `
    <div class="modal-box confirm-box">
      <div class="modal-head">
        <div>
          <h3>重开全新沙盘</h3>
          <small>将重置当前世界、超脱家底、永寂界碑与域外分神记录</small>
        </div>
      </div>
      <div class="modal-body">
        <p class="confirm-desc">确定要洗去本轮一切演化因果、回到初始超脱家底重新开天辟地吗？</p>
      </div>
      <div class="modal-foot cols-2-foot">
        <button type="button" class="btn" data-close-drawer>暂且留步</button>
        <button type="button" class="btn btn-primary" id="btn-confirm-reset-yes">确认重开</button>
      </div>
    </div>
  `;
}

function renderExtractResultDrawer(st) {
  const world = st.drawer?.payload?.world || st.creatorWorld;
  const res = st.drawer?.payload?.result || world?.result;
  if (!world || !res) return '';
  const isExtracted = res.outcome === 'extracted';

  return `
    <div class="modal-box drawer-box extract-box">
      <div class="modal-head">
        <div>
          <h3>${isExtracted ? '《一界坍缩 · 炼化道果》' : '《界心破碎 · 惨遭掠夺》'}</h3>
          <small>${escHtml(world.name)} · 共演化 ${escHtml(fmtYearShort(world.currentYear))} · 宗门大战 ${world.simStats.sectWars} 场</small>
        </div>
        <button type="button" class="mini" data-close-drawer>关闭</button>
      </div>
      <div class="modal-body">
        <div class="extract-hero ${isExtracted ? 'is-win' : 'is-lose'}">
          <div class="extract-badge">${isExtracted ? `超脱道位 +${res.daoFruitGain} 界道果！` : `被「${escHtml(res.winnerName)}」破核掠走催熟池`}</div>
          <div class="extract-profit">造物主净盈亏：<b>${res.creatorNetProfitYi >= 0 ? '+' : ''}${res.creatorNetProfitYi} 亿</b></div>
          ${isExtracted ? `<small>司命殿轮回点已入账 +${res.karmaAwarded}（本周 ${res.weeklyKarmaUsed}/${res.weeklyKarmaCap}）</small>` : ''}
        </div>

        ${isExtracted && res.extractedBundle ? `
          <div class="res-group-title">9 项催熟回流资源明细</div>
          <p class="panel-block">${escHtml(formatBundleSummary(res.extractedBundle))}</p>
        ` : ''}

        <div class="res-group-title">此界终局史略（已永铭《永寂界碑》）</div>
        <div class="extract-chron">
          ${world.chronicle.slice(-6).reverse().map((c) => `<p>• ${escHtml(c.text)}</p>`).join('')}
        </div>
      </div>
      <div class="modal-foot cols-2-foot">
        <button type="button" class="btn" data-close-drawer>留看此界遗迹</button>
        <button type="button" class="btn btn-primary" id="btn-extract-next-world">另辟下一座世界</button>
      </div>
    </div>
  `;
}

function runQuickLiveSim24() {
  const t0 = Date.now();
  const runStrat = (stratId, count) => {
    const strat = SIM_CREATOR_STRATEGIES[stratId];
    let def = 0;
    let profit = 0;
    for (let i = 0; i < count; i++) {
      const c = createCreatorProfile(`抽检_${stratId}_${i}`);
      const seed = `live-ui-sim-${stratId}-${i}`;
      const rng = createRng(seed);
      const mk = createSimWorld(c, strat.buildOptions('tier1', seed));
      if (!mk.ok) continue;
      const w = mk.world;
      advanceWorldClock(w, c, w.sealHours);
      const archOrder = ['ranger_broker', 'detective_raider', 'reckless_raider', 'greedy_looter', 'stealth_assassin'];
      for (let j = 0; j < archOrder.length; j++) {
        if (w.phase !== 'open') break;
        const cfg = buildSimBotConfig(archOrder[j], j, `${seed}|b|${j}`);
        const en = enterWorldAsInvader(w, cfg);
        if (en.ok) runSimExplorerLoop(w, c, en.explorer, strat, rng);
      }
      if (w.phase !== 'plundered' && w.phase !== 'extracted') advanceWorldClock(w, c, w.totalHours);
      if (w.phase === 'extracted') def += 1;
      profit += w.result?.creatorNetProfitYi || 0;
    }
    return { def: Math.round((def / count) * 100), profit: Number((profit / count).toFixed(1)) };
  };
  const bal = runStrat('balanced_sim_creator', 12);
  const greedy = runStrat('greedy_naked_creator', 12);
  return {
    games: 24,
    ms: Date.now() - t0,
    balDef: bal.def,
    balProfit: bal.profit,
    greedyDef: greedy.def,
    greedyProfit: greedy.profit,
  };
}

export function renderDrawerModal() {
  const host = document.getElementById('drawer-modal');
  if (!host) return;
  const st = getState();
  if (!st.drawer) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }

  host.hidden = false;
  const kind = st.drawer.kind;

  if (kind === 'assets') host.innerHTML = renderAssetsDrawer(st);
  else if (kind === 'codex') host.innerHTML = renderCodexDrawer(st);
  else if (kind === 'avatar') host.innerHTML = renderAvatarDrawer(st);
  else if (kind === 'confirm-reset') host.innerHTML = renderConfirmResetDrawer();
  else if (kind === 'extract-result') host.innerHTML = renderExtractResultDrawer(st);
  else {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }

  // 点击背景关闭（确认重开外）
  host.onclick = (ev) => {
    if (ev.target === host) closeDrawer();
  };

  host.querySelectorAll('[data-close-drawer]').forEach((btn) => {
    btn.addEventListener('click', () => closeDrawer());
  });

  // 图鉴切换
  host.querySelectorAll('[data-codex-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setCodexTab(btn.getAttribute('data-codex-tab')));
  });
  host.querySelector('#btn-codex-verify')?.addEventListener('click', () => {
    setCodexTab(st.codexTab === 'verify' ? 'laws' : 'verify');
  });

  // 弈道切磋与校验
  host.querySelectorAll('[data-duel-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [key, val] = btn.getAttribute('data-duel-style').split(':');
      st.duelConfig[key] = val;
      notify();
    });
  });

  host.querySelector('#btn-launch-duel')?.addEventListener('click', () => {
    const dc = st.duelConfig;
    const sA = COMBAT_STYLE_BY_ID[dc.styleA] || COMBAT_STYLES[0];
    const sB = COMBAT_STYLE_BY_ID[dc.styleB] || COMBAT_STYLES[1];
    const session = createYidaoSession({
      specA: buildFighterSpec({ id: 'me', name: `我方·${sA.name}`, styleId: sA.id, interventions: 3 }),
      specB: buildFighterSpec({ id: 'foe', name: `陪练·${sB.name}`, styleId: sB.id, feintSlot: sB.defaultFeintSlot, feintTell: sB.defaultFeintTell, interventions: 2 }),
      seed: `duel-${Date.now()}`,
      interactive: true,
      keepLog: true,
    });
    closeDrawer();
    openYidaoBattleModal({
      session,
      title: '弈道盘 · 1v1 切磋试招',
      subtitle: `${sA.name} 对决 ${sB.name}`,
      onComplete: (res) => {
        showToast(res.winner === 'A' ? '切磋大胜！' : '惜败，可复盘调整 4 招顺序。', res.winner === 'A' ? 'gold' : 'info');
      },
    });
  });

  host.querySelector('#btn-run-live-sim')?.addEventListener('click', () => {
    st.liveSimSummary = runQuickLiveSim24();
    notify();
    showToast(`实时抽检 24 局完成（${st.liveSimSummary.ms}ms）！`, 'ok');
  });

  // 化身 4 招配置
  const isCreatorTarget = st.drawer?.payload?.target !== 'explorer';
  host.querySelectorAll('[data-av-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-av-style');
      const sObj = COMBAT_STYLE_BY_ID[sid];
      if (!sObj) return;
      if (isCreatorTarget) {
        st.draft.avatarStyleId = sid;
        st.draft.avatarSlots = [...sObj.defaultSlots];
        st.draft.avatarFeintSlot = sObj.defaultFeintSlot;
        st.draft.avatarFeintTell = sObj.defaultFeintTell;
      } else {
        st.explorerStyleConfig.styleId = sid;
        st.explorerStyleConfig.slots = [...sObj.defaultSlots];
        st.explorerStyleConfig.feintSlot = sObj.defaultFeintSlot;
        st.explorerStyleConfig.feintTell = sObj.defaultFeintTell;
      }
      notify();
    });
  });

  host.querySelectorAll('[data-cycle-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-cycle-slot'));
      const slots = isCreatorTarget ? st.draft.avatarSlots : st.explorerStyleConfig.slots;
      const curIdx = SIMPLE_MOVE_IDS.indexOf(slots[idx]);
      slots[idx] = SIMPLE_MOVE_IDS[(curIdx + 1) % SIMPLE_MOVE_IDS.length];
      notify();
    });
  });

  host.querySelectorAll('[data-av-feint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.getAttribute('data-av-feint'));
      if (isCreatorTarget) st.draft.avatarFeintSlot = val;
      else st.explorerStyleConfig.feintSlot = val;
      notify();
    });
  });

  host.querySelectorAll('[data-av-tell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-av-tell');
      if (isCreatorTarget) st.draft.avatarFeintTell = val;
      else st.explorerStyleConfig.feintTell = val;
      notify();
    });
  });

  // 重开二次确认
  host.querySelector('#btn-confirm-reset-yes')?.addEventListener('click', () => {
    resetAllState();
    showToast('已重置全新世界模拟器与超脱家底！', 'ok');
  });

  // 炼界结算后另辟新界
  host.querySelector('#btn-extract-next-world')?.addEventListener('click', () => {
    startNewCreatorCycle();
    showToast('已备好新界卷轴，请再辟天地！', 'ok');
  });
}
