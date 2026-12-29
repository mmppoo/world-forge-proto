/**
 * 4×4 活沙盘智能机器人（src/engine/boardBots.js）
 *
 * 1. 5 类真正会走 4×4 迷雾格子的探索者机器人（严格只读 getExplorerBoardView 公开迷雾视图，零作弊！）：
 *    - detective_raider（推理破局劫主）：交叉读四邻感知 + 看白骨灯避坑 + 灵泉/雷池/血祭连锁反炸 + 探识拆假核 + 拔护核老祖再破界心
 *    - stealth_assassin（潜行奇袭刺客）：低耗潜行直扑内格煞气 + 买黑市坐标 + 探识拆假核 + 残血及时撤离止损
 *    - ranger_broker（游侠探图卖坐标）：轻门票扫外圈采宝 + 探出高价值坐标挂黑市卖钱 + 见好就收走边缘撤离
 *    - reckless_raider（无脑莽夫）：无视感知与白骨灯直线硬冲、不探识撞假核、不触发连锁反制、硬怼到底
 *    - greedy_looter（贪财摸宝客）：专追宝光、见诱杀阵必贪狂叠界心杀威、贪心不早撤妄图破核
 * 2. 3 类造物主摆盘与上帝视角干预 AI：
 *    - balanced_bait_creator（均衡连锁钓鱼局）
 *    - turtle_iron_creator（薄投稳守铁壁局）
 *    - greedy_naked_creator（豪赌裸奔无暗法则局）
 */

import {
  BOARD_SIZE,
  DIRS,
  inBounds,
  isEdgeCoord,
  isInnerCoord,
  coordKey,
  parseCoordKey,
  getNeighbors,
} from './boardData.js';
import {
  applyBoardPreset,
  getExplorerBoardView,
  stepBoardTile,
  scoutBoardTile,
  interactTreasureTile,
  triggerTileCounterplay,
  fightTileGuardian,
  attackBoardCore,
  postCoordIntel,
  buyCoordIntel,
  retreatFromBoard,
  creatorGridIntervene,
  resolveBoardTribulation,
} from './boardSim.js';
import { createRng, hashStr } from './yidaoKernel.js';

// =========================================================================
// 一、3 类造物主摆盘与天道干预 AI
// =========================================================================

