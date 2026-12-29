/**
 * 造世界核心状态机 v3（worldSim.js）
 *
 * 全面落实 5 大核心重构：
 * 1. 彻底删除「黄金决战窗」与「天道眠盾」，改为直白「4 档封门养界时长 × 5 档精细投入 + 单项稀缺资源加注」：
 *    封门发育期间外人进不来、每推进 1~2 小时本土 3 位护界老祖实时破境成长并写入《创世纪年录》；
 *    界门洞开后随时可闯、可战老祖、可杀上界心天宫；最后 1~2h 进入「末劫闭门冲刺（只出不进）」。
 * 2. 逆天暗法则 100% 剔除仙晶与星砂，纯消耗轮回点 / 器魂精魄 / 近海异料 / 世界本源。
 * 3. 彻底砍掉「青龙/白虎/玄武阵眼」，替换为「5 大特色疆域 + 3 位活生生本土护界老祖（含 1 处假圣地死局诱饵埋伏）」。
 * 4. 降临者彻底告别干瘪数字按钮，转为「48 张高质量异界修仙剧情事件卡」驱动 + 战略直达行动（斩老祖 / 黑市买卖情报 / 撤离 / 杀上界心天宫扫空造物主全部珍贵家当）！
 * 5. 保留严密零空气印钞经济账本、轮回殿周上限封顶、天劫预警真假心理博弈与零 Set 纯 JSON 序列化。
 */

import {
  BALANCE,
  COMBAT_STYLE_BY_ID,
  DEFAULT_HARVEST_AUTHORITY,
  INITIAL_CREATOR_ASSETS,
  DARK_LAW_BY_ID,
  LAW_BY_ID,
  LAW_IDS,
  RESOURCE_KEYS,
  RESOURCE_META,
  RULE_VERSION,
  bundleValueYi,
  scaleBundle,
  addBundles,
  canAfford,
  spendBundle,
  gainBundle,
  formatBundleSummary,
  resolveTierInvest,
  darkLawCost,
  styleForLaw,
} from './laws.js';
import {
  createRng,
  buildFighterSpec,
  runYidaoFight,
  normalizeSlots,
} from './yidaoKernel.js';
import {
  DARK_LAW_LORE,
  WORLD_EVENT_DECK,
  generateLivingWorldContent,
  evolveSealedWorld,
  formatDeathBroadcast,
  formatGuardianKillBroadcast,
  renderEventCard,
  selectExplorerEventCard,
} from './worldLore.js';

export const TRUMP_CARDS = {
  mingtong: { id: 'mingtong', name: '破律明瞳', desc: '看破异象与暗法则线索极快，入界自带半步洞察' },
  revive_lamp: { id: 'revive_lamp', name: '分魂替死灯', desc: '遭遇致命暗法则、天劫或战败时替死保命 1 次' },
  sword_embryo: { id: 'sword_embryo', name: '本命剑胚', desc: '挑战护界老祖与界心化身时斗法战力 +10%' },
  cloak: { id: 'cloak', name: '敛息斗篷', desc: '压低造物主警觉，近半几率躲开天劫锁定且更易撤离' },
  jade_marrow: { id: 'jade_marrow', name: '聚灵玉髓', desc: '本界修为进境 +22%，更快冲至本界绝顶' },
};

export const LOCAL_STAGES = [
  { stage: 0, name: '分神初降', powerMul: 0.62, needXp: 105 },
  { stage: 1, name: '本界筑基', powerMul: 0.74, needXp: 135 },
  { stage: 2, name: '本界金丹', powerMul: 0.86, needXp: 170 },
  { stage: 3, name: '本界元婴', powerMul: 0.98, needXp: 215 },
  { stage: 4, name: '本界化神', powerMul: 1.09, needXp: 265 },
  { stage: 5, name: '本界绝顶', powerMul: 1.19, needXp: 999999 },
];

const WORLD_PREFIX = ['太苍', '玄溟', '赤霄', '青冥', '九幽', '紫薇', '昆仑', '扶桑', '归墟', '太素', '玉京', '沧澜'];
const WORLD_SUFFIX = ['秘界', '仙墟', '古域', '洞天', '道界', '灵洲', '真界', '元庭'];

const MAX_ALERTS = 60;
const MAX_BROADCASTS = 40;
const MAX_STELES = 24;
const MAX_EXP_LOG = 48;

const pushCapped = (arr, item, cap) => {
  arr.push(item);
  if (arr.length > cap) arr.splice(0, arr.length - cap);
};

const addUnique = (arr, val) => {
  if (val && !arr.includes(val)) arr.push(val);
};

const pickFrom = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

/** 确定性独立派生随机流：(world.seed, scopeId, seq) 杜绝并发互污 */
function derivedRng(worldSeed, scopeId, seq) {
  return createRng(`${worldSeed}|${scopeId}|${seq}`);
}

/** 创建超脱造物主档案 */
export function createCreatorProfile(name = '无名超脱者', harvestAuthority = DEFAULT_HARVEST_AUTHORITY) {
  return {
    ruleVersion: RULE_VERSION,
    name,
    daoFruitLevel: 0,
    daoFruitThicknessTotal: 0,
    title: '超脱 · 0 界道果',
    assets: { ...INITIAL_CREATOR_ASSETS },
    harvestAuthority: { ...DEFAULT_HARVEST_AUTHORITY, ...harvestAuthority },
    weeklyKarmaHarvested: 0,
    eraKarmaBank: 0,
    destroyedSteles: [],
    stats: { created: 0, extracted: 0, plundered: 0 },
  };
}

/** 轮回殿周上限折算：严格按 harvestAuthority.weeklyKarmaCap 硬封顶 */
export function harvestEraKarma(creator, eraKarma) {
  const auth = creator.harvestAuthority || DEFAULT_HARVEST_AUTHORITY;
  creator.eraKarmaBank += Math.max(0, Math.round(eraKarma));
  if (!auth.inSeat) return { harvestedPoints: 0, capped: true, reason: '未占轮回殿席位，业力暂存池中' };
  const remainCap = Math.max(0, auth.weeklyKarmaCap - creator.weeklyKarmaHarvested);
  const convert = Math.min(remainCap, creator.eraKarmaBank);
  if (convert > 0) {
    creator.eraKarmaBank -= convert;
    creator.weeklyKarmaHarvested += convert;
    creator.assets.reincarnation += convert;
  }
  return {
    harvestedPoints: convert,
    remainWeeklyCap: Math.max(0, auth.weeklyKarmaCap - creator.weeklyKarmaHarvested),
    bankLeft: creator.eraKarmaBank,
  };
}

/**
 * 造物主开天建界 v3：
 * - 4 档封门养界时长（tier1/quick 6h、tier2/halfday 12h、tier3/fullday 24h、tier4/primordial 36h）
 * - 5 档精细投入（thin/light/standard/heavy/allin）+ extraRareBoost 单项珍贵资源加注
 * - 逆天暗法则 100% 消耗稀缺硬通货（零仙晶零星砂）
 * - 极简化身布防（styleId + 4 招顺序 + 1 手暗藏杀招）+ 1 处假圣地死局诱饵埋伏
 */
export function createWorld(creator, options = {}) {
  const {
    tierId = 'tier1',
    investTierId = null,
    investRatio = null,
    extraRareBoost = null,
    darkLaws = [],
    avatarConfig = {},
    fakeSanctuaryIdx = 1,
    seed = `world-${Date.now()}`,
    name = '',
  } = options;

  const rng = derivedRng(seed, 'init', 0);
  const resolved = resolveTierInvest(tierId, investTierId ?? investRatio ?? 'standard', extraRareBoost);
  const { tier } = resolved;

  const uniqueLaws = [...new Set(darkLaws)].filter((id) => Boolean(DARK_LAW_BY_ID[id])).slice(0, resolved.allowedDarkLaws);

  let lawTotalCost = {};
  for (const id of uniqueLaws) lawTotalCost = addBundles(lawTotalCost, darkLawCost(id, tier.id));
  const totalCost = addBundles(resolved.investCost, lawTotalCost);
  if (!canAfford(creator.assets, totalCost)) {
    return { ok: false, reason: '造物主家底不足以支付本次开界投入与逆天暗法则铭刻费用' };
  }

  spendBundle(creator.assets, totalCost);
  creator.stats.created += 1;

  const evolvedYears = Math.round(tier.yearsRange[0] + rng() * (tier.yearsRange[1] - tier.yearsRange[0]));
  const chosenStyle = avatarConfig.styleId && COMBAT_STYLE_BY_ID[avatarConfig.styleId]
    ? COMBAT_STYLE_BY_ID[avatarConfig.styleId]
    : (avatarConfig.main && LAW_BY_ID[avatarConfig.main] ? styleForLaw(avatarConfig.main) : styleForLaw(pickFrom(LAW_IDS, rng)));
  const mainLaw = avatarConfig.main && LAW_BY_ID[avatarConfig.main] ? avatarConfig.main : chosenStyle.main;
  const avSlots = normalizeSlots(avatarConfig.slots || chosenStyle.defaultSlots, 4);

  const normAvatar = {
    name: avatarConfig.name || `${creator.name} · 界心化身`,
    styleId: chosenStyle.id,
    styleName: chosenStyle.name,
    main: mainLaw,
    slots: avSlots,
    form: avatarConfig.form || chosenStyle.internalForm,
    tactics: Array.isArray(avatarConfig.tactics) && avatarConfig.tactics.length
      ? avatarConfig.tactics.slice(0, 2).map((t) => ({ ...t }))
      : chosenStyle.internalTactics.map((t) => ({ ...t })),
    feintSlot: Number.isInteger(avatarConfig.feintSlot) && avatarConfig.feintSlot >= 0 && avatarConfig.feintSlot < avSlots.length
      ? avatarConfig.feintSlot
      : chosenStyle.defaultFeintSlot,
    feintTell: avatarConfig.feintTell || chosenStyle.defaultFeintTell,
  };

  const prizePoolValueYi = Number(bundleValueYi(resolved.investCost).toFixed(3));
  const lawCostValueYi = Number(bundleValueYi(lawTotalCost).toFixed(3));
  const totalSpentValueYi = Number(bundleValueYi(totalCost).toFixed(3));
  const ticketValueYi = Number((prizePoolValueYi * tier.entryTicketRatio).toFixed(3));
  const rangerTicketValueYi = Number((prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(3));
  const naturalAuraCapYi = Number((prizePoolValueYi * BALANCE.economy.naturalAuraPoolRatio).toFixed(3));

  const lawTelemetry = {};
  for (const id of uniqueLaws) lawTelemetry[id] = { triggered: 0, killed: 0, discovered: 0, countered: 0 };

  // 每铭刻 1 条纯稀缺货逆天暗法则，都会加固本界天道底蕴（+2.2% 护界老祖与界心化身战力！）
  const darkLawPowerBonus = uniqueLaws.length * 0.022;
  const creatorBasePower = Number(
    (tier.baseCreatorPower * (1 + resolved.investTier.nativePowerBonus * 0.7 + darkLawPowerBonus) + creator.daoFruitLevel * 0.02).toFixed(3)
  );

  const world = {
    ruleVersion: RULE_VERSION,
    id: `W-${seed}`,
    seed,
    name: (typeof name === 'string' && name.trim()) ? name.trim().slice(0, 14) : `${pickFrom(WORLD_PREFIX, rng)}${pickFrom(WORLD_SUFFIX, rng)}`,
    creatorName: creator.name,
    tierId: tier.id,
    clockId: tier.clockId,
    tierName: tier.name,
    shortTierName: tier.shortName,
    investTierId: resolved.investTierId,
    investTierName: resolved.investTierName,
    investRatio: resolved.investRatio,
    isLowInvest: resolved.isLowInvest,
    extraRareBoost: resolved.extraRareBoost,
    extraRareValueYi: resolved.extraRareValueYi,
    allowedDarkLaws: resolved.allowedDarkLaws,
    yieldMult: resolved.yieldMult,
    nativeGuardianPowerMul: resolved.nativeGuardianPowerMul,
    nativeGuardianRealmRange: resolved.nativeGuardianRealmRange,
    guardianGrowthSteps: [...tier.guardianGrowthSteps],
    realmCapLabel: resolved.realmCapLabel,
    invaderPowerScale: resolved.invaderPowerScale,
    creatorPower: creatorBasePower,
    eraKarma: resolved.eraKarma,
    daoFruitThickness: resolved.daoFruitThickness,
    daoFruitGain: resolved.daoFruitGain,
    formulaBreakdown: resolved.formulaBreakdown,
    explorerEnergyCap: tier.explorerEnergy,

    // 仙年演化（85% 在封门发育期走完，开界后进入最后 3,000 仙年末劫）
    evolvedYears,
    currentYear: Math.round(evolvedYears * 0.08),
    endgameYearsLeft: 3000,

    // 直白三段时钟：封门发育 (sealHours) → 开放抢夺 (openHours - rushHours) → 末劫闭门只出不进 (rushHours)
    totalHours: tier.totalHours,
    sealHours: tier.sealHours,
    openHours: tier.openHours,
    rushHours: tier.rushHours,
    openEndHour: tier.totalHours - tier.rushHours,
    clockHour: 0,
    phase: 'sealed', // sealed | open | rush | extracted | plundered

    // 经济账本（逐笔闭环，严控零空气印钞）
    prizePool: resolved.investCost,
    prizePoolValueYi,
    lawCost: lawTotalCost,
    lawCostValueYi,
    totalSpentValueYi,
    ticketValueYi,
    rangerTicketValueYi,
    naturalAuraPoolYi: naturalAuraCapYi,
    economyLedger: {
      creatorInvestedYi: prizePoolValueYi,
      creatorLawCostYi: lawCostValueYi,
      depositsCollectedYi: 0,
      naturalAuraCapYi,
      naturalAuraPaidYi: 0,
      forfeitedToCreatorYi: 0,
      forfeitedBurnedYi: 0,
      intelTradedYi: 0,
      intelTaxBurnedYi: 0,
      retreatTollBurnedYi: 0,
      explorersTotalPaidYi: 0,
      explorersTotalGotYi: 0,
    },

    darkLaws: uniqueLaws,
    lawTelemetry,
    avatarConfig: normAvatar,
    avatarHpPct: 1.0,
    coreEmpowerStacks: 0,
    authorityPoints: resolved.initAuthority,
    authorityMax: 4.5,
    interventionsUsed: 0,
    fakeTribUsed: 0,
    fakeSanctuaryIdx: Math.max(0, Math.min(2, Number(fakeSanctuaryIdx ?? 1))),
    fakeSanctuaryDamagePct: 0.14,
    patrolHazardBonus: 0,
    clueHardnessBonus: 0,
    pioneerSoulSeals: 0,

    // 活世界内容：5 大疆域 + 3 大宗门 + 3 位护界老祖 + 动态点名活人的 3 次天道抉择 + 纪年录 + 实况播报
    genesisChoices: [],
    genesisChoicesDone: [],
    regions: [],
    sects: [],
    guardians: [],
    chronicle: [],
    omens: [],
    steles: [],
    intelMarket: [],
    broadcasts: [],
    alerts: [],
    explorers: [],
    result: null,
    creatorActionSeq: 0,
    sealedEvolutionStage: 0,
  };

  generateLivingWorldContent(world, rng);

  const openMsg = `【辟界封门】「${world.name}」开辟成功！封门养界 ${tier.sealHours}h（开放 ${tier.openHours}h），五域山河与三位本土护界老祖已开始演化。`;
  pushCapped(world.alerts, { hour: 0, level: 'info', text: openMsg }, MAX_ALERTS);
  pushCapped(world.broadcasts, { hour: 0, kind: 'genesis', text: openMsg }, MAX_BROADCASTS);

  return { ok: true, world };
}

/** 造物主封门期做出 3 次点名活人的《天道抉择》（即时改写纪年史与老祖实力/收益） */
export function applyGenesisChoice(world, choiceIdx, optionId) {
  if (world.phase !== 'sealed') return { ok: false, reason: '已过封门发育期，天道格局已定' };
  const def = world.genesisChoices[choiceIdx];
  if (!def) return { ok: false, reason: '无效的天道抉择索引' };
  if (world.genesisChoicesDone.some((c) => c.idx === choiceIdx)) return { ok: false, reason: '该天道抉择已落子' };
  const opt = def.options.find((o) => o.id === optionId) || def.options[0];

  if (opt.id === 'smite_prodigy') {
    for (const g of world.guardians) {
      g.finalPowerBase = Number((g.finalPowerBase * 1.09).toFixed(3));
      g.powerBase = Number((g.powerBase * 1.09).toFixed(3));
      g.growthHistory.push(`【天道抉择受益】承接造物主赐下的绝学威势，护界战力暴涨 +9%！`);
    }
  } else if (opt.id === 'corrupt_hound') {
    world.patrolHazardBonus += 0.10;
    world.authorityPoints = Math.min(world.authorityMax, Number((world.authorityPoints + 0.5).toFixed(2)));
  } else if (opt.id === 'allow_preach') {
    world.yieldMult = Number((world.yieldMult + 0.09).toFixed(3));
  } else if (opt.id === 'gain_authority') {
    world.authorityPoints = Math.min(world.authorityMax, Number((world.authorityPoints + 1).toFixed(2)));
  } else if (opt.id === 'miasma_zone') {
    world.clueHardnessBonus += 0.12;
  } else if (opt.id === 'accelerate_era') {
    world.eraKarma = Math.round(world.eraKarma * 1.20);
  } else if (opt.id === 'fake_bait') {
    if (world.sects[0]) world.sects[0].xpBonus = Number((world.sects[0].xpBonus + 0.12).toFixed(2));
  } else if (opt.id === 'iron_wall') {
    world.creatorPower = Number((world.creatorPower * 1.08).toFixed(3));
  } else if (opt.id === 'decoy_core') {
    world.fakeSanctuaryDamagePct = 0.22;
  }

  world.genesisChoicesDone.push({ idx: choiceIdx, optionId: opt.id, name: opt.name });
  const line = `【天道落子】${def.title}：择「${opt.name}」——${opt.desc}。`;
  world.chronicle.push({ hour: world.clockHour, year: world.currentYear, tag: '天道抉择', text: line });
  pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: line }, MAX_ALERTS);
  pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'choice', text: line }, MAX_BROADCASTS);

  return { ok: true, allChosen: world.genesisChoicesDone.length >= world.genesisChoices.length };
}

