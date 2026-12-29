/**
 * 4×4 单屏活沙盘全局状态管理（public/js/state.js）
 * 全程相对路径引用 ../../src/engine/...，零 Set，全可 JSON 持久化。
 */

import {
  BOARD_SIZE,
  BOARD_CARDS,
  BOARD_CARD_BY_ID,
  BOARD_PRESETS,
  BOARD_PRESET_IDS,
  WORLD_TIERS,
  INVEST_TIERS,
  resolveTierInvest,
  coordKey,
  isEdgeCoord,
} from '../../src/engine/boardData.js';
import {
  createCreatorProfile,
  cloneBoardGrid,
  applyBoardPreset,
  evaluateBoard,
  createBoardWorld,
  advanceBoardClock,
  enterBoardWorld,
  stepBoardTile,
  postCoordIntel,
} from '../../src/engine/boardSim.js';
import {
  BOARD_CREATOR_STRATEGIES,
  BOARD_EXPLORER_ARCHETYPE_IDS,
  buildBoardBotConfig,
  runBoardBotTurn,
} from '../../src/engine/boardBots.js';
import { COMBAT_STYLES, COMBAT_STYLE_BY_ID } from '../../src/engine/laws.js';
import { createRng } from '../../src/engine/yidaoKernel.js';

const STORAGE_KEY = 'world-forge-board-v4-state';

const DARK_LAW_OMEN_MAP = {
  ni_dan: '丹霞倒悬，坊市隐有焦苦腥风',
  ni_feng: '铅云悬断剑，山巅金铁哀鸣',
  zhe_shou: '田草朝生暮死，光阴流速诡谲',
  xue_ji: '古殿香火极盛，青阶微渗暗红潮气',
  tan_lan: '荒冢宝光冲霄，紫雾缭绕惑心',
  jue_ling: '地脉灵潮忽涨忽退，星光骤明骤暗',
};

/** 严格零泄密：只输出诗意模糊天象，绝不暴露任何暗法则真名与策略名！ */
export function buildBlindWorldOmen(world) {
  const darks = Array.isArray(world.activeDarkLawCards) ? world.activeDarkLawCards : [];
  if (darks.length === 0) {
    return '天光澄澈、宝气冲霄，似是一座灵机丰沛的富庶古界。';
  }
  const picked = darks.slice(0, 2).map((id) => DARK_LAW_OMEN_MAP[id]).filter(Boolean);
  return `${picked.join('；')}。`;
}

/** 生成 2 座自带前人白骨残灯与黑市坐标的域外道主活界，确保降临者随时有局可闯 */
export function buildNpcWorlds() {
  const specs = [
    {
      creatorName: '青冥道主',
      worldName: '青冥劫墟',
      stratId: 'balanced_bait_creator',
      tierId: 'tier2',
      seed: 'npc-world-alpha-v4',
    },
    {
      creatorName: '赤明真君',
      worldName: '赤明药原',
      stratId: 'turtle_iron_creator',
      tierId: 'tier1',
      seed: 'npc-world-beta-v4',
    },
  ];

  const out = [];
  for (const sp of specs) {
    const npcCreator = createCreatorProfile(sp.creatorName);
    const strat = BOARD_CREATOR_STRATEGIES[sp.stratId];
    const opts = strat.buildOptions(sp.tierId, sp.seed);
    // 让预置星图活界呈现各具特色的天象与连锁格局（如青冥劫墟走血祭皇陵+枯荣岁泉）
    if (sp.worldName === '青冥劫墟' && Array.isArray(opts.grid)) {
      for (let r = 0; r < opts.grid.length; r++) {
        for (let c = 0; c < opts.grid[r].length; c++) {
          if (opts.grid[r][c] === 'ni_dan') opts.grid[r][c] = 'xue_ji';
          else if (opts.grid[r][c] === 'tan_lan') opts.grid[r][c] = 'zhe_shou';
        }
      }
    }
    const created = createBoardWorld(npcCreator, { ...opts, worldName: sp.worldName });
    if (!created.ok) continue;
    const w = created.world;
    // 推进至界门洞开
    advanceBoardClock(w, npcCreator, w.sealHours);

    // 预先跑 2 名先驱探索者，留下真实白骨残灯 + 1~2 条游侠黑市坐标（零造假！）
    const rng = createRng(`${sp.seed}|pioneers`);
    const pioneerSpecs = [
      buildBoardBotConfig('reckless_raider', 0, `${sp.seed}|p0`),
      buildBoardBotConfig('ranger_broker', 1, `${sp.seed}|p1`),
    ];
    pioneerSpecs[0].name = '铁剑莽夫';
    pioneerSpecs[1].name = '青衫游侠';

    for (const p of pioneerSpecs) {
      const ent = enterBoardWorld(w, p);
      if (!ent.ok) continue;
      let steps = 8;
      while (ent.explorer.status === 'active' && w.phase === 'open' && steps-- > 0) {
        runBoardBotTurn(w, npcCreator, ent.explorer, rng);
      }
      // 如果游侠探到了非空格还没挂牌，顺手挂 1 条坐标上黑市
      if (ent.explorer.isRanger && ent.explorer.status === 'active' && w.intelMarket.length === 0) {
        for (const k of ent.explorer.explored) {
          const [r, c] = k.split(',').map(Number);
          if (w.tiles[r][c].cardId) {
            postCoordIntel(w, ent.explorer.id, r, c);
            break;
          }
        }
      }
    }

    // 保底：若莽夫碰巧没死，把第一格暗法则或雷池上记 1 盏真实遭遇残灯，确保迷雾玩法一眼可感
    const hasAnyBone = w.tiles.some((row) => row.some((t) => t.bones.length > 0));
    if (!hasAnyBone) {
      const hazard = w.tiles.flat().find((t) => t.category === 'dark_law' || t.cardId === 'fake_core' || t.cardId === 'lei_chi');
      if (hazard) {
        hazard.bones.push({
          explorerId: 'pioneer-0',
          name: '断剑散修',
          cause: '断剑散修误触凶险阵眼陨落于此',
          hour: w.clockHour,
        });
      }
    }

    out.push({ world: w, creator: npcCreator });
  }
  return out;
}

