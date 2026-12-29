/**
 * 修仙世界演化模拟器 · 单一真值配置源（src/engine/worldConfig.js）
 *
 * 彻底告别卡牌/棋盘/扫雷，定义纯正修仙世界模拟器的静态数据与规则常量：
 * - 6 片相连的真实山河疆域（中州灵脉 / 南荒药谷 / 北境断剑原 / 东海云泽 / 西漠血墟 / 太古禁渊）
 * - 4 档封门演化时长（速局 1.5 万年 / 半日 4.5 万年 / 一日 10 万年 / 绝世 24 万年）× 5 档投入
 * - 4 种世界基础生态倾向（100% 消耗大宗库存：仙晶/星砂/混沌材，0 稀缺硬通货）
 * - 6 条写入世界物理模拟规则的逆天暗法则（100% 0 仙晶/0 星砂，纯耗稀缺货：轮回点/器魂精魄/近海异料/世界本源）
 * - 完整修仙境界阶梯（炼气 → 大罗金仙）与宗门道统、人物名录池
 * - 零 Set，纯可 JSON 序列化数据结构
 */

import {
  BALANCE,
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  RESOURCE_KEYS,
  RESOURCE_META,
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  INVEST_TIERS,
  INVEST_TIER_BY_ID,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  LAW_BY_ID,
  resolveTierInvest,
  scaleBundle,
  normalizeBundle,
  addBundles,
  bundleValueYi,
} from './laws.js';

export const SIM_RULE_VERSION = 'world-sim-v5';

export {
  BALANCE,
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  RESOURCE_KEYS,
  RESOURCE_META,
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  INVEST_TIERS,
  INVEST_TIER_BY_ID,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  LAW_BY_ID,
  resolveTierInvest,
};

/** 4 档封门演化对应的模拟仙年与纪元数 */
export const TIER_SIM_SCHEDULE = Object.freeze({
  tier1: { targetYears: 15_000, totalEpochs: 10, yearsPerEpoch: 1_500, apexRealmIdx: 6, peakElderCount: 2, invaderMaxSteps: 18 },
  tier2: { targetYears: 45_000, totalEpochs: 15, yearsPerEpoch: 3_000, apexRealmIdx: 9, peakElderCount: 3, invaderMaxSteps: 20 },
  tier3: { targetYears: 100_000, totalEpochs: 20, yearsPerEpoch: 5_000, apexRealmIdx: 12, peakElderCount: 3, invaderMaxSteps: 22 },
  tier4: { targetYears: 240_000, totalEpochs: 24, yearsPerEpoch: 10_000, apexRealmIdx: 15, peakElderCount: 4, invaderMaxSteps: 24 },
});

/** 完整修仙境界阶梯（用于活人物成长与域外降生修仙） */
export const CULTIVATION_REALMS = Object.freeze([
  { idx: 0, name: '炼气圆满', maxAge: 110, powerMul: 0.62, breakCost: 40 },
  { idx: 1, name: '筑基后期', maxAge: 210, powerMul: 0.70, breakCost: 60 },
  { idx: 2, name: '金丹初期', maxAge: 420, powerMul: 0.78, breakCost: 85 },
  { idx: 3, name: '金丹圆满', maxAge: 560, powerMul: 0.85, breakCost: 110 },
  { idx: 4, name: '元婴初期', maxAge: 920, powerMul: 0.91, breakCost: 140 },
  { idx: 5, name: '元婴后期', maxAge: 1_250, powerMul: 0.96, breakCost: 175 },
  { idx: 6, name: '化神后期', maxAge: 2_100, powerMul: 1.02, breakCost: 220 },
  { idx: 7, name: '炼虚初期', maxAge: 3_600, powerMul: 1.07, breakCost: 270 },
  { idx: 8, name: '炼虚后期', maxAge: 5_200, powerMul: 1.12, breakCost: 330 },
  { idx: 9, name: '合体后期', maxAge: 8_500, powerMul: 1.18, breakCost: 400 },
  { idx: 10, name: '大乘初期', maxAge: 14_000, powerMul: 1.24, breakCost: 480 },
  { idx: 11, name: '大乘圆满', maxAge: 20_000, powerMul: 1.30, breakCost: 580 },
  { idx: 12, name: '渡劫圆满', maxAge: 32_000, powerMul: 1.36, breakCost: 700 },
  { idx: 13, name: '真仙初期', maxAge: 60_000, powerMul: 1.43, breakCost: 850 },
  { idx: 14, name: '金仙后期', maxAge: 110_000, powerMul: 1.50, breakCost: 1_050 },
  { idx: 15, name: '大罗金仙', maxAge: 220_000, powerMul: 1.58, breakCost: 1_300 },
]);

