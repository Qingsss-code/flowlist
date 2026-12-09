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

## 3. 注册 Netlify 并导入项目（2026 新版界面）

> **Netlify 从 2026 年 11 月开始分批切换到新版界面**：团队首页不再显示 “Add new site”，
> 而是 “Bring your first app to life” 加三张卡片。你截图里看到的就是新版，不是你操作错了。

1. 打开 <https://app.netlify.com/signup>，用 GitHub 登录；已经登录就直接看团队首页。
2. 在首页中间找到三张卡片，点第三张 **Import from Git**
   （卡片下方小字：Connect your repository and deploy on every push）。
   - **不要**点上面的 AI 输入框，也不要点 “Drop files to deploy”：前者是让 AI 新建项目，后者只能放静态文件，没有我们的后端接口。
3. 选择 **GitHub**，按提示授权 Netlify 访问仓库：
   - 如果列表里没有 `flowlist`，点 **Configure Netlify on GitHub / Adjust permissions**，
     选择 **Only select repositories** → 勾选 `flowlist` → **Install**。
4. 选择仓库 `Qingsss-code/flowlist`，分支选 `main`。
5. 进入 **Publish settings / Build settings**，填：
   - Project name：`flowlist`
   - Build command：`node scripts/build-netlify.js`
   - Publish directory：`public`
   - Functions directory：`netlify/functions`
   如果页面提示已经读取到 `netlify.toml` 并自动填好，就保持默认，不要改。
6. 如果页面上有 **Environment variables** 或 **Advanced** 折叠项，先展开添加：

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | 第 2 步复制的 Neon 连接串 |
   | `AUTH_SECRET`（可选） | 一段 32 位以上的随机字母数字 |

   如果导入页没有这个选项，先点 **Publish**；部署完再按第 4 节补环境变量，然后重新部署一次。
7. 点 **Publish**（新版按钮叫 Publish，不叫 Deploy site），等待 1–2 分钟。
8. **关键：把项目改成公开。**
   新版 Netlify 项目默认是 Private，只有团队成员能看。部署成功后页面会提示
   “Only your team can see a new app. Make it public when it's ready for everyone.”
   - 直接点 **Make public**；或
   - 进入 **Project configuration → General → Visitor access → Project visibility**，
     选择 **Public**，保存。
   **不做这一步，老师打开会跳到 Netlify 登录页。**
9. 记下网址：
   - 项目 Overview 页的 **Production URL** / **Open production deploy**；
   - 或左侧 **Domain management → Production domains**。
   形如 `https://flowlist-xxxx.netlify.app`。

> 如果你的团队还是旧版界面（有 **Add new site** 按钮），操作是：
> **Add new site → Import an existing project → GitHub → 选仓库 → 填上面同样的 Build command / Publish directory → Deploy site**。
> 旧版没有“默认私有”，部署完直接公开。

> **新版导入页出现 “We set up flowlist for you” 怎么办？**
> 页面下方有 **Keys and secrets**，这就是填环境变量的地方：
> 点 **Add a key** → 把 Name 里默认的 `STRIPE_SECRET_KEY` **删掉**，改成 `DATABASE_URL`
> → Value 粘贴 Neon 连接串 → 建议勾选 **Contains secret values** → **Add key**。
> 需要的话再 Add a key 加 `AUTH_SECRET`。然后点 **Start building**。
> 如果没看到这个页面，就按第 4 节在项目里补。

> 如果部署失败，先看日志最后几行；常见原因是 Build command / Publish directory 没填对，或仓库根目录没有 `netlify.toml`。

---

## 4. 必做：补环境变量并验证

0. **如果第 3 步没有填 `DATABASE_URL`**：
   - 进入项目 → **Project configuration** → **Environment variables** → **Add a variable**
   - Key：`DATABASE_URL`，Value：粘贴 Neon 连接串
   - 作用域勾选 **Functions**（有 **Builds** 也勾上）→ 保存
   - 左侧 **Deploys** → **Trigger deploy** → **Deploy project**
   环境变量只对新的部署生效，必须重新部署一次。

1. 浏览器打开：
   ```
   https://你的网址/api/health
   ```
   应返回类似：
   ```json
   {"ok":true,"status":"数据库连接正常","mode":"neon","dbHost":"..."}
   ```
   - 如果是 503 / 500：回到 Netlify **Project configuration → Environment variables**，确认 `DATABASE_URL` 存在、值完整、作用域包含 **Functions**，然后 **Deploys → Trigger deploy → Deploy project** 重新部署。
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
5. 用**无痕窗口**（不登录 Netlify）打开网址，能直接看到首页。
   - 如果跳到 Netlify 登录页，说明项目还是 Private：
     **Project configuration → General → Visitor access → Project visibility → Public**。

---

## 5. 修改网址（可选，但建议）

默认网址是随机单词，老师不好记。

1. 项目 → **Project configuration → General**，找到 **Project name / Site name**，点 **Change**。
   如果新版界面没有这一项，就在 **Domain management → Production domains** 里看当前网址。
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
| 图 3 | 环境变量 | **Project configuration → Environment variables**，截到 `DATABASE_URL`（值打码） |
| 图 4 | 项目已公开 | **Project configuration → General → Visitor access**，显示 Public（证明老师不用登录） |
| 图 5 | 函数日志（可选） | **Functions → api**，证明接口在运行 |
| 图 6 | Neon 表结构 | Neon 控制台 **Tables**，`users` / `todos` |
| 图 7 | Neon 数据 | `todos` 表里能看到中文标题 |
| 图 8 | `/api/health` 返回 | 浏览器打开接口地址，截“数据库连接正常” |
| 图 9 | 无痕窗口访问 | 证明不用登录 Netlify |
| 图 10–21 | 首页 / 登录 / 注册 / 主界面 / 新增 / 勾选 / 筛选 / 深色 / 手机 / 空状态 / 中文 / 刷新持久化 | 和之前的清单一样 |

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

**Q4：`/api/health` 返回 500 / 503，或登录页提示「请求失败，请稍后重试」。**
`DATABASE_URL` 没配、复制不完整、作用域没勾 Functions，或 Neon 项目被暂停。
先打开 `/api/health` 看具体返回：
- 500 / 503：检查 **Project configuration → Environment variables** 里的 `DATABASE_URL`；
- 404：检查 `netlify.toml` 和 `netlify/functions/api.mjs` 是否存在；
- health 正常但登录失败：看 **Functions → api → Logs**。
改完环境变量后必须 **Trigger deploy** 一次。
另外，每个 Netlify 站点有独立的环境变量；如果你建了两个站点（例如 `flowlist-3umw` 和 `flowlist-h3cd`），只在你最终要用的那个站点里配置。

**Q4-1：`/api/health` 显示 `This function has crashed: Cannot find module '@neondatabase/serverless'`。**
这是 Netlify 的函数打包没有把 npm 依赖放进函数包。新版项目已把 Neon 客户端和 bcrypt 内置到
`lib/vendor/`，不再依赖 npm。把新包里的 `lib/vendor/`、`lib/store-neon.js`、`lib/auth.js`、`package.json`
重新上传到 GitHub（或直接重传整个新 zip 的内容），等 Netlify 重新部署即可。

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
