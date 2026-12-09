'use strict';

const crypto = require('node:crypto');
const bcrypt = require('./vendor/bcrypt');
const { ApiError } = require('./errors');

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 登录状态保持 7 天
const SECRET = process.env.AUTH_SECRET || 'flowlist-local-dev-secret-please-change-in-vercel';
const USERNAME_RE = /^[a-z0-9_\u4e00-\u9fa5]+$/;

/** 用户名统一转小写，避免 Demo / demo 注册出两个账号。 */
function normalizeUsername(input) {
  return String(input == null ? '' : input).trim().toLowerCase();
}

/** 校验用户名，返回可直接入库的值；不合法时抛出带中文提示的 ApiError。 */
function assertUsername(username) {
  if (!username) throw new ApiError(400, '请输入用户名', 'USERNAME_REQUIRED');
  if (username.length < 3 || username.length > 20) {
    throw new ApiError(400, '用户名需要 3–20 个字符', 'USERNAME_LENGTH');
  }
  if (!USERNAME_RE.test(username)) {
    throw new ApiError(400, '用户名只能包含中文、字母、数字和下划线', 'USERNAME_CHARSET');
  }
  return username;
}

function assertPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, '请输入密码', 'PASSWORD_REQUIRED');
  }
  if (password.length < 6 || password.length > 64) {
    throw new ApiError(400, '密码长度需要 6–64 位', 'PASSWORD_LENGTH');
  }
  return password;
}

/** 昵称：去掉控制字符与首尾空格，最多 20 个字符，缺省用用户名。 */
function normalizeDisplayName(input, fallback) {
  const name = String(input == null ? '' : input)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!name) return fallback;
  return Array.from(name).slice(0, 20).join('');
}

function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

/** 生成 HMAC-SHA256 签名的 token：base64url(payload).base64url(signature) */
function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    uid: user.id,
    username: user.username,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const body = base64url(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || typeof payload.uid !== 'number') return null;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function readBearerToken(req) {
  const header = req.headers && req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  return match ? match[1].trim() : null;
}

/** 需要登录的接口调用它；没有合法 token 就抛 401。 */
function requireUser(req) {
  const token = readBearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    throw new ApiError(401, '登录状态已失效，请重新登录', 'UNAUTHORIZED');
  }
  return payload;
}

/** 返回给前端的安全用户对象（绝不包含 password_hash）。 */
function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.displayName || row.username,
    createdAt: toIso(row.created_at || row.createdAt),
  };
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

module.exports = {
  normalizeUsername,
  assertUsername,
  assertPassword,
  normalizeDisplayName,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  requireUser,
  publicUser,
  toIso,
  TOKEN_TTL_SECONDS,
};
