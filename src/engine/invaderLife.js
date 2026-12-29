/**
 * 域外降生异界修仙引擎（src/engine/invaderLife.js）
 *
 * 降临者直接分神降生进造物主真实演化出的活世界，像《这仙我修定了》本体一样修一世浓缩仙途（18~24 步）：
 * - 彻底摒弃卡牌与扫雷，提供 6 大纯正修仙行动：
 *   1. 闭关修炼（cultivate）
 *   2. 游历打探（roamAndInvestigate：读世界模拟器真实历史传闻、访古碑、拾前人血书、采本界特产）
 *   3. 服丹调息（takePill：直面逆丹毒陷阱与「以毒制毒」反制）
 *   4. 宗门与活人交涉（interactSectOrNpc：拜入活宗门 / 与有名有姓的活 NPC 套话读生平 / 挑战斩杀巅峰老祖削界心盾）
 *   5. 迁徙他域（travelRegion：沿 6 域相连山河自由奔走）
 *   6. 直捣界心 / 抽身离界（assaultWorldCore / retreatFromWorld）
 * - 情报黑市（防同项重复挂单）+ 破律反制（6 条暗法则各有专属反利用绝招）+ 预警雷劫心理博弈
 * - 严格零泄密（getStarMapWorldPreview / getInvaderView 绝不暴露未探明的 coreRegionId 与 darkLaws）
 * - 零 Set、纯可 JSON 序列化
 */

import {
  BALANCE,
  COMBAT_STYLE_BY_ID,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
} from './laws.js';
import {
  CULTIVATION_REALMS,
  REGION_BY_ID,
  REGION_IDS,
  WORLD_DARK_LAW_BY_ID,
  WORLD_ECOLOGY_BY_ID,
} from './worldConfig.js';
import {
  buildCreatorAvatarSpec,
  getCoreDefenseStatus,
  killExplorerInWorld,
} from './worldSimCore.js';
import {
  buildFighterSpec,
  createRng,
  createYidaoSession,
  hashStr,
  runYidaoFight,
} from './yidaoKernel.js';

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function pushUnique(arr, val) {
  if (val && !arr.includes(val)) arr.push(val);
}

/** 根据界域档位与降临者修仙阶段，返回当前真实境界名 */
function getInvaderRealmLabel(world, lifeStage) {
  const apex = world.simSchedule.apexRealmIdx;
  const startIdx = Math.max(0, apex - 5);
  const idx = clamp(startIdx + lifeStage, 0, apex);
  return CULTIVATION_REALMS[idx].name;
}

function discoverDarkLaw(world, exp, lawId, sourceText) {
  if (!lawId || !WORLD_DARK_LAW_BY_ID[lawId]) return false;
  if (!world.darkLaws.includes(lawId)) return false;
  if (exp.knownDarkLaws.includes(lawId)) return false;
  exp.knownDarkLaws.push(lawId);
  world.lawTelemetry[lawId].discovered += 1;
  const law = WORLD_DARK_LAW_BY_ID[lawId];
  exp.log.push(`【识破天道暗律 · ${law.name}】${sourceText}（现可施展「${law.counterName}」反制！）`);
  return true;
}

// =========================================================================
// 一、诸天万界星图外象（严格零泄密）与降生入界
// =========================================================================

/** 诸天万界星图公开预览：只见模糊外部天象、演化仙年、准入上限、催熟池总值、已陨落前人，100% 隐藏暗法则与核心所在域 */
export function getStarMapWorldPreview(world) {
  const eco = WORLD_ECOLOGY_BY_ID[world.ecologyId];
  const omens = [];
  if (eco?.omen) omens.push(eco.omen);
  // 最多露出 2 条模糊天象（绝不透露暗法则真名与效果！）
  for (const id of world.darkLaws.slice(0, 2)) {
    const dl = WORLD_DARK_LAW_BY_ID[id];
    if (dl?.omen) omens.push(dl.omen);
  }
  if (omens.length === 1) omens.push('界壁灵息平稳，暂无明显异变表征。');

  return {
    id: world.id,
    name: world.name,
    phase: world.phase,
    tierId: world.tierId,
    tierName: world.tierName,
    investTierName: world.investTierName,
    ecologyName: world.ecologyName,
    yearsEvolved: world.currentYear,
    realmCapLabel: world.tierResolved.realmCapLabel,
    prizePoolValueYi: world.prizePoolValueYi,
    fallenInvaderCount: world.explorers.filter((e) => e.status === 'dead').length,
    activeInvaderCount: world.explorers.filter((e) => e.status === 'active').length,
    remainingOpenHours: Number(Math.max(0, world.openEndHour - world.clockHour).toFixed(1)),
    regionCount: world.regions.length,
    intelListingsCount: world.intelMarket.length,
    externalOmens: omens,
  };
}

/** 分神降生入界：支持「破核劫令（raider）」与「游侠行令（ranger）」 */
export function enterWorldAsInvader(world, config = {}) {
  if (world.phase !== 'open') {
    const why =
      world.phase === 'sealing'
        ? '此界正处于封门演化期，界膜未开禁入！'
        : world.phase === 'rush'
          ? '此界已入末劫闭门期，只出不进！'
          : '此界已尘埃落定，无法再降临。';
    return { ok: false, reason: why };
  }

  const tier = WORLD_TIER_BY_ID[world.tierId] || WORLD_TIERS[0];
  const mode = config.mode === 'ranger' ? 'ranger' : 'raider';
  const isRanger = mode === 'ranger';
  const id = config.id || `inv_${world.nextInvaderSeq++}`;
  if (world.explorers.some((e) => e.id === id)) {
    return { ok: false, reason: '该分神已在此界之中' };
  }

  const rng = createRng(`${world.seed}|enter|${id}|${world.explorers.length}`);
  const nonCoreRegions = REGION_IDS.filter((r) => r !== world.coreRegionId);
  const entryRegionId =
    config.entryRegionId && REGION_BY_ID[config.entryRegionId]
      ? config.entryRegionId
      : nonCoreRegions[Math.floor(rng() * nonCoreRegions.length) % nonCoreRegions.length];

  const ticketRatio = isRanger ? BALANCE.economy.rangerTicketRatio : tier.entryTicketRatio;
  const ticketPaidYi = Number((world.prizePoolValueYi * ticketRatio).toFixed(2));

  const style = COMBAT_STYLE_BY_ID[config.styleId] || COMBAT_STYLE_BY_ID.sword_rush;
  const starterPower = Number((world.tierResolved.invaderPowerScale * (isRanger ? 0.76 : 0.80)).toFixed(3));

  const exp = {
    id,
    name: config.name || `域外修士${world.nextInvaderSeq}`,
    mode,
    isRanger,
    archetype: config.archetype || (isRanger ? 'ranger_broker' : 'manual_player'),
    status: 'active',
    regionId: entryRegionId,
    visitedRegions: [entryRegionId],
    steps: 0,
    maxSteps: world.simSchedule.invaderMaxSteps,
    age: 18,
    maxAge: 145,
    lifeStage: 0,
    realmName: getInvaderRealmLabel(world, 0),
    xp: 0,
    xpToNext: 95,
    power: starterPower,
    hpPct: 1.0,
    pills: 3,
    styleId: style.id,
    main: config.main || style.main,
    slots: Array.isArray(config.slots) && config.slots.length >= 4 ? [...config.slots] : [...style.defaultSlots],
    combatIntelligence: Number(config.combatIntelligence ?? 0.65),
    joinedSectId: null,
    sectBloodDrained: false,
    knownDarkLaws: [],
    brokenWorldLaws: [],
    brokenDarkLaws: [], // battleLawId 数组，直传 yidaoKernel
    heardRumorIds: [],
    heardRumors: [],
    confirmedCoreRegionId: null,
    defeatedNpcIds: [],
    nativeKills: 0,
    greedStacks: 0,
    lootValueYi: 0,
    lootItems: [],
    keepLootYi: 0,
    retreatTollYi: 0,
    plunderYi: 0,
    ticketPaidYi,
    intelSpentYi: 0,
    intelEarnedYi: 0,
    finalGotYi: 0,
    netProfitYi: 0,
    tribCount: 0,
    lastTribStep: -10,
    pendingTribulation: null,
    avatarInterceptedCount: 0,
    deathCause: null,
    log: [
      `持【${isRanger ? '游侠行令' : '破核劫令'}】（押金 ${ticketPaidYi} 亿）分神降生于${REGION_BY_ID[entryRegionId].name}，压境自【${getInvaderRealmLabel(world, 0)}】重修一世！`,
    ],
  };

  world.explorers.push(exp);
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + ticketPaidYi).toFixed(2));
  return { ok: true, explorer: exp };
}

