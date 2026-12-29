/**
 * 4×4 天地活沙盘核心渲染器（public/js/boardRender.js）
 * 支持三种纯视觉模式：
 * - creator-build：造物主摆盘态（全明牌 + 全部 10 种 SVG 连锁流动光束 + 内格提示）
 * - creator-live ：造物主守界态（全明牌 + 老祖境界实时攀升 + 外敌彩色小旗点 + 白骨残灯 + 连锁光束）
 * - explorer-fog ：降临者迷雾态（水墨黑雾 + 白骨残灯 + 四邻扫雷感知印章 + 可反利用金色脉冲 + 仅绘制两端已探连锁光束防泄密！）
 */

import { BOARD_SIZE, BOARD_CARD_BY_ID, isInnerCoord, isEdgeCoord, coordKey, getNeighbors } from '../../src/engine/boardData.js';

const BONE_LANTERN_SVG = `
<svg class="fog-bone-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M12 2v3" stroke="#9ceeff" stroke-width="1.8" stroke-linecap="round"/>
  <rect x="7" y="5" width="10" height="12" rx="4" fill="rgba(116,225,255,0.22)" stroke="#9ceeff" stroke-width="1.6"/>
  <circle cx="12" cy="11" r="2.6" fill="#d9fbff"/>
  <path d="M9 19h6M10.5 21.5h3" stroke="#9ceeff" stroke-width="1.5" stroke-linecap="round"/>
</svg>`;

const BONE_MINI_SVG = `
<svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <rect x="6" y="4" width="12" height="14" rx="4" fill="rgba(156,238,255,0.3)" stroke="currentColor" stroke-width="2.2"/>
  <circle cx="12" cy="11" r="2.8" fill="currentColor"/>
</svg>`;

/** 精简格内展示名（保证 81px 小格清爽零拥挤） */
export function shortTileTitle(cardId, mutatedTitle) {
  if (mutatedTitle) {
    const clean = mutatedTitle.split('·')[0].trim();
    const map = {
      '枯药魔教': '枯药教',
      '天劫剑狱': '天剑狱',
      '血祭皇陵': '血皇陵',
      '千金诱杀阵': '诱杀阁',
      '枯荣岁泉': '岁枯泉',
      '寂灭雷狱': '寂雷狱',
      '长生药谷': '长生谷',
      '折剑魔渊': '折剑渊',
      '紫薇天朝': '紫薇朝',
    };
    return map[clean] || clean.slice(0, 4);
  }
  const card = BOARD_CARD_BY_ID[cardId];
  return card ? card.shortName : '';
}

function tileCategoryClass(cardId) {
  if (!cardId) return '';
  if (cardId === 'world_core') return 'cat-core-real';
  if (cardId === 'fake_core') return 'cat-core-fake';
  const card = BOARD_CARD_BY_ID[cardId];
  if (!card) return '';
  if (card.category === 'dark_law') return 'cat-dark_law';
  if (card.isGuardianSect) return 'cat-guardian';
  return 'cat-infra';
}

function synergyStyle(syn) {
  if (syn.kind === 'guard_chain') {
    return { stroke: '#ffd670', glow: '#ffb733', badge: '锁', textFill: '#ffd670' };
  }
  if (syn.kind === 'positive') {
    return { stroke: '#58d9a6', glow: '#34b885', badge: '润', textFill: '#58d9a6' };
  }
  const badgeMap = {
    ku_yao_mo_jiao: '毒',
    tian_jie_jian_yu: '雷',
    xue_ji_huang_ling: '血',
    qian_jin_you_sha: '诱',
    ku_rong_sui_quan: '岁',
    ji_mie_lei_yu: '寂',
    zhe_jian_mo_yuan: '折',
  };
  return {
    stroke: '#f06a62',
    glow: '#c26eff',
    badge: badgeMap[syn.id] || '异',
    textFill: '#ffb8b2',
  };
}

