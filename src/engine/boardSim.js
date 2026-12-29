/**
 * 4×4 单屏活沙盘核心状态机（src/engine/boardSim.js）
 *
 * 核心设计原则：
 * 1. 100% 确定性种子派生（零 Math.random 依赖）、零 Set（纯数组/纯对象，JSON.parse(JSON.stringify) 100% 无损往返）
 * 2. 4×4 摆局连锁造化：手动放/移/撤牌 + 3 套一键预设 + 10 种相邻化学连锁实时生效 + 防死图连通校验
 * 3. 封门发育演化：沙盘宗门/老祖格子按阶段真实破境升级 + 短条《界史快讯》（每条 ≤35 字）
 * 4. 战争迷雾推理偷家：12 个外圈格免费降生、四邻异常感知徽标（零泄密且方位 100% 准确）、白骨残灯、
 *    格内 1 次点击交互（灵泉/秘阁/连锁反炸大招/探识破假核/拔老祖斩护核锁链/游侠黑市/边缘撤离/界心决战）
 * 5. 造物主上帝视角实时干预（真/假预警劫云限流、赐法强老祖、化身亲临该格截杀）
 * 6. 零空气印钞经济闭环 + 司命殿轮回点周上限 440 硬封顶 + 炼界坍缩入《永寂界碑》
 */

import {
  BALANCE,
  COMMON_RESOURCE_KEYS,
  RARE_RESOURCE_KEYS,
  INITIAL_CREATOR_ASSETS,
  DEFAULT_HARVEST_AUTHORITY,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  COMBAT_STYLE_BY_ID,
  addBundles,
  bundleValueYi,
  canAfford,
  formatBundleSummary,
  gainBundle,
  normalizeBundle,
  resolveTierInvest,
  scaleBundle,
  spendBundle,
} from './laws.js';
import {
  BOARD_SIZE,
  BOARD_RULE_VERSION,
  BOARD_CARDS,
  BOARD_CARD_BY_ID,
  DARK_LAW_CARD_IDS,
  GUARDIAN_SECT_CARD_IDS,
  BOARD_SYNERGIES,
  BOARD_SYNERGY_BY_ID,
  BOARD_PRESETS,
  REALM_LADDER_BY_TIER,
  DIRS,
  inBounds,
  isEdgeCoord,
  isInnerCoord,
  coordKey,
  parseCoordKey,
  getNeighbors,
  getBoardCardCost,
} from './boardData.js';
import {
  buildFighterSpec,
  createRng,
  createYidaoSession,
  hashStr,
  runYidaoFight,
} from './yidaoKernel.js';

const MAX_CHRONICLE = 60;
const MAX_ALERTS = 40;
const WORLD_PREFIXES = ['太虚', '青冥', '紫霄', '玄黄', '赤明', '鸿蒙', '沧澜', '玉衡', '幽篁', '扶摇'];
const WORLD_SUFFIXES = ['剑界', '药原', '劫墟', '古界', '道域', '玄天', '灵渊', '仙庭'];

function pushCapped(arr, item, maxLen) {
  arr.push(item);
  if (arr.length > maxLen) arr.splice(0, arr.length - maxLen);
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function arrPushUnique(arr, val) {
  if (!arr.includes(val)) arr.push(val);
}

// =========================================================================
// 一、造物主档案与 4×4 摆盘工具
// =========================================================================

export function createCreatorProfile(name = '无上超脱主', authorityOverride = null) {
  const harvestAuthority = {
    ...DEFAULT_HARVEST_AUTHORITY,
    ...(authorityOverride || {}),
  };
  return {
    name,
    daoFruitLevel: 0,
    daoFruitThicknessTotal: 0,
    title: '超脱 · 0 界道果',
    assets: normalizeBundle(INITIAL_CREATOR_ASSETS),
    harvestAuthority,
    weeklyKarmaHarvested: 0,
    monument: [], // 《永寂界碑》
    stats: {
      created: 0,
      extracted: 0,
      plundered: 0,
      fallenInvaders: 0,
    },
  };
}

export function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => null));
}

export function cloneBoardGrid(grid) {
  const out = createEmptyBoard();
  if (!Array.isArray(grid)) return out;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const id = grid[r]?.[c] || null;
      out[r][c] = id && BOARD_CARD_BY_ID[id] ? id : null;
    }
  }
  return out;
}

export function placeBoardCard(grid, row, col, cardId) {
  if (!inBounds(row, col)) return { ok: false, reason: '坐标超出 4×4 沙盘范围' };
  const next = cloneBoardGrid(grid);
  if (!cardId) {
    next[row][col] = null;
    return { ok: true, grid: next };
  }
  const card = BOARD_CARD_BY_ID[cardId];
  if (!card) return { ok: false, reason: `未知造界牌：${cardId}` };
  if (card.innerOnly && !isInnerCoord(row, col)) {
    return { ok: false, reason: '真·世界核心必须埋在 4×4 内格（第 2~3 行、第 2~3 列）' };
  }
  // 唯一性牌自动迁移旧位置（真核心、假核心、暗法则每张最多 1 张）
  if (card.maxCount === 1 || card.category === 'dark_law') {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (next[r][c] === cardId && !(r === row && c === col)) {
          next[r][c] = null;
        }
      }
    }
  }
  next[row][col] = cardId;
  return { ok: true, grid: next };
}

export function removeBoardCard(grid, row, col) {
  if (!inBounds(row, col)) return { ok: false, reason: '坐标越界' };
  const next = cloneBoardGrid(grid);
  next[row][col] = null;
  return { ok: true, grid: next };
}

export function moveBoardCard(grid, fromR, fromC, toR, toC) {
  if (!inBounds(fromR, fromC) || !inBounds(toR, toC)) return { ok: false, reason: '坐标越界' };
  const next = cloneBoardGrid(grid);
  const srcCard = next[fromR][fromC];
  const dstCard = next[toR][toC];
  if (!srcCard) return { ok: false, reason: '起点格为空灵脉' };
  if (BOARD_CARD_BY_ID[srcCard]?.innerOnly && !isInnerCoord(toR, toC)) {
    return { ok: false, reason: '真·世界核心只能放在内格' };
  }
  if (dstCard && BOARD_CARD_BY_ID[dstCard]?.innerOnly && !isInnerCoord(fromR, fromC)) {
    return { ok: false, reason: '无法把真·世界核心换到外圈边缘格' };
  }
  next[toR][toC] = srcCard;
  next[fromR][fromC] = dstCard;
  return { ok: true, grid: next };
}

/** 一键应用 3 套神局预设，并自动按档位与投入限额裁剪超出槽位的暗法则 */
export function applyBoardPreset(presetId, tierId = 'tier2', investId = null) {
  const preset = BOARD_PRESETS[presetId] || BOARD_PRESETS.balanced_bait_board;
  const effInvest = investId || preset.recommendedInvest || 'standard';
  const tierInvest = resolveTierInvest(tierId, effInvest);
  const grid = cloneBoardGrid(preset.grid);

  // 统计并按优先级保留 allowedDarkLaws 数量的暗法则（优先保留已形成连锁的暗法则）
  const darkCoords = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const id = grid[r][c];
      if (id && BOARD_CARD_BY_ID[id]?.category === 'dark_law') {
        darkCoords.push({ r, c, id });
      }
    }
  }
  if (darkCoords.length > tierInvest.allowedDarkLaws) {
    // 优先裁剪排在后面的暗法则
    const excess = darkCoords.length - tierInvest.allowedDarkLaws;
    for (let i = 0; i < excess; i++) {
      const drop = darkCoords[darkCoords.length - 1 - i];
      grid[drop.r][drop.c] = null;
    }
  }
  return {
    presetId: preset.id,
    presetName: preset.name,
    investId: effInvest,
    grid,
  };
}

// =========================================================================
// 二、10 种相邻化学连锁检测 & 4×4 沙盘评估（含防死图连通校验）
// =========================================================================

function matchSynergyPair(cardA, cardB) {
  const matched = [];
  for (const syn of BOARD_SYNERGIES) {
    if (syn.id === 'hu_he_suo_lian') {
      const isA = cardA === 'world_core' && Boolean(BOARD_CARD_BY_ID[cardB]?.isGuardianSect);
      const isB = cardB === 'world_core' && Boolean(BOARD_CARD_BY_ID[cardA]?.isGuardianSect);
      if (isA || isB) matched.push(syn);
    } else {
      const [p1, p2] = syn.pair;
      if ((cardA === p1 && cardB === p2) || (cardA === p2 && cardB === p1)) {
        matched.push(syn);
      }
    }
  }
  return matched;
}

