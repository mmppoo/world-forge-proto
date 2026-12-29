/**
 * 【造物主 · 修仙世界演化模拟器】本体原生像素界面（public/js/creatorView.js）
 *
 * - 创世卷轴：上半屏 16-bit 界海·古界镜像素画布 + 左金竖标分节 + 立体像素选择片 + 底栏鎏金开天大钮
 * - 演世主屏（底栏 4 格：演世 / 活人 / 入侵 / 编年）：
 *   1. 演世：16-bit 六域山河像素地形画布（替代旧 Web SVG 方块）+ 天道权柄上帝之手 + 演进/炼界萃取控制
 *   2. 活人：本体同道名录风虚线名册 + 16×16 像素小人头像 + 老祖金冠
 *   3. 入侵：域外劫主/游侠名册 + 像素小人头像 + 锁定施法/化身截杀
 *   4. 编年：万载山河编年史卷轴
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
  setCreatorTab,
  toggleSceneFolded,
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
import {
  iconHtml,
  renderPixelAvatar,
  drawSeaMirrors,
  drawSixRegionsMap,
  SIX_REGION_POS,
  mountPixelCanvas,
} from './pixelArt.js';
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

function formatAuthVal(v) {
  const n = Number(Number(v || 0).toFixed(2));
  if (Math.abs(n * 10 - Math.round(n * 10)) < 1e-6) return n.toFixed(1);
  return n.toFixed(2);
}

const AUTH_EPS = 1e-6;
const canPayAuth = (pts, cost) => (Number(pts) || 0) + AUTH_EPS >= cost;

// =========================================================================
// 一、创世卷轴（界海古界镜画布 + 立体像素配置卡）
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
  const avatarStyle = COMBAT_STYLE_BY_ID[d.avatarStyleId] || COMBAT_STYLE_BY_ID.iron_array;
  const lawCap = res.allowedDarkLaws;
  const lawCount = d.darkLaws.length;

  stage.innerHTML = `
    <div class="creator-genesis">
      <div class="genesis-col-left">
        <!-- 上半屏 16-bit 界海 · 古界镜实景画布 -->
        <section class="scene-banner ${st.sceneFolded ? 'is-folded' : ''}">
          ${st.sceneFolded ? '' : `<canvas id="genesis-mirror-canvas" class="px-canvas" aria-label="界海古界镜像素画布"></canvas>`}
          <div class="scene-overlay-top">
            <div class="scene-name-grp">
              <span class="scene-big-name">${escHtml(d.name || '玄黄古界')}</span>
              <span class="scene-sub-pill">${escHtml(eco.name)} · 暗律 ${lawCount}/${lawCap}</span>
            </div>
            <span class="scene-corner-badge">演 ${(sched.targetYears / 10000).toFixed(1)}万仙年</span>
          </div>
          <button type="button" class="scene-fold-btn" id="btn-toggle-scene-fold">
            ${st.sceneFolded ? 'v 展开界海实景' : '^ 收起实景'}
          </button>
        </section>

        <div class="rumor-bar">
          <span class="rumor-k">[创世推演]</span>
          <span>封门 ${res.tier.sealHours}h → 老祖可至<b>【${escHtml(apexRealm)}】</b> · 萃取 <b>${yieldMult.toFixed(2)}x</b> · 准入<b>【${escHtml(res.realmCapLabel)}】</b></span>
        </div>

        <!-- ① 赐名 + 封门时长 + 投入厚薄 -->
        <div class="sec-head"><span>赐名与封门</span><small>封门越久 · 老祖越狠 · 道果越厚</small></div>
        <section class="px-frame gen-block">
          <div class="gen-name-row">
            <label class="gen-lbl" for="world-name-input">界名</label>
            <input id="world-name-input" type="text" maxlength="10" value="${escHtml(d.name)}" placeholder="输入世界名" />
            <button type="button" class="mini is-icon-btn" id="btn-rand-name" title="随机赐名">${iconHtml('dice')}<span>随机</span></button>
          </div>

          <div class="gen-subhead">
            <span>封门演化时长</span>
            <small>封门 + 开放</small>
          </div>
          <div class="chip-grid cols-4">
            ${WORLD_TIERS.map((t) => {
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
        </section>

        <!-- ② 基础生态 -->
        <div class="sec-head"><span>世界生态</span><small>纯耗大宗库存 · 0 稀缺</small></div>
        <section class="px-frame gen-block">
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
        <div class="sec-head"><span>逆天暗法则 <em class="cap-badge">已刻 ${lawCount}/${lawCap}</em></span><small>0 仙晶 · 纯耗稀缺硬通货</small></div>
        <section class="px-frame gen-block">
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

        <!-- ④ 暗藏界心 + 化身打法 -->
        <div class="sec-head"><span>藏核与化身</span><small>界心所在仅造物主可见</small></div>
        <section class="px-frame gen-block">
          <div class="chip-grid cols-3">
            ${REGIONS.map((r) => `
              <button type="button" class="pick-chip ${d.coreRegionId === r.id ? 'is-active' : ''}" data-pick-core="${r.id}">
                <b>${escHtml(r.name)}</b>
                <small>灵气${r.baseAura}</small>
              </button>
            `).join('')}
          </div>

          <div class="gen-avatar-row">
            <button type="button" class="choice-bar-btn" id="btn-config-avatar">
              <span class="choice-bar-left">${iconHtml('sword')}<span>天道化身 4 招 · <b>${escHtml(avatarStyle.name)}</b></span></span>
              <em>调流派与藏招 ›</em>
            </button>
          </div>
        </section>
      </div>
    </div>
  `;

  if (!st.sceneFolded) {
    const cv = stage.querySelector('#genesis-mirror-canvas');
    mountPixelCanvas('genesis-mirror', cv, drawSeaMirrors, () => ({
      mode: 'genesis',
      ecoId: getState().draft.ecologyId,
      darkLawCount: getState().draft.darkLaws.length,
    }));
  }

  stage.querySelector('#btn-toggle-scene-fold')?.addEventListener('click', () => toggleSceneFolded());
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
}

// =========================================================================
// 二、活世界演化主屏（底栏 4 格：演世 / 活人 / 入侵 / 编年）
// =========================================================================

function bindGodActions(container, world, st) {
  container.querySelectorAll('[data-god]').forEach((btn) => {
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
          foeIsElder: false,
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
}

function renderLiveWorld(stage) {
  const st = getState();
  const world = st.creatorWorld;
  const view = getCreatorWorldView(world);
  const tab = st.creatorTab || 'sim';
  const selReg = view.regions.find((r) => r.id === st.creatorSelectedRegionId) || view.regions[0];
  const isSealing = view.phase === 'sealing';
  const isOpenOrRush = view.phase === 'open' || view.phase === 'rush';

  const localInvs = selReg.activeInvaders || [];
  let targetInv = view.activeInvaders.find((e) => e.id === st.creatorSelectedInvaderId)
    || localInvs[0]
    || view.activeInvaders[0]
    || null;
  if (targetInv && st.creatorSelectedInvaderId !== targetInv.id) {
    st.creatorSelectedInvaderId = targetInv.id;
  }

  // 本域首选活修士（空域严禁伪装成本域点化！）
  const localTopNpc = [...(selReg.livingNpcs || [])].sort((a, b) => b.realmIdx - a.realmIdx || b.power - a.power)[0] || null;
  const fallbackNpc = view.peakElders[0] || view.livingNpcs[0] || null;
  const blessNpcTarget = localTopNpc || fallbackNpc;
  const blessIsCross = Boolean(!localTopNpc && blessNpcTarget);
  const blessCrossReg = blessIsCross ? (REGION_BY_ID[blessNpcTarget.regionId]?.shortName || '他域') : '';
  const blessBtnLabel = localTopNpc
    ? `点化${localTopNpc.name}`
    : blessNpcTarget
      ? `跨域点化(${blessCrossReg}·${blessNpcTarget.name})`
      : '暂无活人';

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
    ? '赐法老祖'
    : openElderCross
      ? `赐法(${REGION_BY_ID[openElderTarget.regionId]?.shortName || '他域'}·${openElderTarget.name})`
      : `赐法${openElderTarget.name}`;

  const latestChron = view.chronicle[view.chronicle.length - 1];

  // =========================================================================
  // 子页 1：演世主屏（16-bit 六域山河画布 + 上帝之手 + 演进推演）
  // =========================================================================
  if (tab === 'sim') {
    const hotspotsHtml = view.regions.map((r) => {
      const pos = SIX_REGION_POS[r.id] || { px: 0.5, py: 0.5 };
      const isSel = r.id === selReg.id;
      const invCnt = (r.activeInvaders || []).length;
      const sectShort = (r.ownerSectName || '荒域').slice(0, 4);
      return `
        <button type="button"
          class="map-hotspot ${isSel ? 'is-selected' : ''} ${r.isCoreRegion ? 'is-core' : ''} ${invCnt > 0 ? 'has-enemy' : ''}"
          style="left:${(pos.px * 100).toFixed(1)}%;top:${(pos.py * 100).toFixed(1)}%;"
          data-map-region="${escHtml(r.id)}">
          <span class="mh-name">${escHtml(r.shortName)}${r.isCoreRegion ? '·核' : ''}</span>
          <span class="mh-sub">${invCnt > 0 ? `敌${invCnt}` : escHtml(sectShort)}</span>
        </button>
      `;
    }).join('');

    const godActionsHtml = isSealing ? `
      <div class="hub-grid cols-3">
        <button type="button" class="choice is-compact" data-god="bless_npc" data-npc="${escHtml(blessNpcTarget?.id || '')}" ${!canPayAuth(view.authorityPoints, 0.8) || !blessNpcTarget ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('promote')}<span class="label">${escHtml(blessBtnLabel)}</span></span>
          <span class="hint">耗 0.8 权柄 · 赐境涨战</span>
        </button>
        <button type="button" class="choice is-compact" data-god="aura_surge" data-reg="${escHtml(selReg.id)}" ${!canPayAuth(view.authorityPoints, 0.8) ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('vein')}<span class="label">降灵潮</span></span>
          <span class="hint">耗 0.8 权柄 · 灵脉大盛</span>
        </button>
        <button type="button" class="choice is-compact" data-god="trigger_calamity" data-reg="${escHtml(selReg.id)}" ${!canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('thunder')}<span class="label">引大劫</span></span>
          <span class="hint">耗 1.0 权柄 · 劫火淬界</span>
        </button>
      </div>
    ` : isOpenOrRush ? `
      <div class="god-target-strip">
        <span>锁定目标：<b>${targetInv ? `${escHtml(targetInv.name)}（${escHtml(REGION_BY_ID[targetInv.regionId]?.shortName || '')}·血${Math.round(targetInv.hpPct * 100)}%）` : '暂无活跃外敌（点下方投放）'}</b></span>
        ${view.activeInvaders.length > 0 ? `<button type="button" class="mini" id="btn-jump-invaders">切换目标 ›</button>` : ''}
      </div>
      <div class="hub-grid cols-2">
        <button type="button" class="choice is-compact" data-god="trib_real" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || !canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('thunder')}<span class="label">降紫霄真劫</span></span>
          <span class="hint">耗 1.0 权柄 · 重创外敌</span>
        </button>
        <button type="button" class="choice is-compact" data-god="trib_fake" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || !canPayAuth(view.authorityPoints, 0.5) || world.fakeTribUsed >= 2 ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('spell')}<span class="label">放假劫诈步</span></span>
          <span class="hint">耗 0.5 权柄 · 余 ${Math.max(0, 2 - (world.fakeTribUsed || 0))}/2</span>
        </button>
        <button type="button" class="choice is-compact" data-god="bless_elder" data-npc="${escHtml(openElderTarget?.id || '')}" ${!openElderTarget || openElderTarget.openBlessed || !canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('promote')}<span class="label">${escHtml(openElderBtnLabel)}</span></span>
          <span class="hint">耗 1.0 权柄 · 加护老祖</span>
        </button>
        <button type="button" class="choice is-compact is-primary" data-god="avatar_intercept" data-target="${escHtml(targetInv?.id || '')}" ${!targetInv || targetInv.avatarInterceptedCount >= 1 || !canPayAuth(view.authorityPoints, 1.4) ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('sword')}<span class="label">化身截杀</span></span>
          <span class="hint">耗 1.4 权柄 · 手打弈道盘</span>
        </button>
      </div>
    ` : `
      <div class="god-ended-line">此界已尘埃落定（${view.phase === 'extracted' ? '炼界萃取圆满' : '界心已被攻破'}）。</div>
    `;

    const simControlHtml = isSealing ? `
      <div class="sim-cta-stack">
        <button type="button" class="cta-gold-btn" id="btn-clock-1h">
          <strong>演化推进 +1h</strong>
          <small>演进千年宗门兴衰与活人破境 · 当前 ${view.clockHour.toFixed(1)}/${view.sealHours}h</small>
        </button>
        <button type="button" class="choice is-compact full-w" id="btn-clock-open">
          <span class="choice-row">${iconHtml('action')}<span class="label">一键演至界门洞开（${view.sealHours}h）</span></span>
          <span class="hint">直接完成全部封门发育，迎接域外群修降临</span>
        </button>
      </div>
    ` : isOpenOrRush ? (st.creatorReadyToExtract ? `
      <div class="sim-cta-stack">
        <button type="button" class="cta-gold-btn is-extract-pulse" id="btn-manual-extract">
          <strong>✦ 立即炼界萃取！</strong>
          <small>守界倒计时已满 · 整界坍缩凝作世界道果与 9 项家当</small>
        </button>
        <button type="button" class="choice is-compact full-w" id="btn-step-bots" ${view.activeInvaders.length === 0 ? 'disabled' : ''}>
          <span class="choice-row">${iconHtml('sword')}<span class="label">外敌推进 1 步（${view.activeInvaders.length} 人存活）</span></span>
          <span class="hint">再看一合域外客动向后再炼界</span>
        </button>
      </div>
    ` : `
      <div class="sim-cta-stack">
        <button type="button" class="cta-gold-btn" id="btn-clock-1h">
          <strong>推进演化 +1h · 同步演外敌</strong>
          <small>当前 ${view.clockHour.toFixed(1)}/${view.totalHours}h · 守满即可亲手炼界萃取</small>
        </button>
        <div class="hub-grid cols-2">
          <button type="button" class="choice is-compact" id="btn-spawn-bots" ${view.phase !== 'open' ? 'disabled' : ''}>
            <span class="choice-row">${iconHtml('char')}<span class="label">投放 5 域外客</span></span>
            <span class="hint">${view.phase === 'open' ? '放行劫主与游侠入界' : '末劫已闭门'}</span>
          </button>
          <button type="button" class="choice is-compact" id="btn-step-bots" ${view.activeInvaders.length === 0 ? 'disabled' : ''}>
            <span class="choice-row">${iconHtml('sword')}<span class="label">外敌推进 1 步</span></span>
            <span class="hint">存活 ${view.activeInvaders.length} 名域外客</span>
          </button>
        </div>
      </div>
    `) : `
      <div class="sim-cta-stack">
        <button type="button" class="cta-gold-btn" id="btn-view-result">
          <strong>查看炼界道果结算</strong>
          <small>查阅 9 项回流家当与《永寂界碑》史略</small>
        </button>
        <button type="button" class="choice is-compact full-w" id="btn-forge-next">
          <span class="choice-row">${iconHtml('action')}<span class="label">另辟新界</span></span>
          <span class="hint">重开一方全新修仙天地</span>
        </button>
      </div>
    `;

    stage.innerHTML = `
      <div class="sim-live-layout">
        <div class="sim-col-left">
          <!-- 上半屏 16-bit 六域山河像素画布 -->
          <section class="scene-banner is-map-banner ${st.sceneFolded ? 'is-folded' : ''}">
            ${st.sceneFolded ? '' : `
              <div class="px-map-wrap">
                <canvas id="creator-sixmap-canvas" class="px-canvas is-map" aria-label="六域山河16-bit像素地形图"></canvas>
                <div class="map-hotspots-layer">${hotspotsHtml}</div>
              </div>
            `}
            <div class="scene-overlay-top is-compact">
              <span class="scene-sub-pill">暗律：${view.darkLaws.length > 0 ? view.darkLaws.map((d) => escHtml(d.name)).join(' · ') : '无'}</span>
              <span class="scene-corner-badge">界心盾 ${Math.round(view.coreDefense.startShieldPct * 100)}%</span>
            </div>
            <button type="button" class="scene-fold-btn" id="btn-toggle-scene-fold">
              ${st.sceneFolded ? 'v 展开六域山河图' : '^ 收起实景'}
            </button>
          </section>

          <div class="rumor-bar is-clickable" id="btn-rumor-chronicle">
            <span class="rumor-k">[界海风闻]</span>
            <span class="rumor-txt">${escHtml(latestChron ? `${fmtYearShort(latestChron.year)} · ${latestChron.text}` : '初开天地，灵脉初涌。')}</span>
            <em class="rumor-link">编年 ›</em>
          </div>
        </div>

        <div class="sim-col-right">
          <div class="sec-head">
            <span>选中疆域 · ${escHtml(selReg.name)}${selReg.isCoreRegion ? '（真核）' : ''}</span>
            <small>${escHtml(selReg.ownerSectName)} · 灵${selReg.aura} · 活人${selReg.livingNpcs.length}</small>
          </div>
          <section class="px-frame region-inspector">
            ${selReg.anomalies.length > 0 ? `<div class="anom-strip">异象：${escHtml(selReg.anomalies.join(' · '))}</div>` : ''}
            ${selReg.livingNpcs.length === 0 && isSealing ? '<div class="ri-empty-tip">本域暂无在世活人，可「降灵潮」引宗门入驻，或直接跨域点化他域天才。</div>' : ''}
            ${godActionsHtml}
          </section>

          <div class="sec-head"><span>演世推演</span><small>权柄 ${formatAuthVal(view.authorityPoints)}/${view.maxAuthorityPoints}</small></div>
          <section class="px-frame sim-ctrl-panel">
            ${simControlHtml}
          </section>
        </div>
      </div>
    `;

    if (!st.sceneFolded) {
      const cv = stage.querySelector('#creator-sixmap-canvas');
      mountPixelCanvas('creator-sixmap', cv, drawSixRegionsMap, () => {
        const cur = getState();
        const v = cur.creatorWorld ? getCreatorWorldView(cur.creatorWorld) : view;
        return {
          mode: 'creator',
          regions: v.regions,
          selectedId: cur.creatorSelectedRegionId,
          darkLaws: v.darkLaws.map((x) => x.id),
        };
      });
    }

    stage.querySelector('#btn-toggle-scene-fold')?.addEventListener('click', () => toggleSceneFolded());
    stage.querySelector('#btn-rumor-chronicle')?.addEventListener('click', () => setCreatorTab('chronicle'));
    stage.querySelector('#btn-jump-invaders')?.addEventListener('click', () => setCreatorTab('invaders'));
    stage.querySelectorAll('[data-map-region]').forEach((node) => {
      node.addEventListener('click', () => {
        st.creatorSelectedRegionId = node.getAttribute('data-map-region');
        const rObj = view.regions.find((r) => r.id === st.creatorSelectedRegionId);
        if (rObj?.activeInvaders?.length > 0) st.creatorSelectedInvaderId = rObj.activeInvaders[0].id;
        notify();
      });
    });

    bindGodActions(stage, world, st);
    stage.querySelector('#btn-clock-1h')?.addEventListener('click', () => stepCreatorClock(1, true));
    stage.querySelector('#btn-clock-open')?.addEventListener('click', () => fastForwardToOpen());
    stage.querySelector('#btn-spawn-bots')?.addEventListener('click', () => spawnWaveOfBots(5));
    stage.querySelector('#btn-step-bots')?.addEventListener('click', () => stepCreatorBotsAction());
    stage.querySelector('#btn-manual-extract')?.addEventListener('click', () => triggerManualExtract());
    stage.querySelector('#btn-view-result')?.addEventListener('click', () => openDrawer('extract-result', { world }));
    stage.querySelector('#btn-forge-next')?.addEventListener('click', () => startNewCreatorCycle());
    return;
  }

  // =========================================================================
  // 子页 2：本界活人谱（16-bit 像素小人头像 + 本体虚线名册）
  // =========================================================================
  if (tab === 'people') {
    const sorted = [...view.livingNpcs].sort((a, b) => (b.isPeakElder ? 1 : 0) - (a.isPeakElder ? 1 : 0) || b.realmIdx - a.realmIdx);
    const rowsHtml = sorted.map((n) => {
      const sect = view.sects.find((s) => s.id === n.sectId);
      const reg = REGION_BY_ID[n.regionId];
      const latest = n.history[n.history.length - 1] || '';
      const isDemon = sect?.alignment === '魔道';
      return `
        <div class="dashed-row person-row ${n.isPeakElder ? 'is-peak' : ''}">
          <div class="avatar-box">${renderPixelAvatar(n.name, { isPeakElder: n.isPeakElder, isDemon })}</div>
          <div class="row-main">
            <div class="row-top">
              <b>${escHtml(n.name)}</b>
              <span class="role-badge ${n.isPeakElder ? 'is-gold' : isDemon ? 'is-red' : ''}">${escHtml(n.isPeakElder ? '巅峰老祖' : n.title)}</span>
              <span class="realm-tag">${escHtml(n.realmName)}</span>
            </div>
            <div class="row-sub">
              <span>${escHtml(sect?.name || '散修')} · ${escHtml(reg?.shortName || '')}</span>
              <span>寿 ${Math.round(n.age)}/${Math.round(n.maxAge)}岁 · 战力 ${n.power.toFixed(2)}</span>
            </div>
            <p class="row-bio">${escHtml(latest)}</p>
          </div>
        </div>
      `;
    }).join('') || '<div class="empty-note">当前本界尚无在世活修士。</div>';

    stage.innerHTML = `
      <div class="sec-head">
        <span>本界活人谱（在世 ${view.livingNpcs.length} 人）</span>
        <small>巅峰老祖 ${view.peakElders.length} 位镇守界心</small>
      </div>
      <section class="px-frame list-panel">
        <div class="dashed-list">${rowsHtml}</div>
      </section>
    `;
    return;
  }

  // =========================================================================
  // 子页 3：域外入侵（紫金/游侠像素小人头像 + 锁定施法/截杀）
  // =========================================================================
  if (tab === 'invaders') {
    const allInvs = [...view.allInvaders].reverse();
    const rowsHtml = allInvs.map((inv) => {
      const reg = REGION_BY_ID[inv.regionId];
      const isSel = inv.id === targetInv?.id && inv.status === 'active';
      const hp = Math.max(0, Math.min(100, Math.round(inv.hpPct * 100)));
      const statusTxt = inv.status === 'active' ? `血 ${hp}%`
        : inv.status === 'dead' ? '已陨落'
        : inv.status === 'broke_core' ? '破核得手'
        : '已撤离';
      return `
        <div class="dashed-row person-row ${isSel ? 'is-sel' : ''} is-st-${inv.status}">
          <div class="avatar-box">${renderPixelAvatar(inv.name, { isInvader: true, isRanger: inv.isRanger })}</div>
          <div class="row-main">
            <div class="row-top">
              <b>${escHtml(inv.name)}</b>
              <span class="role-badge ${inv.isRanger ? 'is-jade' : 'is-red'}">${inv.isRanger ? '游侠令' : '破核劫主'}</span>
              <span class="realm-tag">${escHtml(inv.realmName)} · ${statusTxt}</span>
            </div>
            <div class="row-sub">
              <span>位于 ${escHtml(reg?.shortName || '')} · 破律 ${inv.brokenWorldLaws.length} · 携宝 ${inv.lootValueYi}亿</span>
            </div>
            ${inv.deathCause ? `<p class="row-bio is-danger">${escHtml(inv.deathCause)}</p>` : ''}
            ${inv.status === 'active' ? `
              <div class="row-acts">
                <button type="button" class="mini ${isSel ? 'is-primary' : ''}" data-lock-inv="${escHtml(inv.id)}">${isSel ? '已锁定' : '锁定并去施法'}</button>
                <button type="button" class="mini" data-god="trib_real" data-target="${escHtml(inv.id)}" ${!canPayAuth(view.authorityPoints, 1.0) ? 'disabled' : ''}>降真劫(1.0)</button>
                <button type="button" class="mini is-primary" data-god="avatar_intercept" data-target="${escHtml(inv.id)}" ${inv.avatarInterceptedCount >= 1 || !canPayAuth(view.authorityPoints, 1.4) ? 'disabled' : ''}>化身截杀(1.4)</button>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('') || '<div class="empty-note">暂无域外降临者踏入此界。界门洞开后可点下方放行域外客入场！</div>';

    stage.innerHTML = `
      <div class="sec-head">
        <span>域外入侵（存活 ${view.activeInvaders.length} / 累计 ${view.allInvaders.length}）</span>
        <small>权柄 ${formatAuthVal(view.authorityPoints)}/${view.maxAuthorityPoints}</small>
      </div>
      ${view.phase === 'open' ? `
        <div class="inline-bar-wrap">
          <button type="button" class="choice is-compact is-primary full-w" id="btn-spawn-bots-tab">
            <span class="choice-row">${iconHtml('sword')}<span class="label">投放 5 名域外客入界</span></span>
            <span class="hint">立即放行劫主与游侠来闯此界</span>
          </button>
        </div>
      ` : ''}
      <section class="px-frame list-panel">
        <div class="dashed-list">${rowsHtml}</div>
      </section>
    `;

    stage.querySelector('#btn-spawn-bots-tab')?.addEventListener('click', () => spawnWaveOfBots(5));
    stage.querySelectorAll('[data-lock-inv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.creatorSelectedInvaderId = btn.getAttribute('data-lock-inv');
        const inv = view.activeInvaders.find((e) => e.id === st.creatorSelectedInvaderId);
        if (inv) st.creatorSelectedRegionId = inv.regionId;
        setCreatorTab('sim');
      });
    });
    bindGodActions(stage, world, st);
    return;
  }

  // =========================================================================
  // 子页 4：世界编年史（本体行止录卷轴）
  // =========================================================================
  const items = [...view.chronicle].reverse().slice(0, 60);
  stage.innerHTML = `
    <div class="sec-head">
      <span>万载山河编年（共 ${view.chronicle.length} 卷）</span>
      <small>宗门大战 ${view.simStats.sectWars} 场</small>
    </div>
    <section class="story-scroll chron-scroll">
      ${items.map((c) => `
        <div class="dashed-row chron-row is-${escHtml(c.kind || 'history')}">
          <span class="chron-yr">${escHtml(fmtYearShort(c.year))}</span>
          <p>${escHtml(c.text)}</p>
        </div>
      `).join('') || '<div class="empty-note">尚无演化纪事</div>'}
    </section>
  `;
}

export function renderCreatorView(stage) {
  const st = getState();
  if (!st.creatorWorld) renderGenesisScroll(stage);
  else renderLiveWorld(stage);
}
