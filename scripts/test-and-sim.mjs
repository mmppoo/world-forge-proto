/**
 * 修仙世界演化模拟器 + 异界降生修仙 + 弈道盘 全套自动化门禁与 600 场对抗脚本（scripts/test-and-sim.mjs）
 *
 * 自动化硬门禁清单：
 * 1. 弈道盘 2,000 场对称镜像：A 侧胜率 ∈ [48%, 52%]
 * 2. 2,700 场 10×10 十大法则循环赛：全法则胜率 ∈ [43%, 57%]，极差 ≤ 14%
 * 3. 极简 4 招+1 暗招无透视盲推（200 场）：推理 ∈ [60%, 72%] vs 莽撞 ∈ [42%, 52%]
 * 4. 逐回合透明交互斗法校验：第 1 回合绝不跳过、拆招归零后仍逐回合暂停不黑箱跳回合、双方 4 招轨道+蓝量/真气清晰、零 isFeint 泄密、一键自动打完正常
 * 5. 世界模拟器 10 项专项严检：
 *    (1) 6 条暗法则 100% 零仙晶/零星砂/零大宗消耗；4 种基础生态 100% 零稀缺消耗
 *    (2) 封门越久演化仙年越长、本土活人物境界/巅峰老祖战力与收成倍率严格递增（横向 4 档 + 单界逐纪元）
 *    (3) 真实动态演化产出宗门战、领土易主、人物生老病死，始终维持 12~18 位活本土修士与 2~4 位巅峰老祖
 *    (4) 6 条暗法则全部在世界模拟中产生真实文明异变并自动沉淀为可读历史传闻
 *    (5) 降临者零泄密视图 + 靠读历史传闻/踩坑识破暗法则、锁定核心所在域并反制破核（含斩老祖削界心盾）
 *    (6) 造物主上帝之手（封门期点化/灵潮/大劫 + 开放期真假劫云严格限流/赐法老祖/化身截杀）全部生效
 *    (7) 情报黑市防同项重复挂单 + 买家真实获得暗法则/核心域情报
 *    (8) 轮回点周上限 440/周 硬封顶 + 炼界坍缩铭刻《永寂界碑》
 *    (9) 破核掠夺 100% 拿走造物主 9 项催熟池家当 + 封门期/末劫闭门禁入校验
 *    (10) JSON.parse(JSON.stringify(world)) 往返 100% 无损（零 Set）
 * 6. 600 场世界模拟对抗（3 造物主 × 4 档封门时长 × 50 场）：验证造物主策略三角、5 类降临者 EV、限流与零空气印钞！
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  LAW_BY_ID,
  LAW_IDS,
  RING_COUNTER,
  WORLD_TIERS,
  resolveTierInvest,
} from '../src/engine/laws.js';
import {
  SIM_RULE_VERSION,
  REGIONS,
  REGION_IDS,
  WORLD_ECOLOGIES,
  WORLD_ECOLOGY_IDS,
  WORLD_DARK_LAWS,
  WORLD_DARK_LAW_IDS,
  WORLD_DARK_LAW_BY_ID,
  getDarkLawCost,
  getEcologyCost,
} from '../src/engine/worldConfig.js';
import {
  buildFighterSpec,
  createYidaoSession,
  runYidaoFight,
  createRng,
} from '../src/engine/yidaoKernel.js';
import {
  createCreatorProfile,
  createSimWorld,
  simulateEpoch,
  advanceWorldClock,
  getCoreDefenseStatus,
  creatorGodAction,
  extractWorld,
} from '../src/engine/worldSimCore.js';
import {
  getStarMapWorldPreview,
  enterWorldAsInvader,
  getInvaderView,
  cultivate,
  roamAndInvestigate,
  takePill,
  breakDarkLaw,
  interactSectOrNpc,
  travelRegion,
  assaultWorldCore,
  retreatFromWorld,
  postWorldIntel,
  buyWorldIntel,
  settleAiIntelDemand,
  resolveInvaderTribulation,
} from '../src/engine/invaderLife.js';
import {
  SIM_CREATOR_STRATEGIES,
  SIM_CREATOR_STRATEGY_IDS,
  SIM_EXPLORER_ARCHETYPES,
  SIM_EXPLORER_ARCHETYPE_IDS,
  buildSimBotConfig,
  runSimExplorerLoop,
} from '../src/engine/simBots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.resolve(__dirname, '../sim-report.json');

// =========================================================================
// 1. 弈道盘 2,000 场镜像 + 2,700 场十法则循环赛 + 200 场无透视盲推 + 透明逐回合交互校验
// =========================================================================
function runYidaoBenchmarks() {
  const MIRROR_GAMES = 2000;
  const rng = createRng('yidao-mirror-v3');
  const forms = ['base', 'charge', 'breach', 'split'];
  const slotPresets = [
    ['guard', 'law_2', 'basic', 'break'],
    ['break', 'law_2', 'guard', 'basic'],
    ['law_1', 'guard', 'law_2', 'basic', 'break'],
    ['guard', 'law_2', 'basic', 'law_1', 'step'],
  ];

  let winsA = 0;
  let totalRounds = 0;
  for (let i = 0; i < MIRROR_GAMES; i++) {
    const main = LAW_IDS[i % LAW_IDS.length];
    const form = forms[Math.floor(rng() * forms.length)];
    const slots = slotPresets[Math.floor(rng() * slotPresets.length)];
    const specA = buildFighterSpec({ id: 'A', name: '镜像甲', main, form, slots, power: 1.0, interventions: 0 });
    const specB = buildFighterSpec({ id: 'B', name: '镜像乙', main, form, slots, power: 1.0, interventions: 0 });
    const res = runYidaoFight({ specA, specB, seed: `mirror-v3-${i}`, tieBreak: 'fair', keepLog: false });
    if (res.winner === 'A') winsA += 1;
    totalRounds += res.rounds;
  }
  const mirrorWinRateA = Number(((winsA / MIRROR_GAMES) * 100).toFixed(2));
  const mirrorPassed = mirrorWinRateA >= 48.0 && mirrorWinRateA <= 52.0;

  // 10×10 十大法则全量循环赛（45 对 × 60 场 = 2,700 场）
  const rrSlots = ['law_1', 'guard', 'law_2', 'basic', 'break'];
  const rrWins = Object.fromEntries(LAW_IDS.map((id) => [id, { w: 0, n: 0 }]));
  for (let i = 0; i < LAW_IDS.length; i++) {
    for (let j = i + 1; j < LAW_IDS.length; j++) {
      const a = LAW_IDS[i];
      const b = LAW_IDS[j];
      for (let k = 0; k < 60; k++) {
        const r = runYidaoFight({
          specA: buildFighterSpec({ id: 'A', main: a, form: 'base', slots: rrSlots, power: 1.0 }),
          specB: buildFighterSpec({ id: 'B', main: b, form: 'base', slots: rrSlots, power: 1.0 }),
          seed: `rr-${a}-${b}-${k}`,
          tieBreak: 'fair',
          keepLog: false,
        });
        rrWins[a].n += 1;
        rrWins[b].n += 1;
        if (r.winner === 'A') rrWins[a].w += 1;
        else rrWins[b].w += 1;
      }
    }
  }
  const lawRates = LAW_IDS.map((id) => ({
    id,
    name: LAW_BY_ID[id].name,
    winRate: Number(((rrWins[id].w / rrWins[id].n) * 100).toFixed(1)),
  })).sort((x, y) => y.winRate - x.winRate);
  const lawSpread = Number((lawRates[0].winRate - lawRates[lawRates.length - 1].winRate).toFixed(1));
  const lawBalancePassed = lawRates.every((r) => r.winRate >= 43.0 && r.winRate <= 57.0) && lawSpread <= 14.0;

  // 双环克制 360 场校验
  let counterWins = 0;
  const pairs = Object.entries(RING_COUNTER);
  for (let i = 0; i < 360; i++) {
    const [attLaw, defLaw] = pairs[i % pairs.length];
    const r = runYidaoFight({
      specA: buildFighterSpec({ id: 'A', main: attLaw, slots: rrSlots }),
      specB: buildFighterSpec({ id: 'B', main: defLaw, slots: rrSlots }),
      seed: `ring-v3-${i}`,
      tieBreak: 'fair',
      keepLog: false,
    });
    if (r.winner === 'A') counterWins += 1;
  }
  const ringCounterWinRate = Number(((counterWins / 360) * 100).toFixed(1));

  // 极简 4 招+1 暗招无透视盲推 200 场
  let blindSmartWins = 0;
  let blindDumbWins = 0;
  for (let i = 0; i < 200; i++) {
    const fSlot = [0, 1, 2][i % 3];
    const def = buildFighterSpec({
      id: 'D', name: '护界老祖', main: LAW_IDS[i % 10], form: 'split',
      slots: ['guard', 'law_2', 'basic', 'break'],
      tactics: [{ when: 'self_low', do: 'heal_up' }],
      feintSlot: fSlot, feintTell: 'shield', power: 0.990,
    });
    const att = buildFighterSpec({
      id: 'A', name: '域外挑战者', main: LAW_IDS[(i + 3) % 10], form: 'breach',
      slots: ['break', 'law_2', 'basic', 'guard'],
      interventions: 3, power: 1.0,
    });
    const rs = runYidaoFight({ specA: att, specB: def, seed: `blind-v3-${i}`, autoIntelligenceA: 0.88, tieBreak: 'defender', keepLog: false });
    const rd = runYidaoFight({ specA: att, specB: def, seed: `blind-v3-${i}`, autoIntelligenceA: 0.15, tieBreak: 'defender', keepLog: false });
    if (rs.winner === 'A') blindSmartWins += 1;
    if (rd.winner === 'A') blindDumbWins += 1;
  }
  const blindSmartWinRate = Number(((blindSmartWins / 200) * 100).toFixed(1));
  const blindDumbWinRate = Number(((blindDumbWins / 200) * 100).toFixed(1));
  const blindPassed = blindSmartWinRate >= 60.0 && blindSmartWinRate <= 72.0 && blindDumbWinRate >= 42.0 && blindDumbWinRate <= 52.0;

  // 逐回合透明交互严检：第 1 合必停、拆招归零后仍逐回合停绝不黑箱跳回合、双方 4 招轨道+蓝量/真气清晰、零 isFeint 泄漏、一键自动打完正常
  const sess = createYidaoSession({
    specA: buildFighterSpec({ id: 'P', name: '试玩道友', styleId: 'sword_rush', interventions: 1 }),
    specB: buildFighterSpec({ id: 'G', name: '断剑老祖', styleId: 'blood_frenzy', slots: ['basic', 'law_2', 'break', 'guard'], feintSlot: 1, feintTell: 'shield' }),
    seed: 'interactive-v5-transparent',
    interactive: true,
    keepLog: true,
  });
  let st = sess.step();
  const pausedRound1 = Boolean(st.waitingForInput && st.round === 1);
  const dualTracksOk = Boolean(
    Array.isArray(st.prompt?.mySlotsView) && st.prompt.mySlotsView.length === 4 &&
    Array.isArray(st.prompt?.foeSlotsView) && st.prompt.foeSlotsView.length === 4 &&
    typeof st.prompt?.myStats?.mp === 'number' && typeof st.prompt?.foeStats?.mp === 'number' &&
    typeof st.prompt?.myStats?.qi === 'number' && typeof st.prompt?.tell === 'string' && st.prompt.tell.length > 0
  );
  const noLeak = !('isFeint' in (st.prompt || {}));
  // 第 1 回合点照常出招 → 必停在第 2 回合（绝不跳回合！）
  st = sess.decide('keep');
  const pausedRound2 = Boolean(!st.finished && st.waitingForInput && st.round === 2);
  // 第 2 回合消耗唯一 1 次拆招 → 拆招归 0 后第 3 回合仍必须停住，绝不黑箱自动跳完！
  st = sess.decide('counter_guard');
  const pausedAfterZeroInterventions = Boolean(!st.finished && st.waitingForInput && st.round === 3 && st.prompt.interventionsLeft === 0);
  // 模拟真实人类思考超过 budgetMs 后再点「一键自动打完」：绝不得因开窗时间超时提前判胜，必须打到真分生死或第20合！
  const slowSess = createYidaoSession({
    specA: buildFighterSpec({ id: 'P2', name: '慢思道友', styleId: 'sword_rush', interventions: 2 }),
    specB: buildFighterSpec({ id: 'G2', name: '守界老祖', styleId: 'blood_frenzy', slots: ['basic', 'law_2', 'break', 'guard'], feintSlot: 1, feintTell: 'shield' }),
    seed: 'interactive-slow-human-autofinish',
    interactive: true,
    keepLog: true,
    budgetMs: 5,
  });
  slowSess.step();
  slowSess.decide('keep');
  const waitUntil = Date.now() + 20;
  while (Date.now() < waitUntil) { /* 模拟玩家看战报思考 20ms > budgetMs(5ms) */ }
  const slowAutoEnd = slowSess.autoFinish();
  const slowAutoFinishTrueKo = Boolean(
    slowAutoEnd.finished &&
    !slowAutoEnd.budgetExceeded &&
    (slowAutoEnd.A.hp === 0 || slowAutoEnd.B.hp === 0 || slowAutoEnd.rounds >= 20)
  );
  // 再测试普通一键自动打完
  const autoEnd = sess.autoFinish();
  const autoFinishOk = Boolean(
    autoEnd.finished &&
    !autoEnd.budgetExceeded &&
    (autoEnd.A.hp === 0 || autoEnd.B.hp === 0 || autoEnd.rounds >= 20) &&
    autoEnd.review.length === 3 &&
    slowAutoFinishTrueKo
  );
  const interactivePassed = Boolean(pausedRound1 && dualTracksOk && noLeak && pausedRound2 && pausedAfterZeroInterventions && autoFinishOk);

  return {
    mirrorGames: MIRROR_GAMES,
    mirrorWinRateA,
    mirrorAvgRounds: Number((totalRounds / MIRROR_GAMES).toFixed(2)),
    mirrorPassed,
    roundRobinGames: 2700,
    lawRates,
    lawSpread,
    lawBalancePassed,
    ringCounterWinRate,
    blindSmartWinRate,
    blindDumbWinRate,
    blindPassed,
    interactivePassed,
  };
}

