/**
 * 造世界多性格 AI 机器人库 v2（bots.js）
 *
 * 适配全部 v2 新机制：
 * - 探索者 12~16 点精力连续打完三幕（真实情报黑市买卖 + 预警真/假劫云拆招 + 游侠撤离检定）
 * - 造物主 3 大流派策略（创世 3 抉择 + 黄金窗 + 真/假劫云 + 化身伏击）
 */

import { DARK_LAW_IDS, LAW_IDS, WORLD_TIER_BY_ID } from './laws.js';
import { createRng } from './yidaoKernel.js';

export const EXPLORER_ARCHETYPES = {
  reckless_raider: {
    id: 'reckless_raider',
    name: '莽夫劫主',
    desc: '不读碑不买情报、见宝必拿、见土著必杀、残血吞丹、硬扛天劫直冲核心',
    preferredLaws: ['sword', 'thunder', 'blood'],
    slots: ['law_2', 'law_1', 'basic', 'break', 'law_1'],
    form: 'charge',
    tactics: [{ when: 'foe_low', do: 'burst_heavy' }, { when: 'foe_shield', do: 'break_shield' }],
    trumps: ['sword_embryo', 'jade_marrow'],
    intelligence: 0.22,
  },
  detective_raider: {
    id: 'detective_raider',
    name: '推理破律劫主',
    desc: '开局读碑+黑市购密，优先破除命门触发反利用高光绝招，弈道盘精准盲推读招',
    preferredLaws: ['karma', 'time', 'array', 'chaos'],
    slots: ['guard', 'law_1', 'law_2', 'basic', 'break'],
    form: 'breach',
    tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
    trumps: ['mingtong', 'revive_lamp'],
    intelligence: 0.88,
  },
  ranger_broker: {
    id: 'ranger_broker',
    name: '游侠摸金卖情报',
    desc: '入界速查暗法则挂黑市卖情报给后来劫主，顺手采特产并在巡界绞杀前撤离',
    preferredLaws: ['space', 'pill', 'time'],
    slots: ['step', 'guard', 'law_1', 'basic', 'heal'],
    form: 'split',
    tactics: [{ when: 'self_low', do: 'heal_up' }, { when: 'round_1_3', do: 'step_evade' }],
    trumps: ['cloak', 'mingtong'],
    intelligence: 0.76,
  },
  greedy_looter: {
    id: 'greedy_looter',
    name: '贪财摸宝客',
    desc: '必入第一仙宗贪初期神速、狂拿诱饵古宝、见真假劫云舍不得散宝硬扛',
    preferredLaws: ['star', 'blood', 'sword'],
    slots: ['law_1', 'law_2', 'basic', 'guard', 'break'],
    form: 'charge',
    tactics: [{ when: 'foe_low', do: 'burst_heavy' }, { when: 'mp_low', do: 'basic_mp' }],
    trumps: ['jade_marrow', 'sword_embryo'],
    intelligence: 0.30,
  },
  stealth_assassin: {
    id: 'stealth_assassin',
    name: '潜行刺客',
    desc: '携敛息斗篷与替死灯，零杀土著避血税，黑市买关键情报后挑软阵奇袭核心',
    preferredLaws: ['space', 'sword', 'karma'],
    slots: ['step', 'law_1', 'guard', 'law_2', 'basic'],
    form: 'split',
    tactics: [{ when: 'foe_charge', do: 'step_evade' }, { when: 'foe_shield', do: 'break_shield' }],
    trumps: ['cloak', 'revive_lamp'],
    intelligence: 0.78,
  },
};

export const EXPLORER_ARCHETYPE_IDS = Object.keys(EXPLORER_ARCHETYPES);

export function buildBotExplorerConfig(archetypeId, index, seed) {
  const arch = EXPLORER_ARCHETYPES[archetypeId] || EXPLORER_ARCHETYPES.reckless_raider;
  const rng = createRng(`${seed}|bot|${archetypeId}|${index}`);
  const main = arch.preferredLaws[Math.floor(rng() * arch.preferredLaws.length) % arch.preferredLaws.length];
  return {
    id: `${archetypeId}_${index}`,
    name: `${arch.name}#${index + 1}`,
    archetype: archetypeId,
    main,
    slots: [...arch.slots],
    form: arch.form,
    tactics: arch.tactics.map((t) => ({ ...t })),
    trumps: [...arch.trumps],
    intelligence: arch.intelligence,
  };
}

