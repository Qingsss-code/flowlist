'use strict';

const { route, ok, allowMethod } = require('../../lib/http');
const { ApiError } = require('../../lib/errors');
const repo = require('../../lib/db');
const { requireUser, publicUser } = require('../../lib/auth');

/**
 * GET /api/auth/me
 * 校验 token 是否仍然有效，并返回最新的用户信息。
 * 前端进入主界面时调用它；返回 401 就跳回登录页。
 */
module.exports = route(async (req, res) => {
  allowMethod(req, 'GET');
  const payload = requireUser(req);

  await repo.ensureReady();
  const user = await repo.findUserById(payload.uid);
  if (!user) {
    throw new ApiError(401, '账号不存在或已被删除，请重新登录', 'UNAUTHORIZED');
  }

  return ok(res, { user: publicUser(user) });
});
