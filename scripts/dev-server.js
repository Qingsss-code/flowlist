'use strict';

/**
 * 本地预览服务器（仅开发用，不参与 Vercel 部署）。
 *
 * 作用：
 *   1. 把仓库根目录的 HTML / CSS / JS 当静态资源发出去；
 *   2. 把 /api/** 请求转给 api 目录下的 Serverless 处理函数；
 *   3. 自动读取 .env.local / .env；
 *   4. 没有 DATABASE_URL 时使用 .data/store.json 作为临时数据库，方便看界面。
 *
 * 启动：npm run dev  →  http://localhost:3000
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;

/* ---------- 先加载环境变量，再加载任何业务模块 ---------- */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line || /^\s*#/.test(line)) continue;
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(ROOT, '.env.local'));
loadEnvFile(path.join(ROOT, '.env'));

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
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/**
 * 只允许访问页面和 assets，避免把 lib/、api/、package.json 等源码
 * 当成静态文件公开（Render 等“整站 Node 服务”部署时尤其重要）。
 */
const STATIC_PAGES = new Set(['/index.html', '/login.html', '/register.html', '/app.html']);

function isPublicStatic(relPath) {
  if (STATIC_PAGES.has(relPath)) return true;
  return /^\/assets\/[A-Za-z0-9._-]+$/.test(relPath);
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** 把 /api/todos/12 映射到 api/todos/[id].js */
function resolveApi(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'api' || parts.some((part) => part === '..')) return null;

  const apiRoot = path.join(ROOT, 'api');
  const rel = parts.slice(1);
  const base = path.join(apiRoot, ...rel);

  if (fs.existsSync(base + '.js')) return { file: base + '.js', params: {} };
  if (fs.existsSync(path.join(base, 'index.js'))) {
    return { file: path.join(base, 'index.js'), params: {} };
  }

  if (rel.length >= 2) {
    const parent = path.join(apiRoot, ...rel.slice(0, -1));
    if (fs.existsSync(parent) && fs.statSync(parent).isDirectory()) {
      const last = rel[rel.length - 1];
      for (const entry of fs.readdirSync(parent)) {
        const match = /^\[([^\]]+)\]\.js$/.exec(entry);
        if (match) {
          return { file: path.join(parent, entry), params: { [match[1]]: last } };
        }
      }
    }
  }
  return null;
}

async function handleApi(req, res, pathname, searchParams) {
  const target = resolveApi(pathname);
  if (!target) {
    return sendJson(res, 404, { ok: false, error: '接口不存在', code: 'NOT_FOUND' });
  }

  req.query = {};
  searchParams.forEach((value, key) => {
    req.query[key] = value;
  });
  Object.assign(req.query, target.params);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const raw = await readBody(req);
    if (raw) {
      try {
        req.body = JSON.parse(raw);
      } catch (err) {
        return sendJson(res, 400, {
          ok: false,
          error: '请求内容不是合法的 JSON',
          code: 'INVALID_JSON',
        });
      }
    }
  }

  delete require.cache[require.resolve(target.file)];
  const loaded = require(target.file);
  const handler = typeof loaded === 'function' ? loaded : loaded.default;
  if (typeof handler !== 'function') {
    throw new Error(`接口 ${target.file} 没有导出处理函数`);
  }

  await handler(req, res);
}

function serveStatic(pathname, res) {
  let pathPart;
  try {
    pathPart = decodeURIComponent(pathname);
  } catch (err) {
    return notFound(res);
  }
  if (pathPart === '/' || pathPart === '') pathPart = '/index.html';

  const candidates = [];
  if (pathPart.endsWith('/')) {
    candidates.push(pathPart + 'index.html');
  } else {
    candidates.push(pathPart);
    if (!path.extname(pathPart)) {
      candidates.push(pathPart + '.html');
      candidates.push(pathPart + '/index.html');
    }
  }

  for (const candidate of candidates) {
    const file = path.resolve(ROOT, '.' + candidate);
    if (!file.startsWith(ROOT)) continue;

    const relPath = '/' + path.relative(ROOT, file).split(path.sep).join('/');
    if (!isPublicStatic(relPath)) continue;

    try {
      if (!fs.statSync(file).isFile()) continue;
    } catch (err) {
      continue;
    }

    const ext = path.extname(file).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(file).pipe(res);
    return;
  }

  notFound(res);
}

function notFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(
    '<!doctype html><meta charset="utf-8"><title>404</title>' +
      '<div style="font-family:-apple-system,sans-serif;padding:60px;text-align:center">' +
      '<h1 style="font-size:40px;margin:0 0 12px">404</h1>' +
      '<p style="color:#6e6e73">页面不存在，<a href="/">回到首页</a></p></div>'
  );
}

const serverHandler = async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname, url.searchParams);
      return;
    }
    serveStatic(url.pathname, res);
  } catch (err) {
    console.error('[dev-server]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: '本地服务器出错：' + err.message, code: 'INTERNAL' });
    } else {
      res.end();
    }
  }
};

function createServer() {
  return http.createServer(serverHandler);
}

function start(port) {
  const listenPort = port || PORT;
  const server = createServer();

  server.listen(listenPort, () => {
    const mode = process.env.DATABASE_URL
      ? 'Neon（DATABASE_URL 已配置）'
      : '本地文件 .data/store.json';
    console.log('');
    console.log('  Flowlist 本地预览已启动');
    console.log(`  地址:  http://localhost:${listenPort}`);
    console.log(`  数据:  ${mode}`);
    console.log('');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`端口 ${listenPort} 已被占用，请设置 PORT 环境变量后重试。`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });

  return server;
}

if (require.main === module) {
  start();
}

module.exports = { createServer, start };