export const BOARD_CREATOR_STRATEGIES = {
  balanced_bait_creator: {
    id: 'balanced_bait_creator',
    name: '均衡连锁钓鱼局',
    buildOptions(tierId, seed) {
      const investTierId = tierId === 'tier4' ? 'standard' : 'heavy';
      const preset = applyBoardPreset('balanced_bait_board', tierId, investTierId);
      return {
        tierId,
        investTierId,
        grid: preset.grid,
        avatarStyleId: 'iron_array',
        avatarFeintSlot: 1,
        avatarFeintTell: 'heal',
        seed,
      };
    },
    decideIntervention(world) {
      if (world.authorityPoints < 0.5) return null;
      const active = world.explorers.filter((e) => e.status === 'active' && e.pos);
      if (active.length === 0) return null;

      // 1. 优先锁定已踏入内格且威胁高的劫主（推理/刺客优先）
      const innerRaiders = active
        .filter((e) => !e.isRanger && isInnerCoord(e.pos[0], e.pos[1]))
        .sort((a, b) => b.power - a.power);

      if (innerRaiders.length > 0) {
        const tgt = innerRaiders[0];
        // 若对方已站到真核心格或拆了锁链，直接化身亲临截杀！
        const onCore = tgt.pos[0] === world.coreCoord[0] && tgt.pos[1] === world.coreCoord[1];
        if ((onCore || tgt.coreChainBrokenCount >= 1) && world.authorityPoints >= 1.4) {
          return { kind: 'avatar_intercept', targetId: tgt.id };
        }
        // 否则先下真/假预警劫云逼耗精力或劈血
        if (!tgt.pendingTribulation && tgt.tribCount < 2 && (tgt.steps - tgt.lastTribStep >= 3 || tgt.tribCount === 0)) {
          if (world.authorityPoints >= 1.0 && tgt.hpPct <= 0.85) {
            return { kind: 'trib_real', targetId: tgt.id };
          }
          if (world.fakeTribUsed < 2 && world.authorityPoints >= 0.5) {
            return { kind: 'trib_fake', targetId: tgt.id };
          }
        }
      }

      // 2. 给紧邻核心且受伤的护核老祖赐法回血升战力
      if (world.authorityPoints >= 1.0) {
        const [cr, cc] = world.coreCoord;
        for (const nb of getNeighbors(cr, cc)) {
          const nt = world.tiles[nb.r][nb.c];
          if (nt.isGuardianSect && !nt.defeated && nt.blessedCount < 1 && (nt.hpPct < 0.9 || active.some((e) => !e.isRanger))) {
            return { kind: 'bless_guardian', row: nb.r, col: nb.c };
          }
        }
      }

      // 3. 对在外圈势头凶猛的劫主降一道天劫
      const danger = active.find(
        (e) => !e.isRanger && !e.pendingTribulation && e.tribCount < 2 && (e.steps - e.lastTribStep >= 3 || e.tribCount === 0)
      );
      if (danger) {
        if (world.authorityPoints >= 1.0 && danger.steps >= 3) return { kind: 'trib_real', targetId: danger.id };
        if (world.fakeTribUsed < 2 && world.authorityPoints >= 0.5 && danger.steps >= 2) return { kind: 'trib_fake', targetId: danger.id };
      }
      return null;
    },
  },

  turtle_iron_creator: {
    id: 'turtle_iron_creator',
    name: '薄投稳守铁壁局',
    buildOptions(tierId, seed) {
      const investTierId = tierId === 'tier1' ? 'thin' : 'light';
      const preset = applyBoardPreset('turtle_iron_board', tierId, investTierId);
      return {
        tierId,
        investTierId,
        grid: preset.grid,
        avatarStyleId: 'iron_array',
        avatarFeintSlot: 1,
        avatarFeintTell: 'shield',
        seed,
      };
    },
    decideIntervention(world) {
      if (world.authorityPoints < 0.5) return null;
      const active = world.explorers.filter((e) => e.status === 'active' && e.pos);
      if (active.length === 0) return null;

      // 优先给护核老祖赐法叠铁壁
      if (world.authorityPoints >= 1.0) {
        const [cr, cc] = world.coreCoord;
        for (const nb of getNeighbors(cr, cc)) {
          const nt = world.tiles[nb.r][nb.c];
          if (nt.isGuardianSect && !nt.defeated && nt.blessedCount < 1) {
            return { kind: 'bless_guardian', row: nb.r, col: nb.c };
          }
        }
      }

      const threat = active.find((e) => !e.isRanger && isInnerCoord(e.pos[0], e.pos[1]));
      if (threat) {
        if (world.authorityPoints >= 1.4 && threat.guardiansDefeated >= 1) {
          return { kind: 'avatar_intercept', targetId: threat.id };
        }
        if (!threat.pendingTribulation && threat.tribCount < 2 && (threat.steps - threat.lastTribStep >= 3 || threat.tribCount === 0)) {
          if (world.authorityPoints >= 1.0) return { kind: 'trib_real', targetId: threat.id };
          if (world.fakeTribUsed < 2 && world.authorityPoints >= 0.5) return { kind: 'trib_fake', targetId: threat.id };
        }
      }
      return null;
    },
  },

  greedy_naked_creator: {
    id: 'greedy_naked_creator',
    name: '豪赌裸奔无暗法则局',
    buildOptions(tierId, seed) {
      const preset = applyBoardPreset('greedy_naked_board', tierId, 'allin');
      return {
        tierId,
        investTierId: 'allin',
        grid: preset.grid,
        avatarStyleId: 'iron_array',
        avatarFeintSlot: 1,
        avatarFeintTell: 'heal',
        seed,
      };
    },
    decideIntervention(world) {
      // 裸奔豪赌造物主不买暗法则，但在核心濒危时会凭本能赐法或降真劫云挣扎
      if (world.authorityPoints < 1.0) return null;
      const onCore = world.explorers.find(
        (e) => e.status === 'active' && !e.isRanger && e.pos && isInnerCoord(e.pos[0], e.pos[1])
      );
      if (onCore) {
        if (!onCore.pendingTribulation && onCore.tribCount < 1 && world.authorityPoints >= 1.0) {
          return { kind: 'trib_real', targetId: onCore.id };
        }
        if (world.authorityPoints >= 1.4 && onCore.pos[0] === world.coreCoord[0] && onCore.pos[1] === world.coreCoord[1]) {
          return { kind: 'avatar_intercept', targetId: onCore.id };
        }
      }
      return null;
    },
  },
};

export const BOARD_CREATOR_STRATEGY_IDS = Object.keys(BOARD_CREATOR_STRATEGIES);

