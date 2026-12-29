/**
 * 视图一：【造物主 · 开天立界台】与【活世界全景 & 天道实况镜】（creatorView.js）
 * 严格驱动引擎 v3：
 * - 4 步一眼懂开天立界台（4 档封门养界时长 × 5 档精细投入 + 单项稀缺加注 + 实时推演对照看板 + 0 仙晶纯稀缺暗法则 + 假圣地死局 & 极简 4 招化身）
 * - 活世界全景（三段进度钟、五域地貌图谱、三位本土老祖肉眼可见破境成长、封门 3 次点名活人天道抉择、《创世纪年录》、天道实况直播镜、震撼炼界萃取与界心失守结算大屏、《永寂界碑》）
 */
import {
  COMMON_RESOURCE_KEYS,
  COMBAT_STYLES,
  COMBAT_STYLE_BY_ID,
  DARK_LAWS,
  DARK_LAW_BY_ID,
  INVEST_TIERS,
  RARE_RESOURCE_KEYS,
  RESOURCE_KEYS,
  RESOURCE_META,
  WORLD_TIERS,
  addBundles,
  bundleValueYi,
  canAfford,
  darkLawCost,
  resolveTierInvest,
} from '../../src/engine/laws.js';
import { DARK_LAW_LORE } from '../../src/engine/worldLore.js';
import { SIMPLE_MOVE_IDS, MOVES } from '../../src/engine/yidaoKernel.js';
import {
  LOCAL_STAGES,
  advanceClock,
  applyGenesisChoice,
  buyIntelListing,
  commitAmbushBattle,
  createWorld,
  creatorIntervene,
  enterWorld,
  postIntelListing,
  prepareAmbushBattle,
  stepExplorer,
} from '../../src/engine/worldSim.js';
import {
  EXPLORER_ARCHETYPE_IDS,
  buildBotExplorerConfig,
  decideExplorerAction,
} from '../../src/engine/bots.js';
import {
  EXPLORER_STATUS_LABEL,
  PHASE_LABEL,
  TELL_KIND_LABEL,
  createInitialWizard,
  escapeHtml,
  fmtResource,
  fmtSignedYi,
  fmtYi,
  moveDisplayName,
  openConfirmDialog,
  randomWorldName,
  showToast,
} from './state.js';
import { openYidaoModal } from './yidaoModal.js';

const RARE_BOOST_STEP = {
  qihun: 5,
  hai_mat: 8,
  reincarnation: 30,
  world_origin: 15,
};

const FEINT_TELL_OPTIONS = [
  { id: 'heavy', label: '假装蓄力重手' },
  { id: 'shield', label: '假装凝盾守势' },
  { id: 'control', label: '假装诡谲控场' },
  { id: 'heal', label: '假装运功回元' },
];

/** 顶部超脱家底总览条（9 项真实资源 + 道果道位 + 司命殿周上限） */
function renderCreatorAssetsCard(creator) {
  const auth = creator.harvestAuthority;
  const karmaPct = Math.min(100, Math.round((creator.weeklyKarmaHarvested / Math.max(1, auth.weeklyKarmaCap)) * 100));
  return `
    <section class="scroll-card gold-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">${escapeHtml(creator.name)} · 超脱家底与道位</h2>
          <div class="muted">执掌${escapeHtml(auth.hallName)} · 已炼 ${creator.stats.extracted} 界 · 失守 ${creator.stats.plundered} 界 · 永寂界碑 ${creator.destroyedSteles.length} 座</div>
        </div>
        <span class="seal-tag gold">${escapeHtml(creator.title)}</span>
      </div>

      <div class="asset-grid">
        ${RESOURCE_KEYS.map((k) => {
          const meta = RESOURCE_META[k];
          return `
            <div class="asset-cell ${meta.rare ? 'rare' : ''}">
              <div class="k">${escapeHtml(meta.name)}${meta.rare ? ' · 稀缺' : ''}</div>
              <div class="v">${escapeHtml(fmtResource(k, creator.assets[k]))}</div>
            </div>
          `;
        }).join('')}
      </div>

      <div style="margin-top:9px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;">
        <span class="muted">${escapeHtml(auth.hallName)}本周收割轮回点进度：<b style="color:var(--gold-bright);">${creator.weeklyKarmaHarvested} / ${auth.weeklyKarmaCap}</b>（业力池暂存 ${creator.eraKarmaBank}）</span>
        <span class="muted">道果累厚：${(creator.daoFruitThicknessTotal || 0).toFixed(2)} 层</span>
      </div>
      <div class="bar-track" style="height:6px;margin-top:4px;">
        <div class="bar-fill gold" style="width:${karmaPct}%"></div>
      </div>
    </section>
  `;
}

/** 预览某方世界将生成的 3 位护界老祖名号，供步 3 挑选哪座圣地改为「假圣地死局」 */
function previewSanctuaryChoices(darkLaws) {
  const list = [];
  for (const id of darkLaws) {
    if (list.length < 3 && DARK_LAW_LORE[id]?.guardian) {
      const g = DARK_LAW_LORE[id].guardian;
      list.push({ title: g.name, sect: g.sectName, sanctuary: g.sanctuaryName, tag: `暗律「${DARK_LAW_BY_ID[id].name}」畸变老祖` });
    }
  }
  const fallbacks = [
    { title: '本土护界老祖 · 一号圣地', sect: '太玄镇国宗', sanctuary: '紫微封天殿', tag: '本土常规护界大尊' },
    { title: '本土护界老祖 · 二号圣地', sect: '幽冥血河宗', sanctuary: '血河白骨坛', tag: '本土常规护界大尊' },
    { title: '本土护界老祖 · 三号圣地', sect: '九霄神雷府', sanctuary: '天罚落雷坪', tag: '本土常规护界大尊' },
  ];
  while (list.length < 3) {
    list.push(fallbacks[list.length]);
  }
  return list;
}

