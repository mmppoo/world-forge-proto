/**
 * 视图一：【造物主 · 开天守界】（creatorView.js）
 * 涵盖：家底总览条、开天立界向导（零 <select>）、创世 3 天启抉择、守界实况控制台、
 * 一键投放机器人、天道干预（含手打弈道盘化身截杀）、萃取/破核结算与《毁灭界碑》。
 */
import {
  DARK_LAWS,
  DARK_LAW_BY_ID,
  LAW_BY_ID,
  LAWS,
  RESOURCE_KEYS,
  RESOURCE_META,
  WORLD_TIERS,
  WORLD_TIER_BY_ID,
  addBundles,
  bundleValueYi,
  canAfford,
  darkLawCost,
  resolveTierInvest,
} from '../../src/engine/laws.js';
import { FORMS, MOVES, TACTIC_DO, TACTIC_WHEN } from '../../src/engine/yidaoKernel.js';
import {
  GENESIS_CHOICES,
  advanceClock,
  applyGenesisChoice,
  commitAmbushBattle,
  createWorld,
  creatorIntervene,
  dropSleepShield,
  enterWorld,
  getRaceBoard,
  postIntelListing,
  prepareAmbushBattle,
  stepExplorer,
} from '../../src/engine/worldSim.js';
import {
  EXPLORER_ARCHETYPES,
  EXPLORER_ARCHETYPE_IDS,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../../src/engine/bots.js';
import {
  AVATAR_PRESETS,
  EXPLORER_STATUS_LABEL,
  PHASE_LABEL,
  TELL_KIND_LABEL,
  escapeHtml,
  fmtResource,
  fmtSignedYi,
  fmtYi,
  investPresetToRatio,
  moveDisplayName,
  randomWorldName,
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

const MOVE_CHOICES = ['basic', 'guard', 'break', 'step', 'heal', 'law_1', 'law_2'];
const FEINT_TELLS = ['heavy', 'shield', 'control', 'heal'];
const TACTIC_WHEN_KEYS = Object.keys(TACTIC_WHEN);
const TACTIC_DO_KEYS = Object.keys(TACTIC_DO);
const RARE_KEYS = new Set(['qihun', 'yiliaos', 'reincarnation', 'origin']);

function getGoldenWindowOptions(tier) {
  if (tier.clockClass === 'fast') {
    return [
      { start: 3, label: '3h ~ 7h（早战窗）' },
      { start: 5, label: '5h ~ 9h（中段窗）' },
      { start: 7, label: '7h ~ 11h（晚间黄金窗）' },
    ];
  }
  return [
    { start: 10, label: '10h ~ 14h（午后窗）' },
    { start: 14, label: '14h ~ 18h（傍晚窗）' },
    { start: 17, label: '17h ~ 21h（晚间黄金窗）' },
  ];
}

function renderAssetBanner(creator) {
  const auth = creator.harvestAuthority;
  const karmaPct = Math.min(100, Math.round((creator.weeklyKarmaHarvested / Math.max(1, auth.weeklyKarmaCap)) * 100));
  return `
    <section class="scroll-card highlight asset-banner">
      <div class="dao-title-row">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="dao-seal-badge">${escapeHtml(creator.title)}</span>
          <span class="seal-tag jade">${escapeHtml(auth.hallName)} · 周收割 ${creator.weeklyKarmaHarvested}/${auth.weeklyKarmaCap}</span>
          ${creator.eraKarmaBank > 0 ? `<span class="seal-tag azure">待折算业力 ${creator.eraKarmaBank}</span>` : ''}
        </div>
        <span class="muted">已立界 ${creator.stats.created} · 萃取 ${creator.stats.extracted} · 失守 ${creator.stats.plundered}</span>
      </div>
      <div class="bar-track" style="height:7px;">
        <div class="bar-fill jade" style="width:${karmaPct}%"></div>
      </div>
      <div class="asset-grid">
        ${RESOURCE_KEYS.map((k) => `
          <div class="asset-cell ${RARE_KEYS.has(k) ? 'rare' : ''}">
            <div class="a-label">${escapeHtml(RESOURCE_META[k].name)}</div>
            <div class="a-val">${escapeHtml(fmtResource(k, creator.assets[k]))}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function renderWizard(state) {
  const w = state.wizard;
  const tier = WORLD_TIER_BY_ID[w.tierId] || WORLD_TIERS[0];
  const ratio = investPresetToRatio(tier.id, w.investPreset);
  const resolved = resolveTierInvest(tier.id, ratio);
  const gOpts = getGoldenWindowOptions(tier);
  if (!gOpts.some((g) => g.start === w.goldenWindowStart)) {
    w.goldenWindowStart = tier.defaultGoldenStart;
  }

  // 自动截断超出当前投入档位上限的暗法则
  const activeLaws = w.darkLaws.filter((id) => DARK_LAW_BY_ID[id]).slice(0, resolved.allowedDarkLaws);
  if (activeLaws.length !== w.darkLaws.length) w.darkLaws = activeLaws;

  let lawBundle = {};
  for (const id of activeLaws) lawBundle = addBundles(lawBundle, darkLawCost(id, tier.id));
  const totalCost = addBundles(resolved.investCost, lawBundle);
  const affordable = canAfford(state.creator.assets, totalCost);
  const investYi = bundleValueYi(resolved.investCost);
  const lawYi = bundleValueYi(lawBundle);
  const totalYi = bundleValueYi(totalCost);
  const expectedGrossYi = investYi * resolved.yieldMult;

  const investPresets = [
    { id: 'low', name: '低投稳守', badge: '压低准入', ratio: investPresetToRatio(tier.id, 'low') },
    { id: 'standard', name: '标准均衡', badge: '推荐', ratio: investPresetToRatio(tier.id, 'standard') },
    { id: 'high', name: '重注豪赌', badge: '超高倍率', ratio: investPresetToRatio(tier.id, 'high') },
  ];

  const decoyNames = ['青龙镇灵阵眼', '白虎煞锋阵眼', '玄武镇海阵眼'];
  const avatarLaw = LAW_BY_ID[w.avatarMain] || LAW_BY_ID.array;

  return `
    <div class="dual-layout">
      <div class="col-primary">
        <!-- 1. 规格与界名 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">一、择界阶与立名</h3>
            <span class="seal-tag gold">4 档双时钟规格</span>
          </div>
          <div style="display:flex;gap:7px;margin-bottom:10px;align-items:center;">
            <input type="text" id="wiz-world-name" value="${escapeHtml(w.worldName)}" maxlength="14" placeholder="输入世界名号" />
            <button type="button" class="btn-gold" style="white-space:nowrap;" data-act="wiz-rand-name">掷骰拟名</button>
          </div>
          <div class="choice-grid">
            ${WORLD_TIERS.map((t) => `
              <button type="button" class="choice-card ${w.tierId === t.id ? 'selected' : ''}" data-wiz-tier="${t.id}">
                <div class="c-title">
                  <span>${escapeHtml(t.name)}</span>
                  <span class="seal-tag ${t.clockClass === 'fast' ? 'jade' : 'gold'}">${t.totalHours}h</span>
                </div>
                <div class="c-desc">演化 ${(t.yearsRange[0] / 10000).toFixed(1)}~${(t.yearsRange[1] / 10000).toFixed(0)} 万仙年 · 最多 ${t.maxDarkLaws} 条暗法则</div>
                <div class="c-meta">基础催熟池 ${fmtYi(bundleValueYi(t.baseCost))}</div>
              </button>
            `).join('')}
          </div>
        </section>

        <!-- 2. 投入度与黄金决战窗 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">二、定投入度与黄金决战窗</h3>
            <span class="seal-tag azure">准入上限：${escapeHtml(resolved.realmCapLabel)}</span>
          </div>
          <div class="choice-grid-3">
            ${investPresets.map((p) => {
              const info = resolveTierInvest(tier.id, p.ratio);
              return `
                <button type="button" class="choice-card ${w.investPreset === p.id ? 'selected' : ''}" data-wiz-invest="${p.id}">
                  <div class="c-title">
                    <span>${p.name}</span>
                    <span class="seal-tag gold">${info.yieldMult.toFixed(2)}x</span>
                  </div>
                  <div class="c-desc">准入 ${escapeHtml(info.realmCapLabel)} · 暗法则 ${info.allowedDarkLaws} 条 · 权柄 ${info.initAuthority} 点</div>
                  <div class="c-meta">入池 ${fmtYi(bundleValueYi(info.investCost))}</div>
                </button>
              `;
            }).join('')}
          </div>
          <div style="margin-top:10px;">
            <div class="sub-text" style="font-weight:600;margin-bottom:5px;">择「黄金决战窗（4 小时）」——窗外自动罩天道眠盾，睡着不怕被偷家</div>
            <div class="pill-group">
              ${gOpts.map((g) => `
                <button type="button" class="pill-btn ${w.goldenWindowStart === g.start ? 'selected' : ''}" data-wiz-golden="${g.start}">
                  ${escapeHtml(g.label)}
                </button>
              `).join('')}
            </div>
          </div>
        </section>

        <!-- 3. 付费铭刻逆天暗法则 + 局中局死匣 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">三、铭刻逆天暗法则（已选 ${activeLaws.length}/${resolved.allowedDarkLaws}）</h3>
            <span class="seal-tag violet">暗律费 ${fmtYi(lawYi)}</span>
          </div>
          <div class="choice-grid">
            ${DARK_LAWS.map((dl) => {
              const selected = activeLaws.includes(dl.id);
              const costYi = bundleValueYi(darkLawCost(dl.id, tier.id));
              return `
                <button type="button" class="choice-card ${selected ? 'selected' : ''}" data-wiz-darklaw="${dl.id}">
                  <div class="c-title">
                    <span>${escapeHtml(dl.name)}</span>
                    <span class="seal-tag ${selected ? 'gold' : ''}">${costYi.toFixed(2)}亿</span>
                  </div>
                  <div class="c-desc">${escapeHtml(dl.shortDesc)}</div>
                  <div class="c-meta" style="color:var(--violet);">命门：${escapeHtml(dl.counterName)}</div>
                </button>
              `;
            }).join('')}
          </div>

          <div style="margin-top:11px;padding-top:9px;border-top:1px solid var(--border-dim);">
            <div class="sub-text" style="font-weight:600;margin-bottom:5px;">指定「局中局」诱饵死匣阵眼（未侦查强拆先吃暗伤）</div>
            <div class="pill-group">
              ${decoyNames.map((n, idx) => `
                <button type="button" class="pill-btn ${w.decoyNodeIdx === idx ? 'selected' : ''}" data-wiz-decoy="${idx}">
                  ${escapeHtml(n)}
                </button>
              `).join('')}
            </div>
          </div>
        </section>

        <!-- 4. 守界化身弈道盘配置 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">四、排布守界化身「弈道盘」</h3>
            <span class="seal-tag jade">${escapeHtml(avatarLaw.name)} · ${escapeHtml(FORMS[w.avatarForm].name)}</span>
          </div>

          <div class="muted" style="margin-bottom:5px;">一键推荐套路：</div>
          <div class="pill-group" style="margin-bottom:9px;">
            ${AVATAR_PRESETS.map((p) => `
              <button type="button" class="pill-btn" data-wiz-preset="${p.id}">
                ${escapeHtml(p.name)}（${escapeHtml(LAW_BY_ID[p.main].name)}）
              </button>
            `).join('')}
          </div>

          <div class="muted" style="margin-bottom:5px;">本命法则（有形/无形双环相克）：</div>
          <div class="pill-group" style="margin-bottom:9px;">
            ${LAWS.map((l) => `
              <button type="button" class="pill-btn ${w.avatarMain === l.id ? 'selected' : ''}" data-wiz-law="${l.id}">
                ${escapeHtml(l.name)}<span style="opacity:.65;font-size:10px;">·${escapeHtml(l.ring)}</span>
              </button>
            `).join('')}
          </div>

          <div class="muted" style="margin-bottom:5px;">五格招序（点选某格后在下方换招或设为虚招）：</div>
          <div class="slot-editor-grid" style="margin-bottom:8px;">
            ${w.avatarSlots.map((mvId, idx) => `
              <button type="button" class="slot-chip ${w.editingSlotIdx === idx ? 'active-edit' : ''} ${w.avatarFeintSlot === idx ? 'feint-mark' : ''}" data-wiz-slot-idx="${idx}">
                <span class="slot-num">第${idx + 1}格${idx === 0 || idx === 2 ? '·明' : '·盖'}</span>
                <span class="slot-name">${escapeHtml(moveDisplayName(w.avatarMain, mvId))}</span>
                ${w.avatarFeintSlot === idx ? `<span class="slot-badge">虚·${escapeHtml(TELL_KIND_LABEL[w.avatarFeintTell])}</span>` : ''}
              </button>
            `).join('')}
          </div>

          <div class="scroll-card" style="padding:9px;background:var(--bg-inset);margin-bottom:9px;">
            <div class="muted" style="margin-bottom:5px;">编辑【第 ${w.editingSlotIdx + 1} 格】招式：</div>
            <div class="pill-group" style="margin-bottom:7px;">
              ${MOVE_CHOICES.map((mvId) => `
                <button type="button" class="pill-btn ${w.avatarSlots[w.editingSlotIdx] === mvId ? 'selected' : ''}" data-wiz-slot-move="${mvId}">
                  ${escapeHtml(moveDisplayName(w.avatarMain, mvId))}
                </button>
              `).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="pill-btn ${w.avatarFeintSlot === w.editingSlotIdx ? 'selected' : ''}" data-wiz-set-feint="${w.editingSlotIdx}">
                ${w.avatarFeintSlot === w.editingSlotIdx ? '此格已设虚招' : '将此格设为虚招'}
              </button>
              <span class="muted">伪装前兆：</span>
              ${FEINT_TELLS.map((tk) => `
                <button type="button" class="pill-btn ${w.avatarFeintTell === tk ? 'selected' : ''}" data-wiz-feint-tell="${tk}">
                  ${escapeHtml(TELL_KIND_LABEL[tk])}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="muted" style="margin-bottom:5px;">精修定式（四选一）：</div>
          <div class="choice-grid" style="margin-bottom:9px;">
            ${Object.values(FORMS).map((f) => `
              <button type="button" class="choice-card ${w.avatarForm === f.id ? 'selected' : ''}" data-wiz-form="${f.id}">
                <div class="c-title"><span>${escapeHtml(f.name)}定式</span></div>
                <div class="c-desc">${escapeHtml(f.desc)}</div>
              </button>
            `).join('')}
          </div>

          <div class="muted" style="margin-bottom:5px;">两条战斗锦囊（条件满足自动插招）：</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${[0, 1].map((tIdx) => {
              const tac = w.avatarTactics[tIdx] || { when: 'foe_shield', do: 'break_shield' };
              return `
                <div style="background:var(--bg-inset);border:1px solid var(--border-dim);border-radius:6px;padding:7px;">
                  <div style="font-size:11.5px;color:var(--gold-bright);margin-bottom:4px;">锦囊 ${tIdx + 1}：若【${escapeHtml(TACTIC_WHEN[tac.when])}】→【${escapeHtml(TACTIC_DO[tac.do])}】</div>
                  <div class="pill-group" style="margin-bottom:4px;">
                    ${TACTIC_WHEN_KEYS.map((wk) => `
                      <button type="button" class="pill-btn ${tac.when === wk ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-wiz-tac-when="${tIdx}:${wk}">
                        ${escapeHtml(TACTIC_WHEN[wk])}
                      </button>
                    `).join('')}
                  </div>
                  <div class="pill-group">
                    ${TACTIC_DO_KEYS.map((dk) => `
                      <button type="button" class="pill-btn ${tac.do === dk ? 'selected' : ''}" style="padding:3px 7px;font-size:11px;" data-wiz-tac-do="${tIdx}:${dk}">
                        ${escapeHtml(TACTIC_DO[dk])}
                      </button>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <!-- 右侧：实时账单核算 + 开天大印 + 历史毁灭界碑 -->
      <div class="col-side">
        <section class="scroll-card highlight">
          <div class="card-head">
            <h3 class="card-title">开天造界总览</h3>
            <span class="seal-tag gold">${escapeHtml(w.worldName || '未命名秘界')}</span>
          </div>
          <div class="kv-grid">
            <div class="kv-box"><div class="k">催熟资粮入池</div><div class="v">${fmtYi(investYi)}</div></div>
            <div class="kv-box"><div class="k">暗法则铭刻费</div><div class="v">${fmtYi(lawYi)}</div></div>
            <div class="kv-box"><div class="k">守成预期回报</div><div class="v" style="color:var(--jade);">${fmtYi(expectedGrossYi)}</div></div>
            <div class="kv-box"><div class="k">道果与业力</div><div class="v">+${tier.daoFruitGain} 界 · ${resolved.eraKarma} 业力</div></div>
          </div>
          <div class="muted" style="margin:8px 0;line-height:1.55;">
            总耗折算 <b style="color:var(--gold-bright);">${fmtYi(totalYi)}</b>（含仙晶 ${fmtResource('xianjing', totalCost.xianjing)}、星砂 ${fmtResource('xingsha', totalCost.xingsha)}、器魂 ${totalCost.qihun}、轮回点 ${totalCost.reincarnation}、本源 ${totalCost.origin}）。
            守住则世界坍缩证道、返还 <b>${resolved.yieldMult.toFixed(2)}x</b> 资粮；失守则催熟池 100% 归劫主！
          </div>
          <button type="button" id="btn-create-world" class="btn-primary btn-block" ${affordable ? '' : 'disabled'} data-act="create-world">
            ${affordable ? '耗资开天 · 辟立新界' : '超脱家底不足，请降档或重置家底'}
          </button>
        </section>

        ${renderDestroyedSteles(state.creator)}
      </div>
    </div>
  `;
}

function renderDestroyedSteles(creator) {
  const list = [...(creator.destroyedSteles || [])].reverse();
  return `
    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">《毁灭界碑》道果录</h3>
        <span class="seal-tag">${list.length} 界</span>
      </div>
      ${list.length === 0
        ? '<div class="muted">尚无坍缩炼界记录。成功守界萃取后，每座逝去的世界都会化作一座道果界碑长存于此。</div>'
        : `<div class="log-list">${list.map((s) => `
            <div class="log-item success">
              <div style="font-weight:700;color:var(--gold-bright);">${escapeHtml(s.worldName)} · ${escapeHtml(s.tierName)}</div>
              <div>${escapeHtml(s.inscription)}</div>
              <div class="muted">陨落域外者 ${s.fallenInvaders} 人 · 净盈亏 ${fmtSignedYi(s.netProfitYi)} · 实得轮回点 +${s.karmaPointsHarvested}</div>
            </div>
          `).join('')}</div>`}
    </section>
  `;
}

function renderActiveWorldConsole(state) {
  const world = state.activeWorld;
  const race = getRaceBoard(world);
  const activeExplorers = world.explorers.filter((e) => e.status === 'active');
  if (!state.selectedTargetId || !activeExplorers.some((e) => e.id === state.selectedTargetId)) {
    state.selectedTargetId = activeExplorers[0]?.id || null;
  }

  const totalH = world.totalHours;
  const genPct = (world.genesisHours / totalH) * 100;
  const openPct = ((world.openEndHour - world.genesisHours) / totalH) * 100;
  const rushPct = (world.rushHours / totalH) * 100;
  const gStartPct = (world.goldenWindowStart / totalH) * 100;
  const gWidthPct = ((world.goldenWindowEnd - world.goldenWindowStart) / totalH) * 100;
  const elapsedPct = Math.min(100, (world.clockHour / totalH) * 100);

  const isSettled = world.phase === 'extracted' || world.phase === 'plundered';
  const allGenesisDone = world.genesisChoicesDone.length >= GENESIS_CHOICES.length;

  // 结算大卡
  let settlementCard = '';
  if (world.phase === 'extracted' && world.result) {
    const r = world.result;
    settlementCard = `
      <section class="scroll-card jade-card">
        <div class="card-head">
          <h3 class="card-title">炼界萃取大成 · 世界坍缩证道！</h3>
          <span class="seal-tag jade">${escapeHtml(state.creator.title)}</span>
        </div>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">总回报折算</div><div class="v" style="color:var(--jade);">${fmtYi(r.creatorGrossReturnYi)}</div></div>
          <div class="kv-box"><div class="k">本次净盈亏</div><div class="v ${r.creatorNetProfitYi >= 0 ? 'pos-num' : 'neg-num'}">${fmtSignedYi(r.creatorNetProfitYi)}</div></div>
          <div class="kv-box"><div class="k">纪元业力 / 轮回点</div><div class="v">${r.eraKarma} → +${r.karmaPointsHarvested} 点</div></div>
          <div class="kv-box"><div class="k">没收阵亡押金(45%)</div><div class="v">${fmtYi(world.economyLedger.forfeitedToCreatorYi)}</div></div>
        </div>
        <div class="sub-text" style="margin:8px 0;">${escapeHtml(r.stele?.inscription || '')}</div>
        <button type="button" class="btn-primary btn-block" data-act="archive-new-world">铭刻界碑 · 再辟新世界</button>
      </section>
    `;
  } else if (world.phase === 'plundered' && world.result) {
    const r = world.result;
    settlementCard = `
      <section class="scroll-card danger-card">
        <div class="card-head">
          <h3 class="card-title">界心崩碎 · 催熟池失守账单</h3>
          <span class="seal-tag cinnabar">破核者：${escapeHtml(r.breakerName)}</span>
        </div>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">被夺 100% 催熟池</div><div class="v neg-num">-${fmtYi(r.prizePoolLostYi)}</div></div>
          <div class="kv-box"><div class="k">造物主净盈亏</div><div class="v neg-num">${fmtSignedYi(r.creatorNetProfitYi)}</div></div>
        </div>
        <div style="margin:8px 0;display:flex;flex-direction:column;gap:4px;">
          ${(r.shares || []).map((s) => `<div class="log-item danger">${escapeHtml(s.name)}（${escapeHtml(s.role)}）分走 <b>${fmtYi(s.shareYi)}</b></div>`).join('')}
        </div>
        <button type="button" class="btn-primary btn-block" data-act="archive-new-world">收殓残界 · 重辟新世界</button>
      </section>
    `;
  }

  // 创世 3 天启抉择面板
  const genesisPanel = world.phase === 'genesis' ? `
    <section class="scroll-card highlight" id="genesis-choices-card">
      <div class="card-head">
        <h3 class="card-title">创世封门推演 · 三道演化天启（${world.genesisChoicesDone.length}/3）</h3>
        <span class="seal-tag azure">真实改写宗门/阵眼/收益</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${GENESIS_CHOICES.map((ch) => {
          const picked = world.genesisChoicesDone.find((d) => d.idx === ch.idx);
          return `
            <div style="background:var(--bg-inset);border:1px solid ${picked ? 'var(--jade)' : 'var(--border)'};border-radius:7px;padding:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <b style="color:var(--gold-bright);font-size:13px;">${escapeHtml(ch.title)}</b>
                ${picked ? `<span class="seal-tag jade">已定：${escapeHtml(picked.name)}</span>` : '<span class="seal-tag gold">待落子</span>'}
              </div>
              <div class="muted" style="margin-bottom:6px;">${escapeHtml(ch.prompt)}</div>
              <div class="choice-grid-3">
                ${ch.options.map((opt) => `
                  <button type="button" class="choice-card ${picked?.optionId === opt.id ? 'selected' : ''}"
                    ${picked ? 'disabled' : ''} data-genesis-choice="${ch.idx}:${opt.id}">
                    <div class="c-title"><span>${escapeHtml(opt.name)}</span></div>
                    <div class="c-desc">${escapeHtml(opt.desc)}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${allGenesisDone ? `
        <button type="button" class="btn-primary btn-block" style="margin-top:10px;" data-act="clock-to-open">三道天启已毕 · 即刻洞开界门！</button>
      ` : ''}
    </section>
  ` : '';

  return `
    <div class="dual-layout">
      <div class="col-primary">
        ${settlementCard}

        <!-- 双时钟看板 -->
        <section class="scroll-card highlight">
          <div class="card-head">
            <div>
              <h3 class="card-title">【${escapeHtml(world.name)}】${escapeHtml(world.tierName)}</h3>
              <div class="muted">准入上限 ${escapeHtml(world.realmCapLabel)} · 催熟倍率 ${world.yieldMult.toFixed(2)}x · 催熟池 ${fmtYi(world.prizePoolValueYi)}</div>
            </div>
            <span class="seal-tag ${world.phase === 'plundered' ? 'cinnabar' : world.phase === 'extracted' ? 'jade' : 'gold'}">
              ${escapeHtml(PHASE_LABEL[world.phase] || world.phase)}
            </span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:12px;">
            <span>现实钟：<b style="color:var(--gold-bright);">${world.clockHour}h / ${totalH}h</b>（黄金窗 ${world.goldenWindowStart}h~${world.goldenWindowEnd}h）</span>
            <span class="seal-tag ${world.sleepShieldActive ? 'azure' : 'cinnabar'}">
              ${world.sleepShieldActive ? '天道眠盾护持中（防偷家）' : '眠盾已解 · 核心开放决战！'}
            </span>
          </div>

          <div class="clock-track" title="蓝=创世封门 绿=界门洞开 金斜纹=黄金决战窗 红=末劫冲刺">
            <div class="clock-seg genesis" style="left:0;width:${genPct}%"></div>
            <div class="clock-seg open" style="left:${genPct}%;width:${openPct}%"></div>
            <div class="clock-seg rush" style="left:${genPct + openPct}%;width:${rushPct}%"></div>
            <div class="clock-seg golden" style="left:${gStartPct}%;width:${gWidthPct}%"></div>
            <div class="clock-elapsed" style="width:${elapsedPct}%"></div>
          </div>

          <div class="clock-labels">
            <span>创世 0~${world.genesisHours}h</span>
            <span style="color:var(--gold-bright);">黄金窗 ${world.goldenWindowStart}~${world.goldenWindowEnd}h</span>
            <span>末劫 ${world.openEndHour}~${totalH}h</span>
            <span>当前第 ${world.currentYear.toLocaleString()} 仙年（末劫余 ${world.endgameYearsLeft.toLocaleString()} 年）</span>
          </div>

          ${!isSettled ? `
            <div class="btn-row" style="margin-top:9px;">
              <button type="button" data-act="clock-plus-1">快进 1 小时</button>
              <button type="button" data-act="clock-to-open" ${world.phase !== 'genesis' ? 'disabled' : ''}>跳至界门洞开</button>
              <button type="button" class="btn-gold" data-act="clock-to-golden" ${world.clockHour >= world.goldenWindowStart ? 'disabled' : ''}>跳至黄金决战窗</button>
              <button type="button" class="btn-jade" data-act="clock-to-end">推进至萃取结算</button>
            </div>
          ` : ''}
        </section>

        ${genesisPanel}

        <!-- 三座阵眼与世界核心 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">阵眼防线与世界核心</h3>
            <span class="seal-tag gold">守界化身气血 ${Math.round(world.avatarHpPct * 100)}% · 赐法 +${world.coreEmpowerStacks} 层</span>
          </div>
          <div class="pill-group" style="margin-bottom:8px;">
            <span class="muted">已刻暗法则：</span>
            ${world.darkLaws.length
              ? world.darkLaws.map((id) => `<span class="seal-tag violet">${escapeHtml(DARK_LAW_BY_ID[id]?.name || id)}</span>`).join('')
              : '<span class="muted">无暗法则（清平界）</span>'}
          </div>
          <div class="node-grid">
            ${world.nodes.map((n) => `
              <div class="node-card ${n.destroyed ? 'broken' : ''} ${n.isDecoyTrap ? 'decoy' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <b style="font-size:12.5px;color:var(--text-main);">${escapeHtml(n.name)}</b>
                  <span class="seal-tag ${n.destroyed ? 'cinnabar' : 'jade'}">${n.destroyed ? '已破' : '稳固'}</span>
                </div>
                <div class="muted">守将法则：${escapeHtml(LAW_BY_ID[n.law]?.name || n.law)} · 赐法+${n.empowerStacks}</div>
                ${n.isDecoyTrap ? `<span class="seal-tag violet">${n.decoyTriggered ? '死匣已触发' : '局中局死匣'}</span>` : ''}
              </div>
            `).join('')}
          </div>
        </section>

        <!-- 一键投放机器人与演进 -->
        ${!isSettled && world.phase !== 'genesis' ? `
          <section class="scroll-card">
            <div class="card-head">
              <h3 class="card-title">域外入侵模拟 · 投放机器人大军</h3>
              <span class="seal-tag azure">界内活跃 ${activeExplorers.length} / 总入 ${world.explorers.length}</span>
            </div>
            <div class="pill-group" style="margin-bottom:8px;">
              ${EXPLORER_ARCHETYPE_IDS.map((aid) => `
                <button type="button" class="pill-btn" data-spawn-bot="${aid}">+ ${escapeHtml(EXPLORER_ARCHETYPES[aid].name)}</button>
              `).join('')}
            </div>
            <div class="btn-row">
              <button type="button" class="btn-primary" data-act="spawn-5-bots">一键投入 5 人混合大军</button>
              <button type="button" class="btn-gold" data-act="step-all-bots">推进 1 轮机器人行动</button>
              <button type="button" class="btn-jade" data-act="auto-run-phase">自动演完本阶段</button>
            </div>
          </section>

          <!-- 天道干预栏 -->
          <section class="scroll-card highlight">
            <div class="card-head">
              <h3 class="card-title">天道权柄干预台</h3>
              <span class="seal-tag gold">剩余权柄 ${world.authorityPoints.toFixed(2)} / ${world.authorityMax}</span>
            </div>
            <div class="muted" style="margin-bottom:6px;">先点选要锁定的活跃降临者（若未选则自动锁定威胁最高者）：</div>
            <div class="pill-group" style="margin-bottom:9px;">
              ${activeExplorers.length === 0
                ? '<span class="muted">当前界内暂无活跃降临者，请先投放机器人或切至「诸天万界星图」亲自降生。</span>'
                : activeExplorers.map((e) => `
                    <button type="button" class="pill-btn ${state.selectedTargetId === e.id ? 'selected' : ''}" data-select-target="${e.id}">
                      ${escapeHtml(e.name)} · 血${Math.round(e.hpPct * 100)}% · 破${e.nodesDestroyed}阵${e.pendingTrib ? ' · 劫云悬顶' : ''}
                    </button>
                  `).join('')}
            </div>
            <div class="btn-grid-2">
              <button type="button" class="btn-danger" data-act="cast-real-trib" ${world.authorityPoints < 1 || activeExplorers.length === 0 ? 'disabled' : ''}>
                降紫霄真劫云（预警·1权柄）
              </button>
              <button type="button" class="btn-gold" data-act="cast-fake-trib" ${world.authorityPoints < 0.75 || world.fakeTribUsed >= 2 || activeExplorers.length === 0 ? 'disabled' : ''}>
                放虚晃假劫云（0.75权柄·余${2 - world.fakeTribUsed}次）
              </button>
              <button type="button" class="btn-jade" data-act="cast-empower" ${world.authorityPoints < 1 ? 'disabled' : ''}>
                天道赐法阵眼核心（1权柄）
              </button>
              <button type="button" data-act="drop-sleep-shield" ${!world.sleepShieldActive ? 'disabled' : ''}>
                ${world.sleepShieldActive ? '主动撤去天道眠盾迎敌' : '天道眠盾已解除'}
              </button>
              <button type="button" class="btn-primary" style="grid-column:1/-1;" data-act="ambush-manual" ${world.authorityPoints < 1 || activeExplorers.length === 0 ? 'disabled' : ''}>
                派守界化身亲自截杀（1权柄 · 拉起手打弈道盘！）
              </button>
            </div>
          </section>
        ` : ''}
      </div>

      <!-- 右侧实时动态：竞速榜 + 入侵警报 + 创世纪年史与三宗 -->
      <div class="col-side">
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">界内降临者竞速榜</h3>
            <span class="seal-tag">${race.length} 人</span>
          </div>
          ${race.length === 0
            ? '<div class="muted">尚无域外修士踏入此界。界门洞开后可投放机器人，或亲赴诸天星图分神入界！</div>'
            : `<div style="display:flex;flex-direction:column;gap:6px;">
                ${race.map((r) => `
                  <div class="race-row ${state.selectedTargetId === r.id ? 'selected-target' : ''}">
                    <div style="min-width:0;">
                      <b style="color:var(--text-main);">${escapeHtml(r.name)}</b>
                      <div class="muted">${escapeHtml(r.stageName)} · 破${r.nodesDestroyed}阵 · 破${r.brokenLawsCount}律 · 余${r.energyLeft}精力</div>
                    </div>
                    <span class="seal-tag ${r.status === 'broke_core' ? 'cinnabar' : r.status === 'dead' ? '' : r.status === 'staged_at_core' ? 'gold' : 'jade'}">
                      ${escapeHtml(EXPLORER_STATUS_LABEL[r.status] || r.status)}
                    </span>
                  </div>
                `).join('')}
              </div>`}
        </section>

        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">实时入侵警报</h3>
            <span class="seal-tag cinnabar">${world.alerts.length} 条</span>
          </div>
          <div class="log-list">
            ${[...world.alerts].reverse().slice(0, 18).map((a) => `
              <div class="log-item ${a.level === 'danger' ? 'danger' : a.level === 'warn' ? 'warn' : a.level === 'success' ? 'success' : ''}">
                <b>[${a.hour}h]</b> ${escapeHtml(a.text)}
              </div>
            `).join('')}
          </div>
        </section>

        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">《创世纪年史》与本土三宗</h3>
            <span class="seal-tag">${world.sects.length} 宗</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">
            ${world.sects.map((s) => `
              <div class="log-item ${s.isFakeBloodAltar ? 'dark' : ''}">
                <b>${escapeHtml(s.name)}</b>（${escapeHtml(s.rank)} · 修为×${s.xpBonus}）${s.isFakeBloodAltar ? ' <span class="seal-tag violet">实为血祭炉</span>' : ''}
              </div>
            `).join('')}
          </div>
          <div class="log-list" style="max-height:190px;">
            ${world.chronicle.map((line) => `<div class="log-item">${escapeHtml(line)}</div>`).join('')}
          </div>
        </section>

        ${renderDestroyedSteles(state.creator)}
      </div>
    </div>
  `;
}

export function renderCreatorView(state) {
  return `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${renderAssetBanner(state.creator)}
      ${state.activeWorld ? renderActiveWorldConsole(state) : renderWizard(state)}
    </div>
  `;
}

function stepOneBotRound(state) {
  const world = state.activeWorld;
  if (!world || (world.phase !== 'open' && world.phase !== 'rush')) return 0;
  let acted = 0;
  for (const exp of world.explorers) {
    if (exp.status !== 'active') continue;
    // 不替玩家自己的分神代打
    if (state.playerRun && state.playerRun.worldId === world.id && state.playerRun.explorerId === exp.id) continue;
    const act = decideExplorerAction(world, exp);
    stepExplorer(world, state.creator, exp.id, act);
    acted += 1;
    if (exp.status === 'active' && exp.archetype === 'ranger_broker' && exp.knownLaws.length > 0) {
      for (const lawId of exp.knownLaws) {
        if (!exp.postedIntelLaws.includes(lawId)) postIntelListing(world, exp.id, lawId);
      }
    }
    if (world.phase === 'plundered' || world.phase === 'extracted') break;
  }
  return acted;
}

export function bindCreatorEvents(container, state, commit) {
  const nameInput = container.querySelector('#wiz-world-name');
  if (nameInput) {
    nameInput.addEventListener('input', (e) => {
      state.wizard.worldName = e.target.value;
    });
  }

  container.querySelector('[data-act="wiz-rand-name"]')?.addEventListener('click', () => {
    state.wizard.worldName = randomWorldName();
    commit();
  });

  container.querySelectorAll('[data-wiz-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-wiz-tier');
      state.wizard.tierId = tid;
      state.wizard.goldenWindowStart = WORLD_TIER_BY_ID[tid].defaultGoldenStart;
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-invest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.investPreset = btn.getAttribute('data-wiz-invest');
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-golden]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.goldenWindowStart = Number(btn.getAttribute('data-wiz-golden'));
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-darklaw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-wiz-darklaw');
      const tier = WORLD_TIER_BY_ID[state.wizard.tierId];
      const allowed = resolveTierInvest(tier.id, investPresetToRatio(tier.id, state.wizard.investPreset)).allowedDarkLaws;
      const cur = state.wizard.darkLaws;
      if (cur.includes(id)) {
        state.wizard.darkLaws = cur.filter((x) => x !== id);
      } else {
        if (cur.length >= allowed) {
          showToast(`当前投入档位最多可刻 ${allowed} 条暗法则，请先取消一条或提高投入档位`, 'danger');
          return;
        }
        state.wizard.darkLaws = [...cur, id];
      }
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-decoy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.decoyNodeIdx = Number(btn.getAttribute('data-wiz-decoy'));
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = AVATAR_PRESETS.find((x) => x.id === btn.getAttribute('data-wiz-preset'));
      if (!p) return;
      state.wizard.avatarMain = p.main;
      state.wizard.avatarSlots = [...p.slots];
      state.wizard.avatarForm = p.form;
      state.wizard.avatarFeintSlot = p.feintSlot;
      state.wizard.avatarFeintTell = p.feintTell;
      state.wizard.avatarTactics = p.tactics.map((t) => ({ ...t }));
      showToast(`已套用推荐化身配置：${p.name}`);
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.avatarMain = btn.getAttribute('data-wiz-law');
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-slot-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.editingSlotIdx = Number(btn.getAttribute('data-wiz-slot-idx'));
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-slot-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.avatarSlots[state.wizard.editingSlotIdx] = btn.getAttribute('data-wiz-slot-move');
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-set-feint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-wiz-set-feint'));
      state.wizard.avatarFeintSlot = state.wizard.avatarFeintSlot === idx ? -1 : idx;
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-feint-tell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.avatarFeintTell = btn.getAttribute('data-wiz-feint-tell');
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-form]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wizard.avatarForm = btn.getAttribute('data-wiz-form');
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-tac-when]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idxStr, wk] = btn.getAttribute('data-wiz-tac-when').split(':');
      const idx = Number(idxStr);
      state.wizard.avatarTactics[idx] = { ...(state.wizard.avatarTactics[idx] || { do: 'break_shield' }), when: wk };
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-tac-do]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idxStr, dk] = btn.getAttribute('data-wiz-tac-do').split(':');
      const idx = Number(idxStr);
      state.wizard.avatarTactics[idx] = { ...(state.wizard.avatarTactics[idx] || { when: 'foe_shield' }), do: dk };
      commit();
    });
  });

  container.querySelector('[data-act="create-world"]')?.addEventListener('click', () => {
    const w = state.wizard;
    const ratio = investPresetToRatio(w.tierId, w.investPreset);
    const res = createWorld(state.creator, {
      tierId: w.tierId,
      investRatio: ratio,
      darkLaws: w.darkLaws,
      goldenWindowStart: w.goldenWindowStart,
      decoyNodeIdx: w.decoyNodeIdx,
      name: w.worldName || randomWorldName(),
      avatarConfig: {
        name: `${state.creator.name} · 守界化身`,
        main: w.avatarMain,
        slots: w.avatarSlots,
        form: w.avatarForm,
        feintSlot: w.avatarFeintSlot,
        feintTell: w.avatarFeintTell,
        tactics: w.avatarTactics,
      },
      seed: `pw-${Date.now()}`,
    });
    if (!res.ok) {
      showToast(res.reason, 'danger');
      return;
    }
    state.activeWorld = res.world;
    state.selectedStarWorldId = res.world.id;
    showToast(`开天成功！「${res.world.name}」进入创世封门推演，请落子三道天启。`);
    commit();
  });

  // 创世天启抉择
  container.querySelectorAll('[data-genesis-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idxStr, optId] = btn.getAttribute('data-genesis-choice').split(':');
      const res = applyGenesisChoice(state.activeWorld, Number(idxStr), optId);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(res.allChosen ? '三道天启皆已落定，可即刻洞开界门！' : '天启落子已铭入创世纪年史');
      commit();
    });
  });

  // 控时快捷按钮
  container.querySelector('[data-act="clock-plus-1"]')?.addEventListener('click', () => {
    advanceClock(state.activeWorld, state.creator, 1);
    commit();
  });

  container.querySelector('[data-act="clock-to-open"]')?.addEventListener('click', () => {
    const w = state.activeWorld;
    const delta = Math.max(0.5, w.genesisHours - w.clockHour);
    advanceClock(w, state.creator, delta);
    showToast(`「${w.name}」界门洞开，已登上诸天万界星图！`);
    commit();
  });

  container.querySelector('[data-act="clock-to-golden"]')?.addEventListener('click', () => {
    const w = state.activeWorld;
    const delta = Math.max(0.5, w.goldenWindowStart - w.clockHour);
    advanceClock(w, state.creator, delta);
    showToast('已步入黄金决战窗，天道眠盾解除！');
    commit();
  });

  container.querySelector('[data-act="clock-to-end"]')?.addEventListener('click', () => {
    const w = state.activeWorld;
    advanceClock(w, state.creator, w.totalHours - w.clockHour);
    showToast(w.phase === 'extracted' ? '炼界萃取大成，道果晋升！' : '结算已完成');
    commit();
  });

  // 投放机器人
  container.querySelectorAll('[data-spawn-bot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const aid = btn.getAttribute('data-spawn-bot');
      const w = state.activeWorld;
      const cfg = buildBotExplorerConfig(aid, w.explorers.length, `${w.seed}-${Date.now()}`);
      const res = enterWorld(w, cfg);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(`域外「${res.explorer.name}」交押金分神降生！`);
      commit();
    });
  });

  container.querySelector('[data-act="spawn-5-bots"]')?.addEventListener('click', () => {
    const w = state.activeWorld;
    let count = 0;
    for (const aid of EXPLORER_ARCHETYPE_IDS) {
      const cfg = buildBotExplorerConfig(aid, w.explorers.length, `${w.seed}-batch-${count}-${Date.now()}`);
      const res = enterWorld(w, cfg);
      if (res.ok) count += 1;
    }
    if (count === 0) showToast('当前阶段禁止新人入界（末劫冲刺期只出不进）', 'danger');
    else showToast(`已投入 ${count} 位不同流派域外修士入界！`);
    commit();
  });

  container.querySelector('[data-act="step-all-bots"]')?.addEventListener('click', () => {
    const acted = stepOneBotRound(state);
    showToast(acted > 0 ? `界内 ${acted} 位域外修士各推进 1 幕行动` : '当前无可推进的机器人探索者');
    commit();
  });

  container.querySelector('[data-act="auto-run-phase"]')?.addEventListener('click', () => {
    const w = state.activeWorld;
    let totalSteps = 0;
    for (let r = 0; r < 14; r++) {
      if (w.phase === 'extracted' || w.phase === 'plundered') break;
      const n = stepOneBotRound(state);
      totalSteps += n;
      if (n === 0) break;
    }
    showToast(`自动推演完毕，共推进 ${totalSteps} 步域外行动`);
    commit();
  });

  // 选中干预目标
  container.querySelectorAll('[data-select-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedTargetId = btn.getAttribute('data-select-target');
      commit();
    });
  });

  // 天道干预
  container.querySelector('[data-act="cast-real-trib"]')?.addEventListener('click', () => {
    const res = creatorIntervene(state.activeWorld, 'heaven_trib', state.selectedTargetId, { isFake: false });
    showToast(res.ok ? (res.dodged ? '目标身披敛息斗篷，侥幸躲开了真劫锁定！' : '紫霄真劫云已悬于目标头顶，待其赌命拆招！') : res.reason, res.ok ? 'normal' : 'danger');
    commit();
  });

  container.querySelector('[data-act="cast-fake-trib"]')?.addEventListener('click', () => {
    const res = creatorIntervene(state.activeWorld, 'heaven_trib', state.selectedTargetId, { isFake: true });
    showToast(res.ok ? (res.dodged ? '目标斗篷隐息，虚晃劫云落空' : '虚晃假劫云已压顶，看对方是否吓得散宝停步！') : res.reason, res.ok ? 'normal' : 'danger');
    commit();
  });

  container.querySelector('[data-act="cast-empower"]')?.addEventListener('click', () => {
    const res = creatorIntervene(state.activeWorld, 'empower_native');
    showToast(res.ok ? '天道赐法已降，剩余阵眼与核心全面强化！' : res.reason, res.ok ? 'normal' : 'danger');
    commit();
  });

  container.querySelector('[data-act="drop-sleep-shield"]')?.addEventListener('click', () => {
    const res = dropSleepShield(state.activeWorld);
    showToast(res.ok ? '已主动撤去天道眠盾，世界核心随时迎战！' : res.reason, res.ok ? 'normal' : 'danger');
    commit();
  });

  // 派守界化身亲自截杀 → 直接拉起全局手打弈道盘弹窗！
  container.querySelector('[data-act="ambush-manual"]')?.addEventListener('click', () => {
    const prep = prepareAmbushBattle(state.activeWorld, state.selectedTargetId);
    if (!prep.ok) {
      showToast(prep.reason, 'danger');
      return;
    }
    commit();
    openYidaoModal({
      title: prep.title,
      subtitle: prep.subtitle,
      sessionConfig: prep.sessionConfig,
      onFinish: (fightRes) => {
        const res = commitAmbushBattle(state.activeWorld, prep, fightRes);
        showToast(res.winner === 'A' ? '亲临截杀大胜，斩杀域外入侵者！' : '对手拼死脱身，守界化身退回界心调息。', res.winner === 'A' ? 'normal' : 'danger');
        commit();
      },
    });
  });

  // 结算后归档并开新界
  container.querySelector('[data-act="archive-new-world"]')?.addEventListener('click', () => {
    if (state.activeWorld) {
      state.worldHistory.push({
        name: state.activeWorld.name,
        tierName: state.activeWorld.tierName,
        phase: state.activeWorld.phase,
        netProfitYi: state.activeWorld.result?.creatorNetProfitYi ?? 0,
      });
      if (state.playerRun?.worldId === state.activeWorld.id) state.playerRun = null;
      state.activeWorld = null;
      state.wizard.worldName = randomWorldName();
    }
    commit();
  });
}
