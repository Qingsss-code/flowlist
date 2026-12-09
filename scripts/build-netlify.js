'use strict';

/**
 * Netlify 构建步骤：把根目录的 4 个页面和 assets 复制到 public/。
 * Netlify 以 public/ 作为静态站点发布目录，函数在 netlify/functions/ 下。
 * 这样不用把源文件（lib、api、package.json）暴露成静态资源。
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'public');
const PAGES = ['index.html', 'login.html', 'register.html', 'app.html'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const page of PAGES) {
  fs.copyFileSync(path.join(ROOT, page), path.join(OUT, page));
}

fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });

console.log(`[netlify] 已生成 public/：${PAGES.length} 个页面 + assets/`);
