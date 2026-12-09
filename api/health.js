'use strict';

const { route, ok, fail, allowMethod } = require('../lib/http');
const { ConfigError } = require('../lib/errors');
const repo = require('../lib/db');

/**
 * GET /api/health
 * 部署后第一件事就访问它：能看到「数据库连接正常」说明 Neon 环境变量配置成功。
 */
module.exports = route(async (req, res) => {
  allowMethod(req, 'GET');

  try {
    await repo.ensureReady();
    const info = await repo.health();
    return ok(res, {
      status: '数据库连接正常',
      ...info,
      node: process.version,
      time: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof ConfigError) {
      return fail(res, 503, err.message, err.code, { configured: false });
    }
    throw err;
  }
});
