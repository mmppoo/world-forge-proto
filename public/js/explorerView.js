/**
 * 视图二：【降临者 · 诸天万界星图与沉浸式异界修仙大戏】（explorerView.js）
 * - 诸天星图 100% 隐藏暗法则真名与开发者策略名，只呈现纯修仙称号、外部模糊异象与真实战况；
 * - 彻底删掉干瘪数字按钮，以 48 张古风异界遭遇事件卡为核心主舞台；
 * - 劫云压顶朱砂雷纹警示、三大护界老祖战略直达（先探虚实/直接斩老祖弹 4 招弈道盘）、血字残碑与情报黑市、破核大捷 9 项珍贵资源 100% 掠夺大账单！
 */
import {
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  DARK_LAW_BY_ID,
  LAW_BY_ID,
} from '../../src/engine/laws.js';
import {
  LOCAL_STAGES,
  TRUMP_CARDS,
  buyIntelListing,
  commitCoreAssaultBattle,
  commitGuardianAssaultBattle,
  enterWorld,
  getActScriptContext,
  getRaceBoard,
  getStarMapCard,
  postIntelListing,
  prepareCoreAssaultBattle,
  prepareGuardianAssaultBattle,
  resolveExplorerEvent,
  resolveTribulation,
  stepExplorer,
} from '../../src/engine/worldSim.js';
import {
  EXPLORER_STATUS_LABEL,
  PHASE_LABEL,
  escapeHtml,
  findWorldContext,
  fmtSignedYi,
  fmtYi,
  openConfirmDialog,
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

/** 收集诸天万界星图列表（1 本尊亲造活界 + 2 域外道主活界，纯修仙称号，零泄密） */
function getStarMapEntries(state) {
  const entries = [];
  if (state.activeWorld) {
    entries.push({
      world: state.activeWorld,
      creator: state.creator,
      isPlayerWorld: true,
      displayTag: '本尊亲造活界',
      card: getStarMapCard(state.activeWorld),
    });
  }
  for (const ai of state.aiWorlds || []) {
    entries.push({
      world: ai.world,
      creator: ai.creator,
      isPlayerWorld: false,
      displayTag: ai.displayTag || '域外道主活界',
      card: getStarMapCard(ai.world),
    });
  }
  return entries;
}

/** 渲染【诸天万界星图 + 整备入界台】 */
function renderStarMapLobby(state) {
  const entries = getStarMapEntries(state);
  const selected = entries.find((e) => e.world.id === state.selectedStarWorldId) || entries[0] || null;
  if (selected && state.selectedStarWorldId !== selected.world.id) {
    state.selectedStarWorldId = selected.world.id;
  }

  const preset = state.explorerPresets.find((p) => p.id === state.selectedPresetId) || state.explorerPresets[0];
  const customStyle = COMBAT_STYLE_BY_ID[state.customExplorerStyleId] || COMBAT_STYLES[0];
  const canEnter = Boolean(selected && selected.card.canEnter);
  const ticketYi = selected
    ? (state.entryMode === 'ranger' ? selected.world.rangerTicketValueYi : selected.world.ticketValueYi)
    : 0;

  return `
    <div class="dual-layout">
      <!-- 左栏：诸天万界星图 -->
      <div class="col-stack">
        <section class="scroll-card gold-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">诸天万界星图 · 择界分神降生</h2>
              <div class="muted">天道隐晦莫测：星图仅显各界模糊天象与陨落血碑，唯有亲身入界抽丝剥茧方知玄机！</div>
            </div>
            <span class="seal-tag gold">${entries.length} 座活界</span>
          </div>

          <div class="col-stack" style="gap:10px;">
            ${entries.map((entry) => {
              const c = entry.card;
              const isSel = selected && selected.world.id === c.id;
              return `
                <div class="star-world-card ${isSel ? 'selected' : ''}" data-star-world="${escapeHtml(c.id)}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <b style="font-family:var(--font-serif);font-size:15px;color:var(--gold-bright);">${escapeHtml(c.name)}</b>
                      <span class="seal-tag ${entry.isPlayerWorld ? 'jade' : 'azure'}">${escapeHtml(entry.displayTag)}</span>
                    </div>
                    <span class="seal-tag ${c.canEnter ? 'jade' : 'cinnabar'}">${escapeHtml(PHASE_LABEL[c.phase] || c.phase)}</span>
                  </div>

                  <div class="kv-grid cols-4" style="margin-top:8px;">
                    <div class="kv-box"><div class="k">演化仙年 / 规模</div><div class="v" style="font-size:12px;">${Math.round(c.evolvedYears / 10000)} 万年 · ${escapeHtml(c.shortTierName)}</div></div>
                    <div class="kv-box"><div class="k">准入敌修上限</div><div class="v" style="font-size:12px;">${escapeHtml(c.realmCapLabel)}</div></div>
                    <div class="kv-box"><div class="k">催熟池总值</div><div class="v" style="font-size:12px;">${fmtYi(c.prizePoolValueYi)}</div></div>
                    <div class="kv-box"><div class="k">陨落 / 血字残碑</div><div class="v" style="font-size:12px;">${c.deadCount} 陨 · ${c.stelesCount} 碑</div></div>
                  </div>

                  <div class="omen-box">
                    <span style="color:var(--violet);font-weight:700;">外部天象：</span>${escapeHtml(c.omens[0] || '灵气翻涌，云遮雾绕，难以窥见底细。')}
                  </div>

                  <div class="pill-group" style="margin-top:7px;">
                    ${(c.guardiansPreview || []).map((g) => `
                      <span class="seal-tag ${g.defeated ? 'cinnabar' : ''}">${escapeHtml(g.name)}（${escapeHtml(g.realmLabel)}${g.defeated ? '·已陨' : ''}）</span>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <!-- 右栏：分神整备入界台 -->
      <div class="col-stack">
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">分神整备 · 择令入界</h3>
            <span class="seal-tag gold">${selected ? escapeHtml(selected.card.name) : '未择界'}</span>
          </div>

          <!-- 双令选择 -->
          <div style="margin-bottom:10px;">
            <div class="muted" style="margin-bottom:5px;">① 择定入界令牌（决定此行使命与门票押金）</div>
            <div class="choice-grid-2">
              <button type="button" class="select-card ${state.entryMode === 'raider' ? 'selected' : ''}" data-entry-mode="raider">
                <span class="sc-title">破核劫令</span>
                <span class="sc-sub">可斩护界老祖、杀上界心天宫，赢了把造物主 100% 催熟池全部珍贵家当一把扫空！</span>
                <span class="muted">押金：${selected ? fmtYi(selected.world.ticketValueYi) : '-'}</span>
              </button>
              <button type="button" class="select-card ${state.entryMode === 'ranger' ? 'selected' : ''}" data-entry-mode="ranger">
                <span class="sc-title">游侠行令</span>
                <span class="sc-sub">极低门票入界摸走异界奇珍、查暗法则挂黑市卖钱，见好就收不拼命。</span>
                <span class="muted">轻门票：${selected ? fmtYi(selected.world.rangerTicketValueYi) : '-'}</span>
              </button>
            </div>
          </div>

          <!-- 分神化身选择 -->
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <span class="muted">② 择定降生分神化身（4 招打法已备妥）</span>
              <button type="button" class="tool-chip" data-exp-prep="toggle-custom">
                ${state.customExplorerOpen ? '切回预设高人' : '自创分神化身'}
              </button>
            </div>

            ${state.customExplorerOpen ? `
              <div style="background:var(--bg-inset);border:1px solid var(--border);border-radius:8px;padding:9px;">
                <input type="text" id="exp-custom-name" maxlength="12" value="${escapeHtml(state.customExplorerName)}" placeholder="输入分神名号" style="margin-bottom:7px;" />
                <div class="choice-grid-2" style="gap:5px;">
                  ${COMBAT_STYLES.map((st) => `
                    <button type="button" class="select-card ${state.customExplorerStyleId === st.id ? 'selected' : ''}" data-custom-style="${st.id}" style="padding:6px 8px;">
                      <span class="sc-title" style="font-size:12px;">${escapeHtml(st.name)}</span>
                      <span class="muted" style="font-size:10px;">${escapeHtml(st.tagline)}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div class="col-stack" style="gap:6px;">
                ${state.explorerPresets.map((p) => {
                  const st = COMBAT_STYLE_BY_ID[p.styleId] || COMBAT_STYLES[0];
                  return `
                    <button type="button" class="select-card ${state.selectedPresetId === p.id ? 'selected' : ''}" data-exp-preset="${p.id}">
                      <span class="sc-title">
                        <span>${escapeHtml(p.name)}</span>
                        <span class="seal-tag gold">${escapeHtml(st.name)}</span>
                      </span>
                      <span class="sc-sub">${escapeHtml(p.desc)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <!-- 本尊底牌（最多选 2 张） -->
          <div style="margin-bottom:12px;">
            <div class="muted" style="margin-bottom:5px;">③ 携带本尊底牌（已选 ${state.selectedTrumps.length}/2 件）</div>
            <div class="choice-grid-2" style="gap:6px;">
              ${Object.values(TRUMP_CARDS).map((tc) => {
                const picked = state.selectedTrumps.includes(tc.id);
                return `
                  <button type="button" class="select-card ${picked ? 'selected' : ''}" data-trump="${tc.id}" style="padding:7px 8px;">
                    <span class="sc-title" style="font-size:12.5px;">${picked ? '✓ ' : ''}${escapeHtml(tc.name)}</span>
                    <span class="muted" style="font-size:10.5px;">${escapeHtml(tc.desc)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <button type="button" id="btn-enter-world" class="btn-primary btn-block" ${canEnter ? '' : 'disabled'}>
            ${canEnter
              ? `分神降生「${escapeHtml(selected.card.name)}」（押金 ${fmtYi(ticketYi)}）`
              : (selected ? `此界处于「${escapeHtml(PHASE_LABEL[selected.card.phase])}」，暂不可入界` : '请先择界')}
          </button>
          ${selected && !canEnter && selected.isPlayerWorld && selected.card.phase === 'sealed'
            ? '<div class="muted" style="margin-top:6px;text-align:center;">提示：请先在「造物主视角」点「封门圆满 · 立即开界门」再降生本尊活界！</div>'
            : ''}
        </section>
      </div>
    </div>
  `;
}

/** 渲染降临者破核大捷 / 撤离 / 身陨结算大屏 */
function renderExplorerEnding(world, exp) {
  if (exp.status === 'broke_core') {
    const res = world.result;
    const bill = res?.plunderBreakdown || [];
    return `
      <section class="settlement-hero">
        <div class="card-head">
          <div>
            <h2 class="card-title" style="font-size:17px;">【破核大捷 · 掀翻界心天宫！】</h2>
            <div class="sub-text">你斩碎「${escapeHtml(world.avatarConfig.name)}」，将造物主压在「${escapeHtml(world.name)}」催熟池里的全部珍贵家当 100% 一把扫空！</div>
          </div>
          <span class="seal-tag gold">净赚 ${fmtSignedYi(exp.netProfitYi)}</span>
        </div>

        <div class="kv-grid cols-4" style="margin-bottom:10px;">
          <div class="kv-box"><div class="k">破核分赃 / 总获利</div><div class="v pos-num">${fmtYi(exp.corePoolShareYi)} / ${fmtYi(exp.rewardYi)}</div></div>
          <div class="kv-box"><div class="k">本界终局境界</div><div class="v">${escapeHtml(LOCAL_STAGES[exp.stage].name)}</div></div>
          <div class="kv-box"><div class="k">斩杀护界老祖</div><div class="v">${exp.guardiansDefeated} / 3 尊</div></div>
          <div class="kv-box"><div class="k">破除暗法则</div><div class="v">${exp.brokenLaws.length} 条反杀</div></div>
        </div>

        <div style="font-size:12.5px;font-weight:700;color:var(--gold-bright);">
          【9 项珍贵资源 100% 掠夺大账单】（催熟池总值 ${fmtYi(world.prizePoolValueYi)}）：
        </div>
        <div class="plunder-bill-grid">
          ${bill.map((item) => `
            <div class="asset-cell ${item.rare ? 'rare' : ''}">
              <div class="k">${escapeHtml(item.name)}${item.rare ? ' · 稀缺' : ''}</div>
              <div class="v pos-num">+${escapeHtml(item.formatted)}</div>
            </div>
          `).join('')}
        </div>

        ${exp.treasures.length > 0 ? `
          <div class="kv-box" style="margin-top:9px;">
            <div class="k">沿途缴获护界老祖镇山重宝</div>
            <div class="pill-group" style="margin-top:4px;">
              ${exp.treasures.map((t) => `<span class="seal-tag gold">${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        <button type="button" class="btn-primary btn-block" style="margin-top:11px;" data-exp-act="return-starmap">
          携无上重宝回归诸天星图
        </button>
      </section>
    `;
  }

  const isDead = exp.status === 'dead' || exp.status === 'annihilated';
  return `
    <section class="settlement-hero ${isDead ? 'plundered' : ''}">
      <div class="card-head">
        <div>
          <h2 class="card-title" style="color:${isDead ? 'var(--cinnabar-bright)' : 'var(--gold-bright)'};font-size:16.5px;">
            ${isDead ? '【一世身陨 · 血字刻留界碑】' : '【抽身离界 · 携宝安全返航】'}
          </h2>
          <div class="sub-text">${escapeHtml(exp.deathReason || `安全撤离「${world.name}」，过界带回奇珍与黑市收益！`)}</div>
        </div>
        <span class="seal-tag ${exp.netProfitYi >= 0 ? 'jade' : 'cinnabar'}">本局净盈亏 ${fmtSignedYi(exp.netProfitYi)}</span>
      </div>

      <div class="kv-grid cols-4" style="margin-bottom:10px;">
        <div class="kv-box"><div class="k">终局境界</div><div class="v">${escapeHtml(LOCAL_STAGES[exp.stage].name)}</div></div>
        <div class="kv-box"><div class="k">总回流收益</div><div class="v">${fmtYi(exp.rewardYi)}</div></div>
        <div class="kv-box"><div class="k">门票 + 买情报花费</div><div class="v">${fmtYi(exp.ticketPaidYi + exp.intelSpentYi)}</div></div>
        <div class="kv-box"><div class="k">识破 / 破律</div><div class="v">${exp.knownLaws.length} 识 / ${exp.brokenLaws.length} 破</div></div>
      </div>

      <button type="button" class="btn-primary btn-block" data-exp-act="return-starmap">
        重返诸天万界星图
      </button>
    </section>
  `;
}

/** 渲染降临者界内沉浸修仙主屏 */
function renderExplorerActiveRun(state) {
  const ctx = findWorldContext(state, state.playerRun.worldId);
  const world = ctx?.world;
  const exp = world?.explorers?.find((e) => e.id === state.playerRun.explorerId);
  if (!world || !exp) {
    state.playerRun = null;
    return renderStarMapLobby(state);
  }

  const finished = exp.status !== 'active';
  const actCtx = getActScriptContext(world, exp);
  const stageDef = LOCAL_STAGES[exp.stage] || LOCAL_STAGES[0];
  const xpPct = exp.stage >= LOCAL_STAGES.length - 1 ? 100 : Math.min(100, Math.round((exp.xp / Math.max(1, stageDef.needXp)) * 100));
  const hpPct = Math.max(0, Math.min(100, Math.round(exp.hpPct * 100)));
  const sectName = exp.sectIdx >= 0 ? world.sects[exp.sectIdx]?.name : '散修无宗';
  const ev = exp.currentEvent;
  const aliveGuardians = world.guardians.filter((g) => !g.defeated);
  const raceBoard = getRaceBoard(world).slice(0, 5);
  const outcomeIsBreak = Boolean(exp.lastOutcomeText && (exp.lastOutcomeText.includes('破律高光') || exp.lastOutcomeText.includes('识破暗法则') || exp.lastOutcomeText.includes('反阴老祖')));
  const outcomeIsDanger = Boolean(exp.lastOutcomeText && (exp.lastOutcomeText.includes('惨踩暗坑') || exp.lastOutcomeText.includes('异变暗律') || exp.lastOutcomeText.includes('中了')));

  const buyableIntel = world.intelMarket.filter((l) => l.sellerId !== exp.id && !exp.knownLaws.includes(l.lawId) && !l.buyers.includes(exp.id));
  const sellableLaws = exp.knownLaws.filter((lid) => !exp.postedIntelLaws.includes(lid));

  return `
    ${finished ? renderExplorerEnding(world, exp) : ''}

    <!-- 顶部幕次横幅 + 分神状态条 -->
    <section class="scroll-card gold-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">${escapeHtml(actCtx?.title || `异界历练 · ${world.name}`)}</h2>
          <div class="muted">${escapeHtml(actCtx?.atmosphere || '')}</div>
        </div>
        <div class="pill-group">
          <span class="seal-tag gold">${escapeHtml(exp.name)} · ${escapeHtml(stageDef.name)}</span>
          <span class="seal-tag azure">精力 ${exp.energyLeft} / ${world.explorerEnergyCap}</span>
          ${!finished ? '<button type="button" class="tool-chip" data-exp-act="return-starmap">暂切星图</button>' : ''}
        </div>
      </div>

      <div class="kv-grid cols-4" style="margin-bottom:8px;">
        <div class="kv-box">
          <div class="k">气血 / 寿元</div>
          <div class="v" style="color:${hpPct < 45 ? 'var(--cinnabar-bright)' : 'var(--jade)'};">${hpPct}% · ${exp.lifespan} 年</div>
          <div class="bar-track" style="height:5px;margin-top:3px;"><div class="bar-fill hp" style="width:${hpPct}%"></div></div>
        </div>
        <div class="kv-box">
          <div class="k">修为进度（${escapeHtml(sectName)}）</div>
          <div class="v">${exp.stage >= 5 ? '本界绝顶圆满' : `${exp.xp} / ${stageDef.needXp}`}</div>
          <div class="bar-track" style="height:5px;margin-top:3px;"><div class="bar-fill gold" style="width:${xpPct}%"></div></div>
        </div>
        <div class="kv-box">
          <div class="k">怀揣奇珍 / 黑市进账</div>
          <div class="v">${fmtYi(exp.lootValueYi)} · +${fmtYi(exp.intelEarnedYi)}</div>
        </div>
        <div class="kv-box">
          <div class="k">斩老祖 / 土著盟友 / 护身灯</div>
          <div class="v">${exp.guardiansDefeated}/3 · ${exp.nativeAllies} 友 · ${exp.hasReviveLamp ? '替死灯在' : '无替死'}</div>
        </div>
      </div>

      <!-- 已悟透的破律反利用高光绝招金色徽章 -->
      <div class="pill-group">
        ${exp.brokenLaws.length > 0
          ? exp.brokenLaws.map((lid) => `
              <span class="seal-tag gold" title="${escapeHtml(DARK_LAW_BY_ID[lid]?.counterDesc || '')}">
                ★ 已悟破律绝招：${escapeHtml(DARK_LAW_BY_ID[lid]?.counterName || lid)}
              </span>
            `).join('')
          : '<span class="muted">尚未悟出破律反利用绝招——留心异界事件里的异常蛛丝马迹！</span>'}
        ${exp.knownLaws.filter((id) => !exp.brokenLaws.includes(id)).map((lid) => `
          <span class="seal-tag azure">已识破待反制：${escapeHtml(DARK_LAW_BY_ID[lid]?.name || lid)}</span>
        `).join('')}
        ${exp.treasures.map((t) => `<span class="seal-tag jade">缴获重宝：${escapeHtml(t)}</span>`).join('')}
      </div>
    </section>

    <div class="dual-layout explorer-wide">
      <!-- 左主舞台：劫云警示 + 异界遭遇事件大卡 + 底部战略大动作 -->
      <div class="col-stack">
        ${exp.lastOutcomeText ? `
          <div class="outcome-banner ${outcomeIsBreak ? 'break-highlight' : outcomeIsDanger ? 'danger-outcome' : ''}">
            ${outcomeIsBreak ? '<div style="font-family:var(--font-serif);font-weight:800;color:var(--gold-bright);margin-bottom:3px;">★ 豁然开朗！勘破天道隐秘与反制玄机！</div>' : ''}
            ${escapeHtml(exp.lastOutcomeText)}
          </div>
        ` : ''}

        <!-- 遇造物主劫云预警：大红雷纹警示卡置顶 -->
        ${!finished && exp.pendingTrib ? `
          <section class="trib-alert-card">
            <div class="card-head">
              <h3 class="card-title" style="color:var(--cinnabar-bright);font-size:16px;">⚡ 九霄劫云压顶 · 造物主锁定了你！</h3>
              <span class="seal-tag cinnabar">真假难辨 · 赌命拆招</span>
            </div>
            <div class="sub-text" style="margin-bottom:10px;">
              天穹骤聚滚滚紫黑雷云直指你灵台——这究竟是造物主消耗权柄降下的灭顶紫霄真雷，还是吓唬你交出重宝的虚晃假劫云？立刻择定拆招：
            </div>
            <div class="col-stack" style="gap:7px;">
              <button type="button" class="event-choice-btn" data-trib-resp="scatter_dodge">
                <span class="ec-label">① 散宝避雷（舍财保命）</span>
                <span class="ec-hint">丢出身上 25% 奇珍替死，遇真雷毫发无伤；但若是假劫云则白白上当破财！</span>
              </button>
              <button type="button" class="event-choice-btn" data-trib-resp="sect_shelter">
                <span class="ec-label">② 躲入宗门停步（借护山大阵稳避）</span>
                <span class="ec-hint">耗费 1 点精力躲进阵内稳过真雷；若是假劫云则白耽搁一息机缘。</span>
              </button>
              <button type="button" class="event-choice-btn highlight-counter" data-trib-resp="body_temper">
                <span class="ec-label">③ 不闪不避 · 硬扛借雷淬体！（高风险高回报）</span>
                <span class="ec-hint">识破假劫云直接修为 +95 且战力 +5%；硬吃真雷不死则淬体战力暴涨 +8%，扛不住则当场化焦炭！</span>
              </button>
            </div>
          </section>
        ` : ''}

        <!-- 【中央主舞台 · 异界遭遇事件大卡】 -->
        ${!finished && !exp.pendingTrib && ev ? `
          <section class="event-stage-card">
            <div class="card-head" style="margin-bottom:4px;">
              <div>
                <h3 class="card-title" style="font-size:16.5px;">${escapeHtml(ev.title)}</h3>
                <div class="muted">身处疆域：<b>${escapeHtml(ev.regionName)}</b> · ${escapeHtml(ev.regionTerrain)}</div>
              </div>
              <span class="seal-tag ${ev.category === 'dark_counter' ? 'gold' : 'azure'}">
                ${ev.category === 'dark_counter' ? '★ 破律高光机遇' : `第 ${exp.steps + 1} 历练`}
              </span>
            </div>

            <div class="event-narrative">${escapeHtml(ev.narrative)}</div>

            <div class="event-choice-list">
              ${(ev.choices || []).map((ch, idx) => `
                <button type="button" class="event-choice-btn ${ch.tag === 'counter' ? 'highlight-counter' : ''}" data-event-choice="${escapeHtml(ch.id)}">
                  <span class="ec-label">${idx + 1}. ${escapeHtml(ch.label)}</span>
                  <span class="ec-hint">${escapeHtml(ch.hint)}</span>
                </button>
              `).join('')}
            </div>
          </section>
        ` : (!finished && !exp.pendingTrib ? `
          <section class="scroll-card gold-card">
            <div class="card-head">
              <h3 class="card-title">此世精力将尽 · 终局抉择时刻！</h3>
              <span class="seal-tag cinnabar">精力 0</span>
            </div>
            <div class="sub-text">五域历练告一段落，此刻请立刻拍板：携宝撤回诸天，或直接杀上界心天宫一决生死！</div>
          </section>
        ` : '')}

        <!-- 底部战略大动作 -->
        ${!finished ? `
          <section class="scroll-card gold-card">
            <div class="card-head">
              <h3 class="card-title">本界终局战略大动作</h3>
              <span class="seal-tag gold">界心池总值 ${fmtYi(world.prizePoolValueYi)}</span>
            </div>
            <div class="btn-grid-2">
              <button type="button" class="btn-ghost" data-exp-act="retreat" ${exp.pendingTrib ? 'disabled' : ''}>
                见好就收 · 携宝撤回诸天
              </button>
              ${exp.entryMode === 'raider' ? `
                <button type="button" class="btn-primary" id="btn-assault-core" data-exp-act="assault-core" ${exp.pendingTrib ? 'disabled' : ''}>
                  杀上界心天宫 · 强夺全部家当！
                </button>
              ` : `
                <button type="button" class="btn-jade" data-exp-act="retreat" ${exp.pendingTrib ? 'disabled' : ''}>
                  游侠收网 · 带特产与情报费撤离
                </button>
              `}
            </div>
            <div class="muted" style="margin-top:6px;">
              ${exp.entryMode === 'raider'
                ? `当前尚存 ${aliveGuardians.length}/3 位本土老祖护佑界心（先斩老祖可大幅削弱界心化身并缴获镇山重宝；冲至元婴/化神后胜率暴涨！）。`
                : '你持「游侠行令」入界，专职采特产与黑市卖情报，不可强攻界心天宫。'}
            </div>
          </section>
        ` : ''}

        <!-- 个人历练简录 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">此世历练手记</h3>
            <span class="seal-tag">${exp.log.length} 记</span>
          </div>
          <div class="log-list" style="max-height:170px;">
            ${exp.log.slice().reverse().map((line) => `<div class="log-item">${escapeHtml(line)}</div>`).join('')}
          </div>
        </section>
      </div>

      <!-- 右栏：三大本土护界老祖战略卡 + 血字残碑 & 情报黑市 + 同界竞速榜 -->
      <div class="col-stack">
        <!-- 三位本土护界老祖战略卡片 -->
        <section class="scroll-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">三大本土护界老祖（手打弈道盘斩杀）</h3>
              <div class="muted">每斩一尊可夺镇山重宝、大幅削弱界心护佑！</div>
            </div>
            <span class="seal-tag ${aliveGuardians.length === 0 ? 'jade' : 'cinnabar'}">尚存 ${aliveGuardians.length}/3</span>
          </div>

          <div class="guardian-list">
            ${world.guardians.map((g) => {
              const knownFake = exp.knownFakeSanctuaryIdx === g.idx;
              return `
                <div class="guardian-card ${g.defeated ? 'defeated' : ''} ${knownFake ? 'fake-sanctuary' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:5px;flex-wrap:wrap;">
                    <b style="font-family:var(--font-serif);color:var(--gold-bright);">${escapeHtml(g.name)}</b>
                    <div class="pill-group">
                      <span class="seal-tag gold">${escapeHtml(g.realmLabel)}</span>
                      <span class="seal-tag ${g.defeated ? 'jade' : 'cinnabar'}">${g.defeated ? '已伏诛' : '镇守中'}</span>
                    </div>
                  </div>
                  <div class="muted" style="margin-top:3px;">
                    圣地：<b>${escapeHtml(g.sanctuaryName)}</b>（${escapeHtml(g.sectName)}）· 重宝：${escapeHtml(g.treasureName)}
                  </div>
                  ${knownFake && !g.defeated ? `
                    <div class="muted" style="color:var(--gold-bright);font-weight:700;margin-top:3px;">
                      ★ 已探明此地是假圣地死局！直接杀上门可反手引爆伏阵先炸老祖 10% 血！
                    </div>
                  ` : ''}
                  ${!finished && !g.defeated ? `
                    <div class="btn-grid-2" style="margin-top:7px;">
                      <button type="button" class="btn-ghost" style="font-size:11.5px;padding:6px 8px;" data-assault-guardian="${g.idx}:scout" ${exp.pendingTrib || exp.energyLeft < 2 ? 'disabled' : ''}>
                        耗 2 精力先探虚实再杀上门
                      </button>
                      <button type="button" class="btn-danger" style="font-size:11.5px;padding:6px 8px;" data-assault-guardian="${g.idx}:direct" ${exp.pendingTrib || exp.energyLeft <= 0 ? 'disabled' : ''}>
                        直接杀上门斩老祖！
                      </button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <!-- 界门血字残碑 & 情报黑市 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">界门血字残碑 & 暗市情报</h3>
            <span class="seal-tag azure">${world.steles.length} 碑 · ${world.intelMarket.length} 密</span>
          </div>

          ${world.steles.length > 0 ? `
            <div class="log-list" style="max-height:130px;margin-bottom:8px;">
              ${world.steles.slice().reverse().map((s) => `
                <div class="log-item dark"><b>[${escapeHtml(s.explorerName)}]</b> ${escapeHtml(s.clue)}</div>
              `).join('')}
            </div>
          ` : '<div class="muted" style="margin-bottom:8px;">界门前尚无先驱惨死留碑，须凭自身眼力在事件中细察异象。</div>'}

          ${!finished ? `
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${buyableIntel.length > 0 ? `
                <div class="muted">暗市待购秘闻（花小钱直接识破暗法则）：</div>
                ${buyableIntel.map((l) => `
                  <button type="button" class="select-card" data-buy-intel="${escapeHtml(l.id)}" style="padding:7px 9px;">
                    <span class="sc-title" style="font-size:12.5px;">
                      <span>收购「${escapeHtml(l.sellerName)}」密卷</span>
                      <span class="seal-tag gold">${fmtYi(l.priceYi)}</span>
                    </span>
                    <span class="muted">购入立即可识破一条本界隐藏暗法则（卖家实收九成）</span>
                  </button>
                `).join('')}
              ` : '<div class="muted">暗市暂无你未识破的新情报可买。</div>'}

              ${sellableLaws.length > 0 ? `
                <div class="muted" style="margin-top:4px;">将你已识破的暗法则挂上黑市卖给后来者：</div>
                <div class="pill-group">
                  ${sellableLaws.map((lid) => `
                    <button type="button" class="tool-chip" data-sell-intel="${escapeHtml(lid)}">
                      挂卖「${escapeHtml(DARK_LAW_BY_ID[lid]?.name || lid)}」情报
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : ''}
        </section>

        <!-- 同界竞速榜 -->
        ${raceBoard.length > 0 ? `
          <section class="scroll-card">
            <div class="card-head">
              <h3 class="card-title">本界诸天豪杰竞速</h3>
              <span class="seal-tag">${world.explorers.length} 人同行</span>
            </div>
            <div class="col-stack" style="gap:5px;">
              ${raceBoard.map((r, idx) => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;background:var(--bg-inset);padding:6px 8px;border-radius:6px;">
                  <span><b>#${idx + 1} ${escapeHtml(r.name)}</b>（${escapeHtml(r.stageName)}）</span>
                  <span class="muted">斩 ${r.guardiansDefeated} 老祖 · 破 ${r.brokenLawsCount} 律 · ${escapeHtml(EXPLORER_STATUS_LABEL[r.status] || r.status)}</span>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    </div>
  `;
}

export function renderExplorerView(state) {
  return state.playerRun ? renderExplorerActiveRun(state) : renderStarMapLobby(state);
}

export function bindExplorerEvents(container, state, commit) {
  // === 诸天星图大厅事件 ===
  container.querySelectorAll('[data-star-world]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedStarWorldId = el.getAttribute('data-star-world');
      commit();
    });
  });

  container.querySelectorAll('[data-entry-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.entryMode = btn.getAttribute('data-entry-mode');
      commit();
    });
  });

  container.querySelector('[data-exp-prep="toggle-custom"]')?.addEventListener('click', () => {
    state.customExplorerOpen = !state.customExplorerOpen;
    commit();
  });

  container.querySelector('#exp-custom-name')?.addEventListener('input', (e) => {
    state.customExplorerName = e.target.value;
  });

  container.querySelectorAll('[data-custom-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customExplorerStyleId = btn.getAttribute('data-custom-style');
      commit();
    });
  });

  container.querySelectorAll('[data-exp-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedPresetId = btn.getAttribute('data-exp-preset');
      const p = state.explorerPresets.find((x) => x.id === state.selectedPresetId);
      if (p?.trumps) state.selectedTrumps = [...p.trumps];
      commit();
    });
  });

  container.querySelectorAll('[data-trump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-trump');
      const list = [...state.selectedTrumps];
      const idx = list.indexOf(id);
      if (idx >= 0) list.splice(idx, 1);
      else if (list.length < 2) list.push(id);
      else {
        list.shift();
        list.push(id);
      }
      state.selectedTrumps = list;
      commit();
    });
  });

  container.querySelector('#btn-enter-world')?.addEventListener('click', () => {
    const ctx = findWorldContext(state, state.selectedStarWorldId);
    if (!ctx) {
      showToast('请先择定一方活世界', 'danger');
      return;
    }
    const preset = state.explorerPresets.find((p) => p.id === state.selectedPresetId) || state.explorerPresets[0];
    const customStyle = COMBAT_STYLE_BY_ID[state.customExplorerStyleId] || COMBAT_STYLES[0];
    const spec = state.customExplorerOpen
      ? {
          id: `player_${Date.now()}`,
          name: (state.customExplorerName || '问道分神').trim().slice(0, 12),
          archetype: state.entryMode === 'ranger' ? 'ranger_broker' : 'detective_raider',
          entryMode: state.entryMode,
          styleId: customStyle.id,
          slots: [...customStyle.defaultSlots],
          trumps: [...state.selectedTrumps],
          intelligence: 0.82,
        }
      : {
          id: `player_${Date.now()}`,
          name: preset.name,
          archetype: preset.archetype,
          entryMode: state.entryMode,
          styleId: preset.styleId,
          slots: [...preset.slots],
          trumps: [...state.selectedTrumps],
          intelligence: preset.intelligence,
        };

    const res = enterWorld(ctx.world, spec);
    if (!res.ok) {
      showToast(res.reason || '入界失败', 'danger');
      return;
    }
    state.playerRun = { worldId: ctx.world.id, explorerId: res.explorer.id };
    showToast(`分神已降生「${ctx.world.name}」！异界大戏就此开演！`);
    commit();
  });

  // === 界内游玩主屏事件 ===
  if (!state.playerRun) return;
  const ctx = findWorldContext(state, state.playerRun.worldId);
  if (!ctx) return;
  const { world, creator } = ctx;
  const expId = state.playerRun.explorerId;

  container.querySelectorAll('[data-exp-act="return-starmap"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.playerRun = null;
      commit();
    });
  });

  container.querySelectorAll('[data-trib-resp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const resp = btn.getAttribute('data-trib-resp');
      const res = resolveTribulation(world, expId, resp);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(res.killed ? '未能扛住紫霄真雷，化作焦炭！' : '天劫拆招已定！', res.killed ? 'danger' : 'normal');
      commit();
    });
  });

  container.querySelectorAll('[data-event-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choiceId = btn.getAttribute('data-event-choice');
      const res = resolveExplorerEvent(world, creator, expId, choiceId);
      if (!res.ok) {
        showToast(res.reason, 'danger');
        return;
      }
      if (res.died) showToast('异界遇险，此世分神已陨！', 'danger');
      commit();
    });
  });

  container.querySelectorAll('[data-assault-guardian]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idxStr, mode] = btn.getAttribute('data-assault-guardian').split(':');
      const scoutFirst = mode === 'scout';
      const prep = prepareGuardianAssaultBattle(world, expId, Number(idxStr), scoutFirst);
      if (!prep.ok) {
        showToast(prep.reason, 'danger');
        return;
      }
      openYidaoModal({
        title: prep.title,
        subtitle: prep.subtitle,
        sessionConfig: prep.sessionConfig,
        onFinish: (fightRes) => {
          const out = commitGuardianAssaultBattle(world, prep, fightRes);
          if (out.winner === 'A') {
            showToast(`斩杀护界老祖「${out.guardian.name}」，夺得镇山重宝「${out.guardian.treasureName}」！`);
          } else {
            showToast(`力战不敌「${out.guardian.name}」，含恨陨落留碑！`, 'danger');
          }
          commit();
        },
      });
    });
  });

  container.querySelector('[data-exp-act="assault-core"]')?.addEventListener('click', () => {
    const prep = prepareCoreAssaultBattle(world, creator, expId);
    if (!prep.ok) {
      showToast(prep.reason, 'danger');
      return;
    }
    openYidaoModal({
      title: prep.title,
      subtitle: prep.subtitle,
      sessionConfig: prep.sessionConfig,
      onFinish: (fightRes) => {
        const out = commitCoreAssaultBattle(world, creator, prep, fightRes);
        if (out.winner === 'A') {
          showToast('破核大捷！界心天宫崩碎，全部珍贵家当 100% 尽入囊中！');
        } else {
          showToast('界心天宫功败垂成，血字刻留界碑！', 'danger');
        }
        commit();
      },
    });
  });

  container.querySelectorAll('[data-exp-act="retreat"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: '见好就收 · 携宝撤回诸天',
        body: '立刻收手突围出界，保留怀揣奇珍（扣除一成五过界折损）与黑市情报收入，是否确认撤离？',
        confirmText: '立刻携宝撤离',
        onConfirm: () => {
          const res = stepExplorer(world, creator, expId, { type: 'extract_retreat' });
          if (!res.ok) showToast(res.reason, 'danger');
          else showToast(res.retreatIntercepted ? '撤离途中遭巡界截击，丢宝保命！' : '已安全撤回诸天！', res.retreatIntercepted ? 'danger' : 'normal');
          commit();
        },
      });
    });
  });

  container.querySelectorAll('[data-buy-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.getAttribute('data-buy-intel');
      const res = buyIntelListing(world, expId, lid);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(`购密成功！已识破「${DARK_LAW_BY_ID[res.lawId]?.name || res.lawId}」！`);
      commit();
    });
  });

  container.querySelectorAll('[data-sell-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lawId = btn.getAttribute('data-sell-intel');
      const res = postIntelListing(world, expId, lawId);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(`已将「${DARK_LAW_BY_ID[lawId]?.name}」秘闻挂上黑市，坐等后来者买单！`);
      commit();
    });
  });
}
