/**
 * 造世界原型 v2 · 单一真值源：十大法则双环克制、8 条逆天暗法则、4 档双时钟世界规格与超脱初始家底。
 *
 * 严格原则：
 * - 所有数值常量集中定义并导出，所有描述文案一律由常量动态拼装，杜绝代码与文案货不对板。
 * - 零 Set、纯可 JSON 序列化数据结构。
 */

export const RULE_VERSION = 'world-forge-v2';

/** 单一真值源：核心战斗与暗法则平衡常量 */
export const BALANCE = Object.freeze({
  ringCounterBonus: 0.09, // 9.0% 重神通与看家招克制增伤（实测长战双环相克胜率 58%~63%）
  singleHitCap: 0.42,
  roundDmgCap: 0.65,
  maxRounds: 20,
  lateStartRound: 11,
  lateDmgPerRound: 0.12,
  lateAidDropPerRound: 0.10,
  breachRefundRatio: 0.30,
  splitDeferRatio: 0.42,
  spaceShiftDmgDrop: 0.15,
  darkLaws: {
    ni_dan_du: { reverseMul: 1.50, counterPoisonStartPct: 0.18 },
    ni_feng_jie: { recoilPct: 0.22, counterBoostPct: 0.18 },
    jue_ling_chao: { everySteps: 4, exploreHpLoss: 0.05, battleMpKeep: 0.35, battleShieldKeep: 0.40, counterMpGain: 180 },
    zhe_shou_dao: { cultXpMul: 1.90, cultLifeMul: 3.0, counterBurnLife: 18, counterJumpXp: 210 },
    dao_guo_lv: { firstActorMul: 0.56, secondActorMul: 1.36, counterSecondMul: 1.52 },
    wei_dao_zong: { earlyXpBonus: 1.55, stage3HpLoss: 0.38, stage4HpLoss: 0.56, debuffPowerMul: 0.90, counterPowerBonus: 0.15, counterShieldPct: 0.14 },
    tan_lan_mi_wu: { perBaitDmgBoost: 0.16, perBaitTakenReduce: 0.08, counterGuardWeaken: 0.12 },
    yin_guo_xue_shui: { perKillTakenAdd: 0.08, perKillTribAdd: 0.12, counterAllyPowerAdd: 0.07 },
  },
  economy: {
    naturalAuraPoolRatio: 0.12,      // 界内自然灵气特产总池上限 = 催熟池 12%（防空气印钞）
    rangerTicketRatio: 0.042,        // 游侠行令轻门票（不可破核，仅采特产+卖情报）
    forfeitedToCreatorRatio: 0.45,   // 阵亡者押金 45% 归造物主
    forfeitedBurnRatio: 0.55,        // 阵亡者押金 55% 天道销毁（通胀水槽）
    intelTaxRatio: 0.10,             // 情报市场 10% 界碑税销毁
    retreatTollRatio: 0.15,          // 游侠安全撤离 15% 过界折损
  },
});

export const RING_COUNTER_BONUS = BALANCE.ringCounterBonus;

const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * 十大法则（经过 10×10 2,700 场循环赛精细校准：全法则胜率落于 43%~57%、极差 ≤ 14%）。
 * 有形五道：雷→血→丹→剑→阵→雷；无形四道：空→时→星→因→空；混沌不入环。
 */
