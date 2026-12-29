/**
 * 《这仙我修定了》造世界 · 修仙世界演化模拟器主入口（public/js/app.js）
 * 严格对齐本体顶栏（宣纸/玉简/玄墨三套真实皮肤切换 + 页内古风二次确认重开）
 */

import {
  UI_THEMES,
  getState,
  loadState,
  subscribe,
  setRole,
  cycleTheme,
  openDrawer,
  loadSimReport,
  showToast,
} from './state.js';
import { renderCreatorView } from './creatorView.js';
import { renderExplorerView } from './explorerView.js';
import { renderDrawerModal } from './drawers.js';

function renderTopBar() {
  const bar = document.getElementById('top-bar');
  if (!bar) return;
  const st = getState();
  const themeObj = UI_THEMES.find((t) => t.id === st.uiTheme) || UI_THEMES[0];

  bar.innerHTML = `
    <div class="role-switch segmented" role="tablist" aria-label="双视角切换">
      <button type="button" class="seg ${st.activeRole === 'creator' ? 'is-active' : ''}" data-role-tab="creator">造物主·演世</button>
      <button type="button" class="seg ${st.activeRole === 'explorer' ? 'is-active' : ''}" data-role-tab="explorer">域外·降生</button>
    </div>
    <div class="top-tools">
      <button type="button" class="mini" id="btn-open-assets" title="九项超脱家底、道果与永寂界碑">家底</button>
      <button type="button" class="mini" id="btn-open-codex" title="世界生态、六大暗法则与异界生存指南">图鉴</button>
      <button type="button" class="mini is-theme" id="btn-theme-toggle" title="切换本体皮肤：玄墨 / 宣纸 / 玉简">${themeObj.name}</button>
      <button type="button" class="mini" id="btn-reset-all" title="重开全新沙盘">重开</button>
    </div>
  `;

  bar.querySelectorAll('[data-role-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setRole(btn.getAttribute('data-role-tab')));
  });
  bar.querySelector('#btn-open-assets')?.addEventListener('click', () => openDrawer('assets'));
  bar.querySelector('#btn-open-codex')?.addEventListener('click', () => openDrawer('codex'));
  bar.querySelector('#btn-theme-toggle')?.addEventListener('click', () => {
    cycleTheme();
    const cur = UI_THEMES.find((t) => t.id === getState().uiTheme);
    showToast(`已切换本体皮肤：【${cur?.desc || cur?.name}】`, 'info');
  });
  bar.querySelector('#btn-reset-all')?.addEventListener('click', () => openDrawer('confirm-reset'));
}

function renderApp() {
  const st = getState();
  document.documentElement.dataset.ui = st.uiTheme || 'a';
  renderTopBar();

  const stage = document.getElementById('main-stage');
  if (stage) {
    if (st.activeRole === 'creator') renderCreatorView(stage);
    else renderExplorerView(stage);
  }

  renderDrawerModal();
}

function bootstrap() {
  loadState();
  subscribe(renderApp);
  renderApp();
  loadSimReport();
}

bootstrap();
