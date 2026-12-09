'use strict';

/**
 * 本机预览用的文件数据库（仅在“没有配置 DATABASE_URL 且不运行在 Vercel 上”时启用）。
 * 部署到 Vercel 后数据一定走 Neon；这里只是方便本地不连数据库也能把界面跑起来。
 */

const fs = require('node:fs');
const path = require('node:path');
const { ApiError, ConfigError } = require('./errors');

const DEMO_PASSWORD_HASH = '$2a$10$xEyqNb8uZxj.d6YO5EtaKeS3mwF2WDI1uWyHBw0h5uMpvcDtAHYau';
const DATA_DIR = process.env.FLOWLIST_DATA_DIR
  ? path.resolve(process.env.FLOWLIST_DATA_DIR)
  : path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

const SEED_TODOS = [
  { title: '完成《互联网应用开发技术》项目报告初稿', completed: true, ageHours: 3 },
  { title: '给 Flowlist 加上深色模式', completed: true, ageHours: 24 },
  { title: '阅读《设计中的设计》20 页', completed: false, ageHours: 48 },
  { title: '晚上 8 点去操场跑步', completed: false, ageHours: 5 },
  { title: '把下周的实验安排写进日历', completed: false, ageHours: 1 },
];

let cache = null;

function emptyData() {
  return { users: [], todos: [], meta: {}, seq: { user: 0, todo: 0 } };
}

function load() {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    cache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      todos: Array.isArray(parsed.todos) ? parsed.todos : [],
      meta: parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {},
      seq: parsed.seq && typeof parsed.seq === 'object' ? parsed.seq : { user: 0, todo: 0 },
    };
  } catch {
    cache = emptyData();
  }
  return cache;
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function ensureReady() {
  if (process.env.VERCEL) {
    throw new ConfigError(
      '当前部署还没有连接数据库。请在 Vercel 项目 Storage 中添加 Neon，确认 DATABASE_URL 环境变量存在后重新部署。'
    );
  }
  const data = load();
  if (data.meta.seed_demo_v1) return true;

  if (!data.users.some((u) => u.username === 'demo')) {
    data.seq.user += 1;
    data.users.push({
      id: data.seq.user,
      username: 'demo',
      password_hash: DEMO_PASSWORD_HASH,
      display_name: '演示同学',
      created_at: new Date().toISOString(),
    });
  }
  const demo = data.users.find((u) => u.username === 'demo');
  for (const item of SEED_TODOS) {
    data.seq.todo += 1;
    const created = new Date(Date.now() - item.ageHours * 3600 * 1000).toISOString();
    data.todos.push({
      id: data.seq.todo,
      user_id: demo.id,
      title: item.title,
      completed: item.completed,
      completed_at: item.completed ? created : null,
      created_at: created,
      updated_at: created,
    });
  }
  data.meta.seed_demo_v1 = true;
  save();
  return true;
}

const toIso = (v) => (v ? new Date(v).toISOString() : null);

function mapTodo(row) {
  return {
    id: row.id,
    title: row.title,
    completed: Boolean(row.completed),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    completedAt: toIso(row.completed_at),
  };
}

async function findUserByUsername(username) {
  const data = load();
  return data.users.find((u) => u.username === username) || null;
}

async function findUserById(id) {
  const data = load();
  return data.users.find((u) => u.id === Number(id)) || null;
}

async function createUser({ username, passwordHash, displayName }) {
  const data = load();
  if (data.users.some((u) => u.username === username)) {
    throw new ApiError(409, '这个用户名已经被注册了，换一个试试', 'USERNAME_TAKEN');
  }
  data.seq.user += 1;
  const user = {
    id: data.seq.user,
    username,
    password_hash: passwordHash,
    display_name: displayName,
    created_at: new Date().toISOString(),
  };
  data.users.push(user);
  save();
  return user;
}

async function listTodos(userId) {
  const data = load();
  return data.todos
    .filter((t) => t.user_id === Number(userId))
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return new Date(b.created_at) - new Date(a.created_at);
    })
    .map(mapTodo);
}

async function getStats(userId) {
  const data = load();
  const owned = data.todos.filter((t) => t.user_id === Number(userId));
  const total = owned.length;
  const completed = owned.filter((t) => t.completed).length;
  return {
    total,
    completed,
    pending: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

async function createTodo(userId, title) {
  const data = load();
  data.seq.todo += 1;
  const now = new Date().toISOString();
  const todo = {
    id: data.seq.todo,
    user_id: Number(userId),
    title,
    completed: false,
    completed_at: null,
    created_at: now,
    updated_at: now,
  };
  data.todos.push(todo);
  save();
  return mapTodo(todo);
}

async function updateTodo(userId, id, patch) {
  const data = load();
  const todo = data.todos.find((t) => t.id === Number(id) && t.user_id === Number(userId));
  if (!todo) return null;
  if (Object.prototype.hasOwnProperty.call(patch, 'title')) todo.title = patch.title;
  if (Object.prototype.hasOwnProperty.call(patch, 'completed')) {
    todo.completed = Boolean(patch.completed);
    todo.completed_at = todo.completed ? todo.completed_at || new Date().toISOString() : null;
  }
  todo.updated_at = new Date().toISOString();
  save();
  return mapTodo(todo);
}

async function deleteTodo(userId, id) {
  const data = load();
  const index = data.todos.findIndex((t) => t.id === Number(id) && t.user_id === Number(userId));
  if (index === -1) return false;
  data.todos.splice(index, 1);
  save();
  return true;
}

async function health() {
  ensureReady();
  return { mode: 'file', latencyMs: 0, dbHost: 'local .data/store.json', driver: 'file' };
}

module.exports = {
  mode: 'file',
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
