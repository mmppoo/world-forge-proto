/**
 * 【造物主 · 修仙世界演化模拟器】主界面（public/js/creatorView.js）
 *
 * 两大清爽状态：
 * 1. 创世卷轴（未开界）：1 屏看清赐名、4 档封门时长、5 档投入、4 基础生态、6 逆天暗法则（0仙晶+严控上限）、6 域藏核与 4 招打法
 * 2. 活世界演化主屏（已开界）：时钟权柄条 + 水墨山河六域势图 + 选中疆域上帝之手 + 紧凑固定高度三签卷轴 + 底栏演进/炼界萃取控制
 */

import {
  WORLD_TIERS,
  INVEST_TIERS,
  WORLD_ECOLOGIES,
  WORLD_DARK_LAWS,
  REGIONS,
  REGION_BY_ID,
  TIER_SIM_SCHEDULE,
  CULTIVATION_REALMS,
  COMBAT_STYLE_BY_ID,
  RESOURCE_META,
  getDarkLawCost,
  getEcologyCost,
} from '../../src/engine/worldConfig.js';
import {
  formatBundleSummary,
  canAfford,
} from '../../src/engine/laws.js';
import {
  getCreatorWorldView,
  creatorGodAction,
} from '../../src/engine/worldSimCore.js';
import {
  getState,
  notify,
  updateDraft,
  toggleDraftDarkLaw,
  randomizeWorldName,
  getDraftPreview,
  launchCreatorWorld,
  stepCreatorClock,
  fastForwardToOpen,
  triggerManualExtract,
  spawnWaveOfBots,
  stepCreatorBotsAction,
  startNewCreatorCycle,
  openDrawer,
  showToast,
  fmtYearShort,
  escHtml,
} from './state.js';
import { renderCreatorMapSvg } from './mapSvg.js';
import { openYidaoBattleModal } from './yidaoModal.js';

function shortRareCost(costBundle) {
  const keys = ['reincarnation', 'world_origin', 'qihun', 'hai_mat'];
  return keys
    .filter((k) => (costBundle[k] || 0) > 0)
    .map((k) => `${RESOURCE_META[k].name}${costBundle[k]}`)
    .join('·');
}

function shortCommonCost(costBundle) {
  const parts = [];
  if (costBundle.xianjing > 0) parts.push(`仙晶${RESOURCE_META.xianjing.fmt(costBundle.xianjing)}`);
  if (costBundle.xingsha > 0) parts.push(`星砂${RESOURCE_META.xingsha.fmt(costBundle.xingsha)}`);
  return parts.join('·');
}

// =========================================================================
// 一、创世卷轴（清爽紧凑一屏）
// =========================================================================

