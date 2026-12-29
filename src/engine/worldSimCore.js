/**
 * 修仙世界演化模拟器核心引擎（src/engine/worldSimCore.js）
 *
 * 真正的修仙世界演化模拟器（彻底告别卡牌/棋盘/扫雷）：
 * 1. 6 片相连的真实山河疆域、5~6 个活宗门、始终维持 12~18 位有名有姓的活本土修士
 * 2. 每推进 1 个演化纪元（1,500~10,000 仙年），真实运行：
 *    生老病死（寿尽坐化 / 折寿早夭）→ 闭关破境 → 暗法则物理异变（丹宗批量暴毙化枯药魔教、剑宗内乱化残剑遗脉、
 *    第一仙宗血祭失踪悬案、绝灵天潮迁徙、贪欲心魔）→ 宗门兼并大战与真实领土易主 → 新生天才接棒 → 熬出 2~4 位本界巅峰老祖
 * 3. 真实历史事件自动沉淀为各域茶馆传闻与古碑线索，供后续降临的域外修士打探推理
 * 4. 造物主天道上帝之手：封门期可「点化赐福 / 降灵潮 / 引大劫」；开放期可「降真假劫云（严格限流） / 赐法巅峰老祖 / 化身亲临截杀」
 * 5. 炼界萃取坍缩凝「世界道果」（超脱道位 +1 级），司命殿轮回点周上限 440/周 硬封顶，全史铭刻《永寂界碑》
 * 6. 100% 确定性种子派生、零 Set，JSON.parse(JSON.stringify(world)) 100% 无损往返
 */

import {
  BALANCE,
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  COMBAT_STYLE_BY_ID,
  addBundles,
  bundleValueYi,
  canAfford,
  formatBundleSummary,
  gainBundle,
  normalizeBundle,
  resolveTierInvest,
  scaleBundle,
  spendBundle,
} from './laws.js';
import {
  SIM_RULE_VERSION,
  TIER_SIM_SCHEDULE,
  CULTIVATION_REALMS,
  REGIONS,
  REGION_BY_ID,
  REGION_IDS,
  WORLD_ECOLOGIES,
  WORLD_ECOLOGY_BY_ID,
  WORLD_DARK_LAWS,
  WORLD_DARK_LAW_BY_ID,
  WORLD_DARK_LAW_IDS,
  SECT_DAOS,
  NPC_SURNAMES,
  NPC_GIVEN_NAMES,
  NPC_TRAITS,
  WORLD_PRESETS,
  getDarkLawCost,
  getEcologyCost,
  previewWorldCreationCost,
} from './worldConfig.js';
import {
  buildFighterSpec,
  createRng,
  createYidaoSession,
  hashStr,
  runYidaoFight,
} from './yidaoKernel.js';

const MAX_CHRONICLE = 90;
const MAX_RUMORS = 64;
const MAX_FALLEN_NPCS = 40;
const AUTH_EPS = 1e-6;
const WORLD_PREFIXES = ['太虚', '青冥', '紫霄', '玄黄', '赤明', '鸿蒙', '沧澜', '玉衡', '幽篁', '扶摇'];
const WORLD_SUFFIXES = ['大界', '古界', '灵原', '道域', '仙庭', '玄天', '劫墟', '山河'];

function roundAuth(val) {
  return Number(Number(val || 0).toFixed(2));
}

function hasAuthority(world, cost) {
  return (Number(world.authorityPoints) || 0) + AUTH_EPS >= cost;
}

