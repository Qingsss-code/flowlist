# 内置依赖说明

为了兼容 Netlify Functions 的函数打包（它不会自动把 npm 依赖放进函数包），
这里把两个纯 JS 依赖直接内置，函数包因此不需要任何 `node_modules`。

| 文件 | 来源 | 版本 | 许可证 |
| --- | --- | --- | --- |
| `neon.js` | `@neondatabase/serverless` 的 `index.js` | 1.2.2 | MIT，见 `neon.LICENSE` |
| `bcrypt.js` | `bcryptjs` 的 `dist/bcrypt.js` | 2.4.3 | MIT/BSD，见 `bcrypt.LICENSE` |

升级方式：在本地 `npm install` 后，把新版本的对应文件覆盖到这里，并同步更新版本号。
