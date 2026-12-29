/**
 * 4×4 单屏活沙盘主入口（public/js/app.js）
 * 极简顶栏（<= 46px）+ 单屏主舞台路由 + 轻量抽屉与弹窗调度
 */

import {
  getState,
  loadState,
  subscribe,
  setRole,
  toggleTheme,
  openDrawer,
  resetAllState,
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
  const isPaper = st.theme === 'paper';

  bar.innerHTML = `
    <div class="role-switch" role="tablist" aria-label="双视角切换">
      <button type="button" class="role-btn ${st.activeRole === 'creator' ? 'active' : ''}" data-role-tab="creator">造物主</button>
      <button type="button" class="role-btn ${st.activeRole === 'explorer' ? 'active' : ''}" data-role-tab="explorer">闯异界</button>
    </div>
    <div class="top-tools">
      <button type="button" class="seal-btn accent" id="btn-open-assets" title="超脱家底与永寂界碑">家底</button>
      <button type="button" class="seal-btn" id="btn-open-sandbox" title="1v1 弈道盘切磋与 16/16 门禁沙盘">鉴</button>
      <button type="button" class="seal-btn" id="btn-theme-toggle" title="切换玄墨金 / 宣纸朱古风皮肤">${isPaper ? '墨' : '纸'}</button>
      <button type="button" class="seal-btn icon-only" id="btn-reset-all" title="重开全新沙盘">↺</button>
    </div>
  `;

  bar.querySelectorAll('[data-role-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setRole(btn.getAttribute('data-role-tab')));
  });
  bar.querySelector('#btn-open-assets')?.addEventListener('click', () => openDrawer('assets'));
  bar.querySelector('#btn-open-sandbox')?.addEventListener('click', () => openDrawer('sandbox'));
  bar.querySelector('#btn-theme-toggle')?.addEventListener('click', () => toggleTheme());
  bar.querySelector('#btn-reset-all')?.addEventListener('click', () => {
    resetAllState();
    showToast('已重置全新 4×4 活沙盘与超脱家底！');
  });
}

function renderApp() {
  const st = getState();
  document.documentElement.setAttribute('data-theme', st.theme || 'ink');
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
