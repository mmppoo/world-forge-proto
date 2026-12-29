/**
 * 造世界多性格 AI 机器人库 v3（bots.js）
 *
 * 全面适配 v3 新引擎：
 * - 极简 4 招 + 1 暗藏杀招斗法（styleId 自动配好节奏）
 * - 5 类探索者全部通过 48 张异界事件卡真实抉择（按性格盲选选项 tag，绝不透视隐藏暗法则！）+ 战略直达（斩老祖/撤离/杀上界心）
 * - 3 类造物主适配「4 档封门养界时长 × 5 档精细投入 + 纯稀缺货暗法则 + 3 次点名活人的天道抉择」
 */

import { COMBAT_STYLE_IDS, DARK_LAW_IDS, LAW_IDS, WORLD_TIER_BY_ID } from './laws.js';
import { createRng } from './yidaoKernel.js';

export const EXPLORER_ARCHETYPES = {
  reckless_raider: {
    id: 'reckless_raider',
    name: '莽夫劫主',
    desc: '事件专挑硬刚/抢宝/杀土著、残血盲吞丹、不打听假圣地就莽上门直冲界心',
    preferredStyles: ['sword_rush', 'thunder_ctrl', 'blood_frenzy'],
    slots: ['law_2', 'break', 'basic', 'guard'],
    trumps: ['sword_embryo', 'jade_marrow'],
    intelligence: 0.22,
    choiceOrder: ['bold', 'kill', 'greedy', 'safe', 'mercy', 'stealth', 'investigate', 'scout_sanctuary', 'counter'],
  },
  detective_raider: {
    id: 'detective_raider',
    name: '推理破律劫主',
    desc: '开局读碑+黑市买情报，事件专查线索与破律反杀、先探假圣地再斩老祖冲界心',
    preferredStyles: ['karma_reckon', 'iron_array', 'chaos_origin'],
    slots: ['guard', 'law_2', 'basic', 'break'],
    trumps: ['mingtong', 'revive_lamp'],
    intelligence: 0.88,
    choiceOrder: ['counter', 'investigate', 'scout_sanctuary', 'mercy', 'safe', 'stealth', 'bold', 'greedy', 'kill'],
  },
  ranger_broker: {
    id: 'ranger_broker',
    name: '游侠摸金卖情报',
    desc: '持轻门票游侠行令，前期查暗法则挂黑市卖钱，中后期摸奇珍见血就撤',
    preferredStyles: ['space_phantom', 'poison_pill', 'iron_array'],
    slots: ['guard', 'basic', 'law_2', 'break'],
    trumps: ['cloak', 'mingtong'],
    intelligence: 0.76,
    choiceOrder: ['stealth', 'safe', 'investigate', 'mercy', 'counter', 'scout_sanctuary', 'bold', 'greedy', 'kill'],
  },
  greedy_looter: {
    id: 'greedy_looter',
    name: '贪财摸宝客',
    desc: '事件见第一大宗就进、见无主古宝就拿、见天劫舍不得散宝硬扛',
    preferredStyles: ['blood_frenzy', 'sword_rush', 'thunder_ctrl'],
    slots: ['law_2', 'basic', 'break', 'guard'],
    trumps: ['jade_marrow', 'sword_embryo'],
    intelligence: 0.30,
    choiceOrder: ['greedy', 'kill', 'bold', 'stealth', 'safe', 'mercy', 'investigate', 'scout_sanctuary', 'counter'],
  },
  stealth_assassin: {
    id: 'stealth_assassin',
    name: '潜行刺客',
    desc: '披敛息斗篷零杀土著避血税，买情报并挑最弱老祖奇袭后直取界心天宫',
    preferredStyles: ['space_phantom', 'sword_rush', 'karma_reckon'],
    slots: ['guard', 'law_2', 'break', 'basic'],
    trumps: ['cloak', 'revive_lamp'],
    intelligence: 0.78,
    choiceOrder: ['counter', 'scout_sanctuary', 'investigate', 'stealth', 'mercy', 'safe', 'bold', 'greedy', 'kill'],
  },
};

export const EXPLORER_ARCHETYPE_IDS = Object.keys(EXPLORER_ARCHETYPES);