/** 降临者公开视图（严格零泄密！绝不暴露 world.coreRegionId 或未发现的 world.darkLaws） */
export function getInvaderView(world, invaderId) {
  const exp = world.explorers.find((e) => e.id === invaderId);
  if (!exp) return null;

  const curReg = world.regions.find((r) => r.id === exp.regionId);
  const localSects = world.sects
    .filter((s) => s.alive && s.regionIds.includes(exp.regionId))
    .map((s) => ({
      id: s.id,
      name: s.name,
      daoLabel: s.daoLabel,
      alignment: s.alignment,
      disciples: s.disciples,
      fortune: s.fortune,
      regionCount: s.regionIds.length,
      isHqHere: s.hqRegionId === exp.regionId,
      history: s.history.slice(-4),
    }));

  const localNpcs = world.npcs
    .filter((n) => n.alive && n.regionId === exp.regionId)
    .map((n) => ({
      id: n.id,
      name: n.name,
      title: n.title,
      sectId: n.sectId,
      sectName: world.sects.find((s) => s.id === n.sectId)?.name || '散修',
      age: Math.round(n.age),
      maxAge: Math.round(n.maxAge),
      realmName: n.realmName,
      lawId: n.lawId,
      power: n.power,
      hpPct: n.hpPct,
      isPeakElder: n.isPeakElder,
      traits: n.traits,
      history: n.history.slice(-5),
    }));

  const mapRegions = world.regions.map((r) => ({
    id: r.id,
    name: r.name,
    shortName: r.shortName,
    terrain: r.terrain,
    x: r.x,
    y: r.y,
    neighbors: r.neighbors,
    visited: exp.visitedRegions.includes(r.id),
    isCurrent: r.id === exp.regionId,
    isReachable: curReg.neighbors.includes(r.id),
    isConfirmedCore: exp.confirmedCoreRegionId === r.id,
    ownerSectName: world.sects.find((s) => s.id === r.ownerSectId)?.name || '荒域',
    aura: exp.visitedRegions.includes(r.id) ? r.aura : null,
    deadPredecessorCount: r.deadInvaders.length,
    peakElderHereCount: world.npcs.filter((n) => n.alive && n.isPeakElder && n.regionId === r.id).length,
  }));

  const marketView = world.intelMarket.map((m) => ({
    id: m.id,
    intelKey: m.intelKey,
    label: m.label,
    sellerId: m.sellerId,
    sellerName: m.sellerName,
    priceYi: m.priceYi,
    buyerCount: m.buyers.length,
    soldToNames: m.soldToNames || [],
    boughtByMe: m.buyers.includes(exp.id),
    alreadyKnown:
      (m.kind === 'dark_law' && exp.knownDarkLaws.includes(m.lawId)) ||
      (m.kind === 'core_region' && Boolean(exp.confirmedCoreRegionId)),
  }));

  return {
    worldId: world.id,
    worldName: world.name,
    phase: world.phase,
    yearsEvolved: world.currentYear,
    prizePoolValueYi: world.prizePoolValueYi,
    explorer: {
      ...exp,
      stepsLeft: Math.max(0, exp.maxSteps - exp.steps),
      knownDarkLawDetails: exp.knownDarkLaws.map((id) => ({
        ...WORLD_DARK_LAW_BY_ID[id],
        isBroken: exp.brokenWorldLaws.includes(id),
      })),
    },
    currentRegion: {
      id: curReg.id,
      name: curReg.name,
      terrain: curReg.terrain,
      flavor: curReg.flavor,
      aura: curReg.aura,
      specialtyName: curReg.specialtyName,
      specialtyLeft: curReg.specialtyLeft,
      hasAncientStele: curReg.hasAncientStele,
      anomalies: curReg.anomalies,
      deadPredecessors: curReg.deadInvaders,
      localSects,
      localNpcs,
    },
    mapRegions,
    intelMarket: marketView,
  };
}

// =========================================================================
// 二、推进寿元/步数与 6 大纯正修仙行动
// =========================================================================

function advanceLifeStep(world, creator, exp, extraAgeYears = 0) {
  if (exp.status !== 'active') return;
  exp.steps += 1;
  exp.age += 4 + extraAgeYears;

  // 绝灵天潮：每 4 步爆发一次抽盾伤血（已破律则安然无恙！）
  if (world.darkLaws.includes('jue_ling') && exp.steps % 4 === 0) {
    if (!exp.brokenWorldLaws.includes('jue_ling')) {
      exp.hpPct = Number(Math.max(0, exp.hpPct - 0.09).toFixed(3));
      world.lawTelemetry.jue_ling.triggered += 1;
      discoverDarkLaw(world, exp, 'jue_ling', '赶路途中天地灵气骤枯，经脉反震损血 9%！');
      if (exp.hpPct <= 0) {
        world.lawTelemetry.jue_ling.killed += 1;
        killExplorerInWorld(world, creator, exp, '遭绝灵天潮抽干灵力气绝身陨');
        return;
      }
    } else {
      exp.log.push('【藏灵归窍】绝灵天潮骤至，你提前留窍藏灵毫发无损！');
    }
  }

  // 寿尽老死检测（折寿速修贪快未破律会真老死！）
  if (exp.age >= exp.maxAge) {
    if (world.darkLaws.includes('zhe_shou') && !exp.brokenWorldLaws.includes('zhe_shou')) {
      world.lawTelemetry.zhe_shou.killed += 1;
    }
    killExplorerInWorld(world, creator, exp, `寿元耗尽（享年 ${Math.round(exp.age)} 岁），坐化于${REGION_BY_ID[exp.regionId].name}`);
    return;
  }
}

