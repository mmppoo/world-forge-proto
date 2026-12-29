/**
 * 通用回合制脑力 PVP 底座「弈道盘」v2（yidaoKernel.js）
 *
 * 全面落实四维一审 P0-1 ~ P0-4：
 * - 零透视：chooseAutoIntervention 仅接收与真实玩家完全一致的公开桌面视图（绝不读取 plan.isFeint！）
 * - 真假同池前兆：每类前兆 4 句统一文案池，真招与虚招同池确定性抽取，杜绝背板作弊
 * - 真实读牌桌面：pendingDecision 暴露 5 格槽位轨道（第 1、3 格初始明牌 + 战斗中已出真招自动翻开）
 * - 修复全部死属性与对称核 Bug：space_2 空间错位实装、split 分摊冷却、breach 真实 30% 返蓝、
 *   freeze 前置不耗锦囊不推槽位、counter_interrupt 真打断蓄势/重招/回血、counter_step 100% 免控、
 *   50ms 预算保护、零 Set 全可 JSON 序列化、统一双边命名 choiceByA / choiceByB
 */

import { BALANCE, LAW_BY_ID, RING_COUNTER_BONUS, RULE_VERSION, ringRelation } from './laws.js';

export const MAX_ROUNDS = BALANCE.maxRounds;
export const SINGLE_HIT_CAP = BALANCE.singleHitCap;
export const ROUND_DMG_CAP = BALANCE.roundDmgCap;
export const QI_MAX = 3;

export const FORMS = {
  base: { id: 'base', name: '原式', desc: '照旧施展，稳健无代价' },
  charge: { id: 'charge', name: '蓄势', desc: '先轻后重（初式 0.45x 省半蓝，次式 1.48x 穿防 25%）；若被打断次式跌至 1.05x' },
  breach: { id: 'breach', name: '破盾', desc: `击盾 1.85x 并在碎盾时挂破防+返还 ${Math.round(BALANCE.breachRefundRatio * 100)}% 耗法；打无盾目标 0.86x` },
  split: { id: 'split', name: '分摊', desc: `受单次逾 20% 气血重创时将 ${Math.round(BALANCE.splitDeferRatio * 100)}% 伤害延后两回合均摊（隔 1 回合再触发）；下次攻伐 0.90x` },
};

export const TACTIC_WHEN = {
  foe_shield: '敌结灵盾',
  foe_charge: '敌蓄势重招',
  self_low: '己半血以下',
  foe_low: '敌残血时',
  mp_low: '法力不足',
  round_1_3: '前三回合',
};

export const TACTIC_DO = {
  break_shield: '改用破罡',
  guard_up: '改用结印',
  heal_up: '改用回元',
  burst_heavy: '改用重招',
  basic_mp: '平击蓄灵',
  step_evade: '身法游走',
};

export const MOVES = {
  basic: { id: 'basic', name: '平击蓄灵', mp: 0, gainMp: 145, cd: 0, mult: 1.04, tellKind: 'none' },
  guard: { id: 'guard', name: '结印护身', mp: 55, gainMp: 95, cd: 1, mult: 0.35, shieldPct: 0.15, guardTurns: 1, tellKind: 'shield' },
  break: { id: 'break', name: '破罡碎盾', mp: 85, gainMp: 0, cd: 1, mult: 1.18, vsShield: 2.25, applyBreak: true, tellKind: 'strike' },
  step: { id: 'step', name: '身法游走', mp: 65, gainMp: 35, cd: 1, mult: 0.78, evaUp: 0.16, spdUp: 14, tellKind: 'none' },
  heal: { id: 'heal', name: '运功回元', mp: 145, gainMp: 0, cd: 2, mult: 0, healPct: 0.17, cleanse: 1, tellKind: 'heal' },
  law_1: { id: 'law_1', name: '轻神通', isLaw: 1 },
  law_2: { id: 'law_2', name: '重神通', isLaw: 2 },
};

