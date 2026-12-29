/**
 * 4×4 单屏活沙盘 · 真实 Chrome 端到端全流程点击验收与严格单屏硬断言（零依赖 CDP）
 * 断言：consoleErrors===0, pageErrors===0, selectElements===0, horizontalOverflow===0,
 *       390×844 主屏 scrollHeight <= 920px, 星图零暗法则/策略术语泄密。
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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-cdp-v3-'));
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
      const main = document.getElementById('main-stage');
      return {
        selectCount: document.querySelectorAll('select').length,
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        bodyScrollW: document.body.scrollWidth,
        scrollH: document.documentElement.scrollHeight,
        bodyScrollH: document.body.scrollHeight,
        appScrollH: app ? app.scrollHeight : 0,
        mainScrollH: main ? main.scrollHeight : 0,
        textLen: document.body.innerText.trim().length,
      };
    })()`);
    heightReport[stageLabel] = {
      docScrollH: info.scrollH,
      bodyScrollH: info.bodyScrollH,
      appScrollH: info.appScrollH,
      mainScrollH: info.mainScrollH,
    };
    if (info.selectCount !== 0) throw new Error(`[${stageLabel}] 检测到 ${info.selectCount} 个禁止使用的 <select> 元素`);
    if (info.scrollW > info.clientW || info.bodyScrollW > info.clientW) {
      throw new Error(`[${stageLabel}] 发生横向溢出: scrollW=${info.scrollW}, bodyScrollW=${info.bodyScrollW}, clientW=${info.clientW}`);
    }
    if (maxScrollHeight !== null) {
      const actualH = Math.max(info.scrollH, info.bodyScrollH, info.appScrollH);
      if (actualH > maxScrollHeight) {
        throw new Error(`[${stageLabel}] 违反严格单屏硬断言！实测高度 ${actualH}px > ${maxScrollHeight}px`);
      }
    }
    if (info.textLen < 30) throw new Error(`[${stageLabel}] 页面渲染异常（文本过短）`);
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
    await sleep(220);
  };

  const clearToasts = () => client.eval(`(() => { const el = document.getElementById('toast-stack'); if (el) el.innerHTML = ''; })()`);

  try {
    await client.setViewport(390, 844, true);
    await client.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await sleep(600);
    await client.eval(`localStorage.clear(); location.reload();`);
    await sleep(750);

    // 1. 造物主摆盘态（390×844 玄墨金 · 严格单屏 <= 920px）
    const synLinesCount = await client.eval(`document.querySelectorAll('.synergy-svg .syn-beam').length`);
    if (synLinesCount < 3) throw new Error(`造物主默认神局未渲染足够 SVG 连锁光束：${synLinesCount}`);
    await assertPageClean('01_creator_board_build_390', 920);
    shots.push(await client.screenshot('01_creator_board_build_390.png'));

    // 点击「封门开界」→ 推进 1h 看老祖破境 → 封门圆满开界 → 投放 5 外敌 → 演进 3 步制造活战场与白骨残灯
    await clickSel('#btn-open-world', '封门开界');
    await clickSel('#btn-clock-1h', '封门推进1h');
    await clickSel('#btn-clock-open', '封门圆满开界');
    await clickSel('#btn-spawn-bots', '投放5外敌');
    for (let s = 0; s < 3; s++) {
      const canStep = await client.eval(`Boolean(document.querySelector('#btn-step-bots:not([disabled])'))`);
      if (canStep) await clickSel('#btn-step-bots', `演进第${s + 1}步`);
    }
    await clearToasts();
    await sleep(160);

    // 2. 造物主守界态（390×844 玄墨金 · 上帝视角看小旗+白骨灯 · 严格单屏 <= 920px）
    await assertPageClean('02_creator_board_live_390', 920);
    shots.push(await client.screenshot('02_creator_board_live_390.png'));

    // 3. 切换【闯异界】诸天星图 · 严格零泄密 + 单屏断言
    await clickSel('[data-role-tab="explorer"]', '切至闯异界诸天星图');
    await sleep(180);
    const starCheck = await client.eval(`(() => ({
      worlds: document.querySelectorAll('[data-star-world]').length,
      text: document.body.innerText,
    }))()`);
    if (starCheck.worlds < 3) throw new Error(`诸天星图活界数量不足：${starCheck.worlds}`);
    const forbidden = ['逆丹毒', '逆锋劫', '折寿道', '伪道血祭', '伪道宗门', '贪婪迷雾', '绝灵死域', '均衡钓鱼', '薄投稳守', '豪赌裸奔'];
    for (const bad of forbidden) {
      if (starCheck.text.includes(bad)) {
        throw new Error(`诸天星图泄密！出现禁用词「${bad}」`);
      }
    }
    await clearToasts();
    await assertPageClean('03_explorer_starmap_390', 920);
    shots.push(await client.screenshot('03_explorer_starmap_390.png'));

    // 4. 择第 2 座自带白骨残灯的域外活界（青冥劫墟）分神降生 → 踩 (0,0) 灵泉取清泉水 → 踩 (0,1) 枯药魔教亮起「炼清泉破毒教！」+ 四邻扫雷感知 + 迷雾白骨残灯！
    const secondStar = await client.eval(`document.querySelectorAll('[data-star-world]')[1]?.getAttribute('data-star-world') || ''`);
    if (secondStar) await clickSel(`[data-star-world="${secondStar}"]`, '选青冥劫墟');
    await clickSel('#btn-enter-world', '分神降生');
    await clickSel('[data-fog-cell="0,0"]', '首步降生(0,0)太初灵泉');
    await clickSel('[data-fog-cell="0,1"]', '踏入(0,1)枯药魔教激活炼清泉破毒教');
    await clearToasts();
    await sleep(180);
    await assertPageClean('04_explorer_fog_board_390', 920);
    shots.push(await client.screenshot('04_explorer_fog_board_390.png'));

    // 5. 触发金色反利用大招「炼清泉破毒教！」，再手打斩枯药魔教老祖 → 拉起 4 招弈道盘弹窗！
    const hasCp = await client.eval(`Boolean(document.querySelector('[data-exp-act="counterplay"]'))`);
    if (hasCp) await clickSel('[data-exp-act="counterplay"]', '触发炼清泉破毒教');
    const hasGuardFight = await client.eval(`Boolean(document.querySelector('[data-exp-act="fight-guardian"]'))`);
    if (hasGuardFight) {
      await clickSel('[data-exp-act="fight-guardian"]', '斩老祖(手打弈道盘)');
    } else {
      await clickSel('#btn-open-sandbox', '打开鉴弹窗');
      await clickSel('[data-sb-tab="duel"]', '切至1v1切磋');
      await clickSel('#btn-launch-duel', '拉起弈道盘1v1');
    }
    await clearToasts();
    await sleep(220);
    await assertPageClean('05_yidao_battle_390');
    shots.push(await client.screenshot('05_yidao_battle_390.png'));

    // 手点 1 次临场拆招 → 一键自动打完 → 收剑定局
    const hasChoice = await client.eval(`Boolean(document.querySelector('[data-yidao-choice="counter_guard"]'))`);
    if (hasChoice) await clickSel('[data-yidao-choice="counter_guard"]', '硬挡减伤');
    const hasAuto = await client.eval(`Boolean(document.querySelector('[data-yidao-act="auto-finish"]'))`);
    if (hasAuto) await clickSel('[data-yidao-act="auto-finish"]', '一键自动打完');
    await clickSel('[data-yidao-act="commit-close"]', '收剑定局');
    await sleep(200);

    // 6. 打开「鉴」弹窗（16/16 门禁沙盘）并现场真跑 30 局实时模拟
    await clickSel('#btn-open-sandbox', '打开鉴·16/16门禁沙盘');
    await sleep(220);
    const hasLiveSimBtn = await client.eval(`Boolean(document.querySelector('#btn-run-live-sim'))`);
    if (hasLiveSimBtn) await clickSel('#btn-run-live-sim', '现场真跑30局模拟');
    await clearToasts();
    await sleep(200);
    await assertPageClean('06_drawer_and_sim_390');
    shots.push(await client.screenshot('06_drawer_and_sim_390.png'));
    await clickSel('[data-close-drawer]', '关闭鉴弹窗');

    // 7. 切回造物主守界态 → 1280×800 桌面单屏双栏验收
    await clickSel('[data-role-tab="creator"]', '切回造物主');
    await client.setViewport(1280, 800, false);
    await clearToasts();
    await sleep(200);
    await assertPageClean('07_desktop_dual_1280', 840);
    shots.push(await client.screenshot('07_desktop_dual_1280.png'));

    // 8. 切回 390×844 并一键切换「宣纸朱」浅色古风主题
    await client.setViewport(390, 844, true);
    await clickSel('#btn-theme-toggle', '切至宣纸朱浅色皮肤');
    await clearToasts();
    await sleep(200);
    const themeNow = await client.eval(`document.documentElement.getAttribute('data-theme')`);
    if (themeNow !== 'paper') throw new Error(`宣纸朱主题切换失败：${themeNow}`);
    await assertPageClean('08_paper_theme_390', 920);
    shots.push(await client.screenshot('08_paper_theme_390.png'));

    if (consoleErrors.length > 0) throw new Error(`Console Errors: ${consoleErrors.join(' | ')}`);
    if (pageErrors.length > 0) throw new Error(`Page Errors: ${pageErrors.join(' | ')}`);

    console.log(JSON.stringify({
      ok: true,
      consoleErrors: 0,
      pageErrors: 0,
      selectElements: 0,
      horizontalOverflow: 0,
      strictSingleScreenPassed: true,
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
