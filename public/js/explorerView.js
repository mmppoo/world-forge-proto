/**
 * 视图二：【降临者 · 诸天万界星图】（explorerView.js）
 * 涵盖：诸天万界星图（自造活界严格隐藏暗法则 + 2 座 AI 造物主活界）、分神化身与双令/底牌整备、
 * 3 幕异界修仙剧本（含三宗、残碑黑市买卖、劫云三选一拆招、反利用暗法则高光绝招、侦查防局中局、
 * 手打弈道盘破阵/破核、撤退与实时竞速榜）。
 */
import { DARK_LAW_BY_ID, LAW_BY_ID, LAWS } from '../../src/engine/laws.js';
import {
  LOCAL_STAGES,
  TRUMP_CARDS,
  advanceClock,
  buyIntelListing,
  commitCoreAssaultBattle,
  commitNodeAssaultBattle,
  enterWorld,
  getActScriptContext,
  getRaceBoard,
  getStarMapCard,
  postIntelListing,
  prepareCoreAssaultBattle,
  prepareNodeAssaultBattle,
  resolveTribulation,
  stepExplorer,
} from '../../src/engine/worldSim.js';
import {
  EXPLORER_STATUS_LABEL,
  PHASE_LABEL,
  buildPresetAiWorlds,
  escapeHtml,
  findWorldContext,
  fmtSignedYi,
  fmtYi,
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

function getStarWorldsList(state) {
  const list = [];
  if (state.activeWorld && state.activeWorld.phase !== 'extracted' && state.activeWorld.phase !== 'plundered') {
    list.push({
      world: state.activeWorld,
      creator: state.creator,
      isPlayerWorld: true,
      tag: '造物主亲造活界',
    });
  }
  for (const ai of state.aiWorlds) {
    list.push({
      world: ai.world,
      creator: ai.creator,
      isPlayerWorld: false,
      tag: ai.displayTag || '域外道主',
    });
  }
  return list;
}

function renderStarMapLobby(state) {
  const worlds = getStarWorldsList(state);
  if (!state.selectedStarWorldId || !worlds.some((w) => w.world.id === state.selectedStarWorldId)) {
    state.selectedStarWorldId = worlds[0]?.world.id || null;
  }
  const pickedWrap = worlds.find((w) => w.world.id === state.selectedStarWorldId) || worlds[0];
  const pickedCard = pickedWrap ? getStarMapCard(pickedWrap.world) : null;
  const preset = state.explorerPresets.find((p) => p.id === state.selectedPresetId) || state.explorerPresets[0];

  return `
    <div class="dual-layout">
      <div class="col-primary">
        <!-- 万界星图列表 -->
        <section class="scroll-card highlight">
          <div class="card-head">
            <h3 class="card-title">诸天万界星图（暗法则隐匿 · 唯见天象异闻）</h3>
            <button type="button" class="tool-chip" data-exp-act="refresh-ai-worlds">刷新异界星图</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${worlds.map((wrap) => {
              const c = getStarMapCard(wrap.world);
              const selected = wrap.world.id === state.selectedStarWorldId;
              return `
                <div class="star-world-card ${selected ? 'selected' : ''}" data-star-world="${c.id}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <b style="font-family:var(--font-serif);font-size:15px;color:var(--gold-bright);">${escapeHtml(c.name)}</b>
                      <span class="seal-tag ${wrap.isPlayerWorld ? 'gold' : 'azure'}">${escapeHtml(wrap.tag)}</span>
                      <span class="seal-tag">${escapeHtml(c.tierName)}</span>
                    </div>
                    <span class="seal-tag ${c.canEnter ? 'jade' : 'cinnabar'}">
                      ${c.canEnter ? '界门洞开·可降生' : escapeHtml(PHASE_LABEL[c.phase] || c.phase)}
                    </span>
                  </div>
                  <div class="sub-text" style="font-family:var(--font-kai);color:var(--text-main);">
                    「异象观测」${escapeHtml(c.omens[0] || '灵气沉寂，未见异动')}
                  </div>
                  <div class="pill-group">
                    <span class="seal-tag">演化 ${c.evolvedYears.toLocaleString()} 仙年</span>
                    <span class="seal-tag">准入 ${escapeHtml(c.realmCapLabel)}</span>
                    <span class="seal-tag gold">催熟池 ${fmtYi(c.prizePoolValueYi)}</span>
                    <span class="seal-tag cinnabar">已陨落 ${c.deadCount} 人 · 残碑 ${c.stelesCount}</span>
                    <span class="seal-tag azure">黄金窗 ${escapeHtml(c.goldenWindow)} · 余 ${c.remainingHours}h</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <!-- 选参与者角色 + 自定义新建 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">一、择分神降生化身</h3>
            <button type="button" class="tool-chip" data-exp-act="toggle-new-preset">
              ${state.customExplorerOpen ? '收起新建' : '+ 自创分神化身'}
            </button>
          </div>
          ${state.customExplorerOpen ? `
            <div style="background:var(--bg-inset);border:1px solid var(--gold);border-radius:7px;padding:9px;margin-bottom:9px;display:flex;flex-direction:column;gap:7px;">
              <input type="text" id="new-exp-name" value="${escapeHtml(state.customExplorerName)}" maxlength="12" placeholder="输入分神道号" />
              <div class="pill-group">
                ${LAWS.map((l) => `
                  <button type="button" class="pill-btn ${state.customExplorerLaw === l.id ? 'selected' : ''}" data-new-exp-law="${l.id}">
                    ${escapeHtml(l.name)}
                  </button>
                `).join('')}
              </div>
              <button type="button" class="btn-jade" data-exp-act="save-new-preset">录入此分神化身</button>
            </div>
          ` : ''}
          <div class="choice-grid-3">
            ${state.explorerPresets.map((p) => `
              <button type="button" class="choice-card ${state.selectedPresetId === p.id ? 'selected' : ''}" data-exp-preset="${p.id}">
                <div class="c-title">
                  <span>${escapeHtml(p.name)}</span>
                  <span class="seal-tag jade">${escapeHtml(LAW_BY_ID[p.main]?.name || p.main)}</span>
                </div>
                <div class="c-meta">${escapeHtml(p.title)}</div>
                <div class="c-desc">${escapeHtml(p.desc)}</div>
              </button>
            `).join('')}
          </div>
        </section>

        <!-- 身份双令 + 携带本尊底牌 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">二、择入界双令与本尊底牌（至多 2 张）</h3>
            <span class="seal-tag gold">已携 ${state.selectedTrumps.length}/2</span>
          </div>
          <div class="choice-grid" style="margin-bottom:10px;">
            <button type="button" class="choice-card ${state.entryMode === 'raider' ? 'selected' : ''}" data-entry-mode="raider">
              <div class="c-title">
                <span>破核劫令</span>
                <span class="seal-tag cinnabar">${pickedCard ? fmtYi(pickedCard.ticketValueYi) : '--'}</span>
              </div>
              <div class="c-desc">重押金搏命，可强拆外围阵眼并攻打世界核心，独吞或瓜分 100% 催熟池！</div>
            </button>
            <button type="button" class="choice-card ${state.entryMode === 'ranger' ? 'selected' : ''}" data-entry-mode="ranger">
              <div class="c-title">
                <span>游侠行令</span>
                <span class="seal-tag jade">${pickedWrap ? fmtYi(pickedWrap.world.rangerTicketValueYi) : '--'}</span>
              </div>
              <div class="c-desc">轻门票入场（不可攻核），专攻探查暗法则挂黑市售密、采自然灵宝后全身而退。</div>
            </button>
          </div>
          <div class="choice-grid">
            ${Object.values(TRUMP_CARDS).map((tc) => {
              const sel = state.selectedTrumps.includes(tc.id);
              return `
                <button type="button" class="choice-card ${sel ? 'selected' : ''}" data-trump="${tc.id}">
                  <div class="c-title"><span>${escapeHtml(tc.name)}</span></div>
                  <div class="c-desc">${escapeHtml(tc.desc)}</div>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <!-- 右侧：降生摘要 -->
      <div class="col-side">
        <section class="scroll-card highlight">
          <div class="card-head">
            <h3 class="card-title">分神降生契书</h3>
            <span class="seal-tag gold">${pickedCard ? escapeHtml(pickedCard.name) : '未选世界'}</span>
          </div>
          ${pickedCard ? `
            <div class="kv-grid">
              <div class="kv-box"><div class="k">所择化身</div><div class="v">${escapeHtml(preset.name)}</div></div>
              <div class="kv-box"><div class="k">本命法则</div><div class="v">${escapeHtml(LAW_BY_ID[preset.main]?.name || '')}</div></div>
              <div class="kv-box"><div class="k">入界押金</div><div class="v">${fmtYi(state.entryMode === 'ranger' ? pickedWrap.world.rangerTicketValueYi : pickedCard.ticketValueYi)}</div></div>
              <div class="kv-box"><div class="k">可争催熟池</div><div class="v" style="color:var(--jade);">${state.entryMode === 'ranger' ? '自然特产+黑市' : fmtYi(pickedCard.prizePoolValueYi)}</div></div>
            </div>
            <div class="muted" style="margin:8px 0;">
              已读残碑 ${pickedCard.stelesCount} 座 · 黑市挂单 ${pickedCard.intelListings} 条 · 破阵 ${pickedCard.nodesBroken}/3。
              ${!pickedCard.canEnter && pickedWrap.isPlayerWorld && pickedCard.phase === 'genesis'
                ? '（你自造的世界仍在创世期，可先点下方按钮直接开启界门，或回造物主视图落完三道天启！）'
                : ''}
            </div>
            ${!pickedCard.canEnter && pickedWrap.isPlayerWorld && pickedCard.phase === 'genesis' ? `
              <button type="button" class="btn-gold btn-block" style="margin-bottom:7px;" data-exp-act="quick-open-own">一键推完创世 · 开启此界门</button>
            ` : ''}
            <button type="button" id="btn-enter-world" class="btn-primary btn-block" ${pickedCard.canEnter ? '' : 'disabled'} data-exp-act="enter-selected">
              ${pickedCard.canEnter ? '交押金 · 分神降生此界！' : '该世界当前不可进入'}
            </button>
          ` : '<div class="muted">请先选择一座诸天世界。</div>'}
        </section>
      </div>
    </div>
  `;
}

function renderActiveExplorerRun(state, ctx, exp) {
  const { world } = ctx;
  const actCtx = getActScriptContext(world, exp);
  const stageInfo = LOCAL_STAGES[exp.stage] || LOCAL_STAGES[0];
  const nextNeed = stageInfo.needXp;
  const energyPct = Math.round((exp.energyLeft / Math.max(1, world.explorerEnergyCap)) * 100);
  const hpPct = Math.max(0, Math.min(100, Math.round(exp.hpPct * 100)));
  const aliveNodes = world.nodes.filter((n) => !n.destroyed);
  const race = getRaceBoard(world);
  const buyableIntel = world.intelMarket.filter((l) => l.sellerId !== exp.id && !exp.knownLaws.includes(l.lawId) && !l.buyers.includes(exp.id));
  const sellableLaws = exp.knownLaws.filter((id) => !exp.postedIntelLaws.includes(id));
  const unbrokenKnown = exp.knownLaws.filter((id) => !exp.brokenLaws.includes(id));
  const isFinished = !['active', 'staged_at_core'].includes(exp.status);
  const isStaged = exp.status === 'staged_at_core';

  // 结算大卡
  let endCard = '';
  if (isFinished) {
    const won = exp.status === 'broke_core' || (exp.status === 'retreated' && exp.netProfitYi >= 0);
    endCard = `
      <section class="scroll-card ${won ? 'jade-card' : 'danger-card'}">
        <div class="card-head">
          <h3 class="card-title">${escapeHtml(EXPLORER_STATUS_LABEL[exp.status] || exp.status)}</h3>
          <span class="seal-tag ${won ? 'jade' : 'cinnabar'}">净盈亏 ${fmtSignedYi(exp.netProfitYi)}</span>
        </div>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">总计实得</div><div class="v" style="color:var(--jade);">${fmtYi(exp.rewardYi)}</div></div>
          <div class="kv-box"><div class="k">门票+情报支出</div><div class="v">${fmtYi(exp.ticketPaidYi + exp.intelSpentYi)}</div></div>
          <div class="kv-box"><div class="k">破阵 / 破暗律</div><div class="v">${exp.nodesDestroyed} 阵 / ${exp.brokenLaws.length} 律</div></div>
          <div class="kv-box"><div class="k">黑市卖情报实赚</div><div class="v">${fmtYi(exp.intelEarnedYi)}</div></div>
        </div>
        ${exp.deathReason ? `<div class="log-item danger" style="margin-top:8px;">死因留碑：${escapeHtml(exp.deathReason)}</div>` : ''}
        <button type="button" class="btn-primary btn-block" style="margin-top:10px;" data-exp-act="leave-run">返回诸天万界星图</button>
      </section>
    `;
  } else if (isStaged) {
    endCard = `
      <section class="scroll-card highlight">
        <div class="card-head">
          <h3 class="card-title">兵临核心 · 静候黄金决战窗</h3>
          <span class="seal-tag gold">当前 ${world.clockHour}h · 开窗 ${world.goldenWindowStart}h</span>
        </div>
        <div class="sub-text" style="margin-bottom:9px;">
          你已杀至世界核心之外，但当前正值「天道眠盾」护持时段。你可以推进现实钟直抵黄金决战窗，立刻与守界化身展开终极破核弈道盘！
        </div>
        <button type="button" class="btn-primary btn-block" data-exp-act="jump-golden-and-fight">快进至黄金决战窗 · 立刻开打核心！</button>
      </section>
    `;
  }

  // 造物主预警劫云三选一赌命卡
  const tribCard = !isFinished && exp.pendingTrib ? `
    <section class="trib-banner" id="trib-warning-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <b style="font-family:var(--font-serif);font-size:15px;color:var(--gold-bright);">九霄紫黑劫云压顶 · 造物主天劫预警！</b>
        <span class="seal-tag violet">真假难辨 · 必须拆招</span>
      </div>
      <div class="sub-text">造物主已聚起劫云锁定你的气息——这既可能是致命紫霄真劫，也可能是吓唬你的虚晃假劫云！择一法拆招：</div>
      <div class="choice-grid-3">
        <button type="button" class="choice-card" data-trib-resp="scatter_dodge">
          <div class="c-title"><span>散宝避雷</span><span class="seal-tag gold">弃25%特产</span></div>
          <div class="c-desc">安然避过真雷不掉血；若是假劫云则白散财宝。</div>
        </button>
        <button type="button" class="choice-card" data-trib-resp="sect_shelter">
          <div class="c-title"><span>宗门停步</span><span class="seal-tag azure">耗1精力</span></div>
          <div class="c-desc">躲入护山大阵硬熬过真劫；若是假劫云则中缓兵计。</div>
        </button>
        <button type="button" class="choice-card" data-trib-resp="body_temper">
          <div class="c-title"><span>硬扛借雷淬体</span><span class="seal-tag cinnabar">赌命高回报</span></div>
          <div class="c-desc">若是假劫白嫖 +95 修为 +5% 战力；真劫扛住则 +8% 战力，扛不住当场陨落！</div>
        </button>
      </div>
    </section>
  ` : '';

  return `
    <div class="dual-layout">
      <div class="col-primary">
        ${endCard}

        <!-- 顶部三幕剧本横幅 -->
        <section class="act-banner">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
            <h3 class="act-title">${escapeHtml(actCtx.title)} · 【${escapeHtml(world.name)}】</h3>
            <div style="display:flex;gap:5px;align-items:center;">
              <span class="seal-tag ${exp.entryMode === 'ranger' ? 'jade' : 'cinnabar'}">${exp.entryMode === 'ranger' ? '游侠行令' : '破核劫令'}</span>
              <button type="button" class="tool-chip" data-exp-act="leave-run">切回星图</button>
            </div>
          </div>
          <p class="act-atmo">${escapeHtml(actCtx.atmosphere)}</p>
          ${actCtx.hints.map((h) => `<div class="act-hint">· ${escapeHtml(h)}</div>`).join('')}
        </section>

        <!-- 分神状态条 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">${escapeHtml(exp.name)} · ${escapeHtml(stageInfo.name)}（${escapeHtml(LAW_BY_ID[exp.main]?.name || '')}）</h3>
            <span class="seal-tag gold">精力 ${exp.energyLeft}/${world.explorerEnergyCap}</span>
          </div>
          <div class="bar-track" style="height:8px;margin-bottom:8px;">
            <div class="bar-fill gold" style="width:${energyPct}%"></div>
          </div>
          <div class="kv-grid cols-4">
            <div class="kv-box"><div class="k">分神气血</div><div class="v" style="color:${hpPct < 45 ? 'var(--cinnabar-bright)' : 'var(--jade)'};">${hpPct}%</div></div>
            <div class="kv-box"><div class="k">本界寿元</div><div class="v">${exp.lifespan} 年</div></div>
            <div class="kv-box"><div class="k">修为进度</div><div class="v">${exp.xp}/${nextNeed >= 9999 ? '圆满' : nextNeed}</div></div>
            <div class="kv-box"><div class="k">怀揣特产+情报</div><div class="v" style="color:var(--gold-bright);">${fmtYi(exp.lootValueYi + exp.intelEarnedYi)}</div></div>
          </div>
          <div class="pill-group" style="margin-top:8px;">
            <span class="seal-tag">${exp.sectIdx >= 0 ? `宗门：${escapeHtml(world.sects[exp.sectIdx].name)}` : '尚未拜宗'}</span>
            ${exp.hasReviveLamp ? '<span class="seal-tag jade">替死灯未燃</span>' : ''}
            ${exp.hasMingtong ? '<span class="seal-tag azure">破律明瞳</span>' : ''}
            ${exp.hasSwordEmbryo ? '<span class="seal-tag gold">本命剑胚+10%</span>' : ''}
            ${exp.hasCloak ? '<span class="seal-tag violet">敛息斗篷</span>' : ''}
            ${exp.baitCount > 0 ? `<span class="seal-tag cinnabar">诱饵古宝×${exp.baitCount}</span>` : ''}
            ${exp.nativeAllies > 0 ? `<span class="seal-tag jade">土著盟友×${exp.nativeAllies}</span>` : ''}
          </div>
          ${exp.brokenLaws.length > 0 ? `
            <div style="margin-top:8px;padding-top:7px;border-top:1px solid var(--border-dim);">
              <div class="muted" style="margin-bottom:4px;">已悟透【破律高光反利用绝招】：</div>
              <div class="pill-group">
                ${exp.brokenLaws.map((id) => `<span class="seal-tag gold">★ ${escapeHtml(DARK_LAW_BY_ID[id]?.counterName || id)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </section>

        ${tribCard}

        <!-- 清晰古风行动区 -->
        ${!isFinished && !isStaged && !exp.pendingTrib ? `
          <!-- 第一幕三宗招徒 -->
          ${exp.sectIdx === -1 ? `
            <section class="scroll-card highlight">
              <div class="card-head">
                <h3 class="card-title">入境机缘 · 拜入本土三宗</h3>
                <span class="seal-tag azure">三选一</span>
              </div>
              <div class="choice-grid-3">
                ${world.sects.map((s) => `
                  <button type="button" class="choice-card" data-exp-join="${s.idx}">
                    <div class="c-title"><span>${escapeHtml(s.name)}</span></div>
                    <div class="c-meta">${escapeHtml(s.rank)} · 修为×${s.xpBonus}</div>
                    <div class="c-desc">${escapeHtml(s.desc)}</div>
                  </button>
                `).join('')}
              </div>
            </section>
          ` : ''}

          <!-- 日常修仙与探律行动 -->
          <section class="scroll-card">
            <div class="card-head">
              <h3 class="card-title">异界修仙与暗律查探</h3>
              <span class="seal-tag">${exp.knownLaws.length > 0 ? `已识破 ${exp.knownLaws.length} 律 · 已破 ${exp.brokenLaws.length} 律` : '暗法则未明'}</span>
            </div>
            <div class="btn-grid-2" style="margin-bottom:8px;">
              <button type="button" class="${unbrokenKnown.length > 0 ? 'btn-primary' : 'btn-gold'}" data-exp-step="read_clues">
                ${unbrokenKnown.length > 0 ? `破除「${escapeHtml(DARK_LAW_BY_ID[unbrokenKnown[0]].name)}」悟绝招！` : '探查残碑与异象（查暗律）'}
              </button>
              <button type="button" class="btn-jade" data-exp-step="heal_pill">
                ${exp.brokenLaws.includes('ni_dan_du') ? '辟谷食气调息（免疫丹毒）' : '服丹疗伤调息'}
              </button>
              <button type="button" data-exp-step="cultivate_steady">稳健闭关冲境（省寿元）</button>
              <button type="button" data-exp-step="cultivate_hard">闭死关猛冲（高修为·耗寿）</button>
            </div>

            <div style="background:var(--bg-inset);border:1px solid var(--border-dim);border-radius:7px;padding:9px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <b style="font-size:12.5px;color:var(--gold-bright);">游历山河与采灵宝</b>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${state.explorerOptions.takeBait ? 'selected' : ''}" style="padding:3px 8px;font-size:11px;" data-exp-toggle="takeBait">
                    见古宝必夺
                  </button>
                  <button type="button" class="pill-btn ${state.explorerOptions.killNative ? 'selected' : ''}" style="padding:3px 8px;font-size:11px;" data-exp-toggle="killNative">
                    ${state.explorerOptions.killNative ? '劫杀土著夺财' : '止杀论道结盟'}
                  </button>
                </div>
              </div>
              <button type="button" class="btn-gold btn-block" data-exp-step="explore">出发游历探宝（采自然特产 + 撞破异象）</button>
            </div>
          </section>

          <!-- 第三幕：破阵眼 + 破核总攻 + 见好就收撤离 -->
          <section class="scroll-card highlight">
            <div class="card-head">
              <h3 class="card-title">破阵竞速与界心总攻（手打弈道盘！）</h3>
              <button type="button" class="pill-btn ${state.explorerOptions.scoutFirst ? 'selected' : ''}" style="padding:3px 8px;font-size:11px;" data-exp-toggle="scoutFirst">
                耗 1 精力先侦查（防局中局死匣）
              </button>
            </div>
            <div class="node-grid" style="margin-bottom:9px;">
              ${world.nodes.map((n) => `
                <div class="node-card ${n.destroyed ? 'broken' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="font-size:12px;">${escapeHtml(n.name)}</b>
                    <span class="seal-tag ${n.destroyed ? 'jade' : 'cinnabar'}">${n.destroyed ? '已破' : escapeHtml(LAW_BY_ID[n.law]?.name || '')}</span>
                  </div>
                  <button type="button" class="${n.destroyed ? 'btn-ghost' : 'btn-gold'}" style="margin-top:4px;"
                    ${n.destroyed ? 'disabled' : ''} data-assault-node="${n.idx}">
                    ${n.destroyed ? '阵眼已碎' : '手打破此阵眼'}
                  </button>
                </div>
              `).join('')}
            </div>

            <div class="btn-grid-2">
              <button type="button" class="btn-danger" data-exp-act="assault-core" ${exp.entryMode === 'ranger' ? 'disabled' : ''}>
                ${exp.entryMode === 'ranger'
                  ? '游侠行令不可攻核'
                  : world.sleepShieldActive
                    ? `兵临核心候窗（余${aliveNodes.length}阵）`
                    : `破核总攻！（夺 ${fmtYi(world.prizePoolValueYi)}）`}
              </button>
              <button type="button" class="btn-jade" data-exp-act="retreat">
                见好就收 · 携宝撤离（15%折损）
              </button>
            </div>
          </section>
        ` : ''}
      </div>

      <!-- 右侧：界门残碑与情报黑市 + 竞速榜 + 游历实录 -->
      <div class="col-side">
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">界门残碑 & 情报黑市</h3>
            <span class="seal-tag violet">碑 ${world.steles.length} · 挂单 ${world.intelMarket.length}</span>
          </div>

          ${!isFinished && sellableLaws.length > 0 ? `
            <div style="margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid var(--border-dim);">
              <div class="muted" style="margin-bottom:4px;">挂牌出售已识破暗法则（后来者购买你得 90%）：</div>
              <div class="pill-group">
                ${sellableLaws.map((lawId) => `
                  <button type="button" class="btn-jade" style="padding:4px 8px;font-size:11.5px;" data-post-intel="${lawId}">
                    挂卖「${escapeHtml(DARK_LAW_BY_ID[lawId]?.name || lawId)}」
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${!isFinished && buyableIntel.length > 0 ? `
            <div style="margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid var(--border-dim);">
              <div class="muted" style="margin-bottom:4px;">黑市可购情报（真金白银避暗坑）：</div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${buyableIntel.map((l) => `
                  <button type="button" class="choice-card" data-buy-intel="${l.id}">
                    <div class="c-title">
                      <span>${escapeHtml(l.sellerName)} 兜售暗律密闻</span>
                      <span class="seal-tag gold">${fmtYi(l.priceYi)}</span>
                    </div>
                    <div class="c-desc">点击立刻购密识破该暗法则（已有 ${l.buyers.length} 人购得）</div>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="muted" style="margin-bottom:4px;">前人残碑血字线索：</div>
          <div class="log-list" style="max-height:140px;">
            ${world.steles.length === 0
              ? '<div class="muted">界门外尚未立碑，你是此界最早的探路者之一。</div>'
              : [...world.steles].reverse().map((s) => `<div class="log-item dark">${escapeHtml(s.clue)}</div>`).join('')}
          </div>
        </section>

        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">多人破阵竞速榜</h3>
            <span class="seal-tag gold">先锋魂印 ×${world.pioneerSoulSeals}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${race.map((r) => `
              <div class="race-row ${r.id === exp.id ? 'me' : ''}">
                <div>
                  <b>${escapeHtml(r.name)}${r.id === exp.id ? '（你）' : ''}</b>
                  <div class="muted">${escapeHtml(r.stageName)} · 破${r.nodesDestroyed}阵 · 破${r.brokenLawsCount}律</div>
                </div>
                <span class="seal-tag">${escapeHtml(EXPLORER_STATUS_LABEL[r.status] || r.status)}</span>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">异界分神实录</h3>
            <span class="seal-tag">${exp.log.length} 条</span>
          </div>
          <div class="log-list">
            ${[...exp.log].reverse().map((line) => `
              <div class="log-item ${line.includes('破律高光') || line.includes('破阵成功') || line.includes('碎核') ? 'success' : line.includes('暗法则') || line.includes('身死') || line.includes('天劫') ? 'danger' : ''}">
                ${escapeHtml(line)}
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    </div>
  `;
}

export function renderExplorerView(state) {
  if (state.playerRun) {
    const ctx = findWorldContext(state, state.playerRun.worldId);
    const exp = ctx?.world?.explorers?.find((e) => e.id === state.playerRun.explorerId);
    if (ctx && exp) {
      return renderActiveExplorerRun(state, ctx, exp);
    }
    state.playerRun = null;
  }
  return renderStarMapLobby(state);
}

export function bindExplorerEvents(container, state, commit) {
  // 星图大厅事件
  container.querySelectorAll('[data-star-world]').forEach((card) => {
    card.addEventListener('click', () => {
      state.selectedStarWorldId = card.getAttribute('data-star-world');
      commit();
    });
  });

  container.querySelector('[data-exp-act="refresh-ai-worlds"]')?.addEventListener('click', () => {
    state.aiWorlds = buildPresetAiWorlds(String(Date.now()).slice(-5));
    if (!state.activeWorld) state.selectedStarWorldId = state.aiWorlds[0].world.id;
    showToast('诸天星图流转，已观测到两座全新异界！');
    commit();
  });

  container.querySelector('[data-exp-act="toggle-new-preset"]')?.addEventListener('click', () => {
    state.customExplorerOpen = !state.customExplorerOpen;
    commit();
  });

  const newNameInput = container.querySelector('#new-exp-name');
  if (newNameInput) {
    newNameInput.addEventListener('input', (e) => {
      state.customExplorerName = e.target.value;
    });
  }

  container.querySelectorAll('[data-new-exp-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customExplorerLaw = btn.getAttribute('data-new-exp-law');
      commit();
    });
  });

  container.querySelector('[data-exp-act="save-new-preset"]')?.addEventListener('click', () => {
    const name = (state.customExplorerName || '').trim() || `散修分神${state.explorerPresets.length + 1}`;
    const id = `preset_custom_${Date.now()}`;
    state.explorerPresets.push({
      id,
      name,
      title: `自创分神 · ${LAW_BY_ID[state.customExplorerLaw].name}`,
      archetype: 'detective_raider',
      main: state.customExplorerLaw,
      slots: ['law_1', 'guard', 'law_2', 'basic', 'break'],
      form: 'breach',
      tactics: [{ when: 'foe_shield', do: 'break_shield' }, { when: 'self_low', do: 'heal_up' }],
      trumps: ['mingtong', 'revive_lamp'],
      intelligence: 0.85,
      desc: '玩家自创分神，可随心择令入界。',
    });
    state.selectedPresetId = id;
    state.customExplorerOpen = false;
    showToast(`已收录新化身「${name}」`);
    commit();
  });

  container.querySelectorAll('[data-exp-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedPresetId = btn.getAttribute('data-exp-preset');
      commit();
    });
  });

  container.querySelectorAll('[data-entry-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.entryMode = btn.getAttribute('data-entry-mode');
      commit();
    });
  });

  container.querySelectorAll('[data-trump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-trump');
      if (state.selectedTrumps.includes(id)) {
        state.selectedTrumps = state.selectedTrumps.filter((x) => x !== id);
      } else {
        if (state.selectedTrumps.length >= 2) {
          showToast('本尊底牌最多携带 2 张，请先取下一张', 'danger');
          return;
        }
        state.selectedTrumps = [...state.selectedTrumps, id];
      }
      commit();
    });
  });

  container.querySelector('[data-exp-act="quick-open-own"]')?.addEventListener('click', () => {
    if (state.activeWorld && state.activeWorld.phase === 'genesis') {
      advanceClock(state.activeWorld, state.creator, state.activeWorld.genesisHours - state.activeWorld.clockHour);
      showToast(`「${state.activeWorld.name}」界门已开，现可降生！`);
      commit();
    }
  });

  container.querySelector('[data-exp-act="enter-selected"]')?.addEventListener('click', () => {
    const ctx = findWorldContext(state, state.selectedStarWorldId);
    if (!ctx) return;
    const preset = state.explorerPresets.find((p) => p.id === state.selectedPresetId) || state.explorerPresets[0];
    const res = enterWorld(ctx.world, {
      id: `player_${Date.now()}`,
      name: preset.name,
      archetype: state.entryMode === 'ranger' ? 'ranger_broker' : preset.archetype,
      entryMode: state.entryMode,
      main: preset.main,
      slots: preset.slots,
      form: preset.form,
      tactics: preset.tactics,
      trumps: state.selectedTrumps,
      intelligence: 0.85,
    });
    if (!res.ok) {
      showToast(res.reason, 'danger');
      return;
    }
    state.playerRun = { worldId: ctx.world.id, explorerId: res.explorer.id };
    showToast(`分神降生「${ctx.world.name}」，开启三幕异界修仙！`);
    commit();
  });

  // 界内修仙事件
  if (!state.playerRun) return;
  const ctx = findWorldContext(state, state.playerRun.worldId);
  if (!ctx) return;
  const { world, creator } = ctx;
  const expId = state.playerRun.explorerId;

  container.querySelector('[data-exp-act="leave-run"]')?.addEventListener('click', () => {
    state.playerRun = null;
    commit();
  });

  container.querySelectorAll('[data-trib-resp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const resp = btn.getAttribute('data-trib-resp');
      const res = resolveTribulation(world, expId, resp);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(res.killed ? '硬扛紫霄真劫未过，身陨道消！' : '已拆解头顶天劫预警，请看实录！', res.killed ? 'danger' : 'normal');
      commit();
    });
  });

  container.querySelectorAll('[data-exp-join]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-exp-join'));
      const res = stepExplorer(world, creator, expId, { type: 'join_sect', sectIdx: idx });
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast(`已拜入「${world.sects[idx].name}」`);
      commit();
    });
  });

  container.querySelectorAll('[data-exp-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-exp-toggle');
      state.explorerOptions[k] = !state.explorerOptions[k];
      commit();
    });
  });

  container.querySelectorAll('[data-exp-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-exp-step');
      let action = { type: kind };
      if (kind === 'cultivate_steady') action = { type: 'cultivate', mode: 'steady' };
      else if (kind === 'cultivate_hard') action = { type: 'cultivate', mode: 'hard' };
      else if (kind === 'explore') action = { type: 'explore', takeBait: state.explorerOptions.takeBait, killNative: state.explorerOptions.killNative };
      const res = stepExplorer(world, creator, expId, action);
      if (!res.ok) showToast(res.reason, 'danger');
      commit();
    });
  });

  container.querySelectorAll('[data-post-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lawId = btn.getAttribute('data-post-intel');
      const res = postIntelListing(world, expId, lawId);
      showToast(res.ok ? `已将「${DARK_LAW_BY_ID[lawId].name}」挂上情报黑市！` : res.reason, res.ok ? 'normal' : 'danger');
      commit();
    });
  });

  container.querySelectorAll('[data-buy-intel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.getAttribute('data-buy-intel');
      const res = buyIntelListing(world, expId, lid);
      showToast(res.ok ? `黑市购密成功，识破「${DARK_LAW_BY_ID[res.lawId].name}」！` : res.reason, res.ok ? 'normal' : 'danger');
      commit();
    });
  });

  // 手打攻打阵眼
  container.querySelectorAll('[data-assault-node]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nodeIdx = Number(btn.getAttribute('data-assault-node'));
      const prep = prepareNodeAssaultBattle(world, expId, nodeIdx, state.explorerOptions.scoutFirst);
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
          const res = commitNodeAssaultBattle(world, prep, fightRes);
          showToast(res.winner === 'A' ? '阵眼告破，已留先锋魂印！' : '攻阵力战陨落，残碑已立！', res.winner === 'A' ? 'normal' : 'danger');
          commit();
        },
      });
    });
  });

  // 手打攻打世界核心
  container.querySelector('[data-exp-act="assault-core"]')?.addEventListener('click', () => {
    const prep = prepareCoreAssaultBattle(world, creator, expId);
    if (!prep.ok) {
      showToast(prep.reason, 'danger');
      return;
    }
    if (prep.blockedBySleepShield) {
      showToast('当前正值天道眠盾期，已兵临核心门前静候黄金窗！');
      commit();
      return;
    }
    commit();
    openYidaoModal({
      title: prep.title,
      subtitle: prep.subtitle,
      sessionConfig: prep.sessionConfig,
      onFinish: (fightRes) => {
        const res = commitCoreAssaultBattle(world, creator, prep, fightRes);
        showToast(res.winner === 'A' ? '碎核夺界大胜！100% 催熟池已落袋！' : '界心决战惜败，身陨留碑！', res.winner === 'A' ? 'normal' : 'danger');
        commit();
      },
    });
  });

  // 兵临核心候窗后一键跳黄金窗并立刻开打
  container.querySelector('[data-exp-act="jump-golden-and-fight"]')?.addEventListener('click', () => {
    const exp = world.explorers.find((e) => e.id === expId);
    if (!exp) return;
    // 先把玩家设为 active，防止 advanceClock 替玩家自动打掉，而是让我们亲手开弈道盘！
    exp.status = 'active';
    const delta = Math.max(0.5, world.goldenWindowStart - world.clockHour);
    advanceClock(world, creator, delta);
    if (world.phase === 'plundered' || world.phase === 'extracted') {
      showToast('黄金窗开启瞬间世界已尘埃落定！');
      commit();
      return;
    }
    const prep = prepareCoreAssaultBattle(world, creator, expId);
    if (!prep.ok || prep.blockedBySleepShield) {
      commit();
      return;
    }
    commit();
    openYidaoModal({
      title: prep.title,
      subtitle: prep.subtitle,
      sessionConfig: prep.sessionConfig,
      onFinish: (fightRes) => {
        const res = commitCoreAssaultBattle(world, creator, prep, fightRes);
        showToast(res.winner === 'A' ? '碎核夺界大胜！' : '界心决战惜败！', res.winner === 'A' ? 'normal' : 'danger');
        commit();
      },
    });
  });

  container.querySelector('[data-exp-act="retreat"]')?.addEventListener('click', () => {
    const res = stepExplorer(world, creator, expId, { type: 'extract_retreat' });
    if (!res.ok) showToast(res.reason, 'danger');
    else showToast(res.retreatIntercepted ? '撤离遭界门守卫截击，丢宝保命！' : '已安全携宝脱离此界！', res.retreatIntercepted ? 'danger' : 'normal');
    commit();
  });
}
