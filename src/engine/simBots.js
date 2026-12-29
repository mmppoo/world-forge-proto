/**
 * 修仙世界模拟器智能机器人（src/engine/simBots.js）
 *
 * 1. 3 类造物主创世与上帝之手策略 AI：
 *    - balanced_sim_creator（均衡演化钓鱼局）
 *    - turtle_sim_creator（薄投稳守铁壁局）
 *    - greedy_naked_creator（豪赌裸奔无暗律局）
 * 2. 5 类真正活在世界里修炼、听史传推理暗法则、拜宗、斩老祖、寻界心的域外降临者机器人
 *    （严格只读 getInvaderView 公开视图，绝不偷看 world.coreRegionId 或未发现的 world.darkLaws！）
 *    - detective_raider（推理破局劫主）
 *    - stealth_assassin（潜行奇袭刺客）
 *    - ranger_broker（游侠摸宝卖情报）
 *    - reckless_raider（无脑莽夫）
 *    - greedy_looter（贪财摸宝客）
 */

import { REGION_BY_ID, WORLD_PRESETS } from './worldConfig.js';
import { creatorGodAction } from './worldSimCore.js';
import {
  getInvaderView,
  cultivate,
  roamAndInvestigate,
  takePill,
  breakDarkLaw,
  interactSectOrNpc,
  travelRegion,
  assaultWorldCore,
  retreatFromWorld,
  postWorldIntel,
  buyWorldIntel,
  resolveInvaderTribulation,
} from './invaderLife.js';
import { hashStr } from './yidaoKernel.js';

/** 6 域图最短路径下一跳（纯公开地形图寻路） */
function nextHopToward(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return null;
  const cur = REGION_BY_ID[fromId];
  if (!cur) return null;
  if (cur.neighbors.includes(toId)) return toId;
  // 广度优先寻路（6 节点图直径 ≤ 2）
  const visited = [fromId];
  const queue = cur.neighbors.map((nb) => ({ id: nb, firstHop: nb }));
  while (queue.length > 0) {
    const node = queue.shift();
    if (node.id === toId) return node.firstHop;
    if (visited.includes(node.id)) continue;
    visited.push(node.id);
    for (const next of REGION_BY_ID[node.id]?.neighbors || []) {
      if (!visited.includes(next)) queue.push({ id: next, firstHop: node.firstHop });
    }
  }
  return cur.neighbors[0] || null;
}

// =========================================================================
// 一、3 类造物主策略 AI
// =========================================================================

