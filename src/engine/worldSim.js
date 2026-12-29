/**
 * 造世界核心状态机 v2（worldSim.js）
 *
 * 全面落实四维一审 P0-5 ~ P0-10：
 * - 经济大账闭环：破核保留 100% 催熟池爽感（70%/30% 分红）+ 押金 16%~18% + 自然灵气池 12% 硬上限 +
 *   阵亡押金 45% 归造物主 / 55% 天道销毁 + 真实玩家间情报买卖市场（10% 税）+ 轮回点受 harvestAuthority 周上限硬封顶
 * - 造物主 3 大可玩交互：创世期 3 次演化天启抉择 + 开界前「局中局」诱饵死匣 + 「蓄势预警真/假劫云」心理博弈
 * - 降临者 3 幕式异界修仙剧本（12~16 精力连续打完）+ 反利用暗法则高光绝招 + 实时破阵竞速榜 + 游侠巡界拦截与撤离检定
 * - 双时钟 + 黄金决战窗（4h）+ 非黄金窗「天道眠盾」（彻底根治凌晨偷家）+ 仙年非线性史诗流速
 * - 零 Set、纯可 JSON 序列化、确定性 (world.seed, exp.id, exp.actSeq) 独立派生种子、日志滚动上限
 */

import {
  BALANCE,
  DEFAULT_HARVEST_AUTHORITY,
  INITIAL_CREATOR_ASSETS,
  DARK_LAW_BY_ID,
  LAW_BY_ID,
  LAW_IDS,
  RULE_VERSION,
  bundleValueYi,
  scaleBundle,
  addBundles,
  canAfford,
  spendBundle,
  gainBundle,
  resolveTierInvest,
  darkLawCost,
} from './laws.js';
import {
  createRng,
  buildFighterSpec,
  runYidaoFight,
  normalizeSlots,
} from './yidaoKernel.js';

export const TRUMP_CARDS = {
  mingtong: { id: 'mingtong', name: '破律明瞳', desc: '探查暗法则成功率大增，入界自带 1 条法则蛛丝马迹' },
  revive_lamp: { id: 'revive_lamp', name: '分魂替死灯', desc: '在本界遇致命暗坑、天劫或战败时替死保命 1 次' },
  sword_embryo: { id: 'sword_embryo', name: '本命剑胚', desc: '阵眼与核心弈道盘斗法攻伐 +10%' },
  cloak: { id: 'cloak', name: '敛息斗篷', desc: '压低造物主警报仇恨，五成几率躲开天劫预警锁定' },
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

/** 创世封门期 3 次演化天启抉择（真实改变本界生态、宗门、阵眼与收益） */
export const GENESIS_CHOICES = [
  {
    idx: 0,
    title: '第一天启 · 先天灵宝出世',
    prompt: '演化至三千仙年，东荒地脉孕出一柄先天剑胚，你将如何处置？',
    options: [
      { id: 'guard_buff', name: '立为镇宗守将', desc: '赐予三座阵眼守将，阵眼基础战力 +8%' },
      { id: 'trap_seed', name: '埋作隐秘邪禁', desc: '令本界巡界禁制更险恶，秘境拦截几率与伤害提升' },
      { id: 'sacrifice_yield', name: '献祭反哺灵脉', desc: '化作本界灵气，催熟收益率 +0.08x' },
    ],
  },
  {
    idx: 1,
    title: '第二天启 · 灵潮地脉异变',
    prompt: '演化过半，中州地脉涌起太初灵潮，顺势可择一方向定型：',
    options: [
      { id: 'gain_authority', name: '收束天道权柄', desc: '初始天道权柄点 +1（可多一次关键干预）' },
      { id: 'miasma_zone', name: '化作迷雾毒沼', desc: '降低外来者探查速度，压制游侠摸宝效率' },
      { id: 'accelerate_era', name: '催旺纪元业力', desc: '若守界成功，结算纪元业力 +18%' },
    ],
  },
  {
    idx: 2,
    title: '第三天启 · 本土大宗定鼎',
    prompt: '界门将启，三宗格局尘埃落定前最后一道天意落子：',
    options: [
      { id: 'fake_bait', name: '重装第一仙宗', desc: '令第一仙宗诱惑更盛（初期修为再增，吸引更多劫主入套）' },
      { id: 'iron_wall', name: '铁壁敕封化身', desc: '守界化身基础攻防 +7%，阵前更难被破' },
      { id: 'decoy_core', name: '加固局中局死匣', desc: '被选为「局中局」的诱饵阵眼暗伤加重至 22%' },
    ],
  },
];

const WORLD_PREFIX = ['太苍', '玄溟', '赤霄', '青冥', '九幽', '紫薇', '昆仑', '扶桑', '归墟', '太素', '玉京', '沧澜'];
const WORLD_SUFFIX = ['秘界', '仙墟', '古域', '洞天', '道界', '灵洲', '真界', '元庭'];
const REGION_NAMES = ['东荒剑陵', '南溟药海', '西漠古阵墟', '北冥寒渊', '中州天穹城', '坠星古原'];
const SECT_GOOD = ['太玄正道宗', '紫霄仙宫', '九华剑阁', '天衍道庭'];
const SECT_MID = ['青云灵谷', '百草丹盟', '星枢书院', '沧溟阵府'];
const SECT_OLD = ['断碑旧道脉', '寒山残剑庐', '枯灯散修盟', '荒原古遗脉'];
const NODE_NAMES = ['青龙镇灵阵眼', '白虎煞锋阵眼', '玄武镇海阵眼'];

const MAX_ALERTS = 60;
const MAX_STELES = 24;
const MAX_EXP_LOG = 40;

const pushCapped = (arr, item, cap) => {
  arr.push(item);
  if (arr.length > cap) arr.splice(0, arr.length - cap);
};

const addUnique = (arr, val) => {
  if (val && !arr.includes(val)) arr.push(val);
};

const pickFrom = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

/** 确定性独立派生随机流：(world.seed, scopeId, seq) 彻底杜绝并发互污 */
function derivedRng(worldSeed, scopeId, seq) {
  return createRng(`${worldSeed}|${scopeId}|${seq}`);
}

/** 创建超脱造物主档案（附带轮回殿只读权柄 harvestAuthority） */
export function createCreatorProfile(name = '无名超脱者', harvestAuthority = DEFAULT_HARVEST_AUTHORITY) {
  return {
    ruleVersion: RULE_VERSION,
    name,
    daoFruitLevel: 0,
    title: '超脱 · 0 界道果',
    assets: { ...INITIAL_CREATOR_ASSETS },
    harvestAuthority: { ...DEFAULT_HARVEST_AUTHORITY, ...harvestAuthority },
    weeklyKarmaHarvested: 0,
    eraKarmaBank: 0,
    destroyedSteles: [],
    stats: { created: 0, extracted: 0, plundered: 0 },
  };
}

/** 轮回殿周上限折算：严格按 harvestAuthority.weeklyKarmaCap 封顶，绝不无限刷轮回点 */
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
  return { harvestedPoints: convert, remainWeeklyCap: Math.max(0, auth.weeklyKarmaCap - creator.weeklyKarmaHarvested), bankLeft: creator.eraKarmaBank };
}

function generateGenesisContent(world, rng) {
  const years = world.evolvedYears;
  const genesisYears = Math.round(years * 0.80);
  const hasFakeSect = world.darkLaws.includes('wei_dao_zong');
  const regions = [REGION_NAMES[Math.floor(rng() * 2)], REGION_NAMES[2 + Math.floor(rng() * 2)], REGION_NAMES[4 + Math.floor(rng() * 2)]];
  const sects = [
    {
      idx: 0,
      name: pickFrom(SECT_GOOD, rng),
      rank: '本界第一仙宗',
      isFakeBloodAltar: hasFakeSect,
      xpBonus: hasFakeSect ? BALANCE.darkLaws.wei_dao_zong.earlyXpBonus : 1.32,
      desc: '仙宫万丈、灵脉最盛，广收天下英才。',
    },
    { idx: 1, name: pickFrom(SECT_MID, rng), rank: '中流名门', isFakeBloodAltar: false, xpBonus: 1.15, desc: '底蕴平正，规矩严谨，不争虚名。' },
    { idx: 2, name: pickFrom(SECT_OLD, rng), rank: '破败旧道遗脉', isFakeBloodAltar: false, xpBonus: 0.98, desc: '山门冷清破败，却藏着本界最古老的残碑秘闻。' },
  ];

  const chronicle = [
    `【太初元年】造物主辟开「${world.name}」，山河初定，灵气始生。`,
    `【第 ${Math.round(genesisYears * 0.22).toLocaleString()} 仙年】${regions[0]}与${regions[1]}灵脉贯通，先天生灵开智。`,
    `【第 ${Math.round(genesisYears * 0.55).toLocaleString()} 仙年】「${sects[0].name}」称雄中州，「${sects[1].name}」与「${sects[2].name}」分庭抗礼。`,
    `【第 ${Math.round(genesisYears * 0.82).toLocaleString()} 仙年】天地暗律初现异象：${world.darkLaws.length > 0 ? DARK_LAW_BY_ID[world.darkLaws[0]].omen : '大道澄明，万物竞发。'}`,
    `【第 ${genesisYears.toLocaleString()} 仙年】创世推演落幕！世界步入「纪元末劫 · 最后 ${world.endgameYearsLeft.toLocaleString()} 仙年」，界门将开。`,
  ];

  const omens = world.darkLaws.map((id) => DARK_LAW_BY_ID[id].omen);
  if (omens.length === 0) omens.push('灵气澄澈如镜，未见明显诡异天象。');

  const nodeLaws = [
    world.avatarConfig.main,
    LAW_IDS[(LAW_IDS.indexOf(world.avatarConfig.main) + 3) % LAW_IDS.length],
    LAW_IDS[(LAW_IDS.indexOf(world.avatarConfig.main) + 6) % LAW_IDS.length],
  ];

  const nodes = NODE_NAMES.map((nName, idx) => ({
    idx,
    name: nName,
    law: nodeLaws[idx],
    destroyed: false,
    destroyedBy: null,
    empowerStacks: 0,
    isDecoyTrap: idx === world.decoyNodeIdx,
    decoyTriggered: false,
    guardName: `${nName}守将`,
    powerBase: Number((world.creatorPower * (0.91 + idx * 0.045)).toFixed(3)),
  }));

  world.regions = regions;
  world.sects = sects;
  world.chronicle = chronicle;
  world.omens = omens;
  world.nodes = nodes;
}

/**
 * 造物主开天建界（支持自选黄金决战窗与「局中局」诱饵死匣）。
 */