// =========================================================================
// 2. 世界模拟器 10 项专项严检
// =========================================================================
function runWorldSimUnitTests() {
  const checks = {};

  // Check 1：6 条暗法则 100% 零仙晶/零星砂/零大宗消耗；4 种生态 100% 零稀缺硬通货
  let darkLawZeroCommon = WORLD_DARK_LAWS.length === 6 && WORLD_ECOLOGIES.length === 4 && REGIONS.length === 6;
  for (const tier of WORLD_TIERS) {
    for (const id of WORLD_DARK_LAW_IDS) {
      const c = getDarkLawCost(id, tier.id);
      for (const ck of COMMON_RESOURCE_KEYS) if ((c[ck] || 0) !== 0) darkLawZeroCommon = false;
      for (const rk of RARE_RESOURCE_KEYS) if (!((c[rk] || 0) > 0)) darkLawZeroCommon = false;
    }
    for (const ecoId of WORLD_ECOLOGY_IDS) {
      const ec = getEcologyCost(ecoId, tier.id);
      for (const rk of RARE_RESOURCE_KEYS) if ((ec[rk] || 0) !== 0) darkLawZeroCommon = false;
      if (!((ec.xianjing || 0) > 0)) darkLawZeroCommon = false;
    }
  }
  checks.check1_darkLawZeroXianjing = darkLawZeroCommon;

  // Check 2：封门越久，模拟器真实演化出的仙年越长、本土活人物巅峰境界与老祖战力严格递增
  const tierSnapshots = [];
  for (const tier of WORLD_TIERS) {
    const c = createCreatorProfile(`封门校验_${tier.id}`);
    const { world } = createSimWorld(c, {
      tierId: tier.id,
      investTierId: 'standard',
      ecologyId: 'lingqi_abundant',
      darkLaws: ['ni_dan'],
      coreRegionId: 'zhongzhou',
      seed: `monotonic-${tier.id}`,
    });
    const earlyPow = world.simStats.peakElderAvgPower;
    advanceWorldClock(world, c, world.sealHours);
    tierSnapshots.push({
      tierId: tier.id,
      years: world.currentYear,
      maxRealmIdx: world.simStats.peakElderMaxRealmIdx,
      avgPeakPower: world.simStats.peakElderAvgPower,
      yieldMult: world.yieldMult,
      grewInSingleWorld: world.simStats.peakElderAvgPower > earlyPow,
    });
  }
  const sealMonotonic =
    tierSnapshots.every((s) => s.grewInSingleWorld) &&
    tierSnapshots[0].years < tierSnapshots[1].years &&
    tierSnapshots[1].years < tierSnapshots[2].years &&
    tierSnapshots[2].years < tierSnapshots[3].years &&
    tierSnapshots[0].maxRealmIdx < tierSnapshots[1].maxRealmIdx &&
    tierSnapshots[1].maxRealmIdx < tierSnapshots[2].maxRealmIdx &&
    tierSnapshots[2].maxRealmIdx < tierSnapshots[3].maxRealmIdx &&
    tierSnapshots[0].avgPeakPower < tierSnapshots[1].avgPeakPower &&
    tierSnapshots[1].avgPeakPower < tierSnapshots[2].avgPeakPower &&
    tierSnapshots[2].avgPeakPower < tierSnapshots[3].avgPeakPower;
  checks.check2_sealTimeStrictlyRaisesRealmsAndPower = Boolean(sealMonotonic);

  // Check 3：真实动态世界演化（宗门战 + 领土易主 + 人物生老病死 + 维持 12~18 活人 + 2~4 巅峰老祖）
  const cDyn = createCreatorProfile('演化主');
  const { world: wDyn } = createSimWorld(cDyn, {
    tierId: 'tier3',
    investTierId: 'standard',
    ecologyId: 'demonic_rise',
    darkLaws: ['ni_dan', 'ni_feng', 'xue_ji'],
    coreRegionId: 'jinyuan',
    seed: 'dyn-evolution-v5',
  });
  let livingBoundsOk = true;
  for (let e = 0; e < wDyn.totalEpochs; e++) {
    simulateEpoch(wDyn);
    const aliveCnt = wDyn.npcs.filter((n) => n.alive).length;
    if (aliveCnt < 12 || aliveCnt > 18) livingBoundsOk = false;
  }
  const peakCount = wDyn.npcs.filter((n) => n.alive && n.isPeakElder).length;
  const totalDeaths = wDyn.simStats.npcsDiedOldAge + wDyn.simStats.npcsDiedWar + wDyn.simStats.npcsDiedDarkLaw;
  checks.check3_dynamicSectsWarsLivingPopAndDeaths = Boolean(
    livingBoundsOk &&
    peakCount >= 2 && peakCount <= 4 &&
    wDyn.simStats.sectWars >= 2 &&
    wDyn.simStats.territoryChanges >= 1 &&
    totalDeaths >= 3 &&
    wDyn.simStats.npcsBorn > 16 &&
    wDyn.simStats.breakthroughs >= 8
  );

  // Check 4：6 条暗法则全部在模拟中真实产生文明异变并产出可读历史传闻
  const cLawA = createCreatorProfile('暗律主甲');
  const { world: wLawA } = createSimWorld(cLawA, {
    tierId: 'tier4',
    investTierId: 'standard',
    ecologyId: 'ancient_ruins',
    darkLaws: ['ni_dan', 'ni_feng', 'zhe_shou', 'xue_ji', 'jue_ling'],
    coreRegionId: 'zhongzhou',
    seed: 'all-laws-a',
  });
  advanceWorldClock(wLawA, cLawA, wLawA.sealHours);

  const cLawB = createCreatorProfile('暗律主乙');
  const { world: wLawB } = createSimWorld(cLawB, {
    tierId: 'tier2',
    investTierId: 'standard',
    ecologyId: 'demonic_rise',
    darkLaws: ['tan_lan', 'ni_dan', 'zhe_shou'],
    coreRegionId: 'ximo',
    seed: 'all-laws-b',
  });
  advanceWorldClock(wLawB, cLawB, wLawB.sealHours);

  const pillMutated = wLawA.sects.some((s) => s.mutatedByLaw === 'ni_dan' && s.name === '枯药魔教');
  const swordMutated = wLawA.sects.some((s) => s.mutatedByLaw === 'ni_feng' && s.name === '残剑守反遗脉');
  const zheShouMut = wLawA.lawTelemetry.zhe_shou.simMutations >= 1;
  const xueJiMut = wLawA.lawTelemetry.xue_ji.simMutations >= 1 && wLawA.bloodAltarCoreShield > 0;
  const jueLingMut = wLawA.lawTelemetry.jue_ling.simMutations >= 1;
  const tanLanMut = wLawB.lawTelemetry.tan_lan.simMutations >= 1;
  const rumorsAllHaveHints =
    ['ni_dan', 'ni_feng', 'zhe_shou', 'xue_ji', 'jue_ling'].every((id) => wLawA.rumors.some((r) => r.hintsLawId === id)) &&
    wLawB.rumors.some((r) => r.hintsLawId === 'tan_lan') &&
    wLawA.rumors.some((r) => r.hintsCoreRegionId === 'zhongzhou');
  checks.check4_all6DarkLawsMutateHistoryAndRumors = Boolean(
    pillMutated && swordMutated && zheShouMut && xueJiMut && jueLingMut && tanLanMut && rumorsAllHaveHints
  );

  // Check 5：降临者严格零泄密视图 + 读传闻/服丹踩坑识破暗法则、反制破律、锁定核心域并削界心盾
  const preview = getStarMapWorldPreview(wLawA);
  const previewNoLeak = !('coreRegionId' in preview) && !('darkLaws' in preview) && preview.externalOmens.length >= 2;
  enterWorldAsInvader(wLawA, { id: 'inv_check', name: '明察真君', entryRegionId: 'nanhuang', styleId: 'karma_reckon' });
  const invView = getInvaderView(wLawA, 'inv_check');
  const viewNoLeak = !('coreRegionId' in invView) && !('darkLaws' in invView);
  // 踩逆丹毒服丹 → 掉血并立刻识破 ni_dan
  const hpBeforePill = wLawA.explorers[0].hpPct;
  const pillRes = takePill(wLawA, cLawA, 'inv_check');
  const niDanCaught = Boolean(pillRes.ok && pillRes.poisoned && wLawA.explorers[0].hpPct < hpBeforePill && wLawA.explorers[0].knownDarkLaws.includes('ni_dan'));
  // 启用「以毒制毒」破律反制后，再调息不再中毒而是安全回血
  breakDarkLaw(wLawA, 'inv_check', 'ni_dan');
  const hpBeforeSafe = wLawA.explorers[0].hpPct;
  const safeRes = takePill(wLawA, cLawA, 'inv_check');
  const niDanCountered = Boolean(safeRes.ok && !safeRes.poisoned && wLawA.explorers[0].hpPct > hpBeforeSafe);
  // 修炼触发折寿速修 → 暴涨修为且猛折寿元并识破 zhe_shou + 校验破境返回新境界名（绝不慢一阶！）
  const ageBeforeCult = wLawA.explorers[0].age;
  const realmBeforeCult = wLawA.explorers[0].realmName;
  const cultRes = cultivate(wLawA, cLawA, 'inv_check');
  const zheShouCaught = Boolean(wLawA.explorers[0].age - ageBeforeCult >= 25 && wLawA.explorers[0].knownDarkLaws.includes('zhe_shou'));
  const breakthroughNewRealmOk = Boolean(
    cultRes.ok &&
    cultRes.brokeCount >= 1 &&
    cultRes.newRealmName === wLawA.explorers[0].realmName &&
    cultRes.newRealmName !== realmBeforeCult
  );
  // 迁徙到核心域游历 → 锁定 coreRegionId
  travelRegion(wLawA, cLawA, 'inv_check', 'zhongzhou');
  roamAndInvestigate(wLawA, cLawA, 'inv_check');
  const coreLocked = wLawA.explorers[0].confirmedCoreRegionId === 'zhongzhou';
  // 反夺血炉削弱界心护盾
  wLawA.explorers[0].knownDarkLaws.push('xue_ji');
  const shieldPre = getCoreDefenseStatus(wLawA).startShieldPct;
  breakDarkLaw(wLawA, 'inv_check', 'xue_ji');
  const shieldPost = getCoreDefenseStatus(wLawA).startShieldPct;
  checks.check5_invaderZeroLeakDiscoverAndCounterplay = Boolean(
    previewNoLeak && viewNoLeak && niDanCaught && niDanCountered && zheShouCaught && breakthroughNewRealmOk && coreLocked && shieldPost < shieldPre
  );

  // Check 6：造物主上帝之手（封门期点化/灵潮/大劫 + 开放期真假劫云限流/赐法老祖/化身截杀 + 浮点1.4容差 + swapSession 0%血死透 + 开放期+0.35回复）
  const cGod = createCreatorProfile('天道主');
  const { world: wGod } = createSimWorld(cGod, {
    tierId: 'tier2',
    investTierId: 'heavy',
    ecologyId: 'sword_flourish',
    darkLaws: ['ni_dan', 'ni_feng', 'xue_ji'],
    coreRegionId: 'zhongzhou',
    seed: 'god-hand-v5',
  });
  wGod.authorityPoints = 4.0;
  const g1 = creatorGodAction(wGod, cGod, { kind: 'bless_npc', npcId: wGod.npcs[0].id });
  const g2 = creatorGodAction(wGod, cGod, { kind: 'aura_surge', regionId: 'zhongzhou' });
  const g3 = creatorGodAction(wGod, cGod, { kind: 'trigger_calamity', regionId: 'beijing' });
  advanceWorldClock(wGod, cGod, wGod.sealHours);
  // 校验开放期 +1h 权柄自然回复 +0.35
  wGod.authorityPoints = 1.0;
  advanceWorldClock(wGod, cGod, 1);
  const openRegen035Ok = Math.abs(wGod.authorityPoints - 1.35) < 1e-6;
  wGod.authorityPoints = 4.0;
  enterWorldAsInvader(wGod, { id: 't1', name: '劫主甲', entryRegionId: 'nanhuang' });
  enterWorldAsInvader(wGod, { id: 't2', name: '劫主乙', entryRegionId: 'ximo' });
  enterWorldAsInvader(wGod, { id: 't3', name: '劫主丙', entryRegionId: 'donghai' });
  const f1 = creatorGodAction(wGod, cGod, { kind: 'trib_fake', targetId: 't1' });
  const rFake = resolveInvaderTribulation(wGod, cGod, 't1', 'temper');
  const tooSoon = creatorGodAction(wGod, cGod, { kind: 'trib_fake', targetId: 't1' });
  wGod.explorers[0].steps += 3;
  const f2 = creatorGodAction(wGod, cGod, { kind: 'trib_fake', targetId: 't1' });
  resolveInvaderTribulation(wGod, cGod, 't1', 'hold');
  wGod.explorers[0].steps += 3;
  const overSingle = creatorGodAction(wGod, cGod, { kind: 'trib_real', targetId: 't1' });
  const overGlobalFake = creatorGodAction(wGod, cGod, { kind: 'trib_fake', targetId: 't2' });
  const elderTarget = wGod.npcs.find((n) => n.alive && n.isPeakElder);
  const blessOpen = creatorGodAction(wGod, cGod, { kind: 'bless_elder', npcId: elderTarget.id });
  const intercept = creatorGodAction(wGod, cGod, { kind: 'avatar_intercept', targetId: 't2' });
  // 浮点精度 1.3999999 仍可发动 1.4 化身截杀 + swapSession(A=造物主42%赢, B=敌0%败) 结算后敌方 status==='dead' 且 hpPct===0 + 造物主拥有 2 次拆招机缘
  wGod.authorityPoints = 1.3999999;
  const forfeitBefore = wGod.economyLedger.forfeitedToCreatorYi;
  const swapIntercept = creatorGodAction(wGod, cGod, { kind: 'avatar_intercept', targetId: 't3', interactive: true });
  const swapStep1 = swapIntercept.ok ? swapIntercept.interactiveSession.step() : null;
  const avatarHas2Counters = Boolean(swapStep1?.prompt?.interventionsLeft === 2);
  const swapFin = swapIntercept.ok
    ? swapIntercept.finalize({
        winner: 'A',
        A: { hpPct: 0.42 },
        B: { hpPct: 0 },
        finalHpPctA: 0.42,
        finalHpPctB: 0,
      })
    : null;
  const t3Exp = wGod.explorers.find((e) => e.id === 't3');
  const swapKillExactOk = Boolean(
    swapIntercept.ok &&
    swapIntercept.swapSession === true &&
    avatarHas2Counters &&
    swapFin?.ok &&
    swapFin.wonByCreator === true &&
    t3Exp?.status === 'dead' &&
    t3Exp?.hpPct === 0 &&
    wGod.economyLedger.forfeitedToCreatorYi > forfeitBefore
  );
  checks.check6_creatorGodHandSealingOpenAndRateLimits = Boolean(
    g1.ok && g2.ok && g3.ok && openRegen035Ok && f1.ok && rFake.ok && rFake.wasFake && rFake.bonus &&
    !tooSoon.ok && f2.ok && !overSingle.ok && !overGlobalFake.ok && wGod.fakeTribUsed === 2 &&
    blessOpen.ok && intercept.ok && swapKillExactOk
  );

  // Check 7：情报黑市防同项重复挂单 + 买家真实获取情报 + 游侠黑市自动撮合成交反馈
  const cMkt = createCreatorProfile('黑市主');
  const { world: wMkt } = createSimWorld(cMkt, {
    tierId: 'tier2', investTierId: 'standard', ecologyId: 'lingqi_abundant', darkLaws: ['ni_dan', 'xue_ji'], coreRegionId: 'donghai', seed: 'mkt-v5',
  });
  advanceWorldClock(wMkt, cMkt, wMkt.sealHours);
  enterWorldAsInvader(wMkt, { id: 'seller', name: '探路游侠', mode: 'ranger', entryRegionId: 'donghai' });
  roamAndInvestigate(wMkt, cMkt, 'seller'); // 在东海感应核心
  const p1 = postWorldIntel(wMkt, 'seller', 'core_region');
  const pDup = postWorldIntel(wMkt, 'seller', 'core_region'); // 重复挂单必拒！
  enterWorldAsInvader(wMkt, { id: 'buyer', name: '后发劫主', mode: 'raider', entryRegionId: 'ximo' });
  const b1 = buyWorldIntel(wMkt, 'buyer', p1.listing?.id);
  // 另测一条暗律挂单由过境 AI 劫主成交买单
  wMkt.explorers[0].knownDarkLaws.push('ni_dan');
  const pLaw = postWorldIntel(wMkt, 'seller', 'law:ni_dan');
  const aiSales = settleAiIntelDemand(wMkt, 'seller', { onRetreat: true });
  checks.check7_intelMarketDedupeAndTransfer = Boolean(
    p1.ok && !pDup.ok && b1.ok && pLaw.ok && aiSales.length === 1 && aiSales[0].gainYi > 0 &&
    wMkt.explorers[1].confirmedCoreRegionId === 'donghai' && wMkt.explorers[0].intelEarnedYi > 0
  );

  // Check 8：司命殿轮回点周上限 440/周 硬封顶 + 《永寂界碑》铭刻完整世界史
  const cCap = createCreatorProfile('司命主', { hallTier: 3, hallName: '司命殿', inSeat: true, weeklyKarmaCap: 440 });
  const initReinc = cCap.assets.reincarnation;
  for (let i = 0; i < 3; i++) {
    const { world: wCap } = createSimWorld(cCap, {
      tierId: 'tier2', investTierId: 'light', ecologyId: 'lingqi_abundant', darkLaws: ['ni_dan'], coreRegionId: 'zhongzhou', seed: `cap-v5-${i}`,
    });
    advanceWorldClock(wCap, cCap, wCap.totalHours);
  }
  const gainedReinc = cCap.assets.reincarnation - initReinc;
  checks.check8_weeklyKarmaCap440AndMonument = Boolean(
    cCap.weeklyKarmaHarvested <= 440 && gainedReinc <= 440 && cCap.daoFruitLevel >= 3 && cCap.monument.length === 3
  );

  // Check 9：破核掠夺 100% 拿走造物主 9 项催熟池家当 + 封门/末劫禁入校验
  const cPlun = createCreatorProfile('被抄主');
  const { world: wPlun } = createSimWorld(cPlun, {
    tierId: 'tier1', investTierId: 'allin', ecologyId: 'lingqi_abundant', darkLaws: [], coreRegionId: 'zhongzhou', seed: 'plun-v5',
  });
  const blockSeal = enterWorldAsInvader(wPlun, { id: 'early' });
  advanceWorldClock(wPlun, cPlun, wPlun.sealHours);
  enterWorldAsInvader(wPlun, { id: 'champ', name: '绝世大帝', entryRegionId: 'zhongzhou', styleId: 'chaos_origin' });
  wPlun.explorers[0].power = 2.2; // 绝对压制确保破核胜利验收 100% 掠夺
  const winCore = assaultWorldCore(wPlun, cPlun, 'champ');
  const got100Pct = Boolean(
    winCore.ok && winCore.won && wPlun.phase === 'plundered' &&
    Object.keys(wPlun.prizePoolBundle).every((k) => winCore.plunderedBundle[k] === wPlun.prizePoolBundle[k])
  );
  // 校验末劫闭门禁入
  const cRush = createCreatorProfile('末劫主');
  const { world: wRush } = createSimWorld(cRush, { tierId: 'tier1', investTierId: 'standard', seed: 'rush-v5' });
  advanceWorldClock(wRush, cRush, wRush.openEndHour);
  const blockRush = enterWorldAsInvader(wRush, { id: 'late' });
  checks.check9_plunder100PctAndPhaseGuards = Boolean(!blockSeal.ok && got100Pct && wRush.phase === 'rush' && !blockRush.ok);

  // Check 10：JSON.parse(JSON.stringify(world)) 往返 100% 无损（零 Set）
  const cJson = createCreatorProfile('序列化主');
  const { world: wJson } = createSimWorld(cJson, {
    tierId: 'tier2', investTierId: 'heavy', ecologyId: 'ancient_ruins', darkLaws: ['ni_dan', 'xue_ji'], coreRegionId: 'beijing', seed: 'json-v5',
  });
  advanceWorldClock(wJson, cJson, wJson.sealHours);
  enterWorldAsInvader(wJson, { id: 'j1', name: '旅者甲', entryRegionId: 'zhongzhou' });
  roamAndInvestigate(wJson, cJson, 'j1');
  const rt = JSON.parse(JSON.stringify(wJson));
  const cultRt = cultivate(rt, cJson, 'j1');
  const travRt = travelRegion(rt, cJson, 'j1', 'beijing');
  const extRt = extractWorld(rt, cJson);
  checks.check10_jsonRoundTripZeroSet = Boolean(
    rt.ruleVersion === SIM_RULE_VERSION && cultRt.ok && travRt.ok && extRt.ok && Array.isArray(rt.explorers[0].visitedRegions)
  );

  checks.allPassed = Object.values(checks).every(Boolean);
  return { checks, tierSnapshots };
}