function spendAuthority(world, cost) {
  world.authorityPoints = roundAuth(Math.max(0, (Number(world.authorityPoints) || 0) - cost));
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function pushCapped(arr, item, maxLen) {
  arr.push(item);
  if (arr.length > maxLen) arr.splice(0, arr.length - maxLen);
}

function pickOne(arr, rng) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function fmtYear(y) {
  if (y >= 10_000) return `${(y / 10_000).toFixed(1)}万仙年`;
  return `${Math.round(y)}仙年`;
}

// =========================================================================
// 一、造物主档案与创世初始化
// =========================================================================

export function createCreatorProfile(name = '无上超脱主', authorityOverride = null) {
  const harvestAuthority = {
    ...DEFAULT_HARVEST_AUTHORITY,
    ...(authorityOverride || {}),
  };
  return {
    name,
    daoFruitLevel: 0,
    daoFruitThicknessTotal: 0,
    title: '超脱 · 0 界道果',
    assets: normalizeBundle(INITIAL_CREATOR_ASSETS),
    harvestAuthority,
    weeklyKarmaHarvested: 0,
    monument: [], // 《永寂界碑》
    stats: {
      created: 0,
      extracted: 0,
      plundered: 0,
      fallenInvaders: 0,
    },
  };
}

function makeNpcName(world, rng) {
  const used = world.npcs.map((n) => n.name);
  for (let i = 0; i < 12; i++) {
    const nm = `${pickOne(NPC_SURNAMES, rng)}${pickOne(NPC_GIVEN_NAMES, rng)}`;
    if (!used.includes(nm)) return nm;
  }
  return `${pickOne(NPC_SURNAMES, rng)}${pickOne(NPC_GIVEN_NAMES, rng)}${world.nextNpcSeq}`;
}

function spawnNativeNpc(world, rng, opts = {}) {
  const id = `npc_${world.nextNpcSeq++}`;
  const sect = opts.sectId
    ? world.sects.find((s) => s.id === opts.sectId && s.alive)
    : pickOne(world.sects.filter((s) => s.alive), rng);
  const regionId = opts.regionId || (sect ? pickOne(sect.regionIds, rng) || sect.hqRegionId : pickOne(REGION_IDS, rng));
  const daoCfg = SECT_DAOS[sect?.dao || 'dao'] || SECT_DAOS.dao;
  const realmIdx = clamp(
    Number.isInteger(opts.realmIdx) ? opts.realmIdx : 1,
    0,
    world.simSchedule.apexRealmIdx
  );
  const realm = CULTIVATION_REALMS[realmIdx];
  const age = opts.age ?? Math.round(18 + rng() * 14);
  const maxAge = Math.round(realm.maxAge * (0.92 + rng() * 0.16));
  const name = opts.name || makeNpcName(world, rng);
  const trait1 = pickOne(NPC_TRAITS, rng);
  const trait2 = pickOne(NPC_TRAITS.filter((t) => t !== trait1), rng);

  const npc = {
    id,
    name,
    title: opts.title || (realmIdx >= 4 ? pickOne(daoCfg.titles, rng) : `${daoCfg.label}真传`),
    sectId: sect ? sect.id : null,
    regionId,
    age,
    maxAge,
    realmIdx,
    realmName: realm.name,
    lawId: daoCfg.lawId,
    styleId: daoCfg.styleId,
    power: Number((realm.powerMul * (0.94 + rng() * 0.12)).toFixed(3)),
    hpPct: 1.0,
    traits: [trait1, trait2],
    history: [
      `第 ${fmtYear(world.currentYear)}，${name}生于${REGION_BY_ID[regionId].name}，${sect ? `拜入${sect.name}` : '散修问道'}。`,
    ],
    alive: true,
    isPeakElder: false,
    guardsCore: false,
    blessedCount: 0,
    defeatedByInvader: false,
    deathYear: null,
    deathReason: null,
  };
  world.npcs.push(npc);
  world.simStats.npcsBorn += 1;
  return npc;
}

function addChronicle(world, text, kind = 'history', meta = {}) {
  pushCapped(
    world.chronicle,
    {
      year: world.currentYear,
      epoch: world.epochCount,
      kind,
      text,
      ...meta,
    },
    MAX_CHRONICLE
  );
}

function addRumor(world, rumor) {
  // 防止完全重复的同键传闻刷屏
  if (rumor.dedupeKey && world.rumors.some((r) => r.dedupeKey === rumor.dedupeKey)) return;
  pushCapped(
    world.rumors,
    {
      id: `rumor_${world.nextRumorSeq++}`,
      year: world.currentYear,
      ...rumor,
    },
    MAX_RUMORS
  );
}

/**
 * 开天创世：建立一座可实时演化的活修仙世界！
 */
export function createSimWorld(creator, opts = {}) {
  const tierId = opts.tierId && WORLD_TIER_BY_ID[opts.tierId] ? opts.tierId : 'tier1';
  const investTierId = opts.investTierId || 'standard';
  const ecologyId = opts.ecologyId && WORLD_ECOLOGY_BY_ID[opts.ecologyId] ? opts.ecologyId : 'lingqi_abundant';
  const coreRegionId = opts.coreRegionId && REGION_BY_ID[opts.coreRegionId] ? opts.coreRegionId : 'zhongzhou';
  const seed = opts.seed || `wsim-${Date.now()}-${creator.stats.created}`;
  const rng = createRng(seed);

  const preview = previewWorldCreationCost({
    tierId,
    investTierId,
    ecologyId,
    darkLaws: opts.darkLaws || [],
    extraRareBoost: opts.extraRareBoost || null,
  });

  if (!canAfford(creator.assets, preview.totalCost)) {
    return { ok: false, reason: '家底不足，无法支付开天养界与暗法则消耗' };
  }
  spendBundle(creator.assets, preview.totalCost);

  const resolved = preview.resolved;
  const tier = resolved.tier;
  const ecology = WORLD_ECOLOGY_BY_ID[ecologyId];
  const simSchedule = TIER_SIM_SCHEDULE[tier.id] || TIER_SIM_SCHEDULE.tier1;

  const worldName =
    opts.name ||
    `${WORLD_PREFIXES[hashStr(seed) % WORLD_PREFIXES.length]}${WORLD_SUFFIXES[hashStr(`${seed}|s`) % WORLD_SUFFIXES.length]}`;

  const yieldMult = Number((resolved.yieldMult + (ecology.yieldBonus || 0)).toFixed(3));
  const prizePoolBundle = normalizeBundle(resolved.investCost);
  const prizePoolValueYi = Number(bundleValueYi(prizePoolBundle).toFixed(2));
  const totalSpentValueYi = preview.totalCostValueYi;
  const naturalAuraPoolMaxYi = Number((prizePoolValueYi * BALANCE.economy.naturalAuraPoolRatio).toFixed(2));

  const avatarStyle = COMBAT_STYLE_BY_ID[opts.avatarStyleId] || COMBAT_STYLE_BY_ID.iron_array;
  const darkLaws = preview.appliedDarkLaws;
  const battleDarkLaws = darkLaws.map((id) => WORLD_DARK_LAW_BY_ID[id].battleLawId);

  // 初始化 6 片相连山河疆域
  const regions = REGIONS.map((r) => {
    const isCore = r.id === coreRegionId;
    const adjCore = r.neighbors.includes(coreRegionId);
    return {
      id: r.id,
      name: r.name,
      shortName: r.shortName,
      terrain: r.terrain,
      x: r.x,
      y: r.y,
      neighbors: [...r.neighbors],
      flavor: r.flavor,
      aura: clamp(r.baseAura + ecology.auraBonus + (isCore ? 12 : 0), 30, 140),
      population: r.basePop,
      ownerSectId: null,
      specialtyName: r.specialty,
      specialtyLeft: isCore ? 3 : 2,
      hasAncientStele: r.id === 'jinyuan' || r.id === 'beijing' || r.id === coreRegionId || ecologyId === 'ancient_ruins',
      coreLeakLevel: isCore ? 2 : adjCore ? 1 : 0,
      anomalies: [],
      deadInvaders: [],
      auraSurged: 0,
    };
  });

  // 初始化 6 大初始宗门（各据 1 域起步，演化中兼并易主！）
  const sectConfigs = [
    { id: 'sect_zhongzhou', regionId: 'zhongzhou', dao: 'array', alignment: '正道', fortune: 82 },
    { id: 'sect_nanhuang', regionId: 'nanhuang', dao: 'pill', alignment: '正道', fortune: 72 },
    { id: 'sect_beijing', regionId: 'beijing', dao: 'sword', alignment: '正道', fortune: 74 },
    { id: 'sect_donghai', regionId: 'donghai', dao: 'thunder', alignment: '正道', fortune: 75 },
    { id: 'sect_ximo', regionId: 'ximo', dao: 'blood', alignment: '魔道', fortune: 70 },
    { id: 'sect_jinyuan', regionId: 'jinyuan', dao: 'dao', alignment: '正道', fortune: 68 },
  ];

  const sects = sectConfigs.map((sc, idx) => {
    const daoCfg = SECT_DAOS[sc.dao];
    const sName = daoCfg.names[hashStr(`${seed}|sect|${idx}`) % daoCfg.names.length];
    const favoredBonus = ecology.favoredDao === sc.dao ? 14 : 0;
    const isFirstSect = sc.id === 'sect_zhongzhou';
    return {
      id: sc.id,
      name: sName,
      originalName: sName,
      dao: sc.dao,
      daoLabel: daoCfg.label,
      lawId: daoCfg.lawId,
      styleId: daoCfg.styleId,
      hqRegionId: sc.regionId,
      regionIds: [sc.regionId],
      disciples: Math.round(1_200 + rng() * 900 + (isFirstSect ? 600 : 0)),
      fortune: sc.fortune + favoredBonus,
      power: 1.0,
      alignment: sc.alignment,
      mutatedByLaw: null,
      isBloodAltarSect: isFirstSect && darkLaws.includes('xue_ji'),
      relations: {},
      alive: true,
      foundedYear: 0,
      leaderId: null,
      history: [`开天元年，${sName}在${REGION_BY_ID[sc.regionId].name}立宗开山。`],
    };
  });

  // 绑定初始疆域归属与宗门初始外交关系
  for (const s of sects) {
    const reg = regions.find((r) => r.id === s.hqRegionId);
    if (reg) reg.ownerSectId = s.id;
    for (const other of sects) {
      if (other.id === s.id) continue;
      if (s.alignment !== other.alignment) s.relations[other.id] = 'rival';
      else s.relations[other.id] = rng() < 0.35 ? 'ally' : 'neutral';
    }
  }

  const world = {
    ruleVersion: SIM_RULE_VERSION,
    id: `wsim_${hashStr(seed).toString(36)}`,
    name: worldName,
    creatorName: creator.name,
    seed,
    tierId: tier.id,
    tierName: tier.name,
    investTierId: resolved.investTierId,
    investTierName: resolved.investTierName,
    ecologyId,
    ecologyName: ecology.name,
    phase: 'sealing',
    clockHour: 0,
    sealHours: tier.sealHours,
    openHours: tier.openHours,
    rushHours: tier.rushHours,
    openEndHour: tier.sealHours + tier.openHours - tier.rushHours,
    totalHours: tier.totalHours,
    simSchedule,
    currentYear: 0,
    targetYears: simSchedule.targetYears,
    epochCount: 0,
    totalEpochs: simSchedule.totalEpochs,
    coreRegionId,
    darkLaws,
    battleDarkLaws,
    tierResolved: {
      yieldMult,
      nativeGuardianPowerMul: resolved.nativeGuardianPowerMul,
      nativeGuardianRealmRange: resolved.nativeGuardianRealmRange,
      realmCapLabel: resolved.realmCapLabel,
      invaderPowerScale: resolved.invaderPowerScale,
      eraKarma: resolved.eraKarma,
      daoFruitThickness: resolved.daoFruitThickness,
      daoFruitGain: resolved.daoFruitGain,
      allowedDarkLaws: resolved.allowedDarkLaws,
      formulaBreakdown: resolved.formulaBreakdown,
    },
    avatarConfig: {
      styleId: avatarStyle.id,
      styleName: avatarStyle.name,
      main: avatarStyle.main,
      slots: Array.isArray(opts.avatarSlots) ? [...opts.avatarSlots] : [...avatarStyle.defaultSlots],
      feintSlot: Number.isInteger(opts.avatarFeintSlot) ? opts.avatarFeintSlot : avatarStyle.defaultFeintSlot,
      feintTell: opts.avatarFeintTell || avatarStyle.defaultFeintTell,
    },
    investBundle: prizePoolBundle,
    ecologyCostBundle: preview.ecologyCost,
    darkLawCostBundle: preview.darkLawCost,
    totalSpentBundle: preview.totalCost,
    totalSpentValueYi,
    prizePoolBundle,
    prizePoolValueYi,
    yieldMult,
    naturalAuraPoolMaxYi,
    naturalAuraPoolRemainingYi: naturalAuraPoolMaxYi,
    authorityPoints: roundAuth(resolved.initAuthority),
    maxAuthorityPoints: 4.0,
    interventionsUsed: 0,
    fakeTribUsed: 0,
    bloodAltarCoreShield: 0,
    coreShieldPenalty: 0,
    greedCoreStacks: 0,
    regions,
    sects,
    npcs: [],
    fallenNpcs: [],
    nextNpcSeq: 1,
    nextRumorSeq: 1,
    nextInvaderSeq: 1,
    chronicle: [],
    rumors: [],
    explorers: [],
    intelMarket: [],
    godActionsLog: [],
    lawTelemetry: Object.fromEntries(
      WORLD_DARK_LAW_IDS.map((id) => [
        id,
        { simMutations: 0, triggered: 0, killed: 0, discovered: 0, countered: 0 },
      ])
    ),
    simStats: {
      sectWars: 0,
      territoryChanges: 0,
      npcsBorn: 0,
      npcsDiedOldAge: 0,
      npcsDiedWar: 0,
      npcsDiedDarkLaw: 0,
      breakthroughs: 0,
      peakElderMaxRealmIdx: 1,
      peakElderAvgPower: 0.75,
    },
    economyLedger: {
      explorersTotalPaidYi: 0,
      explorersTotalGotYi: 0,
      forfeitedToCreatorYi: 0,
      forfeitedBurnedYi: 0,
      intelTradedYi: 0,
      intelTaxBurnedYi: 0,
      retreatTollBurnedYi: 0,
      naturalAuraPaidYi: 0,
    },
    result: null,
  };

  // 生成初始 16 位活本土修士（分布于 6 域宗门）
  for (let i = 0; i < 16; i++) {
    const sect = sects[i % sects.length];
    spawnNativeNpc(world, rng, {
      sectId: sect.id,
      regionId: sect.hqRegionId,
      realmIdx: i < 6 ? 2 : 1,
      age: Math.round(22 + rng() * 35),
    });
  }
  syncSectsAndPeakElders(world, rng);

  addChronicle(
    world,
    `开天元年，${creator.name}耗资 ${totalSpentValueYi.toFixed(1)} 亿开辟「${worldName}」（${ecology.name}），六域山河初定、六宗开山立道！`,
    'genesis'
  );
  if (darkLaws.includes('xue_ji')) {
    const topSect = sects.find((s) => s.isBloodAltarSect);
    if (topSect) {
      topSect.history.push(`开天之初得天道垂青，山门灵气暴涨三倍，天下英才蜂拥拜入。`);
    }
  }

  creator.stats.created += 1;
  return { ok: true, world };
}

// =========================================================================
// 二、真·修仙世界纪元演化引擎
// =========================================================================

function syncSectsAndPeakElders(world, rng) {
  const eraProgress = clamp(world.epochCount / Math.max(1, world.totalEpochs), 0, 1);
  const eco = WORLD_ECOLOGY_BY_ID[world.ecologyId] || WORLD_ECOLOGIES[0];
  const sealBase = world.tierResolved.nativeGuardianPowerMul;

  const living = world.npcs.filter((n) => n.alive);

  // 更新每个存活人物的基础战斗力（严格随境界、演化进度、封门时长档位递增）
  for (const n of living) {
    const realm = CULTIVATION_REALMS[n.realmIdx] || CULTIVATION_REALMS[0];
    const sect = world.sects.find((s) => s.id === n.sectId && s.alive);
    const sectMutBoost = sect?.mutatedByLaw ? 1.03 : 1.0;
    const blessBoost = 1 + n.blessedCount * 0.08;
    const ecoBoost = 1 + (eco.nativePowerBonus || 0) * 0.6;
    const rawPow =
      realm.powerMul *
      (0.76 + 0.24 * eraProgress) *
      (0.88 + (sealBase - 1) * 0.85) *
      sectMutBoost *
      blessBoost *
      ecoBoost;
    n.power = Number(clamp(rawPow, 0.55, 2.20).toFixed(3));
    n.isPeakElder = false;
    n.guardsCore = false;
  }

  // 更新宗门状态、掌门与综合战力
  for (const s of world.sects) {
    const members = living.filter((n) => n.sectId === s.id);
    if (s.regionIds.length === 0 && members.length === 0) {
      s.alive = false;
      s.leaderId = null;
      s.power = 0;
      continue;
    }
    members.sort((a, b) => b.realmIdx - a.realmIdx || b.power - a.power);
    s.leaderId = members[0]?.id || null;
    const avgMemPow = members.length ? members.reduce((sum, m) => sum + m.power, 0) / members.length : 0.7;
    s.power = Number((avgMemPow * (1 + s.regionIds.length * 0.14 + s.fortune / 300)).toFixed(3));
  }

  // 评选 2~4 位本界巅峰老祖镇守四方（至少 1 位坐镇 coreRegionId）
  const ranked = [...living].sort(
    (a, b) => b.realmIdx - a.realmIdx || b.power - a.power || b.blessedCount - a.blessedCount
  );
  const peakTarget = Math.min(world.simSchedule.peakElderCount, ranked.length);
  const peaks = ranked.slice(0, peakTarget);

  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];
    p.isPeakElder = true;
    const daoCfg = SECT_DAOS[world.sects.find((s) => s.id === p.sectId)?.dao || 'dao'] || SECT_DAOS.dao;
    p.title = daoCfg.titles[i % daoCfg.titles.length];
    // 巅峰老祖的真实战力由封门发育系数严格锚定，确保封门越久老祖越强！
    const peakPower =
      sealBase *
      (0.76 + 0.25 * eraProgress) *
      (1 + (eco.nativePowerBonus || 0)) *
      (1 + p.blessedCount * 0.08) *
      (0.97 + (p.realmIdx / Math.max(1, world.simSchedule.apexRealmIdx)) * 0.08);
    p.power = Number(peakPower.toFixed(3));
  }

  // 确保至少 1 位最顶尖的巅峰老祖亲镇核心疆域
  if (peaks.length > 0) {
    const coreGuard = peaks.find((p) => p.regionId === world.coreRegionId) || peaks[0];
    coreGuard.regionId = world.coreRegionId;
    coreGuard.guardsCore = true;
    coreGuard.title = `${coreGuard.title} · 镇界老祖`;
  }

  if (peaks.length > 0) {
    world.simStats.peakElderMaxRealmIdx = Math.max(...peaks.map((p) => p.realmIdx));
    world.simStats.peakElderAvgPower = Number(
      (peaks.reduce((sum, p) => sum + p.power, 0) / peaks.length).toFixed(3)
    );
  }
}

