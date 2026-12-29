/**
 * 16-bit 像素斗法舞台 + 透明逐回合 4 招弈道盘弹窗（public/js/yidaoModal.js）
 *
 * 直接对标本体 `04-万道偷天牒-像素斗法无缝融入.png`：
 * - 上半屏：16-bit 星穹古阵像素斗法舞台（左右持剑像素小人交锋 + 剑光/碧盾/紫霄天雷实时特效）
 * - 敌我双像素分格血/盾/蓝条 + 16×16 像素小人头像 + 真气 3 珠
 * - 敌我双 4 招玉牌轨道（金框亮起本合出招位）
 * - 敌方本合架势前兆条（深框高对比）
 * - 2×2 带 16×16 像素图标的本体拆招网格 + 照原招打（5 枚中性无误导按钮）
 * - 拆招归零后清晰「下一回合」「一键自动打完」+ 战后三行精准复盘
 */

import { escHtml } from './state.js';
import {
  iconHtml,
  renderPixelAvatar,
  drawBattleStage,
  mountPixelCanvas,
  unmountPixelCanvas,
} from './pixelArt.js';

let activeModal = null;

function renderSegStrip(ratio, toneCls, segs = 10) {
  const c = Math.max(0, Math.min(1, Number(ratio) || 0));
  const lit = c > 0 ? Math.max(1, Math.round(c * segs)) : 0;
  let out = '';
  for (let i = 0; i < segs; i++) {
    out += `<i class="seg-cell ${i < lit ? `is-on ${toneCls}` : ''}"></i>`;
  }
  return `<div class="mhud-seg-track is-thin">${out}</div>`;
}

function renderQiPips(qi, maxQi = 3) {
  const n = Math.max(0, Math.min(maxQi, Number(qi) || 0));
  let pips = '';
  for (let i = 0; i < maxQi; i++) {
    pips += `<i class="qi-pip ${i < n ? 'is-on' : ''}"></i>`;
  }
  return `
    <span class="qi-gauge ${n >= maxQi ? 'is-full' : ''}">
      ${pips}
      <em>真气 ${n}/${maxQi}${n >= maxQi ? ' · 绝杀就绪' : ''}</em>
    </span>
  `;
}

function renderFighterCard(sideLabel, name, lawName, styleName, stats, isEnemy = false, foeIsElder = false) {
  const hpRatio = stats.hp / Math.max(1, stats.maxHp);
  const mpRatio = stats.mp / Math.max(1, stats.maxMp);
  const shRatio = stats.shield / Math.max(1, stats.maxHp);

  return `
    <div class="yd-unit ${isEnemy ? 'is-foe' : 'is-me'}">
      <div class="yd-unit-head">
        <div class="yd-av">${renderPixelAvatar(name, isEnemy ? { isPeakElder: foeIsElder, isDemon: !foeIsElder } : { isPlayer: true })}</div>
        <div class="yd-u-meta">
          <div class="yd-u-top">
            <span class="yd-side-tag">${escHtml(sideLabel)}</span>
            <b class="yd-unit-name">${escHtml(name)}</b>
          </div>
          <span class="yd-style-pill">${escHtml(lawName)} · ${escHtml(styleName || '')}</span>
        </div>
      </div>
      <div class="yd-bars">
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">血</span>
          ${renderSegStrip(hpRatio, 'is-hp', 10)}
          <span class="yd-bar-val">${stats.hp}/${stats.maxHp}</span>
        </div>
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">盾</span>
          ${renderSegStrip(shRatio, 'is-qi', 10)}
          <span class="yd-bar-val">${stats.shield}</span>
        </div>
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">法</span>
          ${renderSegStrip(mpRatio, 'is-mp', 10)}
          <span class="yd-bar-val">${stats.mp}/${stats.maxMp}</span>
        </div>
      </div>
      <div class="yd-qi-row">${renderQiPips(stats.qi, stats.maxQi || 3)}</div>
    </div>
  `;
}

function renderDualTracks(prompt) {
  const foeSlots = (prompt.foeSlotsView || []).map((s) => `
    <div class="yd-slot ${s.revealed ? 'is-revealed' : 'is-hidden'} ${s.isCurrent ? 'is-now' : ''}">
      <span class="yd-slot-idx">第${s.index + 1}招</span>
      <b>${escHtml(s.revealed ? s.moveName : '暗招未露')}</b>
    </div>
  `).join('');

  const mySlots = (prompt.mySlotsView || []).map((s) => `
    <div class="yd-slot is-mine ${s.isCurrent ? 'is-now' : ''}">
      <span class="yd-slot-idx">第${s.index + 1}招${s.cdLeft > 0 ? `·冷${s.cdLeft}` : ''}</span>
      <b>${escHtml(s.moveName)}</b>
    </div>
  `).join('');

  const planNote = prompt.myPlannedMove
    ? (prompt.myPlannedMove.isSig
        ? `本合将发三气绝杀：【${prompt.myPlannedMove.moveName}】！`
        : prompt.myPlannedMove.fromTactic
          ? `临机变招：【${prompt.myPlannedMove.moveName}】`
          : `按序出招：【${prompt.myPlannedMove.moveName}】`)
    : '';

  return `
    <div class="yd-tracks">
      <div class="yd-track-block">
        <div class="yd-track-head">
          <span>敌方 4 招轨道</span>
          <small>1/3 明牌 · 暗招打出即翻</small>
        </div>
        <div class="yd-slot-grid">${foeSlots}</div>
      </div>
      <div class="yd-track-block">
        <div class="yd-track-head">
          <span>我方 4 招轨道</span>
          <small>${escHtml(planNote)}</small>
        </div>
        <div class="yd-slot-grid">${mySlots}</div>
      </div>
    </div>
  `;
}