// =========================================================================
// 二、5 类 4×4 战争迷雾走格子机器人
// =========================================================================

export const BOARD_EXPLORER_ARCHETYPES = {
  detective_raider: {
    id: 'detective_raider',
    name: '推理破局劫主',
    styleId: 'karma_reckon',
    powerMul: 1.08,
    intelligence: 0.88,
    interventions: 3,
  },
  stealth_assassin: {
    id: 'stealth_assassin',
    name: '潜行奇袭刺客',
    styleId: 'space_phantom',
    powerMul: 1.03,
    intelligence: 0.82,
    interventions: 3,
  },
  ranger_broker: {
    id: 'ranger_broker',
    name: '游侠探图卖坐标',
    styleId: 'space_phantom',
    powerMul: 0.88,
    intelligence: 0.72,
    interventions: 2,
    isRanger: true,
  },
  reckless_raider: {
    id: 'reckless_raider',
    name: '无脑莽夫',
    styleId: 'sword_rush',
    powerMul: 0.90,
    intelligence: 0.16,
    interventions: 1,
  },
  greedy_looter: {
    id: 'greedy_looter',
    name: '贪财摸宝客',
    styleId: 'blood_frenzy',
    powerMul: 0.89,
    intelligence: 0.24,
    interventions: 1,
  },
};

export const BOARD_EXPLORER_ARCHETYPE_IDS = Object.keys(BOARD_EXPLORER_ARCHETYPES);

export function buildBoardBotConfig(archetypeId, idx, seed) {
  const arch = BOARD_EXPLORER_ARCHETYPES[archetypeId] || BOARD_EXPLORER_ARCHETYPES.detective_raider;
  return {
    id: `bot-${archetypeId}-${idx}`,
    name: `${arch.name}${idx + 1}`,
    archetype: arch.id,
    isRanger: Boolean(arch.isRanger),
    styleId: arch.styleId,
    powerMul: arch.powerMul,
    intelligence: arch.intelligence,
    interventions: arch.interventions,
  };
}

/** 仅依据迷雾公开视图 `view` 聚合每个未知格的四邻感知信号 */
function gatherUnknownSignals(view) {
  const map = {}; // key -> { r, c, signals: [], hasBone: bool, scouted: bool, boughtIntel: bool, intelTag: string }
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = view.gridView[r][c];
      if (!cell.explored) continue;
      for (const d of DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (!inBounds(nr, nc)) continue;
        const nbCell = view.gridView[nr][nc];
        if (nbCell.explored) continue;
        const k = coordKey(nr, nc);
        if (!map[k]) {
          map[k] = {
            r: nr,
            c: nc,
            coord: k,
            isInner: isInnerCoord(nr, nc),
            isEdge: isEdgeCoord(nr, nc),
            signals: [],
            hasBone: nbCell.hasBoneLantern,
            scouted: nbCell.scouted,
            boughtIntel: Boolean(nbCell.boughtIntel),
            intelTag: nbCell.intelTag || '',
          };
        }
        const sig = cell.neighborSignals?.[d.key];
        if (sig) map[k].signals.push(sig);
      }
    }
  }
  return Object.values(map);
}

/** 游侠自动把高价值已探索/探识坐标挂上黑市 */
function maybePostRangerIntel(world, exp) {
  if (!exp.isRanger || exp.status !== 'active') return;
  const knownKeys = [...exp.explored, ...exp.scouted];
  for (const k of knownKeys) {
    if (exp.postedIntelCoords.includes(k)) continue;
    const [r, c] = parseCoordKey(k);
    const t = world.tiles[r][c];
    if (t.category === 'dark_law' || t.category === 'core') {
      postCoordIntel(world, exp.id, r, c);
    }
  }
}

/** 尝试走回任意已探索的边缘格并撤离 */
function tryRetreatViaExploredEdge(world, creator, exp) {
  const edgeKey = exp.explored.find((k) => {
    const [r, c] = parseCoordKey(k);
    return isEdgeCoord(r, c);
  });
  if (!edgeKey) return false;
  const [er, ec] = parseCoordKey(edgeKey);
  if (!exp.pos || exp.pos[0] !== er || exp.pos[1] !== ec) {
    stepBoardTile(world, creator, exp.id, er, ec);
  }
  if (exp.status === 'active') {
    retreatFromBoard(world, creator, exp.id);
    return true;
  }
  return false;
}

/**
 * 机器人执行一步完整 4×4 迷雾决策（严格只读 getExplorerBoardView，零作弊！）
 */