export function createWorld(creator, options = {}) {
  const {
    tierId = 'tier1',
    investRatio = 1.0,
    darkLaws = [],
    avatarConfig = {},
    goldenWindowStart = null,
    decoyNodeIdx = 1,
    seed = `world-${Date.now()}`,
    name = '',
  } = options;

  const rng = derivedRng(seed, 'init', 0);
  const resolved = resolveTierInvest(tierId, investRatio);
  const { tier } = resolved;

  // 投入度分级制约暗法则上限（P0-6：低投入槽位 -1，防无脑低投满暗法则龟缩躺赢！）
  const uniqueLaws = [...new Set(darkLaws)].filter((id) => Boolean(DARK_LAW_BY_ID[id])).slice(0, resolved.allowedDarkLaws);

  let lawTotalCost = {};
  for (const id of uniqueLaws) lawTotalCost = addBundles(lawTotalCost, darkLawCost(id, tier.id));
  const totalCost = addBundles(resolved.investCost, lawTotalCost);
  if (!canAfford(creator.assets, totalCost)) {
    return { ok: false, reason: '造物主家底不足以支付本次开界投入与暗法则铭刻费用' };
  }

  spendBundle(creator.assets, totalCost);
  creator.stats.created += 1;

  const evolvedYears = Math.round(tier.yearsRange[0] + rng() * (tier.yearsRange[1] - tier.yearsRange[0]));
  const mainLaw = LAW_BY_ID[avatarConfig.main] ? avatarConfig.main : pickFrom(LAW_IDS, rng);
  const normAvatar = {
    name: avatarConfig.name || `${creator.name} · 守界化身`,
    main: mainLaw,
    slots: normalizeSlots(avatarConfig.slots || ['guard', 'law_1', 'law_2', 'basic', 'break']),
    form: avatarConfig.form || 'split',
    tactics: Array.isArray(avatarConfig.tactics) && avatarConfig.tactics.length
      ? avatarConfig.tactics.slice(0, 2).map((t) => ({ ...t }))
      : [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
    feintSlot: Number.isInteger(avatarConfig.feintSlot) ? avatarConfig.feintSlot : 2,
    feintTell: avatarConfig.feintTell || 'shield',
  };

  const prizePoolValueYi = Number(bundleValueYi(resolved.investCost).toFixed(3));
  const lawCostValueYi = Number(bundleValueYi(lawTotalCost).toFixed(3));
  const totalSpentValueYi = Number(bundleValueYi(totalCost).toFixed(3));
  const ticketValueYi = Number((prizePoolValueYi * tier.entryTicketRatio).toFixed(3));
  const rangerTicketValueYi = Number((prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(3));
  const naturalAuraCapYi = Number((prizePoolValueYi * BALANCE.economy.naturalAuraPoolRatio).toFixed(3));

  const gStart = Number.isFinite(Number(goldenWindowStart))
    ? Math.max(tier.genesisHours, Math.min(tier.totalHours - tier.goldenDuration, Number(goldenWindowStart)))
    : tier.defaultGoldenStart;

  const lawTelemetry = {};
  for (const id of uniqueLaws) lawTelemetry[id] = { triggered: 0, killed: 0, discovered: 0, countered: 0 };

  const world = {
    ruleVersion: RULE_VERSION,
    id: `W-${seed}`,
    seed,
    name: (typeof name === 'string' && name.trim()) ? name.trim().slice(0, 14) : `${pickFrom(WORLD_PREFIX, rng)}${pickFrom(WORLD_SUFFIX, rng)}`,
    creatorName: creator.name,
    tierId: tier.id,
    tierName: tier.name,
    clockClass: tier.clockClass,
    investRatio: resolved.investRatio,
    investNorm: resolved.investNorm,
    isLowInvest: resolved.isLowInvest,
    allowedDarkLaws: resolved.allowedDarkLaws,
    yieldMult: resolved.yieldMult,
    realmCapLabel: resolved.realmCapLabel,
    invaderPowerScale: resolved.invaderPowerScale,
    creatorPower: Number((tier.baseCreatorPower + creator.daoFruitLevel * 0.02).toFixed(3)),
    eraKarma: resolved.eraKarma,
    daoFruitGain: tier.daoFruitGain,
    explorerEnergyCap: tier.explorerEnergy,

    // 非线性仙年流速（80% 在创世走完，洞开进入最后 3,000 仙年末劫）
    evolvedYears,
    currentYear: Math.round(evolvedYears * 0.80),
    endgameYearsLeft: 3000,

    // 新双时钟 + 黄金决战窗 + 天道眠盾
    totalHours: tier.totalHours,
    genesisHours: tier.genesisHours,
    rushHours: tier.rushHours,
    openEndHour: tier.totalHours - tier.rushHours,
    goldenWindowStart: gStart,
    goldenWindowEnd: Math.min(tier.totalHours, gStart + tier.goldenDuration),
    sleepShieldDroppedManually: false,
    sleepShieldActive: true,
    clockHour: 0,
    phase: 'genesis',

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
    fakeTribUsed: 0, // P0-A：全界整局假劫云硬上限 2 次
    decoyNodeIdx: Math.max(0, Math.min(2, Number(decoyNodeIdx ?? 1))),
    decoyTrapDamagePct: 0.14,
    patrolHazardBonus: 0,
    clueHardnessBonus: 0,
    pioneerSoulSeals: 0, // 破阵留下的先锋魂印

    // 创世期 3 次演化天启抉择
    genesisChoicesDone: [],
    regions: [],
    sects: [],
    chronicle: [],
    omens: [],
    nodes: [],
    steles: [],
    intelMarket: [], // 真实玩家间情报交易挂单池
    alerts: [],
    explorers: [],
    result: null,
    creatorActionSeq: 0,
  };

  generateGenesisContent(world, rng);
  pushCapped(world.alerts, { hour: 0, level: 'info', text: `【创世】「${world.name}」封门推演启动（${tier.totalHours}h 界，黄金决战窗 ${gStart}h~${world.goldenWindowEnd}h）。` }, MAX_ALERTS);

  return { ok: true, world };
}

/** 造物主创世期做出 3 次演化天启抉择（点完 3 次可直接提前开界门） */
export function applyGenesisChoice(world, choiceIdx, optionId) {
  if (world.phase !== 'genesis') return { ok: false, reason: '已过创世封门期' };
  const def = GENESIS_CHOICES[choiceIdx];
  if (!def) return { ok: false, reason: '无效的天启抉择索引' };
  if (world.genesisChoicesDone.some((c) => c.idx === choiceIdx)) return { ok: false, reason: '该天启抉择已定型' };
  const opt = def.options.find((o) => o.id === optionId) || def.options[0];

  if (opt.id === 'guard_buff') {
    for (const n of world.nodes) n.powerBase = Number((n.powerBase * 1.08).toFixed(3));
  } else if (opt.id === 'trap_seed') {
    world.patrolHazardBonus += 0.10;
  } else if (opt.id === 'sacrifice_yield') {
    world.yieldMult = Number((world.yieldMult + 0.08).toFixed(3));
  } else if (opt.id === 'gain_authority') {
    world.authorityPoints = Math.min(world.authorityMax, world.authorityPoints + 1);
  } else if (opt.id === 'miasma_zone') {
    world.clueHardnessBonus += 0.12;
  } else if (opt.id === 'accelerate_era') {
    world.eraKarma = Math.round(world.eraKarma * 1.18);
  } else if (opt.id === 'fake_bait') {
    if (world.sects[0]) world.sects[0].xpBonus = Number((world.sects[0].xpBonus + 0.12).toFixed(2));
  } else if (opt.id === 'iron_wall') {
    world.creatorPower = Number((world.creatorPower * 1.07).toFixed(3));
  } else if (opt.id === 'decoy_core') {
    world.decoyTrapDamagePct = 0.22;
  }

  world.genesisChoicesDone.push({ idx: choiceIdx, optionId: opt.id, name: opt.name });
  world.chronicle.push(`【造物天启】${def.title}：择「${opt.name}」——${opt.desc}。`);
  pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: `【天启落子】${opt.name}已铭入本界法则。` }, MAX_ALERTS);

  return { ok: true, allChosen: world.genesisChoicesDone.length >= GENESIS_CHOICES.length };
}

/** 造物主主动撤去天道眠盾迎敌（可在黄金窗外随时主动开打） */
export function dropSleepShield(world) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非降临期' };
  world.sleepShieldDroppedManually = true;
  world.sleepShieldActive = false;
  pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: '【撤盾迎敌】造物主主动撤去天道眠盾，世界核心正式开放决战！' }, MAX_ALERTS);
  return { ok: true };
}

function refreshSleepShield(world) {
  if (world.sleepShieldDroppedManually) {
    world.sleepShieldActive = false;
    return;
  }
  const inGolden = world.clockHour >= world.goldenWindowStart && world.clockHour <= world.goldenWindowEnd;
  const inRush = world.phase === 'rush';
  world.sleepShieldActive = !(inGolden || inRush);
}

/** 万界星图公开卡片（严格隐藏暗法则，仅透出模糊异象、黄金窗与实时战况） */
export function getStarMapCard(world) {
  return {
    id: world.id,
    name: world.name,
    tierName: world.tierName,
    phase: world.phase,
    evolvedYears: world.evolvedYears,
    endgameYearsLeft: world.endgameYearsLeft,
    realmCapLabel: world.realmCapLabel,
    remainingHours: Math.max(0, Number((world.totalHours - world.clockHour).toFixed(1))),
    goldenWindow: `${world.goldenWindowStart}h~${world.goldenWindowEnd}h`,
    sleepShieldActive: world.sleepShieldActive,
    canEnter: world.phase === 'open',
    ticketValueYi: world.ticketValueYi,
    prizePoolValueYi: world.prizePoolValueYi,
    omens: world.omens,
    deadCount: world.explorers.filter((e) => e.status === 'dead').length,
    activeCount: world.explorers.filter((e) => e.status === 'active' || e.status === 'staged_at_core').length,
    nodesBroken: world.nodes.filter((n) => n.destroyed).length,
    stelesCount: world.steles.length,
    intelListings: world.intelMarket.length,
  };
}

/** 实时多人破阵竞速榜（第 3 幕紧迫感来源） */
export function getRaceBoard(world) {
  return world.explorers
    .map((e) => ({
      id: e.id,
      name: e.name,
      archetype: e.archetype,
      stageName: LOCAL_STAGES[e.stage].name,
      nodesDestroyed: e.nodesDestroyed,
      brokenLawsCount: e.brokenLaws.length,
      status: e.status,
      energyLeft: e.energyLeft,
    }))
    .sort((a, b) => (b.status === 'staged_at_core') - (a.status === 'staged_at_core') || b.nodesDestroyed - a.nodesDestroyed || b.brokenLawsCount - a.brokenLawsCount);
}

/** 从有限的自然灵气池中划拨特产，绝不空气印钞 */
function drawNaturalAura(world, wantedYi) {
  const avail = Math.max(0, world.naturalAuraPoolYi);
  const actual = Number(Math.min(avail, Math.max(0, wantedYi)).toFixed(3));
  world.naturalAuraPoolYi = Number((avail - actual).toFixed(3));
  world.economyLedger.naturalAuraPaidYi = Number((world.economyLedger.naturalAuraPaidYi + actual).toFixed(3));
  return actual;
}