/** 6 片相连的真实山河疆域 */
export const REGIONS = Object.freeze([
  {
    id: 'zhongzhou',
    name: '中州灵脉',
    shortName: '中州',
    terrain: '灵山圣土',
    x: 50,
    y: 47,
    neighbors: ['nanhuang', 'beijing', 'donghai', 'ximo'],
    baseAura: 94,
    basePop: 420_000,
    specialty: '紫府灵髓',
    defaultDao: 'array',
    flavor: '九龙拱珠之势，大宗仙庭林立，灵脉最厚。',
  },
  {
    id: 'nanhuang',
    name: '南荒药谷',
    shortName: '南荒',
    terrain: '瘴林灵谷',
    x: 52,
    y: 82,
    neighbors: ['zhongzhou', 'donghai', 'ximo'],
    baseAura: 80,
    basePop: 260_000,
    specialty: '九叶回春草',
    defaultDao: 'pill',
    flavor: '百草灵雾终年不散，丹修药宗最盛之地。',
  },
  {
    id: 'beijing',
    name: '北境断剑原',
    shortName: '北境',
    terrain: '古战剑原',
    x: 48,
    y: 15,
    neighbors: ['zhongzhou', 'donghai', 'jinyuan'],
    baseAura: 76,
    basePop: 210_000,
    specialty: '太白残剑铁',
    defaultDao: 'sword',
    flavor: '万里风雪插满太古断剑，剑意凛冽伤神。',
  },
  {
    id: 'donghai',
    name: '东海云泽',
    shortName: '东海',
    terrain: '沧溟仙岛',
    x: 84,
    y: 50,
    neighbors: ['zhongzhou', 'nanhuang', 'beijing', 'jinyuan'],
    baseAura: 86,
    basePop: 310_000,
    specialty: '碧海归元珠',
    defaultDao: 'thunder',
    flavor: '蓬莱仙岛浮沉云海，雷修与散修游商云集。',
  },
  {
    id: 'ximo',
    name: '西漠血墟',
    shortName: '西漠',
    terrain: '赤沙古墟',
    x: 16,
    y: 62,
    neighbors: ['zhongzhou', 'nanhuang', 'jinyuan'],
    baseAura: 70,
    basePop: 190_000,
    specialty: '赤煞血晶',
    defaultDao: 'blood',
    flavor: '赤沙掩埋上古魔窟，煞气郁结却屡出奇宝。',
  },
  {
    id: 'jinyuan',
    name: '太古禁渊',
    shortName: '禁渊',
    terrain: '幽冥裂谷',
    x: 18,
    y: 24,
    neighbors: ['beijing', 'donghai', 'ximo'],
    baseAura: 88,
    basePop: 130_000,
    specialty: '太古星陨玉',
    defaultDao: 'dao',
    flavor: '天裂深渊星辉倒灌，古碑林立、大能隐世之处。',
  },
]);

export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
export const REGION_IDS = REGIONS.map((r) => r.id);

/**
 * 4 种世界基础生态倾向（100% 只消耗大宗库存：仙晶/星砂/混沌材，0 稀缺硬通货！）
 */