function checkInvaderBreakthrough(world, exp) {
  let broke = 0;
  while (exp.lifeStage < 5 && exp.xp >= exp.xpToNext) {
    exp.xp -= exp.xpToNext;
    exp.lifeStage += 1;
    exp.xpToNext = Math.round(exp.xpToNext * 1.18);
    exp.realmName = getInvaderRealmLabel(world, exp.lifeStage);
    exp.power = Number((exp.power + 0.056).toFixed(3));
    if (!(world.darkLaws.includes('zhe_shou') && !exp.brokenWorldLaws.includes('zhe_shou'))) {
      exp.maxAge += 35;
    }
    exp.hpPct = Number(Math.min(1.0, exp.hpPct + 0.08).toFixed(3));
    broke += 1;
    exp.log.push(`【破境登阶！】历尽苦修突破至【${exp.realmName}】，战力跃升至 ${exp.power.toFixed(2)}！`);
  }
  return broke;
}

/** 行动 1：闭关修炼 */
export function cultivate(world, creator, invaderId) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };
  if (exp.steps >= exp.maxSteps) return { ok: false, reason: '此世分神停留时限已到，请抽身离界或直捣界心' };

  const reg = world.regions.find((r) => r.id === exp.regionId);
  const sect = exp.joinedSectId ? world.sects.find((s) => s.id === exp.joinedSectId && s.alive) : null;
  const hasZheShou = world.darkLaws.includes('zhe_shou');
  const brokeZheShou = exp.brokenWorldLaws.includes('zhe_shou');

  let xpGain = Math.round(42 * ((reg?.aura || 80) / 80));
  if (sect) {
    xpGain = Math.round(xpGain * (sect.isBloodAltarSect ? 1.55 : 1.25));
  }

  let extraAge = 2;
  let lawTriggered = null;
  if (hasZheShou) {
    if (!brokeZheShou) {
      xpGain = Math.round(xpGain * 2.5);
      extraAge = 26; // 3× 狂烧寿元！
      lawTriggered = 'zhe_shou';
      world.lawTelemetry.zhe_shou.triggered += 1;
      discoverDarkLaw(world, exp, 'zhe_shou', '闭关一次进境暴涨 2.5 倍，可出关竟白了半头青丝、寿元暴折 30 载！');
    } else {
      xpGain = Math.round(xpGain * 1.85);
      extraAge = 3;
      exp.log.push('【枯泉洗衰】借古枯泉稳住寿元，安心享受高速破境！');
    }
  }

  exp.xp += xpGain;
  const brokeCount = checkInvaderBreakthrough(world, exp);

  // 若拜入了伪道血祭第一宗且未破律，高境时遭护山血阵暗抽气血喂界心！
  if (
    world.darkLaws.includes('xue_ji') &&
    !exp.brokenWorldLaws.includes('xue_ji') &&
    sect?.isBloodAltarSect &&
    exp.lifeStage >= 3 &&
    !exp.sectBloodDrained
  ) {
    exp.sectBloodDrained = true;
    exp.hpPct = Number(Math.max(0.05, exp.hpPct - 0.34).toFixed(3));
    exp.power = Number((exp.power * 0.93).toFixed(3));
    world.bloodAltarCoreShield = Number(Math.min(0.32, world.bloodAltarCoreShield + 0.06).toFixed(3));
    world.lawTelemetry.xue_ji.triggered += 1;
    discoverDarkLaw(world, exp, 'xue_ji', `突破刹那「${sect.name}」护山大阵竟亮起血纹，狠狠抽走你三成精血滋养界心！`);
  }

  exp.log.push(`在${reg.name}闭关吐纳，修为 +${xpGain}（现年 ${Math.round(exp.age + 4 + extraAge)}/${exp.maxAge} 岁）。`);
  advanceLifeStep(world, creator, exp, extraAge);

  return { ok: true, xpGain, brokeCount, newRealmName: exp.realmName, lawTriggered, explorer: exp };
}

/** 行动 2：游历打探（听世界模拟器真实历史传闻、读古碑与前人血书、采本界特产） */
export function roamAndInvestigate(world, creator, invaderId, opts = {}) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };
  if (exp.steps >= exp.maxSteps) return { ok: false, reason: '此世分神停留时限已到' };

  const reg = world.regions.find((r) => r.id === exp.regionId);
  const rng = createRng(`${world.seed}|roam|${exp.id}|${exp.steps}|${reg.id}`);
  const findings = [];

  // ① 读取本域前人陨落血书
  for (const dead of reg.deadInvaders) {
    const key = `dead_${dead.invaderId}`;
    if (!exp.heardRumorIds.includes(key)) {
      exp.heardRumorIds.push(key);
      exp.heardRumors.push({ id: key, regionId: reg.id, text: dead.text });
      findings.push(dead.text);
      if (dead.clueLawId) discoverDarkLaw(world, exp, dead.clueLawId, `从前人「${dead.name}」血书中惊悉暗律！`);
      if (dead.clueCoreRegionId && !exp.confirmedCoreRegionId) {
        exp.confirmedCoreRegionId = dead.clueCoreRegionId;
        exp.log.push(`【锁定界心方位】前人遗信指向【${REGION_BY_ID[dead.clueCoreRegionId].name}】！`);
      }
      break;
    }
  }

  // ② 听取世界模拟器真实演化出的历史传闻（优先本域未读，其次邻域/全界）
  const unreadLocal = world.rumors.filter((r) => r.regionId === reg.id && !exp.heardRumorIds.includes(r.id));
  const unreadAdj = world.rumors.filter(
    (r) => reg.neighbors.includes(r.regionId) && !exp.heardRumorIds.includes(r.id)
  );
  const unreadAny = world.rumors.filter((r) => !exp.heardRumorIds.includes(r.id));
  const pool = unreadLocal.length > 0 ? unreadLocal : unreadAdj.length > 0 ? unreadAdj : unreadAny;

  if (pool.length > 0) {
    const picked = pool[Math.floor(rng() * pool.length) % pool.length];
    exp.heardRumorIds.push(picked.id);
    exp.heardRumors.push({ id: picked.id, regionId: picked.regionId, text: picked.text });
    findings.push(picked.text);
    exp.log.push(`【游历听闻】${picked.text}`);
    if (picked.hintsLawId) {
      discoverDarkLaw(world, exp, picked.hintsLawId, '结合此界真实史传与坊市流言，瞬间推理出背后暗法则！');
    }
    if (picked.hintsCoreRegionId && !exp.confirmedCoreRegionId) {
      exp.confirmedCoreRegionId = picked.hintsCoreRegionId;
      exp.log.push(`【锁定界心方位】综合传闻锁定世界本源就藏在【${REGION_BY_ID[picked.hintsCoreRegionId].name}】！`);
    }
  }

  // ③ 若身处真·核心疆域，直接感应鸿蒙紫气锁定核心！
  if (reg.id === world.coreRegionId && !exp.confirmedCoreRegionId) {
    exp.confirmedCoreRegionId = reg.id;
    const msg = `地脉深处忽然透出冲天鸿蒙紫气——世界本源核心果然暗藏在【${reg.name}】！`;
    findings.push(msg);
    exp.log.push(`【感应界心！】${msg}`);
  }

  // ④ 采集本域自然特产（存在探索落空与野兽/煞气风险，严格受 naturalAuraPoolRemainingYi 硬封顶，杜绝空气印钞！）
  let lootedYi = 0;
  const wantTreasure = opts.takeTreasure !== false;
  if (reg.specialtyLeft > 0 && world.naturalAuraPoolRemainingYi > 0.05) {
    const foundChance = exp.isRanger ? 0.44 : 0.56;
    if (wantTreasure) {
      if (rng() < foundChance) {
        reg.specialtyLeft -= 1;
        const baseSlice = Math.min(
          world.naturalAuraPoolRemainingYi,
          Number((world.naturalAuraPoolMaxYi * (exp.isRanger ? 0.14 : 0.16)).toFixed(2))
        );
        lootedYi = Math.max(0.05, Number(baseSlice.toFixed(2)));
        lootedYi = Math.min(lootedYi, world.naturalAuraPoolRemainingYi);
        world.naturalAuraPoolRemainingYi = Number((world.naturalAuraPoolRemainingYi - lootedYi).toFixed(2));
        world.economyLedger.naturalAuraPaidYi = Number((world.economyLedger.naturalAuraPaidYi + lootedYi).toFixed(2));
        exp.lootValueYi = Number((exp.lootValueYi + lootedYi).toFixed(2));
        exp.lootItems.push(`${reg.specialtyName}(${lootedYi}亿)`);
        findings.push(`寻得本域奇珍「${reg.specialtyName}」（折值 ${lootedYi} 亿）。`);

        // 贪欲心魔检测：每多贪一宝心魔越重，反哺界心守护者！
        if (world.darkLaws.includes('tan_lan') && !exp.brokenWorldLaws.includes('tan_lan')) {
          exp.greedStacks += 1;
          world.lawTelemetry.tan_lan.triggered += 1;
          if (exp.greedStacks >= 2) {
            discoverDarkLaw(world, exp, 'tan_lan', '连夺数宝后识海杀意翻涌，发觉所贪之物竟在暗中滋养界心守护者！');
          }
        }
      } else {
        // 游历暗险：偶遇本土巡逻弟子或荒古禁制伏击
        if (rng() < (exp.isRanger ? 0.46 : 0.34)) {
          const hazardDmg = exp.isRanger ? 0.24 : 0.14;
          exp.hpPct = Number(Math.max(0, exp.hpPct - hazardDmg).toFixed(3));
          findings.push(`搜寻奇珍时误触${reg.name}残存禁制，受创损血 ${Math.round(hazardDmg * 100)}%！`);
          if (exp.hpPct <= 0) {
            killExplorerInWorld(world, creator, exp, `在${reg.name}寻宝误触上古禁制身陨`);
            return { ok: true, findings, lootedYi: 0, died: true, explorer: exp };
          }
        } else {
          findings.push(`走遍${reg.name}集市古迹，只打听到些许风声，未寻到无主奇珍。`);
        }
      }
    } else if (world.darkLaws.includes('tan_lan') && !exp.brokenWorldLaws.includes('tan_lan')) {
      discoverDarkLaw(world, exp, 'tan_lan', '克制贪念细察异宝灵纹，识破这是滋养界心的【贪欲心魔】诱饵！');
      findings.push('你按捺住贪念，反倒看破了宝光里暗藏的贪欲心魔丝线！');
    }
  }

  // 游历小幅涨悟性修为
  exp.xp += 22;
  const brokeCount = checkInvaderBreakthrough(world, exp);
  advanceLifeStep(world, creator, exp, 0);

  return { ok: true, findings, lootedYi, brokeCount, newRealmName: exp.realmName, explorer: exp };
}

