/**
 * 造世界原型 v3 · 单一真值源：
 * - 十大法则双环克制（保留经 2,000 场对称镜像 + 2,700 场 10×10 极差 ≤14% 校准的战斗底盘）
 * - 8 大一句话看懂的化身打法预设（极简斗法：选 1 个打法 + 排 4 招顺序 + 藏 1 手杀招）
 * - 8 条逆天暗法则：100% 剔除仙晶与星砂（xianjing: 0, xingsha: 0），纯消耗稀缺硬通货（轮回点/器魂精魄/近海异料/世界本源）
 * - 4 档封门养界时长（速局 6h / 半日 12h / 一日 24h / 绝世 36h）× 5 档精细投入（薄投 60% ~ 豪赌 160%）+ 单项珍贵资源加注
 * - 零 Set、纯可 JSON 序列化数据结构
 */

export const RULE_VERSION = 'world-forge-v3';

/** 单一真值源：核心战斗与暗法则平衡常量 */
export const BALANCE = Object.freeze({
  ringCounterBonus: 0.09, // 9.0% 法则重招与看家招克制增伤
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
    ni_dan_du: { reverseMul: 1.50, counterPoisonStartPct: 0.16 },
    ni_feng_jie: { recoilPct: 0.22, counterBoostPct: 0.14 },
    jue_ling_chao: { everySteps: 4, exploreHpLoss: 0.06, battleMpKeep: 0.35, battleShieldKeep: 0.40, counterMpGain: 180 },
    zhe_shou_dao: { cultXpMul: 1.90, cultLifeMul: 3.0, counterBurnLife: 18, counterJumpXp: 195 },
    dao_guo_lv: { firstActorMul: 0.56, secondActorMul: 1.36, counterSecondMul: 1.46 },
    wei_dao_zong: { earlyXpBonus: 1.55, stage3HpLoss: 0.36, stage4HpLoss: 0.52, debuffPowerMul: 0.90, counterPowerBonus: 0.10, counterShieldPct: 0.12 },
    tan_lan_mi_wu: { perBaitDmgBoost: 0.16, perBaitTakenReduce: 0.08, counterGuardWeaken: 0.10 },
    yin_guo_xue_shui: { perKillTakenAdd: 0.08, perKillTribAdd: 0.12, counterAllyPowerAdd: 0.055 },
  },
  economy: {
    naturalAuraPoolRatio: 0.12,      // 界内自然灵气特产总池上限 = 催熟池 12%（防空气印钞）
    rangerTicketRatio: 0.042,        // 游侠行令轻门票（不可破界心，仅采特产+卖情报）
    forfeitedToCreatorRatio: 0.45,   // 阵亡者押金 45% 反哺造物主界心
    forfeitedBurnRatio: 0.55,        // 阵亡者押金 55% 天道销毁（通胀水槽）
    intelTaxRatio: 0.10,             // 情报黑市 10% 界碑税销毁
    retreatTollRatio: 0.15,          // 安全撤离 15% 过界折损
  },
});

export const RING_COUNTER_BONUS = BALANCE.ringCounterBonus;

const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * 十大法则（经 2,700 场循环赛校准：全法则胜率落于 43%~57%、极差 ≤ 14%）。
 * 有形五道：雷→血→丹→剑→阵→雷；无形四道：空→时→星→因→空；混沌不入环。
 */