export function runBoardBotTurn(world, creator, exp, rng) {
  if (exp.status !== 'active' || world.phase === 'plundered' || world.phase === 'extracted') return;

  // 0. 处理待解决天劫预警
  if (exp.pendingTribulation) {
    let choice = 'dodge';
    if (exp.archetype === 'detective_raider') {
      choice = exp.energy >= 5 ? 'dodge' : (rng() < 0.45 ? 'temper' : 'hold');
    } else if (exp.archetype === 'stealth_assassin') {
      choice = exp.energy >= 4 ? 'dodge' : 'hold';
    } else if (exp.archetype === 'ranger_broker') {
      choice = exp.energy >= 3 ? 'dodge' : 'hold';
    } else if (exp.archetype === 'reckless_raider') {
      choice = 'temper'; // 莽夫盲目硬扛真天劫吃重伤
    } else {
      choice = rng() < 0.5 ? 'hold' : 'temper';
    }
    resolveBoardTribulation(world, creator, exp.id, choice);
    return;
  }

  // 1. 处理待选择藏宝秘阁
  if (exp.pendingTreasureCoord) {
    const [tr, tc] = exp.pendingTreasureCoord;
    const view = getExplorerBoardView(world, exp.id);
    const cell = view.gridView[tr][tc];
    const isTrap = cell.synergyIds?.includes('qian_jin_you_sha');
    let choice = 'take';
    if (isTrap && (exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin')) {
      choice = 'refuse'; // 推理/刺客识破千金诱杀阵 -> 空囊破执反削界心！
    } else if (exp.archetype === 'greedy_looter' || exp.archetype === 'ranger_broker') {
      choice = 'take';
    } else if (isTrap && exp.archetype === 'reckless_raider') {
      choice = 'take';
    }
    interactTreasureTile(world, exp.id, tr, tc, choice);
    return;
  }

  // 2. 首次降生：任选 12 个外圈边缘格之一免费踏入
  if (exp.explored.length === 0) {
    const view = getExplorerBoardView(world, exp.id);
    const edges = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!isEdgeCoord(r, c)) continue;
        const cell = view.gridView[r][c];
        // 推理/刺客/游侠避开带白骨残灯的边缘死坑
        const avoidBone = (exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin' || exp.archetype === 'ranger_broker') && cell.hasBoneLantern;
        edges.push({ r, c, score: avoidBone ? -50 : rng() * 10 });
      }
    }
    edges.sort((a, b) => b.score - a.score);
    const pick = edges[0];
    stepBoardTile(world, creator, exp.id, pick.r, pick.c);
    maybePostRangerIntel(world, exp);
    return;
  }

  const view = getExplorerBoardView(world, exp.id);
  const arch = exp.archetype;

  // 3. 聪明角色优先触发任何已探索格上的金色反利用连锁大招！
  if (arch === 'detective_raider' || arch === 'stealth_assassin') {
    for (const k of exp.explored) {
      const [r, c] = parseCoordKey(k);
      const cell = view.gridView[r][c];
      if (cell.counterplays && cell.counterplays.length > 0) {
        stepBoardTile(world, creator, exp.id, r, c);
        if (exp.status === 'active') {
          triggerTileCounterplay(world, creator, exp.id, r, c, cell.counterplays[0].id);
        }
        return;
      }
    }
  }

  // 4. 游侠专职行为：采宝、挂坐标、见好就收走边缘撤离
  if (arch === 'ranger_broker') {
    maybePostRangerIntel(world, exp);
    const hasProfitTarget = exp.bagValueYi >= world.rangerTicketValueYi * 1.35 || exp.intelEarnedYi > 0;
    const lowSafety = exp.energy <= 4 || exp.hpPct <= 0.62 || (hasProfitTarget && exp.steps >= 5);
    if (lowSafety) {
      tryRetreatViaExploredEdge(world, creator, exp);
      return;
    }

    const frontier = gatherUnknownSignals(view);
    if (frontier.length === 0 || exp.energy <= 1) {
      tryRetreatViaExploredEdge(world, creator, exp);
      return;
    }

    // 游侠优先追宝、追灵泉、避白骨灯、略避雷/腥，顺手探识疑似暗法则或内格核心挂黑市
    for (const f of frontier) {
      let s = rng() * 2;
      if (f.hasBone) s -= 40;
      if (f.signals.includes('宝')) s += 30;
      if (f.signals.includes('灵')) s += 16;
      if (f.isEdge) s += 8;
      if (f.signals.includes('腥') || f.signals.includes('雷')) s -= 15;
      if (f.signals.includes('诡') && !f.scouted) s += 6; // 探识卖坐标
      if (f.isInner && f.signals.includes('煞') && !f.scouted) s += 10; // 探识核心卖坐标
      f.score = s;
    }
    frontier.sort((a, b) => b.score - a.score);
    const best = frontier[0];
    // 对危险信号或内格煞气先探识卖情报，不硬踩死！
    if (!best.scouted && (best.signals.includes('诡') || best.signals.includes('腥') || (best.isInner && best.signals.includes('煞'))) && exp.energy >= 3) {
      scoutBoardTile(world, exp.id, best.r, best.c);
      maybePostRangerIntel(world, exp);
      return;
    }
    stepBoardTile(world, creator, exp.id, best.r, best.c);
    maybePostRangerIntel(world, exp);
    return;
  }

  // 5. 检查是否已经踏入真·世界核心
  let exploredCore = null;
  const exploredGuardians = [];
  for (const k of exp.explored) {
    const [r, c] = parseCoordKey(k);
    const cell = view.gridView[r][c];
    if (cell.cardId === 'world_core') exploredCore = [r, c];
    if (cell.category === 'infra' && cell.realmLabel && !cell.defeated) {
      const isChain = cell.synergyIds?.includes('hu_he_suo_lian');
      exploredGuardians.push({ r, c, cell, isChain });
    }
  }

  // 5a. 推理劫主：发现真核心前/后，若已把某个护核老祖反炸削残或血量充足，先拔 1~2 个护核老祖斩锁链！
  if (arch === 'detective_raider') {
    const weakChain = exploredGuardians.find((g) => g.isChain && (g.cell.countered || g.cell.hpPct < 0.85));
    if (weakChain && exp.hpPct >= 0.55) {
      stepBoardTile(world, creator, exp.id, weakChain.r, weakChain.c);
      if (exp.status === 'active') fightTileGuardian(world, creator, exp.id, weakChain.r, weakChain.c);
      return;
    }
    if (exploredCore) {
      // 如果还有存活护核锁链老祖且自己状态良好，先拔 1 个削掉 18% 护盾
      const chainGuard = exploredGuardians.find((g) => g.isChain);
      if (chainGuard && exp.coreChainBrokenCount < 1 && exp.hpPct >= 0.68) {
        stepBoardTile(world, creator, exp.id, chainGuard.r, chainGuard.c);
        if (exp.status === 'active') fightTileGuardian(world, creator, exp.id, chainGuard.r, chainGuard.c);
        return;
      }
      // 血量太残且没拆锁链则果断撤离止损
      if (exp.hpPct < 0.42 && exp.bagValueYi > 0) {
        tryRetreatViaExploredEdge(world, creator, exp);
        return;
      }
      stepBoardTile(world, creator, exp.id, exploredCore[0], exploredCore[1]);
      if (exp.status === 'active') attackBoardCore(world, creator, exp.id);
      return;
    }
  }

  // 5b. 潜行刺客：发现真核心后直接评估胜率——血够直刺，残血立刻撤退止损！
  if (arch === 'stealth_assassin' && exploredCore) {
    if (exp.hpPct < 0.50) {
      tryRetreatViaExploredEdge(world, creator, exp);
      return;
    }
    stepBoardTile(world, creator, exp.id, exploredCore[0], exploredCore[1]);
    if (exp.status === 'active') attackBoardCore(world, creator, exp.id);
    return;
  }

  // 5c. 莽夫与贪财客：发现真核心无脑强攻；莽夫见老祖也必硬怼！
  if ((arch === 'reckless_raider' || arch === 'greedy_looter') && exploredCore) {
    stepBoardTile(world, creator, exp.id, exploredCore[0], exploredCore[1]);
    if (exp.status === 'active') attackBoardCore(world, creator, exp.id);
    return;
  }
  if (arch === 'reckless_raider' && exploredGuardians.length > 0) {
    const g = exploredGuardians[0];
    stepBoardTile(world, creator, exp.id, g.r, g.c);
    if (exp.status === 'active') fightTileGuardian(world, creator, exp.id, g.r, g.c);
    return;
  }

  // 6. 选择下一个未知前沿格（或精力见底时撤离/强攻）
  const frontier = gatherUnknownSignals(view);
  if (frontier.length === 0 || exp.energy <= 0) {
    if (exploredCore) {
      stepBoardTile(world, creator, exp.id, exploredCore[0], exploredCore[1]);
      if (exp.status === 'active') attackBoardCore(world, creator, exp.id);
      return;
    }
    tryRetreatViaExploredEdge(world, creator, exp);
    return;
  }

  // 根据 4 种劫主性格对前沿格评分
  for (const f of frontier) {
    let s = rng() * 2;
    const isKnownRealCore = f.intelTag.includes('真·世界核心');
    const isKnownFakeCore = f.intelTag.includes('假');

    if (arch === 'detective_raider') {
      if (isKnownRealCore) s += 120;
      if (isKnownFakeCore) s -= 100;
      if (f.hasBone) s -= 32;
      if (f.signals.includes('灵') && !exp.hasSpringWater) s += 26;
      if (f.signals.includes('雷')) s += 16; // 找雷池引雷炸剑冢
      if (f.signals.includes('煞') && f.isInner) s += 28;
      if (f.isInner) s += 10;
      if (f.signals.includes('腥')) s -= 24;
      if (f.signals.includes('诡')) s -= 14;
      if (f.signals.includes('宝')) s += 4;
    } else if (arch === 'stealth_assassin') {
      if (isKnownRealCore) s += 130;
      if (isKnownFakeCore) s -= 120;
      if (f.hasBone) s -= 38;
      if (f.signals.includes('煞') && f.isInner) s += 36;
      if (f.isInner) s += 14;
      if (f.signals.includes('灵') && exp.hpPct < 0.78) s += 22;
      if (f.signals.includes('腥') || f.signals.includes('雷') || f.signals.includes('诡')) s -= 28;
      if (f.signals.includes('宝')) s -= 8; // 刺客不贪宝
    } else if (arch === 'reckless_raider') {
      // 莽夫不管信号、不管白骨灯，闭眼直线往内格冲！
      if (f.isInner) s += 25;
      if (f.signals.includes('煞')) s += 8;
    } else if (arch === 'greedy_looter') {
      // 贪财客死追宝光，有宝必冲，没宝才往内格摸
      if (f.signals.includes('宝')) s += 45;
      if (f.isInner) s += 12;
      if (f.signals.includes('灵')) s += 5;
    }
    f.score = s;
  }

  frontier.sort((a, b) => b.score - a.score);
  const pick = frontier[0];

  // 推理与刺客在踏入未知内格「煞」格前，先花 1 精力探识，拆穿假界心反赚战力/看破真界心护阵！
  if (
    (arch === 'detective_raider' || arch === 'stealth_assassin') &&
    !pick.scouted &&
    !pick.boughtIntel &&
    pick.isInner &&
    pick.signals.includes('煞') &&
    exp.energy >= 2
  ) {
    scoutBoardTile(world, exp.id, pick.r, pick.c);
    return;
  }

  // 精力快耗尽且仍未找到真核心，刺客/推理止损撤退
  if ((arch === 'stealth_assassin' || arch === 'detective_raider') && exp.energy <= 1 && exp.hpPct < 0.65 && !pick.intelTag.includes('真·世界核心')) {
    tryRetreatViaExploredEdge(world, creator, exp);
    return;
  }

  stepBoardTile(world, creator, exp.id, pick.r, pick.c);
}