/** 处理阵亡探索者押金：45% 归造物主、55% 天道销毁 */
function settleForfeitedDeposit(world, exp) {
  if (exp.depositSettled) return;
  exp.depositSettled = true;
  const toCreator = Number((exp.ticketPaidYi * BALANCE.economy.forfeitedToCreatorRatio).toFixed(3));
  const burned = Number((exp.ticketPaidYi - toCreator).toFixed(3));
  world.economyLedger.forfeitedToCreatorYi = Number((world.economyLedger.forfeitedToCreatorYi + toCreator).toFixed(3));
  world.economyLedger.forfeitedBurnedYi = Number((world.economyLedger.forfeitedBurnedYi + burned).toFixed(3));
}

/** 推进现实钟：自动解锁创世→洞开→黄金窗解盾→末劫只出不进→萃取结算 */
export function advanceClock(world, creator, deltaHours = 1) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: true, phase: world.phase, settled: true };
  }
  const prevPhase = world.phase;
  const prevShield = world.sleepShieldActive;
  world.clockHour = Math.min(world.totalHours, Number((world.clockHour + deltaHours).toFixed(2)));

  if (world.clockHour >= world.totalHours) {
    return settleExtraction(world, creator);
  }
  if (world.clockHour >= world.openEndHour) {
    world.phase = 'rush';
    if (prevPhase !== 'rush') {
      pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: `【末劫封门】最后 ${world.rushHours} 小时冲刺开启！界门只出不进。` }, MAX_ALERTS);
    }
  } else if (world.clockHour >= world.genesisHours) {
    world.phase = 'open';
    if (prevPhase === 'genesis') {
      // 离线默认补齐未点的天启抉择
      for (let i = 0; i < GENESIS_CHOICES.length; i++) {
        if (!world.genesisChoicesDone.some((c) => c.idx === i)) applyGenesisChoice(world, i, GENESIS_CHOICES[i].options[0].id);
      }
      pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: `【界门洞开】「${world.name}」登上诸天万界星图，准入上限：${world.realmCapLabel}。` }, MAX_ALERTS);
    }
  }

  refreshSleepShield(world);
  if (prevShield && !world.sleepShieldActive) {
    pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: '【黄金决战窗开启】天道眠盾解除！所有「兵临核心」的降临者正涌向世界核心！' }, MAX_ALERTS);
    // 自动触发已经兵临核心的探索者逐一攻核
    const staged = world.explorers.filter((e) => e.status === 'staged_at_core');
    for (const exp of staged) {
      if (world.phase === 'plundered' || world.phase === 'extracted') break;
      exp.status = 'active';
      executeCoreAssault(world, creator, exp);
    }
  }

  return { ok: true, phase: world.phase, clockHour: world.clockHour, sleepShieldActive: world.sleepShieldActive };
}

/** 萃取成功结算：世界坍缩消失、道果 +1、返还催熟资源 + 45% 阵亡押金补偿 + 轮回点按周上限折算 */
function settleExtraction(world, creator) {
  world.phase = 'extracted';
  for (const exp of world.explorers) {
    if (exp.status === 'active' || exp.status === 'staged_at_core') {
      exp.status = 'annihilated';
      exp.deathReason = '倒计时归零，随世界坍缩化作虚无。';
      settleForfeitedDeposit(world, exp);
      exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
    }
  }

  // 催熟返还资源（严格剥离轮回点：轮回点单走 harvestEraKarma 周上限封顶，绝不无限刷点！）
  const returnBundle = scaleBundle(world.prizePool, world.yieldMult);
  // 返还造物主投入的轮回点本金（1.0x，不乘催熟倍率！）
  returnBundle.reincarnation = world.prizePool.reincarnation || 0;
  gainBundle(creator.assets, returnBundle);

  // 轮回点增益严格走纪元业力 + harvestAuthority.weeklyKarmaCap 硬上限！
  const karmaRes = harvestEraKarma(creator, world.eraKarma);

  // 阵亡押金 45% 折算仙晶归造物主
  const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
  creator.assets.xianjing += Math.round(depositCompYi * 1e8);

  creator.daoFruitLevel += world.daoFruitGain;
  creator.title = `超脱 · ${creator.daoFruitLevel} 界道果`;
  creator.stats.extracted += 1;

  const grossReturnYi = Number((bundleValueYi(returnBundle) + depositCompYi + karmaRes.harvestedPoints * 0.012).toFixed(3));
  const netProfitYi = Number((grossReturnYi - world.totalSpentValueYi).toFixed(3));

  const stele = {
    worldName: world.name,
    tierName: world.tierName,
    evolvedYears: world.evolvedYears,
    darkLawsCount: world.darkLaws.length,
    fallenInvaders: world.explorers.filter((e) => e.status === 'dead' || e.status === 'annihilated').length,
    daoFruitAfter: creator.daoFruitLevel,
    netProfitYi,
    eraKarma: world.eraKarma,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    inscription: `「${world.name}」历 ${world.evolvedYears.toLocaleString()} 仙年而终，坍缩证就第 ${creator.daoFruitLevel} 界道果。`,
  };
  creator.destroyedSteles.push(stele);
  pushCapped(world.alerts, { hour: world.totalHours, level: 'success', text: `【萃取大成】晋升「${creator.title}」，净收益 ${netProfitYi >= 0 ? '+' : ''}${netProfitYi.toFixed(2)} 亿，收割轮回点 +${karmaRes.harvestedPoints}。` }, MAX_ALERTS);

  world.result = {
    outcome: 'extracted',
    creatorNetProfitYi: netProfitYi,
    creatorGrossReturnYi: grossReturnYi,
    eraKarma: world.eraKarma,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    daoFruitLevel: creator.daoFruitLevel,
    stele,
  };
  return { ok: true, phase: 'extracted', result: world.result };
}

/** 破核提前崩解结算：造物主投入催熟池 100% 资粮归抢夺方所有（单人 100%，多人 70% MVP + 30% 先锋分红） */
function settlePlunder(world, creator, breaker) {
  world.phase = 'plundered';
  creator.stats.plundered += 1;

  const poolYi = world.prizePoolValueYi;
  const pioneers = world.explorers.filter((e) => e.id !== breaker.id && e.nodesDestroyed > 0);
  const weightOf = (p) => p.nodesDestroyed * (p.status === 'dead' ? 0.5 : 1.0);
  const totalWeight = pioneers.reduce((s, e) => s + weightOf(e), 0);

  const shares = [];
  if (totalWeight === 0) {
    breaker.corePoolShareYi = poolYi;
    shares.push({ id: breaker.id, name: breaker.name, role: '单人破核（100%）', shareYi: poolYi });
  } else {
    const breakerShare = Number((poolYi * 0.70).toFixed(3));
    const pioneerPool = Number((poolYi * 0.30).toFixed(3));
    breaker.corePoolShareYi = breakerShare;
    shares.push({ id: breaker.id, name: breaker.name, role: '破核主功（70%）', shareYi: breakerShare });
    for (const p of pioneers) {
      const part = Number((pioneerPool * (weightOf(p) / totalWeight)).toFixed(3));
      p.pioneerBonusYi = Number(((p.pioneerBonusYi || 0) + part).toFixed(3));
      shares.push({ id: p.id, name: p.name, role: `破阵先锋（${p.nodesDestroyed}阵）`, shareYi: part });
    }
  }

  // 结算破核者账单
  const breakerGot = Number((breaker.corePoolShareYi + breaker.lootValueYi + breaker.intelEarnedYi).toFixed(3));
  breaker.rewardYi = breakerGot;
  breaker.netProfitYi = Number((breakerGot - breaker.ticketPaidYi - breaker.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + breakerGot).toFixed(3));

  // 结算其他探索者账单
  for (const exp of world.explorers) {
    if (exp.id === breaker.id) continue;
    if (exp.status === 'active' || exp.status === 'staged_at_core') {
      exp.status = 'evacuated_on_collapse';
      const keepLoot = Number((exp.lootValueYi * 0.65).toFixed(3));
      const got = Number((keepLoot + (exp.pioneerBonusYi || 0) + exp.intelEarnedYi).toFixed(3));
      exp.rewardYi = got;
      exp.netProfitYi = Number((got - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + got).toFixed(3));
    } else if (exp.status === 'dead') {
      // 已陨落先锋若有破阵分红，补记入总账
      if (exp.pioneerBonusYi > 0) {
        exp.rewardYi = Number(((exp.rewardYi || 0) + exp.pioneerBonusYi).toFixed(3));
        exp.netProfitYi = Number((exp.rewardYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
        world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.pioneerBonusYi).toFixed(3));
      }
    } else if (exp.status === 'retreated' && exp.pioneerBonusYi > 0) {
      exp.rewardYi = Number((exp.rewardYi + exp.pioneerBonusYi).toFixed(3));
      exp.netProfitYi = Number((exp.rewardYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.pioneerBonusYi).toFixed(3));
    }
  }

  // 造物主在破核时仍可留住之前阵亡者的 45% 押金补偿，但催熟池 100% + 暗法则费用全部损失
  const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
  creator.assets.xianjing += Math.round(depositCompYi * 1e8);
  const creatorNetYi = Number((depositCompYi - world.totalSpentValueYi).toFixed(3));

  pushCapped(world.alerts, {
    hour: world.clockHour,
    level: 'danger',
    text: `【界心崩碎】${breaker.name}打碎世界核心！催熟池 ${poolYi.toFixed(2)} 亿仙晶资粮 100% 被夺！`,
  }, MAX_ALERTS);

  world.result = {
    outcome: 'plundered',
    breakerId: breaker.id,
    breakerName: breaker.name,
    creatorNetProfitYi: creatorNetYi,
    prizePoolLostYi: poolYi,
    shares,
  };
  return { ok: true, phase: 'plundered', result: world.result };
}

