/**
 * 全局复用 · 可视化手打「弈道盘」交互弹窗（yidaoModal.js）
 * 造物主化身截杀、降临者破阵/破核、沙盘 1v1 切磋全部共用此弹窗，直接驱动 createYidaoSession！
 */
import { LAW_BY_ID, RING_COUNTER_BONUS, ringRelation } from '../../src/engine/laws.js';
import { createYidaoSession, INTERVENTIONS, QI_MAX } from '../../src/engine/yidaoKernel.js';
import { clearToast, escapeHtml, STATUS_LABEL, TELL_KIND_LABEL } from './state.js';

let activeModal = null;

function renderStatusPills(u) {
  const tags = [];
  if (u.charged === 1) tags.push('<span class="seal-tag gold">蓄势待发</span>');
  if (u.openExposed) tags.push('<span class="seal-tag cinnabar">破绽大露</span>');
  if (u.stacks?.star > 0) tags.push(`<span class="seal-tag azure">星辉×${u.stacks.star}</span>`);
  if (u.stacks?.mark > 0) tags.push(`<span class="seal-tag violet">因果印×${u.stacks.mark}</span>`);
  for (const [k, v] of Object.entries(u.st || {})) {
    const label = STATUS_LABEL[k] || k;
    const tone = ['guard', 'reflect', 'void', 'evaUp', 'spdUp', 'atkUp', 'blkUp'].includes(k) ? 'jade' : 'cinnabar';
    tags.push(`<span class="seal-tag ${tone}">${label}(${v.turns})</span>`);
  }
  return tags.length
    ? `<div class="pill-group" style="margin-top:5px;">${tags.join('')}</div>`
    : '<div class="muted" style="margin-top:4px;font-size:11px;">气机平稳，暂无异状</div>';
}

