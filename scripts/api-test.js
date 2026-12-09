'use strict';

/**
 * 接口自动化测试：启动一个临时 dev-server（文件数据库），
 * 依次验证注册 / 登录 / 鉴权 / 增删改查 / 统计 / 跨用户隔离。
 *
 * 运行：npm run test:api
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 3200 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'flowlist-test-'));

// 必须在加载 dev-server 之前设置，保证测试走本地文件数据库
process.env.DATABASE_URL = '';
process.env.POSTGRES_URL = '';
process.env.FLOWLIST_DATA_DIR = DATA_DIR;
process.env.NODE_ENV = 'test';

const { createServer } = require('./dev-server');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let passed = 0;
let failed = 0;

function check(name, condition, extra) {
  if (condition) {
    passed += 1;
    console.log(`  \u2713 ${name}`);
  } else {
    failed += 1;
    console.error(`  \u2717 ${name}`, extra === undefined ? '' : extra);
  }
}

async function request(pathname, options) {
  const opts = options || {};
  const headers = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;

  const response = await fetch(BASE + pathname, {
    method: opts.method || 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (err) {
    data = null;
  }
  return { status: response.status, data };
}

async function waitForServer(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE + '/api/health');
      if (response.status) return;
    } catch (err) {
      /* 还没起来，继续等 */
    }
    await sleep(150);
  }
  throw new Error('dev-server 启动超时');
}

