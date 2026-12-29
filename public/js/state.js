/**
 * 《这仙我修定了》造世界 · 演化模拟器全局状态中心（public/js/state.js）
 *
 * 严格零 Set、100% JSON 可序列化、严格相对路径、严格硬拦截暗法则上限、
 * 预置 2 座 (+1 备用) 完整未消耗奇遇与老祖的域外活界，绝不泄密。
 */

import {
  gainBundle,
} from '../../src/engine/laws.js';
import {
  WORLD_TIERS,
  INVEST_TIERS,
  WORLD_ECOLOGIES,
  WORLD_DARK_LAWS,
  WORLD_DARK_LAW_BY_ID,
  REGIONS,
  REGION_BY_ID,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  resolveTierInvest,
  previewWorldCreationCost,
} from '../../src/engine/worldConfig.js';
import {
  createCreatorProfile,
  createSimWorld,
  advanceWorldClock,
  extractWorld,
} from '../../src/engine/worldSimCore.js';
import {
  enterWorldAsInvader,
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
} from '../../src/engine/invaderLife.js';
import {
  SIM_EXPLORER_ARCHETYPE_IDS,
  buildSimBotConfig,
} from '../../src/engine/simBots.js';
import { createRng, hashStr } from '../../src/engine/yidaoKernel.js';

const STORAGE_KEY = 'wd_world_sim_v5_state';

export const UI_THEMES = Object.freeze([
  { id: 'a', name: '玄金', desc: '玄金 · 深墨古金' },
  { id: 'b', name: '宣纸', desc: '宣纸 · 檀木素卷' },
  { id: 'c', name: '青铜', desc: '青铜 · 玉简琥珀' },
]);

const RANDOM_WORLD_NAMES = [
  '太虚古界', '青冥道域', '紫霄仙庭', '玄黄灵原', '赤明劫墟',
  '鸿蒙大界', '沧澜山河', '玉衡玄天', '幽篁灵界', '扶摇古域',
  '昆仑道界', '九霄荒域', '归墟仙原', '太初灵墟',
];

const listeners = new Set();

function buildFreshForeignWorlds() {
  const specs = [
    {
      name: '青冥古界',
      creatorName: '青冥道主',
      tierId: 'tier1',
      investTierId: 'heavy',
      ecologyId: 'ancient_ruins',
      coreRegionId: 'jinyuan',
      darkLaws: ['ni_dan', 'xue_ji'],
      avatarStyleId: 'iron_array',
      avatarFeintSlot: 1,
      avatarFeintTell: 'heal',
      seed: 'foreign-qingming-v5',
    },
    {
      name: '赤明血域',
      creatorName: '赤明魔尊',
      tierId: 'tier2',
      investTierId: 'standard',
      ecologyId: 'demonic_rise',
      coreRegionId: 'ximo',
      darkLaws: ['ni_feng', 'zhe_shou', 'tan_lan'],
      avatarStyleId: 'blood_frenzy',
      avatarFeintSlot: 1,
      avatarFeintTell: 'shield',
      seed: 'foreign-chiming-v5',
    },
    {
      name: '沧澜剑原',
      creatorName: '沧澜剑主',
      tierId: 'tier1',
      investTierId: 'standard',
      ecologyId: 'sword_flourish',
      coreRegionId: 'beijing',
      darkLaws: ['jue_ling', 'ni_feng'],
      avatarStyleId: 'sword_rush',
      avatarFeintSlot: 1,
      avatarFeintTell: 'shield',
      seed: 'foreign-canglan-v5',
    },
  ];

  const list = [];
  for (const sp of specs) {
    const npcCreator = createCreatorProfile(sp.creatorName);
    const created = createSimWorld(npcCreator, sp);
    if (!created.ok) continue;
    const w = created.world;
    // 完整演完封门期，使六域宗门/活人/巅峰老祖/史传传闻自然成熟，但不跑任何机器人消耗奇遇！
    advanceWorldClock(w, npcCreator, w.sealHours);
    w.isForeignPreset = true;
    list.push({ world: w, ownerCreator: npcCreator });
  }
  return list;
}