export const SIM_CREATOR_STRATEGIES = {
  balanced_sim_creator: {
    id: 'balanced_sim_creator',
    name: '均衡演化钓鱼局',
    buildOptions(tierId, seed) {
      const p = WORLD_PRESETS.balanced_sim_world;
      return {
        tierId,
        investTierId: tierId === 'tier4' ? 'standard' : 'heavy',
        ecologyId: p.ecologyId,
        coreRegionId: p.coreRegionId,
        darkLaws: p.darkLawsPriority,
        avatarStyleId: p.avatarStyleId,
        avatarFeintSlot: 1,
        avatarFeintTell: 'heal',
        seed,
      };
    },
    sealingGodAction(world, creator) {
      if (world.phase !== 'sealing' || world.authorityPoints + 1e-6 < 1.8) return;
      const topElder = world.npcs.filter((n) => n.alive && n.isPeakElder)[0];
      if (topElder && topElder.blessedCount < 1) {
        creatorGodAction(world, creator, { kind: 'bless_npc', npcId: topElder.id });
      }
    },
    decideOpenIntervention(world) {
      if (world.authorityPoints + 1e-6 < 0.5) return null;
      const activeRaiders = world.explorers
        .filter((e) => e.status === 'active' && !e.isRanger)
        .sort((a, b) => b.power - a.power);
      if (activeRaiders.length === 0) return null;

      // 1. 若有强劫主已踏入核心疆域或击杀老祖，优先化身亲临截杀或降真雷劫
      const onCore = activeRaiders.find((e) => e.regionId === world.coreRegionId);
      if (onCore) {
        if (world.authorityPoints + 1e-6 >= 1.4 && onCore.avatarInterceptedCount < 1) {
          return { kind: 'avatar_intercept', targetId: onCore.id };
        }
        if (!onCore.pendingTribulation && onCore.tribCount < 2 && (onCore.steps - onCore.lastTribStep >= 3 || onCore.tribCount === 0)) {
          if (world.authorityPoints + 1e-6 >= 1.0) return { kind: 'trib_real', targetId: onCore.id };
          if (world.fakeTribUsed < 2 && world.authorityPoints + 1e-6 >= 0.5) return { kind: 'trib_fake', targetId: onCore.id };
        }
      }

      // 2. 给坐镇核心的巅峰老祖赐法强化
      if (world.authorityPoints + 1e-6 >= 1.0) {
        const coreElder = world.npcs.find((n) => n.alive && n.isPeakElder && n.guardsCore && !n.openBlessed);
        if (coreElder) return { kind: 'bless_elder', npcId: coreElder.id };
      }

      // 3. 对在外域发育势头最猛的劫主降一道预警雷劫
      const danger = activeRaiders.find(
        (e) => !e.pendingTribulation && e.tribCount < 2 && (e.steps - e.lastTribStep >= 3 || e.tribCount === 0) && e.steps >= 4
      );
      if (danger) {
        if (world.authorityPoints + 1e-6 >= 1.0 && danger.lifeStage >= 3) return { kind: 'trib_real', targetId: danger.id };
        if (world.fakeTribUsed < 2 && world.authorityPoints + 1e-6 >= 0.5 && danger.steps >= 5) {
          return { kind: 'trib_fake', targetId: danger.id };
        }
      }
      return null;
    },
  },

  turtle_sim_creator: {
    id: 'turtle_sim_creator',
    name: '薄投稳守铁壁局',
    buildOptions(tierId, seed) {
      const p = WORLD_PRESETS.turtle_sim_world;
      return {
        tierId,
        investTierId: tierId === 'tier1' ? 'thin' : 'light',
        ecologyId: p.ecologyId,
        coreRegionId: p.coreRegionId,
        darkLaws: p.darkLawsPriority,
        avatarStyleId: p.avatarStyleId,
        avatarFeintSlot: 1,
        avatarFeintTell: 'heavy',
        seed,
      };
    },
    sealingGodAction(world, creator) {
      if (world.phase !== 'sealing' || world.authorityPoints + 1e-6 < 1.6) return;
      const coreElder = world.npcs.find((n) => n.alive && n.guardsCore);
      if (coreElder && coreElder.blessedCount < 1) {
        creatorGodAction(world, creator, { kind: 'bless_npc', npcId: coreElder.id });
      }
    },
    decideOpenIntervention(world) {
      if (world.authorityPoints + 1e-6 < 0.5) return null;
      const activeRaiders = world.explorers
        .filter((e) => e.status === 'active' && !e.isRanger)
        .sort((a, b) => b.power - a.power);
      if (activeRaiders.length === 0) return null;

      const onCore = activeRaiders.find((e) => e.regionId === world.coreRegionId);
      if (onCore && world.authorityPoints + 1e-6 >= 1.0 && !onCore.pendingTribulation && onCore.tribCount < 2 && (onCore.steps - onCore.lastTribStep >= 3 || onCore.tribCount === 0)) {
        return { kind: 'trib_real', targetId: onCore.id };
      }
      if (world.authorityPoints + 1e-6 >= 1.0) {
        const coreElder = world.npcs.find((n) => n.alive && n.isPeakElder && !n.openBlessed);
        if (coreElder) return { kind: 'bless_elder', npcId: coreElder.id };
      }
      return null;
    },
  },

  greedy_naked_creator: {
    id: 'greedy_naked_creator',
    name: '豪赌裸奔无暗律局',
    buildOptions(tierId, seed) {
      const p = WORLD_PRESETS.greedy_naked_world;
      return {
        tierId,
        investTierId: 'allin',
        ecologyId: p.ecologyId,
        coreRegionId: p.coreRegionId,
        darkLaws: [], // 0 暗法则裸奔！
        avatarStyleId: p.avatarStyleId,
        avatarFeintSlot: -1,
        seed,
      };
    },
    sealingGodAction() {},
    decideOpenIntervention() {
      // 贪婪裸奔造物主只顾压仓，不舍得用权柄防御
      return null;
    },
  },
};

