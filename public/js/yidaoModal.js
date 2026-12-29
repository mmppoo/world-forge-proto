/**
 * 透明逐回合 4 招弈道盘弹窗（public/js/yidaoModal.js）
 *
 * 100% 对齐《这仙我修定了》本体 x11-fight.css 与 ui-base.css 斗法手感：
 * - 双方角色卡完整换行零截断，明确展示 气血 / 护盾 / 法力 / 真气 X/3（满3发绝杀）
 * - 上下同时可视化【敌方 4 招轨道】与【我方 4 招轨道】，金框高亮本回合出招位
 * - 逐回合推进（绝不跳过第 1 回合、绝不黑箱连跳）：5 个完全中性无误导高亮的拆招钮；
 *   拆招归零后保留清晰【下一回合】与【一键自动打完】按钮 + 战后 3 行精准复盘！
 */

import { escHtml } from './state.js';

let activeModal = null;

function renderQiPips(qi, maxQi = 3) {
  const n = Math.max(0, Math.min(maxQi, Number(qi) || 0));
  let pips = '';
  for (let i = 0; i < maxQi; i++) {
    pips += `<i class="qi-pip ${i < n ? 'is-on' : ''}"></i>`;
  }
  return `
    <span class="qi-gauge ${n >= maxQi ? 'is-full' : ''}">
      ${pips}
      <em>真气 ${n}/${maxQi}${n >= maxQi ? ' · 绝杀就绪!' : '（满3发绝杀）'}</em>
    </span>
  `;
}

function renderFighterCard(sideLabel, name, lawName, styleName, stats, isEnemy = false) {
  const hpPct = Math.max(0, Math.min(100, Math.round((stats.hp / Math.max(1, stats.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round((stats.mp / Math.max(1, stats.maxMp)) * 100)));
  const shieldPct = Math.max(0, Math.min(100, Math.round((stats.shield / Math.max(1, stats.maxHp)) * 100)));

  return `
    <div class="yd-unit ${isEnemy ? 'is-foe' : 'is-me'}">
      <div class="yd-unit-head">
        <span class="yd-side-tag">${escHtml(sideLabel)}</span>
        <b class="yd-unit-name">${escHtml(name)}</b>
        <span class="yd-style-pill">${escHtml(lawName)} · ${escHtml(styleName || '')}</span>
      </div>
      <div class="yd-bars">
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">气血</span>
          <div class="yd-bar-track"><i class="yd-bar-fill is-hp" style="width:${hpPct}%"></i></div>
          <span class="yd-bar-val">${stats.hp}/${stats.maxHp}</span>
        </div>
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">护盾</span>
          <div class="yd-bar-track"><i class="yd-bar-fill is-sh" style="width:${shieldPct}%"></i></div>
          <span class="yd-bar-val">${stats.shield}</span>
        </div>
        <div class="yd-bar-row">
          <span class="yd-bar-lbl">法力</span>
          <div class="yd-bar-track"><i class="yd-bar-fill is-mp" style="width:${mpPct}%"></i></div>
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
          ? `临机变招：【${prompt.myPlannedMove.moveName}】（${prompt.myPlannedMove.fromTactic}）`
          : `本合我方按序出招：【${prompt.myPlannedMove.moveName}】`)
    : '';

  return `
    <div class="yd-tracks">
      <div class="yd-track-block">
        <div class="yd-track-head">
          <span>【敌方 4 招轨道】</span>
          <small>1/3 初始明牌 · 暗招打出后自动翻开</small>
        </div>
        <div class="yd-slot-grid">${foeSlots}</div>
      </div>
      <div class="yd-track-block">
        <div class="yd-track-head">
          <span>【我方 4 招轨道】</span>
          <small>${escHtml(planNote)}</small>
        </div>
        <div class="yd-slot-grid">${mySlots}</div>
      </div>
    </div>
  `;
}

function renderModal() {
  const host = document.getElementById('yidao-modal');
  if (!host) return;
  if (!activeModal) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }

  host.hidden = false;
  const { title, subtitle, result, stepOut, session } = activeModal;
  const stateSnap = session.getState();

  // ---------------- 战后复盘与定局 ----------------
  if (result && result.finished) {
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
          <span class="yd-res-badge ${winA ? 'is-win' : 'is-lose'}">${winA ? '大获全胜' : '惜败收手'} · 共 ${result.rounds} 合</span>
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
          <button type="button" class="btn btn-primary full-w" data-yidao-act="commit-close">收剑定局</button>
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

  // ---------------- 逐回合透明交锋中 ----------------
  const prompt = stepOut?.prompt || stateSnap.prompt;
  const lastLog = stepOut?.lastRoundLog || stateSnap.lastRoundLog || [];
  const allLog = stateSnap.log || [];
  const hasInterv = prompt && prompt.interventionsLeft > 0 && prompt.canIntervene;

  const counterBtns = [
    { id: 'keep', label: '照原招打', sub: '省拆招 · 照序出手' },
    { id: 'counter_guard', label: '硬挡减伤', sub: '克重击 · 立盾+真气' },
    { id: 'counter_break', label: '破盾强拆', sub: '克起盾 · 碎盾+真气' },
    { id: 'counter_step', label: '身法闪避', sub: '克控制 · 免控+真气' },
    { id: 'counter_interrupt', label: '抢招打断', sub: '克回血蓄力 · 逼破绽' },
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
        <div class="yd-units-grid">
          ${renderFighterCard('敌方', prompt.foeName, prompt.foeLawName, prompt.foeStyleName, prompt.foeStats, true)}
          ${renderFighterCard('我方', prompt.myName, prompt.myLawName, prompt.myStyleName, prompt.myStats, false)}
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
            ${counterBtns.map((b) => `
              <button type="button" class="yd-choice-btn" data-yidao-choice="${b.id}">
                <span class="label">${b.label}</span>
                <span class="hint">${b.sub}</span>
              </button>
            `).join('')}
          </div>
        ` : `
          <div class="yd-no-interv-bar">
            <button type="button" class="btn btn-primary" data-yidao-choice="keep">下一回合（照原招打）</button>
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
        <button type="button" class="btn btn-sm" data-yidao-act="auto-finish">一键自动打完</button>
      </div>
    </div>
  `;

  host.querySelectorAll('[data-yidao-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.getAttribute('data-yidao-choice');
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

export function openYidaoBattleModal({ session, title, subtitle, onComplete }) {
  const firstOut = session.step();
  activeModal = {
    session,
    title,
    subtitle,
    onComplete,
    stepOut: firstOut.finished ? null : firstOut,
    result: firstOut.finished ? firstOut : null,
  };
  renderModal();
}

export function isYidaoModalOpen() {
  return Boolean(activeModal);
}