/** 域外探索者交押金分神降生，携带 12~16 点分神精力开启独立「3 幕异界修仙存档」 */
export function enterWorld(world, spec = {}) {
  if (world.phase === 'genesis') return { ok: false, reason: '世界仍在创世封门推演期，界门未开' };
  if (world.phase === 'rush') return { ok: false, reason: '末劫封门冲刺期只出不进，禁止新人入局' };
  if (world.phase !== 'open') return { ok: false, reason: '此界已结束运转' };

  const id = spec.id || `exp_${world.explorers.length + 1}`;
  const rng = derivedRng(world.seed, id, 0);
  const trumps = (Array.isArray(spec.trumps) ? spec.trumps : ['revive_lamp']).filter((t) => TRUMP_CARDS[t]).slice(0, 2);
  const mainLaw = LAW_BY_ID[spec.main] ? spec.main : pickFrom(LAW_IDS, rng);
  // 双令机制：游侠持「游侠行令」（轻门票 4.2%，不可攻核抢池，专攻特产与黑市卖情报）；劫主持「破核劫令」（重押金 15%~16.5%，可破核独吞 100%）
  const entryMode = spec.entryMode || (spec.archetype === 'ranger_broker' ? 'ranger' : 'raider');
  const paidTicketYi = entryMode === 'ranger' ? world.rangerTicketValueYi : world.ticketValueYi;

  const explorer = {
    id,
    name: spec.name || `域外道友${world.explorers.length + 1}`,
    archetype: spec.archetype || 'custom',
    entryMode,
    main: mainLaw,
    slots: normalizeSlots(spec.slots || ['law_1', 'guard', 'law_2', 'basic', 'break']),
    form: spec.form || 'charge',
    tactics: Array.isArray(spec.tactics) && spec.tactics.length
      ? spec.tactics.slice(0, 2).map((t) => ({ ...t }))
      : [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
    intelligence: Number(spec.intelligence ?? 0.6),
    trumps,
    hasReviveLamp: trumps.includes('revive_lamp'),
    hasCloak: trumps.includes('cloak'),
    hasMingtong: trumps.includes('mingtong'),
    hasSwordEmbryo: trumps.includes('sword_embryo'),
    hasJadeMarrow: trumps.includes('jade_marrow'),

    enteredAtHour: world.clockHour,
    status: 'active', // active | staged_at_core | retreated | dead | broke_core | annihilated | evacuated_on_collapse
    actSeq: 0,
    steps: 0,
    tideSteps: 0, // 仅探索与战斗步计入绝灵潮周期（吃药/拜宗不计）
    energyLeft: world.explorerEnergyCap,
    act: 1, // 1: 异象降生 | 2: 规则试探与反利用 | 3: 破阵竞速与决战
    stage: 0,
    xp: 0,
    hpPct: 1.0,
    lifespan: 100,
    sectIdx: -1,
    powerMod: 1.0,
    weiDaoDebuffAccum: 1.0, // 记录伪道宗门累计抽取的虚弱倍率，破律后全额清零！
    bloodPuppetShield: false,
    usedBurnLifeJump: false,
    lootValueYi: 0,
    intelEarnedYi: 0,
    intelSpentYi: 0,
    pioneerBonusYi: 0,
    corePoolShareYi: 0,
    baitCount: 0,
    kills: 0,
    nativeAllies: 0,
    nodesDestroyed: 0,
    knownLaws: [],
    brokenLaws: [],
    postedIntelLaws: [],
    clueProgress: trumps.includes('mingtong') ? 0.55 : 0,
    threatScore: 0,
    pendingTrib: null, // 蓄势预警天劫：{ isFake, issuedAtStep }
    tribCount: 0, // P0-A：单名探索者整局最多吃 2 次天劫
    lastTribStep: -99, // P0-A：两次天劫至少间隔 3 步
    depositSettled: false,
    ticketPaidYi: paidTicketYi,
    rewardYi: 0,
    netProfitYi: -paidTicketYi,
    deathReason: '',
    log: [],
  };

  // 押金入总账
  world.economyLedger.depositsCollectedYi = Number((world.economyLedger.depositsCollectedYi + paidTicketYi).toFixed(3));
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + paidTicketYi).toFixed(3));

  // 开局阅读公开界碑遗言墙
  for (const s of world.steles) {
    if (s.lawId && world.darkLaws.includes(s.lawId)) {
      if (!explorer.knownLaws.includes(s.lawId)) {
        addUnique(explorer.knownLaws, s.lawId);
        if (world.lawTelemetry[s.lawId]) world.lawTelemetry[s.lawId].discovered += 1;
      }
    }
  }

  pushCapped(explorer.log, `【第一幕 · 异象降生】分神降生「${world.name}」（精力 ${explorer.energyLeft} 点，已读前人残碑 ${world.steles.length} 座）。`, MAX_EXP_LOG);
  world.explorers.push(explorer);

  if (!explorer.hasCloak) {
    pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: `【域外降临】${explorer.name}（${LAW_BY_ID[mainLaw].name}）踏入本界。` }, MAX_ALERTS);
  }
  return { ok: true, explorer };
}

/** 真实玩家间情报市场：游侠/探索者把识破的暗法则挂牌出售（绝不空气发赏金！） */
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
    priceYi,
    buyers: [],
  };
  world.intelMarket.push(listing);
  pushCapped(exp.log, `【情报挂牌】将「${DARK_LAW_BY_ID[lawId].name}」秘闻挂上界碑黑市，定价 ${priceYi.toFixed(2)} 亿等待后来者收购。`, MAX_EXP_LOG);
  return { ok: true, listing };
}

/** 真实玩家间情报市场：后来者真金白银买情报，卖家实收 90%，10% 界碑税销毁！ */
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
      // 卖家已经撤离后仍可收到后续成交尾款
      seller.rewardYi = Number((seller.rewardYi + netToSeller).toFixed(3));
      seller.netProfitYi = Number((seller.rewardYi - seller.ticketPaidYi - seller.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + netToSeller).toFixed(3));
    }
  }

  addUnique(buyer.knownLaws, listing.lawId);
  if (world.lawTelemetry[listing.lawId]) world.lawTelemetry[listing.lawId].discovered += 1;
  pushCapped(buyer.log, `【黑市购密】斥资 ${price.toFixed(2)} 亿购得${listing.sellerName}留下的情报，识破「${DARK_LAW_BY_ID[listing.lawId].name}」！`, MAX_EXP_LOG);
  return { ok: true, lawId: listing.lawId, priceYi: price };
}

function killExplorer(world, exp, reason, lawId = null) {
  if (exp.hasReviveLamp) {
    exp.hasReviveLamp = false;
    exp.hpPct = 0.44;
    exp.lifespan = Math.max(28, exp.lifespan);
    pushCapped(exp.log, `【底牌触发 · 分魂替死灯】残灯替死一次！免于「${reason}」，险险保命。`, MAX_EXP_LOG);
    if (lawId && world.darkLaws.includes(lawId) && !exp.knownLaws.includes(lawId)) {
      addUnique(exp.knownLaws, lawId);
      if (world.lawTelemetry[lawId]) world.lawTelemetry[lawId].discovered += 1;
    }
    return false;
  }

  exp.status = 'dead';
  exp.hpPct = 0;
  exp.deathReason = reason;
  settleForfeitedDeposit(world, exp);
  // 阵亡者无法带走界内特产，仅保留之前已落袋的真实卖情报收入
  exp.rewardYi = exp.intelEarnedYi;
  exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
  pushCapped(exp.log, `【身死道消】${reason}`, MAX_EXP_LOG);

  if (lawId && world.lawTelemetry[lawId]) world.lawTelemetry[lawId].killed += 1;

  const clueText = lawId && DARK_LAW_BY_ID[lawId]
    ? DARK_LAW_BY_ID[lawId].steleClue
    : `残碑遗字：「${exp.name}止步于${LOCAL_STAGES[exp.stage].name}，${reason}」`;
  pushCapped(world.steles, { hour: world.clockHour, explorerName: exp.name, lawId: lawId || null, clue: clueText }, MAX_STELES);
  pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: `【降临者陨落】${exp.name}死于「${reason}」，押金四成五归入公库。` }, MAX_ALERTS);
  return true;
}

