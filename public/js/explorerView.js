/**
 * 【域外 · 降生异界修仙】主界面（public/js/explorerView.js）
 *
 * 100% 复刻《这仙我修定了》本体修仙手感：
 * 1. 未入界 · 诸天万界星图：展示 3 座活界，严格只读 getStarMapWorldPreview（绝对零暗法则与策略名泄密！）
 * 2. 已入界 · 本体同款异界修仙：顶部人物 HUD + 雷劫拆招条 + 中部三切正文卷轴（历练实录/本域宗门与活人/山河舆图与黑市）+ 底部 2×3 行动钮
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
  scrollToTopInstant,
  openDrawer,
  showToast,
  fmtYearShort,
  escHtml,
} from './state.js';
import { renderExplorerMapSvg } from './mapSvg.js';
import { openYidaoBattleModal } from './yidaoModal.js';

// =========================================================================
// 一、诸天万界星图（严格零泄密）
// =========================================================================

function renderStarMap(stage) {
  const st = getState();
  const entries = getStarMapWorlds();
  if (!entries.some((e) => e.world.id === st.explorerSelectedWorldId) && entries.length > 0) {
    st.explorerSelectedWorldId = entries[0].world.id;
  }

  const selectedEntry = entries.find((e) => e.world.id === st.explorerSelectedWorldId) || entries[0];
  const selWorld = selectedEntry?.world;
  const selPreview = selWorld ? getStarMapWorldPreview(selWorld) : null;
  const tier = selWorld ? WORLD_TIER_BY_ID[selWorld.tierId] : null;
  const raiderTicket = selPreview && tier ? (selPreview.prizePoolValueYi * tier.entryTicketRatio).toFixed(2) : '0';
  const rangerTicket = selPreview ? (selPreview.prizePoolValueYi * BALANCE.economy.rangerTicketRatio).toFixed(2) : '0';
  const expStyle = COMBAT_STYLE_BY_ID[st.explorerStyleConfig.styleId] || COMBAT_STYLE_BY_ID.karma_reckon;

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
          <span>准入 ${escHtml(pv.realmCapLabel)} · 陨落 ${pv.fallenInvaderCount} 人 · 余 ${pv.remainingOpenHours}h</span>
        </div>
        <p class="star-omen">${escHtml(pv.externalOmens.join(' '))}</p>
        ${isEnded ? '<span class="star-ended-tag">此界已定局 · 点下方可焕新</span>' : ''}
      </button>
    `;
  }).join('');

  const canEnter = Boolean(selPreview && selPreview.phase === 'open');

  stage.innerHTML = `
    <div class="starmap-shell">
      <section class="px-panel starmap-list-panel">
        <div class="gen-subhead">
          <span>诸天万界星图（择一活界分神降生）</span>
          <small>仅见外部天象 · 暗律与界心须入界亲探</small>
        </div>
        <div class="star-list">${cardsHtml}</div>
      </section>

      <section class="px-panel starmap-order-panel">
        <div class="gen-subhead">
          <span>择入界令符</span>
          <small>押金随所选界催熟池浮动 · 分神压境修一世</small>
        </div>
        <div class="token-grid">
          <button type="button" class="token-card ${st.explorerTokenMode === 'raider' ? 'is-active' : ''}" data-pick-token="raider">
            <div class="token-top">
              <b>破核劫令</b>
              <small>押金 ${raiderTicket} 亿</small>
            </div>
            <p>可斩老祖、直捣界心，赢则 100% 掠走造物主全部催熟池！</p>
          </button>
          <button type="button" class="token-card ${st.explorerTokenMode === 'ranger' ? 'is-active' : ''}" data-pick-token="ranger">
            <div class="token-top">
              <b>游侠行令</b>
              <small>轻押 ${rangerTicket} 亿</small>
            </div>
            <p>不可强攻界心，专采奇珍、探暗律挂黑市卖情报稳赚撤离。</p>
          </button>
        </div>

        <div class="gen-avatar-row">
          <button type="button" class="mini full-w avatar-trigger" id="btn-exp-style">
            <span>分神 4 招打法 · <b>${escHtml(expStyle.name)}</b></span>
            <em>调整流派与藏招 ▾</em>
          </button>
        </div>

        <div class="starmap-cta">
          ${canEnter ? `
            <button type="button" class="btn btn-primary full-w" id="btn-enter-world">
              分神降生 · 踏入「${escHtml(selPreview.name)}」
            </button>
          ` : `
            <button type="button" class="btn btn-primary full-w" id="btn-refresh-foreign">
              重寻新活界 · 焕新星图
            </button>
          `}
        </div>
      </section>
    </div>
  `;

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

  stage.querySelector('#btn-refresh-foreign')?.addEventListener('click', () => {
    if (selWorld && !selectedEntry.isOwnWorld) {
      refreshForeignWorld(selWorld.id);
      notify();
      showToast('已重寻一座新演成的域外活界！', 'ok');
    }
  });

  stage.querySelector('#btn-enter-world')?.addEventListener('click', () => {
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
    st.explorerTab = 'log';
    st.expandedNpcId = null;
    notify();
    scrollToTopInstant();
    showToast(`分神降生「${w.name}」（已扣押金 ${res.explorer.ticketPaidYi} 亿），压境自【${res.explorer.realmName}】起步！`, 'ok');
  });
}

// =========================================================================
// 二、已入界 · 本体同款异界修仙主界面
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
  const hpPctNum = Math.max(0, Math.min(100, Math.round(exp.hpPct * 100)));
  const xpPctNum = Math.max(0, Math.min(100, Math.round((exp.xp / Math.max(1, exp.xpToNext)) * 100)));
  const remHours = Math.max(0, world.openEndHour - world.clockHour).toFixed(1);
  const joinedSect = exp.joinedSectId ? world.sects.find((s) => s.id === exp.joinedSectId) : null;
  const hasCoreHere = Boolean(exp.confirmedCoreRegionId === reg.id && !exp.isRanger);
  const unbrokenKnown = (exp.knownDarkLawDetails || []).filter((d) => !d.isBroken);
  const brokenKnown = (exp.knownDarkLawDetails || []).filter((d) => d.isBroken);

  // 预警雷劫拆招条
  const tribHtml = isActive && exp.pendingTribulation ? `
    <section class="trib-alert-bar">
      <div class="trib-title">⚡ ${escHtml(exp.pendingTribulation.warning)}</div>
      <div class="trib-actions">
        <button type="button" class="mini" data-trib="dodge" ${exp.stepsLeft <= 0 ? 'disabled' : ''}>散宝避雷 (-1步)</button>
        <button type="button" class="mini" data-trib="hold">停步结印 (稳守)</button>
        <button type="button" class="mini is-primary" data-trib="temper">硬扛淬体 (赌假雷)</button>
      </div>
    </section>
  ` : '';

  // 结算账单（100% 透明写清界内摸宝、-15% 过界折损、黑市进账、押金与实际净盈亏，并同步家底！）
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
      <section class="px-panel exp-settle-card ${outcomeCls}">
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
        <button type="button" class="btn btn-primary full-w" id="btn-back-starmap">返回诸天星图 · 再闯他界</button>
      </section>
    `;
  }

  // 中部四切卷轴内容（历练 / 宗门活人 / 山河迁徙 / 残碑黑市）
  let tabBodyHtml = '';
  if (st.explorerTab === 'log') {
    const counterBanners = isActive && unbrokenKnown.length > 0 ? `
      <div class="counter-banner-list">
        ${unbrokenKnown.map((law) => `
          <div class="counter-banner">
            <div>
              <b>已识破暗律【${escHtml(law.name)}】</b>
              <small>${escHtml(law.counterDesc)}</small>
            </div>
            <button type="button" class="mini is-primary" data-break-law="${escHtml(law.id)}">悟透「${escHtml(law.counterName)}」</button>
          </div>
        `).join('')}
      </div>
    ` : '';

    const brokenBadges = brokenKnown.length > 0 ? `
      <div class="broken-law-strip">
        <span>已反利用暗律：</span>${brokenKnown.map((l) => `<span class="jade-pill">${escHtml(l.name)}·${escHtml(l.counterName)}</span>`).join('<span class="pill-sep"> · </span>')}
      </div>
    ` : '';

    const logs = [...exp.log].reverse().slice(0, 30);
    tabBodyHtml = `
      ${counterBanners}
      ${brokenBadges}
      <div class="exp-story-list">
        ${logs.map((line, i) => `<p class="exp-log-p ${i === 0 ? 'is-latest' : ''}">${escHtml(line)}</p>`).join('')}
      </div>
    `;
  } else if (st.explorerTab === 'locals') {
    const sectsHtml = reg.localSects.map((s) => {
      const isMine = exp.joinedSectId === s.id;
      const daoAlignTxt = s.daoLabel === s.alignment ? `${s.daoLabel} · 嗜杀` : `${s.daoLabel} · ${s.alignment}`;
      return `
        <div class="local-card">
          <div class="local-head">
            <b>${escHtml(s.name)} <small>${escHtml(daoAlignTxt)}</small></b>
            <button type="button" class="mini ${isMine ? '' : 'is-primary'}" data-join-sect="${escHtml(s.id)}" ${!isActive || isMine ? 'disabled' : ''}>
              ${isMine ? '已拜入' : '拜入该宗'}
            </button>
          </div>
          <p class="local-sub">门徒 ${s.disciples} · 占 ${s.regionCount} 域 · ${escHtml(s.history[s.history.length - 1] || '')}</p>
        </div>
      `;
    }).join('') || '<div class="empty-note">本域暂无存活宗门</div>';

    const npcsHtml = reg.localNpcs.map((n) => {
      const isOpen = st.expandedNpcId === n.id;
      return `
        <div class="local-card ${n.isPeakElder ? 'is-peak' : ''}">
          <div class="local-head" data-toggle-npc="${escHtml(n.id)}">
            <div>
              <b>${escHtml(n.name)} <small>${escHtml(n.title)}</small></b>
              <div class="local-meta">${escHtml(n.realmName)} · ${n.age}岁 · ${escHtml(n.sectName)} · 战力 ${n.power.toFixed(2)}</div>
            </div>
            <span class="expand-hint">${isOpen ? '收起▴' : '生平▾'}</span>
          </div>
          ${isOpen ? `
            <div class="npc-life-list">
              ${n.history.map((h) => `<p>• ${escHtml(h)}</p>`).join('')}
            </div>
          ` : ''}
          <div class="local-acts">
            <button type="button" class="mini" data-talk-npc="${escHtml(n.id)}" ${!isActive ? 'disabled' : ''}>请教套话</button>
            <button type="button" class="mini is-primary" data-fight-npc="${escHtml(n.id)}" ${!isActive ? 'disabled' : ''}>斩杀夺宝(弈道盘)</button>
          </div>
        </div>
      `;
    }).join('') || '<div class="empty-note">本域暂无在世本土修士</div>';

    tabBodyHtml = `
      <div class="locals-sec-title">本域宗门（${escHtml(reg.name)}）</div>
      ${sectsHtml}
      <div class="locals-sec-title">本域在世活人（点击可阅百年履历）</div>
      ${npcsHtml}
    `;
  } else if (st.explorerTab === 'map') {
    tabBodyHtml = `
      ${renderExplorerMapSvg(view)}
      <p class="map-tip">点击与【${escHtml(reg.name)}】相连的疆域即可直接御风迁徙（耗 1 步）。</p>
      <div class="local-card">
        <div class="local-head">
          <b>当前所在 · ${escHtml(reg.name)}</b>
          <small>${escHtml(reg.terrain)} · 灵气 ${reg.aura}</small>
        </div>
        <p class="local-sub">${escHtml(reg.flavor)}</p>
      </div>
    `;
  } else {
    // 独立【残碑黑市】页签：首屏直见前人血书与黑市挂单，绝不被地图压在屏下！
    const canPostCore = Boolean(exp.confirmedCoreRegionId && !view.intelMarket.some((m) => m.intelKey === 'core_region'));
    const postableLaws = exp.knownDarkLaws.filter((lid) => !view.intelMarket.some((m) => m.intelKey === `law:${lid}`));

    const deadHtml = reg.deadPredecessors.length > 0
      ? `<div class="stele-box">
           <b>本域前人血书残碑（${reg.deadPredecessors.length}）</b>
           ${reg.deadPredecessors.slice(-3).map((d) => `<p>${escHtml(d.text)}</p>`).join('')}
         </div>`
      : `<div class="stele-box">
           <b>本域前人血书残碑</b>
           <p class="empty-note">本域暂未发现前人陨落残碑，可游历他域或留意黑市秘辛。</p>
         </div>`;

    const marketHtml = `
      <div class="market-box">
        <div class="market-head">
          <b>诸天情报黑市</b>
          <small>90% 归卖家 · 10% 界碑税 · 已收 +${Number(exp.intelEarnedYi || 0).toFixed(2)}亿</small>
        </div>
        ${isActive && (canPostCore || postableLaws.length > 0) ? `
          <div class="market-post-row">
            ${canPostCore ? `<button type="button" class="mini is-primary" data-post-intel="core_region">挂卖界心方位</button>` : ''}
            ${postableLaws.map((lid) => {
              const nm = exp.knownDarkLawDetails.find((x) => x.id === lid)?.name || lid;
              return `<button type="button" class="mini is-primary" data-post-intel="law:${escHtml(lid)}">挂卖【${escHtml(nm)}】</button>`;
            }).join('')}
          </div>
        ` : ''}
        <div class="market-list">
          ${view.intelMarket.length === 0
            ? '<p class="empty-note">黑市暂无挂单，探明暗律或界心后可在此一键挂卖变现。</p>'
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
                  <div class="market-row">
                    <span>
                      ${escHtml(m.label)}
                      <small>by ${escHtml(m.sellerName)}${soldCnt > 0 ? ` · 成交${soldCnt}单` : ''}</small>
                    </span>
                    <button type="button" class="mini ${isMine && soldCnt > 0 ? 'market-sold-tag' : ''}" data-buy-intel="${escHtml(m.id)}" ${disabled ? 'disabled' : ''}>${btnTxt}</button>
                  </div>
                `;
              }).join('')}
        </div>
      </div>
    `;

    tabBodyHtml = `
      ${marketHtml}
      ${deadHtml}
    `;
  }

  // 底部本体风 2×3 行动按钮
  const pillHint = exp.brokenWorldLaws.includes('ni_dan') || exp.knownDarkLaws.includes('ni_dan')
    ? '已破逆丹 · 戒丹吐纳回血'
    : `余丹 ${exp.pills} 枚 · 疗伤回血`;

  const actionDockHtml = isActive ? `
    <div class="choices is-hub-grid exp-action-grid">
      <button type="button" class="choice" id="btn-exp-cultivate" ${exp.pendingTribulation || exp.stepsLeft <= 0 ? 'disabled' : ''}>
        <span class="label">闭关修炼</span>
        <span class="hint">灵气${reg.aura} · 破境涨战力</span>
      </button>
      <button type="button" class="choice" id="btn-exp-roam" ${exp.pendingTribulation || exp.stepsLeft <= 0 ? 'disabled' : ''}>
        <span class="label">游历打探</span>
        <span class="hint">听史传·寻奇珍(${reg.specialtyLeft})</span>
      </button>
      <button type="button" class="choice" id="btn-exp-pill" ${exp.pendingTribulation ? 'disabled' : ''}>
        <span class="label">服丹调息</span>
        <span class="hint">${escHtml(pillHint)}</span>
      </button>
      <button type="button" class="choice" id="btn-exp-locals" ${exp.pendingTribulation ? 'disabled' : ''}>
        <span class="label">本域交涉</span>
        <span class="hint">宗门${reg.localSects.length} · 活人${reg.localNpcs.length}</span>
      </button>
      <button type="button" class="choice" id="btn-exp-travel" ${exp.pendingTribulation ? 'disabled' : ''}>
        <span class="label">迁徙他域</span>
        <span class="hint">展开六域山河图</span>
      </button>
      ${hasCoreHere ? `
        <button type="button" class="choice is-primary is-extract-pulse" id="btn-exp-assault" ${exp.pendingTribulation ? 'disabled' : ''}>
          <span class="label">⚔ 直捣界心！</span>
          <span class="hint">决战天道化身夺 ${view.prizePoolValueYi.toFixed(1)}亿</span>
        </button>
      ` : `
        <button type="button" class="choice" id="btn-exp-retreat">
          <span class="label">抽身离界</span>
          <span class="hint">摸宝${exp.lootValueYi.toFixed(2)}亿(折15%)</span>
        </button>
      `}
    </div>
  ` : '';

  stage.innerHTML = `
    <div class="exp-live-layout">
      <div class="exp-col-left">
        <!-- 本体同款人物 HUD -->
        <section class="mobile-hud exp-hud">
          <div class="exp-hud-top">
            <div class="exp-identity">
              <b>${escHtml(exp.name)}</b>
              <span class="realm-badge">${escHtml(exp.realmName)}</span>
              <span class="mode-badge">${exp.isRanger ? '游侠令' : '破核令'}</span>
            </div>
            ${isActive ? `<button type="button" class="mini-hud-exit" id="btn-hud-retreat">离界</button>` : ''}
          </div>

          <div class="mhud-bars">
            <div class="mhud-bar-box">
              <div class="mhud-bar-head"><span>气血</span><b>${hpPctNum}%</b></div>
              <div class="mhud-track"><i class="mhud-fill is-hp" style="width:${hpPctNum}%"></i></div>
            </div>
            <div class="mhud-bar-box">
              <div class="mhud-bar-head"><span>修为</span><b>${exp.xp}/${exp.xpToNext}</b></div>
              <div class="mhud-track"><i class="mhud-fill is-xp" style="width:${xpPctNum}%"></i></div>
            </div>
          </div>

          <div class="mhud-meta-grid">
            <span>所在：<b>${escHtml(reg.name)}</b></span>
            <span>精力：<b>${exp.stepsLeft}/${exp.maxSteps}步</b></span>
            <span>寿元：<b>${Math.round(exp.age)}/${exp.maxAge}岁</b></span>
            <span>奇珍：<b>${exp.lootValueYi.toFixed(2)}亿</b></span>
            <span>宗门：<b>${escHtml(joinedSect ? joinedSect.name : '散修')}</b></span>
            <span>炼化倒计时：<b>${remHours}h</b></span>
          </div>
        </section>

        ${tribHtml}
        ${settledHtml}
      </div>

      <div class="exp-col-right">
        <!-- 中部四切正文卷轴（历练 / 宗门活人 / 山河迁徙 / 残碑黑市） -->
        <section class="story-scroll exp-scroll-box">
          <div class="mini-tabs cols-4">
            <button type="button" class="tab ${st.explorerTab === 'log' ? 'is-active' : ''}" data-exp-tab="log">历练</button>
            <button type="button" class="tab ${st.explorerTab === 'locals' ? 'is-active' : ''}" data-exp-tab="locals">宗门活人(${reg.localNpcs.length})</button>
            <button type="button" class="tab ${st.explorerTab === 'map' ? 'is-active' : ''}" data-exp-tab="map">山河迁徙</button>
            <button type="button" class="tab ${st.explorerTab === 'market' ? 'is-active' : ''}" data-exp-tab="market">残碑黑市</button>
          </div>
          <div class="exp-scroll-inner">${tabBodyHtml}</div>
        </section>

        ${actionDockHtml}
      </div>
    </div>
  `;

  // 统一推进后促成黑市 AI 劫主成交 + 同步家底余额
  const realExp = world.explorers.find((e) => e.id === exp.id);
  const settleAfterAction = (opts = {}) => {
    if (!realExp) return;
    const sales = settleAiIntelDemand(world, realExp.id, opts);
    syncPlayerExplorerToAssets(realExp, world.name);
    for (const s of sales) showToast(s.text, 'gold');
  };

  // 绑定四切页签
  stage.querySelectorAll('[data-exp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.explorerTab = btn.getAttribute('data-exp-tab');
      notify();
    });
  });

  // 预警雷劫应对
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

  // 悟透暗律反利用
  stage.querySelectorAll('[data-break-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.getAttribute('data-break-law');
      const r = breakDarkLaw(world, exp.id, lid);
      if (r.ok) showToast(`已悟透破律绝招「${r.counterName}」！`, 'gold');
      else showToast(r.reason || '反制失败', 'warn');
      notify();
    });
  });

  // 宗门拜入（留在当前「宗门活人」页签，不打断找活人套话/斗法！）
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
        st.explorerTab = 'log';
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
        onComplete: (fightRes) => {
          const fin = r.finalize(fightRes);
          st.explorerTab = 'log';
          if (fin.won) showToast(`斩杀「${r.npc.name}」，夺宝 ${fin.lootYi} 亿！`, 'gold');
          else showToast(`不敌「${r.npc.name}」，分神陨落！`, 'danger');
          settleAfterAction();
          notify();
        },
      });
    });
  });

  // 地图迁徙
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
      st.explorerTab = 'log';
      showToast(`已御风迁徙至【${view.mapRegions.find((x) => x.id === tid)?.name || tid}】！`, 'ok');
      settleAfterAction();
      notify();
    });
  });

  // 情报黑市挂卖与购买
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

  // 底部 2×3 核心行动按钮
  stage.querySelector('#btn-exp-cultivate')?.addEventListener('click', () => {
    const r = cultivate(world, ownerCreator, exp.id);
    if (!r.ok) showToast(r.reason, 'warn');
    else {
      st.explorerTab = 'log';
      if (r.brokeCount > 0) showToast(`破境成功！晋升【${r.newRealmName || r.explorer?.realmName}】！`, 'gold');
      settleAfterAction();
    }
    notify();
  });

  stage.querySelector('#btn-exp-roam')?.addEventListener('click', () => {
    const r = roamAndInvestigate(world, ownerCreator, exp.id, { takeTreasure: true });
    if (!r.ok) showToast(r.reason, 'warn');
    else {
      st.explorerTab = 'log';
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
      st.explorerTab = 'log';
      if (r.poisoned) showToast('不好！误触【逆丹毒】，灵丹竟化黑火反噬！', 'danger');
      else showToast(`调息恢复 ${Math.round((r.healedPct || 0) * 100)}% 气血！`, 'ok');
      settleAfterAction();
    }
    notify();
  });

  stage.querySelector('#btn-exp-locals')?.addEventListener('click', () => {
    st.explorerTab = 'locals';
    notify();
  });

  stage.querySelector('#btn-exp-travel')?.addEventListener('click', () => {
    st.explorerTab = 'map';
    notify();
  });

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
      onComplete: (fightRes) => {
        const fin = r.finalize(fightRes);
        st.explorerTab = 'log';
        settleAfterAction({ onRetreat: true });
        if (fin.won) showToast('破核灭界！9 项催熟池家当已同步入账至超脱家底！', 'gold');
        else showToast('力竭败于天道化身，分神陨落！', 'danger');
        notify();
      },
    });
  });

  const doRetreat = () => {
    // 离界前先清算黑市尚未成交的挂单，确保游侠情报顺利变现！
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
