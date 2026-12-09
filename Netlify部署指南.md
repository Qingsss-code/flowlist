# Netlify 部署指南（Vercel 登录不了时用这个）

> **先说结论：Vercel 卡在手机验证不是你的问题，是它的风控策略。**
> Netlify 用 GitHub 登录即可，通常不需要手机号、不需要信用卡；数据库继续用 Neon（也是 GitHub 登录、免费）。
> 程序代码、界面、数据库结构都不变，只是换一个托管平台。
>
> 最终地址形如：`https://flowlist-你的名字.netlify.app`
> 老师直接打开即可，不需要登录 Netlify，也没有 Vercel 那种 Deployment Protection。

---

## 0. 你需要准备

| 东西 | 用途 | 注册方式 | 是否要手机号 / 卡 |
| --- | --- | --- | --- |
| GitHub 账号 | 放代码（你已有） | — | 不需要 |
| Neon 账号 | 云 PostgreSQL 数据库 | GitHub 登录 | 通常不需要 |
| Netlify 账号 | 托管网站和接口 | GitHub 登录 | 通常不需要 |

> 如果 Netlify 注册时也要求手机号或信用卡，直接跳到第 8 节用 Render，代码和数据库都不用改。

---

## 1. 把新代码上传到 GitHub

用这次新给你的 **`flowlist-netlify-upload.zip`**（不是之前的 Vercel 包）。

1. 解压后，根目录应直接看到：`index.html`、`login.html`、`register.html`、`app.html`、`api/`、`assets/`、`lib/`、`netlify/`、`netlify.toml`、`package.json`。
2. 打开 <https://github.com>，进入你的 `flowlist` 仓库（没有就新建一个）。
3. 点 **Add file → Upload files**，把解压出来的**所有内容**拖进去。
   - 如果仓库里已有旧文件，上传同名文件会覆盖，新文件会追加，没问题。
   - **不要**上传 `node_modules`、`public`、`.data`、`screenshots`（压缩包已排除）。
4. 点 **Commit changes**。
5. 刷新仓库首页，确认根目录有 `netlify.toml` 和 `netlify/functions/api.mjs`。

> 判断标准：`index.html` 必须在仓库**根目录**，不能是 `flowlist/index.html`。

---

## 2. 注册 Neon 并创建数据库

1. 打开 <https://console.neon.tech/signup>，点 **Continue with GitHub**，授权。
2. 进入控制台后点 **New Project**（或 Create project）：
   - Project name：`flowlist`
   - Region：保持默认（美国东部 Ohio）即可，接口响应更快；选 Singapore 也能用
   - Postgres 版本保持默认
3. 点 **Create project**，等待几秒。
4. 在项目页面点右上角 **Connect**：
   - 确认 **Connection pooling** 处于开启状态（连接串主机名里带 `-pooler` 最好）
   - 复制 **Connection string**，形如：
     ```
     postgresql://neondb_owner:xxxxx@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     ```
5. 先把它粘贴到记事本里，下一步要用。**这个字符串就是数据库密码，不要发到公开群里。**

> 建表不需要你做。网站第一次访问接口时会自动创建 `users`、`todos`、`app_meta`，并写入演示账号。

---

## 3. 注册 Netlify 并导入项目

1. 打开 <https://app.netlify.com/signup>。
2. 点 **Sign up with GitHub**（不要用邮箱注册，避免收不到验证邮件）。
3. GitHub 会问是否授权 Netlify，点 **Authorize**。
4. 如果让你填团队名，随便填一个，例如 `flowlist`。
5. 进入 Netlify 控制台，点 **Add new site** → **Import an existing project**。
6. 选择 **Deploy with GitHub**：
   - 第一次会要求安装/授权 Netlify 的 GitHub App → 选择 **Only select repositories** → 选中 `flowlist` → **Install**。
   - 回到 Netlify，选择 `flowlist` 仓库。