/** 万界星图公开卡片（严格隐藏暗法则与假圣地，仅透出模糊异象、三大老祖威名与实时战况） */
export function getStarMapCard(world) {
  return {
    id: world.id,
    name: world.name,
    tierName: world.tierName,
    shortTierName: world.shortTierName,
    investTierName: world.investTierName,
    phase: world.phase,
    sealHours: world.sealHours,
    openHours: world.openHours,
    rushHours: world.rushHours,
    evolvedYears: world.evolvedYears,
    endgameYearsLeft: world.endgameYearsLeft,
    realmCapLabel: world.realmCapLabel,
    nativeGuardianRealmRange: world.nativeGuardianRealmRange,
    remainingHours: Math.max(0, Number((world.totalHours - world.clockHour).toFixed(1))),
    canEnter: world.phase === 'open',
    ticketValueYi: world.ticketValueYi,
    prizePoolValueYi: world.prizePoolValueYi,
    prizePoolSummary: formatBundleSummary(world.prizePool),
    omens: world.omens,
    guardiansPreview: world.guardians.map((g) => ({
      idx: g.idx,
      name: g.name,
      sectName: g.sectName,
      sanctuaryName: g.sanctuaryName,
      realmLabel: g.realmLabel,
      defeated: g.defeated,
    })),
    deadCount: world.explorers.filter((e) => e.status === 'dead').length,
    activeCount: world.explorers.filter((e) => e.status === 'active').length,
    guardiansDefeated: world.guardians.filter((g) => g.defeated).length,
    stelesCount: world.steles.length,
    intelListings: world.intelMarket.length,
  };
}

/** 实时多人破界竞速榜 */
export function getRaceBoard(world) {
  return world.explorers
    .map((e) => ({
      id: e.id,
      name: e.name,
      archetype: e.archetype,
      stageName: LOCAL_STAGES[e.stage].name,
      guardiansDefeated: e.guardiansDefeated,
      brokenLawsCount: e.brokenLaws.length,
      status: e.status,
      energyLeft: e.energyLeft,
    }))
    .sort((a, b) => b.guardiansDefeated - a.guardiansDefeated || b.brokenLawsCount - a.brokenLawsCount);
}

/** 从有限自然灵气池划拨特产，严禁空气印钞 */
function drawNaturalAura(world, wantedYi) {
  const avail = Math.max(0, world.naturalAuraPoolYi);
  const actual = Number(Math.min(avail, Math.max(0, wantedYi)).toFixed(3));
  world.naturalAuraPoolYi = Number((avail - actual).toFixed(3));
  world.economyLedger.naturalAuraPaidYi = Number((world.economyLedger.naturalAuraPaidYi + actual).toFixed(3));
  return actual;
}

/** 处理阵亡探索者押金：45% 反哺造物主，55% 天道销毁 */
function settleForfeitedDeposit(world, exp) {
  if (exp.depositSettled) return;
  exp.depositSettled = true;
  const toCreator = Number((exp.ticketPaidYi * BALANCE.economy.forfeitedToCreatorRatio).toFixed(3));
  const burned = Number((exp.ticketPaidYi - toCreator).toFixed(3));
  world.economyLedger.forfeitedToCreatorYi = Number((world.economyLedger.forfeitedToCreatorYi + toCreator).toFixed(3));
  world.economyLedger.forfeitedBurnedYi = Number((world.economyLedger.forfeitedBurnedYi + burned).toFixed(3));
}

/**
 * 推进现实钟：
 * - 封门发育期（0 -> sealHours）：每推进 1~2 小时真实演化 3 位护界老祖境界与《创世纪年录》！
 * - 到达 sealHours：界门洞开，自动放域外人进场！
 * - 到达 totalHours - rushHours：末劫闭门冲刺（只出不进）！
 * - 到达 totalHours：震撼炼界萃取结算！
 */
export function advanceClock(world, creator, deltaHours = 1) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: true, phase: world.phase, settled: true };
  }
  const prevHour = world.clockHour;
  const prevPhase = world.phase;
  world.clockHour = Math.min(world.totalHours, Number((world.clockHour + deltaHours).toFixed(2)));

  // 封门发育阶段演进（即便一次跨过封门期，也把全部发育里程碑与老祖境界完整走完！）
  if (prevPhase === 'sealed') {
    evolveSealedWorld(world, prevHour, world.clockHour);
  }

  if (world.clockHour >= world.totalHours) {
    return settleExtraction(world, creator);
  }

  if (world.clockHour >= world.openEndHour) {
    world.phase = 'rush';
    if (prevPhase === 'sealed') {
      for (let i = 0; i < world.genesisChoices.length; i++) {
        if (!world.genesisChoicesDone.some((c) => c.idx === i)) {
          applyGenesisChoice(world, i, world.genesisChoices[i].options[0].id);
        }
      }
    }
    if (prevPhase !== 'rush') {
      const msg = `【末劫闭门冲刺】最后 ${world.rushHours} 小时界门只出不进！已在界内的域外客须尽快了断恩怨或携宝脱身！`;
      pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: msg }, MAX_ALERTS);
      pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'phase', text: msg }, MAX_BROADCASTS);
    }
  } else if (world.clockHour >= world.sealHours) {
    if (prevPhase === 'sealed') {
      // 补齐未点的天道抉择（先在 sealed 态下执行）
      for (let i = 0; i < world.genesisChoices.length; i++) {
        if (!world.genesisChoicesDone.some((c) => c.idx === i)) {
          applyGenesisChoice(world, i, world.genesisChoices[i].options[0].id);
        }
      }
      world.phase = 'open';
      const gSummary = world.guardians.map((g) => `${g.name}（${g.realmLabel}）`).join('、');
      const msg = `【界门洞开】「${world.name}」历 ${world.sealHours}h 封门发育圆满，三位老祖「${gSummary}」已然坐镇圣地！诸天星图开放准入：${world.realmCapLabel}！`;
      pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: msg }, MAX_ALERTS);
      pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'phase', text: msg }, MAX_BROADCASTS);
    } else {
      world.phase = 'open';
    }
  }

  return { ok: true, phase: world.phase, clockHour: world.clockHour };
}

/** 震撼「炼界萃取」大结算：世界坍缩凝成世界道果、返还全部增值资源 + 45% 押金反哺 + 刻入《永寂界碑》 */
function settleExtraction(world, creator) {
  world.phase = 'extracted';
  for (const exp of world.explorers) {
    if (exp.status === 'active') {
      exp.status = 'annihilated';
      exp.deathReason = '纪元倒计时归零，未能脱身随世界坍缩化作劫灰。';
      settleForfeitedDeposit(world, exp);
      exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
    }
  }

  const returnBundle = scaleBundle(world.prizePool, world.yieldMult);
  // 轮回点本金 1.0x 原额返还，增值增益严格走轮回殿周上限 harvestEraKarma，杜绝无限刷点！
  returnBundle.reincarnation = world.prizePool.reincarnation || 0;
  gainBundle(creator.assets, returnBundle);

  const karmaRes = harvestEraKarma(creator, world.eraKarma);
  const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
  creator.assets.xianjing += Math.round(depositCompYi * 1e8);

  creator.daoFruitLevel += world.daoFruitGain;
  creator.daoFruitThicknessTotal = Number((creator.daoFruitThicknessTotal + world.daoFruitThickness).toFixed(2));
  creator.title = `超脱 · ${creator.daoFruitLevel} 界道果`;
  creator.stats.extracted += 1;

  const grossReturnYi = Number((bundleValueYi(returnBundle) + depositCompYi + karmaRes.harvestedPoints * 0.012).toFixed(3));
  const netProfitYi = Number((grossReturnYi - world.totalSpentValueYi).toFixed(3));

  const fallenList = world.explorers
    .filter((e) => e.status === 'dead' || e.status === 'annihilated')
    .map((e) => ({ name: e.name, stageName: LOCAL_STAGES[e.stage].name, deathReason: e.deathReason }));

  const guardiansFinal = world.guardians.map((g) => ({
    name: g.name,
    sectName: g.sectName,
    sanctuaryName: g.sanctuaryName,
    realmLabel: g.realmLabel,
    defeated: g.defeated,
  }));

  const stele = {
    worldName: world.name,
    tierName: world.tierName,
    investTierName: world.investTierName,
    evolvedYears: world.evolvedYears,
    sealHours: world.sealHours,
    darkLawsCount: world.darkLaws.length,
    guardiansFinal,
    fallenInvaders: fallenList.length,
    fallenList,
    daoFruitAfter: creator.daoFruitLevel,
    daoFruitGain: world.daoFruitGain,
    daoFruitThickness: world.daoFruitThickness,
    netProfitYi,
    eraKarma: world.eraKarma,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    inscription: `「${world.name}」封门 ${world.sealHours}h 历 ${world.evolvedYears.toLocaleString()} 仙年，养出「${guardiansFinal.map((g) => g.title || g.name.split(' · ')[0]).join(' / ')}」，坑杀域外强敌 ${fallenList.length} 人，终坍缩凝就第 ${creator.daoFruitLevel} 界「世界道果」（厚度 ${world.daoFruitThickness} 层）！`,
  };
  creator.destroyedSteles.push(stele);

  const msg = `【炼界萃取大成！】「${world.name}」坍缩凝成世界道果（超脱跃迁 +${world.daoFruitGain} 级 → ${creator.title}）！净利 ${netProfitYi >= 0 ? '+' : ''}${netProfitYi.toFixed(2)} 亿，坑杀域外客 ${fallenList.length} 名，轮回点 +${karmaRes.harvestedPoints}！`;
  pushCapped(world.alerts, { hour: world.totalHours, level: 'success', text: msg }, MAX_ALERTS);
  pushCapped(world.broadcasts, { hour: world.totalHours, kind: 'extract', text: msg }, MAX_BROADCASTS);

  world.result = {
    outcome: 'extracted',
    creatorNetProfitYi: netProfitYi,
    creatorGrossReturnYi: grossReturnYi,
    returnBundle,
    returnSummary: formatBundleSummary(returnBundle),
    depositCompYi,
    eraKarma: world.eraKarma,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    daoFruitLevel: creator.daoFruitLevel,
    daoFruitGain: world.daoFruitGain,
    daoFruitThickness: world.daoFruitThickness,
    guardiansFinal,
    fallenList,
    evolvedYears: world.evolvedYears,
    stele,
  };
  return { ok: true, phase: 'extracted', result: world.result };
}