// =========================================================================
// 3. 600 场世界演化对抗模拟（3 造物主 × 4 档封门时长 × 50 场）
// =========================================================================
function simulateSingleWorld(strategyId, tierId, simIndex) {
  const seed = `wsim-v5-${strategyId}-${tierId}-${simIndex}`;
  const rng = createRng(seed);
  const creator = createCreatorProfile('模拟超脱主');
  const strat = SIM_CREATOR_STRATEGIES[strategyId];
  const opts = strat.buildOptions(tierId, seed);

  const created = createSimWorld(creator, opts);
  if (!created.ok) throw new Error(`建界失败 (${strategyId}/${tierId}): ${created.reason}`);
  const { world } = created;

  // 封门中段施展一次上帝之手，再推进完封门期
  advanceWorldClock(world, creator, world.sealHours * 0.5);
  strat.sealingGodAction(world, creator);
  advanceWorldClock(world, creator, world.sealHours * 0.5);

  // 5 类降临者分 5 波入界修一世仙
  const openSpan = Math.max(2, world.openEndHour - world.sealHours);
  const waveHours = [
    world.sealHours + openSpan * 0.06,
    world.sealHours + openSpan * 0.24,
    world.sealHours + openSpan * 0.44,
    world.sealHours + openSpan * 0.64,
    world.sealHours + openSpan * 0.80,
  ];
  const raiders = ['reckless_raider', 'greedy_looter', 'detective_raider', 'stealth_assassin'];
  const rot = simIndex % raiders.length;
  const ordered = ['ranger_broker', ...raiders.slice(rot), ...raiders.slice(0, rot)];
  const queue = ordered.map((archId, idx) => ({
    enterHour: Number(waveHours[idx].toFixed(2)),
    entered: false,
    config: buildSimBotConfig(archId, idx, seed),
  }));

  while (world.phase !== 'extracted' && world.phase !== 'plundered') {
    if (world.phase === 'open') {
      for (const b of queue) {
        if (!b.entered && world.clockHour >= b.enterHour) {
          const res = enterWorldAsInvader(world, b.config);
          if (res.ok) {
            b.entered = true;
            runSimExplorerLoop(world, creator, res.explorer, strat, rng);
          }
        }
      }
    }
    if (world.phase === 'extracted' || world.phase === 'plundered') break;
    advanceWorldClock(world, creator, 0.5);
  }

  return { world, creator };
}