/** 行动 3：服丹调息 */
export function takePill(world, creator, invaderId) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };

  const hasNiDan = world.darkLaws.includes('ni_dan');
  const brokeNiDan = exp.brokenWorldLaws.includes('ni_dan');

  // 已识破逆丹毒 → 施展吐纳复元，绝不再吞毒丹！
  if (hasNiDan && (brokeNiDan || exp.knownDarkLaws.includes('ni_dan'))) {
    if (!brokeNiDan) breakDarkLaw(world, invaderId, 'ni_dan');
    const before = exp.hpPct;
    exp.hpPct = Number(Math.min(1.0, exp.hpPct + 0.24).toFixed(3));
    const healed = Number((exp.hpPct - before).toFixed(3));
    exp.log.push(`【戒丹吐纳】避开逆丹毒陷阱，静心吐纳恢复 ${Math.round(healed * 100)}% 气血！`);
    advanceLifeStep(world, creator, exp, 0);
    return { ok: true, poisoned: false, healedPct: healed, explorer: exp };
  }

  if (exp.pills <= 0) return { ok: false, reason: '随身疗伤灵丹已耗尽' };
  exp.pills -= 1;

  if (hasNiDan) {
    const loss = 0.36;
    exp.hpPct = Number(Math.max(0, exp.hpPct - loss).toFixed(3));
    world.lawTelemetry.ni_dan.triggered += 1;
    discoverDarkLaw(world, exp, 'ni_dan', '吞下疗伤灵丹瞬间药力逆转成黑火剧毒，狂喷黑血损 36% 气血！');
    if (exp.hpPct <= 0) {
      world.lawTelemetry.ni_dan.killed += 1;
      killExplorerInWorld(world, creator, exp, '误触【逆丹毒】服丹疗伤反遭黑火毒毙');
      return { ok: true, poisoned: true, died: true, explorer: exp };
    }
    advanceLifeStep(world, creator, exp, 0);
    return { ok: true, poisoned: true, died: false, explorer: exp };
  }

  const before = exp.hpPct;
  exp.hpPct = Number(Math.min(1.0, exp.hpPct + 0.34).toFixed(3));
  const healed = Number((exp.hpPct - before).toFixed(3));
  exp.log.push(`吞服回春灵丹调息，气血恢复 ${Math.round(healed * 100)}%（余丹 ${exp.pills} 枚）。`);
  advanceLifeStep(world, creator, exp, 0);
  return { ok: true, poisoned: false, healedPct: healed, explorer: exp };
}

/** 破律反制：识破暗法则后启用对应的反利用绝招！ */
export function breakDarkLaw(world, invaderId, worldLawId) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  const law = WORLD_DARK_LAW_BY_ID[worldLawId];
  if (!law) return { ok: false, reason: '未知的暗法则' };
  if (!exp.knownDarkLaws.includes(worldLawId)) return { ok: false, reason: '尚未探明此条暗法则，无法反制' };
  if (exp.brokenWorldLaws.includes(worldLawId)) return { ok: true, alreadyBroken: true };

  exp.brokenWorldLaws.push(worldLawId);
  pushUnique(exp.brokenDarkLaws, law.battleLawId);
  world.lawTelemetry[worldLawId].countered += 1;

  if (worldLawId === 'zhe_shou') {
    exp.maxAge += 45;
    exp.power = Number((exp.power * 1.025).toFixed(3));
  } else if (worldLawId === 'xue_ji') {
    world.coreShieldPenalty = Number(Math.min(0.32, (world.coreShieldPenalty || 0) + 0.22).toFixed(3));
    exp.power = Number((exp.power * 1.07).toFixed(3));
  } else if (worldLawId === 'tan_lan') {
    exp.greedStacks = 0;
    exp.power = Number((exp.power * 1.025).toFixed(3));
  } else {
    exp.power = Number((exp.power * 1.025).toFixed(3));
  }

  exp.log.push(`【破律反利用 · ${law.counterName}】${law.counterDesc}`);
  return { ok: true, lawId: worldLawId, counterName: law.counterName, explorer: exp };
}

