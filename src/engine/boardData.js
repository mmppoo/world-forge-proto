/**
 * 4×4 单屏活沙盘核心数据与牌库（src/engine/boardData.js）
 *
 * 单一真值源：
 * - 锚定 12-28 实测超脱家底（9 种资源）与司命殿周收割轮回点硬上限 440/周
 * - 4 档封门养界时长 × 5 档投入（越晚放人进场，土著发育越久、境界越高、投入越厚、收成越肥）
 * - 14 张 4×4 沙盘造界牌：
 *   - 6 张基建山河/宗门牌（100% 只消耗大宗资源，不扣稀缺硬通货）
 *   - 6 张逆天暗法则牌（铁律：0 仙晶、0 星砂、0 大宗资源，100% 只耗 4 种稀缺硬通货）
 *   - 2 张核心双子牌（真·世界核心 + 假·界心幻阵）
 * - 10 种真实【相邻格子化学连锁异变（Synergy）】及对应反利用破局机制
 * - 3 套一键神局预设（均衡钓鱼毒剑局 / 薄投稳守铁壁局 / 豪赌聚宝裸奔局）
 */

import {
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  INVEST_TIERS,
  INVEST_TIER_BY_ID,
  resolveTierInvest,
  scaleBundle,
  normalizeBundle,
} from './laws.js';

export const BOARD_SIZE = 4;
export const BOARD_RULE_VERSION = 'world-forge-board-v4';

export {
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  INVEST_TIERS,
  INVEST_TIER_BY_ID,
  resolveTierInvest,
};

/** 4×4 格子方位工具 */
export const DIRS = Object.freeze([
  { key: 'north', label: '北', dr: -1, dc: 0 },
  { key: 'south', label: '南', dr: 1, dc: 0 },
  { key: 'west', label: '西', dr: 0, dc: -1 },
  { key: 'east', label: '东', dr: 0, dc: 1 },
]);

export function inBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function isEdgeCoord(r, c) {
  return inBounds(r, c) && (r === 0 || r === BOARD_SIZE - 1 || c === 0 || c === BOARD_SIZE - 1);
}

export function isInnerCoord(r, c) {
  return inBounds(r, c) && !isEdgeCoord(r, c);
}

export function coordKey(r, c) {
  return `${r},${c}`;
}

export function parseCoordKey(k) {
  const [r, c] = String(k).split(',').map(Number);
  return [r, c];
}

export function getNeighbors(r, c) {
  const list = [];
  for (const d of DIRS) {
    const nr = r + d.dr;
    const nc = c + d.dc;
    if (inBounds(nr, nc)) list.push({ ...d, r: nr, c: nc });
  }
  return list;
}

/**
 * 14 张 4×4 沙盘造界牌
 */
