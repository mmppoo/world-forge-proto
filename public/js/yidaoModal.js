/**
 * 4 招手打弈道盘对战弹窗（public/js/yidaoModal.js）
 * - 4 格招序轨道（第 1、3 格初始明牌 + 战中真招自动翻开）
 * - 3 颗真气金珠 + 5 个武侠大白话拆招按钮
 * - 一键自动打完（调用内核 chooseAutoIntervention）
 * - 390px 竖屏对手名号完整换行绝不截断
 */

import { INTERVENTIONS, QI_MAX, chooseAutoIntervention, createRng } from '../../src/engine/yidaoKernel.js';

let activeModal = null;

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function openYidaoModal({ title = '弈道盘 · 4 招对决', session, onFinish, invertWinner = false }) {
  const modal = document.getElementById('yidao-modal');
  if (!modal || !session) return;

  const firstStep = session.step();
  activeModal = {
    title,
    session,
    onFinish,
    invertWinner,
    current: firstStep,
    autoRng: createRng(`${title}|auto|${Date.now()}`),
  };

  modal.hidden = false;
  renderYidaoModal();
}

export function closeYidaoModal() {
  const modal = document.getElementById('yidao-modal');
  if (modal) {
    modal.hidden = true;
    modal.innerHTML = '';
  }
  activeModal = null;
}

function renderQiBeads(qi) {
  const beads = [];
  for (let i = 0; i < QI_MAX; i++) {
    beads.push(`<span class="qi-bead ${i < qi ? 'lit' : ''}"></span>`);
  }
  return `<span class="qi-beads" title="真气 ${qi}/${QI_MAX}">${beads.join('')}</span>`;
}