function createInitialDraft() {
  const style = COMBAT_STYLE_BY_ID.iron_array || COMBAT_STYLES[0];
  return {
    name: '玄黄古界',
    tierId: 'tier1',
    investTierId: 'standard',
    ecologyId: 'lingqi_abundant',
    darkLaws: ['ni_dan', 'xue_ji'],
    coreRegionId: 'zhongzhou',
    avatarStyleId: style.id,
    avatarSlots: [...style.defaultSlots],
    avatarFeintSlot: style.defaultFeintSlot,
    avatarFeintTell: style.defaultFeintTell,
  };
}

function createInitialState() {
  let initUi = 'a';
  try {
    const q = new URLSearchParams(window.location.search).get('ui');
    if (q && ['a', 'b', 'c'].includes(q)) initUi = q;
  } catch { /* ignore */ }

  const invaderStyle = COMBAT_STYLE_BY_ID.karma_reckon || COMBAT_STYLES[0];
  const foreignWorlds = buildFreshForeignWorlds();

  return {
    version: 5,
    uiTheme: initUi, // 'a' 玄墨 | 'b' 宣纸 | 'c' 玉简
    activeRole: 'creator', // 'creator' | 'explorer'
    creator: createCreatorProfile('无上超脱主'),
    draft: createInitialDraft(),
    creatorWorld: null,
    creatorSelectedRegionId: 'zhongzhou',
    creatorSelectedInvaderId: null,
    creatorTab: 'sim', // 'sim' | 'people' | 'invaders' | 'chronicle'
    creatorLogTab: 'chronicle', // 兼容旧引用
    creatorReadyToExtract: false,
    sceneFolded: false,
    foreignWorlds,
    explorerSelectedWorldId: foreignWorlds[0]?.world?.id || null,
    explorerTokenMode: 'raider', // 'raider' | 'ranger'
    explorerStyleConfig: {
      styleId: invaderStyle.id,
      slots: [...invaderStyle.defaultSlots],
      feintSlot: invaderStyle.defaultFeintSlot,
      feintTell: invaderStyle.defaultFeintTell,
    },
    activeExplorerRun: null, // { worldId, invaderId, isOwnWorld }
    explorerTab: 'cultivate', // 'cultivate' | 'sect' | 'map' | 'market'
    expandedNpcId: null,
    drawer: null, // null | { kind: 'assets'|'codex'|'menu'|'avatar'|'confirm-reset'|'extract-result', payload? }
    codexTab: 'laws', // 'laws' | 'ecology' | 'guide' | 'verify'
    simReport: null,
    liveSimSummary: null,
    duelConfig: {
      styleA: 'sword_rush',
      styleB: 'iron_array',
      darkLaw: 'none',
    },
  };
}

let state = createInitialState();

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  saveState();
  for (const fn of listeners) fn(state);
}

export function saveState() {
  try {
    const snap = { ...state, simReport: null, drawer: null };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
  } catch { /* quota/private mode */ }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 5 || !parsed.creator || !Array.isArray(parsed.foreignWorlds)) return;
    const base = createInitialState();
    state = {
      ...base,
      ...parsed,
      simReport: null,
      drawer: null,
    };
    enforceDraftDarkLawCap();
  } catch {
    state = createInitialState();
  }
}

export function resetAllState() {
  const prevTheme = state.uiTheme;
  const prevReport = state.simReport;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  state = createInitialState();
  state.uiTheme = prevTheme;
  state.simReport = prevReport;
  notify();
}

export function scrollToTopInstant() {
  try {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  } catch { /* ignore */ }
}