7. **Build settings** 页面应该会自动读取仓库里的 `netlify.toml`，显示：
   - Build command：`node scripts/build-netlify.js`
   - Publish directory：`public`
   - Functions directory：`netlify/functions`
   如果是空的，就手动照上面填。
8. 展开 **Environment variables**（有的界面叫 **Add environment variables**），添加：

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | 第 2 步复制的 Neon 连接串 |
   | `AUTH_SECRET`（可选但推荐） | 随便一段 32 位以上的随机字母数字 |

9. 点 **Deploy site**，等待 1–2 分钟。
10. 部署日志里应出现：
    ```
    [netlify] 已生成 public/：4 个页面 + assets/
    ```
    以及 **Published**。
11. 记下顶部显示的网址，形如 `https://random-name-123.netlify.app`。

> 如果部署失败，先看日志最后几行；常见原因是 Build command / Publish directory 没填对，或仓库根目录没有 `netlify.toml`。

---

## 4. 必做：验证数据库和接口

1. 浏览器打开：
   ```
   https://你的网址/api/health
   ```
   应返回类似：
   ```json
   {"ok":true,"status":"数据库连接正常","mode":"neon","dbHost":"..."}
   ```
   - 如果是 503 / 500：回到 Netlify **Site configuration → Environment variables**，确认 `DATABASE_URL` 存在、值完整、作用域包含 **Functions**，然后 **Deploys → Trigger deploy → Deploy site** 重新部署。
2. 打开 `/login`，点「一键填入」→ 登录：
   - 账号 `demo`，密码 `demo1234`
   - 应看到 5 条示例待办、完成度 40%
3. 依次测试：
   - 新增一条中文待办
   - 勾选完成，进度环变化
   - 筛选“已完成”“进行中”
   - 重命名、删除
   - 刷新页面，数据还在
   - 右上角切换深色模式
   - 手机或 F12 手机模式（390×844）
4. 注册一个新账号，确认只能看到自己的数据。

---

## 5. 修改网址（可选，但建议）

默认网址是随机单词，老师不好记。

1. Netlify 项目 → **Site configuration** → **Site details**。
2. 点 **Change site name**，改成例如 `flowlist-zhangsan`。
3. 新网址变成 `https://flowlist-zhangsan.netlify.app`。
4. 旧网址会跳转，不影响使用。

> Netlify 免费站点默认公开，没有 Vercel 的 Deployment Protection，不需要额外关闭什么。
> 如果你在 Netlify 里开过 Password protection（付费功能），请关掉。

---

## 6. 实验报告截图怎么改

Vercel 相关的截图全部换成 Netlify 的，其余界面截图不变：

| 编号 | 截图内容 | 位置 |
| --- | --- | --- |
| 图 1 | Netlify 部署成功 | 项目 **Deploys** 页面，最新一条 **Published** |
| 图 2 | Netlify 构建日志 | 点进 Deploys → 日志里出现 `已生成 public/` 和 `Published` |
| 图 3 | 环境变量 | **Site configuration → Environment variables**，截到 `DATABASE_URL`（值打码） |
| 图 4 | 函数日志（可选） | **Functions → api**，证明接口在运行 |
| 图 5 | Neon 表结构 | Neon 控制台 **Tables**，`users` / `todos` |
| 图 6 | Neon 数据 | `todos` 表里能看到中文标题 |
| 图 7 | `/api/health` 返回 | 浏览器打开接口地址，截“数据库连接正常” |
| 图 8 | 无痕窗口访问 | 证明不用登录 Netlify |
| 图 9–20 | 首页 / 登录 / 注册 / 主界面 / 新增 / 勾选 / 筛选 / 深色 / 手机 / 空状态 / 中文 / 刷新持久化 | 和之前的清单一样 |

写报告时部署章节可以写：

> 由于 Vercel 账号注册需要手机验证且无法通过，本项目部署在 Netlify；
> 前端由 Netlify CDN 托管，接口由 Netlify Functions 提供，数据库使用 Neon PostgreSQL。