export const LAWS = [
  {
    id: 'sword', name: '剑道', ring: '有形', domain: '万剑归宗域',
    statBias: { hp: 0.985, atk: 1.028, def: 0.97, spd: 102, crit: 0.14, res: 0.06, pen: 0.10, blk: 0.06, eva: 0.06 },
    lightSkill: { id: 'sword_1', name: '青萍快剑', mp: 145, cd: 1, mult: 1.43, pen: 0.14, tellKind: 'strike' },
    heavySkill: { id: 'sword_2', name: '破阵重剑', mp: 235, cd: 2, mult: 1.81, vsShield: 1.60, apply: { kind: 'break', turns: 2, pct: 0.20 }, tellKind: 'heavy' },
    sigCard: { name: '一剑破盾', mult: 1.75, vsShield: 2.0, pierceShield: true, line: '看准护体灵光的缝隙，一剑递了进去。' },
  },
  {
    id: 'pill', name: '丹道', ring: '有形', domain: '九转金丹域',
    statBias: { hp: 1.048, atk: 0.997, def: 1.008, spd: 99, crit: 0.108, res: 0.10, pen: 0.055, blk: 0.08, eva: 0.05 },
    lightSkill: { id: 'pill_1', name: '百草蚀心散', mp: 145, cd: 1, mult: 1.32, apply: { kind: 'poison', turns: 2, pct: 0.0375 }, tellKind: 'control' },
    heavySkill: { id: 'pill_2', name: '玄元固本丹', mp: 225, cd: 2, mult: 0.97, healPct: 0.145, selfBuff: { kind: 'guard', turns: 2, pct: 0.13 }, tellKind: 'heal' },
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

/**
 * 极简化身打法流派（对外彻底砍掉难懂的「定式/锦囊」配置表！）
 * 玩家只需 3 步 10 秒配完：① 选 1 个打法 → ② 排 4 招出招顺序 → ③ 选 1 招藏杀招！
 * 内部自动内置合理攻防节奏与临场应对。
 */
export const COMBAT_STYLES = [
  {
    id: 'sword_rush',
    name: '剑意强攻',
    main: 'sword',
    tagline: '破盾极狠、剑气凌厉，适合抢攻速战，但身板偏脆怕反震。',
    defaultSlots: ['break', 'law_2', 'basic', 'guard'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'shield',
    internalForm: 'breach',
    internalTactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'foe_low', do: 'burst_heavy' }],
  },
  {
    id: 'iron_array',
    name: '玄阵铁壁',
    main: 'array',
    tagline: '护盾厚重还能反震伤敌，极难被秒杀，最稳妥的守界流派。',
    defaultSlots: ['guard', 'law_2', 'basic', 'break'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'heal',
    internalForm: 'split',
    internalTactics: [{ when: 'self_low', do: 'guard_up' }, { when: 'foe_shield', do: 'break_shield' }],
  },
  {
    id: 'poison_pill',
    name: '毒丹消耗',
    main: 'pill',
    tagline: '边运功回气边以丹毒耗血，拖得越久越占便宜。',
    defaultSlots: ['guard', 'law_2', 'basic', 'break'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'heavy',
    internalForm: 'split',
    internalTactics: [{ when: 'self_low', do: 'heal_up' }, { when: 'foe_shield', do: 'break_shield' }],
  },
  {
    id: 'thunder_ctrl',
    name: '天雷控场',
    main: 'thunder',
    tagline: '紫霄雷法爆发凶猛还带重创压制，专克回血与高血量对手。',
    defaultSlots: ['law_2', 'basic', 'break', 'guard'],
    defaultFeintSlot: 0,
    defaultFeintTell: 'shield',
    internalForm: 'charge',
    internalTactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'mp_low', do: 'basic_mp' }],
  },
  {
    id: 'blood_frenzy',
    name: '血海狂战',
    main: 'blood',
    tagline: '血越少打人越狠，附带强力吸血，残血反杀极爽。',
    defaultSlots: ['basic', 'law_2', 'break', 'guard'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'heal',
    internalForm: 'charge',
    internalTactics: [{ when: 'foe_low', do: 'burst_heavy' }, { when: 'self_low', do: 'burst_heavy' }],
  },
  {
    id: 'space_phantom',
    name: '太虚诡步',
    main: 'space',
    tagline: '身法快、闪避高，能打乱对方出手顺序，专戏耍硬拼莽夫。',
    defaultSlots: ['law_2', 'guard', 'basic', 'break'],
    defaultFeintSlot: 0,
    defaultFeintTell: 'heavy',
    internalForm: 'split',
    internalTactics: [{ when: 'foe_charge', do: 'step_evade' }, { when: 'foe_shield', do: 'break_shield' }],
  },
  {
    id: 'karma_reckon',
    name: '因果清算',
    main: 'karma',
    tagline: '招招必中且无视近三成护甲，最克闪避流与厚甲乌龟流。',
    defaultSlots: ['guard', 'law_2', 'basic', 'break'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'control',
    internalForm: 'breach',
    internalTactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
  },
  {
    id: 'chaos_origin',
    name: '混沌归墟',
    main: 'chaos',
    tagline: '不吃任何属性克制，专拆对方护盾增益并抽蓝，万金油强手。',
    defaultSlots: ['guard', 'law_2', 'break', 'basic'],
    defaultFeintSlot: 1,
    defaultFeintTell: 'shield',
    internalForm: 'split',
    internalTactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
  },
];

export const COMBAT_STYLE_BY_ID = Object.fromEntries(COMBAT_STYLES.map((s) => [s.id, s]));
export const COMBAT_STYLE_IDS = COMBAT_STYLES.map((s) => s.id);

/** 按主法则反查最匹配的极简打法预设 */
export function styleForLaw(lawId) {
  return COMBAT_STYLES.find((s) => s.main === lawId) || COMBAT_STYLES[0];
}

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

/**
 * 9 种核心资源：
 * - 普通/大宗建材（仅用于撑大世界盘子、养灵脉、填催熟池）：xianjing / xingsha / daoyun / lianzi / mujin
 * - 稀缺硬通货（铭刻逆天暗法则的唯一货币，也参与世界催熟池与单项加注）：qihun / hai_mat / reincarnation / world_origin
 */
export const COMMON_RESOURCE_KEYS = ['xianjing', 'xingsha', 'daoyun', 'lianzi', 'mujin'];
export const RARE_RESOURCE_KEYS = ['qihun', 'hai_mat', 'reincarnation', 'world_origin'];
export const RESOURCE_KEYS = [...COMMON_RESOURCE_KEYS, ...RARE_RESOURCE_KEYS];

/** 造物主初始超脱家底（对齐线上真实超脱账号规模） */
export const INITIAL_CREATOR_ASSETS = Object.freeze({
  xianjing: 3_500_000_000,   // 35 亿仙晶
  xingsha: 3_000_000,        // 300 万星砂
  daoyun: 100_000,           // 10 万道韵精粹
  lianzi: 50_000,            // 5 万混沌青莲子
  mujin: 20_000,             // 2 万混沌母金
  qihun: 260,                // 260 器魂精魄（稀缺）
  hai_mat: 360,              // 360 近海异料（稀缺）
  reincarnation: 2_800,      // 2,800 轮回点公账（稀缺）
  world_origin: 720,         // 720 世界本源（稀缺）
});

export const RESOURCE_META = {
  xianjing: { name: '仙晶', rare: false, unitValue: 1, fmt: (v) => (v >= 1e8 ? `${(v / 1e8).toFixed(2)}亿` : v >= 1e4 ? `${(v / 1e4).toFixed(1)}万` : `${Math.round(v)}`) },
  xingsha: { name: '星砂', rare: false, unitValue: 800, fmt: (v) => (v >= 1e4 ? `${(v / 1e4).toFixed(1)}万` : `${Math.round(v)}`) },
  daoyun: { name: '道韵精粹', rare: false, unitValue: 20_000, fmt: (v) => `${Math.round(v)}` },
  lianzi: { name: '混沌青莲子', rare: false, unitValue: 35_000, fmt: (v) => `${Math.round(v)}` },
  mujin: { name: '混沌母金', rare: false, unitValue: 80_000, fmt: (v) => `${Math.round(v)}` },
  qihun: { name: '器魂精魄', rare: true, unitValue: 6_500_000, fmt: (v) => `${Math.round(v)}` },
  hai_mat: { name: '近海异料', rare: true, unitValue: 4_500_000, fmt: (v) => `${Math.round(v)}` },
  reincarnation: { name: '轮回点', rare: true, unitValue: 1_200_000, fmt: (v) => `${Math.round(v)}` },
  world_origin: { name: '世界本源', rare: true, unitValue: 2_500_000, fmt: (v) => `${Math.round(v)}` },
};

/** 自动兼容旧字段别名（yiliaos → hai_mat, origin → world_origin） */
export function normalizeBundle(bundle = {}) {
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = 0;
  for (const [k, raw] of Object.entries(bundle || {})) {
    const val = Number(raw) || 0;
    if (k === 'yiliaos') out.hai_mat += val;
    else if (k === 'origin') out.world_origin += val;
    else if (k in out) out[k] += val;
  }
  return out;
}

export function bundleValueYi(bundle = {}) {
  const b = normalizeBundle(bundle);
  let sum = 0;
  for (const k of RESOURCE_KEYS) sum += b[k] * RESOURCE_META[k].unitValue;
  return sum / 1e8;
}

export function scaleBundle(bundle, factor) {
  const b = normalizeBundle(bundle);
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = Math.round(b[k] * factor);
  return out;
}

export function addBundles(a = {}, b = {}) {
  const na = normalizeBundle(a);
  const nb = normalizeBundle(b);
  const out = {};
  for (const k of RESOURCE_KEYS) out[k] = na[k] + nb[k];
  return out;
}

export function canAfford(wallet, cost) {
  const nw = normalizeBundle(wallet);
  const nc = normalizeBundle(cost);
  for (const k of RESOURCE_KEYS) if (nw[k] < nc[k]) return false;
  return true;
}

export function spendBundle(wallet, cost) {
  if (!canAfford(wallet, cost)) return false;
  const nc = normalizeBundle(cost);
  for (const k of RESOURCE_KEYS) {
    wallet[k] = (Number(wallet[k]) || 0) - nc[k];
  }
  return true;
}

export function gainBundle(wallet, gain) {
  const ng = normalizeBundle(gain);
  for (const k of RESOURCE_KEYS) {
    wallet[k] = (Number(wallet[k]) || 0) + ng[k];
  }
}

export function formatBundleSummary(bundle = {}) {
  const b = normalizeBundle(bundle);
  const parts = [];
  for (const k of RESOURCE_KEYS) {
    if (b[k] > 0) parts.push(`${RESOURCE_META[k].name} ${RESOURCE_META[k].fmt(b[k])}`);
  }
  return parts.join(' · ') || '无';
}

/**
 * 8 条付费铭刻「逆天暗法则」：
 * 死规矩：xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0（绝不收一颗仙晶或星砂！）
 * 100% 只消耗最珍贵肉痛的稀缺硬通货：轮回点(reincarnation) + 器魂精魄(qihun) + 近海异料(hai_mat) + 世界本源(world_origin)！
 */
const DL = BALANCE.darkLaws;
export const DARK_LAWS = [
  {
    id: 'ni_dan_du',
    name: '逆丹毒',
    shortDesc: `服丹疗伤反扣 ${pct(DL.ni_dan_du.reverseMul)} 预期回血，丹品越高毒越烈`,
    omen: '丹霞倒悬天际，坊市药铺飘出的不是药香，而是焦苦刺鼻的腥味。',
    steleClue: '残碑血字：「受了内伤吞下一枚回春仙丹，药力刚入腹竟化黑火焚心，活活毒死在客栈里！」',
    counterName: '以毒攻毒 · 暗投逆丹',
    counterDesc: `戒丹改用吐纳复元，并反炼一炉毒丹，开打前暗中喂给护界老祖，令其开局直接倒泻 ${pct(DL.ni_dan_du.counterPoisonStartPct)} 气血！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 6, world_origin: 12 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'ni_feng_jie',
    name: '逆锋劫',
    shortDesc: `斗法首手抢出剑招或重击，反噬自身 ${pct(DL.ni_feng_jie.recoilPct)} 气血并震碎护体`,
    omen: '铅云下悬着千柄锈迹斑斑的断剑虚影，风一吹满山金铁哀鸣。',
    steleClue: '残碑血字：「抢先手一记重剑劈出，天上剑意竟倒卷回来砍了自己，护体当场炸碎！」',
    counterName: '以柔卸锋 · 借势空破',
    counterDesc: `先出轻招稳守卸去天道反震印，第二手起反借剑意空破，招招增伤 +${pct(DL.ni_feng_jie.counterBoostPct)}！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 5, hai_mat: 6, world_origin: 13 },
    tags: ['battle'],
  },
  {
    id: 'jue_ling_chao',
    name: '绝灵潮',
    shortDesc: `每 ${DL.jue_ling_chao.everySteps} 步灵潮骤退，赶路反震伤 ${pct(DL.jue_ling_chao.exploreHpLoss)} 血，斗法仅留 ${pct(DL.jue_ling_chao.battleMpKeep)} 法力与 ${pct(DL.jue_ling_chao.battleShieldKeep)} 护盾`,
    omen: '山川灵气像海潮一样忽涨忽退，星光一明一灭如同巨兽喘气。',
    steleClue: '残碑血字：「刚打到第四个回合，满天灵气忽然被抽干，护盾法力全没，让那老魔一刀剁了！」',
    counterName: '藏灵归窍 · 潮汐反吸',
    counterDesc: `掐准潮汐时辰留窍藏灵，潮退刹那反吸地脉回流，额外回法 +${DL.jue_ling_chao.counterMpGain} 且直接加 1 格真气！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 4, hai_mat: 7, world_origin: 13 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'zhe_shou_dao',
    name: '折寿道',
    shortDesc: `苦修进境快至 ${DL.zhe_shou_dao.cultXpMul} 倍，但寿元狂烧 ${DL.zhe_shou_dao.cultLifeMul} 倍，贪快者未见老祖先老死`,
    omen: '田埂野草朝生暮死，茶摊跑堂才二十岁出头，竟已满头白发弯腰驼背。',
    steleClue: '残碑血字：「贪图这鬼地方修炼快得吓人，连冲三次死关，出关一照镜子，活生生老死成枯骨！」',
    counterName: '枯泉洗衰 · 燃寿换境',
    counterDesc: `寻得古枯泉洗净折寿厄运，更悟出「燃寿换境」：自燃 ${DL.zhe_shou_dao.counterBurnLife} 年寿元，瞬间暴涨 +${DL.zhe_shou_dao.counterJumpXp} 修为碾压土著！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 5, world_origin: 12 },
    tags: ['explore'],
  },
  {
    id: 'dao_guo_lv',
    name: '倒果律',
    shortDesc: `此界因果倒悬，谁抢先手威力压至 ${pct(DL.dao_guo_lv.firstActorMul)}，后手反击威力暴增至 ${pct(DL.dao_guo_lv.secondActorMul)}`,
    omen: '落叶往树梢上倒飞，溪水逆着山坡往高处淌，先听见闷雷才看见闪电。',
    steleClue: '残碑血字：「仗着身法快抢着连轰三招，打在老祖身上跟挠痒似的，人家后手一巴掌把我拍碎了！」',
    counterName: '后发制人 · 借果反倾',
    counterDesc: `摸透因果倒悬后故意改排后手守反招序，借天道倒果令己方后手一击威力直飙 ${pct(DL.dao_guo_lv.counterSecondMul)}！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 28, qihun: 5, hai_mat: 7, world_origin: 15 },
    tags: ['battle'],
  },
  {
    id: 'wei_dao_zong',
    name: '伪道宗门',
    shortDesc: `本界第一仙宗前期给足 ${pct(DL.wei_dao_zong.earlyXpBonus)} 甜头，实为活人血祭炉，破高境时暗抽根基与气血`,
    omen: '第一仙宗琉璃金顶香火鼎盛，唯独大殿香炉灰里，混着擦不净的域外玉牌碎渣。',
    steleClue: '残碑血字：「刚拜入第一仙宗赏赐不断，突破元婴那夜护山大阵竟亮起血纹，把老子一身道基抽干祭了老祖！」',
    counterName: '反夺血炉 · 血傀护身',
    counterDesc: `揪出伪宗阵眼反夺血炉：清零前期一切虚弱暗伤，反增战力 +${pct(DL.wei_dao_zong.counterPowerBonus)}，且每战开局自带 ${pct(DL.wei_dao_zong.counterShieldPct)} 血傀护盾！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 26, qihun: 4, hai_mat: 6, world_origin: 14 },
    tags: ['explore'],
  },
  {
    id: 'tan_lan_mi_wu',
    name: '贪婪迷雾',
    shortDesc: `路上每贪 1 件无主古宝，护界老祖与界心化身便增伤 +${pct(DL.tan_lan_mi_wu.perBaitDmgBoost)}、减伤 +${pct(DL.tan_lan_mi_wu.perBaitTakenReduce)}`,
    omen: '荒冢废墟里到处宝光冲天，越看越让人心里发痒，恨不得全塞进乾坤袋。',
    steleClue: '残碑血字：「一路顺手捡了四件无主重宝乐开花，进圣地才发现每件宝物都在给老祖叠杀威，三招没抗住！」',
    counterName: '断舍离念 · 祭饵破障',
    counterDesc: `忍住贪念并在开战前当面震碎假饵反震，令护界老祖与界心化身攻防倒减 -${pct(DL.tan_lan_mi_wu.counterGuardWeaken)}！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 25, qihun: 5, hai_mat: 6, world_origin: 14 },
    tags: ['explore', 'battle'],
  },
  {
    id: 'yin_guo_xue_shui',
    name: '因果血税',
    shortDesc: `滥杀本界土著每杀 1 人给造物主充权柄，且自己斗法承伤 +${pct(DL.yin_guo_xue_shui.perKillTakenAdd)}、挨雷劫伤 +${pct(DL.yin_guo_xue_shui.perKillTribAdd)}`,
    omen: '城池与荒村间飘着肉眼难辨的红线，刚起杀心天上便响起沉闷的丧鼓声。',
    steleClue: '残碑血字：「顺手屠了两个土著世家抢灵石，结果头顶血云越聚越厚，被造物主两道天雷活活劈成焦炭！」',
    counterName: '止杀论道 · 土著倒戈',
    counterDesc: `不滥杀反与本界奇才论道结交，零充能给造物主，每拉拢 1 位土著盟友助战直加 +${pct(DL.yin_guo_xue_shui.counterAllyPowerAdd)} 战力！`,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 4, hai_mat: 6, world_origin: 13 },
    tags: ['explore', 'battle'],
  },
];

export const DARK_LAW_BY_ID = Object.fromEntries(DARK_LAWS.map((d) => [d.id, d]));
export const DARK_LAW_IDS = DARK_LAWS.map((d) => d.id);

/** 轮回殿只读收割权柄（造世界萃取严格按周上限折算轮回点，杜绝无限刷点） */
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
 * 5 档精细投入选择（取代旧版粗糙滑块）：
 * 投入越厚 → 放开的域外准入修为越高、本土老祖起步底蕴越足、萃取倍率与道果厚度越高！
 */
export const INVEST_TIERS = [
  {
    id: 'thin',
    name: '薄投 60%',
    ratio: 0.60,
    tag: '省家底试水',
    desc: '少压家底压低门槛，但暗法则槽位 -1、初始权柄 2 点、收益偏薄。',
    isLowInvest: true,
    lawSlotPenalty: 1,
    initAuthority: 2,
    yieldBonus: 0.24,
    nativePowerBonus: 0.0,
    invaderScaleDelta: -0.024,
    daoFruitThickness: 0.8,
    karmaScale: 0.72,
  },
  {
    id: 'light',
    name: '轻投 80%',
    ratio: 0.80,
    tag: '稳健保本',
    desc: '投入偏轻稳守为主，暗法则槽位 -1、初始权柄 2 点、小赚一笔。',
    isLowInvest: true,
    lawSlotPenalty: 1,
    initAuthority: 2,
    yieldBonus: 0.38,
    nativePowerBonus: 0.01,
    invaderScaleDelta: -0.012,
    daoFruitThickness: 0.9,
    karmaScale: 0.84,
  },
  {
    id: 'standard',
    name: '标准 100%',
    ratio: 1.00,
    tag: '均衡推荐',
    desc: '解锁满额暗法则与 3 点天道权柄，风险与高催熟倍率最平衡。',
    isLowInvest: false,
    lawSlotPenalty: 0,
    initAuthority: 3,
    yieldBonus: 1.10,
    nativePowerBonus: 0.025,
    invaderScaleDelta: 0.015,
    daoFruitThickness: 1.0,
    karmaScale: 1.05,
  },
  {
    id: 'heavy',
    name: '重注 130%',
    ratio: 1.30,
    tag: '高回报钓鱼',
    desc: '重金砸出丰厚催熟池，满暗法则 + 3 点权柄，回报拉满但吸引更强劫主。',
    isLowInvest: false,
    lawSlotPenalty: 0,
    initAuthority: 3,
    yieldBonus: 1.28,
    nativePowerBonus: 0.035,
    invaderScaleDelta: 0.032,
    daoFruitThickness: 1.25,
    karmaScale: 1.20,
  },
  {
    id: 'allin',
    name: '豪赌 160%',
    ratio: 1.60,
    tag: '极险暴利',
    desc: '压上重仓搏极高催熟倍率与厚重道果，同时引来诸天顶尖狠人血拼！',
    isLowInvest: false,
    lawSlotPenalty: 0,
    initAuthority: 3,
    yieldBonus: 1.34,
    nativePowerBonus: 0.01,
    invaderScaleDelta: 0.135,
    daoFruitThickness: 1.5,
    karmaScale: 1.38,
  },
];

export const INVEST_TIER_BY_ID = Object.fromEntries(INVEST_TIERS.map((t) => [t.id, t]));
export const INVEST_TIER_IDS = INVEST_TIERS.map((t) => t.id);

/**
 * 4 档封门养界时长（决定什么时候放域外人进场！彻底删除黄金决战窗与天道眠盾）：
 * 越晚放人进场（封门发育越久）→ 演化仙年越长、本土 3 位护界老祖发育境界与战力越强、
 * 养界投入越厚、萃取倍率与道果厚度越高、放开的域外准入修为也越高！
 */
export const WORLD_TIERS = [
  {
    id: 'tier1',
    clockId: 'quick',
    tier: 1,
    name: '速局小界（总 6h）',
    shortName: '速局小界',
    tagline: '封门发育 2h + 开放抢夺 4h · 快节奏试手',
    totalHours: 6,
    sealHours: 2,
    openHours: 4,
    rushHours: 1,
    yearsRange: [13_000, 17_500],
    sealDevPowerMul: 1.00, // 封门 2h 本土老祖发育基准
    nativeRealms: ['元婴初期', '元婴后期', '化神初期', '化神后期'],
    guardianGrowthSteps: ['金丹圆满', '元婴初期', '元婴中期', '元婴后期', '化神初期', '化神后期'],
    maxDarkLaws: 2,
    lawCostScale: 0.70,
    baseYieldMult: 1.28,
    eraKarmaBase: 145,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 140_000_000, xingsha: 140_000, daoyun: 4_500, lianzi: 2_200, mujin: 900,
      qihun: 8, hai_mat: 12, reincarnation: 60, world_origin: 32,
    },
    entryTicketRatio: 0.148,
    explorerEnergy: 14,
    realmBands: [
      { maxRatio: 0.85, label: '元婴后期', powerScale: 0.96 },
      { maxRatio: 1.15, label: '化神中期', powerScale: 0.985 },
      { maxRatio: 1.40, label: '化神圆满', powerScale: 1.015 },
      { maxRatio: 2.00, label: '炼虚初期', powerScale: 1.055 },
    ],
    baseCreatorPower: 1.12,
  },
  {
    id: 'tier2',
    clockId: 'halfday',
    tier: 2,
    name: '半日中界（总 12h）',
    shortName: '半日中界',
    tagline: '封门发育 6h + 开放抢夺 6h · 护界老祖炼虚至合体',
    totalHours: 12,
    sealHours: 6,
    openHours: 6,
    rushHours: 1,
    yearsRange: [40_000, 50_000],
    sealDevPowerMul: 1.06, // 封门 6h 老祖发育更狠
    nativeRealms: ['炼虚初期', '炼虚后期', '合体中期', '合体后期'],
    guardianGrowthSteps: ['元婴圆满', '化神后期', '炼虚初期', '炼虚后期', '合体中期', '合体后期'],
    maxDarkLaws: 3,
    lawCostScale: 0.95,
    baseYieldMult: 1.36,
    eraKarmaBase: 245,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 340_000_000, xingsha: 320_000, daoyun: 10_500, lianzi: 5_200, mujin: 2_100,
      qihun: 18, hai_mat: 28, reincarnation: 120, world_origin: 70,
    },
    entryTicketRatio: 0.145,
    explorerEnergy: 14,
    realmBands: [
      { maxRatio: 0.85, label: '炼虚后期', powerScale: 1.02 },
      { maxRatio: 1.15, label: '合体中期', powerScale: 1.05 },
      { maxRatio: 1.40, label: '合体圆满', powerScale: 1.08 },
      { maxRatio: 2.00, label: '大乘初期', powerScale: 1.12 },
    ],
    baseCreatorPower: 1.19,
  },
  {
    id: 'tier3',
    clockId: 'fullday',
    tier: 3,
    name: '一日大界（总 24h）',
    shortName: '一日大界',
    tagline: '封门发育 12h + 开放抢夺 12h · 护界老祖大乘至渡劫',
    totalHours: 24,
    sealHours: 12,
    openHours: 12,
    rushHours: 2,
    yearsRange: [90_000, 112_000],
    sealDevPowerMul: 1.12, // 封门 12h 老祖大乘~渡劫
    nativeRealms: ['大乘初期', '大乘后期', '渡劫中期', '渡劫圆满'],
    guardianGrowthSteps: ['化神圆满', '炼虚后期', '合体圆满', '大乘初期', '渡劫中期', '渡劫圆满'],
    maxDarkLaws: 4,
    lawCostScale: 1.20,
    baseYieldMult: 1.44,
    eraKarmaBase: 365,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 680_000_000, xingsha: 620_000, daoyun: 20_000, lianzi: 10_000, mujin: 4_000,
      qihun: 34, hai_mat: 52, reincarnation: 220, world_origin: 128,
    },
    entryTicketRatio: 0.142,
    explorerEnergy: 15,
    realmBands: [
      { maxRatio: 0.85, label: '大乘后期', powerScale: 1.085 },
      { maxRatio: 1.15, label: '渡劫中期', powerScale: 1.115 },
      { maxRatio: 1.40, label: '渡劫圆满', powerScale: 1.148 },
      { maxRatio: 2.00, label: '地仙初阶', powerScale: 1.19 },
    ],
    baseCreatorPower: 1.27,
  },
  {
    id: 'tier4',
    clockId: 'primordial',
    tier: 4,
    name: '绝世原界（总 36h）',
    shortName: '绝世原界',
    tagline: '封门发育 18h + 开放抢夺 18h · 护界老祖真仙至大罗级',
    totalHours: 36,
    sealHours: 18,
    openHours: 18,
    rushHours: 2,
    yearsRange: [220_000, 265_000],
    sealDevPowerMul: 1.18, // 封门 18h 绝世老祖真仙~大罗
    nativeRealms: ['真仙初期', '金仙后期', '太乙真仙', '大罗金仙'],
    guardianGrowthSteps: ['合体圆满', '大乘圆满', '渡劫圆满', '真仙初期', '金仙后期', '大罗金仙'],
    maxDarkLaws: 5,
    lawCostScale: 1.45,
    baseYieldMult: 1.52,
    eraKarmaBase: 520,
    daoFruitGain: 1,
    baseCost: {
      xianjing: 1_150_000_000, xingsha: 1_000_000, daoyun: 34_000, lianzi: 16_000, mujin: 6_800,
      qihun: 55, hai_mat: 85, reincarnation: 320, world_origin: 200,
    },
    entryTicketRatio: 0.138,
    explorerEnergy: 15,
    realmBands: [
      { maxRatio: 0.85, label: '真仙后期', powerScale: 1.155 },
      { maxRatio: 1.15, label: '金仙圆满', powerScale: 1.188 },
      { maxRatio: 1.40, label: '太乙真仙', powerScale: 1.225 },
      { maxRatio: 2.00, label: '大罗金仙', powerScale: 1.27 },
    ],
    baseCreatorPower: 1.36,
  },
];

export const WORLD_TIER_BY_ID = Object.fromEntries([
  ...WORLD_TIERS.map((t) => [t.id, t]),
  ...WORLD_TIERS.map((t) => [t.clockId, t]),
]);

export function resolveInvestTier(investIdOrRatio = 'standard') {
  if (typeof investIdOrRatio === 'string' && INVEST_TIER_BY_ID[investIdOrRatio]) {
    return INVEST_TIER_BY_ID[investIdOrRatio];
  }
  const num = Number(investIdOrRatio);
  if (Number.isFinite(num)) {
    // 兼容按比例传参（0.6~1.6 映射到最近的 5 档投入）
    let best = INVEST_TIERS[2];
    let bestDiff = Infinity;
    for (const t of INVEST_TIERS) {
      const diff = Math.abs(t.ratio - num);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = t;
      }
    }
    return best;
  }
  return INVEST_TIERS[2];
}

/**
 * 透明公式解析：【封门发育时长 × 5 档精细投入 + 单项珍贵资源加注】
 * 直接透明算出：
 * 1. 本土 3 位护界老祖最终发育境界与战力倍率；
 * 2. 封门养界资源消耗明细；
 * 3. 萃取成功时的资源增值倍率与世界道果跃迁厚度；
 * 4. 系统自动放开的域外准入修为上限！
 */
export function resolveTierInvest(tierId, investIdOrRatio = 'standard', extraRareBoost = null) {
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  const inv = resolveInvestTier(investIdOrRatio);

  // 单项珍贵资源加注（仅允许加注 4 种稀缺硬通货，上限防溢出）
  const cleanExtra = { qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 };
  if (extraRareBoost && typeof extraRareBoost === 'object') {
    const nb = normalizeBundle(extraRareBoost);
    for (const k of RARE_RESOURCE_KEYS) {
      cleanExtra[k] = Math.max(0, Math.min(200, Math.round(nb[k] || 0)));
    }
  }
  const extraRareValueYi = Number(bundleValueYi(cleanExtra).toFixed(3));
  const baseCostAtStandardYi = Math.max(1, bundleValueYi(tier.baseCost));
  const extraBoostRatio = Math.min(0.40, extraRareValueYi / baseCostAtStandardYi);

  const allowedDarkLaws = Math.max(1, tier.maxDarkLaws - inv.lawSlotPenalty);
  const initAuthority = inv.initAuthority;

  // 萃取增值倍率 = 封门档位基础倍率 + 投入档位风险补偿 + 稀缺资源加注小幅提成
  const yieldMult = Number((tier.baseYieldMult + inv.yieldBonus + extraBoostRatio * 0.25).toFixed(3));

  // 本土 3 位护界老祖最终发育战力倍率 = 封门时长发育系数 × (1 + 投入底蕴加成 + 加注法宝加成)
  const nativeGuardianPowerMul = Number(
    (tier.sealDevPowerMul * (1 + inv.nativePowerBonus + extraBoostRatio * 0.12)).toFixed(3)
  );

  // 域外准入修为上限（随封门时长与投入档位透明联动）
  const effectiveRatio = inv.ratio + extraBoostRatio * 0.5;
  const band = tier.realmBands.find((b) => effectiveRatio <= b.maxRatio) || tier.realmBands[tier.realmBands.length - 1];
  const invaderPowerScale = Number((band.powerScale + inv.invaderScaleDelta + extraBoostRatio * 0.04).toFixed(3));

  const investCost = addBundles(scaleBundle(tier.baseCost, inv.ratio), cleanExtra);
  const eraKarma = Math.round(tier.eraKarmaBase * inv.karmaScale + cleanExtra.reincarnation * 0.6 + cleanExtra.world_origin * 1.2);
  const daoFruitThickness = Number((inv.daoFruitThickness + (tier.tier - 1) * 0.2 + extraBoostRatio * 0.4).toFixed(2));
  const daoFruitGain = inv.id === 'allin' && tier.tier >= 3 ? 2 : tier.daoFruitGain;

  const realmIdx = Math.min(tier.nativeRealms.length - 1, inv.isLowInvest ? 1 : inv.id === 'allin' ? 3 : 2);
  const nativeGuardianRealmRange = `${tier.nativeRealms[Math.max(0, realmIdx - 1)]} ~ ${tier.nativeRealms[realmIdx]}`;

  const formulaBreakdown =
    `封门发育 ${tier.sealHours}h + 开放抢夺 ${tier.openHours}h（含末劫闭门 ${tier.rushHours}h）×「${inv.name}」` +
    (extraRareValueYi > 0 ? ` + 稀缺加注 ${extraRareValueYi.toFixed(2)} 亿` : '') +
    ` → 本土 3 位老祖发育至【${nativeGuardianRealmRange}】（战力 ${nativeGuardianPowerMul.toFixed(2)}x），` +
    `自动放开域外准入至【${band.label}】，萃取成功增值 ${yieldMult.toFixed(2)} 倍（道果厚度 ${daoFruitThickness} 层）。`;

  return {
    tier,
    investTier: inv,
    investTierId: inv.id,
    investTierName: inv.name,
    investRatio: inv.ratio,
    isLowInvest: inv.isLowInvest,
    sealHours: tier.sealHours,
    openHours: tier.openHours,
    rushHours: tier.rushHours,
    totalHours: tier.totalHours,
    allowedDarkLaws,
    initAuthority,
    yieldMult,
    nativeGuardianPowerMul,
    nativeGuardianRealmRange,
    realmCapLabel: band.label,
    invaderPowerScale,
    investCost,
    extraRareBoost: cleanExtra,
    extraRareValueYi,
    eraKarma,
    daoFruitThickness,
    daoFruitGain,
    formulaBreakdown,
  };
}

/** 铭刻单条逆天暗法则费用：100% 零仙晶、零星砂，仅耗 4 种稀缺硬通货！ */
export function darkLawCost(lawId, tierId) {
  const law = DARK_LAW_BY_ID[lawId];
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  if (!law) return null;
  const scaled = scaleBundle(law.cost, tier.lawCostScale);
  // 铁律兜底：确保大宗建材永为 0
  for (const k of COMMON_RESOURCE_KEYS) scaled[k] = 0;
  return scaled;
}