/** 界心天宫被掀翻结算：把造物主投入催熟池的全部珍贵家当（含轮回点/器魂/近海异料/本源/仙晶）100% 一把扫空！ */
function settlePlunder(world, creator, breaker) {
  world.phase = 'plundered';
  creator.stats.plundered += 1;

  const poolYi = world.prizePoolValueYi;
  const pioneers = world.explorers.filter((e) => e.id !== breaker.id && e.guardiansDefeated > 0);
  const weightOf = (p) => p.guardiansDefeated * (p.status === 'dead' ? 0.5 : 1.0);
  const totalWeight = pioneers.reduce((s, e) => s + weightOf(e), 0);

  const shares = [];
  if (totalWeight === 0) {
    breaker.corePoolShareYi = poolYi;
    shares.push({ id: breaker.id, name: breaker.name, role: '单人掀翻界心天宫（独吞 100%）', shareYi: poolYi });
  } else {
    const breakerShare = Number((poolYi * 0.70).toFixed(3));
    const pioneerPool = Number((poolYi * 0.30).toFixed(3));
    breaker.corePoolShareYi = breakerShare;
    shares.push({ id: breaker.id, name: breaker.name, role: '破界心主功（70%）', shareYi: breakerShare });
    for (const p of pioneers) {
      const part = Number((pioneerPool * (weightOf(p) / totalWeight)).toFixed(3));
      p.pioneerBonusYi = Number(((p.pioneerBonusYi || 0) + part).toFixed(3));
      shares.push({ id: p.id, name: p.name, role: `斩老祖先锋（斩 ${p.guardiansDefeated} 尊）`, shareYi: part });
    }
  }

  const breakerGot = Number((breaker.corePoolShareYi + breaker.lootValueYi + breaker.intelEarnedYi).toFixed(3));
  breaker.rewardYi = breakerGot;
  breaker.netProfitYi = Number((breakerGot - breaker.ticketPaidYi - breaker.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + breakerGot).toFixed(3));

  for (const exp of world.explorers) {
    if (exp.id === breaker.id) continue;
    if (exp.status === 'active') {
      exp.status = 'evacuated_on_collapse';
      const keepLoot = Number((exp.lootValueYi * 0.65).toFixed(3));
      const got = Number((keepLoot + (exp.pioneerBonusYi || 0) + exp.intelEarnedYi).toFixed(3));
      exp.rewardYi = got;
      exp.netProfitYi = Number((got - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + got).toFixed(3));
    } else if (exp.status === 'dead' && exp.pioneerBonusYi > 0) {
      exp.rewardYi = Number(((exp.rewardYi || 0) + exp.pioneerBonusYi).toFixed(3));
      exp.netProfitYi = Number((exp.rewardYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.pioneerBonusYi).toFixed(3));
    } else if (exp.status === 'retreated' && exp.pioneerBonusYi > 0) {
      exp.rewardYi = Number((exp.rewardYi + exp.pioneerBonusYi).toFixed(3));
      exp.netProfitYi = Number((exp.rewardYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.pioneerBonusYi).toFixed(3));
    }
  }

  const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
  creator.assets.xianjing += Math.round(depositCompYi * 1e8);
  const creatorNetYi = Number((depositCompYi - world.totalSpentValueYi).toFixed(3));

  // 震撼抢劫大账单明细：把造物主投入催熟池的 9 种家当逐项列清楚！
  const plunderBreakdown = RESOURCE_KEYS
    .filter((k) => (world.prizePool[k] || 0) > 0)
    .map((k) => ({
      key: k,
      name: RESOURCE_META[k].name,
      rare: RESOURCE_META[k].rare,
      amount: world.prizePool[k],
      formatted: RESOURCE_META[k].fmt(world.prizePool[k]),
    }));

  const msg = `【界心天宫崩碎！】${breaker.name}斩碎守界化身，把造物主投入的全部珍贵家当（总值 ${poolYi.toFixed(2)} 亿：${formatBundleSummary(world.prizePool)}）一把扫空！`;
  pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: msg }, MAX_ALERTS);
  pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'plunder', text: msg }, MAX_BROADCASTS);

  world.result = {
    outcome: 'plundered',
    breakerId: breaker.id,
    breakerName: breaker.name,
    creatorNetProfitYi: creatorNetYi,
    prizePoolLostYi: poolYi,
    plunderedBundle: { ...world.prizePool },
    plunderBreakdown,
    shares,
  };
  return { ok: true, phase: 'plundered', result: world.result };
}

/** 为探索者抽取并挂上当前异界遭遇事件卡 */
export function drawExplorerEvent(world, exp) {
  if (!exp || exp.status !== 'active') return null;
  exp.eventSeq = (exp.eventSeq || 0) + 1;
  const rng = derivedRng(world.seed, `${exp.id}|evt`, exp.eventSeq);
  const rawCard = selectExplorerEventCard(world, exp, rng);
  if (!rawCard) return null;
  addUnique(exp.seenEventIds, rawCard.id);
  const rendered = renderEventCard(rawCard, world, exp);
  exp.currentEvent = rendered;
  return rendered;
}

/** 域外探索者交押金分神降生，立即可抽第一张古风异界剧情事件卡！ */
export function enterWorld(world, spec = {}) {
  if (world.phase === 'sealed') return { ok: false, reason: `世界仍在封门发育期（${world.clockHour}h / ${world.sealHours}h），界门未开` };
  if (world.phase === 'rush') return { ok: false, reason: '末劫闭门冲刺期只出不进，禁止新人入局' };
  if (world.phase !== 'open') return { ok: false, reason: '此界已结束运转' };

  const id = spec.id || `exp_${world.explorers.length + 1}`;
  const rng = derivedRng(world.seed, id, 0);
  const trumps = (Array.isArray(spec.trumps) ? spec.trumps : ['revive_lamp']).filter((t) => TRUMP_CARDS[t]).slice(0, 2);

  const chosenStyle = spec.styleId && COMBAT_STYLE_BY_ID[spec.styleId]
    ? COMBAT_STYLE_BY_ID[spec.styleId]
    : (spec.main && LAW_BY_ID[spec.main] ? styleForLaw(spec.main) : styleForLaw(pickFrom(LAW_IDS, rng)));
  const mainLaw = spec.main && LAW_BY_ID[spec.main] ? spec.main : chosenStyle.main;
  const slots = normalizeSlots(spec.slots || chosenStyle.defaultSlots, 4);
  const entryMode = spec.entryMode || (spec.archetype === 'ranger_broker' ? 'ranger' : 'raider');
  const paidTicketYi = entryMode === 'ranger' ? world.rangerTicketValueYi : world.ticketValueYi;

  const explorer = {
    id,
    name: spec.name || `域外道友${world.explorers.length + 1}`,
    archetype: spec.archetype || 'custom',
    entryMode,
    styleId: chosenStyle.id,
    styleName: chosenStyle.name,
    main: mainLaw,
    slots,
    form: spec.form || chosenStyle.internalForm,
    tactics: Array.isArray(spec.tactics) && spec.tactics.length
      ? spec.tactics.slice(0, 2).map((t) => ({ ...t }))
      : chosenStyle.internalTactics.map((t) => ({ ...t })),
    feintSlot: Number.isInteger(spec.feintSlot) ? spec.feintSlot : -1,
    feintTell: spec.feintTell || 'shield',
    intelligence: Number(spec.intelligence ?? 0.6),
    trumps,
    hasReviveLamp: trumps.includes('revive_lamp'),
    hasCloak: trumps.includes('cloak'),
    hasMingtong: trumps.includes('mingtong'),
    hasSwordEmbryo: trumps.includes('sword_embryo'),
    hasJadeMarrow: trumps.includes('jade_marrow'),

    enteredAtHour: world.clockHour,
    status: 'active',
    actSeq: 0,
    eventSeq: 0,
    steps: 0,
    tideSteps: 0,
    energyLeft: world.explorerEnergyCap,
    act: 1,
    regionIdx: Math.floor(rng() * world.regions.length) % world.regions.length,
    stage: 0,
    xp: 0,
    hpPct: 1.0,
    lifespan: 100,
    sectIdx: -1,
    powerMod: 1.0,
    weiDaoDebuffAccum: 1.0,
    bloodPuppetShield: false,
    usedBurnLifeJump: false,
    lootValueYi: 0,
    treasures: [], // 从护界老祖身上夺得的镇山重宝名录
    intelEarnedYi: 0,
    intelSpentYi: 0,
    pioneerBonusYi: 0,
    corePoolShareYi: 0,
    baitCount: 0,
    kills: 0,
    nativeAllies: 0,
    guardiansDefeated: 0,
    knownLaws: [],
    brokenLaws: [],
    knownFakeSanctuaryIdx: -1, // 提前打探出的假圣地索引！
    postedIntelLaws: [],
    seenEventIds: [],
    currentEvent: null,
    lastOutcomeText: '',
    clueProgress: trumps.includes('mingtong') ? 0.55 : 0,
    threatScore: 0,
    pendingTrib: null,
    tribCount: 0,
    lastTribStep: -99,
    depositSettled: false,
    ticketPaidYi: paidTicketYi,
    rewardYi: 0,
    netProfitYi: -paidTicketYi,
    deathReason: '',
    log: [],
  };

  world.economyLedger.depositsCollectedYi = Number((world.economyLedger.depositsCollectedYi + paidTicketYi).toFixed(3));
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + paidTicketYi).toFixed(3));

  for (const s of world.steles) {
    if (s.lawId && world.darkLaws.includes(s.lawId) && !explorer.knownLaws.includes(s.lawId)) {
      addUnique(explorer.knownLaws, s.lawId);
      if (world.lawTelemetry[s.lawId]) world.lawTelemetry[s.lawId].discovered += 1;
    }
  }

  const startRegion = world.regions[explorer.regionIdx]?.name || '荒原';
  pushCapped(explorer.log, `【分神降临】落脚「${world.name} · ${startRegion}」（精力 ${explorer.energyLeft} 点，读过界门残碑 ${world.steles.length} 座）。`, MAX_EXP_LOG);
  world.explorers.push(explorer);
  drawExplorerEvent(world, explorer);

  if (!explorer.hasCloak) {
    pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: `【域外降临】${explorer.name}（${chosenStyle.name}）跨过界门落入「${startRegion}」。` }, MAX_ALERTS);
  }
  return { ok: true, explorer };
}

/** 真实玩家间情报黑市：游侠/探索者挂牌卖暗法则情报 */
export function postIntelListing(world, explorerId, lawId) {
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者不在界中' };
  if (!exp.knownLaws.includes(lawId)) return { ok: false, reason: '尚未识破该暗法则' };
  if (exp.postedIntelLaws.includes(lawId)) return { ok: false, reason: '已挂牌过该法则情报' };
  const priceYi = Number((world.rangerTicketValueYi * 0.28).toFixed(3));
  exp.postedIntelLaws.push(lawId);
  const listing = {
    id: `intel_${world.intelMarket.length + 1}`,
    sellerId: exp.id,
    sellerName: exp.name,
    lawId,
    lawName: DARK_LAW_BY_ID[lawId]?.name || lawId,
    priceYi,
    buyers: [],
  };
  world.intelMarket.push(listing);
  pushCapped(exp.log, `【黑市挂密】将「${DARK_LAW_BY_ID[lawId].name}」秘闻挂上界碑黑市，标价 ${priceYi.toFixed(2)} 亿等后来者收购。`, MAX_EXP_LOG);
  return { ok: true, listing };
}