function killNpc(world, npc, reason, statField) {
  npc.alive = false;
  npc.isPeakElder = false;
  npc.guardsCore = false;
  npc.deathYear = world.currentYear;
  npc.deathReason = reason;
  npc.history.push(`第 ${fmtYear(world.currentYear)}，${reason}（享年 ${Math.round(npc.age)} 岁，终境 ${npc.realmName}）。`);
  if (statField && statField in world.simStats) world.simStats[statField] += 1;
  pushCapped(
    world.fallenNpcs,
    {
      id: npc.id,
      name: npc.name,
      title: npc.title,
      sectId: npc.sectId,
      regionId: npc.regionId,
      realmName: npc.realmName,
      age: Math.round(npc.age),
      deathYear: world.currentYear,
      deathReason: reason,
    },
    MAX_FALLEN_NPCS
  );
  // 从活人列表移除已故者，保持 npcs 数组精炼在 12~18 活人规模
  const idx = world.npcs.indexOf(npc);
  if (idx >= 0) world.npcs.splice(idx, 1);
}

/**
 * 推进 1 个真实演化纪元（生老病死、破境、暗法则文明异变、宗门兼并战、领土易主、传闻生成）
 */
export function simulateEpoch(world, rngOverride = null) {
  if (world.epochCount >= world.totalEpochs) return { ok: false, reason: '封门演化已至圆满' };
  const rng = rngOverride || createRng(`${world.seed}|epoch|${world.epochCount + 1}`);

  world.epochCount += 1;
  world.currentYear = Math.min(world.targetYears, world.epochCount * world.simSchedule.yearsPerEpoch);

  const eraProgress = world.epochCount / world.totalEpochs;
  const apexIdx = world.simSchedule.apexRealmIdx;
  const eraCapIdx = Math.min(apexIdx, Math.max(2, Math.round(1.5 + eraProgress * (apexIdx - 1.2))));
  const hasLaw = (id) => world.darkLaws.includes(id);
  const eco = WORLD_ECOLOGY_BY_ID[world.ecologyId] || WORLD_ECOLOGIES[0];

  // ---------------- 1. 活人物寿元流逝、闭关破境与坐化 ----------------
  const toAgeDie = [];
  const epochBreakthroughs = [];
  for (const npc of [...world.npcs]) {
    if (!npc.alive) continue;
    const reg = world.regions.find((r) => r.id === npc.regionId);
    const sect = world.sects.find((s) => s.id === npc.sectId && s.alive);
    const auraFactor = (reg?.aura || 75) / 80;

    // 折寿速修：修炼速度 ×2.5，寿元燃烧 ×3（三四十岁元婴、五十岁坐化！）
    let breakChance = clamp(0.32 * auraFactor + (sect ? sect.fortune / 400 : 0) + (npc.blessedCount * 0.15), 0.18, 0.86);
    if (hasLaw('zhe_shou')) {
      breakChance = Math.min(0.95, breakChance * 2.5);
      npc.age += Math.round(14 + rng() * 14);
      // 折寿速修下强行压缩实效寿元，制造三四十岁高境、五十岁枯骨的震撼历史
      const zheShouLimit = Math.min(npc.maxAge, 48 + Math.round(rng() * 20));
      if (npc.realmIdx < eraCapIdx && rng() < breakChance) {
        const jump = npc.realmIdx + 2 <= eraCapIdx && rng() < 0.45 ? 2 : 1;
        npc.realmIdx = Math.min(eraCapIdx, npc.realmIdx + jump);
        const rm = CULTIVATION_REALMS[npc.realmIdx];
        npc.realmName = rm.name;
        npc.maxAge = rm.maxAge;
        world.simStats.breakthroughs += 1;
        npc.history.push(`第 ${fmtYear(world.currentYear)}，年仅 ${Math.round(npc.age)} 岁便强破【${rm.name}】！`);
      }
      if (npc.age >= zheShouLimit && rng() < 0.55) {
        toAgeDie.push({ npc, shortLived: true });
      }
      continue;
    }

    // 正常纪元寿元推进（按当前境界寿元比例推进，确保既有长寿老祖也有自然新老更替）
    const lifespanFrac = 0.24 + rng() * 0.28;
    npc.age += Math.round(npc.maxAge * lifespanFrac);

    if (npc.realmIdx < eraCapIdx && rng() < breakChance) {
      npc.realmIdx = Math.min(eraCapIdx, npc.realmIdx + 1);
      const rm = CULTIVATION_REALMS[npc.realmIdx];
      npc.realmName = rm.name;
      npc.maxAge = Math.round(rm.maxAge * (0.95 + rng() * 0.15));
      world.simStats.breakthroughs += 1;
      npc.history.push(`第 ${fmtYear(world.currentYear)}，闭关破入【${rm.name}】！`);
      if (npc.realmIdx >= apexIdx - 1) {
        epochBreakthroughs.push({
          npcName: npc.name,
          sectName: sect?.name || '散修',
          realmIdx: npc.realmIdx,
          realmName: rm.name,
          regName: reg?.name || '六域',
        });
      }
    }

    if (npc.age >= npc.maxAge) {
      toAgeDie.push({ npc, shortLived: false });
    }
  }

  // 编年史精炼防刷屏：每纪元合并同年份高境破境流水账，最多记 1 条代表性突破
  if (epochBreakthroughs.length > 0) {
    epochBreakthroughs.sort((a, b) => b.realmIdx - a.realmIdx);
    const top = epochBreakthroughs[0];
    if (epochBreakthroughs.length === 1) {
      addChronicle(
        world,
        `第 ${fmtYear(world.currentYear)}，${top.sectName}${top.npcName}破境【${top.realmName}】，威震${top.regName}！`,
        'breakthrough'
      );
    } else {
      const second = epochBreakthroughs[1];
      const suffix = epochBreakthroughs.length > 2 ? `等 ${epochBreakthroughs.length} 位奇才` : '';
      addChronicle(
        world,
        `第 ${fmtYear(world.currentYear)}，${top.sectName}${top.npcName}与${second.npcName}${suffix}相继破境【${top.realmName}】，一时英杰辈出！`,
        'breakthrough'
      );
    }
  }

  for (const item of toAgeDie) {
    if (!item.npc.alive) continue;
    if (item.shortLived) {
      const deadName = item.npc.name;
      const deadAge = Math.round(item.npc.age);
      const deadRealm = item.npc.realmName;
      const deadReg = REGION_BY_ID[item.npc.regionId];
      killNpc(world, item.npc, '折寿速修油尽灯枯坐化', 'npcsDiedDarkLaw');
      world.lawTelemetry.zhe_shou.simMutations += 1;
      if (world.lawTelemetry.zhe_shou.simMutations <= 3) {
        addChronicle(
          world,
          `第 ${fmtYear(world.currentYear)}，${deadReg.name}奇才${deadName}年仅 ${deadAge} 岁修至【${deadRealm}】，却一夜白头油尽坐化！`,
          'dark_law',
          { lawId: 'zhe_shou' }
        );
        addRumor(world, {
          dedupeKey: `law_zhe_shou_${world.lawTelemetry.zhe_shou.simMutations}`,
          regionId: item.npc.regionId,
          hintsLawId: 'zhe_shou',
          hintsCoreRegionId: null,
          text: `茶客唏嘘：「${deadReg.name}的绝世天才${deadName}不到四十便破${deadRealm}，谁料 ${deadAge} 岁就满头白发活活老死，这界修炼快得邪门却烧命！」`,
        });
      }
    } else {
      killNpc(world, item.npc, '寿元耗尽坐化', 'npcsDiedOldAge');
    }
  }

  // ---------------- 2. 6 条逆天暗法则真实文明异变 ----------------
  // ① 逆丹毒：丹宗服丹暴毙，演生枯药魔教
  if (hasLaw('ni_dan') && (world.epochCount === 2 || world.epochCount === 5 || (world.epochCount > 5 && world.lawTelemetry.ni_dan.simMutations < 2))) {
    const pillSect = world.sects.find((s) => s.alive && s.dao === 'pill') || world.sects.find((s) => s.alive);
    if (pillSect) {
      const victim = world.npcs.find((n) => n.alive && n.sectId === pillSect.id) || world.npcs[0];
      const reg = world.regions.find((r) => r.id === pillSect.hqRegionId) || world.regions[0];
      if (!pillSect.mutatedByLaw) {
        const oldSectName = pillSect.name;
        const deadName = victim ? victim.name : '丹鼎掌门';
        if (victim) killNpc(world, victim, '吞服极品回春丹毒发七窍流血暴毙', 'npcsDiedDarkLaw');
        pillSect.name = SECT_DAOS.pill.mutatedName;
        pillSect.alignment = '魔道';
        pillSect.mutatedByLaw = 'ni_dan';
        pillSect.disciples = Math.max(400, Math.round(pillSect.disciples * 0.68));
        pillSect.history.push(`第 ${fmtYear(world.currentYear)}，门中服丹批量暴毙，余部弃丹改毒，更名「${pillSect.name}」！`);
        if (!reg.anomalies.includes('丹毒瘴雾')) reg.anomalies.push('丹毒瘴雾');
        world.lawTelemetry.ni_dan.simMutations += 1;
        addChronicle(
          world,
          `第 ${fmtYear(world.currentYear)}，${oldSectName}${deadName}与数百弟子吞服疗伤丹当场剧毒暴毙，余部堕化为「${pillSect.name}」以毒入道！`,
          'dark_law',
          { lawId: 'ni_dan' }
        );
        addRumor(world, {
          dedupeKey: 'law_ni_dan_origin',
          regionId: reg.id,
          hintsLawId: 'ni_dan',
          hintsCoreRegionId: null,
          text: `茶客压低声音道：「第 ${fmtYear(world.currentYear)}，${oldSectName}的${deadName}吞了极品回春丹当场七窍流血暴毙，如今${reg.name}全改炼毒丹，万万不可服丹疗伤！」`,
        });
      } else {
        world.lawTelemetry.ni_dan.simMutations += 1;
        addRumor(world, {
          dedupeKey: `law_ni_dan_spread_${world.epochCount}`,
          regionId: pickOne(REGION_IDS, rng),
          hintsLawId: 'ni_dan',
          hintsCoreRegionId: null,
          text: `游方药师告诫：「这方天地药理颠倒，连${pillSect.name}都不敢吞回血丹，谁服丹谁毒发身亡！」`,
        });
      }
    }
  }

  // ② 逆锋劫：剑修重击反噬内乱，演生守反流残剑遗脉
  if (hasLaw('ni_feng') && (world.epochCount === 3 || world.epochCount === 6)) {
    const swordSect = world.sects.find((s) => s.alive && s.dao === 'sword') || world.sects.find((s) => s.alive);
    if (swordSect) {
      const victim = world.npcs.find((n) => n.alive && n.sectId === swordSect.id);
      const reg = world.regions.find((r) => r.id === swordSect.hqRegionId) || world.regions[0];
      if (!swordSect.mutatedByLaw) {
        const oldName = swordSect.name;
        const deadName = victim ? victim.name : '剑首';
        if (victim) killNpc(world, victim, '首手递出绝杀重剑遭天道锋芒倒卷反斩', 'npcsDiedDarkLaw');
        swordSect.name = SECT_DAOS.sword.mutatedName;
        swordSect.mutatedByLaw = 'ni_feng';
        swordSect.styleId = 'iron_array';
        swordSect.history.push(`第 ${fmtYear(world.currentYear)}，猛攻剑修接连遭锋芒反噬内乱，幸存者创「${swordSect.name}」专修后发守反！`);
        if (!reg.anomalies.includes('反噬剑意')) reg.anomalies.push('反噬剑意');
        world.lawTelemetry.ni_feng.simMutations += 1;
        addChronicle(
          world,
          `第 ${fmtYear(world.currentYear)}，${oldName}论剑内乱，${deadName}抢先劈出重剑竟被剑意倒斩身陨，余脉改为「${swordSect.name}」！`,
          'dark_law',
          { lawId: 'ni_feng' }
        );
        addRumor(world, {
          dedupeKey: 'law_ni_feng_origin',
          regionId: reg.id,
          hintsLawId: 'ni_feng',
          hintsCoreRegionId: null,
          text: `老剑客抚着断剑叹道：「当年${oldName}${deadName}斗法首手抢攻重剑，反被自己剑气震碎护体而死，如今${swordSect.name}只敢先守后攻！」`,
        });
      } else {
        world.lawTelemetry.ni_feng.simMutations += 1;
        addRumor(world, {
          dedupeKey: `law_ni_feng_spread_${world.epochCount}`,
          regionId: pickOne(REGION_IDS, rng),
          hintsLawId: 'ni_feng',
          hintsCoreRegionId: null,
          text: `古碑残刻：「此界忌首手抢锋，重剑猛劈必遭天道反噬，唯以柔卸锋可破！」`,
        });
      }
    }
  }

  // ③ 血祭天道：第一仙宗表面赐三倍灵气，暗中抽血喂界心，外门频频失踪
  if (hasLaw('xue_ji') && world.epochCount % 3 === 1) {
    const altarSect = world.sects.find((s) => s.alive && s.isBloodAltarSect) || world.sects.find((s) => s.alive);
    if (altarSect) {
      altarSect.isBloodAltarSect = true;
      altarSect.fortune = Math.min(130, altarSect.fortune + 5);
      world.bloodAltarCoreShield = Number(Math.min(0.24, world.bloodAltarCoreShield + 0.05).toFixed(3));
      world.lawTelemetry.xue_ji.simMutations += 1;
      const reg = world.regions.find((r) => r.id === altarSect.hqRegionId) || world.regions[0];
      if (!reg.anomalies.includes('失踪悬案')) reg.anomalies.push('失踪悬案');
      if (world.lawTelemetry.xue_ji.simMutations <= 2) {
        addChronicle(
          world,
          `第 ${fmtYear(world.currentYear)}，天下第一宗「${altarSect.name}」赐三倍灵气大开山门，却有百名外门弟子深夜离奇失踪！`,
          'dark_law',
          { lawId: 'xue_ji' }
        );
      }
      addRumor(world, {
        dedupeKey: `law_xue_ji_${world.lawTelemetry.xue_ji.simMutations}`,
        regionId: world.lawTelemetry.xue_ji.simMutations === 1 ? reg.id : pickOne(REGION_IDS, rng),
        hintsLawId: 'xue_ji',
        hintsCoreRegionId: null,
        text: `坊市密谈：「${altarSect.name}表面给新弟子三倍灵气，可破境那夜总有外门弟子人间蒸发，后山血阵直连天穹，定是在暗中血祭喂养天道！」`,
      });
    }
  }

  // ④ 绝灵天潮：每数百年爆发绝灵潮抽干外域灵气，迫使活人聚居灵脉圣地
  if (hasLaw('jue_ling') && world.epochCount % 3 === 2) {
    const sortedRegs = [...world.regions].sort((a, b) => a.aura - b.aura);
    const lowReg = sortedRegs[0];
    const highReg = sortedRegs[sortedRegs.length - 1];
    lowReg.aura = clamp(lowReg.aura - 6, 25, 140);
    highReg.aura = clamp(highReg.aura + 3, 25, 140);
    // 真实驱动活人从低灵域迁往高灵圣地！
    const migrants = world.npcs.filter((n) => n.alive && n.regionId === lowReg.id && !n.guardsCore);
    for (const m of migrants.slice(0, 2)) {
      m.regionId = highReg.id;
      m.history.push(`第 ${fmtYear(world.currentYear)}，避绝灵天潮自${lowReg.name}迁往${highReg.name}。`);
    }
    if (!lowReg.anomalies.includes('绝灵枯潮')) lowReg.anomalies.push('绝灵枯潮');
    world.lawTelemetry.jue_ling.simMutations += 1;
    if (world.lawTelemetry.jue_ling.simMutations <= 2) {
      addChronicle(
        world,
        `第 ${fmtYear(world.currentYear)}，绝灵天潮横扫${lowReg.name}，修士盾蓝尽枯，大批活人被迫迁往${highReg.name}灵脉圣地！`,
        'dark_law',
        { lawId: 'jue_ling' }
      );
    }
    addRumor(world, {
      dedupeKey: `law_jue_ling_${world.lawTelemetry.jue_ling.simMutations}`,
      regionId: lowReg.id,
      hintsLawId: 'jue_ling',
      hintsCoreRegionId: null,
      text: `逃荒散修惊魂未定：「每隔数百年${lowReg.name}便爆发绝灵天潮，一瞬间护盾法力全被抽干，活人都逃去高灵圣地避劫了！」`,
    });
  }

  // ⑤ 贪欲心魔：宝光诱发土著强人心魔反哺界心
  if (hasLaw('tan_lan') && world.epochCount % 3 === 0) {
    const richNpc = pickOne(world.npcs.filter((n) => n.alive), rng);
    world.lawTelemetry.tan_lan.simMutations += 1;
    const reg = world.regions.find((r) => r.id === (richNpc?.regionId || 'ximo')) || world.regions[0];
    if (!reg.anomalies.includes('贪魔宝雾')) reg.anomalies.push('贪魔宝雾');
    if (world.lawTelemetry.tan_lan.simMutations <= 2) {
      addChronicle(
        world,
        `第 ${fmtYear(world.currentYear)}，${reg.name}异宝出世，${richNpc?.name || '大能'}连夺数宝反遭贪欲心魔侵体，气运竟尽数反哺界心！`,
        'dark_law',
        { lawId: 'tan_lan' }
      );
    }
    addRumor(world, {
      dedupeKey: `law_tan_lan_${world.lawTelemetry.tan_lan.simMutations}`,
      regionId: reg.id,
      hintsLawId: 'tan_lan',
      hintsCoreRegionId: null,
      text: `老道摇头叹息：「这界无主异宝碰不得！听说${richNpc?.name || '前辈'}多贪了几件古宝，心魔越缠越重，反倒替天道守护者叠了杀威！」`,
    });
  }

  // ---------------- 3. 宗门扩张、外交与真实兼并大战（领土易主！） ----------------
  const aliveSects = world.sects.filter((s) => s.alive && s.regionIds.length > 0);
  const warChance = clamp(0.46 + (eco.warRateBonus || 0), 0.25, 0.78);
  if (aliveSects.length >= 2 && rng() < warChance) {
    const attacker = pickOne(aliveSects, rng);
    // 找一个与攻方接壤的敌对或邻近宗门疆域
    const borderTargets = [];
    for (const rId of attacker.regionIds) {
      const reg = REGION_BY_ID[rId];
      for (const nbId of reg.neighbors) {
        const nbReg = world.regions.find((r) => r.id === nbId);
        if (nbReg && nbReg.ownerSectId && nbReg.ownerSectId !== attacker.id) {
          borderTargets.push({ region: nbReg, defender: world.sects.find((s) => s.id === nbReg.ownerSectId) });
        }
      }
    }
    if (borderTargets.length > 0) {
      const picked = pickOne(borderTargets, rng);
      const defender = picked.defender;
      const contestedReg = picked.region;
      if (defender && defender.alive) {
        world.simStats.sectWars += 1;
        attacker.relations[defender.id] = 'war';
        defender.relations[attacker.id] = 'war';
        const attScore = attacker.power * (0.85 + rng() * 0.35);
        const defScore = defender.power * (0.88 + rng() * 0.35);
        if (attScore > defScore) {
          // 真实领土易主！
          defender.regionIds = defender.regionIds.filter((id) => id !== contestedReg.id);
          if (!attacker.regionIds.includes(contestedReg.id)) attacker.regionIds.push(contestedReg.id);
          contestedReg.ownerSectId = attacker.id;
          attacker.disciples += Math.round(220 + rng() * 200);
          defender.disciples = Math.max(180, defender.disciples - Math.round(280 + rng() * 200));
          world.simStats.territoryChanges += 1;
          attacker.history.push(`第 ${fmtYear(world.currentYear)}，挥师攻克${contestedReg.name}，重创${defender.name}！`);
          defender.history.push(`第 ${fmtYear(world.currentYear)}，失守${contestedReg.name}，退守余脉。`);

          // 战死一名守方非核心修士
          const defFighter = world.npcs.find((n) => n.alive && n.sectId === defender.id && !n.guardsCore);
          if (defFighter && rng() < 0.55) {
            killNpc(world, defFighter, `于${contestedReg.name}宗门大战中力战身陨`, 'npcsDiedWar');
          }
          if (defender.regionIds.length === 0) {
            defender.alive = false;
            // 残余门徒转投他宗
            for (const n of world.npcs) {
              if (n.alive && n.sectId === defender.id) n.sectId = attacker.id;
            }
          }
          addChronicle(
            world,
            `第 ${fmtYear(world.currentYear)}，「${attacker.name}」与「${defender.name}」爆发大战，${contestedReg.name}易主归入${attacker.name}版图！`,
            'sect_war',
            { regionId: contestedReg.id }
          );
          if (world.simStats.territoryChanges <= 3) {
            addRumor(world, {
              dedupeKey: `war_${world.epochCount}_${contestedReg.id}`,
              regionId: contestedReg.id,
              hintsLawId: null,
              hintsCoreRegionId: contestedReg.id === world.coreRegionId ? world.coreRegionId : null,
              text: `酒肆说书人拍案：「${fmtYear(world.currentYear)}那场大战打得天昏地暗，${attacker.name}硬生生从${defender.name}手里夺下了${contestedReg.name}！」`,
            });
          }
        } else {
          attacker.disciples = Math.max(250, attacker.disciples - 160);
          defender.fortune = Math.min(130, defender.fortune + 4);
        }
      }
    }
  }

  // ---------------- 4. 维持 12~18 位活本土修士人口（新生天才接棒） ----------------
  const livingNow = world.npcs.filter((n) => n.alive);
  const targetMin = 14;
  const targetMax = 18;
  while (world.npcs.filter((n) => n.alive).length < targetMin) {
    const aliveS = world.sects.filter((s) => s.alive);
    const chosenSect = pickOne(aliveS, rng);
    const birthRealm = clamp(Math.max(1, eraCapIdx - 3 + Math.floor(rng() * 2)), 1, eraCapIdx);
    spawnNativeNpc(world, rng, {
      sectId: chosenSect?.id || null,
      regionId: chosenSect ? pickOne(chosenSect.regionIds, rng) || chosenSect.hqRegionId : pickOne(REGION_IDS, rng),
      realmIdx: birthRealm,
      age: Math.round(16 + rng() * 12),
    });
  }
  while (world.npcs.filter((n) => n.alive).length > targetMax) {
    const victim = world.npcs
      .filter((n) => n.alive && !n.isPeakElder && !n.guardsCore)
      .sort((a, b) => b.age - a.age)[0];
    if (!victim) break;
    killNpc(world, victim, '闭关坐化归隐', 'npcsDiedOldAge');
  }

  // ---------------- 5. 世界本源核心微妙灵气线索（供降临者打探锁定！） ----------------
  const coreReg = REGION_BY_ID[world.coreRegionId];
  if (world.epochCount === Math.max(2, Math.floor(world.totalEpochs * 0.4))) {
    const nbId = pickOne(coreReg.neighbors, rng);
    addRumor(world, {
      dedupeKey: 'core_hint_neighbor',
      regionId: nbId,
      hintsLawId: null,
      hintsCoreRegionId: world.coreRegionId,
      coreHintStrength: 'direct',
      text: `游商神秘低语：「近千年每逢朔望，邻近的【${coreReg.name}】深处便有鸿蒙紫气冲霄，八成藏着此界的世界本源核心！」`,
    });
  }
  if (world.epochCount === Math.max(3, Math.floor(world.totalEpochs * 0.75))) {
    addRumor(world, {
      dedupeKey: 'core_hint_self',
      regionId: world.coreRegionId,
      hintsLawId: null,
      hintsCoreRegionId: world.coreRegionId,
      coreHintStrength: 'direct',
      text: `古碑微颤，碑文渗出淡金神光：「天地灵脉尽汇于【${coreReg.name}】，此地便是世界本源藏匿之所！」`,
    });
  }
  if (world.epochCount === world.totalEpochs) {
    const otherNb = coreReg.neighbors[1] || coreReg.neighbors[0];
    addRumor(world, {
      dedupeKey: 'core_hint_outer',
      regionId: otherNb,
      hintsLawId: null,
      hintsCoreRegionId: world.coreRegionId,
      coreHintStrength: 'direct',
      text: `云游道人指着天象叹道：「六域气运尽数倒流向【${coreReg.name}】，界心老祖亦在彼处闭死关，欲破此界必赴彼域！」`,
    });
  }

  // ---------------- 6. 同步宗门实力与巅峰老祖镇守 ----------------
  syncSectsAndPeakElders(world, rng);

  // 确保有活宗门存在（若全部灭门则新宗崛起）
  if (!world.sects.some((s) => s.alive)) {
    const rev = world.sects[0];
    rev.alive = true;
    rev.regionIds = [world.coreRegionId];
    world.regions.find((r) => r.id === world.coreRegionId).ownerSectId = rev.id;
  }

  return { ok: true, epoch: world.epochCount, year: world.currentYear, livingCount: world.npcs.length };
}