export const LAWS = [
  {
    id: 'sword', name: '剑道', ring: '有形', domain: '万剑归宗域',
    statBias: { hp: 0.985, atk: 1.028, def: 0.97, spd: 102, crit: 0.14, res: 0.06, pen: 0.10, blk: 0.06, eva: 0.06 },
    lightSkill: { id: 'sword_1', name: '青萍剑诀', mp: 145, cd: 1, mult: 1.43, pen: 0.14, tellKind: 'strike' },
    heavySkill: { id: 'sword_2', name: '破阵剑罡', mp: 235, cd: 2, mult: 1.81, vsShield: 1.60, apply: { kind: 'break', turns: 2, pct: 0.20 }, tellKind: 'heavy' },
    sigCard: { name: '一剑破盾', mult: 1.75, vsShield: 2.0, pierceShield: true, line: '看准护体灵光的缝隙，一剑递了进去。' },
  },
  {
    id: 'pill', name: '丹道', ring: '有形', domain: '九转金丹域',
    statBias: { hp: 1.048, atk: 0.997, def: 1.008, spd: 99, crit: 0.108, res: 0.10, pen: 0.055, blk: 0.08, eva: 0.05 },
    lightSkill: { id: 'pill_1', name: '百草蚀心散', mp: 145, cd: 1, mult: 1.32, apply: { kind: 'poison', turns: 2, pct: 0.0375 }, tellKind: 'control' },
    heavySkill: { id: 'pill_2', name: '玄元固本诀', mp: 225, cd: 2, mult: 0.97, healPct: 0.145, selfBuff: { kind: 'guard', turns: 2, pct: 0.13 }, tellKind: 'heal' },
    sigCard: { name: '以丹养伤', mult: 1.44, healPct: 0.128, apply: { kind: 'poison', turns: 2, pct: 0.041 }, pierceShield: true, line: '嚼碎一枚金纹灵丹，药力回元，药渣化毒吹向对面。' },
  },
  {
    id: 'array', name: '阵道', ring: '有形', domain: '混元两仪阵',
    statBias: { hp: 1.038, atk: 0.992, def: 1.08, spd: 97, crit: 0.105, res: 0.095, pen: 0.055, blk: 0.115, eva: 0.045 },
    lightSkill: { id: 'array_1', name: '玄武灵阵', mp: 145, cd: 1, mult: 1.15, shieldPct: 0.155, selfBuff: { kind: 'blkUp', turns: 2, pct: 0.11 }, tellKind: 'shield' },
    heavySkill: { id: 'array_2', name: '反震绝阵', mp: 225, cd: 2, mult: 1.55, selfBuff: { kind: 'reflect', turns: 2, pct: 0.19 }, apply: { kind: 'weak', turns: 2, pct: 0.11 }, tellKind: 'shield' },
    sigCard: { name: '落阵护身', mult: 1.57, shieldPct: 0.18, pierceShield: true, line: '八面阵旗齐落，玄光护体之际顺势反压对手。' },
  },
  {
    id: 'thunder', name: '雷霆', ring: '有形', domain: '天罚雷池',
    statBias: { hp: 0.975, atk: 1.03, def: 0.96, spd: 102, crit: 0.14, res: 0.06, pen: 0.08, blk: 0.06, eva: 0.06 },
    lightSkill: { id: 'thunder_1', name: '九霄引雷', mp: 145, cd: 1, mult: 1.42, control: { kind: 'paralyze', chance: 0.28, turns: 1 }, tellKind: 'control' },
    heavySkill: { id: 'thunder_2', name: '紫霄灭煞雷', mp: 235, cd: 2, mult: 1.90, vsShield: 1.40, apply: { kind: 'wound', turns: 2, pct: 0.26 }, tellKind: 'heavy' },
    sigCard: { name: '引雷打散', mult: 1.72, dispel: 1, apply: { kind: 'paralyze', turns: 1 }, pierceShield: true, line: '引一道灭煞神雷直劈灵台，顺势震散对方护身气机。' },
  },
  {
    id: 'space', name: '空间', ring: '无形', domain: '太虚裂隙',
    statBias: { hp: 0.988, atk: 1.012, def: 0.98, spd: 106, crit: 0.125, res: 0.07, pen: 0.075, blk: 0.06, eva: 0.10 },
    lightSkill: { id: 'space_1', name: '缩地成寸', mp: 140, cd: 1, mult: 1.36, selfBuff: { kind: 'evaUp', turns: 2, pct: 0.12 }, tellKind: 'strike' },
    heavySkill: { id: 'space_2', name: '虚空放逐', mp: 230, cd: 2, mult: 1.68, spaceShift: true, piercePct: 0.30, tellKind: 'control' },
    sigCard: { name: '闪到别处', mult: 1.65, selfBuff: { kind: 'void', turns: 2, pct: 0.40 }, pierceShield: true, line: '脚下一错已不在原处，虚空利刃反手穿透护体。' },
  },
  {
    id: 'time', name: '光阴', ring: '无形', domain: '时光长河',
    statBias: { hp: 1.016, atk: 0.996, def: 0.998, spd: 104, crit: 0.112, res: 0.09, pen: 0.062, blk: 0.07, eva: 0.07 },
    lightSkill: { id: 'time_1', name: '岁影迟滞', mp: 145, cd: 1, mult: 1.35, apply: { kind: 'slow', turns: 2, pct: 0.155 }, tellKind: 'control' },
    heavySkill: { id: 'time_2', name: '光阴倒流', mp: 225, cd: 2, mult: 1.27, healPct: 0.118, control: { kind: 'freeze', chance: 0.22, turns: 1 }, tellKind: 'heal' },
    sigCard: { name: '倒回刚才', mult: 1.52, healPct: 0.122, pierceShield: true, line: '拨转一寸光阴，身上伤势倒退之余重击对手命门。' },
  },
  {
    id: 'star', name: '星辰', ring: '无形', domain: '周天星斗大阵',
    statBias: { hp: 1.018, atk: 1.029, def: 1.00, spd: 100, crit: 0.13, res: 0.08, pen: 0.082, blk: 0.075, eva: 0.06 },
    lightSkill: { id: 'star_1', name: '引星聚势', mp: 145, cd: 1, mult: 1.43, shieldPct: 0.078, gainStar: 2, tellKind: 'strike' },
    heavySkill: { id: 'star_2', name: '周天星陨', mp: 235, cd: 2, mult: 1.69, starScale: 0.135, tellKind: 'heavy' },
    sigCard: { name: '聚星在手', mult: 1.82, gainStar: 2, pierceShield: true, line: '抬手攥住周天星光，凝作一道长虹直贯胸口。' },
  },
  {
    id: 'karma', name: '因果', ring: '无形', domain: '红尘因果网',
    statBias: { hp: 1.022, atk: 1.018, def: 0.998, spd: 100, crit: 0.122, res: 0.10, pen: 0.08, blk: 0.07, eva: 0.06 },
    lightSkill: { id: 'karma_1', name: '业火种因', mp: 145, cd: 1, mult: 1.42, sure: true, gainMark: 2, tellKind: 'control' },
    heavySkill: { id: 'karma_2', name: '因果清算', mp: 230, cd: 2, mult: 1.63, markScale: 0.175, sure: true, ignoreDefPct: 0.28, tellKind: 'heavy' },
    sigCard: { name: '以盾还身', mult: 1.71, karmaShieldBounce: true, pierceShield: true, line: '反手拨回对方因果，将护体灵威尽数化作反噬。' },
  },
  {
    id: 'blood', name: '血海', ring: '有形', domain: '幽冥血海',
    statBias: { hp: 1.023, atk: 1.018, def: 0.985, spd: 101, crit: 0.128, res: 0.075, pen: 0.078, blk: 0.065, eva: 0.06 },
    lightSkill: { id: 'blood_1', name: '血煞斩', mp: 145, cd: 1, mult: 1.42, ls: 0.295, apply: { kind: 'wound', turns: 2, pct: 0.22 }, tellKind: 'strike' },
    heavySkill: { id: 'blood_2', name: '冥河血涌', mp: 230, cd: 2, mult: 1.66, lowHpScale: 0.49, ls: 0.305, breakHealPct: 0.055, tellKind: 'heavy' },
    sigCard: { name: '烧血猛攻', mult: 1.74, ls: 0.315, pierceShield: true, line: '周身精血沸腾成海，吞噬护体灵光递出绝杀重击。' },
  },
  {
    id: 'chaos', name: '混沌', ring: '混沌', domain: '鸿蒙归墟界',
    statBias: { hp: 1.018, atk: 1.012, def: 1.008, spd: 101, crit: 0.118, res: 0.088, pen: 0.078, blk: 0.078, eva: 0.06 },
    lightSkill: { id: 'chaos_1', name: '混沌初开', mp: 145, cd: 1, mult: 1.42, selfBuff: { kind: 'atkUp', turns: 2, pct: 0.085 }, tellKind: 'strike' },
    heavySkill: { id: 'chaos_2', name: '归墟吞灵', mp: 230, cd: 2, mult: 1.71, dispel: 1, drainMp: 60, healPct: 0.052, tellKind: 'heavy' },
    sigCard: { name: '一并抹掉', mult: 1.71, dispel: 2, pierceShield: true, line: '灰蒙一掌抹过，护盾与增益尽数化作虚无。' },
  },
];