export const SIM_CREATOR_STRATEGY_IDS = Object.keys(SIM_CREATOR_STRATEGIES);

// =========================================================================
// 二、5 类异界修仙降临者机器人（零偷看、纯读公开视图！）
// =========================================================================

export const SIM_EXPLORER_ARCHETYPES = {
  detective_raider: {
    id: 'detective_raider',
    name: '推理破局劫主',
    mode: 'raider',
    styleId: 'karma_reckon',
    combatIntelligence: 0.86,
  },
  stealth_assassin: {
    id: 'stealth_assassin',
    name: '潜行奇袭刺客',
    mode: 'raider',
    styleId: 'space_phantom',
    combatIntelligence: 0.78,
  },
  ranger_broker: {
    id: 'ranger_broker',
    name: '游侠摸宝卖情报',
    mode: 'ranger',
    styleId: 'sword_rush',
    combatIntelligence: 0.64,
  },
  reckless_raider: {
    id: 'reckless_raider',
    name: '无脑莽夫',
    mode: 'raider',
    styleId: 'sword_rush',
    combatIntelligence: 0.24,
  },
  greedy_looter: {
    id: 'greedy_looter',
    name: '贪财摸宝客',
    mode: 'raider',
    styleId: 'blood_frenzy',
    combatIntelligence: 0.34,
  },
};

export const SIM_EXPLORER_ARCHETYPE_IDS = Object.keys(SIM_EXPLORER_ARCHETYPES);

export function buildSimBotConfig(archetypeId, index, seed) {
  const arch = SIM_EXPLORER_ARCHETYPES[archetypeId] || SIM_EXPLORER_ARCHETYPES.detective_raider;
  return {
    id: `bot_${archetypeId}_${index}_${hashStr(`${seed}|${index}`).toString(36).slice(0, 4)}`,
    name: `${arch.name}#${index + 1}`,
    archetype: arch.id,
    mode: arch.mode,
    styleId: arch.styleId,
    combatIntelligence: arch.combatIntelligence,
  };
}

