/**
 * 《这仙我修定了》造世界 + 弈道盘 V2（引擎 v3）双视角沙盒 · 主入口（app.js）
 */
import {
  createFreshState,
  escapeHtml,
  loadState,
  openConfirmDialog,
  saveState,
  showToast,
} from './state.js';
import { bindCreatorEvents, renderCreatorView } from './creatorView.js';
import { bindExplorerEvents, renderExplorerView } from './explorerView.js';
import { bindSandboxEvents, renderSandboxView } from './sandboxView.js';

const state = loadState();

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme === 'paper' ? 'paper' : 'ink');
}

function renderTopBar() {
  const topBar = document.getElementById('top-bar');
  const activeWorldBadge = state.activeWorld ? `· ${state.activeWorld.name}` : '· 开天立界台';
  const worldCount = (state.activeWorld ? 1 : 0) + (state.aiWorlds?.length || 0);
  const runBadge = state.playerRun ? '· 异界历练中' : `· ${worldCount} 座活界`;

  topBar.innerHTML = `
    <div class="top-bar-row">
      <div class="brand-block">
        <span class="brand-seal">道</span>
        <div class="brand-title-wrap">
          <h1 class="brand-title">造世界 · 弈道盘双视角沙盒</h1>
          <div class="brand-sub">《这仙我修定了》超脱辟界 × 48 幕异界奇遇 × 4 招手打弈道盘</div>
        </div>
      </div>
      <div class="top-tools">
        <button type="button" class="tool-chip" id="btn-theme-toggle" data-top="toggle-theme">
          ${state.theme === 'paper' ? '切至玄墨金' : '切至宣纸朱'}
        </button>
        <button type="button" class="tool-chip" id="btn-reset-all" data-top="reset-all">
          重置超脱家底
        </button>
      </div>
    </div>

    <nav class="view-tabs" aria-label="沙盒视角切换">
      <button type="button" class="view-tab ${state.tab === 'creator' ? 'active' : ''}" data-tab="creator">
        <span class="tab-main">造物主 · 活界</span>
        <span class="tab-sub">${escapeHtml(activeWorldBadge)}</span>
      </button>
      <button type="button" class="view-tab ${state.tab === 'explorer' ? 'active' : ''}" data-tab="explorer">
        <span class="tab-main">降临者 · 异界</span>
        <span class="tab-sub">${escapeHtml(runBadge)}</span>
      </button>
      <button type="button" class="view-tab ${state.tab === 'sandbox' ? 'active' : ''}" data-tab="sandbox">
        <span class="tab-main">沙盘 · 弈道盘</span>
        <span class="tab-sub">· 16/16 门禁</span>
      </button>
    </nav>
  `;

  topBar.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.getAttribute('data-tab');
      commit();
    });
  });

  topBar.querySelector('[data-top="toggle-theme"]')?.addEventListener('click', () => {
    state.theme = state.theme === 'paper' ? 'ink' : 'paper';
    applyTheme();
    commit();
  });

  topBar.querySelector('[data-top="reset-all"]')?.addEventListener('click', () => {
    openConfirmDialog({
      title: '重置超脱家底与诸天沙盒',
      body: '将恢复超脱初始 9 大资粮家底、清空当前世界并重新生成诸天活世界星图，是否确认？',
      confirmText: '确认重置家底',
      cancelText: '再留片刻',
      danger: true,
      onConfirm: () => {
        const prevReport = state.simReport;
        const prevTheme = state.theme;
        const fresh = createFreshState();
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh, { simReport: prevReport, theme: prevTheme });
        showToast('已重置超脱家底与诸天活世界星图！');
        commit();
      },
    });
  });
}

function renderMain() {
  const stage = document.getElementById('main-stage');
  if (state.tab === 'creator') {
    stage.innerHTML = renderCreatorView(state);
    bindCreatorEvents(stage, state, commit);
  } else if (state.tab === 'explorer') {
    stage.innerHTML = renderExplorerView(state);
    bindExplorerEvents(stage, state, commit);
  } else {
    stage.innerHTML = renderSandboxView(state);
    bindSandboxEvents(stage, state, commit);
  }
}

function commit() {
  applyTheme();
  saveState(state);
  renderTopBar();
  renderMain();
}

async function init() {
  applyTheme();
  commit();
  try {
    const res = await fetch(new URL('../../sim-report.json', import.meta.url));
    if (res.ok) {
      state.simReport = await res.json();
      if (state.tab === 'sandbox') renderMain();
    }
  } catch {
    // 离线容错
  }
}

init();