function runWorldSimulations() {
  const GAMES_PER_CELL = 50; // 3 × 4 × 50 = 600 场
  const byStrategy = {};
  const byTier = {};
  const byArchetype = {};
  const byDarkLaw = {};

  for (const s of SIM_CREATOR_STRATEGY_IDS) {
    byStrategy[s] = { name: SIM_CREATOR_STRATEGIES[s].name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, interventionsSum: 0 };
  }
  for (const t of WORLD_TIERS) {
    byTier[t.id] = { name: t.name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, avgPoolYi: 0, avgWars: 0, avgPeakPower: 0 };
  }
  for (const a of SIM_EXPLORER_ARCHETYPE_IDS) {
    byArchetype[a] = {
      name: SIM_EXPLORER_ARCHETYPES[a].name,
      runs: 0, brokeCore: 0, retreated: 0, dead: 0, evacuated: 0,
      netProfitSumYi: 0, totalPaidSumYi: 0, stepsSum: 0, brokenLawsSum: 0, zeroLootRetreats: 0,
    };
  }
  for (const id of WORLD_DARK_LAW_IDS) {
    byDarkLaw[id] = { name: WORLD_DARK_LAW_BY_ID[id].name, worldsUsed: 0, simMutations: 0, triggered: 0, killed: 0, discovered: 0, countered: 0, worldsDefended: 0 };
  }

  const macro = {
    explorersTotalPaidYi: 0,
    explorersTotalGotYi: 0,
    forfeitedBurnedYi: 0,
    intelTradedYi: 0,
    intelTaxBurnedYi: 0,
    retreatTollBurnedYi: 0,
    naturalAuraPaidYi: 0,
  };

  let totalGames = 0;
  let totalDefended = 0;
  let maxTribPerExplorerObserved = 0;
  let maxFakeTribPerWorldObserved = 0;

  for (const stratId of SIM_CREATOR_STRATEGY_IDS) {
    for (const tier of WORLD_TIERS) {
      for (let i = 0; i < GAMES_PER_CELL; i++) {
        const { world } = simulateSingleWorld(stratId, tier.id, i);
        const defended = world.phase === 'extracted';
        const cProfit = world.result.creatorNetProfitYi;
        totalGames += 1;
        if (defended) totalDefended += 1;
        if (world.fakeTribUsed > maxFakeTribPerWorldObserved) maxFakeTribPerWorldObserved = world.fakeTribUsed;

        byStrategy[stratId].games += 1;
        if (defended) byStrategy[stratId].defended += 1;
        byStrategy[stratId].netProfitSumYi += cProfit;
        byStrategy[stratId].spentSumYi += world.totalSpentValueYi;
        byStrategy[stratId].interventionsSum += world.interventionsUsed;

        byTier[tier.id].games += 1;
        if (defended) byTier[tier.id].defended += 1;
        byTier[tier.id].netProfitSumYi += cProfit;
        byTier[tier.id].spentSumYi += world.totalSpentValueYi;
        byTier[tier.id].avgPoolYi += world.prizePoolValueYi;
        byTier[tier.id].avgWars += world.simStats.sectWars;
        byTier[tier.id].avgPeakPower += world.simStats.peakElderAvgPower;

        const L = world.economyLedger;
        macro.explorersTotalPaidYi += L.explorersTotalPaidYi;
        macro.explorersTotalGotYi += L.explorersTotalGotYi;
        macro.forfeitedBurnedYi += L.forfeitedBurnedYi;
        macro.intelTradedYi += L.intelTradedYi;
        macro.intelTaxBurnedYi += L.intelTaxBurnedYi;
        macro.retreatTollBurnedYi += L.retreatTollBurnedYi;
        macro.naturalAuraPaidYi += L.naturalAuraPaidYi;

        for (const id of world.darkLaws) {
          const tel = world.lawTelemetry[id];
          byDarkLaw[id].worldsUsed += 1;
          if (defended) byDarkLaw[id].worldsDefended += 1;
          byDarkLaw[id].simMutations += tel.simMutations;
          byDarkLaw[id].triggered += tel.triggered;
          byDarkLaw[id].killed += tel.killed;
          byDarkLaw[id].discovered += tel.discovered;
          byDarkLaw[id].countered += tel.countered;
        }

        for (const exp of world.explorers) {
          if (exp.tribCount > maxTribPerExplorerObserved) maxTribPerExplorerObserved = exp.tribCount;
          const st = byArchetype[exp.archetype];
          if (!st) continue;
          st.runs += 1;
          if (exp.status === 'broke_core') st.brokeCore += 1;
          else if (exp.status === 'retreated') {
            st.retreated += 1;
            if (exp.lootValueYi === 0 && exp.intelEarnedYi === 0) st.zeroLootRetreats += 1;
          } else if (exp.status === 'dead') st.dead += 1;
          else st.evacuated += 1;

          st.netProfitSumYi += exp.netProfitYi;
          st.totalPaidSumYi += exp.ticketPaidYi + exp.intelSpentYi;
          st.stepsSum += exp.steps;
          st.brokenLawsSum += exp.brokenWorldLaws.length;
        }
      }
    }
  }

  const strategySummary = {};
  for (const [id, v] of Object.entries(byStrategy)) {
    strategySummary[id] = {
      name: v.name,
      games: v.games,
      defendRate: Number(((v.defended / v.games) * 100).toFixed(1)),
      avgNetProfitYi: Number((v.netProfitSumYi / v.games).toFixed(2)),
      roiPct: Number(((v.netProfitSumYi / v.spentSumYi) * 100).toFixed(1)),
      avgInterventions: Number((v.interventionsSum / v.games).toFixed(2)),
    };
  }

  const tierSummary = {};
  for (const [id, v] of Object.entries(byTier)) {
    tierSummary[id] = {
      name: v.name,
      games: v.games,
      defendRate: Number(((v.defended / v.games) * 100).toFixed(1)),
      avgPoolYi: Number((v.avgPoolYi / v.games).toFixed(2)),
      avgNetProfitYi: Number((v.netProfitSumYi / v.games).toFixed(2)),
      roiPct: Number(((v.netProfitSumYi / v.spentSumYi) * 100).toFixed(1)),
      avgSectWars: Number((v.avgWars / v.games).toFixed(1)),
      avgPeakPower: Number((v.avgPeakPower / v.games).toFixed(3)),
    };
  }

  const archetypeSummary = {};
  for (const [id, v] of Object.entries(byArchetype)) {
    const failCount = v.dead + v.zeroLootRetreats;
    archetypeSummary[id] = {
      name: v.name,
      runs: v.runs,
      coreBreakRate: Number(((v.brokeCore / v.runs) * 100).toFixed(1)),
      retreatRate: Number(((v.retreated / v.runs) * 100).toFixed(1)),
      deathRate: Number(((v.dead / v.runs) * 100).toFixed(1)),
      failOrEmptyRate: Number(((failCount / v.runs) * 100).toFixed(1)),
      avgNetProfitYi: Number((v.netProfitSumYi / v.runs).toFixed(2)),
      roiPct: Number(((v.netProfitSumYi / v.totalPaidSumYi) * 100).toFixed(1)),
      avgSteps: Number((v.stepsSum / v.runs).toFixed(1)),
      avgBrokenLaws: Number((v.brokenLawsSum / v.runs).toFixed(2)),
    };
  }

  const darkLawSummary = {};
  for (const [id, v] of Object.entries(byDarkLaw)) {
    const denom = Math.max(1, v.worldsUsed * 5);
    darkLawSummary[id] = {
      name: v.name,
      worldsUsed: v.worldsUsed,
      defendRateWhenUsed: v.worldsUsed ? Number(((v.worldsDefended / v.worldsUsed) * 100).toFixed(1)) : 0,
      simMutPerWorld: v.worldsUsed ? Number((v.simMutations / v.worldsUsed).toFixed(2)) : 0,
      triggerPerWorld: v.worldsUsed ? Number((v.triggered / v.worldsUsed).toFixed(2)) : 0,
      discoverRatePct: Number(((v.discovered / denom) * 100).toFixed(1)),
      counterRatePct: Number(((v.countered / denom) * 100).toFixed(1)),
    };
  }

  const totalBurnedSinkYi = Number((macro.forfeitedBurnedYi + macro.intelTaxBurnedYi + macro.retreatTollBurnedYi).toFixed(1));
  const macroSummary = {
    explorersTotalPaidYi: Number(macro.explorersTotalPaidYi.toFixed(1)),
    explorersTotalGotYi: Number(macro.explorersTotalGotYi.toFixed(1)),
    explorersNetBalanceYi: Number((macro.explorersTotalGotYi - macro.explorersTotalPaidYi).toFixed(1)),
    explorersAggregateRoiPct: Number((((macro.explorersTotalGotYi - macro.explorersTotalPaidYi) / macro.explorersTotalPaidYi) * 100).toFixed(1)),
    totalBurnedSinkYi,
    totalIntelTradedYi: Number(macro.intelTradedYi.toFixed(1)),
    totalNaturalAuraPaidYi: Number(macro.naturalAuraPaidYi.toFixed(1)),
    sinkCoversNaturalAura: totalBurnedSinkYi >= macro.naturalAuraPaidYi,
  };

  return {
    totalGames,
    overallDefendRate: Number(((totalDefended / totalGames) * 100).toFixed(1)),
    maxTribPerExplorerObserved,
    maxFakeTribPerWorldObserved,
    strategySummary,
    tierSummary,
    archetypeSummary,
    darkLawSummary,
    macroSummary,
  };
}

