/**
 * 【域外 · 降生异界修仙】本体原生像素界面（public/js/explorerView.js）
 *
 * - 诸天万界星图（严格零泄密！）：上半屏 16-bit 三面古界镜并立画布（点击镜面切换世界）+ 3 界名录 + 令符与打法 + 底栏鎏金入界大钮
 * - 异界修仙主屏（底栏 4 格：历练 / 宗门 / 六域 / 黑市）：
 *   1. 历练：16-bit 异界实景风景小人画布 + 风闻条 + 雷劫/破律/明账结算 + 叙事正文卷轴 + 2×3 像素图标行动格
 *   2. 宗门：本域宗门（飞檐图标，拜入留在当前页不踢走，绝无「魔道 · 魔道」重复）+ 本域活人（16×16 像素小人头像）
 *   3. 六域：16-bit 六域山河探索画布（迷雾零泄密，点击相邻域直接御风迁徙）+ 六域虚线连通名录
 *   4. 黑市：独立底栏直达，含破律绝招、诸天情报挂卖与购买、本域前人血书残碑
 */

import {
  BALANCE,
  COMBAT_STYLE_BY_ID,
  WORLD_TIER_BY_ID,
} from '../../src/engine/worldConfig.js';
import {
  getStarMapWorldPreview,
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
  settleAiIntelDemand,
  resolveInvaderTribulation,
} from '../../src/engine/invaderLife.js';
import {
  getState,
  notify,
  getStarMapWorlds,
  findWorldBundleById,
  refreshForeignWorld,
  syncPlayerExplorerToAssets,
  setExplorerTab,
  toggleSceneFolded,
  scrollToTopInstant,
  openDrawer,
  showToast,
  fmtYearShort,
  escHtml,
} from './state.js';
import {
  iconHtml,
  renderPixelAvatar,
  drawSeaMirrors,
  drawRegionScene,
  drawSixRegionsMap,
  SIX_REGION_POS,
  mountPixelCanvas,
} from './pixelArt.js';
import { openYidaoBattleModal } from './yidaoModal.js';

/** 供底栏鎏金大主按钮直接调用：分神降生踏入所选活界 */
export function enterSelectedForeignWorld() {
  const st = getState();
  const entries = getStarMapWorlds();
  const selectedEntry = entries.find((e) => e.world.id === st.explorerSelectedWorldId) || entries[0];
  if (!selectedEntry) return;
  const w = selectedEntry.world;
  const styleCfg = st.explorerStyleConfig;
  const styleMeta = COMBAT_STYLE_BY_ID[styleCfg.styleId] || COMBAT_STYLE_BY_ID.karma_reckon;
  const res = enterWorldAsInvader(w, {
    name: '太初分神',
    mode: st.explorerTokenMode,
    archetype: 'manual_player',
    styleId: styleCfg.styleId,
    main: styleMeta.main,
    slots: [...styleCfg.slots],
    combatIntelligence: 0.85,
  });
  if (!res.ok) {
    showToast(res.reason || '入界失败', 'warn');
    return;
  }
  res.explorer.log.push('初降异界，不妨先游历打探此界风闻、拜入宗门苦修，摸清暗律与界心方位再定进退。');
  syncPlayerExplorerToAssets(res.explorer, w.name);
  st.activeExplorerRun = {
    worldId: w.id,
    invaderId: res.explorer.id,
    isOwnWorld: selectedEntry.isOwnWorld,
  };
  st.explorerTab = 'cultivate';
  st.expandedNpcId = null;
  notify();
  scrollToTopInstant();
  showToast(`分神降生「${w.name}」（已扣押金 ${res.explorer.ticketPaidYi} 亿），压境自【${res.explorer.realmName}】起步！`, 'ok');
}

// =========================================================================
// 一、诸天万界星图（3 面古界镜像素画布 + 严格零泄密）
// =========================================================================

