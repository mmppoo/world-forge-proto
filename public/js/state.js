/**
 * 造世界 + 弈道盘双视角沙盒 · 统一状态管理与本地持久化（直接驱动真实引擎！）
 */
import {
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
  GENESIS_CHOICES,
} from '../../src/engine/worldSim.js';
import {
  CREATOR_STRATEGIES,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../../src/engine/bots.js';

const STORAGE_KEY = 'wendao_world_forge_proto_v2';

const NAME_PREFIX = ['太苍', '玄溟', '赤霄', '青冥', '九幽', '紫薇', '昆仑', '扶桑', '归墟', '太素', '玉京', '沧澜', '长庚', '星渊'];
const NAME_SUFFIX = ['秘界', '仙墟', '古域', '洞天', '道界', '灵洲', '真界', '元庭', '剑墟', '药海'];

export function randomWorldName() {
  const p = NAME_PREFIX[Math.floor(Math.random() * NAME_PREFIX.length)];
  const s = NAME_SUFFIX[Math.floor(Math.random() * NAME_SUFFIX.length)];
  return `${p}${s}`;
}

export const AVATAR_PRESETS = [
  {
    id: 'iron_mirror',
    name: '铁壁反震阵',
    desc: '稳守叠盾+虚招钓鱼，最适合守界熬钟',
    main: 'array',
    slots: ['guard', 'law_1', 'law_2', 'basic', 'break'],
    form: 'split',
    feintSlot: 2,
    feintTell: 'shield',
    tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
  },
  {
    id: 'feint_blade',
    name: '虚实斩魄剑',
    desc: '蓄势剑罡配合重招虚晃，反咬破盾极疼',
    main: 'sword',
    slots: ['law_1', 'guard', 'law_2', 'basic', 'break'],
    form: 'charge',
    feintSlot: 1,
    feintTell: 'heavy',
    tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'foe_low', do: 'burst_heavy' }],
  },
  {
    id: 'thunder_lock',
    name: '天罚雷煞印',
    desc: '雷霆麻痹控场+破盾定式，专克厚盾劫主',
    main: 'thunder',
    slots: ['law_1', 'break', 'law_2', 'guard', 'basic'],
    form: 'breach',
    feintSlot: 3,
    feintTell: 'heal',
    tactics: [{ when: 'foe_charge', do: 'guard_up' }, { when: 'mp_low', do: 'basic_mp' }],
  },
];