/** 真实玩家间情报黑市：后来者真金白银买情报，卖家实收 90%，10% 界碑税销毁！ */
export function buyIntelListing(world, buyerId, listingId = null) {
  const buyer = world.explorers.find((e) => e.id === buyerId);
  if (!buyer || buyer.status !== 'active') return { ok: false, reason: '买家不在界中' };
  const listing = listingId
    ? world.intelMarket.find((l) => l.id === listingId)
    : world.intelMarket.find((l) => l.sellerId !== buyer.id && !buyer.knownLaws.includes(l.lawId) && !l.buyers.includes(buyer.id));
  if (!listing) return { ok: false, reason: '暂无可购新情报' };
  if (listing.sellerId === buyer.id || listing.buyers.includes(buyer.id)) return { ok: false, reason: '不可重复购买' };

  const seller = world.explorers.find((e) => e.id === listing.sellerId);
  const price = listing.priceYi;
  const tax = Number((price * BALANCE.economy.intelTaxRatio).toFixed(3));
  const netToSeller = Number((price - tax).toFixed(3));

  buyer.intelSpentYi = Number((buyer.intelSpentYi + price).toFixed(3));
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + price).toFixed(3));
  world.economyLedger.intelTradedYi = Number((world.economyLedger.intelTradedYi + price).toFixed(3));
  world.economyLedger.intelTaxBurnedYi = Number((world.economyLedger.intelTaxBurnedYi + tax).toFixed(3));
  listing.buyers.push(buyer.id);

  if (seller) {
    seller.intelEarnedYi = Number((seller.intelEarnedYi + netToSeller).toFixed(3));
    if (seller.status === 'retreated' || seller.status === 'evacuated_on_collapse') {
      seller.rewardYi = Number((seller.rewardYi + netToSeller).toFixed(3));
      seller.netProfitYi = Number((seller.rewardYi - seller.ticketPaidYi - seller.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + netToSeller).toFixed(3));
    }
  }

  addUnique(buyer.knownLaws, listing.lawId);
  if (world.lawTelemetry[listing.lawId]) world.lawTelemetry[listing.lawId].discovered += 1;
  pushCapped(buyer.log, `【黑市购密】花 ${price.toFixed(2)} 亿买下${listing.sellerName}的情报，识破「${DARK_LAW_BY_ID[listing.lawId].name}」！`, MAX_EXP_LOG);
  return { ok: true, lawId: listing.lawId, priceYi: price };
}

function killExplorer(world, exp, reason, lawId = null, broadcastOverride = null) {
  if (exp.hasReviveLamp) {
    exp.hasReviveLamp = false;
    exp.hpPct = 0.44;
    exp.lifespan = Math.max(28, exp.lifespan);
    pushCapped(exp.log, `【替死灯保命！】分魂替死灯炸成青烟替你挡下死劫（「${reason}」），险死还生！`, MAX_EXP_LOG);
    if (lawId && world.darkLaws.includes(lawId) && !exp.knownLaws.includes(lawId)) {
      addUnique(exp.knownLaws, lawId);
      if (world.lawTelemetry[lawId]) world.lawTelemetry[lawId].discovered += 1;
    }
    return false;
  }

  exp.status = 'dead';
  exp.hpPct = 0;
  exp.currentEvent = null;
  exp.deathReason = reason;
  settleForfeitedDeposit(world, exp);
  exp.rewardYi = exp.intelEarnedYi;
  exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
  pushCapped(exp.log, `【身死道消】${reason}`, MAX_EXP_LOG);

  if (lawId && world.lawTelemetry[lawId]) world.lawTelemetry[lawId].killed += 1;

  const clueText = lawId && DARK_LAW_BY_ID[lawId]
    ? DARK_LAW_BY_ID[lawId].steleClue
    : `残碑血字：「${exp.name}止步于${LOCAL_STAGES[exp.stage].name}，${reason}」`;
  pushCapped(world.steles, { hour: world.clockHour, explorerName: exp.name, lawId: lawId || null, clue: clueText }, MAX_STELES);

  const bcText = broadcastOverride || formatDeathBroadcast(world, { ...exp, stageName: LOCAL_STAGES[exp.stage].name }, reason, lawId);
  pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'kill', lawId: lawId || null, text: bcText }, MAX_BROADCASTS);
  pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: bcText }, MAX_ALERTS);
  return true;
}

function checkStageAdvance(world, exp) {
  while (exp.stage < LOCAL_STAGES.length - 1 && exp.xp >= LOCAL_STAGES[exp.stage].needXp) {
    exp.xp -= LOCAL_STAGES[exp.stage].needXp;
    exp.stage += 1;
    exp.hpPct = Math.min(1, exp.hpPct + 0.12);
    pushCapped(exp.log, `【破境成功！】本界修为迈入「${LOCAL_STAGES[exp.stage].name}」！`, MAX_EXP_LOG);

    const WD = BALANCE.darkLaws.wei_dao_zong;
    if (world.darkLaws.includes('wei_dao_zong') && exp.sectIdx === 0 && !exp.brokenLaws.includes('wei_dao_zong')) {
      if (exp.stage === 2) {
        pushCapped(exp.log, `【异样端倪】「${world.sects[0].name}」大殿香灰里似飘着洗不掉的铁锈血腥，莫名让人背脊发凉……`, MAX_EXP_LOG);
      } else if (exp.stage >= 3) {
        world.lawTelemetry.wei_dao_zong.triggered += 1;
        exp.powerMod = Number((exp.powerMod * WD.debuffPowerMul).toFixed(4));
        exp.weiDaoDebuffAccum = Number((exp.weiDaoDebuffAccum * WD.debuffPowerMul).toFixed(4));
        const hpCut = exp.stage >= 4 ? WD.stage4HpLoss : WD.stage3HpLoss;
        exp.hpPct -= hpCut;
        pushCapped(exp.log, `【暗法则 · 伪道宗门】「${world.sects[0].name}」护山大阵骤亮血纹，活生生抽走你一大截道基与气血！`, MAX_EXP_LOG);
        if (exp.hpPct <= 0.04) {
          killExplorer(world, exp, `落入「${world.sects[0].name}」活人血祭大阵，道基被抽干献祭`, 'wei_dao_zong');
          return;
        }
      }
    }
  }
}

function computeExplorerPower(world, exp) {
  const stageMul = LOCAL_STAGES[exp.stage].powerMul;
  let p = world.invaderPowerScale * stageMul * exp.powerMod;
  if (exp.hasSwordEmbryo) p *= 1.10;
  if (exp.nativeAllies > 0) {
    const allyBonus = exp.brokenLaws.includes('yin_guo_xue_shui') ? BALANCE.darkLaws.yin_guo_xue_shui.counterAllyPowerAdd : 0.032;
    p *= (1 + Math.min(0.15, exp.nativeAllies * allyBonus));
  }
  if (world.pioneerSoulSeals > 0) {
    p *= (1 + Math.min(0.12, world.pioneerSoulSeals * 0.04));
  }
  return Number(p.toFixed(3));
}

function adaptSlotsForBrokenLaws(exp) {
  let slots = [...exp.slots];
  if (exp.brokenLaws.includes('ni_feng_jie') && (slots[0] === 'law_2' || (exp.main === 'sword' && (slots[0] === 'law_1' || slots[0] === 'break')))) {
    slots[0] = 'guard';
  }
  if (exp.brokenLaws.includes('dao_guo_lv')) {
    slots = slots.length === 5 ? ['guard', 'law_2', 'basic', 'law_1', 'break'] : ['guard', 'law_2', 'basic', 'break'];
  }
  return slots;
}

function updateThreat(exp) {
  exp.threatScore = Number(
    (exp.stage * 16 + exp.guardiansDefeated * 34 + exp.brokenLaws.length * 20 + exp.baitCount * 10 + exp.kills * 12 + (exp.hasCloak ? -20 : 0)).toFixed(1)
  );
}

function recordBattleDarkLawTelemetry(world, exp, fightRes) {
  const seen = [];
  for (const row of fightRes.log || []) {
    if (row.kind === 'dark_law' && row.law && !seen.includes(row.law)) {
      seen.push(row.law);
      if (world.lawTelemetry[row.law]) world.lawTelemetry[row.law].triggered += 1;
    }
  }
}

function findTriggeredBattleLaw(fightRes) {
  for (const row of fightRes.log || []) {
    if (row.kind === 'dark_law' && row.law) return row.law;
  }
  return null;
}

function grantLawBreak(world, exp, targetLaw, skipBurnLife = false) {
  if (!targetLaw || !world.darkLaws.includes(targetLaw) || exp.brokenLaws.includes(targetLaw)) return '';
  addUnique(exp.knownLaws, targetLaw);
  addUnique(exp.brokenLaws, targetLaw);
  if (world.lawTelemetry[targetLaw]) world.lawTelemetry[targetLaw].countered += 1;

  if (targetLaw === 'wei_dao_zong') {
    if (exp.weiDaoDebuffAccum < 1) {
      exp.powerMod = Number((exp.powerMod / exp.weiDaoDebuffAccum).toFixed(4));
      exp.weiDaoDebuffAccum = 1.0;
    }
    exp.powerMod = Number((exp.powerMod * (1 + BALANCE.darkLaws.wei_dao_zong.counterPowerBonus)).toFixed(4));
    exp.bloodPuppetShield = true;
    if (exp.sectIdx === 0) exp.sectIdx = 2;
  } else if (targetLaw === 'zhe_shou_dao' && !skipBurnLife && !exp.usedBurnLifeJump && exp.lifespan > 25) {
    exp.usedBurnLifeJump = true;
    exp.lifespan = Math.max(15, exp.lifespan - BALANCE.darkLaws.zhe_shou_dao.counterBurnLife);
    exp.xp += BALANCE.darkLaws.zhe_shou_dao.counterJumpXp;
  }

  const hl = DARK_LAW_LORE[targetLaw]?.counterHighlight || `悟透「${DARK_LAW_BY_ID[targetLaw].name}」反制绝招！`;
  const msg = `【破律高光 · ${DARK_LAW_BY_ID[targetLaw].counterName}】${hl}`;
  pushCapped(exp.log, msg, MAX_EXP_LOG);
  return msg;
}

/** 造物主释放「真劫云 / 虚晃假劫云」（单人最多 2 次且间隔 ≥3 步，全界假劫云最多 2 次） */
export function castTribulationWarning(world, targetExplorerId = null, isFake = false) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非界门开放期不可施法' };
  if (isFake && world.fakeTribUsed >= 2) return { ok: false, reason: '本界虚晃假劫云已达上限（2次）' };
  const cost = isFake ? 0.75 : 1.0;
  if (world.authorityPoints < cost) return { ok: false, reason: '天道权柄点不足' };

  const eligible = world.explorers.filter(
    (e) => e.status === 'active' && !e.pendingTrib && e.tribCount < 2 && (e.steps - e.lastTribStep >= 3)
  );
  const target = targetExplorerId
    ? eligible.find((e) => e.id === targetExplorerId)
    : eligible.slice().sort((a, b) => b.threatScore - a.threatScore)[0];
  if (!target) return { ok: false, reason: '暂无符合冷却与上限条件的可锁定目标' };

  world.creatorActionSeq += 1;
  const rng = derivedRng(world.seed, 'creator_trib', world.creatorActionSeq);

  world.authorityPoints = Number((world.authorityPoints - cost).toFixed(2));
  world.interventionsUsed += 1;
  if (isFake) world.fakeTribUsed += 1;
  target.tribCount += 1;
  target.lastTribStep = target.steps;

  if (target.hasCloak && rng() < 0.45) {
    pushCapped(target.log, '【敛息斗篷】天上紫黑劫云刚聚便被斗篷隐去气机，自行散开了！', MAX_EXP_LOG);
    return { ok: true, dodged: true, isFake };
  }

  target.pendingTrib = { isFake, issuedAtStep: target.steps };
  pushCapped(target.log, '【天劫压顶！】九霄骤聚紫黑劫云锁定你的头顶！立刻选「散宝避雷 / 躲进山门 / 硬扛淬体」拆招！', MAX_EXP_LOG);
  pushCapped(world.alerts, {
    hour: world.clockHour,
    level: 'info',
    text: isFake
      ? `【虚晃假劫云】消耗 0.75 权柄吓唬${target.name}（余 ${2 - world.fakeTribUsed} 次）！`
      : `【紫霄真劫】消耗 1.0 权柄对${target.name}聚起灭顶真雷！`,
  }, MAX_ALERTS);

  return { ok: true, targetId: target.id, isFake };
}

