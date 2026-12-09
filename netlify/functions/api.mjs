/**
 * Netlify Function 适配层。
 *
 * 项目原本的 api/** 处理函数是 Vercel 的 Node 风格 (req, res)，
 * 这里在 Netlify 的 Fetch API 入口里构造一个最小的 req/res，
 * 复用同一套业务代码，避免维护两份后端。
 *
 * 对应关系：
 *   /api/health          ->  api/health.js
 *   /api/auth/register   ->  api/auth/register.js
 *   /api/auth/login      ->  api/auth/login.js
 *   /api/auth/me         ->  api/auth/me.js
 *   /api/todos           ->  api/todos/index.js
 *   /api/todos/:id       ->  api/todos/[id].js
 */

import health from '../../api/health.js';
import register from '../../api/auth/register.js';
import login from '../../api/auth/login.js';
import me from '../../api/auth/me.js';
import todos from '../../api/todos/index.js';
import todoItem from '../../api/todos/[id].js';

const routes = {
  '/health': health,
  '/auth/register': register,
  '/auth/login': login,
  '/auth/me': me,
  '/todos': todos,
};

/** 去掉 /api 或 /.netlify/functions/api 前缀，得到业务子路径 */
function getSubPath(pathname) {
  const prefixes = ['/.netlify/functions/api', '/api'];
  for (const prefix of prefixes) {
    if (pathname === prefix) return '/';
    if (pathname.startsWith(prefix + '/')) {
      return pathname.slice(prefix.length);
    }
  }
  return pathname || '/';
}

function resolve(pathname) {
  let sub = getSubPath(pathname);
  if (sub.length > 1) sub = sub.replace(/\/+$/, '');

  if (routes[sub]) return { handler: routes[sub], id: null };

  const todoMatch = /^\/todos\/(\d+)$/.exec(sub);
  if (todoMatch) return { handler: todoItem, id: todoMatch[1] };

  return null;
}

function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default async function handler(request) {
  const url = new URL(request.url);
  const route = resolve(url.pathname);

  if (!route) {
    return json(404, { ok: false, error: '接口不存在', code: 'NOT_FOUND' });
  }

  let body = '';
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.text();
  }

  const query = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  if (route.id) query.id = route.id;

  const req = {
    method: request.method,
    headers: Object.fromEntries(request.headers),
    body,
    query,
  };

  const res = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(chunk) {
      this.body = chunk === undefined ? '' : String(chunk);
    },
  };

  await route.handler(req, res);

  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...res.headers };
  return new Response(res.body || '', { status: res.statusCode, headers });
}
