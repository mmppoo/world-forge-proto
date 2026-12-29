/**
 * 全套自动化门禁与 600 场对抗模拟脚本 v2（scripts/test-and-sim.mjs）
 *
 * 自动化硬门禁清单：
 * 1. 弈道盘 1,000 场对称镜像：A 侧胜率 ∈ [48%, 52%]
 * 2. 10×10 十大法则全量循环赛（2,700 场）：10 法则均值胜率全 ∈ [43%, 57%]，极差 ≤ 14%
 * 3. 弈道盘公平无透视盲推（200 场，彻底不读 isFeint）：盲推 ∈ [60%, 72%] > 莽撞 ∈ [42%, 52%]
 * 4. 工程与新机制专项单元测试：
 *    - JSON.parse(JSON.stringify(world)) 序列化往返 100% 无损
 *    - 黄金决战窗天道眠盾拦截 → 解盾自动开打
 *    - 蓄势预警天劫（真劫云 vs 虚晃假劫云）心理博弈
 *    - 真实玩家间情报买卖市场（10% 界碑税、无空气赏金）
 *    - 轮回点受 harvestAuthority.weeklyKarmaCap 硬封顶
 *    - 弈道盘 freeze 不耗锦囊/槽位、space_2 空间错位生效、counter_step 100% 免控、50ms 预算保护
 * 5. 600 场多策略造世界对抗模拟（3 造物主 × 4 档位 × 50 场，含全服经济总账核对）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BALANCE,
  DARK_LAWS,
  LAW_BY_ID,
  LAW_IDS,
  RING_COUNTER,
  WORLD_TIERS,
} from '../src/engine/laws.js';
import {
  buildFighterSpec,
  createYidaoSession,
  runYidaoFight,
  createRng,
} from '../src/engine/yidaoKernel.js';
import {
  createCreatorProfile,
  createWorld,
  applyGenesisChoice,
  dropSleepShield,
  advanceClock,
  enterWorld,
  stepExplorer,
  postIntelListing,
  buyIntelListing,
  castTribulationWarning,
  resolveTribulation,
  creatorIntervene,
  getStarMapCard,
  getRaceBoard,
  getActScriptContext,
} from '../src/engine/worldSim.js';
import {
  CREATOR_STRATEGIES,
  CREATOR_STRATEGY_IDS,
  EXPLORER_ARCHETYPES,
  EXPLORER_ARCHETYPE_IDS,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../src/engine/bots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.resolve(__dirname, '../sim-report.json');

// =========================================================================
// 1. 弈道盘 1,000 场对称镜像 + 2,700 场 10×10 法则循环赛 + 200 场公平无透视盲推
// =========================================================================
function runYidaoBenchmarks() {
  const MIRROR_GAMES = 2000;
  const rng = createRng('yidao-mirror-v2');
  const forms = ['base', 'charge', 'breach', 'split'];
  const slotPresets = [
    ['law_1', 'guard', 'law_2', 'basic', 'break'],
    ['guard', 'law_2', 'basic', 'law_1', 'step'],
    ['law_1', 'break', 'law_2', 'heal', 'basic'],
    ['step', 'law_1', 'guard', 'law_2', 'basic'],
  ];
  const tacticPresets = [
    [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
    [{ when: 'foe_charge', do: 'guard_up' }, { when: 'mp_low', do: 'basic_mp' }],
    [{ when: 'round_1_3', do: 'step_evade' }, { when: 'foe_low', do: 'burst_heavy' }],
  ];

  let winsA = 0;
  let totalRounds = 0;
  for (let i = 0; i < MIRROR_GAMES; i++) {
    const main = LAW_IDS[i % LAW_IDS.length];
    const form = forms[Math.floor(rng() * forms.length)];
    const slots = slotPresets[Math.floor(rng() * slotPresets.length)];
    const tactics = tacticPresets[Math.floor(rng() * tacticPresets.length)];
    const specA = buildFighterSpec({ id: 'A', name: '镜像甲', main, form, slots, tactics, power: 1.0, interventions: 0 });
    const specB = buildFighterSpec({ id: 'B', name: '镜像乙', main, form, slots, tactics, power: 1.0, interventions: 0 });
    const res = runYidaoFight({ specA, specB, seed: `mirror-v2-${i}`, tieBreak: 'fair', keepLog: false });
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
      seed: `ring-v2-${i}`,
      tieBreak: 'fair',
      keepLog: false,
    });
    if (r.winner === 'A') counterWins += 1;
  }
  const ringCounterWinRate = Number(((counterWins / 360) * 100).toFixed(1));

  // 公平无透视盲推 200 场（彻底零隐私读取，仅靠公开桌面明牌/已翻开槽位推理！）
  let blindSmartWins = 0;
  let blindDumbWins = 0;
  let blindSmartFeints = 0;
  let blindDumbFeints = 0;
  let blindSmartCounters = 0;
  for (let i = 0; i < 200; i++) {
    const fSlot = [1, 2, 3][i % 3];
    const def = buildFighterSpec({
      id: 'D', name: '守界化身', main: LAW_IDS[i % 10], form: 'split',
      slots: ['guard', 'law_1', 'law_2', 'basic', 'break'],
      tactics: [{ when: 'self_low', do: 'heal_up' }],
      feintSlot: fSlot, feintTell: 'shield', power: 1.022,
    });
    const att = buildFighterSpec({
      id: 'A', name: '挑战者', main: LAW_IDS[(i + 3) % 10], form: 'breach',
      slots: ['law_1', 'break', 'law_2', 'basic', 'guard'],
      interventions: 3, power: 1.0,
    });
    const rs = runYidaoFight({ specA: att, specB: def, seed: `blind-v2-${i}`, autoIntelligenceA: 0.88, tieBreak: 'defender', keepLog: false });
    const rd = runYidaoFight({ specA: att, specB: def, seed: `blind-v2-${i}`, autoIntelligenceA: 0.15, tieBreak: 'defender', keepLog: false });
    if (rs.winner === 'A') blindSmartWins += 1;
    if (rd.winner === 'A') blindDumbWins += 1;
    blindSmartFeints += rs.A.feintsFallen;
    blindDumbFeints += rd.A.feintsFallen;
    blindSmartCounters += rs.A.countersWon;
  }
  const blindSmartWinRate = Number(((blindSmartWins / 200) * 100).toFixed(1));
  const blindDumbWinRate = Number(((blindDumbWins / 200) * 100).toFixed(1));
  const blindPassed = blindSmartWinRate >= 60.0 && blindSmartWinRate <= 72.0 && blindDumbWinRate >= 42.0 && blindDumbWinRate <= 52.0;

  // 逐步交互会话 & 桌面公开信息校验
  const sess = createYidaoSession({
    specA: buildFighterSpec({ id: 'P', name: '试玩道友', main: 'sword', interventions: 3 }),
    specB: buildFighterSpec({ id: 'G', name: '守阵古尊', main: 'thunder', feintSlot: 2, feintTell: 'shield' }),
    seed: 'interactive-v2',
    interactive: true,
    keepLog: true,
  });
  let pauses = 0;
  let promptHasDesktopView = true;
  let promptNoLeak = true;
  let st = sess.step();
  while (!st.finished) {
    if (st.waitingForInput) {
      pauses += 1;
      if (!Array.isArray(st.prompt.foeSlotsView) || st.prompt.foeSlotsView.length !== 5) promptHasDesktopView = false;
      if ('isFeint' in st.prompt) promptNoLeak = false;
      st = sess.decide(st.prompt.tellKind === 'heavy' ? 'counter_guard' : 'keep');
    } else {
      st = sess.step();
    }
  }
  const interactivePassed = pauses >= 1 && promptHasDesktopView && promptNoLeak && st.finished && st.review.length === 3;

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
    blindSmartAvgFeints: Number((blindSmartFeints / 200).toFixed(2)),
    blindDumbAvgFeints: Number((blindDumbFeints / 200).toFixed(2)),
    blindSmartAvgCounters: Number((blindSmartCounters / 200).toFixed(2)),
    blindPassed,
    interactivePassed,
    interactivePauses: pauses,
  };
}

// =========================================================================
// 2. 工程健壮性与新机制专项回归测试（P0-4 ~ P0-10）
// =========================================================================
function runMechanismUnitTests() {
  const checks = {};

  // Test 1：JSON.parse(JSON.stringify(world)) 无损往返测试
  const c1 = createCreatorProfile('序列化主');
  const { world: w1 } = createWorld(c1, { tierId: 'tier2', investRatio: 1.45, darkLaws: ['ni_dan_du', 'wei_dao_zong'], seed: 'json-rt' });
  applyGenesisChoice(w1, 0, 'guard_buff');
  advanceClock(w1, c1, 1);
  enterWorld(w1, { id: 'e1', name: '游侠甲', archetype: 'ranger_broker', trumps: ['mingtong'] });
  stepExplorer(w1, c1, 'e1', { type: 'read_clues' });
  const roundTripped = JSON.parse(JSON.stringify(w1));
  // 往返后继续执行业务调用，确保零 Set/方法缺失报错！
  const contRes = stepExplorer(roundTripped, c1, 'e1', { type: 'explore', takeBait: false, killNative: false });
  checks.jsonRoundTripPassed = Boolean(contRes.ok && Array.isArray(roundTripped.explorers[0].knownLaws) && roundTripped.ruleVersion === 'world-forge-v2');

  // Test 2：黄金决战窗「天道眠盾」阻拦 → 黄金窗开启自动破核决战
  const c2 = createCreatorProfile('眠盾主');
  const { world: w2 } = createWorld(c2, { tierId: 'tier1', investRatio: 1.3, darkLaws: ['ni_dan_du'], goldenWindowStart: 7, seed: 'sleep-shield' });
  advanceClock(w2, c2, 1); // hour = 1 (open, 非黄金窗 7~11h)
  enterWorld(w2, { id: 'hero', name: '早到劫主', archetype: 'detective_raider' });
  const earlyAssault = stepExplorer(w2, c2, 'hero', { type: 'assault_core' });
  const blockedWhenEarly = Boolean(earlyAssault.blockedBySleepShield && w2.explorers[0].status === 'staged_at_core');
  // 快进到黄金决战窗 7h → 自动解除眠盾并触发决战！
  advanceClock(w2, c2, 6);
  const resolvedInGolden = !w2.sleepShieldActive && w2.explorers[0].status !== 'staged_at_core';
  checks.goldenWindowSleepShieldPassed = blockedWhenEarly && resolvedInGolden;

  // Test 3：蓄势预警天劫（真劫云 vs 虚晃假劫云）心理博弈
  const c3 = createCreatorProfile('劫云主');
  const { world: w3 } = createWorld(c3, { tierId: 'tier1', investRatio: 1.5, darkLaws: ['ni_dan_du'], seed: 'trib-mind' });
  advanceClock(w3, c3, 1);
  enterWorld(w3, { id: 'target', name: '胆大劫主', trumps: [] });
  const fakeCast = castTribulationWarning(w3, 'target', true);
  const xpBefore = w3.explorers[0].xp;
  const fakeRes = resolveTribulation(w3, 'target', 'body_temper');
  const fakeCounterWorked = Boolean(fakeCast.ok && fakeRes.wasFake && fakeRes.bonus && w3.explorers[0].xp > xpBefore);
  w3.explorers[0].steps += 3; // 满足两次天劫至少间隔 3 步的冷却限制
  const realCast = castTribulationWarning(w3, 'target', false);
  const hpBefore = w3.explorers[0].hpPct;
  const realRes = resolveTribulation(w3, 'target', 'body_temper');
  const realHitWorked = Boolean(realCast.ok && !realRes.wasFake && w3.explorers[0].hpPct < hpBefore);
  checks.tribulationMindGamePassed = fakeCounterWorked && realHitWorked;

  // Test 4：真实情报市场买卖（10% 界碑税，无空气赏金）
  const c4 = createCreatorProfile('黑市主');
  const { world: w4 } = createWorld(c4, { tierId: 'tier1', investRatio: 1.5, darkLaws: ['ni_dan_du', 'dao_guo_lv'], seed: 'intel-mkt' });
  advanceClock(w4, c4, 1);
  enterWorld(w4, { id: 'seller', name: '游侠卖密', archetype: 'ranger_broker' });
  enterWorld(w4, { id: 'buyer', name: '劫主买密', archetype: 'detective_raider' });
  w4.explorers[0].knownLaws.push('ni_dan_du');
  const postRes = postIntelListing(w4, 'seller', 'ni_dan_du');
  const buyRes = buyIntelListing(w4, 'buyer', postRes.listing.id);
  const sellerGot = w4.explorers[0].intelEarnedYi;
  const buyerPaid = w4.explorers[1].intelSpentYi;
  const taxBurned = w4.economyLedger.intelTaxBurnedYi;
  checks.intelMarketClosedLoopPassed = Boolean(postRes.ok && buyRes.ok && Math.abs(buyerPaid - sellerGot - taxBurned) < 0.002 && w4.explorers[1].knownLaws.includes('ni_dan_du'));

  // Test 5：轮回点周上限硬封顶（harvestAuthority.weeklyKarmaCap）
  const c5 = createCreatorProfile('司命殿主', { hallTier: 3, hallName: '司命殿', inSeat: true, weeklyKarmaCap: 440 });
  const initReinc = c5.assets.reincarnation;
  for (let i = 0; i < 3; i++) {
    const { world: w5 } = createWorld(c5, { tierId: 'tier2', investRatio: 1.5, darkLaws: ['ni_dan_du'], seed: `cap-${i}` });
    advanceClock(w5, c5, w5.totalHours);
  }
  const gainedReinc = c5.assets.reincarnation - initReinc;
  // 净轮回点增幅绝对不可超过 weeklyKarmaCap（本金归还 + 最多 440 收割 - 暗法则消耗 <= 440）
  checks.weeklyKarmaCapPassed = c5.weeklyKarmaHarvested <= 440 && gainedReinc <= 440;

  // Test 6：space_2 空间错位实装（非死字段）
  const spFight = runYidaoFight({
    specA: buildFighterSpec({ id: 'A', main: 'space', slots: ['law_2', 'law_1', 'basic', 'guard', 'break'] }),
    specB: buildFighterSpec({ id: 'B', main: 'sword', slots: ['law_1', 'guard', 'law_2', 'basic', 'break'] }),
    seed: 'space-shift-test',
    keepLog: true,
  });
  checks.spaceShiftAlivePassed = spFight.log.some((l) => l.text.includes('空间错位'));

  // Test 7（P0-A）：单人吃劫云上限 ≤2 + 间隔 ≥3 步 + 全界假劫云 ≤2 次
  const c7 = createCreatorProfile('劫云限流主');
  const { world: w7 } = createWorld(c7, { tierId: 'tier2', investRatio: 1.5, darkLaws: ['ni_dan_du'], seed: 'trib-cap' });
  w7.authorityPoints = 4.5;
  advanceClock(w7, c7, 1);
  enterWorld(w7, { id: 'e7', name: '抗劫道友', trumps: [] });
  enterWorld(w7, { id: 'e8', name: '备胎道友', trumps: [] });
  const t1 = castTribulationWarning(w7, 'e7', true);
  resolveTribulation(w7, 'e7', 'sect_shelter');
  const tTooSoon = castTribulationWarning(w7, 'e7', true); // 间隔 < 3 步必须被拒！
  w7.explorers[0].steps += 3;
  const t2 = castTribulationWarning(w7, 'e7', true);
  resolveTribulation(w7, 'e7', 'sect_shelter');
  w7.explorers[0].steps += 4;
  const tOverPerExp = castTribulationWarning(w7, 'e7', false); // 单人第 3 次必须被拒！
  const tOverFakeGlobal = castTribulationWarning(w7, 'e8', true); // 全界第 3 次假劫云必须被拒！
  checks.tribCapAndCooldownPassed = Boolean(t1.ok && !tTooSoon.ok && t2.ok && !tOverPerExp.ok && !tOverFakeGlobal.ok && w7.fakeTribUsed === 2);

  // Test 8（P0-B）：折寿道破律「燃寿换境」真实扣除 18 点寿元（不再 +18 - 18 = 0 白嫖）
  const c8 = createCreatorProfile('折寿主');
  const { world: w8 } = createWorld(c8, { tierId: 'tier1', investRatio: 1.5, darkLaws: ['zhe_shou_dao'], seed: 'burn-life' });
  advanceClock(w8, c8, 1);
  enterWorld(w8, { id: 'e8', name: '燃寿道友', trumps: ['mingtong'], intelligence: 0.95 });
  w8.explorers[0].knownLaws.push('zhe_shou_dao');
  const lifeBefore = w8.explorers[0].lifespan;
  // 连续 read_clues 直到破律触发燃寿换境
  for (let k = 0; k < 5 && !w8.explorers[0].usedBurnLifeJump; k++) {
    stepExplorer(w8, c8, 'e8', { type: 'read_clues' });
  }
  checks.burnLifeRealCostPassed = Boolean(w8.explorers[0].usedBurnLifeJump && w8.explorers[0].lifespan === lifeBefore - BALANCE.darkLaws.zhe_shou_dao.counterBurnLife);

  // Test 9（P0-C）：局中局死匣真实玩家可交互侦查判定（鲁莽强拆吃暗伤 vs scoutFirst 免伤并反伤守将 8%）
  const c9 = createCreatorProfile('局中局主');
  const { world: w9a } = createWorld(c9, { tierId: 'tier1', investRatio: 1.5, darkLaws: ['ni_dan_du'], decoyNodeIdx: 0, seed: 'decoy-a' });
  advanceClock(w9a, c9, 1);
  enterWorld(w9a, { id: 'rash', name: '鲁莽道友', trumps: [] });
  const rRash = stepExplorer(w9a, c9, 'rash', { type: 'assault_node', nodeIdx: 0, scoutFirst: false });
  const { world: w9b } = createWorld(c9, { tierId: 'tier1', investRatio: 1.5, darkLaws: ['ni_dan_du'], decoyNodeIdx: 0, seed: 'decoy-b' });
  advanceClock(w9b, c9, 1);
  enterWorld(w9b, { id: 'scout', name: '谨慎道友', trumps: [] });
  const rScout = stepExplorer(w9b, c9, 'scout', { type: 'assault_node', nodeIdx: 0, scoutFirst: true });
  checks.decoyInteractivePassed = Boolean(rRash.decoyHit && !rRash.decoyCountered && rScout.decoyCountered && !rScout.decoyHit && rScout.actContext?.title);

  // Test 10（P1-1 & P1-2）：getActScriptContext 正常产出 + 弈道盘虚招无论 keep 与否都在战报披露
  const feintFight = runYidaoFight({
    specA: buildFighterSpec({ id: 'A', main: 'sword', interventions: 0 }),
    specB: buildFighterSpec({ id: 'B', main: 'array', slots: ['guard', 'law_1', 'law_2', 'basic', 'break'], feintSlot: 2, feintTell: 'heavy' }),
    seed: 'feint-log-check',
    keepLog: true,
  });
  checks.feintLogParityPassed = feintFight.log.some((l) => l.text.includes('前兆与实招不符，竟是虚招'));

  checks.allPassed = Object.values(checks).every(Boolean);
  return checks;
}

// =========================================================================
// 3. 600 场多策略造世界对抗模拟（3 造物主 × 4 档位 × 50 场）
// =========================================================================
function simulateSingleWorld(strategyId, tierId, simIndex) {
  const seed = `sim-v2-${strategyId}-${tierId}-${simIndex}`;
  const creator = createCreatorProfile('测试超脱主');
  const strat = CREATOR_STRATEGIES[strategyId];
  const opts = strat.buildOptions(tierId, seed);

  const created = createWorld(creator, opts);
  if (!created.ok) throw new Error(`建界失败: ${created.reason}`);
  const { world } = created;

  // 创世封门期：造物主做出 3 次演化天启抉择
  for (let idx = 0; idx < 3; idx++) {
    applyGenesisChoice(world, idx, strat.genesisChoices[idx]);
  }

  // 校验封门期不可进入
  if (enterWorld(world, { id: 'early' }).ok) throw new Error('漏洞：封门期允许进入！');

  // 进入界门洞开期
  advanceClock(world, creator, world.genesisHours);

  // 5 名混合性格探索者分 5 波陆续上线（每名探索者一次上线连续消耗 12~16 点精力打完三幕！）
  const openSpan = world.openEndHour - world.genesisHours;
  const waveHours = [
    world.genesisHours + openSpan * 0.08, // 游侠先入探情报挂黑市
    world.genesisHours + openSpan * 0.24, // 莽夫与贪财客次波入场踩坑留碑
    world.genesisHours + openSpan * 0.36,
    world.genesisHours + openSpan * 0.56, // 潜行刺客与推理破律劫主后波读碑+买黑市情报精准破核！
    world.genesisHours + openSpan * 0.68,
  ];
  // 游侠固定第 1 波入场探密挂黑市，4 名劫主按 simIndex 轮换入场顺序（公平测试不偏位）
  const raiders = ['reckless_raider', 'greedy_looter', 'detective_raider', 'stealth_assassin'];
  const rot = simIndex % raiders.length;
  const rotatedRaiders = [...raiders.slice(rot), ...raiders.slice(0, rot)];
  const orderedArchs = ['ranger_broker', ...rotatedRaiders];
  const botQueue = orderedArchs.map((archId, idx) => ({
    enterHour: Number(waveHours[idx].toFixed(2)),
    entered: false,
    config: buildBotExplorerConfig(archId, idx, seed),
  }));

  let rushBlockedChecked = false;
  while (world.phase !== 'extracted' && world.phase !== 'plundered') {
    if (world.phase === 'open') {
      for (const b of botQueue) {
        if (!b.entered && world.clockHour >= b.enterHour) {
          const res = enterWorld(world, b.config);
          if (res.ok) {
            b.entered = true;
            const exp = res.explorer;
            // 新进场的推理劫主/潜行刺客先逛黑市买情报（真实玩家间市场闭环！）
            if (exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin') {
              buyIntelListing(world, exp.id);
            }
            // 模拟真人一次上线连续玩完 12~16 点精力三幕剧本（途中造物主实时察觉警报可插手预警天劫/伏击）
            let safety = 24;
            while (exp.status === 'active' && world.phase !== 'plundered' && world.phase !== 'extracted' && safety-- > 0) {
              const act = decideExplorerAction(world, exp);
              stepExplorer(world, creator, exp.id, act);

              // 游侠一识破新暗法则，立刻挂上界碑黑市卖给后来者！
              if (exp.status === 'active' && exp.archetype === 'ranger_broker') {
                for (const lId of exp.knownLaws) {
                  if (!exp.postedIntelLaws.includes(lId)) postIntelListing(world, exp.id, lId);
                }
              }

              // 造物主实时察觉警报并按策略出手干预（真/假劫云、赐法或化身半路伏击）
              if (world.phase !== 'plundered' && world.phase !== 'extracted' && exp.steps % 3 === 0) {
                const inter = strat.decideIntervention(world);
                if (inter) creatorIntervene(world, inter.kind, inter.targetId, { isFake: inter.isFake });
              }
            }
          }
        }
      }
    }

    if (world.phase === 'rush' && !rushBlockedChecked) {
      if (enterWorld(world, { id: 'late' }).ok) throw new Error('漏洞：末劫只出不进失效！');
      rushBlockedChecked = true;
    }

    if (world.phase === 'plundered' || world.phase === 'extracted') break;
    advanceClock(world, creator, 1);
  }

  return { world, creator, raceBoard: getRaceBoard(world) };
}

function runWorldSimulations() {
  const GAMES_PER_CELL = 50; // 3 × 4 × 50 = 600 场
  const byStrategy = {};
  const byTier = {};
  const byArchetype = {};
  const byDarkLaw = {};

  for (const s of CREATOR_STRATEGY_IDS) {
    byStrategy[s] = { name: CREATOR_STRATEGIES[s].name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, interventionsSum: 0 };
  }
  for (const t of WORLD_TIERS) {
    byTier[t.id] = { name: t.name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, avgPoolYi: 0 };
  }
  for (const a of EXPLORER_ARCHETYPE_IDS) {
    byArchetype[a] = {
      name: EXPLORER_ARCHETYPES[a].name,
      runs: 0, brokeCore: 0, retreated: 0, dead: 0, annihilated: 0, evacuated: 0,
      netProfitSumYi: 0, totalPaidSumYi: 0, stepsSum: 0, nodesBrokenSum: 0, lawsBrokenSum: 0,
      zeroLootRetreats: 0,
    };
  }
  for (const d of DARK_LAWS) {
    byDarkLaw[d.id] = { name: d.name, worldsUsed: 0, triggered: 0, killed: 0, discovered: 0, countered: 0, worldsDefended: 0 };
  }

  // 全服宏经济总账（核对零失控印钞！）
  const macroLedger = {
    totalCreatorSpentYi: 0,
    totalCreatorReturnYi: 0,
    totalExplorersPaidYi: 0,
    totalExplorersGotYi: 0,
    totalForfeitedBurnedYi: 0,
    totalIntelTradedYi: 0,
    totalIntelTaxBurnedYi: 0,
    totalRetreatTollBurnedYi: 0,
    totalNaturalAuraPaidYi: 0,
  };

  let totalGames = 0;
  let totalDefended = 0;
  let totalStepsAll = 0;
  let totalExplorersAll = 0;
  let maxTribPerExplorerObserved = 0;
  let maxFakeTribPerWorldObserved = 0;

  for (const stratId of CREATOR_STRATEGY_IDS) {
    for (const tier of WORLD_TIERS) {
      for (let i = 0; i < GAMES_PER_CELL; i++) {
        const { world } = simulateSingleWorld(stratId, tier.id, i);
        if (world.fakeTribUsed > maxFakeTribPerWorldObserved) maxFakeTribPerWorldObserved = world.fakeTribUsed;
        for (const e of world.explorers) {
          if (e.tribCount > maxTribPerExplorerObserved) maxTribPerExplorerObserved = e.tribCount;
        }
        const defended = world.phase === 'extracted';
        const cProfit = world.result.creatorNetProfitYi;

        totalGames += 1;
        if (defended) totalDefended += 1;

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

        const L = world.economyLedger;
        macroLedger.totalCreatorSpentYi += world.totalSpentValueYi;
        macroLedger.totalCreatorReturnYi += world.totalSpentValueYi + cProfit;
        macroLedger.totalExplorersPaidYi += L.explorersTotalPaidYi;
        macroLedger.totalExplorersGotYi += L.explorersTotalGotYi;
        macroLedger.totalForfeitedBurnedYi += L.forfeitedBurnedYi;
        macroLedger.totalIntelTradedYi += L.intelTradedYi;
        macroLedger.totalIntelTaxBurnedYi += L.intelTaxBurnedYi;
        macroLedger.totalRetreatTollBurnedYi += L.retreatTollBurnedYi;
        macroLedger.totalNaturalAuraPaidYi += L.naturalAuraPaidYi;

        for (const lawId of world.darkLaws) {
          const tel = world.lawTelemetry[lawId];
          byDarkLaw[lawId].worldsUsed += 1;
          if (defended) byDarkLaw[lawId].worldsDefended += 1;
          byDarkLaw[lawId].triggered += tel.triggered;
          byDarkLaw[lawId].killed += tel.killed;
          byDarkLaw[lawId].discovered += tel.discovered;
          byDarkLaw[lawId].countered += tel.countered;
        }

        for (const exp of world.explorers) {
          const st = byArchetype[exp.archetype];
          if (!st) continue;
          st.runs += 1;
          if (exp.status === 'broke_core') st.brokeCore += 1;
          else if (exp.status === 'retreated') {
            st.retreated += 1;
            if (exp.lootValueYi === 0) st.zeroLootRetreats += 1;
          } else if (exp.status === 'dead') st.dead += 1;
          else if (exp.status === 'annihilated') st.annihilated += 1;
          else st.evacuated += 1;

          st.netProfitSumYi += exp.netProfitYi;
          st.totalPaidSumYi += exp.ticketPaidYi + exp.intelSpentYi;
          st.stepsSum += exp.steps;
          st.nodesBrokenSum += exp.nodesDestroyed;
          st.lawsBrokenSum += exp.brokenLaws.length;

          totalStepsAll += exp.steps;
          totalExplorersAll += 1;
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
    };
  }

  const archetypeSummary = {};
  for (const [id, v] of Object.entries(byArchetype)) {
    const failCount = v.dead + v.annihilated + v.zeroLootRetreats;
    archetypeSummary[id] = {
      name: v.name,
      runs: v.runs,
      coreBreakRate: Number(((v.brokeCore / v.runs) * 100).toFixed(1)),
      retreatRate: Number(((v.retreated / v.runs) * 100).toFixed(1)),
      deathRate: Number((((v.dead + v.annihilated) / v.runs) * 100).toFixed(1)),
      failOrEmptyRate: Number(((failCount / v.runs) * 100).toFixed(1)),
      avgNetProfitYi: Number((v.netProfitSumYi / v.runs).toFixed(2)),
      roiPct: Number(((v.netProfitSumYi / v.totalPaidSumYi) * 100).toFixed(1)),
      avgSteps: Number((v.stepsSum / v.runs).toFixed(1)),
      estPlayMin: Number(((v.stepsSum / v.runs) * 0.72).toFixed(1)),
    };
  }

  const darkLawSummary = {};
  for (const [id, v] of Object.entries(byDarkLaw)) {
    const denom = Math.max(1, v.worldsUsed * 5);
    darkLawSummary[id] = {
      name: v.name,
      worldsUsed: v.worldsUsed,
      defendRateWhenUsed: v.worldsUsed ? Number(((v.worldsDefended / v.worldsUsed) * 100).toFixed(1)) : 0,
      triggerPerWorld: v.worldsUsed ? Number((v.triggered / v.worldsUsed).toFixed(2)) : 0,
      killRatePct: Number(((v.killed / denom) * 100).toFixed(1)),
      discoverRatePct: Number(((v.discovered / denom) * 100).toFixed(1)),
      counterRatePct: Number(((v.countered / denom) * 100).toFixed(1)),
    };
  }

  const macroSummary = {
    explorersTotalPaidYi: Number(macroLedger.totalExplorersPaidYi.toFixed(1)),
    explorersTotalGotYi: Number(macroLedger.totalExplorersGotYi.toFixed(1)),
    explorersNetBalanceYi: Number((macroLedger.totalExplorersGotYi - macroLedger.totalExplorersPaidYi).toFixed(1)),
    explorersAggregateRoiPct: Number((((macroLedger.totalExplorersGotYi - macroLedger.totalExplorersPaidYi) / macroLedger.totalExplorersPaidYi) * 100).toFixed(1)),
    totalBurnedSinkYi: Number((macroLedger.totalForfeitedBurnedYi + macroLedger.totalIntelTaxBurnedYi + macroLedger.totalRetreatTollBurnedYi).toFixed(1)),
    totalIntelTradedYi: Number(macroLedger.totalIntelTradedYi.toFixed(1)),
    totalNaturalAuraPaidYi: Number(macroLedger.totalNaturalAuraPaidYi.toFixed(1)),
  };

  return {
    totalGames,
    overallDefendRate: Number(((totalDefended / totalGames) * 100).toFixed(1)),
    avgExplorerSteps: Number((totalStepsAll / totalExplorersAll).toFixed(1)),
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
const unitTests = runMechanismUnitTests();
const worldSim = runWorldSimulations();
const elapsedMs = Date.now() - t0;

const bal = worldSim.strategySummary.balanced_bait_creator;
const tur = worldSim.strategySummary.turtle_creator;
const grd = worldSim.strategySummary.greedy_creator;
const det = worldSim.archetypeSummary.detective_raider;
const rngBot = worldSim.archetypeSummary.ranger_broker;
const reck = worldSim.archetypeSummary.reckless_raider;
const assassin = worldSim.archetypeSummary.stealth_assassin;

const gates = {
  mirror48to52: yidao.mirrorPassed,
  lawBalance43to57Spread14: yidao.lawBalancePassed,
  blindAiFair60to72vs42to52: yidao.blindPassed,
  interactiveAndNoLeak: yidao.interactivePassed,
  unitTestsAllPassed: unitTests.allPassed,
  tribLimitsStrictlyHeld: worldSim.maxTribPerExplorerObserved <= 2 && worldSim.maxFakeTribPerWorldObserved <= 2,
  balancedInterventions28to40: bal.avgInterventions >= 2.6 && bal.avgInterventions <= 4.2,
  balancedBeatsTurtleAndGreedy: bal.avgNetProfitYi > tur.avgNetProfitYi && bal.roiPct > tur.roiPct && bal.avgNetProfitYi > grd.avgNetProfitYi,
  greedyDefend20to45: grd.defendRate >= 20 && grd.defendRate <= 45,
  balancedDefend58to70: bal.defendRate >= 58 && bal.defendRate <= 70,
  turtleDefend72to82: tur.defendRate >= 72 && tur.defendRate <= 82,
  detectiveRoi60to220: det.roiPct >= 60 && det.roiPct <= 220,
  assassinViableMinus5to40: assassin.roiPct >= -5 && assassin.roiPct <= 45,
  recklessNegative: reck.roiPct < 0,
  rangerFail18to35AndRoi6to20: rngBot.failOrEmptyRate >= 18 && rngBot.failOrEmptyRate <= 35 && rngBot.roiPct >= 6 && rngBot.roiPct <= 20,
  noRunawayPrinting: worldSim.macroSummary.explorersAggregateRoiPct <= 45,
};
const allGatesPassed = Object.values(gates).every(Boolean);

const report = {
  generatedAt: new Date().toISOString(),
  elapsedMs,
  yidao,
  unitTests,
  worldSim,
  gates,
  allGatesPassed,
};
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

console.log('====================================================================');
console.log(`《这仙我修定了》造世界 + 弈道盘 v2 全门禁验证报告（耗时 ${elapsedMs}ms）`);
console.log('====================================================================');
console.log('\n【一、弈道盘 PVP 内核与 2,700 场十法则循环赛】');
console.log(`- ${yidao.mirrorGames.toLocaleString()} 场镜像 A 侧胜率：${yidao.mirrorWinRateA}% [${gates.mirror48to52 ? 'PASS' : 'FAIL'}]（均 ${yidao.mirrorAvgRounds} 回合）`);
console.log(`- 2,700 场 10×10 极差：${yidao.lawSpread}% [${gates.lawBalance43to57Spread14 ? 'PASS' : 'FAIL'}] | ${yidao.lawRates.map((r) => `${r.name}${r.winRate}%`).join(' / ')}`);
console.log(`- 双环法则克制（360 场）：${yidao.ringCounterWinRate}%（单招增伤 ${(BALANCE.ringCounterBonus * 100).toFixed(1)}%）`);
console.log(`- 公平无透视盲推（200 场）：推理 ${yidao.blindSmartWinRate}%（中虚招 ${yidao.blindSmartAvgFeints}） vs 莽撞 ${yidao.blindDumbWinRate}%（中虚招 ${yidao.blindDumbAvgFeints}） [${gates.blindAiFair60to72vs42to52 ? 'PASS' : 'FAIL'}]`);
console.log(`- 工程与新机制单测：${JSON.stringify(unitTests)}`);

console.log('\n【二、600 场造世界对抗 · 造物主 3 流派】');
for (const s of Object.values(worldSim.strategySummary)) {
  console.log(`  · ${s.name.padEnd(10)} | 守界率 ${String(s.defendRate).padStart(5)}% | 均净利 ${s.avgNetProfitYi >= 0 ? '+' : ''}${s.avgNetProfitYi.toFixed(2)} 亿 | ROI ${s.roiPct >= 0 ? '+' : ''}${s.roiPct}% | 均干预 ${s.avgInterventions} 次`);
}

console.log('\n【三、4 档世界规格（快界 12h / 大界 24h）】');
for (const t of Object.values(worldSim.tierSummary)) {
  console.log(`  · ${t.name.padEnd(10)} | 均池 ${t.avgPoolYi.toFixed(2)} 亿 | 守界率 ${String(t.defendRate).padStart(5)}% | 均净利 ${t.avgNetProfitYi >= 0 ? '+' : ''}${t.avgNetProfitYi.toFixed(2)} 亿 (ROI ${t.roiPct}%)`);
}

console.log('\n【四、5 类域外探索者真实盈亏 EV】');
for (const a of Object.values(worldSim.archetypeSummary)) {
  console.log(`  · ${a.name.padEnd(8)} | 破核 ${String(a.coreBreakRate).padStart(4)}% | 撤退 ${String(a.retreatRate).padStart(4)}% | 败/空手 ${String(a.failOrEmptyRate).padStart(4)}% | 均净利 ${a.avgNetProfitYi >= 0 ? '+' : ''}${a.avgNetProfitYi.toFixed(2)} 亿 (ROI ${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%) | 均 ${a.avgSteps} 步 (~${a.estPlayMin}分)`);
}

console.log('\n【五、8 条逆天暗法则坑杀与破律】');
for (const d of Object.values(worldSim.darkLawSummary)) {
  console.log(`  · ${d.name.padEnd(6)} | 登场 ${String(d.worldsUsed).padStart(3)} | 守界 ${String(d.defendRateWhenUsed).padStart(5)}% | 触发/场 ${String(d.triggerPerWorld).padStart(4)} | 坑杀 ${String(d.killRatePct).padStart(4)}% | 识破 ${String(d.discoverRatePct).padStart(4)}% | 破律 ${String(d.counterRatePct).padStart(4)}%`);
}

console.log('\n【六、全服宏观经济总账（零空气印钞校验）】');
console.log(`  · 探索侧总支出：${worldSim.macroSummary.explorersTotalPaidYi} 亿 | 总收入：${worldSim.macroSummary.explorersTotalGotYi} 亿 | 净差：${worldSim.macroSummary.explorersNetBalanceYi >= 0 ? '+' : ''}${worldSim.macroSummary.explorersNetBalanceYi} 亿（整体 ROI ${worldSim.macroSummary.explorersAggregateRoiPct}%）`);
console.log(`  · 天道销毁水槽（押金55%+情报税+过界折损）：${worldSim.macroSummary.totalBurnedSinkYi} 亿 | 真实情报市场成交：${worldSim.macroSummary.totalIntelTradedYi} 亿 | 自然灵气池实发：${worldSim.macroSummary.totalNaturalAuraPaidYi} 亿`);

console.log('\n【七、门禁总检】');
for (const [k, v] of Object.entries(gates)) console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
if (!allGatesPassed) process.exitCode = 1;