function choiceToFx(choice) {
  if (choice === 'counter_guard') return 'shield';
  if (choice === 'counter_break') return 'break';
  if (choice === 'counter_step') return 'step';
  if (choice === 'counter_interrupt') return 'thunder';
  return 'slash';
}

function renderModal() {
  const host = document.getElementById('yidao-modal');
  if (!host) return;
  if (!activeModal) {
    unmountPixelCanvas('yidao-stage');
    host.hidden = true;
    host.innerHTML = '';
    return;
  }

  host.hidden = false;
  const { title, subtitle, result, stepOut, session, foeIsElder } = activeModal;
  const stateSnap = session.getState();

  // ---------------- 战后复盘与定局 ----------------
  if (result && result.finished) {
    unmountPixelCanvas('yidao-stage');
    const winA = result.winner === 'A';
    const reviewHtml = (result.review || []).map((line) => `<li>${escHtml(line)}</li>`).join('');
    const logRows = (result.log || []).slice(-10).map((entry) => `
      <div class="yd-log-item ${entry.kind === 'dark_law' ? 'is-law' : ''}">
        <span class="yd-log-r">合${entry.round}</span>
        <span>${escHtml(entry.text)}</span>
      </div>
    `).join('');

    host.innerHTML = `
      <div class="modal-box yidao-box">
        <div class="modal-head">
          <div>
            <h3>${escHtml(title || '弈道盘 · 斗法定局')}</h3>
            <small>${escHtml(subtitle || '')}</small>
          </div>
          <span class="yd-res-badge ${winA ? 'is-win' : 'is-lose'}">${winA ? '大获全胜' : '惜败收手'} · ${result.rounds}合</span>
        </div>

        <div class="modal-body yidao-body">
          <div class="x11f-cmp">
            <div>
              <span>我方 · ${escHtml(result.A.name)}</span>
              <strong>${result.A.dealt.toLocaleString('zh-CN')} 伤</strong>
              <small>余血 ${Math.round(result.A.hpPct * 100)}% · 拆招胜 ${result.A.countersWon} 次</small>
            </div>
            <span class="x11f-vs">对决</span>
            <div>
              <span>敌方 · ${escHtml(result.B.name)}</span>
              <strong>${result.B.dealt.toLocaleString('zh-CN')} 伤</strong>
              <small>余血 ${Math.round(result.B.hpPct * 100)}% · 暗招得手 ${result.B.feintsTriggered} 次</small>
            </div>
          </div>

          <div class="x11f-why ${winA ? 'is-win' : ''}">
            <h4>三行精准复盘</h4>
            <ul>${reviewHtml}</ul>
          </div>

          <details class="yd-log-details" open>
            <summary>交锋战报（最近 ${Math.min(10, (result.log || []).length)} 条）</summary>
            <div class="yd-log-list">${logRows}</div>
          </details>
        </div>

        <div class="modal-foot">
          <button type="button" class="cta-gold-btn" data-yidao-act="commit-close">
            <strong>收剑定局</strong>
          </button>
        </div>
      </div>
    `;

    host.querySelector('[data-yidao-act="commit-close"]')?.addEventListener('click', () => {
      const cb = activeModal?.onComplete;
      const fin = activeModal?.result;
      activeModal = null;
      renderModal();
      if (cb && fin) cb(fin);
    });
    return;
  }

  // ---------------- 逐回合 16-bit 像素斗法舞台 ----------------
  const prompt = stepOut?.prompt || stateSnap.prompt;
  const lastLog = stepOut?.lastRoundLog || stateSnap.lastRoundLog || [];
  const allLog = stateSnap.log || [];
  const hasInterv = prompt && prompt.interventionsLeft > 0 && prompt.canIntervene;

  const counter4 = [
    { id: 'counter_guard', icon: 'guard', label: '硬挡减伤', sub: '克重击 · 立盾+真气' },
    { id: 'counter_break', icon: 'art', label: '破盾强拆', sub: '克起盾 · 碎盾+真气' },
    { id: 'counter_step', icon: 'flee', label: '身法闪避', sub: '克控制 · 免控+真气' },
    { id: 'counter_interrupt', icon: 'spell', label: '抢招打断', sub: '克回血蓄力 · 逼破绽' },
  ];

  const recentEntries = (lastLog.length > 0 ? lastLog : allLog.slice(-4)).map((entry) => `
    <div class="yd-log-item ${entry.kind === 'dark_law' ? 'is-law' : ''}">
      <span class="yd-log-r">合${entry.round}</span>
      <span>${escHtml(entry.text)}</span>
    </div>
  `).join('');

  host.innerHTML = `
    <div class="modal-box yidao-box">
      <div class="modal-head">
        <div>
          <h3>${escHtml(title || '弈道盘 · 逐合斗法')}</h3>
          <small>${escHtml(subtitle || '四招轮转 · 看前兆拆招 · 满三真气发绝杀')}</small>
        </div>
        <span class="yd-round-pill">第 ${prompt.round} / ${prompt.maxRounds} 合</span>
      </div>

      <div class="modal-body yidao-body">
        <!-- 16-bit 星穹古阵像素斗法舞台 -->
        <div class="yd-stage-wrap">
          <canvas id="yidao-battle-canvas" class="px-canvas is-battle" aria-label="16-bit像素斗法舞台"></canvas>
          <span class="yd-stage-tag is-left">${escHtml(prompt.myName)}</span>
          <span class="yd-stage-tag is-right">${escHtml(prompt.foeName)}</span>
        </div>

        <div class="yd-units-grid">
          ${renderFighterCard('敌方', prompt.foeName, prompt.foeLawName, prompt.foeStyleName, prompt.foeStats, true, foeIsElder)}
          ${renderFighterCard('我方', prompt.myName, prompt.myLawName, prompt.myStyleName, prompt.myStats, false, false)}
        </div>

        ${renderDualTracks(prompt)}

        <div class="combat-intent yd-tell-box">
          <div class="yd-tell-head">
            <b>敌方本合架势前兆</b>
            <span>剩余拆招机缘：<b>${prompt.interventionsLeft}</b> 次</span>
          </div>
          <p class="yd-tell-text">${escHtml(prompt.tell)}</p>
        </div>

        ${hasInterv ? `
          <div class="yd-counter-grid" aria-label="临场拆招选择">
            ${counter4.map((b) => `
              <button type="button" class="yd-choice-btn" data-yidao-choice="${b.id}">
                <span class="choice-row">${iconHtml(b.icon)}<span class="label">${b.label}</span></span>
                <span class="hint">${b.sub}</span>
              </button>
            `).join('')}
            <button type="button" class="yd-choice-btn is-keep-span" data-yidao-choice="keep">
              <span class="choice-row">${iconHtml('sword')}<span class="label">照原招打（省拆招机缘）</span></span>
              <span class="hint">保留拆招次数 · 照 4 招原序出手</span>
            </button>
          </div>
        ` : `
          <div class="yd-no-interv-bar">
            <button type="button" class="cta-gold-btn" data-yidao-choice="keep">
              <strong>下一回合（照原招打）</strong>
              <small>拆招机缘已用尽 · 按四招序继续交锋</small>
            </button>
          </div>
        `}

        <div class="yd-log-box">
          <div class="yd-log-head">
            <span>交锋实录</span>
            <small>累计 ${allLog.length} 条</small>
          </div>
          <div class="yd-log-list">
            ${recentEntries || '<div class="yd-log-empty">首合交锋尚未落地，请先观敌架势定策！</div>'}
          </div>
        </div>
      </div>

      <div class="modal-foot yd-foot-row">
        <button type="button" class="mini full-w" data-yidao-act="auto-finish">一键自动打完</button>
      </div>
    </div>
  `;

  const cv = host.querySelector('#yidao-battle-canvas');
  mountPixelCanvas('yidao-stage', cv, drawBattleStage, () => {
    const cur = activeModal;
    const p = cur?.stepOut?.prompt || cur?.session?.getState()?.prompt;
    return {
      foeIsElder: Boolean(cur?.foeIsElder),
      myQi: p?.myStats?.qi || 0,
      foeQi: p?.foeStats?.qi || 0,
      fxKind: cur?.fxKind || 'idle',
      fxAge: cur?.fxTime ? (performance.now() - cur.fxTime) / 1000 : 99,
    };
  });

  host.querySelectorAll('[data-yidao-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.getAttribute('data-yidao-choice');
      activeModal.fxKind = choiceToFx(choice);
      activeModal.fxTime = performance.now();
      const out = activeModal.session.decide(choice);
      if (out.finished) activeModal.result = out;
      else activeModal.stepOut = out;
      renderModal();
    });
  });

  host.querySelector('[data-yidao-act="auto-finish"]')?.addEventListener('click', () => {
    const out = activeModal.session.autoFinish();
    activeModal.result = out;
    renderModal();
  });
}

export function openYidaoBattleModal({ session, title, subtitle, foeIsElder = false, onComplete }) {
  const firstOut = session.step();
  activeModal = {
    session,
    title,
    subtitle,
    foeIsElder,
    onComplete,
    fxKind: 'idle',
    fxTime: 0,
    stepOut: firstOut.finished ? null : firstOut,
    result: firstOut.finished ? firstOut : null,
  };
  renderModal();
}

export function isYidaoModalOpen() {
  return Boolean(activeModal);
}