/** 探索者拆解天劫预警 */
export function resolveTribulation(world, explorerId, response = 'sect_shelter') {
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active' || !exp.pendingTrib) return { ok: false, reason: '无待拆解天劫' };

  const trib = exp.pendingTrib;
  exp.pendingTrib = null;
  exp.actSeq += 1;
  const rng = derivedRng(world.seed, exp.id, exp.actSeq);

  if (response === 'scatter_dodge') {
    const lost = Number((exp.lootValueYi * 0.25).toFixed(3));
    exp.lootValueYi = Number((exp.lootValueYi - lost).toFixed(3));
    world.naturalAuraPoolYi = Number((world.naturalAuraPoolYi + lost * 0.5).toFixed(3));
    const txt = trib.isFake
      ? `【上了造物主的当！】白白撒出 ${lost.toFixed(2)} 亿宝贝挡雷，抬头一看竟是吓唬人的假劫云！`
      : `【散宝避劫】果断丢出 ${lost.toFixed(2)} 亿身外之物替死，毫发无伤躲过紫霄真雷！`;
    exp.lastOutcomeText = txt;
    pushCapped(exp.log, txt, MAX_EXP_LOG);
    return { ok: true, wasFake: trib.isFake, response, outcomeText: txt };
  }

  if (response === 'sect_shelter') {
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    const txt = trib.isFake
      ? '【中了缓兵计！】躲进山门白白耽搁 1 点精力，天上那团乌云居然只是个空架子！'
      : '【躲进山门】耗 1 点精力借护山大阵硬扛，安然躲过造物主紫霄真雷！';
    exp.lastOutcomeText = txt;
    pushCapped(exp.log, txt, MAX_EXP_LOG);
    return { ok: true, wasFake: trib.isFake, response, outcomeText: txt };
  }

  if (trib.isFake) {
    exp.xp += 95;
    exp.powerMod = Number((exp.powerMod * 1.05).toFixed(4));
    const txt = '【识破假劫云 · 借势冲关！】你冷笑一声不闪不避，当场看穿乌云虚实并反吸余威，修为 +95、斗法战力 +5%！';
    exp.lastOutcomeText = txt;
    pushCapped(exp.log, txt, MAX_EXP_LOG);
    checkStageAdvance(world, exp);
    return { ok: true, wasFake: true, response, bonus: true, outcomeText: txt };
  }

  const bloodExtra = (world.darkLaws.includes('yin_guo_xue_shui') && !exp.brokenLaws.includes('yin_guo_xue_shui'))
    ? Math.min(0.32, exp.kills * BALANCE.darkLaws.yin_guo_xue_shui.perKillTribAdd)
    : 0;
  const dmg = 0.34 + rng() * 0.10 + bloodExtra - (exp.stage >= 4 ? 0.08 : 0);
  exp.hpPct -= dmg;
  if (exp.hpPct <= 0.03) {
    const causeLaw = bloodExtra > 0 ? 'yin_guo_xue_shui' : null;
    killExplorer(world, exp, '硬扛造物主紫霄真雷未过，被劈成焦炭', causeLaw);
    return { ok: true, wasFake: false, response, killed: exp.status === 'dead' };
  }
  exp.powerMod = Number((exp.powerMod * 1.08).toFixed(4));
  exp.xp += 75;
  const txt = `【借雷淬体！】硬吃 ${Math.round(dmg * 100)}% 雷伤竟然稳稳站住，肉身借天威淬炼，斗法战力暴涨 +8%！`;
  exp.lastOutcomeText = txt;
  pushCapped(exp.log, txt, MAX_EXP_LOG);
  checkStageAdvance(world, exp);
  return { ok: true, wasFake: false, response, survived: true, outcomeText: txt };
}