/** 未建界时：4 步一眼懂的【开天立界台】 */
function renderCreationWizard(state) {
  const { creator, wizard } = state;
  const resolved = resolveTierInvest(wizard.tierId, wizard.investTierId, wizard.extraRareBoost);
  const { tier } = resolved;

  // 若选中的暗法则超过当前允许槽位，自动截断展示
  const activeLaws = (wizard.darkLaws || []).filter((id) => Boolean(DARK_LAW_BY_ID[id])).slice(0, resolved.allowedDarkLaws);
  let lawTotalCost = {};
  for (const id of activeLaws) lawTotalCost = addBundles(lawTotalCost, darkLawCost(id, tier.id));
  const totalCost = addBundles(resolved.investCost, lawTotalCost);
  const affordable = canAfford(creator.assets, totalCost);
  const poolYi = bundleValueYi(resolved.investCost);
  const lawYi = bundleValueYi(lawTotalCost);
  const totalYi = bundleValueYi(totalCost);

  const style = COMBAT_STYLE_BY_ID[wizard.avatarStyleId] || COMBAT_STYLES[0];
  const sanctuaries = previewSanctuaryChoices(activeLaws);

  return `
    ${renderCreatorAssetsCard(creator)}

    <div class="dual-layout">
      <div class="col-stack">
        <!-- 步 1：择封门养界时长 × 5 档精细投入 + 单项稀缺加注 + 实时推演对照看板 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title"><span class="step-badge">步 1</span>择封门养界时长与投入厚薄</h3>
            <span class="seal-tag gold">封门越久 · 老祖越强 · 倍率越肥</span>
          </div>

          <div style="display:flex;gap:6px;align-items:center;margin-bottom:10px;">
            <input type="text" id="wiz-world-name" maxlength="14" value="${escapeHtml(wizard.worldName)}" placeholder="赐予新世界名号" />
            <button type="button" class="tool-chip" data-wiz="rand-name" style="padding:8px 11px;">随机赐名</button>
          </div>

          <div class="choice-grid-2">
            ${WORLD_TIERS.map((t) => `
              <button type="button" class="select-card ${wizard.tierId === t.id ? 'selected' : ''}" data-wiz-tier="${t.id}">
                <span class="sc-title">
                  <span>${escapeHtml(t.shortName)}</span>
                  <span class="seal-tag ${wizard.tierId === t.id ? 'gold' : ''}">总 ${t.totalHours}h</span>
                </span>
                <span class="sc-sub">封门养界 <b>${t.sealHours}h</b> + 开放抢夺 <b>${t.openHours}h</b>（含末劫闭门 ${t.rushHours}h）</span>
                <span class="muted">可刻暗法则上限 ${t.maxDarkLaws} 条 · 演化 ${Math.round(t.yearsRange[0] / 10000)}~${Math.round(t.yearsRange[1] / 10000)} 万仙年</span>
              </button>
            `).join('')}
          </div>

          <div style="margin-top:11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:4px;">
              <b style="font-size:12.5px;color:var(--gold-bright);">选择 5 档精细投入（决定老祖底蕴、收益率与自动放开的敌修上限）</b>
              <span class="seal-tag ${resolved.isLowInvest ? 'azure' : 'gold'}">${escapeHtml(resolved.investTierName)} · ${escapeHtml(resolved.investTier.tag)}</span>
            </div>
            <div class="choice-grid-5">
              ${INVEST_TIERS.map((inv) => `
                <button type="button" class="select-card ${wizard.investTierId === inv.id ? 'selected' : ''}" data-wiz-invest="${inv.id}" style="padding:7px 8px;">
                  <span class="sc-title" style="font-size:12.5px;">${escapeHtml(inv.name)}</span>
                  <span class="muted" style="font-size:10.5px;">${escapeHtml(inv.tag)}</span>
                </button>
              `).join('')}
            </div>
            <div class="muted" style="margin-top:5px;">${escapeHtml(resolved.investTier.desc)}</div>
          </div>

          <!-- 单项稀缺硬通货加注快捷钮 -->
          <div style="margin-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px;">
              <b style="font-size:12px;color:var(--gold);">单项稀缺硬通货加注（额外催肥老祖战力、收益率与道果厚度）</b>
              ${resolved.extraRareValueYi > 0 ? `<button type="button" class="tool-chip" data-wiz="clear-boost">清空加注</button>` : '<span class="muted">可选加注</span>'}
            </div>
            <div class="rare-boost-grid">
              ${RARE_RESOURCE_KEYS.map((k) => {
                const cur = wizard.extraRareBoost?.[k] || 0;
                const step = RARE_BOOST_STEP[k];
                return `
                  <div class="rare-boost-item">
                    <div class="rb-top">
                      <span style="color:var(--gold-bright);font-weight:700;">${escapeHtml(RESOURCE_META[k].name)}</span>
                      <span style="font-family:var(--font-mono);">+${cur}</span>
                    </div>
                    <div class="rb-btns">
                      <button type="button" data-boost-dec="${k}" ${cur <= 0 ? 'disabled' : ''}>-${step}</button>
                      <button type="button" data-boost-inc="${k}">+${step}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 最关键的一块：【实时推演对照看板】 -->
          <div class="deduction-board">
            <div class="card-head" style="margin-bottom:6px;">
              <span style="font-family:var(--font-serif);font-size:14px;font-weight:700;color:var(--gold-bright);">实时推演对照看板（一眼算清收益与风险）</span>
              <span class="seal-tag gold">初带 ${resolved.initAuthority} 点天道权柄</span>
            </div>
            <div class="deduction-sentence">${escapeHtml(resolved.formulaBreakdown)}</div>
            <div class="kv-grid cols-4">
              <div class="kv-box">
                <div class="k">封门 ${resolved.sealHours}h → 土著老祖将长至</div>
                <div class="v">${escapeHtml(resolved.nativeGuardianRealmRange)}</div>
              </div>
              <div class="kv-box">
                <div class="k">炼界萃取收益倍率</div>
                <div class="v">${resolved.yieldMult.toFixed(2)} 倍</div>
              </div>
              <div class="kv-box">
                <div class="k">可凝世界道果</div>
                <div class="v">+${resolved.daoFruitGain} 界（${resolved.daoFruitThickness} 层厚）</div>
              </div>
              <div class="kv-box">
                <div class="k">自动放开准入敌修上限</div>
                <div class="v" style="color:var(--cinnabar-bright);">${escapeHtml(resolved.realmCapLabel)}</div>
              </div>
            </div>

            <!-- 两排明晰消耗账单 -->
            <div class="cost-tier-row">
              <div class="cost-tier-head">
                <span>① 基础扩界资粮（筑山河灵脉 · 填催熟池）</span>
                <span class="muted">催熟池总值 ${fmtYi(poolYi)}</span>
              </div>
              <div class="pill-group">
                ${COMMON_RESOURCE_KEYS.map((k) => {
                  const need = totalCost[k] || 0;
                  const enough = (creator.assets[k] || 0) >= need;
                  return `<span class="seal-tag ${enough ? '' : 'cinnabar'}">${escapeHtml(RESOURCE_META[k].name)} ${escapeHtml(fmtResource(k, need))}</span>`;
                }).join('')}
              </div>
            </div>
            <div class="cost-tier-row rare-row">
              <div class="cost-tier-head">
                <span>② 珍稀核心底蕴（养界底蕴 + 暗法则铭刻总计）</span>
                <span style="color:var(--cinnabar-bright);">暗法则耗稀缺 ${fmtYi(lawYi)}</span>
              </div>
              <div class="pill-group">
                ${RARE_RESOURCE_KEYS.map((k) => {
                  const need = totalCost[k] || 0;
                  const enough = (creator.assets[k] || 0) >= need;
                  return `<span class="seal-tag ${enough ? 'gold' : 'cinnabar'}">${escapeHtml(RESOURCE_META[k].name)} ${escapeHtml(fmtResource(k, need))}</span>`;
                }).join('')}
              </div>
            </div>
          </div>
        </section>

        <!-- 步 2：铭刻逆天暗法则（0 仙晶 · 纯烧稀缺硬通货！） -->
        <section class="scroll-card">
          <div class="card-head">
            <div>
              <h3 class="card-title"><span class="step-badge">步 2</span>铭刻逆天暗法则（${activeLaws.length} / ${resolved.allowedDarkLaws} 条）</h3>
              <div class="muted">每多刻 1 条，世界文明将产生专属畸变宗门与老祖，同时护界老祖与界心战力额外 +2.2%！</div>
            </div>
            <span class="seal-tag cinnabar">0 仙晶 · 纯烧稀缺硬通货</span>
          </div>

          <div class="darklaw-grid">
            ${DARK_LAWS.map((dl) => {
              const checked = activeLaws.includes(dl.id);
              const cost = darkLawCost(dl.id, tier.id);
              const lore = DARK_LAW_LORE[dl.id];
              const costTags = RARE_RESOURCE_KEYS
                .filter((k) => (cost[k] || 0) > 0)
                .map((k) => `${RESOURCE_META[k].name} ${cost[k]}`)
                .join(' · ');
              return `
                <button type="button" class="darklaw-card ${checked ? 'selected' : ''}" data-wiz-law="${dl.id}">
                  <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:6px;">
                    <span style="font-family:var(--font-serif);font-size:14px;font-weight:700;color:${checked ? 'var(--cinnabar-bright)' : 'var(--gold-bright)'};">
                      ${checked ? '【已刻】' : ''}${escapeHtml(dl.name)}
                    </span>
                    <span class="seal-tag ${checked ? 'cinnabar' : 'gold'}">0 仙晶</span>
                  </div>
                  <div class="muted" style="color:var(--gold);font-weight:700;">稀缺消耗：${escapeHtml(costTags)}</div>
                  <div class="darklaw-lore-box">
                    <div><span class="hl-mut">世界文明异变：</span>催生「${escapeHtml(lore.sectName)}」与护界老祖【${escapeHtml(lore.guardian.name)}】——${escapeHtml(lore.sectTrait)}</div>
                    <div style="margin-top:4px;"><span class="hl-pit">外敌不知情踩坑：</span>${escapeHtml(dl.shortDesc)}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </section>
      </div>

      <div class="col-stack">
        <!-- 步 3：设一处假圣地死局 + 极简 4 招界心化身 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title"><span class="step-badge">步 3</span>设假圣地死局 · 极简 4 招界心化身</h3>
            <span class="seal-tag gold">10 秒配完 · 告别繁琐</span>
          </div>

          <div style="margin-bottom:12px;">
            <div style="font-size:12.5px;font-weight:700;color:var(--cinnabar-bright);margin-bottom:4px;">
              暗设 1 处「假圣地死局诱饵埋伏」
            </div>
            <div class="muted" style="margin-bottom:6px;">
              域外客若不先打听虚实便莽撞杀上门，进门先炸一大截血；但若提前探明虚实，会被对方反手引爆伏阵！
            </div>
            <div class="col-stack" style="gap:6px;">
              ${sanctuaries.map((sc, idx) => `
                <button type="button" class="select-card ${wizard.fakeSanctuaryIdx === idx ? 'selected-cinnabar' : ''}" data-wiz-fake="${idx}">
                  <span class="sc-title">
                    <span>${escapeHtml(sc.sanctuary)}（${escapeHtml(sc.title)}）</span>
                    <span class="seal-tag ${wizard.fakeSanctuaryIdx === idx ? 'cinnabar' : ''}">${wizard.fakeSanctuaryIdx === idx ? '已设死局诱饵' : `第 ${idx + 1} 圣地`}</span>
                  </span>
                  <span class="muted">镇守宗门：${escapeHtml(sc.sect)} · ${escapeHtml(sc.tag)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- 极简化身 3 点配置 -->
          <div style="border-top:1px dashed var(--border);padding-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <b style="font-size:13px;color:var(--gold-bright);">① 择 1 门界心化身打法流派</b>
              <span class="seal-tag jade">${escapeHtml(style.name)}</span>
            </div>
            <input type="text" id="wiz-avatar-name" maxlength="14" value="${escapeHtml(wizard.avatarName)}" placeholder="界心化身尊号" style="margin-bottom:8px;" />
            <div class="choice-grid-2">
              ${COMBAT_STYLES.map((st) => `
                <button type="button" class="select-card ${wizard.avatarStyleId === st.id ? 'selected' : ''}" data-wiz-style="${st.id}" style="padding:7px 8px;">
                  <span class="sc-title" style="font-size:12.5px;">${escapeHtml(st.name)}</span>
                  <span class="muted" style="font-size:10.5px;">${escapeHtml(st.tagline)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="margin-top:11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <b style="font-size:13px;color:var(--gold-bright);">② 排布 4 招出招顺序 & ③ 选 1 招暗藏杀招</b>
              <span class="muted">点下方格位切换招式</span>
            </div>

            <div class="slot-editor-4">
              ${wizard.avatarSlots.map((mvId, idx) => {
                const isEditing = wizard.editingSlotIdx === idx;
                const isFeint = wizard.avatarFeintSlot === idx;
                return `
                  <button type="button" class="slot-tile ${isEditing ? 'editing' : ''} ${isFeint ? 'feint' : ''}" data-slot-edit="${idx}">
                    <span class="st-idx">第 ${idx + 1} 招</span>
                    <span class="st-name">${escapeHtml(moveDisplayName(style.main, mvId))}</span>
                    ${isFeint ? '<span class="st-tag">暗藏杀招</span>' : '<span class="muted" style="font-size:9.5px;">明打实招</span>'}
                  </button>
                `;
              }).join('')}
            </div>

            <div style="margin-top:8px;background:var(--bg-inset);border:1px solid var(--border-dim);border-radius:7px;padding:8px;">
              <div class="muted" style="margin-bottom:5px;">为「第 ${wizard.editingSlotIdx + 1} 招」择定招式：</div>
              <div class="choice-grid-2" style="gap:5px;">
                ${SIMPLE_MOVE_IDS.map((mvId) => {
                  const cur = wizard.avatarSlots[wizard.editingSlotIdx] === mvId;
                  const mvName = moveDisplayName(style.main, mvId);
                  return `
                    <button type="button" class="select-card ${cur ? 'selected' : ''}" data-slot-move="${mvId}" style="padding:6px 8px;">
                      <span class="sc-title" style="font-size:12px;">${escapeHtml(mvName)}</span>
                      <span class="muted" style="font-size:10px;">${escapeHtml(MOVES[mvId].shortDesc)}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              <div style="margin-top:8px;padding-top:7px;border-top:1px dashed var(--border-dim);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                <span class="muted">将第 ${wizard.editingSlotIdx + 1} 招设为「暗藏杀招（放假架势钓鱼）」：</span>
                <button type="button" class="tool-chip" data-wiz="set-feint-here" style="${wizard.avatarFeintSlot === wizard.editingSlotIdx ? 'border-color:var(--cinnabar-bright);color:var(--cinnabar-bright);' : ''}">
                  ${wizard.avatarFeintSlot === wizard.editingSlotIdx ? '当前正是暗藏杀招 ✓' : '设此格为暗藏杀招'}
                </button>
              </div>
              <div class="pill-group" style="margin-top:6px;">
                ${FEINT_TELL_OPTIONS.map((ft) => `
                  <button type="button" class="tool-chip" data-wiz-tell="${ft.id}" style="${wizard.avatarFeintTell === ft.id ? 'border-color:var(--gold);color:var(--gold-bright);background:var(--gold-soft);' : ''}">
                    ${escapeHtml(ft.label)}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </section>

        <!-- 步 4：一键开天辟地 · 封门养界 -->
        <section class="scroll-card gold-card">
          <div class="card-head">
            <h3 class="card-title"><span class="step-badge">步 4</span>开天辟地 · 封门养界</h3>
            <span class="seal-tag ${affordable ? 'jade' : 'cinnabar'}">总耗资折合 ${fmtYi(totalYi)}</span>
          </div>
          <div class="sub-text" style="margin-bottom:10px;">
            将开辟「<b>${escapeHtml(wizard.worldName || '太苍秘界')}</b>」，封门发育 <b>${resolved.sealHours} 小时</b>养出三位【<b>${escapeHtml(resolved.nativeGuardianRealmRange)}</b>】本土护界老祖，随后洞开界门 <b>${resolved.openHours} 小时</b>迎接诸天强者搏杀，守住即可炼界萃取 <b>${resolved.yieldMult.toFixed(2)} 倍</b>回报并凝就世界道果！
          </div>
          <button type="button" id="btn-create-world" class="btn-primary btn-block" ${affordable ? '' : 'disabled'}>
            ${affordable ? '开天辟地 · 封门养界' : '超脱家底不足（请调轻投入或减少稀缺加注/暗法则）'}
          </button>
        </section>

        ${renderDestroyedStelesCard(creator)}
      </div>
    </div>
  `;
}

/** 永寂界碑（永久记录已炼成的每一座世界史诗） */
function renderDestroyedStelesCard(creator) {
  if (!creator.destroyedSteles || creator.destroyedSteles.length === 0) return '';
  return `
    <section class="scroll-card">
      <div class="card-head">
        <h3 class="card-title">《永寂界碑》· 历代炼界功绩</h3>
        <span class="seal-tag gold">共 ${creator.destroyedSteles.length} 界</span>
      </div>
      <div class="col-stack" style="gap:7px;">
        ${creator.destroyedSteles.slice().reverse().map((st) => `
          <div class="stele-quote" style="margin-top:0;">
            <div>${escapeHtml(st.inscription)}</div>
            <div class="muted" style="margin-top:4px;">净盈亏 ${fmtSignedYi(st.netProfitYi)} · 轮回点入账 +${st.karmaPointsHarvested} · 坑杀强敌 ${st.fallenInvaders} 人</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

/** 震撼结算大屏（炼界萃取大成 vs 界心天宫失守） */
function renderSettlementHero(world) {
  const res = world.result;
  if (!res) return '';

  if (res.outcome === 'extracted') {
    return `
      <section class="settlement-hero">
        <div class="card-head">
          <div>
            <h2 class="card-title" style="font-size:17px;">【一界坍缩 · 炼化道果大成！】</h2>
            <div class="sub-text">「${escapeHtml(world.name)}」历经 ${res.evolvedYears.toLocaleString()} 仙年圆满收官，苍穹坍缩凝作无上世界道果！</div>
          </div>
          <span class="seal-tag gold">超脱跃迁 +${res.daoFruitGain} 级 → ${res.daoFruitLevel} 界道果</span>
        </div>

        <div class="kv-grid cols-4" style="margin-bottom:10px;">
          <div class="kv-box"><div class="k">本界净利</div><div class="v pos-num">${fmtSignedYi(res.creatorNetProfitYi)}</div></div>
          <div class="kv-box"><div class="k">道果厚度</div><div class="v">${res.daoFruitThickness} 层</div></div>
          <div class="kv-box"><div class="k">坑杀域外强敌</div><div class="v">${res.fallenList.length} 名</div></div>
          <div class="kv-box"><div class="k">轮回点周上限入账</div><div class="v pos-num">+${res.karmaPointsHarvested} 点</div></div>
        </div>

        <div class="cost-tier-row rare-row" style="margin-bottom:8px;">
          <div class="cost-tier-head">
            <span>全部珍贵资粮回流明细（含押金反哺 ${fmtYi(res.depositCompYi)}）</span>
          </div>
          <div class="pill-group">
            ${RESOURCE_KEYS.filter((k) => (res.returnBundle?.[k] || 0) > 0).map((k) => `
              <span class="seal-tag ${RESOURCE_META[k].rare ? 'gold' : 'jade'}">${escapeHtml(RESOURCE_META[k].name)} +${escapeHtml(fmtResource(k, res.returnBundle[k]))}</span>
            `).join('')}
          </div>
        </div>

        <div class="kv-box" style="margin-bottom:8px;">
          <div class="k">三位本土护界老祖终局境界</div>
          <div class="pill-group" style="margin-top:4px;">
            ${(res.guardiansFinal || []).map((g) => `
              <span class="seal-tag ${g.defeated ? 'cinnabar' : 'jade'}">${escapeHtml(g.name)} · ${escapeHtml(g.realmLabel)}（${g.defeated ? '战死护界' : '笑傲终局'}）</span>
            `).join('')}
          </div>
        </div>

        ${res.fallenList.length > 0 ? `
          <div class="kv-box" style="margin-bottom:8px;">
            <div class="k">本界坑杀域外强者名录（押金四成五已反哺界心）</div>
            <div class="log-list" style="max-height:110px;margin-top:4px;">
              ${res.fallenList.map((f) => `<div class="log-item"><b>${escapeHtml(f.name)}</b>（${escapeHtml(f.stageName)}）— ${escapeHtml(f.deathReason)}</div>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="stele-quote">《永寂界碑》刻文：${escapeHtml(res.stele?.inscription || '')}</div>

        <button type="button" class="btn-primary btn-block" style="margin-top:11px;" data-act="archive-new">
          收起界碑 · 重开一方新世界
        </button>
      </section>
    `;
  }

  return `
    <section class="settlement-hero plundered">
      <div class="card-head">
        <div>
          <h2 class="card-title" style="color:var(--cinnabar-bright);font-size:17px;">【界心天宫崩碎 · 家当被劫一空！】</h2>
          <div class="sub-text">域外强敌「<b>${escapeHtml(res.breakerName)}</b>」斩碎守界化身，把你压在催熟池里的全部珍贵家当一把扫光！</div>
        </div>
        <span class="seal-tag cinnabar">本界净亏 ${fmtSignedYi(res.creatorNetProfitYi)}</span>
      </div>

      <div style="font-size:12px;font-weight:700;color:var(--cinnabar-bright);margin-top:6px;">
        完整失窃家当清单（总值 ${fmtYi(res.prizePoolLostYi)} 被 100% 掠走）：
      </div>
      <div class="plunder-bill-grid">
        ${(res.plunderBreakdown || []).map((item) => `
          <div class="asset-cell ${item.rare ? 'rare' : ''}">
            <div class="k">${escapeHtml(item.name)}</div>
            <div class="v neg-num">-${escapeHtml(item.formatted)}</div>
          </div>
        `).join('')}
      </div>

      <div class="kv-box" style="margin-top:9px;">
        <div class="k">劫主与先锋分赃明细</div>
        <div class="pill-group" style="margin-top:4px;">
          ${(res.shares || []).map((s) => `<span class="seal-tag cinnabar">${escapeHtml(s.name)} · ${escapeHtml(s.role)}：${fmtYi(s.shareYi)}</span>`).join('')}
        </div>
      </div>

      <button type="button" class="btn-primary btn-block" style="margin-top:11px;" data-act="archive-new">
        记住教训 · 重开一方新世界
      </button>
    </section>
  `;
}

/** 已建界时：【活世界全景与天道实况镜】 */
function renderActiveWorldConsole(state) {
  const { creator, activeWorld: world } = state;
  const settled = world.phase === 'extracted' || world.phase === 'plundered';
  const pct = Math.min(100, Math.round((world.clockHour / Math.max(1, world.totalHours)) * 100));
  const activeExplorers = world.explorers.filter((e) => e.status === 'active');
  const selectedTarget = activeExplorers.find((e) => e.id === state.selectedTargetId) || activeExplorers[0] || null;
  const broadcasts = (world.broadcasts || []).slice().reverse();
  const chronicles = (world.chronicle || []).slice().reverse();
  const pendingChoices = world.genesisChoices.filter((c) => !world.genesisChoicesDone.some((d) => d.idx === c.idx));

  const segSealed = world.phase === 'sealed' ? 'active' : 'done';
  const segOpen = world.phase === 'open' ? 'active' : (world.phase === 'rush' || settled ? 'done' : '');
  const segRush = world.phase === 'rush' ? 'danger' : (settled ? 'done' : '');

  return `
    ${renderCreatorAssetsCard(creator)}
    ${settled ? renderSettlementHero(world) : ''}

    <!-- 活世界顶部三段进度钟 & 沙盒控时条 -->
    <section class="scroll-card gold-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">「${escapeHtml(world.name)}」· ${escapeHtml(world.shortTierName)}（${escapeHtml(world.investTierName)}）</h2>
          <div class="muted">
            当前纪元：<b>第 ${world.currentYear.toLocaleString()} 仙年</b>（演化目标 ${world.evolvedYears.toLocaleString()} 仙年）· 准入敌修上限：<b>${escapeHtml(world.realmCapLabel)}</b>
          </div>
        </div>
        <span class="seal-tag ${world.phase === 'rush' || world.phase === 'plundered' ? 'cinnabar' : world.phase === 'extracted' ? 'jade' : 'gold'}">
          ${escapeHtml(PHASE_LABEL[world.phase] || world.phase)} · ${world.clockHour}h / ${world.totalHours}h
        </span>
      </div>

      <div class="phase-clock">
        <div class="phase-seg ${segSealed}">
          <div class="ps-title">① 封门发育期</div>
          <div class="ps-time">0h ~ ${world.sealHours}h（老祖破境）</div>
        </div>
        <div class="phase-seg ${segOpen}">
          <div class="ps-title">② 界门洞开期</div>
          <div class="ps-time">${world.sealHours}h ~ ${world.openEndHour}h（诸天闯关）</div>
        </div>
        <div class="phase-seg ${segRush}">
          <div class="ps-title">③ 末劫闭门期</div>
          <div class="ps-time">${world.openEndHour}h ~ ${world.totalHours}h（只出不进）</div>
        </div>
      </div>

      <div class="bar-track" style="height:10px;margin-bottom:9px;">
        <div class="bar-fill ${world.phase === 'rush' ? 'hp' : 'gold'}" style="width:${pct}%"></div>
      </div>

      <div class="kv-grid cols-4" style="margin-bottom:10px;">
        <div class="kv-box"><div class="k">催熟池总值 / 收益率</div><div class="v">${fmtYi(world.prizePoolValueYi)} · ${world.yieldMult.toFixed(2)}x</div></div>
        <div class="kv-box"><div class="k">天道权柄点</div><div class="v">${world.authorityPoints} / ${world.authorityMax} 点</div></div>
        <div class="kv-box"><div class="k">本界暗法则</div><div class="v" style="font-size:12px;">${world.darkLaws.map((id) => DARK_LAW_BY_ID[id]?.name || id).join(' · ') || '无'}</div></div>
        <div class="kv-box"><div class="k">界心化身血线 / 押金反哺</div><div class="v">${Math.round(world.avatarHpPct * 100)}% · +${fmtYi(world.economyLedger.forfeitedToCreatorYi)}</div></div>
      </div>

      ${!settled ? `
        <div class="pill-group">
          ${world.phase === 'sealed' ? `
            <button type="button" class="btn-primary" data-act="clock-plus-1" style="padding:7px 12px;font-size:12.5px;">推进 1 小时封门发育</button>
            <button type="button" class="btn-jade" data-act="clock-to-open" style="padding:7px 12px;font-size:12.5px;">封门圆满 · 立即开界门</button>
          ` : ''}
          ${world.phase === 'open' ? `
            <button type="button" class="btn-ghost" data-act="clock-plus-1">推进 1 小时</button>
            <button type="button" class="btn-ghost" data-act="clock-to-rush">快进至末劫闭门冲刺</button>
          ` : ''}
          <button type="button" class="btn-primary" data-act="clock-to-extract" style="padding:7px 12px;font-size:12.5px;">推进至炼界萃取结算</button>
        </div>
      ` : ''}
    </section>

    <div class="dual-layout">
      <!-- 左栏：封门天道抉择 + 天道实况直播镜 + 三位本土老祖成长卡 -->
      <div class="col-stack">
        ${world.phase === 'sealed' && pendingChoices.length > 0 ? `
          <section class="scroll-card danger-card">
            <div class="card-head">
              <h3 class="card-title">封门期《天道抉择》（剩余 ${pendingChoices.length} 次待落子）</h3>
              <span class="seal-tag cinnabar">点名本界活人 · 实时改写纪年史</span>
            </div>
            <div class="col-stack" style="gap:10px;">
              ${pendingChoices.map((ch) => `
                <div style="background:var(--bg-inset);border:1px solid var(--border);border-radius:8px;padding:10px;">
                  <div style="font-family:var(--font-serif);font-weight:700;color:var(--gold-bright);margin-bottom:4px;">${escapeHtml(ch.title)}</div>
                  <div class="sub-text" style="margin-bottom:8px;">${escapeHtml(ch.prompt)}</div>
                  <div class="col-stack" style="gap:6px;">
                    ${ch.options.map((opt) => `
                      <button type="button" class="select-card" data-genesis-choice="${ch.idx}:${opt.id}">
                        <span class="sc-title">${escapeHtml(opt.name)}</span>
                        <span class="sc-sub">${escapeHtml(opt.desc)}</span>
                      </button>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}

        <!-- 【天道实况直播镜】 -->
        <section class="scroll-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">【天道实况直播镜】· 域外强敌花式踩坑实录</h3>
              <div class="muted">界门洞开后实时播报外客惨死暗法则、血字残碑与 45% 押金反哺！</div>
            </div>
            <span class="seal-tag cinnabar">直播 ${broadcasts.length} 条</span>
          </div>

          <div class="broadcast-mirror">
            ${broadcasts.length > 0
              ? broadcasts.map((bc) => `
                <div class="bc-item ${escapeHtml(bc.kind || '')}">
                  <span class="muted" style="margin-right:5px;">[${bc.hour}h]</span>${escapeHtml(bc.text)}
                </div>
              `).join('')
              : '<div class="muted">暂未起风波，推进封门发育或投放域外大军即可看戏！</div>'}
          </div>

          ${!settled && (world.phase === 'open' || world.phase === 'rush') ? `
            <div style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="btn-grid-2">
                <button type="button" class="btn-primary" data-act="spawn-5-bots" ${world.phase !== 'open' ? 'disabled' : ''}>
                  一键投放 5 人混合大军
                </button>
                <button type="button" class="btn-jade" data-act="step-all-bots" ${activeExplorers.length === 0 ? 'disabled' : ''}>
                  演进一轮界内风波（${activeExplorers.length} 人活跃）
                </button>
              </div>

              <div class="btn-grid-2">
                <button type="button" class="btn-danger" data-act="cast-real-trib" ${!selectedTarget || world.authorityPoints < 1 ? 'disabled' : ''}>
                  降紫霄真劫云（1 权柄）
                </button>
                <button type="button" class="btn-ghost" data-act="cast-fake-trib" ${!selectedTarget || world.authorityPoints < 0.75 || world.fakeTribUsed >= 2 ? 'disabled' : ''}>
                  虚晃假劫云（0.75 权柄 · 余 ${2 - world.fakeTribUsed} 次）
                </button>
              </div>

              <div class="btn-grid-2">
                <button type="button" class="btn-ghost" data-act="empower-native" ${world.authorityPoints < 1 || world.coreEmpowerStacks >= 2 ? 'disabled' : ''}>
                  赐法助老祖与化身（1 权柄 · ${world.coreEmpowerStacks}/2）
                </button>
                <button type="button" class="btn-primary" data-act="manual-ambush" ${!selectedTarget || world.authorityPoints < 1 ? 'disabled' : ''}>
                  化身亲临手打截杀（弹弈道盘！）
                </button>
              </div>
              <div class="muted">
                ${selectedTarget
                  ? `当前锁定目标：<b>${escapeHtml(selectedTarget.name)}</b>（${escapeHtml(LOCAL_STAGES[selectedTarget.stage].name)} · 血 ${Math.round(selectedTarget.hpPct * 100)}% · 已挨劫 ${selectedTarget.tribCount}/2）`
                  : '界内暂无活跃域外客，点「一键投放 5 人混合大军」立刻看他们花式踩你的暗法则！'}
              </div>
            </div>
          ` : ''}
        </section>

        <!-- 三位活生生的本土护界老祖成长卡 -->
        <section class="scroll-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">三位本土护界老祖 · 破境成长档案</h3>
              <div class="muted">封门期每推 1 小时肉眼可见他们破境暴涨，最终坐镇圣地迎战域外客！</div>
            </div>
            <span class="seal-tag jade">健在 ${world.guardians.filter((g) => !g.defeated).length}/3</span>
          </div>

          <div class="guardian-list">
            ${world.guardians.map((g) => `
              <div class="guardian-card ${g.isFakeSanctuary ? 'fake-sanctuary' : ''} ${g.defeated ? 'defeated' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="font-family:var(--font-serif);font-size:14.5px;font-weight:700;color:var(--gold-bright);">
                    ${escapeHtml(g.name)}
                  </span>
                  <div class="pill-group">
                    <span class="seal-tag gold">${escapeHtml(g.realmLabel)}</span>
                    ${g.isFakeSanctuary ? '<span class="seal-tag cinnabar">假圣地死局诱饵</span>' : ''}
                    <span class="seal-tag ${g.defeated ? 'cinnabar' : 'jade'}">${g.defeated ? '已战死' : '坐镇圣地'}</span>
                  </div>
                </div>
                <div class="muted" style="margin-top:4px;">
                  宗门：<b>${escapeHtml(g.sectName)}</b> · 圣地：<b>${escapeHtml(g.sanctuaryName)}</b>（${escapeHtml(g.regionName)}）· 重宝：<b>${escapeHtml(g.treasureName)}</b>
                </div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:5px;">
                  <span class="muted" style="white-space:nowrap;">成长 ${g.growthPct}%（目标 ${escapeHtml(g.targetRealmLabel)}）</span>
                  <div class="bar-track" style="height:6px;flex:1;">
                    <div class="bar-fill jade" style="width:${g.growthPct}%"></div>
                  </div>
                </div>
                <div class="guardian-quote">${escapeHtml(g.quote)}</div>
                <div class="muted">${escapeHtml(g.growthHistory[g.growthHistory.length - 1] || g.backstory)}</div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>

      <!-- 右栏：五域地貌版图 + 界内域外客监控 + 《本界创世纪年录》 -->
      <div class="col-stack">
        <!-- 界内域外入侵者监控（可点选锁定目标） -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">界内域外入侵者监控（点击锁定施法/截杀）</h3>
            <span class="seal-tag gold">累计入界 ${world.explorers.length} 人</span>
          </div>
          ${world.explorers.length === 0
            ? '<div class="muted">尚无域外客入界。待封门圆满开界门后，点左栏「一键投放 5 人混合大军」，或切去「降临者视角」亲自潜入体验！</div>'
            : `
              <div class="col-stack" style="gap:6px;max-height:290px;overflow-y:auto;">
                ${world.explorers.map((e) => {
                  const isSel = selectedTarget && selectedTarget.id === e.id;
                  const stageName = LOCAL_STAGES[e.stage]?.name || '初降';
                  return `
                    <div class="exp-row-card ${isSel ? 'selected' : ''}" data-select-target="${e.id}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                        <b style="font-family:var(--font-serif);color:var(--text-main);">${escapeHtml(e.name)}</b>
                        <div class="pill-group">
                          <span class="seal-tag ${e.status === 'active' ? 'jade' : e.status === 'dead' ? 'cinnabar' : 'gold'}">${escapeHtml(EXPLORER_STATUS_LABEL[e.status] || e.status)}</span>
                          <span class="seal-tag">${escapeHtml(stageName)}</span>
                        </div>
                      </div>
                      <div class="muted" style="margin-top:4px;">
                        血 ${Math.round(e.hpPct * 100)}% · 寿 ${e.lifespan} · 斩老祖 ${e.guardiansDefeated}/3 · 识破 ${e.knownLaws.length} / 破律 ${e.brokenLaws.length} · 精力 ${e.energyLeft}
                        ${e.pendingTrib ? ' · <b style="color:var(--cinnabar-bright);">头顶劫云待拆！</b>' : ''}
                      </div>
                      ${e.deathReason ? `<div class="muted" style="color:var(--cinnabar-bright);margin-top:2px;">死因：${escapeHtml(e.deathReason)}</div>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `}
        </section>

        <!-- 活世界五域地貌版图 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">活世界五域山河版图</h3>
            <span class="seal-tag azure">5 大特色疆域</span>
          </div>
          <div class="region-grid">
            ${world.regions.map((r) => `
              <div class="region-card">
                <div class="rc-head">
                  <span class="rc-name">${escapeHtml(r.name)}</span>
                  <span class="seal-tag">${escapeHtml(r.terrain)}</span>
                </div>
                <div class="sub-text" style="font-size:12px;">${escapeHtml(r.ecology)}</div>
                <div class="muted" style="margin-top:4px;">特产：${escapeHtml(r.specialty)}</div>
                <div class="muted" style="color:var(--cinnabar-bright);">暗险风闻：${escapeHtml(r.dangerHint)}</div>
              </div>
            `).join('')}
          </div>
        </section>

        <!-- 《本界创世纪年录》 -->
        <section class="scroll-card">
          <div class="card-head">
            <h3 class="card-title">《本界创世纪年录》</h3>
            <span class="seal-tag gold">共 ${chronicles.length} 卷史实</span>
          </div>
          <div class="chronicle-list">
            ${chronicles.map((c) => `
              <div class="chronicle-item">
                <span class="seal-tag gold" style="margin-right:5px;">${escapeHtml(c.tag)}</span>
                ${escapeHtml(c.text)}
              </div>
            `).join('')}
          </div>
        </section>

        ${renderDestroyedStelesCard(creator)}
      </div>
    </div>
  `;
}

export function renderCreatorView(state) {
  return state.activeWorld ? renderActiveWorldConsole(state) : renderCreationWizard(state);
}

export function bindCreatorEvents(container, state, commit) {
  const wiz = state.wizard;

  // === 开天立界台事件 ===
  const nameInput = container.querySelector('#wiz-world-name');
  if (nameInput) {
    nameInput.addEventListener('input', (e) => {
      wiz.worldName = e.target.value;
    });
  }
  const avInput = container.querySelector('#wiz-avatar-name');
  if (avInput) {
    avInput.addEventListener('input', (e) => {
      wiz.avatarName = e.target.value;
    });
  }

  container.querySelector('[data-wiz="rand-name"]')?.addEventListener('click', () => {
    wiz.worldName = randomWorldName();
    commit();
  });

  container.querySelectorAll('[data-wiz-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wiz.tierId = btn.getAttribute('data-wiz-tier');
      const res = resolveTierInvest(wiz.tierId, wiz.investTierId, wiz.extraRareBoost);
      wiz.darkLaws = (wiz.darkLaws || []).slice(0, res.allowedDarkLaws);
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-invest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wiz.investTierId = btn.getAttribute('data-wiz-invest');
      const res = resolveTierInvest(wiz.tierId, wiz.investTierId, wiz.extraRareBoost);
      wiz.darkLaws = (wiz.darkLaws || []).slice(0, res.allowedDarkLaws);
      commit();
    });
  });

  container.querySelectorAll('[data-boost-inc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-boost-inc');
      const step = RARE_BOOST_STEP[k] || 5;
      wiz.extraRareBoost[k] = Math.min(200, (wiz.extraRareBoost[k] || 0) + step);
      commit();
    });
  });

  container.querySelectorAll('[data-boost-dec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-boost-dec');
      const step = RARE_BOOST_STEP[k] || 5;
      wiz.extraRareBoost[k] = Math.max(0, (wiz.extraRareBoost[k] || 0) - step);
      commit();
    });
  });

  container.querySelector('[data-wiz="clear-boost"]')?.addEventListener('click', () => {
    wiz.extraRareBoost = { qihun: 0, hai_mat: 0, reincarnation: 0, world_origin: 0 };
    commit();
  });

  container.querySelectorAll('[data-wiz-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-wiz-law');
      const res = resolveTierInvest(wiz.tierId, wiz.investTierId, wiz.extraRareBoost);
      const list = [...(wiz.darkLaws || [])];
      const idx = list.indexOf(id);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        if (list.length >= res.allowedDarkLaws) {
          showToast(`当前档位最多铭刻 ${res.allowedDarkLaws} 条暗法则，请先取消一条或提高档位/投入`, 'danger');
          return;
        }
        list.push(id);
      }
      wiz.darkLaws = list;
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-fake]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wiz.fakeSanctuaryIdx = Number(btn.getAttribute('data-wiz-fake'));
      commit();
    });
  });

  container.querySelectorAll('[data-wiz-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-wiz-style');
      const st = COMBAT_STYLE_BY_ID[sid];
      if (!st) return;
      wiz.avatarStyleId = st.id;
      wiz.avatarSlots = [...st.defaultSlots];
      wiz.avatarFeintSlot = st.defaultFeintSlot;
      wiz.avatarFeintTell = st.defaultFeintTell;
      commit();
    });
  });

  container.querySelectorAll('[data-slot-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wiz.editingSlotIdx = Number(btn.getAttribute('data-slot-edit'));
      commit();
    });
  });

  container.querySelectorAll('[data-slot-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mvId = btn.getAttribute('data-slot-move');
      wiz.avatarSlots[wiz.editingSlotIdx] = mvId;
      commit();
    });
  });

  container.querySelector('[data-wiz="set-feint-here"]')?.addEventListener('click', () => {
    wiz.avatarFeintSlot = wiz.editingSlotIdx;
    commit();
  });

  container.querySelectorAll('[data-wiz-tell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wiz.avatarFeintTell = btn.getAttribute('data-wiz-tell');
      commit();
    });
  });

  container.querySelector('#btn-create-world')?.addEventListener('click', () => {
    const st = COMBAT_STYLE_BY_ID[wiz.avatarStyleId] || COMBAT_STYLES[0];
    const res = createWorld(state.creator, {
      tierId: wiz.tierId,
      investTierId: wiz.investTierId,
      extraRareBoost: wiz.extraRareBoost,
      darkLaws: wiz.darkLaws,
      fakeSanctuaryIdx: wiz.fakeSanctuaryIdx,
      name: wiz.worldName,
      seed: `W-${Date.now()}`,
      avatarConfig: {
        name: wiz.avatarName || `${state.creator.name} · 界心化身`,
        styleId: st.id,
        main: st.main,
        slots: [...wiz.avatarSlots],
        feintSlot: wiz.avatarFeintSlot,
        feintTell: wiz.avatarFeintTell,
      },
    });
    if (!res.ok) {
      showToast(res.reason || '开天立界失败', 'danger');
      return;
    }
    state.activeWorld = res.world;
    state.selectedStarWorldId = res.world.id;
    showToast(`「${res.world.name}」开天成功！已进入封门发育期，可先落子天道抉择并推进演化！`);
    commit();
  });

  // === 活世界实况控制台事件 ===
  const world = state.activeWorld;
  if (!world) return;

  container.querySelectorAll('[data-genesis-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idxStr, optId] = btn.getAttribute('data-genesis-choice').split(':');
      const res = applyGenesisChoice(world, Number(idxStr), optId);
      if (!res.ok) showToast(res.reason, 'danger');
      else showToast('天道已落子，纪年史与老祖底蕴已改写！');
      commit();
    });
  });

  container.querySelector('[data-act="clock-plus-1"]')?.addEventListener('click', () => {
    advanceClock(world, state.creator, 1);
    showToast(world.phase === 'sealed' ? `封门发育推至 ${world.clockHour}h，三位本土老祖实力大涨！` : `世界时钟推至 ${world.clockHour}h`);
    commit();
  });

  container.querySelector('[data-act="clock-to-open"]')?.addEventListener('click', () => {
    const delta = Math.max(0.1, world.sealHours - world.clockHour);
    advanceClock(world, state.creator, delta);
    showToast('封门圆满！三位护界老祖大成，界门已向诸天洞开！');
    commit();
  });

  container.querySelector('[data-act="clock-to-rush"]')?.addEventListener('click', () => {
    const delta = Math.max(0.1, world.openEndHour - world.clockHour);
    advanceClock(world, state.creator, delta);
    showToast('进入末劫闭门冲刺期（只出不进）！');
    commit();
  });

  container.querySelector('[data-act="clock-to-extract"]')?.addEventListener('click', () => {
    openConfirmDialog({
      title: '推进至炼界萃取结算',
      body: `将直接把「${world.name}」推进至 ${world.totalHours}h 纪元终末，界内未脱身的外来者将随界坍缩化作劫灰，你则炼化世界道果并收回全部增值资源！`,
      confirmText: '立即炼界萃取',
      onConfirm: () => {
        advanceClock(world, state.creator, Math.max(0.1, world.totalHours - world.clockHour));
        showToast('一界坍缩，世界道果已成！');
        commit();
      },
    });
  });

  container.querySelector('[data-act="spawn-5-bots"]')?.addEventListener('click', () => {
    let joined = 0;
    const baseIdx = world.explorers.length;
    EXPLORER_ARCHETYPE_IDS.forEach((aid, i) => {
      const cfg = buildBotExplorerConfig(aid, baseIdx + i, `${world.seed}|wave${baseIdx}`);
      const r = enterWorld(world, cfg);
      if (r.ok) joined += 1;
    });
    if (joined > 0) {
      state.selectedTargetId = world.explorers.find((e) => e.status === 'active')?.id || null;
      showToast(`已投放 ${joined} 名诸天混合强敌入界！点「演进一轮」看他们如何踩坑！`);
    } else {
      showToast('当前阶段不可再入新客', 'danger');
    }
    commit();
  });

  container.querySelector('[data-act="step-all-bots"]')?.addEventListener('click', () => {
    let acted = 0;
    for (const exp of world.explorers) {
      if (exp.status !== 'active') continue;
      if (state.playerRun && state.playerRun.worldId === world.id && state.playerRun.explorerId === exp.id) continue;
      if ((exp.archetype === 'detective_raider' || exp.archetype === 'stealth_assassin') && world.intelMarket.length > 0) {
        buyIntelListing(world, exp.id);
      }
      const act = decideExplorerAction(world, exp);
      stepExplorer(world, state.creator, exp.id, act);
      if (exp.status === 'active' && exp.archetype === 'ranger_broker' && exp.knownLaws.length > 0) {
        for (const lid of exp.knownLaws) {
          if (!exp.postedIntelLaws.includes(lid)) postIntelListing(world, exp.id, lid);
        }
      }
      acted += 1;
      if (world.phase === 'plundered' || world.phase === 'extracted') break;
    }
    showToast(acted > 0 ? `已演进 ${acted} 名域外强敌一轮行动，快看天道实况镜！` : '暂无可演进的域外客');
    commit();
  });

  container.querySelectorAll('[data-select-target]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedTargetId = el.getAttribute('data-select-target');
      commit();
    });
  });

  const getActiveTargetId = () => {
    const active = world.explorers.filter((e) => e.status === 'active');
    return active.find((e) => e.id === state.selectedTargetId)?.id || active[0]?.id || null;
  };

  container.querySelector('[data-act="cast-real-trib"]')?.addEventListener('click', () => {
    const tid = getActiveTargetId();
    const res = creatorIntervene(world, 'heaven_trib', tid, { isFake: false });
    if (!res.ok) showToast(res.reason, 'danger');
    else showToast(res.dodged ? '对方敛息斗篷隐去气机，紫霄劫云落空！' : '已降紫霄真劫云锁死目标！');
    commit();
  });

  container.querySelector('[data-act="cast-fake-trib"]')?.addEventListener('click', () => {
    const tid = getActiveTargetId();
    const res = creatorIntervene(world, 'heaven_trib', tid, { isFake: true });
    if (!res.ok) showToast(res.reason, 'danger');
    else showToast('已降虚晃假劫云，看对方会不会吓得散宝逃窜！');
    commit();
  });

  container.querySelector('[data-act="empower-native"]')?.addEventListener('click', () => {
    const res = creatorIntervene(world, 'empower_native');
    if (!res.ok) showToast(res.reason, 'danger');
    else showToast('天道赐法成功！健在的护界老祖与界心化身战力大涨！');
    commit();
  });

  container.querySelector('[data-act="manual-ambush"]')?.addEventListener('click', () => {
    const tid = getActiveTargetId();
    const prep = prepareAmbushBattle(world, tid);
    if (!prep.ok) {
      showToast(prep.reason, 'danger');
      return;
    }
    openYidaoModal({
      title: prep.title,
      subtitle: prep.subtitle,
      sessionConfig: prep.sessionConfig,
      onFinish: (fightRes) => {
        const out = commitAmbushBattle(world, prep, fightRes);
        showToast(out.winner === 'A' ? '亲临截杀大捷！域外强敌伏诛并反哺押金！' : '对方拼死杀退了你的截杀化身！', out.winner === 'A' ? 'normal' : 'danger');
        commit();
      },
    });
  });

  container.querySelector('[data-act="archive-new"]')?.addEventListener('click', () => {
    state.worldHistory.unshift({
      name: world.name,
      outcome: world.result?.outcome || world.phase,
      netProfitYi: world.result?.creatorNetProfitYi || 0,
    });
    if (state.playerRun && state.playerRun.worldId === world.id) {
      state.playerRun = null;
    }
    state.activeWorld = null;
    state.wizard = createInitialWizard();
    showToast('已归档旧界，可随时再开一方新世界！');
    commit();
  });
}