// =========================================================================
// 三、世界时钟推进、界心防线核算与炼界萃取
// =========================================================================

export function getCoreDefenseStatus(world) {
  const eco = WORLD_ECOLOGY_BY_ID[world.ecologyId] || WORLD_ECOLOGIES[0];
  const alivePeakElders = world.npcs.filter((n) => n.alive && n.isPeakElder && !n.defeatedByInvader);
  const coreGuardAlive = alivePeakElders.some((n) => n.guardsCore);
  const aliveElderCount = alivePeakElders.length;

  // 每位在世的巅峰老祖提供护核灵盾，拔除老祖或反夺血炉可真实削弱界心防线！
  const elderShieldBonus = Number((aliveElderCount * 0.065 + (coreGuardAlive ? 0.075 : 0)).toFixed(3));
  const baseShield = clamp((eco.coreShieldBonus || 0) + elderShieldBonus + (world.bloodAltarCoreShield || 0), 0, 0.42);
  const startShieldPct = Number(clamp(baseShield - (world.coreShieldPenalty || 0), 0, 0.42).toFixed(3));

  const tier = WORLD_TIER_BY_ID[world.tierId] || WORLD_TIERS[0];
  const elderPowerBoost = (coreGuardAlive ? 0.045 : 0) + aliveElderCount * 0.014;
  const darkLawAuraBoost = Math.min(0.095, world.darkLaws.length * 0.026);
  const investDefenseBias = world.investTierId === 'allin' ? 0.01 : (world.investTierId === 'thin' || world.investTierId === 'light' ? -0.12 : 0.095);
  const avatarPower = Number(
    (
      tier.baseCreatorPower *
      (1.06 + elderPowerBoost + darkLawAuraBoost + investDefenseBias) *
      (1 + (eco.nativePowerBonus || 0) * 0.4)
    ).toFixed(3)
  );

  return {
    coreRegionId: world.coreRegionId,
    coreRegionName: REGION_BY_ID[world.coreRegionId].name,
    alivePeakElderCount: aliveElderCount,
    coreGuardAlive,
    startShieldPct,
    avatarPower,
    bloodAltarCoreShield: world.bloodAltarCoreShield || 0,
    coreShieldPenalty: world.coreShieldPenalty || 0,
  };
}

