# Flowlist · 流光清单

> 《互联网应用开发技术》课程项目 · 任务二
> 一个带登录注册、云端保存、完成度统计与亮暗双主题的待办清单 Web 应用。

前端使用原生 **HTML / CSS / JavaScript**，后端使用 **Vercel Serverless Functions**，数据存储使用 **Neon PostgreSQL**。
无需构建步骤，导入 Vercel 即可部署。

**线上体验账号：`demo` / `demo1234`**（首次访问时自动创建，并预置 5 条示例待办）

---

## 一、功能清单

| 要求 | 实现 |
| --- | --- |
| 登录 / 注册 | 用户名 + 密码注册登录；密码使用 bcrypt 加密存储；登录状态保持 7 天 |
| 添加待办 | 顶部输入框，回车或点击「＋」添加，支持中文与 emoji |
| 完成 / 取消完成 | 自定义勾选框，带描边动画、删除线与进度环联动 |
| 删除待办 | 行尾垃圾桶按钮，带退场动画 |
| 完成度统计 | 后端 SQL 聚合 `total / completed / pending / percent`，前端环形进度 + 数字 |
| 过滤显示 | 全部 / 进行中 / 已完成，滑动分段控件，实时计数 |
| 响应式 | 移动优先，适配 390px 手机到 1440px 桌面 |
| 亮色 / 夜间模式 | 跟随系统 + 手动切换，圆形扩散过渡，localStorage 记忆 |
| 现代 UI | 大字号、玻璃拟态导航、渐变、留白，参考 Apple 官网风格 |
| 交互动画 | 入场、勾选、删除、进度环、Toast、主题切换动画，尊重 `prefers-reduced-motion` |
| 图标 | 全部为内联 SVG，无外部图标库 / CDN 依赖 |
| 中文 | UTF-8 全链路；接口、数据库、页面均正确处理中文 |

额外实现：行内重命名、空状态快捷建议、用户菜单、接口健康检查、骨架屏、错误回滚、跨用户数据隔离。

---

## 二、技术栈

- **前端**：HTML5 + CSS3（自定义属性、Grid/Flex、View Transitions）+ 原生 JavaScript（ES2020）
- **后端**：Vercel / Netlify / Render 上的 Node.js 函数；本项目零 npm 依赖
- **数据库**：Neon PostgreSQL，内置轻量 HTTP 客户端（源自 `@neondatabase/serverless`，MIT）
- **密码**：内置 `bcryptjs`（cost 10）
- **登录态**：HMAC-SHA256 签名 token（`AUTH_SECRET`），存于 localStorage
- **部署**：Vercel / Netlify / Render（无构建步骤；项目内已带三套配置）

没有前端框架、没有打包器，所有页面可以直接阅读和修改，适合课程答辩讲解。

---

## 三、页面（4 个界面）

| 页面 | 路径 | 说明 |
| --- | --- | --- |
| 首页 | `/` | 产品介绍、功能卡片、完成度展示、行动按钮 |
| 登录 | `/login` | 渐变海报 + 登录表单、演示账号一键填入、错误提示 |
| 注册 | `/register` | 昵称 / 用户名 / 密码 / 确认密码，前端即时校验 |
| 我的清单 | `/app` | 完成度总览、添加、筛选、勾选、重命名、删除、账号菜单、主题切换 |

---

## 四、目录结构

```text
flowlist/
├─ index.html                    # 首页
├─ login.html                    # 登录页
├─ register.html                 # 注册页
├─ app.html                      # 待办主界面（需登录）
├─ assets/
│  ├─ style.css                  # 设计变量 / 按钮 / 导航 / Toast
│  ├─ landing.css                # 首页样式
│  ├─ auth.css                   # 登录注册样式
│  ├─ app.css                    # 主界面样式
│  ├─ common.js                  # 图标 / 主题 / 请求 / 登录态 / 提示
│  ├─ landing.js                 # 首页交互
│  ├─ auth.js                    # 登录注册逻辑
│  ├─ app.js                     # 清单逻辑
│  └─ favicon.svg
├─ api/                          # Vercel Serverless Functions
│  ├─ auth/register.js
│  ├─ auth/login.js
│  ├─ auth/me.js
│  ├─ todos/index.js             # GET 列表+统计 / POST 新增
│  ├─ todos/[id].js              # PATCH 修改 / DELETE 删除
│  └─ health.js                  # 部署自检
├─ lib/
│  ├─ db.js                      # 数据层入口（Neon / 本地文件自动选择）
│  ├─ store-neon.js              # PostgreSQL 实现 + 建表 + 种子数据
│  ├─ store-file.js              # 本地预览用的 JSON 文件实现
│  ├─ vendor/                    # 内置 Neon HTTP 客户端 / bcrypt（无 npm 依赖）
│  ├─ auth.js                    # 密码哈希 / token / 用户校验
│  ├─ http.js                    # JSON 响应 / 请求体 / 错误处理
│  └─ errors.js
├─ scripts/
│  ├─ dev-server.js              # 本地预览 / Render 启动入口
│  ├─ build-netlify.js           # Netlify 构建：生成 public/
│  └─ api-test.js                # 接口自动化测试（npm run test:api）
├─ netlify/
│  └─ functions/api.mjs          # Netlify Function 适配层（复用 api/**）
├─ netlify.toml                  # Netlify 构建 / 重定向 / 响应头
├─ render.yaml                   # Render 备用部署配置
├─ vercel.json                   # Vercel cleanUrls / 安全响应头
├─ package.json
├─ .env.example
└─ .gitignore
```