/** 渲染 SVG 连锁光束层（仅渲染允许可见的连线，迷雾模式绝不泄密！） */
function renderSynergySvg(synergies, visibleFilter = null) {
  if (!Array.isArray(synergies) || synergies.length === 0) return '';
  const items = visibleFilter ? synergies.filter(visibleFilter) : synergies;
  if (items.length === 0) return '';

  // 合并同一条边的多条连锁避免重叠，偏移坐标微调
  const edgeCounter = {};
  const lines = items.map((syn) => {
    const [r1, c1] = syn.from;
    const [r2, c2] = syn.to;
    const ek = r1 < r2 || (r1 === r2 && c1 < c2) ? `${r1},${c1}-${r2},${c2}` : `${r2},${c2}-${r1},${c1}`;
    const idx = edgeCounter[ek] || 0;
    edgeCounter[ek] = idx + 1;
    const offset = idx * 8;

    const cx1 = c1 * 100 + 50;
    const cy1 = r1 * 100 + 50;
    const cx2 = c2 * 100 + 50;
    const cy2 = r2 * 100 + 50;
    const dx = cx2 - cx1;
    const dy = cy2 - cy1;
    const dist = Math.hypot(dx, dy) || 1;
    // 连线从两格边缘交界处穿出，避免压住格内印章与汉字！
    const pad = 31;
    const x1 = cx1 + (dx / dist) * pad;
    const y1 = cy1 + (dy / dist) * pad;
    const x2 = cx2 - (dx / dist) * pad;
    const y2 = cy2 - (dy / dist) * pad;
    const mx = (cx1 + cx2) / 2 + (r1 === r2 ? 0 : offset);
    const my = (cy1 + cy2) / 2 + (c1 === c2 ? 0 : offset);
    const st = synergyStyle(syn);

    return `
      <line class="syn-beam-glow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${st.glow}" stroke-width="10" />
      <line class="syn-beam" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${st.stroke}" stroke-width="2.8" />
      <line class="syn-beam-flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff6d6" stroke-width="2" />
      <circle class="syn-node-bg" cx="${mx}" cy="${my}" r="10.5" stroke="${st.stroke}" />
      <text class="syn-node-txt" x="${mx}" y="${my}" fill="${st.textFill}">${st.badge}</text>
    `;
  });

  return `<svg class="synergy-svg" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>`;
}

/** 1. 造物主摆盘态 4×4 沙盘 */
export function renderCreatorBuildBoard({ grid, evalRes, selectedCell, moveSource }) {
  const cells = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cardId = grid[r][c];
      const card = cardId ? BOARD_CARD_BY_ID[cardId] : null;
      const meta = evalRes.tileMeta[r][c];
      const isSel = selectedCell && selectedCell[0] === r && selectedCell[1] === c;
      const isMove = moveSource && moveSource[0] === r && moveSource[1] === c;
      const hasSyn = meta.synergyIds.length > 0;
      const inner = isInnerCoord(r, c);

      const cls = [
        'board-tile',
        inner && !cardId ? 'inner-zone' : '',
        tileCategoryClass(cardId),
        hasSyn ? 'is-mutated' : '',
        isSel ? 'selected' : '',
        isMove ? 'move-source' : '',
      ].filter(Boolean).join(' ');

      let topHtml = '';
      if (cardId === 'world_core') {
        topHtml = `<div class="tile-top"><span class="tile-realm">真核</span>${hasSyn ? '<span class="tile-star">★</span>' : ''}</div>`;
      } else if (cardId === 'fake_core') {
        topHtml = `<div class="tile-top"><span class="tile-realm">假核</span></div>`;
      } else if (card?.isGuardianSect) {
        topHtml = `<div class="tile-top"><span class="tile-realm">${evalRes.preview.finalRealmLabel.slice(0, 2)}</span>${hasSyn ? '<span class="tile-star">★</span>' : ''}</div>`;
      } else if (hasSyn) {
        topHtml = `<div class="tile-top"><span></span><span class="tile-star">★</span></div>`;
      }

      const bodyHtml = card
        ? `<div class="tile-seal">${card.icon}</div><div class="tile-name">${shortTileTitle(cardId, meta.mutatedTitle)}</div>`
        : `<div class="tile-empty-mark">${inner ? '内格' : '空脉'}</div>`;

      cells.push(`
        <button type="button" class="${cls}" data-board-cell="${r},${c}" aria-label="第${r + 1}行第${c + 1}列">
          ${topHtml}
          ${bodyHtml}
        </button>
      `);
    }
  }

  return `
    <div class="board-frame">
      <div class="board-inner">
        <div class="board-grid">${cells.join('')}</div>
        ${renderSynergySvg(evalRes.synergies)}
      </div>
    </div>
  `;
}