/** 构造造物主界心化身战斗快照（供破核总攻或化身截杀使用） */
export function buildCreatorAvatarSpec(world, opts = {}) {
  const def = getCoreDefenseStatus(world);
  const powerScale = opts.isIntercept ? 0.88 : 1.0;
  return buildFighterSpec({
    id: `avatar_${world.id}`,
    name: `${world.creatorName} · 天道化身`,
    styleId: world.avatarConfig.styleId,
    main: world.avatarConfig.main,
    slots: world.avatarConfig.slots,
    feintSlot: world.avatarConfig.feintSlot,
    feintTell: world.avatarConfig.feintTell,
    power: Number((def.avatarPower * powerScale).toFixed(3)),
    startShieldPct: opts.isIntercept ? 0.08 : def.startShieldPct,
    isWorldGuard: true,
    role: 'creator_avatar',
    interventions: Number(opts.interventions ?? 0),
  });
}

/** 推进世界时钟（自动推进封门纪元演化、开放抢夺、末劫闭门与到期炼界萃取） */
export function advanceWorldClock(world, creator, deltaHours = 1) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: true, phase: world.phase, epochsRun: 0 };
  }

  const prevHour = world.clockHour;
  world.clockHour = Number(Math.min(world.totalHours, world.clockHour + Math.max(0, Number(deltaHours) || 0)).toFixed(3));
  let epochsRun = 0;

  // 1. 封门演化期按时钟进度推进纪元模拟
  if (world.epochCount < world.totalEpochs) {
    const sealElapsed = Math.min(world.clockHour, world.sealHours);
    const targetEpochsNow =
      world.clockHour >= world.sealHours
        ? world.totalEpochs
        : Math.floor((sealElapsed / Math.max(0.1, world.sealHours)) * world.totalEpochs);
    while (world.epochCount < targetEpochsNow) {
      const r = simulateEpoch(world);
      if (!r.ok) break;
      epochsRun += 1;
    }
  }

  // 2. 封门完成 → 正式开放域外降临
  if (world.phase === 'sealing' && world.clockHour >= world.sealHours) {
    world.phase = 'open';
    const peaks = world.npcs.filter((n) => n.alive && n.isPeakElder);
    const topStr = peaks.map((p) => `${p.name}（${p.realmName}）`).join('、');
    addChronicle(
      world,
      `封门 ${world.sealHours}h 圆满（历 ${fmtYear(world.currentYear)}），界膜洞开！本界巅峰老祖 ${topStr || '齐聚'} 严阵以待域外强敌！`,
      'phase'
    );
  }

  // 3. 开放期自然回复天道权柄（提速至每小时 +0.35，杜绝中后期干等）
  if ((world.phase === 'open' || world.phase === 'rush') && world.clockHour > prevHour) {
    const openDelta = Math.max(0, world.clockHour - Math.max(prevHour, world.sealHours));
    const regen = Math.max(0, Math.min(deltaHours, openDelta)) * 0.35;
    world.authorityPoints = roundAuth(Math.min(world.maxAuthorityPoints, world.authorityPoints + regen));
  }

  // 4. 进入末劫闭门期（只出不进）
  if (world.phase === 'open' && world.clockHour >= world.openEndHour) {
    world.phase = 'rush';
    addChronicle(world, `末劫闭门降临！界膜封锁只出不进，剩最后 ${world.rushHours}h 即可炼界萃取！`, 'phase');
  }

  // 5. 时满守住核心 → 炼界萃取坍缩！
  if (world.clockHour >= world.totalHours && world.phase !== 'extracted' && world.phase !== 'plundered') {
    extractWorld(world, creator);
  }

  return { ok: true, phase: world.phase, clockHour: world.clockHour, epochsRun };
}

