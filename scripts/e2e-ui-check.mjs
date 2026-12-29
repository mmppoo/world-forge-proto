/**
 * 《这仙我修定了》造世界 · V6 本体级 16-bit 像素 UI 真实 Chrome CDP 端到端验收（scripts/e2e-ui-check.mjs）
 *
 * 严格校验：
 * - consoleErrors===0, pageErrors===0, selectElements===0, 全部 390px 页面 scrollWidth===390
 * - 全部 16-bit 像素画布 width>0 且像素非全黑（真实渲染）
 * - 底部 4 格像素图标导航（演世/活人/入侵/编年 & 历练/宗门/六域/黑市）齐全
 * - 暗法则上限硬拦截、开天回顶、星图严格零泄密、拜宗不踢页、无重复词条、16-bit 斗法舞台首合不跳过
 * - 自动拍摄 10 张覆盖三皮肤（玄金/宣纸/青铜）与桌面端的真机截图供逐张肉眼验收
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_SHOT_DIR = path.join(ROOT, 'screenshots');
const SHOT_DIR = process.env.SHOT_DIR || DEFAULT_SHOT_DIR;

fs.rmSync(SHOT_DIR, { recursive: true, force: true });
fs.mkdirSync(SHOT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('未找到本机 Chrome/Chromium');
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
      this.ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message));
          else res(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) fn(msg.params);
        }
      });
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result?.value;
  }
  async setViewport(width, height, mobile = true) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile,
    });
    await sleep(180);
  }
  async screenshot(name) {
    const outPath = path.join(SHOT_DIR, name);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    return outPath;
  }
  close() {
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

async function startLocalServer(port) {
  const proc = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.ok) return proc;
    } catch { /* wait */ }
    await sleep(100);
  }
  proc.kill('SIGKILL');
  throw new Error('server.mjs 启动超时');
}