export function createInitialState() {
  const creator = createCreatorProfile('太初造物主');
  const defaultTierId = 'tier2';
  const defaultPresetId = 'balanced_bait_board';
  const presetApplied = applyBoardPreset(defaultPresetId, defaultTierId, 'heavy');
  const defaultStyle = COMBAT_STYLE_BY_ID.iron_array;
  const explorerStyle = COMBAT_STYLE_BY_ID.karma_reckon;

  return {
    theme: 'ink', // 'ink' | 'paper'
    activeRole: 'creator', // 'creator' | 'explorer'
    creator,

    // 造物主摆盘草稿
    draft: {
      tierId: defaultTierId,
      investTierId: presetApplied.investId,
      extraRareBoost: { qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
      presetIdx: 0,
      presetId: defaultPresetId,
      grid: presetApplied.grid,
      deckTab: 'infra', // 'infra' | 'dark_law' | 'core'
      selectedCardId: 'dan_zong',
      selectedCell: null, // [r, c]
      moveSource: null,   // [r, c] 换位起点
      lastSynergyFlash: null,
      avatarStyleId: defaultStyle.id,
      avatarSlots: [...defaultStyle.defaultSlots],
      avatarFeintSlot: defaultStyle.defaultFeintSlot,
      avatarFeintTell: defaultStyle.defaultFeintTell,
      worldSeq: 1,
    },

    // 造物主当前活世界（null 表示摆盘态，非 null 表示守界态）
    creatorWorld: null,
    creatorSelectedCell: null, // [r, c]
    botWaveSeq: 0,

    // 降临者星图 & 当前闯界态
    npcWorlds: buildNpcWorlds(),
    explorer: {
      selectedWorldId: null,
      entryMode: 'raider', // 'raider' | 'ranger'
      activeWorldId: null,
      playerId: null,
      selectedCell: null, // [r, c]
      scoutMode: false,
      lastLog: '任选 4×4 外圈边缘 12 格之一，免费分神踏入翻开首格迷雾！',
      styleId: explorerStyle.id,
      slots: [...explorerStyle.defaultSlots],
      feintSlot: explorerStyle.defaultFeintSlot,
      feintTell: explorerStyle.defaultFeintTell,
    },

    // 轻量抽屉/弹窗状态
    drawer: null, // null | { kind, payload }
    simReport: null,
    liveSimResult: null,
  };
}

let STATE = createInitialState();
const LISTENERS = new Set();

export function getState() {
  return STATE;
}

export function subscribe(fn) {
  LISTENERS.add(fn);
  return () => LISTENERS.delete(fn);
}

export function saveState() {
  try {
    const snap = {
      theme: STATE.theme,
      activeRole: STATE.activeRole,
      creator: STATE.creator,
      draft: STATE.draft,
      creatorWorld: STATE.creatorWorld,
      botWaveSeq: STATE.botWaveSeq,
      npcWorlds: STATE.npcWorlds,
      explorer: STATE.explorer,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
  } catch { /* ignore quota */ }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.creator || !parsed.draft?.grid) return;
    STATE = {
      ...createInitialState(),
      ...parsed,
      drawer: null,
      simReport: STATE.simReport,
      liveSimResult: STATE.liveSimResult,
    };
    document.documentElement.setAttribute('data-theme', STATE.theme || 'ink');
  } catch {
    STATE = createInitialState();
  }
}

