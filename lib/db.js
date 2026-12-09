'use strict';

/**
 * 数据访问入口：
 * - 配了 DATABASE_URL（Vercel 上的 Neon）→ 走 store-neon（PostgreSQL）
 * - 本机没有配置数据库 → 走 store-file（.data/store.json），只为方便预览界面
 */
const url = (
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_PRISMA_URL ||
  ''
).trim();

const store = url ? require('./store-neon') : require('./store-file');

module.exports = { ...store, configured: Boolean(url) };
