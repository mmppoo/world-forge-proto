/**
 * 造世界 + 弈道盘双视角沙盒 · 真实 Chrome 端到端全流程点击验收与高清截图（零依赖 CDP）
 * 覆盖：390×844 竖屏单栏 + 1280×800 桌面双栏 + 玄墨金/宣纸朱双主题 + 完整双视角交互 + 手打弈道盘 + 60 场实时模拟。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOT_DIR = process.env.SHOT_DIR || path.join(ROOT, 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    await sleep(140);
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

async function launchChrome() {
  const bin = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-cdp-'));
  const port = 9450 + Math.floor(Math.random() * 300);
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

  let targets = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json`);
      if (r.ok) { targets = await r.json(); break; }
    } catch { /* retry */ }
    await sleep(100);
  }
  if (!targets) {
    proc.kill('SIGKILL');
    throw new Error('Chrome CDP 连接失败');
  }
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  return { proc, client, userDataDir };
}

async function main() {
  const port = 4149;
  const serverProc = await startLocalServer(port);
  const { proc: chromeProc, client, userDataDir } = await launchChrome();
  const consoleErrors = [];
  const pageErrors = [];
  const shots = [];

  client.on('Runtime.exceptionThrown', (params) => {
    pageErrors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'pageerror');
  });
  client.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      consoleErrors.push((params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });

  const assertPageClean = async (stageLabel) => {
    const info = await client.eval(`(() => ({
      selectCount: document.querySelectorAll('select').length,
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      bodyScrollW: document.body.scrollWidth,
      textLen: document.body.innerText.trim().length,
    }))()`);
    if (info.selectCount !== 0) throw new Error(`[${stageLabel}] 检测到 ${info.selectCount} 个禁止使用的 <select> 元素`);
    if (info.scrollW > info.clientW || info.bodyScrollW > info.clientW) {
      throw new Error(`[${stageLabel}] 发生横向溢出: scrollW=${info.scrollW}, bodyScrollW=${info.bodyScrollW}, clientW=${info.clientW}`);
    }
    if (info.textLen < 40) throw new Error(`[${stageLabel}] 页面渲染异常（文本过短）`);
    return info;
  };

  const clickSel = async (selector, label = selector) => {
    const ok = await client.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el || el.disabled) return false;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.click();
      return true;
    })()`);
    if (!ok) throw new Error(`点击失败或按钮不可用：${label} (${selector})`);
    await sleep(180);
  };

  try {
    await client.setViewport(390, 844, true);
    await client.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(600);
    await client.eval(`localStorage.clear(); location.reload();`);
    await sleep(700);

    // 1. 造物主开天向导（390×844 玄墨金）
    await assertPageClean('01_creator_setup_390');
    shots.push(await client.screenshot('01_creator_setup_390.png'));

    // 选二阶中千世界 + 点选开天立界
    await clickSel('[data-wiz-tier="tier2"]', '选二阶世界');
    await clickSel('[data-wiz-invest="standard"]', '选标准均衡投入');
    await clickSel('#btn-create-world', '耗资开天辟立新界');

    // 点完 3 道创世天启抉择
    await clickSel('[data-genesis-choice="0:sacrifice_yield"]', '第一天启');
    await clickSel('[data-genesis-choice="1:gain_authority"]', '第二天启');
    await clickSel('[data-genesis-choice="2:iron_wall"]', '第三天启');

    // 洞开界门 → 投入 5 人混合大军 → 推进 1 轮机器人 → 降真劫云预警
    await clickSel('[data-act="clock-to-open"]', '即刻洞开界门');
    await clickSel('[data-act="spawn-5-bots"]', '一键投入5人混合大军');
    await clickSel('[data-act="step-all-bots"]', '推进1轮机器人行动');
    await clickSel('[data-act="step-all-bots"]', '再推进1轮机器人行动');
    await clickSel('[data-act="cast-real-trib"]', '降紫霄真劫云预警');
    await client.eval('window.scrollTo(0, 0)');
    await sleep(160);

    // 2. 造物主守界实况控制台（390×844）
    await assertPageClean('02_creator_console_390');
    shots.push(await client.screenshot('02_creator_console_390.png'));

    // 3. 切至【降临者 · 诸天万界星图】
    await clickSel('[data-tab="explorer"]', '切至降临者诸天星图');
    await client.eval('window.scrollTo(0, 0)');
    await sleep(160);
    // 验证星图卡片数量 >= 3（1 自造活界 + 2 AI 世界）且不泄露暗法则真名
    const starCheck = await client.eval(`(() => ({
      worlds: document.querySelectorAll('[data-star-world]').length,
      text: document.body.innerText,
    }))()`);
    if (starCheck.worlds < 3) throw new Error(`诸天星图世界数量不足：${starCheck.worlds}`);
    if (starCheck.text.includes('逆丹毒') || starCheck.text.includes('伪道宗门')) {
      throw new Error('星图违背盲盒原则：泄露了暗法则真名！');
    }
    await assertPageClean('03_starmap_390');
    shots.push(await client.screenshot('03_starmap_390.png'));

    // 4. 分神降生进入自己造的活世界并走三幕异界修仙
    await clickSel('#btn-enter-world', '分神降生此界');
    await clickSel('[data-exp-join="2"]', '拜入破败旧道遗脉');
    await clickSel('[data-exp-step="read_clues"]', '探查残碑与异象');
    await clickSel('[data-exp-step="cultivate_steady"]', '稳健闭关冲境');
    await clickSel('[data-exp-step="explore"]', '游历探宝');
    await client.eval('window.scrollTo(0, 0)');
    await sleep(160);
    await assertPageClean('04_explorer_3acts_390');
    shots.push(await client.screenshot('04_explorer_3acts_390.png'));

    // 5. 手打攻打阵眼 → 拉起全局可视化手打「弈道盘」弹窗！
    await clickSel('[data-assault-node="0"]', '手打破青龙镇灵阵眼');
    await sleep(220);
    await assertPageClean('05_yidao_battle_390');
    shots.push(await client.screenshot('05_yidao_battle_390.png'));

    // 在手打弈道盘中亲手点 1 次临场变招，再点一键自动打完 + 收剑定局！
    const hasCounterBtn = await client.eval(`Boolean(document.querySelector('[data-choice="counter_guard"]'))`);
    if (hasCounterBtn) {
      await clickSel('[data-choice="counter_guard"]', '亲手点击临场变招');
    }
    const hasAutoBtn = await client.eval(`Boolean(document.querySelector('[data-yidao="auto-finish"]'))`);
    if (hasAutoBtn) {
      await clickSel('[data-yidao="auto-finish"]', '一键自动打完本场');
    }
    await clickSel('[data-yidao="commit-close"]', '收剑定局结算战果');
    await sleep(180);

    // 6. 切至【沙盘推演 · 弈道盘切磋与 600 场模拟报告】并实跑 60 场即时模拟
    await clickSel('[data-tab="sandbox"]', '切至沙盘推演');
    await sleep(300);
    await clickSel('#btn-run-live-sim', '浏览器实跑60场即时模拟');
    await sleep(250);
    await client.eval(`(() => {
      const el = document.querySelector('.jade-card');
      if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' });
      window.scrollBy(0, -110);
    })()`);
    await sleep(160);
    await assertPageClean('06_sim_dashboard_390');
    shots.push(await client.screenshot('06_sim_dashboard_390.png'));

    // 7. 桌面宽屏双栏（1280×800）验收：切回造物主守界实况
    await clickSel('[data-tab="creator"]', '切回造物主视图');
    await client.setViewport(1280, 800, false);
    await client.eval('window.scrollTo(0, 0)');
    await sleep(220);
    await assertPageClean('07_desktop_dual_1280');
    shots.push(await client.screenshot('07_desktop_dual_1280.png'));

    // 8. 切回 390×844 并一键切换「宣纸朱」浅色古风皮肤
    await client.setViewport(390, 844, true);
    await clickSel('#btn-theme-toggle', '切至宣纸朱皮肤');
    await client.eval('window.scrollTo(0, 0)');
    await sleep(200);
    const themeNow = await client.eval(`document.documentElement.getAttribute('data-theme')`);
    if (themeNow !== 'paper') throw new Error(`宣纸朱皮肤未生效：${themeNow}`);
    await assertPageClean('08_paper_theme_390');
    shots.push(await client.screenshot('08_paper_theme_390.png'));

    if (consoleErrors.length > 0) throw new Error(`Console Errors: ${consoleErrors.join(' | ')}`);
    if (pageErrors.length > 0) throw new Error(`Page Errors: ${pageErrors.join(' | ')}`);

    console.log(JSON.stringify({
      ok: true,
      consoleErrors: 0,
      pageErrors: 0,
      selectElements: 0,
      horizontalOverflow: 0,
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
