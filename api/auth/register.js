'use strict';

const { route, readJson, ok, allowMethod } = require('../../lib/http');
const { ApiError } = require('../../lib/errors');
const repo = require('../../lib/db');
const {
  normalizeUsername,
  assertUsername,
  assertPassword,
  normalizeDisplayName,
  hashPassword,
  signToken,
  publicUser,
} = require('../../lib/auth');

/**
 * POST /api/auth/register
 * body: { username, password, displayName? }
 * 注册成功后直接返回 token，前端无需再登录一次。
 */
module.exports = route(async (req, res) => {
  allowMethod(req, 'POST');
  const body = await readJson(req);

  const username = assertUsername(normalizeUsername(body.username));
  const password = assertPassword(body.password);
  const displayName = normalizeDisplayName(body.displayName, username);

  await repo.ensureReady();

  const existing = await repo.findUserByUsername(username);
  if (existing) {
    throw new ApiError(409, '这个用户名已经被注册了，换一个试试', 'USERNAME_TAKEN');
  }

  const passwordHash = await hashPassword(password);
  const user = await repo.createUser({ username, passwordHash, displayName });
  const token = signToken(user);

  return ok(res, { token, user: publicUser(user) }, 201);
});
