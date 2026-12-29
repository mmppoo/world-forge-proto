/**
 * 4×4 单屏活沙盘 + 弈道盘 全套自动化门禁与 600 场对抗模拟脚本（scripts/test-and-sim.mjs）
 *
 * 自动化硬门禁清单：
 * 1. 弈道盘 2,000 场对称镜像：A 侧胜率 ∈ [48%, 52%]
 * 2. 2,700 场 10×10 十大法则循环赛：全法则胜率 ∈ [43%, 57%]，极差 ≤ 14%
 * 3. 极简 4 招+1 暗招无透视盲推（200 场）：推理 ∈ [60%, 72%] vs 莽撞 ∈ [42%, 52%]
 * 4. 沙盘专项逻辑严检（10 项全部必过）：
 *    (1) 暗法则牌 100% 零仙晶消耗（且基建牌 0 稀缺硬通货）
 *    (2) 封门越久老祖境界/战力严格递增（横向 4 档 + 单界逐阶突破）
 *    (3) 10 种相邻连锁异变全部触发验证
 *    (4) 四邻感知严格零泄密且方位 100% 准确
 *    (5) 白骨残灯记录与黑雾下可见性验证
 *    (6) 反利用连锁破局（引雷炸剑冢 / 清泉破毒教 / 反夺血炉 / 断绝灵破雷狱）真实生效
 *    (7) 假界心探识拆穿 vs 鲁莽中伏双分支验证
 *    (8) 轮回点周上限 440 硬封顶验证
 *    (9) 真假劫云心理博弈 + 单目标/全局限流验证
 *    (10) JSON.parse(JSON.stringify(world)) 往返 100% 无损（零 Set）
 * 5. 600 场 4×4 沙盘对抗模拟（3 造物主 × 4 档封门时长 × 50 场）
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
  BOARD_SIZE,
  BOARD_CARDS,
  BOARD_CARD_BY_ID,
  INFRA_CARD_IDS,
  DARK_LAW_CARD_IDS,
  BOARD_SYNERGIES,
  DIRS,
  inBounds,
  getBoardCardCost,
} from '../src/engine/boardData.js';
import {
  buildFighterSpec,
  createYidaoSession,
  runYidaoFight,
  createRng,
} from '../src/engine/yidaoKernel.js';
import {
  createCreatorProfile,
  createEmptyBoard,
  placeBoardCard,
  evaluateBoard,
  createBoardWorld,
  advanceBoardClock,
  enterBoardWorld,
  stepBoardTile,
  scoutBoardTile,
  interactTreasureTile,
  triggerTileCounterplay,
  getCoreDefenseStatus,
  getExplorerBoardView,
  computeNeighborSignals,
  postCoordIntel,
  buyCoordIntel,
  creatorGridIntervene,
  resolveBoardTribulation,
  extractBoardWorld,
} from '../src/engine/boardSim.js';
import {
  BOARD_CREATOR_STRATEGIES,
  BOARD_CREATOR_STRATEGY_IDS,
  BOARD_EXPLORER_ARCHETYPES,
  BOARD_EXPLORER_ARCHETYPE_IDS,
  buildBoardBotConfig,
  runBoardExplorerLoop,
} from '../src/engine/boardBots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.resolve(__dirname, '../sim-report.json');

// =========================================================================
// 1. 弈道盘 2,000 场对称镜像 + 2,700 场十法则循环赛 + 200 场无透视盲推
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

  // 交互式桌面零隐私泄漏校验
  const sess = createYidaoSession({
    specA: buildFighterSpec({ id: 'P', name: '试玩道友', styleId: 'sword_rush', interventions: 3 }),
    specB: buildFighterSpec({ id: 'G', name: '折锋剑祖', styleId: 'thunder_ctrl', feintSlot: 1, feintTell: 'shield' }),
    seed: 'interactive-v4',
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
  };
}

// =========================================================================
// 2. 沙盘专项逻辑严检（10 项全部必过）
// =========================================================================
function runBoardUnitTests() {
  const checks = {};

  // Check 1：暗法则牌 100% 零仙晶/零星砂/零大宗消耗；基建牌 100% 零稀缺硬通货消耗
  let darkLawZeroXianjing = DARK_LAW_CARD_IDS.length === 6 && INFRA_CARD_IDS.length === 6 && BOARD_CARDS.length === 14;
  for (const tier of WORLD_TIERS) {
    for (const id of DARK_LAW_CARD_IDS) {
      const c = getBoardCardCost(id, tier.id);
      for (const ck of COMMON_RESOURCE_KEYS) if ((c[ck] || 0) !== 0) darkLawZeroXianjing = false;
      for (const rk of RARE_RESOURCE_KEYS) if (!((c[rk] || 0) > 0)) darkLawZeroXianjing = false;
    }
    for (const id of INFRA_CARD_IDS) {
      const c = getBoardCardCost(id, tier.id);
      for (const rk of RARE_RESOURCE_KEYS) if ((c[rk] || 0) !== 0) darkLawZeroXianjing = false;
      if (!((c.xianjing || 0) > 0)) darkLawZeroXianjing = false;
    }
  }
  checks.check1_darkLawZeroXianjing = darkLawZeroXianjing;

  // Check 2：封门越久老祖境界/战力严格递增（横向 4 档 + 纵向单界 5 阶真实破境 + 《界史快讯》每条 ≤35 字）
  const r1 = resolveTierInvest('tier1', 'standard');
  const r2 = resolveTierInvest('tier2', 'standard');
  const r3 = resolveTierInvest('tier3', 'standard');
  const r4 = resolveTierInvest('tier4', 'standard');
  const crossMonotonic =
    r1.sealHours < r2.sealHours && r2.sealHours < r3.sealHours && r3.sealHours < r4.sealHours &&
    r1.nativeGuardianPowerMul < r2.nativeGuardianPowerMul &&
    r2.nativeGuardianPowerMul < r3.nativeGuardianPowerMul &&
    r3.nativeGuardianPowerMul < r4.nativeGuardianPowerMul &&
    r1.yieldMult < r2.yieldMult && r2.yieldMult < r3.yieldMult && r3.yieldMult < r4.yieldMult;

  const cGrow = createCreatorProfile('封门主');
  const { world: wGrow } = createBoardWorld(cGrow, { tierId: 'tier3', investTierId: 'standard', presetId: 'balanced_bait_board', seed: 'grow-b4' });
  const gTile = wGrow.tiles[1][1]; // jian_zhong
  const p0 = gTile.power;
  const lv0 = gTile.level;
  const rm0 = gTile.realmLabel;
  advanceBoardClock(wGrow, cGrow, 5);
  const pMid = gTile.power;
  const lvMid = gTile.level;
  advanceBoardClock(wGrow, cGrow, 7); // 12h 满封门
  const pFinal = gTile.power;
  const lvFinal = gTile.level;
  const rmFinal = gTile.realmLabel;
  const chronicleShort = wGrow.chronicle.length >= 5 && wGrow.chronicle.every((c) => c.text.length <= 35);
  checks.check2_sealGrowthMonotonic = Boolean(
    crossMonotonic && wGrow.phase === 'open' && lv0 === 1 && lvMid > lv0 && lvFinal === 6 &&
    p0 < pMid && pMid < pFinal && rm0 !== rmFinal && chronicleShort
  );

  // Check 3：10 种相邻连锁异变全部触发验证
  const gA = [
    ['ling_quan', 'dan_zong', 'ni_dan', 'bao_ge'],
    ['lei_chi', 'jian_zhong', 'world_core', 'tan_lan'],
    ['jue_ling', 'ni_feng', 'gu_chao', 'xue_ji'],
    ['zhe_shou', 'ling_quan', 'gu_chao', 'ling_quan'],
  ];
  const evalAll10 = evaluateBoard(gA, 'tier4', 'standard');
  const all10Ids = BOARD_SYNERGIES.map((s) => s.id);
  const all10Triggered = all10Ids.every((id) => evalAll10.uniqueSynergyIds.includes(id));
  checks.check3_all10SynergiesTriggered = Boolean(all10Triggered && all10Ids.length === 10);

  // Check 4：四邻感知严格零泄密且方位 100% 准确
  const cFog = createCreatorProfile('迷雾主');
  const { world: wFog } = createBoardWorld(cFog, { tierId: 'tier2', investTierId: 'standard', presetId: 'balanced_bait_board', seed: 'fog-v4' });
  advanceBoardClock(wFog, cFog, wFog.sealHours);
  enterBoardWorld(wFog, { id: 'fog1', name: '探路客', entryCoord: [0, 0] });
  const fogView = getExplorerBoardView(wFog, 'fog1');
  let fogNoLeak = true;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = fogView.gridView[r][c];
      if (!cell.explored) {
        if ('cardId' in cell || 'displayName' in cell || 'power' in cell) fogNoLeak = false;
      }
    }
  }
  // 校验 (0,0) 四邻信号：东 (0,1) 是 dan_zong（枯药魔教 -> 腥），南 (1,0) 是 lei_chi（雷），北/西越界为 null
  const sig00 = fogView.gridView[0][0].neighborSignals;
  const sigAccurate = sig00.east === '腥' && sig00.south === '雷' && sig00.north === null && sig00.west === null;
  // 校验假界心与真界心在四邻信号下完全不可区分（都只显示 '煞'）
  const sigCoreNb = computeNeighborSignals(wFog, 1, 2); // world_core=(1,2), fake_core=(2,1)
  const sigFakeNb = computeNeighborSignals(wFog, 2, 2); // west=(2,1) fake_core, north=(1,2) world_core
  const coresIndistinguishable = sigFakeNb.west === '煞' && sigFakeNb.north === '煞' && sigCoreNb.west === '煞';
  checks.check4_fogSignalsZeroLeakAndAccurate = Boolean(fogNoLeak && sigAccurate && coresIndistinguishable);

  // Check 5：白骨残灯记录与黑雾下可见性验证
  const cBone = createCreatorProfile('白骨主');
  const { world: wBone } = createBoardWorld(cBone, { tierId: 'tier2', investTierId: 'standard', presetId: 'balanced_bait_board', seed: 'bone-v4' });
  advanceBoardClock(wBone, cBone, wBone.sealHours);
  enterBoardWorld(wBone, { id: 'victim', name: '铁剑莽客', entryCoord: [0, 0] });
  stepBoardTile(wBone, cBone, 'victim', 0, 1); // dan_zong
  wBone.explorers[0].hpPct = 0.20;
  stepBoardTile(wBone, cBone, 'victim', 0, 2); // ni_dan -> 毒毙，在 (0,2) 亮起白骨残灯
  const victimDead = wBone.explorers[0].status === 'dead';
  enterBoardWorld(wBone, { id: 'later', name: '后来客', entryCoord: [3, 0] });
  const laterView = getExplorerBoardView(wBone, 'later');
  const boneCell = laterView.gridView[0][2];
  checks.check5_boneLanternVisibleInFog = Boolean(
    victimDead && boneCell.fog === true && boneCell.hasBoneLantern === true && boneCell.boneLanternText.includes('铁剑莽客')
  );

  // Check 6：反利用连锁破局（引雷炸剑冢 / 炼清泉破毒教 / 反夺血炉撞界心 / 断绝灵破雷狱）全部真实生效验证
  const cCnt = createCreatorProfile('反制主');
  const gCnt = [
    ['ling_quan', 'dan_zong', 'ni_dan', 'bao_ge'],
    ['lei_chi', 'jian_zhong', 'world_core', 'tan_lan'],
    ['jue_ling', 'fake_core', 'gu_chao', 'xue_ji'],
    [null, 'bao_ge', 'ling_quan', null],
  ];
  const { world: wCnt } = createBoardWorld(cCnt, { tierId: 'tier4', investTierId: 'standard', grid: gCnt, seed: 'cnt-v4' });
  advanceBoardClock(wCnt, cCnt, wCnt.sealHours);
  enterBoardWorld(wCnt, { id: 'hero', name: '破局奇才', entryCoord: [0, 0] }); // ling_quan -> hasSpringWater = true
  // ① 走 (0,1) 枯药魔教 -> 触发「炼清泉破毒教！」
  stepBoardTile(wCnt, cCnt, 'hero', 0, 1);
  const resPurge = triggerTileCounterplay(wCnt, cCnt, 'hero', 0, 1, 'purge_poison_sect');
  const purgeOk = Boolean(resPurge.ok && wCnt.tiles[0][1].hpPct <= 0.66 && wCnt.explorers[0].brokenLaws.includes('ni_dan_du'));
  // ② 走 (1,0) 雷池 -> 触发「引雷灌剑冢！」
  stepBoardTile(wCnt, cCnt, 'hero', 1, 0);
  const resThunder = triggerTileCounterplay(wCnt, cCnt, 'hero', 1, 0, 'divert_thunder_sword');
  const thunderOk = Boolean(resThunder.ok && wCnt.tiles[1][1].hpPct <= 0.56);
  // ③ 走 (2,0) 绝灵死域 -> 触发「断绝灵破雷狱！」
  stepBoardTile(wCnt, cCnt, 'hero', 2, 0);
  const resVoid = triggerTileCounterplay(wCnt, cCnt, 'hero', 2, 0, 'sever_void_thunder');
  const voidOk = Boolean(resVoid.ok && wCnt.explorers[0].brokenLaws.includes('jue_ling_chao'));
  // ④ 另派一客从 (2,3) 血祭进场 -> 触发「反夺血炉撞界心！」
  enterBoardWorld(wCnt, { id: 'hero2', name: '夺炉奇才', entryCoord: [2, 3] });
  const shieldBefore = getCoreDefenseStatus(wCnt).startShieldPct;
  const resBlood = triggerTileCounterplay(wCnt, cCnt, 'hero2', 2, 3, 'hijack_blood_furnace');
  const shieldAfter = getCoreDefenseStatus(wCnt).startShieldPct;
  const bloodOk = Boolean(resBlood.ok && wCnt.coreShieldPenalty >= 0.25 && shieldAfter < shieldBefore);
  checks.check6_counterplaysRealEffects = Boolean(purgeOk && thunderOk && voidOk && bloodOk);

  // Check 7：假界心探识拆穿 vs 鲁莽硬撞中伏双分支验证
  const cFk = createCreatorProfile('假核主');
  const { world: wFk } = createBoardWorld(cFk, { tierId: 'tier2', investTierId: 'standard', presetId: 'balanced_bait_board', seed: 'fake-core-v4' });
  advanceBoardClock(wFk, cFk, wFk.sealHours);
  // 假界心位于 (2,1)，先派莽夫从 (3,1) 进场直接硬撞 (2,1)
  enterBoardWorld(wFk, { id: 'rash', name: '鲁莽客', entryCoord: [3, 1] });
  interactTreasureTile(wFk, 'rash', 3, 1, 'refuse');
  const hpBeforeRash = wFk.explorers[0].hpPct;
  stepBoardTile(wFk, cFk, 'rash', 2, 1); // 未探识硬撞假界心！
  const rashHurt = wFk.explorers[0].hpPct < hpBeforeRash - 0.30;

  // 新开同图，派机敏客从 (3,1) 先探识 (2,1) 拆穿假界心！
  const { world: wFk2 } = createBoardWorld(cFk, { tierId: 'tier2', investTierId: 'standard', presetId: 'balanced_bait_board', seed: 'fake-core-v4b' });
  advanceBoardClock(wFk2, cFk, wFk2.sealHours);
  enterBoardWorld(wFk2, { id: 'smart', name: '探识客', entryCoord: [3, 1] });
  interactTreasureTile(wFk2, 'smart', 3, 1, 'refuse');
  const powBefore = wFk2.explorers[0].power;
  const scoutRes = scoutBoardTile(wFk2, 'smart', 2, 1);
  const hpAfterScout = wFk2.explorers[0].hpPct;
  stepBoardTile(wFk2, cFk, 'smart', 2, 1); // 拆穿后再安全走过无伤害
  const smartWin = Boolean(scoutRes.ok && scoutRes.exposedFakeCore && wFk2.explorers[0].power > powBefore && wFk2.explorers[0].hpPct === hpAfterScout);
  checks.check7_fakeCoreScoutVsAmbush = Boolean(rashHurt && smartWin);

  // Check 8：轮回点周上限 440 硬封顶验证
  const cCap = createCreatorProfile('司命殿主', { hallTier: 3, hallName: '司命殿', inSeat: true, weeklyKarmaCap: 440 });
  const initReinc = cCap.assets.reincarnation;
  for (let i = 0; i < 3; i++) {
    const { world: wCap } = createBoardWorld(cCap, { tierId: 'tier2', investTierId: 'standard', presetId: 'turtle_iron_board', seed: `cap-b4-${i}` });
    advanceBoardClock(wCap, cCap, wCap.totalHours);
  }
  const gainedReinc = cCap.assets.reincarnation - initReinc;
  checks.check8_weeklyKarmaCap440 = Boolean(cCap.weeklyKarmaHarvested <= 440 && gainedReinc <= 440);

  // Check 9：真假劫云心理博弈 + 单人/全局限流验证
  const cTr = createCreatorProfile('天劫主');
  const { world: wTr } = createBoardWorld(cTr, { tierId: 'tier2', investTierId: 'heavy', presetId: 'balanced_bait_board', seed: 'trib-b4' });
  wTr.authorityPoints = 4.0;
  advanceBoardClock(wTr, cTr, wTr.sealHours);
  enterBoardWorld(wTr, { id: 't1', name: '目标甲', entryCoord: [0, 0] });
  enterBoardWorld(wTr, { id: 't2', name: '目标乙', entryCoord: [3, 0] });
  const f1 = creatorGridIntervene(wTr, cTr, { kind: 'trib_fake', targetId: 't1' });
  const powPre = wTr.explorers[0].power;
  const rFake = resolveBoardTribulation(wTr, cTr, 't1', 'temper'); // 赌赢假劫云涨战力
  const tooSoon = creatorGridIntervene(wTr, cTr, { kind: 'trib_fake', targetId: 't1' }); // 间隔<3步必拦
  wTr.explorers[0].steps += 3;
  const f2 = creatorGridIntervene(wTr, cTr, { kind: 'trib_fake', targetId: 't1' });
  resolveBoardTribulation(wTr, cTr, 't1', 'hold');
  wTr.explorers[0].steps += 3;
  const overSingle = creatorGridIntervene(wTr, cTr, { kind: 'trib_real', targetId: 't1' }); // 单人上限 2 次必拦
  const overGlobalFake = creatorGridIntervene(wTr, cTr, { kind: 'trib_fake', targetId: 't2' }); // 全界假劫上限 2 次必拦
  checks.check9_tribulationMindAndCaps = Boolean(
    f1.ok && rFake.ok && rFake.wasFake && rFake.bonus && wTr.explorers[0].power > powPre &&
    !tooSoon.ok && f2.ok && !overSingle.ok && !overGlobalFake.ok && wTr.fakeTribUsed === 2
  );

  // Check 10：JSON.parse(JSON.stringify(world)) 序列化往返 100% 无损（零 Set）
  const cJson = createCreatorProfile('序列化主');
  const { world: wJson } = createBoardWorld(cJson, { tierId: 'tier2', investTierId: 'heavy', presetId: 'balanced_bait_board', seed: 'json-b4' });
  advanceBoardClock(wJson, cJson, wJson.sealHours);
  enterBoardWorld(wJson, { id: 'j1', name: '旅者', entryCoord: [0, 0] });
  stepBoardTile(wJson, cJson, 'j1', 1, 0);
  postCoordIntel(wJson, 'j1', 1, 0);
  const rt = JSON.parse(JSON.stringify(wJson));
  enterBoardWorld(rt, { id: 'j2', name: '买家', entryCoord: [3, 0] });
  const buyRt = buyCoordIntel(rt, 'j2');
  const stepRt = stepBoardTile(rt, cJson, 'j2', 3, 1);
  const extRt = extractBoardWorld(rt, cJson);
  checks.check10_jsonRoundTripZeroSet = Boolean(
    buyRt.ok && stepRt.ok && extRt.ok && rt.ruleVersion === 'world-forge-board-v4' && Array.isArray(rt.explorers[0].explored)
  );

  checks.allPassed = Object.values(checks).every(Boolean);
  return checks;
}

// =========================================================================
// 3. 600 场 4×4 活沙盘对抗模拟（3 造物主 × 4 档封门时长 × 50 场）
// =========================================================================
function simulateSingleBoardWorld(strategyId, tierId, simIndex) {
  const seed = `board-sim-v4-${strategyId}-${tierId}-${simIndex}`;
  const rng = createRng(seed);
  const creator = createCreatorProfile('沙盘超脱主');
  const strat = BOARD_CREATOR_STRATEGIES[strategyId];
  const opts = strat.buildOptions(tierId, seed);

  const created = createBoardWorld(creator, opts);
  if (!created.ok) throw new Error(`沙盘建界失败 (${strategyId}/${tierId}): ${created.reason}`);
  const { world } = created;

  // 校验封门期禁入
  if (enterBoardWorld(world, { id: 'early' }).ok) throw new Error('漏洞：封门发育期允许外人进入！');

  // 推进封门期至开放
  advanceBoardClock(world, creator, world.sealHours);

  // 5 类探索者分 5 波陆续进场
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
    config: buildBoardBotConfig(archId, idx, seed),
  }));

  let rushChecked = false;
  while (world.phase !== 'extracted' && world.phase !== 'plundered') {
    if (world.phase === 'open') {
      for (const b of queue) {
        if (!b.entered && world.clockHour >= b.enterHour) {
          const res = enterBoardWorld(world, b.config);
          if (res.ok) {
            b.entered = true;
            runBoardExplorerLoop(world, creator, res.explorer, strat, rng);
          }
        }
      }
    }
    if (world.phase === 'rush' && !rushChecked) {
      if (enterBoardWorld(world, { id: 'late' }).ok) throw new Error('漏洞：末劫闭门只出不进失效！');
      rushChecked = true;
    }
    if (world.phase === 'extracted' || world.phase === 'plundered') break;
    advanceBoardClock(world, creator, 0.5);
  }

  return { world, creator };
}

function runBoardSimulations() {
  const GAMES_PER_CELL = 50; // 3 × 4 × 50 = 600 场
  const byStrategy = {};
  const byTier = {};
  const byArchetype = {};
  const byDarkLaw = {};

  for (const s of BOARD_CREATOR_STRATEGY_IDS) {
    byStrategy[s] = { name: BOARD_CREATOR_STRATEGIES[s].name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, interventionsSum: 0 };
  }
  for (const t of WORLD_TIERS) {
    byTier[t.id] = { name: t.name, games: 0, defended: 0, netProfitSumYi: 0, spentSumYi: 0, avgPoolYi: 0 };
  }
  for (const a of BOARD_EXPLORER_ARCHETYPE_IDS) {
    byArchetype[a] = {
      name: BOARD_EXPLORER_ARCHETYPES[a].name,
      runs: 0, brokeCore: 0, retreated: 0, dead: 0, evacuated: 0,
      netProfitSumYi: 0, totalPaidSumYi: 0, stepsSum: 0, counterplaysSum: 0, zeroLootRetreats: 0,
    };
  }
  for (const id of DARK_LAW_CARD_IDS) {
    byDarkLaw[id] = { name: BOARD_CARD_BY_ID[id].name, worldsUsed: 0, triggered: 0, killed: 0, discovered: 0, countered: 0, worldsDefended: 0 };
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

  for (const stratId of BOARD_CREATOR_STRATEGY_IDS) {
    for (const tier of WORLD_TIERS) {
      for (let i = 0; i < GAMES_PER_CELL; i++) {
        const { world } = simulateSingleBoardWorld(stratId, tier.id, i);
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

        const L = world.economyLedger;
        macro.explorersTotalPaidYi += L.explorersTotalPaidYi;
        macro.explorersTotalGotYi += L.explorersTotalGotYi;
        macro.forfeitedBurnedYi += L.forfeitedBurnedYi;
        macro.intelTradedYi += L.intelTradedYi;
        macro.intelTaxBurnedYi += L.intelTaxBurnedYi;
        macro.retreatTollBurnedYi += L.retreatTollBurnedYi;
        macro.naturalAuraPaidYi += L.naturalAuraPaidYi;

        for (const id of world.activeDarkLawCards) {
          const tel = world.lawTelemetry[id];
          byDarkLaw[id].worldsUsed += 1;
          if (defended) byDarkLaw[id].worldsDefended += 1;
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
          st.counterplaysSum += exp.counterplaysDone.length;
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
      avgCounterplays: Number((v.counterplaysSum / v.runs).toFixed(2)),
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
const boardChecks = runBoardUnitTests();
const boardSim = runBoardSimulations();
const elapsedMs = Date.now() - t0;

const bal = boardSim.strategySummary.balanced_bait_creator;
const tur = boardSim.strategySummary.turtle_iron_creator;
const grd = boardSim.strategySummary.greedy_naked_creator;
const det = boardSim.archetypeSummary.detective_raider;
const asn = boardSim.archetypeSummary.stealth_assassin;
const rngBot = boardSim.archetypeSummary.ranger_broker;
const reck = boardSim.archetypeSummary.reckless_raider;
const greedyBot = boardSim.archetypeSummary.greedy_looter;

const gates = {
  mirror48to52: yidao.mirrorPassed,
  lawBalance43to57Spread14: yidao.lawBalancePassed,
  blindAiFair60to72vs42to52: yidao.blindPassed,
  interactiveNoLeak: yidao.interactivePassed,
  board10ChecksAllPassed: boardChecks.allPassed,
  tribCapsStrictlyHeld: boardSim.maxTribPerExplorerObserved <= 2 && boardSim.maxFakeTribPerWorldObserved <= 2,
  balancedBeatsTurtleAndGreedy: bal.avgNetProfitYi > tur.avgNetProfitYi && bal.roiPct > tur.roiPct && bal.avgNetProfitYi > grd.avgNetProfitYi,
  turtleProfitableAndGreedyLoses: tur.avgNetProfitYi > 0 && grd.avgNetProfitYi < 0,
  balancedDefend55to75: bal.defendRate >= 55 && bal.defendRate <= 75,
  turtleDefend68to88: tur.defendRate >= 68 && tur.defendRate <= 88,
  greedyDefend10to48: grd.defendRate >= 10 && grd.defendRate <= 48,
  detectivePositiveRoi: det.roiPct >= 30 && det.roiPct <= 260,
  assassinPositiveRoi: asn.roiPct > 0 && asn.roiPct <= 160,
  rangerRiskySmallProfit: rngBot.failOrEmptyRate >= 12 && rngBot.failOrEmptyRate <= 42 && rngBot.roiPct >= 3 && rngBot.roiPct <= 45,
  recklessAndGreedyLose: reck.roiPct < 0 && greedyBot.roiPct < 0,
  noRunawayPrinting: boardSim.macroSummary.sinkCoversNaturalAura && boardSim.macroSummary.explorersAggregateRoiPct <= 45,
};
const allGatesPassed = Object.values(gates).every(Boolean);

const report = {
  generatedAt: new Date().toISOString(),
  ruleVersion: 'world-forge-board-v4',
  elapsedMs,
  yidao,
  boardChecks,
  boardSim,
  gates,
  allGatesPassed,
};
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

console.log('====================================================================');
console.log(`《这仙我修定了》4×4 活沙盘连锁造化 + 弈道盘 全门禁实测报告（耗时 ${elapsedMs}ms）`);
console.log('====================================================================');
console.log('\n【一、弈道盘 PVP 内核与 2,700 场十法则循环赛】');
console.log(`- ${yidao.mirrorGames.toLocaleString()} 场镜像 A 侧胜率：${yidao.mirrorWinRateA}% [${gates.mirror48to52 ? 'PASS' : 'FAIL'}]（均 ${yidao.mirrorAvgRounds} 合）`);
console.log(`- 2,700 场 10×10 极差：${yidao.lawSpread}% [${gates.lawBalance43to57Spread14 ? 'PASS' : 'FAIL'}] | ${yidao.lawRates.map((r) => `${r.name}${r.winRate}%`).join(' / ')}`);
console.log(`- 双环法则克制（360 场）：${yidao.ringCounterWinRate}%`);
console.log(`- 极简 4 招+1 暗招无透视盲推（200 场）：推理 ${yidao.blindSmartWinRate}% vs 莽撞 ${yidao.blindDumbWinRate}% [${gates.blindAiFair60to72vs42to52 ? 'PASS' : 'FAIL'}]`);

console.log('\n【二、10 项 4×4 沙盘专项逻辑严检】');
for (const [k, v] of Object.entries(boardChecks)) {
  if (k === 'allPassed') continue;
  console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
}

console.log('\n【三、600 场 4×4 沙盘对抗 · 造物主 3 流派】');
for (const s of Object.values(boardSim.strategySummary)) {
  console.log(`  · ${s.name.padEnd(10)} | 守界率 ${String(s.defendRate).padStart(5)}% | 均净利 ${s.avgNetProfitYi >= 0 ? '+' : ''}${s.avgNetProfitYi.toFixed(2)} 亿 | ROI ${s.roiPct >= 0 ? '+' : ''}${s.roiPct}% | 均干预 ${s.avgInterventions} 次`);
}

console.log('\n【四、4 档封门养界时长】');
for (const t of Object.values(boardSim.tierSummary)) {
  console.log(`  · ${t.name.padEnd(12)} | 均池 ${t.avgPoolYi.toFixed(2)} 亿 | 守界率 ${String(t.defendRate).padStart(5)}% | 均净利 ${t.avgNetProfitYi >= 0 ? '+' : ''}${t.avgNetProfitYi.toFixed(2)} 亿 (ROI ${t.roiPct}%)`);
}

console.log('\n【五、5 类迷雾探索者真实盈亏 EV】');
for (const a of Object.values(boardSim.archetypeSummary)) {
  console.log(`  · ${a.name.padEnd(8)} | 破核 ${String(a.coreBreakRate).padStart(4)}% | 撤退 ${String(a.retreatRate).padStart(4)}% | 阵亡 ${String(a.deathRate).padStart(4)}% | 败/空 ${String(a.failOrEmptyRate).padStart(4)}% | 均净利 ${a.avgNetProfitYi >= 0 ? '+' : ''}${a.avgNetProfitYi.toFixed(2)} 亿 (ROI ${a.roiPct >= 0 ? '+' : ''}${a.roiPct}%) | 均 ${a.avgSteps} 步 / 反制 ${a.avgCounterplays}`);
}

console.log('\n【六、全服宏观经济总账（零空气印钞校验）】');
console.log(`  · 探索侧总支出：${boardSim.macroSummary.explorersTotalPaidYi} 亿 | 总收入：${boardSim.macroSummary.explorersTotalGotYi} 亿 | 净差：${boardSim.macroSummary.explorersNetBalanceYi >= 0 ? '+' : ''}${boardSim.macroSummary.explorersNetBalanceYi} 亿（整体 ROI ${boardSim.macroSummary.explorersAggregateRoiPct}%）`);
console.log(`  · 天道销毁水槽：${boardSim.macroSummary.totalBurnedSinkYi} 亿 vs 自然灵气实发：${boardSim.macroSummary.totalNaturalAuraPaidYi} 亿（压住：${boardSim.macroSummary.sinkCoversNaturalAura}） | 黑市成交：${boardSim.macroSummary.totalIntelTradedYi} 亿`);

console.log('\n【七、总门禁判定】');
for (const [k, v] of Object.entries(gates)) console.log(`  ${v ? '[PASS]' : '[FAIL]'} ${k}`);
if (!allGatesPassed) process.exitCode = 1;
