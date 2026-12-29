/**
 * 造物主单屏双态视图（public/js/creatorView.js）
 * - 摆盘态：严格一屏（ctx条 + 4×4沙盘 + 上下文操作带 + 底部手牌卡与一键神局/封门开界）
 * - 守界态：严格一屏（三段进度ctx条 + 4×4上帝视角沙盘 + 锁敌施法操作带 + 播报条与3主控钮）
 */

import {
  BOARD_CARDS,
  BOARD_CARD_BY_ID,
  BOARD_PRESETS,
  BOARD_PRESET_IDS,
  WORLD_TIER_BY_ID,
  INVEST_TIER_BY_ID,
  coordKey,
  getBoardCardCost,
} from '../../src/engine/boardData.js';
import {
  placeBoardCard,
  removeBoardCard,
  moveBoardCard,
  applyBoardPreset,
  evaluateBoard,
  createBoardWorld,
  advanceBoardClock,
  enterBoardWorld,
  creatorGridIntervene,
  extractBoardWorld,
  getCoreDefenseStatus,
} from '../../src/engine/boardSim.js';
import {
  BOARD_EXPLORER_ARCHETYPE_IDS,
  buildBoardBotConfig,
  runBoardBotTurn,
} from '../../src/engine/boardBots.js';
import { bundleValueYi, COMBAT_STYLE_BY_ID } from '../../src/engine/laws.js';
import { buildFighterSpec, createRng, createYidaoSession } from '../../src/engine/yidaoKernel.js';
import {
  getState,
  notify,
  openDrawer,
  showToast,
  fmtYi,
  fmtYears,
} from './state.js';
import { renderCreatorBuildBoard, renderCreatorLiveBoard } from './boardRender.js';
import { openYidaoModal } from './yidaoModal.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function getCardCostTag(card, tierId) {
  if (card.id === 'world_core') return '必放内格';
  if (card.category === 'dark_law') {
    const c = getBoardCardCost(card.id, tierId);
    return `0晶·${c.reincarnation}轮`;
  }
  if (card.id === 'fake_core') return '钓鱼幻阵';
  const c = getBoardCardCost(card.id, tierId);
  return `${Math.round(c.xianjing / 1e4)}万仙晶`;
}