function renderGenesisScroll(stage) {
  const st = getState();
  const d = st.draft;
  const preview = getDraftPreview();
  const res = preview.resolved;
  const sched = TIER_SIM_SCHEDULE[d.tierId] || TIER_SIM_SCHEDULE.tier1;
  const apexRealm = CULTIVATION_REALMS[sched.apexRealmIdx]?.name || '化神后期';
  const eco = WORLD_ECOLOGIES.find((e) => e.id === d.ecologyId) || WORLD_ECOLOGIES[0];
  const yieldMult = Number((res.yieldMult + (eco.yieldBonus || 0)).toFixed(2));
  const affordable = canAfford(st.creator.assets, preview.totalCost);
  const avatarStyle = COMBAT_STYLE_BY_ID[d.avatarStyleId] || COMBAT_STYLE_BY_ID.iron_array;
  const lawCap = res.allowedDarkLaws;
  const lawCount = d.darkLaws.length;

  stage.innerHTML = `
    <div class="creator-genesis">
      <div class="genesis-col-left">
        <!-- ① 赐名 + 封门时长 + 投入厚薄 -->
        <section class="px-panel gen-block">
          <div class="gen-name-row">
            <label class="gen-lbl" for="world-name-input">世界赐名</label>
            <input id="world-name-input" type="text" maxlength="10" value="${escHtml(d.name)}" placeholder="输入世界名" />
            <button type="button" class="mini" id="btn-rand-name">随机</button>
          </div>

          <div class="gen-subhead">
            <span>封门演化时长</span>
            <small>封门越久 → 演年越长、老祖越狠、收益越高</small>
          </div>
          <div class="chip-grid cols-4">
            ${WORLD_TIERS.map((t) => {
              const s = TIER_SIM_SCHEDULE[t.id];
              const active = d.tierId === t.id;
              return `
                <button type="button" class="pick-chip ${active ? 'is-active' : ''}" data-pick-tier="${t.id}">
                  <b>${escHtml(t.shortName.replace('小界', '').replace('中界', '').replace('大界', '').replace('原界', ''))}</b>
                  <small>${t.sealHours}封+${t.openHours}开</small>
                </button>
              `;
            }).join('')}
          </div>

          <div class="gen-subhead">
            <span>催熟池投入厚薄</span>
            <small>暗律槽上限 ${lawCap} · 初始权柄 ${res.initAuthority}</small>
          </div>
          <div class="chip-grid cols-5">
            ${INVEST_TIERS.map((iv) => `
              <button type="button" class="pick-chip ${d.investTierId === iv.id ? 'is-active' : ''}" data-pick-invest="${iv.id}">
                <b>${escHtml(iv.name.split(' ')[0])}</b>
                <small>${Math.round(iv.ratio * 100)}%</small>
              </button>
            `).join('')}
          </div>

          <div class="gen-live-summary">
            封门 ${res.tier.sealHours}h 演 <b>${(sched.targetYears / 10000).toFixed(1)}万仙年</b> → 本土老祖可至<b>【${escHtml(apexRealm)}】</b>｜萃取 <b>${yieldMult.toFixed(2)}x</b>｜准入<b>【${escHtml(res.realmCapLabel)}】</b>
          </div>
        </section>

        <!-- ② 基础生态 -->
        <section class="px-panel gen-block">
          <div class="gen-subhead">
            <span>择世界基础生态</span>
            <small class="tag-common">纯耗大宗库存 · 0 稀缺</small>
          </div>
          <div class="eco-grid">
            ${WORLD_ECOLOGIES.map((e) => {
              const eCost = getEcologyCost(e.id, d.tierId);
              const active = d.ecologyId === e.id;
              return `
                <button type="button" class="eco-card ${active ? 'is-active' : ''}" data-pick-eco="${e.id}">
                  <div class="eco-top">
                    <b>${escHtml(e.name)}</b>
                    <small>${escHtml(shortCommonCost(eCost))}</small>
                  </div>
                  <p>${escHtml(e.tagline)}</p>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <div class="genesis-col-right">
        <!-- ③ 逆天物理暗法则（0仙晶 · 硬拦截上限） -->
        <section class="px-panel gen-block">
          <div class="gen-subhead">
            <span>铭刻逆天物理暗法则 <em class="cap-badge">已刻 ${lawCount}/${lawCap}</em></span>
            <small class="tag-rare">0 仙晶 · 纯耗稀缺硬通货！</small>
          </div>
          <div class="law-grid">
            ${WORLD_DARK_LAWS.map((lw) => {
              const checked = d.darkLaws.includes(lw.id);
              const locked = !checked && lawCount >= lawCap;
              const lCost = getDarkLawCost(lw.id, d.tierId);
              return `
                <button type="button"
                  class="law-card ${checked ? 'is-active' : ''} ${locked ? 'is-locked' : ''}"
                  data-toggle-law="${lw.id}"
                  ${locked ? 'aria-disabled="true"' : ''}>
                  <div class="law-top">
                    <b>${checked ? '✓ ' : ''}${escHtml(lw.name)}</b>
                    <small>${escHtml(shortRareCost(lCost))}</small>
                  </div>
                  <p>${escHtml(lw.shortDesc)}</p>
                </button>
              `;
            }).join('')}
          </div>
        </section>

        <!-- ④ 暗藏界心 + 化身打法 + 开天大印 -->
        <section class="px-panel gen-block">
          <div class="gen-subhead">
            <span>暗藏世界本源核心（6 域选 1）</span>
            <small>藏于何域仅造物主可见</small>
          </div>
          <div class="chip-grid cols-3">
            ${REGIONS.map((r) => `
              <button type="button" class="pick-chip ${d.coreRegionId === r.id ? 'is-active' : ''}" data-pick-core="${r.id}">
                <b>${escHtml(r.name)}</b>
                <small>灵气${r.baseAura}</small>
              </button>
            `).join('')}
          </div>

          <div class="gen-avatar-row">
            <button type="button" class="mini full-w avatar-trigger" id="btn-config-avatar">
              <span>化身 4 招打法 · <b>${escHtml(avatarStyle.name)}</b></span>
              <em>调整流派与藏招 ▾</em>
            </button>
          </div>

          <div class="gen-cta-bar">
            <div class="gen-cost-line">
              <span>总耗约 <b>${preview.totalCostValueYi.toFixed(1)} 亿</b>（催熟池 ${preview.prizePoolValueYi.toFixed(1)} 亿）</span>
              ${!affordable ? '<em class="warn-txt">家底不足，请调低投入或减暗法则</em>' : ''}
            </div>
            <button type="button" class="btn btn-primary full-w" id="btn-open-world" ${affordable ? '' : 'disabled'}>
              开天辟地 · 启动演化
            </button>
          </div>
        </section>
      </div>
    </div>
  `;

  stage.querySelector('#world-name-input')?.addEventListener('input', (ev) => {
    st.draft.name = ev.target.value;
  });
  stage.querySelector('#btn-rand-name')?.addEventListener('click', () => randomizeWorldName());
  stage.querySelectorAll('[data-pick-tier]').forEach((el) => {
    el.addEventListener('click', () => updateDraft({ tierId: el.getAttribute('data-pick-tier') }));
  });
  stage.querySelectorAll('[data-pick-invest]').forEach((el) => {
    el.addEventListener('click', () => updateDraft({ investTierId: el.getAttribute('data-pick-invest') }));
  });
  stage.querySelectorAll('[data-pick-eco]').forEach((el) => {
    el.addEventListener('click', () => updateDraft({ ecologyId: el.getAttribute('data-pick-eco') }));
  });
  stage.querySelectorAll('[data-toggle-law]').forEach((el) => {
    el.addEventListener('click', () => toggleDraftDarkLaw(el.getAttribute('data-toggle-law')));
  });
  stage.querySelectorAll('[data-pick-core]').forEach((el) => {
    el.addEventListener('click', () => updateDraft({ coreRegionId: el.getAttribute('data-pick-core') }));
  });
  stage.querySelector('#btn-config-avatar')?.addEventListener('click', () => {
    openDrawer('avatar', { target: 'creator' });
  });
  stage.querySelector('#btn-open-world')?.addEventListener('click', () => launchCreatorWorld());
}

// =========================================================================
// 二、活世界演化主屏（世界模拟器本体）
// =========================================================================

function formatAuthVal(v) {
  const n = Number(Number(v || 0).toFixed(2));
  if (Math.abs(n * 10 - Math.round(n * 10)) < 1e-6) return n.toFixed(1);
  return n.toFixed(2);
}

const AUTH_EPS = 1e-6;
const canPayAuth = (pts, cost) => (Number(pts) || 0) + AUTH_EPS >= cost;

function phaseLabel(phase, ready) {
  if (ready) return { text: '时满可炼', cls: 'is-gold' };
  if (phase === 'sealing') return { text: '封门发育', cls: 'is-seal' };
  if (phase === 'open') return { text: '界门洞开', cls: 'is-open' };
  if (phase === 'rush') return { text: '末劫闭门', cls: 'is-rush' };
  if (phase === 'extracted') return { text: '炼界圆满', cls: 'is-gold' };
  if (phase === 'plundered') return { text: '界心失守', cls: 'is-danger' };
  return { text: phase, cls: '' };
}

function renderLiveWorld(stage) {
  const st = getState();
  const world = st.creatorWorld;
  const view = getCreatorWorldView(world);
  const pInfo = phaseLabel(view.phase, st.creatorReadyToExtract);
  const aliveSects = view.sects.filter((s) => s.alive);
  const selReg = view.regions.find((r) => r.id === st.creatorSelectedRegionId) || view.regions[0];
  const isSealing = view.phase === 'sealing';
  const isOpenOrRush = view.phase === 'open' || view.phase === 'rush';
  const isEnded = view.phase === 'extracted' || view.phase === 'plundered';

  // 自动校准选中的活跃入侵者（优先选本域内，其次全界首个）
  const localInvs = selReg.activeInvaders || [];
  let targetInv = view.activeInvaders.find((e) => e.id === st.creatorSelectedInvaderId)
    || localInvs[0]
    || view.activeInvaders[0]
    || null;
  if (targetInv && st.creatorSelectedInvaderId !== targetInv.id) {
    st.creatorSelectedInvaderId = targetInv.id;
  }

  // 本域首选可赐福活修士（绝不拿他域修士伪装成本域点化！）
  const localTopNpc = [...(selReg.livingNpcs || [])].sort((a, b) => b.realmIdx - a.realmIdx || b.power - a.power)[0] || null;
  const fallbackNpc = view.peakElders[0] || view.livingNpcs[0] || null;
  const blessNpcTarget = localTopNpc || fallbackNpc;
  const blessIsCrossRegion = Boolean(!localTopNpc && blessNpcTarget);
  const blessCrossRegShort = blessIsCrossRegion ? (REGION_BY_ID[blessNpcTarget.regionId]?.shortName || '他域') : '';
  const blessBtnLabel = localTopNpc
    ? `点化${localTopNpc.name} (-0.8)`
    : blessNpcTarget
      ? `跨域点化(${blessCrossRegShort}·${blessNpcTarget.name}) (-0.8)`
      : '本域暂无活人';

  // 开放期赐法老祖目标：优先本域未赐法老祖，其次全界未赐法老祖并显式标出所在域
  const openLocalElder = [...(selReg.livingNpcs || [])]
    .filter((n) => !n.openBlessed)
    .sort((a, b) => (b.isPeakElder ? 1 : 0) - (a.isPeakElder ? 1 : 0) || b.realmIdx - a.realmIdx)[0] || null;
  const openGlobalElder = view.peakElders.find((n) => !n.openBlessed)
    || view.livingNpcs.find((n) => !n.openBlessed)
    || localTopNpc
    || fallbackNpc;
  const openElderTarget = openLocalElder || openGlobalElder;
  const openElderCross = Boolean(openElderTarget && openElderTarget.regionId !== selReg.id);
  const openElderBtnLabel = !openElderTarget
    ? '赐法老祖(1.0)'
    : openElderCross
      ? `赐法(${REGION_BY_ID[openElderTarget.regionId]?.shortName || '他域'}·${openElderTarget.name})(1.0)`
      : `赐法${openElderTarget.name}(1.0)`;

  // 选中疆域明细 + 天道上帝之手条
  const regionInspectorHtml = `
    <section class="px-panel region-inspector">
      <div class="ri-head">
        <div>
          <b>${escHtml(selReg.name)}${selReg.isCoreRegion ? ' · <em class="core-tag">真核所在</em>' : ''}</b>
          <small>${escHtml(selReg.ownerSectName)} · 灵气 ${selReg.aura} · 活人 ${selReg.livingNpcs.length}${localInvs.length > 0 ? ` · 域外客 ${localInvs.length}` : ''}</small>
        </div>
        ${selReg.anomalies.length > 0 ? `<span class="anom-pill">${escHtml(selReg.anomalies[0])}</span>` : ''}
      </div>
      ${selReg.livingNpcs.length === 0 && isSealing ? '<div class="ri-empty-tip">本域暂无在世活人，可先「降灵潮」引宗门入驻，或直接跨域点化他域天才。</div>' : ''}

      ${isSealing ? `
        <div class="god-bar cols-3">
          <button type="button" class="mini" data-god="bless_npc" data-npc="${escHtml(blessNpcTarget?.id || '')}" ${!canPayAuth(view.authorityPoints, 0.8) || !blessNpcTarget ? 'disabled' : ''}>
            ${escHtml(blessBtnLabel)}
          </button>
          <button type="button" class="mini" data-god="aura_surge" data-reg="${escHtml(selReg.id)}" ${!canPayAuth(view.authorityPoints, 0.8) ? 'disabled' : ''}>
            降灵潮 (-0.8)
          </button>
          <button type="button" class="mini" data-god="trigger_calamity" data-reg="${escHtml(selReg.id)}" ${!canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
            引大劫 (-1.0)
          </button>
        </div>
      ` : isOpenOrRush ? `
        <div class="god-target-line">
          <span>锁定目标：<b>${targetInv ? `${escHtml(targetInv.name)}（${escHtml(REGION_BY_ID[targetInv.regionId]?.shortName || '')}·血${Math.round(targetInv.hpPct * 100)}%）` : '暂无域外客（点下方投放）'}</b></span>
        </div>
        <div class="god-bar cols-4">
          <button type="button" class="mini" data-god="trib_real" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || !canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
            降真劫(1.0)
          </button>
          <button type="button" class="mini" data-god="trib_fake" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || !canPayAuth(view.authorityPoints, 0.5) || world.fakeTribUsed >= 2 ? 'disabled' : ''}>
            放假劫(0.5)
          </button>
          <button type="button" class="mini" data-god="bless_elder" data-npc="${escHtml(openElderTarget?.id || '')}" ${!openElderTarget || openElderTarget.openBlessed || !canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
            ${escHtml(openElderBtnLabel)}
          </button>
          <button type="button" class="mini is-primary" data-god="avatar_intercept" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || targetInv.avatarInterceptedCount >= 1 || !canPayAuth(view.authorityPoints, 1.4) ? 'disabled' : ''}>
            化身截杀(1.4)
          </button>
        </div>
      ` : `
        <div class="god-ended-line">此界已尘埃落定（${view.phase === 'extracted' ? '炼界萃取圆满' : '界心已被攻破'}）。</div>
      `}
    </section>
  `;

  // 三签卷轴内容
  let tabBodyHtml = '';
  if (st.creatorLogTab === 'chronicle') {
    const items = [...view.chronicle].reverse().slice(0, 36);
    tabBodyHtml = items.map((c) => `
      <div class="chron-row is-${escHtml(c.kind || 'history')}">
        <span class="chron-yr">${escHtml(fmtYearShort(c.year))}</span>
        <p>${escHtml(c.text)}</p>
      </div>
    `).join('') || '<div class="empty-note">尚无演化纪事</div>';
  } else if (st.creatorLogTab === 'npcs') {
    const sorted = [...view.livingNpcs].sort((a, b) => (b.isPeakElder ? 1 : 0) - (a.isPeakElder ? 1 : 0) || b.realmIdx - a.realmIdx);
    tabBodyHtml = sorted.map((n) => {
      const sect = view.sects.find((s) => s.id === n.sectId);
      const reg = REGION_BY_ID[n.regionId];
      const latest = n.history[n.history.length - 1] || '';
      return `
        <div class="npc-row ${n.isPeakElder ? 'is-peak' : ''}">
          <div class="npc-top">
            <b>${escHtml(n.name)} <small>${escHtml(n.title)}</small></b>
            <span class="realm-tag">${escHtml(n.realmName)}</span>
          </div>
          <div class="npc-meta">
            <span>${escHtml(sect?.name || '散修')} · ${escHtml(reg?.shortName || '')}</span>
            <span>寿 ${Math.round(n.age)}/${Math.round(n.maxAge)}岁 · 战力 ${n.power.toFixed(2)}</span>
          </div>
          <p class="npc-bio">${escHtml(latest)}</p>
        </div>
      `;
    }).join('');
  } else {
    const allInvs = [...view.allInvaders].reverse();
    tabBodyHtml = allInvs.length === 0
      ? '<div class="empty-note">暂无域外降临者踏入此界（界门洞开后可投放域外客）。</div>'
      : allInvs.map((inv) => {
          const reg = REGION_BY_ID[inv.regionId];
          const isSel = inv.id === targetInv?.id && inv.status === 'active';
          const statusTxt = inv.status === 'active' ? `血 ${Math.round(inv.hpPct * 100)}%`
            : inv.status === 'dead' ? '已陨落'
            : inv.status === 'broke_core' ? '破核得手'
            : '已撤离';
          return `
            <div class="inv-row ${isSel ? 'is-sel' : ''} is-${inv.status}">
              <div class="inv-top">
                <b>${escHtml(inv.name)} <small>${inv.isRanger ? '游侠' : '劫主'}</small></b>
                <span class="inv-st">${escHtml(inv.realmName)} · ${statusTxt}</span>
              </div>
              <div class="inv-meta">
                <span>位于 ${escHtml(reg?.shortName || '')} · 已破律 ${inv.brokenWorldLaws.length} · 携宝 ${inv.lootValueYi}亿</span>
                ${inv.status === 'active' ? `<button type="button" class="mini-inline" data-lock-inv="${escHtml(inv.id)}">${isSel ? '已锁定' : '锁定施法'}</button>` : ''}
              </div>
              ${inv.deathCause ? `<p class="inv-dead-note">${escHtml(inv.deathCause)}</p>` : ''}
            </div>
          `;
        }).join('');
  }

  // 底栏核心控制条
  let dockHtml = '';
  if (isSealing) {
    dockHtml = `
      <div class="sim-dock cols-2">
        <button type="button" class="btn btn-primary" id="btn-clock-1h">演化推进 +1h</button>
        <button type="button" class="btn" id="btn-clock-open">一键演至洞开 (${view.sealHours}h)</button>
      </div>
    `;
  } else if (isOpenOrRush) {
    if (st.creatorReadyToExtract) {
      dockHtml = `
        <div class="sim-dock cols-2">
          <button type="button" class="btn btn-primary is-extract-pulse" id="btn-manual-extract">✦ 立即炼界萃取！</button>
          <button type="button" class="btn" id="btn-step-bots" ${view.activeInvaders.length === 0 ? 'disabled' : ''}>外敌推进 · ${view.activeInvaders.length}人存活</button>
        </div>
      `;
    } else {
      dockHtml = `
        <div class="sim-dock cols-3">
          <button type="button" class="btn btn-primary" id="btn-clock-1h">推进 +1h<small>同步演外敌</small></button>
          <button type="button" class="btn" id="btn-step-bots" ${view.activeInvaders.length === 0 ? 'disabled' : ''}>外敌推进<small>${view.activeInvaders.length}人存活</small></button>
          <button type="button" class="btn" id="btn-spawn-bots" ${view.phase !== 'open' ? 'disabled' : ''}>投放 5 域外客<small>${view.phase === 'open' ? '入场抢夺' : '已闭门'}</small></button>
        </div>
      `;
    }
  } else {
    dockHtml = `
      <div class="sim-dock cols-2">
        <button type="button" class="btn btn-primary" id="btn-view-result">查看炼界道果结算</button>
        <button type="button" class="btn" id="btn-forge-next">另辟新界</button>
      </div>
    `;
  }

  stage.innerHTML = `
    <div class="sim-live-layout">
      <div class="sim-col-left">
        <!-- 顶部时钟与权柄条 -->
        <section class="mobile-hud sim-hud">
          <div class="sim-hud-top">
            <div class="sim-world-title">
              <b>${escHtml(view.name)}</b>
              <span class="phase-pill ${pInfo.cls}">${pInfo.text}</span>
            </div>
            <span class="sim-year-txt">第 ${Math.round(view.currentYear).toLocaleString('zh-CN')} 仙年</span>
          </div>
          <div class="sim-hud-meta">
            <span>时钟 <b>${view.clockHour.toFixed(1)}/${view.totalHours}h</b></span>
            <span>活人 <b>${view.livingNpcs.length}</b> · 宗门 <b>${aliveSects.length}</b></span>
            <span>权柄 <b>${formatAuthVal(view.authorityPoints)}/${view.maxAuthorityPoints}</b></span>
          </div>
        </section>

        <!-- 水墨山河六域势图 -->
        <section class="px-panel map-panel">
          ${renderCreatorMapSvg(view, selReg.id)}
          <div class="map-legend">
            <span>暗律：${view.darkLaws.length > 0 ? view.darkLaws.map((d) => escHtml(d.name)).join(' · ') : '无'}</span>
            <span>界心盾 ${Math.round(view.coreDefense.startShieldPct * 100)}%</span>
          </div>
        </section>

        ${regionInspectorHtml}
      </div>

      <div class="sim-col-right">
        <!-- 极简三签卷轴（固定高度优雅滚动） -->
        <section class="story-scroll sim-scroll-box">
          <div class="mini-tabs">
            <button type="button" class="tab ${st.creatorLogTab === 'chronicle' ? 'is-active' : ''}" data-clog-tab="chronicle">世界编年史</button>
            <button type="button" class="tab ${st.creatorLogTab === 'npcs' ? 'is-active' : ''}" data-clog-tab="npcs">本界活人谱(${view.livingNpcs.length})</button>
            <button type="button" class="tab ${st.creatorLogTab === 'invaders' ? 'is-active' : ''}" data-clog-tab="invaders">域外入侵(${view.activeInvaders.length})</button>
          </div>
          <div class="sim-scroll-inner">${tabBodyHtml}</div>
        </section>

        ${dockHtml}
      </div>
    </div>
  `;

  // 绑定地图点击
  stage.querySelectorAll('[data-map-region]').forEach((node) => {
    node.addEventListener('click', () => {
      st.creatorSelectedRegionId = node.getAttribute('data-map-region');
      const rObj = view.regions.find((r) => r.id === st.creatorSelectedRegionId);
      if (rObj?.activeInvaders?.length > 0) {
        st.creatorSelectedInvaderId = rObj.activeInvaders[0].id;
      }
      notify();
    });
  });

  // 绑定三签切换
  stage.querySelectorAll('[data-clog-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.creatorLogTab = btn.getAttribute('data-clog-tab');
      notify();
    });
  });

  // 锁定域外入侵者
  stage.querySelectorAll('[data-lock-inv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.creatorSelectedInvaderId = btn.getAttribute('data-lock-inv');
      const inv = view.activeInvaders.find((e) => e.id === st.creatorSelectedInvaderId);
      if (inv) st.creatorSelectedRegionId = inv.regionId;
      notify();
    });
  });

  // 天道上帝之手
  stage.querySelectorAll('[data-god]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-god');
      const npcId = btn.getAttribute('data-npc');
      const regId = btn.getAttribute('data-reg');
      const targetId = btn.getAttribute('data-target');

      if (kind === 'avatar_intercept') {
        const res = creatorGodAction(world, st.creator, { kind, targetId, interactive: true });
        if (!res.ok) {
          showToast(res.reason || '施法失败', 'warn');
          return;
        }
        const exp = res.explorer;
        openYidaoBattleModal({
          session: res.interactiveSession,
          title: '天道化身亲临截杀',
          subtitle: `巡天化身（2 次拆招机缘）截杀 域外客「${exp.name}」`,
          onComplete: (fightRes) => {
            const fin = res.finalize(fightRes);
            if (fin.wonByCreator) {
              showToast(
                exp.status === 'dead'
                  ? `天道化身当场斩杀「${exp.name}」，押金已反哺界心！`
                  : `天道化身重创「${exp.name}」（余血 ${Math.round(exp.hpPct * 100)}%）！`,
                exp.status === 'dead' ? 'gold' : 'ok'
              );
            } else {
              showToast(`「${exp.name}」悍然击退了截杀化身（余血 ${Math.round(exp.hpPct * 100)}%）！`, 'warn');
            }
            notify();
          },
        });
        return;
      }

      const res = creatorGodAction(world, st.creator, {
        kind,
        npcId: npcId || undefined,
        regionId: regId || undefined,
        targetId: targetId || undefined,
      });
      if (!res.ok) {
        showToast(res.reason || '天道权柄施展失败', 'warn');
        return;
      }
      showToast(res.text || '天道施法成功！', 'ok');
      notify();
    });
  });

  // 底部时钟与演化按钮
  stage.querySelector('#btn-clock-1h')?.addEventListener('click', () => stepCreatorClock(1, true));
  stage.querySelector('#btn-clock-open')?.addEventListener('click', () => fastForwardToOpen());
  stage.querySelector('#btn-spawn-bots')?.addEventListener('click', () => spawnWaveOfBots(5));
  stage.querySelector('#btn-step-bots')?.addEventListener('click', () => stepCreatorBotsAction());
  stage.querySelector('#btn-manual-extract')?.addEventListener('click', () => triggerManualExtract());
  stage.querySelector('#btn-view-result')?.addEventListener('click', () => openDrawer('extract-result', { world }));
  stage.querySelector('#btn-forge-next')?.addEventListener('click', () => startNewCreatorCycle());
}

export function renderCreatorView(stage) {
  const st = getState();
  if (!st.creatorWorld) renderGenesisScroll(stage);
  else renderLiveWorld(stage);
}
