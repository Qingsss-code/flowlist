'use strict';

const { route, readJson, ok, allowMethod } = require('../../lib/http');
const { ApiError } = require('../../lib/errors');
const repo = require('../../lib/db');
const { requireUser } = require('../../lib/auth');

const MAX_TITLE_LENGTH = 120;

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, '待办编号不正确', 'INVALID_ID');
  }
  return id;
}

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
 * PATCH  /api/todos/:id  修改完成状态或标题
 * DELETE /api/todos/:id  删除一条待办
 * 所有操作都带 user_id 条件，保证 A 用户改不到 B 用户的数据。
 */
module.exports = route(async (req, res) => {
  const user = requireUser(req);
  const id = parseId(req.query && req.query.id);
  await repo.ensureReady();

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const body = await readJson(req);
    const patch = {};

    if (Object.prototype.hasOwnProperty.call(body, 'completed')) {
      if (typeof body.completed !== 'boolean') {
        throw new ApiError(400, 'completed 必须是 true 或 false', 'INVALID_COMPLETED');
      }
      patch.completed = body.completed;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'title')) {
      patch.title = normalizeTitle(body.title);
    }
    if (Object.keys(patch).length === 0) {
      throw new ApiError(400, '没有需要修改的内容', 'NOTHING_TO_UPDATE');
    }

    const todo = await repo.updateTodo(user.uid, id, patch);
    if (!todo) throw new ApiError(404, '这条待办不存在，可能已经被删除了', 'TODO_NOT_FOUND');

    const stats = await repo.getStats(user.uid);
    return ok(res, { todo, stats });
  }

  if (req.method === 'DELETE') {
    const removed = await repo.deleteTodo(user.uid, id);
    if (!removed) throw new ApiError(404, '这条待办不存在，可能已经被删除了', 'TODO_NOT_FOUND');

    const stats = await repo.getStats(user.uid);
    return ok(res, { stats });
  }

  allowMethod(req, 'PATCH', 'DELETE');
});