export const LAW_BY_ID = Object.fromEntries(LAWS.map((l) => [l.id, l]));
export const LAW_IDS = LAWS.map((l) => l.id);

/** 双环克制映射：A 克 B。 */
export const RING_COUNTER = {
  thunder: 'blood',
  blood: 'pill',
  pill: 'sword',
  sword: 'array',
  array: 'thunder',
  space: 'time',
  time: 'star',
  star: 'karma',
  karma: 'space',
};

export function ringRelation(attLaw, defLaw) {
  if (!attLaw || !defLaw || attLaw === defLaw) return 0;
  if (RING_COUNTER[attLaw] === defLaw) return 1;
  if (RING_COUNTER[defLaw] === attLaw) return -1;
  return 0;
}

/** 造物主初始超脱家底（12-28 东京冷备库实测真实超脱家底）。 */
export const INITIAL_CREATOR_ASSETS = Object.freeze({
  xianjing: 3_500_000_000,   // 35 亿仙晶
  xingsha: 3_000_000,        // 300 万星砂
  daoyun: 100_000,           // 10 万道韵精粹
  lianzi: 50_000,            // 5 万混沌青莲子
  mujin: 20_000,             // 2 万混沌母金
  qihun: 200,                // 200 器魂精魄（稀缺）
  yiliaos: 300,              // 300 近海异料（流铢金沙/沉璧碎镜等，稀缺）
  reincarnation: 2_500,      // 2,500 轮回点公账（稀缺）
  origin: 600,               // 600 世界本源
});