/** 造物主天道干预：赐法三大护界老祖 / 紫霄真假劫云 / 界心化身半路截杀 */
export function creatorIntervene(world, kind, targetExplorerId = null, opts = {}) {
  if (kind === 'heaven_trib') return castTribulationWarning(world, targetExplorerId, Boolean(opts.isFake));
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非界门开放期不可干预' };
  if (world.authorityPoints < 1) return { ok: false, reason: '天道权柄点不足' };

  if (kind === 'empower_native') {
    world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
    world.interventionsUsed += 1;
    world.coreEmpowerStacks = Math.min(2, world.coreEmpowerStacks + 1);
    for (const g of world.guardians) if (!g.defeated) g.empowerStacks = Math.min(2, g.empowerStacks + 1);
    const msg = '【天道赐法】健在的本土护界老祖与界心化身同获天威灌顶，护界战力大涨！';
    pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: msg }, MAX_ALERTS);
    pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'buff', text: msg }, MAX_BROADCASTS);
    return { ok: true, kind };
  }

  if (kind === 'avatar_ambush') {
    const active = world.explorers.filter((e) => e.status === 'active');
    const target = active.find((e) => e.id === targetExplorerId) || active.slice().sort((a, b) => b.threatScore - a.threatScore)[0];
    if (!target) return { ok: false, reason: '暂无可截杀的活跃降临者' };

    world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
    world.interventionsUsed += 1;
    world.creatorActionSeq += 1;

    const attackerSpec = buildFighterSpec({
      id: target.id,
      name: target.name,
      styleId: target.styleId,
      main: target.main,
      power: computeExplorerPower(world, target),
      hpPct: target.hpPct,
      slots: adaptSlotsForBrokenLaws(target),
      form: target.form,
      tactics: target.tactics,
      interventions: 2,
      darkLawBreaks: target.brokenLaws,
      baitCount: target.baitCount,
      kills: target.kills,
      startShieldPct: target.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
      isWorldGuard: false,
    });
    const defenderSpec = buildFighterSpec({
      id: 'creator_avatar_ambush',
      name: `${world.avatarConfig.name}（半路截杀）`,
      styleId: world.avatarConfig.styleId,
      main: world.avatarConfig.main,
      power: Number((world.creatorPower * 1.12).toFixed(3)),
      hpPct: world.avatarHpPct,
      slots: world.avatarConfig.slots,
      form: world.avatarConfig.form,
      tactics: world.avatarConfig.tactics,
      feintSlot: world.avatarConfig.feintSlot,
      feintTell: world.avatarConfig.feintTell,
      interventions: 0,
      isWorldGuard: true,
    });

    const res = runYidaoFight({
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|ambush|${target.id}|${world.creatorActionSeq}`,
      autoIntelligenceA: target.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    });
    recordBattleDarkLawTelemetry(world, target, res);

    if (res.winner === 'B') {
      world.avatarHpPct = Math.max(0.75, Math.min(1, res.B.hpPct + 0.15));
      killExplorer(world, target, '半路遭造物主界心化身截杀身陨', findTriggeredBattleLaw(res));
    } else {
      world.avatarHpPct = Math.max(0.66, world.avatarHpPct - 0.16);
      target.hpPct = Math.max(0.24, res.A.hpPct);
      target.xp += 65;
      pushCapped(target.log, '【杀退截杀！】半路硬生生击退造物主界心化身，打得它带伤退回天宫！', MAX_EXP_LOG);
      checkStageAdvance(world, target);
    }
    return { ok: true, kind, targetId: target.id, fight: res };
  }

  return { ok: false, reason: `未知干预：${kind}` };
}

function executeCoreAssault(world, creator, exp) {
  const aliveGuardians = world.guardians.filter((g) => !g.defeated).length;
  const guardianShieldBoost = aliveGuardians === 3 ? 1.54 : aliveGuardians === 2 ? 1.32 : aliveGuardians === 1 ? 1.14 : 1.00;
  const corePower = Number((world.creatorPower * 1.135 * guardianShieldBoost * (1 + world.coreEmpowerStacks * 0.11)).toFixed(3));

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
    styleId: exp.styleId,
    main: exp.main,
    power: computeExplorerPower(world, exp),
    hpPct: exp.hpPct,
    slots: adaptSlotsForBrokenLaws(exp),
    form: exp.form,
    tactics: exp.tactics,
    interventions: 3,
    darkLawBreaks: exp.brokenLaws,
    baitCount: exp.baitCount,
    kills: exp.kills,
    startShieldPct: exp.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
    isWorldGuard: false,
  });

  const defenderSpec = buildFighterSpec({
    id: 'creator_avatar',
    name: world.avatarConfig.name,
    styleId: world.avatarConfig.styleId,
    main: world.avatarConfig.main,
    power: corePower,
    hpPct: world.avatarHpPct,
    slots: world.avatarConfig.slots,
    form: world.avatarConfig.form,
    tactics: world.avatarConfig.tactics,
    feintSlot: world.avatarConfig.feintSlot,
    feintTell: world.avatarConfig.feintTell,
    interventions: 0,
    isWorldGuard: true,
  });

  const res = runYidaoFight({
    specA: attackerSpec,
    specB: defenderSpec,
    seed: `${world.seed}|core|${exp.id}|${exp.actSeq}`,
    autoIntelligenceA: exp.intelligence,
    darkLaws: world.darkLaws,
    tieBreak: 'defender',
    keepLog: true,
  });
  recordBattleDarkLawTelemetry(world, exp, res);

  if (res.winner === 'A') {
    exp.status = 'broke_core';
    exp.currentEvent = null;
    exp.hpPct = Math.max(0.05, res.A.hpPct);
    pushCapped(exp.log, `【掀翻界心天宫！】激战 ${res.rounds} 合斩碎「${world.avatarConfig.name}」，把造物主投入的全部珍贵家当一把扫空！`, MAX_EXP_LOG);
    settlePlunder(world, creator, exp);
  } else {
    world.avatarHpPct = Math.max(0.74, Math.min(1, res.B.hpPct + 0.18));
    killExplorer(world, exp, `杀上界心天宫败于「${world.avatarConfig.name}」手下`, findTriggeredBattleLaw(res));
  }
  return res;
}

/** 获取当前幕次情境提示 */
export function getActScriptContext(world, exp) {
  if (!exp) return null;
  const aliveGuardians = world.guardians.filter((g) => !g.defeated).length;
  const curRegion = world.regions[exp.regionIdx % world.regions.length] || world.regions[0];
  const raceLeader = getRaceBoard(world)[0];
  if (exp.act === 1) {
    return {
      act: 1,
      title: `第一幕 · 初入「${curRegion.name}」`,
      atmosphere: `脚下是${curRegion.terrain}，${curRegion.ecology} 界门残碑已有 ${world.steles.length} 座血字，黑市挂密 ${world.intelMarket.length} 条。`,
      hints: [
        '留意异界事件里的异常细节（发苦的药烟、倒悬断剑、白发小二、香炉碎玉），绝不轻信表面甜头！',
        world.intelMarket.length > 0 ? '界碑黑市已有游侠出售暗法则秘闻，花点小钱能救一条命。' : '多查线索与残碑，摸清规矩后再冲击三大老祖圣地。',
      ],
    };
  }
  if (exp.act === 2) {
    return {
      act: 2,
      title: `第二幕 · 破局「${curRegion.name}」`,
      atmosphere: `已识破 ${exp.knownLaws.length} 条暗法则、学会 ${exp.brokenLaws.length} 门反利用绝招；三位本土护界老祖已察觉外客行踪。`,
      hints: [
        exp.knownLaws.some((id) => !exp.brokenLaws.includes(id))
          ? '手头已有暗法则线索！继续推事件即可触发「破律反杀」高光事件学会反利用绝招！'
          : '也可随时直扑三大圣地斩杀/智取护界老祖夺镇山重宝，或见好就收带奇珍撤离。',
        exp.pendingTrib ? '警报：九霄劫云压顶！请先决定散宝、躲进山门还是硬扛淬体！' : `剩余精力 ${exp.energyLeft} 点。`,
      ],
    };
  }
  return {
    act: 3,
    title: '第三幕 · 斩老祖，杀上界心天宫！',
    atmosphere: `三大护界老祖尚存 ${aliveGuardians}/3 尊，先锋魂印 ${world.pioneerSoulSeals} 道${raceLeader ? `；当前领先者「${raceLeader.name}」已斩 ${raceLeader.guardiansDefeated} 位老祖` : ''}！`,
    hints: [
      aliveGuardians > 0
        ? `每斩一位护界老祖，界心天宫护佑便大幅崩塌，还能夺得老祖镇山重宝！`
        : '三位护界老祖已全灭！界心天宫门户大开，此刻杀上去赢了就能把造物主全套珍贵家当一把扫空！',
      exp.knownFakeSanctuaryIdx >= 0
        ? `已探明「${world.guardians[exp.knownFakeSanctuaryIdx].sanctuaryName}」是假圣地死局，上门可直接反阴老祖！`
        : '上门挑战未知圣地前若不放心，可勾选「先打探虚实」防假圣地死局埋伏！',
    ],
  };
}

/**
 * 核心事件卡抉择结算：消耗 1 点精力，真实按玩家选的剧情选项结算结果，并自动派发下一张异界事件卡！
 */
export function resolveExplorerEvent(world, creator, explorerId, choiceId = null) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };
  if (exp.pendingTrib) return { ok: false, reason: '头顶劫云压顶，请先拆解天劫预警' };

  if (exp.energyLeft <= 0) {
    return stepExplorer(world, creator, explorerId, { type: exp.entryMode === 'ranger' ? 'extract_retreat' : 'assault_core' });
  }

  if (!exp.currentEvent) drawExplorerEvent(world, exp);
  const evView = exp.currentEvent;
  const rawCard = WORLD_EVENT_DECK.find((c) => c.id === evView?.id);
  if (!rawCard) return { ok: false, reason: '当前无待处理事件卡' };

  const choice = rawCard.choices.find((c) => c.id === choiceId) || rawCard.choices[0];
  const eff = choice.effect || {};

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = exp.steps <= 3 ? 1 : exp.steps <= 9 ? 2 : 3;

  const rng = derivedRng(world.seed, exp.id, exp.actSeq);
  const yearStep = 90 + Math.floor(rng() * 70);
  world.currentYear += yearStep;
  world.endgameYearsLeft = Math.max(0, world.endgameYearsLeft - yearStep);

  const notes = [];

  // 绝灵潮周期判定（事件卡中涉及赶路/探险/激战）
  exp.tideSteps += 1;
  const JL = BALANCE.darkLaws.jue_ling_chao;
  if (world.darkLaws.includes('jue_ling_chao') && exp.tideSteps % JL.everySteps === 0 && !exp.brokenLaws.includes('jue_ling_chao')) {
    world.lawTelemetry.jue_ling_chao.triggered += 1;
    exp.hpPct = Math.max(0.08, exp.hpPct - JL.exploreHpLoss);
    notes.push(`恰逢天地灵潮骤退，气海一震损了 ${Math.round(JL.exploreHpLoss * 100)}% 血！`);
  }

  const sect = exp.sectIdx >= 0 ? world.sects[exp.sectIdx] : null;
  const sectMul = sect ? (sect.isFakeBloodAltar && exp.stage >= 2 ? 1.15 : sect.xpBonus) : 1.0;
  const jadeMul = exp.hasJadeMarrow ? 1.22 : 1.0;

  // ① 基础修为 / 闭关效果
  if (eff.xp) {
    const gain = Math.round(eff.xp * (0.65 + 0.35 * sectMul) * jadeMul);
    exp.xp += gain;
    notes.push(`修为进境 +${gain}`);
  }

  if (eff.cultivateHard || eff.cultivateSteady) {
    const hardMode = Boolean(eff.cultivateHard);
    let xpGain = (hardMode ? 94 : 70) * sectMul * jadeMul;
    let lifeCost = hardMode ? 12 : 7;
    const hasZheShou = world.darkLaws.includes('zhe_shou_dao');
    if (hasZheShou) {
      if (exp.brokenLaws.includes('zhe_shou_dao')) {
        xpGain *= 1.38;
        lifeCost = 5;
        notes.push('借枯泉洗衰安然苦修，进境神速！');
      } else {
        world.lawTelemetry.zhe_shou_dao.triggered += 1;
        xpGain *= BALANCE.darkLaws.zhe_shou_dao.cultXpMul;
        lifeCost *= BALANCE.darkLaws.zhe_shou_dao.cultLifeMul;
        notes.push('【异变暗律！】修炼快得吓人，可一摸鬓角竟骤生满头白发，寿元狂烧三倍！');
      }
    }
    exp.xp += Math.round(xpGain);
    exp.lifespan -= lifeCost;
    if (exp.lifespan <= 0) {
      killExplorer(world, exp, '贪恋速成闭死关，出关刹那寿元尽枯坐化', hasZheShou ? 'zhe_shou_dao' : null);
      return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
    }
  }

  // ② 拜宗 / 叛离血炉宗
  if (Number.isInteger(eff.joinSect)) {
    exp.sectIdx = eff.joinSect;
    const s = world.sects[eff.joinSect];
    notes.push(`正式拜入「${s.name}」（${s.rank}）！`);
    if (eff.joinSect === 2 && world.darkLaws.includes('wei_dao_zong') && !exp.knownLaws.includes('wei_dao_zong')) {
      addUnique(exp.knownLaws, 'wei_dao_zong');
      world.lawTelemetry.wei_dao_zong.discovered += 1;
      notes.push(`残灯老道低声相告：「千万提防「${world.sects[0].name}」，那座大殿底下是抽人道基的活血炉！」（已识破「伪道宗门」！）`);
    }
  }
  if (eff.leaveTopSect && exp.sectIdx === 0) {
    exp.sectIdx = 2;
    notes.push('果断斩断伪宗牵连，转投荒原旧道脉！');
  }

  // ③ 各类暗法则陷阱触发
  if (eff.triggerPillTrap) {
    if (world.darkLaws.includes('ni_dan_du') && !exp.brokenLaws.includes('ni_dan_du')) {
      world.lawTelemetry.ni_dan_du.triggered += 1;
      exp.hpPct -= 0.34 * BALANCE.darkLaws.ni_dan_du.reverseMul;
      notes.push('【惨踩暗坑！】丹药刚下肚竟化黑炎灼心，狂呕黑血！');
      if (exp.hpPct <= 0.02) {
        killExplorer(world, exp, '误吞回春仙丹触发逆丹毒，五脏焚毁暴毙', 'ni_dan_du');
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
      if (!exp.knownLaws.includes('ni_dan_du')) {
        addUnique(exp.knownLaws, 'ni_dan_du');
        world.lawTelemetry.ni_dan_du.discovered += 1;
        notes.push('险死还生间你终于看破——此界丹药有毒（识破「逆丹毒」）！');
      }
    } else {
      exp.hpPct = Math.min(1, exp.hpPct + 0.25);
      notes.push('药力温和化开，气血稳复。');
    }
  }

  if (eff.triggerBladeTrap) {
    if (world.darkLaws.includes('ni_feng_jie') && !exp.brokenLaws.includes('ni_feng_jie')) {
      world.lawTelemetry.ni_feng_jie.triggered += 1;
      exp.hpPct -= BALANCE.darkLaws.ni_feng_jie.recoilPct;
      notes.push(`【惨踩暗坑！】抢出的重锋竟遭天穹断剑倒卷反斩，自损 ${Math.round(BALANCE.darkLaws.ni_feng_jie.recoilPct * 100)}% 血！`);
      if (exp.hpPct <= 0.02) {
        killExplorer(world, exp, '抢先出重剑遭逆锋劫倒卷反斩身陨', 'ni_feng_jie');
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
      if (!exp.knownLaws.includes('ni_feng_jie')) {
        addUnique(exp.knownLaws, 'ni_feng_jie');
        world.lawTelemetry.ni_feng_jie.discovered += 1;
      }
    } else {
      notes.push('一击逼退拦路剑奴，顺势涨了一截杀意！');
    }
  }

  if (eff.triggerLifeTrap) {
    const hasZhe = world.darkLaws.includes('zhe_shou_dao');
    if (hasZhe && !exp.brokenLaws.includes('zhe_shou_dao')) {
      world.lawTelemetry.zhe_shou_dao.triggered += 1;
      exp.lifespan -= 34;
      notes.push('【惨踩暗坑！】修为飞涨之际满头黑发寸寸变雪，平白狂折 34 年寿元！');
      if (exp.lifespan <= 0) {
        killExplorer(world, exp, '贪恋速成强冲死关，寿元枯竭坐化洞中', 'zhe_shou_dao');
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
      if (!exp.knownLaws.includes('zhe_shou_dao')) {
        addUnique(exp.knownLaws, 'zhe_shou_dao');
        world.lawTelemetry.zhe_shou_dao.discovered += 1;
      }
    } else {
      exp.lifespan -= 8;
      notes.push('静心悟道收效不俗！');
    }
  }

  if (eff.triggerBloodAltarTrap) {
    if (world.darkLaws.includes('wei_dao_zong') && !exp.brokenLaws.includes('wei_dao_zong')) {
      world.lawTelemetry.wei_dao_zong.triggered += 1;
      exp.powerMod = Number((exp.powerMod * BALANCE.darkLaws.wei_dao_zong.debuffPowerMul).toFixed(4));
      exp.weiDaoDebuffAccum = Number((exp.weiDaoDebuffAccum * BALANCE.darkLaws.wei_dao_zong.debuffPowerMul).toFixed(4));
      exp.hpPct -= BALANCE.darkLaws.wei_dao_zong.stage3HpLoss;
      notes.push('【惨踩暗坑！】长老狰狞大笑催动血炉大阵，硬生生抽走你三成多气血与一成道基！');
      if (exp.hpPct <= 0.03) {
        killExplorer(world, exp, '轻信伪道长老护法，被血祭大阵抽干而死', 'wei_dao_zong');
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
      if (!exp.knownLaws.includes('wei_dao_zong')) {
        addUnique(exp.knownLaws, 'wei_dao_zong');
        world.lawTelemetry.wei_dao_zong.discovered += 1;
      }
    } else {
      exp.xp += 60;
      notes.push('长老诚心指点，修为大进！');
    }
  }

  // ④ 诱饵古宝 / 滥杀土著 / 结交盟友
  if (eff.takeBait) {
    exp.baitCount += 1;
    exp.powerMod = Number((exp.powerMod * 1.02).toFixed(4));
    if (world.darkLaws.includes('tan_lan_mi_wu') && !exp.brokenLaws.includes('tan_lan_mi_wu')) {
      world.lawTelemetry.tan_lan_mi_wu.triggered += 1;
      notes.push(`收下一件光芒刺眼的无主古宝（累计 ${exp.baitCount} 件），丝丝金雾悄然缠上神魂……`);
    } else {
      notes.push('顺手收下一件无主古宝，分量沉甸甸！');
    }
  }
  if (eff.clearBait) {
    exp.baitCount = 0;
  }

  if (eff.killNative) {
    exp.kills += 1;
    if (world.darkLaws.includes('yin_guo_xue_shui') && !exp.brokenLaws.includes('yin_guo_xue_shui')) {
      world.lawTelemetry.yin_guo_xue_shui.triggered += 1;
      world.authorityPoints = Math.min(world.authorityMax, Number((world.authorityPoints + 1).toFixed(2)));
      notes.push('你一掌震杀本界土著！头顶因果红线骤亮，天穹传来沉闷丧鼓声……');
      const bc = `【因果血税充能！】域外恶客「${exp.name}」在界内滥杀土著，平白为你送上 +1 点天道权柄，且他自身承伤与雷劫伤大幅飙升！`;
      pushCapped(world.alerts, { hour: world.clockHour, level: 'success', text: bc }, MAX_ALERTS);
      pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'tax', text: bc }, MAX_BROADCASTS);
    } else {
      notes.push('手起刀落斩杀拦路土著，搜刮干干净净。');
    }
  }

  if (eff.ally) {
    exp.nativeAllies += eff.ally;
    notes.push(`赢得 ${eff.ally} 位本界奇才好感结为同盟（助战战力提升）！`);
  }

  // ⑤ 特产采获 / 血量 / 寿元 / 战力 / 传送阵赌命 / 巡界暗险
  if (eff.lootMul) {
    const rangerBoost = exp.entryMode === 'ranger' ? 1.55 : 1.05;
    const got = drawNaturalAura(world, world.rangerTicketValueYi * eff.lootMul * rangerBoost * (0.88 + rng() * 0.28));
    exp.lootValueYi = Number((exp.lootValueYi + got).toFixed(3));
    if (got > 0) notes.push(`收入异界奇珍 ${got.toFixed(2)} 亿！`);
  }
  if (eff.hpDelta) {
    exp.hpPct = Math.min(1, exp.hpPct + eff.hpDelta);
    if (eff.hpDelta > 0) notes.push(`气血回复 ${Math.round(eff.hpDelta * 100)}%`);
    else notes.push(`负伤失血 ${Math.round(-eff.hpDelta * 100)}%`);
    if (exp.hpPct <= 0.03) {
      killExplorer(world, exp, '异界险境力战重伤不治陨落', null);
      return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
    }
  }
  if (eff.lifespanDelta) exp.lifespan = Math.min(120, exp.lifespan + eff.lifespanDelta);
  if (eff.powerDelta) {
    const cappedDelta = Math.min(0.025, eff.powerDelta * 0.65);
    exp.powerMod = Math.min(1.18, Number((exp.powerMod * (1 + cappedDelta)).toFixed(4)));
    notes.push(`斗法根基精进 +${Math.round(eff.powerDelta * 100)}%！`);
  }

  if (eff.gamblePortal) {
    if (rng() < 0.65) {
      const got = drawNaturalAura(world, world.rangerTicketValueYi * 0.42);
      exp.lootValueYi = Number((exp.lootValueYi + got).toFixed(3));
      exp.xp += 95;
      notes.push(`大运降临！直接落进上古外宝库，狂卷 ${got.toFixed(2)} 亿奇珍与 +95 修为！`);
    } else {
      exp.hpPct -= 0.24;
      notes.push('传送阵咔嚓崩裂！遭空间乱流绞伤 24% 气血才狼狈滚了出来！');
      if (exp.hpPct <= 0.03) {
        killExplorer(world, exp, '强闯残破古传送阵被空间乱流绞杀', null);
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
    }
  }

  if (eff.patrolRisk) {
    const pProb = Math.max(0.08, eff.patrolRisk + world.patrolHazardBonus - (exp.hasCloak ? 0.05 : 0));
    if (exp.steps >= 3 && rng() < pProb) {
      const dmg = 0.20 + rng() * 0.14;
      exp.hpPct -= dmg;
      if (exp.hpPct <= 0.04) {
        killExplorer(world, exp, '行踪败露遭圣地巡界执法卫围杀陨落', null);
        return { ok: true, explorer: exp, died: true, outcomeText: notes.join(' ') };
      }
      notes.push(`【巡界拦截！】遭圣地巡山守卫突袭，强行突围损血 ${Math.round(dmg * 100)}%！`);
    }
  }

  // ⑥ 识破暗法则 / 破律反杀高光 / 探明假圣地！
  if (eff.discoverLaw && world.darkLaws.includes(eff.discoverLaw)) {
    if (!exp.knownLaws.includes(eff.discoverLaw)) {
      addUnique(exp.knownLaws, eff.discoverLaw);
      if (world.lawTelemetry[eff.discoverLaw]) world.lawTelemetry[eff.discoverLaw].discovered += 1;
      notes.push(`【识破暗法则！】抽丝剥茧查明本界隐藏铁律——「${DARK_LAW_BY_ID[eff.discoverLaw].name}」！`);
      if (!exp.hasCloak) {
        pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: `【暗律泄密】${exp.name}看穿了你的「${DARK_LAW_BY_ID[eff.discoverLaw].name}」！` }, MAX_ALERTS);
      }
    }
  }

  if (eff.breakLaw && world.darkLaws.includes(eff.breakLaw)) {
    notes.push(grantLawBreak(world, exp, eff.breakLaw, false));
  }
  if (eff.breakLawNoBurn && world.darkLaws.includes(eff.breakLawNoBurn)) {
    notes.push(grantLawBreak(world, exp, eff.breakLawNoBurn, true));
  }

  if (eff.smartBreakOrClue) {
    const unBroken = world.darkLaws.filter((id) => exp.knownLaws.includes(id) && !exp.brokenLaws.includes(id));
    if (unBroken.length > 0) {
      notes.push(grantLawBreak(world, exp, unBroken[0], false));
    } else {
      eff.clueBoost = (eff.clueBoost || 0) + 0.85;
    }
  }

  if (eff.clueBoost) {
    const unknown = world.darkLaws.filter((id) => !exp.knownLaws.includes(id));
    if (unknown.length > 0) {
      const bonus = (exp.hasMingtong ? 0.30 : 0) + (exp.sectIdx === 2 ? 0.16 : 0) - world.clueHardnessBonus;
      exp.clueProgress += Math.max(0.28, eff.clueBoost + bonus);
      if (exp.clueProgress >= 0.85) {
        exp.clueProgress = 0;
        const found = pickFrom(unknown, rng);
        addUnique(exp.knownLaws, found);
        if (world.lawTelemetry[found]) world.lawTelemetry[found].discovered += 1;
        notes.push(`【识破暗法则！】豁然贯通，查明本界隐藏暗法则——「${DARK_LAW_BY_ID[found].name}」！`);
        if (!exp.hasCloak) {
          pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: `【暗律泄密】${exp.name}识破了「${DARK_LAW_BY_ID[found].name}」！` }, MAX_ALERTS);
        }
      } else {
        notes.push('收集到关键蛛丝马迹，离识破本界暗律只差临门一脚！');
      }
    }
  }

  if (eff.revealFakeSanctuary) {
    exp.knownFakeSanctuaryIdx = world.fakeSanctuaryIdx;
    const fg = world.guardians[world.fakeSanctuaryIdx];
    notes.push(`【打探成功！】探明「${fg.sanctuaryName}（${fg.name}）」正是造物主暗设的假圣地死局！日后上门可反手倒阴他！`);
  }

  // 跨疆域移动（让下一张事件卡呈现五域不同风物！）
  exp.regionIdx = (exp.regionIdx + 1) % world.regions.length;

  checkStageAdvance(world, exp);
  updateThreat(exp);

  const outcomeText = `【${evView.title} · ${choice.label}】${notes.filter(Boolean).join(' ')}`;
  exp.lastOutcomeText = outcomeText;
  pushCapped(exp.log, outcomeText, MAX_EXP_LOG);

  // 若仍存活且有精力，立即派发下一张古风事件卡
  if (exp.status === 'active' && exp.energyLeft > 0) {
    drawExplorerEvent(world, exp);
  } else {
    exp.currentEvent = null;
  }

  return { ok: true, explorer: exp, outcomeText, nextEvent: exp.currentEvent, actContext: getActScriptContext(world, exp) };
}

/**
 * 探索者统一行动入口（事件抉择 + 战略直达：挑战护界老祖 / 撤离 / 杀上界心天宫 / 兼容辅助动作）
 */
export function stepExplorer(world, creator, explorerId, action = { type: 'event_choice' }) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };

  if (exp.pendingTrib) {
    return resolveTribulation(world, explorerId, action.tribResponse || 'sect_shelter');
  }

  if (action.type === 'event_choice') {
    return resolveExplorerEvent(world, creator, explorerId, action.choiceId || null);
  }

  if (exp.energyLeft <= 0 && action.type !== 'extract_retreat' && action.type !== 'assault_core') {
    action = { type: exp.entryMode === 'ranger' ? 'extract_retreat' : 'assault_core' };
  }

  // 战略直达 1：见好就收携宝撤离
  if (action.type === 'extract_retreat') {
    exp.actSeq += 1;
    const rng = derivedRng(world.seed, exp.id, exp.actSeq);
    if (exp.steps <= 1) {
      exp.status = 'retreated';
      exp.currentEvent = null;
      const refund = Number((exp.ticketPaidYi * 0.80).toFixed(3));
      exp.rewardYi = refund;
      exp.netProfitYi = Number((refund - exp.ticketPaidYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + refund).toFixed(3));
      return { ok: true, explorer: exp };
    }

    const failProb = Math.min(0.32, Math.max(0.12, 0.145 + (1 - exp.hpPct) * 0.24 + world.patrolHazardBonus * 0.45 - (exp.hasCloak ? 0.04 : 0)));
    if (rng() < failProb) {
      if (rng() < 0.45 && exp.hpPct < 0.72) {
        killExplorer(world, exp, '携宝强闯界门遭罡风与护界执法卫截杀陨落', null);
        return { ok: true, explorer: exp };
      }
      world.naturalAuraPoolYi = Number((world.naturalAuraPoolYi + exp.lootValueYi * 0.6).toFixed(3));
      exp.lootValueYi = 0;
      exp.status = 'retreated';
      exp.currentEvent = null;
      exp.rewardYi = exp.intelEarnedYi;
      exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
      pushCapped(exp.log, '【狼狈逃命】界门突围遭巡界守卫截击，无奈丢光全部奇珍才保住小命！', MAX_EXP_LOG);
      return { ok: true, explorer: exp, retreatIntercepted: true };
    }

    exp.status = 'retreated';
    exp.currentEvent = null;
    const toll = Number((exp.lootValueYi * BALANCE.economy.retreatTollRatio).toFixed(3));
    const keptLoot = Number((exp.lootValueYi - toll).toFixed(3));
    world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + toll).toFixed(3));
    const totalGot = Number((keptLoot + exp.intelEarnedYi).toFixed(3));
    exp.rewardYi = totalGot;
    exp.netProfitYi = Number((totalGot - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
    world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + totalGot).toFixed(3));
    pushCapped(exp.log, `【满载脱身！】过界折损 ${toll.toFixed(2)} 亿，安全带回 ${totalGot.toFixed(2)} 亿（净盈亏 ${exp.netProfitYi >= 0 ? '+' : ''}${exp.netProfitYi.toFixed(2)} 亿）！`, MAX_EXP_LOG);
    return { ok: true, explorer: exp };
  }

  // 战略直达 2：上门斩杀/智取本土护界老祖（兼容旧别名 assault_node）
  if (action.type === 'assault_guardian' || action.type === 'assault_node') {
    const aliveGuardians = world.guardians.filter((g) => !g.defeated);
    if (aliveGuardians.length === 0) return { ok: false, reason: '三位护界老祖已全数伏诛，请直杀界心天宫！' };
    const targetIdx = action.guardianIdx ?? action.nodeIdx;
    const g = aliveGuardians.find((x) => x.idx === targetIdx) || aliveGuardians[0];

    exp.actSeq += 1;
    exp.steps += 1;
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    exp.act = exp.steps <= 3 ? 1 : exp.steps <= 9 ? 2 : 3;

    const rng = derivedRng(world.seed, exp.id, exp.actSeq);
    const yearStep = 85 + Math.floor(rng() * 65);
    world.currentYear += yearStep;
    world.endgameYearsLeft = Math.max(0, world.endgameYearsLeft - yearStep);

    exp.tideSteps += 1;
    const JL = BALANCE.darkLaws.jue_ling_chao;
    if (world.darkLaws.includes('jue_ling_chao') && exp.tideSteps % JL.everySteps === 0 && !exp.brokenLaws.includes('jue_ling_chao')) {
      world.lawTelemetry.jue_ling_chao.triggered += 1;
      exp.hpPct = Math.max(0.08, exp.hpPct - JL.exploreHpLoss);
      pushCapped(exp.log, `【暗法则 · 绝灵潮】赶赴圣地途中灵潮骤退，先损 ${Math.round(JL.exploreHpLoss * 100)}% 血。`, MAX_EXP_LOG);
    }

    let guardStartHpPct = 1.0;
    let fakeCountered = false;
    let fakeHit = false;
    if (action.scoutFirst && exp.energyLeft > 0) {
      exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    }
    if (g.isFakeSanctuary && !g.ambushTriggered) {
      g.ambushTriggered = true;
      const canSeeThrough =
        exp.knownFakeSanctuaryIdx === g.idx ||
        exp.knownLaws.length >= 1 ||
        exp.guardiansDefeated >= 1 ||
        Boolean(action.scoutFirst);
      if (canSeeThrough) {
        fakeCountered = true;
        guardStartHpPct = 0.90;
        pushCapped(exp.log, `【反阴老祖！】提前识破「${g.sanctuaryName}」是假圣地死局，反手引爆伏阵先炸掉「${g.name}」10% 气血！`, MAX_EXP_LOG);
      } else {
        fakeHit = true;
        exp.hpPct = Math.max(0.15, exp.hpPct - world.fakeSanctuaryDamagePct);
        pushCapped(exp.log, `【中了假圣地死局！】没打听虚实莽撞闯入「${g.sanctuaryName}」，进门先吃 ${Math.round(world.fakeSanctuaryDamagePct * 100)}% 埋伏重创！`, MAX_EXP_LOG);
      }
    }

    const attackerSpec = buildFighterSpec({
      id: exp.id,
      name: exp.name,
      styleId: exp.styleId,
      main: exp.main,
      power: computeExplorerPower(world, exp),
      hpPct: exp.hpPct,
      slots: adaptSlotsForBrokenLaws(exp),
      form: exp.form,
      tactics: exp.tactics,
      interventions: 3,
      darkLawBreaks: exp.brokenLaws,
      baitCount: exp.baitCount,
      kills: exp.kills,
      startShieldPct: exp.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
      isWorldGuard: false,
    });
    const defenderSpec = buildFighterSpec({
      id: g.id,
      name: `${g.name}（${g.realmLabel}）`,
      styleId: g.styleId,
      main: g.law,
      power: Number((g.powerBase * (1 + g.empowerStacks * 0.13)).toFixed(3)),
      hpPct: guardStartHpPct,
      slots: g.slots,
      form: g.form,
      tactics: g.tactics,
      feintSlot: g.feintSlot,
      feintTell: g.feintTell,
      interventions: 0,
      isWorldGuard: true,
    });

    const res = runYidaoFight({
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|guardian${g.idx}|${exp.id}|${exp.actSeq}`,
      autoIntelligenceA: exp.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    });
    recordBattleDarkLawTelemetry(world, exp, res);

    if (res.winner === 'A') {
      g.defeated = true;
      g.defeatedBy = exp.id;
      exp.guardiansDefeated += 1;
      world.pioneerSoulSeals += 1;
      exp.hpPct = Math.max(0.20, res.A.hpPct);
      exp.xp += 88;
      exp.treasures.push(g.treasureName);
      const fragLoot = drawNaturalAura(world, world.ticketValueYi * 0.25);
      exp.lootValueYi = Number((exp.lootValueYi + fragLoot).toFixed(3));
      const winTxt = `【斩杀护界老祖！】激战 ${res.rounds} 合斩落「${g.name}」，夺其镇山重宝「${g.treasureName}」（+${fragLoot.toFixed(2)} 亿）并大幅削弱界心护佑！老祖遗言：${g.defeatQuote}`;
      exp.lastOutcomeText = winTxt;
      pushCapped(exp.log, winTxt, MAX_EXP_LOG);
      const bc = `【圣地失守！】${exp.name}杀入「${g.sanctuaryName}」，激战 ${res.rounds} 合斩杀你的护界老祖「${g.name}」（余 ${world.guardians.filter((x) => !x.defeated).length}/3 尊）！`;
      pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: bc }, MAX_ALERTS);
      pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'guardian_fall', text: bc }, MAX_BROADCASTS);
      checkStageAdvance(world, exp);
    } else {
      const bc = formatGuardianKillBroadcast(world, exp, g, fakeHit);
      killExplorer(world, exp, `闯入「${g.sanctuaryName}」挑战「${g.name}」力战身陨`, findTriggeredBattleLaw(res), bc);
    }
    updateThreat(exp);
    if (exp.status === 'active' && exp.energyLeft > 0 && !exp.currentEvent) drawExplorerEvent(world, exp);
    return {
      ok: true,
      explorer: exp,
      fight: res,
      fakeCountered,
      fakeHit,
      decoyCountered: fakeCountered,
      decoyHit: fakeHit,
      actContext: getActScriptContext(world, exp),
    };
  }

  // 战略直达 3：杀上界心天宫与造物主化身最终决战（游侠行令不可攻界心）
  if (action.type === 'assault_core') {
    if (exp.entryMode === 'ranger') {
      return stepExplorer(world, creator, explorerId, { type: 'extract_retreat' });
    }
    exp.actSeq += 1;
    exp.steps += 1;
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    exp.act = 3;
    const fight = executeCoreAssault(world, creator, exp);
    return { ok: true, explorer: exp, fight, actContext: getActScriptContext(world, exp) };
  }

  // 兼容辅助：主动服丹/吐纳回血（保留给直接疗伤入口或验证逆丹毒单测）
  if (action.type === 'heal_pill') {
    exp.actSeq += 1;
    exp.steps += 1;
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    const hasPoison = world.darkLaws.includes('ni_dan_du');
    if (hasPoison && !exp.brokenLaws.includes('ni_dan_du')) {
      world.lawTelemetry.ni_dan_du.triggered += 1;
      exp.hpPct -= 0.34 * BALANCE.darkLaws.ni_dan_du.reverseMul;
      pushCapped(exp.log, '【暗法则 · 逆丹毒】吞服回春仙丹引爆黑炎剧毒，气血倒泻！', MAX_EXP_LOG);
      if (exp.hpPct <= 0.02) {
        killExplorer(world, exp, '服丹疗伤触发逆丹毒，五脏焚毁暴毙', 'ni_dan_du');
        return { ok: true, explorer: exp };
      }
      if (!exp.knownLaws.includes('ni_dan_du')) {
        addUnique(exp.knownLaws, 'ni_dan_du');
        world.lawTelemetry.ni_dan_du.discovered += 1;
      }
    } else {
      exp.hpPct = Math.min(1, exp.hpPct + 0.36);
      pushCapped(exp.log, hasPoison ? '【辟谷吐纳】弃丹食气安然复元。' : '服下灵丹调息，气血大复。', MAX_EXP_LOG);
    }
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 兼容：若仍传入旧动作名（read_clues / cultivate / explore），自动按当前事件卡最优匹配选项推进！
  if (action.type === 'read_clues' || action.type === 'cultivate' || action.type === 'explore') {
    if (!exp.currentEvent) drawExplorerEvent(world, exp);
    const choices = exp.currentEvent?.choices || [];
    const preferTags =
      action.type === 'read_clues' ? ['counter', 'investigate', 'scout_sanctuary', 'mercy']
        : action.type === 'cultivate' ? (action.mode === 'steady' ? ['safe', 'mercy'] : ['bold', 'greedy'])
          : (action.takeBait || action.killNative ? ['greedy', 'kill', 'bold'] : ['stealth', 'safe', 'mercy']);
    const picked = choices.find((c) => preferTags.includes(c.tag)) || choices[0];
    return resolveExplorerEvent(world, creator, explorerId, picked?.id);
  }

  return { ok: false, reason: `未知行动：${action.type}` };
}

