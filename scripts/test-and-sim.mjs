/**
 * 全套自动化门禁与 600 场对抗模拟脚本 v3（scripts/test-and-sim.mjs）
 *
 * 自动化硬门禁清单：
 * 1. 弈道盘 2,000 场对称镜像：A 侧胜率 ∈ [48%, 52%]
 * 2. 10×10 十大法则全量循环赛（2,700 场）：10 法则均值胜率全 ∈ [43%, 57%]，极差 ≤ 14%
 * 3. 弈道盘公平无透视盲推（200 场，极简 4 招+1 暗招，零隐私读取）：盲推 ∈ [60%, 72%] vs 莽撞 ∈ [42%, 52%]
 * 4. v3 新机制专项单元测试：
 *    - 逆天暗法则 100% 零仙晶/零星砂消耗，纯烧稀缺硬通货（轮回点/器魂/近海异料/世界本源）
 *    - 封门发育越久本土 3 位护界老祖越强（2h < 6h < 12h < 18h 严格递增 + 封门逐小时真实破境）
 *    - 异界修仙事件卡 ≥ 40 条完整性与零空文案、零未替换占位符断言
 *    - JSON.parse(JSON.stringify(world)) 序列化往返 100% 无损
 *    - 轮回点受 harvestAuthority.weeklyKarmaCap 硬封顶
 *    - 真假劫云心理博弈 + 单人/全局限流
 *    - 真实玩家间情报黑市（10% 税、无空气赏金）
 *    - 假圣地死局诱饵埋伏交互（莽撞踩伏 vs 打探反阴老祖 10% 血）
 *    - space_2 空间错位与暗招战报披露
 * 5. 600 场造世界对抗矩阵（3 造物主 × 4 档封门时长 × 50 场）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BALANCE,
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  DARK_LAWS,
  LAW_BY_ID,
  LAW_IDS,
  RING_COUNTER,
  WORLD_TIERS,
  darkLawCost,
  resolveTierInvest,
} from '../src/engine/laws.js';
import {
  WORLD_EVENT_DECK,
  renderEventCard,
} from '../src/engine/worldLore.js';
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
  advanceClock,
  enterWorld,
  stepExplorer,
  resolveExplorerEvent,
  postIntelListing,
  buyIntelListing,
  castTribulationWarning,
  resolveTribulation,
  creatorIntervene,
  getRaceBoard,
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
// 1. 弈道盘 2,000 场对称镜像 + 2,700 场十法则循环赛 + 200 场公平无透视盲推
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

  // 公平无透视盲推 200 场（测试 4 招+1 暗招极简桌面！）
  let blindSmartWins = 0;
  let blindDumbWins = 0;
  let blindSmartFeints = 0;
  let blindDumbFeints = 0;
  let blindSmartCounters = 0;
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
    blindSmartFeints += rs.A.feintsFallen;
    blindDumbFeints += rd.A.feintsFallen;
    blindSmartCounters += rs.A.countersWon;
  }
  const blindSmartWinRate = Number(((blindSmartWins / 200) * 100).toFixed(1));
  const blindDumbWinRate = Number(((blindDumbWins / 200) * 100).toFixed(1));
  const blindPassed = blindSmartWinRate >= 60.0 && blindSmartWinRate <= 72.0 && blindDumbWinRate >= 42.0 && blindDumbWinRate <= 52.0;

  // 极简 4 招交互式桌面零隐私泄漏校验
  const sess = createYidaoSession({
    specA: buildFighterSpec({ id: 'P', name: '试玩道友', styleId: 'sword_rush', interventions: 3 }),
    specB: buildFighterSpec({ id: 'G', name: '折锋剑祖', styleId: 'thunder_ctrl', feintSlot: 1, feintTell: 'shield' }),
    seed: 'interactive-v3',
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
      if (!Array.isArray(st.prompt.foeSlotsView) || st.prompt.foeSlotsView.length !== 4) promptHasDesktopView = false;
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
// 2. v3 核心新机制与工程健壮性专项单元测试
// =========================================================================
function runMechanismUnitTests() {
  const checks = {};

  // Test 1：逆天暗法则 100% 零仙晶、零星砂、零大宗建材，纯消耗 4 种稀缺硬通货！
  let zeroCommonOk = true;
  for (const law of DARK_LAWS) {
    for (const tier of WORLD_TIERS) {
      const c = darkLawCost(law.id, tier.id);
      for (const ck of COMMON_RESOURCE_KEYS) {
        if ((c[ck] || 0) !== 0) zeroCommonOk = false;
      }
      for (const rk of RARE_RESOURCE_KEYS) {
        if (!((c[rk] || 0) > 0)) zeroCommonOk = false;
      }
    }
  }
  checks.darkLawZeroXianjingPassed = zeroCommonOk;

  // Test 2：封门发育越久本土 3 位护界老祖越强（横向 4 档 2h < 6h < 12h < 18h + 纵向单界逐小时成长）
  const r1 = resolveTierInvest('tier1', 'standard');
  const r2 = resolveTierInvest('tier2', 'standard');
  const r3 = resolveTierInvest('tier3', 'standard');
  const r4 = resolveTierInvest('tier4', 'standard');
  const crossTierMonotonic =
    r1.sealHours < r2.sealHours && r2.sealHours < r3.sealHours && r3.sealHours < r4.sealHours &&
    r1.nativeGuardianPowerMul < r2.nativeGuardianPowerMul &&
    r2.nativeGuardianPowerMul < r3.nativeGuardianPowerMul &&
    r3.nativeGuardianPowerMul < r4.nativeGuardianPowerMul &&
    r1.yieldMult < r2.yieldMult && r2.yieldMult < r3.yieldMult && r3.yieldMult < r4.yieldMult;

  const cGrow = createCreatorProfile('养界主');
  const { world: wGrow } = createWorld(cGrow, { tierId: 'tier3', investTierId: 'standard', darkLaws: ['ni_dan_du', 'wei_dao_zong'], seed: 'grow-test' });
  const initPower0 = wGrow.guardians[0].powerBase;
  const initRealm0 = wGrow.guardians[0].realmLabel;
  const initChronLen = wGrow.chronicle.length;
  advanceClock(wGrow, cGrow, 4);
  const midPower0 = wGrow.guardians[0].powerBase;
  advanceClock(wGrow, cGrow, 8); // 满 12h 封门，跨入 open
  const finalPower0 = wGrow.guardians[0].powerBase;
  const finalRealm0 = wGrow.guardians[0].realmLabel;
  const intraWorldGrew =
    wGrow.phase === 'open' &&
    initPower0 < midPower0 &&
    midPower0 < finalPower0 &&
    initRealm0 !== finalRealm0 &&
    wGrow.chronicle.length > initChronLen + 3 &&
    wGrow.guardians.every((g) => g.growthHistory.length >= 4);
  checks.sealGrowthStrongerGuardiansPassed = crossTierMonotonic && intraWorldGrew;

  // Test 3：异界事件卡 ≥ 40 条完整性、零空文案、零残留占位符断言
  const sampleExp = { regionIdx: 0 };
  let deckValid = WORLD_EVENT_DECK.length >= 40;
  for (const card of WORLD_EVENT_DECK) {
    const rendered = renderEventCard(card, wGrow, sampleExp);
    if (!rendered.title || !rendered.narrative || rendered.narrative.length < 40) deckValid = false;
    if (/\{[a-zA-Z0-9_]+\}/.test(rendered.title) || /\{[a-zA-Z0-9_]+\}/.test(rendered.narrative)) deckValid = false;
    if (!Array.isArray(rendered.choices) || rendered.choices.length < 2) deckValid = false;
    for (const ch of rendered.choices) {
      if (!ch.id || !ch.label || !ch.hint || /\{[a-zA-Z0-9_]+\}/.test(ch.label)) deckValid = false;
    }
  }
  checks.eventDeck40PlusCompletePassed = deckValid;

  // Test 4：JSON.parse(JSON.stringify(world)) 序列化往返无损测试
  const c1 = createCreatorProfile('序列化主');
  const { world: w1 } = createWorld(c1, { tierId: 'tier2', investTierId: 'heavy', darkLaws: ['ni_dan_du', 'wei_dao_zong'], seed: 'json-rt-v3' });
  applyGenesisChoice(w1, 0, 'smite_prodigy');
  advanceClock(w1, c1, w1.sealHours);
  enterWorld(w1, { id: 'e1', name: '游侠甲', archetype: 'ranger_broker', trumps: ['mingtong'] });
  const firstChoiceId = w1.explorers[0].currentEvent?.choices?.[0]?.id;
  resolveExplorerEvent(w1, c1, 'e1', firstChoiceId);
  const roundTripped = JSON.parse(JSON.stringify(w1));
  const nextChoiceId = roundTripped.explorers[0].currentEvent?.choices?.[0]?.id;
  const contRes = resolveExplorerEvent(roundTripped, c1, 'e1', nextChoiceId);
  checks.jsonRoundTripPassed = Boolean(contRes.ok && Array.isArray(roundTripped.explorers[0].knownLaws) && roundTripped.ruleVersion === 'world-forge-v3');

  // Test 5：轮回点周上限硬封顶
  const c5 = createCreatorProfile('司命殿主', { hallTier: 3, hallName: '司命殿', inSeat: true, weeklyKarmaCap: 440 });
  const initReinc = c5.assets.reincarnation;
  for (let i = 0; i < 3; i++) {
    const { world: w5 } = createWorld(c5, { tierId: 'tier2', investTierId: 'standard', darkLaws: ['ni_dan_du'], seed: `cap-v3-${i}` });
    advanceClock(w5, c5, w5.totalHours);
  }
  const gainedReinc = c5.assets.reincarnation - initReinc;
  checks.weeklyKarmaCapPassed = c5.weeklyKarmaHarvested <= 440 && gainedReinc <= 440;

  // Test 6：真假劫云心理博弈 + 单人/全局限流
  const c3 = createCreatorProfile('劫云主');
  const { world: w3 } = createWorld(c3, { tierId: 'tier1', investTierId: 'heavy', darkLaws: ['ni_dan_du'], seed: 'trib-v3' });
  w3.authorityPoints = 4.5;
  advanceClock(w3, c3, w3.sealHours);
  enterWorld(w3, { id: 'target', name: '胆大劫主', trumps: [] });
  enterWorld(w3, { id: 'other', name: '路人乙', trumps: [] });
  const fakeCast = castTribulationWarning(w3, 'target', true);
  const xpBefore = w3.explorers[0].xp;
  const fakeRes = resolveTribulation(w3, 'target', 'body_temper');
  const tooSoon = castTribulationWarning(w3, 'target', true);
  w3.explorers[0].steps += 3;
  const fakeCast2 = castTribulationWarning(w3, 'target', true);
  resolveTribulation(w3, 'target', 'sect_shelter');
  w3.explorers[0].steps += 3;
  const overPerExp = castTribulationWarning(w3, 'target', false);
  const overGlobalFake = castTribulationWarning(w3, 'other', true);
  checks.tribulationMindAndCapsPassed = Boolean(
    fakeCast.ok && fakeRes.wasFake && fakeRes.bonus && w3.explorers[0].xp > xpBefore &&
    !tooSoon.ok && fakeCast2.ok && !overPerExp.ok && !overGlobalFake.ok && w3.fakeTribUsed === 2
  );

  // Test 7：真实玩家间情报黑市（10% 税、无空气赏金）
  const c4 = createCreatorProfile('黑市主');
  const { world: w4 } = createWorld(c4, { tierId: 'tier1', investTierId: 'standard', darkLaws: ['ni_dan_du', 'dao_guo_lv'], seed: 'intel-v3' });
  advanceClock(w4, c4, w4.sealHours);
  enterWorld(w4, { id: 'seller', name: '游侠卖密', archetype: 'ranger_broker' });
  enterWorld(w4, { id: 'buyer', name: '劫主买密', archetype: 'detective_raider' });
  w4.explorers[0].knownLaws.push('ni_dan_du');
  const postRes = postIntelListing(w4, 'seller', 'ni_dan_du');
  const buyRes = buyIntelListing(w4, 'buyer', postRes.listing.id);
  const sellerGot = w4.explorers[0].intelEarnedYi;
  const buyerPaid = w4.explorers[1].intelSpentYi;
  const taxBurned = w4.economyLedger.intelTaxBurnedYi;
  checks.intelMarketClosedLoopPassed = Boolean(postRes.ok && buyRes.ok && Math.abs(buyerPaid - sellerGot - taxBurned) < 0.002 && w4.explorers[1].knownLaws.includes('ni_dan_du'));

  // Test 8：假圣地死局诱饵埋伏交互（莽撞上门吃伏击暗伤 vs 打探侦查反阴老祖 10% 血）
  const c9 = createCreatorProfile('假圣地主');
  const { world: w9a } = createWorld(c9, { tierId: 'tier1', investTierId: 'standard', darkLaws: ['ni_dan_du'], fakeSanctuaryIdx: 0, seed: 'fake-a' });
  advanceClock(w9a, c9, w9a.sealHours);
  enterWorld(w9a, { id: 'rash', name: '莽撞客', trumps: [] });
  const rRash = stepExplorer(w9a, c9, 'rash', { type: 'assault_guardian', guardianIdx: 0, scoutFirst: false });

  const { world: w9b } = createWorld(c9, { tierId: 'tier1', investTierId: 'standard', darkLaws: ['ni_dan_du'], fakeSanctuaryIdx: 0, seed: 'fake-b' });
  advanceClock(w9b, c9, w9b.sealHours);
  enterWorld(w9b, { id: 'scout', name: '机敏客', trumps: [] });
  const rScout = stepExplorer(w9b, c9, 'scout', { type: 'assault_guardian', guardianIdx: 0, scoutFirst: true });
  checks.fakeSanctuaryInteractivePassed = Boolean(rRash.fakeHit && !rRash.fakeCountered && rScout.fakeCountered && !rScout.fakeHit);

  // Test 9：space_2 空间错位实装 + 暗招战报披露
  const spFight = runYidaoFight({
    specA: buildFighterSpec({ id: 'A', main: 'space', slots: ['law_2', 'guard', 'basic', 'break'] }),
    specB: buildFighterSpec({ id: 'B', main: 'sword', slots: ['guard', 'law_2', 'basic', 'break'], feintSlot: 1, feintTell: 'shield' }),
    seed: 'space-feint-v3',
    keepLog: true,
  });
  checks.spaceShiftAndFeintLogPassed =
    spFight.log.some((l) => l.text.includes('空间错位')) &&
    spFight.log.some((l) => l.text.includes('前兆与实招不符，竟是虚招'));

  checks.allPassed = Object.values(checks).every(Boolean);
  return checks;
}

// =========================================================================
// 3. 600 场造世界对抗矩阵（3 造物主 × 4 档封门时长 × 50 场）
// =========================================================================
function simulateSingleWorld(strategyId, tierId, simIndex) {
  const seed = `sim-v3-${strategyId}-${tierId}-${simIndex}`;
  const creator = createCreatorProfile('测试超脱主');
  const strat = CREATOR_STRATEGIES[strategyId];
  const opts = strat.buildOptions(tierId, seed);

  const created = createWorld(creator, opts);
  if (!created.ok) throw new Error(`建界失败: ${created.reason}`);
  const { world } = created;

  // 封门期：做出 3 次点名活人的《天道抉择》
  for (let idx = 0; idx < 3; idx++) {
    applyGenesisChoice(world, idx, strat.genesisChoices[idx]);
  }

  // 校验封门发育期不可进入
  if (enterWorld(world, { id: 'early' }).ok) throw new Error('漏洞：封门发育期允许外人进入！');

  // 推进封门发育时长，跨入界门洞开期
  advanceClock(world, creator, world.sealHours);

  // 5 名混合性格探索者分 5 波陆续进场
  const openSpan = Math.max(2, world.openEndHour - world.sealHours);
  const waveHours = [
    world.sealHours + openSpan * 0.06,
    world.sealHours + openSpan * 0.24,
    world.sealHours + openSpan * 0.42,
    world.sealHours + openSpan * 0.62,
    world.sealHours + openSpan * 0.78,
  ];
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
            if (exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin') {
              buyIntelListing(world, exp.id);
            }
            let safety = 24;
            while (exp.status === 'active' && world.phase !== 'plundered' && world.phase !== 'extracted' && safety-- > 0) {
              const act = decideExplorerAction(world, exp);
              stepExplorer(world, creator, exp.id, act);

              if (exp.status === 'active' && exp.archetype === 'ranger_broker') {
                for (const lId of exp.knownLaws) {
                  if (!exp.postedIntelLaws.includes(lId)) postIntelListing(world, exp.id, lId);
                }
              }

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
      if (enterWorld(world, { id: 'late' }).ok) throw new Error('漏洞：末劫闭门只出不进失效！');
      rushBlockedChecked = true;
    }

    if (world.phase === 'plundered' || world.phase === 'extracted') break;
    advanceClock(world, creator, 0.5);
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
      netProfitSumYi: 0, totalPaidSumYi: 0, stepsSum: 0, guardiansBrokenSum: 0, lawsBrokenSum: 0,
      zeroLootRetreats: 0,
    };
  }
  for (const d of DARK_LAWS) {
    byDarkLaw[d.id] = { name: d.name, worldsUsed: 0, triggered: 0, killed: 0, discovered: 0, countered: 0, worldsDefended: 0 };
  }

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
          st.guardiansBrokenSum += exp.guardiansDefeated;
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
const greedyBot = worldSim.archetypeSummary.greedy_looter;
const assassin = worldSim.archetypeSummary.stealth_assassin;

const gates = {
  mirror48to52: yidao.mirrorPassed,
  lawBalance43to57Spread14: yidao.lawBalancePassed,
  blindAiFair60to72vs42to52: yidao.blindPassed,
  interactiveAndNoLeak: yidao.interactivePassed,
  unitTestsAllPassed: unitTests.allPassed,
  tribLimitsStrictlyHeld: worldSim.maxTribPerExplorerObserved <= 2 && worldSim.maxFakeTribPerWorldObserved <= 2,
  balancedBeatsTurtleAndGreedy: bal.avgNetProfitYi > tur.avgNetProfitYi && bal.roiPct > tur.roiPct && bal.avgNetProfitYi > grd.avgNetProfitYi,
  turtleProfitableAndGreedyLoses: tur.avgNetProfitYi > 0 && grd.avgNetProfitYi < 0,
  balancedDefend55to72: bal.defendRate >= 55 && bal.defendRate <= 72,
  turtleDefend68to86: tur.defendRate >= 68 && tur.defendRate <= 86,
  greedyDefend15to48: grd.defendRate >= 15 && grd.defendRate <= 48,
  detectivePositiveRoi: det.roiPct >= 40 && det.roiPct <= 240,
  assassinPositiveRoi: assassin.roiPct >= 0 && assassin.roiPct <= 140,
  recklessAndGreedyLose: reck.roiPct < 0 && greedyBot.roiPct < 0,
  rangerRiskySmallProfit: rngBot.failOrEmptyRate >= 16 && rngBot.failOrEmptyRate <= 38 && rngBot.roiPct >= 4 && rngBot.roiPct <= 35,
  noRunawayPrinting: worldSim.macroSummary.explorersAggregateRoiPct <= 45,
};
const allGatesPassed = Object.values(gates).every(Boolean);

const report = {
  generatedAt: new Date().toISOString(),
  elapsedMs,
  eventDeckCount: WORLD_EVENT_DECK.length,
  yidao,
  unitTests,
  worldSim,
  gates,
  allGatesPassed,
};
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

console.log('====================================================================');
console.log(`《这仙我修定了》造世界 + 弈道盘 v3 活世界引擎全门禁报告（耗时 ${elapsedMs}ms）`);
console.log('====================================================================');
console.log('\n【一、弈道盘 PVP 内核与 2,700 场十法则循环赛】');
console.log(`- ${yidao.mirrorGames.toLocaleString()} 场镜像 A 侧胜率：${yidao.mirrorWinRateA}% [${gates.mirror48to52 ? 'PASS' : 'FAIL'}]（均 ${yidao.mirrorAvgRounds} 合）`);
console.log(`- 2,700 场 10×10 极差：${yidao.lawSpread}% [${gates.lawBalance43to57Spread14 ? 'PASS' : 'FAIL'}] | ${yidao.lawRates.map((r) => `${r.name}${r.winRate}%`).join(' / ')}`);
console.log(`- 双环法则克制（360 场）：${yidao.ringCounterWinRate}%`);
console.log(`- 极简 4 招+1 暗招无透视盲推（200 场）：推理 ${yidao.blindSmartWinRate}%（中暗招 ${yidao.blindSmartAvgFeints}） vs 莽撞 ${yidao.blindDumbWinRate}%（中暗招 ${yidao.blindDumbAvgFeints}） [${gates.blindAiFair60to72vs42to52 ? 'PASS' : 'FAIL'}]`);
console.log(`- v3 专项单测（事件库 ${WORLD_EVENT_DECK.length} 张）：${JSON.stringify(unitTests)}`);

console.log('\n【二、600 场造世界对抗 · 造物主 3 流派】');
for (const s of Object.values(worldSim.strategySummary)) {
  console.log(`  · ${s.name.padEnd(10)} | 守界率 ${String(s.defendRate).padStart(5)}% | 均净利 ${s.avgNetProfitYi >= 0 ? '+' : ''}${s.avgNetProfitYi.toFixed(2)} 亿 | ROI ${s.roiPct >= 0 ? '+' : ''}${s.roiPct}% | 均干预 ${s.avgInterventions} 次`);
}

console.log('\n【三、4 档封门养界时长（速局 6h / 半日 12h / 一日 24h / 绝世 36h）】');
for (const t of Object.values(worldSim.tierSummary)) {
  console.log(`  · ${t.name.padEnd(12)} | 均池 ${t.avgPoolYi.toFixed(2)} 亿 | 守界率 ${String(t.defendRate).padStart(5)}% | 均净利 ${t.avgNetProfitYi >= 0 ? '+' : ''}${t.avgNetProfitYi.toFixed(2)} 亿 (ROI ${t.roiPct}%)`);
}

console.log('\n【四、5 类域外探索者真实盈亏 EV（事件卡驱动）】');
for (const a of Object.values(worldSim.archetypeSummary)) {
  console.log(`  · ${a.name.padEnd(8)} | 破界心 ${String(a.coreBreakRate).padStart(4)}% | 撤退 ${String(a.retreatRate).padStart(4)}% | 败/空手 ${String(a.failOrEmptyRate).padStart(4)}% | 均净利 ${a.avgNetProfitYi >= 0 ? '+' : ''}${a.avgNetProfitYi.toFixed(2)} 亿 (ROI ${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%) | 均 ${a.avgSteps} 步`);
}

console.log('\n【五、8 条纯稀缺硬通货逆天暗法则坑杀与破律】');
for (const d of Object.values(worldSim.darkLawSummary)) {
  console.log(`  · ${d.name.padEnd(6)} | 登场 ${String(d.worldsUsed).padStart(3)} | 守界 ${String(d.defendRateWhenUsed).padStart(5)}% | 触发/场 ${String(d.triggerPerWorld).padStart(4)} | 坑杀 ${String(d.killRatePct).padStart(4)}% | 识破 ${String(d.discoverRatePct).padStart(4)}% | 破律 ${String(d.counterRatePct).padStart(4)}%`);
}

console.log('\n【六、全服宏观经济总账（零空气印钞校验）】');
console.log(`  · 探索侧总支出：${worldSim.macroSummary.explorersTotalPaidYi} 亿 | 总收入：${worldSim.macroSummary.explorersTotalGotYi} 亿 | 净差：${worldSim.macroSummary.explorersNetBalanceYi >= 0 ? '+' : ''}${worldSim.macroSummary.explorersNetBalanceYi} 亿（整体 ROI ${worldSim.macroSummary.explorersAggregateRoiPct}%）`);
console.log(`  · 天道销毁水槽：${worldSim.macroSummary.totalBurnedSinkYi} 亿 | 真实黑市成交：${worldSim.macroSummary.totalIntelTradedYi} 亿 | 自然灵气池实发：${worldSim.macroSummary.totalNaturalAuraPaidYi} 亿`);

console.log('\n【七、门禁总检】');
for (const [k, v] of Object.entries(gates)) console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
if (!allGatesPassed) process.exitCode = 1;