/** 扫描 4×4 棋盘，检测所有相邻格子化学连锁异变、费用拆账、收益预览与防死图校验 */
export function evaluateBoard(gridInput, tierId = 'tier1', investId = 'standard', extraRareBoost = null) {
  const grid = cloneBoardGrid(gridInput);
  const tierInvest = resolveTierInvest(tierId, investId, extraRareBoost);
  const tier = tierInvest.tier;

  const coreCoords = [];
  const fakeCoreCoords = [];
  const darkLawCoords = [];
  const infraCoords = [];
  const guardianCoords = [];
  const darkLawIdCounts = {};

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const id = grid[r][c];
      if (!id) continue;
      const card = BOARD_CARD_BY_ID[id];
      if (!card) continue;
      if (id === 'world_core') coreCoords.push([r, c]);
      else if (id === 'fake_core') fakeCoreCoords.push([r, c]);
      else if (card.category === 'dark_law') {
        darkLawCoords.push({ r, c, id });
        darkLawIdCounts[id] = (darkLawIdCounts[id] || 0) + 1;
      } else if (card.category === 'infra') {
        infraCoords.push({ r, c, id });
        if (card.isGuardianSect) guardianCoords.push({ r, c, id });
      }
    }
  }

  // 检测全部 10 种四邻化学连锁（遍历每条无向边：右邻、下邻）
  const synergies = [];
  const tileMeta = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({ synergyIds: [], mutatedTitle: null, linkedTo: [] }))
  );

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cA = grid[r][c];
      if (!cA) continue;
      const rightDown = [
        [r, c + 1],
        [r + 1, c],
      ];
      for (const [nr, nc] of rightDown) {
        if (!inBounds(nr, nc)) continue;
        const cB = grid[nr][nc];
        if (!cB) continue;
        const hits = matchSynergyPair(cA, cB);
        for (const syn of hits) {
          let primaryCoord = [r, c];
          let secondaryCoord = [nr, nc];
          if (syn.id === 'hu_he_suo_lian') {
            if (cA === 'world_core') {
              primaryCoord = [nr, nc];
              secondaryCoord = [r, c];
            }
          } else if (syn.mutatedSectCard && cB === syn.mutatedSectCard) {
            primaryCoord = [nr, nc];
            secondaryCoord = [r, c];
          }
          const link = {
            id: syn.id,
            name: syn.name,
            kind: syn.kind,
            from: primaryCoord,
            to: secondaryCoord,
            fromCard: grid[primaryCoord[0]][primaryCoord[1]],
            toCard: grid[secondaryCoord[0]][secondaryCoord[1]],
            mutatedTitle: syn.mutatedTitle || null,
            desc: syn.desc,
            counterplayId: syn.counterplayId || null,
            counterplayName: syn.counterplayName || null,
            counterplayDesc: syn.counterplayDesc || null,
          };
          synergies.push(link);

          const m1 = tileMeta[primaryCoord[0]][primaryCoord[1]];
          const m2 = tileMeta[secondaryCoord[0]][secondaryCoord[1]];
          arrPushUnique(m1.synergyIds, syn.id);
          arrPushUnique(m2.synergyIds, syn.id);
          m1.linkedTo.push({ coord: secondaryCoord, synergyId: syn.id, synergyName: syn.name });
          m2.linkedTo.push({ coord: primaryCoord, synergyId: syn.id, synergyName: syn.name });
          if (syn.mutatedTitle && (!m1.mutatedTitle || syn.kind === 'mutation')) {
            m1.mutatedTitle = syn.mutatedTitle;
          }
        }
      }
    }
  }

  // 防死图校验与基础合法性校验
  const errors = [];
  if (coreCoords.length !== 1) {
    errors.push('沙盘上必须放置且只能放置 1 个「真·世界核心」');
  } else if (!isInnerCoord(coreCoords[0][0], coreCoords[0][1])) {
    errors.push('「真·世界核心」必须埋在 4×4 内格（第 2~3 行、第 2~3 列）');
  }
  if (fakeCoreCoords.length > 1) {
    errors.push('「假·界心幻阵」最多只能放置 1 个');
  }
  if (darkLawCoords.length > tierInvest.allowedDarkLaws) {
    errors.push(`当前档位与投入最多可布设 ${tierInvest.allowedDarkLaws} 张暗法则牌（当前已放 ${darkLawCoords.length} 张）`);
  }
  for (const [id, cnt] of Object.entries(darkLawIdCounts)) {
    if (cnt > 1) errors.push(`暗法则牌「${BOARD_CARD_BY_ID[id].name}」在同一界最多放置 1 张`);
  }

  // 防死图连通性 BFS：从外圈非假核心且非暗法则格出发，沿非纯暗法则格可抵达真核心（或至少存在不穿纯暗法则的连通路径）
  let coreReachable = false;
  if (coreCoords.length === 1) {
    const [cr, cc] = coreCoords[0];
    const coreNeighbors = getNeighbors(cr, cc);
    const hasNonDarkCoreEntry = coreNeighbors.some((nb) => {
      const id = grid[nb.r][nb.c];
      return !id || BOARD_CARD_BY_ID[id]?.category !== 'dark_law';
    });

    const visited = [];
    const queue = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!isEdgeCoord(r, c)) continue;
        const id = grid[r][c];
        if (!id || (BOARD_CARD_BY_ID[id]?.category !== 'dark_law' && id !== 'fake_core')) {
          const k = coordKey(r, c);
          visited.push(k);
          queue.push([r, c]);
        }
      }
    }
    while (queue.length > 0) {
      const [r, c] = queue.shift();
      if (r === cr && c === cc) {
        coreReachable = true;
        break;
      }
      for (const nb of getNeighbors(r, c)) {
        const k = coordKey(nb.r, nb.c);
        if (visited.includes(k)) continue;
        const id = grid[nb.r][nb.c];
        // 允许走空灵脉、基建牌、真核心（不强制绕开暗法则才算连通，但要求至少 1 条非纯暗法则路径）
        if (!id || id === 'world_core' || BOARD_CARD_BY_ID[id]?.category === 'infra') {
          visited.push(k);
          queue.push([nb.r, nb.c]);
        }
      }
    }
    if (!hasNonDarkCoreEntry || !coreReachable) {
      errors.push('防死图拦截：真·世界核心必须至少保留 1 条不经暗法则死堵、连通外圈边缘格的可达路径！');
    }
  }

  // 费用分账：大宗基建牌（0 稀缺） vs 逆天暗法则牌（0 仙晶/0 大宗，纯稀缺） vs 核心底盘催熟池
  let infraCost = normalizeBundle({});
  for (const item of infraCoords) {
    infraCost = addBundles(infraCost, getBoardCardCost(item.id, tier.id));
  }
  let darkLawCostTotal = normalizeBundle({});
  for (const item of darkLawCoords) {
    darkLawCostTotal = addBundles(darkLawCostTotal, getBoardCardCost(item.id, tier.id));
  }
  let fakeCoreCost = normalizeBundle({});
  if (fakeCoreCoords.length === 1) {
    fakeCoreCost = getBoardCardCost('fake_core', tier.id);
  }

  const prizePool = tierInvest.investCost;
  const totalCost = addBundles(addBundles(addBundles(prizePool, infraCost), darkLawCostTotal), fakeCoreCost);

  // 连锁衍生加成统计
  const changShengCount = synergies.filter((s) => s.id === 'chang_sheng_yao_gu').length;
  const ziWeiCount = synergies.filter((s) => s.id === 'zi_wei_tian_chao').length;
  const xueJiCount = synergies.filter((s) => s.id === 'xue_ji_huang_ling').length;
  const guardChainCount = synergies.filter((s) => s.id === 'hu_he_suo_lian').length;

  const sealGrowthBoost = Math.min(0.30, changShengCount * 0.15);
  const yieldSynergyBonus = Math.min(0.16, changShengCount * 0.08);
  const effectiveYieldMult = Number((tierInvest.yieldMult + yieldSynergyBonus).toFixed(3));
  const projectedGuardianPowerMul = Number((tierInvest.nativeGuardianPowerMul * (1 + sealGrowthBoost * 0.5)).toFixed(3));
  const projectedCoreShieldPct = Number(
    Math.min(0.45, guardChainCount * 0.18 + ziWeiCount * 0.16 + xueJiCount * 0.14).toFixed(3)
  );

  const uniqueSynergyIds = [];
  for (const s of synergies) arrPushUnique(uniqueSynergyIds, s.id);

  return {
    valid: errors.length === 0,
    errors,
    coreCoord: coreCoords[0] || null,
    fakeCoreCoord: fakeCoreCoords[0] || null,
    coreReachable,
    tierInvest,
    synergies,
    uniqueSynergyIds,
    tileMeta,
    counts: {
      infra: infraCoords.length,
      guardians: guardianCoords.length,
      darkLaws: darkLawCoords.length,
      fakeCores: fakeCoreCoords.length,
      synergies: synergies.length,
      guardChains: guardChainCount,
    },
    costs: {
      prizePool,
      infraCost,
      darkLawCostTotal,
      fakeCoreCost,
      totalCost,
      prizePoolValueYi: Number(bundleValueYi(prizePool).toFixed(3)),
      infraCostValueYi: Number(bundleValueYi(infraCost).toFixed(3)),
      darkLawCostValueYi: Number(bundleValueYi(darkLawCostTotal).toFixed(3)),
      totalSpentValueYi: Number(bundleValueYi(totalCost).toFixed(3)),
    },
    preview: {
      effectiveYieldMult,
      sealGrowthBoost,
      projectedGuardianPowerMul,
      projectedCoreShieldPct,
      finalRealmLabel: REALM_LADDER_BY_TIER[tier.id][5],
      realmCapLabel: tierInvest.realmCapLabel,
      invaderPowerScale: tierInvest.invaderPowerScale,
    },
  };
}

// =========================================================================
// 三、创建活沙盘世界与封门发育演化
// =========================================================================

export function createBoardWorld(creator, options = {}) {
  const {
    tierId = 'tier2',
    investTierId = 'standard',
    extraRareBoost = null,
    grid: rawGrid = null,
    presetId = null,
    avatarStyleId = 'iron_array',
    avatarSlots = null,
    avatarFeintSlot = 1,
    avatarFeintTell = 'heal',
    seed = 'board-world-v4',
    worldName = null,
  } = options;

  let grid = rawGrid ? cloneBoardGrid(rawGrid) : null;
  if (!grid) {
    const applied = applyBoardPreset(presetId || 'balanced_bait_board', tierId, investTierId);
    grid = applied.grid;
  }

  const evalRes = evaluateBoard(grid, tierId, investTierId, extraRareBoost);
  if (!evalRes.valid) {
    return { ok: false, reason: evalRes.errors.join('；'), evalRes };
  }
  if (!canAfford(creator.assets, evalRes.costs.totalCost)) {
    return { ok: false, reason: '超脱家底不足以开辟此 4×4 沙盘世界' };
  }

  spendBundle(creator.assets, evalRes.costs.totalCost);
  creator.stats.created += 1;

  const rng = createRng(`${seed}|init`);
  const tierInvest = evalRes.tierInvest;
  const tier = tierInvest.tier;
  const ladder = REALM_LADDER_BY_TIER[tier.id];
  const yearsMin = tier.yearsRange[0];
  const yearsMax = tier.yearsRange[1];
  const evolvedYears = Math.round(yearsMin + rng() * (yearsMax - yearsMin));

  const name =
    worldName ||
    `${WORLD_PREFIXES[hashStr(`${seed}|p`) % WORLD_PREFIXES.length]}${WORLD_SUFFIXES[hashStr(`${seed}|s`) % WORLD_SUFFIXES.length]}`;

  // 实例化 4×4 活沙盘格
  const tiles = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
      const cardId = grid[r][c];
      const card = cardId ? BOARD_CARD_BY_ID[cardId] : null;
      const meta = evalRes.tileMeta[r][c];
      const isGuardian = Boolean(card?.isGuardianSect);

      // 计算老祖额外异变战力加成
      let synPowerBonus = 0;
      for (const sid of meta.synergyIds) {
        const syn = BOARD_SYNERGY_BY_ID[sid];
        if (syn?.guardianPowerBonus && isGuardian) synPowerBonus += syn.guardianPowerBonus;
      }

      // 初始（封门 0h）战力仅为最终发育战力的 72%，随封门 5 阶真实攀升！
      const targetPower = isGuardian
        ? Number((tier.baseCreatorPower * 0.88 * evalRes.preview.projectedGuardianPowerMul * (card.basePowerMul || 1) * (1 + synPowerBonus)).toFixed(3))
        : 0;
      const initPower = isGuardian ? Number((targetPower * 0.72).toFixed(3)) : 0;

      return {
        row: r,
        col: c,
        coord: coordKey(r, c),
        cardId,
        baseName: card ? card.name : '空灵脉',
        displayName: meta.mutatedTitle || (card ? card.name : '空灵脉'),
        category: card ? card.category : 'empty',
        isEdge: isEdgeCoord(r, c),
        isInner: isInnerCoord(r, c),
        isGuardianSect: isGuardian,
        lawId: card?.lawId || null,
        styleId: card?.styleId || null,
        battleLawId: card?.battleLawId || null,
        level: isGuardian ? 1 : 0,
        maxLevel: isGuardian ? 6 : 0,
        realmLabel: isGuardian ? ladder[0] : '',
        initPower,
        targetPower,
        power: initPower,
        hpPct: 1.0,
        defeated: false,
        blessedCount: 0,
        triggeredCount: 0,
        countered: false,
        counterplayUsed: false,
        treasureLooted: false,
        scoutedBy: [],
        bones: [], // 白骨残灯列表 [{ explorerId, name, cause, hour }]
        synergyIds: [...meta.synergyIds],
        linkedTo: meta.linkedTo.map((x) => ({ coord: [...x.coord], synergyId: x.synergyId, synergyName: x.synergyName })),
      };
    })
  );

  // 收集本界暗法则遥测
  const activeDarkLawCards = [];
  const activeBattleDarkLaws = [];
  const lawTelemetry = {};
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const id = grid[r][c];
      if (id && BOARD_CARD_BY_ID[id]?.category === 'dark_law') {
        arrPushUnique(activeDarkLawCards, id);
        if (BOARD_CARD_BY_ID[id].battleLawId) arrPushUnique(activeBattleDarkLaws, BOARD_CARD_BY_ID[id].battleLawId);
        lawTelemetry[id] = { triggered: 0, killed: 0, discovered: 0, countered: 0 };
      }
    }
  }

  const prizePoolValueYi = evalRes.costs.prizePoolValueYi;
  const totalSpentValueYi = evalRes.costs.totalSpentValueYi;
  const naturalAuraCapYi = Number((prizePoolValueYi * BALANCE.economy.naturalAuraPoolRatio).toFixed(3));
  const ticketValueYi = Number((prizePoolValueYi * tier.entryTicketRatio).toFixed(3));
  const rangerTicketValueYi = Number((prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(3));

  const style = COMBAT_STYLE_BY_ID[avatarStyleId] || COMBAT_STYLE_BY_ID.iron_array;
  const avatarConfig = {
    styleId: style.id,
    main: style.main,
    slots: Array.isArray(avatarSlots) && avatarSlots.length === 4 ? [...avatarSlots] : [...style.defaultSlots],
    feintSlot: Number.isInteger(avatarFeintSlot) ? avatarFeintSlot : style.defaultFeintSlot,
    feintTell: avatarFeintTell || style.defaultFeintTell,
  };

  // 天道权柄：薄/轻投 2.0，标准 3.0，重注/高档最高 4.0
  const initAuthority = Number(clamp(tierInvest.initAuthority + (tier.tier >= 3 && !tierInvest.isLowInvest ? 0.5 : 0), 2.0, 4.0).toFixed(2));

  const world = {
    id: `bw-${hashStr(seed).toString(16)}`,
    ruleVersion: BOARD_RULE_VERSION,
    seed,
    name,
    creatorName: creator.name,
    tierId: tier.id,
    tierName: tier.name,
    shortTierName: tier.shortName,
    investTierId: tierInvest.investTierId,
    investTierName: tierInvest.investTierName,
    investRatio: tierInvest.investRatio,
    isLowInvest: tierInvest.isLowInvest,
    allowedDarkLaws: tierInvest.allowedDarkLaws,
    yieldMult: evalRes.preview.effectiveYieldMult,
    baseYieldMult: tierInvest.yieldMult,
    sealGrowthBoost: evalRes.preview.sealGrowthBoost,
    nativeGuardianPowerMul: evalRes.preview.projectedGuardianPowerMul,
    realmCapLabel: tierInvest.realmCapLabel,
    invaderPowerScale: tierInvest.invaderPowerScale,
    creatorCorePower: Number((tier.baseCreatorPower * (tierInvest.isLowInvest ? 0.96 : tierInvest.investTierId === 'allin' ? 1.22 : tierInvest.investTierId === 'heavy' ? 1.02 : 1.0)).toFixed(3)),
    eraKarma: tierInvest.eraKarma,
    daoFruitGain: tierInvest.daoFruitGain,
    daoFruitThickness: tierInvest.daoFruitThickness,
    explorerEnergyCap: clamp(tier.explorerEnergy, 12, 16),

    // 三段时钟：封门发育 (sealHours) → 开放抢夺 (openHours - rushHours) → 末劫闭门 (rushHours)
    totalHours: tier.totalHours,
    sealHours: tier.sealHours,
    openHours: tier.openHours,
    rushHours: tier.rushHours,
    openEndHour: tier.totalHours - tier.rushHours,
    clockHour: 0,
    sealStage: 0, // 0 -> 5（共 5 次真实破境突破）
    evolvedYears,
    currentYear: Math.round(evolvedYears * 0.08),
    phase: 'sealed', // sealed | open | rush | extracted | plundered

    // 4×4 活沙盘与连锁
    boardSize: BOARD_SIZE,
    grid,
    tiles,
    coreCoord: [...evalRes.coreCoord],
    fakeCoreCoord: evalRes.fakeCoreCoord ? [...evalRes.fakeCoreCoord] : null,
    synergies: evalRes.synergies,
    uniqueSynergyIds: evalRes.uniqueSynergyIds,
    activeDarkLawCards,
    activeBattleDarkLaws,
    lawTelemetry,

    // 界心护盾动态修正
    coreBonusShieldPct: 0,   // 血祭暗抽等叠加
    coreShieldPenalty: 0,    // 反夺血炉(-25%)、探识破阵(-10%)等削减
    coreGuardWeakenPct: 0,   // 空囊破执(-10%)等削减
    avatarConfig,
    avatarHpPct: 1.0,

    // 造物主实时干预权柄与限流
    authorityPoints: initAuthority,
    authorityMax: 4.0,
    interventionsUsed: 0,
    fakeTribUsed: 0,
    actionSeq: 0,

    // 经济账本（严控零空气印钞）
    prizePool: evalRes.costs.prizePool,
    prizePoolValueYi,
    infraCostValueYi: evalRes.costs.infraCostValueYi,
    darkLawCostValueYi: evalRes.costs.darkLawCostValueYi,
    totalSpentValueYi,
    ticketValueYi,
    rangerTicketValueYi,
    naturalAuraPoolYi: naturalAuraCapYi,
    economyLedger: {
      creatorInvestedYi: prizePoolValueYi,
      creatorBoardCostYi: Number((totalSpentValueYi - prizePoolValueYi).toFixed(3)),
      naturalAuraCapYi,
      naturalAuraPaidYi: 0,
      forfeitedToCreatorYi: 0,
      forfeitedBurnedYi: 0,
      intelTradedYi: 0,
      intelTaxBurnedYi: 0,
      retreatTollBurnedYi: 0,
      explorersTotalPaidYi: 0,
      explorersTotalGotYi: 0,
    },

    // 运行态记录
    chronicle: [], // 短条《界史快讯》（每条 ≤35 字）
    alerts: [],
    explorers: [],
    intelMarket: [],
    result: null,
  };

  addChronicle(world, `「${name}」辟界封门 ${tier.sealHours}h，激活 ${evalRes.synergies.length} 处连锁异变！`);
  return { ok: true, world, evalRes };
}