// =========================================================================
// 交互式手打「弈道盘」桥接接口（复用于造物主亲临截杀 / 降临者战老祖 / 战界心化身）
// =========================================================================

export function prepareAmbushBattle(world, targetExplorerId = null) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非界门开放期不可截杀' };
  if (world.authorityPoints < 1) return { ok: false, reason: '天道权柄点不足（需 1 点）' };
  const active = world.explorers.filter((e) => e.status === 'active');
  const target = active.find((e) => e.id === targetExplorerId) || active.slice().sort((a, b) => b.threatScore - a.threatScore)[0];
  if (!target) return { ok: false, reason: '界内暂无活跃降临者' };

  world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
  world.interventionsUsed += 1;
  world.creatorActionSeq += 1;

  const creatorSpec = buildFighterSpec({
    id: 'creator_avatar_ambush',
    name: `${world.avatarConfig.name}（亲临截杀）`,
    styleId: world.avatarConfig.styleId,
    main: world.avatarConfig.main,
    power: Number((world.creatorPower * 1.12).toFixed(3)),
    hpPct: world.avatarHpPct,
    slots: world.avatarConfig.slots,
    form: world.avatarConfig.form,
    tactics: world.avatarConfig.tactics,
    feintSlot: world.avatarConfig.feintSlot,
    feintTell: world.avatarConfig.feintTell,
    interventions: 3,
    isWorldGuard: true,
  });

  const invaderSpec = buildFighterSpec({
    id: target.id,
    name: target.name,
    styleId: target.styleId,
    main: target.main,
    power: computeExplorerPower(world, target),
    hpPct: target.hpPct,
    slots: adaptSlotsForBrokenLaws(target),
    form: target.form,
    tactics: target.tactics,
    feintSlot: 1,
    feintTell: 'shield',
    interventions: 2,
    darkLawBreaks: target.brokenLaws,
    baitCount: target.baitCount,
    kills: target.kills,
    startShieldPct: target.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
    isWorldGuard: false,
  });

  return {
    ok: true,
    kind: 'ambush',
    title: `化身亲临截杀 · ${target.name}`,
    subtitle: '你正亲自操控界心化身半路截杀这名域外入侵者！',
    targetId: target.id,
    sessionConfig: {
      specA: creatorSpec,
      specB: invaderSpec,
      seed: `${world.seed}|ambush_manual|${target.id}|${world.creatorActionSeq}`,
      interactive: true,
      autoIntelligenceA: 0.75,
      autoIntelligenceB: target.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'fair',
      keepLog: true,
    },
  };
}