/** 行动 4：宗门与活人交涉（拜入宗门 / 请教套话 / 挑战斩杀本土活修士与巅峰老祖） */
export function interactSectOrNpc(world, creator, invaderId, opts = {}) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };
  if (exp.steps >= exp.maxSteps) return { ok: false, reason: '此世分神停留时限已到' };

  const subAction = opts.subAction;

  // ① 拜入当前疆域宗门
  if (subAction === 'join_sect') {
    const sect = world.sects.find((s) => s.id === opts.sectId && s.alive && s.regionIds.includes(exp.regionId));
    if (!sect) return { ok: false, reason: '本域未见该存活宗门' };
    exp.joinedSectId = sect.id;
    exp.xp += sect.isBloodAltarSect ? 75 : 50;
    const brokeCount = checkInvaderBreakthrough(world, exp);

    if (sect.isBloodAltarSect && world.darkLaws.includes('xue_ji') && exp.knownDarkLaws.includes('xue_ji')) {
      breakDarkLaw(world, invaderId, 'xue_ji');
      exp.log.push(`潜入「${sect.name}」直捣后山血炉阵眼，借机反夺血炉削掉界心大片护盾！`);
    } else {
      exp.log.push(`拜入「${sect.name}」（${sect.daoLabel}），得宗门灵脉与藏经阁襄助！`);
    }
    advanceLifeStep(world, creator, exp, 0);
    return { ok: true, sect, brokeCount, newRealmName: exp.realmName, explorer: exp };
  }

  // ② 请教活人物套话（读取真实生平履历 + 套出本界暗法则或核心方位）
  if (subAction === 'talk_npc') {
    const npc = world.npcs.find((n) => n.id === opts.npcId && n.alive && n.regionId === exp.regionId);
    if (!npc) return { ok: false, reason: '本域未见此在世本土修士' };
    const sect = world.sects.find((s) => s.id === npc.sectId);
    let secretText = `${npc.name}（${npc.realmName}，${Math.round(npc.age)}岁）谈起生平：${npc.history[npc.history.length - 1] || '潜心问道多年。'}`;

    // 优先套出其宗门异变暗法则或尚未探明的暗法则
    let revealedLaw = null;
    if (sect?.mutatedByLaw && !exp.knownDarkLaws.includes(sect.mutatedByLaw)) {
      revealedLaw = sect.mutatedByLaw;
    } else if (sect?.isBloodAltarSect && world.darkLaws.includes('xue_ji') && !exp.knownDarkLaws.includes('xue_ji')) {
      revealedLaw = 'xue_ji';
    } else {
      revealedLaw = world.darkLaws.find((id) => !exp.knownDarkLaws.includes(id)) || null;
    }

    if (revealedLaw) {
      discoverDarkLaw(world, exp, revealedLaw, `从活修士「${npc.name}」口中套出惊天秘辛！`);
      secretText += ` 交谈间无意吐露了【${WORLD_DARK_LAW_BY_ID[revealedLaw].name}】的端倪！`;
    } else if (!exp.confirmedCoreRegionId) {
      exp.confirmedCoreRegionId = world.coreRegionId;
      secretText += ` 并压低声音透露：本界真正汇聚气运的界心就在【${REGION_BY_ID[world.coreRegionId].name}】！`;
      exp.log.push(`【套话锁定界心】${npc.name}道破世界本源藏于【${REGION_BY_ID[world.coreRegionId].name}】！`);
    }

    exp.xp += 25;
    checkInvaderBreakthrough(world, exp);
    advanceLifeStep(world, creator, exp, 0);
    return { ok: true, npc, secretText, revealedLaw, explorer: exp };
  }

  // ③ 挑战/斩杀活本土修士或巅峰老祖（清晰透明回合制斗法！）
  if (subAction === 'fight_npc') {
    const npc = world.npcs.find((n) => n.id === opts.npcId && n.alive && n.regionId === exp.regionId);
    if (!npc) return { ok: false, reason: '本域未见此在世本土修士' };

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
    const npcSpec = buildFighterSpec({
      id: npc.id,
      name: `${npc.name}（${npc.realmName}）`,
      styleId: npc.styleId,
      main: npc.lawId,
      power: Number((npc.power * (npc.isPeakElder ? 0.96 : 0.85)).toFixed(3)),
      hpPct: npc.hpPct,
      feintSlot: npc.isPeakElder ? 1 : -1,
      feintTell: 'shield',
      isWorldGuard: true,
      role: 'native_npc',
      interventions: 0,
    });
    const fightSeed = `${world.seed}|npc_duel|${exp.id}|${npc.id}|${exp.steps}`;

    const finalizeFight = (res) => {
      // 检查斗法日志中是否触发了暗法则（例如逆锋劫 / 绝灵潮），触发即识破！
      for (const entry of res.log || []) {
        if (entry.kind === 'dark_law') {
          if (entry.law === 'ni_feng_jie') {
            world.lawTelemetry.ni_feng.triggered += 1;
            discoverDarkLaw(world, exp, 'ni_feng', '斗法首手重击遭剑意倒卷反噬，惊觉此界有【逆锋劫】！');
          } else if (entry.law === 'jue_ling_chao') {
            world.lawTelemetry.jue_ling.triggered += 1;
            discoverDarkLaw(world, exp, 'jue_ling', '斗法第四合盾蓝骤枯，惊觉【绝灵天潮】！');
          } else if (entry.law === 'ni_dan_du') {
            world.lawTelemetry.ni_dan.triggered += 1;
            discoverDarkLaw(world, exp, 'ni_dan', '斗法回气竟遭黑火毒伤，识破【逆丹毒】！');
          }
        }
      }

      if (res.winner === 'A') {
        npc.defeatedByInvader = true;
        npc.alive = false;
        npc.hpPct = 0;
        exp.defeatedNpcIds.push(npc.id);
        exp.nativeKills += 1;
        exp.hpPct = Number(clamp(res.A.hpPct + (npc.isPeakElder ? 0.26 : 0.10), 0.24, 1.0).toFixed(3));
        if (npc.isPeakElder) exp.power = Number((exp.power * 1.04).toFixed(3));
        exp.xp += npc.isPeakElder ? 95 : 55;
        checkInvaderBreakthrough(world, exp);

        // 战利品仍严格受自然灵气总池封顶
        let lootYi = 0;
        if (world.naturalAuraPoolRemainingYi > 0.05) {
          lootYi = Math.min(
            world.naturalAuraPoolRemainingYi,
            Number((world.naturalAuraPoolMaxYi * (npc.isPeakElder ? 0.28 : 0.14)).toFixed(2))
          );
          world.naturalAuraPoolRemainingYi = Number((world.naturalAuraPoolRemainingYi - lootYi).toFixed(2));
          world.economyLedger.naturalAuraPaidYi = Number((world.economyLedger.naturalAuraPaidYi + lootYi).toFixed(2));
          exp.lootValueYi = Number((exp.lootValueYi + lootYi).toFixed(2));
          exp.lootItems.push(`${npc.name}储物戒(${lootYi}亿)`);
        }

        if (npc.isPeakElder && !exp.confirmedCoreRegionId) {
          exp.confirmedCoreRegionId = world.coreRegionId;
          exp.log.push(`【斩老祖破界盾！】斩杀本界巅峰老祖「${npc.name}」，界心护盾大减，并自其元神搜出界心藏于【${REGION_BY_ID[world.coreRegionId].name}】！`);
        } else {
          exp.log.push(`激战 ${res.rounds} 合斩杀本土修士「${npc.name}」，夺宝 ${lootYi} 亿！`);
        }
        advanceLifeStep(world, creator, exp, 0);
        return { ok: true, won: true, npc, lootYi, fightResult: res, explorer: exp };
      }

      npc.hpPct = Number(clamp(res.B.hpPct, 0.15, 1.0).toFixed(3));
      killExplorerInWorld(world, creator, exp, `与本土强者「${npc.name}」斗法力竭身陨`);
      return { ok: true, won: false, npc, fightResult: res, explorer: exp };
    };

    if (opts.interactive) {
      const session = createYidaoSession({
        specA: invSpec,
        specB: npcSpec,
        seed: fightSeed,
        darkLaws: world.battleDarkLaws,
        interactive: true,
        tieBreak: 'defender',
        keepLog: true,
      });
      return { ok: true, interactiveSession: session, npc, finalize: finalizeFight };
    }

    const res = runYidaoFight({
      specA: invSpec,
      specB: npcSpec,
      seed: fightSeed,
      darkLaws: world.battleDarkLaws,
      autoIntelligenceA: exp.combatIntelligence,
      tieBreak: 'defender',
      keepLog: true,
    });
    return finalizeFight(res);
  }

  return { ok: false, reason: `未知的交涉操作：${subAction}` };
}