async function launchChromeWithRetry(maxAttempts = 3) {
  const bin = findChrome();
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-cdp-v6-'));
    const port = await getFreePort();
    const proc = spawn(bin, [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=1280,900',
      'about:blank',
    ], { stdio: 'ignore' });

    try {
      let targets = null;
      for (let i = 0; i < 70; i++) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/json`);
          if (r.ok) { targets = await r.json(); break; }
        } catch { /* retry */ }
        await sleep(120);
      }
      if (!targets || !targets.length) throw new Error('Chrome CDP 目标列表为空');
      const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
      const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
      await client.connect();
      await client.send('Page.enable');
      await client.send('Runtime.enable');
      await client.send('Log.enable');
      return { proc, client, userDataDir };
    } catch (err) {
      lastErr = err;
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
      await sleep(300);
    }
  }
  throw lastErr || new Error('Chrome CDP 启动失败');
}

async function main() {
  const port = await getFreePort();
  const serverProc = await startLocalServer(port);
  const { proc: chromeProc, client, userDataDir } = await launchChromeWithRetry(3);
  const consoleErrors = [];
  const pageErrors = [];
  const shots = [];
  const report = {};

  client.on('Runtime.exceptionThrown', (params) => {
    pageErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'pageerror');
  });
  client.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      consoleErrors.push((params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });

  const assertCanvasAlive = async (selector, label) => {
    const res = await client.eval(`(() => {
      const cv = document.querySelector(${JSON.stringify(selector)});
      if (!cv) return { ok: false, reason: 'canvas not found' };
      const rect = cv.getBoundingClientRect();
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let nonDark = 0;
      let sum = 0;
      for (let i = 0; i < data.length; i += 16) {
        const lum = data[i] + data[i + 1] + data[i + 2];
        sum += lum;
        if (lum > 45) nonDark++;
      }
      return { ok: cv.width > 0 && cv.height > 0 && rect.width > 100 && nonDark > 20, w: cv.width, h: cv.height, rectW: Math.round(rect.width), nonDark, avgLum: Math.round(sum / (data.length / 16)) };
    })()`);
    if (!res.ok) throw new Error(`[${label}] 像素画布校验失败: ${JSON.stringify(res)}`);
    return res;
  };

  const assertPageClean = async (stageLabel) => {
    const info = await client.eval(`(() => ({
      ui: document.documentElement.dataset.ui || '',
      selectCount: document.querySelectorAll('select').length,
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      bodyScrollW: document.body.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      textLen: document.body.innerText.trim().length,
      segBars: document.querySelectorAll('#mobile-hud .mhud-seg-track').length,
    }))()`);
    report[stageLabel] = info;
    if (info.selectCount !== 0) throw new Error(`[${stageLabel}] 检测到 ${info.selectCount} 个禁止使用的 <select>`);
    if (info.scrollW !== info.clientW || info.bodyScrollW > info.clientW) {
      throw new Error(`[${stageLabel}] 横向溢出: scrollW=${info.scrollW}, bodyScrollW=${info.bodyScrollW}, clientW=${info.clientW}`);
    }
    if (info.segBars !== 3) throw new Error(`[${stageLabel}] 顶部 HUD 应为 3 根分格像素条，实测 ${info.segBars}`);
    if (info.textLen < 40) throw new Error(`[${stageLabel}] 页面内容异常过短`);
    const badToken = await client.eval(`(() => {
      const t = document.body.innerText;
      if (t.includes('undefined')) return 'undefined';
      if (t.includes('NaN')) return 'NaN';
      return '';
    })()`);
    if (badToken) throw new Error(`[${stageLabel}] 检测到异常文本 "${badToken}"`);
    return info;
  };

  const assertBottomNav4 = async (label) => {
    const navInfo = await client.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('#mobile-nav .mnav-btn'));
      return {
        count: btns.length,
        svgs: btns.filter((b) => b.querySelector('svg.px-icon')).length,
        labels: btns.map((b) => b.innerText.trim()),
      };
    })()`);
    if (navInfo.count !== 4 || navInfo.svgs !== 4) {
      throw new Error(`[${label}] 底部 4 格像素图标导航异常: ${JSON.stringify(navInfo)}`);
    }
  };

  const clickSel = async (selector, label = selector) => {
    const ok = await client.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el || el.disabled) return false;
      el.click();
      return true;
    })()`);
    if (!ok) {
      throw new Error(`点击失败或按钮不可用：${label} (${selector}) | pageErrors=${JSON.stringify(pageErrors)} | consoleErrors=${JSON.stringify(consoleErrors)}`);
    }
    await sleep(220);
  };

  const switchSkinViaMenu = async (uiId) => {
    await clickSel('#btn-open-menu', '打开道途菜单');
    await clickSel(`[data-pick-ui="${uiId}"]`, `切换皮肤 ${uiId}`);
    await clickSel('[data-close-drawer]', '关闭道途菜单');
    await sleep(160);
  };

  const clearToasts = () => client.eval(`(() => { const el = document.getElementById('toast-stack'); if (el) el.innerHTML = ''; })()`);

  try {
    await client.setViewport(390, 844, true);
    await client.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(800);
    await client.eval(`localStorage.clear(); location.reload();`);
    await sleep(900);

    // 1. 01_creator_genesis_xuanjin_390.png（玄金创世页：界海古镜画布 + 立体像素框 + 鎏金开天大钮）
    await clickSel('[data-toggle-law="ni_feng"]', '点第3条暗法则触发硬拦截');
    const capText = await client.eval(`document.querySelector('.cap-badge')?.textContent || ''`);
    if (!capText.includes('2/2')) throw new Error(`暗法则上限硬拦截异常：${capText}`);
    await clearToasts();
    await assertCanvasAlive('#genesis-mirror-canvas', '01 界海古镜画布');
    await assertPageClean('01_creator_genesis_xuanjin_390');
    shots.push(await client.screenshot('01_creator_genesis_xuanjin_390.png'));

    // 2. 02_creator_sim_xuanjin_390.png（玄金造物主演世页：印章顶栏 + 分格HUD + 六域像素山河画布 + 底部4格像素导航）
    await client.eval(`window.scrollTo(0, 420)`);
    await sleep(80);
    await clickSel('#btn-open-world', '开天辟地·封门演世');
    const scrollAfterOpen = await client.eval(`window.scrollY`);
    if (scrollAfterOpen !== 0) throw new Error(`开天辟地未自动回顶：scrollY=${scrollAfterOpen}`);
    await clickSel('#btn-clock-1h', '演化推进 +1h');
    await clickSel('#btn-clock-open', '一键演至洞开');
    await clickSel('#btn-spawn-bots', '投放 5 域外客');
    await clickSel('#btn-clock-1h', '推进 +1h 同步演外敌');
    await clearToasts();
    await assertCanvasAlive('#creator-sixmap-canvas', '02 六域山河像素画布');
    await assertBottomNav4('02 造物主底栏');
    await assertPageClean('02_creator_sim_xuanjin_390');
    shots.push(await client.screenshot('02_creator_sim_xuanjin_390.png'));

    // 3. 03_creator_people_xuanjin_390.png（玄金造物主活人谱：像素小人头像 + 虚线名册）
    await clickSel('[data-creator-nav="people"]', '底栏切活人谱');
    await clearToasts();
    const avCount = await client.eval(`document.querySelectorAll('.px-avatar').length`);
    if (avCount < 3) throw new Error(`活人谱像素小人头像数量异常：${avCount}`);
    await assertPageClean('03_creator_people_xuanjin_390');
    shots.push(await client.screenshot('03_creator_people_xuanjin_390.png'));

    // 4. 04_creator_sim_xuanzhi_390.png（宣纸皮肤演世页：深檀木顶底栏 + 素宣纸卷 + 朱砂高亮）
    await clickSel('[data-creator-nav="sim"]', '底栏回演世');
    await switchSkinViaMenu('b');
    await clearToasts();
    await assertCanvasAlive('#creator-sixmap-canvas', '04 宣纸六域画布');
    await assertPageClean('04_creator_sim_xuanzhi_390');
    shots.push(await client.screenshot('04_creator_sim_xuanzhi_390.png'));

    // 5. 05_explorer_starmap_qingtong_390.png（青铜玉简皮肤星图页：3面发光古界镜画布 + 令符 + 严格零泄密）
    await switchSkinViaMenu('c');
    await clickSel('#btn-role-switch', '切至域外降生星图');
    await clearToasts();
    await assertCanvasAlive('#starmap-mirrors-canvas', '05 三古界镜画布');
    const starCheck = await client.eval(`(() => ({
      ui: document.documentElement.dataset.ui,
      worlds: document.querySelectorAll('.star-card').length,
      text: document.body.innerText,
    }))()`);
    if (starCheck.ui !== 'c') throw new Error(`青铜皮肤切换失败：${starCheck.ui}`);
    if (starCheck.worlds < 3) throw new Error(`星图活界数量不足：${starCheck.worlds}`);
    const forbidden = ['逆丹毒', '逆锋劫', '折寿速修', '血祭天道', '绝灵天潮', '贪欲心魔', '均衡演化钓鱼局', '薄投稳守铁壁局', '豪赌裸奔无暗律局'];
    for (const bad of forbidden) {
      if (starCheck.text.includes(bad)) throw new Error(`诸天星图泄密！出现禁用词「${bad}」`);
    }
    await assertPageClean('05_explorer_starmap_qingtong_390');
    shots.push(await client.screenshot('05_explorer_starmap_qingtong_390.png'));

    // 6. 06_explorer_cultivate_xuanjin_390.png（玄金异界修仙页：异界像素风景小人画布 + 风闻条 + 叙事框 + 2×3行动格 + 底栏）
    await switchSkinViaMenu('a');
    const secondStar = await client.eval(`document.querySelectorAll('.star-card')[1]?.getAttribute('data-star-world') || ''`);
    if (secondStar) await clickSel(`.star-card[data-star-world="${secondStar}"]`, '选第二座域外活界');
    await clickSel('#btn-enter-world', '分神降生踏入此界');
    await clickSel('#btn-exp-roam', '游历打探');
    await clickSel('#btn-exp-cultivate', '闭关修炼');
    await clearToasts();
    await assertCanvasAlive('#exp-region-canvas', '06 异界实景画布');
    await assertBottomNav4('06 降临者底栏');
    await assertPageClean('06_explorer_cultivate_xuanjin_390');
    shots.push(await client.screenshot('06_explorer_cultivate_xuanjin_390.png'));

    // 7. 07_explorer_market_xuanzhi_390.png（宣纸残碑黑市页：独立底栏直达 + 破律绝招 + 情报挂单）
    await switchSkinViaMenu('b');
    await clickSel('[data-explorer-nav="market"]', '底栏切黑市');
    await clearToasts();
    const marketOk = await client.eval(`Boolean(document.querySelector('.market-box'))`);
    if (!marketOk) throw new Error('黑市页未渲染 .market-box');
    await assertPageClean('07_explorer_market_xuanzhi_390');
    shots.push(await client.screenshot('07_explorer_market_xuanzhi_390.png'));

    // 8. 08_yidao_pixel_battle_390.png（16-bit 像素斗法舞台弹窗）
    // 先验证宗门页拜入留在当前页且无重复词条，再切玄金皮肤拍斗法舞台
    await clickSel('[data-explorer-nav="sect"]', '底栏切宗门');
    const hasDupDemon = await client.eval(`document.body.innerText.includes('魔道 · 魔道')`);
    if (hasDupDemon) throw new Error('检测到宗门属性词条重复「魔道 · 魔道」');
    const hasJoinBtn = await client.eval(`Boolean(document.querySelector('[data-join-sect]:not(:disabled)'))`);
    if (hasJoinBtn) {
      await clickSel('[data-join-sect]:not(:disabled)', '拜入该宗');
      const stayedOnSect = await client.eval(`document.querySelector('[data-explorer-nav="sect"]')?.classList.contains('is-active')`);
      if (!stayedOnSect) throw new Error('点击「拜入该宗」后未留在【宗门】页签！');
    }
    await switchSkinViaMenu('a');
    await clickSel('[data-fight-npc]', '斩杀夺宝(弈道盘)');
    await clearToasts();
    await assertCanvasAlive('#yidao-battle-canvas', '08 16-bit像素斗法舞台');
    const ydCheck = await client.eval(`(() => ({
      roundTxt: document.querySelector('.yd-round-pill')?.textContent || '',
      tracks: document.querySelectorAll('.yd-track-block').length,
      choices: document.querySelectorAll('[data-yidao-choice]').length,
      minBtnH: Math.min(...Array.from(document.querySelectorAll('.yd-choice-btn')).map((b) => b.getBoundingClientRect().height)),
    }))()`);
    if (!ydCheck.roundTxt.includes('第 1 /')) throw new Error(`弈道盘跳过了第 1 回合！${ydCheck.roundTxt}`);
    if (ydCheck.tracks !== 2) throw new Error(`弈道盘双轨道数量异常：${ydCheck.tracks}`);
    if (ydCheck.choices !== 5) throw new Error(`弈道盘拆招按钮数量异常：${ydCheck.choices}`);
    if (ydCheck.minBtnH < 42) throw new Error(`弈道盘拆招按钮高度不足：${ydCheck.minBtnH}px`);
    await assertPageClean('08_yidao_pixel_battle_390');
    shots.push(await client.screenshot('08_yidao_pixel_battle_390.png'));

    // 手点 1 次拆招 → 一键打完 → 收剑定局
    await clickSel('[data-yidao-choice="counter_guard"]', '硬挡减伤');
    await clickSel('[data-yidao-act="auto-finish"]', '一键自动打完');
    await clickSel('[data-yidao-act="commit-close"]', '收剑定局');

    // 9. 09_menu_and_assets_390.png（道途菜单抽屉 + 验证页内古风重开确认）
    await clickSel('#btn-open-menu', '打开道途菜单');
    await clearToasts();
    await assertPageClean('09_menu_and_assets_390');
    shots.push(await client.screenshot('09_menu_and_assets_390.png'));
    await clickSel('[data-menu-go="confirm-reset"]', '校验页内古风重开确认');
    const hasCustomConfirm = await client.eval(`Boolean(document.querySelector('#btn-confirm-reset-yes'))`);
    if (!hasCustomConfirm) throw new Error('未弹出页内古风重开确认弹窗！');
    await clickSel('[data-close-drawer]', '关闭确认弹窗');

    // 10. 10_desktop_1280.png（1280×800 桌面端视图：玄金造物主演世双栏）
    await clickSel('#btn-role-switch', '切回造物主演世');
    await client.setViewport(1280, 800, false);
    await clearToasts();
    await assertCanvasAlive('#creator-sixmap-canvas', '10 桌面端六域画布');
    await assertPageClean('10_desktop_1280');
    shots.push(await client.screenshot('10_desktop_1280.png'));

    if (consoleErrors.length > 0) throw new Error(`Console Errors: ${consoleErrors.join(' | ')}`);
    if (pageErrors.length > 0) throw new Error(`Page Errors: ${pageErrors.join(' | ')}`);

    console.log(JSON.stringify({
      ok: true,
      consoleErrors: 0,
      pageErrors: 0,
      selectElements: 0,
      horizontalOverflow: 0,
      themesVerified: ['a(玄金)', 'b(宣纸)', 'c(青铜)'],
      report,
      screenshots: shots,
    }, null, 2));
  } finally {
    client.close();
    try { chromeProc.kill('SIGKILL'); } catch { /* ignore */ }
    try { serverProc.kill('SIGKILL'); } catch { /* ignore */ }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((err) => {
  console.error('[E2E FAIL]', err);
  process.exit(1);
});