/** 探索者对预警天劫的拆招决策（盲判真假劫云，绝不偷看 pendingTrib.isFake！） */
function decideTribResponse(exp) {
  const arch = exp.archetype;
  if (arch === 'ranger_broker') return exp.lootValueYi > exp.ticketPaidYi * 0.5 ? 'sect_shelter' : 'scatter_dodge';
  if (arch === 'reckless_raider' || arch === 'greedy_looter') return 'body_temper'; // 莽夫与贪财客舍不得宝与时间，直接硬扛！
  if (exp.hpPct >= 0.78 && exp.stage >= 3) return 'body_temper'; // 满血高境敢赌借雷淬体
  return exp.energyLeft >= 5 ? 'sect_shelter' : 'scatter_dodge';
}

/** 探索者 AI 单步行动（12~16 点精力内连续演完三幕剧本） */
export function decideExplorerAction(world, exp) {
  if (exp.pendingTrib) {
    return { type: 'resolve_trib', tribResponse: decideTribResponse(exp) };
  }

  const arch = exp.archetype;
  const aliveNodes = world.nodes.filter((n) => !n.destroyed);
  const afraidOfPill = exp.knownLaws.includes('ni_dan_du') && !exp.brokenLaws.includes('ni_dan_du');

  if (exp.hpPct < 0.56 && (!afraidOfPill || arch === 'reckless_raider' || arch === 'greedy_looter')) {
    return { type: 'heal_pill' };
  }

  // ① 游侠摸金卖情报：先入旧道残宗 → 探查 1~2 条暗法则挂黑市卖钱 → 采特产 5~7 步 → 见血就撤不贪第二刀！
  if (arch === 'ranger_broker') {
    if (exp.sectIdx === -1) return { type: 'join_sect', sectIdx: 2 };
    if (exp.steps <= 3 && exp.knownLaws.length < 2) return { type: 'read_clues' };
    if (exp.steps >= 10 || exp.energyLeft <= 2 || (exp.steps >= 5 && exp.hpPct < 0.68) || (exp.lootValueYi + exp.intelEarnedYi >= exp.ticketPaidYi * 1.95 && exp.steps >= 7)) {
      return { type: 'extract_retreat' };
    }
    return { type: 'explore', takeBait: false, killNative: false };
  }

  // ② 莽夫劫主：入第一仙宗、猛闭死关、见宝拿、见土著杀、精力剩 3~4 点就硬冲阵眼核心
  if (arch === 'reckless_raider') {
    if (exp.sectIdx === -1) return { type: 'join_sect', sectIdx: 0 };
    if (exp.stage < 4 && exp.energyLeft > 3) {
      if (exp.steps % 4 === 2) return { type: 'explore', takeBait: true, killNative: true };
      return { type: 'cultivate', mode: 'hard' };
    }
    if (aliveNodes.length >= 2 && exp.energyLeft > 1) return { type: 'assault_node', nodeIdx: aliveNodes[0].idx };
    return { type: 'assault_core' };
  }

  // ③ 推理破律劫主：入旧道残宗 → 优先把已知暗律破掉触发反利用高光 → 稳健冲至 4~5 境 → 破 1~2 阵 → 决战核心
  if (arch === 'detective_raider') {
    if (exp.sectIdx === -1) return { type: 'join_sect', sectIdx: 2 };
    const hasUnbrokenKnown = exp.knownLaws.some((id) => !exp.brokenLaws.includes(id));
    if (exp.energyLeft >= 6 && (hasUnbrokenKnown || (exp.steps <= 4 && exp.knownLaws.length < 2))) {
      return { type: 'read_clues' };
    }
    const avoidHard = exp.knownLaws.includes('zhe_shou_dao') && !exp.brokenLaws.includes('zhe_shou_dao');
    if (exp.stage < 4 && exp.energyLeft > 3) {
      if (avoidHard && exp.steps % 2 === 0) return { type: 'explore', takeBait: false, killNative: false };
      return { type: 'cultivate', mode: 'steady' };
    }
    if (aliveNodes.length > 0 && exp.energyLeft > 1) return { type: 'assault_node', nodeIdx: aliveNodes[0].idx };
    return { type: 'assault_core' };
  }

  // ④ 贪财摸宝客：必入第一仙宗狂拿诱饵古宝，最后要么贪心冲核要么撑不住撤退
  if (arch === 'greedy_looter') {
    if (exp.sectIdx === -1) return { type: 'join_sect', sectIdx: 0 };
    if (exp.steps < 7) {
      if (exp.steps % 2 === 1) return { type: 'explore', takeBait: true, killNative: true };
      return { type: 'cultivate', mode: 'hard' };
    }
    if ((aliveNodes.length <= 2 || exp.baitCount >= 2) && exp.stage >= 3) return { type: 'assault_core' };
    if (exp.energyLeft <= 2) return { type: 'extract_retreat' };
    return { type: 'cultivate', mode: 'hard' };
  }

  // ⑤ 潜行刺客（P0-D 修复：按 powerBase 升序专挑最软阵眼！且无破律时先读碑破 1 律再刺杀）
  if (arch === 'stealth_assassin') {
    if (exp.sectIdx === -1) return { type: 'join_sect', sectIdx: 1 };
    const hasUnbrokenKnown = exp.knownLaws.some((id) => !exp.brokenLaws.includes(id));
    if (exp.energyLeft >= 6 && (hasUnbrokenKnown || (exp.brokenLaws.length < 1 && exp.steps <= 5))) {
      return { type: 'read_clues' };
    }
    if (exp.stage < 4 && exp.energyLeft > 3) {
      if (exp.steps % 5 === 2) return { type: 'explore', takeBait: false, killNative: false };
      return { type: 'cultivate', mode: 'steady' };
    }
    if (aliveNodes.length >= 1 && exp.energyLeft > 1) {
      const softest = [...aliveNodes].sort((a, b) => a.powerBase - b.powerBase)[0];
      return { type: 'assault_node', nodeIdx: softest.idx, scoutFirst: exp.knownLaws.length === 0 && exp.nodesDestroyed === 0 };
    }
    return { type: 'assault_core' };
  }

  return { type: 'cultivate', mode: 'steady' };
}