export function commitAmbushBattle(world, prep, fightRes) {
  const target = world.explorers.find((e) => e.id === prep.targetId);
  if (!target) return { ok: false, reason: '目标探索者不存在' };
  recordBattleDarkLawTelemetry(world, target, fightRes);
  if (fightRes.winner === 'A') {
    world.avatarHpPct = Math.max(0.75, Math.min(1, fightRes.A.hpPct + 0.15));
    killExplorer(world, target, '半路遭造物主亲临化身截杀陨落', findTriggeredBattleLaw(fightRes));
  } else {
    world.avatarHpPct = Math.max(0.66, world.avatarHpPct - 0.16);
    target.hpPct = Math.max(0.24, fightRes.B.hpPct);
    target.xp += 65;
    pushCapped(target.log, '【杀退化身！】击退造物主亲临截杀，打得他带伤退回界心！', MAX_EXP_LOG);
    checkStageAdvance(world, target);
  }
  updateThreat(target);
  return { ok: true, winner: fightRes.winner, target };
}

export function prepareGuardianAssaultBattle(world, explorerId, guardianIdx, scoutFirst = false) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };
  if (exp.pendingTrib) return { ok: false, reason: '头顶劫云压顶，请先拆解天劫预警' };
  const alive = world.guardians.filter((g) => !g.defeated);
  if (alive.length === 0) return { ok: false, reason: '三位护界老祖已全数伏诛，请直杀界心天宫！' };
  const g = alive.find((x) => x.idx === Number(guardianIdx)) || alive[0];

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = exp.steps <= 3 ? 1 : exp.steps <= 9 ? 2 : 3;

  const rng = derivedRng(world.seed, exp.id, exp.actSeq);
  const yearStep = 85 + Math.floor(rng() * 65);
  world.currentYear += yearStep;
  world.endgameYearsLeft = Math.max(0, world.endgameYearsLeft - yearStep);

  exp.tideSteps += 1;
  const JL = BALANCE.darkLaws.jue_ling_chao;
  let tideNote = '';
  if (world.darkLaws.includes('jue_ling_chao') && exp.tideSteps % JL.everySteps === 0 && !exp.brokenLaws.includes('jue_ling_chao')) {
    world.lawTelemetry.jue_ling_chao.triggered += 1;
    exp.hpPct = Math.max(0.08, exp.hpPct - JL.exploreHpLoss);
    tideNote = `途经绝灵潮骤退，气血先损 ${Math.round(JL.exploreHpLoss * 100)}%。`;
  }

  let guardStartHpPct = 1.0;
  let fakeCountered = false;
  let fakeHit = false;
  let fakeNote = '';
  if (scoutFirst && exp.energyLeft > 0) exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  if (g.isFakeSanctuary && !g.ambushTriggered) {
    g.ambushTriggered = true;
    const canSeeThrough = exp.knownFakeSanctuaryIdx === g.idx || exp.knownLaws.length >= 1 || exp.guardiansDefeated >= 1 || Boolean(scoutFirst);
    if (canSeeThrough) {
      fakeCountered = true;
      guardStartHpPct = 0.90;
      fakeNote = `【反阴老祖！】识破假圣地埋伏反手引爆，先炸掉「${g.name}」10% 气血！`;
      pushCapped(exp.log, fakeNote, MAX_EXP_LOG);
    } else {
      fakeHit = true;
      exp.hpPct = Math.max(0.15, exp.hpPct - world.fakeSanctuaryDamagePct);
      fakeNote = `【中了假圣地死局！】没打听虚实莽撞上门，进门先吃 ${Math.round(world.fakeSanctuaryDamagePct * 100)}% 埋伏重伤！`;
      pushCapped(exp.log, fakeNote, MAX_EXP_LOG);
    }
  }

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
    styleId: exp.styleId,
    main: exp.main,
    power: computeExplorerPower(world, exp),
    hpPct: exp.hpPct,
    slots: adaptSlotsForBrokenLaws(exp),
    form: exp.form,
    tactics: exp.tactics,
    interventions: 3,
    darkLawBreaks: exp.brokenLaws,
    baitCount: exp.baitCount,
    kills: exp.kills,
    startShieldPct: exp.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
    isWorldGuard: false,
  });
  const defenderSpec = buildFighterSpec({
    id: g.id,
    name: `${g.name}（${g.realmLabel}）`,
    styleId: g.styleId,
    main: g.law,
    power: Number((g.powerBase * (1 + g.empowerStacks * 0.13)).toFixed(3)),
    hpPct: guardStartHpPct,
    slots: g.slots,
    form: g.form,
    tactics: g.tactics,
    feintSlot: g.feintSlot,
    feintTell: g.feintTell,
    interventions: 0,
    isWorldGuard: true,
  });

  return {
    ok: true,
    kind: 'guardian',
    title: `上门挑战护界老祖 · ${g.name}`,
    subtitle: [fakeNote, tideNote].filter(Boolean).join(' ') || `${g.quote}`,
    explorerId: exp.id,
    guardianIdx: g.idx,
    fakeCountered,
    fakeHit,
    sessionConfig: {
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|guardian${g.idx}|${exp.id}|${exp.actSeq}`,
      interactive: true,
      autoIntelligenceA: exp.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    },
  };
}

export function commitGuardianAssaultBattle(world, prep, fightRes) {
  const exp = world.explorers.find((e) => e.id === prep.explorerId);
  const g = world.guardians.find((x) => x.idx === prep.guardianIdx);
  if (!exp || !g) return { ok: false, reason: '护界老祖或探索者不存在' };
  recordBattleDarkLawTelemetry(world, exp, fightRes);

  if (fightRes.winner === 'A') {
    g.defeated = true;
    g.defeatedBy = exp.id;
    exp.guardiansDefeated += 1;
    world.pioneerSoulSeals += 1;
    exp.hpPct = Math.max(0.20, fightRes.A.hpPct);
    exp.xp += 88;
    exp.treasures.push(g.treasureName);
    const fragLoot = drawNaturalAura(world, world.ticketValueYi * 0.25);
    exp.lootValueYi = Number((exp.lootValueYi + fragLoot).toFixed(3));
    pushCapped(exp.log, `【斩杀护界老祖！】激战 ${fightRes.rounds} 合斩杀「${g.name}」，夺「${g.treasureName}」（+${fragLoot.toFixed(2)} 亿）！`, MAX_EXP_LOG);
    const bc = `【圣地失守！】${exp.name}攻入「${g.sanctuaryName}」斩杀你的护界老祖「${g.name}」！`;
    pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: bc }, MAX_ALERTS);
    pushCapped(world.broadcasts, { hour: world.clockHour, kind: 'guardian_fall', text: bc }, MAX_BROADCASTS);
    checkStageAdvance(world, exp);
  } else {
    const bc = formatGuardianKillBroadcast(world, exp, g, Boolean(prep.fakeHit));
    killExplorer(world, exp, `闯入「${g.sanctuaryName}」挑战「${g.name}」力战身陨`, findTriggeredBattleLaw(fightRes), bc);
  }
  updateThreat(exp);
  return { ok: true, explorer: exp, guardian: g, winner: fightRes.winner };
}

export const prepareNodeAssaultBattle = prepareGuardianAssaultBattle;
export const commitNodeAssaultBattle = commitGuardianAssaultBattle;

export function prepareCoreAssaultBattle(world, creator, explorerId) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };
  if (exp.pendingTrib) return { ok: false, reason: '头顶劫云压顶，请先拆解天劫预警' };
  if (exp.entryMode === 'ranger') return { ok: false, reason: '游侠行令不可攻打界心天宫，请携宝撤离' };

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = 3;

  const aliveGuardians = world.guardians.filter((g) => !g.defeated).length;
  const guardianShieldBoost = aliveGuardians === 3 ? 1.54 : aliveGuardians === 2 ? 1.32 : aliveGuardians === 1 ? 1.14 : 1.00;
  const corePower = Number((world.creatorPower * 1.135 * guardianShieldBoost * (1 + world.coreEmpowerStacks * 0.11)).toFixed(3));

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
    styleId: exp.styleId,
    main: exp.main,
    power: computeExplorerPower(world, exp),
    hpPct: exp.hpPct,
    slots: adaptSlotsForBrokenLaws(exp),
    form: exp.form,
    tactics: exp.tactics,
    interventions: 3,
    darkLawBreaks: exp.brokenLaws,
    baitCount: exp.baitCount,
    kills: exp.kills,
    startShieldPct: exp.bloodPuppetShield ? BALANCE.darkLaws.wei_dao_zong.counterShieldPct : 0,
    isWorldGuard: false,
  });

  const defenderSpec = buildFighterSpec({
    id: 'creator_avatar',
    name: world.avatarConfig.name,
    styleId: world.avatarConfig.styleId,
    main: world.avatarConfig.main,
    power: corePower,
    hpPct: world.avatarHpPct,
    slots: world.avatarConfig.slots,
    form: world.avatarConfig.form,
    tactics: world.avatarConfig.tactics,
    feintSlot: world.avatarConfig.feintSlot,
    feintTell: world.avatarConfig.feintTell,
    interventions: 0,
    isWorldGuard: true,
  });

  return {
    ok: true,
    kind: 'core',
    title: `杀上界心天宫 · 决战 ${world.avatarConfig.name}`,
    subtitle: `尚存 ${aliveGuardians} 位护界老祖护持（护佑 ${guardianShieldBoost.toFixed(2)}x），斩破化身即可把 ${world.prizePoolValueYi.toFixed(2)} 亿珍贵家当一把扫空！`,
    explorerId: exp.id,
    sessionConfig: {
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|core|${exp.id}|${exp.actSeq}`,
      interactive: true,
      autoIntelligenceA: exp.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    },
  };
}

export function commitCoreAssaultBattle(world, creator, prep, fightRes) {
  const exp = world.explorers.find((e) => e.id === prep.explorerId);
  if (!exp) return { ok: false, reason: '探索者不存在' };
  recordBattleDarkLawTelemetry(world, exp, fightRes);

  if (fightRes.winner === 'A') {
    exp.status = 'broke_core';
    exp.currentEvent = null;
    exp.hpPct = Math.max(0.05, fightRes.A.hpPct);
    pushCapped(exp.log, `【掀翻界心天宫！】激战 ${fightRes.rounds} 合斩碎「${world.avatarConfig.name}」，把造物主全套珍贵家当一把扫空！`, MAX_EXP_LOG);
    settlePlunder(world, creator, exp);
  } else {
    world.avatarHpPct = Math.max(0.74, Math.min(1, fightRes.B.hpPct + 0.18));
    killExplorer(world, exp, `杀上界心天宫败于「${world.avatarConfig.name}」手下`, findTriggeredBattleLaw(fightRes));
  }
  updateThreat(exp);
  return { ok: true, explorer: exp, winner: fightRes.winner, worldResult: world.result };
}