/** 驱动单名探索者完整跑完本轮探索（穿插造物主上帝视角干预） */
export function runBoardExplorerLoop(world, creator, exp, creatorStrat, rng) {
  // 推理/刺客进场优先去黑市买游侠挂出来的坐标情报
  if (exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin') {
    buyCoordIntel(world, exp.id);
    buyCoordIntel(world, exp.id);
  }

  let safety = 36;
  while (exp.status === 'active' && world.phase !== 'plundered' && world.phase !== 'extracted' && safety-- > 0) {
    runBoardBotTurn(world, creator, exp, rng);

    // 造物主在探索者每走 2 步或进入内格时检查是否上帝视角干预
    if (
      exp.status === 'active' &&
      world.phase !== 'plundered' &&
      world.phase !== 'extracted' &&
      (exp.steps % 2 === 0 || (exp.pos && isInnerCoord(exp.pos[0], exp.pos[1])))
    ) {
      const act = creatorStrat.decideIntervention(world);
      if (act) {
        creatorGridIntervene(world, creator, act);
      }
    }
  }

  // 若步数耗尽仍存活，尝试从边缘撤离
  if (exp.status === 'active' && world.phase !== 'plundered' && world.phase !== 'extracted') {
    tryRetreatViaExploredEdge(world, creator, exp);
  }
}