function addChronicle(world, text) {
  const clean = String(text || '').slice(0, 35);
  pushCapped(world.chronicle, { hour: world.clockHour, year: world.currentYear, text: clean }, MAX_CHRONICLE);
}

/** 封门阶段演进：沙盘上所有宗门/老祖格子真实破境升级！ */
function evolveBoardSealStage(world, newHour) {
  const progress = Math.min(1, newHour / Math.max(0.5, world.sealHours));
  const targetStage = Math.min(5, Math.floor(progress * 5 + 1e-9));
  world.currentYear = Math.round(world.evolvedYears * (0.08 + 0.77 * progress));
  const ladder = REALM_LADDER_BY_TIER[world.tierId] || REALM_LADDER_BY_TIER.tier1;

  while (world.sealStage < targetStage) {
    world.sealStage += 1;
    const stageRatio = world.sealStage / 5;
    let headlineTile = null;

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const t = world.tiles[r][c];
        if (!t.isGuardianSect) continue;
        t.level = Math.min(6, 1 + world.sealStage);
        t.realmLabel = ladder[t.level - 1];
        t.power = Number((t.initPower + (t.targetPower - t.initPower) * stageRatio).toFixed(3));
        if (!headlineTile || t.power > headlineTile.power) headlineTile = t;
      }
    }

    if (headlineTile) {
      const msg = `封门${world.sealStage}阶：${headlineTile.displayName.slice(0, 8)}破境【${headlineTile.realmLabel}】！`;
      addChronicle(world, msg);
    }
  }
}

export function advanceBoardClock(world, creator, deltaHours = 1) {
  if (world.phase === 'extracted' || world.phase === 'plundered') {
    return { ok: true, phase: world.phase, settled: true };
  }
  const prevPhase = world.phase;
  world.clockHour = Math.min(world.totalHours, Number((world.clockHour + deltaHours).toFixed(2)));

  if (prevPhase === 'sealed') {
    evolveBoardSealStage(world, world.clockHour);
  } else {
    const openProgress = clamp((world.clockHour - world.sealHours) / Math.max(0.5, world.openHours), 0, 1);
    world.currentYear = Math.round(world.evolvedYears * (0.85 + 0.15 * openProgress));
  }

  if (world.clockHour >= world.totalHours) {
    return extractBoardWorld(world, creator);
  }

  if (world.clockHour >= world.openEndHour) {
    world.phase = 'rush';
    if (prevPhase !== 'rush') {
      addChronicle(world, `末劫闭门！余 ${world.rushHours}h 只出不进！`);
    }
  } else if (world.clockHour >= world.sealHours) {
    world.phase = 'open';
    if (prevPhase === 'sealed') {
      addChronicle(world, `界门洞开！准入【${world.realmCapLabel}】！`);
    }
  }
  return { ok: true, phase: world.phase, clockHour: world.clockHour, sealStage: world.sealStage };
}

// =========================================================================
// 四、经济闭环工具（自然灵气池 / 阵亡押金 / 轮回点周上限 440）
// =========================================================================

function drawNaturalAura(world, wantedYi) {
  const avail = Math.max(0, world.naturalAuraPoolYi);
  const actual = Number(Math.min(avail, Math.max(0, wantedYi)).toFixed(3));
  world.naturalAuraPoolYi = Number((avail - actual).toFixed(3));
  world.economyLedger.naturalAuraPaidYi = Number((world.economyLedger.naturalAuraPaidYi + actual).toFixed(3));
  return actual;
}

function settleForfeitedDeposit(world, exp) {
  if (exp.depositSettled) return;
  exp.depositSettled = true;
  const toCreator = Number((exp.ticketPaidYi * BALANCE.economy.forfeitedToCreatorRatio).toFixed(3));
  const burned = Number((exp.ticketPaidYi - toCreator).toFixed(3));
  world.economyLedger.forfeitedToCreatorYi = Number((world.economyLedger.forfeitedToCreatorYi + toCreator).toFixed(3));
  world.economyLedger.forfeitedBurnedYi = Number((world.economyLedger.forfeitedBurnedYi + burned).toFixed(3));
}

function harvestEraKarma(creator, rawEraKarma) {
  const cap = Number(creator.harvestAuthority?.weeklyKarmaCap ?? 440);
  const remain = Math.max(0, cap - (creator.weeklyKarmaHarvested || 0));
  const harvestedPoints = Math.max(0, Math.min(remain, Math.round(rawEraKarma)));
  creator.weeklyKarmaHarvested = (creator.weeklyKarmaHarvested || 0) + harvestedPoints;
  creator.assets.reincarnation = (creator.assets.reincarnation || 0) + harvestedPoints;
  return { harvestedPoints, weeklyUsed: creator.weeklyKarmaHarvested, weeklyCap: cap };
}

function killExplorerOnTile(world, exp, row, col, causeText, darkLawId = null) {
  exp.status = 'dead';
  exp.hpPct = 0;
  exp.deathReason = causeText;
  exp.netProfitYi = Number((exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + exp.intelEarnedYi).toFixed(3));
  settleForfeitedDeposit(world, exp);

  if (inBounds(row, col)) {
    const tile = world.tiles[row][col];
    tile.bones.push({
      explorerId: exp.id,
      name: exp.name,
      cause: `${exp.name}${causeText}`,
      hour: world.clockHour,
    });
  }
  if (darkLawId && world.lawTelemetry[darkLawId]) {
    world.lawTelemetry[darkLawId].killed += 1;
  }
  addChronicle(world, `${exp.name}${causeText}，点亮白骨灯！`);
}

// =========================================================================
// 五、四邻异常感知（零泄密且方位 100% 准确）& 探索者战争迷雾视角
// =========================================================================

function getTileSignal(tile) {
  if (!tile || !tile.cardId) return null;
  if (tile.isGuardianSect && tile.defeated) return null;
  if (tile.cardId === 'fake_core' && tile.countered) return null;
  if (tile.cardId === 'bao_ge' && tile.treasureLooted) return null;

  if (tile.cardId === 'ni_dan' || tile.synergyIds.includes('ku_yao_mo_jiao')) return '腥';
  if (tile.cardId === 'lei_chi' || tile.synergyIds.includes('ji_mie_lei_yu')) return '雷';
  if (tile.cardId === 'world_core' || tile.cardId === 'fake_core' || tile.isGuardianSect) return '煞';
  if (tile.cardId === 'bao_ge') return '宝';
  if (tile.category === 'dark_law') return '诡';
  if (tile.cardId === 'ling_quan') return '灵';
  return null;
}

/** 计算指定格的四邻异常感知徽标（仅向探索者暴露方向 + 单字古风信号，绝对零泄密！） */
export function computeNeighborSignals(world, r, c) {
  const signals = { north: null, south: null, west: null, east: null };
  for (const d of DIRS) {
    const nr = r + d.dr;
    const nc = c + d.dc;
    if (!inBounds(nr, nc)) continue;
    signals[d.key] = getTileSignal(world.tiles[nr][nc]);
  }
  return signals;
}

