/**
 * 视图三：【沙盘推演 · 4 招弈道盘切磋与 16/16 全绿门禁大盘】（sandboxView.js）
 * - 1v1 极简 4 招弈道盘单挑演示（复用全局手打弈道盘弹窗）
 * - sim-report.json 16/16 全绿硬门禁大盘 + 10 法则分布 + 600 场策略三角与五流派 EV
 * - 浏览器内 60 场即时真实模拟（严格适配 v3 封门时长与 48 事件卡驱动）
 */
import {
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  DARK_LAWS,
  WORLD_TIERS,
} from '../../src/engine/laws.js';
import { buildFighterSpec } from '../../src/engine/yidaoKernel.js';
import {
  advanceClock,
  applyGenesisChoice,
  buyIntelListing,
  createCreatorProfile,
  createWorld,
  creatorIntervene,
  enterWorld,
  postIntelListing,
  stepExplorer,
} from '../../src/engine/worldSim.js';
import {
  CREATOR_STRATEGIES,
  CREATOR_STRATEGY_IDS,
  EXPLORER_ARCHETYPES,
  EXPLORER_ARCHETYPE_IDS,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../../src/engine/bots.js';
import {
  TELL_KIND_LABEL,
  escapeHtml,
  fmtSignedYi,
  fmtYi,
  moveDisplayName,
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

const GATE_LABELS = {
  mirror48to52: '镜像对称 48~52%',
  lawBalance43to57Spread14: '十法则极差 ≤14%',
  blindAiFair60to72vs42to52: '公平盲推胜莽撞',
  interactiveAndNoLeak: '交互手打零透视',
  unitTestsAllPassed: 'v3 核心单测全过',
  tribLimitsStrictlyHeld: '天劫限流无滥发',
  balancedBeatsTurtleAndGreedy: '均衡钓鱼领跑全场',
  turtleProfitableAndGreedyLoses: '薄投稳盈 · 豪赌裸奔亏',
  balancedDefend55to72: '均衡守界 55~72%',
  turtleDefend68to86: '薄投守界 68~86%',
  greedyDefend15to48: '豪赌裸奔高风险',
  detectivePositiveRoi: '推理破律高回报',
  assassinPositiveRoi: '潜行刺客正收益',
  recklessAndGreedyLose: '莽夫与贪财亏押金',
  rangerRiskySmallProfit: '游侠有险微盈',
  noRunawayPrinting: '全服零空气印钞',
};

const DUEL_SLOT_PRESETS = [
  { id: 'balanced', name: '攻守均衡 4 招', slots: ['guard', 'law_2', 'basic', 'break'] },
  { id: 'rush', name: '破盾强攻 4 招', slots: ['break', 'law_2', 'basic', 'guard'] },
  { id: 'burst', name: '起手绝招 4 招', slots: ['law_2', 'basic', 'break', 'guard'] },
  { id: 'counter', name: '稳守反击 4 招', slots: ['guard', 'basic', 'law_2', 'break'] },
];

/** 浏览器端实时真跑 60 场 v3 造世界模拟（3 流派 × 20 场） */
function runLiveMiniSimulation(gamesPerStrategy = 20) {
  const t0 = performance.now();
  const byStrat = {};
  const byArch = {};
  for (const sid of CREATOR_STRATEGY_IDS) {
    byStrat[sid] = { name: CREATOR_STRATEGIES[sid].name, games: 0, defended: 0, netSum: 0, spentSum: 0 };
  }
  for (const aid of EXPLORER_ARCHETYPE_IDS) {
    byArch[aid] = { name: EXPLORER_ARCHETYPES[aid].name, runs: 0, broke: 0, retreated: 0, netSum: 0, paidSum: 0 };
  }

  let totalPaid = 0;
  let totalGot = 0;
  let totalBurned = 0;
  const seedBase = `live-v3-${Date.now()}`;

  for (const sid of CREATOR_STRATEGY_IDS) {
    const strat = CREATOR_STRATEGIES[sid];
    for (let g = 0; g < gamesPerStrategy; g++) {
      const tier = WORLD_TIERS[g % WORLD_TIERS.length];
      const seed = `${seedBase}|${sid}|${g}`;
      const creator = createCreatorProfile(`推演主_${g}`);
      const opts = strat.buildOptions(tier.id, seed);
      const { ok, world } = createWorld(creator, opts);
      if (!ok) continue;

      strat.genesisChoices.forEach((optId, idx) => applyGenesisChoice(world, idx, optId));
      advanceClock(world, creator, world.sealHours);

      EXPLORER_ARCHETYPE_IDS.forEach((aid, idx) => {
        enterWorld(world, buildBotExplorerConfig(aid, idx, seed));
      });

      for (let tick = 0; tick < 16; tick++) {
        if (world.phase === 'extracted' || world.phase === 'plundered') break;
        if (tick === 11 && world.clockHour < world.openEndHour) {
          advanceClock(world, creator, world.openEndHour - world.clockHour);
        }
        if (world.phase === 'extracted' || world.phase === 'plundered') break;

        const inter = strat.decideIntervention(world);
        if (inter) creatorIntervene(world, inter.kind, inter.targetId, { isFake: inter.isFake });

        for (const exp of world.explorers) {
          if (exp.status !== 'active') continue;
          if ((exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin') && world.intelMarket.length > 0) {
            buyIntelListing(world, exp.id);
          }
          const act = decideExplorerAction(world, exp);
          stepExplorer(world, creator, exp.id, act);
          if (exp.status === 'active' && exp.archetype === 'ranger_broker' && exp.knownLaws.length > 0) {
            for (const lid of exp.knownLaws) {
              if (!exp.postedIntelLaws.includes(lid)) postIntelListing(world, exp.id, lid);
            }
          }
          if (world.phase === 'extracted' || world.phase === 'plundered') break;
        }
      }

      if (world.phase !== 'extracted' && world.phase !== 'plundered') {
        advanceClock(world, creator, world.totalHours - world.clockHour);
      }

      const rec = byStrat[sid];
      rec.games += 1;
      if (world.phase === 'extracted') rec.defended += 1;
      rec.netSum += world.result?.creatorNetProfitYi || 0;
      rec.spentSum += world.totalSpentValueYi;

      totalPaid += world.economyLedger.explorersTotalPaidYi;
      totalGot += world.economyLedger.explorersTotalGotYi;
      totalBurned += world.economyLedger.forfeitedBurnedYi + world.economyLedger.intelTaxBurnedYi + world.economyLedger.retreatTollBurnedYi;

      for (const exp of world.explorers) {
        const a = byArch[exp.archetype];
        if (!a) continue;
        a.runs += 1;
        if (exp.status === 'broke_core') a.broke += 1;
        if (exp.status === 'retreated') a.retreated += 1;
        a.netSum += exp.netProfitYi;
        a.paidSum += exp.ticketPaidYi + exp.intelSpentYi;
      }
    }
  }

  return {
    totalGames: gamesPerStrategy * CREATOR_STRATEGY_IDS.length,
    elapsedMs: Math.round(performance.now() - t0),
    strategies: Object.values(byStrat).map((s) => ({
      name: s.name,
      defendRate: Number(((s.defended / Math.max(1, s.games)) * 100).toFixed(1)),
      avgNetYi: Number((s.netSum / Math.max(1, s.games)).toFixed(2)),
      roiPct: Number(((s.netSum / Math.max(0.01, s.spentSum)) * 100).toFixed(1)),
    })),
    archetypes: Object.values(byArch).map((a) => ({
      name: a.name,
      brokeRate: Number(((a.broke / Math.max(1, a.runs)) * 100).toFixed(1)),
      retreatRate: Number(((a.retreated / Math.max(1, a.runs)) * 100).toFixed(1)),
      avgNetYi: Number((a.netSum / Math.max(1, a.runs)).toFixed(2)),
      roiPct: Number(((a.netSum / Math.max(0.01, a.paidSum)) * 100).toFixed(1)),
    })),
    macro: {
      paidYi: Number(totalPaid.toFixed(1)),
      gotYi: Number(totalGot.toFixed(1)),
      burnedYi: Number(totalBurned.toFixed(1)),
    },
  };
}

function renderReportDashboard(rep) {
  if (!rep) {
    return '<section class="scroll-card"><div class="muted">正在读取最新 v3 全量 600 场权威校验报告……</div></section>';
  }
  const gatesEntries = Object.entries(rep.gates || {});
  const passCount = gatesEntries.filter(([, v]) => v).length;
  const yd = rep.yidao;
  const ws = rep.worldSim;
  const macro = ws.macroSummary;

  return `
    <section class="scroll-card jade-card">
      <div class="card-head">
        <div>
          <h3 class="card-title">引擎 v3 权威全门禁大盘（${passCount}/${gatesEntries.length} 全绿）</h3>
          <div class="muted">已内置 ${rep.eventDeckCount || 48} 张异界遭遇事件卡 · 零仙晶暗法则 · 全量自动验算耗时 ${rep.elapsedMs}ms</div>
        </div>
        <span class="seal-tag jade">${rep.allGatesPassed ? '全部通过' : '待调优'}</span>
      </div>
      <div class="kv-grid cols-4" style="margin-bottom:10px;">
        <div class="kv-box"><div class="k">2,000场镜像对称</div><div class="v">${yd.mirrorWinRateA}%</div></div>
        <div class="kv-box"><div class="k">十法则极差</div><div class="v">${yd.lawSpread}%</div></div>
        <div class="kv-box"><div class="k">公平盲推 vs 莽撞</div><div class="v">${yd.blindSmartWinRate}% : ${yd.blindDumbWinRate}%</div></div>
        <div class="kv-box"><div class="k">600场总守界率</div><div class="v">${ws.overallDefendRate}%</div></div>
      </div>
      <div class="gate-grid">
        ${gatesEntries.map(([k, ok]) => `
          <div class="gate-pill ${ok ? '' : 'fail'}" title="${escapeHtml(k)}">${ok ? '✓' : '✗'} ${escapeHtml(GATE_LABELS[k] || k)}</div>
        `).join('')}
      </div>
    </section>

    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">2,700 场 10×10 十大法则胜率平衡</h3>
        <span class="seal-tag gold">双环克制胜率 ${yd.ringCounterWinRate}%</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${(yd.lawRates || []).map((r) => `
          <div class="bar-row">
            <b style="color:var(--text-main);">${escapeHtml(r.name)}</b>
            <div class="bar-track" style="height:10px;">
              <div class="bar-fill ${r.winRate >= 50 ? 'gold' : 'jade'}" style="width:${Math.min(100, r.winRate)}%"></div>
            </div>
            <span style="text-align:right;font-family:var(--font-mono);color:var(--gold-bright);">${r.winRate}%</span>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">600 场造物主策略三角验证</h3>
        <span class="seal-tag gold">3 流派 × 200 场</span>
      </div>
      <div class="choice-grid-3">
        ${Object.values(ws.strategySummary || {}).map((s) => `
          <div class="kv-box" style="padding:10px;">
            <div style="font-family:var(--font-serif);font-weight:700;color:var(--gold-bright);margin-bottom:4px;">${escapeHtml(s.name)}</div>
            <div class="muted">守界率：<b style="color:var(--text-main);">${s.defendRate}%</b> · 均干预 ${s.avgInterventions} 次</div>
            <div class="muted" style="margin-top:2px;">场均净利：<span class="${s.avgNetProfitYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(s.avgNetProfitYi)}</span></div>
            <div class="muted">综合 ROI：<span class="${s.roiPct >= 0 ? 'pos-num' : 'neg-num'}">${s.roiPct >= 0 ? '+' : ''}${s.roiPct}%</span></div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">五流派降临者 EV 与零空气印钞总账</h3>
        <span class="seal-tag jade">全服销毁水槽 ${fmtYi(macro.totalBurnedSinkYi)}</span>
      </div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>流派</th>
              <th>破核率</th>
              <th>撤离率</th>
              <th>陨落/空手</th>
              <th>场均净利</th>
              <th>ROI</th>
            </tr>
          </thead>
          <tbody>
            ${Object.values(ws.archetypeSummary || {}).map((a) => `
              <tr>
                <td><b>${escapeHtml(a.name)}</b></td>
                <td>${a.coreBreakRate}%</td>
                <td>${a.retreatRate}%</td>
                <td>${a.failOrEmptyRate}%</td>
                <td class="${a.avgNetProfitYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(a.avgNetProfitYi)}</td>
                <td class="${a.roiPct >= 0 ? 'pos-num' : 'neg-num'}">${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="muted" style="margin-top:6px;">
        探索总支出 ${fmtYi(macro.explorersTotalPaidYi)} · 总回收 ${fmtYi(macro.explorersTotalGotYi)} · 情报黑市成交 ${fmtYi(macro.totalIntelTradedYi)} · 自然灵气池放出 ${fmtYi(macro.totalNaturalAuraPaidYi)}
      </div>
    </section>
  `;
}

export function renderSandboxView(state) {
  const duel = state.sandboxDuel;
  const stA = COMBAT_STYLE_BY_ID[duel.styleA] || COMBAT_STYLES[0];
  const stB = COMBAT_STYLE_BY_ID[duel.styleB] || COMBAT_STYLES[1];
  const live = state.liveSimResult;

  return `
    <div class="dual-layout equal">
      <!-- 左栏：极简 4 招弈道盘 1v1 独立单挑台 + 浏览器内 60 场即时真跑 -->
      <div class="col-stack">
        <section class="scroll-card gold-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">极简 4 招「弈道盘」1v1 单挑演示台</h2>
              <div class="muted">选定双方打法与 4 招顺序，立刻弹出可视化手打弈道盘体验读招与拆招！</div>
            </div>
            <span class="seal-tag gold">4 招循环 · 3 次拆招</span>
          </div>

          <div style="margin-bottom:9px;">
            <div class="muted" style="margin-bottom:5px;">我方打法流派（手打操控）</div>
            <div class="choice-grid-2" style="gap:5px;">
              ${COMBAT_STYLES.map((st) => `
                <button type="button" class="select-card ${duel.styleA === st.id ? 'selected' : ''}" data-duel-a="${st.id}" style="padding:6px 8px;">
                  <span class="sc-title" style="font-size:12px;">${escapeHtml(st.name)}</span>
                  <span class="muted" style="font-size:10px;">${st.defaultSlots.map((m) => moveDisplayName(st.main, m)).join(' → ')}</span>
                </button>
              `).join('')}
            </div>
            <div class="pill-group" style="margin-top:6px;">
              ${DUEL_SLOT_PRESETS.map((pr) => `
                <button type="button" class="tool-chip" data-duel-slots-a="${pr.id}">${escapeHtml(pr.name)}</button>
              `).join('')}
            </div>
          </div>

          <div style="margin-bottom:9px;border-top:1px dashed var(--border);padding-top:9px;">
            <div class="muted" style="margin-bottom:5px;">对手打法流派（第 ${duel.feintSlotB + 1} 招暗藏杀招：${escapeHtml(TELL_KIND_LABEL[duel.feintTellB] || '凝盾守势')}）</div>
            <div class="choice-grid-2" style="gap:5px;">
              ${COMBAT_STYLES.map((st) => `
                <button type="button" class="select-card ${duel.styleB === st.id ? 'selected-cinnabar' : ''}" data-duel-b="${st.id}" style="padding:6px 8px;">
                  <span class="sc-title" style="font-size:12px;">${escapeHtml(st.name)}</span>
                  <span class="muted" style="font-size:10px;">${st.defaultSlots.map((m) => moveDisplayName(st.main, m)).join(' → ')}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="margin-bottom:10px;">
            <div class="muted" style="margin-bottom:4px;">可选叠加测试暗法则（体验斗法中暗法则触发）</div>
            <div class="pill-group">
              ${DARK_LAWS.filter((d) => d.tags.includes('battle')).map((dl) => {
                const on = (duel.darkLaws || []).includes(dl.id);
                return `
                  <button type="button" class="tool-chip" data-duel-law="${dl.id}" style="${on ? 'border-color:var(--cinnabar-bright);color:var(--cinnabar-bright);background:var(--cinnabar-soft);' : ''}">
                    ${on ? '✓ ' : ''}${escapeHtml(dl.name)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <button type="button" id="btn-launch-duel" class="btn-primary btn-block">
            开局手打 1v1 弈道盘（${escapeHtml(stA.name)} vs ${escapeHtml(stB.name)}）
          </button>
        </section>

        <!-- 浏览器端实时 60 场模拟 -->
        <section class="scroll-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">浏览器端即时真跑 60 场世界推演</h3>
              <div class="muted">直接调用前端内置的 v3 真引擎现场跑 3 流派 × 20 场完整对局，绝非写死假数据！</div>
            </div>
            <button type="button" id="btn-run-live-sim" class="btn-jade" style="padding:7px 11px;font-size:12.5px;">
              立即现场真跑 60 场
            </button>
          </div>

          ${live ? `
            <div class="muted" style="margin-bottom:7px;">
              刚跑完 <b>${live.totalGames} 场</b>完整世界演化（耗时 <b>${live.elapsedMs}ms</b>）· 探索支出 ${fmtYi(live.macro.paidYi)} · 回收 ${fmtYi(live.macro.gotYi)} · 水槽销毁 ${fmtYi(live.macro.burnedYi)}
            </div>
            <div class="data-table-wrap" style="margin-bottom:8px;">
              <table class="data-table">
                <thead><tr><th>造物主流派</th><th>守界率</th><th>场均净利</th><th>ROI</th></tr></thead>
                <tbody>
                  ${live.strategies.map((s) => `
                    <tr>
                      <td><b>${escapeHtml(s.name)}</b></td>
                      <td>${s.defendRate}%</td>
                      <td class="${s.avgNetYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(s.avgNetYi)}</td>
                      <td class="${s.roiPct >= 0 ? 'pos-num' : 'neg-num'}">${s.roiPct >= 0 ? '+' : ''}${s.roiPct}%</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>降临者流派</th><th>破核率</th><th>撤离率</th><th>场均净利</th><th>ROI</th></tr></thead>
                <tbody>
                  ${live.archetypes.map((a) => `
                    <tr>
                      <td><b>${escapeHtml(a.name)}</b></td>
                      <td>${a.brokeRate}%</td>
                      <td>${a.retreatRate}%</td>
                      <td class="${a.avgNetYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(a.avgNetYi)}</td>
                      <td class="${a.roiPct >= 0 ? 'pos-num' : 'neg-num'}">${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<div class="muted">点击右上「立即现场真跑 60 场」，约 100 毫秒内现场输出造物主与五流派降临者的真实收益分布！</div>'}
        </section>
      </div>

      <!-- 右栏：sim-report.json 16/16 全绿权威门禁大盘 -->
      <div class="col-stack">
        ${renderReportDashboard(state.simReport)}
      </div>
    </div>
  `;
}

export function bindSandboxEvents(container, state, commit) {
  const duel = state.sandboxDuel;

  container.querySelectorAll('[data-duel-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-duel-a');
      const st = COMBAT_STYLE_BY_ID[sid];
      if (!st) return;
      duel.styleA = st.id;
      duel.slotsA = [...st.defaultSlots];
      commit();
    });
  });

  container.querySelectorAll('[data-duel-slots-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-duel-slots-a');
      const pr = DUEL_SLOT_PRESETS.find((x) => x.id === pid);
      if (pr) {
        duel.slotsA = [...pr.slots];
        showToast(`我方 4 招已切换为「${pr.name}」`);
        commit();
      }
    });
  });

  container.querySelectorAll('[data-duel-b]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-duel-b');
      const st = COMBAT_STYLE_BY_ID[sid];
      if (!st) return;
      duel.styleB = st.id;
      duel.slotsB = [...st.defaultSlots];
      duel.feintSlotB = st.defaultFeintSlot;
      duel.feintTellB = st.defaultFeintTell;
      commit();
    });
  });

  container.querySelectorAll('[data-duel-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-duel-law');
      const list = [...(duel.darkLaws || [])];
      const idx = list.indexOf(id);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(id);
      duel.darkLaws = list;
      commit();
    });
  });

  container.querySelector('#btn-launch-duel')?.addEventListener('click', () => {
    const stA = COMBAT_STYLE_BY_ID[duel.styleA] || COMBAT_STYLES[0];
    const stB = COMBAT_STYLE_BY_ID[duel.styleB] || COMBAT_STYLES[1];
    const specA = buildFighterSpec({
      id: 'sandbox_a',
      name: `我方 · ${stA.name}`,
      styleId: stA.id,
      slots: duel.slotsA,
      power: 1.0,
      interventions: 3,
      isWorldGuard: false,
    });
    const specB = buildFighterSpec({
      id: 'sandbox_b',
      name: `对手 · ${stB.name}`,
      styleId: stB.id,
      slots: duel.slotsB,
      feintSlot: duel.feintSlotB,
      feintTell: duel.feintTellB,
      power: 1.0,
      interventions: 2,
      isWorldGuard: true,
    });
    openYidaoModal({
      title: `4 招单挑 · ${stA.name} vs ${stB.name}`,
      subtitle: '公平对称底盘 · 细察对方 4 格招序轨道与架势前兆，巧用 3 次拆招制胜！',
      sessionConfig: {
        specA,
        specB,
        seed: `duel-${Date.now()}`,
        interactive: true,
        autoIntelligenceA: 0.78,
        autoIntelligenceB: 0.58,
        darkLaws: duel.darkLaws || [],
        tieBreak: 'fair',
        keepLog: true,
      },
      onFinish: (res) => {
        showToast(res.winner === 'A' ? `单挑大捷！激战 ${res.rounds} 合击败对手！` : `激战 ${res.rounds} 合惜败一招，可调整 4 招顺序再战！`);
      },
    });
  });

  container.querySelector('#btn-run-live-sim')?.addEventListener('click', () => {
    state.liveSimResult = runLiveMiniSimulation(20);
    showToast(`现场真跑 60 场推演完成（耗时 ${state.liveSimResult.elapsedMs}ms）！`);
    commit();
  });
}
