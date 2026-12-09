'use strict';

const { neon } = require('@neondatabase/serverless');
const { ApiError, ConfigError } = require('./errors');
const { toIso } = require('./auth');

/**
 * Neon（PostgreSQL）数据访问层。
 * 使用 @neondatabase/serverless 的 HTTP 驱动，天然适合 Vercel Serverless：
 * 不需要维持 TCP 连接池，也不会因为冷启动把数据库连接数打满。
 */

// 演示账号 demo / demo1234 的 bcrypt 哈希（cost = 10）
const DEMO_PASSWORD_HASH = '$2a$10$xEyqNb8uZxj.d6YO5EtaKeS3mwF2WDI1uWyHBw0h5uMpvcDtAHYau';

const SEED_TODOS = [
  { title: '完成《互联网应用开发技术》项目报告初稿', completed: true, age: '3 hours' },
  { title: '给 Flowlist 加上深色模式', completed: true, age: '1 day' },
  { title: '阅读《设计中的设计》20 页', completed: false, age: '2 days' },
  { title: '晚上 8 点去操场跑步', completed: false, age: '5 hours' },
  { title: '把下周的实验安排写进日历', completed: false, age: '1 hour' },
];

let client = null;
let readyPromise = null;

function connectionUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.NEON_DATABASE_URL ||
    ''
  ).trim();
}

function getClient() {
  if (client) return client;
  const url = connectionUrl();
  if (!url) {
    throw new ConfigError(
      '还没有配置数据库连接。请在 Vercel 项目的 Storage 中连接 Neon 数据库，确认环境变量 DATABASE_URL 存在后重新部署。'
    );
  }
  client = neon(url);
  return client;
}