/** 造物主炼界萃取：整座活世界、宗门与活人物坍缩为「世界道果」，资源按倍率回流，轮回点按司命殿周上限 440 硬封顶 */
export function extractWorld(world, creator) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: false, reason: '此界已尘埃落定' };
  }

  world.phase = 'extracted';
  world.clockHour = world.totalHours;

  // 清算尚未撤离的残存域外探索者（强制逐出）
  for (const exp of world.explorers) {
    if (exp.status === 'active') {
      exp.status = 'evacuated';
      const keepLootYi = Number((exp.lootValueYi * (1 - BALANCE.economy.retreatTollRatio)).toFixed(2));
      const tollYi = Number((exp.lootValueYi - keepLootYi).toFixed(2));
      exp.keepLootYi = keepLootYi;
      exp.retreatTollYi = tollYi;
      world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + tollYi).toFixed(2));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + keepLootYi).toFixed(2));
      exp.finalGotYi = Number((keepLootYi + exp.intelEarnedYi).toFixed(2));
      exp.netProfitYi = Number((exp.finalGotYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(2));
    }
  }

  // 资源按催熟倍率回流（注意：轮回点盈利部分按周上限 440/周 硬封顶！）
  const rawReturn = scaleBundle(world.prizePoolBundle, world.yieldMult);
  const principalReinc = world.prizePoolBundle.reincarnation || 0;
  const rawKarmaGain = Math.max(0, (rawReturn.reincarnation || 0) - principalReinc) + world.tierResolved.eraKarma;
  const weeklyCap = creator.harvestAuthority?.weeklyKarmaCap ?? 440;
  const remainWeekly = Math.max(0, weeklyCap - (creator.weeklyKarmaHarvested || 0));
  const actualKarmaGain = Math.min(rawKarmaGain, remainWeekly);
  creator.weeklyKarmaHarvested = (creator.weeklyKarmaHarvested || 0) + actualKarmaGain;

  const finalBundle = {
    ...rawReturn,
    reincarnation: principalReinc + actualKarmaGain,
  };
  gainBundle(creator.assets, finalBundle);

  // 阵亡探索者押金反哺（45% 折算进造物主仙晶收益）
  const forfeitBonusYi = world.economyLedger.forfeitedToCreatorYi || 0;
  if (forfeitBonusYi > 0) {
    creator.assets.xianjing += Math.round(forfeitBonusYi * 1e8);
  }

  const returnValueYi = Number((bundleValueYi(finalBundle) + forfeitBonusYi).toFixed(2));
  const creatorNetProfitYi = Number((returnValueYi - world.totalSpentValueYi).toFixed(2));

  creator.daoFruitLevel += world.tierResolved.daoFruitGain;
  creator.daoFruitThicknessTotal = Number((creator.daoFruitThicknessTotal + world.tierResolved.daoFruitThickness).toFixed(2));
  creator.title = `超脱 · ${creator.daoFruitLevel} 界道果`;
  creator.stats.extracted += 1;

  const peakSummary = world.npcs
    .filter((n) => n.alive && n.isPeakElder)
    .map((p) => `${p.name}(${p.realmName})`);

  const monumentEntry = {
    worldId: world.id,
    worldName: world.name,
    outcome: 'extracted',
    yearsEvolved: world.currentYear,
    darkLaws: world.darkLaws.map((id) => WORLD_DARK_LAW_BY_ID[id]?.name || id),
    peakElders: peakSummary,
    sectWars: world.simStats.sectWars,
    territoryChanges: world.simStats.territoryChanges,
    invadersCount: world.explorers.length,
    fallenInvaders: world.explorers.filter((e) => e.status === 'dead').length,
    creatorNetProfitYi,
    daoFruitGain: world.tierResolved.daoFruitGain,
    karmaAwarded: actualKarmaGain,
    highlights: world.chronicle.slice(-6).map((c) => c.text),
  };
  creator.monument.unshift(monumentEntry);

  addChronicle(
    world,
    `炼界萃取圆满！整座演化 ${fmtYear(world.currentYear)} 的活世界坍缩凝作【世界道果】（超脱道位 +${world.tierResolved.daoFruitGain}），净获 ${creatorNetProfitYi >= 0 ? '+' : ''}${creatorNetProfitYi} 亿！`,
    'extracted'
  );

  world.result = {
    outcome: 'extracted',
    winnerName: creator.name,
    extractedBundle: finalBundle,
    returnValueYi,
    creatorNetProfitYi,
    karmaAwarded: actualKarmaGain,
    weeklyKarmaUsed: creator.weeklyKarmaHarvested,
    weeklyKarmaCap: weeklyCap,
    daoFruitGain: world.tierResolved.daoFruitGain,
  };

  return { ok: true, result: world.result, monumentEntry };
}