这不会影响“系统能通过网址访问、能登录、能增删改查、数据持久化”的验收。

---

## 7. 常见问题

**Q1：Netlify 注册也要手机号 / 信用卡怎么办？**
先别继续，直接用第 8 节的 Render，代码和 Neon 都不用改。

**Q2：部署后打开是 404。**
- 仓库根目录没有 `index.html`（上传时多套了一层文件夹）。
- 或 Publish directory 不是 `public`。
- 或构建没跑：检查 Build command 是否为 `node scripts/build-netlify.js`。

**Q3：`/api/health` 返回 404。**
仓库根目录没有 `netlify.toml`，或 Functions directory 不是 `netlify/functions`。
确认 `netlify/functions/api.mjs` 存在，然后重新部署。

**Q4：`/api/health` 返回 500 / 503。**
`DATABASE_URL` 没配、复制不完整、作用域没勾 Functions，或 Neon 项目被暂停。
改完环境变量后必须 **Trigger deploy** 一次。

**Q5：登录后马上跳回登录页。**
清理该站点的浏览器数据后重试；或两次部署之间 `AUTH_SECRET` 变了，旧 token 失效。

**Q6：中文乱码。**
Neon 默认 UTF-8；不要用记事本把源文件另存为 GBK。重新上传 UTF-8 文件即可。

**Q7：Netlify 页面在国内打不开 / 很慢。**
换手机热点试；如果仍然不行，用第 8 节 Render，或把网址发我，我再给别的方案。

**Q8：Netlify 免费额度够吗？**
课程演示的访问量远远用不完，免费方案足够。

---

## 8. 备用方案：Render（Netlify 注册也不行时）

Render 同样是 GitHub 登录、免费、通常不要卡。项目里已经带好 `render.yaml`。

1. 打开 <https://render.com>，点 **Get Started** → **GitHub**，授权。
   - 如果它强制要求绑卡，就停下来告诉我，我再换平台。
2. 进入 Dashboard，点 **New +** → **Blueprint**：
   - 连接你的 `flowlist` 仓库
   - Render 会自动读取 `render.yaml`
   - 提示填写 `DATABASE_URL` 时，粘贴第 2 步的 Neon 连接串
   - `AUTH_SECRET` 会自动生成
   - 点 **Apply**
3. 如果没有 Blueprint，就用 **New + → Web Service** 手动建：
   - 选择仓库 `flowlist`
   - Name：`flowlist`
   - Region：Singapore
   - Branch：`main`
   - Runtime：Node
   - Build Command：`npm install`
   - Start Command：`node scripts/dev-server.js`
   - Instance Type：**Free**
4. 在 **Environment** 里添加：
   - `DATABASE_URL` = Neon 连接串
   - `AUTH_SECRET` = 随机字符串
   - `NODE_VERSION` = `22`
5. 点 **Create Web Service**，等待部署完成。
6. 网址形如 `https://flowlist-xxxx.onrender.com`。
7. 访问 `/api/health` 验证。

> **Render 免费服务的缺点**：15 分钟没人访问会休眠，下次打开会显示一个加载页，约 1 分钟唤醒。
> 老师检查前 2 分钟先自己打开一次，之后就正常了。
> 页面、登录、数据库功能都正常。

---

## 9. 部署完发我这些

1. 最终网址（`https://xxx.netlify.app` 或 `https://xxx.onrender.com`）
2. 部署平台是 Netlify 还是 Render
3. 你截好的图（第 6 节清单）
4. 遇到的问题 / 报错截图

我先帮你确认线上功能和截图是否齐全，再写实验报告。

---

## 10. 只做这几件事，不用碰代码

1. 上传新 zip 到 GitHub
2. 注册 Neon，复制连接串
3. 注册 Netlify，导入仓库，填 `DATABASE_URL`
4. 部署后打开 `/api/health` 和 `/login` 验证
5. 截图

不需要：改代码、建表、装 Node、装数据库、买域名、绑卡。