/** 查询探索者在某格上当前可一键点击的金色反利用连锁大招列表 */
export function getAvailableCounterplays(world, exp, r, c) {
  if (!inBounds(r, c)) return [];
  const tile = world.tiles[r][c];
  const out = [];
  if (!exp.explored.includes(coordKey(r, c))) return out;

  // 1. 引雷灌剑冢（在已探索的雷池格，紧邻未击败的剑冢）
  if (tile.cardId === 'lei_chi' && !tile.counterplayUsed) {
    const swordNb = getNeighbors(r, c).find((nb) => {
      const nt = world.tiles[nb.r][nb.c];
      return nt.cardId === 'jian_zhong' && !nt.defeated;
    });
    if (swordNb) {
      out.push({
        id: 'divert_thunder_sword',
        name: '引雷灌剑冢！',
        fromCoord: [r, c],
        targetCoord: [swordNb.r, swordNb.c],
        desc: '双格互爆，炸掉剑狱老祖 45% 气血并缴获残剑神兵（+10% 战力）！',
      });
    }
  }

  // 2. 炼清泉破毒教（在枯药魔教格或其邻格，且携带灵泉清泉水）
  if (exp.hasSpringWater) {
    const candidates = [[r, c], ...getNeighbors(r, c).map((nb) => [nb.r, nb.c])];
    for (const [tr, tc] of candidates) {
      const tt = world.tiles[tr][tc];
      if (tt.cardId === 'dan_zong' && tt.synergyIds.includes('ku_yao_mo_jiao') && !tt.defeated && !tt.countered && exp.explored.includes(coordKey(tr, tc))) {
        out.push({
          id: 'purge_poison_sect',
          name: '炼清泉破毒教！',
          fromCoord: [r, c],
          targetCoord: [tr, tc],
          desc: '以清泉反炼毒粉，一键炸掉枯药魔教 35% 血并永久破除逆丹毒！',
        });
        break;
      }
    }
  }

  // 3. 反夺血炉撞界心（站在血祭格，紧邻古朝构成血祭皇陵）
  if (tile.cardId === 'xue_ji' && tile.synergyIds.includes('xue_ji_huang_ling') && !tile.counterplayUsed) {
    out.push({
      id: 'hijack_blood_furnace',
      name: '反夺血炉撞界心！',
      fromCoord: [r, c],
      targetCoord: [...world.coreCoord],
      desc: '调转皇陵血傀直撞真界心，立碎 25% 界心护盾并获 12% 血傀护盾！',
    });
  }

  // 4. 断绝灵破雷狱（站在绝灵死域格，紧邻雷池构成寂灭雷狱）
  if (tile.cardId === 'jue_ling' && tile.synergyIds.includes('ji_mie_lei_yu') && !tile.counterplayUsed) {
    out.push({
      id: 'sever_void_thunder',
      name: '断绝灵破雷狱！',
      fromCoord: [r, c],
      targetCoord: [r, c],
      desc: '斩断绝灵阵眼，解除寂灭雷狱双格封蓝断盾并反吸 1 点精力！',
    });
  }

  return out;
}

/** 构造探索者严格零泄密的战争迷雾 4×4 棋盘视图 */
export function getExplorerBoardView(world, explorerId) {
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp) return null;

  const gridView = Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
      const k = coordKey(r, c);
      const tile = world.tiles[r][c];
      const isExplored = exp.explored.includes(k);
      const isScouted = exp.scouted.includes(k);
      const boughtIntel = exp.knownCoordIntel.find((x) => x.coord === k) || null;
      const hasBoneLantern = tile.bones.length > 0;
      const boneLanternText = hasBoneLantern ? tile.bones[tile.bones.length - 1].cause : null;

      if (isExplored) {
        return {
          row: r,
          col: c,
          fog: false,
          explored: true,
          scouted: isScouted,
          isEdge: tile.isEdge,
          cardId: tile.cardId,
          displayName: tile.displayName,
          category: tile.category,
          level: tile.level,
          realmLabel: tile.realmLabel,
          power: tile.power,
          hpPct: tile.hpPct,
          defeated: tile.defeated,
          countered: tile.countered,
          treasureLooted: tile.treasureLooted,
          synergyIds: [...tile.synergyIds],
          neighborSignals: computeNeighborSignals(world, r, c),
          counterplays: getAvailableCounterplays(world, exp, r, c),
          hasBoneLantern,
          boneLanternText,
          boneCount: tile.bones.length,
        };
      }

      if (isScouted || boughtIntel) {
        return {
          row: r,
          col: c,
          fog: true,
          explored: false,
          scouted: isScouted,
          boughtIntel: Boolean(boughtIntel),
          intelTag: isScouted
            ? (tile.cardId === 'fake_core' ? '假界心（已拆穿）' : tile.displayName)
            : boughtIntel.label,
          isEdge: tile.isEdge,
          hasBoneLantern,
          boneLanternText,
          boneCount: tile.bones.length,
        };
      }

      // 纯黑雾未探索格：绝对零泄密！只暴露边缘属性 + 白骨残灯（若有人死过）
      return {
        row: r,
        col: c,
        fog: true,
        explored: false,
        scouted: false,
        isEdge: tile.isEdge,
        hasBoneLantern,
        boneLanternText,
        boneCount: tile.bones.length,
      };
    })
  );

  return {
    explorerId: exp.id,
    pos: exp.pos ? [...exp.pos] : null,
    energy: exp.energy,
    hpPct: exp.hpPct,
    lifespan: exp.lifespan,
    power: exp.power,
    hasSpringWater: exp.hasSpringWater,
    bagValueYi: exp.bagValueYi,
    gridView,
  };
}

// =========================================================================
// 六、探索者入界、走格子、连锁反制、探识、秘阁、老祖与界心决战
// =========================================================================

export function enterBoardWorld(world, config = {}) {
  if (world.phase !== 'open') {
    return { ok: false, reason: world.phase === 'sealed' ? '本界尚在封门养界期，暂不放人进场' : '界门已闭，只出不进' };
  }

  const id = config.id || `exp-${world.explorers.length + 1}`;
  if (world.explorers.some((e) => e.id === id)) {
    return { ok: false, reason: '该探索者已在界内' };
  }

  const archetype = config.archetype || 'detective_raider';
  const isRanger = archetype === 'ranger_broker' || Boolean(config.isRanger);
  const ticketPaidYi = isRanger ? world.rangerTicketValueYi : world.ticketValueYi;
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + ticketPaidYi).toFixed(3));

  const style = COMBAT_STYLE_BY_ID[config.styleId] || COMBAT_STYLE_BY_ID.sword_rush;
  const basePower = Number((world.invaderPowerScale * (config.powerMul || 1.0)).toFixed(3));

  const exp = {
    id,
    name: config.name || `域外客${world.explorers.length + 1}`,
    archetype,
    isRanger,
    status: 'active', // active | broke_core | retreated | dead | evacuated
    pos: null,
    energy: world.explorerEnergyCap,
    maxEnergy: world.explorerEnergyCap,
    hpPct: 1.0,
    lifespan: 100,
    power: basePower,
    basePower,
    styleId: style.id,
    main: config.main || style.main,
    slots: Array.isArray(config.slots) && config.slots.length === 4 ? [...config.slots] : [...style.defaultSlots],
    feintSlot: Number.isInteger(config.feintSlot) ? config.feintSlot : style.defaultFeintSlot,
    feintTell: config.feintTell || style.defaultFeintTell,
    intelligence: Number(config.intelligence ?? 0.65),
    interventions: Number(config.interventions ?? 3),

    explored: [],          // ["r,c", ...] 零 Set！
    scouted: [],           // ["r,c", ...]
    knownLaws: [],         // 已识破暗法则牌 ID
    brokenLaws: [],        // 已破律战斗暗法则 ID
    knownCoordIntel: [],   // [{ coord: "r,c", cardId, label }]
    postedIntelCoords: [], // 已挂黑市坐标
    counterplaysDone: [],

    hasSpringWater: false,
    bonusStartShieldPct: 0,
    baitCount: 0,
    guardiansDefeated: 0,
    coreChainBrokenCount: 0,
    steps: 0,
    tribCount: 0,
    lastTribStep: -10,
    pendingTribulation: null,
    pendingTreasureCoord: null,

    ticketPaidYi,
    bagValueYi: 0,
    lootValueYi: 0,
    intelEarnedYi: 0,
    intelSpentYi: 0,
    netProfitYi: Number((-ticketPaidYi).toFixed(3)),
    depositSettled: false,
    deathReason: '',
  };

  world.explorers.push(exp);

  if (Array.isArray(config.entryCoord) && config.entryCoord.length === 2) {
    const stepRes = stepBoardTile(world, null, exp.id, config.entryCoord[0], config.entryCoord[1]);
    return { ok: true, explorer: exp, entryStep: stepRes };
  }
  return { ok: true, explorer: exp };
}

function getActiveExplorer(world, explorerId) {
  const exp = world.explorers.find((e) => e.id === explorerId);
  if (!exp) return { err: '未找到该探索者' };
  if (exp.status !== 'active') return { err: `该探索者已结束探索（${exp.status}）` };
  if (world.phase === 'plundered' || world.phase === 'extracted') return { err: '本界已终结' };
  return { exp };
}

function isAdjacentToExplored(exp, r, c) {
  return getNeighbors(r, c).some((nb) => exp.explored.includes(coordKey(nb.r, nb.c)));
}