export const DEFAULT_EXPLORER_PRESETS = [
  {
    id: 'preset_detective',
    name: '清虚道人',
    title: '推理破律 · 炼虚大能',
    archetype: 'detective_raider',
    main: 'karma',
    slots: ['guard', 'law_1', 'law_2', 'basic', 'break'],
    form: 'breach',
    tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
    trumps: ['mingtong', 'revive_lamp'],
    intelligence: 0.85,
    desc: '擅读残碑与黑市密闻，破除暗法则后以高光绝招反制守将。',
  },
  {
    id: 'preset_assassin',
    name: '九幽潜影',
    title: '潜行奇袭 · 合体散修',
    archetype: 'stealth_assassin',
    main: 'space',
    slots: ['step', 'law_1', 'guard', 'law_2', 'basic'],
    form: 'split',
    tactics: [{ when: 'foe_charge', do: 'step_evade' }, { when: 'foe_shield', do: 'break_shield' }],
    trumps: ['cloak', 'revive_lamp'],
    intelligence: 0.78,
    desc: '身披敛息斗篷规避劫云，专挑软阵奇袭直捣核心。',
  },
  {
    id: 'preset_ranger',
    name: '云游散客',
    title: '摸金售密 · 化神游侠',
    archetype: 'ranger_broker',
    main: 'time',
    slots: ['step', 'guard', 'law_1', 'basic', 'heal'],
    form: 'split',
    tactics: [{ when: 'self_low', do: 'heal_up' }, { when: 'round_1_3', do: 'step_evade' }],
    trumps: ['cloak', 'mingtong'],
    intelligence: 0.76,
    desc: '持轻门票探暗律挂黑市卖情报，趁血线健康见好就收。',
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
  shield: '结阵护盾',
  control: '诡谲控场',
  heal: '运功回元',
  strike: '疾攻抢招',
  none: '蓄灵平手',
};

export const STATUS_LABEL = {
  guard: '结印护身',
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
  genesis: '创世封门期',
  open: '界门洞开期',
  rush: '末劫冲刺期',
  extracted: '已炼界萃取',
  plundered: '界心已崩碎',
};

export const EXPLORER_STATUS_LABEL = {
  active: '界内探索中',
  staged_at_core: '兵临核心候窗',
  retreated: '携宝安全撤离',
  dead: '已身陨留碑',
  broke_core: '破核夺界大胜',
  annihilated: '随界坍缩湮灭',
  evacuated_on_collapse: '界崩惊险逃出',
};

/** 构造 2 座不同流派的预置 AI 造物主活世界（全部走真实引擎建界+演化+先遣探索者留碑挂密） */
export function buildPresetAiWorlds(seedTag = 'init') {
  const specs = [
    {
      key: 'ai_balanced',
      creatorName: '玄穹古尊',
      displayTag: '域外道主 · 玄穹',
      strategyId: 'balanced_bait_creator',
      tierId: 'tier2',
      worldName: '玄溟弈天界',
      goldenWindowStart: 5,
      preferredLaws: ['ni_feng_jie', 'zhe_shou_dao'],
      seed: `ai-bal-${seedTag}`,
    },
    {
      key: 'ai_greedy',
      creatorName: '赤金散仙',
      displayTag: '域外散尊 · 赤金',
      strategyId: 'greedy_creator',
      tierId: 'tier1',
      worldName: '赤霄聚宝墟',
      goldenWindowStart: 3,
      preferredLaws: ['tan_lan_mi_wu'],
      seed: `ai-grd-${seedTag}`,
    },
  ];

  return specs.map((item) => {
    const aiCreator = createCreatorProfile(item.creatorName);
    const strat = CREATOR_STRATEGIES[item.strategyId];
    const opts = strat.buildOptions(item.tierId, item.seed);
    opts.name = item.worldName;
    opts.goldenWindowStart = item.goldenWindowStart;
    if (Array.isArray(item.preferredLaws) && item.preferredLaws.length) {
      opts.darkLaws = item.preferredLaws.slice(0, Math.max(1, opts.darkLaws?.length || 1));
    }
    const { world } = createWorld(aiCreator, opts);
    strat.genesisChoices.forEach((optId, idx) => applyGenesisChoice(world, idx, optId));
    // 推进到界门洞开且靠近黄金窗，便于制作人随时体验破阵与破核
    advanceClock(world, aiCreator, world.genesisHours + 2);

    // 投入 2 名先遣 AI 探索者走 3~4 步，制造真实残碑与黑市挂单情报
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
        if (exp.archetype === 'ranger_broker' && exp.knownLaws.length > 0) {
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
      displayTag: item.displayTag || `域外道主 · ${item.creatorName}`,
      strategyName: strat.name,
    };
  });
}

export function createInitialWizard() {
  const preset = AVATAR_PRESETS[0];
  return {
    tierId: 'tier1',
    worldName: randomWorldName(),
    investPreset: 'standard', // low | standard | high
    goldenWindowStart: 7,
    darkLaws: ['ni_dan_du', 'wei_dao_zong'],
    decoyNodeIdx: 1,
    avatarName: '太虚守界化身',
    avatarMain: preset.main,
    avatarSlots: [...preset.slots],
    avatarForm: preset.form,
    avatarFeintSlot: preset.feintSlot,
    avatarFeintTell: preset.feintTell,
    avatarTactics: preset.tactics.map((t) => ({ ...t })),
    editingSlotIdx: 0,
    showAdvancedAvatar: false,
  };
}

export function investPresetToRatio(tierId, preset) {
  const tier = WORLD_TIER_BY_ID[tierId] || WORLD_TIER_BY_ID.tier1;
  const span = tier.maxInvestRatio - 1.0;
  if (preset === 'low') return Number((1.0 + span * 0.12).toFixed(2));
  if (preset === 'high') return Number((1.0 + span * 0.88).toFixed(2));
  return Number((1.0 + span * 0.55).toFixed(2));
}

export function createFreshState() {
  const creator = createCreatorProfile('青玄超脱尊');
  const aiWorlds = buildPresetAiWorlds('v2');
  return {
    version: 2,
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
    customExplorerLaw: 'sword',
    playerRun: null, // { worldId, explorerId }
    explorerOptions: {
      takeBait: false,
      killNative: false,
      scoutFirst: true,
      showBlackMarket: true,
    },
    wizard: createInitialWizard(),
    sandboxDuel: {
      lawA: 'sword',
      formA: 'breach',
      slotsA: ['law_1', 'guard', 'law_2', 'basic', 'break'],
      lawB: 'array',
      formB: 'split',
      slotsB: ['guard', 'law_1', 'law_2', 'basic', 'break'],
      feintSlotB: 2,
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
    if (!parsed || parsed.version !== 2 || !parsed.creator || !parsed.creator.assets) {
      return createFreshState();
    }
    const base = createFreshState();
    const merged = {
      ...base,
      ...parsed,
      wizard: { ...base.wizard, ...(parsed.wizard || {}) },
      explorerOptions: { ...base.explorerOptions, ...(parsed.explorerOptions || {}) },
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
    return { world: state.activeWorld, creator: state.creator, isPlayerWorld: true };
  }
  const ai = state.aiWorlds.find((a) => a.world.id === worldId);
  if (ai) {
    return { world: ai.world, creator: ai.creator, isPlayerWorld: false, strategyName: ai.strategyName };
  }
  return null;
}

export function showToast(msg, tone = 'normal') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  // 单条覆盖替换，绝不堆叠遮挡主界面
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

export { GENESIS_CHOICES, LAW_IDS, LAW_BY_ID };