/**
 * 幂等同步玩家域外分神收支至统一超脱家底（state.creator.assets）：
 * - 入界押金、黑市买情报支出实时扣减仙晶
 * - 黑市卖情报实收、安全离界实带奇珍实时入账仙晶
 * - 破核灭界掠得的 9 项催熟池珍贵家当全量入账至 state.creator.assets
 */
export function syncPlayerExplorerToAssets(exp, worldName = '') {
  if (!exp || !state.creator?.assets) return { changed: false, deltaXianjingYi: 0 };
  const assets = state.creator.assets;
  let deltaYi = 0;
  let plunderSyncedNow = false;

  const prevTicket = Number(exp._syncedTicketYi || 0);
  const curTicket = Number(exp.ticketPaidYi || 0);
  if (curTicket > prevTicket + 1e-6) {
    deltaYi -= (curTicket - prevTicket);
    exp._syncedTicketYi = curTicket;
  }

  const prevIntelSpent = Number(exp._syncedIntelSpentYi || 0);
  const curIntelSpent = Number(exp.intelSpentYi || 0);
  if (curIntelSpent > prevIntelSpent + 1e-6) {
    deltaYi -= (curIntelSpent - prevIntelSpent);
    exp._syncedIntelSpentYi = curIntelSpent;
  }

  const prevIntelEarned = Number(exp._syncedIntelEarnedYi || 0);
  const curIntelEarned = Number(exp.intelEarnedYi || 0);
  if (curIntelEarned > prevIntelEarned + 1e-6) {
    deltaYi += (curIntelEarned - prevIntelEarned);
    exp._syncedIntelEarnedYi = curIntelEarned;
  }

  if (exp.status !== 'active' && exp.status !== 'dead') {
    const prevKeep = Number(exp._syncedKeepLootYi || 0);
    const curKeep = Number(exp.keepLootYi || 0);
    if (curKeep > prevKeep + 1e-6) {
      deltaYi += (curKeep - prevKeep);
      exp._syncedKeepLootYi = curKeep;
    }
  }

  if (exp.status === 'broke_core' && exp.plunderedBundle && !exp._syncedPlundered) {
    gainBundle(assets, exp.plunderedBundle);
    exp._syncedPlundered = true;
    plunderSyncedNow = true;
  }

  if (Math.abs(deltaYi) > 1e-6) {
    assets.xianjing = Math.max(0, Math.round((Number(assets.xianjing) || 0) + deltaYi * 1e8));
  }

  if (exp.status !== 'active' && !exp._ledgerRecorded) {
    exp._ledgerRecorded = true;
    if (!Array.isArray(state.creator.explorerLedger)) state.creator.explorerLedger = [];
    state.creator.explorerLedger.unshift({
      id: exp.id,
      worldName: worldName || '域外活界',
      mode: exp.isRanger ? '游侠令' : '破核令',
      status: exp.status,
      netProfitYi: Number(exp.netProfitYi || 0),
      lootValueYi: Number(exp.lootValueYi || 0),
      keepLootYi: Number(exp.keepLootYi || 0),
      intelEarnedYi: Number(exp.intelEarnedYi || 0),
      plundered: exp.status === 'broke_core',
    });
    if (state.creator.explorerLedger.length > 12) {
      state.creator.explorerLedger.length = 12;
    }
  }

  return { changed: Math.abs(deltaYi) > 1e-6 || plunderSyncedNow, deltaXianjingYi: Number(deltaYi.toFixed(2)), plunderSyncedNow };
}

export function setRole(role) {
  state.activeRole = role === 'explorer' ? 'explorer' : 'creator';
  if (state.activeRole === 'explorer') {
    const starList = getStarMapWorlds();
    if (!starList.some((item) => item.world.id === state.explorerSelectedWorldId)) {
      state.explorerSelectedWorldId = starList[0]?.world?.id || null;
    }
  }
  notify();
  scrollToTopInstant();
}

export function cycleTheme() {
  const order = ['a', 'b', 'c'];
  const idx = order.indexOf(state.uiTheme);
  state.uiTheme = order[(idx + 1) % order.length];
  notify();
}