/** 探索者走格子（首步任选 12 外圈格免费降生；之后相邻探索耗 1 精力，回已探格 0 精力） */
export function stepBoardTile(world, creator, explorerId, row, col) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  if (!inBounds(row, col)) return { ok: false, reason: '目标坐标越界' };
  if (exp.pendingTribulation) {
    return { ok: false, reason: '头顶劫云未落，须先应对天劫！', pendingTribulation: exp.pendingTribulation };
  }

  const key = coordKey(row, col);
  const tile = world.tiles[row][col];

  // 已探索格自由移步（0 精力）
  if (exp.explored.includes(key)) {
    exp.pos = [row, col];
    return {
      ok: true,
      revisit: true,
      tile: { row, col, cardId: tile.cardId, displayName: tile.displayName },
      neighborSignals: computeNeighborSignals(world, row, col),
      counterplays: getAvailableCounterplays(world, exp, row, col),
    };
  }

  // 首步必须选外圈边缘格且免费降生！
  if (exp.explored.length === 0) {
    if (!isEdgeCoord(row, col)) {
      return { ok: false, reason: '首次降生必须任选 4×4 外圈边缘 12 格之一！' };
    }
  } else {
    if (!isAdjacentToExplored(exp, row, col)) {
      return { ok: false, reason: '只能踏入与已探索区域上下左右相邻的格子！' };
    }
    if (exp.energy < 1) {
      return { ok: false, reason: '行动精力耗尽，请返回边缘撤离或直攻已探明目标！' };
    }
    exp.energy -= 1;
  }

  exp.pos = [row, col];
  exp.explored.push(key);
  exp.steps += 1;

  const events = [];

  // —— 按本格内容即时触发效果 ——
  if (!tile.cardId) {
    // 空灵脉
    const aura = drawNaturalAura(world, world.prizePoolValueYi * 0.004);
    if (aura > 0) {
      exp.bagValueYi = Number((exp.bagValueYi + aura).toFixed(3));
      events.push(`踏入空灵脉，拾得零散灵萃 ${aura.toFixed(3)} 亿。`);
    } else {
      events.push('踏入空灵脉，灵气平稳，借机调息 +5% 气血。');
    }
    exp.hpPct = clamp(Number((exp.hpPct + 0.05).toFixed(3)), 0, 1);
  } else if (tile.cardId === 'ling_quan') {
    exp.hasSpringWater = true;
    if (tile.synergyIds.includes('ku_rong_sui_quan')) {
      // 枯荣岁泉：修为暴涨 1 境但折寿 35 年
      exp.power = Number((exp.power * 1.14).toFixed(3));
      exp.lifespan -= 35;
      tile.triggeredCount += 1;
      events.push('踏入【枯荣岁泉】！修为骤涨一境（战力 +14%），然寿元猛折 35 年，并舀取清泉水！');
      if (exp.lifespan <= 0) {
        killExplorerOnTile(world, exp, row, col, '于枯荣岁泉燃尽寿元坐化', 'zhe_shou');
      }
    } else {
      exp.hpPct = clamp(Number((exp.hpPct + 0.28).toFixed(3)), 0, 1);
      exp.lifespan = Math.min(120, exp.lifespan + 20);
      exp.power = Number((exp.power * 1.05).toFixed(3));
      events.push('饮下【太初灵泉】，回血 28%、延寿 20 年、战力 +5%，并获「清泉水」（可破枯药魔教）！');
    }
  } else if (tile.cardId === 'bao_ge') {
    if (!tile.treasureLooted) {
      exp.pendingTreasureCoord = [row, col];
      const isTrap = tile.synergyIds.includes('qian_jin_you_sha');
      events.push(
        isTrap
          ? '踏入【千金诱杀阵 · 藏宝秘阁】！宝光双倍耀眼却隐含贪雾，可一键选择「拿宝」或「空囊破执」！'
          : '踏入【藏宝秘阁】！奇珍满架，可选择「拿宝」或「留宝不贪」。'
      );
    } else {
      events.push('此座藏宝秘阁已被捷足先登搬空。');
    }
  } else if (tile.cardId === 'lei_chi') {
    tile.triggeredCount += 1;
    const isSilentThunder = tile.synergyIds.includes('ji_mie_lei_yu') && !tile.countered;
    const dmg = isSilentThunder ? 0.18 : 0.10;
    exp.hpPct = Number((exp.hpPct - dmg).toFixed(3));
    if (isSilentThunder && exp.energy > 0) exp.energy -= 1;
    events.push(
      isSilentThunder
        ? '踏入【寂灭雷狱】！封蓝断盾并遭紫霄寂灭雷劈伤 18% 气血！'
        : '踏入【天劫雷池】，挨了一道散雷损 10% 气血！'
    );
    if (exp.hpPct <= 0) {
      killExplorerOnTile(world, exp, row, col, '于天劫雷池遭神雷劈成焦炭');
    }
  } else if (tile.category === 'dark_law') {
    arrPushUnique(exp.knownLaws, tile.cardId);
    if (world.lawTelemetry[tile.cardId]) {
      world.lawTelemetry[tile.cardId].discovered += 1;
      world.lawTelemetry[tile.cardId].triggered += 1;
    }
    tile.triggeredCount += 1;
    const alreadyScouted = exp.scouted.includes(key);

    if (tile.cardId === 'ni_dan') {
      const dmg = alreadyScouted ? 0.06 : (tile.synergyIds.includes('ku_yao_mo_jiao') ? 0.26 : 0.20);
      exp.hpPct = Number((exp.hpPct - dmg).toFixed(3));
      events.push(`踩中暗法则【逆丹毒】！毒瘴蚀体损血 ${Math.round(dmg * 100)}%。`);
      if (exp.hpPct <= 0) killExplorerOnTile(world, exp, row, col, '于此吞丹暴毙', 'ni_dan');
    } else if (tile.cardId === 'ni_feng') {
      const dmg = alreadyScouted ? 0.05 : 0.18;
      exp.hpPct = Number((exp.hpPct - dmg).toFixed(3));
      events.push(`踩中暗法则【逆锋劫】！剑意倒卷斩伤 ${Math.round(dmg * 100)}% 血。`);
      if (exp.hpPct <= 0) killExplorerOnTile(world, exp, row, col, '遭逆锋剑煞反噬身死', 'ni_feng');
    } else if (tile.cardId === 'zhe_shou') {
      const lifeCost = alreadyScouted ? 18 : 42;
      exp.power = Number((exp.power * 1.08).toFixed(3));
      exp.lifespan -= lifeCost;
      events.push(`踩中暗法则【折寿道】！修为暴涨 +8%，然寿元狂折 ${lifeCost} 年！`);
      if (exp.lifespan <= 0) killExplorerOnTile(world, exp, row, col, '贪快破境于此老死', 'zhe_shou');
    } else if (tile.cardId === 'xue_ji') {
      const dmg = alreadyScouted ? 0.05 : 0.16;
      exp.hpPct = Number((exp.hpPct - dmg).toFixed(3));
      world.coreBonusShieldPct = Number(Math.min(0.25, world.coreBonusShieldPct + 0.08).toFixed(3));
      events.push(`踩中【伪道血祭】！暗抽 ${Math.round(dmg * 100)}% 血气喂给界心，已识破血炉阵眼！`);
      if (exp.hpPct <= 0) killExplorerOnTile(world, exp, row, col, '遭伪道血祭抽干精血', 'xue_ji');
    } else if (tile.cardId === 'tan_lan') {
      if (exp.baitCount > 0 && !alreadyScouted) {
        exp.hpPct = Number((exp.hpPct - 0.15).toFixed(3));
        events.push('踩中【贪婪迷雾】！怀中宝气反噬损血 15%！');
        if (exp.hpPct <= 0) killExplorerOnTile(world, exp, row, col, '贪宝过度陷于迷雾身亡', 'tan_lan');
      } else {
        events.push('识破【贪婪迷雾】真容，未贪重宝免遭反噬！');
      }
    } else if (tile.cardId === 'jue_ling') {
      const dmg = alreadyScouted ? 0.04 : 0.12;
      exp.hpPct = Number((exp.hpPct - dmg).toFixed(3));
      if (!alreadyScouted && exp.energy > 0) exp.energy -= 1;
      events.push(`踩中【绝灵死域】！灵力骤抽损血 ${Math.round(dmg * 100)}%！`);
      if (exp.hpPct <= 0) killExplorerOnTile(world, exp, row, col, '灵枯盾碎陨于绝灵死域', 'jue_ling');
    }
  } else if (tile.isGuardianSect) {
    if (!tile.defeated) {
      events.push(`遭遇【${tile.displayName}】（${tile.realmLabel} · 战力 ${tile.power.toFixed(2)}），可绕开或直接拔除老祖！`);
    } else {
      events.push(`【${tile.displayName}】已被拔除，宗门残垣空寂。`);
    }
  } else if (tile.cardId === 'fake_core') {
    if (tile.countered || exp.scouted.includes(key)) {
      events.push('此格为已被拆穿的【假·界心幻阵】，阵眼尽碎安全通过。');
    } else {
      tile.triggeredCount += 1;
      exp.hpPct = Number((exp.hpPct - 0.38).toFixed(3));
      exp.energy = Math.max(0, exp.energy - 2);
      events.push('【中计！假·界心幻阵！】未先探识便硬撞假核，触发剧毒雷爆伏击重创 -38% 血、-2 精力！');
      if (exp.hpPct <= 0) {
        killExplorerOnTile(world, exp, row, col, '莽撞硬撞假界心惨遭雷爆');
      }
    }
  } else if (tile.cardId === 'world_core') {
    events.push('【发现真·世界核心！】界心近在咫尺，可随时发起最终 4 招弈道盘决战抢光造物主催熟池！');
  }

  return {
    ok: true,
    dead: exp.status === 'dead',
    tile: {
      row,
      col,
      cardId: tile.cardId,
      displayName: tile.displayName,
      category: tile.category,
      realmLabel: tile.realmLabel,
      power: tile.power,
      defeated: tile.defeated,
    },
    events,
    neighborSignals: computeNeighborSignals(world, row, col),
    counterplays: exp.status === 'active' ? getAvailableCounterplays(world, exp, row, col) : [],
  };
}

/** 在相邻已探索格花费 1 精力「探识」相邻未探索格（专破假界心、识暗法则、破真核护阵！） */
export function scoutBoardTile(world, explorerId, row, col) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  if (!inBounds(row, col)) return { ok: false, reason: '目标坐标越界' };
  const key = coordKey(row, col);
  if (exp.explored.includes(key)) return { ok: false, reason: '该格已探索，无需探识' };
  if (exp.scouted.includes(key)) return { ok: false, reason: '该格已探识过' };
  if (!isAdjacentToExplored(exp, row, col)) return { ok: false, reason: '只能探识与已探索区域相邻的格子' };
  if (exp.energy < 1) return { ok: false, reason: '精力不足 1 点，无法探识' };

  exp.energy -= 1;
  exp.steps += 1;
  exp.scouted.push(key);
  const tile = world.tiles[row][col];
  arrPushUnique(tile.scoutedBy, exp.id);

  if (tile.cardId === 'fake_core') {
    const firstExpose = !tile.countered;
    tile.countered = true;
    exp.power = Number((exp.power * 1.08).toFixed(3));
    exp.hpPct = clamp(Number((exp.hpPct + 0.15).toFixed(3)), 0, 1);
    if (firstExpose) addChronicle(world, `${exp.name}探识拆穿假界心，倒赚天道灵气！`);
    return {
      ok: true,
      exposedFakeCore: true,
      cardId: 'fake_core',
      message: '【慧眼识假！】探识当场拆穿「假·界心幻阵」，倒吸天道灵气（战力 +8%、回血 15%）！',
    };
  }

  if (tile.cardId === 'world_core') {
    world.coreShieldPenalty = Number(Math.min(0.45, world.coreShieldPenalty + 0.10).toFixed(3));
    return {
      ok: true,
      foundRealCore: true,
      cardId: 'world_core',
      message: '【锁定真界心！】探识看破一层界心护阵，界心开局护盾立减 10%！',
    };
  }

  if (tile.category === 'dark_law') {
    arrPushUnique(exp.knownLaws, tile.cardId);
    if (world.lawTelemetry[tile.cardId]) world.lawTelemetry[tile.cardId].discovered += 1;
    return {
      ok: true,
      foundDarkLaw: true,
      cardId: tile.cardId,
      message: `探识提前识破【${tile.displayName}】，避免贸然踩坑！`,
    };
  }

  return {
    ok: true,
    cardId: tile.cardId,
    displayName: tile.displayName,
    message: `探识看清前格为【${tile.displayName}】。`,
  };
}

/** 藏宝秘阁 1 键交互：take（拿宝） vs refuse（空囊破执不贪） */
export function interactTreasureTile(world, explorerId, row, col, choice = 'take') {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  const tile = world.tiles[row]?.[col];
  if (!tile || tile.cardId !== 'bao_ge') return { ok: false, reason: '该格不是藏宝秘阁' };
  if (!exp.explored.includes(coordKey(row, col))) return { ok: false, reason: '尚未踏入该秘阁' };
  if (tile.treasureLooted) return { ok: false, reason: '该秘阁已处理完毕' };

  tile.treasureLooted = true;
  exp.pendingTreasureCoord = null;
  const isTrap = tile.synergyIds.includes('qian_jin_you_sha');

  if (choice === 'refuse') {
    if (isTrap) {
      arrPushUnique(exp.brokenLaws, 'tan_lan_mi_wu');
      world.coreGuardWeakenPct = Number(Math.min(0.20, world.coreGuardWeakenPct + 0.10).toFixed(3));
      tile.countered = true;
      exp.counterplaysDone.push('empty_pouch_break');
      if (world.lawTelemetry.tan_lan) world.lawTelemetry.tan_lan.countered += 1;
      addChronicle(world, `${exp.name}空囊破执震碎诱杀阵！`);
      return { ok: true, choice: 'refuse', counterTriggered: true, message: '【空囊破执！】忍贪震碎千金诱杀阵，界心守将攻防倒削 10%！' };
    }
    return { ok: true, choice: 'refuse', message: '克制贪念，留宝而去。' };
  }

  // 拿宝：受自然灵气池 12% 硬顶限制，零空气印钞
  const want = world.prizePoolValueYi * (isTrap ? 0.036 : 0.0175);
  const gained = drawNaturalAura(world, want);
  exp.bagValueYi = Number((exp.bagValueYi + gained).toFixed(3));
  const worldHasTanLan = world.activeDarkLawCards.includes('tan_lan');
  if (isTrap || worldHasTanLan) {
    const addBait = isTrap ? 2 : 1;
    exp.baitCount += addBait;
    if (world.lawTelemetry.tan_lan) world.lawTelemetry.tan_lan.triggered += 1;
    return {
      ok: true,
      choice: 'take',
      gainedYi: gained,
      baitAdded: addBait,
      message: `收走秘阁奇珍 ${gained.toFixed(3)} 亿，但贪雾缠身（+${addBait} 诱饵，界心守将杀威大涨）！`,
    };
  }
  return {
    ok: true,
    choice: 'take',
    gainedYi: gained,
    message: `收走秘阁奇珍 ${gained.toFixed(3)} 亿！`,
  };
}