---

## 五、接口说明

除注册、登录、健康检查外，均需请求头 `Authorization: Bearer <token>`。
所有响应为 JSON，形如 `{ ok: true, ... }` 或 `{ ok: false, error: "中文提示", code: "..." }`。

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | — | 返回数据库连接状态、驱动、延迟 |
| POST | `/api/auth/register` | `{username, password, displayName?}` | 注册并直接返回 token |
| POST | `/api/auth/login` | `{username, password}` | 登录，返回 token |
| GET | `/api/auth/me` | — | 校验 token，返回当前用户 |
| GET | `/api/todos` | — | 返回 `{ todos, stats }` |
| POST | `/api/todos` | `{title}` | 新增，返回 `{ todo, stats }` |
| PATCH | `/api/todos/:id` | `{completed? , title?}` | 勾选 / 重命名 |
| DELETE | `/api/todos/:id` | — | 删除，返回 `{ stats }` |

### 数据库表

```sql
users(id, username UNIQUE, password_hash, display_name, created_at)
todos(id, user_id → users.id, title, completed, completed_at, created_at, updated_at)
app_meta(key, value, updated_at)   -- 记录演示数据只播种一次
```

首次访问任意接口时自动建表，并创建 `demo / demo1234` 与 5 条示例待办；
初始化通过 `app_meta` 标记控制，多个 Serverless 实例并发也不会重复插入。

---

## 六、本地运行

需要 Node.js 22+（Vercel / Netlify 默认使用 22.x；仅本地预览需要，部署不需要）。
项目没有 npm 依赖，**不需要 `npm install`**，直接：

```bash
npm run dev
# 打开 http://localhost:3000
```

- **没有配置 `DATABASE_URL`**：自动使用 `.data/store.json` 本地文件数据库，方便直接看界面。
- **想连真实 Neon**：复制 `.env.example` 为 `.env.local`，填入 Neon 连接串，再 `npm run dev`。

接口测试（34 项断言，覆盖注册登录、鉴权、增删改查、统计、跨用户隔离、静态页面）：

```bash
npm run test:api
```

---

## 七、部署

- **Vercel**（需要能通过手机验证）：[部署指南.md](./部署指南.md)
- **Netlify**（GitHub 登录，通常无需手机号 / 信用卡，推荐）：[Netlify部署指南.md](./Netlify部署指南.md)
- **Render**（Netlify 也不可用时的备用）：[Netlify部署指南.md](./Netlify部署指南.md) 第 8 节

两套线上环境使用同一份业务代码：
Netlify 通过 `netlify/functions/api.mjs` 适配 `api/**`；Render 直接运行
`scripts/dev-server.js`，都是一个公网地址、同一个 Neon 数据库。

---

## 八、安全说明（课程项目范围内）

- 密码只保存 bcrypt 哈希，任何接口都不会返回 `password_hash`。
- 所有 SQL 使用参数化查询，避免注入。
- 每条待办的查询 / 修改 / 删除都带 `user_id` 条件，用户之间数据隔离。
- 标题在服务端限制 120 字并清理控制字符；前端用 `textContent` 渲染，避免 XSS。
- 登录失败统一提示「用户名或密码不正确」，不暴露账号是否存在。
- `vercel.json` 增加 `X-Content-Type-Options`、`X-Frame-Options` 等响应头。

已知取舍（可在报告中作为「改进方向」）：

- token 存在 localStorage（课程项目从简），生产可改为 HttpOnly Cookie。
- 未做登录频率限制、邮箱验证、找回密码。
- 未设置 `AUTH_SECRET` 时会使用代码内的演示密钥，建议在 Vercel 环境变量中配置。
