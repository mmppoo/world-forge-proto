/**
 * 《这仙我修定了》造世界 · 演化模拟器 真实 Chrome CDP 端到端验收（scripts/e2e-ui-check.mjs）
 *
 * 覆盖：
 * - 390×844 三套本体皮肤（玄墨 a / 玉简 c / 宣纸 b）+ 1280×800 桌面双栏
 * - 造物主创世卷轴（暗法则上限硬拦截、零 <select>）
 * - 造物主开天演化水墨山河六域势图 + 投放 5 域外客 + 上帝之手
 * - 诸天万界星图严格零泄密（禁出现暗法则真名与策略名）
 * - 降临者本体风修仙主屏 + 宗门/活人交互 + 真实拉起双轨道逐回合 4 招弈道盘弹窗
 * - 玩家图鉴抽屉（六大暗法则/生态六域/生存指南）+ 页内古风重开确认弹窗
 * - 严检 consoleErrors===0, pageErrors===0, selectElements===0, horizontalOverflow===0
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOT_DIR = process.env.SHOT_DIR || path.join(ROOT, 'screenshots');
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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-cdp-v4-'));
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
  const heightReport = {};

  client.on('Runtime.exceptionThrown', (params) => {
    pageErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'pageerror');
  });
  client.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      consoleErrors.push((params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });

  const assertPageClean = async (stageLabel, maxScrollHeight = null) => {
    const info = await client.eval(`(() => {
      const app = document.getElementById('app');
      return {
        ui: document.documentElement.dataset.ui || '',
        selectCount: document.querySelectorAll('select').length,
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        bodyScrollW: document.body.scrollWidth,
        scrollH: document.documentElement.scrollHeight,
        appScrollH: app ? app.scrollHeight : 0,
        textLen: document.body.innerText.trim().length,
      };
    })()`);
    heightReport[stageLabel] = {
      ui: info.ui,
      scrollW: info.scrollW,
      clientW: info.clientW,
      scrollH: info.scrollH,
      appScrollH: info.appScrollH,
    };
    if (info.selectCount !== 0) throw new Error(`[${stageLabel}] 检测到 ${info.selectCount} 个禁止使用的 <select>`);
    if (info.scrollW !== info.clientW || info.bodyScrollW > info.clientW) {
      throw new Error(`[${stageLabel}] 横向尺寸异常: scrollW=${info.scrollW}, bodyScrollW=${info.bodyScrollW}, clientW=${info.clientW}`);
    }
    if (maxScrollHeight !== null && info.scrollH > maxScrollHeight) {
      throw new Error(`[${stageLabel}] 页面高度超标：${info.scrollH}px > ${maxScrollHeight}px`);
    }
    if (info.textLen < 40) throw new Error(`[${stageLabel}] 页面内容异常过短`);
    return info;
  };

  const clickSel = async (selector, label = selector) => {
    const ok = await client.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el || el.disabled) return false;
      el.click();
      return true;
    })()`);
    if (!ok) throw new Error(`点击失败或按钮不可用：${label} (${selector})`);
    await sleep(200);
  };

  const clearToasts = () => client.eval(`(() => { const el = document.getElementById('toast-stack'); if (el) el.innerHTML = ''; })()`);

  try {
    await client.setViewport(390, 844, true);
    await client.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(600);
    await client.eval(`localStorage.clear(); location.reload();`);
    await sleep(750);

    // 1. 造物主创世卷轴（390×844 玄墨皮肤）+ 校验暗法则硬上限拦截（2/2 绝不变 3/2！）
    await clickSel('[data-toggle-law="ni_feng"]', '测试点第3条暗法则触发硬拦截');
    const capText = await client.eval(`document.querySelector('.cap-badge')?.textContent || ''`);
    if (!capText.includes('2/2')) throw new Error(`暗法则上限硬拦截异常：${capText}`);
    await clearToasts();
    await assertPageClean('01_creator_genesis_xuanmo_390', 1480);
    shots.push(await client.screenshot('01_creator_genesis_xuanmo_390.png'));

    // 2. 滚到底点「开天辟地」必须自动回顶(scrollY===0) → 封门演化 +1h → 一键演至洞开 → 投放 5 域外客 → 推进 1h
    await client.eval(`window.scrollTo(0, 500)`);
    await sleep(100);
    await clickSel('#btn-open-world', '开天辟地·启动演化');
    const scrollAfterOpen = await client.eval(`window.scrollY`);
    if (scrollAfterOpen !== 0) throw new Error(`开天辟地未自动回顶：scrollY=${scrollAfterOpen}`);
    await clickSel('#btn-clock-1h', '封门演化 +1h');
    await clickSel('#btn-clock-open', '一键演至洞开');
    await clickSel('#btn-spawn-bots', '投放 5 名域外客');
    await clickSel('#btn-clock-1h', '开放推进 +1h (同步演外敌)');
    await clearToasts();
    const mapNodes = await client.eval(`document.querySelectorAll('.ink-map-svg .map-node').length`);
    if (mapNodes !== 6) throw new Error(`水墨山河六域势图节点数异常：${mapNodes}`);
    await assertPageClean('02_creator_sim_live_390', 980);
    shots.push(await client.screenshot('02_creator_sim_live_390.png'));

    // 3. 切换「玉简」(c) 皮肤 + 进入【域外·降生】诸天万界星图（严格零泄密断言！）
    await clickSel('#btn-theme-toggle', '切至宣纸(b)');
    await clickSel('#btn-theme-toggle', '切至玉简(c)');
    await clickSel('[data-role-tab="explorer"]', '切至域外·降生星图');
    await clearToasts();
    const starCheck = await client.eval(`(() => ({
      ui: document.documentElement.dataset.ui,
      worlds: document.querySelectorAll('[data-star-world]').length,
      text: document.body.innerText,
    }))()`);
    if (starCheck.ui !== 'c') throw new Error(`玉简皮肤切换失败：${starCheck.ui}`);
    if (starCheck.worlds < 3) throw new Error(`星图活界数量不足：${starCheck.worlds}`);
    const forbidden = ['逆丹毒', '逆锋劫', '折寿速修', '血祭天道', '绝灵天潮', '贪欲心魔', '均衡演化钓鱼局', '薄投稳守铁壁局', '豪赌裸奔无暗律局'];
    for (const bad of forbidden) {
      if (starCheck.text.includes(bad)) throw new Error(`诸天星图泄密！出现禁用词「${bad}」`);
    }
    await assertPageClean('03_explorer_starmap_yujian_390', 960);
    shots.push(await client.screenshot('03_explorer_starmap_yujian_390.png'));

    // 4. 切换「宣纸」(b) 皮肤 → 择域外活界分神降生 → 闭关修炼 + 游历打探（本体风修仙主屏！）
    await clickSel('#btn-theme-toggle', '切至玄墨(a)');
    await clickSel('#btn-theme-toggle', '切至宣纸(b)');
    const secondStar = await client.eval(`document.querySelectorAll('[data-star-world]')[1]?.getAttribute('data-star-world') || ''`);
    if (secondStar) await clickSel(`[data-star-world="${secondStar}"]`, '选第二座域外活界');
    await clickSel('#btn-enter-world', '分神降生·踏入此界');
    await clickSel('#btn-exp-roam', '游历打探');
    await clickSel('#btn-exp-cultivate', '闭关修炼');
    await clearToasts();
    await assertPageClean('04_explorer_cultivate_xuanzhi_390', 980);
    shots.push(await client.screenshot('04_explorer_cultivate_xuanzhi_390.png'));

    // 5. 校验四签布局（历练/宗门活人/山河迁徙/残碑黑市）+ 拜入该宗留在当前页签 + 无「魔道 · 魔道」重复 + 挑战活修士拉起双轨道弈道盘
    const expTabCount = await client.eval(`document.querySelectorAll('[data-exp-tab]').length`);
    if (expTabCount !== 4) throw new Error(`降临者页签数量应为 4 颗，实测：${expTabCount}`);
    await clickSel('[data-exp-tab="market"]', '切至残碑黑市');
    const marketVisible = await client.eval(`Boolean(document.querySelector('.market-box'))`);
    if (!marketVisible) throw new Error('独立【残碑黑市】页签未首屏展示黑市面板');
    await assertPageClean('04b_explorer_market_390', 980);
    await clickSel('[data-exp-tab="map"]', '切至山河迁徙');
    await assertPageClean('04c_explorer_map_390', 980);
    await clickSel('[data-exp-tab="locals"]', '切至宗门活人');
    const hasDupDemon = await client.eval(`document.body.innerText.includes('魔道 · 魔道')`);
    if (hasDupDemon) throw new Error('检测到宗门属性词条重复「魔道 · 魔道」');
    const hasJoinBtn = await client.eval(`Boolean(document.querySelector('[data-join-sect]:not(:disabled)'))`);
    if (hasJoinBtn) {
      await clickSel('[data-join-sect]:not(:disabled)', '拜入该宗');
      const stayedOnLocals = await client.eval(`document.querySelector('[data-exp-tab="locals"]')?.classList.contains('is-active')`);
      if (!stayedOnLocals) throw new Error('点击「拜入该宗」后未留在【宗门活人】页签！');
    }
    await clickSel('[data-fight-npc]', '斩杀夺宝(弈道盘)');
    await clearToasts();
    const ydCheck = await client.eval(`(() => ({
      roundTxt: document.querySelector('.yd-round-pill')?.textContent || '',
      tracks: document.querySelectorAll('.yd-track-block').length,
      choices: document.querySelectorAll('[data-yidao-choice]').length,
      minBtnH: Math.min(...Array.from(document.querySelectorAll('.yd-choice-btn')).map((b) => b.getBoundingClientRect().height)),
    }))()`);
    if (!ydCheck.roundTxt.includes('第 1 /')) throw new Error(`弈道盘跳过了第 1 回合！${ydCheck.roundTxt}`);
    if (ydCheck.tracks !== 2) throw new Error(`弈道盘双轨道数量异常：${ydCheck.tracks}`);
    if (ydCheck.choices !== 5) throw new Error(`弈道盘拆招按钮数量异常：${ydCheck.choices}`);
    if (ydCheck.minBtnH < 42) throw new Error(`弈道盘拆招按钮高度不足，存在裁切风险：${ydCheck.minBtnH}px`);
    await assertPageClean('05_yidao_dual_track_390');
    shots.push(await client.screenshot('05_yidao_dual_track_390.png'));

    // 手点 1 次中性拆招 → 再一键自动打完 → 收剑定局
    await clickSel('[data-yidao-choice="counter_guard"]', '硬挡减伤');
    await clickSel('[data-yidao-act="auto-finish"]', '一键自动打完');
    await clickSel('[data-yidao-act="commit-close"]', '收剑定局');

    // 6. 打开玩家图鉴抽屉（六大暗法则 + 生态六域 + 生存指南，以及底部校验入口）
    await clickSel('#btn-open-codex', '打开图鉴');
    await clearToasts();
    const codexTxt = await client.eval(`document.querySelector('#drawer-modal')?.innerText || ''`);
    if (!codexTxt.includes('逆丹毒') || !codexTxt.includes('破律绝招')) {
      throw new Error('图鉴缺少六大暗法则玩家指南内容');
    }
    await assertPageClean('06_codex_drawer_390');
    shots.push(await client.screenshot('06_codex_drawer_390.png'));
    await clickSel('[data-close-drawer]', '关闭图鉴');

    // 验证「重开」按钮走页内古风二次确认弹窗（非原生 confirm）
    await clickSel('#btn-reset-all', '点重开触发页内古风二次确认');
    const hasCustomConfirm = await client.eval(`Boolean(document.querySelector('#btn-confirm-reset-yes'))`);
    if (!hasCustomConfirm) throw new Error('重开按钮未弹出页内古风二次确认弹窗！');
    await clickSel('[data-close-drawer]', '取消重开');

    // 7. 切回造物主活世界 → 390×844 宣纸皮肤实拍（水墨山河图 + 深檀木顶栏/HUD）
    await clickSel('[data-role-tab="creator"]', '切回造物主');
    await clearToasts();
    await assertPageClean('07_creator_sim_xuanzhi_390', 980);
    shots.push(await client.screenshot('07_creator_sim_xuanzhi_390.png'));

    // 8. 切至 1280×800 桌面双栏（玄墨皮肤）并验收水墨山河图 + 编年史双栏布局
    await clickSel('#btn-theme-toggle', '切至玉简(c)');
    await clickSel('#btn-theme-toggle', '切至玄墨(a)');
    await client.setViewport(1280, 800, false);
    await clearToasts();
    await assertPageClean('08_desktop_sim_dual_1280', 860);
    shots.push(await client.screenshot('08_desktop_sim_dual_1280.png'));

    if (consoleErrors.length > 0) throw new Error(`Console Errors: ${consoleErrors.join(' | ')}`);
    if (pageErrors.length > 0) throw new Error(`Page Errors: ${pageErrors.join(' | ')}`);

    console.log(JSON.stringify({
      ok: true,
      consoleErrors: 0,
      pageErrors: 0,
      selectElements: 0,
      horizontalOverflow: 0,
      themesVerified: ['a(玄墨)', 'b(宣纸)', 'c(玉简)'],
      heightReport,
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