/** 一键触发金色反利用连锁大招（引雷炸剑冢 / 炼清泉破毒教 / 反夺血炉撞界心 / 断绝灵破雷狱） */
export function triggerTileCounterplay(world, creator, explorerId, row, col, counterplayId = null) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  const avail = getAvailableCounterplays(world, exp, row, col);
  const picked = counterplayId ? avail.find((a) => a.id === counterplayId) : avail[0];
  if (!picked) return { ok: false, reason: '本格暂无可触发的反利用连锁大招' };

  const fromTile = world.tiles[picked.fromCoord[0]][picked.fromCoord[1]];
  const targetTile = world.tiles[picked.targetCoord[0]][picked.targetCoord[1]];

  if (picked.id === 'divert_thunder_sword') {
    fromTile.counterplayUsed = true;
    targetTile.hpPct = Number(Math.max(0.25, targetTile.hpPct - 0.45).toFixed(3));
    targetTile.power = Number((targetTile.power * 0.86).toFixed(3));
    targetTile.countered = true;
    exp.power = Number((exp.power * 1.10).toFixed(3));
    exp.counterplaysDone.push('divert_thunder_sword');
    addChronicle(world, `${exp.name}引雷灌剑冢，炸塌剑狱老祖！`);
    return {
      ok: true,
      counterplayId: picked.id,
      targetCoord: picked.targetCoord,
      targetHpPct: targetTile.hpPct,
      message: '【引雷灌剑冢！】双格互爆炸掉剑狱老祖 45% 气血、削弱 14% 战力，并捡走残剑神兵（+10% 战力）！',
    };
  }

  if (picked.id === 'purge_poison_sect') {
    targetTile.hpPct = Number(Math.max(0.25, targetTile.hpPct - 0.35).toFixed(3));
    targetTile.power = Number((targetTile.power * 0.90).toFixed(3));
    targetTile.countered = true;
    arrPushUnique(exp.brokenLaws, 'ni_dan_du');
    if (world.lawTelemetry.ni_dan) world.lawTelemetry.ni_dan.countered += 1;
    exp.counterplaysDone.push('purge_poison_sect');
    addChronicle(world, `${exp.name}炼清泉破毒教，炸伤蚀骨丹尊！`);
    return {
      ok: true,
      counterplayId: picked.id,
      targetCoord: picked.targetCoord,
      targetHpPct: targetTile.hpPct,
      message: '【炼清泉破毒教！】清泉反炼毒粉炸掉枯药魔教 35% 气血，且本局永久免疫并反制逆丹毒！',
    };
  }

  if (picked.id === 'hijack_blood_furnace') {
    fromTile.counterplayUsed = true;
    fromTile.countered = true;
    world.coreShieldPenalty = Number(Math.min(0.45, world.coreShieldPenalty + 0.25).toFixed(3));
    exp.bonusStartShieldPct = Number(Math.min(0.24, exp.bonusStartShieldPct + 0.12).toFixed(3));
    arrPushUnique(exp.brokenLaws, 'wei_dao_zong');
    if (world.lawTelemetry.xue_ji) world.lawTelemetry.xue_ji.countered += 1;
    exp.counterplaysDone.push('hijack_blood_furnace');
    addChronicle(world, `${exp.name}反夺血炉，血傀撞碎界心 25% 盾！`);
    return {
      ok: true,
      counterplayId: picked.id,
      coreShieldPenalty: world.coreShieldPenalty,
      message: '【反夺血炉撞界心！】皇陵血傀调转枪口撞碎界心 25% 护盾，己身另获 12% 血傀护盾！',
    };
  }

  if (picked.id === 'sever_void_thunder') {
    fromTile.counterplayUsed = true;
    fromTile.countered = true;
    for (const nb of getNeighbors(fromTile.row, fromTile.col)) {
      const nt = world.tiles[nb.r][nb.c];
      if (nt.cardId === 'lei_chi') nt.countered = true;
    }
    arrPushUnique(exp.brokenLaws, 'jue_ling_chao');
    if (world.lawTelemetry.jue_ling) world.lawTelemetry.jue_ling.countered += 1;
    exp.energy = Math.min(exp.maxEnergy, exp.energy + 1);
    exp.counterplaysDone.push('sever_void_thunder');
    addChronicle(world, `${exp.name}断绝灵阵眼，破除寂灭雷狱！`);
    return {
      ok: true,
      counterplayId: picked.id,
      message: '【断绝灵破雷狱！】斩断绝灵阵眼解除寂灭雷狱，并反吸 1 点精力！',
    };
  }

  return { ok: false, reason: '未知反制大招' };
}

/** 计算当前真界心的动态护盾与护核锁链数 */
export function getCoreDefenseStatus(world) {
  const [cr, cc] = world.coreCoord;
  let activeGuardChains = 0;
  for (const nb of getNeighbors(cr, cc)) {
    const nt = world.tiles[nb.r][nb.c];
    if (nt.isGuardianSect && !nt.defeated) activeGuardChains += 1;
  }

  let ziWeiShield = 0;
  let xueJiShield = 0;
  for (const syn of world.synergies) {
    const pTile = world.tiles[syn.from[0]][syn.from[1]];
    if (syn.id === 'zi_wei_tian_chao' && !pTile.defeated) ziWeiShield += 0.12;
    if (syn.id === 'xue_ji_huang_ling' && !pTile.defeated) xueJiShield += 0.10;
  }

  // 先把护核/天朝/血祭护盾封顶在 0.45，再实打实扣除「反夺血炉(-25%) / 探识破阵(-10%)」的破盾成果！
  const cappedBase = Math.min(0.45, activeGuardChains * 0.15 + ziWeiShield + xueJiShield + world.coreBonusShieldPct);
  const startShieldPct = Number(clamp(cappedBase - world.coreShieldPenalty, 0, 0.45).toFixed(3));
  const chainDefReduce = Number((activeGuardChains * 0.052).toFixed(3));

  return {
    activeGuardChains,
    startShieldPct,
    chainDefReduce,
    coreShieldPenalty: world.coreShieldPenalty,
    coreGuardWeakenPct: world.coreGuardWeakenPct,
  };
}

function buildExplorerFighterSpec(exp) {
  return buildFighterSpec({
    id: exp.id,
    name: exp.name,
    styleId: exp.styleId,
    main: exp.main,
    slots: exp.slots,
    feintSlot: exp.feintSlot,
    feintTell: exp.feintTell,
    power: exp.power,
    hpPct: clamp(exp.hpPct, 0.10, 1.0),
    interventions: exp.interventions,
    darkLawBreaks: exp.brokenLaws,
    baitCount: exp.baitCount,
    startShieldPct: exp.bonusStartShieldPct,
  });
}

/** 拔除某格本土宗门老祖（支持 4 招弈道盘手打 interactive 或自动结算） */
export function fightTileGuardian(world, creator, explorerId, row, col, opts = {}) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  const tile = world.tiles[row]?.[col];
  if (!tile || !tile.isGuardianSect) return { ok: false, reason: '该格没有本土宗门老祖' };
  if (!exp.explored.includes(coordKey(row, col))) return { ok: false, reason: '需先踏入该格再挑战老祖' };
  if (tile.defeated) return { ok: false, reason: '该格老祖已被拔除' };

  world.actionSeq += 1;
  const specA = buildExplorerFighterSpec(exp);
  const specB = buildFighterSpec({
    id: `guard-${row}-${col}`,
    name: `${tile.displayName}（${tile.realmLabel}）`,
    styleId: tile.styleId || 'iron_array',
    main: tile.lawId || 'array',
    feintSlot: 1,
    feintTell: tile.cardId === 'jian_zhong' ? 'shield' : 'heavy',
    power: tile.power,
    hpPct: clamp(tile.hpPct, 0.15, 1.0),
    interventions: 1,
    isWorldGuard: true,
    startShieldPct: tile.synergyIds.includes('zi_wei_tian_chao') ? 0.14 : 0.06,
  });

  const fightCfg = {
    specA,
    specB,
    seed: `${world.seed}|guard|${row},${col}|${exp.id}|${world.actionSeq}`,
    interactive: Boolean(opts.interactive),
    autoIntelligenceA: exp.intelligence,
    autoIntelligenceB: 0.52,
    darkLaws: world.activeBattleDarkLaws,
    tieBreak: 'defender',
    keepLog: Boolean(opts.keepLog ?? opts.interactive),
  };

  if (opts.interactive) {
    const session = createYidaoSession(fightCfg);
    return {
      ok: true,
      interactive: true,
      session,
      finalize: (fightResult) => applyGuardianFightOutcome(world, exp, tile, fightResult),
    };
  }

  const res = runYidaoFight(fightCfg);
  return applyGuardianFightOutcome(world, exp, tile, res);
}

function applyGuardianFightOutcome(world, exp, tile, fightRes) {
  if (fightRes.winner === 'A') {
    tile.defeated = true;
    tile.hpPct = 0;
    exp.hpPct = clamp(Number((fightRes.A.hpPct + 0.16).toFixed(3)), 0.15, 1.0);
    exp.guardiansDefeated += 1;
    exp.power = Number((exp.power * 1.07).toFixed(3));
    const aura = drawNaturalAura(world, world.prizePoolValueYi * 0.024);
    exp.bagValueYi = Number((exp.bagValueYi + aura).toFixed(3));

    const brokeChain = tile.synergyIds.includes('hu_he_suo_lian');
    if (brokeChain) exp.coreChainBrokenCount += 1;

    addChronicle(world, `${exp.name}拔除${tile.displayName.slice(0, 7)}${brokeChain ? '，斩断护核锁链！' : '！'}`);
    return { ok: true, won: true, brokeChain, auraGainedYi: aura, fight: fightRes };
  }

  // 输给老祖：留下部分战损，探索者陨落点亮白骨灯
  tile.hpPct = clamp(Number(fightRes.B.hpPct.toFixed(3)), 0.20, 1.0);
  killExplorerOnTile(world, exp, tile.row, tile.col, `力战${tile.displayName.slice(0, 6)}不敌陨落`);
  return { ok: true, won: false, fight: fightRes };
}

/** 最终决战真·世界核心（赢则 100% 抢走造物主催熟池全部 9 项资源，多人按 70%/30% 分红） */
export function attackBoardCore(world, creator, explorerId, opts = {}) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  if (exp.isRanger) return { ok: false, reason: '游侠行令不可强攻世界核心，仅可采宝与卖情报！' };
  const coreKey = coordKey(world.coreCoord[0], world.coreCoord[1]);
  if (!exp.explored.includes(coreKey)) return { ok: false, reason: '尚未踏入真·世界核心所在格' };

  world.actionSeq += 1;
  const defStatus = getCoreDefenseStatus(world);
  const specA = buildExplorerFighterSpec(exp);
  const specB = buildFighterSpec({
    id: 'creator-core',
    name: `${world.creatorName} · 界心化身`,
    styleId: world.avatarConfig.styleId,
    main: world.avatarConfig.main,
    slots: world.avatarConfig.slots,
    feintSlot: world.avatarConfig.feintSlot,
    feintTell: world.avatarConfig.feintTell,
    power: Number((world.creatorCorePower * (1 - defStatus.coreGuardWeakenPct * 0.5)).toFixed(3)),
    hpPct: clamp(world.avatarHpPct, 0.20, 1.0),
    interventions: 2,
    isWorldGuard: true,
    startShieldPct: defStatus.startShieldPct,
    takenMod: Number((1 - defStatus.chainDefReduce + defStatus.coreGuardWeakenPct * 0.4).toFixed(3)),
    dmgMod: Number((1 - defStatus.coreGuardWeakenPct * 0.4).toFixed(3)),
  });

  const fightCfg = {
    specA,
    specB,
    seed: `${world.seed}|core|${exp.id}|${world.actionSeq}`,
    interactive: Boolean(opts.interactive),
    autoIntelligenceA: exp.intelligence,
    autoIntelligenceB: 0.62,
    darkLaws: world.activeBattleDarkLaws,
    tieBreak: 'defender',
    keepLog: Boolean(opts.keepLog ?? opts.interactive),
  };

  if (opts.interactive) {
    const session = createYidaoSession(fightCfg);
    return {
      ok: true,
      interactive: true,
      session,
      finalize: (fightResult) => applyCoreFightOutcome(world, creator, exp, fightResult),
    };
  }

  const res = runYidaoFight(fightCfg);
  return applyCoreFightOutcome(world, creator, exp, res);
}

