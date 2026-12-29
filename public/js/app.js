/**
 * 《这仙我修定了》造世界 · 主控外壳（public/js/app.js）
 *
 * 100% 对齐本体三件套骨架：
 * 1. 顶栏 .topbar：正方形像素印章 + 双行世界/分神标题 + 鎏金视角切换 + 家/鉴/≡ 道途菜单
 * 2. 第二层 .mobile-hud：3 根 10 格分格像素进度条 + 单行紧凑属性
 * 3. 底栏 .mobile-nav：演世/活人/入侵/编年 或 历练/宗门/六域/黑市（创世/星图页放鎏金大主按钮）
 */

import {
  BALANCE,
  INVEST_TIERS,
  COMBAT_STYLE_BY_ID,
  WORLD_TIER_BY_ID,
  REGION_BY_ID,
  RESOURCE_META,
} from '../../src/engine/worldConfig.js';
import { canAfford } from '../../src/engine/laws.js';
import { getCreatorWorldView } from '../../src/engine/worldSimCore.js';
import { getInvaderView, getStarMapWorldPreview } from '../../src/engine/invaderLife.js';
import {
  getState,
  loadState,
  subscribe,
  setRole,
  setCreatorTab,
  setExplorerTab,
  openDrawer,
  getDraftPreview,
  getStarMapWorlds,
  findWorldBundleById,
  launchCreatorWorld,
  refreshForeignWorld,
  loadSimReport,
  showToast,
  fmtYearShort,
  escHtml,
} from './state.js';
import { iconHtml } from './pixelArt.js';
import { renderCreatorView } from './creatorView.js';
import { renderExplorerView, enterSelectedForeignWorld } from './explorerView.js';
import { renderDrawerModal } from './drawers.js';

function renderSegBar(label, valText, ratio, toneCls, segs = 10) {
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  const lit = clamped > 0 ? Math.max(1, Math.round(clamped * segs)) : 0;
  let cells = '';
  for (let i = 0; i < segs; i++) {
    cells += `<i class="seg-cell ${i < lit ? `is-on ${toneCls}` : ''}"></i>`;
  }
  return `
    <div class="mhud-bar-box">
      <div class="mhud-bar-head"><span>${escHtml(label)}</span><b class="${toneCls}-txt">${escHtml(valText)}</b></div>
      <div class="mhud-seg-track">${cells}</div>
    </div>
  `;
}

function fmtAuth(v) {
  const n = Number(Number(v || 0).toFixed(2));
  return Math.abs(n * 10 - Math.round(n * 10)) < 1e-6 ? n.toFixed(1) : n.toFixed(2);
}