async function createSchema(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      username      VARCHAR(32)  NOT NULL UNIQUE,
      password_hash TEXT         NOT NULL,
      display_name  VARCHAR(32)  NOT NULL,
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS todos (
      id           SERIAL PRIMARY KEY,
      user_id      INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title        VARCHAR(200) NOT NULL,
      completed    BOOLEAN      NOT NULL DEFAULT FALSE,
      completed_at TIMESTAMPTZ,
      created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS todos_user_created_idx ON todos (user_id, created_at DESC)`;
  await sql`
    CREATE TABLE IF NOT EXISTS app_meta (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `;
}

async function seedDemo(sql) {
  await sql`
    INSERT INTO users (username, password_hash, display_name)
    VALUES ('demo', ${DEMO_PASSWORD_HASH}, '演示同学')
    ON CONFLICT (username) DO NOTHING
  `;

  // 用 app_meta 里的标记做“只播种一次”，避免多个冷启动实例同时插入重复数据
  const claimed = await sql`
    INSERT INTO app_meta (key, value) VALUES ('seed_demo_v1', 'done')
    ON CONFLICT (key) DO NOTHING
    RETURNING key
  `;
  if (!claimed.length) return;

  const [demo] = await sql`SELECT id FROM users WHERE username = 'demo' LIMIT 1`;
  if (!demo) return;

  for (const item of SEED_TODOS) {
    await sql`
      INSERT INTO todos (user_id, title, completed, completed_at, created_at, updated_at)
      VALUES (
        ${demo.id},
        ${item.title},
        ${item.completed},
        ${item.completed ? new Date(Date.now() - 3600 * 1000) : null},
        now() - ${item.age}::interval,
        now() - ${item.age}::interval
      )
    `;
  }
}

/** 每台 Serverless 实例只初始化一次；失败时清空缓存，下一次请求可以重试。 */
function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const sql = getClient();
      await createSchema(sql);
      await seedDemo(sql);
      return true;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

function mapTodo(row) {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    completedAt: toIso(row.completed_at),
  };
}

async function findUserByUsername(username) {
  const sql = getClient();
  const rows = await sql`
    SELECT id, username, password_hash, display_name, created_at
    FROM users WHERE username = ${username} LIMIT 1
  `;
  return rows[0] || null;
}

async function findUserById(id) {
  const sql = getClient();
  const rows = await sql`
    SELECT id, username, password_hash, display_name, created_at
    FROM users WHERE id = ${id} LIMIT 1
  `;
  return rows[0] || null;
}

async function createUser({ username, passwordHash, displayName }) {
  const sql = getClient();
  const rows = await sql`
    INSERT INTO users (username, password_hash, display_name)
    VALUES (${username}, ${passwordHash}, ${displayName})
    ON CONFLICT (username) DO NOTHING
    RETURNING id, username, display_name, created_at
  `;
  if (!rows.length) {
    throw new ApiError(409, '这个用户名已经被注册了，换一个试试', 'USERNAME_TAKEN');
  }
  return rows[0];
}

async function listTodos(userId) {
  const sql = getClient();
  const rows = await sql`
    SELECT id, title, completed, completed_at, created_at, updated_at
    FROM todos
    WHERE user_id = ${userId}
    ORDER BY completed ASC, created_at DESC, id DESC
  `;
  return rows.map(mapTodo);
}

async function getStats(userId) {
  const sql = getClient();
  const [row] = await sql`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE completed)::int AS completed
    FROM todos WHERE user_id = ${userId}
  `;
  const total = row ? row.total : 0;
  const completed = row ? row.completed : 0;
  return {
    total,
    completed,
    pending: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

async function createTodo(userId, title) {
  const sql = getClient();
  const [row] = await sql`
    INSERT INTO todos (user_id, title) VALUES (${userId}, ${title})
    RETURNING id, title, completed, completed_at, created_at, updated_at
  `;
  return mapTodo(row);
}

async function updateTodo(userId, id, patch) {
  const sql = getClient();
  const hasTitle = Object.prototype.hasOwnProperty.call(patch, 'title');
  const hasCompleted = Object.prototype.hasOwnProperty.call(patch, 'completed');
  let rows;

  if (hasTitle && hasCompleted) {
    rows = await sql`
      UPDATE todos SET
        title = ${patch.title},
        completed = ${patch.completed},
        completed_at = CASE WHEN ${patch.completed} THEN COALESCE(completed_at, now()) ELSE NULL END,
        updated_at = now()
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING id, title, completed, completed_at, created_at, updated_at
    `;
  } else if (hasTitle) {
    rows = await sql`
      UPDATE todos SET title = ${patch.title}, updated_at = now()
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING id, title, completed, completed_at, created_at, updated_at
    `;
  } else if (hasCompleted) {
    rows = await sql`
      UPDATE todos SET
        completed = ${patch.completed},
        completed_at = CASE WHEN ${patch.completed} THEN COALESCE(completed_at, now()) ELSE NULL END,
        updated_at = now()
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING id, title, completed, completed_at, created_at, updated_at
    `;
  } else {
    throw new ApiError(400, '没有需要修改的内容', 'NOTHING_TO_UPDATE');
  }

  return rows.length ? mapTodo(rows[0]) : null;
}

async function deleteTodo(userId, id) {
  const sql = getClient();
  const rows = await sql`
    DELETE FROM todos WHERE id = ${id} AND user_id = ${userId} RETURNING id
  `;
  return rows.length > 0;
}

async function health() {
  const started = Date.now();
  const sql = getClient();
  await sql`SELECT 1 AS ok`;
  const host = safeHost(connectionUrl());
  return {
    mode: 'neon',
    latencyMs: Date.now() - started,
    dbHost: host,
    driver: '@neondatabase/serverless',
  };
}

function safeHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return 'unknown';
  }
}

module.exports = {
  mode: 'neon',
  ensureReady,
  findUserByUsername,
  findUserById,
  createUser,
  listTodos,
  getStats,
  createTodo,
  updateTodo,
  deleteTodo,
  health,
};