/** 渲染造物主摆盘态 */
function renderBuildView(container) {
  const st = getState();
  const d = st.draft;
  const evalRes = evaluateBoard(d.grid, d.tierId, d.investTierId, d.extraRareBoost);
  const tier = WORLD_TIER_BY_ID[d.tierId];
  const inv = INVEST_TIER_BY_ID[d.investTierId];
  const style = COMBAT_STYLE_BY_ID[d.avatarStyleId] || COMBAT_STYLE_BY_ID.iron_array;

  // 顶部上下文条
  const ctxHtml = `
    <div class="ctx-bar">
      <div class="ctx-group">
        <button type="button" class="ctx-chip clickable" data-open-drawer="worldConfig" id="btn-world-config">
          ${esc(tier.shortName.slice(0, 2))} ${tier.sealHours}h+${tier.openHours}h · ${esc(inv.name.split(' ')[0])} ▾
        </button>
        <button type="button" class="ctx-chip clickable" data-open-drawer="avatarConfig" data-drawer-target="creator" id="btn-avatar-config">
          ${esc(style.name.slice(0, 4))} 4招 ▾
        </button>
      </div>
      <span class="ctx-chip gold" title="已激活连锁与预期催熟倍率">
        连锁 ${evalRes.counts.synergies} · ${evalRes.preview.effectiveYieldMult.toFixed(2)}x
      </span>
    </div>
  `;

  // 4×4 沙盘
  const boardHtml = renderCreatorBuildBoard({
    grid: d.grid,
    evalRes,
    selectedCell: d.selectedCell,
    moveSource: d.moveSource,
  });

  // 上下文操作带
  let stripClass = 'action-strip';
  let descHtml = '';
  let btnsHtml = '';

  if (d.lastSynergyFlash) {
    stripClass += ' syn-flash';
    descHtml = `★ <b>连锁异变：${esc(d.lastSynergyFlash.name)}</b> — ${esc(d.lastSynergyFlash.desc)}`;
  } else if (d.moveSource) {
    const [mr, mc] = d.moveSource;
    const mcId = d.grid[mr][mc];
    descHtml = `换位中：请点击目标格，将<b>${esc(BOARD_CARD_BY_ID[mcId]?.name || '')}</b>移至新位。`;
    btnsHtml = `<button type="button" class="act-btn" data-build-act="cancel-move">取消换位</button>`;
  } else if (d.selectedCell) {
    const [sr, sc] = d.selectedCell;
    const cid = d.grid[sr][sc];
    const card = cid ? BOARD_CARD_BY_ID[cid] : null;
    const meta = evalRes.tileMeta[sr][sc];
    if (card) {
      const synTxt = meta.mutatedTitle ? `【${meta.mutatedTitle}】` : `【${card.name}】`;
      descHtml = `<b>${esc(synTxt)}</b> ${esc(card.desc)}`;
      btnsHtml = `
        <button type="button" class="act-btn cyan" data-build-act="start-move">换位</button>
        <button type="button" class="act-btn danger" data-build-act="remove-cell">撤回</button>
        ${d.selectedCardId && d.selectedCardId !== cid ? `<button type="button" class="act-btn primary" data-build-act="place-selected">替换为「${esc(BOARD_CARD_BY_ID[d.selectedCardId]?.shortName)}」</button>` : ''}
      `;
    } else {
      const hand = d.selectedCardId ? BOARD_CARD_BY_ID[d.selectedCardId] : null;
      descHtml = hand
        ? `空灵脉 (${sr + 1},${sc + 1})：再点可落子<b>「${esc(hand.name)}」</b>（${esc(getCardCostTag(hand, d.tierId))}）。`
        : `空灵脉 (${sr + 1},${sc + 1})：先在下方选一张手牌再点此格落子。`;
      if (hand) {
        btnsHtml = `<button type="button" class="act-btn primary" data-build-act="place-selected">落子「${esc(hand.shortName)}」</button>`;
      }
    }
  } else if (!evalRes.valid) {
    descHtml = `<span style="color:var(--crimson)">⚠ ${esc(evalRes.errors[0])}</span>`;
  } else {
    const hand = d.selectedCardId ? BOARD_CARD_BY_ID[d.selectedCardId] : null;
    descHtml = hand
      ? `已选手牌<b>「${esc(hand.name)}」</b>：点击沙盘空格落子，或点已有格换位/撤回。`
      : `已激活 <b>${evalRes.counts.synergies}</b> 处相邻化学连锁，预计总耗 <b>${fmtYi(evalRes.costs.totalSpentValueYi)}</b>。`;
  }

  const stripHtml = `
    <div class="${stripClass}">
      <div class="action-desc"><div class="action-desc-text">${descHtml}</div></div>
      ${btnsHtml ? `<div class="action-btns">${btnsHtml}</div>` : ''}
    </div>
  `;

  // 手牌过滤
  const deckCards = BOARD_CARDS.filter((c) => c.category === d.deckTab);
  const placedUnique = new Set();
  for (const row of d.grid) {
    for (const id of row) if (id) placedUnique.add(id);
  }

  const cardsHtml = deckCards.map((card) => {
    const isSel = d.selectedCardId === card.id;
    const isUniquePlaced = (card.category === 'dark_law' || card.maxCount === 1) && placedUnique.has(card.id);
    const catCls = card.category === 'dark_law'
      ? 'hc-cat-dark_law'
      : card.category === 'core'
        ? 'hc-cat-core'
        : card.isGuardianSect
          ? 'hc-cat-guardian'
          : 'hc-cat-infra';
    return `
      <button type="button" class="hand-card ${catCls} ${isSel ? 'selected' : ''} ${isUniquePlaced ? 'placed' : ''}" data-pick-card="${card.id}">
        <div class="hc-icon">${card.icon}</div>
        <div class="hc-info">
          <div class="hc-name">${esc(card.shortName)}</div>
          <div class="hc-cost">${isUniquePlaced ? '已在盘' : esc(getCardCostTag(card, d.tierId).slice(0, 6))}</div>
        </div>
      </button>
    `;
  }).join('');

  const curPreset = BOARD_PRESETS[BOARD_PRESET_IDS[d.presetIdx % BOARD_PRESET_IDS.length]];

  // 桌面端右侧实时连锁清单
  const synListHtml = evalRes.synergies.length > 0
    ? evalRes.synergies.map((s) => `
        <div class="mini-list-item">
          <div>
            <b style="color:var(--gold)">★ ${esc(s.name)}</b>
            <div style="font-size:11px;color:var(--text-sub)">${esc(s.desc.slice(0, 34))}</div>
          </div>
          <span class="ctx-chip">${s.kind === 'guard_chain' ? '护核' : s.kind === 'positive' ? '正向' : '异变'}</span>
        </div>
      `).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">将相邻牌配对（如 丹宗+逆丹毒、剑冢+雷池、宗门+真界心）立刻亮起化学连锁！</div>`;

  const dockHtml = `
    <div class="dock-panel">
      <div class="deck-tabs-row">
        <div class="deck-tabs">
          <button type="button" class="deck-tab ${d.deckTab === 'infra' ? 'active' : ''}" data-deck-tab="infra">基建(仙晶)</button>
          <button type="button" class="deck-tab ${d.deckTab === 'dark_law' ? 'active' : ''}" data-deck-tab="dark_law">暗法则(0仙晶)</button>
          <button type="button" class="deck-tab ${d.deckTab === 'core' ? 'active' : ''}" data-deck-tab="core">核心双子</button>
        </div>
        <div class="deck-meta">暗律 <b>${evalRes.counts.darkLaws}/${evalRes.tierInvest.allowedDarkLaws}</b> · <b>${fmtYi(evalRes.costs.totalSpentValueYi)}</b></div>
      </div>

      <div class="card-rail">${cardsHtml}</div>

      <div class="desktop-only">
        <div class="side-section-title">
          <span>已激活相邻化学连锁（${evalRes.counts.synergies}）</span>
          <span style="font-size:11px;color:var(--text-sub)">老祖终局：${esc(evalRes.preview.finalRealmLabel)} · 准入 ${esc(evalRes.preview.realmCapLabel)}</span>
        </div>
        <div class="side-scroll">${synListHtml}</div>
      </div>

      <div class="dock-actions">
        <button type="button" class="main-btn" id="btn-cycle-preset" title="切换 3 套一键神局">
          一键神局 · ${esc(curPreset.name.slice(0, 4))}
        </button>
        <button type="button" class="main-btn gold" id="btn-open-world" ${evalRes.valid ? '' : 'disabled'}>
          封门开界
        </button>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div class="stage-grid">
      <div class="stage-left">
        ${ctxHtml}
        ${boardHtml}
        ${stripHtml}
      </div>
      <div class="stage-right">
        ${dockHtml}
      </div>
    </div>
  `;

  // 绑定事件
  container.querySelectorAll('[data-open-drawer]').forEach((el) => {
    el.addEventListener('click', () => {
      openDrawer(el.getAttribute('data-open-drawer'), { target: el.getAttribute('data-drawer-target') || 'creator' });
    });
  });

  container.querySelectorAll('[data-deck-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      d.deckTab = btn.getAttribute('data-deck-tab');
      const first = BOARD_CARDS.find((c) => c.category === d.deckTab);
      if (first) d.selectedCardId = first.id;
      d.lastSynergyFlash = null;
      notify(false);
    });
  });

  container.querySelectorAll('[data-pick-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      d.selectedCardId = btn.getAttribute('data-pick-card');
      d.moveSource = null;
      d.lastSynergyFlash = null;
      notify(false);
    });
  });

  container.querySelectorAll('[data-board-cell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [r, c] = btn.getAttribute('data-board-cell').split(',').map(Number);
      d.lastSynergyFlash = null;

      // 若处于换位模式
      if (d.moveSource) {
        const [fr, fc] = d.moveSource;
        if (fr === r && fc === c) {
          d.moveSource = null;
          notify(false);
          return;
        }
        const beforeSynIds = new Set(evaluateBoard(d.grid, d.tierId, d.investTierId, d.extraRareBoost).synergies.map((s) => `${s.id}:${s.from}-${s.to}`));
        const mv = moveBoardCard(d.grid, fr, fc, r, c);
        if (!mv.ok) {
          showToast(mv.reason);
          return;
        }
        d.grid = mv.grid;
        d.moveSource = null;
        d.selectedCell = [r, c];
        flashNewSynergy(d, beforeSynIds);
        notify();
        return;
      }

      const existing = d.grid[r][c];
      // 点空格且手里有牌 → 直接落子！
      if (!existing && d.selectedCardId) {
        const beforeSynIds = new Set(evaluateBoard(d.grid, d.tierId, d.investTierId, d.extraRareBoost).synergies.map((s) => `${s.id}:${s.from}-${s.to}`));
        const res = placeBoardCard(d.grid, r, c, d.selectedCardId);
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        d.grid = res.grid;
        d.selectedCell = [r, c];
        flashNewSynergy(d, beforeSynIds);
        notify();
        return;
      }

      // 选中已有格
      d.selectedCell = [r, c];
      notify(false);
    });
  });

  container.querySelector('[data-build-act="start-move"]')?.addEventListener('click', () => {
    if (d.selectedCell) {
      d.moveSource = [...d.selectedCell];
      notify(false);
    }
  });

  container.querySelector('[data-build-act="cancel-move"]')?.addEventListener('click', () => {
    d.moveSource = null;
    notify(false);
  });

  container.querySelector('[data-build-act="remove-cell"]')?.addEventListener('click', () => {
    if (!d.selectedCell) return;
    const [r, c] = d.selectedCell;
    const res = removeBoardCard(d.grid, r, c);
    if (res.ok) {
      d.grid = res.grid;
      d.selectedCell = null;
      notify();
    }
  });

  container.querySelector('[data-build-act="place-selected"]')?.addEventListener('click', () => {
    if (!d.selectedCell || !d.selectedCardId) return;
    const [r, c] = d.selectedCell;
    const beforeSynIds = new Set(evaluateBoard(d.grid, d.tierId, d.investTierId, d.extraRareBoost).synergies.map((s) => `${s.id}:${s.from}-${s.to}`));
    const res = placeBoardCard(d.grid, r, c, d.selectedCardId);
    if (!res.ok) {
      showToast(res.reason);
      return;
    }
    d.grid = res.grid;
    flashNewSynergy(d, beforeSynIds);
    notify();
  });

  container.querySelector('#btn-cycle-preset')?.addEventListener('click', () => {
    d.presetIdx = (d.presetIdx + 1) % BOARD_PRESET_IDS.length;
    const pid = BOARD_PRESET_IDS[d.presetIdx];
    const applied = applyBoardPreset(pid, d.tierId);
    d.presetId = pid;
    d.investTierId = applied.investId;
    d.grid = applied.grid;
    d.selectedCell = null;
    d.moveSource = null;
    const ev = evaluateBoard(d.grid, d.tierId, d.investTierId, d.extraRareBoost);
    d.lastSynergyFlash = ev.synergies[0]
      ? { name: `套用【${applied.presetName}】`, desc: `已亮起 ${ev.synergies.length} 处相邻连锁！` }
      : { name: `套用【${applied.presetName}】`, desc: '0 暗法则裸奔聚宝盘，专测高危抄家！' };
    showToast(`已切换一键神局：${applied.presetName}`);
    notify();
  });

  container.querySelector('#btn-open-world')?.addEventListener('click', () => {
    const seed = `creator-world-${d.worldSeq}-${Date.now().toString(36)}`;
    const ownNames = ['太初玄天', '鸿蒙剑界', '玉衡道域', '沧澜仙庭', '扶摇古界'];
    const worldName = ownNames[(d.worldSeq - 1) % ownNames.length];
    const created = createBoardWorld(st.creator, {
      tierId: d.tierId,
      investTierId: d.investTierId,
      extraRareBoost: d.extraRareBoost,
      grid: d.grid,
      avatarStyleId: d.avatarStyleId,
      avatarSlots: d.avatarSlots,
      avatarFeintSlot: d.avatarFeintSlot,
      avatarFeintTell: d.avatarFeintTell,
      seed,
      worldName,
    });
    if (!created.ok) {
      showToast(created.reason);
      return;
    }
    d.worldSeq += 1;
    st.creatorWorld = created.world;
    st.creatorSelectedCell = [...created.world.coreCoord];
    showToast(`「${created.world.name}」封门辟界！激活 ${created.world.synergies.length} 处连锁`);
    notify();
  });
}