export function buildBotExplorerConfig(archetypeId, index, seed) {
  const arch = EXPLORER_ARCHETYPES[archetypeId] || EXPLORER_ARCHETYPES.reckless_raider;
  const rng = createRng(`${seed}|bot|${archetypeId}|${index}`);
  const styleId = arch.preferredStyles[Math.floor(rng() * arch.preferredStyles.length) % arch.preferredStyles.length];
  return {
    id: `${archetypeId}_${index}`,
    name: `${arch.name}#${index + 1}`,
    archetype: archetypeId,
    styleId,
    slots: [...arch.slots],
    trumps: [...arch.trumps],
    intelligence: arch.intelligence,
  };
}

function pickEventChoiceByOrder(exp, orderList) {
  const choices = exp.currentEvent?.choices || [];
  if (choices.length === 0) return null;
  for (const tag of orderList) {
    const found = choices.find((c) => c.tag === tag);
    if (found) return found.id;
  }
  return choices[0].id;
}

/** 探索者盲判真假劫云（严禁透视 pendingTrib.isFake！） */
function decideTribResponse(exp) {
  const arch = exp.archetype;
  if (arch === 'ranger_broker') return exp.lootValueYi > exp.ticketPaidYi * 0.5 ? 'sect_shelter' : 'scatter_dodge';
  if (arch === 'reckless_raider' || arch === 'greedy_looter') return 'body_temper';
  if (exp.hpPct >= 0.78 && exp.stage >= 3) return 'body_temper';
  return exp.energyLeft >= 5 ? 'sect_shelter' : 'scatter_dodge';
}

/** 探索者 AI 单步行动：事件卡真实抉择 + 战略直达（斩护界老祖 / 撤离 / 杀上界心天宫） */
export function decideExplorerAction(world, exp) {
  if (exp.pendingTrib) {
    return { type: 'resolve_trib', tribResponse: decideTribResponse(exp) };
  }

  const arch = exp.archetype;
  const archDef = EXPLORER_ARCHETYPES[arch] || EXPLORER_ARCHETYPES.reckless_raider;
  const aliveGuardians = world.guardians.filter((g) => !g.defeated);
  const afraidOfPill = exp.knownLaws.includes('ni_dan_du') && !exp.brokenLaws.includes('ni_dan_du');

  // 残血服丹判定（莽夫与贪财客不管暗法则直接吞丹，推理型懂避毒！）
  if (exp.hpPct < 0.54 && (!afraidOfPill || arch === 'reckless_raider' || arch === 'greedy_looter')) {
    return { type: 'heal_pill' };
  }

  // ① 游侠摸金卖情报：前 3 步先查线索挂黑市卖钱，中后期专挑潜行/安全事件摸奇珍，见好就收！
  if (arch === 'ranger_broker') {
    if (exp.steps >= 10 || exp.energyLeft <= 2 || (exp.steps >= 5 && exp.hpPct < 0.68) || (exp.lootValueYi + exp.intelEarnedYi >= exp.ticketPaidYi * 1.95 && exp.steps >= 7)) {
      return { type: 'extract_retreat' };
    }
    const order = exp.steps <= 3 && exp.knownLaws.length < 2
      ? ['investigate', 'scout_sanctuary', 'stealth', 'safe', 'mercy', 'counter']
      : archDef.choiceOrder;
    return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, order) };
  }

  // ② 莽夫劫主：只管挑狠的选项猛冲境界，攒够 4 境或快没精力就莽闯圣地与界心！
  if (arch === 'reckless_raider') {
    if (exp.stage < 4 && exp.energyLeft > 3) {
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, archDef.choiceOrder) };
    }
    if (aliveGuardians.length >= 2 && exp.energyLeft > 1) {
      return { type: 'assault_guardian', guardianIdx: aliveGuardians[0].idx, scoutFirst: false };
    }
    return { type: 'assault_core' };
  }

  // ③ 推理破律劫主：优先通过事件卡识破并触发破律反杀，稳健冲到 4 境后再斩 1~2 位老祖直取界心！
  if (arch === 'detective_raider') {
    const hasUnbrokenKnown = exp.knownLaws.some((id) => !exp.brokenLaws.includes(id));
    if (exp.energyLeft >= 5 && (hasUnbrokenKnown || exp.stage < 4)) {
      const order = hasUnbrokenKnown
        ? ['counter', 'investigate', 'scout_sanctuary', 'mercy', 'safe', 'stealth']
        : ['counter', 'investigate', 'scout_sanctuary', 'safe', 'mercy', 'stealth', 'bold'];
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, order) };
    }
    if (exp.stage < 4 && exp.energyLeft > 3) {
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, ['safe', 'mercy', 'counter', 'investigate', 'stealth']) };
    }
    if (aliveGuardians.length > 0 && exp.energyLeft > 1) {
      const softest = [...aliveGuardians].sort((a, b) => a.powerBase - b.powerBase)[0];
      const needScout = exp.knownFakeSanctuaryIdx < 0 && exp.knownLaws.length === 0 && exp.guardiansDefeated === 0;
      return { type: 'assault_guardian', guardianIdx: softest.idx, scoutFirst: needScout };
    }
    return { type: 'assault_core' };
  }

  // ④ 贪财摸宝客：狂贪无主古宝和第一仙宗，后期贪心硬冲界心或撑不住撤离
  if (arch === 'greedy_looter') {
    if (exp.steps < 7 && exp.energyLeft > 2) {
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, archDef.choiceOrder) };
    }
    if ((aliveGuardians.length <= 2 || exp.baitCount >= 2) && exp.stage >= 3) return { type: 'assault_core' };
    if (exp.energyLeft <= 2) return { type: 'extract_retreat' };
    return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, archDef.choiceOrder) };
  }

  // ⑤ 潜行刺客：绝不滥杀土著、不碰诱饵古宝，破 1 律并冲境后挑最弱护界老祖奇袭，再冲界心！
  if (arch === 'stealth_assassin') {
    const hasUnbrokenKnown = exp.knownLaws.some((id) => !exp.brokenLaws.includes(id));
    if (exp.energyLeft >= 5 && (hasUnbrokenKnown || exp.stage < 4)) {
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, archDef.choiceOrder) };
    }
    if (exp.stage < 4 && exp.energyLeft > 3) {
      return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, ['safe', 'stealth', 'mercy', 'counter', 'investigate']) };
    }
    if (aliveGuardians.length >= 1 && exp.energyLeft > 1) {
      const softest = [...aliveGuardians].sort((a, b) => a.powerBase - b.powerBase)[0];
      const needScout = exp.knownFakeSanctuaryIdx < 0 && exp.knownLaws.length === 0 && exp.guardiansDefeated === 0;
      return { type: 'assault_guardian', guardianIdx: softest.idx, scoutFirst: needScout };
    }
    return { type: 'assault_core' };
  }

  return { type: 'event_choice', choiceId: pickEventChoiceByOrder(exp, archDef.choiceOrder) };
}