function renderFighterCard(u, side, rel) {
  const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)));
  const shPct = Math.max(0, Math.min(100, Math.round((u.shield / Math.max(1, u.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round((u.mp / Math.max(1, u.maxMp)) * 100)));
  const law = LAW_BY_ID[u.main] || LAW_BY_ID.sword;
  const relBadge = rel === 1
    ? `<span class="seal-tag jade">克敌 +${Math.round(RING_COUNTER_BONUS * 100)}%</span>`
    : rel === -1
      ? '<span class="seal-tag cinnabar">受克</span>'
      : '';
  const qiDots = Array.from({ length: QI_MAX }, (_, idx) => `<span class="qi-dot ${u.qi > idx ? 'lit' : ''}"></span>`).join('');
  const qiReady = u.qi >= QI_MAX ? `<span class="seal-tag gold">看家招就绪「${escapeHtml(law.sigCard.name)}」</span>` : `<span class="muted">真气 ${u.qi}/${QI_MAX}</span>`;

  return `
    <div class="fighter-card side-${side}">
      <div class="fighter-name">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(u.name)}</span>
        <span class="seal-tag ${side === 'a' ? 'jade' : 'cinnabar'}">${escapeHtml(law.name)}</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:4px;font-size:11px;">
        <span>气血 ${u.hp}/${u.maxHp}</span>
        ${relBadge}
      </div>
      <div class="bar-track" style="margin-top:3px;">
        <div class="bar-fill hp" style="width:${hpPct}%"></div>
      </div>
      ${u.shield > 0 ? `
        <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-top:3px;color:var(--gold-bright);">
          <span>护体灵盾</span><span>${u.shield}</span>
        </div>
        <div class="bar-track" style="height:6px;margin-top:2px;">
          <div class="bar-fill shield" style="width:${shPct}%"></div>
        </div>
      ` : ''}
      <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-top:4px;color:var(--azure);">
        <span>法力</span><span>${u.mp}/${u.maxMp}</span>
      </div>
      <div class="bar-track" style="height:6px;margin-top:2px;">
        <div class="bar-fill mp" style="width:${mpPct}%"></div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;margin-top:5px;">
        <div class="qi-dots">${qiDots}</div>
        ${qiReady}
      </div>
      ${renderStatusPills(u)}
    </div>
  `;
}

function renderFoeTrack(prompt, runtimeB) {
  const slotsView = prompt?.foeSlotsView || runtimeB.slots.map((_, idx) => ({
    index: idx,
    revealed: Boolean(runtimeB.revealedSlots?.[idx]),
    moveName: runtimeB.revealedSlots?.[idx] ? '已翻明牌' : '【盖牌隐藏】',
    tellKind: null,
  }));
  const activePos = prompt ? prompt.foeSlotPos : -1;
  const specialTag = prompt && activePos === -1
    ? (prompt.foeQi >= QI_MAX
      ? '<span class="seal-tag gold">当前出招：三格真气 · 看家绝招（不占常规招格）</span>'
      : '<span class="seal-tag violet">当前出招：锦囊奇策插招（不占常规招格）</span>')
    : '';

  return `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
        <span style="font-size:12px;font-weight:700;color:var(--gold-bright);">对手五格招序轨道（首/三格初始明牌 · 已出真招自动翻牌）</span>
        ${specialTag}
      </div>
      <div class="foe-track">
        ${slotsView.map((s) => {
          const isCurr = activePos === s.index;
          const tkText = s.revealed && s.tellKind ? (TELL_KIND_LABEL[s.tellKind] || '平招') : '未揭晓';
          return `
            <div class="track-slot ${s.revealed ? 'revealed' : 'hidden-card'} ${isCurr ? 'current-slot' : ''}">
              <span class="slot-num">第${s.index + 1}格${isCurr ? '·出招' : ''}</span>
              <span class="slot-name">${escapeHtml(s.revealed ? s.moveName : '盖牌暗藏')}</span>
              <span style="font-size:9.5px;color:var(--text-muted);">${escapeHtml(tkText)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function buildReadHint(prompt) {
  if (!prompt) return '';
  if (prompt.foeSlotPos === -1) {
    return prompt.foeQi >= QI_MAX
      ? '对手三格真气已满，此手必为看家绝招，果断结印守势或抢招打断！'
      : '此招未落常规五格，系对手锦囊插招，不会是虚招钓鱼。';
  }
  const slot = prompt.foeSlotsView?.[prompt.foeSlotPos];
  if (slot && slot.revealed) {
    if (slot.tellKind && slot.tellKind !== 'none' && slot.tellKind !== prompt.tellKind) {
      return `【读牌破绽！】第 ${slot.index + 1} 格已翻明牌为「${slot.moveName}（${TELL_KIND_LABEL[slot.tellKind]}）」，与眼前前兆相悖——极可能是虚招钓鱼，慎交变招或反抓真招！`;
    }
    return `第 ${slot.index + 1} 格明牌为「${slot.moveName}」，与当前前兆吻合。`;
  }
  return `第 ${prompt.foeSlotPos + 1} 格尚在盖牌之中，对方已显虚招 ${prompt.foeObservedFeintCount} 次，请权衡是否交出临场变招。`;
}

function renderModal() {
  const backdrop = document.getElementById('yidao-modal');
  if (!backdrop || !activeModal) return;

  const { title, subtitle, session, stepRes } = activeModal;
  const st = session.getState();
  const relA = ringRelation(st.A.main, st.B.main);
  const relB = ringRelation(st.B.main, st.A.main);
  const isFinished = Boolean(stepRes?.finished);
  const prompt = !isFinished && stepRes?.waitingForInput ? stepRes.prompt : null;
  const recentLogs = (st.log || []).slice(-10).reverse();

  let actionArea = '';
  if (!isFinished && prompt) {
    const readHint = buildReadHint(prompt);
    const tellName = TELL_KIND_LABEL[prompt.tellKind] || '异动';
    actionArea = `
      <div class="tell-scroll">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span class="seal-tag cinnabar">第 ${prompt.round} 回合 · 对手起手前兆</span>
          <span class="seal-tag gold">前兆气机：${escapeHtml(tellName)}</span>
        </div>
        <p class="tell-text">「${escapeHtml(prompt.tell)}」</p>
        <div class="muted" style="margin-top:5px;color:var(--text-sub);">${escapeHtml(readHint)}</div>
      </div>

      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
          <span style="font-size:12.5px;font-weight:700;color:var(--gold-bright);">临场变招抉择（剩余 ${prompt.interventionsLeft} 次变招机缘）</span>
          <button type="button" class="tool-chip" data-yidao="auto-finish">一键自动打完本场</button>
        </div>
        <div class="intervene-grid">
          <button type="button" class="intervene-btn full-span" data-choice="keep">
            <span class="i-name">按原招序打（不耗变招）</span>
            <span class="i-desc">稳守既定五格招序，提防虚招钓鱼</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_guard">
            <span class="i-name">${escapeHtml(INTERVENTIONS.counter_guard.name)}</span>
            <span class="i-desc">克【重击爆发】：硬架减伤并挂破绽蓄真气</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_break">
            <span class="i-name">${escapeHtml(INTERVENTIONS.counter_break.name)}</span>
            <span class="i-desc">克【结阵护盾】：砸碎厚盾并挂破防蓄真气</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_step">
            <span class="i-name">${escapeHtml(INTERVENTIONS.counter_step.name)}</span>
            <span class="i-desc">克【诡谲控场】：本回合全免疫控制印记</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_interrupt">
            <span class="i-name">${escapeHtml(INTERVENTIONS.counter_interrupt.name)}</span>
            <span class="i-desc">克【运功回元/蓄势】：当场打断令其露破绽</span>
          </button>
        </div>
      </div>
    `;
  } else if (isFinished) {
    const winA = stepRes.winner === 'A';
    actionArea = `
      <div class="scroll-card ${winA ? 'jade-card' : 'danger-card'}" style="margin:0;">
        <div class="card-head">
          <h4 class="card-title">${winA ? '胜局已定 · 技高一筹' : '惜败一招 · 气机落空'}</h4>
          <span class="seal-tag ${winA ? 'jade' : 'cinnabar'}">激战 ${stepRes.rounds} 回合</span>
        </div>
        <div class="kv-grid" style="margin-bottom:8px;">
          <div class="kv-box"><div class="k">我方破招 / 踩虚</div><div class="v">${stepRes.A.countersWon} 破 / ${stepRes.A.feintsFallen} 坑</div></div>
          <div class="kv-box"><div class="k">双方看家绝招</div><div class="v">我 ${stepRes.A.sigCasts} 次 · 敌 ${stepRes.B.sigCasts} 次</div></div>
        </div>
        <div class="review-box">
          <div style="font-size:12px;font-weight:700;color:var(--gold-bright);">弈道三行精准复盘</div>
          ${(stepRes.review || []).map((line) => `<div class="review-line">${escapeHtml(line)}</div>`).join('')}
        </div>
        <button type="button" class="btn-primary btn-block" style="margin-top:10px;" data-yidao="commit-close">收剑定局 · 结算战果</button>
      </div>
    `;
  }

  backdrop.hidden = false;
  backdrop.innerHTML = `
    <div class="modal-panel" id="yidao-panel">
      <div class="card-head" style="margin-bottom:2px;">
        <div>
          <h3 class="card-title">【弈道盘】${escapeHtml(title)}</h3>
          ${subtitle ? `<div class="muted" style="margin-top:2px;">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <span class="seal-tag gold">第 ${st.round} 合</span>
      </div>

      <div class="fighter-grid">
        ${renderFighterCard(st.A, 'a', relA)}
        ${renderFighterCard(st.B, 'b', relB)}
      </div>

      ${renderFoeTrack(prompt, st.B)}

      ${actionArea}

      <div>
        <div class="muted" style="margin-bottom:4px;">实时交锋战报（最新置顶）</div>
        <div class="log-list" style="max-height:140px;">
          ${recentLogs.length
            ? recentLogs.map((row) => `<div class="log-item ${row.kind === 'dark_law' ? 'dark' : ''}"><b>[第${row.round}合]</b> ${escapeHtml(row.text)}</div>`).join('')
            : '<div class="log-item">双方布下五格招序，气机交感，一触即发！</div>'}
        </div>
      </div>
    </div>
  `;

  backdrop.querySelectorAll('[data-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.getAttribute('data-choice');
      activeModal.stepRes = activeModal.session.decide(choice);
      renderModal();
    });
  });

  const autoBtn = backdrop.querySelector('[data-yidao="auto-finish"]');
  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      let cur = activeModal.stepRes;
      let guard = 0;
      while (cur && !cur.finished && guard < 40) {
        guard += 1;
        if (cur.waitingForInput) {
          // 自动采用智能应招：见明确克制则交变招
          const tk = cur.prompt.tellKind;
          const autoChoice = tk === 'heavy' ? 'counter_guard'
            : tk === 'shield' ? 'counter_break'
              : tk === 'control' ? 'counter_step'
                : tk === 'heal' ? 'counter_interrupt' : 'keep';
          cur = activeModal.session.decide(autoChoice);
        } else {
          cur = activeModal.session.step();
        }
      }
      activeModal.stepRes = cur;
      renderModal();
    });
  }

  const closeBtn = backdrop.querySelector('[data-yidao="commit-close"]');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      const doneCb = activeModal.onFinish;
      const finalRes = activeModal.stepRes;
      activeModal = null;
      backdrop.hidden = true;
      backdrop.innerHTML = '';
      if (doneCb) doneCb(finalRes);
    });
  }
}

/** 打开手打弈道盘弹窗并立刻推演至首个停顿点或结束 */
export function openYidaoModal({ title, subtitle = '', sessionConfig, onFinish }) {
  clearToast();
  const session = createYidaoSession({ ...sessionConfig, interactive: true, keepLog: true });
  const stepRes = session.step();
  activeModal = { title, subtitle, session, stepRes, onFinish };
  renderModal();
}