function renderYidaoModal() {
  const modal = document.getElementById('yidao-modal');
  if (!modal || !activeModal) return;

  const { title, session, current } = activeModal;
  const st = session.getState();
  const A = st.A;
  const B = st.B;
  const aHpPct = Math.max(0, Math.round((A.hp / A.maxHp) * 100));
  const bHpPct = Math.max(0, Math.round((B.hp / B.maxHp) * 100));
  const aMpPct = Math.max(0, Math.round((A.mp / A.maxMp) * 100));
  const bMpPct = Math.max(0, Math.round((B.mp / B.maxMp) * 100));

  const isDone = Boolean(current?.finished);
  const prompt = current?.prompt || null;

  // 对手 4 格招序轨道
  const scout = session.scoutDefender();
  const slotsView = prompt?.foeSlotsView || scout.revealedSlots.map((x) => ({
    index: x.index,
    revealed: x.revealed,
    moveName: x.move,
  }));
  const currentFoeSlot = prompt ? prompt.foeSlotPos : -1;

  const orbitHtml = slotsView.map((s, idx) => `
    <div class="orbit-slot ${currentFoeSlot === idx ? 'current' : ''} ${s.revealed ? '' : 'hidden-slot'}">
      <div style="font-size:10px;color:var(--text-muted)">第${idx + 1}招</div>
      <div style="font-weight:700;color:${s.revealed ? 'var(--text)' : 'var(--text-muted)'}">${esc(s.revealed ? s.moveName : '暗招未露')}</div>
    </div>
  `).join('');

  const recentLogs = (st.log || []).slice(-6).reverse().map((l) => `<div>· [第${l.round}合] ${esc(l.text)}</div>`).join('');

  let actionAreaHtml = '';
  if (isDone) {
    const won = current.winner === 'A';
    const reviewHtml = (current.review || []).map((line) => `<div>· ${esc(line)}</div>`).join('');
    actionAreaHtml = `
      <div class="settle-banner ${won ? '' : 'crimson'}">
        <div class="settle-big">${won ? '斗法大胜！' : '力战惜败'}</div>
        <div style="font-size:12px;color:var(--text-sub)">共激战 ${current.rounds} 回合 · 拆招得手 ${current.A.countersWon} 次</div>
      </div>
      <div class="formula-box">${reviewHtml}</div>
    `;
  } else if (prompt) {
    const btnConfigs = [
      { id: 'keep', label: '照原招打', desc: '省下拆招机会', span2: true },
      { id: 'counter_guard', label: '硬挡减伤', desc: '克蓄力重手 · +1真气' },
      { id: 'counter_break', label: '破盾强拆', desc: '克凝盾守势 · +1真气' },
      { id: 'counter_step', label: '身法闪避', desc: '克控制暗算 · +1真气' },
      { id: 'counter_interrupt', label: '抢招打断', desc: '克回血/重招 · +1真气' },
    ];
    actionAreaHtml = `
      <div class="tell-scroll">
        <div style="font-size:11px;color:var(--crimson);font-weight:700;margin-bottom:3px">第 ${prompt.round} 回合 · 敌方前兆（剩余拆招 ${prompt.interventionsLeft} 次）</div>
        <div>${esc(prompt.tell || '对方气机内敛，正待出招！')}</div>
      </div>
      <div class="counter-grid">
        ${btnConfigs.map((b) => `
          <button type="button" class="counter-btn ${b.span2 ? 'span-2' : ''}" data-yidao-choice="${b.id}">
            <strong>${b.label}</strong>
            <span>${b.desc}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  const footHtml = isDone
    ? `<button type="button" class="main-btn gold" data-yidao-act="commit-close">收剑定局 · 结算战果</button>`
    : `<button type="button" class="main-btn" data-yidao-act="auto-finish">一键自动打完（内核盲推）</button>`;

  modal.innerHTML = `
    <div class="modal-sheet wide">
      <div class="modal-head">
        <div class="modal-title">${esc(title)}</div>
        <div style="font-size:11px;color:var(--text-sub)">第 ${st.round} 合</div>
      </div>
      <div class="modal-body">
        <div class="yidao-fighters">
          <div class="yf-card">
            <div class="yf-name">${esc(A.name)}</div>
            <div class="yf-bar-track"><div class="yf-bar-hp" style="width:${aHpPct}%"></div></div>
            <div class="yf-bar-track" style="height:4px"><div class="yf-bar-mp" style="width:${aMpPct}%"></div></div>
            <div class="yf-meta">
              <span>血 ${aHpPct}%${A.shield > 0 ? ` · 盾${Math.round((A.shield / A.maxHp) * 100)}%` : ''}</span>
              ${renderQiBeads(A.qi)}
            </div>
          </div>
          <div class="yf-card enemy">
            <div class="yf-name">${esc(B.name)}</div>
            <div class="yf-bar-track"><div class="yf-bar-hp" style="width:${bHpPct}%"></div></div>
            <div class="yf-bar-track" style="height:4px"><div class="yf-bar-mp" style="width:${bMpPct}%"></div></div>
            <div class="yf-meta">
              <span>血 ${bHpPct}%${B.shield > 0 ? ` · 盾${Math.round((B.shield / B.maxHp) * 100)}%` : ''}</span>
              ${renderQiBeads(B.qi)}
            </div>
          </div>
        </div>

        <div>
          <div style="font-size:11px;color:var(--text-sub);margin-bottom:4px">对手 4 招轨道（第 1、3 招明牌 · 暗招打出后翻开）</div>
          <div class="slot-orbit">${orbitHtml}</div>
        </div>

        ${actionAreaHtml}

        ${recentLogs ? `<div class="battle-log-box">${recentLogs}</div>` : ''}
      </div>
      <div class="modal-foot">${footHtml}</div>
    </div>
  `;

  modal.querySelectorAll('[data-yidao-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!activeModal || activeModal.current?.finished) return;
      const choice = btn.getAttribute('data-yidao-choice');
      activeModal.current = activeModal.session.decide(choice);
      renderYidaoModal();
    });
  });

  const autoBtn = modal.querySelector('[data-yidao-act="auto-finish"]');
  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      if (!activeModal) return;
      let res = activeModal.current;
      let guard = 60;
      while (res && !res.finished && guard-- > 0) {
        const autoChoice = res.prompt
          ? chooseAutoIntervention(res.prompt, 0.78, activeModal.autoRng)
          : 'keep';
        res = activeModal.session.decide(autoChoice);
      }
      activeModal.current = res;
      renderYidaoModal();
    });
  }

  const commitBtn = modal.querySelector('[data-yidao-act="commit-close"]');
  if (commitBtn) {
    commitBtn.addEventListener('click', () => {
      const done = activeModal?.current;
      const cb = activeModal?.onFinish;
      const invert = activeModal?.invertWinner;
      closeYidaoModal();
      if (cb && done) {
        if (invert) {
          cb({
            ...done,
            winner: done.winner === 'A' ? 'B' : 'A',
            A: done.B,
            B: done.A,
          });
        } else {
          cb(done);
        }
      }
    });
  }
}