function checkStageAdvance(world, exp) {
  while (exp.stage < LOCAL_STAGES.length - 1 && exp.xp >= LOCAL_STAGES[exp.stage].needXp) {
    exp.xp -= LOCAL_STAGES[exp.stage].needXp;
    exp.stage += 1;
    exp.hpPct = Math.min(1, exp.hpPct + 0.12);
    pushCapped(exp.log, `破境成功！本界修为迈入「${LOCAL_STAGES[exp.stage].name}」。`, MAX_EXP_LOG);

    // 伪道宗门：第 2 境埋下查探钩子；第 3~4 境暗抽根基与气血
    const WD = BALANCE.darkLaws.wei_dao_zong;
    if (world.darkLaws.includes('wei_dao_zong') && exp.sectIdx === 0 && !exp.brokenLaws.includes('wei_dao_zong')) {
      if (exp.stage === 2) {
        pushCapped(exp.log, '【异样端倪】第一仙宗大殿香火极盛，却隐约飘着一股化不开的铁锈血腥，似有古怪……', MAX_EXP_LOG);
      } else if (exp.stage >= 3) {
        world.lawTelemetry.wei_dao_zong.triggered += 1;
        exp.powerMod = Number((exp.powerMod * WD.debuffPowerMul).toFixed(4));
        exp.weiDaoDebuffAccum = Number((exp.weiDaoDebuffAccum * WD.debuffPowerMul).toFixed(4));
        const hpCut = exp.stage >= 4 ? WD.stage4HpLoss : WD.stage3HpLoss;
        exp.hpPct -= hpCut;
        pushCapped(exp.log, '【暗法则 · 伪道宗门】第一仙宗护山大阵骤变血祭炉，暗抽根基与气血！', MAX_EXP_LOG);
        if (exp.hpPct <= 0.04) {
          killExplorer(world, exp, '落入第一仙宗血祭大阵，道基被抽干献祭', 'wei_dao_zong');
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
    const allyBonus = exp.brokenLaws.includes('yin_guo_xue_shui') ? BALANCE.darkLaws.yin_guo_xue_shui.counterAllyPowerAdd : 0.04;
    p *= (1 + Math.min(0.21, exp.nativeAllies * allyBonus));
  }
  if (world.pioneerSoulSeals > 0) {
    p *= (1 + Math.min(0.12, world.pioneerSoulSeals * 0.04));
  }
  return Number(p.toFixed(3));
}

function adaptSlotsForBrokenLaws(exp) {
  let slots = [...exp.slots];
  if (exp.brokenLaws.includes('ni_feng_jie') && (slots[0] === 'law_2' || (exp.main === 'sword' && slots[0] === 'law_1'))) {
    slots[0] = 'guard';
  }
  if (exp.brokenLaws.includes('dao_guo_lv')) {
    slots = ['guard', 'law_2', 'basic', 'law_1', 'break'];
  }
  return slots;
}

function updateThreat(exp) {
  exp.threatScore = Number(
    (exp.stage * 16 + exp.nodesDestroyed * 34 + exp.brokenLaws.length * 20 + exp.baitCount * 10 + exp.kills * 12 + (exp.hasCloak ? -20 : 0)).toFixed(1)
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

/**
 * 造物主释放「蓄势预警天劫 / 虚晃假劫云」（P0-A 硬限流：
 * - 单名探索者整局最多吃 2 次天劫，且两次至少间隔 3 步；
 * - 全界整局假劫云最多 2 次，每次消耗 0.75 权柄点；真劫云消耗 1.0 权柄点）
 */
export function castTribulationWarning(world, targetExplorerId = null, isFake = false) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非降临期不可施法' };
  if (isFake && world.fakeTribUsed >= 2) return { ok: false, reason: '本界虚晃假劫云次数已达上限（2次）' };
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
    pushCapped(target.log, '【敛息斗篷】天穹劫云刚起便被斗篷隐去气机，预警自行消散！', MAX_EXP_LOG);
    return { ok: true, dodged: true, isFake };
  }

  target.pendingTrib = { isFake, issuedAtStep: target.steps };
  pushCapped(target.log, '【天劫预警】头顶九霄骤聚紫黑劫云，威压锁身！下一手须择「散宝避雷 / 宗门停步 / 硬扛淬体」拆招！', MAX_EXP_LOG);
  pushCapped(world.alerts, {
    hour: world.clockHour,
    level: 'info',
    text: isFake
      ? `【虚晃假劫云】消耗 0.75 权柄对${target.name}降下假劫云（余 ${2 - world.fakeTribUsed} 次）！`
      : `【真劫预警】消耗 1.0 权柄对${target.name}聚起紫霄真劫云！`,
  }, MAX_ALERTS);

  return { ok: true, targetId: target.id, isFake };
}

/** 探索者拆解预警天劫：scatter_dodge（散宝避雷） / sect_shelter（宗门避劫停1步） / body_temper（硬扛借雷淬体） */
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
    pushCapped(exp.log, trib.isFake
      ? `【中了虚晃计！】散出 ${lost.toFixed(2)} 亿宝物避雷，谁知头顶竟是造物主的假劫云！`
      : `【散宝避劫】果断舍弃 ${lost.toFixed(2)} 亿身外之物化作替劫灵阵，安然避过真雷！`, MAX_EXP_LOG);
    return { ok: true, wasFake: trib.isFake, response };
  }

  if (response === 'sect_shelter') {
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    pushCapped(exp.log, trib.isFake
      ? '【中了缓兵计】躲入宗门大阵停步 1 息避雷，岂料劫云竟是虚晃空壳，白耗 1 点精力！'
      : '【宗门避劫】耗 1 点精力暂避护山大阵之下，硬生生熬过了造物主紫霄真劫！', MAX_EXP_LOG);
    return { ok: true, wasFake: trib.isFake, response };
  }

  // body_temper：硬扛借雷淬体（高风险高回报赌命拆招！）
  if (trib.isFake) {
    exp.xp += 95;
    exp.powerMod = Number((exp.powerMod * 1.05).toFixed(4));
    pushCapped(exp.log, '【识破假劫云 · 借势冲关】毫不退缩直面劫云，识破虚晃反吸天地余威，修为 +95、战力 +5%！', MAX_EXP_LOG);
    checkStageAdvance(world, exp);
    return { ok: true, wasFake: true, response, bonus: true };
  }

  const bloodExtra = (world.darkLaws.includes('yin_guo_xue_shui') && !exp.brokenLaws.includes('yin_guo_xue_shui'))
    ? Math.min(0.32, exp.kills * BALANCE.darkLaws.yin_guo_xue_shui.perKillTribAdd)
    : 0;
  const dmg = 0.34 + rng() * 0.10 + bloodExtra - (exp.stage >= 4 ? 0.08 : 0);
  exp.hpPct -= dmg;
  if (exp.hpPct <= 0.03) {
    const causeLaw = bloodExtra > 0 ? 'yin_guo_xue_shui' : null;
    killExplorer(world, exp, '硬扛造物主紫霄真劫未过，身陨道消', causeLaw);
    return { ok: true, wasFake: false, response, killed: exp.status === 'dead' };
  }
  exp.powerMod = Number((exp.powerMod * 1.08).toFixed(4));
  exp.xp += 75;
  pushCapped(exp.log, `【借雷淬体成功！】硬吃 ${Math.round(dmg * 100)}% 雷伤竟未倒下，反借天威淬体战力 +8%！`, MAX_EXP_LOG);
  checkStageAdvance(world, exp);
  return { ok: true, wasFake: false, response, survived: true };
}

/** 造物主另外两种天道干预：empower_native（赐法守将） / avatar_ambush（守界化身半路伏击） */
export function creatorIntervene(world, kind, targetExplorerId = null, opts = {}) {
  if (kind === 'heaven_trib') return castTribulationWarning(world, targetExplorerId, Boolean(opts.isFake));
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非降临期不可干预' };
  if (world.authorityPoints < 1) return { ok: false, reason: '天道权柄点不足' };

  if (kind === 'empower_native') {
    world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
    world.interventionsUsed += 1;
    world.coreEmpowerStacks = Math.min(2, world.coreEmpowerStacks + 1);
    for (const n of world.nodes) if (!n.destroyed) n.empowerStacks = Math.min(2, n.empowerStacks + 1);
    pushCapped(world.alerts, { hour: world.clockHour, level: 'info', text: '【天道赐法】剩余阵眼与世界核心护佑全面提升！' }, MAX_ALERTS);
    return { ok: true, kind };
  }

  if (kind === 'avatar_ambush') {
    const active = world.explorers.filter((e) => e.status === 'active');
    const target = active.find((e) => e.id === targetExplorerId) || active.slice().sort((a, b) => b.threatScore - a.threatScore)[0];
    if (!target) return { ok: false, reason: '暂无可伏击目标' };

    world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
    world.interventionsUsed += 1;
    world.creatorActionSeq += 1;

    const attackerSpec = buildFighterSpec({
      id: target.id,
      name: target.name,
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
      name: `${world.avatarConfig.name}（半路伏击）`,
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
      killExplorer(world, target, '半路遭造物主守界化身伏击斩杀', findTriggeredBattleLaw(res));
    } else {
      world.avatarHpPct = Math.max(0.66, world.avatarHpPct - 0.16);
      target.hpPct = Math.max(0.24, res.A.hpPct);
      target.xp += 65;
      pushCapped(target.log, '【反杀伏击】半路击退守界化身，令其带伤退回界心！', MAX_EXP_LOG);
      checkStageAdvance(world, target);
    }
    return { ok: true, kind, targetId: target.id, fight: res };
  }

  return { ok: false, reason: `未知干预：${kind}` };
}

function executeCoreAssault(world, creator, exp) {
  const aliveNodesCount = world.nodes.filter((n) => !n.destroyed).length;
  const nodeShieldBoost = aliveNodesCount === 3 ? 1.54 : aliveNodesCount === 2 ? 1.32 : aliveNodesCount === 1 ? 1.14 : 1.00;
  const corePower = Number((world.creatorPower * 1.14 * nodeShieldBoost * (1 + world.coreEmpowerStacks * 0.11)).toFixed(3));

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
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
    exp.hpPct = Math.max(0.05, res.A.hpPct);
    pushCapped(exp.log, `【碎核夺界】激战 ${res.rounds} 合击败「${world.avatarConfig.name}」，一击震碎世界核心！`, MAX_EXP_LOG);
    settlePlunder(world, creator, exp);
  } else {
    world.avatarHpPct = Math.max(0.74, Math.min(1, res.B.hpPct + 0.18));
    killExplorer(world, exp, `界心决战败于${world.avatarConfig.name}之手`, findTriggeredBattleLaw(res));
  }
  return res;
}

/** P1-1：获取当前幕次剧情氛围与高光策略建议（供前端三幕剧本卡片直接渲染） */
export function getActScriptContext(world, exp) {
  if (!exp) return null;
  const aliveNodes = world.nodes.filter((n) => !n.destroyed).length;
  const raceLeader = getRaceBoard(world)[0];
  if (exp.act === 1) {
    return {
      act: 1,
      title: '第一幕 · 异象降生',
      atmosphere: `初降「${world.name}」，天际悬着模糊异象：${world.omens[0] || '灵气沉寂'}。前人残碑共 ${world.steles.length} 座，黑市挂密 ${world.intelMarket.length} 条。`,
      hints: [
        exp.sectIdx === -1 ? '三宗招徒各怀机缘：第一仙宗进境最猛，旧道残宗暗藏秘闻。' : `已拜入「${world.sects[exp.sectIdx].name}」，可借宗门底蕴稳步蓄力。`,
        world.intelMarket.length > 0 ? '界碑黑市已有游侠兜售暗法则情报，可花小钱避大坑。' : '多查异象与残碑，切忌盲目吞丹或狂闭死关。',
      ],
    };
  }
  if (exp.act === 2) {
    return {
      act: 2,
      title: '第二幕 · 规则试探与破律高光',
      atmosphere: `步入纪元末劫腹地，已识破 ${exp.knownLaws.length} 条暗法则、破除 ${exp.brokenLaws.length} 条命门；界内巡界守卫已开始警觉外来者。`,
      hints: [
        exp.knownLaws.some((id) => !exp.brokenLaws.includes(id))
          ? '手握未破暗法则线索！继续探查即可解锁反利用高光绝招（毒丹暗投/反夺血炉/燃寿换境）。'
          : '暗律局势渐明，抓紧冲境备战外围阵眼，或见好就收趁血线健康抽身撤离。',
        exp.pendingTrib ? '警告：头顶天劫预警已悬！须即刻抉择散宝、避劫或硬扛淬体！' : `剩余精力 ${exp.energyLeft} 点，量力规划破阵节奏。`,
      ],
    };
  }
  return {
    act: 3,
    title: '第三幕 · 破阵竞速与界心决战',
    atmosphere: `外围尚存 ${aliveNodes}/3 座阵眼，先锋魂印已聚 ${world.pioneerSoulSeals} 道${raceLeader ? `；竞速榜首「${raceLeader.name}」已破 ${raceLeader.nodesDestroyed} 阵` : ''}！`,
    hints: [
      world.sleepShieldActive
        ? `当前非黄金决战窗，核心罩有「天道眠盾」（${world.goldenWindowStart}h 解除），可先拆阵或兵临核心静候开窗！`
        : '黄金决战窗正开！核心护罩已解，此刻击碎界心即可独吞或瓜分 100% 催熟池！',
      '攻打未知阵眼若无把握，可先侦查（scoutFirst）以防落入造物主「局中局」死匣！',
    ],
  };
}

/**
 * 探索者执行 1 步「3 幕异界修仙」行动（消耗 1 点精力，推进 80~150 仙年）。
 */
export function stepExplorer(world, creator, explorerId, action = { type: 'cultivate' }) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };

  // 若有造物主预警天劫，优先拆招（不另扣常规步数）
  if (exp.pendingTrib) {
    return resolveTribulation(world, explorerId, action.tribResponse || 'sect_shelter');
  }

  // 若精力耗尽且还没撤退/攻核，仅允许撤退或发起最后攻核
  if (exp.energyLeft <= 0 && action.type !== 'extract_retreat' && action.type !== 'assault_core') {
    action = { type: 'assault_core' };
  }

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = exp.steps <= 3 ? 1 : exp.steps <= 10 ? 2 : 3;

  const rng = derivedRng(world.seed, exp.id, exp.actSeq);
  const yearStep = 85 + Math.floor(rng() * 65);
  world.currentYear += yearStep;
  world.endgameYearsLeft = Math.max(0, world.endgameYearsLeft - yearStep);

  // 绝灵潮：仅探索与战斗步计入潮汐周期（吃药/拜宗不计！）
  const isTideAction = ['explore', 'assault_node', 'assault_core'].includes(action.type);
  if (isTideAction) {
    exp.tideSteps += 1;
    const JL = BALANCE.darkLaws.jue_ling_chao;
    if (world.darkLaws.includes('jue_ling_chao') && exp.tideSteps % JL.everySteps === 0 && !exp.brokenLaws.includes('jue_ling_chao')) {
      world.lawTelemetry.jue_ling_chao.triggered += 1;
      exp.hpPct = Math.max(0.08, exp.hpPct - JL.exploreHpLoss);
      pushCapped(exp.log, `【暗法则 · 绝灵潮】界内灵潮骤退，气海反震损及 ${Math.round(JL.exploreHpLoss * 100)}% 气血。`, MAX_EXP_LOG);
    }
  }

  // 1. 探查异象与残碑 / 反利用暗法则破局
  if (action.type === 'read_clues') {
    const unknown = world.darkLaws.filter((id) => !exp.knownLaws.includes(id));
    const unBroken = world.darkLaws.filter((id) => exp.knownLaws.includes(id) && !exp.brokenLaws.includes(id));
    const bonus = (exp.hasMingtong ? 0.30 : 0) + (exp.sectIdx === 2 ? 0.16 : 0) + exp.intelligence * 0.26 - world.clueHardnessBonus;

    if (unBroken.length > 0 && rng() < Math.min(0.95, Math.max(0.35, 0.56 + bonus))) {
      const targetLaw = unBroken[0];
      addUnique(exp.brokenLaws, targetLaw);
      if (world.lawTelemetry[targetLaw]) world.lawTelemetry[targetLaw].countered += 1;

      // 破律高光反利用效果！
      if (targetLaw === 'wei_dao_zong') {
        // P0-6：破律后全额清零前期虚弱 debuff，并反夺血炉额外 +15% 战力 + 开局血傀护盾！
        if (exp.weiDaoDebuffAccum < 1) {
          exp.powerMod = Number((exp.powerMod / exp.weiDaoDebuffAccum).toFixed(4));
          exp.weiDaoDebuffAccum = 1.0;
        }
        exp.powerMod = Number((exp.powerMod * (1 + BALANCE.darkLaws.wei_dao_zong.counterPowerBonus)).toFixed(4));
        exp.bloodPuppetShield = true;
        if (exp.sectIdx === 0) exp.sectIdx = 2;
      } else if (targetLaw === 'zhe_shou_dao' && !exp.usedBurnLifeJump && exp.lifespan > 25) {
        // P0-B：真扣寿元发动「燃寿换境」（绝不先 +18 再 -18 白嫖！）
        exp.usedBurnLifeJump = true;
        exp.lifespan = Math.max(15, exp.lifespan - BALANCE.darkLaws.zhe_shou_dao.counterBurnLife);
        exp.xp += BALANCE.darkLaws.zhe_shou_dao.counterJumpXp;
        pushCapped(exp.log, `【燃寿换境】主动燃去 ${BALANCE.darkLaws.zhe_shou_dao.counterBurnLife} 点寿元（余 ${exp.lifespan}），修为暴涨 +${BALANCE.darkLaws.zhe_shou_dao.counterJumpXp}！`, MAX_EXP_LOG);
      }

      exp.xp += 85;
      pushCapped(exp.log, `【破律高光 · ${DARK_LAW_BY_ID[targetLaw].counterName}】悟透「${DARK_LAW_BY_ID[targetLaw].name}」反制绝招，修为顿悟大增！`, MAX_EXP_LOG);
    } else if (unknown.length > 0) {
      exp.clueProgress += Math.max(0.32, 0.54 + bonus * 0.65);
      if (exp.clueProgress >= 0.90) {
        exp.clueProgress = 0;
        const found = pickFrom(unknown, rng);
        addUnique(exp.knownLaws, found);
        if (world.lawTelemetry[found]) world.lawTelemetry[found].discovered += 1;
        pushCapped(exp.log, `【识破暗律】抽丝剥茧查明本界隐藏暗法则——「${DARK_LAW_BY_ID[found].name}」！`, MAX_EXP_LOG);
        if (!exp.hasCloak) {
          pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: `【暗律泄密】${exp.name}识破了「${DARK_LAW_BY_ID[found].name}」！` }, MAX_ALERTS);
        }
      } else {
        exp.xp += 28;
        pushCapped(exp.log, '探查古迹残痕，察觉此界天道隐有异常，尚差一步印证。', MAX_EXP_LOG);
      }
    } else {
      exp.xp += 55;
      pushCapped(exp.log, '本界暗律已尽数洞明，静心参悟得少许修为。', MAX_EXP_LOG);
    }
    checkStageAdvance(world, exp);
    updateThreat(exp);
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 2. 择宗拜师（第一幕入境事件）
  if (action.type === 'join_sect') {
    const idx = Math.max(0, Math.min(2, Number(action.sectIdx ?? 1)));
    exp.sectIdx = idx;
    const sect = world.sects[idx];
    exp.xp += idx === 0 ? 78 : idx === 1 ? 52 : 42;
    pushCapped(exp.log, `拜入「${sect.name}」（${sect.rank}）。`, MAX_EXP_LOG);
    if (idx === 2 && world.darkLaws.includes('wei_dao_zong') && !exp.knownLaws.includes('wei_dao_zong')) {
      addUnique(exp.knownLaws, 'wei_dao_zong');
      world.lawTelemetry.wei_dao_zong.discovered += 1;
      pushCapped(exp.log, '旧道长老私下密告：「切莫轻信第一仙宗，其护山大阵实乃血祭炉！」', MAX_EXP_LOG);
    }
    checkStageAdvance(world, exp);
    updateThreat(exp);
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 3. 闭关冲境
  if (action.type === 'cultivate') {
    const sect = exp.sectIdx >= 0 ? world.sects[exp.sectIdx] : null;
    // 伪道宗门仅前 2 阶给超香经验加成
    const sectMul = sect ? (sect.isFakeBloodAltar && exp.stage >= 2 ? 1.15 : sect.xpBonus) : 1.0;
    const jadeMul = exp.hasJadeMarrow ? 1.22 : 1.0;
    const hasZheShou = world.darkLaws.includes('zhe_shou_dao');
    const brokeZheShou = exp.brokenLaws.includes('zhe_shou_dao');
    const hardMode = action.mode !== 'steady';

    let xpGain = (hardMode ? 90 : 68) * sectMul * jadeMul;
    let lifeCost = hardMode ? 12 : 7;

    if (hasZheShou) {
      if (brokeZheShou) {
        xpGain *= 1.38;
        lifeCost = 5;
      } else {
        world.lawTelemetry.zhe_shou_dao.triggered += 1;
        xpGain *= BALANCE.darkLaws.zhe_shou_dao.cultXpMul;
        lifeCost *= BALANCE.darkLaws.zhe_shou_dao.cultLifeMul;
        pushCapped(exp.log, '【暗法则 · 折寿道】闭关神速近乎翻倍，然双鬓骤白，寿元剧损三倍！', MAX_EXP_LOG);
      }
    }

    exp.xp += Math.round(xpGain);
    exp.lifespan -= lifeCost;
    if (exp.lifespan <= 0) {
      killExplorer(world, exp, '贪恋速成苦修，寿元尽枯坐化于洞府', hasZheShou ? 'zhe_shou_dao' : null);
      return { ok: true, explorer: exp };
    }
    checkStageAdvance(world, exp);
    updateThreat(exp);
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 4. 游历奇遇与采特产（从有限自然灵气池划拨，第 4 步起遇真实巡界拦截！）
  if (action.type === 'explore') {
    const wantLoot = world.rangerTicketValueYi * (0.185 + rng() * 0.145);
    const gotLoot = drawNaturalAura(world, wantLoot);
    exp.lootValueYi = Number((exp.lootValueYi + gotLoot).toFixed(3));
    exp.xp += 45 + Math.round(rng() * 24);
    exp.lifespan -= 4;

    // P0-7：游侠与探索者第 4 步起面临本界「巡界土著/暗险禁制拦截」（敛息斗篷略降巡界遭遇率）
    const patrolProb = Math.max(0.10, 0.22 + world.patrolHazardBonus - (exp.hasCloak ? 0.06 : 0));
    if (exp.steps >= 4 && rng() < patrolProb) {
      const patrolDmg = 0.22 + rng() * 0.16;
      exp.hpPct -= patrolDmg;
      if (exp.hpPct <= 0.04) {
        killExplorer(world, exp, '游历采宝遭本界巡界土著与残阵围杀陨落', null);
        return { ok: true, explorer: exp };
      }
      if (exp.hpPct < 0.42 && exp.lootValueYi > 0) {
        const dropped = Number((exp.lootValueYi * 0.28).toFixed(3));
        exp.lootValueYi = Number((exp.lootValueYi - dropped).toFixed(3));
        world.naturalAuraPoolYi = Number((world.naturalAuraPoolYi + dropped).toFixed(3));
        pushCapped(exp.log, `【巡界拦截】遭本界土著伏击重创，断尾丢弃 ${dropped.toFixed(2)} 亿特产才杀出重围！`, MAX_EXP_LOG);
      } else {
        pushCapped(exp.log, `【巡界拦截】古迹巡界守卫突袭，硬撼一合损血 ${Math.round(patrolDmg * 100)}%。`, MAX_EXP_LOG);
      }
    }

    // 诱饵古宝事件
    if (rng() < 0.56) {
      if (action.takeBait) {
        exp.baitCount += 1;
        const baitBonus = drawNaturalAura(world, world.rangerTicketValueYi * 0.24);
        exp.lootValueYi = Number((exp.lootValueYi + baitBonus).toFixed(3));
        exp.powerMod = Number((exp.powerMod * 1.02).toFixed(4));
        if (world.darkLaws.includes('tan_lan_mi_wu') && !exp.brokenLaws.includes('tan_lan_mi_wu')) {
          world.lawTelemetry.tan_lan_mi_wu.triggered += 1;
          pushCapped(exp.log, `夺得一件光华夺目的诱饵古宝（累计 ${exp.baitCount} 件），丝丝贪雾缠上神魂。`, MAX_EXP_LOG);
        }
      }
    }

    // 遭遇土著修士事件
    if (rng() < 0.50) {
      if (action.killNative) {
        exp.kills += 1;
        exp.lootValueYi = Number((exp.lootValueYi + drawNaturalAura(world, world.rangerTicketValueYi * 0.20)).toFixed(3));
        exp.xp += 35;
        if (world.darkLaws.includes('yin_guo_xue_shui') && !exp.brokenLaws.includes('yin_guo_xue_shui')) {
          world.lawTelemetry.yin_guo_xue_shui.triggered += 1;
          world.authorityPoints = Math.min(world.authorityMax, Number((world.authorityPoints + 1).toFixed(2)));
          pushCapped(world.alerts, { hour: world.clockHour, level: 'success', text: `【因果血税】${exp.name}杀戮土著，为你充能 +1 天道权柄！` }, MAX_ALERTS);
        }
      } else {
        exp.nativeAllies += 1;
        exp.xp += exp.brokenLaws.includes('yin_guo_xue_shui') ? 48 : 28;
      }
    }

    // 游历发现暗法则线索
    if (rng() < Math.max(0.10, (exp.hasMingtong ? 0.42 : 0.22) - world.clueHardnessBonus)) {
      const unknown = world.darkLaws.filter((id) => !exp.knownLaws.includes(id));
      if (unknown.length > 0) {
        const found = pickFrom(unknown, rng);
        addUnique(exp.knownLaws, found);
        if (world.lawTelemetry[found]) world.lawTelemetry[found].discovered += 1;
        pushCapped(exp.log, `游历途中撞破异象，识破暗法则「${DARK_LAW_BY_ID[found].name}」！`, MAX_EXP_LOG);
      }
    }

    checkStageAdvance(world, exp);
    updateThreat(exp);
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 5. 服丹调息
  if (action.type === 'heal_pill') {
    const hasPoison = world.darkLaws.includes('ni_dan_du');
    if (hasPoison && !exp.brokenLaws.includes('ni_dan_du')) {
      world.lawTelemetry.ni_dan_du.triggered += 1;
      exp.hpPct -= 0.34 * BALANCE.darkLaws.ni_dan_du.reverseMul;
      pushCapped(exp.log, '【暗法则 · 逆丹毒】吞服回春仙丹引爆剧毒反噬，气血倒泻！', MAX_EXP_LOG);
      if (exp.hpPct <= 0.02) {
        killExplorer(world, exp, '服丹疗伤触发逆丹毒，气血倒泻暴毙', 'ni_dan_du');
        return { ok: true, explorer: exp };
      }
      if (!exp.knownLaws.includes('ni_dan_du')) {
        addUnique(exp.knownLaws, 'ni_dan_du');
        world.lawTelemetry.ni_dan_du.discovered += 1;
      }
    } else {
      exp.hpPct = Math.min(1, exp.hpPct + 0.36);
      pushCapped(exp.log, hasPoison ? '【辟谷食气】弃丹调息稳步复元。' : '服下护命灵丹调息，气血大复。', MAX_EXP_LOG);
    }
    return { ok: true, explorer: exp, actContext: getActScriptContext(world, exp) };
  }

  // 6. 游侠携宝撤退（P0-7：取消 30% 无条件退票 + 界门撤离检定 + 15% 过界折损！）
  if (action.type === 'extract_retreat') {
    // 仅刚进门未走满 1 步允许反悔退 80% 押金
    if (exp.steps <= 1) {
      exp.status = 'retreated';
      const refund = Number((exp.ticketPaidYi * 0.80).toFixed(3));
      exp.rewardYi = refund;
      exp.netProfitYi = Number((refund - exp.ticketPaidYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + refund).toFixed(3));
      return { ok: true, explorer: exp };
    }

    // 界门撤离检定：血线越低、携带宝物越重，被界门罡风/守卫截击的风险越大！
    const failProb = Math.min(0.32, Math.max(0.12, 0.145 + (1 - exp.hpPct) * 0.24 + world.patrolHazardBonus * 0.45 - (exp.hasCloak ? 0.04 : 0)));
    if (rng() < failProb) {
      // 撤离截击：五成概率当场陨落、五成概率丢弃全部战利品空手逃命！
      if (rng() < 0.45 && exp.hpPct < 0.72) {
        killExplorer(world, exp, '携宝强闯界门遭罡风与守卫截杀陨落', null);
        return { ok: true, explorer: exp };
      }
      world.naturalAuraPoolYi = Number((world.naturalAuraPoolYi + exp.lootValueYi * 0.6).toFixed(3));
      exp.lootValueYi = 0;
      exp.status = 'retreated';
      exp.rewardYi = exp.intelEarnedYi;
      exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
      pushCapped(exp.log, '【狼狈逃生】界门撤离遭守卫截杀，无奈丢光全部特产才保住一命！', MAX_EXP_LOG);
      return { ok: true, explorer: exp, retreatIntercepted: true };
    }

    // 成功撤离：交 15% 过界折损，不退门票！
    exp.status = 'retreated';
    const toll = Number((exp.lootValueYi * BALANCE.economy.retreatTollRatio).toFixed(3));
    const keptLoot = Number((exp.lootValueYi - toll).toFixed(3));
    world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + toll).toFixed(3));
    const totalGot = Number((keptLoot + exp.intelEarnedYi).toFixed(3));
    exp.rewardYi = totalGot;
    exp.netProfitYi = Number((totalGot - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
    world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + totalGot).toFixed(3));
    pushCapped(exp.log, `【携宝脱身】过界折损 ${toll.toFixed(2)} 亿，安全带回 ${totalGot.toFixed(2)} 亿（净盈亏 ${exp.netProfitYi >= 0 ? '+' : ''}${exp.netProfitYi.toFixed(2)} 亿）。`, MAX_EXP_LOG);
    return { ok: true, explorer: exp };
  }

  // 7. 攻打外围阵眼（P0-C：真实玩家可交互的局中局侦查判定，彻底删除偷读 intelligence！）
  if (action.type === 'assault_node') {
    const aliveNodes = world.nodes.filter((n) => !n.destroyed);
    if (aliveNodes.length === 0) return { ok: false, reason: '三座阵眼已全破，请直取核心' };
    const node = aliveNodes.find((n) => n.idx === action.nodeIdx) || aliveNodes[0];

    let guardStartHpPct = 1.0;
    let decoyCountered = false;
    let decoyHit = false;
    if (action.scoutFirst && exp.energyLeft > 0) {
      exp.energyLeft = Math.max(0, exp.energyLeft - 1);
    }
    if (node.isDecoyTrap && !node.decoyTriggered) {
      node.decoyTriggered = true;
      const canSeeThrough = exp.knownLaws.length >= 1 || exp.nodesDestroyed >= 1 || Boolean(action.scoutFirst);
      if (canSeeThrough) {
        decoyCountered = true;
        guardStartHpPct = 0.92; // 反伤该阵眼守将 8% 气血！
        pushCapped(exp.log, `【识破局中局！】提前洞察「${node.name}」暗藏死匣，反手引爆令守将先损 8% 气血！`, MAX_EXP_LOG);
      } else {
        decoyHit = true;
        exp.hpPct = Math.max(0.15, exp.hpPct - world.decoyTrapDamagePct);
        pushCapped(exp.log, `【中了局中局！】鲁莽强拆「${node.name}」触发造物主死匣暗禁，先吃 ${Math.round(world.decoyTrapDamagePct * 100)}% 暗伤！`, MAX_EXP_LOG);
      }
    }

    const attackerSpec = buildFighterSpec({
      id: exp.id,
      name: exp.name,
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
      id: `node_${node.idx}`,
      name: node.guardName,
      main: node.law,
      power: Number((node.powerBase * (1 + node.empowerStacks * 0.13)).toFixed(3)),
      hpPct: guardStartHpPct,
      slots: ['guard', 'law_1', 'basic', 'law_2', 'break'],
      form: node.idx === 0 ? 'split' : node.idx === 1 ? 'charge' : 'breach',
      tactics: [{ when: 'self_low', do: 'guard_up' }, { when: 'foe_shield', do: 'break_shield' }],
      feintSlot: 3,
      feintTell: 'heal',
      interventions: 0,
      isWorldGuard: true,
    });

    const res = runYidaoFight({
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|node${node.idx}|${exp.id}|${exp.actSeq}`,
      autoIntelligenceA: exp.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    });
    recordBattleDarkLawTelemetry(world, exp, res);

    if (res.winner === 'A') {
      node.destroyed = true;
      node.destroyedBy = exp.id;
      exp.nodesDestroyed += 1;
      world.pioneerSoulSeals += 1;
      exp.hpPct = Math.max(0.20, res.A.hpPct);
      exp.xp += 85;
      const fragLoot = drawNaturalAura(world, world.ticketValueYi * 0.25);
      exp.lootValueYi = Number((exp.lootValueYi + fragLoot).toFixed(3));
      pushCapped(exp.log, `【破阵成功 · 留先锋魂印】激战 ${res.rounds} 合斩破「${node.name}」，获界核碎片并留魂印助阵！`, MAX_EXP_LOG);
      pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: `【阵眼告破】${exp.name}击碎「${node.name}」（余 ${world.nodes.filter((n) => !n.destroyed).length}/3）！` }, MAX_ALERTS);
      checkStageAdvance(world, exp);
    } else {
      killExplorer(world, exp, `攻打${node.name}力战陨落`, findTriggeredBattleLaw(res));
    }
    updateThreat(exp);
    return { ok: true, explorer: exp, fight: res, decoyCountered, decoyHit, actContext: getActScriptContext(world, exp) };
  }

  // 8. 直面世界核心（游侠行令不可攻核；检查「天道眠盾」：非黄金窗锁定为兵临核心，进入黄金窗立刻决战！）
  if (action.type === 'assault_core') {
    if (exp.entryMode === 'ranger') {
      return stepExplorer(world, creator, explorerId, { type: 'extract_retreat' });
    }
    if (world.sleepShieldActive) {
      exp.status = 'staged_at_core';
      pushCapped(exp.log, `【兵临核心 · 天道眠盾】已抵界心门前，待黄金决战窗（${world.goldenWindowStart}h）开启即刻破核！`, MAX_EXP_LOG);
      pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: `【兵临城下】${exp.name}已抵世界核心外（天道眠盾暂拦），黄金窗开启即战！` }, MAX_ALERTS);
      return { ok: true, explorer: exp, blockedBySleepShield: true, actContext: getActScriptContext(world, exp) };
    }
    const fight = executeCoreAssault(world, creator, exp);
    return { ok: true, explorer: exp, fight, actContext: getActScriptContext(world, exp) };
  }

  return { ok: false, reason: `未知行动：${action.type}` };
}

// =========================================================================
// 交互式手打「弈道盘」桥接接口（完全复用上述真实状态机账本，不改变任何自动推演逻辑）
// =========================================================================

/** 造物主派守界化身亲自截杀：准备手打弈道盘会话配置（造物主化身作为 A 侧亲操） */
export function prepareAmbushBattle(world, targetExplorerId = null) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '非降临期不可干预' };
  if (world.authorityPoints < 1) return { ok: false, reason: '天道权柄点不足（需 1 点）' };
  const active = world.explorers.filter((e) => e.status === 'active');
  const target = active.find((e) => e.id === targetExplorerId) || active.slice().sort((a, b) => b.threatScore - a.threatScore)[0];
  if (!target) return { ok: false, reason: '当前界内暂无可截杀的活跃降临者' };

  world.authorityPoints = Number((world.authorityPoints - 1).toFixed(2));
  world.interventionsUsed += 1;
  world.creatorActionSeq += 1;

  const creatorSpec = buildFighterSpec({
    id: 'creator_avatar_ambush',
    name: `${world.avatarConfig.name}（亲临截杀）`,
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
    main: target.main,
    power: computeExplorerPower(world, target),
    hpPct: target.hpPct,
    slots: adaptSlotsForBrokenLaws(target),
    form: target.form,
    tactics: target.tactics,
    feintSlot: 2,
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
    subtitle: '你正亲自执掌守界化身，在半道拦截域外入侵者！',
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

/** 造物主化身截杀战果回写 */
export function commitAmbushBattle(world, prep, fightRes) {
  const target = world.explorers.find((e) => e.id === prep.targetId);
  if (!target) return { ok: false, reason: '目标探索者不存在' };
  recordBattleDarkLawTelemetry(world, target, fightRes);
  if (fightRes.winner === 'A') {
    world.avatarHpPct = Math.max(0.75, Math.min(1, fightRes.A.hpPct + 0.15));
    killExplorer(world, target, '半路遭造物主亲临化身截杀陨落', findTriggeredBattleLaw(fightRes));
    pushCapped(world.alerts, { hour: world.clockHour, level: 'success', text: `【亲临斩敌】守界化身激战 ${fightRes.rounds} 合斩杀${target.name}！` }, MAX_ALERTS);
  } else {
    world.avatarHpPct = Math.max(0.66, world.avatarHpPct - 0.16);
    target.hpPct = Math.max(0.24, fightRes.B.hpPct);
    target.xp += 65;
    pushCapped(target.log, '【反杀截击】半路击退造物主亲临化身，令其带伤退回界心！', MAX_EXP_LOG);
    pushCapped(world.alerts, { hour: world.clockHour, level: 'warn', text: `【截杀受挫】${target.name}险胜脱身，守界化身退回界心调息。` }, MAX_ALERTS);
    checkStageAdvance(world, target);
  }
  updateThreat(target);
  return { ok: true, winner: fightRes.winner, target };
}

/** 降临者手打攻打外围阵眼：推进精力、处理局中局死匣并返回弈道盘配置 */
export function prepareNodeAssaultBattle(world, explorerId, nodeIdx, scoutFirst = false) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };
  if (exp.pendingTrib) return { ok: false, reason: '头顶劫云压顶，请先拆解天劫预警' };
  const aliveNodes = world.nodes.filter((n) => !n.destroyed);
  if (aliveNodes.length === 0) return { ok: false, reason: '三座阵眼已全破，请直取世界核心' };
  const node = aliveNodes.find((n) => n.idx === Number(nodeIdx)) || aliveNodes[0];

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = exp.steps <= 3 ? 1 : exp.steps <= 10 ? 2 : 3;

  const rng = derivedRng(world.seed, exp.id, exp.actSeq);
  const yearStep = 85 + Math.floor(rng() * 65);
  world.currentYear += yearStep;
  world.endgameYearsLeft = Math.max(0, world.endgameYearsLeft - yearStep);

  // 绝灵潮
  exp.tideSteps += 1;
  const JL = BALANCE.darkLaws.jue_ling_chao;
  let tideNote = '';
  if (world.darkLaws.includes('jue_ling_chao') && exp.tideSteps % JL.everySteps === 0 && !exp.brokenLaws.includes('jue_ling_chao')) {
    world.lawTelemetry.jue_ling_chao.triggered += 1;
    exp.hpPct = Math.max(0.08, exp.hpPct - JL.exploreHpLoss);
    tideNote = `途经绝灵潮骤退，气血先损 ${Math.round(JL.exploreHpLoss * 100)}%。`;
    pushCapped(exp.log, `【暗法则 · 绝灵潮】界内灵潮骤退，气海反震损及 ${Math.round(JL.exploreHpLoss * 100)}% 气血。`, MAX_EXP_LOG);
  }

  let guardStartHpPct = 1.0;
  let decoyCountered = false;
  let decoyHit = false;
  let decoyNote = '';
  if (scoutFirst && exp.energyLeft > 0) {
    exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  }
  if (node.isDecoyTrap && !node.decoyTriggered) {
    node.decoyTriggered = true;
    const canSeeThrough = exp.knownLaws.length >= 1 || exp.nodesDestroyed >= 1 || Boolean(scoutFirst);
    if (canSeeThrough) {
      decoyCountered = true;
      guardStartHpPct = 0.92;
      decoyNote = `【识破局中局】提前洞察死匣并反手引爆，守将开局先损 8% 气血！`;
      pushCapped(exp.log, `【识破局中局！】提前洞察「${node.name}」暗藏死匣，反手引爆令守将先损 8% 气血！`, MAX_EXP_LOG);
    } else {
      decoyHit = true;
      exp.hpPct = Math.max(0.15, exp.hpPct - world.decoyTrapDamagePct);
      decoyNote = `【中了局中局】鲁莽强拆触动死匣暗禁，开局先吃 ${Math.round(world.decoyTrapDamagePct * 100)}% 暗伤！`;
      pushCapped(exp.log, `【中了局中局！】鲁莽强拆「${node.name}」触发造物主死匣暗禁，先吃 ${Math.round(world.decoyTrapDamagePct * 100)}% 暗伤！`, MAX_EXP_LOG);
    }
  }

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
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
    id: `node_${node.idx}`,
    name: node.guardName,
    main: node.law,
    power: Number((node.powerBase * (1 + node.empowerStacks * 0.13)).toFixed(3)),
    hpPct: guardStartHpPct,
    slots: ['guard', 'law_1', 'basic', 'law_2', 'break'],
    form: node.idx === 0 ? 'split' : node.idx === 1 ? 'charge' : 'breach',
    tactics: [{ when: 'self_low', do: 'guard_up' }, { when: 'foe_shield', do: 'break_shield' }],
    feintSlot: 3,
    feintTell: 'heal',
    interventions: 0,
    isWorldGuard: true,
  });

  return {
    ok: true,
    kind: 'node',
    title: `强攻外围阵眼 · ${node.name}`,
    subtitle: [decoyNote, tideNote].filter(Boolean).join(' ') || `击破阵眼可大幅削弱核心护罩并留下先锋魂印！`,
    explorerId: exp.id,
    nodeIdx: node.idx,
    decoyCountered,
    decoyHit,
    sessionConfig: {
      specA: attackerSpec,
      specB: defenderSpec,
      seed: `${world.seed}|node${node.idx}|${exp.id}|${exp.actSeq}`,
      interactive: true,
      autoIntelligenceA: exp.intelligence,
      darkLaws: world.darkLaws,
      tieBreak: 'defender',
      keepLog: true,
    },
  };
}

/** 降临者攻打阵眼战果回写 */
export function commitNodeAssaultBattle(world, prep, fightRes) {
  const exp = world.explorers.find((e) => e.id === prep.explorerId);
  const node = world.nodes.find((n) => n.idx === prep.nodeIdx);
  if (!exp || !node) return { ok: false, reason: '阵眼或探索者不存在' };
  recordBattleDarkLawTelemetry(world, exp, fightRes);

  if (fightRes.winner === 'A') {
    node.destroyed = true;
    node.destroyedBy = exp.id;
    exp.nodesDestroyed += 1;
    world.pioneerSoulSeals += 1;
    exp.hpPct = Math.max(0.20, fightRes.A.hpPct);
    exp.xp += 85;
    const fragLoot = drawNaturalAura(world, world.ticketValueYi * 0.25);
    exp.lootValueYi = Number((exp.lootValueYi + fragLoot).toFixed(3));
    pushCapped(exp.log, `【破阵成功 · 留先锋魂印】激战 ${fightRes.rounds} 合斩破「${node.name}」，获 ${fragLoot.toFixed(2)} 亿界核碎片并留魂印助阵！`, MAX_EXP_LOG);
    pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: `【阵眼告破】${exp.name}击碎「${node.name}」（余 ${world.nodes.filter((n) => !n.destroyed).length}/3）！` }, MAX_ALERTS);
    checkStageAdvance(world, exp);
  } else {
    killExplorer(world, exp, `攻打${node.name}力战陨落`, findTriggeredBattleLaw(fightRes));
  }
  updateThreat(exp);
  return { ok: true, explorer: exp, node, winner: fightRes.winner };
}

/** 降临者手打攻打世界核心：检查行令与天道眠盾，若可决战则返回弈道盘会话配置 */
export function prepareCoreAssaultBattle(world, creator, explorerId) {
  if (world.phase !== 'open' && world.phase !== 'rush') return { ok: false, reason: '世界当前不可行动' };
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp || exp.status !== 'active') return { ok: false, reason: '探索者当前不可行动' };
  if (exp.pendingTrib) return { ok: false, reason: '头顶劫云压顶，请先拆解天劫预警' };
  if (exp.entryMode === 'ranger') return { ok: false, reason: '游侠行令不可攻打世界核心，请携宝撤离' };

  exp.actSeq += 1;
  exp.steps += 1;
  exp.energyLeft = Math.max(0, exp.energyLeft - 1);
  exp.act = 3;

  if (world.sleepShieldActive) {
    exp.status = 'staged_at_core';
    pushCapped(exp.log, `【兵临核心 · 天道眠盾】已抵界心门前，待黄金决战窗（${world.goldenWindowStart}h）开启即刻破核！`, MAX_EXP_LOG);
    pushCapped(world.alerts, { hour: world.clockHour, level: 'danger', text: `【兵临城下】${exp.name}已抵世界核心外（天道眠盾暂拦），黄金窗开启即战！` }, MAX_ALERTS);
    return { ok: true, blockedBySleepShield: true, explorer: exp };
  }

  const aliveNodesCount = world.nodes.filter((n) => !n.destroyed).length;
  const nodeShieldBoost = aliveNodesCount === 3 ? 1.54 : aliveNodesCount === 2 ? 1.32 : aliveNodesCount === 1 ? 1.14 : 1.00;
  const corePower = Number((world.creatorPower * 1.14 * nodeShieldBoost * (1 + world.coreEmpowerStacks * 0.11)).toFixed(3));

  const attackerSpec = buildFighterSpec({
    id: exp.id,
    name: exp.name,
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
    title: `界心总攻 · 决战 ${world.avatarConfig.name}`,
    subtitle: `外围尚存 ${aliveNodesCount} 座阵眼（护佑倍率 ${nodeShieldBoost.toFixed(2)}x），破此化身即可夺取 ${world.prizePoolValueYi.toFixed(2)} 亿催熟池！`,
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

/** 降临者攻打世界核心战果回写 */
export function commitCoreAssaultBattle(world, creator, prep, fightRes) {
  const exp = world.explorers.find((e) => e.id === prep.explorerId);
  if (!exp) return { ok: false, reason: '探索者不存在' };
  recordBattleDarkLawTelemetry(world, exp, fightRes);

  if (fightRes.winner === 'A') {
    exp.status = 'broke_core';
    exp.hpPct = Math.max(0.05, fightRes.A.hpPct);
    pushCapped(exp.log, `【碎核夺界】激战 ${fightRes.rounds} 合击败「${world.avatarConfig.name}」，一击震碎世界核心！`, MAX_EXP_LOG);
    settlePlunder(world, creator, exp);
  } else {
    world.avatarHpPct = Math.max(0.74, Math.min(1, fightRes.B.hpPct + 0.18));
    killExplorer(world, exp, `界心决战败于${world.avatarConfig.name}之手`, findTriggeredBattleLaw(fightRes));
  }
  updateThreat(exp);
  return { ok: true, explorer: exp, winner: fightRes.winner, worldResult: world.result };
}