function renderStarMap(stage) {
  const st = getState();
  const entries = getStarMapWorlds();
  if (!entries.some((e) => e.world.id === st.explorerSelectedWorldId) && entries.length > 0) {
    st.explorerSelectedWorldId = entries[0].world.id;
  }

  const selIdx = Math.max(0, entries.findIndex((e) => e.world.id === st.explorerSelectedWorldId));
  const selectedEntry = entries[selIdx] || entries[0];
  const selWorld = selectedEntry?.world;
  const selPreview = selWorld ? getStarMapWorldPreview(selWorld) : null;
  const tier = selWorld ? WORLD_TIER_BY_ID[selWorld.tierId] : null;
  const raiderTicket = selPreview && tier ? (selPreview.prizePoolValueYi * tier.entryTicketRatio).toFixed(2) : '0';
  const rangerTicket = selPreview ? (selPreview.prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(2) : '0';
  const expStyle = COMBAT_STYLE_BY_ID[st.explorerStyleConfig.styleId] || COMBAT_STYLE_BY_ID.karma_reckon;

  const mirrorHotspots = entries.slice(0, 3).map((entry, idx) => {
    const pv = getStarMapWorldPreview(entry.world);
    const leftPct = 18.75 + idx * 31.25;
    const isSel = idx === selIdx;
    return `
      <button type="button"
        class="mirror-hotspot ${isSel ? 'is-selected' : ''}"
        style="left:${leftPct}%;"
        data-star-world="${escHtml(pv.id)}"
        aria-label="选择${escHtml(pv.name)}">
        <span>${escHtml(pv.name)}</span>
      </button>
    `;
  }).join('');

  const cardsHtml = entries.map((entry) => {
    const pv = getStarMapWorldPreview(entry.world);
    const active = pv.id === st.explorerSelectedWorldId;
    const isEnded = pv.phase !== 'open';
    return `
      <button type="button" class="star-card ${active ? 'is-active' : ''}" data-star-world="${escHtml(pv.id)}">
        <div class="star-head">
          <b>${escHtml(pv.name)}${entry.isOwnWorld ? ' <em class="own-tag">本尊亲造</em>' : ''}</b>
          <span class="star-pool">催熟池 ${pv.prizePoolValueYi.toFixed(1)} 亿</span>
        </div>
        <div class="star-meta">
          <span>${escHtml(pv.ecologyName)} · 演 ${escHtml(fmtYearShort(pv.yearsEvolved))}</span>
          <span>准入 ${escHtml(pv.realmCapLabel)} · 陨 ${pv.fallenInvaderCount} · 余 ${pv.remainingOpenHours}h</span>
        </div>
        <p class="star-omen">${escHtml(pv.externalOmens.join(' '))}</p>
        ${isEnded ? '<span class="star-ended-tag">此界已定局 · 点下方可焕新</span>' : ''}
      </button>
    `;
  }).join('');

  stage.innerHTML = `
    <div class="starmap-shell">
      <div class="starmap-col-left">
        <!-- 上半屏 16-bit 界海 · 三面古界镜并立画布 -->
        <section class="scene-banner ${st.sceneFolded ? 'is-folded' : ''}">
          ${st.sceneFolded ? '' : `
            <div class="px-map-wrap">
              <canvas id="starmap-mirrors-canvas" class="px-canvas" aria-label="诸天万界古界镜像素画布"></canvas>
              <div class="mirror-hotspots-layer">${mirrorHotspots}</div>
            </div>
          `}
          <div class="scene-overlay-top is-compact">
            <span class="scene-sub-pill">诸天界海 · 点古界镜择界</span>
            <span class="scene-corner-badge">仅见外部天象</span>
          </div>
          <button type="button" class="scene-fold-btn" id="btn-toggle-scene-fold">
            ${st.sceneFolded ? 'v 展开古界镜实景' : '^ 收起实景'}
          </button>
        </section>

        <div class="sec-head"><span>诸天活界名录</span><small>暗律与界心须入界亲探</small></div>
        <section class="px-frame starmap-list-panel">
          <div class="star-list">${cardsHtml}</div>
        </section>
      </div>

      <div class="starmap-col-right">
        <div class="sec-head"><span>入界令符与分神打法</span><small>押金随所选界催熟池浮动</small></div>
        <section class="px-frame starmap-order-panel">
          <div class="token-grid">
            <button type="button" class="token-card ${st.explorerTokenMode === 'raider' ? 'is-active' : ''}" data-pick-token="raider">
              <div class="token-top">
                <span class="choice-row">${iconHtml('sword')}<b>破核劫令</b></span>
                <small>押金 ${raiderTicket} 亿</small>
              </div>
              <p>可斩老祖、直捣界心，赢则 100% 掠走造物主全部催熟池！</p>
            </button>
            <button type="button" class="token-card ${st.explorerTokenMode === 'ranger' ? 'is-active' : ''}" data-pick-token="ranger">
              <div class="token-top">
                <span class="choice-row">${iconHtml('bag')}<b>游侠行令</b></span>
                <small>轻押 ${rangerTicket} 亿</small>
              </div>
              <p>不可强攻界心，专采奇珍、探暗律挂黑市卖情报稳赚撤离。</p>
            </button>
          </div>

          <div class="gen-avatar-row">
            <button type="button" class="choice-bar-btn" id="btn-exp-style">
              <span class="choice-bar-left">${iconHtml('art')}<span>分神 4 招打法 · <b>${escHtml(expStyle.name)}</b></span></span>
              <em>调流派与藏招 ›</em>
            </button>
          </div>
        </section>
      </div>
    </div>
  `;

  if (!st.sceneFolded) {
    const cv = stage.querySelector('#starmap-mirrors-canvas');
    mountPixelCanvas('starmap-mirrors', cv, drawSeaMirrors, () => {
      const cur = getState();
      const list = getStarMapWorlds();
      const sIdx = Math.max(0, list.findIndex((e) => e.world.id === cur.explorerSelectedWorldId));
      return {
        mode: 'starmap',
        selIdx: sIdx,
        items: list.slice(0, 3).map((e) => ({
          ecoId: e.world.ecologyId,
          ended: e.world.phase !== 'open',
        })),
      };
    });
  }

  stage.querySelector('#btn-toggle-scene-fold')?.addEventListener('click', () => toggleSceneFolded());
  stage.querySelectorAll('[data-star-world]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.explorerSelectedWorldId = btn.getAttribute('data-star-world');
      notify();
    });
  });
  stage.querySelectorAll('[data-pick-token]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.explorerTokenMode = btn.getAttribute('data-pick-token');
      notify();
    });
  });
  stage.querySelector('#btn-exp-style')?.addEventListener('click', () => {
    openDrawer('avatar', { target: 'explorer' });
  });
}

// =========================================================================
// 二、已入界 · 本体同款异界修仙（底栏 4 格：历练 / 宗门 / 六域 / 黑市）
// =========================================================================