function applyCoreFightOutcome(world, creator, exp, fightRes) {
  if (fightRes.winner === 'A') {
    world.phase = 'plundered';
    world.avatarHpPct = 0;
    exp.status = 'broke_core';

    // 100% 催熟池全部 9 项家当被劫走：若其他探索者曾拔过护核老祖，按 70%/30% 分红；否则独吞 100%！
    const helpers = world.explorers.filter((e) => e.id !== exp.id && e.coreChainBrokenCount > 0);
    const totalHelperChains = helpers.reduce((s, h) => s + h.coreChainBrokenCount, 0);
    const poolYi = world.prizePoolValueYi;
    const breakerShareYi = totalHelperChains > 0 ? Number((poolYi * 0.70).toFixed(3)) : poolYi;
    const helperPoolYi = Number((poolYi - breakerShareYi).toFixed(3));

    const breakerLoot = Number((breakerShareYi + exp.bagValueYi).toFixed(3));
    exp.lootValueYi = breakerLoot;
    exp.netProfitYi = Number((breakerLoot + exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
    world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + breakerLoot + exp.intelEarnedYi).toFixed(3));

    const payouts = [{ explorerId: exp.id, name: exp.name, shareRatio: totalHelperChains > 0 ? 0.70 : 1.0, prizeYi: breakerShareYi }];

    for (const h of helpers) {
      const ratio = (h.coreChainBrokenCount / totalHelperChains) * 0.30;
      const bonusYi = Number((helperPoolYi * (h.coreChainBrokenCount / totalHelperChains)).toFixed(3));
      h.lootValueYi = Number((h.lootValueYi + bonusYi).toFixed(3));
      h.netProfitYi = Number((h.netProfitYi + bonusYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + bonusYi).toFixed(3));
      payouts.push({ explorerId: h.id, name: h.name, shareRatio: Number(ratio.toFixed(3)), prizeYi: bonusYi });
    }

    // 其余在场未死探索者被迫弹出（仅保已入袋自然灵气的 70%，其余随界毁灭）
    for (const other of world.explorers) {
      if (other.status === 'active') {
        other.status = 'evacuated';
        const keep = Number((other.bagValueYi * 0.70).toFixed(3));
        const burned = Number((other.bagValueYi - keep).toFixed(3));
        world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + burned).toFixed(3));
        other.lootValueYi = Number((other.lootValueYi + keep).toFixed(3));
        other.netProfitYi = Number((other.lootValueYi + other.intelEarnedYi - other.ticketPaidYi - other.intelSpentYi).toFixed(3));
        world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + keep + other.intelEarnedYi).toFixed(3));
      }
    }

    const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
    if (creator) {
      creator.assets.xianjing += Math.round(depositCompYi * 1e8);
      creator.stats.plundered += 1;
      creator.stats.fallenInvaders += world.explorers.filter((e) => e.status === 'dead').length;
    }

    const creatorNetProfitYi = Number((depositCompYi - world.totalSpentValueYi).toFixed(3));
    addChronicle(world, `界心崩碎！${exp.name}劫走催熟池 100%！`);
    world.result = {
      outcome: 'plundered',
      breakerId: exp.id,
      breakerName: exp.name,
      stolenBundle: { ...world.prizePool },
      stolenSummary: formatBundleSummary(world.prizePool),
      payouts,
      depositCompYi,
      creatorNetProfitYi,
      creatorGrossReturnYi: depositCompYi,
    };
    return { ok: true, won: true, plundered: true, result: world.result, fight: fightRes };
  }

  // 破核失败：化身留下真实血损（最低保留 25% 血防车轮战秒穿），劫主战死留白骨灯
  world.avatarHpPct = clamp(Number((fightRes.B.hpPct + 0.14).toFixed(3)), 0.25, 1.0);
  killExplorerOnTile(world, exp, world.coreCoord[0], world.coreCoord[1], '强攻真界心惨遭造物主镇杀');
  return { ok: true, won: false, fight: fightRes };
}

// =========================================================================
// 七、游侠黑市坐标情报 & 边缘携宝撤离
// =========================================================================

export function postCoordIntel(world, explorerId, row, col) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  const key = coordKey(row, col);
  if (!exp.explored.includes(key) && !exp.scouted.includes(key)) {
    return { ok: false, reason: '只能挂牌自己已探索或已探识过的格子坐标' };
  }
  if (exp.postedIntelCoords.includes(key)) return { ok: false, reason: '该坐标已在黑市挂牌' };
  const tile = world.tiles[row][col];
  if (!tile.cardId || tile.category === 'empty') return { ok: false, reason: '空灵脉坐标不具黑市交易价值' };

  const priceYi = Number(Math.max(0.04, world.prizePoolValueYi * (tile.category === 'core' ? 0.014 : 0.0095)).toFixed(3));
  const listing = {
    id: `intel-${world.intelMarket.length + 1}`,
    sellerId: exp.id,
    sellerName: exp.name,
    coord: key,
    row,
    col,
    cardId: tile.cardId,
    label: tile.cardId === 'world_core' ? '真·世界核心坐标' : tile.cardId === 'fake_core' ? '假·界心幻阵坐标' : `${tile.displayName}坐标`,
    priceYi,
    buyers: [],
  };
  exp.postedIntelCoords.push(key);
  world.intelMarket.push(listing);
  return { ok: true, listing };
}

export function buyCoordIntel(world, buyerId, listingId = null) {
  const { exp: buyer, err } = getActiveExplorer(world, buyerId);
  if (err) return { ok: false, reason: err };

  const listing = listingId
    ? world.intelMarket.find((l) => l.id === listingId)
    : world.intelMarket.find((l) => l.sellerId !== buyer.id && !l.buyers.includes(buyer.id) && !buyer.explored.includes(l.coord));

  if (!listing) return { ok: false, reason: '暂无可购买的新坐标情报' };
  if (listing.sellerId === buyer.id || listing.buyers.includes(buyer.id)) return { ok: false, reason: '已拥有该坐标情报' };

  const seller = world.explorers.find((e) => e.id === listing.sellerId);
  const price = listing.priceYi;
  const tax = Number((price * BALANCE.economy.intelTaxRatio).toFixed(3));
  const netToSeller = Number((price - tax).toFixed(3));

  listing.buyers.push(buyer.id);
  buyer.intelSpentYi = Number((buyer.intelSpentYi + price).toFixed(3));
  world.economyLedger.explorersTotalPaidYi = Number((world.economyLedger.explorersTotalPaidYi + price).toFixed(3));
  world.economyLedger.intelTradedYi = Number((world.economyLedger.intelTradedYi + price).toFixed(3));
  world.economyLedger.intelTaxBurnedYi = Number((world.economyLedger.intelTaxBurnedYi + tax).toFixed(3));

  if (seller) {
    seller.intelEarnedYi = Number((seller.intelEarnedYi + netToSeller).toFixed(3));
    if (seller.status !== 'active') {
      seller.netProfitYi = Number((seller.netProfitYi + netToSeller).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + netToSeller).toFixed(3));
    }
  }

  buyer.knownCoordIntel.push({ coord: listing.coord, row: listing.row, col: listing.col, cardId: listing.cardId, label: listing.label });
  const tile = world.tiles[listing.row][listing.col];
  if (tile.category === 'dark_law') arrPushUnique(buyer.knownLaws, tile.cardId);
  if (tile.cardId === 'fake_core') arrPushUnique(buyer.scouted, listing.coord);

  return { ok: true, listing, price, tax, netToSeller };
}

/** 从边缘格携宝撤离（扣 15% 过界折损销毁，且若界内活跃护界老祖众多有巡界拦截险） */
export function retreatFromBoard(world, creator, explorerId) {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  if (!exp.pos || !isEdgeCoord(exp.pos[0], exp.pos[1])) {
    return { ok: false, reason: '必须回到 4×4 外圈边缘格才可撕裂界膜携宝撤离！' };
  }

  // 若界内活跃老祖 >= 1 且携带了财宝，检定一次巡界土著拦路（真实风险，不让游侠零风险白嫖）
  let activeGuards = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (world.tiles[r][c].isGuardianSect && !world.tiles[r][c].defeated) activeGuards += 1;
    }
  }
  const rng = createRng(`${world.seed}|retreat|${exp.id}|${exp.steps}`);
  let patrolIntercepted = false;
  const interceptProb = activeGuards >= 2 ? (exp.baitCount > 0 ? 0.52 : 0.40) : (activeGuards === 1 ? 0.24 : 0);
  if (exp.bagValueYi > 0 && rng() < interceptProb) {
    patrolIntercepted = true;
    const hitDmg = exp.isRanger ? 0.44 : 0.24;
    exp.hpPct = Number((exp.hpPct - hitDmg).toFixed(3));
    if (exp.hpPct <= 0 || (exp.isRanger && rng() < 0.44)) {
      killExplorerOnTile(world, exp, exp.pos[0], exp.pos[1], '携宝撤离边缘遭巡界老祖截杀');
      return { ok: true, retreated: false, dead: true, patrolIntercepted: true };
    }
    // 强行突围丢落四成包裹入水槽
    const dropped = Number((exp.bagValueYi * 0.40).toFixed(3));
    exp.bagValueYi = Number((exp.bagValueYi - dropped).toFixed(3));
    world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + dropped).toFixed(3));
  }

  const toll = Number((exp.bagValueYi * BALANCE.economy.retreatTollRatio).toFixed(3));
  const netLoot = Number((exp.bagValueYi - toll).toFixed(3));
  world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + toll).toFixed(3));

  exp.status = 'retreated';
  exp.lootValueYi = netLoot;
  exp.netProfitYi = Number((netLoot + exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
  world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + netLoot + exp.intelEarnedYi).toFixed(3));

  return { ok: true, retreated: true, patrolIntercepted, netLoot, tollBurnedYi: toll, netProfitYi: exp.netProfitYi };
}

// =========================================================================
// 八、造物主天道上帝视角实时干预（真假劫云限流 / 赐法强老祖 / 化身亲临截杀）
// =========================================================================

