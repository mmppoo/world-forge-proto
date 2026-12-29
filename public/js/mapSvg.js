/**
 * 水墨山河六域势图（SVG 地理连通图 · public/js/mapSvg.js）
 *
 * 彻底告别 4×4 棋盘格！以 6 片真实相连的山河洲陆（中州/南荒/北境/东海/西漠/禁渊）
 * 构成水墨舆图：淡墨虚线勾连山河路径、宗门古雅色晕染地界、支持造物主上帝视角与降临者迷雾视角（零泄密！）。
 */

import { escHtml } from './state.js';

const SECT_PALETTES = {
  sect_zhongzhou: { fill: 'rgba(212, 166, 58, 0.19)', stroke: '#c89b3c', tag: '金' },
  sect_nanhuang:  { fill: 'rgba(62, 152, 108, 0.20)', stroke: '#3e986c', tag: '翠' },
  sect_beijing:   { fill: 'rgba(90, 142, 186, 0.20)', stroke: '#5a8eba', tag: '苍' },
  sect_donghai:   { fill: 'rgba(72, 156, 168, 0.20)', stroke: '#489ca8', tag: '碧' },
  sect_ximo:      { fill: 'rgba(184, 72, 54, 0.20)',  stroke: '#b84836', tag: '赤' },
  sect_jinyuan:   { fill: 'rgba(138, 104, 184, 0.20)', stroke: '#8a68b8', tag: '幽' },
};

// 精准 6 域 SVG 画布坐标（viewBox="0 0 360 226"），保证卡片互不重叠且连通线优雅清晰
const NODE_POS = {
  beijing:   { cx: 184, cy: 36 },
  jinyuan:   { cx: 64,  cy: 56 },
  zhongzhou: { cx: 184, cy: 112 },
  donghai:   { cx: 300, cy: 108 },
  ximo:      { cx: 64,  cy: 158 },
  nanhuang:  { cx: 192, cy: 188 },
};

const CARD_W = 104;
const CARD_H = 54;

function buildEdges(regions) {
  const seen = new Set();
  const edges = [];
  for (const r of regions) {
    for (const nb of r.neighbors || []) {
      const key = [r.id, nb].sort().join('--');
      if (seen.has(key)) continue;
      seen.add(key);
      const a = NODE_POS[r.id];
      const b = NODE_POS[nb];
      if (a && b) edges.push({ a, b, from: r.id, to: nb });
    }
  }
  return edges;
}

function renderMountainDecor() {
  return `
    <g class="map-decor" opacity="0.18" pointer-events="none">
      <path d="M12,118 Q36,92 60,118 T112,118" fill="none" stroke="currentColor" stroke-width="1.2" />
      <path d="M242,42 Q268,20 296,42 T348,42" fill="none" stroke="currentColor" stroke-width="1.2" />
      <path d="M250,192 Q284,166 320,192" fill="none" stroke="currentColor" stroke-width="1.2" />
      <circle cx="328" cy="24" r="9" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2" />
    </g>
  `;
}

/**
 * 渲染造物主视角 · 水墨山河六域势图
 */