// =========================================================================
// 四、造物主天道上帝之手（封门期施法 + 开放期实时截杀干预）
// =========================================================================

export function creatorGodAction(world, creator, action = {}) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: false, reason: '世界已终结，无法再施天道权柄' };
  }
  const kind = action.kind;
  const rng = createRng(`${world.seed}|god|${world.interventionsUsed}|${kind}|${action.targetId || action.npcId || action.regionId || ''}`);

  // -------- A. 封门演化期上帝之手：点化赐福 / 降灵潮 / 引大劫 --------
  if (world.phase === 'sealing') {
    if (kind === 'bless_npc') {
      const cost = 0.8;
      if (!hasAuthority(world, cost)) return { ok: false, reason: '天道权柄不足（需 0.8 点）' };
      const npc = world.npcs.find((n) => n.id === action.npcId && n.alive);
      if (!npc) return { ok: false, reason: '未找到该在世本土修士' };
      spendAuthority(world, cost);
      world.interventionsUsed += 1;
      npc.blessedCount += 1;
      if (npc.realmIdx < world.simSchedule.apexRealmIdx) {
        npc.realmIdx += 1;
        npc.realmName = CULTIVATION_REALMS[npc.realmIdx].name;
        npc.maxAge = CULTIVATION_REALMS[npc.realmIdx].maxAge;
      }
      npc.history.push(`第 ${fmtYear(world.currentYear)}，蒙天道点化赐福，顿悟破境【${npc.realmName}】，立誓死守本界！`);
      syncSectsAndPeakElders(world, rng);
      const msg = `【天道点化】赐福${npc.name}破入【${npc.realmName}】，战力跃至 ${npc.power.toFixed(2)}！`;
      addChronicle(world, msg, 'god_hand');
      world.godActionsLog.push({ hour: world.clockHour, kind, text: msg });
      return { ok: true, npc, text: msg };
    }

    if (kind === 'aura_surge') {
      const cost = 0.8;
      if (!hasAuthority(world, cost)) return { ok: false, reason: '天道权柄不足（需 0.8 点）' };
      const reg = world.regions.find((r) => r.id === action.regionId);
      if (!reg) return { ok: false, reason: '未找到目标疆域' };
      spendAuthority(world, cost);
      world.interventionsUsed += 1;
      reg.aura = clamp(reg.aura + 18, 30, 140);
      reg.auraSurged += 1;
      const sect = world.sects.find((s) => s.id === reg.ownerSectId && s.alive);
      if (sect) {
        sect.fortune = Math.min(130, sect.fortune + 10);
        sect.disciples += 350;
      }
      const msg = `【天降灵潮】向${reg.name}倾泻天道灵潮，灵气暴涨至 ${reg.aura}，当地宗门底蕴大盛！`;
      addChronicle(world, msg, 'god_hand');
      world.godActionsLog.push({ hour: world.clockHour, kind, text: msg });
      return { ok: true, region: reg, text: msg };
    }

    if (kind === 'trigger_calamity') {
      const cost = 1.0;
      if (!hasAuthority(world, cost)) return { ok: false, reason: '天道权柄不足（需 1.0 点）' };
      const reg = world.regions.find((r) => r.id === action.regionId) || world.regions[0];
      spendAuthority(world, cost);
      world.interventionsUsed += 1;
      // 挑动该域与邻域宗门混战洗牌，并锤炼幸存者
      const defender = world.sects.find((s) => s.id === reg.ownerSectId && s.alive);
      const nbReg = reg.neighbors
        .map((id) => world.regions.find((r) => r.id === id))
        .find((r) => r && r.ownerSectId && r.ownerSectId !== reg.ownerSectId);
      const attacker = nbReg ? world.sects.find((s) => s.id === nbReg.ownerSectId && s.alive) : null;
      let msg = `【天引大劫】在${reg.name}降下劫云洗牌，磨砺本土大能！`;
      if (defender && attacker) {
        world.simStats.sectWars += 1;
        attacker.relations[defender.id] = 'war';
        defender.relations[attacker.id] = 'war';
        defender.regionIds = defender.regionIds.filter((id) => id !== reg.id);
        if (!attacker.regionIds.includes(reg.id)) attacker.regionIds.push(reg.id);
        reg.ownerSectId = attacker.id;
        world.simStats.territoryChanges += 1;
        msg = `【天引大劫】挑动「${attacker.name}」攻占${reg.name}（原属${defender.name}），血战炼出更狠的本土强人！`;
      }
      for (const n of world.npcs) {
        if (n.alive && n.regionId === reg.id) n.blessedCount += 0.5;
      }
      syncSectsAndPeakElders(world, rng);
      addChronicle(world, msg, 'god_hand');
      world.godActionsLog.push({ hour: world.clockHour, kind, text: msg });
      return { ok: true, region: reg, text: msg };
    }

    return { ok: false, reason: '封门期仅支持点化赐福(bless_npc)、降灵潮(aura_surge)与引大劫(trigger_calamity)' };
  }

  // -------- B. 开放/末劫期上帝之手：真假天劫（严格限流）/ 赐法老祖 / 化身截杀 --------
  if (kind === 'trib_real' || kind === 'trib_fake') {
    const isFake = kind === 'trib_fake';
    const cost = isFake ? 0.5 : 1.0;
    if (!hasAuthority(world, cost)) return { ok: false, reason: `天道权柄不足（需 ${cost} 点）` };
    if (isFake && world.fakeTribUsed >= 2) return { ok: false, reason: '本界虚张声势假劫云已达上限（2 次）' };
    const exp = world.explorers.find((e) => e.id === action.targetId && e.status === 'active');
    if (!exp) return { ok: false, reason: '未找到活跃中的域外降临者' };
    if (exp.pendingTribulation) return { ok: false, reason: '该降临者头顶已有悬而未决的天劫云' };
    if (exp.tribCount >= 2) return { ok: false, reason: '单名降临者最多承受 2 次天道雷劫（防刷屏限流）' };
    if (exp.tribCount > 0 && exp.steps - exp.lastTribStep < 3) {
      return { ok: false, reason: '两次雷劫之间须至少间隔 3 步' };
    }

    spendAuthority(world, cost);
    world.interventionsUsed += 1;
    if (isFake) world.fakeTribUsed += 1;
    exp.tribCount += 1;
    exp.lastTribStep = exp.steps;
    exp.pendingTribulation = {
      isFake,
      issuedAtStep: exp.steps,
      regionId: exp.regionId,
      warning: `【天道预警劫云】${REGION_BY_ID[exp.regionId].name}上空乌云骤聚雷蛇翻滚！是真天雷还是造物主虚张声势？`,
    };
    const msg = `【天道施法】向${REGION_BY_ID[exp.regionId].name}的域外客「${exp.name}」降下${isFake ? '假劫云威慑' : '紫霄预警真雷劫'}！`;
    world.godActionsLog.push({ hour: world.clockHour, kind, targetId: exp.id, text: msg });
    return { ok: true, explorer: exp, text: msg };
  }

  if (kind === 'bless_elder') {
    const cost = 1.0;
    if (!hasAuthority(world, cost)) return { ok: false, reason: '天道权柄不足（需 1.0 点）' };
    const elder = world.npcs.find((n) => n.id === action.npcId && n.alive && !n.defeatedByInvader);
    if (!elder) return { ok: false, reason: '未找到在世本土修士' };
    if (elder.openBlessed) return { ok: false, reason: '该老祖开放期已接受过天道赐法' };
    spendAuthority(world, cost);
    world.interventionsUsed += 1;
    elder.openBlessed = true;
    elder.blessedCount += 1;
    elder.hpPct = 1.0;
    elder.power = Number((elder.power * 1.09).toFixed(3));
    const msg = `【赐法老祖】天道降甘霖于${elder.name}（${REGION_BY_ID[elder.regionId].name}），气血全满、战力跃升至 ${elder.power.toFixed(2)}！`;
    world.godActionsLog.push({ hour: world.clockHour, kind, npcId: elder.id, text: msg });
    return { ok: true, npc: elder, text: msg };
  }

  if (kind === 'avatar_intercept') {
    const cost = 1.4;
    if (!hasAuthority(world, cost)) return { ok: false, reason: '天道权柄不足（需 1.4 点）' };
    const exp = world.explorers.find((e) => e.id === action.targetId && e.status === 'active');
    if (!exp) return { ok: false, reason: '未找到活跃中的域外降临者' };
    if (exp.avatarInterceptedCount >= 1) return { ok: false, reason: '对同一降临者最多化身亲临截杀 1 次' };

    spendAuthority(world, cost);
    world.interventionsUsed += 1;
    exp.avatarInterceptedCount += 1;

    const invSpec = buildFighterSpec({
      id: exp.id,
      name: exp.name,
      styleId: exp.styleId,
      main: exp.main,
      slots: exp.slots,
      power: exp.power,
      hpPct: exp.hpPct,
      interventions: 3,
      darkLawBreaks: exp.brokenDarkLaws,
      baitCount: exp.greedStacks,
      kills: exp.nativeKills,
      role: 'explorer',
    });
    const avatarSpec = buildCreatorAvatarSpec(world, {
      isIntercept: true,
      interventions: action.interactive ? 2 : 0,
    });
    const fightSeed = `${world.seed}|intercept|${exp.id}|${exp.steps}`;

    /** 统一标准化结算：标准口径为 A=入侵者, B=造物主化身；若 swapSession(A=化身, B=入侵者) 则严格翻转 winner 与 hpPctA ↔ hpPctB */
    const finalizeIntercept = (rawRes, isSwapped = false) => {
      const rawWinner = rawRes?.winner;
      const rawHpA = rawRes?.A?.hpPct ?? rawRes?.finalHpPctA ?? 0;
      const rawHpB = rawRes?.B?.hpPct ?? rawRes?.finalHpPctB ?? 0;
      const stdWinner = isSwapped ? (rawWinner === 'A' ? 'B' : 'A') : rawWinner;
      const invHpPct = isSwapped ? rawHpB : rawHpA;
      const avatarHpPct = isSwapped ? rawHpA : rawHpB;

      const stdRes = isSwapped
        ? {
            ...rawRes,
            winner: stdWinner,
            A: rawRes?.B ? { ...rawRes.B, hpPct: invHpPct } : { hpPct: invHpPct },
            B: rawRes?.A ? { ...rawRes.A, hpPct: avatarHpPct } : { hpPct: avatarHpPct },
            finalHpPctA: invHpPct,
            finalHpPctB: avatarHpPct,
          }
        : {
            ...rawRes,
            finalHpPctA: invHpPct,
            finalHpPctB: avatarHpPct,
          };

      if (stdWinner === 'B') {
        // 造物主化身截杀大胜：若敌方已倒（或手打截杀胜出）严格置 0 当场击杀并结算押金反哺，绝不把造物主余血写给敌人！
        if (isSwapped || invHpPct <= 0.08) {
          exp.hpPct = 0;
          killExplorerInWorld(world, creator, exp, '遭造物主天道化身亲临截杀身陨');
        } else {
          exp.hpPct = Number(clamp(invHpPct, 0, 1).toFixed(3));
          exp.log.push(`【天道化身截杀】造物主亲临${REGION_BY_ID[exp.regionId].name}截杀，拼死遁逃重伤仅剩 ${Math.round(exp.hpPct * 100)}% 血！`);
        }
        const msg = `【化身亲临截杀】天道化身在${REGION_BY_ID[exp.regionId].name}${exp.status === 'dead' ? `当场斩杀域外客「${exp.name}」，押金已反哺界心！` : `重创域外客「${exp.name}」（余血 ${Math.round(exp.hpPct * 100)}%）！`}`;
        world.godActionsLog.push({ hour: world.clockHour, kind, targetId: exp.id, text: msg });
        return { ok: true, wonByCreator: true, fightResult: stdRes, explorer: exp, text: msg };
      }

      exp.hpPct = Number(clamp(invHpPct, 0.15, 1.0).toFixed(3));
      exp.power = Number((exp.power * 1.04).toFixed(3));
      exp.log.push(`【击退天道化身】竟在${REGION_BY_ID[exp.regionId].name}硬生生击退造物主截杀化身，气势大涨！`);
      const msg = `【化身截杀失利】域外客「${exp.name}」悍然击退截杀化身（余血 ${Math.round(exp.hpPct * 100)}%），继续逼近界心！`;
      world.godActionsLog.push({ hour: world.clockHour, kind, targetId: exp.id, text: msg });
      return { ok: true, wonByCreator: false, fightResult: stdRes, explorer: exp, text: msg };
    };

    if (action.interactive) {
      const session = createYidaoSession({
        specA: avatarSpec,
        specB: invSpec,
        seed: fightSeed,
        darkLaws: world.battleDarkLaws,
        interactive: true,
        autoIntelligenceB: exp.combatIntelligence ?? 0.6,
      });
      return {
        ok: true,
        interactiveSession: session,
        swapSession: true,
        explorer: exp,
        finalize: (battleResult) => finalizeIntercept(battleResult, true),
      };
    }

    const res = runYidaoFight({
      specA: invSpec,
      specB: avatarSpec,
      seed: fightSeed,
      darkLaws: world.battleDarkLaws,
      autoIntelligenceA: exp.combatIntelligence ?? 0.6,
      tieBreak: 'defender',
      keepLog: true,
    });
    return finalizeIntercept(res, false);
  }

  return { ok: false, reason: `未知的天道权柄操作：${kind}` };
}