// =========================================================================
// 主入口与全门禁判定
// =========================================================================
const t0 = Date.now();
const yidao = runYidaoBenchmarks();
const { checks: simChecks, tierSnapshots } = runWorldSimUnitTests();
const worldSim = runWorldSimulations();
const elapsedMs = Date.now() - t0;

const bal = worldSim.strategySummary.balanced_sim_creator;
const tur = worldSim.strategySummary.turtle_sim_creator;
const grd = worldSim.strategySummary.greedy_naked_creator;
const det = worldSim.archetypeSummary.detective_raider;
const asn = worldSim.archetypeSummary.stealth_assassin;
const rngBot = worldSim.archetypeSummary.ranger_broker;
const reck = worldSim.archetypeSummary.reckless_raider;
const greedyBot = worldSim.archetypeSummary.greedy_looter;

const gates = {
  mirror48to52: yidao.mirrorPassed,
  lawBalance43to57Spread14: yidao.lawBalancePassed,
  blindAiFair60to72vs42to52: yidao.blindPassed,
  interactiveTransparentNoSkip: yidao.interactivePassed,
  worldSim10ChecksAllPassed: simChecks.allPassed,
  tribCapsStrictlyHeld: worldSim.maxTribPerExplorerObserved <= 2 && worldSim.maxFakeTribPerWorldObserved <= 2,
  balancedBeatsTurtleAndGreedy: bal.avgNetProfitYi > tur.avgNetProfitYi && bal.roiPct > tur.roiPct && bal.avgNetProfitYi > grd.avgNetProfitYi,
  turtleProfitableAndGreedyLoses: tur.avgNetProfitYi > 0 && grd.avgNetProfitYi < 0,
  balancedDefend55to75: bal.defendRate >= 55 && bal.defendRate <= 75,
  turtleDefend68to88: tur.defendRate >= 68 && tur.defendRate <= 88,
  greedyDefend10to48: grd.defendRate >= 10 && grd.defendRate <= 48,
  detectivePositiveRoi: det.roiPct >= 20 && det.roiPct <= 260,
  assassinPositiveRoi: asn.roiPct > 0 && asn.roiPct <= 180,
  rangerPositiveRoi: rngBot.roiPct >= 3 && rngBot.roiPct <= 85,
  recklessAndGreedyLose: reck.roiPct < 0 && greedyBot.roiPct < 0,
  noRunawayPrinting: worldSim.macroSummary.sinkCoversNaturalAura && worldSim.macroSummary.explorersAggregateRoiPct <= 45,
};
const allGatesPassed = Object.values(gates).every(Boolean);

