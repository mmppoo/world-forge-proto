/**
 * 降临者单屏双态视图（public/js/explorerView.js）
 * - 选界态：严格一屏「诸天万界星图」（0 暗法则真名、0 AI 策略名泄密）+ 破核劫令/游侠行令 + 分神降生
 * - 闯界态：严格一屏（紧凑状态ctx条 + 4×4 战争迷雾沙盘 + 反利用/拆劫/打老祖/破界心上下文操作带 + 极简底条）
 */

import { BOARD_CARD_BY_ID, coordKey, getNeighbors, isEdgeCoord } from '../../src/engine/boardData.js';
import {
  advanceBoardClock,
  enterBoardWorld,
  getExplorerBoardView,
  stepBoardTile,
  scoutBoardTile,
  interactTreasureTile,
  triggerTileCounterplay,
  fightTileGuardian,
  attackBoardCore,
  postCoordIntel,
  retreatFromBoard,
  resolveBoardTribulation,
  getCoreDefenseStatus,
} from '../../src/engine/boardSim.js';
import { COMBAT_STYLE_BY_ID } from '../../src/engine/laws.js';
import {
  getState,
  notify,
  openDrawer,
  showToast,
  getStarmapEntries,
  findWorldEntryById,
  buildBlindWorldOmen,
  fmtYi,
  fmtYears,
} from './state.js';
import { renderExplorerFogBoard } from './boardRender.js';
import { openYidaoModal } from './yidaoModal.js';

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** 1. 干净一屏的「诸天万界星图」（严格零泄密） */
function renderStarmapView(container) {
  const st = getState();
  const entries = getStarmapEntries();
  if (entries.length > 0 && !entries.some((e) => e.id === st.explorer.selectedWorldId)) {
    st.explorer.selectedWorldId = entries[0].id;
  }
  const selectedEntry = entries.find((e) => e.id === st.explorer.selectedWorldId) || entries[0];
  const style = COMBAT_STYLE_BY_ID[st.explorer.styleId] || COMBAT_STYLE_BY_ID.karma_reckon;

  const listHtml = entries.map((entry) => {
    const w = entry.world;
    const isSel = selectedEntry && selectedEntry.id === entry.id;
    const fallenCount = w.explorers.filter((e) => e.status === 'dead').length;
    const boneTotal = w.tiles.flat().reduce((s, t) => s + t.bones.length, 0);
    const deadShown = Math.max(fallenCount, boneTotal);
    const omen = buildBlindWorldOmen(w);
    const phaseNote = w.phase === 'sealed' ? '封门待开' : '界门洞开';

    return `
      <button type="button" class="star-card ${isSel ? 'selected' : ''}" data-star-world="${w.id}">
        <div class="star-card-top">
          <div class="star-name">${esc(w.name)}</div>
          <span class="star-tag">${entry.isOwnWorld ? '本尊活界 · ' : ''}${phaseNote}</span>
        </div>
        <div class="star-omen">天象：${esc(omen)}</div>
        <div class="star-metrics">
          <span class="star-pill">演化 <b>${fmtYears(w.evolvedYears)}</b></span>
          <span class="star-pill">准入 <b>${esc(w.realmCapLabel)}</b></span>
          <span class="star-pill">催熟池 <b>${fmtYi(w.prizePoolValueYi)}</b></span>
          <span class="star-pill">残灯 <b>${deadShown}</b> 盏</span>
        </div>
      </button>
    `;
  }).join('');

  const ticketRaider = selectedEntry ? fmtYi(selectedEntry.world.ticketValueYi) : '--';
  const ticketRanger = selectedEntry ? fmtYi(selectedEntry.world.rangerTicketValueYi) : '--';

  container.innerHTML = `
    <div class="starmap-shell">
      <div class="starmap-head">
        <div>
          <div class="starmap-title">诸天万界星图</div>
          <div class="starmap-sub">只观模糊天象，入界凭四邻感知与白骨残灯推理破局</div>
        </div>
        <button type="button" class="ctx-chip clickable" data-open-drawer="avatarConfig" data-drawer-target="explorer">
          ${esc(style.name.slice(0, 4))} 4招 ▾
        </button>
      </div>

      <div class="star-list">${listHtml}</div>

      <div class="token-switch">
        <button type="button" class="token-card ${st.explorer.entryMode === 'raider' ? 'selected' : ''}" data-entry-mode="raider">
          <div class="token-title"><span>破核劫令</span><span style="color:var(--gold)">押 ${ticketRaider}</span></div>
          <div class="token-desc">强攻真界心，独吞或瓜分 100% 催熟池</div>
        </button>
        <button type="button" class="token-card ${st.explorer.entryMode === 'ranger' ? 'selected' : ''}" data-entry-mode="ranger">
          <div class="token-title"><span>游侠行令</span><span style="color:var(--jade)">押 ${ticketRanger}</span></div>
          <div class="token-desc">轻门票摸宝、挂黑市卖坐标，边缘速撤</div>
        </button>
      </div>

      <div class="dock-actions">
        <button type="button" class="main-btn gold" id="btn-enter-world" ${selectedEntry ? '' : 'disabled'}>
          分神降生 · 闯入此界
        </button>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-open-drawer]').forEach((el) => {
    el.addEventListener('click', () => {
      openDrawer(el.getAttribute('data-open-drawer'), { target: 'explorer' });
    });
  });

  container.querySelectorAll('[data-star-world]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.explorer.selectedWorldId = btn.getAttribute('data-star-world');
      notify(false);
    });
  });

  container.querySelectorAll('[data-entry-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      st.explorer.entryMode = btn.getAttribute('data-entry-mode');
      notify(false);
    });
  });

  container.querySelector('#btn-enter-world')?.addEventListener('click', () => {
    if (!selectedEntry) return;
    const { world, creator } = selectedEntry;
    if (world.phase === 'sealed') {
      advanceBoardClock(world, creator, Math.max(0.5, world.sealHours - world.clockHour));
    }
    if (world.phase !== 'open') {
      showToast('此界已过开放期，请择他界降生！');
      return;
    }

    const pid = `player-${Date.now().toString(36)}`;
    const isRanger = st.explorer.entryMode === 'ranger';
    const ent = enterBoardWorld(world, {
      id: pid,
      name: isRanger ? '云游剑客(你)' : '破界道友(你)',
      archetype: isRanger ? 'ranger_broker' : 'detective_raider',
      isRanger,
      styleId: st.explorer.styleId,
      slots: st.explorer.slots,
      feintSlot: st.explorer.feintSlot,
      feintTell: st.explorer.feintTell,
      powerMul: isRanger ? 0.94 : 1.06,
      intelligence: 0.85,
      interventions: 3,
    });
    if (!ent.ok) {
      showToast(ent.reason);
      return;
    }

    st.explorer.activeWorldId = world.id;
    st.explorer.playerId = pid;
    st.explorer.selectedCell = null;
    st.explorer.scoutMode = false;
    st.explorer.lastLog = `分神降临「${world.name}」！任选 4×4 外圈边缘 12 格之一免费踏入翻雾！`;
    showToast(`已入「${world.name}」，点击外圈亮边格免费降生！`);
    notify();
  });
}

/** 2. 单屏战争迷雾闯界态 */
function renderFogRunView(container, entry, exp) {
  const st = getState();
  const { world, creator } = entry;
  const view = getExplorerBoardView(world, exp.id);
  const hpPct = Math.max(0, Math.round(exp.hpPct * 100));

  // 顶部紧凑状态条
  const ctxHtml = `
    <div class="ctx-bar">
      <div class="ctx-stat-row">
        <span class="ctx-stat"><b>${esc(world.realmCapLabel.slice(0, 4))}</b></span>
        <span class="ctx-stat hp ${hpPct <= 40 ? 'low' : ''}">血<b>${hpPct}%</b></span>
        <span class="ctx-stat">寿<b>${exp.lifespan}</b></span>
        <span class="ctx-stat en">精<b>${exp.energy}/${exp.maxEnergy}</b></span>
        <span class="ctx-stat">宝<b>${fmtYi(exp.bagValueYi)}</b></span>
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0">
        <button type="button" class="ctx-chip clickable" data-open-drawer="market" id="btn-market">黑市</button>
        <button type="button" class="ctx-chip clickable" id="btn-back-starmap">星图</button>
      </div>
    </div>
  `;

  const boardHtml = renderExplorerFogBoard({
    world,
    exp,
    view,
    selectedCell: st.explorer.selectedCell || view.pos,
    scoutMode: st.explorer.scoutMode,
  });

  // 上下文操作带：劫云预警 > 选中格动作 > 全局默认指引
  let stripClass = 'action-strip';
  let descHtml = esc(st.explorer.lastLog);
  let btnsHtml = '';

  const selPos = st.explorer.selectedCell || view.pos;
  const selCell = selPos ? view.gridView[selPos[0]][selPos[1]] : null;

  if (exp.status !== 'active') {
    descHtml = exp.status === 'broke_core'
      ? `<b>破核大捷！</b>掠得催熟池与珍宝共计 ${fmtYi(exp.lootValueYi)}！`
      : exp.status === 'retreated'
        ? `<b>携宝安撤！</b>净得 ${fmtYi(exp.lootValueYi)}，情报赚 ${fmtYi(exp.intelEarnedYi)}。`
        : `<b>道身陨落：</b>${esc(exp.deathReason || '化作此界一盏白骨残灯')}。`;
    btnsHtml = `
      <button type="button" class="act-btn primary" id="btn-open-exp-settle">查看战果</button>
      <button type="button" class="act-btn" id="btn-leave-run">重返诸天星图</button>
    `;
  } else if (exp.pendingTribulation) {
    stripClass += ' trib-alert';
    descHtml = `<b style="color:var(--crimson)">⚡ 九霄劫云压顶！</b>${esc(exp.pendingTribulation.warningText)}`;
    btnsHtml = `
      <button type="button" class="act-btn cyan" data-trib-choice="dodge" ${exp.energy < 2 ? 'disabled' : ''}>散宝避雷(-2精)</button>
      <button type="button" class="act-btn" data-trib-choice="hold" ${exp.energy < 1 ? 'disabled' : ''}>停步避锋(-1精)</button>
      <button type="button" class="act-btn danger" data-trib-choice="temper">硬扛淬体(赌假云)</button>
    `;
  } else if (selCell && !selCell.fog) {
    const [r, c] = [selCell.row, selCell.col];
    const actBtns = [];

    // 1. 金色反利用破局大招（最优先高亮！）
    if (selCell.counterplays && selCell.counterplays.length > 0) {
      stripClass += ' syn-flash';
      for (const cp of selCell.counterplays) {
        actBtns.push(`<button type="button" class="act-btn primary" data-exp-act="counterplay" data-cp-id="${cp.id}" data-coord="${r},${c}">⚡ ${esc(cp.name)}</button>`);
      }
      descHtml = `<b>可反利用破局！</b>${esc(selCell.counterplays[0].desc)}`;
    } else if (selCell.cardId === 'bao_ge' && !selCell.treasureLooted) {
      const isTrap = selCell.synergyIds.includes('qian_jin_you_sha');
      descHtml = isTrap
        ? `<b>千金诱杀阵 · 秘阁：</b>宝光翻倍却藏贪雾，忍贪可反削界心守将！`
        : `<b>藏宝秘阁：</b>异界奇珍满架，可取宝入囊。`;
      actBtns.push(`<button type="button" class="act-btn primary" data-exp-act="treasure-take" data-coord="${r},${c}">拿秘宝</button>`);
      actBtns.push(`<button type="button" class="act-btn jade" data-exp-act="treasure-refuse" data-coord="${r},${c}">${isTrap ? '空囊破执！' : '留宝不贪'}</button>`);
    } else if (selCell.cardId === 'world_core') {
      const def = getCoreDefenseStatus(world);
      descHtml = `<b>真·世界核心！</b>护核锁链 ${def.activeGuardChains} 条 · 护盾 ${Math.round(def.startShieldPct * 100)}% · 催熟池 <b>${fmtYi(world.prizePoolValueYi)}</b>`;
      if (!exp.isRanger) {
        actBtns.push(`<button type="button" class="act-btn danger" data-exp-act="attack-core">⚔ 强攻世界核心！</button>`);
      }
    } else if (selCell.category === 'infra' && selCell.realmLabel && !selCell.defeated) {
      descHtml = `<b>${esc(selCell.displayName)}</b>（${esc(selCell.realmLabel)} · 血${Math.round(selCell.hpPct * 100)}%）${selCell.synergyIds.includes('hu_he_suo_lian') ? ' · 连着护核锁链！' : ''}`;
      actBtns.push(`<button type="button" class="act-btn danger" data-exp-act="fight-guardian" data-coord="${r},${c}">⚔ 斩老祖(弈道盘)</button>`);
    } else {
      const sigSummary = Object.entries(selCell.neighborSignals || {})
        .filter(([, v]) => v)
        .map(([k, v]) => `${{ north: '上', south: '下', west: '左', east: '右' }[k]}${v}`)
        .join(' ');
      descHtml = `<b>${esc(selCell.displayName)}</b>${sigSummary ? ` · 四邻感知：<b>${sigSummary}</b>` : ' · 四邻平稳'}${selCell.hasBoneLantern ? ` · 🕯「${esc(selCell.boneLanternText)}」` : ''}`;
    }

    // 快捷辅助钮：优先保证边缘撤离可见 + 方向化探识煞气 + 精简卖情报
    const DIR_CN = { north: '上', south: '下', west: '左', east: '右' };
    const innerShaNb = getNeighbors(r, c).find((nb) => {
      const nbC = view.gridView[nb.r][nb.c];
      return nbC.fog && !nbC.scouted && selCell.neighborSignals?.[nb.key] === '煞';
    });
    if (selCell.isEdge) {
      actBtns.push(`<button type="button" class="act-btn jade" data-exp-act="retreat" data-coord="${r},${c}">携宝撤离</button>`);
    }
    if (innerShaNb && exp.energy >= 1) {
      actBtns.push(`<button type="button" class="act-btn cyan" data-exp-act="scout-coord" data-coord="${innerShaNb.r},${innerShaNb.c}">探${DIR_CN[innerShaNb.key]}邻煞</button>`);
    }
    if (selCell.cardId && !exp.postedIntelCoords.includes(coordKey(r, c))) {
      actBtns.push(`<button type="button" class="act-btn" data-exp-act="post-intel" data-coord="${r},${c}">卖情报</button>`);
    }

    btnsHtml = actBtns.join('');
  } else if (selCell && selCell.fog && selCell.hasBoneLantern) {
    descHtml = `🕯 <b>白骨残灯遗言：</b>「${esc(selCell.boneLanternText)}」—— 周边恐有凶险陷阱！`;
  }

  const stripHtml = `
    <div class="${stripClass}">
      <div class="action-desc"><div class="action-desc-text">${descHtml}</div></div>
      ${btnsHtml ? `<div class="action-btns">${btnsHtml}</div>` : ''}
    </div>
  `;

  // 底部紧凑功能栏（手机端仅占 ~72px，确保全屏 <= 844px！）
  const allCounterplayCells = [];
  for (const k of exp.explored) {
    const [r, c] = k.split(',').map(Number);
    const cell = view.gridView[r][c];
    if (cell.counterplays?.length) allCounterplayCells.push({ r, c, cp: cell.counterplays[0] });
  }

  const boneEntries = world.tiles.flat().filter((t) => t.bones.length > 0);
  const desktopSideHtml = `
    <div class="desktop-only">
      <div class="side-section-title"><span>扫雷感知图例 & 破局提示</span><span>${exp.hasSpringWater ? '💧 怀揣清泉水' : '未取清泉水'}</span></div>
      <div class="mini-list-item" style="flex-wrap:wrap;gap:5px;justify-content:flex-start">
        <span class="ctx-chip"><b>腥</b> 毒瘴</span>
        <span class="ctx-chip"><b>雷</b> 雷池</span>
        <span class="ctx-chip"><b>煞</b> 界心/老祖</span>
        <span class="ctx-chip"><b>宝</b> 秘阁</span>
        <span class="ctx-chip"><b>诡</b> 暗律</span>
        <span class="ctx-chip"><b>灵</b> 灵泉</span>
      </div>
      <div class="side-section-title" style="margin-top:4px"><span>白骨残灯遗言（${boneEntries.length} 处）</span></div>
      <div class="side-scroll">
        ${boneEntries.length > 0
          ? boneEntries.map((t) => `<div class="mini-list-item"><span>🕯 (${t.row + 1},${t.col + 1}) ${esc(t.bones[t.bones.length - 1].cause)}</span></div>`).join('')
          : `<div class="mini-list-item" style="color:var(--text-muted)">此界尚未点亮白骨残灯。</div>`
        }
      </div>
    </div>
  `;

  const dockHtml = `
    <div class="dock-panel">
      <div class="legend-strip mobile-only" aria-label="四邻感知印章图例">
        <span class="legend-item"><i class="legend-dot sig-腥">腥</i>毒</span>
        <span class="legend-item"><i class="legend-dot sig-雷">雷</i>雷</span>
        <span class="legend-item"><i class="legend-dot sig-煞">煞</i>核/祖</span>
        <span class="legend-item"><i class="legend-dot sig-宝">宝</i>秘阁</span>
        <span class="legend-item"><i class="legend-dot sig-诡">诡</i>暗律</span>
        <span class="legend-item"><i class="legend-dot sig-灵">灵</i>灵泉</span>
      </div>
      ${desktopSideHtml}
      <div class="dock-actions">
        <button type="button" class="main-btn ${st.explorer.scoutMode ? 'gold' : ''}" id="btn-toggle-scout" ${exp.status !== 'active' || exp.explored.length === 0 ? 'disabled' : ''}>
          ${st.explorer.scoutMode ? '探识模式：开（点雾查虚实）' : '探识虚实(防假核)'}
        </button>
        ${allCounterplayCells.length > 0 && !(selCell && selCell.counterplays?.length > 0)
          ? `<button type="button" class="main-btn gold pulse" data-exp-act="jump-counterplay" data-coord="${allCounterplayCells[0].r},${allCounterplayCells[0].c}" data-cp-id="${allCounterplayCells[0].cp.id}">⚡ ${esc(allCounterplayCells[0].cp.name)}</button>`
          : `<button type="button" class="main-btn compact" data-open-drawer="market">残碑黑市(${world.intelMarket.length})</button>`
        }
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
    el.addEventListener('click', () => openDrawer(el.getAttribute('data-open-drawer'), { worldId: world.id, explorerId: exp.id }));
  });

  container.querySelector('#btn-back-starmap')?.addEventListener('click', () => {
    st.explorer.activeWorldId = null;
    st.explorer.playerId = null;
    st.explorer.selectedCell = null;
    notify(false);
  });

  container.querySelector('#btn-leave-run')?.addEventListener('click', () => {
    st.explorer.activeWorldId = null;
    st.explorer.playerId = null;
    st.explorer.selectedCell = null;
    notify();
  });

  container.querySelector('#btn-open-exp-settle')?.addEventListener('click', () => {
    openDrawer('settlement', { mode: 'explorer_done', world, exp });
  });

  container.querySelector('#btn-toggle-scout')?.addEventListener('click', () => {
    st.explorer.scoutMode = !st.explorer.scoutMode;
    showToast(st.explorer.scoutMode ? '已开启探识模式：点击相邻黑雾格消耗 1 精探识虚实！' : '已切回踏入模式：点击相邻黑雾格直接翻雾！');
    notify(false);
  });

  // 劫云拆招
  container.querySelectorAll('[data-trib-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.getAttribute('data-trib-choice');
      const res = resolveBoardTribulation(world, creator, exp.id, choice);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      st.explorer.lastLog = res.message;
      showToast(res.message);
      if (exp.status === 'dead') {
        openDrawer('settlement', { mode: 'explorer_done', world, exp });
      }
      notify();
    });
  });

  // 4×4 迷雾格点击
  container.querySelectorAll('[data-fog-cell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [r, c] = btn.getAttribute('data-fog-cell').split(',').map(Number);
      const cell = view.gridView[r][c];
      st.explorer.selectedCell = [r, c];

      if (exp.status !== 'active' || exp.pendingTribulation) {
        notify(false);
        return;
      }

      if (cell.fog) {
        const firstStep = exp.explored.length === 0;
        const reachable = firstStep
          ? isEdgeCoord(r, c)
          : getNeighbors(r, c).some((nb) => exp.explored.includes(coordKey(nb.r, nb.c)));

        if (!reachable) {
          if (cell.hasBoneLantern) {
            st.explorer.lastLog = `🕯 远观白骨残灯：「${cell.boneLanternText}」`;
          } else {
            showToast(firstStep ? '首次降生请点亮边的 12 个外圈边缘格！' : '只能踏入或探识与已探索格上下左右相邻的黑雾格！');
          }
          notify(false);
          return;
        }

        // 探识模式 vs 直接踏入翻雾（1 步 1 爽！）
        if (st.explorer.scoutMode && !firstStep) {
          const sr = scoutBoardTile(world, exp.id, r, c);
          st.explorer.scoutMode = false;
          if (!sr.ok) {
            showToast(sr.reason);
            notify(false);
            return;
          }
          st.explorer.lastLog = sr.message;
          showToast(sr.message);
          notify();
          return;
        }

        const stepRes = stepBoardTile(world, creator, exp.id, r, c);
        if (!stepRes.ok) {
          showToast(stepRes.reason);
          notify(false);
          return;
        }
        st.explorer.lastLog = (stepRes.events || []).join(' ') || `已踏入【${stepRes.tile.displayName}】`;
        if (stepRes.events?.[0]) showToast(stepRes.events[0], 2800);
        if (exp.status === 'dead') {
          openDrawer('settlement', { mode: 'explorer_done', world, exp });
        }
        notify();
        return;
      }

      // 点已探索格：自由 0 精力移步并选中它展示格内操作！
      stepBoardTile(world, creator, exp.id, r, c);
      notify(false);
    });
  });

  // 格内上下文大动作
  container.querySelectorAll('[data-exp-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-exp-act');
      const coordRaw = btn.getAttribute('data-coord');
      const [r, c] = coordRaw ? coordRaw.split(',').map(Number) : (view.pos || [0, 0]);

      if (act === 'counterplay' || act === 'jump-counterplay') {
        const cpId = btn.getAttribute('data-cp-id');
        stepBoardTile(world, creator, exp.id, r, c);
        const res = triggerTileCounterplay(world, creator, exp.id, r, c, cpId);
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        st.explorer.selectedCell = [r, c];
        st.explorer.lastLog = res.message;
        showToast(res.message, 3200);
        notify();
        return;
      }

      if (act === 'treasure-take' || act === 'treasure-refuse') {
        const res = interactTreasureTile(world, exp.id, r, c, act === 'treasure-take' ? 'take' : 'refuse');
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        st.explorer.lastLog = res.message;
        showToast(res.message);
        notify();
        return;
      }

      if (act === 'scout-coord') {
        const res = scoutBoardTile(world, exp.id, r, c);
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        st.explorer.lastLog = res.message;
        showToast(res.message);
        notify();
        return;
      }

      if (act === 'post-intel') {
        const res = postCoordIntel(world, exp.id, r, c);
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        showToast(`已将「${res.listing.label}」挂上黑市（标价 ${fmtYi(res.listing.priceYi)}）！`);
        notify();
        return;
      }

      if (act === 'retreat') {
        stepBoardTile(world, creator, exp.id, r, c);
        const res = retreatFromBoard(world, creator, exp.id);
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        openDrawer('settlement', { mode: 'explorer_done', world, exp, retreatRes: res });
        notify();
        return;
      }

      if (act === 'fight-guardian') {
        stepBoardTile(world, creator, exp.id, r, c);
        const res = fightTileGuardian(world, creator, exp.id, r, c, { interactive: true });
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        const tile = world.tiles[r][c];
        openYidaoModal({
          title: `拔除老祖 · ${tile.displayName}`,
          session: res.session,
          onFinish: (fightRes) => {
            const out = res.finalize(fightRes);
            if (out.won) {
              st.explorer.lastLog = `斩杀【${tile.displayName}】！${out.brokeChain ? '护核锁链应声断裂！' : '战力大涨！'}`;
              showToast(st.explorer.lastLog);
            } else {
              st.explorer.lastLog = `力战【${tile.displayName}】不敌陨落，点亮一盏白骨残灯！`;
              openDrawer('settlement', { mode: 'explorer_done', world, exp });
            }
            notify();
          },
        });
        return;
      }

      if (act === 'attack-core') {
        const res = attackBoardCore(world, creator, exp.id, { interactive: true });
        if (!res.ok) {
          showToast(res.reason);
          return;
        }
        openYidaoModal({
          title: `界心决战 · ${world.name}`,
          session: res.session,
          onFinish: (fightRes) => {
            const out = res.finalize(fightRes);
            if (out.won) {
              st.explorer.lastLog = `界心崩碎！你成功掠走催熟池 100% 珍贵家当！`;
            } else {
              st.explorer.lastLog = `强攻真界心不敌造物主化身，陨落化作白骨灯！`;
            }
            openDrawer('settlement', { mode: 'explorer_done', world, exp });
            notify();
          },
        });
      }
    });
  });
}

export function renderExplorerView(container) {
  const st = getState();
  if (st.explorer.activeWorldId && st.explorer.playerId) {
    const entry = findWorldEntryById(st.explorer.activeWorldId);
    const exp = entry?.world.explorers.find((e) => e.id === st.explorer.playerId);
    if (entry && exp) {
      renderFogRunView(container, entry, exp);
      return;
    }
    st.explorer.activeWorldId = null;
    st.explorer.playerId = null;
  }
  renderStarmapView(container);
}
