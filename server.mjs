/**
 * 零依赖本地开发与试玩服务器（server.mjs）
 * 监听 127.0.0.1:4140（支持环境变量 PORT），直接提供 public/、src/engine/ 与 sim-report.json。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 4140);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function resolveRequestPath(rawUrl) {
  const clean = decodeURIComponent((rawUrl || '/').split('?')[0]);
  if (clean === '/' || clean === '/index.html') {
    const rootIndex = path.join(ROOT, 'index.html');
    return fs.existsSync(rootIndex) ? rootIndex : path.join(PUBLIC_DIR, 'index.html');
  }
  // 允许访问根目录下的 public/、src/engine/ 与 sim-report.json
  if (clean.startsWith('/public/') || clean.startsWith('/src/engine/') || clean === '/sim-report.json') {
    const candidate = path.resolve(ROOT, '.' + clean);
    if (candidate.startsWith(ROOT)) return candidate;
    return null;
  }
  const rel = clean.replace(/^\/+/, '');
  const candidate = path.resolve(PUBLIC_DIR, rel);
  if (candidate.startsWith(PUBLIC_DIR)) return candidate;
  return null;
}

const server = http.createServer((req, res) => {
  const filePath = resolveRequestPath(req.url);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('未找到对应秘境卷宗');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`[造世界 · 弈道盘] 沙盒已就绪：http://${HOST}:${PORT}`);
});