async function main() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', resolve);
  });

  try {
    await waitForServer(20000);
    console.log(`\nFlowlist 接口测试 @ ${BASE}\n`);

    /* ---------- 健康检查 ---------- */
    const health = await request('/api/health');
    check('健康检查返回 200', health.status === 200, health);
    check('健康检查使用文件模式', health.data && health.data.mode === 'file');

    /* ---------- 注册 ---------- */
    const shortUsername = await request('/api/auth/register', {
      method: 'POST',
      body: { username: 'ab', password: '123' },
    });
    check('过短的用户名被拒绝', shortUsername.status === 400, shortUsername);

    const suffix = String(Date.now()).slice(-6);
    const username = 'tester' + suffix;
    const registration = await request('/api/auth/register', {
      method: 'POST',
      body: { username, password: 'test1234', displayName: '小测' },
    });
    check('注册成功返回 201', registration.status === 201, registration);
    const token = registration.data && registration.data.token;
    check('注册返回 token', Boolean(token));
    check(
      '注册返回安全的用户对象',
      registration.data &&
        registration.data.user.username === username &&
        !('password_hash' in registration.data.user)
    );

    const chineseUser = await request('/api/auth/register', {
      method: 'POST',
      body: { username: '测试用户' + suffix, password: 'test1234' },
    });
    check('中文用户名可以注册', chineseUser.status === 201, chineseUser);

    const duplicate = await request('/api/auth/register', {
      method: 'POST',
      body: { username, password: 'test1234' },
    });
    check('重复用户名返回 409', duplicate.status === 409, duplicate);

    /* ---------- 登录 ---------- */
    const wrongPassword = await request('/api/auth/login', {
      method: 'POST',
      body: { username, password: 'wrongpass' },
    });
    check('错误密码返回 401', wrongPassword.status === 401, wrongPassword);

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { username, password: 'test1234' },
    });
    check('正确密码登录成功', login.status === 200 && login.data.ok, login);

    const me = await request('/api/auth/me', { token });
    check('me 返回当前用户', me.status === 200 && me.data.user.username === username, me);

    /* ---------- 初始清单 ---------- */
    const emptyList = await request('/api/todos', { token });
    check(
      '新用户清单为空且统计为 0',
      emptyList.status === 200 &&
        emptyList.data.todos.length === 0 &&
        emptyList.data.stats.total === 0,
      emptyList
    );

    /* ---------- 新增 ---------- */
    const create1 = await request('/api/todos', {
      method: 'POST',
      token,
      body: { title: '买一杯咖啡 ☕' },
    });
    check(
      '新增待办成功',
      create1.status === 201 && create1.data.todo.completed === false,
      create1
    );

    const create2 = await request('/api/todos', {
      method: 'POST',
      token,
      body: { title: '完成实验报告' },
    });
    check(
      '新增第二条后统计为 2',
      create2.status === 201 && create2.data.stats.total === 2,
      create2
    );

    const emptyTitle = await request('/api/todos', {
      method: 'POST',
      token,
      body: { title: '   ' },
    });
    check('空白标题被拒绝', emptyTitle.status === 400, emptyTitle);

    const tooLongTitle = await request('/api/todos', {
      method: 'POST',
      token,
      body: { title: 'x'.repeat(121) },
    });
    check('超长标题被拒绝', tooLongTitle.status === 400, tooLongTitle);

    /* ---------- 修改 ---------- */
    const todoId = create1.data.todo.id;
    const done = await request(`/api/todos/${todoId}`, {
      method: 'PATCH',
      token,
      body: { completed: true },
    });
    check('标记完成成功', done.status === 200 && done.data.todo.completed === true, done);
    check(
      '完成度统计为 50%',
      done.data.stats.completed === 1 &&
        done.data.stats.pending === 1 &&
        done.data.stats.percent === 50,
      done.data.stats
    );

    const rename = await request(`/api/todos/${todoId}`, {
      method: 'PATCH',
      token,
      body: { title: '买一杯热拿铁' },
    });
    check(
      '重命名成功',
      rename.status === 200 && rename.data.todo.title === '买一杯热拿铁',
      rename
    );

    const list = await request('/api/todos', { token });
    check(
      '列表按创建时间倒序返回',
      list.data.todos.length === 2 && list.data.todos[0].id === create2.data.todo.id,
      list.data.todos.map((t) => t.id)
    );

    /* ---------- 演示账号与数据隔离 ---------- */
    const demoLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: 'demo1234' },
    });
    check('演示账号 demo/demo1234 可登录', demoLogin.status === 200, demoLogin);

    const demoToken = demoLogin.data && demoLogin.data.token;
    const demoTodos = await request('/api/todos', { token: demoToken });
    check('演示账号有 5 条种子数据', demoTodos.data.todos.length === 5, demoTodos);

    const steal = await request(`/api/todos/${create2.data.todo.id}`, {
      method: 'DELETE',
      token: demoToken,
    });
    check('不能删除别人的待办（404）', steal.status === 404, steal);

    /* ---------- 未登录 ---------- */
    const noAuth = await request('/api/todos');
    check('未登录访问待办返回 401', noAuth.status === 401, noAuth);

    const badToken = await request('/api/todos', { token: 'not-a-token' });
    check('伪造 token 返回 401', badToken.status === 401, badToken);

    /* ---------- 删除 ---------- */
    const remove = await request(`/api/todos/${create2.data.todo.id}`, {
      method: 'DELETE',
      token,
    });
    check('删除成功且统计回到 1', remove.status === 200 && remove.data.stats.total === 1, remove);

    const removeAgain = await request(`/api/todos/${create2.data.todo.id}`, {
      method: 'DELETE',
      token,
    });
    check('重复删除返回 404', removeAgain.status === 404, removeAgain);

    /* ---------- 静态页面 ---------- */
    for (const page of ['/', '/login', '/register', '/app', '/assets/style.css', '/assets/app.js']) {
      const response = await fetch(BASE + page);
      check(`静态资源可访问 ${page}`, response.status === 200);
    }

    const healthAgain = await request('/api/health');
    check('测试结束时数据库仍然健康', healthAgain.status === 200, healthAgain);
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    } catch (err) {
      /* ignore */
    }
  }

  console.log(`\n结果：${passed} 通过，${failed} 失败\n`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('\n测试执行失败：', err);
  process.exitCode = 1;
});