export const WORLD_ECOLOGIES = Object.freeze([
  {
    id: 'lingqi_abundant',
    name: '灵气丰沛',
    tagline: '全界灵脉充盈，宗门繁盛、炼界收成额外 +6%',
    auraBonus: 18,
    warRateBonus: -0.04,
    nativePowerBonus: 0.015,
    yieldBonus: 0.06,
    favoredDao: 'pill',
    omen: '界外霞光澄澈，万里灵潮澎湃如海。',
    cost: { xianjing: 65_000_000, xingsha: 58_000, daoyun: 1_800, lianzi: 950, mujin: 380, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'ancient_ruins',
    name: '荒古残破',
    tagline: '上古遗迹密布，本土老祖底蕴 +5%，界心护盾更厚',
    auraBonus: -6,
    warRateBonus: 0.06,
    nativePowerBonus: 0.05,
    yieldBonus: 0.02,
    coreShieldBonus: 0.08,
    favoredDao: 'array',
    omen: '界外残碑虚影沉浮，隐隐透出沧桑大劫气机。',
    cost: { xianjing: 78_000_000, xingsha: 70_000, daoyun: 2_200, lianzi: 1_100, mujin: 520, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'demonic_rise',
    name: '魔道兴盛',
    tagline: '宗门攻伐频仍、血魔老祖迭出，嗜杀好斗极难偷袭',
    auraBonus: 4,
    warRateBonus: 0.16,
    nativePowerBonus: 0.045,
    yieldBonus: 0.03,
    favoredDao: 'blood',
    omen: '天幕隐现赤色血云，杀伐戾气直冲九霄。',
    cost: { xianjing: 72_000_000, xingsha: 65_000, daoyun: 2_000, lianzi: 1_000, mujin: 460, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'sword_flourish',
    name: '剑道昌隆',
    tagline: '天下剑宗鼎盛、剑修老祖破境迅猛，战力 +4%',
    auraBonus: 8,
    warRateBonus: 0.08,
    nativePowerBonus: 0.04,
    yieldBonus: 0.03,
    favoredDao: 'sword',
    omen: '九天之外剑鸣铿锵，万道庚金锋芒割裂虚空。',
    cost: { xianjing: 70_000_000, xingsha: 62_000, daoyun: 1_950, lianzi: 980, mujin: 450, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
]);

export const WORLD_ECOLOGY_BY_ID = Object.fromEntries(WORLD_ECOLOGIES.map((e) => [e.id, e]));
export const WORLD_ECOLOGY_IDS = WORLD_ECOLOGIES.map((e) => e.id);

/**
 * 6 条写入世界物理模拟规则的「逆天暗法则」：
 * 死规矩：xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0（0 仙晶、0 星砂、0 大宗！）
 * 100% 只消耗 4 种珍贵稀缺硬通货：轮回点 + 器魂精魄 + 近海异料 + 世界本源！
 */
export const WORLD_DARK_LAWS = Object.freeze([
  {
    id: 'ni_dan',
    battleLawId: 'ni_dan_du',
    name: '逆丹毒',
    shortDesc: '服丹回血反变剧毒扣血；演化中丹宗弟子批量暴毙，催生以毒入道的枯药魔教',
    omen: '界外药霞倒悬，风中飘着一丝焦苦奇异的丹腥。',
    counterName: '以毒制毒',
    counterDesc: '识破逆丹物理规律后戒丹改吐纳，并反炼毒丹开战前重创老祖与界心化身（-16% 气血）！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 6, world_origin: 12 },
  },
  {
    id: 'ni_feng',
    battleLawId: 'ni_feng_jie',
    name: '逆锋劫',
    shortDesc: '重击剑芒首手反噬自身；演化中剑修宗门爆发内乱，演生守反流残剑遗脉',
    omen: '天际偶有断剑虚影哀鸣，锋芒越盛反震越诡。',
    counterName: '以柔卸锋',
    counterDesc: '改以轻招守势卸去首手反震，第二手起反借空破增伤 +14%！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 5, hai_mat: 6, world_origin: 13 },
  },
  {
    id: 'zhe_shou',
    battleLawId: 'zhe_shou_dao',
    name: '折寿速修',
    shortDesc: '修炼破境速度 ×2.5 但寿元消耗 ×3；满界短命天才，三四十岁元婴、五十岁坐化',
    omen: '草木春生冬死快得惊人，岁月流逝似带焦灼之意。',
    counterName: '枯泉洗衰',
    counterDesc: '借古枯泉洗去折寿厄运，保留高倍速修同时稳住寿元不再早夭！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 5, world_origin: 12 },
  },
  {
    id: 'xue_ji',
    battleLawId: 'wei_dao_zong',
    name: '血祭天道',
    shortDesc: '本界第一仙宗表面赐三倍灵气，暗抽门徒血气滋养世界核心，留下外门频失踪悬案',
    omen: '天穹隐约垂落金碧辉煌的仙宗投影，香火鼎盛得近乎诡异。',
    counterName: '反夺血炉',
    counterDesc: '揪出伪道血炉阵眼反噬大阵，直削世界核心护盾 -22% 并增自身战力 +10%！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 26, qihun: 4, hai_mat: 6, world_origin: 14 },
  },
  {
    id: 'jue_ling',
    battleLawId: 'jue_ling_chao',
    name: '绝灵天潮',
    shortDesc: '每数百年爆发绝灵潮抽干盾蓝，逼迫活人聚居灵脉圣地',
    omen: '天地灵息忽涨忽退，似有巨兽吞吐整片山河。',
    counterName: '藏灵归窍',
    counterDesc: '掐准灵潮周期藏灵归窍，退潮瞬间反吸地脉回蓝 +180 并直加 1 格真气！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 4, hai_mat: 7, world_origin: 13 },
  },
  {
    id: 'tan_lan',
    battleLawId: 'tan_lan_mi_wu',
    name: '贪欲心魔',
    shortDesc: '每夺一宝心魔越重，暗中反哺界心守护者战力与减伤',
    omen: '界壁裂缝间宝光灼目，令人望之心痒难耐。',
    counterName: '断舍离念',
    counterDesc: '斩断贪念并反震心魔阵眼，令本土巅峰老祖与界心化身攻防倒减 -10%！',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 25, qihun: 5, hai_mat: 6, world_origin: 14 },
  },
]);

export const WORLD_DARK_LAW_BY_ID = Object.fromEntries(WORLD_DARK_LAWS.map((d) => [d.id, d]));
export const WORLD_DARK_LAW_IDS = WORLD_DARK_LAWS.map((d) => d.id);

/** 计算单条暗法则在指定档位下的真实费用（严格 0 仙晶 / 0 大宗） */
export function getDarkLawCost(lawId, tierId = 'tier1') {
  const law = WORLD_DARK_LAW_BY_ID[lawId];
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  if (!law) return normalizeBundle({});
  const scaled = scaleBundle(law.cost, tier.lawCostScale);
  for (const ck of COMMON_RESOURCE_KEYS) scaled[ck] = 0;
  return scaled;
}

/** 计算基础生态在指定档位下的真实费用（严格 0 稀缺硬通货，纯耗大宗消库存） */
export function getEcologyCost(ecologyId, tierId = 'tier1') {
  const eco = WORLD_ECOLOGY_BY_ID[ecologyId] || WORLD_ECOLOGIES[0];
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  const scale = 0.75 + tier.tier * 0.25;
  const scaled = scaleBundle(eco.cost, scale);
  for (const rk of RARE_RESOURCE_KEYS) scaled[rk] = 0;
  return scaled;
}

/** 计算开天创世总费用透明预览 */
export function previewWorldCreationCost({ tierId = 'tier1', investTierId = 'standard', ecologyId = 'lingqi_abundant', darkLaws = [], extraRareBoost = null }) {
  const resolved = resolveTierInvest(tierId, investTierId, extraRareBoost);
  const ecoCost = getEcologyCost(ecologyId, tierId);
  const uniqueLaws = [...new Set((darkLaws || []).filter((id) => WORLD_DARK_LAW_BY_ID[id]))].slice(0, resolved.allowedDarkLaws);
  let lawCost = normalizeBundle({});
  for (const id of uniqueLaws) {
    lawCost = addBundles(lawCost, getDarkLawCost(id, tierId));
  }
  const totalCost = addBundles(addBundles(resolved.investCost, ecoCost), lawCost);
  return {
    resolved,
    ecologyCost: ecoCost,
    darkLawCost: lawCost,
    appliedDarkLaws: uniqueLaws,
    totalCost,
    totalCostValueYi: Number(bundleValueYi(totalCost).toFixed(2)),
    prizePoolValueYi: Number(bundleValueYi(resolved.investCost).toFixed(2)),
  };
}

/** 6 大宗门道统与演化命名池 */
export const SECT_DAOS = Object.freeze({
  sword: {
    dao: 'sword',
    label: '剑道',
    lawId: 'sword',
    styleId: 'sword_rush',
    names: ['太白剑宗', '北冥剑阁', '天锋剑门', '落霞剑派'],
    mutatedName: '残剑守反遗脉',
    titles: ['剑尊', '剑首', '断锋长老', '守剑老祖'],
  },
  pill: {
    dao: 'pill',
    label: '丹道',
    lawId: 'pill',
    styleId: 'poison_pill',
    names: ['青云丹宗', '百草药王谷', '玄鼎丹阁', '回春灵坊'],
    mutatedName: '枯药魔教',
    titles: ['丹尊', '药王', '枯药毒祖', '玄鼎长老'],
  },
  array: {
    dao: 'array',
    label: '阵道',
    lawId: 'array',
    styleId: 'iron_array',
    names: ['天枢圣庭', '太虚阵宗', '玄黄道院', '昆仑仙朝'],
    mutatedName: '血祭伪道圣庭',
    titles: ['阵尊', '圣庭道主', '天枢老祖', '镇界大长老'],
  },
  blood: {
    dao: 'blood',
    label: '血道',
    lawId: 'blood',
    styleId: 'blood_frenzy',
    names: ['幽冥血煞宗', '赤沙魔殿', '炼魂魔宫', '黑渊血门'],
    mutatedName: '噬心血魔殿',
    titles: ['血魔老祖', '赤煞魔尊', '幽冥宗主', '噬魂长老'],
  },
  thunder: {
    dao: 'thunder',
    label: '雷道',
    lawId: 'thunder',
    styleId: 'thunder_ctrl',
    names: ['紫霄雷宗', '东海蓬莱宫', '九霄天雷殿', '沧澜仙岛'],
    mutatedName: '寂灭天雷阁',
    titles: ['雷尊', '紫霄老祖', '沧溟真人', '天罚长老'],
  },
  dao: {
    dao: 'dao',
    label: '古道',
    lawId: 'chaos',
    styleId: 'chaos_origin',
    names: ['太古星辰阁', '归墟隐宗', '玉衡道观', '鸿蒙书院'],
    mutatedName: '归墟劫道门',
    titles: ['星宿老祖', '太古道尊', '归墟真人', '隐世大能'],
  },
});

export const NPC_SURNAMES = Object.freeze([
  '叶', '苏', '林', '顾', '沈', '陆', '萧', '楚', '陈', '秦', '谢', '白', '江', '宁', '唐', '墨', '云', '燕', '慕容', '司徒',
]);

export const NPC_GIVEN_NAMES = Object.freeze([
  '清风', '无尘', '玄机', '青莲', '苍渊', '长歌', '明月', '九霄', '孤鸿', '临渊', '子墨', '灵韵', '惊鸿', '扶摇', '寒山', '赤霄', '问道', '太初', '归尘', '星河', '若水', '破军',
]);

export const NPC_TRAITS = Object.freeze([
  '剑骨天生', '丹心通明', '孤傲护宗', '城府深沉', '嗜战如狂', '隐世苦修', '通晓古碑', '心魔暗生', '福缘深厚', '铁血守界',
]);

/** 3 套快速创世预设 */
export const WORLD_PRESETS = Object.freeze({
  balanced_sim_world: {
    id: 'balanced_sim_world',
    name: '均衡暗律钓鱼界',
    ecologyId: 'ancient_ruins',
    investTierId: 'heavy',
    coreRegionId: 'zhongzhou',
    darkLawsPriority: ['ni_dan', 'xue_ji', 'ni_feng', 'tan_lan', 'jue_ling'],
    avatarStyleId: 'iron_array',
  },
  turtle_sim_world: {
    id: 'turtle_sim_world',
    name: '薄投稳守灵脉界',
    ecologyId: 'lingqi_abundant',
    investTierId: 'light',
    coreRegionId: 'donghai',
    darkLawsPriority: ['ni_dan', 'ni_feng', 'jue_ling'],
    avatarStyleId: 'poison_pill',
  },
  greedy_naked_world: {
    id: 'greedy_naked_world',
    name: '豪赌裸奔无暗律界',
    ecologyId: 'lingqi_abundant',
    investTierId: 'allin',
    coreRegionId: 'zhongzhou',
    darkLawsPriority: [],
    avatarStyleId: 'sword_rush',
  },
});