/**
 * 3 类造物主经营流派 AI（v2 形成清晰策略三角：均衡钓鱼型净利与 ROI 最高 > 龟缩稳薄利 > 贪财裸奔高风险）
 */
export const CREATOR_STRATEGIES = {
  greedy_creator: {
    id: 'greedy_creator',
    name: '贪财裸奔型造物主',
    buildOptions(tierId, seed) {
      const tier = WORLD_TIER_BY_ID[tierId];
      const rng = createRng(`${seed}|creator|greedy|${tierId}`);
      const investRatio = Math.min(tier.maxInvestRatio, Number((1.72 + rng() * 0.25).toFixed(2)));
      // 省暗法则费用只买 1 条
      const pool = ['tan_lan_mi_wu', 'ni_dan_du', 'zhe_shou_dao', 'yin_guo_xue_shui'];
      const darkLaws = [pool[Math.floor(rng() * pool.length)]];
      const main = LAW_IDS[Math.floor(rng() * LAW_IDS.length)];
      return {
        tierId,
        investRatio,
        darkLaws,
        decoyNodeIdx: 0,
        avatarConfig: {
          name: '贪财界主化身',
          main,
          slots: ['law_1', 'law_2', 'basic', 'guard', 'break'],
          form: 'charge',
          tactics: [{ when: 'foe_low', do: 'burst_heavy' }, { when: 'mp_low', do: 'basic_mp' }],
          feintSlot: 1,
          feintTell: 'shield',
        },
        seed,
      };
    },
    genesisChoices: ['guard_buff', 'accelerate_era', 'fake_bait'],
    decideIntervention(world) {
      if (world.authorityPoints < 1) return null;
      if (world.coreEmpowerStacks < 1 && world.explorers.length >= 2) return { kind: 'empower_native', targetId: null };
      const high = world.explorers.filter((e) => e.status === 'active' && !e.pendingTrib && (e.nodesDestroyed >= 1 || e.stage >= 4));
      if (high.length > 0) return { kind: 'heaven_trib', targetId: high[0].id, isFake: false };
      return null;
    },
  },

  turtle_creator: {
    id: 'turtle_creator',
    name: '龟缩低投型造物主',
    buildOptions(tierId, seed) {
      const tier = WORLD_TIER_BY_ID[tierId];
      const rng = createRng(`${seed}|creator|turtle|${tierId}`);
      // 低投入档（t <= 0.35）：压准入上限稳守，但槽位受限 -1 且催熟倍率偏薄
      const investRatio = Number((1.0 + rng() * 0.14).toFixed(2));
      const shuffled = [...DARK_LAW_IDS].sort((a, b) => createRng(`${seed}|t|${a}`)() - createRng(`${seed}|t|${b}`)());
      const darkLaws = shuffled.slice(0, tier.maxDarkLaws); // createWorld 会按低投入自动截断为 maxDarkLaws - 1
      const defLaws = ['array', 'pill', 'karma', 'time', 'chaos'];
      const main = defLaws[Math.floor(rng() * defLaws.length)];
      return {
        tierId,
        investRatio,
        darkLaws,
        decoyNodeIdx: 1,
        avatarConfig: {
          name: '镇岳守界化身',
          main,
          slots: ['guard', 'law_1', 'heal', 'law_2', 'basic'],
          form: 'split',
          tactics: [{ when: 'self_low', do: 'heal_up' }, { when: 'foe_shield', do: 'break_shield' }],
          feintSlot: 3,
          feintTell: 'heal',
        },
        seed,
      };
    },
    genesisChoices: ['guard_buff', 'accelerate_era', 'fake_bait'],
    decideIntervention(world) {
      if (world.authorityPoints < 1) return null;
      if (world.coreEmpowerStacks < 1 && world.explorers.length >= 2) return { kind: 'empower_native', targetId: null };
      const threats = world.explorers
        .filter((e) => e.status === 'active' && !e.pendingTrib && (e.stage >= 4 || e.nodesDestroyed >= 1))
        .sort((a, b) => b.threatScore - a.threatScore);
      if (threats.length > 0) return { kind: 'heaven_trib', targetId: threats[0].id, isFake: false };
      return null;
    },
  },

  balanced_bait_creator: {
    id: 'balanced_bait_creator',
    name: '均衡钓鱼型造物主',
    buildOptions(tierId, seed) {
      const tier = WORLD_TIER_BY_ID[tierId];
      const rng = createRng(`${seed}|creator|balanced|${tierId}`);
      // 中高投入（t ≈ 0.45~0.65）：解锁满额暗法则 + 3 点权柄 + 高催熟收益倍率！
      const span = tier.maxInvestRatio - 1.0;
      const investRatio = Number((1.0 + span * (0.45 + rng() * 0.20)).toFixed(2));
      const shuffled = [...DARK_LAW_IDS].sort((a, b) => createRng(`${seed}|b|${a}`)() - createRng(`${seed}|b|${b}`)());
      const darkLaws = shuffled.slice(0, tier.maxDarkLaws);
      const main = LAW_IDS[Math.floor(rng() * LAW_IDS.length)];
      return {
        tierId,
        investRatio,
        darkLaws,
        decoyNodeIdx: 0,
        avatarConfig: {
          name: '弈天守界化身',
          main,
          slots: ['guard', 'law_1', 'law_2', 'basic', 'break'],
          form: 'split',
          tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
          feintSlot: 2,
          feintTell: 'shield',
        },
        seed,
      };
    },
    genesisChoices: ['sacrifice_yield', 'gain_authority', 'iron_wall'],
    decideIntervention(world) {
      if (world.authorityPoints < 0.75) return null;
      // 均衡型精打细算，整局总干预严格节制在 3~4 次刀刃上（不再乱砸假劫云！）
      if (world.interventionsUsed >= 4) return null;
      const active = world.explorers.filter((e) => e.status === 'active');
      if (active.length === 0) return null;
      // 先叠满 2 层天道赐法夯实核心与阵眼防线
      if (world.authorityPoints >= 1 && world.coreEmpowerStacks < 2 && world.explorers.length >= 2) {
        return { kind: 'empower_native', targetId: null };
      }
      const eligible = active
        .filter((e) => !e.pendingTrib && e.tribCount < 2 && (e.steps - e.lastTribStep >= 3))
        .sort((a, b) => b.threatScore - a.threatScore);
      const top = eligible[0];
      if (!top) return null;
      // 其余 1~2 点权柄精准留给化身半路伏击或真劫云清除高危劫主
      if (world.authorityPoints >= 1 && top.stage >= 3 && (top.brokenLaws.length >= 1 || top.nodesDestroyed >= 1)) {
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