const report = {
  generatedAt: new Date().toISOString(),
  ruleVersion: SIM_RULE_VERSION,
  elapsedMs,
  yidao,
  tierSnapshots,
  simChecks,
  worldSim,
  gates,
  allGatesPassed,
};
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

console.log('====================================================================');
console.log(`《这仙我修定了》修仙世界演化模拟器 + 异界修仙 全门禁实测报告（耗时 ${elapsedMs}ms）`);
console.log('====================================================================');
console.log('\n【一、弈道盘 PVP 内核与透明逐回合斗法】');
console.log(`- ${yidao.mirrorGames.toLocaleString()} 场镜像 A 侧胜率：${yidao.mirrorWinRateA}% [${gates.mirror48to52 ? 'PASS' : 'FAIL'}]（均 ${yidao.mirrorAvgRounds} 合）`);
console.log(`- 2,700 场 10×10 极差：${yidao.lawSpread}% [${gates.lawBalance43to57Spread14 ? 'PASS' : 'FAIL'}] | ${yidao.lawRates.map((r) => `${r.name}${r.winRate}%`).join(' / ')}`);
console.log(`- 双环法则克制（360 场）：${yidao.ringCounterWinRate}%`);
console.log(`- 极简 4 招+1 暗招无透视盲推（200 场）：推理 ${yidao.blindSmartWinRate}% vs 莽撞 ${yidao.blindDumbWinRate}% [${gates.blindAiFair60to72vs42to52 ? 'PASS' : 'FAIL'}]`);
console.log(`- 逐回合透明交互（第 1 合不跳 + 0 拆招不跳 + 双 4 招轨 + 零泄密 + 一键完赛）：[${gates.interactiveTransparentNoSkip ? 'PASS' : 'FAIL'}]`);

