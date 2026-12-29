/**
 * 造世界 + 弈道盘 V2（引擎 v3）· 统一状态管理与本地持久化（直接驱动真实引擎！）
 */
import {
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  DARK_LAW_BY_ID,
  LAW_BY_ID,
  LAW_IDS,
  RESOURCE_META,
  WORLD_TIER_BY_ID,
} from '../../src/engine/laws.js';
import { MOVES } from '../../src/engine/yidaoKernel.js';
import {
  createCreatorProfile,
  createWorld,
  applyGenesisChoice,
  advanceClock,
  enterWorld,
  stepExplorer,
  postIntelListing,
} from '../../src/engine/worldSim.js';
import {
  CREATOR_STRATEGIES,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../../src/engine/bots.js';

const STORAGE_KEY = 'wendao_world_forge_proto_v3';

const NAME_PREFIX = ['太苍', '玄溟', '赤霄', '青冥', '九幽', '紫薇', '昆仑', '扶桑', '归墟', '太素', '玉京', '沧澜', '长庚', '星渊'];
const NAME_SUFFIX = ['秘界', '仙墟', '古域', '洞天', '道界', '灵洲', '真界', '元庭', '剑墟', '药海'];

export function randomWorldName() {
  const p = NAME_PREFIX[Math.floor(Math.random() * NAME_PREFIX.length)];
  const s = NAME_SUFFIX[Math.floor(Math.random() * NAME_SUFFIX.length)];
  return `${p}${s}`;
}

export const DEFAULT_EXPLORER_PRESETS = [
  {
    id: 'preset_detective',
    name: '清虚道人',
    title: '破律高人 · 因果清算',
    archetype: 'detective_raider',
    styleId: 'karma_reckon',
    slots: ['guard', 'law_2', 'basic', 'break'],
    trumps: ['mingtong', 'revive_lamp'],
    intelligence: 0.85,
    desc: '擅读残碑与黑市密闻，看破暗法则后以高光反利用绝招反杀护界老祖。',
  },
  {
    id: 'preset_assassin',
    name: '九幽潜影',
    title: '敛息奇侠 · 太虚诡步',
    archetype: 'stealth_assassin',
    styleId: 'space_phantom',
    slots: ['law_2', 'guard', 'basic', 'break'],
    trumps: ['cloak', 'revive_lamp'],
    intelligence: 0.78,
    desc: '身披敛息斗篷规避劫云，零杀土著避开血税，挑软柿子奇袭直取界心。',
  },
  {
    id: 'preset_ranger',
    name: '云游散客',
    title: '摸金游侠 · 毒丹消耗',
    archetype: 'ranger_broker',
    styleId: 'poison_pill',
    slots: ['guard', 'law_2', 'basic', 'break'],
    trumps: ['cloak', 'mingtong'],
    intelligence: 0.76,
    desc: '持轻门票探查暗法则挂黑市卖情报，沿途摸走异界奇珍见好就收。',
  },
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtYi(v) {
  const n = Number(v) || 0;
  return `${n.toFixed(2)} 亿`;
}

export function fmtSignedYi(v) {
  const n = Number(v) || 0;
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)} 亿`;
}

export function fmtResource(key, val) {
  const meta = RESOURCE_META[key];
  return meta ? meta.fmt(Number(val) || 0) : String(val ?? 0);
}

export function moveDisplayName(lawId, moveId) {
  const law = LAW_BY_ID[lawId] || LAW_BY_ID.sword;
  if (moveId === 'law_1') return law.lightSkill.name;
  if (moveId === 'law_2') return law.heavySkill.name;
  return MOVES[moveId]?.name || moveId;
}

export const TELL_KIND_LABEL = {
  heavy: '重击爆发',
  shield: '凝盾守势',
  control: '诡谲控场',
  heal: '运功回元',
  strike: '疾攻抢招',
  none: '蓄灵平手',
};

export const STATUS_LABEL = {
  guard: '凝盾护身',
  reflect: '阵纹反震',
  poison: '百草剧毒',
  break: '护体破防',
  wound: '雷煞重伤',
  weak: '气机虚弱',
  slow: '岁影迟滞',
  paralyze: '雷霆麻痹',
  freeze: '光阴冰封',
  void: '太虚隐遁',
  evaUp: '身法灵动',
  spdUp: '遁速激增',
  atkUp: '混沌增威',
  blkUp: '玄武格挡',
  spaceShift: '空间错位',
};

export const PHASE_LABEL = {
  sealed: '封门发育期',
  open: '界门洞开期',
  rush: '末劫闭门期',
  extracted: '已炼界萃取',
  plundered: '界心已崩碎',
};

export const EXPLORER_STATUS_LABEL = {
  active: '界内历练中',
  retreated: '携宝安全撤回',
  dead: '已身陨留碑',
  broke_core: '破核夺界大捷',
  annihilated: '随界坍缩湮灭',
  evacuated_on_collapse: '界崩惊险逃出',
};

/** 构造 2 座预置域外道主活世界（100% 游戏称号，绝不暴露策略名与暗法则真名！） */
export function buildPresetAiWorlds(seedTag = 'v3') {
  const specs = [
    {
      key: 'ai_xuanqiong',
      creatorName: '玄穹古尊',
      displayTag: '域外道主 · 玄穹',
      strategyId: 'balanced_bait_creator',
      tierId: 'tier2',
      worldName: '玄溟弈天界',
      preferredLaws: ['ni_feng_jie', 'zhe_shou_dao'],
      seed: `ai-xq-${seedTag}`,
    },
    {
      key: 'ai_chijin',
      creatorName: '赤金散仙',
      displayTag: '域外散尊 · 赤金',
      strategyId: 'greedy_creator',
      tierId: 'tier1',
      worldName: '赤霄聚宝墟',
      preferredLaws: ['tan_lan_mi_wu'],
      seed: `ai-cj-${seedTag}`,
    },
  ];

  return specs.map((item) => {
    const aiCreator = createCreatorProfile(item.creatorName);
    const strat = CREATOR_STRATEGIES[item.strategyId];
    const opts = strat.buildOptions(item.tierId, item.seed);
    opts.name = item.worldName;
    if (Array.isArray(item.preferredLaws) && item.preferredLaws.length) {
      opts.darkLaws = item.preferredLaws.slice(0, Math.max(1, opts.darkLaws?.length || 1));
    }
    const { world } = createWorld(aiCreator, opts);
    strat.genesisChoices.forEach((optId, idx) => applyGenesisChoice(world, idx, optId));
    // 推进至封门圆满·界门洞开，让三位本土老祖全部长成巅峰并随时可入界历练！
    advanceClock(world, aiCreator, world.sealHours);

    // 投入 2 名先遣域外修士走几步，留下真实血字残碑与黑市挂单情报
    const ranger = buildBotExplorerConfig('ranger_broker', 0, item.seed);
    ranger.name = '云游探路客';
    enterWorld(world, ranger);
    const reckless = buildBotExplorerConfig('reckless_raider', 1, item.seed);
    reckless.name = '铁剑莽道人';
    enterWorld(world, reckless);

    for (let step = 0; step < 4; step++) {
      for (const exp of world.explorers) {
        if (exp.status !== 'active') continue;
        const act = decideExplorerAction(world, exp);
        stepExplorer(world, aiCreator, exp.id, act);
        if (exp.status === 'active' && exp.archetype === 'ranger_broker' && exp.knownLaws.length > 0) {
          for (const lawId of exp.knownLaws) {
            if (!exp.postedIntelLaws.includes(lawId)) postIntelListing(world, exp.id, lawId);
          }
        }
      }
    }

    return {
      key: item.key,
      creator: aiCreator,
      world,
      displayTag: item.displayTag,
    };
  });
}

export function createInitialWizard() {
  const style = COMBAT_STYLE_BY_ID.iron_array || COMBAT_STYLES[0];
  return {
    tierId: 'tier2',
    worldName: randomWorldName(),
    investTierId: 'standard',
    extraRareBoost: { qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 },
    darkLaws: ['ni_dan_du', 'wei_dao_zong'],
    fakeSanctuaryIdx: 1,
    avatarName: '太虚界心化身',
    avatarStyleId: style.id,
    avatarSlots: [...style.defaultSlots],
    avatarFeintSlot: style.defaultFeintSlot,
    avatarFeintTell: style.defaultFeintTell,
    editingSlotIdx: 0,
  };
}

export function createFreshState() {
  const creator = createCreatorProfile('青玄超脱尊');
  const aiWorlds = buildPresetAiWorlds('v3');
  return {
    version: 3,
    theme: 'ink',
    tab: 'creator', // creator | explorer | sandbox
    creator,
    activeWorld: null,
    worldHistory: [],
    selectedTargetId: null,
    aiWorlds,
    selectedStarWorldId: aiWorlds[0]?.world?.id || null,
    explorerPresets: DEFAULT_EXPLORER_PRESETS.map((p) => ({ ...p })),
    selectedPresetId: DEFAULT_EXPLORER_PRESETS[0].id,
    entryMode: 'raider', // raider | ranger
    selectedTrumps: ['mingtong', 'revive_lamp'],
    customExplorerOpen: false,
    customExplorerName: '问道分神',
    customExplorerStyleId: 'sword_rush',
    playerRun: null, // { worldId, explorerId }
    wizard: createInitialWizard(),
    sandboxDuel: {
      styleA: 'sword_rush',
      slotsA: ['break', 'law_2', 'basic', 'guard'],
      styleB: 'iron_array',
      slotsB: ['guard', 'law_2', 'basic', 'break'],
      feintSlotB: 1,
      feintTellB: 'shield',
      darkLaws: [],
    },
    simReport: null,
    liveSimResult: null,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFreshState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 3 || !parsed.creator || !parsed.creator.assets) {
      return createFreshState();
    }
    const base = createFreshState();
    const merged = {
      ...base,
      ...parsed,
      wizard: {
        ...base.wizard,
        ...(parsed.wizard || {}),
        extraRareBoost: { ...base.wizard.extraRareBoost, ...(parsed.wizard?.extraRareBoost || {}) },
      },
      sandboxDuel: { ...base.sandboxDuel, ...(parsed.sandboxDuel || {}) },
    };
    if (!Array.isArray(merged.aiWorlds) || merged.aiWorlds.length === 0) {
      merged.aiWorlds = base.aiWorlds;
    }
    return merged;
  } catch {
    return createFreshState();
  }
}

export function saveState(state) {
  try {
    const { simReport, ...persistable } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // 忽略隐私模式配额限制
  }
}

export function findWorldContext(state, worldId) {
  if (state.activeWorld && state.activeWorld.id === worldId) {
    return { world: state.activeWorld, creator: state.creator, isPlayerWorld: true, displayTag: '本尊亲造活界' };
  }
  const ai = state.aiWorlds.find((a) => a.world.id === worldId);
  if (ai) {
    return { world: ai.world, creator: ai.creator, isPlayerWorld: false, displayTag: ai.displayTag };
  }
  return null;
}

export function showToast(msg, tone = 'normal') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  stack.innerHTML = '';
  const el = document.createElement('div');
  el.className = `toast-item ${tone === 'danger' ? 'danger' : ''}`;
  el.textContent = msg;
  stack.appendChild(el);
  clearTimeout(stack._hideTimer);
  stack._hideTimer = setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => {
      if (el.parentNode === stack) el.remove();
    }, 260);
  }, 1900);
}

export function clearToast() {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  clearTimeout(stack._hideTimer);
  stack.innerHTML = '';
}

/** 古风自研二次确认弹层（绝不使用原生 confirm/alert/prompt） */
export function openConfirmDialog({ title, body, confirmText = '确认执行', cancelText = '暂且作罢', danger = false, onConfirm }) {
  const backdrop = document.getElementById('dialog-modal');
  if (!backdrop) return;
  backdrop.hidden = false;
  backdrop.innerHTML = `
    <div class="modal-panel dialog-panel">
      <div class="card-head">
        <h3 class="card-title">${escapeHtml(title)}</h3>
        <span class="seal-tag ${danger ? 'cinnabar' : 'gold'}">${danger ? '慎断' : '印证'}</span>
      </div>
      <div class="sub-text" style="line-height:1.65;">${escapeHtml(body)}</div>
      <div class="btn-grid-2" style="margin-top:6px;">
        <button type="button" class="btn-ghost" data-dialog="cancel">${escapeHtml(cancelText)}</button>
        <button type="button" class="${danger ? 'btn-danger' : 'btn-primary'}" data-dialog="confirm">${escapeHtml(confirmText)}</button>
      </div>
    </div>
  `;
  const close = () => {
    backdrop.hidden = true;
    backdrop.innerHTML = '';
  };
  backdrop.onclick = (e) => {
    if (e.target === backdrop) close();
  };
  backdrop.querySelector('[data-dialog="cancel"]').onclick = close;
  backdrop.querySelector('[data-dialog="confirm"]').onclick = () => {
    close();
    if (onConfirm) onConfirm();
  };
}

export function getDarkLawReadableName(id) {
  return DARK_LAW_BY_ID[id]?.name || id;
}

export { LAW_IDS, LAW_BY_ID, WORLD_TIER_BY_ID };
