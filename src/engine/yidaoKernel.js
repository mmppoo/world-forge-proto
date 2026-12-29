/**
 * 通用回合制脑力 PVP 底座「弈道盘」v3（yidaoKernel.js）
 *
 * 极简化对外体验 + 保留硬核对称战斗数学底盘：
 * - 对外 10 秒看懂：「选 1 个化身打法 + 排 4 招出招顺序 + 藏 1 手杀招（放假架势诱敌）」
 * - 彻底砍掉让玩家发懵的「定式 / 锦囊 1 / 锦囊 2」手配表——内部按选定化身打法自动内置合理应对节奏！
 * - 同时兼容 4 招循环（新默认）与 5 招循环（基准对比），保留 2,000 场对称镜像与 2,700 场十法则循环赛平衡
 * - 零透视公平盲推桌面、真假同池前兆、武侠修仙大白话临场拆招（硬挡/破盾/闪避/打断）与战报复盘
 * - 50ms 预算保护、零 Set 全可 JSON 序列化
 */

import {
  BALANCE,
  COMBAT_STYLE_BY_ID,
  LAW_BY_ID,
  RING_COUNTER_BONUS,
  RULE_VERSION,
  ringRelation,
  styleForLaw,
} from './laws.js';

export const MAX_ROUNDS = BALANCE.maxRounds;
export const SINGLE_HIT_CAP = BALANCE.singleHitCap;
export const ROUND_DMG_CAP = BALANCE.roundDmgCap;
export const QI_MAX = 3;

export const FORMS = {
  base: { id: 'base', name: '稳打原式', desc: '照常出招，稳健无代价' },
  charge: { id: 'charge', name: '蓄力重击', desc: '重招先蓄半拍后爆发穿甲，被打断则威力回落' },
  breach: { id: 'breach', name: '破甲专精', desc: '砸护盾极痛并在碎盾时返还三成法力' },
  split: { id: 'split', name: '化劲卸伤', desc: '挨重伤时把四成余劲延后两回合慢慢消解' },
};

export const TACTIC_WHEN = {
  foe_shield: '见敌立盾',
  foe_charge: '见敌蓄力',
  self_low: '血量过半下',
  foe_low: '对手残血',
  mp_low: '法力告急',
  round_1_3: '开局前三合',
};

export const TACTIC_DO = {
  break_shield: '改砸破盾重击',
  guard_up: '改立凝盾守势',
  heal_up: '改运功回气',
  burst_heavy: '改轰法则绝招',
  basic_mp: '改平攻蓄灵',
  step_evade: '改踏步闪避',
};

/** 对外极简 4 招选项（玩家排 4 招顺序只看这 4 个大白话招式！） */
export const SIMPLE_MOVE_IDS = ['basic', 'guard', 'break', 'law_2'];

export const MOVES = {
  basic: { id: 'basic', name: '平攻蓄灵', shortDesc: '不耗蓝，稳打伤害并回大量法力', mp: 0, gainMp: 145, cd: 0, mult: 1.04, tellKind: 'none' },
  guard: { id: 'guard', name: '凝盾守势', shortDesc: '立起厚护盾并减伤，稳接重招', mp: 55, gainMp: 95, cd: 1, mult: 0.35, shieldPct: 0.15, guardTurns: 1, tellKind: 'shield' },
  break: { id: 'break', name: '破盾重击', shortDesc: '专砸护盾（2.25倍碎盾）并挂破甲', mp: 85, gainMp: 0, cd: 1, mult: 1.18, vsShield: 2.25, applyBreak: true, tellKind: 'strike' },
  step: { id: 'step', name: '踏步游走', shortDesc: '提速拉闪避，打乱敌方节奏', mp: 65, gainMp: 35, cd: 1, mult: 0.78, evaUp: 0.16, spdUp: 14, tellKind: 'none' },
  heal: { id: 'heal', name: '运功回气', shortDesc: '回血并清掉身上毒伤与减速', mp: 145, gainMp: 0, cd: 2, mult: 0, healPct: 0.17, cleanse: 1, tellKind: 'heal' },
  law_1: { id: 'law_1', name: '法则快招', shortDesc: '本派轻快法术，耗蓝低冷却短', isLaw: 1 },
  law_2: { id: 'law_2', name: '法则绝招', shortDesc: '本派压箱重手，威力与特效拉满', isLaw: 2 },
};

/** 4 种临场拆招（全武侠修仙大白话，1 秒看懂！） */
export const INTERVENTIONS = {
  keep: { id: 'keep', name: '照原招打', counterKind: null, desc: '按原定招序出手，省下一次拆招机会' },
  counter_guard: { id: 'counter_guard', name: '硬挡', counterKind: 'heavy', desc: '架住对方蓄力重手！减伤立小盾，逼出破绽并 +1 真气' },
  counter_break: { id: 'counter_break', name: '破盾', counterKind: 'shield', desc: '趁对方起盾一击砸碎！削盾破防，逼出破绽并 +1 真气' },
  counter_step: { id: 'counter_step', name: '闪避', counterKind: 'control', desc: '身形错开躲掉控制暗算！本回合免控并 +1 真气' },
  counter_interrupt: { id: 'counter_interrupt', name: '打断', counterKind: 'heal', alsoKinds: ['heavy'], desc: '抢先出手打散对方回血或蓄力重招！逼出破绽并 +1 真气' },
};

/** 真假同池前兆文案库（每类 4 句）：真招与暗藏杀招假架势同池确定性抽取，杜绝穿帮！ */
export const TELL_POOL = {
  heavy: [
    '对方周身真元猛地向掌心坍缩，空气骤然发沉，眼看一记开山重手就要劈落！',
    '对方退后半步压低身架，四周风声陡停，沉重杀机直锁你胸口命门！',
    '凌厉罡气如潮涌向兵锋，脚下青石寸寸龟裂，显然要倾力砸出杀招！',
    '衣袂无风狂舞，一股泰山压顶般的威压迎面扑来，重击已至弦上！',
  ],
  shield: [
    '对方双指连点，几道厚重灵纹在身前交错亮起，眼看就要架起护身铁壁！',
    '袖袍一甩引动地气合拢，浑厚玄光绕身急转，摆明了要凝盾硬守！',
    '双掌内合将门户封得密不透风，一层凝实灵盾正快速成型！',
    '脚下符光漫开，对方气息陡然转沉转稳，明显打算固守化劲！',
  ],
  control: [
    '对方眼底冷光一闪，数缕诡谲气机悄无声息锁向你周身退路与关节！',
    '四周空气忽然黏稠发冷，一股阴寒灵压从侧后方缠绕过来，想封死你身形！',
    '对方指诀微变，几道无形锁链破空探出，意图先手控住你动弹不得！',
    '杀气忽敛转为阴冷压迫，直扑你灵台窍穴，避之不及便要吃暗算！',
  ],
  heal: [
    '对方攻势忽然一收，气息沉入丹田，周身泛起温润青光，正欲趁机运功疗伤！',
    '身形略退半步垂目吐纳，身上翻涌的伤口隐隐往回愈合！',
    '掌心亮起生机灵华，气血倒卷归元，眼看就要把伤势补回去一大截！',
    '对方放缓架势调息回气，一道绵长回元灵机自丹田升腾而起！',
  ],
  strike: [
    '对方脚尖一点欺身疾进，一记刁钻快招直刺你护体薄弱处！',
    '锋芒聚作一线破空而来，出招极快极脆，意图抢占先机！',
    '身形猛地前倾，掌风带着尖锐破空声朝你面门急扫过来！',
    '气机骤然前压，一记毫不花哨的疾刺转瞬即至！',
  ],
};