console.log('\n【二、10 项世界模拟器专项严检】');
for (const [k, v] of Object.entries(simChecks)) {
  if (k === 'allPassed') continue;
  console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
}
console.log('  · 4 档封门单界演化阶梯：' + tierSnapshots.map((s) => `${s.tierId}(${(s.years / 1e4).toFixed(1)}万年/境#${s.maxRealmIdx}/老祖战力${s.avgPeakPower})`).join(' -> '));

console.log('\n【三、600 场活世界对抗 · 造物主 3 流派】');
for (const s of Object.values(worldSim.strategySummary)) {
  console.log(`  · ${s.name.padEnd(10)} | 守界率 ${String(s.defendRate).padStart(5)}% | 均净利 ${s.avgNetProfitYi >= 0 ? '+' : ''}${s.avgNetProfitYi.toFixed(2)} 亿 | ROI ${s.roiPct >= 0 ? '+' : ''}${s.roiPct}% | 均干预 ${s.avgInterventions} 次`);
}

console.log('\n【四、4 档封门演化时长】');
for (const t of Object.values(worldSim.tierSummary)) {
  console.log(`  · ${t.name.padEnd(12)} | 均池 ${t.avgPoolYi.toFixed(2)} 亿 | 均宗门战 ${t.avgSectWars} 次 | 老祖战力 ${t.avgPeakPower} | 守界率 ${String(t.defendRate).padStart(5)}% | 均净利 ${t.avgNetProfitYi >= 0 ? '+' : ''}${t.avgNetProfitYi.toFixed(2)} 亿`);
}