export const BOARD_CARDS = [
  // ======================== 一、基建山河 / 宗门牌（6 张 · 0 稀缺硬通货） ========================
  {
    id: 'dan_zong',
    name: '丹宗',
    shortName: '丹宗',
    category: 'infra',
    isGuardianSect: true,
    lawId: 'pill',
    styleId: 'poison_pill',
    signal: '煞',
    icon: '鼎',
    desc: '产疗伤仙丹与修为，坐镇丹道护界老祖；若紧邻逆丹毒则堕为【枯药魔教】。',
    guardianTitle: '丹鼎长老',
    basePowerMul: 0.98,
    cost: { xianjing: 18_000_000, xingsha: 16_000, daoyun: 550, lianzi: 320, mujin: 120, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'jian_zhong',
    name: '剑冢',
    shortName: '剑冢',
    category: 'infra',
    isGuardianSect: true,
    lawId: 'sword',
    styleId: 'sword_rush',
    signal: '煞',
    icon: '剑',
    desc: '蕴锐利剑意与强攻老祖；紧邻雷池化【天劫剑狱】，紧邻逆锋劫化【折剑魔渊】。',
    guardianTitle: '葬剑老祖',
    basePowerMul: 1.03,
    cost: { xianjing: 22_000_000, xingsha: 20_000, daoyun: 650, lianzi: 260, mujin: 180, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'gu_chao',
    name: '古朝圣城',
    shortName: '古朝',
    category: 'infra',
    isGuardianSect: true,
    lawId: 'array',
    styleId: 'iron_array',
    signal: '煞',
    icon: '城',
    desc: '聚龙脉气运与护界大军；紧邻灵泉成【紫薇天朝】，紧邻血祭成【血祭皇陵】。',
    guardianTitle: '镇国皇祖',
    basePowerMul: 1.02,
    cost: { xianjing: 24_000_000, xingsha: 22_000, daoyun: 720, lianzi: 300, mujin: 200, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'lei_chi',
    name: '天劫雷池',
    shortName: '雷池',
    category: 'infra',
    isGuardianSect: false,
    lawId: 'thunder',
    styleId: 'thunder_ctrl',
    signal: '雷',
    icon: '雷',
    desc: '蓄天雷之力劈伤踏入外敌，但也可能被机敏外敌「引雷灌剑冢」反炸！',
    basePowerMul: 0,
    cost: { xianjing: 16_000_000, xingsha: 15_000, daoyun: 500, lianzi: 200, mujin: 140, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'ling_quan',
    name: '太初灵泉',
    shortName: '灵泉',
    category: 'infra',
    isGuardianSect: false,
    lawId: 'time',
    styleId: 'poison_pill',
    signal: '灵',
    icon: '泉',
    desc: '滋养四邻加速发育并产出清泉水，外敌喝下可回血回寿、甚至反炼毒粉破枯药魔教。',
    basePowerMul: 0,
    cost: { xianjing: 15_000_000, xingsha: 14_000, daoyun: 480, lianzi: 350, mujin: 100, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'bao_ge',
    name: '藏宝秘阁',
    shortName: '秘阁',
    category: 'infra',
    isGuardianSect: false,
    lawId: 'star',
    styleId: 'chaos_origin',
    signal: '宝',
    icon: '宝',
    desc: '盛产异界奇珍，吸引游侠与贪财客；紧邻贪婪迷雾化为【千金诱杀阵】。',
    basePowerMul: 0,
    cost: { xianjing: 20_000_000, xingsha: 18_000, daoyun: 600, lianzi: 280, mujin: 160, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },

  // ======================== 二、逆天暗法则牌（6 张 · 0 仙晶/0 星砂/0 大宗，纯耗稀缺） ========================
  {
    id: 'ni_dan',
    name: '逆丹毒',
    shortName: '逆丹',
    category: 'dark_law',
    battleLawId: 'ni_dan_du',
    signal: '腥',
    icon: '毒',
    desc: '毒化四邻与丹宗，外敌服丹回血反扣 140% 气血！仅耗珍贵稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 6, world_origin: 12 },
  },
  {
    id: 'ni_feng',
    name: '逆锋劫',
    shortName: '逆锋',
    category: 'dark_law',
    battleLawId: 'ni_feng_jie',
    signal: '诡',
    icon: '锋',
    desc: '令重击剑意反噬自身并震碎护体，专克莽夫；仅耗珍贵稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 5, hai_mat: 6, world_origin: 13 },
  },
  {
    id: 'zhe_shou',
    name: '折寿道',
    shortName: '折寿',
    category: 'dark_law',
    battleLawId: 'zhe_shou_dao',
    signal: '诡',
    icon: '岁',
    desc: '修为进境翻倍但步步狂耗寿元，逼外敌未见界心先老死！仅耗稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 22, qihun: 4, hai_mat: 5, world_origin: 12 },
  },
  {
    id: 'xue_ji',
    name: '伪道血祭',
    shortName: '血祭',
    category: 'dark_law',
    battleLawId: 'wei_dao_zong',
    signal: '诡',
    icon: '血',
    desc: '表面赠修为实则暗偷血气喂给界心护盾；仅耗稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 26, qihun: 4, hai_mat: 6, world_origin: 14 },
  },
  {
    id: 'tan_lan',
    name: '贪婪迷雾',
    shortName: '贪雾',
    category: 'dark_law',
    battleLawId: 'tan_lan_mi_wu',
    signal: '诡',
    icon: '雾',
    desc: '外敌每贪 1 件秘阁奇珍，界心守将战力暴涨！仅耗稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 25, qihun: 5, hai_mat: 6, world_origin: 14 },
  },
  {
    id: 'jue_ling',
    name: '绝灵死域',
    shortName: '绝灵',
    category: 'dark_law',
    battleLawId: 'jue_ling_chao',
    signal: '诡',
    icon: '绝',
    desc: '抽干踏入者护盾与法力，与雷池紧邻化为【寂灭雷狱】；仅耗稀缺硬通货。',
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, reincarnation: 24, qihun: 4, hai_mat: 7, world_origin: 13 },
  },

  // ======================== 三、核心双子牌（2 张） ========================
  {
    id: 'world_core',
    name: '真·世界核心',
    shortName: '真界心',
    category: 'core',
    signal: '煞',
    icon: '核',
    desc: '本界命门（必放于 4×4 内格），被摧毁则造物主催熟池 100% 被劫主瓜分！',
    maxCount: 1,
    innerOnly: true,
    cost: { xianjing: 0, xingsha: 0, daoyun: 0, lianzi: 0, mujin: 0, qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
  },
  {
    id: 'fake_core',
    name: '假·界心幻阵',
    shortName: '假界心',
    category: 'core',
    signal: '煞',
    icon: '幻',
    desc: '造物主可放 1 个假核心钓鱼，莽撞未探识硬冲会吃剧毒雷爆伏击重创！',
    maxCount: 1,
    innerOnly: false,
    cost: { xianjing: 12_000_000, xingsha: 10_000, daoyun: 350, lianzi: 150, mujin: 80, qihun: 2, hai_mat: 3, reincarnation: 10, world_origin: 6 },
  },
];

export const BOARD_CARD_BY_ID = Object.fromEntries(BOARD_CARDS.map((c) => [c.id, c]));
export const BOARD_CARD_IDS = BOARD_CARDS.map((c) => c.id);
export const INFRA_CARD_IDS = BOARD_CARDS.filter((c) => c.category === 'infra').map((c) => c.id);
export const DARK_LAW_CARD_IDS = BOARD_CARDS.filter((c) => c.category === 'dark_law').map((c) => c.id);
export const GUARDIAN_SECT_CARD_IDS = BOARD_CARDS.filter((c) => c.isGuardianSect).map((c) => c.id);

/** 计算单张沙盘牌在指定界域档位下的真实费用（严守大宗/稀缺绝对分界） */
export function getBoardCardCost(cardId, tierId = 'tier1') {
  const card = BOARD_CARD_BY_ID[cardId];
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIERS[0];
  if (!card) return normalizeBundle({});
  const scale = card.category === 'dark_law' ? tier.lawCostScale : (0.72 + tier.tier * 0.22);
  const scaled = scaleBundle(card.cost, scale);
  if (card.category === 'dark_law') {
    for (const k of COMMON_RESOURCE_KEYS) scaled[k] = 0;
  } else if (card.category === 'infra') {
    for (const k of RARE_RESOURCE_KEYS) scaled[k] = 0;
  }
  return scaled;
}

/**
 * 10 种真实【相邻格子化学连锁异变（Synergy）】
 */
export const BOARD_SYNERGIES = [
  {
    id: 'ku_yao_mo_jiao',
    name: '枯药魔教',
    pair: ['dan_zong', 'ni_dan'],
    kind: 'mutation',
    mutatedSectCard: 'dan_zong',
    mutatedTitle: '枯药魔教 · 蚀骨丹尊',
    guardianPowerBonus: 0.10,
    desc: '丹宗堕化为枯药魔教，蚀骨丹尊坐镇，外敌在此与邻格服丹反扣 140% 重血！',
    counterplayId: 'purge_poison_sect',
    counterplayName: '炼清泉破毒教！',
    counterplayDesc: '携太初灵泉清泉水反炼毒粉，一键炸掉枯药魔教老祖 35% 气血并永破逆丹毒！',
  },
  {
    id: 'tian_jie_jian_yu',
    name: '天劫剑狱',
    pair: ['jian_zhong', 'lei_chi'],
    kind: 'mutation',
    mutatedSectCard: 'jian_zhong',
    mutatedTitle: '天劫剑狱 · 雷剑魔尊',
    guardianPowerBonus: 0.12,
    desc: '雷剑交织守界极强，剑狱老祖附带紫霄雷罡，硬打极难啃下！',
    counterplayId: 'divert_thunder_sword',
    counterplayName: '引雷灌剑冢！',
    counterplayDesc: '踩开雷池后引天雷反灌剑冢，双格互爆炸掉剑狱老祖 45% 气血并缴获残剑神兵！',
  },
  {
    id: 'xue_ji_huang_ling',
    name: '血祭皇陵',
    pair: ['gu_chao', 'xue_ji'],
    kind: 'mutation',
    mutatedSectCard: 'gu_chao',
    mutatedTitle: '血祭皇陵 · 镇陵血帝',
    guardianPowerBonus: 0.10,
    coreShieldBonus: 0.14,
    desc: '皇陵暗抽踏入外敌血气给界心叠厚护盾，拖得越久界心越肉！',
    counterplayId: 'hijack_blood_furnace',
    counterplayName: '反夺血炉撞界心！',
    counterplayDesc: '踩开血祭格识破真相后反夺血炉，调转皇陵血傀直撞掉界心 25% 护盾！',
  },
  {
    id: 'qian_jin_you_sha',
    name: '千金诱杀阵',
    pair: ['bao_ge', 'tan_lan'],
    kind: 'mutation',
    mutatedSectCard: 'bao_ge',
    mutatedTitle: '千金诱杀阵 · 幻宝秘阁',
    desc: '宝物翻倍诱人，外敌每贪 1 次界心守将战力暴涨！',
    counterplayId: 'empty_pouch_break',
    counterplayName: '空囊破执！',
    counterplayDesc: '识破诱杀阵后忍痛不贪反震贪雾，直接削弱界心守将 10% 攻防！',
  },
  {
    id: 'ku_rong_sui_quan',
    name: '枯荣岁泉',
    pair: ['ling_quan', 'zhe_shou'],
    kind: 'mutation',
    mutatedSectCard: 'ling_quan',
    mutatedTitle: '枯荣岁泉',
    desc: '踏入瞬间修为大涨 1 境（战力 +14%）但猛折 35 年寿元，燃命换强！',
    counterplayId: 'burn_life_surge',
    counterplayName: '燃寿换境！',
    counterplayDesc: '主动引岁泉燃寿换取破境暴涨，趁高境速碾老祖！',
  },
  {
    id: 'ji_mie_lei_yu',
    name: '寂灭雷狱',
    pair: ['lei_chi', 'jue_ling'],
    kind: 'mutation',
    mutatedSectCard: 'lei_chi',
    mutatedTitle: '寂灭雷狱',
    desc: '双格雷绝交织，封蓝断盾且落雷重创，极为致命！',
    counterplayId: 'sever_void_thunder',
    counterplayName: '断绝灵破雷狱！',
    counterplayDesc: '先踏入绝灵死域斩断阵眼，即可解除寂灭雷狱双格封蓝断盾并反吸 1 点精力！',
  },
  {
    id: 'chang_sheng_yao_gu',
    name: '长生药谷',
    pair: ['dan_zong', 'ling_quan'],
    kind: 'positive',
    mutatedSectCard: 'dan_zong',
    mutatedTitle: '长生药谷 · 青莲丹祖',
    sealGrowthBonus: 0.15,
    yieldAddBonus: 0.08,
    desc: '正向演化：封门期加速全界老祖成长 +15%，炼界催熟收益额外 +8%！',
  },
  {
    id: 'zhe_jian_mo_yuan',
    name: '折剑魔渊',
    pair: ['jian_zhong', 'ni_feng'],
    kind: 'mutation',
    mutatedSectCard: 'jian_zhong',
    mutatedTitle: '折剑魔渊 · 断锋剑鬼',
    guardianPowerBonus: 0.09,
    desc: '剑修莽夫首手抢攻必遭天道倒卷重伤，需改用守势或破盾招式破局！',
  },
  {
    id: 'zi_wei_tian_chao',
    name: '紫薇天朝',
    pair: ['gu_chao', 'ling_quan'],
    kind: 'positive',
    mutatedSectCard: 'gu_chao',
    mutatedTitle: '紫薇天朝 · 圣朝帝尊',
    guardianPowerBonus: 0.08,
    coreShieldBonus: 0.16,
    desc: '国运昌隆，自动向界心输送 +16% 龙脉护核厚盾！',
  },
  {
    id: 'hu_he_suo_lian',
    name: '护核锁链',
    pair: ['GUARDIAN_SECT', 'world_core'],
    kind: 'guard_chain',
    coreShieldBonus: 0.18,
    coreDefBonus: 0.07,
    desc: '紧邻真界心的护界宗门自动结成护核锁链（每条 +18% 界心护盾）；拔除该老祖锁链立碎！',
  },
];

export const BOARD_SYNERGY_BY_ID = Object.fromEntries(BOARD_SYNERGIES.map((s) => [s.id, s]));

/**
 * 3 套一键神局预设（4×4 = 16 格矩阵，null 为空灵脉）
 * 注意：不同界域档位暗法则槽位上限不同（tier1 标准 2 条、tier2 3 条、tier3 4 条、tier4 5 条），
 * applyBoardPreset 会自动按 tierId + investId 裁剪超出槽位的暗法则牌，确保一键合法开局！
 */
export const BOARD_PRESETS = {
  balanced_bait_board: {
    id: 'balanced_bait_board',
    name: '均衡钓鱼毒剑局',
    tag: '推荐 · 多重连锁',
    desc: '内格双核钓鱼（真核心配护核锁链 + 假界心），外围排布枯药魔教、天劫剑狱、血祭皇陵与千金诱杀阵！',
    recommendedInvest: 'heavy',
    // 4×4 棋盘：内格 (1,1)(1,2)(2,1)(2,2)
    grid: [
      ['ling_quan', 'dan_zong', 'ni_dan', 'bao_ge'],
      ['lei_chi',   'jian_zhong', 'world_core', 'tan_lan'],
      ['ni_feng',   'fake_core',  'gu_chao',    'xue_ji'],
      [null,        'bao_ge',     'ling_quan',  'jue_ling'],
    ],
  },
  turtle_iron_board: {
    id: 'turtle_iron_board',
    name: '薄投稳守铁壁局',
    tag: '省家底 · 正向发育',
    desc: '薄/轻投控门槛，核心旁布设长生药谷、紫薇天朝与双重护核锁链，辅以精选逆丹/逆锋稳健守成！',
    recommendedInvest: 'light',
    grid: [
      ['ling_quan', 'dan_zong',  'ling_quan', null],
      ['bao_ge',    'gu_chao',   'world_core', 'ling_quan'],
      [null,        'fake_core', 'dan_zong',   'ni_feng'],
      ['ni_dan',    null,        'jian_zhong', null],
    ],
  },
  greedy_naked_board: {
    id: 'greedy_naked_board',
    name: '豪赌聚宝裸奔局',
    tag: '高危反面教材 · 0暗法则',
    desc: '160% 豪赌拉满催熟池，满盘堆藏宝秘阁与正统宗门却不买 1 张暗法则、不设假界心，专检裸奔必被狠人抄家！',
    recommendedInvest: 'allin',
    grid: [
      ['bao_ge',    null,         'bao_ge',     'ling_quan'],
      [null,        'jian_zhong', 'world_core', 'bao_ge'],
      ['bao_ge',    'gu_chao',    'dan_zong',   null],
      [null,        'bao_ge',     null,         'bao_ge'],
    ],
  },
};

export const BOARD_PRESET_IDS = Object.keys(BOARD_PRESETS);

/** 6 阶宗门老祖封门破境表（不同界域档位对应不同境界阶梯，越久境界越高！） */
export const REALM_LADDER_BY_TIER = {
  tier1: ['结丹初期', '结丹圆满', '元婴初期', '元婴中期', '元婴后期', '化神初期'],
  tier2: ['元婴中期', '元婴圆满', '化神中期', '化神圆满', '炼虚中期', '合体初期'],
  tier3: ['化神后期', '炼虚后期', '合体中期', '合体圆满', '大乘后期', '渡劫初期'],
  tier4: ['合体圆满', '大乘圆满', '渡劫圆满', '真仙初期', '金仙后期', '大罗金仙'],
};