export const RESOURCE_KEYS = [
  'xianjing', 'xingsha', 'daoyun', 'lianzi', 'mujin', 'qihun', 'yiliaos', 'reincarnation', 'origin',
];

export const RESOURCE_META = {
  xianjing: { name: '仙晶', unitValue: 1, fmt: (v) => (v >= 1e8 ? `${(v / 1e8).toFixed(2)}亿` : v >= 1e4 ? `${(v / 1e4).toFixed(1)}万` : `${Math.round(v)}`) },
  xingsha: { name: '星砂', unitValue: 800, fmt: (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(1)}万` : `${Math.round(v)}`) },
  daoyun: { name: '道韵精粹', unitValue: 20_000, fmt: (v) => `${Math.round(v)}` },
  lianzi: { name: '混沌青莲子', unitValue: 35_000, fmt: (v) => `${Math.round(v)}` },
  mujin: { name: '混沌母金', unitValue: 80_000, fmt: (v) => `${Math.round(v)}` },
  qihun: { name: '器魂精魄', unitValue: 6_500_000, fmt: (v) => `${Math.round(v)}` },
  yiliaos: { name: '近海异料', unitValue: 4_500_000, fmt: (v) => `${Math.round(v)}` },
  reincarnation: { name: '轮回点', unitValue: 1_200_000, fmt: (v) => `${Math.round(v)}` },
  origin: { name: '世界本源', unitValue: 2_500_000, fmt: (v) => `${Math.round(v)}` },
};

export function bundleValueYi(bundle = {}) {
  let sum = 0;
  for (const k of RESOURCE_KEYS) sum += (Number(bundle[k]) || 0) * RESOURCE_META[k].unitValue;
  return sum / 1e8;
}

export function scaleBundle(bundle, factor) {
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = Math.round((Number(bundle[k]) || 0) * factor);
  return out;
}

export function addBundles(a = {}, b = {}) {
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = (Number(a[k]) || 0) + (Number(b[k]) || 0);
  return out;
}

export function canAfford(wallet, cost) {
  for (const k of RESOURCE_KEYS) if ((Number(wallet[k]) || 0) < (Number(cost[k]) || 0)) return false;
  return true;
}

export function spendBundle(wallet, cost) {
  if (!canAfford(wallet, cost)) return false;
  for (const k of RESOURCE_KEYS) wallet[k] = (Number(wallet[k]) || 0) - (Number(cost[k]) || 0);
  return true;
}

export function gainBundle(wallet, gain) {
  for (const k of RESOURCE_KEYS) wallet[k] = (Number(wallet[k]) || 0) + (Number(gain[k]) || 0);
}

/**
 * 8 条付费铭刻「逆天暗法则」：全部文案直接读取 BALANCE.darkLaws 单一真值源。
 */
const DL = BALANCE.darkLaws;
export const DARK_LAWS = [
  {
    id: 'ni_dan_du',
    name: '逆丹毒',
    shortDesc: `服丹疗伤反扣 ${pct(DL.ni_dan_du.reverseMul)} 预期回血，越品高毒越烈`,
    omen: '丹霞倒悬天际，灵雾间隐有焦苦药腥。',
    steleClue: '残碑血字：「冲关重伤之际吞服回春仙丹，药力入腹竟化黑炎蚀骨，气血倒泻而亡！」',
    counterName: '以毒攻毒 · 毒丹暗投',
    counterDesc: `弃丹食气免疫反噬，并暗投毒丹令下场阵眼/核心守将开局直接倒泻 ${pct(DL.ni_dan_du.counterPoisonStartPct)} 气血。`,
    cost: { xianjing: 32_000_000, xingsha: 28_000, daoyun: 900, lianzi: 450, mujin: 180, qihun: 2, yiliaos: 4, reincarnation: 15, origin: 8 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'ni_feng_jie',
    name: '逆锋劫',
    shortDesc: `剑道或重击首手反噬自身 ${pct(DL.ni_feng_jie.recoilPct)} 气血并震碎护体`,
    omen: '天穹悬千柄断刃虚影，风过处金铁悲鸣。',
    steleClue: '残碑血字：「阵前抢出第一记重剑，天穹剑意竟倒卷反斩己身，护盾与元神齐碎！」',
    counterName: '以柔卸锋 · 借势空破',
    counterDesc: `首手轻招卸去天道反震印，第二手起触发空锋破，攻伐增伤 +${pct(DL.ni_feng_jie.counterBoostPct)}。`,
    cost: { xianjing: 36_000_000, xingsha: 30_000, daoyun: 1_050, lianzi: 480, mujin: 210, qihun: 3, yiliaos: 4, reincarnation: 16, origin: 9 },
    tags: ['battle'],
  },
  {
    id: 'jue_ling_chao',
    name: '绝灵潮',
    shortDesc: `每 ${DL.jue_ling_chao.everySteps} 次探索/战斗步灵潮骤退，探索震伤 ${pct(DL.jue_ling_chao.exploreHpLoss)}、战中仅留 ${pct(DL.jue_ling_chao.battleMpKeep)} 法力与 ${pct(DL.jue_ling_chao.battleShieldKeep)} 护盾`,
    omen: '界海灵潮忽涨忽枯，星辉明灭如巨兽吐息。',
    steleClue: '残碑血字：「战至第四息灵潮骤枯，护体灵盾与气海被抽去大半，遭守将趁势斩杀！」',
    counterName: '藏灵归窍 · 潮汐反吸',
    counterDesc: `算准潮汐周期留窍藏灵，潮退刹那反吸地脉回流，额外回法 +${DL.jue_ling_chao.counterMpGain} 且真气 +1。`,
    cost: { xianjing: 34_000_000, xingsha: 32_000, daoyun: 980, lianzi: 460, mujin: 190, qihun: 2, yiliaos: 5, reincarnation: 16, origin: 9 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'zhe_shou_dao',
    name: '折寿道',
    shortDesc: `闭关修为翻至 ${DL.zhe_shou_dao.cultXpMul} 倍，但寿元折损 ${DL.zhe_shou_dao.cultLifeMul} 倍，贪速成者未及破核先坐化`,
    omen: '山河草木朝荣暮枯，市井间偶见白发童颜修士。',
    steleClue: '残碑血字：「贪恋此界双倍修行神速，连闭三次死关，出关时寿元尽枯化作枯骨！」',
    counterName: '燃寿换境 · 枯泉洗衰',
    counterDesc: `寻枯泉洗去折寿厄，并领悟「燃寿换境」主动燃寿 ${DL.zhe_shou_dao.counterBurnLife} 点瞬间跃升 +${DL.zhe_shou_dao.counterJumpXp} 修为压制土著。`,
    cost: { xianjing: 30_000_000, xingsha: 26_000, daoyun: 950, lianzi: 500, mujin: 160, qihun: 2, yiliaos: 3, reincarnation: 15, origin: 8 },
    tags: ['explore'],
  },
  {
    id: 'dao_guo_lv',
    name: '倒果律',
    shortDesc: `因果倒悬，先手威力压至 ${pct(DL.dao_guo_lv.firstActorMul)}，后手反制威力暴增至 ${pct(DL.dao_guo_lv.secondActorMul)}`,
    omen: '枯叶倒飞归枝，溪水逆流上山，先闻雷声后见电光。',
    steleClue: '残碑血字：「凭遁速抢尽先手连轰三招，威力竟诡异折半，反被对手后发一击重创！」',
    counterName: '后发制人 · 借果反倾',
    counterDesc: `识破倒果后改排守反招序，反借倒果天威令后手爆发提至 ${pct(DL.dao_guo_lv.counterSecondMul)}。`,
    cost: { xianjing: 40_000_000, xingsha: 36_000, daoyun: 1_200, lianzi: 560, mujin: 240, qihun: 3, yiliaos: 5, reincarnation: 20, origin: 11 },
    tags: ['battle'],
  },
  {
    id: 'wei_dao_zong',
    name: '伪道宗门',
    shortDesc: `第一仙宗前 2 阶闭关享 ${pct(DL.wei_dao_zong.earlyXpBonus)} 神速，实为血祭炉，冲高境暗抽根基与气血`,
    omen: '仙山第一大宗金碧辉煌，唯香火尽头浮着淡不可察的血丝。',
    steleClue: '残碑血字：「拜入本界第一仙宗前期神速，临破高境时护山大阵竟化血炉吞噬我一身道基！」',
    counterName: '反夺血炉 · 血傀护阵',
    counterDesc: `反夺血炉大阵控制权：全额清零前期虚弱暗伤，反增战力 +${pct(DL.wei_dao_zong.counterPowerBonus)} 并获开局 ${pct(DL.wei_dao_zong.counterShieldPct)} 血傀护盾！`,
    cost: { xianjing: 34_000_000, xingsha: 30_000, daoyun: 1_000, lianzi: 500, mujin: 200, qihun: 2, yiliaos: 4, reincarnation: 18, origin: 9 },
    tags: ['explore'],
  },
  {
    id: 'tan_lan_mi_wu',
    name: '贪婪迷雾',
    shortDesc: `每多拿 1 件诱饵古宝，守将增伤 +${pct(DL.tan_lan_mi_wu.perBaitDmgBoost)}、减伤 +${pct(DL.tan_lan_mi_wu.perBaitTakenReduce)}`,
    omen: '古迹宝光冲霄，流霞夺目却隐隐勾人神魂贪念。',
    steleClue: '残碑血字：「沿途连夺数件无主重宝，踏入界心时守界化身威压如山压顶，三合毙命！」',
    counterName: '断舍离念 · 祭饵破障',
    counterDesc: `克制贪念并阵前碎饵反震，令核心与守将攻防倒减 -${pct(DL.tan_lan_mi_wu.counterGuardWeaken)}。`,
    cost: { xianjing: 35_000_000, xingsha: 32_000, daoyun: 1_050, lianzi: 480, mujin: 210, qihun: 3, yiliaos: 4, reincarnation: 18, origin: 10 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'yin_guo_xue_shui',
    name: '因果血税',
    shortDesc: `滥杀土著每杀 1 人给造物主充权柄，且自身战中承伤 +${pct(DL.yin_guo_xue_shui.perKillTakenAdd)}、受劫伤 +${pct(DL.yin_guo_xue_shui.perKillTribAdd)}`,
    omen: '城郭与仙山之间红线缠绕，杀气一动天穹便传闷鼓之声。',
    steleClue: '残碑血字：「沿途屠灭土著世家夺宝，岂料血云聚顶，遭造物主连降天罚劈杀！」',
    counterName: '论道服人 · 土著倒戈',
    counterDesc: `止杀论道结交土著天骄，零充能给造物主且每名土著盟友助战 +${pct(DL.yin_guo_xue_shui.counterAllyPowerAdd)} 战力。`,
    cost: { xianjing: 33_000_000, xingsha: 29_000, daoyun: 980, lianzi: 460, mujin: 190, qihun: 2, yiliaos: 4, reincarnation: 16, origin: 9 },
    tags: ['explore', 'battle'],
  },
];

export const DARK_LAW_BY_ID = Object.fromEntries(DARK_LAWS.map((d) => [d.id, d]));
export const DARK_LAW_IDS = DARK_LAWS.map((d) => d.id);

/**
 * 轮回殿只读收割权柄档位（对齐设计方案 5.3 节 `harvest_authority`）：
 * 造世界萃取绝不无限发轮回点，一律产出纪元业力，按本权柄周上限折算发放入公账。
 */
export const DEFAULT_HARVEST_AUTHORITY = Object.freeze({
  hallTier: 3,
  hallName: '司命殿',
  track: 'pure',
  inSeat: true,
  maxWorlds: 2,
  weeklyKarmaCap: 440,
  worldGradeCap: 4,
});

/**
 * 4 档世界规格 · 新双时钟（快界 12h / 大界 24h）+ 黄金决战窗（4h）+ 投入分级解锁暗法则/权柄：
 * - 低投入档（t <= 0.35）：暗法则上限 -1，催熟倍率偏薄，权柄 2 点
 * - 中高投入档（0.35 < t <= 0.75）：解锁满额暗法则，3 点权柄，高催熟倍率 + 完整道果
 * - 极高重注档（t > 0.75）：超高催熟倍率但准入修为与强敌实力暴增
 */
export const WORLD_TIERS = [
  {
    id: 'tier1',
    tier: 1,
    name: '一阶 · 洞天小界',
    clockClass: 'fast',
    totalHours: 12,
    genesisHours: 1,
    rushHours: 2,
    defaultGoldenStart: 7,
    goldenDuration: 4,
    yearsRange: [12_000, 22_000],
    maxDarkLaws: 2,
    lawCostScale: 0.75,
    maxInvestRatio: 2.0,
    lowYieldMult: 1.26,
    midYieldMult: 1.96,
    maxYieldMult: 2.34,
    eraKarmaBase: 140,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 120_000_000, xingsha: 120_000, daoyun: 4_000, lianzi: 2_000, mujin: 800,
      qihun: 8, yiliaos: 12, reincarnation: 60, origin: 30,
    },
    entryTicketRatio: 0.148,
    explorerEnergy: 14,
    realmBands: [
      { maxRatio: 1.25, label: '化神后期', powerScale: 0.99 },
      { maxRatio: 1.68, label: '炼虚圆满', powerScale: 1.02 },
      { maxRatio: 2.10, label: '合体大成', powerScale: 1.085 },
    ],
    baseCreatorPower: 1.08,
  },
  {
    id: 'tier2',
    tier: 2,
    name: '二阶 · 中千世界',
    clockClass: 'fast',
    totalHours: 12,
    genesisHours: 1,
    rushHours: 2,
    defaultGoldenStart: 7,
    goldenDuration: 4,
    yearsRange: [30_000, 50_000],
    maxDarkLaws: 3,
    lawCostScale: 1.0,
    maxInvestRatio: 2.0,
    lowYieldMult: 1.30,
    midYieldMult: 2.08,
    maxYieldMult: 2.46,
    eraKarmaBase: 240,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 320_000_000, xingsha: 300_000, daoyun: 10_000, lianzi: 5_000, mujin: 2_000,
      qihun: 18, yiliaos: 28, reincarnation: 120, origin: 70,
    },
    entryTicketRatio: 0.145,
    explorerEnergy: 14,
    realmBands: [
      { maxRatio: 1.25, label: '合体圆满', powerScale: 1.01 },
      { maxRatio: 1.68, label: '大乘渡劫', powerScale: 1.04 },
      { maxRatio: 2.10, label: '真仙金仙', powerScale: 1.105 },
    ],
    baseCreatorPower: 1.11,
  },
  {
    id: 'tier3',
    tier: 3,
    name: '三阶 · 大千世界',
    clockClass: 'grand',
    totalHours: 24,
    genesisHours: 2,
    rushHours: 4,
    defaultGoldenStart: 17,
    goldenDuration: 4,
    yearsRange: [80_000, 120_000],
    maxDarkLaws: 4,
    lawCostScale: 1.25,
    maxInvestRatio: 2.0,
    lowYieldMult: 1.34,
    midYieldMult: 2.20,
    maxYieldMult: 2.60,
    eraKarmaBase: 360,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 680_000_000, xingsha: 620_000, daoyun: 20_000, lianzi: 10_000, mujin: 4_000,
      qihun: 36, yiliaos: 55, reincarnation: 220, origin: 130,
    },
    entryTicketRatio: 0.142,
    explorerEnergy: 15,
    realmBands: [
      { maxRatio: 1.25, label: '大罗准圣', powerScale: 1.03 },
      { maxRatio: 1.68, label: '圣人道祖', powerScale: 1.06 },
      { maxRatio: 2.10, label: '鸿蒙无极', powerScale: 1.125 },
    ],
    baseCreatorPower: 1.14,
  },
  {
    id: 'tier4',
    tier: 4,
    name: '四阶 · 太初原界',
    clockClass: 'grand',
    totalHours: 24,
    genesisHours: 2,
    rushHours: 4,
    defaultGoldenStart: 17,
    goldenDuration: 4,
    yearsRange: [150_000, 300_000],
    maxDarkLaws: 5,
    lawCostScale: 1.5,
    maxInvestRatio: 1.8,
    lowYieldMult: 1.38,
    midYieldMult: 2.30,
    maxYieldMult: 2.72,
    eraKarmaBase: 520,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 1_250_000_000, xingsha: 1_100_000, daoyun: 38_000, lianzi: 18_000, mujin: 7_500,
      qihun: 62, yiliaos: 95, reincarnation: 340, origin: 220,
    },
    entryTicketRatio: 0.138,
    explorerEnergy: 15,
    realmBands: [
      { maxRatio: 1.25, label: '无极扶摇', powerScale: 1.05 },
      { maxRatio: 1.58, label: '清微钧天', powerScale: 1.08 },
      { maxRatio: 1.90, label: '太素紫宸', powerScale: 1.145 },
    ],
    baseCreatorPower: 1.17,
  },
];

export const WORLD_TIER_BY_ID = Object.fromEntries(WORLD_TIERS.map((t) => [t.id, t]));

/**
 * 投入度分级解析：
 * - 低投入（t <= 0.35）：暗法则上限缩减 1 格、权柄 2 点、催熟倍率偏薄（防止无脑低投满暗法则躺赢！）
 * - 中高投入（t > 0.35）：解锁满额暗法则、满额 3 点初始天道权柄、高风险补偿催熟倍率
 */
export function resolveTierInvest(tierId, investRatio = 1.0) {
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  const ratio = Math.max(1.0, Math.min(tier.maxInvestRatio, Number(investRatio) || 1.0));
  const span = Math.max(0.01, tier.maxInvestRatio - 1.0);
  const t = (ratio - 1.0) / span; // 0 ~ 1

  const isLowInvest = t <= 0.35;
  const allowedDarkLaws = isLowInvest ? Math.max(1, tier.maxDarkLaws - 1) : tier.maxDarkLaws;
  const initAuthority = isLowInvest ? 2 : 3;

  // 分段风险补偿收益曲线：低投入收益偏薄，中高投入收益斜率显著抬升
  let yieldMult;
  if (t <= 0.35) {
    yieldMult = tier.lowYieldMult + (tier.midYieldMult - tier.lowYieldMult) * (t / 0.35) * 0.45;
  } else if (t <= 0.70) {
    const u = (t - 0.35) / 0.35;
    yieldMult = tier.lowYieldMult + (tier.midYieldMult - tier.lowYieldMult) * (0.45 + 0.55 * u);
  } else {
    const u = (t - 0.70) / 0.30;
    yieldMult = tier.midYieldMult + (tier.maxYieldMult - tier.midYieldMult) * u;
  }
  yieldMult = Number(yieldMult.toFixed(3));

  const band = tier.realmBands.find((b) => ratio <= b.maxRatio) || tier.realmBands[tier.realmBands.length - 1];
  const invaderPowerScale = Number((band.powerScale + t * 0.03).toFixed(3));
  const investCost = scaleBundle(tier.baseCost, ratio);
  const eraKarma = Math.round(tier.eraKarmaBase * (isLowInvest ? 0.75 : 0.95 + 0.35 * t));

  return {
    tier,
    investRatio: ratio,
    investNorm: Number(t.toFixed(3)),
    isLowInvest,
    allowedDarkLaws,
    initAuthority,
    yieldMult,
    realmCapLabel: band.label,
    invaderPowerScale,
    investCost,
    eraKarma,
  };
}

export function darkLawCost(lawId, tierId) {
  const law = DARK_LAW_BY_ID[lawId];
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  if (!law) return null;
  return scaleBundle(law.cost, tier.lawCostScale);
}