/** 行动 5：迁徙他域（沿相连 6 域山河自由奔走） */
export function travelRegion(world, creator, invaderId, targetRegionId) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };
  if (exp.steps >= exp.maxSteps) return { ok: false, reason: '此世分神停留时限已到' };
  const cur = REGION_BY_ID[exp.regionId];
  if (!cur || !cur.neighbors.includes(targetRegionId)) {
    return { ok: false, reason: '目标疆域与当前山河不接壤，需先经相邻域中转' };
  }

  exp.regionId = targetRegionId;
  pushUnique(exp.visitedRegions, targetRegionId);
  exp.log.push(`御风横渡山河，踏入【${REGION_BY_ID[targetRegionId].name}】。`);
  advanceLifeStep(world, creator, exp, 0);
  return { ok: true, regionId: targetRegionId, explorer: exp };
}

/** 行动 6A：直捣界心（迎战造物主天道化身，赢则 100% 掠夺造物主 9 项催熟池全部家当！） */
export function assaultWorldCore(world, creator, invaderId, opts = {}) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };
  if (exp.isRanger) return { ok: false, reason: '手持「游侠行令」不可强攻世界核心，仅可摸宝卖情报撤离' };
  if (exp.pendingTribulation) return { ok: false, reason: '请先应对头顶悬着的预警雷劫' };
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: false, reason: '此界已定局' };
  }

  // 若跑错了疆域，白费气力并提醒！
  if (exp.regionId !== world.coreRegionId) {
    exp.log.push(`在${REGION_BY_ID[exp.regionId].name}翻遍灵脉却扑了个空——世界核心并不在此域！`);
    advanceLifeStep(world, creator, exp, 0);
    return { ok: false, wrongRegion: true, reason: `${REGION_BY_ID[exp.regionId].name}并无世界核心！` };
  }

  exp.confirmedCoreRegionId = world.coreRegionId;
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
  const avatarSpec = buildCreatorAvatarSpec(world, { isIntercept: false });
  const fightSeed = `${world.seed}|core_assault|${exp.id}|${exp.steps}`;

  const finalizeCoreFight = (res) => {
    for (const entry of res.log || []) {
      if (entry.kind === 'dark_law') {
        if (entry.law === 'ni_feng_jie') world.lawTelemetry.ni_feng.triggered += 1;
        if (entry.law === 'jue_ling_chao') world.lawTelemetry.jue_ling.triggered += 1;
        if (entry.law === 'ni_dan_du') world.lawTelemetry.ni_dan.triggered += 1;
        if (entry.law === 'tan_lan_mi_wu') world.lawTelemetry.tan_lan.triggered += 1;
      }
    }

    if (res.winner === 'A') {
      world.phase = 'plundered';
      exp.status = 'broke_core';
      exp.plunderedBundle = { ...world.prizePoolBundle };
      const plunderYi = world.prizePoolValueYi;
      const keepLootYi = Number((exp.lootValueYi * (1 - BALANCE.economy.retreatTollRatio)).toFixed(2));
      const tollYi = Number((exp.lootValueYi - keepLootYi).toFixed(2));
      exp.plunderYi = plunderYi;
      exp.keepLootYi = keepLootYi;
      exp.retreatTollYi = tollYi;
      world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + tollYi).toFixed(2));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + plunderYi + keepLootYi).toFixed(2));

      exp.finalGotYi = Number((plunderYi + keepLootYi + exp.intelEarnedYi).toFixed(2));
      exp.netProfitYi = Number((exp.finalGotYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(2));
      exp.log.push(`【破核灭界！】斩碎天道化身，100% 掠走造物主催熟池全部 9 项珍贵家当（${plunderYi} 亿）！`);

      // 清算同界其余仍存活的探索者
      for (const other of world.explorers) {
        if (other.id !== exp.id && other.status === 'active') {
          other.status = 'evacuated';
          const oTake = Number((other.lootValueYi * (1 - BALANCE.economy.retreatTollRatio)).toFixed(2));
          const oToll = Number((other.lootValueYi - oTake).toFixed(2));
          other.keepLootYi = oTake;
          other.retreatTollYi = oToll;
          world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + oToll).toFixed(2));
          world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + oTake).toFixed(2));
          other.finalGotYi = Number((oTake + other.intelEarnedYi).toFixed(2));
          other.netProfitYi = Number((other.finalGotYi - other.ticketPaidYi - other.intelSpentYi).toFixed(2));
        }
      }

      const forfeitBonusYi = world.economyLedger.forfeitedToCreatorYi || 0;
      if (forfeitBonusYi > 0) creator.assets.xianjing += Math.round(forfeitBonusYi * 1e8);
      const creatorNetProfitYi = Number((forfeitBonusYi - world.totalSpentValueYi).toFixed(2));
      creator.stats.plundered += 1;

      creator.monument.unshift({
        worldId: world.id,
        worldName: world.name,
        outcome: 'plundered',
        plunderedBy: exp.name,
        yearsEvolved: world.currentYear,
        darkLaws: world.darkLaws.map((id) => WORLD_DARK_LAW_BY_ID[id]?.name || id),
        creatorNetProfitYi,
        daoFruitGain: 0,
        karmaAwarded: 0,
      });

      world.result = {
        outcome: 'plundered',
        winnerName: exp.name,
        plunderedBundle: exp.plunderedBundle,
        plunderValueYi: plunderYi,
        creatorNetProfitYi,
        daoFruitGain: 0,
        karmaAwarded: 0,
      };
      return { ok: true, won: true, fightResult: res, plunderedBundle: exp.plunderedBundle, explorer: exp };
    }

    // 破核失败身陨
    killExplorerInWorld(world, creator, exp, `强攻【${REGION_BY_ID[world.coreRegionId].name}】界心不敌天道化身身陨`);
    return { ok: true, won: false, fightResult: res, explorer: exp };
  };

  if (opts.interactive) {
    const session = createYidaoSession({
      specA: invSpec,
      specB: avatarSpec,
      seed: fightSeed,
      darkLaws: world.battleDarkLaws,
      interactive: true,
      tieBreak: 'defender',
      keepLog: true,
    });
    return { ok: true, interactiveSession: session, finalize: finalizeCoreFight };
  }

  const res = runYidaoFight({
    specA: invSpec,
    specB: avatarSpec,
    seed: fightSeed,
    darkLaws: world.battleDarkLaws,
    autoIntelligenceA: exp.combatIntelligence,
    tieBreak: 'defender',
    keepLog: true,
  });
  return finalizeCoreFight(res);
}