export function creatorGridIntervene(world, creator, action = {}) {
  if (world.phase !== 'open' && world.phase !== 'rush') {
    return { ok: false, reason: '仅开放期与末劫期可执行天道干预' };
  }
  const { kind, targetId, row, col, interactive = false } = action;

  if (kind === 'trib_real' || kind === 'trib_fake') {
    const isFake = kind === 'trib_fake';
    const exp = world.explorers.find((e) => e.id === targetId && e.status === 'active');
    if (!exp) return { ok: false, reason: '目标探索者不在界内' };
    const cost = isFake ? 0.5 : 1.0;
    if (world.authorityPoints < cost) return { ok: false, reason: '天道权柄不足' };
    if (exp.pendingTribulation) return { ok: false, reason: '目标头顶已有劫云未落' };
    if (exp.tribCount >= 2) return { ok: false, reason: '单名探索者本局最多承受 2 次天劫预警' };
    if (exp.steps - exp.lastTribStep < 3 && exp.tribCount > 0) {
      return { ok: false, reason: '对同一目标降劫须至少间隔 3 步' };
    }
    if (isFake && world.fakeTribUsed >= 2) {
      return { ok: false, reason: '全界假劫云上限为 2 次，已用完' };
    }

    world.authorityPoints = Number((world.authorityPoints - cost).toFixed(2));
    world.interventionsUsed += 1;
    exp.tribCount += 1;
    exp.lastTribStep = exp.steps;
    if (isFake) world.fakeTribUsed += 1;

    exp.pendingTribulation = {
      isFake,
      issuedAtStep: exp.steps,
      coord: exp.pos ? [...exp.pos] : null,
      warningText: '头顶九霄骤聚紫黑劫云，电蛇狂舞！须立刻抉择：避雷 / 停步 / 硬扛淬体！',
    };
    addChronicle(world, `天道向${exp.name}降下${isFake ? '假' : '真'}劫云！`);
    return { ok: true, kind, targetId: exp.id, authorityLeft: world.authorityPoints };
  }

  if (kind === 'bless_guardian') {
    if (!inBounds(row, col)) return { ok: false, reason: '坐标越界' };
    const tile = world.tiles[row][col];
    if (!tile.isGuardianSect || tile.defeated) return { ok: false, reason: '目标格没有存活的护界老祖' };
    if (world.authorityPoints < 1.0) return { ok: false, reason: '天道权柄不足 1.0 点' };
    if (tile.blessedCount >= 2) return { ok: false, reason: '该格老祖已达赐法上限' };

    world.authorityPoints = Number((world.authorityPoints - 1.0).toFixed(2));
    world.interventionsUsed += 1;
    tile.blessedCount += 1;
    tile.power = Number((tile.power * 1.12).toFixed(3));
    tile.hpPct = clamp(Number((tile.hpPct + 0.30).toFixed(3)), 0, 1.0);
    addChronicle(world, `天道赐法${tile.displayName.slice(0, 7)}，战力大涨！`);
    return { ok: true, kind, coord: [row, col], newPower: tile.power, newHpPct: tile.hpPct, authorityLeft: world.authorityPoints };
  }

  if (kind === 'avatar_intercept') {
    const exp = world.explorers.find((e) => e.id === targetId && e.status === 'active');
    if (!exp || !exp.pos) return { ok: false, reason: '目标探索者未在棋盘上' };
    if (world.authorityPoints < 1.4) return { ok: false, reason: '天道权柄不足 1.4 点' };

    world.authorityPoints = Number((world.authorityPoints - 1.4).toFixed(2));
    world.interventionsUsed += 1;
    world.actionSeq += 1;

    const specA = buildExplorerFighterSpec(exp);
    const specB = buildFighterSpec({
      id: 'creator-intercept',
      name: `${world.creatorName} · 巡天化身`,
      styleId: world.avatarConfig.styleId,
      main: world.avatarConfig.main,
      slots: world.avatarConfig.slots,
      feintSlot: world.avatarConfig.feintSlot,
      feintTell: world.avatarConfig.feintTell,
      power: Number((world.creatorCorePower * 0.86).toFixed(3)),
      hpPct: clamp(world.avatarHpPct, 0.35, 1.0),
      interventions: 1,
      isWorldGuard: true,
    });

    const fightCfg = {
      specA,
      specB,
      seed: `${world.seed}|intercept|${exp.id}|${world.actionSeq}`,
      interactive: Boolean(interactive),
      autoIntelligenceA: exp.intelligence,
      autoIntelligenceB: 0.62,
      darkLaws: world.activeBattleDarkLaws,
      tieBreak: 'defender',
      keepLog: Boolean(interactive),
    };

    if (interactive) {
      const session = createYidaoSession(fightCfg);
      return {
        ok: true,
        interactive: true,
        session,
        finalize: (fightRes) => applyInterceptOutcome(world, exp, fightRes),
      };
    }

    const res = runYidaoFight(fightCfg);
    return applyInterceptOutcome(world, exp, res);
  }

  return { ok: false, reason: `未知天道干预指令：${kind}` };
}

function applyInterceptOutcome(world, exp, fightRes) {
  if (fightRes.winner === 'B') {
    killExplorerOnTile(world, exp, exp.pos[0], exp.pos[1], '遭造物主化身亲临当场镇杀');
    return { ok: true, kind: 'avatar_intercept', killed: true, fight: fightRes };
  }
  // 探索者击退巡天化身：化身损耗一部分护体、探索者消耗气血继续前行
  exp.hpPct = clamp(Number(fightRes.A.hpPct.toFixed(3)), 0.15, 1.0);
  world.avatarHpPct = clamp(Number((world.avatarHpPct - 0.12).toFixed(3)), 0.45, 1.0);
  addChronicle(world, `${exp.name}竟击退造物主巡天化身！`);
  return { ok: true, kind: 'avatar_intercept', killed: false, fight: fightRes };
}

/** 探索者拆解真/假预警劫云：dodge（避雷耗精力） / hold（停步硬撑减伤） / temper（硬扛淬体赌假劫云！） */
export function resolveBoardTribulation(world, creator, explorerId, choice = 'dodge') {
  const { exp, err } = getActiveExplorer(world, explorerId);
  if (err) return { ok: false, reason: err };
  const trib = exp.pendingTribulation;
  if (!trib) return { ok: false, reason: '当前没有待处理的天劫' };
  exp.pendingTribulation = null;

  if (choice === 'dodge' && exp.energy < 2) {
    return { ok: false, reason: '精力不足 2 点，无法御风避雷（可改选停步结印或硬扛淬体）' };
  }
  if (choice === 'hold' && exp.energy < 1) {
    return { ok: false, reason: '精力已空，无法停步结印（只得咬牙硬扛淬体）' };
  }
  const [r, c] = exp.pos || [0, 0];
  if (trib.isFake) {
    if (choice === 'temper') {
      exp.power = Number((exp.power * 1.08).toFixed(3));
      exp.hpPct = clamp(Number((exp.hpPct + 0.10).toFixed(3)), 0, 1.0);
      return { ok: true, wasFake: true, bonus: true, message: '【识破假劫云！】硬扛无伤反借灵压淬体（战力 +8%、回血 10%）！' };
    }
    if (choice === 'dodge') {
      exp.energy = Math.max(0, exp.energy - 2);
      return { ok: true, wasFake: true, fooled: true, message: '上当了！白花 2 点精力狼狈闪避，头顶竟是虚张声势的假劫云！' };
    }
    exp.energy = Math.max(0, exp.energy - 1);
    return { ok: true, wasFake: true, fooled: true, message: '原地停步戒备耗去 1 点精力，虚惊一场！' };
  }

  // 真天劫
  if (choice === 'dodge') {
    exp.energy = Math.max(0, exp.energy - 2);
    exp.hpPct = Number((exp.hpPct - 0.08).toFixed(3));
    if (exp.hpPct <= 0) killExplorerOnTile(world, exp, r, c, '避雷不及遭天劫劈死');
    return { ok: true, wasFake: false, dead: exp.status === 'dead', message: '急耗 2 点精力御风避雷，仅擦伤 8% 气血！' };
  }
  if (choice === 'hold') {
    exp.energy = Math.max(0, exp.energy - 1);
    exp.hpPct = Number((exp.hpPct - 0.22).toFixed(3));
    if (exp.hpPct <= 0) killExplorerOnTile(world, exp, r, c, '停步硬接真天劫身死道消');
    return { ok: true, wasFake: false, dead: exp.status === 'dead', message: '原地结印硬接真天劫，损血 22%、耗 1 精力。' };
  }
  // temper 硬扛真劫云：重创！
  exp.hpPct = Number((exp.hpPct - 0.42).toFixed(3));
  if (exp.hpPct <= 0) killExplorerOnTile(world, exp, r, c, '误把真天劫当假云硬扛成灰');
  return { ok: true, wasFake: false, heavyHit: true, dead: exp.status === 'dead', message: '赌错了！实打实的九霄神雷劈落，惨遭重创 -42% 气血！' };
}

// =========================================================================
// 九、炼界萃取坍缩结算（超脱道位跃迁 + 轮回点周上限 440 + 《永寂界碑》）
// =========================================================================

export function extractBoardWorld(world, creator) {
  if (world.phase === 'plundered' || world.phase === 'extracted') {
    return { ok: true, phase: world.phase, result: world.result };
  }
  world.phase = 'extracted';
  world.clockHour = world.totalHours;

  // 仍在界内未撤离的探索者按倒计时强制弹出（保住 65% 自然灵气，35% 随界崩毁入水槽）
  for (const exp of world.explorers) {
    if (exp.status === 'active') {
      exp.status = 'evacuated';
      const keep = Number((exp.bagValueYi * 0.65).toFixed(3));
      const burned = Number((exp.bagValueYi - keep).toFixed(3));
      world.economyLedger.retreatTollBurnedYi = Number((world.economyLedger.retreatTollBurnedYi + burned).toFixed(3));
      exp.lootValueYi = keep;
      exp.netProfitYi = Number((keep + exp.intelEarnedYi - exp.ticketPaidYi - exp.intelSpentYi).toFixed(3));
      world.economyLedger.explorersTotalGotYi = Number((world.economyLedger.explorersTotalGotYi + keep + exp.intelEarnedYi).toFixed(3));
    }
  }

  const returnBundle = scaleBundle(world.prizePool, world.yieldMult);
  // 铁律：轮回点本金 1.0x 原额返还，新增轮回点严格走司命殿周上限 440 硬封顶！
  returnBundle.reincarnation = world.prizePool.reincarnation || 0;
  gainBundle(creator.assets, returnBundle);

  const karmaRes = harvestEraKarma(creator, world.eraKarma);
  const depositCompYi = world.economyLedger.forfeitedToCreatorYi;
  creator.assets.xianjing += Math.round(depositCompYi * 1e8);

  creator.daoFruitLevel += world.daoFruitGain;
  creator.daoFruitThicknessTotal = Number((creator.daoFruitThicknessTotal + world.daoFruitThickness).toFixed(2));
  creator.title = `超脱 · ${creator.daoFruitLevel} 界道果`;
  creator.stats.extracted += 1;

  const fallen = world.explorers.filter((e) => e.status === 'dead');
  creator.stats.fallenInvaders += fallen.length;

  const grossReturnYi = Number((bundleValueYi(returnBundle) + depositCompYi + karmaRes.harvestedPoints * 0.012).toFixed(3));
  const netProfitYi = Number((grossReturnYi - world.totalSpentValueYi).toFixed(3));

  const monumentEntry = {
    worldId: world.id,
    worldName: world.name,
    tierName: world.tierName,
    investTierName: world.investTierName,
    evolvedYears: world.evolvedYears,
    synergyCount: world.synergies.length,
    fallenCount: fallen.length,
    daoFruitAfter: creator.daoFruitLevel,
    daoFruitGain: world.daoFruitGain,
    netProfitYi,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    inscription: `「${world.name}」历 ${world.evolvedYears.toLocaleString()} 仙年，立 ${world.synergies.length} 处连锁、坑杀 ${fallen.length} 敌，坍缩凝就第 ${creator.daoFruitLevel} 界道果！`,
  };
  creator.monument.push(monumentEntry);
  addChronicle(world, `炼界大成！凝第 ${creator.daoFruitLevel} 界道果！`);

  world.result = {
    outcome: 'extracted',
    creatorNetProfitYi: netProfitYi,
    creatorGrossReturnYi: grossReturnYi,
    returnBundle,
    returnSummary: formatBundleSummary(returnBundle),
    depositCompYi,
    eraKarma: world.eraKarma,
    karmaPointsHarvested: karmaRes.harvestedPoints,
    daoFruitLevel: creator.daoFruitLevel,
    daoFruitGain: world.daoFruitGain,
    monumentEntry,
  };
  return { ok: true, phase: 'extracted', result: world.result };
}
