'use strict';

/**
 * 统一的 API 错误类型。
 * 业务代码里直接 throw new ApiError(状态码, 中文提示)，由 http.route 统一转成 JSON。
 */
class ApiError extends Error {
  constructor(status, message, code = 'ERROR', extra = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** 配置缺失（例如没有配置 DATABASE_URL）时抛出，前端会展示可操作的提示。 */
class ConfigError extends ApiError {
  constructor(message) {
    super(503, message, 'CONFIG_MISSING');
    this.name = 'ConfigError';
  }
}

module.exports = { ApiError, ConfigError };