/** 运行一名降临者机器人在活世界里的完整一世修仙循环 */
export function runSimExplorerLoop(world, creator, explorer, creatorStrategy, rng) {
  const archId = explorer.archetype;
  let guardIter = 0;

  while (explorer.status === 'active' && world.phase !== 'extracted' && world.phase !== 'plundered' && guardIter < 36) {
    guardIter += 1;

    // 0. 造物主实时监控与上帝之手干预
    if (creatorStrategy?.decideOpenIntervention) {
      const act = creatorStrategy.decideOpenIntervention(world);
      if (act) creatorGodAction(world, creator, act);
      if (explorer.status !== 'active') break;
    }

    // 1. 若有悬顶预警劫云，先做心理博弈应对
    if (explorer.pendingTribulation) {
      let resp = 'hold';
      if (archId === 'detective_raider' || archId === 'stealth_assassin') {
        if (explorer.hpPct < 0.72) resp = 'dodge';
        else resp = rng() < 0.38 ? 'temper' : 'hold';
      } else if (archId === 'ranger_broker') {
        resp = 'dodge';
      } else {
        resp = rng() < 0.65 ? 'temper' : 'hold';
      }
      resolveInvaderTribulation(world, creator, explorer.id, resp);
      if (explorer.status !== 'active') break;
    }

    const view = getInvaderView(world, explorer.id);
    if (!view || view.explorer.status !== 'active') break;
    const me = view.explorer;
    const reg = view.currentRegion;

    // 步数耗尽时收尾
    if (me.stepsLeft <= 0) {
      if (!me.isRanger && me.confirmedCoreRegionId === reg.id && me.hpPct >= 0.45) {
        assaultWorldCore(world, creator, me.id);
      } else {
        retreatFromWorld(world, creator, me.id);
      }
      break;
    }

    // ==================== 分流 1：游侠摸宝卖情报 ====================
    if (archId === 'ranger_broker') {
      // 把探到的情报全部挂黑市卖钱（防重复）
      if (me.confirmedCoreRegionId) postWorldIntel(world, me.id, 'core_region');
      for (const lawId of me.knownDarkLaws) {
        postWorldIntel(world, me.id, `law:${lawId}`);
      }
      // 已识破暗法则即顺手反制防踩坑
      for (const lawId of me.knownDarkLaws) {
        if (!me.brokenWorldLaws.includes(lawId)) breakDarkLaw(world, me.id, lawId);
      }
      // 血量偏低或游历步数到上限时抽身离界
      const listedCount = world.intelMarket.filter((m) => m.sellerId === me.id).length;
      if (me.hpPct < 0.34 || me.steps >= 7 || (me.lootValueYi >= me.ticketPaidYi * 1.40 && listedCount >= 2 && me.steps >= 5)) {
        retreatFromWorld(world, creator, me.id);
        break;
      }
      // 本域有特产或未探过就游历打探，否则去未访邻域
      const roamedHere = me.heardRumors.filter((r) => r.regionId === reg.id).length;
      if (reg.specialtyLeft > 0 || roamedHere === 0) {
        roamAndInvestigate(world, creator, me.id, { takeTreasure: true });
      } else {
        const unvisitedNb = view.mapRegions.find((r) => r.isReachable && !r.visited);
        const nextReg = unvisitedNb || view.mapRegions.find((r) => r.isReachable);
        if (nextReg) travelRegion(world, creator, me.id, nextReg.id);
        else retreatFromWorld(world, creator, me.id);
      }
      continue;
    }

    // ==================== 分流 2：推理破局劫主 ====================
    if (archId === 'detective_raider') {
      // ① 优先买黑市新情报
      const usefulListing = view.intelMarket.find((m) => m.sellerId !== me.id && !m.boughtByMe && !m.alreadyKnown);
      if (usefulListing) {
        buyWorldIntel(world, me.id, usefulListing.id);
      }
      // ② 识破的暗法则立即启用反制绝招！
      for (const lawId of me.knownDarkLaws) {
        if (!me.brokenWorldLaws.includes(lawId)) breakDarkLaw(world, me.id, lawId);
      }
      // ③ 血量偏低时安全调息（若已识破逆丹毒走戒丹吐纳；未知时也尽量先打探，低于 0.55 再治伤）
      if (me.hpPct < 0.62 && (me.brokenWorldLaws.includes('ni_dan') || (!me.knownDarkLaws.includes('ni_dan') && me.pills > 0 && me.steps >= 4))) {
        takePill(world, creator, me.id);
        continue;
      }
      // ④ 残血且无药、寿元告急时果断止损撤离
      if (me.hpPct < 0.28 && me.pills === 0 && !me.brokenWorldLaws.includes('ni_dan')) {
        retreatFromWorld(world, creator, me.id);
        break;
      }
      // ⑤ 若尚未锁定核心方位，先在本域游历打探或找活 NPC 套话
      const localHeard = me.heardRumors.filter((r) => r.regionId === reg.id).length;
      if (!me.confirmedCoreRegionId && localHeard === 0 && me.steps < 7) {
        roamAndInvestigate(world, creator, me.id, {
          takeTreasure: !me.knownDarkLaws.includes('tan_lan') || me.brokenWorldLaws.includes('tan_lan'),
        });
        continue;
      }
      if ((!me.confirmedCoreRegionId || me.knownDarkLaws.length === 0) && reg.localNpcs.length > 0 && me.steps < 8 && rng() < 0.65) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'talk_npc', npcId: reg.localNpcs[0].id });
        continue;
      }
      // ⑥ 拜入本地安全宗门加速发育
      if (!me.joinedSectId && reg.localSects.length > 0 && me.steps <= 6) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'join_sect', sectId: reg.localSects[0].id });
        continue;
      }
      // ⑦ 闭关修炼至高境（stage >= 4，确保有实力硬撼老祖与界心！）
      const targetStage = me.stepsLeft <= 4 ? 3 : 4;
      if (me.lifeStage < targetStage && me.age < me.maxAge - 32 && me.stepsLeft >= 3) {
        cultivate(world, creator, me.id);
        continue;
      }
      // ⑧ 已锁定核心所在域 → 赶往核心域！
      if (me.confirmedCoreRegionId && reg.id !== me.confirmedCoreRegionId) {
        const hop = nextHopToward(reg.id, me.confirmedCoreRegionId);
        if (hop) {
          travelRegion(world, creator, me.id, hop);
          continue;
        }
      }
      // ⑨ 已抵达核心域：先斩杀镇守老祖拆界心护盾（如血量充裕且战力够），再满血直捣界心！
      if (me.confirmedCoreRegionId && reg.id === me.confirmedCoreRegionId) {
        if (me.hpPct < 0.78 && (me.brokenWorldLaws.includes('ni_dan') || (!me.knownDarkLaws.includes('ni_dan') && me.pills > 0))) {
          takePill(world, creator, me.id);
          continue;
        }
        const coreElder = reg.localNpcs.find((n) => n.isPeakElder);
        if (coreElder && me.hpPct >= 0.80 && me.stepsLeft >= 4 && me.power >= coreElder.power * 0.94) {
          interactSectOrNpc(world, creator, me.id, { subAction: 'fight_npc', npcId: coreElder.id });
          continue;
        }
        assaultWorldCore(world, creator, me.id);
        continue;
      }
      // ⑩ 尚未锁定核心域 → 前往未探访的邻域继续追查
      const unvisited = view.mapRegions.find((r) => r.isReachable && !r.visited);
      if (unvisited) {
        travelRegion(world, creator, me.id, unvisited.id);
      } else {
        roamAndInvestigate(world, creator, me.id, { takeTreasure: false });
      }
      continue;
    }

    // ==================== 分流 3：潜行奇袭刺客 ====================
    if (archId === 'stealth_assassin') {
      const usefulListing = view.intelMarket.find((m) => m.sellerId !== me.id && !m.boughtByMe && !m.alreadyKnown);
      if (usefulListing) buyWorldIntel(world, me.id, usefulListing.id);
      for (const lawId of me.knownDarkLaws) {
        if (!me.brokenWorldLaws.includes(lawId)) breakDarkLaw(world, me.id, lawId);
      }
      // 刺客精于止损：血量过低或寿元危险果断携宝抽身
      if (me.hpPct < 0.42 || (me.stepsLeft <= 2 && me.confirmedCoreRegionId !== reg.id)) {
        retreatFromWorld(world, creator, me.id);
        break;
      }
      if (!me.confirmedCoreRegionId) {
        const localHeard = me.heardRumors.filter((r) => r.regionId === reg.id).length;
        if (localHeard === 0) {
          roamAndInvestigate(world, creator, me.id, { takeTreasure: !me.knownDarkLaws.includes('tan_lan') });
          continue;
        }
        if (reg.localNpcs.length > 0 && rng() < 0.55) {
          interactSectOrNpc(world, creator, me.id, { subAction: 'talk_npc', npcId: reg.localNpcs[0].id });
          continue;
        }
        const unvisited = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
        if (unvisited) travelRegion(world, creator, me.id, unvisited.id);
        continue;
      }
      if (me.lifeStage < 4 && me.stepsLeft >= 4 && me.age < me.maxAge - 30) {
        cultivate(world, creator, me.id);
        continue;
      }
      if (reg.id !== me.confirmedCoreRegionId) {
        const hop = nextHopToward(reg.id, me.confirmedCoreRegionId);
        if (hop) {
          travelRegion(world, creator, me.id, hop);
          continue;
        }
      }
      if (me.hpPct < 0.72 && (me.brokenWorldLaws.includes('ni_dan') || me.pills > 0)) {
        takePill(world, creator, me.id);
        continue;
      }
      assaultWorldCore(world, creator, me.id);
      continue;
    }

    // ==================== 分流 4：无脑莽夫 ====================
    if (archId === 'reckless_raider') {
      // 不买情报、不破暗法则！受伤直接盲吞灵丹（一头扎进逆丹毒！）
      if (me.hpPct < 0.85 && me.pills > 0) {
        takePill(world, creator, me.id);
        continue;
      }
      // 见宗门就莽拜（一头扎进血祭第一宗！）
      if (!me.joinedSectId && reg.localSects.length > 0 && me.steps <= 3) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'join_sect', sectId: reg.localSects[0].id });
        continue;
      }
      // 盲目苦修 2 次（不顾折寿！）
      if (me.lifeStage < 2 && me.steps <= 5) {
        cultivate(world, creator, me.id);
        continue;
      }
      // 见活人就硬砍、见老祖直接怼
      if (reg.localNpcs.length > 0 && rng() < 0.45) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'fight_npc', npcId: reg.localNpcs[0].id });
        continue;
      }
      // 到了疑似或已确认核心域直接低境硬撞界心！
      if (me.confirmedCoreRegionId === reg.id || (me.steps >= 7 && rng() < 0.40)) {
        assaultWorldCore(world, creator, me.id);
        continue;
      }
      const nextReg = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
      if (nextReg) travelRegion(world, creator, me.id, nextReg.id);
      else assaultWorldCore(world, creator, me.id);
      continue;
    }

    // ==================== 分流 5：贪财摸宝客 ====================
    if (archId === 'greedy_looter') {
      // 见宝必贪（狂叠贪欲心魔！），不破暗法则，满身贪魔还妄图抢老祖或强攻界心！
      if (reg.specialtyLeft > 0 && me.steps < 10) {
        roamAndInvestigate(world, creator, me.id, { takeTreasure: true });
        continue;
      }
      if (me.hpPct < 0.72 && me.pills > 0) {
        takePill(world, creator, me.id);
        continue;
      }
      if (me.lifeStage < 3 && me.steps < 9) {
        cultivate(world, creator, me.id);
        continue;
      }
      if (me.confirmedCoreRegionId) {
        if (reg.id !== me.confirmedCoreRegionId) {
          const hop = nextHopToward(reg.id, me.confirmedCoreRegionId);
          if (hop) {
            travelRegion(world, creator, me.id, hop);
            continue;
          }
        } else {
          assaultWorldCore(world, creator, me.id);
          continue;
        }
      }
      if (reg.localNpcs.length > 0 && me.steps >= 8 && rng() < 0.50) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'fight_npc', npcId: reg.localNpcs[0].id });
        continue;
      }
      const nextReg = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
      if (nextReg && me.stepsLeft >= 2) {
        travelRegion(world, creator, me.id, nextReg.id);
      } else {
        assaultWorldCore(world, creator, me.id);
      }
      continue;
    }
  }
}