function renderActiveInvader(stage) {
  const st = getState();
  const run = st.activeExplorerRun;
  const bundle = findWorldBundleById(run.worldId);
  if (!bundle) {
    st.activeExplorerRun = null;
    renderStarMap(stage);
    return;
  }

  const { world, ownerCreator, isOwnWorld } = bundle;
  const view = getInvaderView(world, run.invaderId);
  if (!view) {
    st.activeExplorerRun = null;
    renderStarMap(stage);
    return;
  }

  const exp = view.explorer;
  const reg = view.currentRegion;
  const isActive = exp.status === 'active';
  const curTab = st.explorerTab === 'log' ? 'cultivate' : st.explorerTab === 'locals' ? 'sect' : (st.explorerTab || 'cultivate');
  const hasCoreHere = Boolean(exp.confirmedCoreRegionId === reg.id && !exp.isRanger);
  const unbrokenKnown = (exp.knownDarkLawDetails || []).filter((d) => !d.isBroken);
  const brokenKnown = (exp.knownDarkLawDetails || []).filter((d) => d.isBroken);
  const realExp = world.explorers.find((e) => e.id === exp.id);

  const settleAfterAction = (opts = {}) => {
    if (!realExp) return;
    const sales = settleAiIntelDemand(world, realExp.id, opts);
    syncPlayerExplorerToAssets(realExp, world.name);
    for (const s of sales) showToast(s.text, 'gold');
  };

  const doRetreat = () => {
    if (realExp) {
      const sales = settleAiIntelDemand(world, realExp.id, { onRetreat: true });
      for (const s of sales) showToast(s.text, 'gold');
    }
    const r = retreatFromWorld(world, ownerCreator, exp.id);
    if (!r.ok) showToast(r.reason, 'warn');
    else {
      syncPlayerExplorerToAssets(r.explorer, world.name);
      showToast(`抽身离界，净盈亏 ${r.netProfitYi >= 0 ? '+' : ''}${r.netProfitYi.toFixed(2)} 亿（已同步至超脱家底）！`, 'ok');
    }
    notify();
    scrollToTopInstant();
  };

  // 通用预警雷劫条
  const tribHtml = isActive && exp.pendingTribulation ? `
    <section class="trib-alert-bar">
      <div class="trib-title">${iconHtml('thunder')}<span>${escHtml(exp.pendingTribulation.warning)}</span></div>
      <div class="trib-actions">
        <button type="button" class="mini" data-trib="dodge" ${exp.stepsLeft <= 0 ? 'disabled' : ''}>散宝避雷(-1步)</button>
        <button type="button" class="mini" data-trib="hold">停步结印</button>
        <button type="button" class="mini is-primary" data-trib="temper">硬扛淬体</button>
      </div>
    </section>
  ` : '';

  // 通用退场/破核/陨落逐行明账结算卡
  let settledHtml = '';
  if (!isActive) {
    const rawLoot = Number(exp.lootValueYi || 0);
    const keepLoot = exp.status === 'dead' ? 0 : Number((exp.keepLootYi ?? Number((rawLoot * (1 - BALANCE.economy.retreatTollRatio)).toFixed(2))));
    const tollYi = exp.status === 'dead' ? 0 : Number((exp.retreatTollYi ?? Number((rawLoot - keepLoot).toFixed(2))));
    const plunderYi = exp.status === 'broke_core' ? Number(exp.plunderYi || world.prizePoolValueYi || 0) : 0;
    const intelEarned = Number(exp.intelEarnedYi || 0);
    const ticketPaid = Number(exp.ticketPaidYi || 0);
    const intelSpent = Number(exp.intelSpentYi || 0);
    const outcomeTitle =
      exp.status === 'broke_core' ? '破核灭界 · 满载而归！'
      : exp.status === 'retreated' || exp.status === 'evacuated' ? '抽身离界 · 安全脱身'
      : '分神陨落 · 遗血残碑';
    const outcomeCls = exp.status === 'broke_core' ? 'is-win' : exp.status === 'dead' ? 'is-lose' : 'is-safe';

    settledHtml = `
      <section class="px-frame exp-settle-card ${outcomeCls}">
        <div class="settle-head">
          <h3>${outcomeTitle}</h3>
          <span class="settle-net ${exp.netProfitYi >= 0 ? 'is-pos' : 'is-neg'}">
            净盈亏 ${exp.netProfitYi >= 0 ? '+' : ''}${exp.netProfitYi.toFixed(2)} 亿
          </span>
        </div>
        ${exp.deathCause ? `<p class="settle-cause">${escHtml(exp.deathCause)}</p>` : ''}
        <div class="settle-ledger">
          <div><span>界内摸得奇珍</span><b>${rawLoot.toFixed(2)} 亿</b></div>
          ${exp.status === 'dead'
            ? `<div><span>身陨遗失奇珍</span><b>-${rawLoot.toFixed(2)} 亿</b></div>`
            : `<div><span>过界折损 (-15%)</span><b>-${tollYi.toFixed(2)} 亿</b></div>`
          }
          ${plunderYi > 0 ? `<div><span>破核掠得催熟池 (9项全收)</span><b>+${plunderYi.toFixed(2)} 亿</b></div>` : ''}
          <div><span>黑市卖情报进账</span><b>+${intelEarned.toFixed(2)} 亿</b></div>
          <div><span>入场押金</span><b>-${ticketPaid.toFixed(2)} 亿</b></div>
          ${intelSpent > 0 ? `<div><span>黑市购情报支出</span><b>-${intelSpent.toFixed(2)} 亿</b></div>` : ''}
          <div class="is-total"><span>本趟实际净盈亏</span><b>${exp.netProfitYi >= 0 ? '+' : ''}${exp.netProfitYi.toFixed(2)} 亿</b></div>
        </div>
        <div class="settle-sync-note">✦ 本趟净盈亏${plunderYi > 0 ? '及掠得 9 项家当' : ''}已同步入账至「超脱家底」</div>
        <button type="button" class="cta-gold-btn" id="btn-back-starmap">
          <strong>返回诸天星图 · 再闯他界</strong>
          <small>已结清此界因果，重返诸天择新界</small>
        </button>
      </section>
    `;
  }

  // =========================================================================
  // 子页 1：历练主屏（异界像素实景 + 风闻条 + 正文卷轴 + 2×3 像素图标行动格）
  // =========================================================================
  if (curTab === 'cultivate') {
    const latestRumor = exp.heardRumors[exp.heardRumors.length - 1]?.text || reg.flavor;
    const counterBanners = isActive && unbrokenKnown.length > 0 ? `
      <div class="counter-banner-list">
        ${unbrokenKnown.map((law) => `
          <div class="counter-banner">
            <div>
              <b>已识破暗律【${escHtml(law.name)}】</b>
              <small>${escHtml(law.counterDesc)}</small>
            </div>
            <button type="button" class="mini is-primary" data-break-law="${escHtml(law.id)}">悟「${escHtml(law.counterName)}」</button>
          </div>
        `).join('')}
      </div>
    ` : '';

    const brokenBadges = brokenKnown.length > 0 ? `
      <div class="broken-law-strip">
        <span>已反利用暗律：</span>${brokenKnown.map((l) => `<span class="jade-pill">${escHtml(l.name)}·${escHtml(l.counterName)}</span>`).join(' ')}
      </div>
    ` : '';

    const logs = [...exp.log].reverse().slice(0, 20);
    const pillHint = exp.brokenWorldLaws.includes('ni_dan') || exp.knownDarkLaws.includes('ni_dan')
      ? '戒丹吐纳回血'
      : `余丹 ${exp.pills} 枚 · 疗伤`;

    const actionsHtml = isActive ? `
      <div class="sec-head"><span>眼下可办</span><small>${escHtml(reg.name)} · 灵气 ${reg.aura}</small></div>
      <div class="hub-grid cols-2 exp-action-grid">
        <button type="button" class="choice" id="btn-exp-cultivate" ${exp.pendingTribulation || exp.stepsLeft <= 0 ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('cave')}<span class="label">闭关修炼</span></span>
          <span class="hint">灵气${reg.aura} · 破境涨战力</span>
        </button>
        <button type="button" class="choice" id="btn-exp-roam" ${exp.pendingTribulation || exp.stepsLeft <= 0 ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('region')}<span class="label">游历打探</span></span>
          <span class="hint">听风闻 · 奇珍余 ${reg.specialtyLeft}</span>
        </button>
        <button type="button" class="choice" id="btn-exp-pill" ${exp.pendingTribulation ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('pill')}<span class="label">服丹调息</span></span>
          <span class="hint">${escHtml(pillHint)}</span>
        </button>
        <button type="button" class="choice" id="btn-exp-locals" ${exp.pendingTribulation ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('sect')}<span class="label">本域交涉</span></span>
          <span class="hint">宗门 ${reg.localSects.length} · 活人 ${reg.localNpcs.length}</span>
        </button>
        <button type="button" class="choice" id="btn-exp-travel" ${exp.pendingTribulation ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('flee')}<span class="label">迁徙他域</span></span>
          <span class="hint">御风跨六域山河</span>
        </button>
        ${hasCoreHere ? `
          <button type="button" class="choice is-primary is-extract-pulse" id="btn-exp-assault" ${exp.pendingTribulation ? 'disabled' : ''}>
            <span class="choice-row">${iconHtml('sword')}<span class="label">直捣界心！</span></span>
            <span class="hint">决战化身夺 ${view.prizePoolValueYi.toFixed(1)} 亿</span>
          </button>
        ` : `
          <button type="button" class="choice" id="btn-exp-retreat">
            <span class="choice-row">${iconHtml('bag')}<span class="label">抽身离界</span></span>
            <span class="hint">奇珍 ${exp.lootValueYi.toFixed(2)}亿(折15%)</span>
          </button>
        `}
      </div>
    ` : '';

    stage.innerHTML = `
      <div class="exp-live-layout">
        <div class="exp-col-left">
          <!-- 上半屏 16-bit 异界实景画布 -->
          <section class="scene-banner ${st.sceneFolded ? 'is-folded' : ''}">
            ${st.sceneFolded ? '' : `<canvas id="exp-region-canvas" class="px-canvas" aria-label="异界实景16-bit像素画布"></canvas>`}
            <div class="scene-overlay-top">
              <div class="scene-name-grp">
                <span class="scene-big-name">${escHtml(reg.name)}</span>
                <span class="scene-sub-pill">${escHtml(reg.terrain)} · 灵${reg.aura}</span>
              </div>
              <span class="scene-corner-badge">${hasCoreHere ? '★ 界心在此' : escHtml(world.name)}</span>
            </div>
            <button type="button" class="scene-fold-btn" id="btn-toggle-scene-fold">
              ${st.sceneFolded ? 'v 展开异界实景' : '^ 收起实景'}
            </button>
          </section>

          <div class="rumor-bar">
            <span class="rumor-k">[茶馆风闻]</span>
            <span class="rumor-txt">${escHtml(latestRumor)}</span>
          </div>

          ${tribHtml}
          ${settledHtml}
          ${counterBanners}
          ${brokenBadges}
        </div>

        <div class="exp-col-right">
          <section class="story-scroll exp-story-box">
            <div class="scene-head-inline">
              <span class="scene-title-sm">${escHtml(reg.name)} · 历练行止</span>
              ${isActive ? `<button type="button" class="mini" id="btn-hud-retreat">抽身离界</button>` : ''}
            </div>
            <div class="exp-story-list">
              ${logs.map((line, i) => `<p class="exp-log-p ${i === 0 ? 'is-latest' : ''}">${escHtml(line)}</p>`).join('')}
            </div>
          </section>

          ${actionsHtml}
        </div>
      </div>
    `;

    if (!st.sceneFolded) {
      const cv = stage.querySelector('#exp-region-canvas');
      mountPixelCanvas('exp-region', cv, drawRegionScene, () => ({
        regionId: reg.id,
        isRanger: exp.isRanger,
        hasTribulation: Boolean(exp.pendingTribulation),
        pose: exp.steps % 2 === 1 ? 'meditate' : 'stand',
      }));
    }

    stage.querySelector('#btn-toggle-scene-fold')?.addEventListener('click', () => toggleSceneFolded());
    bindCommonInvaderEvents(stage, world, ownerCreator, exp, settleAfterAction, doRetreat, isOwnWorld);

    stage.querySelector('#btn-exp-cultivate')?.addEventListener('click', () => {
      const r = cultivate(world, ownerCreator, exp.id);
      if (!r.ok) showToast(r.reason, 'warn');
      else {
        if (r.brokeCount > 0) showToast(`破境成功！晋升【${r.newRealmName || r.explorer?.realmName}】！`, 'gold');
        settleAfterAction();
      }
      notify();
    });
    stage.querySelector('#btn-exp-roam')?.addEventListener('click', () => {
      const r = roamAndInvestigate(world, ownerCreator, exp.id, { takeTreasure: true });
      if (!r.ok) showToast(r.reason, 'warn');
      else {
        if (r.brokeCount > 0) showToast(`游历顿悟破境【${r.newRealmName || r.explorer?.realmName}】！`, 'gold');
        else if (r.lootedYi > 0) showToast(`游历寻得奇珍，折值 +${r.lootedYi} 亿！`, 'gold');
        settleAfterAction();
      }
      notify();
    });
    stage.querySelector('#btn-exp-pill')?.addEventListener('click', () => {
      const r = takePill(world, ownerCreator, exp.id);
      if (!r.ok) showToast(r.reason, 'warn');
      else {
        if (r.poisoned) showToast('不好！误触【逆丹毒】，灵丹竟化黑火反噬！', 'danger');
        else showToast(`调息恢复 ${Math.round((r.healedPct || 0) * 100)}% 气血！`, 'ok');
        settleAfterAction();
      }
      notify();
    });
    stage.querySelector('#btn-exp-locals')?.addEventListener('click', () => setExplorerTab('sect'));
    stage.querySelector('#btn-exp-travel')?.addEventListener('click', () => setExplorerTab('map'));
    stage.querySelector('#btn-exp-assault')?.addEventListener('click', () => {
      const r = assaultWorldCore(world, ownerCreator, exp.id, { interactive: true });
      if (!r.ok) {
        showToast(r.reason || '强攻失败', 'warn');
        notify();
        return;
      }
      openYidaoBattleModal({
        session: r.interactiveSession,
        title: '终局决战 · 直捣世界本源核心',
        subtitle: `胜则 100% 掠走 ${view.prizePoolValueYi.toFixed(1)} 亿催熟池全部家当！`,
        foeIsElder: true,
        onComplete: (fightRes) => {
          const fin = r.finalize(fightRes);
          st.explorerTab = 'cultivate';
          settleAfterAction({ onRetreat: true });
          if (fin.won) showToast('破核灭界！9 项催熟池家当已同步入账至超脱家底！', 'gold');
          else showToast('力竭败于天道化身，分神陨落！', 'danger');
          notify();
        },
      });
    });
    return;
  }

  // =========================================================================
  // 子页 2：本域宗门与活人（本体世家/同道名录风 + 16×16 像素小人头像）
  // =========================================================================
  if (curTab === 'sect') {
    const sectsHtml = reg.localSects.map((s) => {
      const isMine = exp.joinedSectId === s.id;
      const daoAlignTxt = s.daoLabel === s.alignment ? `${s.daoLabel} · 嗜杀` : `${s.daoLabel} · ${s.alignment}`;
      return `
        <div class="dashed-row sect-row">
          <div class="avatar-box is-sect-ico">${iconHtml('sect')}</div>
          <div class="row-main">
            <div class="row-top">
              <b>${escHtml(s.name)}</b>
              <span class="role-badge ${s.alignment === '魔道' ? 'is-red' : 'is-jade'}">${escHtml(daoAlignTxt)}</span>
            </div>
            <p class="row-bio">门徒 ${s.disciples} · 占 ${s.regionCount} 域 · ${escHtml(s.history[s.history.length - 1] || '')}</p>
          </div>
          <button type="button" class="mini ${isMine ? '' : 'is-primary'}" data-join-sect="${escHtml(s.id)}" ${!isActive || isMine ? 'disabled' : ''}>
            ${isMine ? '已拜入' : '拜入该宗'}
          </button>
        </div>
      `;
    }).join('') || '<div class="empty-note">本域暂无存活宗门</div>';

    const npcsHtml = reg.localNpcs.map((n) => {
      const isOpen = st.expandedNpcId === n.id;
      const isDemon = n.sectName?.includes('魔') || n.sectName?.includes('血') || n.sectName?.includes('煞');
      return `
        <div class="dashed-row person-row ${n.isPeakElder ? 'is-peak' : ''}">
          <div class="avatar-box">${renderPixelAvatar(n.name, { isPeakElder: n.isPeakElder, isDemon })}</div>
          <div class="row-main">
            <div class="row-top is-clickable" data-toggle-npc="${escHtml(n.id)}">
              <b>${escHtml(n.name)}</b>
              <span class="role-badge ${n.isPeakElder ? 'is-gold' : ''}">${escHtml(n.isPeakElder ? '巅峰老祖' : n.title)}</span>
              <span class="realm-tag">${escHtml(n.realmName)}</span>
              <em class="expand-hint">${isOpen ? '收起▴' : '生平▾'}</em>
            </div>
            <div class="row-sub">
              <span>${n.age}岁 · ${escHtml(n.sectName)} · 战力 ${n.power.toFixed(2)}</span>
            </div>
            ${isOpen ? `
              <div class="npc-life-list">
                ${n.history.map((h) => `<p>• ${escHtml(h)}</p>`).join('')}
              </div>
            ` : ''}
            <div class="row-acts">
              <button type="button" class="mini" data-talk-npc="${escHtml(n.id)}" ${!isActive ? 'disabled' : ''}>请教套话</button>
              <button type="button" class="mini is-primary" data-fight-npc="${escHtml(n.id)}" ${!isActive ? 'disabled' : ''}>斩杀夺宝(弈道盘)</button>
            </div>
          </div>
        </div>
      `;
    }).join('') || '<div class="empty-note">本域暂无在世本土修士</div>';

    stage.innerHTML = `
      ${tribHtml}
      ${settledHtml}
      <div class="sec-head"><span>本域宗门（${escHtml(reg.name)}）</span><small>拜宗可获庇护与功法加持</small></div>
      <section class="px-frame list-panel"><div class="dashed-list">${sectsHtml}</div></section>

      <div class="sec-head"><span>本域活人（${reg.localNpcs.length} 位）</span><small>点姓名阅百年履历 · 套话识暗律</small></div>
      <section class="px-frame list-panel"><div class="dashed-list">${npcsHtml}</div></section>
    `;

    bindCommonInvaderEvents(stage, world, ownerCreator, exp, settleAfterAction, doRetreat, isOwnWorld);

    // 拜入宗门留在当前「宗门」页不踢走！
    stage.querySelectorAll('[data-join-sect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = interactSectOrNpc(world, ownerCreator, exp.id, { subAction: 'join_sect', sectId: btn.getAttribute('data-join-sect') });
        if (!r.ok) showToast(r.reason, 'warn');
        else {
          const extra = r.brokeCount > 0 ? ` 顺势破境【${r.newRealmName || r.explorer?.realmName}】！` : '';
          showToast(`已拜入「${r.sect.name}」！${extra}`, r.brokeCount > 0 ? 'gold' : 'ok');
          settleAfterAction();
        }
        notify();
      });
    });
    stage.querySelectorAll('[data-toggle-npc]').forEach((head) => {
      head.addEventListener('click', () => {
        const nid = head.getAttribute('data-toggle-npc');
        st.expandedNpcId = st.expandedNpcId === nid ? null : nid;
        notify();
      });
    });
    stage.querySelectorAll('[data-talk-npc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = interactSectOrNpc(world, ownerCreator, exp.id, { subAction: 'talk_npc', npcId: btn.getAttribute('data-talk-npc') });
        if (!r.ok) showToast(r.reason, 'warn');
        else {
          st.explorerTab = 'cultivate';
          showToast(r.revealedLaw ? '从活人口中套出惊天暗律秘辛！' : '请教一番，获益匪浅！', r.revealedLaw ? 'gold' : 'info');
          settleAfterAction();
        }
        notify();
      });
    });
    stage.querySelectorAll('[data-fight-npc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = interactSectOrNpc(world, ownerCreator, exp.id, {
          subAction: 'fight_npc',
          npcId: btn.getAttribute('data-fight-npc'),
          interactive: true,
        });
        if (!r.ok) {
          showToast(r.reason, 'warn');
          return;
        }
        openYidaoBattleModal({
          session: r.interactiveSession,
          title: `斗法 · 挑战${r.npc.name}`,
          subtitle: `${exp.realmName} 战 ${r.npc.realmName}${r.npc.isPeakElder ? '（本界巅峰老祖）' : ''}`,
          foeIsElder: Boolean(r.npc.isPeakElder),
          onComplete: (fightRes) => {
            const fin = r.finalize(fightRes);
            st.explorerTab = 'cultivate';
            if (fin.won) showToast(`斩杀「${r.npc.name}」，夺宝 ${fin.lootYi} 亿！`, 'gold');
            else showToast(`不敌「${r.npc.name}」，分神陨落！`, 'danger');
            settleAfterAction();
            notify();
          },
        });
      });
    });
    return;
  }

  // =========================================================================
  // 子页 3：六域山河探索画布（迷雾零泄密 + 一键御风迁徙）
  // =========================================================================
  if (curTab === 'map') {
    const hotspotsHtml = view.mapRegions.map((r) => {
      const pos = SIX_REGION_POS[r.id] || { px: 0.5, py: 0.5 };
      const tag = r.isCurrent ? '身在此域' : r.isConfirmedCore ? '★界心' : r.isReachable ? '可迁徙' : r.visited ? '已踏足' : '未探';
      return `
        <button type="button"
          class="map-hotspot ${r.isCurrent ? 'is-selected' : ''} ${r.isConfirmedCore ? 'is-core' : ''} ${r.isReachable ? 'is-reach' : ''}"
          style="left:${(pos.px * 100).toFixed(1)}%;top:${(pos.py * 100).toFixed(1)}%;"
          data-exp-map-region="${escHtml(r.id)}">
          <span class="mh-name">${escHtml(r.shortName)}${r.isConfirmedCore ? '★' : ''}</span>
          <span class="mh-sub">${tag}</span>
        </button>
      `;
    }).join('');

    const listRows = view.mapRegions.map((r) => `
      <div class="dashed-row map-list-row">
        <div class="row-main">
          <div class="row-top">
            <b>${escHtml(r.name)}</b>
            ${r.isCurrent ? '<span class="role-badge is-gold">身在此域</span>' : ''}
            ${r.isConfirmedCore ? '<span class="role-badge is-red">已探明界心</span>' : ''}
          </div>
          <div class="row-sub">
            <span>${escHtml(r.ownerSectName || '荒域')} · ${r.aura ? `灵气 ${r.aura}` : '灵气未知'}${r.deadPredecessorCount > 0 ? ` · 残碑 ${r.deadPredecessorCount}` : ''}</span>
          </div>
        </div>
        ${r.isCurrent
          ? '<span class="mini is-muted">当前</span>'
          : r.isReachable
            ? `<button type="button" class="mini is-primary" data-exp-map-region="${escHtml(r.id)}" ${!isActive ? 'disabled' : ''}>御风迁徙</button>`
            : '<span class="mini is-muted">隔域</span>'
        }
      </div>
    `).join('');

    stage.innerHTML = `
      ${tribHtml}
      <section class="scene-banner is-map-banner ${st.sceneFolded ? 'is-folded' : ''}">
        ${st.sceneFolded ? '' : `
          <div class="px-map-wrap">
            <canvas id="exp-sixmap-canvas" class="px-canvas is-map" aria-label="异界六域探索像素地形图"></canvas>
            <div class="map-hotspots-layer">${hotspotsHtml}</div>
          </div>
        `}
        <div class="scene-overlay-top is-compact">
          <span class="scene-sub-pill">当前 · ${escHtml(reg.name)}（点相邻域耗 1 步迁徙）</span>
          <span class="scene-corner-badge">精力 ${exp.stepsLeft}/${exp.maxSteps}</span>
        </div>
        <button type="button" class="scene-fold-btn" id="btn-toggle-scene-fold">
          ${st.sceneFolded ? 'v 展开六域山河图' : '^ 收起实景'}
        </button>
      </section>

      <div class="sec-head"><span>六域山河连通</span><small>${escHtml(reg.terrain)} · 特产 ${escHtml(reg.specialty || '灵珍')}</small></div>
      <section class="px-frame list-panel"><div class="dashed-list">${listRows}</div></section>
    `;

    if (!st.sceneFolded) {
      const cv = stage.querySelector('#exp-sixmap-canvas');
      mountPixelCanvas('exp-sixmap', cv, drawSixRegionsMap, () => ({
        mode: 'explorer',
        regions: view.mapRegions,
        selectedId: reg.id,
        darkLaws: exp.knownDarkLaws,
      }));
    }

    stage.querySelector('#btn-toggle-scene-fold')?.addEventListener('click', () => toggleSceneFolded());
    bindCommonInvaderEvents(stage, world, ownerCreator, exp, settleAfterAction, doRetreat, isOwnWorld);
    stage.querySelectorAll('[data-exp-map-region]').forEach((node) => {
      node.addEventListener('click', () => {
        if (!isActive) return;
        const tid = node.getAttribute('data-exp-map-region');
        if (tid === reg.id) return;
        const r = travelRegion(world, ownerCreator, exp.id, tid);
        if (!r.ok) {
          showToast(r.reason, 'warn');
          return;
        }
        st.explorerTab = 'cultivate';
        showToast(`已御风迁徙至【${view.mapRegions.find((x) => x.id === tid)?.name || tid}】！`, 'ok');
        settleAfterAction();
        notify();
      });
    });
    return;
  }

  // =========================================================================
  // 子页 4：残碑黑市（破律绝招 + 情报黑市挂卖/买单 + 前人血书残碑）
  // =========================================================================
  const canPostCore = Boolean(exp.confirmedCoreRegionId && !view.intelMarket.some((m) => m.intelKey === 'core_region'));
  const postableLaws = exp.knownDarkLaws.filter((lid) => !view.intelMarket.some((m) => m.intelKey === `law:${lid}`));

  const marketRows = view.intelMarket.length === 0
    ? '<p class="empty-note">黑市暂无挂单，探明暗律或界心方位后可在此一键挂卖变现。</p>'
    : view.intelMarket.map((m) => {
        const isMine = m.sellerId === exp.id;
        const soldCnt = m.buyerCount || 0;
        const soldGain = Number((m.priceYi * (1 - BALANCE.economy.intelTaxRatio) * soldCnt).toFixed(2));
        const disabled = !isActive || isMine || m.boughtByMe || m.alreadyKnown;
        const btnTxt = isMine
          ? (soldCnt > 0 ? `已成交 +${soldGain.toFixed(2)}亿` : '待成交')
          : m.boughtByMe ? '已购'
          : m.alreadyKnown ? '已掌握'
          : `买 ${m.priceYi}亿`;
        return `
          <div class="dashed-row market-row">
            <div class="row-main">
              <div class="row-top"><b>${escHtml(m.label)}</b></div>
              <div class="row-sub"><span>卖家 ${escHtml(m.sellerName)}${soldCnt > 0 ? ` · 成交 ${soldCnt} 单` : ''}</span></div>
            </div>
            <button type="button" class="mini ${isMine && soldCnt > 0 ? 'market-sold-tag' : !disabled ? 'is-primary' : ''}" data-buy-intel="${escHtml(m.id)}" ${disabled ? 'disabled' : ''}>${btnTxt}</button>
          </div>
        `;
      }).join('');

  stage.innerHTML = `
    ${tribHtml}
    ${settledHtml}

    <div class="sec-head"><span>暗律破法与反制</span><small>已识破 ${exp.knownDarkLaws.length} 条 · 已反利用 ${brokenKnown.length} 条</small></div>
    <section class="px-frame market-box">
      ${unbrokenKnown.length > 0 ? unbrokenKnown.map((law) => `
        <div class="dashed-row">
          <div class="row-main">
            <div class="row-top"><b>${escHtml(law.name)}</b><span class="role-badge is-red">待悟破法</span></div>
            <p class="row-bio">${escHtml(law.counterDesc)}</p>
          </div>
          <button type="button" class="mini is-primary" data-break-law="${escHtml(law.id)}" ${!isActive ? 'disabled' : ''}>悟「${escHtml(law.counterName)}」</button>
        </div>
      `).join('') : ''}
      ${brokenKnown.length > 0 ? brokenKnown.map((law) => `
        <div class="dashed-row">
          <div class="row-main">
            <div class="row-top"><b>${escHtml(law.name)}</b><span class="role-badge is-jade">已悟 · ${escHtml(law.counterName)}</span></div>
            <p class="row-bio">${escHtml(law.counterDesc)}</p>
          </div>
        </div>
      `).join('') : ''}
      ${unbrokenKnown.length === 0 && brokenKnown.length === 0
        ? '<p class="empty-note">尚未识破此界暗律。多在茶馆游历打探、向本土活人请教套话即可发现破绽。</p>'
        : ''}
    </section>

    <div class="sec-head"><span>诸天情报黑市</span><small>90% 归卖家 · 10% 界碑税 · 已收 +${Number(exp.intelEarnedYi || 0).toFixed(2)}亿</small></div>
    <section class="px-frame market-box">
      ${isActive && (canPostCore || postableLaws.length > 0) ? `
        <div class="market-post-row">
          ${canPostCore ? `<button type="button" class="mini is-primary" data-post-intel="core_region">挂卖界心方位</button>` : ''}
          ${postableLaws.map((lid) => {
            const nm = exp.knownDarkLawDetails.find((x) => x.id === lid)?.name || lid;
            return `<button type="button" class="mini is-primary" data-post-intel="law:${escHtml(lid)}">挂卖【${escHtml(nm)}】</button>`;
          }).join('')}
        </div>
      ` : ''}
      <div class="dashed-list">${marketRows}</div>
    </section>

    <div class="sec-head"><span>本域前人血书残碑</span><small>${escHtml(reg.name)} · 共 ${reg.deadPredecessors.length} 通</small></div>
    <section class="px-frame stele-box">
      ${reg.deadPredecessors.length > 0
        ? reg.deadPredecessors.slice(-4).map((d) => `<p class="stele-line">${escHtml(d.text)}</p>`).join('')
        : '<p class="empty-note">本域暂未发现前人陨落残碑，可游历他域或留意黑市秘辛。</p>'
      }
    </section>
  `;

  bindCommonInvaderEvents(stage, world, ownerCreator, exp, settleAfterAction, doRetreat, isOwnWorld);
  stage.querySelectorAll('[data-post-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = postWorldIntel(world, exp.id, btn.getAttribute('data-post-intel'));
      if (!r.ok) showToast(r.reason, 'warn');
      else showToast(`情报已挂上黑市（定价 ${r.listing.priceYi} 亿），推进游历或离界前将自动撮合劫主买单！`, 'ok');
      notify();
    });
  });
  stage.querySelectorAll('[data-buy-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = buyWorldIntel(world, exp.id, btn.getAttribute('data-buy-intel'));
      if (!r.ok) showToast(r.reason, 'warn');
      else {
        syncPlayerExplorerToAssets(realExp, world.name);
        showToast(`购得黑市秘辛「${r.listing.label}」！`, 'gold');
      }
      notify();
    });
  });
}