export function resetAllState() {
  const prevTheme = STATE.theme;
  const prevSim = STATE.simReport;
  localStorage.removeItem(STORAGE_KEY);
  STATE = createInitialState();
  STATE.theme = prevTheme;
  STATE.simReport = prevSim;
  document.documentElement.setAttribute('data-theme', STATE.theme);
  notify();
}

export function notify(persist = true) {
  if (persist) saveState();
  for (const fn of LISTENERS) fn(STATE);
}

export function toggleTheme() {
  STATE.theme = STATE.theme === 'ink' ? 'paper' : 'ink';
  document.documentElement.setAttribute('data-theme', STATE.theme);
  notify();
}

export function setRole(role) {
  STATE.activeRole = role === 'explorer' ? 'explorer' : 'creator';
  STATE.drawer = null;
  clearToasts();
  notify();
}

export function openDrawer(kind, payload = null) {
  STATE.drawer = { kind, payload };
  clearToasts();
  notify(false);
}

export function closeDrawer() {
  STATE.drawer = null;
  notify(false);
}

/** 汇总诸天星图全部可选活界（造物主亲造活界 + 2 座域外道主活界） */
export function getStarmapEntries() {
  const entries = [];
  if (STATE.creatorWorld && STATE.creatorWorld.phase !== 'extracted' && STATE.creatorWorld.phase !== 'plundered') {
    entries.push({
      id: STATE.creatorWorld.id,
      isOwnWorld: true,
      world: STATE.creatorWorld,
      creator: STATE.creator,
    });
  }
  for (const item of STATE.npcWorlds) {
    if (item.world.phase === 'extracted' || item.world.phase === 'plundered') continue;
    entries.push({
      id: item.world.id,
      isOwnWorld: false,
      world: item.world,
      creator: item.creator,
    });
  }
  return entries;
}

export function findWorldEntryById(worldId) {
  if (STATE.creatorWorld && STATE.creatorWorld.id === worldId) {
    return { id: STATE.creatorWorld.id, isOwnWorld: true, world: STATE.creatorWorld, creator: STATE.creator };
  }
  const npc = STATE.npcWorlds.find((x) => x.world.id === worldId);
  if (npc) return { id: npc.world.id, isOwnWorld: false, world: npc.world, creator: npc.creator };
  return null;
}

export async function loadSimReport() {
  if (STATE.simReport) return STATE.simReport;
  try {
    const url = new URL('../../sim-report.json', import.meta.url);
    const res = await fetch(url);
    if (res.ok) {
      STATE.simReport = await res.json();
      notify(false);
    }
  } catch { /* ignore */ }
  return STATE.simReport;
}

/** 清空残留 Toast */
export function clearToasts() {
  const stack = document.getElementById('toast-stack');
  if (stack) stack.innerHTML = '';
}

/** Toast 轻量浮条（同一时刻只留最新 1 条，绝不遮挡沙盘！） */
export function showToast(msg, duration = 1800) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  stack.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.22s';
    setTimeout(() => el.remove(), 230);
  }, duration);
}

/** 快捷格式化亿数 */
export function fmtYi(val) {
  const n = Number(val) || 0;
  return `${n.toFixed(n >= 10 ? 1 : 2)}亿`;
}

export function fmtYears(years) {
  const y = Number(years) || 0;
  return y >= 10000 ? `${(y / 10000).toFixed(1)}万仙年` : `${Math.round(y)}仙年`;
}

export {
  BOARD_SIZE,
  BOARD_CARDS,
  BOARD_CARD_BY_ID,
  BOARD_PRESETS,
  BOARD_PRESET_IDS,
  WORLD_TIERS,
  INVEST_TIERS,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  resolveTierInvest,
  evaluateBoard,
  cloneBoardGrid,
  applyBoardPreset,
  coordKey,
  isEdgeCoord,
  BOARD_EXPLORER_ARCHETYPE_IDS,
  buildBoardBotConfig,
  runBoardBotTurn,
  createBoardWorld,
  advanceBoardClock,
  enterBoardWorld,
  stepBoardTile,
};