/** 行动 6B：抽身离界（随时携宝撤离，扣除 15% 过界折损水槽） */
export function retreatFromWorld(world, creator, invaderId) {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp) return { ok: false, reason: '降临者不在活跃状态' };

  exp.status = 'retreated';
  const keepLootYi = Number((exp.lootValueYi * (1 - BALANCE.economy.retreatTollRatio)).toFixed(2));
  const tollYi = Number((exp.lootValueYi - keepLootYi).toFixed(2));
  exp.keepLootYi = keepLootYi;
  exp.retreatTollYi = tollYi;
  world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + tollYi).toFixed(2));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + keepLootYi).toFixed(2));
  exp.finalGotYi = Number((keepLootYi + exp.intelEarnedYi).toFixed(2));
  exp.netProfitYi = Number((exp.finalGotYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(2));
  exp.log.push(
    `【抽身离界】界内摸宝 ${exp.lootValueYi.toFixed(2)} 亿，过界折损 -${tollYi.toFixed(2)} 亿（实带 ${keepLootYi.toFixed(2)} 亿）` +
    (exp.intelEarnedYi > 0 ? `，黑市卖情报 +${exp.intelEarnedYi.toFixed(2)} 亿` : '') +
    `，扣押金 ${exp.ticketPaidYi.toFixed(2)} 亿后净盈亏 ${exp.netProfitYi >= 0 ? '+' : ''}${exp.netProfitYi.toFixed(2)} 亿。`
  );
  return { ok: true, keepLootYi, tollYi, netProfitYi: exp.netProfitYi, explorer: exp };
}

// =========================================================================
// 三、情报黑市（防同项重复挂单）与预警雷劫应对
// =========================================================================

/** 挂单出售本界真实情报（暗法则或界心所在域，严格防同项重复挂单！） */
export function postWorldIntel(world, invaderId, intelKey) {
  const exp = world.explorers.find((e) => e.id === invaderId && (e.status === 'active' || e.status === 'retreated'));
  if (!exp) return { ok: false, reason: '未找到该探索者' };
  if (world.intelMarket.some((m) => m.intelKey === intelKey)) {
    return { ok: false, reason: '该条情报黑市已有挂单，禁止重复挂单刷单！' };
  }

  let listing = null;
  if (intelKey === 'core_region') {
    if (!exp.confirmedCoreRegionId) return { ok: false, reason: '尚未探明世界核心所在疆域' };
    const priceYi = Number(Math.max(0.15, world.prizePoolValueYi * 0.015).toFixed(2));
    listing = {
      id: `intel_${world.intelMarket.length + 1}`,
      intelKey,
      kind: 'core_region',
      coreRegionId: exp.confirmedCoreRegionId,
      label: `世界核心真确方位（六域直指）`,
      sellerId: exp.id,
      sellerName: exp.name,
      priceYi,
      listedAtStep: exp.steps,
      shortName: '界心真确方位',
      buyers: [],
      soldToNames: [],
    };
  } else if (String(intelKey).startsWith('law:')) {
    const lawId = String(intelKey).slice(4);
    if (!exp.knownDarkLaws.includes(lawId)) return { ok: false, reason: '尚未探明该条暗法则' };
    const law = WORLD_DARK_LAW_BY_ID[lawId];
    const priceYi = Number(Math.max(0.12, world.prizePoolValueYi * 0.010).toFixed(2));
    listing = {
      id: `intel_${world.intelMarket.length + 1}`,
      intelKey,
      kind: 'dark_law',
      lawId,
      label: `暗法则秘辛 · 【${law.name}】与反制之法`,
      shortName: law.name,
      sellerId: exp.id,
      sellerName: exp.name,
      priceYi,
      listedAtStep: exp.steps,
      buyers: [],
      soldToNames: [],
    };
  } else {
    return { ok: false, reason: '无效的情报编号（需为 core_region 或 law:<id>）' };
  }

  world.intelMarket.push(listing);
  exp.log.push(`【情报挂单】将「${listing.label}」挂上诸天黑市（定价 ${listing.priceYi} 亿）。`);
  return { ok: true, listing };
}

/** 购买黑市情报（90% 归卖家，10% 界碑税销毁，买家即刻掌握暗法则或核心方位！） */
export function buyWorldIntel(world, invaderId, listingId = null) {
  const buyer = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!buyer) return { ok: false, reason: '买家不在活跃状态' };

  const listing = listingId
    ? world.intelMarket.find((m) => m.id === listingId)
    : world.intelMarket.find((m) => {
        if (m.sellerId === buyer.id || m.buyers.includes(buyer.id)) return false;
        if (m.kind === 'core_region') return !buyer.confirmedCoreRegionId;
        if (m.kind === 'dark_law') return !buyer.knownDarkLaws.includes(m.lawId);
        return false;
      });
  if (!listing) return { ok: false, reason: '黑市暂无可买的新情报' };
  if (listing.sellerId === buyer.id) return { ok: false, reason: '不能购买自己挂出的情报' };
  if (listing.buyers.includes(buyer.id)) return { ok: false, reason: '已购买过该条情报' };

  listing.buyers.push(buyer.id);
  if (!Array.isArray(listing.soldToNames)) listing.soldToNames = [];
  listing.soldToNames.push(buyer.name);
  const priceYi = listing.priceYi;
  const taxYi = Number((priceYi * BALANCE.economy.intelTaxRatio).toFixed(3));
  const sellerGainYi = Number((priceYi - taxYi).toFixed(3));

  buyer.intelSpentYi = Number((buyer.intelSpentYi + priceYi).toFixed(2));
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + priceYi).toFixed(2));
  world.economyLedger.intelTradedYi = Number((world.economyLedger.intelTradedYi + priceYi).toFixed(2));
  world.economyLedger.intelTaxBurnedYi = Number((world.economyLedger.intelTaxBurnedYi + taxYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + sellerGainYi).toFixed(3));

  const seller = world.explorers.find((e) => e.id === listing.sellerId);
  if (seller) {
    seller.intelEarnedYi = Number((seller.intelEarnedYi + sellerGainYi).toFixed(2));
    if (seller.status !== 'active') {
      seller.finalGotYi = Number((seller.finalGotYi + sellerGainYi).toFixed(2));
      seller.netProfitYi = Number((seller.finalGotYi - seller.ticketPaidYi - seller.intelSpentYi).toFixed(2));
    }
  }

  if (listing.kind === 'core_region') {
    buyer.confirmedCoreRegionId = listing.coreRegionId;
    buyer.log.push(`【购得绝密】花 ${priceYi} 亿买下情报，直接锁定世界核心在【${REGION_BY_ID[listing.coreRegionId].name}】！`);
  } else if (listing.kind === 'dark_law') {
    discoverDarkLaw(world, buyer, listing.lawId, `花 ${priceYi} 亿从黑市购得前人情报！`);
  }

  return { ok: true, listing, buyer };
}

