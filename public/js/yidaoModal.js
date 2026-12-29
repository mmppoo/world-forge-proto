/**
 * 全局复用 · 可视化手打「弈道盘」交互弹窗（yidaoModal.js）
 * 造物主化身截杀、降临者斩老祖/杀上界心天宫、沙盘 1v1 单挑全部共用此弹窗，
 * 直接驱动 createYidaoSession，且「一键自动打完」严格调用引擎导出的公平盲推 chooseAutoIntervention！
 */
import { LAW_BY_ID, RING_COUNTER_BONUS, ringRelation } from '../../src/engine/laws.js';
import {
  INTERVENTIONS,
  QI_MAX,
  chooseAutoIntervention,
  createRng,
  createYidaoSession,
} from '../../src/engine/yidaoKernel.js';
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
    ? `<span class="seal-tag jade">流派克敌 +${Math.round(RING_COUNTER_BONUS * 100)}%</span>`
    : rel === -1
      ? '<span class="seal-tag cinnabar">略受克制</span>'
      : '';
  const qiDots = Array.from({ length: QI_MAX }, (_, idx) => `<span class="qi-dot ${u.qi > idx ? 'lit' : ''}"></span>`).join('');
  const qiReady = u.qi >= QI_MAX
    ? `<span class="seal-tag gold">三气绝杀「${escapeHtml(law.sigCard.name)}」</span>`
    : `<span class="muted">真气 ${u.qi}/${QI_MAX}</span>`;

  return `
    <div class="fighter-card side-${side}">
      <div class="fighter-name">
        <span style="line-height:1.25;">${escapeHtml(u.name)}</span>
        <span class="seal-tag ${side === 'a' ? 'jade' : 'cinnabar'}">${escapeHtml(u.styleName || law.name)}</span>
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
    moveName: runtimeB.revealedSlots?.[idx] ? '已翻明招' : '【暗招未露】',
    tellKind: null,
  }));
  const count = slotsView.length;
  const activePos = prompt ? prompt.foeSlotPos : -1;
  const specialTag = prompt && activePos === -1
    ? (prompt.foeQi >= QI_MAX
      ? '<span class="seal-tag gold">此手：三格真气 · 看家绝杀（不占常规招格）</span>'
      : '<span class="seal-tag violet">此手：对手临机变招（不占常规招格）</span>')
    : '';

  return `
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
        <span style="font-size:12px;font-weight:700;color:var(--gold-bright);">对手 ${count} 格招序轨道（第 1、3 格初始明牌 · 已打出真招自动翻开）</span>
        ${specialTag}
      </div>
      <div class="foe-track ${count === 5 ? 'slots-5' : ''}">
        ${slotsView.map((s) => {
          const isCurr = activePos === s.index;
          const tkText = s.revealed && s.tellKind ? (TELL_KIND_LABEL[s.tellKind] || '蓄灵平手') : '未揭晓';
          return `
            <div class="track-slot ${s.revealed ? 'revealed' : 'hidden-card'} ${isCurr ? 'current-slot' : ''}">
              <span class="slot-num">第${s.index + 1}招${isCurr ? '·出招' : ''}</span>
              <span class="slot-name">${escapeHtml(s.revealed ? s.moveName : '暗招未露')}</span>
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
      ? '对手三颗真气金珠已满！这一手必是看家绝杀，果断「硬挡减伤」或「抢招打断」！'
      : '这一手未落常规招格，属对手临机变招，绝非假架势钓鱼，可放心克制。';
  }
  const slot = prompt.foeSlotsView?.[prompt.foeSlotPos];
  if (slot && slot.revealed) {
    if (slot.tellKind && slot.tellKind !== 'none' && slot.tellKind !== prompt.tellKind) {
      return `【眼神识破假架势！】第 ${slot.index + 1} 招明牌是「${slot.moveName}（${TELL_KIND_LABEL[slot.tellKind]}）」，但眼前摆出的架势却对不上号——明显是钓鱼暗藏杀招！切忌乱交拆招，宜「按原招打」或直接反克真招！`;
    }
    return `第 ${slot.index + 1} 招明牌正是「${slot.moveName}」，与眼前动向严丝合缝。`;
  }
  return `第 ${prompt.foeSlotPos + 1} 招尚未露过面，对手本场已显暗藏杀招 ${prompt.foeObservedFeintCount} 次，请掂量是稳妥接招还是抢先拆招。`;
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
    const tellName = TELL_KIND_LABEL[prompt.tellKind] || '气机异动';
    actionArea = `
      <div class="tell-scroll">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span class="seal-tag cinnabar">第 ${prompt.round} 回合 · 对手动向</span>
          <span class="seal-tag gold">架势前兆：${escapeHtml(tellName)}</span>
        </div>
        <p class="tell-text">「${escapeHtml(prompt.tell)}」</p>
        <div class="muted" style="margin-top:5px;color:var(--text-sub);">${escapeHtml(readHint)}</div>
      </div>

      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
          <span style="font-size:12.5px;font-weight:700;color:var(--gold-bright);">临场拆招（剩余 ${prompt.interventionsLeft} 次机缘）</span>
          <button type="button" class="tool-chip" data-yidao="auto-finish">一键自动打完本场</button>
        </div>
        <div class="intervene-grid">
          <button type="button" class="intervene-btn full-span" data-choice="keep">
            <span class="i-name">按原招打（不耗机缘）</span>
            <span class="i-desc">${escapeHtml(INTERVENTIONS.keep.desc)}</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_guard">
            <span class="i-name">硬挡减伤</span>
            <span class="i-desc">克【重击爆发】：硬架减伤立小盾，逼出破绽 +1 真气</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_break">
            <span class="i-name">破盾强拆</span>
            <span class="i-desc">克【凝盾守势】：一击砸碎厚盾挂破防，+1 真气</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_step">
            <span class="i-name">身法闪避</span>
            <span class="i-desc">克【诡谲控场】：本回合全免控制暗算，+1 真气</span>
          </button>
          <button type="button" class="intervene-btn" data-choice="counter_interrupt">
            <span class="i-name">抢招打断</span>
            <span class="i-desc">克【运功回元 / 蓄力重手】：当场打散逼出破绽，+1 真气</span>
          </button>
        </div>
      </div>
    `;
  } else if (isFinished) {
    const winA = stepRes.winner === 'A';
    actionArea = `
      <div class="scroll-card ${winA ? 'jade-card' : 'danger-card'}" style="margin:0;">
        <div class="card-head">
          <h4 class="card-title">${winA ? '斗法大胜 · 技高一筹' : '惜败一招 · 气机落空'}</h4>
          <span class="seal-tag ${winA ? 'jade' : 'cinnabar'}">激战 ${stepRes.rounds} 回合</span>
        </div>
        <div class="kv-grid" style="margin-bottom:8px;">
          <div class="kv-box"><div class="k">我方拆招 / 中暗招</div><div class="v">${stepRes.A.countersWon} 破 / ${stepRes.A.feintsFallen} 坑</div></div>
          <div class="kv-box"><div class="k">双方三气绝杀</div><div class="v">我 ${stepRes.A.sigCasts} 次 · 敌 ${stepRes.B.sigCasts} 次</div></div>
        </div>
        <div class="review-box">
          <div style="font-size:12px;font-weight:700;color:var(--gold-bright);">战后三行精准复盘</div>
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
        <div class="muted" style="margin-bottom:4px;">交锋实录（最新置顶）</div>
        <div class="log-list" style="max-height:140px;">
          ${recentLogs.length
            ? recentLogs.map((row) => `<div class="log-item ${row.kind === 'dark_law' ? 'dark' : ''}"><b>[第${row.round}合]</b> ${escapeHtml(row.text)}</div>`).join('')
            : '<div class="log-item">双方架起 4 招攻防，杀机已成，一触即发！</div>'}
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
      const autoRng = createRng(`${activeModal.seed}|auto-finish`);
      while (cur && !cur.finished && guard < 40) {
        guard += 1;
        if (cur.waitingForInput) {
          // 严格复用引擎 yidaoKernel.js 导出的零透视公平盲推函数！
          const autoChoice = chooseAutoIntervention(cur.prompt, activeModal.autoIntelligence, autoRng);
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

/** 打开手打弈道盘弹窗并立刻推演至首个拆招停顿点或结束 */
export function openYidaoModal({ title, subtitle = '', sessionConfig, onFinish }) {
  clearToast();
  const session = createYidaoSession({ ...sessionConfig, interactive: true, keepLog: true });
  const stepRes = session.step();
  activeModal = {
    title,
    subtitle,
    session,
    stepRes,
    onFinish,
    seed: sessionConfig?.seed || `yidao-${Date.now()}`,
    autoIntelligence: Number(sessionConfig?.autoIntelligenceA ?? 0.78),
  };
  renderModal();
}