/** 2. 造物主守界态上帝视角 4×4 沙盘 */
export function renderCreatorLiveBoard({ world, selectedCell }) {
  const activeByCoord = {};
  for (const exp of world.explorers) {
    if (exp.status !== 'active' || !exp.pos) continue;
    const k = coordKey(exp.pos[0], exp.pos[1]);
    if (!activeByCoord[k]) activeByCoord[k] = [];
    activeByCoord[k].push(exp);
  }

  const cells = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const tile = world.tiles[r][c];
      const card = tile.cardId ? BOARD_CARD_BY_ID[tile.cardId] : null;
      const k = coordKey(r, c);
      const visitors = activeByCoord[k] || [];
      const isSel = selectedCell && selectedCell[0] === r && selectedCell[1] === c;
      const hasSyn = tile.synergyIds.length > 0;

      const cls = [
        'board-tile',
        tile.isInner && !tile.cardId ? 'inner-zone' : '',
        tileCategoryClass(tile.cardId),
        hasSyn ? 'is-mutated' : '',
        tile.defeated ? 'is-defeated' : '',
        isSel ? 'selected' : '',
      ].filter(Boolean).join(' ');

      let topBadge = '';
      if (tile.cardId === 'world_core') {
        topBadge = `<span class="tile-realm">真核</span>`;
      } else if (tile.cardId === 'fake_core') {
        topBadge = `<span class="tile-realm">${tile.countered ? '已破' : '假核'}</span>`;
      } else if (tile.isGuardianSect) {
        topBadge = `<span class="tile-realm">${tile.defeated ? '已斩' : tile.realmLabel.slice(0, 2)}</span>`;
      }

      const topHtml = (topBadge || hasSyn)
        ? `<div class="tile-top">${topBadge || '<span></span>'}${hasSyn ? '<span class="tile-star">★</span>' : ''}</div>`
        : '';

      const bodyHtml = card
        ? `<div class="tile-seal">${card.icon}</div><div class="tile-name">${shortTileTitle(tile.cardId, tile.displayName !== tile.baseName ? tile.displayName : null)}</div>`
        : `<div class="tile-empty-mark">${tile.isInner ? '内格' : '空脉'}</div>`;

      const flagsHtml = visitors.length > 0
        ? `<span class="invader-flags">${visitors.slice(0, 3).map((v) => `<i class="flag-dot ${v.archetype}" title="${v.name}"></i>`).join('')}</span>`
        : '<span></span>';

      const boneHtml = tile.bones.length > 0
        ? `<span class="bone-lantern-mini" title="白骨残灯">${BONE_MINI_SVG}${tile.bones.length}</span>`
        : '';

      const footHtml = (visitors.length > 0 || tile.bones.length > 0)
        ? `<div class="tile-foot">${flagsHtml}${boneHtml}</div>`
        : '';

      cells.push(`
        <button type="button" class="${cls}" data-live-cell="${r},${c}" aria-label="第${r + 1}行第${c + 1}列">
          ${topHtml}
          ${bodyHtml}
          ${footHtml}
        </button>
      `);
    }
  }

  return `
    <div class="board-frame">
      <div class="board-inner">
        <div class="board-grid">${cells.join('')}</div>
        ${renderSynergySvg(world.synergies)}
      </div>
    </div>
  `;
}