export function hashStr(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function createRng(seed) {
  let a = hashStr(seed) || 0x6d2b79f5;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * 标准化招序：支持新默认 4 招循环（平攻蓄灵/凝盾守势/破盾重击/法则绝招），同时兼容 5 招循环！
 */
export function normalizeSlots(slots, preferLen = null) {
  const len = preferLen || (Array.isArray(slots) && slots.length === 5 ? 5 : 4);
  const fallback4 = ['guard', 'law_2', 'basic', 'break'];
  const fallback5 = ['law_1', 'guard', 'law_2', 'basic', 'break'];
  const fallback = len === 5 ? fallback5 : fallback4;
  const arr = Array.isArray(slots) && slots.length === len ? [...slots] : [...fallback];

  for (let i = 0; i < len; i++) {
    if (!MOVES[arr[i]]) arr[i] = fallback[i];
    const prev = arr[(i + len - 1) % len];
    // 防止冷却招连续重复放导致卡手
    if (arr[i] === prev && ['law_2', 'heal', 'guard', 'break'].includes(arr[i])) arr[i] = 'basic';
  }
  return arr;
}

/**
 * 构造完全对称的标准化参战快照（支持极简 styleId 一键套用，也兼容手工 main/slots 传参）
 */
export function buildFighterSpec(opts = {}) {
  const style = opts.styleId && COMBAT_STYLE_BY_ID[opts.styleId]
    ? COMBAT_STYLE_BY_ID[opts.styleId]
    : (opts.main ? styleForLaw(opts.main) : COMBAT_STYLE_BY_ID.sword_rush);

  const law = LAW_BY_ID[opts.main] || LAW_BY_ID[style.main] || LAW_BY_ID.sword;
  const b = law.statBias;
  const power = Math.max(0.35, Number(opts.power) || 1.0);
  const baseHp = 6000 * power * b.hp;
  const baseAtk = 1000 * power * b.atk;
  const baseDef = 780 * power * b.def;
  const hpPct = clamp(opts.hpPct ?? 1, 0.05, 1);

  const rawSlots = Array.isArray(opts.slots) && (opts.slots.length === 4 || opts.slots.length === 5)
    ? opts.slots
    : style.defaultSlots;
  const slots = normalizeSlots(rawSlots, rawSlots.length);

  // 若调用方未显式传 form / tactics，自动按化身打法内置合理攻防节奏（彻底告别手动配定式/锦囊！）
  const useForm = opts.form && FORMS[opts.form] ? opts.form : (opts.styleId ? style.internalForm : 'base');
  const useTactics = Array.isArray(opts.tactics)
    ? opts.tactics.slice(0, 2).map((t) => ({ ...t }))
    : (opts.styleId ? style.internalTactics.map((t) => ({ ...t })) : []);

  const feintSlot = Number.isInteger(opts.feintSlot) && opts.feintSlot >= 0 && opts.feintSlot < slots.length
    ? opts.feintSlot
    : -1;

  return {
    id: opts.id || 'fighter',
    name: opts.name || `${law.name}修士`,
    styleId: opts.styleId || style.id,
    styleName: style.name,
    main: law.id,
    power,
    maxHp: Math.round(baseHp),
    hp: Math.round(baseHp * hpPct),
    maxMp: 1000,
    mp: 1000,
    atk: Math.round(baseAtk),
    def: Math.round(baseDef),
    spd: Math.round(b.spd + (opts.spdBonus || 0)),
    crit: b.crit + (opts.critBonus || 0),
    cdmg: 1.55,
    res: b.res,
    pen: b.pen,
    blk: b.blk,
    eva: b.eva,
    slots,
    form: useForm,
    tactics: useTactics,
    feintSlot,
    feintTell: opts.feintTell && TELL_POOL[opts.feintTell] ? opts.feintTell : 'shield',
    interventionsLeft: Math.max(0, Number(opts.interventions ?? 0)),
    dmgMod: Number(opts.dmgMod ?? 1),
    takenMod: Number(opts.takenMod ?? 1),
    role: opts.role || 'neutral',
    darkLawBreaks: Array.isArray(opts.darkLawBreaks) ? [...new Set(opts.darkLawBreaks)] : [],
    baitCount: Number(opts.baitCount || 0),
    kills: Number(opts.kills || 0),
    isWorldGuard: Boolean(opts.isWorldGuard),
    startShieldPct: Number(opts.startShieldPct || 0),
    styleTag: opts.styleTag || '',
  };
}

function deriveStyleTag(spec) {
  if (spec.styleTag) return spec.styleTag;
  const s = spec.slots;
  const guardCount = s.filter((x) => x === 'guard' || x === 'heal').length;
  if (guardCount >= 2) return '稳守反击';
  if (s[0] === 'law_2' || s[1] === 'law_2') return '抢攻爆发';
  if (spec.feintSlot >= 0) return '暗藏杀招';
  return spec.styleName || '均衡连招';
}

function makeRuntimeUnit(spec, side) {
  const law = LAW_BY_ID[spec.main] || LAW_BY_ID.sword;
  const slotLen = spec.slots.length;
  // 公开桌面记忆：初始只翻开对手的第 1、3 招（index 0, 2）；战斗中用出的盖牌真招会自动翻开
  const revealedSlots = Array.from({ length: slotLen }, (_, idx) => idx === 0 || idx === 2);
  return {
    ...spec,
    side,
    law,
    slotLen,
    styleTag: deriveStyleTag(spec),
    shield: spec.startShieldPct > 0 ? Math.round(spec.maxHp * spec.startShieldPct) : 0,
    qi: 0,
    slotIdx: 0,
    cds: {},
    st: {},
    stacks: { star: 0, mark: 0 },
    charged: 0,
    coverUntil: 0,
    splitNextWeak: false,
    debts: {},
    acts: 0,
    dealt: 0,
    roundTaken: 0,
    tacticCd: 0,
    tacticUsed: [0, 0],
    firstHeavyUsed: false,
    openExposed: false,
    immuneControlThisRound: false,
    interventionsUsed: 0,
    countersWon: 0,
    feintsFallen: 0,
    feintsTriggered: 0,
    sigCasts: 0,
    revealedSlots,
    observedFeintCount: 0,
    observedMoves: [],
  };
}

function getMoveDetail(u, moveId) {
  if (moveId === 'law_1') return { ...u.law.lightSkill, baseId: 'law_1' };
  if (moveId === 'law_2') return { ...u.law.heavySkill, baseId: 'law_2' };
  return { ...MOVES[moveId], baseId: moveId };
}

function checkTactic(u, foe, round) {
  if (u.tacticCd > 0) return null;
  for (let i = 0; i < u.tactics.length; i++) {
    const t = u.tactics[i];
    if (!t || u.tacticUsed[i] >= 2) continue;
    let matched = false;
    if (t.when === 'foe_shield') matched = foe.shield > foe.maxHp * 0.05;
    else if (t.when === 'foe_charge') matched = foe.charged === 1;
    else if (t.when === 'self_low') matched = u.hp < u.maxHp * 0.52;
    else if (t.when === 'foe_low') matched = foe.hp < foe.maxHp * 0.42;
    else if (t.when === 'mp_low') matched = u.mp < 180;
    else if (t.when === 'round_1_3') matched = round <= 3;
    if (!matched) continue;

    const mapDo = {
      break_shield: 'break',
      guard_up: 'guard',
      heal_up: 'heal',
      burst_heavy: 'law_2',
      basic_mp: 'basic',
      step_evade: 'step',
    };
    const moveId = mapDo[t.do];
    if (!moveId) continue;
    const mv = getMoveDetail(u, moveId);
    if ((u.cds[moveId] || 0) > 0 || u.mp < (mv.mp || 0)) continue;
    u.tacticUsed[i] += 1;
    u.tacticCd = 2;
    return { moveId, fromTactic: `${TACTIC_WHEN[t.when] || t.when}顺手${TACTIC_DO[t.do] || t.do}` };
  }
  return null;
}

function pickTellLine(tellKind, seedKey) {
  const pool = TELL_POOL[tellKind];
  if (!pool || pool.length === 0) return '';
  return pool[hashStr(seedKey) % pool.length];
}

function planUnitAction(u, foe, round, seedPrefix) {
  if (u.st.freeze) {
    return { skippedByFreeze: true, moveId: 'frozen', detail: { name: '定身冰封' }, isFeint: false, tellKind: 'none', realTellKind: 'none', tell: '' };
  }

  if (u.qi >= QI_MAX) {
    return {
      moveId: 'sig',
      detail: u.law.sigCard,
      isSig: true,
      slotPos: -1,
      isFeint: false,
      realTellKind: 'heavy',
      tellKind: 'heavy',
      tell: pickTellLine('heavy', `${seedPrefix}|sig|${u.side}|${round}`),
    };
  }

  const tac = checkTactic(u, foe, round);
  if (tac) {
    const detail = getMoveDetail(u, tac.moveId);
    const tk = detail.tellKind || 'none';
    return {
      moveId: tac.moveId,
      detail,
      slotPos: -1,
      fromTactic: tac.fromTactic,
      isFeint: false,
      realTellKind: tk,
      tellKind: tk,
      tell: pickTellLine(tk, `${seedPrefix}|tac|${u.side}|${round}`),
    };
  }

  const slotPos = u.slotIdx % u.slotLen;
  const rawId = u.slots[slotPos];
  const detail = getMoveDetail(u, rawId);
  const canCast = (u.cds[rawId] || 0) <= 0 && u.mp >= (detail.mp || 0);
  const finalId = canCast ? rawId : 'basic';
  const finalDetail = getMoveDetail(u, finalId);
  const realTellKind = finalDetail.tellKind || 'none';
  const isFeint = canCast && u.feintSlot === slotPos;

  let effectiveFeintTell = u.feintTell;
  if (isFeint && effectiveFeintTell === realTellKind) {
    const alts = ['heavy', 'shield', 'control', 'heal'].filter((k) => k !== realTellKind);
    effectiveFeintTell = alts[slotPos % alts.length];
  }
  const tellKind = isFeint ? effectiveFeintTell : realTellKind;
  const tell = pickTellLine(tellKind, `${seedPrefix}|slot|${u.side}|${round}|${slotPos}`);

  return { moveId: finalId, detail: finalDetail, slotPos, isFeint, realTellKind, tellKind, tell };
}

/** 构造与人类玩家 100% 等价的公开桌面信息（严格零透视，绝不含 isFeint / 未翻开招式！） */
function buildPublicPromptView(observer, target, targetPlan, round, observerPlan = null) {
  const slotsView = target.slots.map((mvId, idx) => {
    const isCurrent = targetPlan.slotPos === idx;
    if (target.revealedSlots[idx]) {
      const d = getMoveDetail(target, mvId);
      return { index: idx, revealed: true, isCurrent, moveId: mvId, moveName: d.name, tellKind: d.tellKind || 'none' };
    }
    return { index: idx, revealed: false, isCurrent, moveId: null, moveName: '【暗招未露】', tellKind: null };
  });

  const mySlotsView = observer.slots.map((mvId, idx) => {
    const d = getMoveDetail(observer, mvId);
    const isCurrent = observerPlan ? observerPlan.slotPos === idx : (observer.slotIdx % observer.slotLen) === idx;
    return {
      index: idx,
      isCurrent,
      moveId: mvId,
      moveName: d.name,
      tellKind: d.tellKind || 'none',
      mpCost: d.mp || 0,
      cdLeft: observer.cds[mvId] || 0,
    };
  });

  const hasCounterableTell = Boolean(
    !targetPlan.skippedByFreeze && targetPlan.tellKind && targetPlan.tellKind !== 'none' && targetPlan.tellKind !== 'strike'
  );
  const readableTell = targetPlan.tell
    || (targetPlan.skippedByFreeze
      ? '对方已被定身冰封，本合动弹不得。'
      : '对方沉稳递出平攻蓄灵或试探轻招，暂无大破绽可拆，可照常出招。');

  return {
    round,
    maxRounds: MAX_ROUNDS,
    myName: observer.name,
    myLaw: observer.main,
    myLawName: observer.law?.name || observer.main,
    myStyleName: observer.styleName,
    mySlotsView,
    myPlannedMove: observerPlan
      ? {
          moveId: observerPlan.moveId,
          moveName: observerPlan.detail?.name || observerPlan.moveId,
          isSig: Boolean(observerPlan.isSig),
          fromTactic: observerPlan.fromTactic || null,
          slotPos: observerPlan.slotPos ?? -1,
        }
      : null,
    myStats: {
      hp: observer.hp,
      maxHp: observer.maxHp,
      shield: observer.shield,
      mp: observer.mp,
      maxMp: observer.maxMp,
      qi: observer.qi,
      maxQi: QI_MAX,
      buffs: Object.keys(observer.st),
    },
    foeName: target.name,
    foeLaw: target.main,
    foeLawName: target.law?.name || target.main,
    foeStyleName: target.styleName,
    foeStyleTag: target.styleTag,
    foeSlotPos: targetPlan.slotPos,
    foeSlotsView: slotsView,
    foeStats: {
      hp: target.hp,
      maxHp: target.maxHp,
      shield: target.shield,
      mp: target.mp,
      maxMp: target.maxMp,
      qi: target.qi,
      maxQi: QI_MAX,
      buffs: Object.keys(target.st),
    },
    foeObservedFeintCount: target.observedFeintCount,
    foeRecentMoves: target.observedMoves.slice(-4),
    foeCharged: target.charged === 1,
    hasCounterableTell,
    tell: readableTell,
    tellKind: targetPlan.tellKind,
    interventionsLeft: observer.interventionsLeft,
    canIntervene: observer.interventionsLeft > 0 && !targetPlan.skippedByFreeze,
    myHpPct: Number((observer.hp / observer.maxHp).toFixed(3)),
    foeHpPct: Number((target.hp / target.maxHp).toFixed(3)),
    myQi: observer.qi,
    foeQi: target.qi,
    foeShieldPct: Number((target.shield / target.maxHp).toFixed(3)),
    options: Object.values(INTERVENTIONS),
  };
}

/**
 * 彻底零透视的公平盲推 AI：只读公开桌面 `publicView`（与真人眼睛看到的一字不差！）
 */
export function chooseAutoIntervention(publicView, intelligence = 0.55, rng = Math.random) {
  if (!publicView || publicView.interventionsLeft <= 0) return 'keep';
  const tk = publicView.tellKind;
  if (!tk || tk === 'none' || tk === 'strike') return 'keep';

  const counterOf = (kind) =>
    kind === 'heavy' ? 'counter_guard' :
    kind === 'shield' ? 'counter_break' :
    kind === 'control' ? 'counter_step' :
    kind === 'heal' ? 'counter_interrupt' : 'keep';

  const slotInfo = publicView.foeSlotPos >= 0 ? publicView.foeSlotsView?.[publicView.foeSlotPos] : null;

  // ① 纯公开逻辑推理：比对已翻开招位的前兆是否自相矛盾（识破对手暗藏假架势！）
  if (slotInfo && slotInfo.revealed && intelligence >= 0.45) {
    const expectedKind = slotInfo.tellKind;
    const likelySig = publicView.foeQi >= QI_MAX;
    if (!likelySig && expectedKind && expectedKind !== tk && expectedKind !== 'none') {
      if (rng() < clamp(intelligence, 0.45, 0.96)) {
        const realCounter = counterOf(expectedKind);
        if (realCounter !== 'keep' && (expectedKind === 'heavy' || expectedKind === 'heal') && rng() < 0.55) {
          return realCounter;
        }
        return 'keep';
      }
    }
  }

  const directChoice = counterOf(tk);
  if (directChoice === 'keep') return 'keep';

  const isHiddenSlot = !slotInfo || !slotInfo.revealed;
  const foeHasUnseenFeint = publicView.foeObservedFeintCount === 0;

  if (intelligence >= 0.65) {
    if (isHiddenSlot && foeHasUnseenFeint && publicView.round <= 4 && publicView.foeQi < QI_MAX && !publicView.foeCharged) {
      return rng() < 0.25 ? directChoice : 'keep';
    }
    const wantProb = (publicView.foeQi >= QI_MAX || publicView.foeCharged ? 0.92 : 0.72) + (publicView.myHpPct < 0.5 ? 0.14 : 0);
    return rng() < clamp(wantProb, 0.3, 0.96) ? directChoice : 'keep';
  }

  return rng() < 0.78 ? directChoice : 'keep';
}

/** 创建弈道盘战斗会话（支持手打停顿交互 & 全自动复算，50ms 预算保护） */
export function createYidaoSession(config) {
  const {
    specA,
    specB,
    seed = 'yidao-seed',
    interactive = false,
    autoIntelligenceA = 0.55,
    autoIntelligenceB = 0.55,
    darkLaws = [],
    tieBreak = 'fair',
    keepLog = true,
    budgetMs = 50,
  } = config;

  const rng = createRng(seed);
  const A = makeRuntimeUnit(specA, 'A');
  const B = makeRuntimeUnit(specB, 'B');
  const envLaws = Array.isArray(darkLaws) ? [...new Set(darkLaws)] : [];
  const hasEnvLaw = (id) => envLaws.includes(id);
  const brokeLaw = (u, id) => u.darkLawBreaks.includes(id);
  const log = [];
  const startTime = Date.now();

  const DL = BALANCE.darkLaws;
  if (hasEnvLaw('ni_dan_du')) {
    const applyPoisonStart = (explorer, guard) => {
      if (!guard.isWorldGuard) return;
      if (brokeLaw(explorer, 'ni_dan_du')) {
        const dmg = Math.round(guard.maxHp * DL.ni_dan_du.counterPoisonStartPct);
        guard.hp = Math.max(1, guard.hp - dmg);
        if (keepLog) log.push({ round: 1, text: `【破律绝招 · 毒丹暗投】${explorer.name}开打前暗中把逆炼毒丹喂给${guard.name}，当场炸掉他 ${dmg} 点气血（${Math.round(DL.ni_dan_du.counterPoisonStartPct * 100)}%）！` });
      }
    };
    applyPoisonStart(A, B);
    applyPoisonStart(B, A);
  }

  if (hasEnvLaw('tan_lan_mi_wu')) {
    const applyGreed = (explorer, guard) => {
      if (!guard.isWorldGuard) return;
      if (brokeLaw(explorer, 'tan_lan_mi_wu')) {
        guard.dmgMod *= (1 - DL.tan_lan_mi_wu.counterGuardWeaken);
        guard.takenMod *= (1 + DL.tan_lan_mi_wu.counterGuardWeaken);
        if (keepLog) log.push({ round: 1, text: `【破律绝招 · 当面碎饵】${explorer.name}阵前震碎假宝反震贪雾，${guard.name}攻防威压反降 ${Math.round(DL.tan_lan_mi_wu.counterGuardWeaken * 100)}%！` });
      } else if (explorer.baitCount > 0) {
        const dmgBoost = 1 + Math.min(0.80, explorer.baitCount * DL.tan_lan_mi_wu.perBaitDmgBoost);
        const takenDiv = 1 + Math.min(0.40, explorer.baitCount * DL.tan_lan_mi_wu.perBaitTakenReduce);
        guard.dmgMod *= dmgBoost;
        guard.takenMod /= takenDiv;
        if (keepLog) log.push({ round: 1, kind: 'dark_law', law: 'tan_lan_mi_wu', text: `【暗法则 · 贪婪迷雾】${explorer.name}怀里揣着 ${explorer.baitCount} 件诱饵古宝，反而给${guard.name}叠起 +${Math.round((dmgBoost - 1) * 100)}% 杀威！` });
      }
    };
    applyGreed(A, B);
    applyGreed(B, A);
  }

  if (hasEnvLaw('yin_guo_xue_shui')) {
    const applyBloodTax = (explorer, guard) => {
      if (!guard.isWorldGuard) return;
      if (!brokeLaw(explorer, 'yin_guo_xue_shui') && explorer.kills > 0) {
        const extra = Math.min(0.32, explorer.kills * DL.yin_guo_xue_shui.perKillTakenAdd);
        explorer.takenMod *= (1 + extra);
        if (keepLog) log.push({ round: 1, kind: 'dark_law', law: 'yin_guo_xue_shui', text: `【暗法则 · 因果血税】${explorer.name}背着 ${explorer.kills} 条土著人命，挨打承伤暴增 +${Math.round(extra * 100)}%！` });
      }
    };
    applyBloodTax(A, B);
    applyBloodTax(B, A);
  }

  let round = 1;
  let finished = false;
  let winner = null;
  let pendingDecision = null;
  let roundState = null;
  let budgetExceeded = false;
  let interactiveMode = Boolean(interactive);
  let lastRoundLog = [];
  const keyMoments = [];

  const emit = (text, meta = {}) => {
    if (keepLog && log.length < 160) log.push({ round, text, ...meta });
  };

  const lateDmg = () => 1 + BALANCE.lateDmgPerRound * Math.max(0, round - (BALANCE.lateStartRound - 1));
  const lateAid = () => Math.max(0.2, 1 - BALANCE.lateAidDropPerRound * Math.max(0, round - (BALANCE.lateStartRound - 1)));

  function effSpd(u) {
    let s = u.spd;
    if (u.st.spdUp) s += u.st.spdUp.val || 14;
    if (u.st.slow) s *= (1 - (u.st.slow.pct || 0.16));
    if (u.st.paralyze) s *= 0.72;
    return Math.max(20, s);
  }

  function effAtk(u) {
    let a = u.atk;
    if (u.st.atkUp) a *= (1 + (u.st.atkUp.pct || 0.08));
    if (u.st.weak) a *= (1 - (u.st.weak.pct || 0.10));
    return a;
  }

  function effDef(u) {
    let d = u.def;
    if (u.st.break) d *= (1 - (u.st.break.pct || 0.20));
    return d;
  }

  function applyHeal(u, rawAmt, sourceTag) {
    if (u.hp <= 0 || rawAmt <= 0) return 0;
    if (hasEnvLaw('ni_dan_du') && !u.isWorldGuard && !brokeLaw(u, 'ni_dan_du') && sourceTag !== 'lifesteal') {
      const poisonDmg = Math.min(Math.round(u.maxHp * SINGLE_HIT_CAP), Math.round(rawAmt * DL.ni_dan_du.reverseMul));
      u.hp = Math.max(0, u.hp - poisonDmg);
      emit(`【暗法则 · 逆丹毒】${u.name}刚想运功回血，药力竟化黑炎反噬，倒吐一口黑血损 ${poisonDmg} 点！`, { kind: 'dark_law', law: 'ni_dan_du' });
      keyMoments.push(`第 ${round} 合踩中【逆丹毒】，${u.name}回血反倒炸伤 ${Math.round((poisonDmg / u.maxHp) * 100)}% 血`);
      return -poisonDmg;
    }
    const woundMul = u.st.wound ? (1 - u.st.wound.pct) : 1;
    const amt = Math.round(rawAmt * lateAid() * woundMul);
    const before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + amt);
    return u.hp - before;
  }

  function applyShield(u, rawAmt) {
    if (u.hp <= 0 || rawAmt <= 0) return;
    u.shield = Math.min(u.maxHp * 0.45, u.shield + Math.round(rawAmt * lateAid()));
  }

  function applyDirectDamage(att, def, rawDamage, opts = {}) {
    if (def.hp <= 0 || rawDamage <= 0) return { hpLoss: 0, totalAbsorbedAndHp: 0, shieldBroken: false };
    let d = rawDamage;

    if (!opts.isDebt && !opts.isReflect && def.form === 'split' && round >= def.coverUntil && d > def.maxHp * 0.20) {
      const deferred = d * BALANCE.splitDeferRatio;
      d -= deferred;
      def.debts[round + 1] = (def.debts[round + 1] || 0) + deferred * 0.5;
      def.debts[round + 2] = (def.debts[round + 2] || 0) + deferred * 0.5;
      def.coverUntil = round + 2;
      def.splitNextWeak = true;
    }

    const singleCap = Math.round(def.maxHp * SINGLE_HIT_CAP);
    const roundCapRemain = Math.max(1, Math.round(def.maxHp * ROUND_DMG_CAP) - def.roundTaken);
    d = Math.min(d, singleCap, roundCapRemain);

    let hpLoss = d;
    let shieldBroken = false;
    if (!opts.pierceShield && def.shield > 0) {
      const vs = opts.vsShield || 1;
      const shieldHit = d * vs;
      if (def.shield >= shieldHit) {
        def.shield = Math.round(def.shield - shieldHit);
        hpLoss = 0;
      } else {
        const usedDmg = def.shield / vs;
        def.shield = 0;
        shieldBroken = true;
        hpLoss = Math.max(0, d - usedDmg);
      }
    }

    hpLoss = Math.max(0, Math.round(hpLoss));
    def.hp = Math.max(0, def.hp - hpLoss);
    def.roundTaken += hpLoss;
    if (att && !opts.isDebt && !opts.isReflect) att.dealt += Math.round(d);

    if (shieldBroken && att && !opts.isReflect) {
      def.st.break = { turns: 1, pct: 0.20 };
      if (att.form === 'breach' && opts.mpCost > 0) {
        att.mp = Math.min(att.maxMp, att.mp + Math.round(opts.mpCost * BALANCE.breachRefundRatio));
      }
      if (opts.breakHealPct && att.hp > 0) {
        applyHeal(att, att.maxHp * opts.breakHealPct, 'lifesteal');
      }
    }

    if (!opts.isReflect && !opts.isDebt && def.hp > 0 && def.st.reflect && att && att.hp > 0) {
      const refDmg = Math.min(Math.round(att.maxHp * 0.12), Math.round(d * def.st.reflect.pct));
      if (refDmg > 0) att.hp = Math.max(1, att.hp - refDmg);
    }

    return { hpLoss, totalAbsorbedAndHp: Math.round(d), shieldBroken };
  }

  function resolveAttack(att, def, mult, opts = {}) {
    if (att.hp <= 0 || def.hp <= 0) return { dmg: 0, hpLoss: 0, missed: false, crit: false };

    const guaranteed = opts.sure || def.openExposed;
    const evaChance = clamp(def.eva + (def.st.evaUp?.pct || 0), 0, 0.42);
    if (!guaranteed && rng() < evaChance) {
      emit(`${def.name}身形一错，轻飘飘闪过了${att.name}这招「${opts.tag || '攻势'}」。`);
      return { dmg: 0, hpLoss: 0, missed: true, crit: false };
    }

    const atk = effAtk(att);
    const ignoreDef = clamp((opts.ignoreDefPct || 0) + (opts.formIgnore || 0), 0, 0.75);
    const pen = clamp(att.pen + (opts.pen || 0), 0, 0.55);
    const defVal = effDef(def) * (1 - pen) * (1 - ignoreDef);
    const K = 900 * att.power;
    let raw = atk * mult * (K / (K + defVal));

    const rel = ringRelation(att.main, def.main);
    if (rel === 1 && opts.isLawMove) raw *= (1 + RING_COUNTER_BONUS);

    let crit = false;
    if (def.openExposed) {
      raw *= 1.12;
      crit = rng() < clamp(att.crit + 0.30 - def.res, 0.30, 0.85);
      def.openExposed = false;
    } else {
      crit = rng() < clamp(att.crit - def.res, 0.03, 0.75);
    }
    if (crit) raw *= att.cdmg;

    const blkChance = clamp(def.blk + (def.st.blkUp?.pct || 0), 0, 0.55);
    const blocked = !opts.pierceShield && rng() < blkChance;
    if (blocked) raw *= 0.72;

    let taken = def.takenMod;
    if (def.st.guard) taken *= (1 - (def.st.guard.pct || 0.28));
    if (def.st.void && opts.isSkill) {
      taken *= (1 - (def.st.void.pct || 0.42));
      delete def.st.void;
    }

    let dealt = att.dmgMod * (opts.extraMul || 1);
    if (att.splitNextWeak) {
      dealt *= 0.90;
      att.splitNextWeak = false;
    }
    if (att.st.spaceShift) {
      dealt *= (1 - BALANCE.spaceShiftDmgDrop);
    }

    if (hasEnvLaw('ni_feng_jie') && !att.isWorldGuard && brokeLaw(att, 'ni_feng_jie') && att.acts >= 2) {
      dealt *= (1 + DL.ni_feng_jie.counterBoostPct);
    }

    if (hasEnvLaw('dao_guo_lv')) {
      if (opts.isFirstActor) {
        dealt *= (brokeLaw(att, 'dao_guo_lv') ? 0.86 : DL.dao_guo_lv.firstActorMul);
        if (!att.isWorldGuard && !brokeLaw(att, 'dao_guo_lv') && !att.daoGuoLogged) {
          att.daoGuoLogged = true;
          emit(`【暗法则 · 倒果律】${att.name}抢先出招遭天道压制，威力只剩 ${Math.round(DL.dao_guo_lv.firstActorMul * 100)}%！`, { kind: 'dark_law', law: 'dao_guo_lv' });
        }
      } else {
        dealt *= (brokeLaw(att, 'dao_guo_lv') ? DL.dao_guo_lv.counterSecondMul : DL.dao_guo_lv.secondActorMul);
        if (att.isWorldGuard && !brokeLaw(def, 'dao_guo_lv') && !def.daoGuoLogged) {
          def.daoGuoLogged = true;
          emit(`【暗法则 · 倒果律】${att.name}后发制人借因果暴增至 ${Math.round(DL.dao_guo_lv.secondActorMul * 100)}% 威力！`, { kind: 'dark_law', law: 'dao_guo_lv' });
        }
      }
    }

    if (opts.counterScale) dealt *= opts.counterScale;

    const variance = 0.92 + 0.16 * rng();
    const total = Math.max(1, Math.round(raw * dealt * taken * variance * lateDmg()));
    const { hpLoss, totalAbsorbedAndHp } = applyDirectDamage(att, def, total, opts);

    if (opts.ls && totalAbsorbedAndHp > 0) {
      applyHeal(att, totalAbsorbedAndHp * opts.ls, 'lifesteal');
    }

    return { dmg: total, hpLoss, missed: false, crit, blocked };
  }

  function startRoundEffects() {
    A.roundTaken = 0;
    B.roundTaken = 0;
    A.immuneControlThisRound = false;
    B.immuneControlThisRound = false;

    for (const u of [A, B]) {
      if (u.debts[round] > 0 && u.hp > 0) {
        const amt = Math.round(u.debts[round]);
        delete u.debts[round];
        applyDirectDamage(null, u, amt, { isDebt: true, pierceShield: true });
        emit(`${u.name}体内先前的暗劲发作，损血 ${amt} 点。`);
      }
    }

    for (const u of [A, B]) {
      if (u.hp > 0 && u.st.poison) {
        const guardFactor = u.st.guard ? (1 - u.st.guard.pct * 0.5) : 1;
        const pdmg = Math.round(u.maxHp * u.st.poison.pct * guardFactor);
        applyDirectDamage(null, u, pdmg, { isDebt: true, pierceShield: false });
      }
    }

    if (hasEnvLaw('jue_ling_chao') && round % DL.jue_ling_chao.everySteps === 0) {
      for (const u of [A, B]) {
        if (u.hp <= 0 || u.isWorldGuard) continue;
        if (brokeLaw(u, 'jue_ling_chao')) {
          u.mp = Math.min(u.maxMp, u.mp + DL.jue_ling_chao.counterMpGain);
          u.qi = Math.min(QI_MAX, u.qi + 1);
          emit(`【破律绝招 · 潮汐反吸】第 ${round} 合绝灵潮骤退，${u.name}反吸地脉回流，回蓝 ${DL.jue_ling_chao.counterMpGain} 且真气 +1！`);
        } else {
          u.shield = Math.round(u.shield * DL.jue_ling_chao.battleShieldKeep);
          u.mp = Math.round(u.mp * DL.jue_ling_chao.battleMpKeep);
          emit(`【暗法则 · 绝灵潮】第 ${round} 合天地灵气骤枯，${u.name}护盾碎去六成、法力见底！`, { kind: 'dark_law', law: 'jue_ling_chao' });
          keyMoments.push(`第 ${round} 合遇【绝灵潮】，${u.name}盾碎蓝枯`);
        }
      }
    }
  }

  function tickStatus(u) {
    for (const k of Object.keys(u.cds)) if (u.cds[k] > 0) u.cds[k] -= 1;
    for (const k of Object.keys(u.st)) {
      u.st[k].turns -= 1;
      if (u.st[k].turns <= 0) delete u.st[k];
    }
    if (u.tacticCd > 0) u.tacticCd -= 1;
  }

  function executeUnitTurn(actor, target, plan, isFirstActor, counterOutcome = null) {
    if (actor.hp <= 0 || target.hp <= 0) return;

    if (plan.skippedByFreeze) {
      emit(`${actor.name}被时光定身动弹不得，白白错过这回合。`);
      return;
    }

    actor.acts += 1;
    if (actor.acts % 4 === 0 && actor.qi < QI_MAX) actor.qi += 1;

    if (plan.slotPos >= 0) {
      actor.revealedSlots[plan.slotPos] = true;
      if (plan.isFeint) actor.observedFeintCount += 1;
    }
    actor.observedMoves.push(plan.detail?.name || plan.moveId);

    let counterScale = 1;
    let feintPierce = false;
    if (counterOutcome) {
      if (counterOutcome.kind === 'broken') {
        const interrupted =
          counterOutcome.choice === 'counter_interrupt' &&
          (plan.moveId === 'heal' || plan.detail?.healPct > 0.10 || actor.charged === 1 || plan.moveId === 'law_2');
        if (interrupted && (plan.moveId === 'heal' || plan.detail?.healPct > 0.10)) {
          emit(`${target.name}抢招「打断」拍散了${actor.name}的「${plan.detail.name}」，后者气息一乱露出大破绽！`);
          actor.openExposed = true;
          if (actor.charged === 1) actor.charged = 2;
          if (!plan.fromTactic && !plan.isSig) actor.slotIdx = (actor.slotIdx + 1) % actor.slotLen;
          return;
        }
        if (counterOutcome.choice === 'counter_step') {
          target.immuneControlThisRound = true;
        }
        counterScale = interrupted ? 0.58 : 0.72;
        actor.openExposed = true;
        if (actor.charged === 1) actor.charged = 2;
        emit(`【拆招得手！】${target.name}一记「${INTERVENTIONS[counterOutcome.choice].name}」正克来招！${actor.name}攻势大挫、破绽大露！`);
      } else if (counterOutcome.kind === 'feint_bite') {
        counterScale = 1.52;
        feintPierce = true;
        actor.qi = Math.min(QI_MAX, actor.qi + 1);
        target.st.break = { turns: 2, pct: 0.25 };
        actor.feintsTriggered += 1;
        target.feintsFallen += 1;
        emit(`【中了暗招圈套！】${target.name}信了假架势交出「${INTERVENTIONS[counterOutcome.choice].name}」，正撞进${actor.name}怀里！真杀招穿盾增伤 52% 还送对方 +1 真气！`);
        keyMoments.push(`第 ${round} 合${target.name}中了${actor.name}的暗藏杀招，吃穿盾重创`);
      }
    }

    if (
      hasEnvLaw('ni_feng_jie') &&
      !actor.isWorldGuard &&
      !brokeLaw(actor, 'ni_feng_jie') &&
      !actor.firstHeavyUsed &&
      (plan.moveId === 'law_2' || (actor.main === 'sword' && (plan.moveId === 'law_1' || plan.moveId === 'break')))
    ) {
      actor.firstHeavyUsed = true;
      const recoil = Math.round(actor.maxHp * DL.ni_feng_jie.recoilPct);
      actor.shield = 0;
      actor.hp = Math.max(1, actor.hp - recoil);
      emit(`【暗法则 · 逆锋劫】${actor.name}首手抢出重锋遭天道倒卷反斩，护盾炸碎、自伤 ${recoil} 点（${Math.round(DL.ni_feng_jie.recoilPct * 100)}%）！`, { kind: 'dark_law', law: 'ni_feng_jie' });
      keyMoments.push(`第 ${round} 合踩中【逆锋劫】，${actor.name}首手重招反伤 ${Math.round(DL.ni_feng_jie.recoilPct * 100)}% 血`);
    }

    if (plan.isSig) {
      actor.qi = 0;
      actor.sigCasts += 1;
      const sig = plan.detail;
      if (sig.healPct) applyHeal(actor, actor.maxHp * sig.healPct, 'sig');
      if (sig.shieldPct) applyShield(actor, actor.maxHp * sig.shieldPct);
      if (sig.gainStar) actor.stacks.star = Math.min(8, actor.stacks.star + sig.gainStar);
      if (sig.dispel) {
        delete target.st.guard;
        delete target.st.reflect;
        delete target.st.evaUp;
        target.shield = Math.round(target.shield * 0.45);
      }
      if (sig.karmaShieldBounce && target.shield > 0) {
        const bounce = Math.min(Math.round(target.maxHp * 0.14), target.shield);
        target.shield = 0;
        applyDirectDamage(actor, target, bounce, { pierceShield: true });
      }
      if (sig.selfBuff) actor.st[sig.selfBuff.kind] = { turns: sig.selfBuff.turns, pct: sig.selfBuff.pct };
      const res = resolveAttack(actor, target, sig.mult, {
        isSkill: true, isLawMove: true, pierceShield: true, sure: true, vsShield: sig.vsShield || 1.5, ls: sig.ls || 0,
        tag: sig.name, isFirstActor, counterScale,
      });
      if (sig.apply && target.hp > 0 && !target.immuneControlThisRound) {
        target.st[sig.apply.kind] = { turns: sig.apply.turns, pct: sig.apply.pct || 0.2 };
      }
      emit(`【三气绝杀 · ${sig.name}】${actor.name}三格真气齐放——${sig.line}（打掉 ${res.dmg}${res.crit ? '·暴击' : ''}）`);
      return;
    }

    const mv = plan.detail;
    const isHeavy = plan.moveId === 'law_2';

    let formMult = 1;
    let formIgnore = 0;
    let formMpMul = 1;
    let formVsShield = 1;
    if (actor.form === 'charge' && isHeavy) {
      if (actor.charged === 0) {
        formMult = 0.45;
        formMpMul = 0.5;
        actor.charged = 1;
      } else {
        formMult = actor.charged === 2 ? 1.05 : 1.48;
        formIgnore = actor.charged === 2 ? 0 : 0.25;
        actor.charged = 0;
      }
    } else if (actor.form === 'breach' && (isHeavy || plan.moveId === 'break')) {
      if (target.shield > 0) formVsShield = 1.85;
      else formMult = 0.86;
    }

    const mpCost = Math.round((mv.mp || 0) * formMpMul);
    actor.mp = clamp(actor.mp - mpCost + (mv.gainMp || 0), 0, actor.maxMp);
    if (mv.cd > 0) actor.cds[plan.moveId] = mv.cd;
    if (!plan.fromTactic) actor.slotIdx = (actor.slotIdx + 1) % actor.slotLen;

    if (mv.healPct) applyHeal(actor, actor.maxHp * mv.healPct, 'skill');
    if (mv.cleanse) {
      delete actor.st.poison;
      delete actor.st.weak;
      delete actor.st.slow;
    }
    if (mv.shieldPct) applyShield(actor, actor.maxHp * mv.shieldPct);
    if (mv.guardTurns) actor.st.guard = { turns: mv.guardTurns + 1, pct: 0.34 };
    if (mv.evaUp) actor.st.evaUp = { turns: 2, pct: mv.evaUp };
    if (mv.spdUp) actor.st.spdUp = { turns: 2, val: mv.spdUp };
    if (mv.selfBuff) actor.st[mv.selfBuff.kind] = { turns: mv.selfBuff.turns, pct: mv.selfBuff.pct };
    if (mv.gainStar) actor.stacks.star = Math.min(8, actor.stacks.star + mv.gainStar);

    let mult = (mv.mult || 0) * formMult;
    if (mv.starScale && actor.stacks.star > 0) {
      mult += mv.starScale * actor.stacks.star;
      actor.stacks.star = Math.max(0, actor.stacks.star - 1);
    }
    if (mv.markScale && target.stacks.mark > 0) {
      mult += mv.markScale * target.stacks.mark;
      target.stacks.mark = 0;
    }
    if (mv.lowHpScale) mult += mv.lowHpScale * (1 - actor.hp / actor.maxHp);

    if (mult > 0) {
      const res = resolveAttack(actor, target, mult, {
        isSkill: plan.moveId !== 'basic',
        isLawMove: plan.moveId === 'law_2',
        pen: mv.pen || 0,
        ignoreDefPct: mv.ignoreDefPct || 0,
        formIgnore,
        vsShield: Math.max(mv.vsShield || 1, formVsShield),
        pierceShield: feintPierce || Boolean(mv.piercePct && rng() < mv.piercePct),
        sure: Boolean(mv.sure),
        ls: mv.ls || 0,
        mpCost,
        breakHealPct: mv.breakHealPct || 0,
        tag: mv.name,
        isFirstActor,
        counterScale,
      });

      if (!res.missed && target.hp > 0) {
        const canControl = !target.immuneControlThisRound;
        if (mv.gainMark && canControl) target.stacks.mark = Math.min(6, target.stacks.mark + mv.gainMark);
        if (mv.apply && canControl) target.st[mv.apply.kind] = { turns: mv.apply.turns, pct: mv.apply.pct || 0.2 };
        if (mv.applyBreak && target.shield <= 0) target.st.break = { turns: 1, pct: 0.20 };
        if (mv.dispel) {
          delete target.st.guard;
          delete target.st.reflect;
        }
        if (mv.drainMp) {
          const dmp = Math.min(target.mp, mv.drainMp);
          target.mp -= dmp;
          actor.mp = Math.min(actor.maxMp, actor.mp + Math.round(dmp * 0.6));
        }
        if (mv.control && canControl && rng() < mv.control.chance * (1 - target.res)) {
          target.st[mv.control.kind] = { turns: mv.control.turns };
          if (target.charged === 1) target.charged = 2;
        }
        if (mv.spaceShift && canControl && rng() < 0.65 * (1 - target.res * 0.5)) {
          target.st.spaceShift = { turns: 2 };
          emit(`${target.name}陷入空间错位，下回合必失先手且威力减 ${Math.round(BALANCE.spaceShiftDmgDrop * 100)}%！`);
        }
      }

      const tacTag = plan.fromTactic ? `（临机变招·${plan.fromTactic}）` : '';
      const feintNote = plan.isFeint ? '（前兆与实招不符，竟是虚招！）' : '';
      emit(`${actor.name}使出「${mv.name}」${tacTag}，打掉 ${res.dmg} 点血${res.crit ? '（暴击！）' : ''}${res.blocked ? '（被架住大半）' : ''}。${feintNote}`);
    } else {
      const tacTag = plan.fromTactic ? `（临机变招·${plan.fromTactic}）` : '';
      const feintNote = plan.isFeint ? '（前兆与实招不符，竟是虚招！）' : '';
      emit(`${actor.name}运转「${mv.name}」${tacTag}，稳住气机。${feintNote}`);
    }
  }

  function evaluateCounter(targetActor, reactor, targetPlan, choice) {
    if (!choice || choice === 'keep' || reactor.interventionsLeft <= 0) return null;
    reactor.interventionsLeft -= 1;
    reactor.interventionsUsed += 1;

    const picked = INTERVENTIONS[choice];
    if (!picked || !picked.counterKind) return null;

    const matchesKind = (kind) =>
      picked.counterKind === kind || (Array.isArray(picked.alsoKinds) && picked.alsoKinds.includes(kind));

    if (targetPlan.isFeint && matchesKind(targetPlan.tellKind) && !matchesKind(targetPlan.realTellKind)) {
      return { kind: 'feint_bite', choice };
    }

    const realKind = targetPlan.isFeint ? targetPlan.realTellKind : targetPlan.tellKind;
    const hitCharged = choice === 'counter_interrupt' && targetActor.charged === 1;
    if (matchesKind(realKind) || hitCharged) {
      reactor.qi = Math.min(QI_MAX, reactor.qi + 1);
      reactor.countersWon += 1;
      if (choice === 'counter_guard') applyShield(reactor, reactor.maxHp * 0.05);
      if (choice === 'counter_break' && targetActor.shield > 0) {
        targetActor.shield = Math.round(targetActor.shield * 0.25);
        targetActor.st.break = { turns: 1, pct: 0.20 };
      }
      return { kind: 'broken', choice };
    }

    emit(`${reactor.name}临场交出「${picked.name}」，可惜猜岔了对手路数，白费一次拆招！`);
    return { kind: 'wasted', choice };
  }

  function finishFight() {
    finished = true;
    if (A.hp > 0 && B.hp <= 0) winner = 'A';
    else if (B.hp > 0 && A.hp <= 0) winner = 'B';
    else {
      const ra = A.hp / A.maxHp;
      const rb = B.hp / B.maxHp;
      if (Math.abs(ra - rb) > 1e-6) winner = ra > rb ? 'A' : 'B';
      else if (A.dealt !== B.dealt) winner = A.dealt > B.dealt ? 'A' : 'B';
      else winner = tieBreak === 'defender' ? 'B' : (rng() < 0.5 ? 'A' : 'B');
    }
    return buildResult();
  }

  function buildReview() {
    const lines = [];
    if (keyMoments.length > 0) lines.push(`胜负转折：${keyMoments[0]}。`);
    else if (A.countersWon > 0) lines.push(`临场拆招：${A.name}成功看破拆招 ${A.countersWon} 次，凭破绽和三气绝杀拿下节奏。`);
    else lines.push(`交手脉络：苦战 ${Math.min(round, MAX_ROUNDS)} 合，${winner === 'A' ? A.name : B.name}凭更稳的招序和血线优势拿下这局。`);

    const rel = ringRelation(A.main, B.main);
    const bonusStr = `${(RING_COUNTER_BONUS * 100).toFixed(1)}%`;
    if (rel === 1) {
      lines.push(`流派克制：${A.law.name}克制${B.law.name}（绝招增伤 +${bonusStr}），天生占了一截便宜。`);
    } else if (rel === -1) {
      lines.push(`流派克制：${A.law.name}被${B.law.name}克制（对方绝招 +${bonusStr}），只能靠临场拆招打破绽翻盘。`);
    } else if (A.main === 'chaos' || B.main === 'chaos') {
      lines.push(`流派克制：混沌独走一格不吃相克，这场纯比 4 招排布与临场眼神。`);
    } else {
      lines.push(`流派克制：${A.law.name}与${B.law.name}互不相克，胜负全看排招顺序与拆招时机。`);
    }

    if (A.feintsFallen > 0) {
      lines.push(`复盘提示：这场中了对手 ${A.feintsFallen} 次假架势圈套！第二轮起对照已翻开的招位，前兆对不上号的就是钓鱼暗招。`);
    } else if (winner !== 'A') {
      lines.push(`复盘提示：可以把「凝盾守势」或「破盾重击」往前排一格，留着拆招专盯对手蓄力重手。`);
    } else {
      lines.push(`复盘提示：这套「${A.styleName}」4 招顺序运转很顺，继续保持！`);
    }
    return lines;
  }

  function buildResult() {
    return {
      ruleVersion: RULE_VERSION,
      finished: true,
      budgetExceeded,
      winner,
      rounds: Math.min(round, MAX_ROUNDS),
      A: {
        id: A.id, name: A.name, main: A.main, styleName: A.styleName, hp: A.hp, maxHp: A.maxHp, hpPct: Number((A.hp / A.maxHp).toFixed(3)),
        mp: A.mp, shield: A.shield, qi: A.qi, dealt: A.dealt,
        interventionsUsed: A.interventionsUsed, countersWon: A.countersWon, feintsFallen: A.feintsFallen, sigCasts: A.sigCasts,
      },
      B: {
        id: B.id, name: B.name, main: B.main, styleName: B.styleName, hp: B.hp, maxHp: B.maxHp, hpPct: Number((B.hp / B.maxHp).toFixed(3)),
        mp: B.mp, shield: B.shield, qi: B.qi, dealt: B.dealt,
        feintsTriggered: B.feintsTriggered, sigCasts: B.sigCasts,
      },
      review: buildReview(),
      log,
    };
  }

  function finishRoundTail() {
    tickStatus(A);
    tickStatus(B);
    roundState = null;
    if (A.hp <= 0 || B.hp <= 0 || round >= MAX_ROUNDS) return finishFight();
    round += 1;
    return null;
  }

  function completeCurrentRound(choiceByA = 'keep', choiceByB = 'keep') {
    const { first, planA, planB } = roundState;
    const outcomeOnB = choiceByA && choiceByA !== 'keep' ? evaluateCounter(B, A, planB, choiceByA) : null;
    const outcomeOnA = choiceByB && choiceByB !== 'keep' ? evaluateCounter(A, B, planA, choiceByB) : null;

    const actors = first === 'A'
      ? [{ u: A, t: B, plan: planA, out: outcomeOnA, first: true }, { u: B, t: A, plan: planB, out: outcomeOnB, first: false }]
      : [{ u: B, t: A, plan: planB, out: outcomeOnB, first: true }, { u: A, t: B, plan: planA, out: outcomeOnA, first: false }];

    for (const act of actors) {
      executeUnitTurn(act.u, act.t, act.plan, act.first, act.out);
      if (A.hp <= 0 || B.hp <= 0) break;
    }

    return finishRoundTail();
  }

  function determineOrder() {
    const shiftA = Boolean(A.st.spaceShift);
    const shiftB = Boolean(B.st.spaceShift);
    if (shiftA && !shiftB) return 'B';
    if (shiftB && !shiftA) return 'A';
    const spdA = effSpd(A);
    const spdB = effSpd(B);
    if (spdA > spdB) return 'A';
    if (spdB > spdA) return 'B';
    return rng() < 0.5 ? 'A' : 'B';
  }

  function step() {
    if (finished) return buildResult();
    if (pendingDecision) return { finished: false, waitingForInput: true, round, prompt: pendingDecision, lastRoundLog };

    const stepStart = Date.now();
    while (!finished) {
      if (!interactiveMode && budgetMs > 0 && Date.now() - stepStart > budgetMs) {
        budgetExceeded = true;
        return finishFight();
      }

      const logBefore = log.length;
      startRoundEffects();
      if (A.hp <= 0 || B.hp <= 0) {
        lastRoundLog = log.slice(logBefore);
        return finishFight();
      }

      const first = determineOrder();
      const planA = planUnitAction(A, B, round, `${seed}|r${round}`);
      const planB = planUnitAction(B, A, round, `${seed}|r${round}`);
      roundState = { first, planA, planB, logBefore };

      const hasTellB = Boolean(!planB.skippedByFreeze && planB.tellKind && planB.tellKind !== 'none' && planB.tellKind !== 'strike');
      const hasTellA = Boolean(!planA.skippedByFreeze && planA.tellKind && planA.tellKind !== 'none' && planA.tellKind !== 'strike');

      // 逐回合透明交互：严禁跳过第 1 回合、严禁拆招用光后黑箱连跳多回合！
      if (interactiveMode) {
        pendingDecision = buildPublicPromptView(A, B, planB, round, planA);
        return { finished: false, waitingForInput: true, round, prompt: pendingDecision, lastRoundLog };
      }

      const choiceByA = hasTellB && A.interventionsLeft > 0
        ? chooseAutoIntervention(buildPublicPromptView(A, B, planB, round, planA), autoIntelligenceA, rng)
        : 'keep';
      const choiceByB = hasTellA && B.interventionsLeft > 0
        ? chooseAutoIntervention(buildPublicPromptView(B, A, planA, round, planB), autoIntelligenceB, rng)
        : 'keep';

      const endRes = completeCurrentRound(choiceByA, choiceByB);
      lastRoundLog = log.slice(logBefore);
      if (endRes) return endRes;
    }
    return buildResult();
  }

  function decide(choiceByA = 'keep') {
    if (finished) return buildResult();
    if (!pendingDecision) return step();
    pendingDecision = null;
    const { planA, logBefore } = roundState;
    const hasTellA = Boolean(!planA.skippedByFreeze && planA.tellKind && planA.tellKind !== 'none' && planA.tellKind !== 'strike');
    const choiceByB = hasTellA && B.interventionsLeft > 0
      ? chooseAutoIntervention(buildPublicPromptView(B, A, planA, round, planBRef()), autoIntelligenceB, rng)
      : 'keep';
    const safeChoiceA = A.interventionsLeft > 0 ? choiceByA : 'keep';
    const endRes = completeCurrentRound(safeChoiceA, choiceByB);
    lastRoundLog = log.slice(logBefore);
    if (endRes) return endRes;
    return step();
  }

  function planBRef() {
    return roundState?.planB || null;
  }

  /** 一键自动打完剩余回合（供玩家主动点击，绝不未经同意偷偷跳过） */
  function autoFinish() {
    if (finished) return buildResult();
    interactiveMode = false;
    if (pendingDecision) {
      const { planA, planB, logBefore } = roundState;
      const hasTellB = Boolean(!planB.skippedByFreeze && planB.tellKind && planB.tellKind !== 'none' && planB.tellKind !== 'strike');
      const autoA = hasTellB && A.interventionsLeft > 0
        ? chooseAutoIntervention(pendingDecision, autoIntelligenceA, rng)
        : 'keep';
      pendingDecision = null;
      const hasTellA = Boolean(!planA.skippedByFreeze && planA.tellKind && planA.tellKind !== 'none' && planA.tellKind !== 'strike');
      const choiceByB = hasTellA && B.interventionsLeft > 0
        ? chooseAutoIntervention(buildPublicPromptView(B, A, planA, round, planB), autoIntelligenceB, rng)
        : 'keep';
      const endRes = completeCurrentRound(autoA, choiceByB);
      lastRoundLog = log.slice(logBefore);
      if (endRes) return endRes;
    }
    return step();
  }

  function scoutDefender() {
    return {
      name: B.name,
      main: B.main,
      lawName: B.law.name,
      styleId: B.styleId,
      styleName: B.styleName,
      styleTag: B.styleTag,
      revealedSlots: B.slots.map((id, idx) => ({
        index: idx,
        revealed: B.revealedSlots[idx],
        move: B.revealedSlots[idx] ? getMoveDetail(B, id).name : '【暗招未露】',
      })),
      hasFeint: B.feintSlot >= 0,
    };
  }

  return {
    step,
    decide,
    autoFinish,
    scoutDefender,
    getState: () => ({
      round,
      maxRounds: MAX_ROUNDS,
      finished,
      waitingForInput: Boolean(pendingDecision),
      prompt: pendingDecision,
      lastRoundLog,
      A,
      B,
      log,
    }),
  };
}

export function runYidaoFight(config) {
  const session = createYidaoSession({ ...config, interactive: false });
  return session.step();
}
