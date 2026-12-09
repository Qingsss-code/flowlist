'use strict';

const { route, readJson, ok, allowMethod } = require('../../lib/http');
const { ApiError } = require('../../lib/errors');
const repo = require('../../lib/db');
const { requireUser } = require('../../lib/auth');

const MAX_TITLE_LENGTH = 120;

/** 清洗待办标题：合并连续空白、去掉首尾空格、限制长度。 */
function normalizeTitle(input) {
  const title = String(input == null ? '' : input)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) throw new ApiError(400, '待办内容不能为空', 'TITLE_REQUIRED');
  if (Array.from(title).length > MAX_TITLE_LENGTH) {
    throw new ApiError(400, `待办内容最多 ${MAX_TITLE_LENGTH} 个字`, 'TITLE_TOO_LONG');
  }
  return title;
}

/**
 * GET  /api/todos  返回当前用户的全部待办 + 完成度统计
 * POST /api/todos  新增一条待办
 */
module.exports = route(async (req, res) => {
  const user = requireUser(req);
  await repo.ensureReady();

  if (req.method === 'GET') {
    const [todos, stats] = await Promise.all([repo.listTodos(user.uid), repo.getStats(user.uid)]);
    return ok(res, { todos, stats });
  }

  if (req.method === 'POST') {
    const body = await readJson(req);
    const title = normalizeTitle(body.title);
    const todo = await repo.createTodo(user.uid, title);

    const stats = await repo.getStats(user.uid);
    return ok(res, { todo, stats }, 201);
  }

  allowMethod(req, 'GET', 'POST');
});