function computeShellContext(st) {
  const assets = st.creator.assets;
  const xjText = RESOURCE_META.xianjing.fmt(assets.xianjing || 0);

  if (st.activeRole === 'creator') {
    if (!st.creatorWorld) {
      const pv = getDraftPreview();
      const res = pv.resolved;
      const affordable = canAfford(assets, pv.totalCost);
      const ivObj = INVEST_TIERS.find((x) => x.id === st.draft.investTierId) || INVEST_TIERS[1];
      const maxAuth = res.maxAuthority || res.initAuthority || 4;
      return {
        seal: '造',
        title: `${st.draft.name || '玄黄古界'} · 创世`,
        sub: `封${res.tier.sealHours}h · 投${Math.round((ivObj?.ratio || 1) * 100)}% · ${res.realmCapLabel}`,
        bars: [
          renderSegBar('暗律', `${st.draft.darkLaws.length}/${res.allowedDarkLaws}`, st.draft.darkLaws.length / Math.max(1, res.allowedDarkLaws), 'is-hp'),
          renderSegBar('权柄', `${res.initAuthority}/${maxAuth}`, res.initAuthority / Math.max(1, maxAuth), 'is-qi'),
          renderSegBar('催熟', `${pv.prizePoolValueYi.toFixed(1)}亿`, Math.min(1, pv.prizePoolValueYi / 20), 'is-xp'),
        ],
        meta: `<span>晶 <b class="c-gold">${escHtml(xjText)}</b></span><span>星砂 <b class="c-jade">${escHtml(RESOURCE_META.xingsha.fmt(assets.xingsha || 0))}</b></span><span>轮回 <b class="c-azure">${assets.reincarnation || 0}</b></span><span>本源 <b class="c-gold">${assets.world_origin || 0}</b></span>`,
        navKind: 'genesis-cta',
        cta: {
          id: 'btn-open-world',
          title: '开天辟地 · 封门演世',
          sub: affordable
            ? `总耗约 ${pv.totalCostValueYi.toFixed(1)} 亿 · 催熟池 ${pv.prizePoolValueYi.toFixed(1)} 亿`
            : '家底不足 · 请调低投入或减少暗法则',
          disabled: !affordable,
        },
      };
    }

    const w = st.creatorWorld;
    const view = getCreatorWorldView(w);
    const phaseTxt = st.creatorReadyToExtract ? '时满可炼'
      : view.phase === 'sealing' ? '封门演化'
      : view.phase === 'open' ? '界门洞开'
      : view.phase === 'rush' ? '末劫闭门'
      : view.phase === 'extracted' ? '炼界圆满'
      : '界心失守';
    const aliveSects = view.sects.filter((s) => s.alive).length;
    const shieldPct = Math.round((view.coreDefense?.startShieldPct || 0) * 100);
    const clkRatio = Math.min(1, view.clockHour / Math.max(1, view.totalHours));
    const authRatio = Math.min(1, view.authorityPoints / Math.max(1, view.maxAuthorityPoints));

    return {
      seal: '造',
      title: `${view.name} · ${fmtYearShort(view.currentYear).replace('仙年', '年')}`,
      sub: `${phaseTxt} · ${view.clockHour.toFixed(1)}/${view.totalHours}h · 核${REGION_BY_ID[view.coreRegionId]?.shortName || ''}`,
      bars: [
        renderSegBar('界心盾', `${shieldPct}%`, shieldPct / 100, 'is-hp'),
        renderSegBar('权柄', `${fmtAuth(view.authorityPoints)}/${view.maxAuthorityPoints}`, authRatio, 'is-qi'),
        renderSegBar('演世', `${Math.round(clkRatio * 100)}%`, clkRatio, 'is-xp'),
      ],
      meta: `<span>晶 <b class="c-gold">${escHtml(xjText)}</b></span><span>活人 <b class="c-jade">${view.livingNpcs.length}</b></span><span>宗门 <b class="c-azure">${aliveSects}</b></span><span>暗律 <b class="c-red">${view.darkLaws.length}</b></span><span>敌 <b class="c-red">${view.activeInvaders.length}</b></span>`,
      navKind: 'creator-tabs',
      invaderAlert: view.activeInvaders.length > 0,
    };
  }

  // 域外降生视角
  if (!st.activeExplorerRun) {
    const entries = getStarMapWorlds();
    const selEntry = entries.find((e) => e.world.id === st.explorerSelectedWorldId) || entries[0];
    const selWorld = selEntry?.world;
    const pv = selWorld ? getStarMapWorldPreview(selWorld) : null;
    const tier = selWorld ? WORLD_TIER_BY_ID[selWorld.tierId] : null;
    const ticket = pv && tier
      ? (st.explorerTokenMode === 'ranger'
          ? (pv.prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(2)
          : (pv.prizePoolValueYi * tier.entryTicketRatio).toFixed(2))
      : '0';
    const expStyle = COMBAT_STYLE_BY_ID[st.explorerStyleConfig.styleId] || COMBAT_STYLE_BY_ID.karma_reckon;
    const canEnter = Boolean(pv && pv.phase === 'open');

    return {
      seal: '降',
      title: '诸天星图 · 域外降生',
      sub: pv ? `选定「${pv.name}」· 池 ${pv.prizePoolValueYi.toFixed(1)}亿` : '择一活界压境修一世',
      bars: [
        renderSegBar('劫池', pv ? `${pv.prizePoolValueYi.toFixed(1)}亿` : '--', pv ? Math.min(1, pv.prizePoolValueYi / 24) : 0, 'is-xp'),
        renderSegBar('余时', pv ? `${pv.remainingOpenHours}h` : '--', pv ? Math.min(1, Number(pv.remainingOpenHours) / 12) : 0, 'is-qi'),
        renderSegBar('凶险', pv ? `陨${pv.fallenInvaderCount}人` : '--', pv ? Math.min(1, (pv.fallenInvaderCount + 1) / 8) : 0, 'is-hp'),
      ],
      meta: `<span>晶 <b class="c-gold">${escHtml(xjText)}</b></span><span>活界 <b class="c-jade">${entries.length}</b></span><span>令符 <b class="c-azure">${st.explorerTokenMode === 'ranger' ? '游侠令' : '破核令'}</b></span><span>流派 <b class="c-gold">${escHtml(expStyle.name)}</b></span>`,
      navKind: 'starmap-cta',
      cta: canEnter
        ? {
            id: 'btn-enter-world',
            title: `分神降生 · 踏入「${pv.name}」`,
            sub: `${st.explorerTokenMode === 'ranger' ? '游侠行令 · 轻押' : '破核劫令 · 押金'} ${ticket} 亿 · 准入 ${pv.realmCapLabel}`,
            disabled: false,
          }
        : {
            id: 'btn-refresh-foreign',
            title: '重寻新活界 · 焕新星图',
            sub: '当前所选世界已尘埃落定，点此重开一方域外活界',
            disabled: false,
          },
      selEntry,
    };
  }

  // 已入界 · 异界修仙
  const bundle = findWorldBundleById(st.activeExplorerRun.worldId);
  const view = bundle ? getInvaderView(bundle.world, st.activeExplorerRun.invaderId) : null;
  if (!bundle || !view) {
    return {
      seal: '降',
      title: '异界分神',
      sub: '正在重连界域',
      bars: [],
      meta: '',
      navKind: 'explorer-tabs',
      marketAlert: false,
    };
  }
  const { world } = bundle;
  const exp = view.explorer;
  const reg = view.currentRegion;
  const joinedSect = exp.joinedSectId ? world.sects.find((s) => s.id === exp.joinedSectId) : null;
  const hpPct = Math.max(0, Math.min(100, Math.round(exp.hpPct * 100)));
  const xpRatio = exp.xp / Math.max(1, exp.xpToNext);
  const stepRatio = exp.stepsLeft / Math.max(1, exp.maxSteps);
  const remHours = Math.max(0, world.openEndHour - world.clockHour).toFixed(1);
  const hasMarketAlert = exp.status === 'active' && (
    view.intelMarket.some((it) => !it.sold && it.sellerId !== exp.id) ||
    (reg.deadPredecessors.length > 0) ||
    (exp.knownDarkLaws.length > exp.brokenWorldLaws.length)
  );

  const regShort = REGION_BY_ID[reg.id]?.shortName || reg.shortName || reg.name || '';
  return {
    seal: '降',
    title: `${exp.name} · ${exp.realmName}`,
    sub: `${world.name} · ${regShort} · ${exp.isRanger ? '游侠令' : '破核令'}`,
    bars: [
      renderSegBar('气血', `${hpPct}%`, hpPct / 100, 'is-hp'),
      renderSegBar('精力', `${exp.stepsLeft}/${exp.maxSteps}`, stepRatio, 'is-qi'),
      renderSegBar('修为', `${exp.xp}/${exp.xpToNext}`, xpRatio, 'is-xp'),
    ],
    meta: `<span>寿 <b class="c-gold">${Math.round(exp.age)}/${exp.maxAge}岁</b></span><span>珍 <b class="c-jade">${exp.lootValueYi.toFixed(2)}亿</b></span><span>${escHtml(joinedSect ? joinedSect.name.slice(0, 5) : '散修')}</span><span>余 <b class="c-azure">${remHours}h</b></span>`,
    navKind: 'explorer-tabs',
    marketAlert: hasMarketAlert,
  };
}

function renderTopAndHudAndNav(ctx) {
  const st = getState();
  const bar = document.getElementById('top-bar');
  const hud = document.getElementById('mobile-hud');
  const nav = document.getElementById('mobile-nav');

  if (bar) {
    const switchTarget = st.activeRole === 'creator' ? 'explorer' : 'creator';
    const switchLabel = st.activeRole === 'creator' ? '域外' : '造界';
    bar.innerHTML = `
      <div class="brand-group">
        <div class="brand-mark" aria-hidden="true">${escHtml(ctx.seal)}</div>
        <div class="brand-text">
          <div class="year-line">${escHtml(ctx.title)}</div>
          <div class="year-era">${escHtml(ctx.sub)}</div>
        </div>
      </div>
      <div class="top-tools">
        <button type="button" class="top-switch-btn" id="btn-role-switch" data-role-tab="${switchTarget}" title="切换造物主与域外降生视角">${switchLabel}</button>
        <button type="button" class="icon-btn" id="btn-open-assets" title="超脱家底与永寂界碑">家</button>
        <button type="button" class="icon-btn" id="btn-open-codex" title="造世界图鉴与指南">鉴</button>
        <button type="button" class="icon-btn" id="btn-open-menu" title="道途菜单（切换皮肤、切磋、重开）">≡</button>
      </div>
    `;
    bar.querySelector('#btn-role-switch')?.addEventListener('click', () => setRole(switchTarget));
    bar.querySelector('#btn-open-assets')?.addEventListener('click', () => openDrawer('assets'));
    bar.querySelector('#btn-open-codex')?.addEventListener('click', () => openDrawer('codex'));
    bar.querySelector('#btn-open-menu')?.addEventListener('click', () => openDrawer('menu'));
  }

  if (hud) {
    hud.innerHTML = `
      <div class="mhud-bars-3">${ctx.bars.join('')}</div>
      <div class="mhud-meta">${ctx.meta}</div>
    `;
  }

  if (nav) {
    if (ctx.navKind === 'creator-tabs') {
      const cur = st.creatorTab || 'sim';
      const tabs = [
        { id: 'sim', label: '演世', icon: 'region', dot: false },
        { id: 'people', label: '活人', icon: 'char', dot: false },
        { id: 'invaders', label: '入侵', icon: 'sword', dot: Boolean(ctx.invaderAlert) },
        { id: 'chronicle', label: '编年', icon: 'log', dot: false },
      ];
      nav.className = 'mobile-nav is-tabs';
      nav.innerHTML = tabs.map((t) => `
        <button type="button" class="mnav-btn ${cur === t.id ? 'is-active' : ''}" data-creator-nav="${t.id}">
          ${iconHtml(t.icon, 'mnav-ico')}
          <span>${t.label}</span>
          ${t.dot ? '<i class="mnav-dot" aria-label="有新动静"></i>' : ''}
        </button>
      `).join('');
      nav.querySelectorAll('[data-creator-nav]').forEach((b) => {
        b.addEventListener('click', () => setCreatorTab(b.getAttribute('data-creator-nav')));
      });
    } else if (ctx.navKind === 'explorer-tabs') {
      const cur = st.explorerTab === 'log' ? 'cultivate' : st.explorerTab === 'locals' ? 'sect' : (st.explorerTab || 'cultivate');
      const tabs = [
        { id: 'cultivate', label: '历练', icon: 'action', dot: false },
        { id: 'sect', label: '宗门', icon: 'sect', dot: false },
        { id: 'map', label: '六域', icon: 'region', dot: false },
        { id: 'market', label: '黑市', icon: 'market', dot: Boolean(ctx.marketAlert) },
      ];
      nav.className = 'mobile-nav is-tabs';
      nav.innerHTML = tabs.map((t) => `
        <button type="button" class="mnav-btn ${cur === t.id ? 'is-active' : ''}" data-explorer-nav="${t.id}">
          ${iconHtml(t.icon, 'mnav-ico')}
          <span>${t.label}</span>
          ${t.dot ? '<i class="mnav-dot" aria-label="有新情报"></i>' : ''}
        </button>
      `).join('');
      nav.querySelectorAll('[data-explorer-nav]').forEach((b) => {
        b.addEventListener('click', () => setExplorerTab(b.getAttribute('data-explorer-nav')));
      });
    } else {
      // 创世页 / 星图页：本体轮回塔式鎏金大主按钮栏
      nav.className = 'mobile-nav is-cta';
      nav.innerHTML = `
        <button type="button" class="cta-gold-btn" id="${ctx.cta.id}" ${ctx.cta.disabled ? 'disabled' : ''}>
          <strong>${escHtml(ctx.cta.title)}</strong>
          <small>${escHtml(ctx.cta.sub)}</small>
        </button>
      `;
      if (ctx.navKind === 'genesis-cta') {
        nav.querySelector('#btn-open-world')?.addEventListener('click', () => launchCreatorWorld());
      } else if (ctx.navKind === 'starmap-cta') {
        nav.querySelector('#btn-enter-world')?.addEventListener('click', () => enterSelectedForeignWorld());
        nav.querySelector('#btn-refresh-foreign')?.addEventListener('click', () => {
          const sel = ctx.selEntry;
          if (sel?.world && !sel.isOwnWorld) {
            refreshForeignWorld(sel.world.id);
            showToast('已重寻一方新演成的域外活界！', 'ok');
          }
        });
      }
    }
  }
}

function renderApp() {
  const st = getState();
  document.documentElement.dataset.ui = st.uiTheme || 'a';

  const ctx = computeShellContext(st);
  renderTopAndHudAndNav(ctx);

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