export function renderCreatorMapSvg(worldView, selectedRegionId) {
  const regions = worldView.regions || [];
  const edges = buildEdges(regions);

  const edgeSvg = edges.map((e) => {
    const hi = e.from === selectedRegionId || e.to === selectedRegionId;
    return `<line x1="${e.a.cx}" y1="${e.a.cy}" x2="${e.b.cx}" y2="${e.b.cy}" class="map-edge ${hi ? 'is-hi' : ''}" />`;
  }).join('');

  const nodeSvg = regions.map((r) => {
    const pos = NODE_POS[r.id] || { cx: 180, cy: 110 };
    const x = pos.cx - CARD_W / 2;
    const y = pos.cy - CARD_H / 2;
    const pal = SECT_PALETTES[r.ownerSectId] || { fill: 'rgba(138,115,80,0.14)', stroke: '#8a7350' };
    const isSel = r.id === selectedRegionId;
    const topNpc = [...(r.livingNpcs || [])].sort((a, b) => b.realmIdx - a.realmIdx || b.power - a.power)[0];
    const peakCount = (r.livingNpcs || []).filter((n) => n.isPeakElder).length;
    const invaders = r.activeInvaders || [];
    const sectShort = (r.ownerSectName || '荒域').slice(0, 5);
    const auraStars = r.aura >= 100 ? '★★★' : r.aura >= 80 ? '★★' : '★';

    const invDots = invaders.slice(0, 4).map((inv, idx) => {
      const dx = x + CARD_W - 9 - idx * 8.5;
      const dy = y + 26;
      const cls = inv.isRanger ? 'inv-dot is-ranger' : 'inv-dot is-raider';
      return `<circle cx="${dx}" cy="${dy}" r="3.4" class="${cls}"><title>${escHtml(inv.name)}</title></circle>`;
    }).join('');

    return `
      <g class="map-node ${isSel ? 'is-selected' : ''} ${r.isCoreRegion ? 'is-core' : ''}"
         data-map-region="${escHtml(r.id)}" role="button" tabindex="0">
        <rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="2" fill="var(--ui-panel)" />
        <rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="2"
              fill="${pal.fill}" stroke="${isSel ? 'var(--ui-accent)' : pal.stroke}"
              stroke-width="${isSel ? '2.4' : '1.4'}" class="map-card-bg" />
        ${r.isCoreRegion ? `<rect x="${x + 2}" y="${y + 2}" width="${CARD_W - 4}" height="${CARD_H - 4}" rx="1" fill="none" stroke="var(--ui-tag)" stroke-width="1" stroke-dasharray="3 2" />` : ''}
        <text x="${x + 6}" y="${y + 14}" class="map-reg-name">${escHtml(r.shortName)}${r.isCoreRegion ? '·核' : ''}</text>
        <text x="${x + CARD_W - 6}" y="${y + 14}" text-anchor="end" class="map-aura">${auraStars}</text>
        <text x="${x + 6}" y="${y + 29}" class="map-sect-name">${escHtml(sectShort)}</text>
        <text x="${x + 6}" y="${y + 44}" class="map-elder-line">${topNpc ? `${peakCount > 0 ? '老祖·' : ''}${escHtml(topNpc.realmName)}` : '暂无大能'}</text>
        ${invDots}
        ${invaders.length > 0 ? `<text x="${x + CARD_W - 6}" y="${y + 44}" text-anchor="end" class="map-inv-cnt">敌${invaders.length}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <div class="ink-map-frame">
      <svg viewBox="0 0 360 226" width="100%" preserveAspectRatio="xMidYMid meet" class="ink-map-svg" aria-label="水墨山河六域势图">
        ${renderMountainDecor()}
        <g class="map-edges">${edgeSvg}</g>
        <g class="map-nodes">${nodeSvg}</g>
      </svg>
    </div>
  `;
}

/**
 * 渲染域外降临者视角 · 探索舆图（严格零泄密！仅展示已访/当前/可迁徙与已探明界心星标）
 */
export function renderExplorerMapSvg(invaderView) {
  const regions = invaderView.mapRegions || [];
  const edges = buildEdges(regions);
  const curId = invaderView.currentRegion?.id;

  const edgeSvg = edges.map((e) => {
    const hi = e.from === curId || e.to === curId;
    return `<line x1="${e.a.cx}" y1="${e.a.cy}" x2="${e.b.cx}" y2="${e.b.cy}" class="map-edge ${hi ? 'is-hi' : ''}" />`;
  }).join('');

  const nodeSvg = regions.map((r) => {
    const pos = NODE_POS[r.id] || { cx: 180, cy: 110 };
    const x = pos.cx - CARD_W / 2;
    const y = pos.cy - CARD_H / 2;
    const isCur = r.isCurrent;
    const isReach = r.isReachable;
    const isCore = r.isConfirmedCore;
    const sectShort = (r.ownerSectName || '荒域').slice(0, 5);

    let stroke = 'var(--ui-rule)';
    let fill = 'rgba(120, 110, 90, 0.08)';
    if (isCur) {
      stroke = 'var(--ui-accent)';
      fill = 'rgba(232, 184, 90, 0.22)';
    } else if (isCore) {
      stroke = 'var(--ui-tag)';
      fill = 'rgba(184, 64, 46, 0.20)';
    } else if (isReach) {
      stroke = 'var(--ui-edge)';
      fill = 'rgba(90, 160, 128, 0.14)';
    } else if (r.visited) {
      stroke = 'var(--ui-edge)';
      fill = 'rgba(120, 140, 150, 0.12)';
    }

    const statusTag = isCur ? '身在此域' : isReach ? '点击迁徙 →' : (r.visited ? '已踏足' : '未探明');

    return `
      <g class="map-node ${isCur ? 'is-selected' : ''} ${isReach ? 'is-reachable' : ''} ${isCore ? 'is-core' : ''}"
         data-exp-map-region="${escHtml(r.id)}" role="button" tabindex="0">
        <rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="2" fill="var(--ui-panel)" />
        <rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="2"
              fill="${fill}" stroke="${stroke}" stroke-width="${isCur || isCore ? '2.2' : '1.4'}" class="map-card-bg" />
        <text x="${x + 6}" y="${y + 14}" class="map-reg-name">${escHtml(r.shortName)}${isCore ? ' ★界心' : ''}</text>
        <text x="${x + CARD_W - 6}" y="${y + 14}" text-anchor="end" class="map-aura">${r.aura ? `灵${r.aura}` : '未知'}</text>
        <text x="${x + 6}" y="${y + 29}" class="map-sect-name">${escHtml(sectShort)}</text>
        <text x="${x + 6}" y="${y + 44}" class="map-elder-line">${escHtml(statusTag)}</text>
        ${r.deadPredecessorCount > 0 ? `<text x="${x + CARD_W - 6}" y="${y + 44}" text-anchor="end" class="map-inv-cnt">骨${r.deadPredecessorCount}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <div class="ink-map-frame">
      <svg viewBox="0 0 360 226" width="100%" preserveAspectRatio="xMidYMid meet" class="ink-map-svg" aria-label="异界山河探索舆图">
        ${renderMountainDecor()}
        <g class="map-edges">${edgeSvg}</g>
        <g class="map-nodes">${nodeSvg}</g>
      </svg>
    </div>
  `;
}