function flashNewSynergy(draft, beforeSet) {
  const after = evaluateBoard(draft.grid, draft.tierId, draft.investTierId, draft.extraRareBoost);
  const fresh = after.synergies.find((s) => !beforeSet.has(`${s.id}:${s.from}-${s.to}`));
  if (fresh) {
    draft.lastSynergyFlash = { name: fresh.name, desc: fresh.desc };
    showToast(`★ 连锁异变：${fresh.name}！`);
  }
}

/** 渲染造物主守界态（上帝视角实时看外敌小旗 + 降劫 + 化身截杀 + 炼界萃取） */
function renderLiveView(container) {
  const st = getState();
  const world = st.creatorWorld;
  const pct = Math.min(100, Math.round((world.clockHour / Math.max(1, world.totalHours)) * 100));
  const phaseLabelMap = {
    sealed: '封门',
    open: '洞开',
    rush: '末劫',
    extracted: '大成',
    plundered: '遭劫',
  };
  const isEnded = world.phase === 'extracted' || world.phase === 'plundered';

  const ctxHtml = `
    <div class="ctx-bar">
      <div class="phase-track">
        <span class="phase-badge ${world.phase}">${phaseLabelMap[world.phase] || world.phase}</span>
        <div class="phase-bar-shell"><div class="phase-bar-fill" style="width:${pct}%"></div></div>
        <span class="phase-meta">${world.clockHour}/${world.totalHours}h · ${fmtYears(world.currentYear)} · 权<b>${world.authorityPoints.toFixed(1)}</b></span>
      </div>
      <button type="button" class="ctx-chip clickable" data-open-drawer="chronicle" id="btn-chronicle">界史</button>
    </div>
  `;

  const boardHtml = renderCreatorLiveBoard({
    world,
    selectedCell: st.creatorSelectedCell,
  });

  // 查找当前选中格信息与活跃外敌
  const activeExplorers = world.explorers.filter((e) => e.status === 'active');
  const fallenExplorers = world.explorers.filter((e) => e.status === 'dead');

  let selCoord = st.creatorSelectedCell;
  if (!selCoord && activeExplorers.length > 0 && activeExplorers[0].pos) {
    selCoord = [...activeExplorers[0].pos];
    st.creatorSelectedCell = selCoord;
  }

  let stripDesc = `「${world.name}」存活外敌 <b>${activeExplorers.length}</b> 名，点亮白骨灯 <b>${fallenExplorers.length}</b> 盏。`;
  let stripBtns = '';

  if (selCoord) {
    const [sr, sc] = selCoord;
    const tile = world.tiles[sr][sc];
    const hereInvaders = activeExplorers.filter((e) => e.pos && e.pos[0] === sr && e.pos[1] === sc);

    if (hereInvaders.length > 0 && !isEnded) {
      const tgt = hereInvaders[0];
      const tribCd = tgt.pendingTribulation
        ? '劫云未落'
        : tgt.tribCount >= 2
          ? '已达2劫上限'
          : (tgt.steps - tgt.lastTribStep < 3 && tgt.tribCount > 0)
            ? '冷却中'
            : '';
      stripDesc = `锁定外敌<b>「${esc(tgt.name)}」</b>（血${Math.round(tgt.hpPct * 100)}%·精${tgt.energy}·于${esc(tile.displayName)}）${hereInvaders.length > 1 ? ` 等${hereInvaders.length}人` : ''}`;
      stripBtns = `
        <button type="button" class="act-btn danger" data-live-intervene="trib_real" data-target-id="${tgt.id}" ${tribCd || world.authorityPoints < 1 ? 'disabled' : ''}>降真劫(1.0)</button>
        <button type="button" class="act-btn" data-live-intervene="trib_fake" data-target-id="${tgt.id}" ${tribCd || world.fakeTribUsed >= 2 || world.authorityPoints < 0.5 ? 'disabled' : ''}>放假劫(0.5)</button>
        <button type="button" class="act-btn primary" data-live-intervene="avatar_intercept" data-target-id="${tgt.id}" ${world.authorityPoints < 1.4 ? 'disabled' : ''}>化身截杀(1.4)</button>
      `;
    } else if (tile.isGuardianSect && !tile.defeated && !isEnded) {
      stripDesc = `<b>${esc(tile.displayName)}</b>（${esc(tile.realmLabel)} · 战力 ${tile.power.toFixed(2)} · 血 ${Math.round(tile.hpPct * 100)}%）`;
      if (world.phase === 'open' || world.phase === 'rush') {
        stripBtns = `
          <button type="button" class="act-btn jade" data-live-intervene="bless_guardian" data-coord="${sr},${sc}" ${tile.blessedCount >= 2 || world.authorityPoints < 1 ? 'disabled' : ''}>
            赐法强化(1.0权·${tile.blessedCount}/2)
          </button>
        `;
      }
    } else if (tile.bones.length > 0) {
      const lastBone = tile.bones[tile.bones.length - 1];
      stripDesc = `<b>${esc(tile.displayName)}</b> · 🕯 白骨残灯×${tile.bones.length}：「${esc(lastBone.cause)}」`;
    } else if (tile.cardId === 'world_core') {
      const def = getCoreDefenseStatus(world);
      stripDesc = `<b>真·世界核心</b> · 护核锁链 ${def.activeGuardChains} 条 · 开局护盾 ${Math.round(def.startShieldPct * 100)}% · 催熟池 <b>${fmtYi(world.prizePoolValueYi)}</b>`;
    } else {
      stripDesc = `<b>${esc(tile.displayName)}</b> · ${tile.cardId ? esc(BOARD_CARD_BY_ID[tile.cardId]?.desc || '') : '空灵脉，外敌通行消耗 1 点精力。'}`;
    }
  }

  const stripHtml = `
    <div class="action-strip">
      <div class="action-desc"><div class="action-desc-text">${stripDesc}</div></div>
      ${stripBtns ? `<div class="action-btns">${stripBtns}</div>` : ''}
    </div>
  `;

  const latestNews = world.chronicle.length > 0
    ? world.chronicle[world.chronicle.length - 1].text
    : `「${world.name}」静待演化。`;

  const remainHours = Math.max(0, Number((world.totalHours - world.clockHour).toFixed(1)));
  const readyExtract = world.clockHour >= world.totalHours;

  let mainBtnsHtml = '';
  if (isEnded) {
    mainBtnsHtml = `
      <button type="button" class="main-btn" id="btn-view-settlement">查看结算礼单</button>
      <button type="button" class="main-btn gold" id="btn-new-world">再辟新界</button>
    `;
  } else if (world.phase === 'sealed') {
    mainBtnsHtml = `
      <button type="button" class="main-btn" id="btn-clock-1h">推进 1h</button>
      <button type="button" class="main-btn" id="btn-clock-open">封门圆满开界</button>
      <button type="button" class="main-btn gold" id="btn-extract-world" title="封门中可点此加速至终局炼界">炼界(${remainHours}h)</button>
    `;
  } else {
    const midBtn = activeExplorers.length > 0
      ? `<button type="button" class="main-btn" id="btn-step-bots">演进 1 步(${activeExplorers.length})</button>`
      : `<button type="button" class="main-btn" id="btn-spawn-bots">投放 5 外敌</button>`;
    mainBtnsHtml = `
      <button type="button" class="main-btn compact" id="btn-clock-1h">+1h</button>
      ${midBtn}
      ${activeExplorers.length > 0 ? `<button type="button" class="main-btn compact" id="btn-spawn-bots" title="追加新一波域外入侵者">+5敌</button>` : ''}
      <button type="button" class="main-btn gold ${readyExtract ? 'pulse' : ''}" id="btn-extract-world">
        ${readyExtract ? '炼界萃取！' : `炼界(${remainHours}h)`}
      </button>
    `;
  }

  // 桌面端右侧入侵者与界史面板
  const invListHtml = activeExplorers.length > 0
    ? activeExplorers.map((e) => `
        <button type="button" class="mini-list-item clickable" data-focus-exp="${e.pos ? e.pos.join(',') : ''}">
          <div>
            <span class="flag-dot ${e.archetype}" style="margin-right:5px;vertical-align:middle"></span>
            <b>${esc(e.name)}</b>
            <span style="color:var(--text-sub);margin-left:4px">${e.pos ? `(${e.pos[0] + 1},${e.pos[1] + 1})` : '待降'}</span>
          </div>
          <span style="font-size:11px;color:var(--gold)">血${Math.round(e.hpPct * 100)}% · 精${e.energy}</span>
        </button>
      `).join('')
    : `<div class="mini-list-item" style="color:var(--text-muted)">${world.phase === 'sealed' ? '封门养界中，推至洞开后可投放 5 名域外入侵者！' : '界内暂无存活外敌，点「投放 5 外敌」引诸天强敌入瓮！'}</div>`;

  const newsListHtml = world.chronicle.slice(-8).reverse().map((c) => `
    <div class="mini-list-item">
      <span>${esc(c.text)}</span>
      <span style="font-size:10.5px;color:var(--text-muted);flex-shrink:0">${c.hour}h</span>
    </div>
  `).join('');

  const mobileInvChips = activeExplorers.length > 0
    ? `<div class="quick-chip-rail mobile-only">${activeExplorers.map((e) => {
        const isLocked = selCoord && e.pos && selCoord[0] === e.pos[0] && selCoord[1] === e.pos[1];
        return `<button type="button" class="ctx-chip clickable ${isLocked ? 'gold' : ''}" data-focus-exp="${e.pos ? e.pos.join(',') : ''}">
          <i class="flag-dot ${e.archetype}" style="width:7px;height:7px"></i>${esc(e.name.slice(0, 4))} ${Math.round(e.hpPct * 100)}%
        </button>`;
      }).join('')}</div>`
    : `<div class="quick-chip-rail mobile-only"><span class="ctx-chip">存活 ${activeExplorers.length}</span><span class="ctx-chip">白骨灯 ${fallenExplorers.length} 盏</span><span class="ctx-chip gold">押金反哺 ${fmtYi(world.economyLedger.forfeitedToCreatorYi)}</span></div>`;

  const dockHtml = `
    <div class="dock-panel">
      <div class="ticker-bar mobile-only" data-open-drawer="chronicle">
        <span class="ticker-tag">界史</span>
        <span class="ticker-txt">${esc(latestNews)}</span>
      </div>
      ${mobileInvChips}

      <div class="desktop-only">
        <div class="side-section-title">
          <span>在场入侵者（${activeExplorers.length} 活 / ${fallenExplorers.length} 陨）</span>
          <span style="font-size:11px;color:var(--text-sub)">押金反哺 ${fmtYi(world.economyLedger.forfeitedToCreatorYi)}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto">${invListHtml}</div>
        <div class="side-section-title" style="margin-top:4px"><span>《界史快讯》</span></div>
        <div class="side-scroll">${newsListHtml}</div>
      </div>

      <div class="dock-actions">${mainBtnsHtml}</div>
    </div>
  `;

  container.innerHTML = `
    <div class="stage-grid">
      <div class="stage-left">
        ${ctxHtml}
        ${boardHtml}
        ${stripHtml}
      </div>
      <div class="stage-right">
        ${dockHtml}
      </div>
    </div>
  `;

  // 绑定事件
  container.querySelectorAll('[data-open-drawer]').forEach((el) => {
    el.addEventListener('click', () => openDrawer(el.getAttribute('data-open-drawer')));
  });

  container.querySelectorAll('[data-live-cell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.creatorSelectedCell = btn.getAttribute('data-live-cell').split(',').map(Number);
      notify(false);
    });
  });

  container.querySelectorAll('[data-focus-exp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.getAttribute('data-focus-exp');
      if (raw) {
        st.creatorSelectedCell = raw.split(',').map(Number);
        notify(false);
      }
    });
  });

  // 上帝视角干预（真劫 / 假劫 / 赐法 / 化身截杀手打弈道盘）
  container.querySelectorAll('[data-live-intervene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-live-intervene');
      if (kind === 'bless_guardian') {
        const [r, c] = btn.getAttribute('data-coord').split(',').map(Number);
        const res = creatorGridIntervene(world, st.creator, { kind, row: r, col: c });
        showToast(res.ok ? '天道赐法成功！老祖回血升战力！' : res.reason);
        notify();
        return;
      }

      const targetId = btn.getAttribute('data-target-id');
      if (kind === 'avatar_intercept') {
        const res = creatorGridIntervene(world, st.creator, { kind, targetId, interactive: true });
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        // 让造物主亲自操盘「巡天化身」作为 A 攻打入侵者 B，严格透传引擎原局参数，结算时自动翻转 winner 交回 finalize！
        const s0 = res.session.getState();
        const swapSession = createYidaoSession({
          specA: buildFighterSpec({
            id: s0.B.id,
            name: s0.B.name,
            styleId: world.avatarConfig.styleId,
            main: world.avatarConfig.main,
            slots: world.avatarConfig.slots,
            feintSlot: world.avatarConfig.feintSlot,
            feintTell: world.avatarConfig.feintTell,
            power: s0.B.power,
            hpPct: s0.B.hp / s0.B.maxHp,
            startShieldPct: s0.B.startShieldPct || 0,
            interventions: s0.B.interventionsLeft,
            isWorldGuard: true,
          }),
          specB: buildFighterSpec({
            id: s0.A.id,
            name: s0.A.name,
            styleId: s0.A.styleId,
            main: s0.A.main,
            slots: s0.A.slots,
            feintSlot: s0.A.feintSlot,
            feintTell: s0.A.feintTell,
            power: s0.A.power,
            hpPct: s0.A.hp / s0.A.maxHp,
            startShieldPct: s0.A.startShieldPct || 0,
            interventions: s0.A.interventionsLeft,
            darkLawBreaks: s0.A.darkLawBreaks,
            baitCount: s0.A.baitCount,
          }),
          seed: `${world.seed}|swap-intercept|${world.actionSeq}`,
          interactive: true,
          darkLaws: world.activeBattleDarkLaws,
          tieBreak: 'defender',
          keepLog: true,
        });

        openYidaoModal({
          title: `巡天化身截杀 · ${s0.A.name}`,
          session: swapSession,
          invertWinner: true,
          onFinish: (mappedRes) => {
            const out = res.finalize(mappedRes);
            showToast(out.killed ? `镇杀成功！${s0.A.name}化作白骨残灯！` : `${s0.A.name}拼死击退了你的巡天化身！`);
            notify();
          },
        });
        return;
      }

      const res = creatorGridIntervene(world, st.creator, { kind, targetId });
      showToast(res.ok ? (kind === 'trib_fake' ? '已降假劫云虚张声势！' : '紫霄真劫云已压顶！') : res.reason);
      notify();
    });
  });

  // 推进 1h
  container.querySelector('#btn-clock-1h')?.addEventListener('click', () => {
    const prevStage = world.sealStage;
    const res = advanceBoardClock(world, st.creator, 1);
    if (res.phase === 'extracted') {
      openDrawer('settlement', { mode: 'creator_extracted', world });
    } else if (world.sealStage > prevStage) {
      showToast(`封门第 ${world.sealStage} 阶突破！全盘宗门老祖境界暴涨！`);
    } else {
      showToast(`推进 1h → 当前 ${world.clockHour}/${world.totalHours}h`);
    }
    notify();
  });

  // 封门圆满开界
  container.querySelector('#btn-clock-open')?.addEventListener('click', () => {
    const need = Math.max(0.5, world.sealHours - world.clockHour);
    advanceBoardClock(world, st.creator, need);
    showToast(`界门洞开！全盘老祖已臻终局境界，可投放 5 外敌！`);
    notify();
  });

  // 投放 5 名不同流派域外入侵者
  container.querySelector('#btn-spawn-bots')?.addEventListener('click', () => {
    if (world.phase !== 'open') {
      showToast('仅界门洞开期可投放域外入侵者！');
      return;
    }
    st.botWaveSeq += 1;
    const rng = createRng(`${world.seed}|wave|${st.botWaveSeq}`);
    const nicknames = {
      detective_raider: '玄机劫主',
      stealth_assassin: '幽影刺客',
      ranger_broker: '青衫游侠',
      reckless_raider: '铁剑莽夫',
      greedy_looter: '贪金客',
    };
    let count = 0;
    BOARD_EXPLORER_ARCHETYPE_IDS.forEach((archId, idx) => {
      const cfg = buildBoardBotConfig(archId, st.botWaveSeq * 10 + idx, `${world.seed}|b|${st.botWaveSeq}|${idx}`);
      cfg.name = `${nicknames[archId] || cfg.name}${st.botWaveSeq > 1 ? st.botWaveSeq : ''}`;
      const ent = enterBoardWorld(world, cfg);
      if (ent.ok) {
        runBoardBotTurn(world, st.creator, ent.explorer, rng);
        count += 1;
      }
    });
    const firstAct = world.explorers.find((e) => e.status === 'active' && e.pos);
    if (firstAct) st.creatorSelectedCell = [...firstAct.pos];
    showToast(`已投放 ${count} 名域外入侵者降生外圈！点红旗格可施法！`);
    notify();
  });

  // 演进 1 步
  container.querySelector('#btn-step-bots')?.addEventListener('click', () => {
    const rng = createRng(`${world.seed}|step|${world.actionSeq + 1}|${world.explorers.length}`);
    world.actionSeq += 1;
    const active = world.explorers.filter((e) => e.status === 'active');
    for (const exp of active) {
      if (world.phase === 'plundered' || world.phase === 'extracted') break;
      runBoardBotTurn(world, st.creator, exp, rng);
    }
    if (world.phase === 'plundered') {
      openDrawer('settlement', { mode: 'creator_plundered', world });
    } else {
      const stillAct = world.explorers.find((e) => e.status === 'active' && e.pos);
      if (stillAct) st.creatorSelectedCell = [...stillAct.pos];
      showToast('界内群雄推进 1 步！');
    }
    notify();
  });

  // 炼界萃取
  container.querySelector('#btn-extract-world')?.addEventListener('click', () => {
    if (world.clockHour < world.totalHours) {
      advanceBoardClock(world, st.creator, world.totalHours - world.clockHour);
    } else {
      extractBoardWorld(world, st.creator);
    }
    openDrawer('settlement', { mode: 'creator_extracted', world });
    notify();
  });

  container.querySelector('#btn-view-settlement')?.addEventListener('click', () => {
    openDrawer('settlement', {
      mode: world.phase === 'extracted' ? 'creator_extracted' : 'creator_plundered',
      world,
    });
  });

  container.querySelector('#btn-new-world')?.addEventListener('click', () => {
    st.creatorWorld = null;
    st.creatorSelectedCell = null;
    notify();
  });
}

export function renderCreatorView(container) {
  const st = getState();
  if (st.creatorWorld) renderLiveView(container);
  else renderBuildView(container);
}