/** 3. 降临者战争迷雾 4×4 沙盘（严格零泄密 + 四邻扫雷印章 + 白骨残灯 + 反利用脉冲） */
export function renderExplorerFogBoard({ world, exp, view, selectedCell, scoutMode }) {
  const firstStep = exp.explored.length === 0;
  const cells = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = view.gridView[r][c];
      const isPlayerHere = view.pos && view.pos[0] === r && view.pos[1] === c;
      const isSel = selectedCell && selectedCell[0] === r && selectedCell[1] === c;

      if (cell.fog) {
        const reachable = firstStep
          ? isEdgeCoord(r, c)
          : getNeighbors(r, c).some((nb) => exp.explored.includes(coordKey(nb.r, nb.c)));

        const cls = [
          'board-tile',
          'is-fog',
          reachable ? (scoutMode ? 'fog-scout-mode' : 'fog-reachable') : '',
          isSel ? 'selected' : '',
        ].filter(Boolean).join(' ');

        let innerHtml = '';
        if (cell.intelTag) {
          innerHtml = `<div class="fog-intel-tag">${cell.intelTag.slice(0, 7)}</div>`;
        } else if (cell.hasBoneLantern) {
          innerHtml = `<div class="fog-bone-center">${BONE_LANTERN_SVG}<span class="fog-bone-txt">残灯×${cell.boneCount}</span></div>`;
        } else {
          innerHtml = `<div class="fog-mist-label">${firstStep && isEdgeCoord(r, c) ? '降生' : (reachable ? (scoutMode ? '探识' : '迷雾') : '云雾')}</div>`;
        }

        cells.push(`
          <button type="button" class="${cls}" data-fog-cell="${r},${c}" aria-label="迷雾格${r + 1},${c + 1}">
            ${innerHtml}
          </button>
        `);
        continue;
      }

      // 已探索明格
      const card = cell.cardId ? BOARD_CARD_BY_ID[cell.cardId] : null;
      const hasCounterplay = cell.counterplays && cell.counterplays.length > 0;
      const hasTreasurePending =
        cell.cardId === 'bao_ge' && !cell.treasureLooted;

      const cls = [
        'board-tile',
        tileCategoryClass(cell.cardId),
        cell.defeated ? 'is-defeated' : '',
        isPlayerHere ? 'is-player-here' : '',
        isSel ? 'selected' : '',
      ].filter(Boolean).join(' ');

      // 四邻修仙扫雷感知印章：仅对尚未探索的邻格或高危信号显示，一眼交叉推理！
      const sigBadges = [];
      const dirOffsets = {
        north: [-1, 0],
        south: [1, 0],
        west: [0, -1],
        east: [0, 1],
      };
      for (const [dir, [dr, dc]] of Object.entries(dirOffsets)) {
        const sig = cell.neighborSignals?.[dir];
        if (!sig) continue;
        const nr = r + dr;
        const nc = c + dc;
        // 邻居还在迷雾中时一定显示感知印章，帮助玩家扫雷推理！
        const nbCell = view.gridView[nr]?.[nc];
        if (nbCell && nbCell.fog) {
          sigBadges.push(`<span class="sig-badge sig-${sig} sig-${dir}" title="${dir}邻感知:${sig}">${sig}</span>`);
        }
      }

      const pinHtml = isPlayerHere ? '<span class="player-pin">身</span>' : '';
      const pulseHtml = hasCounterplay
        ? '<span class="counter-pulse" title="可触发连锁反利用大招！">破</span>'
        : (hasTreasurePending ? '<span class="counter-pulse" title="秘阁待抉择">宝</span>' : '');

      let topRight = '';
      if (cell.realmLabel && !cell.defeated) {
        topRight = `<span class="tile-realm">${cell.realmLabel.slice(0, 2)}</span>`;
      } else if (cell.cardId === 'world_core') {
        topRight = `<span class="tile-realm">真核</span>`;
      } else if (cell.cardId === 'fake_core') {
        topRight = `<span class="tile-realm">假核</span>`;
      }

      const bodyHtml = card
        ? `<div class="tile-seal">${card.icon}</div><div class="tile-name">${shortTileTitle(cell.cardId, cell.displayName !== card.name ? cell.displayName : null)}</div>`
        : `<div class="tile-empty-mark">${cell.isEdge ? '边缘' : '灵脉'}</div>`;

      const boneHtml = cell.hasBoneLantern
        ? `<div class="tile-foot"><span></span><span class="bone-lantern-mini">${BONE_MINI_SVG}${cell.boneCount}</span></div>`
        : '';

      cells.push(`
        <button type="button" class="${cls}" data-fog-cell="${r},${c}" aria-label="${cell.displayName}">
          ${pinHtml}
          ${pulseHtml}
          ${topRight ? `<div class="tile-top"><span></span>${topRight}</div>` : ''}
          ${bodyHtml}
          ${boneHtml}
          ${sigBadges.join('')}
        </button>
      `);
    }
  }

  // 降临者迷雾视角：只渲染两端都已探索的连锁连线（严格零泄密！）
  const exploredOnlyFilter = (syn) =>
    exp.explored.includes(coordKey(syn.from[0], syn.from[1])) &&
    exp.explored.includes(coordKey(syn.to[0], syn.to[1]));

  return `
    <div class="board-frame">
      <div class="board-inner">
        <div class="board-grid">${cells.join('')}</div>
        ${renderSynergySvg(world.synergies, exploredOnlyFilter)}
      </div>
    </div>
  `;
}
