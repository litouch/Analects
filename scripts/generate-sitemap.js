/**
 * 生成 sitemap.xml
 *
 * 用法（在项目根目录, 提交代码之前运行）:
 *   npm run sitemap
 *
 * 规则:
 *  - 扫描下面 DIRS 里每个目录下的 .html 文件, 每个目录的 index.html 排在最前
 *  - lastmod 取该文件最后一次 git 提交的日期;
 *    如果文件有未提交的修改(或是新文件), 则取今天的日期
 *  - 输出到项目根目录的 sitemap.xml (webpack 会复制到 dist)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://www.lunyu.xyz';

// 需要收录的目录 (目录不存在会自动跳过并提示)
const DIRS = ['chapters', 'people', 'topics', 'idioms'];

// 根目录下需要收录的单个页面 (文件不存在会自动跳过)
// 注意: 登录, 账号, 我的笔记, 分享相关页面不要放进来
const ROOT_PAGES = [];

// 即使在上面的目录里, 也不收录的文件名 (如有测试页)
const EXCLUDE = new Set(['test.html', 'new.html', '404.html']);

const today = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD

function git(cmd) {
  return execSync(`git -c core.quotepath=false ${cmd}`, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).toString();
}

// 有未提交修改 / 未跟踪的文件 -> 视为"今天更新"
let dirty = new Set();
let hasGit = true;
try {
  dirty = new Set(
    git('status --porcelain --untracked-files=all')
      .split('\n')
      .filter(Boolean)
      .map((l) => l.slice(3).replace(/^"|"$/g, ''))
  );
} catch (e) {
  hasGit = false;
  console.warn('! 未检测到 git 仓库, lastmod 将全部使用今天的日期');
}

function lastmod(rel) {
  if (!hasGit || dirty.has(rel)) return today;
  try {
    const d = git(`log -1 --format=%cs -- "${rel}"`).trim();
    if (d) return d;
  } catch (e) {}
  return today;
}

const entries = [{ rel: 'index.html', loc: `${BASE}/` }];

for (const f of ROOT_PAGES) {
  if (fs.existsSync(path.join(ROOT, f))) entries.push({ rel: f, loc: `${BASE}/${f}` });
}

const summary = {};
for (const d of DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir)) {
    console.warn(`! 目录不存在, 已跳过: ${d}/`);
    continue;
  }
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.html') && !EXCLUDE.has(f))
    .sort((a, b) => {
      if (a === 'index.html') return -1;
      if (b === 'index.html') return 1;
      return a.localeCompare(b, 'en', { numeric: true });
    });
  if (!files.includes('index.html')) console.warn(`! ${d}/ 下没有 index.html`);
  summary[d] = files.length;
  for (const f of files) entries.push({ rel: `${d}/${f}`, loc: `${BASE}/${d}/${f}` });
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  entries
    .map((e) => `  <url><loc>${esc(e.loc)}</loc><lastmod>${lastmod(e.rel)}</lastmod></url>`)
    .join('\n') +
  '\n</urlset>\n';

fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);

console.log(`sitemap.xml 已生成, 共 ${entries.length} 个网址:`);
console.log(`  首页/根目录页面: ${entries.length - Object.values(summary).reduce((a, b) => a + b, 0)}`);
for (const [d, n] of Object.entries(summary)) console.log(`  ${d}/: ${n}`);