/** 4 种临场变招与克制前兆类型 */
export const INTERVENTIONS = {
  keep: { id: 'keep', name: '按原招序打', counterKind: null },
  counter_guard: { id: 'counter_guard', name: '结印守势', counterKind: 'heavy', desc: '硬架重击爆发，减伤并挂破绽蓄真气' },
  counter_break: { id: 'counter_break', name: '破罡碎盾', counterKind: 'shield', desc: '砸碎护盾阵势，挂破防并蓄真气' },
  counter_step: { id: 'counter_step', name: '身法闪避', counterKind: 'control', desc: '完全免疫本回合锁身/控制/印记并蓄真气' },
  counter_interrupt: { id: 'counter_interrupt', name: '抢招打断', counterKind: 'heal', alsoKinds: ['heavy'], desc: '打断运功回元或蓄势重招，令对方露出破绽' },
};

/**
 * 真假同池前兆文案库（每类 4 句）：
 * 真招与虚招一律从同一文案池按确定性种子抽取，杜绝句式穿帮与背板作弊！
 */
export const TELL_POOL = {
  heavy: [
    '周身灵气骤然内收，沉重杀机凝于一点，眼看便要劈落。',
    '对方退后半步收拢气息，抬手间风声骤停，重招已至弦上。',
    '真元如潮涌向掌锋，四周空气微微发颤，蓄势待发。',
    '衣袂无风自动，一道凛冽威压迎面压来，似要倾力一击。',
  ],
  shield: [
    '指诀连翻，数道灵纹在身前交错亮起，似要立起厚障。',
    '对方袖袍轻拂，地气隐隐合拢，一道护身灵光正待成型。',
    '双掌一合引动周遭灵气内旋，门户渐趋严密如铜墙铁壁。',
    '符光自脚下漫开，气息转沉转稳，明显打算固守化劲。',
  ],
  control: [
    '对方双指并拢，诡谲灵压悄然锁向你周身要害与退路。',
    '周遭虚空与气机忽然发紧，隐有寒意自侧后方缠绕而来。',
    '对方目光微凝，数缕无形灵线破空探出，意图封死你的身形。',
    '气机骤变，一股滞涩森冷的压迫感直逼灵台，避之不及。',
  ],
  heal: [
    '气息猛然沉入丹田，周身泛起淡青生机，正欲运功调息。',
    '对方略退半步垂目内视，损毁的灵光隐隐往回流转愈合。',
    '掌心浮出温润光华，气血收拢归元，似要趁这空当补足伤势。',
    '攻势暂歇，一股绵长回元灵机自丹田升腾而起。',
  ],
  strike: [
    '身形前倾，一道凌厉锋芒直朝护体薄弱处疾探而来。',
    '真元聚作一束急刺破空，出招极快，意图抢占先机。',
    '对方脚尖一点欺身逼近，掌锋带着破风锐劲迎面扫至。',
    '气机陡然前压，一记干脆利落的直击转瞬即至。',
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

export function normalizeSlots(slots) {
  const fallback = ['law_1', 'guard', 'law_2', 'basic', 'break'];
  const arr = Array.isArray(slots) && slots.length === 5 ? [...slots] : [...fallback];
  for (let i = 0; i < 5; i++) {
    if (!MOVES[arr[i]]) arr[i] = fallback[i];
    const prev = arr[(i + 4) % 5];
    if (arr[i] === prev && ['law_2', 'heal', 'guard', 'break'].includes(arr[i])) arr[i] = 'basic';
  }
  return arr;
}

/** 构造完全对称的标准化参战快照（无 Set，全可 JSON 序列化） */
export function buildFighterSpec(opts = {}) {
  const law = LAW_BY_ID[opts.main] || LAW_BY_ID.sword;
  const b = law.statBias;
  const power = Math.max(0.35, Number(opts.power) || 1.0);
  const baseHp = 6000 * power * b.hp;
  const baseAtk = 1000 * power * b.atk;
  const baseDef = 780 * power * b.def;
  const hpPct = clamp(opts.hpPct ?? 1, 0.05, 1);

  return {
    id: opts.id || 'fighter',
    name: opts.name || `${law.name}修士`,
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
    slots: normalizeSlots(opts.slots),
    form: FORMS[opts.form] ? opts.form : 'base',
    tactics: Array.isArray(opts.tactics) ? opts.tactics.slice(0, 2).map((t) => ({ ...t })) : [],
    feintSlot: Number.isInteger(opts.feintSlot) && opts.feintSlot >= 0 && opts.feintSlot < 5 ? opts.feintSlot : -1,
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
  if (guardCount >= 2) return '厚盾稳守';
  if (s[0] === 'law_2' || s[1] === 'law_2') return '前两手强攻';
  if (spec.feintSlot >= 0) return '虚实难测';
  return '均衡连招';
}

function makeRuntimeUnit(spec, side) {
  const law = LAW_BY_ID[spec.main] || LAW_BY_ID.sword;
  const u = {
    ...spec,
    side,
    law,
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
    // 公开桌面记忆：初始只翻开对手的第 1、3 格（index 0, 2）；战斗中用出的盖牌真招会自动翻开
    revealedSlots: [true, false, true, false, false],
    observedFeintCount: 0,
    observedMoves: [],
  };
  return u;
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
    return { moveId, fromTactic: `${TACTIC_WHEN[t.when] || t.when}→${TACTIC_DO[t.do] || t.do}` };
  }
  return null;
}

function pickTellLine(tellKind, seedKey) {
  const pool = TELL_POOL[tellKind];
  if (!pool || pool.length === 0) return '';
  return pool[hashStr(seedKey) % pool.length];
}

function planUnitAction(u, foe, round, seedPrefix) {
  // P0-4：被冰冻的单位提前跳过，绝不消耗锦囊次数、不进锦囊 CD、不推进招序槽位！
  if (u.st.freeze) {
    return { skippedByFreeze: true, moveId: 'frozen', detail: { name: '冰封' }, isFeint: false, tellKind: 'none', realTellKind: 'none', tell: '' };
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

  const slotPos = u.slotIdx % 5;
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
  // 真招与虚招共用同一 TELL_POOL 文案池！
  const tell = pickTellLine(tellKind, `${seedPrefix}|slot|${u.side}|${round}|${slotPos}`);

  return { moveId: finalId, detail: finalDetail, slotPos, isFeint, realTellKind, tellKind, tell };
}

/** 构造与人类玩家完全等价的公开桌面信息（严格零隐私泄漏，绝对不含 isFeint / 未翻开盖牌！） */
function buildPublicPromptView(observer, target, targetPlan, round) {
  const slotsView = target.slots.map((mvId, idx) => {
    if (target.revealedSlots[idx]) {
      const d = getMoveDetail(target, mvId);
      return { index: idx, revealed: true, moveId: mvId, moveName: d.name, tellKind: d.tellKind || 'none' };
    }
    return { index: idx, revealed: false, moveId: null, moveName: '【盖牌隐藏】', tellKind: null };
  });

  return {
    round,
    foeName: target.name,
    foeLaw: target.main,
    foeStyleTag: target.styleTag,
    foeSlotPos: targetPlan.slotPos, // P1-2：锦囊插招或看家招严格保持 -1，不误指常规槽位
    foeSlotsView: slotsView,
    foeObservedFeintCount: target.observedFeintCount,
    foeRecentMoves: target.observedMoves.slice(-4),
    foeCharged: target.charged === 1,
    tell: targetPlan.tell,
    tellKind: targetPlan.tellKind,
    interventionsLeft: observer.interventionsLeft,
    myHpPct: Number((observer.hp / observer.maxHp).toFixed(3)),
    foeHpPct: Number((target.hp / target.maxHp).toFixed(3)),
    myQi: observer.qi,
    foeQi: target.qi,
    foeShieldPct: Number((target.shield / target.maxHp).toFixed(3)),
    options: Object.values(INTERVENTIONS),
  };
}

/**
 * 彻底零透视的公平盲推决策 AI（P0-1）：
 * 仅接收公开桌面 `publicView`（与真人玩家屏幕看到的一字不差），严禁读取任何服务端私有字段！
 * - intelligence 高（推理型）：会比对已翻开槽位前兆是否矛盾（抓出虚招并反打真招）、记住对方虚招是否已交过、结合血线与蓄势精打细算；
 * - intelligence 低（莽撞/纯蒙型）：忽略桌面明牌，见前兆就凭直觉盲交变招，容易踩中虚招钓鱼。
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

  // ① 纯公开逻辑推理：若当前槽位是明牌（第 1/3 格，或第 2 轮已翻开的真招格），对比公开前兆是否与槽位真招矛盾！
  if (slotInfo && slotInfo.revealed && intelligence >= 0.45) {
    const expectedKind = slotInfo.tellKind;
    // 若对手满 3 真气放大招（heavy），或锦囊插招，明牌槽位与前兆可能不同
    const likelySig = publicView.foeQi >= QI_MAX;
    if (!likelySig && expectedKind && expectedKind !== tk && expectedKind !== 'none') {
      // 公开信息直接推导出高度疑似虚招钓鱼！高推理玩家选择不咬钩或直接反抓真招
      if (rng() < clamp(intelligence, 0.45, 0.96)) {
        const realCounter = counterOf(expectedKind);
        // 有真招对应克制且真招威胁大时直接反手抓真招，否则省变招按原序打避坑！
        if (realCounter !== 'keep' && (expectedKind === 'heavy' || expectedKind === 'heal') && rng() < 0.55) {
          return realCounter;
        }
        return 'keep';
      }
    }
  }

  const directChoice = counterOf(tk);
  if (directChoice === 'keep') return 'keep';

  // ② 盖牌格盲猜阶段（尚未翻开，完全不知道是不是虚招）
  const isHiddenSlot = !slotInfo || !slotInfo.revealed;
  const foeHasUnseenFeint = publicView.foeObservedFeintCount === 0;

  if (intelligence >= 0.65) {
    // 高智商策略：如果对方虚招还没露过面且当前是盖牌格，第 1 轮先谨慎观望 1 次，优先抓明牌格 / 蓄势 / 满真气大招 / 已暴露虚招后的盖牌格！
    if (isHiddenSlot && foeHasUnseenFeint && publicView.round <= 4 && publicView.foeQi < QI_MAX && !publicView.foeCharged) {
      return rng() < 0.25 ? directChoice : 'keep';
    }
    // 对方已暴露过虚招，或者到了中后期真招威胁大，果断交变招！
    const wantProb = (publicView.foeQi >= QI_MAX || publicView.foeCharged ? 0.92 : 0.72) + (publicView.myHpPct < 0.5 ? 0.14 : 0);
    return rng() < clamp(wantProb, 0.3, 0.96) ? directChoice : 'keep';
  }

  // ③ 低智商 / 莽撞策略：不分析明牌矛盾，第 1 轮见盖牌前兆就爱交变招（极易落入防守方虚招陷阱）
  const impulsiveProb = 0.78;
  return rng() < impulsiveProb ? directChoice : 'keep';
}

/**
 * 创建弈道盘战斗会话（支持交互停顿 & 全自动复算，内置 50ms 预算保护）。
 */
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

  // 造世界暗法则入场修饰（单一真值源读取 BALANCE.darkLaws）
  const DL = BALANCE.darkLaws;
  if (hasEnvLaw('ni_dan_du')) {
    const applyPoisonStart = (explorer, guard) => {
      if (!guard.isWorldGuard) return;
      if (brokeLaw(explorer, 'ni_dan_du')) {
        const dmg = Math.round(guard.maxHp * DL.ni_dan_du.counterPoisonStartPct);
        guard.hp = Math.max(1, guard.hp - dmg);
        if (keepLog) log.push({ round: 1, text: `【破律高光 · 毒丹暗投】${explorer.name}先手暗投逆炼毒丹，${guard.name}开局气血倒泻 ${dmg} 点（${Math.round(DL.ni_dan_du.counterPoisonStartPct * 100)}%）！` });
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
        if (keepLog) log.push({ round: 1, text: `【破律高光 · 断舍离念】${explorer.name}阵前碎饵破雾，${guard.name}威压倒减 ${Math.round(DL.tan_lan_mi_wu.counterGuardWeaken * 100)}%！` });
      } else if (explorer.baitCount > 0) {
        const dmgBoost = 1 + Math.min(0.80, explorer.baitCount * DL.tan_lan_mi_wu.perBaitDmgBoost);
        const takenDiv = 1 + Math.min(0.40, explorer.baitCount * DL.tan_lan_mi_wu.perBaitTakenReduce);
        guard.dmgMod *= dmgBoost;
        guard.takenMod /= takenDiv;
        if (keepLog) log.push({ round: 1, kind: 'dark_law', law: 'tan_lan_mi_wu', text: `【暗法则 · 贪婪迷雾】${explorer.name}怀揣 ${explorer.baitCount} 件诱饵重宝，${guard.name}威压暴涨 ${Math.round((dmgBoost - 1) * 100)}%！` });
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
        if (keepLog) log.push({ round: 1, kind: 'dark_law', law: 'yin_guo_xue_shui', text: `【暗法则 · 因果血税】${explorer.name}身负 ${explorer.kills} 道土著血债，承伤加重 +${Math.round(extra * 100)}%！` });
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
      emit(`【暗法则 · 逆丹毒】${u.name}运功回元引爆丹毒反噬，气血倒泻 ${poisonDmg} 点！`, { kind: 'dark_law', law: 'ni_dan_du' });
      keyMoments.push(`第 ${round} 回合触发【逆丹毒】，${u.name}疗伤反损 ${Math.round((poisonDmg / u.maxHp) * 100)}% 气血`);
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

    // P0-4：分摊定式补回 1 回合冷却 coverUntil，防无限延后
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
      // P0-4：breach 破盾返还真实耗法 30%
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
      emit(`${def.name}身形微晃，灵巧避开了${att.name}的「${opts.tag || '攻势'}」。`);
      return { dmg: 0, hpLoss: 0, missed: true, crit: false };
    }

    const atk = effAtk(att);
    const ignoreDef = clamp((opts.ignoreDefPct || 0) + (opts.formIgnore || 0), 0, 0.75);
    const pen = clamp(att.pen + (opts.pen || 0), 0, 0.55);
    const defVal = effDef(def) * (1 - pen) * (1 - ignoreDef);
    const K = 900 * att.power;
    let raw = atk * mult * (K / (K + defVal));

    // 双环克制（仅对本道法则神通与看家招触发 9.5% 增伤，普攻不入法则相克）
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
    // P0-4：空间错位令目标本回合伤害降 15%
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
          emit(`【暗法则 · 倒果律】${att.name}抢占先手遭因果倒悬，威力压至 ${Math.round(DL.dao_guo_lv.firstActorMul * 100)}%！`, { kind: 'dark_law', law: 'dao_guo_lv' });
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

    // P0-2：血海吸血按含击盾总伤结算（避免遇盾吸 0 血暴毙）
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
        emit(`${u.name}承接先前分摊余劲，损血 ${amt} 点。`);
      }
    }

    // P0-2：丹毒吃一半减伤与护盾阻隔（杜绝丹道 89.1% 统治力）
    for (const u of [A, B]) {
      if (u.hp > 0 && u.st.poison) {
        const guardFactor = u.st.guard ? (1 - u.st.guard.pct * 0.5) : 1;
        const pdmg = Math.round(u.maxHp * u.st.poison.pct * guardFactor);
        applyDirectDamage(null, u, pdmg, { isDebt: true, pierceShield: false });
      }
    }

    // 绝灵潮：每 4 回合灵潮骤退（保留 35% 蓝与 40% 盾，与文案 100% 一致）
    if (hasEnvLaw('jue_ling_chao') && round % DL.jue_ling_chao.everySteps === 0) {
      for (const u of [A, B]) {
        if (u.hp <= 0 || u.isWorldGuard) continue;
        if (brokeLaw(u, 'jue_ling_chao')) {
          u.mp = Math.min(u.maxMp, u.mp + DL.jue_ling_chao.counterMpGain);
          u.qi = Math.min(QI_MAX, u.qi + 1);
          emit(`【破律高光 · 潮汐反吸】第 ${round} 回合绝灵潮退，${u.name}留窍反吸地脉，回法 ${DL.jue_ling_chao.counterMpGain}、真气 +1！`);
        } else {
          u.shield = Math.round(u.shield * DL.jue_ling_chao.battleShieldKeep);
          u.mp = Math.round(u.mp * DL.jue_ling_chao.battleMpKeep);
          emit(`【暗法则 · 绝灵潮】第 ${round} 回合灵潮骤退，${u.name}护盾仅存四成、法力骤枯！`, { kind: 'dark_law', law: 'jue_ling_chao' });
          keyMoments.push(`第 ${round} 回合遭遇【绝灵潮】，${u.name}盾蓝骤减`);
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
      emit(`${actor.name}被定于时光长河之中，本回合动弹不得（不耗招序与锦囊）。`);
      return;
    }

    actor.acts += 1;
    if (actor.acts % 4 === 0 && actor.qi < QI_MAX) actor.qi += 1;

    // 一旦该单位真实施放了某格招式，自动翻开该格给对手记忆（且若为虚招被识破或触发则记入观察次数）
    if (plan.slotPos >= 0) {
      actor.revealedSlots[plan.slotPos] = true;
      if (plan.isFeint) actor.observedFeintCount += 1;
    }
    actor.observedMoves.push(plan.detail?.name || plan.moveId);

    let counterScale = 1;
    let feintPierce = false;
    if (counterOutcome) {
      if (counterOutcome.kind === 'broken') {
        // P0-3：counter_interrupt 可真实打断回血、蓄势重招（charged===1）及重神通（law_2）
        const interrupted =
          counterOutcome.choice === 'counter_interrupt' &&
          (plan.moveId === 'heal' || plan.detail?.healPct > 0.10 || actor.charged === 1 || plan.moveId === 'law_2');
        if (interrupted && (plan.moveId === 'heal' || plan.detail?.healPct > 0.10)) {
          emit(`${target.name}抢招打断了${actor.name}的「${plan.detail.name}」，后者运功溃散露了破绽！`);
          actor.openExposed = true;
          if (actor.charged === 1) actor.charged = 2;
          if (!plan.fromTactic && !plan.isSig) actor.slotIdx = (actor.slotIdx + 1) % 5;
          return;
        }
        if (counterOutcome.choice === 'counter_step') {
          target.immuneControlThisRound = true; // P0-3：身法闪避 100% 免疫本回合控制与负面印记！
        }
        counterScale = interrupted ? 0.58 : 0.72;
        actor.openExposed = true;
        if (actor.charged === 1) actor.charged = 2;
        emit(`${target.name}变招「${INTERVENTIONS[counterOutcome.choice].name}」看破来招！${actor.name}攻势受挫且破绽大露！`);
      } else if (counterOutcome.kind === 'feint_bite') {
        counterScale = 1.52;
        feintPierce = true;
        actor.qi = Math.min(QI_MAX, actor.qi + 1);
        target.st.break = { turns: 2, pct: 0.25 };
        actor.feintsTriggered += 1;
        target.feintsFallen += 1;
        emit(`【虚招反咬】${target.name}轻信假前兆交出「${INTERVENTIONS[counterOutcome.choice].name}」，正中${actor.name}圈套！真招穿盾增伤 52% 且破防，${actor.name}真气 +1！`);
        keyMoments.push(`第 ${round} 回合${target.name}误踩${actor.name}虚招，吃穿盾重击`);
      }
    }

    // 暗法则 · 逆锋劫（单一真值源 DL.ni_feng_jie.recoilPct = 22%）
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
      emit(`【暗法则 · 逆锋劫】${actor.name}首手抢出锋锐重招遭天道反震，护盾碎裂、损血 ${recoil} 点（${Math.round(DL.ni_feng_jie.recoilPct * 100)}%）！`, { kind: 'dark_law', law: 'ni_feng_jie' });
      keyMoments.push(`第 ${round} 回合触发【逆锋劫】，${actor.name}首手重招遭反噬 ${Math.round(DL.ni_feng_jie.recoilPct * 100)}% 气血`);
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
      emit(`${actor.name}三格真气齐放，施展看家招「${sig.name}」——${sig.line}（伤害 ${res.dmg}${res.crit ? '·会心' : ''}）`);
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
    if (!plan.fromTactic) actor.slotIdx = (actor.slotIdx + 1) % 5;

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
      // P0-2：星辰仅消耗 1 层星辉，不砍半！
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
        // P0-4：space_2 空间错位实装：令目标下回合强制后手且伤害降 15%
        if (mv.spaceShift && canControl && rng() < 0.65 * (1 - target.res * 0.5)) {
          target.st.spaceShift = { turns: 2 };
          emit(`${target.name}陷入空间错位，下回合必失先手且威力减 ${Math.round(BALANCE.spaceShiftDmgDrop * 100)}%！`);
        }
      }

      const tacTag = plan.fromTactic ? `（锦囊·${plan.fromTactic}）` : '';
      const feintNote = plan.isFeint ? '（前兆与实招不符，竟是虚招！）' : '';
      emit(`${actor.name}施展「${mv.name}」${tacTag}，造成 ${res.dmg} 伤害${res.crit ? '（会心）' : ''}${res.blocked ? '（格挡）' : ''}。${feintNote}`);
    } else {
      const tacTag = plan.fromTactic ? `（锦囊·${plan.fromTactic}）` : '';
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

    // 虚招反咬：进攻方按假前兆交出克制，而真招并非该类
    if (targetPlan.isFeint && matchesKind(targetPlan.tellKind) && !matchesKind(targetPlan.realTellKind)) {
      return { kind: 'feint_bite', choice };
    }

    // 真实命中克制（含 counter_interrupt 打断蓄势重招/回血，或看穿虚招反抓真招！）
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

    emit(`${reactor.name}临场变招「${picked.name}」，但对手路数不对，白耗一次变招机缘。`);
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

  /** P0-3：复盘文案严格读取单一真值源，准确区分同环不相邻 vs 混沌不入环 */
  function buildReview() {
    const lines = [];
    if (keyMoments.length > 0) lines.push(`关键转折：${keyMoments[0]}。`);
    else if (A.countersWon > 0) lines.push(`临场读招：${A.name}成功破招 ${A.countersWon} 次，凭破绽与真气掌握了节奏。`);
    else lines.push(`交锋脉络：激战 ${Math.min(round, MAX_ROUNDS)} 回合，${winner === 'A' ? A.name : B.name}凭招序衔接与血线优势奠定胜局。`);

    const rel = ringRelation(A.main, B.main);
    const bonusStr = `${(RING_COUNTER_BONUS * 100).toFixed(1)}%`;
    if (rel === 1) {
      lines.push(`法则对位：${A.law.name}克制${B.law.name}（+${bonusStr} 增伤），先占天然便宜。`);
    } else if (rel === -1) {
      lines.push(`法则对位：${A.law.name}受${B.law.name}所克（对手 +${bonusStr} 增伤），建议靠破招破绽反打。`);
    } else if (A.main === 'chaos' || B.main === 'chaos') {
      lines.push(`法则对位：混沌不入双环克制，${A.law.name}与${B.law.name}无相克加成，纯比招序与虚实。`);
    } else if (A.law.ring === B.law.ring) {
      lines.push(`法则对位：${A.law.name}与${B.law.name}同属${A.law.ring}环但非相邻克制位，胜负纯看招序与定式。`);
    } else {
      lines.push(`法则对位：${A.law.name}（${A.law.ring}环）与${B.law.name}（${B.law.ring}环）跨环无相克，胜负纯看脑力博弈。`);
    }

    if (A.feintsFallen > 0) {
      lines.push(`复盘建议：本场误踩对手虚招 ${A.feintsFallen} 次，第二轮起比对已翻开槽位前兆即可识破钓鱼。`);
    } else if (winner !== 'A') {
      lines.push(`复盘建议：可将第 2/3 格调为「破罡碎盾」或挂「敌蓄势重招→改用结印」锦囊防对方爆发。`);
    } else {
      lines.push(`复盘建议：本套 5 格招序与精修「${FORMS[A.form].name}」运转顺畅，可继续沿用。`);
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
        id: A.id, name: A.name, main: A.main, hp: A.hp, maxHp: A.maxHp, hpPct: Number((A.hp / A.maxHp).toFixed(3)),
        mp: A.mp, shield: A.shield, qi: A.qi, dealt: A.dealt,
        interventionsUsed: A.interventionsUsed, countersWon: A.countersWon, feintsFallen: A.feintsFallen, sigCasts: A.sigCasts,
      },
      B: {
        id: B.id, name: B.name, main: B.main, hp: B.hp, maxHp: B.maxHp, hpPct: Number((B.hp / B.maxHp).toFixed(3)),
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

  /** P0-4：明确双边命名 choiceByA（A 对 B 的变招）/ choiceByB（B 对 A 的变招） */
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
    // 空间错位强制后手（仅一方中空间错位时生效）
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
    if (pendingDecision) return { finished: false, waitingForInput: true, prompt: pendingDecision };

    while (!finished) {
      if (!interactive && budgetMs > 0 && Date.now() - startTime > budgetMs) {
        budgetExceeded = true;
        return finishFight();
      }

      startRoundEffects();
      if (A.hp <= 0 || B.hp <= 0) return finishFight();

      const first = determineOrder();
      const planA = planUnitAction(A, B, round, `${seed}|r${round}`);
      const planB = planUnitAction(B, A, round, `${seed}|r${round}`);
      roundState = { first, planA, planB };

      const hasTellB = Boolean(!planB.skippedByFreeze && planB.tellKind && planB.tellKind !== 'none' && planB.tellKind !== 'strike');
      const hasTellA = Boolean(!planA.skippedByFreeze && planA.tellKind && planA.tellKind !== 'none' && planA.tellKind !== 'strike');

      if (interactive && hasTellB && A.interventionsLeft > 0) {
        pendingDecision = buildPublicPromptView(A, B, planB, round);
        return { finished: false, waitingForInput: true, prompt: pendingDecision };
      }

      const choiceByA = hasTellB && A.interventionsLeft > 0
        ? chooseAutoIntervention(buildPublicPromptView(A, B, planB, round), autoIntelligenceA, rng)
        : 'keep';
      const choiceByB = hasTellA && B.interventionsLeft > 0
        ? chooseAutoIntervention(buildPublicPromptView(B, A, planA, round), autoIntelligenceB, rng)
        : 'keep';

      const endRes = completeCurrentRound(choiceByA, choiceByB);
      if (endRes) return endRes;
    }
    return buildResult();
  }

  function decide(choiceByA = 'keep') {
    if (finished) return buildResult();
    if (!pendingDecision) return step();
    pendingDecision = null;
    const { planA } = roundState;
    const hasTellA = Boolean(!planA.skippedByFreeze && planA.tellKind && planA.tellKind !== 'none' && planA.tellKind !== 'strike');
    const choiceByB = hasTellA && B.interventionsLeft > 0
      ? chooseAutoIntervention(buildPublicPromptView(B, A, planA, round), autoIntelligenceB, rng)
      : 'keep';
    const endRes = completeCurrentRound(choiceByA, choiceByB);
    if (endRes) return endRes;
    return step();
  }

  function scoutDefender() {
    return {
      name: B.name,
      main: B.main,
      lawName: B.law.name,
      form: B.form,
      formName: FORMS[B.form].name,
      styleTag: B.styleTag,
      revealedSlots: B.slots.map((id, idx) => ({
        index: idx,
        revealed: B.revealedSlots[idx],
        move: B.revealedSlots[idx] ? getMoveDetail(B, id).name : '【盖牌隐藏】',
      })),
      tacticsCount: B.tactics.length,
      hasFeint: B.feintSlot >= 0,
    };
  }

  return { step, decide, scoutDefender, getState: () => ({ round, finished, A, B, log }) };
}

export function runYidaoFight(config) {
  const session = createYidaoSession({ ...config, interactive: false });
  return session.step();
}
