'use strict';

const { ApiError, ConfigError } = require('./errors');

const MAX_BODY_BYTES = 32 * 1024;

/** 输出 JSON 响应，统一禁止缓存，避免浏览器拿到过期的清单数据。 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

function ok(res, data = {}, status = 200) {
  sendJson(res, status, { ok: true, ...data });
}

function fail(res, status, message, code = 'ERROR', extra = undefined) {
  sendJson(res, status, { ok: false, error: message, code, ...(extra || {}) });
}

/**
 * 读取并解析请求体。
 * Vercel 的 Node Function 会在 Content-Type 为 JSON 时自动解析 req.body；
 * 本地 dev-server 也会解析后写入 req.body。这里两种来源都兼容。
 */
async function readJson(req) {
  let raw = req.body;

  if (raw === undefined || raw === null || raw === '') {
    // Vercel / Node 原生请求可以直接读流；Netlify 适配层没有流，body 已经是字符串
    if (typeof req.on === 'function' && typeof req.read === 'function') {
      raw = await readStream(req);
    } else {
      return {};
    }
  }

  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw === 'string') {
    if (!raw.trim()) return {};
    try {
      return JSON.parse(raw);
    } catch {
      throw new ApiError(400, '请求内容不是合法的 JSON', 'INVALID_JSON');
    }
  }
  if (typeof raw === 'object') return raw;
  return {};
}

function readStream(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new ApiError(413, '请求内容太大了', 'BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * 把处理函数包一层：统一捕获 ApiError / ConfigError / 未知异常，转成 JSON。
 * 好处是每个 api 文件里不用重复写 try/catch。
 */
function route(handler) {
  return async function wrapped(req, res) {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(res, err.status, err.message, err.code, err.extra);
      }
      console.error('[api] 未处理异常:', err);
      const detail =
        process.env.NODE_ENV === 'production' ? undefined : String(err && err.message ? err.message : err);
      return fail(
        res,
        500,
        '服务器开小差了，请稍后再试。',
        'INTERNAL',
        detail ? { detail } : undefined
      );
    }
  };
}

/** 只允许指定 HTTP 方法。 */
function allowMethod(req, ...methods) {
  if (!methods.includes(req.method)) {
    throw new ApiError(405, `该接口只支持 ${methods.join(' / ')} 请求`, 'METHOD_NOT_ALLOWED');
  }
}

module.exports = { ok, fail, readJson, route, allowMethod, sendJson, ConfigError };