/** 统一处理降临者在本界陨落（留遗物血书 + 45% 押金反哺造物主 / 55% 天道销毁水槽） */
export function killExplorerInWorld(world, creator, exp, causeText) {
  if (exp.status !== 'active') return;
  exp.status = 'dead';
  exp.hpPct = 0;
  exp.deathCause = causeText;
  exp.log.push(`【道消身陨】${causeText}`);

  const reg = world.regions.find((r) => r.id === exp.regionId);
  if (reg) {
    const clueLaw = exp.knownDarkLaws[0] || null;
    const clueText = clueLaw
      ? `前人「${exp.name}」遗留血书：${causeText}——切记此界暗藏【${WORLD_DARK_LAW_BY_ID[clueLaw]?.name || clueLaw}】！`
      : `前人「${exp.name}」陨落遗骸：${causeText}。`;
    pushCapped(
      reg.deadInvaders,
      {
        invaderId: exp.id,
        name: exp.name,
        regionId: exp.regionId,
        cause: causeText,
        clueLawId: clueLaw,
        clueCoreRegionId: exp.confirmedCoreRegionId || null,
        text: clueText,
      },
      12
    );
  }

  const forfeitToCreator = Number((exp.ticketPaidYi * BALANCE.economy.forfeitedToCreatorRatio).toFixed(3));
  const forfeitBurn = Number((exp.ticketPaidYi - forfeitToCreator).toFixed(3));
  world.economyLedger.forfeitedToCreatorYi = Number((world.economyLedger.forfeitedToCreatorYi + forfeitToCreator).toFixed(3));
  world.economyLedger.forfeitedBurnedYi = Number((world.economyLedger.forfeitedBurnedYi + forfeitBurn).toFixed(3));

  exp.finalGotYi = Number(exp.intelEarnedYi.toFixed(2));
  exp.netProfitYi = Number((exp.finalGotYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(2));
  if (creator?.stats) creator.stats.fallenInvaders += 1;
}

/** 造物主上帝视角完整总览视图（供前端渲染活世界山河图、活宗门、活人物与实时闯入者） */
export function getCreatorWorldView(world) {
  const coreDef = getCoreDefenseStatus(world);
  return {
    id: world.id,
    name: world.name,
    phase: world.phase,
    clockHour: world.clockHour,
    sealHours: world.sealHours,
    openHours: world.openHours,
    totalHours: world.totalHours,
    currentYear: world.currentYear,
    targetYears: world.targetYears,
    epochCount: world.epochCount,
    totalEpochs: world.totalEpochs,
    tierId: world.tierId,
    tierName: world.tierName,
    investTierName: world.investTierName,
    ecologyName: world.ecologyName,
    coreRegionId: world.coreRegionId,
    coreDefense: coreDef,
    darkLaws: world.darkLaws.map((id) => WORLD_DARK_LAW_BY_ID[id]),
    authorityPoints: world.authorityPoints,
    maxAuthorityPoints: world.maxAuthorityPoints,
    prizePoolValueYi: world.prizePoolValueYi,
    yieldMult: world.yieldMult,
    regions: world.regions.map((r) => ({
      ...r,
      isCoreRegion: r.id === world.coreRegionId,
      ownerSectName: world.sects.find((s) => s.id === r.ownerSectId)?.name || '无主荒域',
      livingNpcs: world.npcs.filter((n) => n.alive && n.regionId === r.id),
      activeInvaders: world.explorers.filter((e) => e.status === 'active' && e.regionId === r.id),
    })),
    sects: world.sects,
    livingNpcs: world.npcs.filter((n) => n.alive),
    peakElders: world.npcs.filter((n) => n.alive && n.isPeakElder),
    activeInvaders: world.explorers.filter((e) => e.status === 'active'),
    allInvaders: world.explorers,
    chronicle: world.chronicle,
    simStats: world.simStats,
    godActionsLog: world.godActionsLog,
    result: world.result,
  };
}