function bindCommonInvaderEvents(stage, world, ownerCreator, exp, settleAfterAction, doRetreat, isOwnWorld) {
  const st = getState();
  stage.querySelectorAll('[data-trib]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const resp = btn.getAttribute('data-trib');
      const r = resolveInvaderTribulation(world, ownerCreator, exp.id, resp);
      if (!r.ok) showToast(r.reason, 'warn');
      else {
        showToast(r.wasFake ? (r.bonus ? '看穿假劫云，战力 +7%！' : '竟是假劫云！') : '已接下紫霄真天雷！', r.wasFake ? 'gold' : 'info');
        settleAfterAction();
      }
      notify();
    });
  });
  stage.querySelectorAll('[data-break-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.getAttribute('data-break-law');
      const r = breakDarkLaw(world, exp.id, lid);
      if (r.ok) showToast(`已悟透破律绝招「${r.counterName}」！`, 'gold');
      else showToast(r.reason || '反制失败', 'warn');
      notify();
    });
  });
  stage.querySelector('#btn-exp-retreat')?.addEventListener('click', doRetreat);
  stage.querySelector('#btn-hud-retreat')?.addEventListener('click', doRetreat);
  stage.querySelector('#btn-back-starmap')?.addEventListener('click', () => {
    if (!isOwnWorld && (world.phase === 'plundered' || world.phase === 'extracted')) {
      refreshForeignWorld(world.id);
    }
    st.activeExplorerRun = null;
    notify();
    scrollToTopInstant();
  });
}

export function renderExplorerView(stage) {
  const st = getState();
  if (st.activeExplorerRun) renderActiveInvader(stage);
  else renderStarMap(stage);
}
