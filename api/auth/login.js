'use strict';

const { route, readJson, ok, allowMethod } = require('../../lib/http');
const { ApiError } = require('../../lib/errors');
const repo = require('../../lib/db');
const {
  normalizeUsername,
  hashPassword,
  verifyPassword,
  signToken,
  publicUser,
} = require('../../lib/auth');

/**
 * POST /api/auth/login
 * body: { username, password }
 * 用户名不存在和密码错误返回同一句提示，避免暴露账号是否存在。
 */
module.exports = route(async (req, res) => {
  allowMethod(req, 'POST');
  const body = await readJson(req);

  const username = normalizeUsername(body.username);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    throw new ApiError(400, '请输入用户名和密码', 'CREDENTIALS_REQUIRED');
  }

  await repo.ensureReady();

  const user = await repo.findUserByUsername(username);
  if (!user) {
    // 仍然做一次哈希比较，让两种失败的响应时间接近
    await hashPassword(password);
    throw new ApiError(401, '用户名或密码不正确', 'INVALID_CREDENTIALS');
  }

  const matched = await verifyPassword(password, user.password_hash);
  if (!matched) {
    throw new ApiError(401, '用户名或密码不正确', 'INVALID_CREDENTIALS');
  }

  return ok(res, { token: signToken(user), user: publicUser(user) });
});