console.log('\n【五、5 类异界修仙降临者真实盈亏 EV】');
for (const a of Object.values(worldSim.archetypeSummary)) {
  console.log(`  · ${a.name.padEnd(8)} | 破核 ${String(a.coreBreakRate).padStart(4)}% | 撤退 ${String(a.retreatRate).padStart(4)}% | 阵亡 ${String(a.deathRate).padStart(4)}% | 均净利 ${a.avgNetProfitYi >= 0 ? '+' : ''}${a.avgNetProfitYi.toFixed(2)} 亿 (ROI ${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%) | 均 ${a.avgSteps} 步 / 破律 ${a.avgBrokenLaws}`);
}

console.log('\n【六、全服宏观经济总账（零空气印钞校验）】');
console.log(`  · 探索侧总支出：${worldSim.macroSummary.explorersTotalPaidYi} 亿 | 总收入：${worldSim.macroSummary.explorersTotalGotYi} 亿 | 净差：${worldSim.macroSummary.explorersNetBalanceYi >= 0 ? '+' : ''}${worldSim.macroSummary.explorersNetBalanceYi} 亿（整体 ROI ${worldSim.macroSummary.explorersAggregateRoiPct}%）`);
console.log(`  · 天道销毁水槽：${worldSim.macroSummary.totalBurnedSinkYi} 亿 vs 自然特产实发：${worldSim.macroSummary.totalNaturalAuraPaidYi} 亿（压住：${worldSim.macroSummary.sinkCoversNaturalAura}） | 黑市成交：${worldSim.macroSummary.totalIntelTradedYi} 亿`);

console.log('\n【七、总门禁判定】');
for (const [k, v] of Object.entries(gates)) console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
if (!allGatesPassed) process.exitCode = 1;