const AI_INTEL_BUYER_NAMES = ['青玄劫主', '太微散人', '玄冥道客', '紫微剑主', '无涯魔君', '长庚真君'];

/**
 * 促成真实 AI 域外劫主在黑市买单（优先由同界活跃劫主购买，若当前无活跃外敌则由过境诸天劫主拍下），
 * 返回本次成交列表供前端弹出真实喜报与同步家底！
 */
export function settleAiIntelDemand(world, sellerId, opts = {}) {
  const seller = world.explorers.find((e) => e.id === sellerId);
  if (!seller) return [];
  const forceAll = Boolean(opts.onRetreat);
  const sales = [];

  for (const listing of world.intelMarket) {
    if (listing.sellerId !== sellerId) continue;
    if ((listing.buyers || []).length > 0) continue;
    // 刚挂单同一步时若非离界前，给 1 步自然酝酿期；推进 1 步后或离界结算前自动撮合成交
    if (!forceAll && seller.steps <= (listing.listedAtStep ?? -1)) continue;

    // ① 优先寻找同界内真正需要该情报的活跃 AI 劫主
    const realBuyer = world.explorers.find((e) => {
      if (e.id === sellerId || e.status !== 'active' || e.archetype === 'manual_player') return false;
      if (listing.buyers.includes(e.id)) return false;
      if (listing.kind === 'core_region') return !e.confirmedCoreRegionId;
      if (listing.kind === 'dark_law') return !e.knownDarkLaws.includes(listing.lawId);
      return false;
    });

    if (realBuyer) {
      const bought = buyWorldIntel(world, realBuyer.id, listing.id);
      if (bought.ok) {
        const gainYi = Number((listing.priceYi * (1 - BALANCE.economy.intelTaxRatio)).toFixed(2));
        const shortName = listing.shortName || (listing.kind === 'core_region' ? '界心方位' : WORLD_DARK_LAW_BY_ID[listing.lawId]?.name || listing.label);
        const msg = `黑市成交！域外劫主「${realBuyer.name}」买走你的「${shortName}」情报，实收 +${gainYi.toFixed(2)} 亿！`;
        seller.log.push(`【${msg}】`);
        sales.push({ listingId: listing.id, buyerName: realBuyer.name, shortName, gainYi, text: msg });
      }
      continue;
    }

    // ② 无同界活跃 AI 劫主（如预置域外活界）时，由诸天过境劫主按黑市 90%/10% 税制真实拍下
    const buyerIdx = hashStr(`${world.seed}|${listing.id}|${seller.steps}`) % AI_INTEL_BUYER_NAMES.length;
    const buyerName = AI_INTEL_BUYER_NAMES[buyerIdx];
    const buyerId = `market_raider_${listing.id}`;
    listing.buyers.push(buyerId);
    if (!Array.isArray(listing.soldToNames)) listing.soldToNames = [];
    listing.soldToNames.push(buyerName);

    const priceYi = listing.priceYi;
    const taxYi = Number((priceYi * BALANCE.economy.intelTaxRatio).toFixed(3));
    const gainYi = Number((priceYi - taxYi).toFixed(2));

    world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + priceYi).toFixed(2));
    world.economyLedger.intelTradedYi = Number((world.economyLedger.intelTradedYi + priceYi).toFixed(2));
    world.economyLedger.intelTaxBurnedYi = Number((world.economyLedger.intelTaxBurnedYi + taxYi).toFixed(3));
    world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + gainYi).toFixed(3));

    seller.intelEarnedYi = Number((seller.intelEarnedYi + gainYi).toFixed(2));
    if (seller.status !== 'active') {
      seller.finalGotYi = Number((seller.finalGotYi + gainYi).toFixed(2));
      seller.netProfitYi = Number((seller.finalGotYi - seller.ticketPaidYi - seller.intelSpentYi).toFixed(2));
    }

    const shortName = listing.shortName || (listing.kind === 'core_region' ? '界心方位' : WORLD_DARK_LAW_BY_ID[listing.lawId]?.name || listing.label);
    const msg = `黑市成交！域外劫主「${buyerName}」买走你的「${shortName}」情报，实收 +${gainYi.toFixed(2)} 亿！`;
    seller.log.push(`【${msg}】`);
    sales.push({ listingId: listing.id, buyerName, shortName, gainYi, text: msg });
  }

  return sales;
}

/** 应对造物主降下的预警劫云（真雷劫 vs 假劫云心理博弈） */
export function resolveInvaderTribulation(world, creator, invaderId, response = 'hold') {
  const exp = world.explorers.find((e) => e.id === invaderId && e.status === 'active');
  if (!exp || !exp.pendingTribulation) return { ok: false, reason: '当前无待应对的预警劫云' };

  const trib = exp.pendingTribulation;
  exp.pendingTribulation = null;

  if (trib.isFake) {
    if (response === 'temper') {
      exp.power = Number((exp.power * 1.07).toFixed(3));
      exp.log.push('【看穿假劫云！】你赌定雷云虚张声势、迎雷淬体，反增 7% 战力！');
      return { ok: true, wasFake: true, bonus: true, explorer: exp };
    }
    if (response === 'dodge') {
      advanceLifeStep(world, creator, exp, 0);
      exp.log.push('【被假劫云诈住！】白白耗费一步身法急退，抬头才发现雷云散作虚影！');
      return { ok: true, wasFake: true, bonus: false, explorer: exp };
    }
    exp.log.push('【稳守观望】戒备一息，发现雷云悄然消散，竟是虚惊一场。');
    return { ok: true, wasFake: true, bonus: false, explorer: exp };
  }

  // 真天道雷劫
  if (response === 'dodge') {
    exp.hpPct = Number(Math.max(0.05, exp.hpPct - 0.06).toFixed(3));
    exp.log.push('【及时避劫】耗费一步纵身遁走，仅被余雷擦伤 6% 气血。');
    advanceLifeStep(world, creator, exp, 0);
    return { ok: true, wasFake: false, dmgPct: 0.06, explorer: exp };
  }

  const dmgPct = response === 'temper' ? 0.36 : 0.20;
  exp.hpPct = Number(Math.max(0, exp.hpPct - dmgPct).toFixed(3));
  exp.log.push(
    response === 'temper'
      ? `【赌错遭真雷劈！】竟是实打实的紫霄天劫，狠劈掉 ${Math.round(dmgPct * 100)}% 气血！`
      : `【硬扛天劫】运功硬抗一道紫霄天雷，损血 ${Math.round(dmgPct * 100)}%。`
  );
  if (exp.hpPct <= 0) {
    killExplorerInWorld(world, creator, exp, '遭造物主降下紫霄真天劫活活劈陨');
    return { ok: true, wasFake: false, died: true, dmgPct, explorer: exp };
  }
  return { ok: true, wasFake: false, died: false, dmgPct, explorer: exp };
}
