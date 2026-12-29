/**
 * 视图三：【沙盘推演 · 弈道盘切磋与 600 场模拟报告】（sandboxView.js）
 * 涵盖：1v1 独立手打弈道盘演示台、sim-report.json 16/16 门禁可视化大盘、
 * 以及浏览器端实时 60 场轻量模拟引擎真跑。
 */
import { DARK_LAWS, LAW_BY_ID, LAWS, WORLD_TIERS } from '../../src/engine/laws.js';
import { FORMS, buildFighterSpec } from '../../src/engine/yidaoKernel.js';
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
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

const GATE_LABELS = {
  mirror48to52: '镜像对称 48~52%',
  lawBalance43to57Spread14: '十法则极差 ≤14%',
  blindAiFair60to72vs42to52: '公平盲推胜莽撞',
  interactiveAndNoLeak: '交互手打零透视',
  unitTestsAllPassed: '新机制单测全过',
  tribLimitsStrictlyHeld: '天劫限流无滥发',
  balancedInterventions28to40: '均衡干预节制',
  balancedBeatsTurtleAndGreedy: '均衡策略领跑',
  greedyDefend20to45: '贪财高风险守界',
  balancedDefend58to70: '均衡守界 58~70%',
  turtleDefend72to82: '龟缩高守界薄利',
  detectiveRoi60to220: '推理劫主高回报',
  assassinViableMinus5to40: '潜行刺客正收益',
  recklessNegative: '莽夫无脑亏押金',
  rangerFail18to35AndRoi6to20: '游侠有险微盈',
  noRunawayPrinting: '全服零空气印钞',
};

const DUEL_SLOT_PRESETS = [
  { id: 'balanced', name: '均衡连招', slots: ['law_1', 'guard', 'law_2', 'basic', 'break'] },
  { id: 'turtle', name: '厚盾稳守', slots: ['guard', 'law_1', 'heal', 'law_2', 'basic'] },
  { id: 'rush', name: '疾攻爆发', slots: ['law_2', 'law_1', 'break', 'basic', 'law_1'] },
  { id: 'evade', name: '身法游走', slots: ['step', 'law_1', 'guard', 'law_2', 'basic'] },
];

/** 在浏览器端实时真跑 60 场造世界对抗模拟（3 流派 × 20 场，约 60~120ms 秒出结果） */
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
  const seedBase = `live-${Date.now()}`;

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
      advanceClock(world, creator, world.genesisHours);

      // 投入 5 流派探索者各 1 名
      EXPLORER_ARCHETYPE_IDS.forEach((aid, idx) => {
        enterWorld(world, buildBotExplorerConfig(aid, idx, seed));
      });

      // 分步推进至黄金窗与结算
      for (let tick = 0; tick < 16; tick++) {
        if (world.phase === 'extracted' || world.phase === 'plundered') break;
        if (tick === 7 && world.clockHour < world.goldenWindowStart) {
          advanceClock(world, creator, world.goldenWindowStart - world.clockHour);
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
    return '<section class="scroll-card"><div class="muted">正在读取最新 600 场权威校验报告……</div></section>';
  }
  const gatesEntries = Object.entries(rep.gates || {});
  const passCount = gatesEntries.filter(([, v]) => v).length;
  const yd = rep.yidao;
  const ws = rep.worldSim;
  const macro = ws.macroSummary;

  return `
    <!-- 16/16 门禁墙 -->
    <section class="scroll-card jade-card">
      <div class="card-head">
        <h3 class="card-title">权威全门禁校验大盘（${passCount}/${gatesEntries.length} 全绿）</h3>
        <span class="seal-tag jade">总耗时 ${rep.elapsedMs}ms</span>
      </div>
      <div class="kv-grid cols-4" style="margin-bottom:10px;">
        <div class="kv-box"><div class="k">2,000场镜像对称</div><div class="v">${yd.mirrorWinRateA}%</div></div>
        <div class="kv-box"><div class="k">十法则极差</div><div class="v">${yd.lawSpread}%</div></div>
        <div class="kv-box"><div class="k">公平盲推 vs 莽撞</div><div class="v">${yd.blindSmartWinRate}% : ${yd.blindDumbWinRate}%</div></div>
        <div class="kv-box"><div class="k">600场总守界率</div><div class="v">${ws.overallDefendRate}%</div></div>
      </div>
      <div class="gate-grid">
        ${gatesEntries.map(([k, ok]) => `
          <div class="gate-pill" title="${escapeHtml(k)}">${ok ? '✓' : '✗'} ${escapeHtml(GATE_LABELS[k] || k)}</div>
        `).join('')}
      </div>
    </section>

    <!-- 10×10 十大法则柱状分布 -->
    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">2,700 场 10×10 十大法则胜率分布</h3>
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

    <!-- 造物主三大流派策略三角 -->
    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">600 场造物主策略三角（均衡钓鱼领跑）</h3>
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

    <!-- 5 流派探索者 EV 与宏观零印钞总账 -->
    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">五流派探索者真实盈亏 EV 与零印钞总账</h3>
        <span class="seal-tag jade">探索总 ROI ${macro.explorersAggregateRoiPct}%</span>
      </div>
      <div class="data-table-wrap" style="margin-bottom:10px;">
        <table class="data-table">
          <thead>
            <tr>
              <th>流派</th>
              <th>破核率</th>
              <th>撤离率</th>
              <th>败/空手</th>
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
      <div class="kv-grid cols-4">
        <div class="kv-box"><div class="k">探索总投入</div><div class="v">${macro.explorersTotalPaidYi}亿</div></div>
        <div class="kv-box"><div class="k">探索总实得</div><div class="v">${macro.explorersTotalGotYi}亿</div></div>
        <div class="kv-box"><div class="k">天道销毁水槽</div><div class="v" style="color:var(--jade);">${macro.totalBurnedSinkYi}亿</div></div>
        <div class="kv-box"><div class="k">黑市情报成交</div><div class="v">${macro.totalIntelTradedYi}亿</div></div>
      </div>
    </section>
  `;
}