export function setTheme(themeId) {
  if (!['a', 'b', 'c'].includes(themeId)) return;
  state.uiTheme = themeId;
  notify();
}

export function setCreatorTab(tab) {
  if (!['sim', 'people', 'invaders', 'chronicle'].includes(tab)) return;
  state.creatorTab = tab;
  notify();
  scrollToTopInstant();
}

export function setExplorerTab(tab) {
  const mapped = tab === 'log' ? 'cultivate' : tab === 'locals' ? 'sect' : tab;
  if (!['cultivate', 'sect', 'map', 'market'].includes(mapped)) return;
  state.explorerTab = mapped;
  notify();
  scrollToTopInstant();
}

export function toggleSceneFolded() {
  state.sceneFolded = !state.sceneFolded;
  notify();
}

export function openDrawer(kind, payload = null) {
  state.drawer = { kind, payload };
  notify();
}

export function closeDrawer() {
  state.drawer = null;
  notify();
}

export function setCodexTab(tab) {
  state.codexTab = tab;
  notify();
}

export function showToast(msg, tone = 'info') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast is-${tone}`;
  el.textContent = msg;
  stack.appendChild(el);
  while (stack.children.length > 3) stack.removeChild(stack.firstChild);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 220);
  }, 2800);
}

/** 严格硬拦截暗法则上限（绝不允许 3/2 等超槽情况！） */
export function enforceDraftDarkLawCap() {
  const resolved = resolveTierInvest(state.draft.tierId, state.draft.investTierId);
  const cap = resolved.allowedDarkLaws;
  const valid = [...new Set((state.draft.darkLaws || []).filter((id) => WORLD_DARK_LAW_BY_ID[id]))];
  state.draft.darkLaws = valid.slice(0, cap);
  return cap;
}

export function updateDraft(patch) {
  state.draft = { ...state.draft, ...patch };
  enforceDraftDarkLawCap();
  notify();
}

export function toggleDraftDarkLaw(lawId) {
  const cap = enforceDraftDarkLawCap();
  const list = [...state.draft.darkLaws];
  const idx = list.indexOf(lawId);
  if (idx >= 0) {
    list.splice(idx, 1);
    state.draft.darkLaws = list;
    notify();
    return { ok: true, added: false };
  }
  if (list.length >= cap) {
    showToast(`当前档位最多铭刻 ${cap} 条逆天暗法则，请先取消 1 条或提高档位！`, 'warn');
    return { ok: false, reason: '已达暗法则上限' };
  }
  list.push(lawId);
  state.draft.darkLaws = list;
  notify();
  return { ok: true, added: true };
}

export function randomizeWorldName() {
  const pool = RANDOM_WORLD_NAMES.filter((n) => n !== state.draft.name);
  const pick = pool[Math.floor(Math.random() * pool.length)] || '太虚古界';
  state.draft.name = pick;
  notify();
}

export function getDraftPreview() {
  enforceDraftDarkLawCap();
  return previewWorldCreationCost({
    tierId: state.draft.tierId,
    investTierId: state.draft.investTierId,
    ecologyId: state.draft.ecologyId,
    darkLaws: state.draft.darkLaws,
  });
}

/** 诸天万界星图展示的 3 座活界（本尊已洞开活界 + 2 座域外活界；若本尊未洞开则展示 3 座完整域外活界） */
export function getStarMapWorlds() {
  const entries = [];
  if (state.creatorWorld && state.creatorWorld.phase === 'open') {
    entries.push({
      world: state.creatorWorld,
      ownerCreator: state.creator,
      isOwnWorld: true,
    });
  }
  for (const fw of state.foreignWorlds) {
    if (entries.length >= 3) break;
    entries.push({
      world: fw.world,
      ownerCreator: fw.ownerCreator,
      isOwnWorld: false,
    });
  }
  return entries;
}

export function findWorldBundleById(worldId) {
  if (state.creatorWorld && state.creatorWorld.id === worldId) {
    return { world: state.creatorWorld, ownerCreator: state.creator, isOwnWorld: true };
  }
  const found = state.foreignWorlds.find((fw) => fw.world.id === worldId);
  if (found) return { world: found.world, ownerCreator: found.ownerCreator, isOwnWorld: false };
  return null;
}

/** 刷新一座已坍缩/已破核的域外活界，保证随时可再开新局 */
export function refreshForeignWorld(worldId) {
  const idx = state.foreignWorlds.findIndex((fw) => fw.world.id === worldId);
  if (idx < 0) return;
  const old = state.foreignWorlds[idx].world;
  const freshOwner = createCreatorProfile(old.creatorName || '域外道主');
  const created = createSimWorld(freshOwner, {
    name: old.name,
    tierId: old.tierId,
    investTierId: old.investTierId,
    ecologyId: old.ecologyId,
    coreRegionId: old.coreRegionId,
    darkLaws: [...old.darkLaws],
    avatarStyleId: old.avatarConfig.styleId,
    avatarFeintSlot: old.avatarConfig.feintSlot,
    avatarFeintTell: old.avatarConfig.feintTell,
    seed: `${old.seed}-re-${Date.now()}`,
  });
  if (!created.ok) return;
  advanceWorldClock(created.world, freshOwner, created.world.sealHours);
  created.world.isForeignPreset = true;
  state.foreignWorlds[idx] = { world: created.world, ownerCreator: freshOwner };
  state.explorerSelectedWorldId = created.world.id;
}

// =========================================================================
// 造物主世界操作：开界、推进时钟（不擅自跳过手动炼界按钮！）、投放与单步推演外敌
// =========================================================================

export function launchCreatorWorld() {
  enforceDraftDarkLawCap();
  const res = createSimWorld(state.creator, {
    name: (state.draft.name || '').trim() || '玄黄古界',
    tierId: state.draft.tierId,
    investTierId: state.draft.investTierId,
    ecologyId: state.draft.ecologyId,
    darkLaws: [...state.draft.darkLaws],
    coreRegionId: state.draft.coreRegionId,
    avatarStyleId: state.draft.avatarStyleId,
    avatarSlots: [...state.draft.avatarSlots],
    avatarFeintSlot: state.draft.avatarFeintSlot,
    avatarFeintTell: state.draft.avatarFeintTell,
    seed: `player-world-${Date.now()}-${state.creator.stats.created}`,
  });
  if (!res.ok) {
    showToast(res.reason || '开天失败', 'danger');
    return res;
  }
  state.creatorWorld = res.world;
  state.creatorSelectedRegionId = res.world.coreRegionId;
  state.creatorSelectedInvaderId = null;
  state.creatorTab = 'sim';
  state.creatorLogTab = 'chronicle';
  state.creatorReadyToExtract = false;
  notify();
  scrollToTopInstant();
  showToast(`已开辟「${res.world.name}」，封门演化正式启动！`, 'ok');
  return res;
}

/** 造物主单步推进 1h（封门期演千年；开放/末劫期同步推进外敌，满时停在炼界按钮前由玩家亲手点开！） */
export function stepCreatorClock(deltaHours = 1, syncBots = true) {
  const w = state.creatorWorld;
  if (!w || w.phase === 'extracted' || w.phase === 'plundered') return { ok: false };

  const prevPhase = w.phase;
  const targetHour = w.clockHour + deltaHours;

  // 若即将抵达总时长，停在差 0.05h 处并点亮金色脉冲「立即炼界萃取！」按钮，绝不擅自跳过！
  if (targetHour >= w.totalHours) {
    const safeDelta = Math.max(0, Number((w.totalHours - 0.05 - w.clockHour).toFixed(3)));
    if (safeDelta > 0) advanceWorldClock(w, state.creator, safeDelta);
    if (syncBots && (w.phase === 'open' || w.phase === 'rush')) {
      stepAllActiveBotsOnce(w, state.creator);
    }
    if (w.phase !== 'plundered' && w.phase !== 'extracted') {
      state.creatorReadyToExtract = true;
      showToast('世界倒计时已满！请点击底部金色【立即炼界萃取！】收割道果！', 'gold');
    } else if (w.phase === 'plundered') {
      openDrawer('extract-result', { world: w });
    }
    notify();
    return { ok: true, readyToExtract: state.creatorReadyToExtract };
  }

  const r = advanceWorldClock(w, state.creator, deltaHours);
  if (syncBots && (w.phase === 'open' || w.phase === 'rush')) {
    stepAllActiveBotsOnce(w, state.creator);
  }
  if (prevPhase === 'sealing' && w.phase === 'open') {
    showToast(`封门圆满（历 ${(w.currentYear / 10000).toFixed(1)} 万仙年），界门洞开！`, 'gold');
  } else if (w.phase === 'plundered') {
    openDrawer('extract-result', { world: w });
  }
  notify();
  return r;
}

export function fastForwardToOpen() {
  const w = state.creatorWorld;
  if (!w || w.phase !== 'sealing') return;
  const remain = Math.max(0, w.sealHours - w.clockHour);
  if (remain > 0) advanceWorldClock(w, state.creator, remain);
  notify();
  showToast(`已一键演完 ${w.sealHours}h 封门期（历 ${(w.currentYear / 10000).toFixed(1)} 万仙年），界门洞开！`, 'gold');
}

export function triggerManualExtract() {
  const w = state.creatorWorld;
  if (!w || w.phase === 'extracted' || w.phase === 'plundered') return;
  const res = extractWorld(w, state.creator);
  if (res.ok) {
    state.creatorReadyToExtract = false;
    openDrawer('extract-result', { world: w, result: res.result, monumentEntry: res.monumentEntry });
  } else {
    showToast(res.reason || '炼界失败', 'warn');
  }
}

export function spawnWaveOfBots(count = 5) {
  const w = state.creatorWorld;
  if (!w || w.phase !== 'open') {
    showToast('仅在「界门洞开」期可放行域外客降临！', 'warn');
    return 0;
  }
  let spawned = 0;
  const baseIdx = w.explorers.length;
  for (let i = 0; i < count; i++) {
    const archId = SIM_EXPLORER_ARCHETYPE_IDS[(baseIdx + i) % SIM_EXPLORER_ARCHETYPE_IDS.length];
    const cfg = buildSimBotConfig(archId, baseIdx + i, `${w.seed}|wave|${baseIdx + i}`);
    const r = enterWorldAsInvader(w, cfg);
    if (r.ok) spawned += 1;
  }
  if (spawned > 0) {
    const firstActive = w.explorers.find((e) => e.status === 'active');
    if (firstActive && !state.creatorSelectedInvaderId) {
      state.creatorSelectedInvaderId = firstActive.id;
    }
    showToast(`已有 ${spawned} 名域外降临者踏入「${w.name}」，可点选疆域施展天道权柄！`, 'ok');
  }
  notify();
  return spawned;
}

/** 6 域最短路径下一跳（纯公开邻接图） */
function nextHop(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return null;
  const cur = REGION_BY_ID[fromId];
  if (!cur) return null;
  if (cur.neighbors.includes(toId)) return toId;
  const seen = [fromId];
  const q = cur.neighbors.map((nb) => ({ id: nb, hop: nb }));
  while (q.length > 0) {
    const node = q.shift();
    if (node.id === toId) return node.hop;
    if (seen.includes(node.id)) continue;
    seen.push(node.id);
    for (const nx of REGION_BY_ID[node.id]?.neighbors || []) {
      if (!seen.includes(nx)) q.push({ id: nx, hop: node.hop });
    }
  }
  return cur.neighbors[0] || null;
}

/** 推进单名外敌机器人 1 步（严格只读 getInvaderView 公开视图，绝不偷看！） */
function stepSingleBot(world, creator, exp) {
  if (!exp || exp.status !== 'active' || world.phase === 'extracted' || world.phase === 'plundered') return false;
  // 不自动代打真人玩家自己的分神！
  if (exp.archetype === 'manual_player') return false;

  const rng = createRng(`${world.seed}|botstep|${exp.id}|${exp.steps}`);
  const archId = exp.archetype;

  if (exp.pendingTribulation) {
    let resp = 'hold';
    if (archId === 'ranger_broker') resp = 'dodge';
    else if (archId === 'detective_raider' || archId === 'stealth_assassin') {
      resp = exp.hpPct < 0.7 ? 'dodge' : (rng() < 0.38 ? 'temper' : 'hold');
    } else {
      resp = rng() < 0.65 ? 'temper' : 'hold';
    }
    resolveInvaderTribulation(world, creator, exp.id, resp);
    return true;
  }

  const view = getInvaderView(world, exp.id);
  if (!view || view.explorer.status !== 'active') return false;
  const me = view.explorer;
  const reg = view.currentRegion;

  if (me.stepsLeft <= 0) {
    if (!me.isRanger && me.confirmedCoreRegionId === reg.id && me.hpPct >= 0.45) {
      assaultWorldCore(world, creator, me.id);
    } else {
      retreatFromWorld(world, creator, me.id);
    }
    return true;
  }

  // 游侠摸宝卖情报
  if (archId === 'ranger_broker') {
    if (me.confirmedCoreRegionId) postWorldIntel(world, me.id, 'core_region');
    for (const lid of me.knownDarkLaws) {
      postWorldIntel(world, me.id, `law:${lid}`);
      if (!me.brokenWorldLaws.includes(lid)) breakDarkLaw(world, me.id, lid);
    }
    if (me.hpPct < 0.35 || me.steps >= 7) {
      retreatFromWorld(world, creator, me.id);
      return true;
    }
    const roamed = me.heardRumors.filter((r) => r.regionId === reg.id).length;
    if (reg.specialtyLeft > 0 || roamed === 0) {
      roamAndInvestigate(world, creator, me.id, { takeTreasure: true });
    } else {
      const nx = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
      if (nx) travelRegion(world, creator, me.id, nx.id);
      else retreatFromWorld(world, creator, me.id);
    }
    return true;
  }

  // 推理 / 刺客
  if (archId === 'detective_raider' || archId === 'stealth_assassin') {
    const buy = view.intelMarket.find((m) => m.sellerId !== me.id && !m.boughtByMe && !m.alreadyKnown);
    if (buy) buyWorldIntel(world, me.id, buy.id);
    for (const lid of me.knownDarkLaws) {
      if (!me.brokenWorldLaws.includes(lid)) breakDarkLaw(world, me.id, lid);
    }
    if (me.hpPct < 0.60 && (me.brokenWorldLaws.includes('ni_dan') || (!me.knownDarkLaws.includes('ni_dan') && me.pills > 0))) {
      takePill(world, creator, me.id);
      return true;
    }
    if (!me.confirmedCoreRegionId) {
      const localHeard = me.heardRumors.filter((r) => r.regionId === reg.id).length;
      if (localHeard === 0) {
        roamAndInvestigate(world, creator, me.id, { takeTreasure: !me.knownDarkLaws.includes('tan_lan') });
        return true;
      }
      if (reg.localNpcs.length > 0 && rng() < 0.55) {
        interactSectOrNpc(world, creator, me.id, { subAction: 'talk_npc', npcId: reg.localNpcs[0].id });
        return true;
      }
      const unv = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
      if (unv) travelRegion(world, creator, me.id, unv.id);
      return true;
    }
    if (!me.joinedSectId && reg.localSects.length > 0 && me.steps <= 6) {
      interactSectOrNpc(world, creator, me.id, { subAction: 'join_sect', sectId: reg.localSects[0].id });
      return true;
    }
    if (me.lifeStage < 4 && me.stepsLeft >= 4 && me.age < me.maxAge - 30) {
      cultivate(world, creator, me.id);
      return true;
    }
    if (reg.id !== me.confirmedCoreRegionId) {
      const hop = nextHop(reg.id, me.confirmedCoreRegionId);
      if (hop) travelRegion(world, creator, me.id, hop);
      return true;
    }
    const elder = reg.localNpcs.find((n) => n.isPeakElder);
    if (elder && me.hpPct >= 0.78 && me.stepsLeft >= 4) {
      interactSectOrNpc(world, creator, me.id, { subAction: 'fight_npc', npcId: elder.id });
      return true;
    }
    assaultWorldCore(world, creator, me.id);
    return true;
  }

  // 无脑莽夫 & 贪财摸宝客
  if (me.hpPct < 0.80 && me.pills > 0) {
    takePill(world, creator, me.id);
    return true;
  }
  if (archId === 'greedy_looter' && reg.specialtyLeft > 0 && me.steps < 8) {
    roamAndInvestigate(world, creator, me.id, { takeTreasure: true });
    return true;
  }
  if (!me.joinedSectId && reg.localSects.length > 0 && me.steps <= 3) {
    interactSectOrNpc(world, creator, me.id, { subAction: 'join_sect', sectId: reg.localSects[0].id });
    return true;
  }
  if (me.lifeStage < 2 && me.steps <= 5) {
    cultivate(world, creator, me.id);
    return true;
  }
  if (me.confirmedCoreRegionId === reg.id || (me.steps >= 7 && rng() < 0.4)) {
    assaultWorldCore(world, creator, me.id);
    return true;
  }
  if (reg.localNpcs.length > 0 && rng() < 0.45) {
    interactSectOrNpc(world, creator, me.id, { subAction: 'fight_npc', npcId: reg.localNpcs[0].id });
    return true;
  }
  const nx = view.mapRegions.find((r) => r.isReachable && !r.visited) || view.mapRegions.find((r) => r.isReachable);
  if (nx) travelRegion(world, creator, me.id, nx.id);
  else assaultWorldCore(world, creator, me.id);
  return true;
}

export function stepAllActiveBotsOnce(world, creator) {
  let moved = 0;
  for (const exp of [...world.explorers]) {
    if (world.phase === 'extracted' || world.phase === 'plundered') break;
    if (exp.status === 'active' && exp.archetype !== 'manual_player') {
      if (stepSingleBot(world, creator, exp)) moved += 1;
    }
  }
  return moved;
}

export function stepCreatorBotsAction() {
  const w = state.creatorWorld;
  if (!w || (w.phase !== 'open' && w.phase !== 'rush')) return;
  const moved = stepAllActiveBotsOnce(w, state.creator);
  if (w.phase === 'plundered') {
    openDrawer('extract-result', { world: w });
  } else if (moved === 0) {
    showToast('当前暂无存活的域外客，可先点【投放 5 名域外客】或推进时钟。', 'info');
  } else {
    showToast(`已推演 ${moved} 名域外客行动 1 步，山河局势已更新！`, 'info');
  }
  notify();
}

export function startNewCreatorCycle() {
  state.creatorWorld = null;
  state.creatorReadyToExtract = false;
  state.creatorSelectedInvaderId = null;
  state.drawer = null;
  randomizeWorldName();
  scrollToTopInstant();
}

export async function loadSimReport() {
  try {
    const url = new URL('../../sim-report.json', import.meta.url);
    const res = await fetch(url);
    if (!res.ok) return;
    state.simReport = await res.json();
    notify();
  } catch { /* ignore */ }
}

export function fmtYearShort(y) {
  const n = Math.round(Number(y) || 0);
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万仙年`;
  return `${n.toLocaleString('zh-CN')}仙年`;
}

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