/**
 * 3 类造物主经营流派 AI（v3 清晰策略三角：均衡钓鱼型净利与 ROI 最优 > 龟缩薄投稳薄利 > 贪财豪赌裸奔必亏）
 */
export const CREATOR_STRATEGIES = {
  greedy_creator: {
    id: 'greedy_creator',
    name: '贪财豪赌裸奔型',
    buildOptions(tierId, seed) {
      const rng = createRng(`${seed}|creator|greedy|${tierId}`);
      // 豪赌 160% 吸引高修为狠人，却舍不得花稀缺硬通货，只铭刻 1 条暗法则！
      const pool = ['tan_lan_mi_wu', 'ni_dan_du', 'zhe_shou_dao', 'yin_guo_xue_shui'];
      const darkLaws = [pool[Math.floor(rng() * pool.length)]];
      const styleId = COMBAT_STYLE_IDS[Math.floor(rng() * COMBAT_STYLE_IDS.length)];
      return {
        tierId,
        investTierId: 'allin',
        darkLaws,
        fakeSanctuaryIdx: 0,
        avatarConfig: {
          name: '贪财界主化身',
          styleId,
          slots: ['law_2', 'break', 'basic', 'guard'],
          feintSlot: 0,
          feintTell: 'shield',
        },
        seed,
      };
    },
    genesisChoices: ['smite_prodigy', 'accelerate_era', 'fake_bait'],
    decideIntervention(world) {
      if (world.authorityPoints < 1) return null;
      if (world.coreEmpowerStacks < 1 && world.explorers.length >= 2) return { kind: 'empower_native', targetId: null };
      const high = world.explorers.filter((e) => e.status === 'active' && !e.pendingTrib && (e.guardiansDefeated >= 1 || e.stage >= 4));
      if (high.length > 0) return { kind: 'heaven_trib', targetId: high[0].id, isFake: false };
      return null;
    },
  },

  turtle_creator: {
    id: 'turtle_creator',
    name: '龟缩薄投稳守型',
    buildOptions(tierId, seed) {
      const tier = WORLD_TIER_BY_ID[tierId];
      const rng = createRng(`${seed}|creator|turtle|${tierId}`);
      // 薄投 60% / 轻投 80%：压准入修为稳守，但暗法则槽位 -1 且催熟倍率薄
      const investTierId = rng() < 0.5 ? 'thin' : 'light';
      const shuffled = [...DARK_LAW_IDS].sort((a, b) => createRng(`${seed}|t|${a}`)() - createRng(`${seed}|t|${b}`)());
      const darkLaws = shuffled.slice(0, tier.maxDarkLaws);
      const defStyles = ['iron_array', 'poison_pill', 'karma_reckon', 'chaos_origin'];
      const styleId = defStyles[Math.floor(rng() * defStyles.length)];
      return {
        tierId,
        investTierId,
        darkLaws,
        fakeSanctuaryIdx: 1,
        avatarConfig: {
          name: '镇岳界心化身',
          styleId,
          slots: ['guard', 'law_2', 'basic', 'break'],
          feintSlot: 1,
          feintTell: 'heal',
        },
        seed,
      };
    },
    genesisChoices: ['smite_prodigy', 'accelerate_era', 'fake_bait'],
    decideIntervention(world) {
      if (world.authorityPoints < 1) return null;
      if (world.coreEmpowerStacks < 1 && world.explorers.length >= 2) return { kind: 'empower_native', targetId: null };
      const threats = world.explorers
        .filter((e) => e.status === 'active' && !e.pendingTrib && (e.stage >= 4 || e.guardiansDefeated >= 1))
        .sort((a, b) => b.threatScore - a.threatScore);
      if (threats.length > 0) return { kind: 'heaven_trib', targetId: threats[0].id, isFake: false };
      return null;
    },
  },

  balanced_bait_creator: {
    id: 'balanced_bait_creator',
    name: '均衡钓鱼布道型',
    buildOptions(tierId, seed) {
      const tier = WORLD_TIER_BY_ID[tierId];
      const rng = createRng(`${seed}|creator|balanced|${tierId}`);
      // 标准 100% / 重注 130%：解锁满额暗法则 + 3 点权柄 + 高催熟回报！
      const investTierId = rng() < 0.55 ? 'standard' : 'heavy';
      const shuffled = [...DARK_LAW_IDS].sort((a, b) => createRng(`${seed}|b|${a}`)() - createRng(`${seed}|b|${b}`)());
      const darkLaws = shuffled.slice(0, tier.maxDarkLaws);
      const styleId = COMBAT_STYLE_IDS[Math.floor(rng() * COMBAT_STYLE_IDS.length)];
      return {
        tierId,
        investTierId,
        darkLaws,
        fakeSanctuaryIdx: 0,
        avatarConfig: {
          name: '弈天界心化身',
          styleId,
          slots: ['guard', 'law_2', 'basic', 'break'],
          feintSlot: 1,
          feintTell: 'shield',
        },
        seed,
      };
    },
    genesisChoices: ['allow_preach', 'gain_authority', 'iron_wall'],
    decideIntervention(world) {
      if (world.authorityPoints < 0.75) return null;
      if (world.interventionsUsed >= 4) return null;
      const active = world.explorers.filter((e) => e.status === 'active');
      if (active.length === 0) return null;
      if (world.authorityPoints >= 1 && world.coreEmpowerStacks < 2 && world.explorers.length >= 2) {
        return { kind: 'empower_native', targetId: null };
      }
      const eligible = active
        .filter((e) => !e.pendingTrib && e.tribCount < 2 && (e.steps - e.lastTribStep >= 3))
        .sort((a, b) => b.threatScore - a.threatScore);
      const top = eligible[0];
      if (!top) return null;
      if (world.authorityPoints >= 1 && top.stage >= 3 && (top.brokenLaws.length >= 1 || top.guardiansDefeated >= 1)) {
        if (world.avatarHpPct >= 0.90 && top.hpPct > 0.55 && world.interventionsUsed <= 2) {
          return { kind: 'avatar_ambush', targetId: top.id };
        }
        return { kind: 'heaven_trib', targetId: top.id, isFake: false };
      }
      if (world.fakeTribUsed < 1 && world.authorityPoints >= 0.75 && top.stage >= 3 && top.threatScore >= 55) {
        return { kind: 'heaven_trib', targetId: top.id, isFake: true };
      }
      return null;
    },
  },
};

export const CREATOR_STRATEGY_IDS = Object.keys(CREATOR_STRATEGIES);