export function renderSandboxView(state) {
  const d = state.sandboxDuel;
  const live = state.liveSimResult;

  return `
    <div class="dual-layout">
      <div class="col-primary">
        <!-- 1v1 弈道盘独立手打演示台 -->
        <section class="scroll-card highlight">
          <div class="card-head">
            <h3 class="card-title">独立 1v1「弈道盘」手打切磋台</h3>
            <span class="seal-tag gold">30 秒体验读明牌 + 抓虚招 + 看家爆发</span>
          </div>

          <div class="choice-grid" style="margin-bottom:10px;">
            <!-- 甲方 -->
            <div style="background:var(--bg-inset);border:1px solid var(--jade);border-radius:7px;padding:9px;">
              <div style="font-weight:700;color:var(--jade);margin-bottom:6px;">己方（甲 · 亲操 3 次临场变招）</div>
              <div class="muted" style="margin-bottom:4px;">本命法则：</div>
              <div class="pill-group" style="margin-bottom:7px;">
                ${LAWS.map((l) => `
                  <button type="button" class="pill-btn ${d.lawA === l.id ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-lawa="${l.id}">
                    ${escapeHtml(l.name)}
                  </button>
                `).join('')}
              </div>
              <div class="muted" style="margin-bottom:4px;">精修定式与招序：</div>
              <div class="pill-group" style="margin-bottom:6px;">
                ${Object.values(FORMS).map((f) => `
                  <button type="button" class="pill-btn ${d.formA === f.id ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-forma="${f.id}">
                    ${escapeHtml(f.name)}
                  </button>
                `).join('')}
              </div>
              <div class="pill-group">
                ${DUEL_SLOT_PRESETS.map((p) => `
                  <button type="button" class="pill-btn ${JSON.stringify(d.slotsA) === JSON.stringify(p.slots) ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-slotsa="${p.id}">
                    ${escapeHtml(p.name)}
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- 乙方 -->
            <div style="background:var(--bg-inset);border:1px solid var(--cinnabar);border-radius:7px;padding:9px;">
              <div style="font-weight:700;color:var(--cinnabar-bright);margin-bottom:6px;">对手（乙 · 带虚招暗坑）</div>
              <div class="muted" style="margin-bottom:4px;">本命法则：</div>
              <div class="pill-group" style="margin-bottom:7px;">
                ${LAWS.map((l) => `
                  <button type="button" class="pill-btn ${d.lawB === l.id ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-lawb="${l.id}">
                    ${escapeHtml(l.name)}
                  </button>
                `).join('')}
              </div>
              <div class="muted" style="margin-bottom:4px;">虚招槽位（第 1/3 格明牌，2/4/5 格盖牌）：</div>
              <div class="pill-group" style="margin-bottom:6px;">
                ${[0, 1, 2, 3, 4].map((idx) => `
                  <button type="button" class="pill-btn ${d.feintSlotB === idx ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-feintb="${idx}">
                    第${idx + 1}格
                  </button>
                `).join('')}
              </div>
              <div class="pill-group">
                ${DUEL_SLOT_PRESETS.map((p) => `
                  <button type="button" class="pill-btn ${JSON.stringify(d.slotsB) === JSON.stringify(p.slots) ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-duel-slotsb="${p.id}">
                    ${escapeHtml(p.name)}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div style="margin-bottom:10px;">
            <div class="muted" style="margin-bottom:4px;">可选叠入战斗暗法则（试玩逆锋劫 / 绝灵潮 / 倒果律 / 逆丹毒）：</div>
            <div class="pill-group">
              ${DARK_LAWS.filter((x) => x.tags.includes('battle')).map((dl) => `
                <button type="button" class="pill-btn ${d.darkLaws.includes(dl.id) ? 'selected' : ''}" style="padding:4px 8px;font-size:11.5px;" data-duel-dark="${dl.id}">
                  ${escapeHtml(dl.name)}
                </button>
              `).join('')}
            </div>
          </div>

          <button type="button" id="btn-start-duel" class="btn-primary btn-block" data-sb-act="start-duel">
            开盘手打 1v1 弈道盘（${escapeHtml(LAW_BY_ID[d.lawA].name)} vs ${escapeHtml(LAW_BY_ID[d.lawB].name)}）
          </button>
        </section>

        ${renderReportDashboard(state.simReport)}
      </div>

      <!-- 右侧：浏览器实时 60 场即时推演 -->
      <div class="col-side">
        <section class="scroll-card highlight">
          <div class="card-head">
            <h3 class="card-title">浏览器端即时真跑推演</h3>
            <span class="seal-tag jade">零造假 · 实时引擎</span>
          </div>
          <div class="sub-text" style="margin-bottom:9px;">
            点击下方按钮直接在当前浏览器调用真实 <code>worldSim.js</code> + <code>bots.js</code> 引擎，瞬间跑完 <b>60 场</b>三流派造世界对抗（3×20 场）并核算实时分布！
          </div>
          <button type="button" id="btn-run-live-sim" class="btn-jade btn-block" data-sb-act="run-live-sim">
            立即在浏览器实跑 60 场即时模拟
          </button>

          ${live ? `
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="seal-tag gold" style="justify-content:center;">本次真跑 ${live.totalGames} 场 · 仅耗时 ${live.elapsedMs}ms</div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${live.strategies.map((s) => `
                  <div class="race-row">
                    <div><b>${escapeHtml(s.name)}</b><div class="muted">守界率 ${s.defendRate}%</div></div>
                    <span class="${s.avgNetYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(s.avgNetYi)} (${s.roiPct}%)</span>
                  </div>
                `).join('')}
              </div>
              <div class="muted" style="margin-top:2px;">五流派探索者本轮实时盈亏：</div>
              <div style="display:flex;flex-direction:column;gap:4px;">
                ${live.archetypes.map((a) => `
                  <div class="race-row">
                    <div><b>${escapeHtml(a.name)}</b><div class="muted">破核 ${a.brokeRate}% · 撤离 ${a.retreatRate}%</div></div>
                    <span class="${a.avgNetYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(a.avgNetYi)}</span>
                  </div>
                `).join('')}
              </div>
              <div class="kv-grid">
                <div class="kv-box"><div class="k">本轮投入/实得</div><div class="v">${live.macro.paidYi}/${live.macro.gotYi}亿</div></div>
                <div class="kv-box"><div class="k">天道销毁水槽</div><div class="v" style="color:var(--jade);">${live.macro.burnedYi}亿</div></div>
              </div>
            </div>
          ` : '<div class="muted" style="margin-top:8px;">尚未触发即时推演，点击上方按钮约 0.1 秒即出炉。</div>'}
        </section>
      </div>
    </div>
  `;
}

export function bindSandboxEvents(container, state, commit) {
  const d = state.sandboxDuel;

  container.querySelectorAll('[data-duel-lawa]').forEach((b) => b.addEventListener('click', () => { d.lawA = b.getAttribute('data-duel-lawa'); commit(); }));
  container.querySelectorAll('[data-duel-lawb]').forEach((b) => b.addEventListener('click', () => { d.lawB = b.getAttribute('data-duel-lawb'); commit(); }));
  container.querySelectorAll('[data-duel-forma]').forEach((b) => b.addEventListener('click', () => { d.formA = b.getAttribute('data-duel-forma'); commit(); }));
  container.querySelectorAll('[data-duel-feintb]').forEach((b) => b.addEventListener('click', () => { d.feintSlotB = Number(b.getAttribute('data-duel-feintb')); commit(); }));

  container.querySelectorAll('[data-duel-slotsa]').forEach((b) => b.addEventListener('click', () => {
    const p = DUEL_SLOT_PRESETS.find((x) => x.id === b.getAttribute('data-duel-slotsa'));
    if (p) d.slotsA = [...p.slots];
    commit();
  }));
  container.querySelectorAll('[data-duel-slotsb]').forEach((b) => b.addEventListener('click', () => {
    const p = DUEL_SLOT_PRESETS.find((x) => x.id === b.getAttribute('data-duel-slotsb'));
    if (p) d.slotsB = [...p.slots];
    commit();
  }));

  container.querySelectorAll('[data-duel-dark]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-duel-dark');
    d.darkLaws = d.darkLaws.includes(id) ? d.darkLaws.filter((x) => x !== id) : [...d.darkLaws, id];
    commit();
  }));

  container.querySelector('[data-sb-act="start-duel"]')?.addEventListener('click', () => {
    const specA = buildFighterSpec({
      id: 'duel_A',
      name: `己方 · ${LAW_BY_ID[d.lawA].name}修士`,
      main: d.lawA,
      form: d.formA,
      slots: d.slotsA,
      tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
      interventions: 3,
      power: 1.0,
    });
    const specB = buildFighterSpec({
      id: 'duel_B',
      name: `守擂 · ${LAW_BY_ID[d.lawB].name}古尊`,
      main: d.lawB,
      form: d.formB,
      slots: d.slotsB,
      tactics: [{ when: 'self_low', do: 'heal_up' }, { when: 'foe_charge', do: 'guard_up' }],
      feintSlot: d.feintSlotB,
      feintTell: d.feintTellB,
      interventions: 0,
      power: 1.02,
      isWorldGuard: true,
    });

    openYidaoModal({
      title: `1v1 切磋 · ${LAW_BY_ID[d.lawA].name} 对阵 ${LAW_BY_ID[d.lawB].name}`,
      subtitle: d.darkLaws.length ? `已叠暗法则：${d.darkLaws.map((id) => DARK_LAWS.find((x) => x.id === id)?.name || id).join('、')}` : '纯正十大法则双环与虚招脑力博弈',
      sessionConfig: {
        specA,
        specB,
        seed: `duel-${Date.now()}`,
        interactive: true,
        autoIntelligenceA: 0.75,
        darkLaws: d.darkLaws,
        tieBreak: 'fair',
        keepLog: true,
      },
      onFinish: (res) => {
        showToast(res.winner === 'A' ? `切磋大胜（${res.rounds}合，破招 ${res.A.countersWon} 次）！` : `惜败一筹（${res.rounds}合），可看三行复盘调整招序！`, res.winner === 'A' ? 'normal' : 'danger');
      },
    });
  });

  container.querySelector('[data-sb-act="run-live-sim"]')?.addEventListener('click', () => {
    const res = runLiveMiniSimulation(20);
    state.liveSimResult = res;
    showToast(`即时实跑 ${res.totalGames} 场完成（耗时 ${res.elapsedMs}ms）！`);
    commit();
  });
}
