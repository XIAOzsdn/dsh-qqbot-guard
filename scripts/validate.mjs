/**
 * 交付前自检：AST 语法解析 + 配置 Schema 校验 + 响应信封校验 + 清单完整性。
 * 任一失败都会以非零码退出（“盖章才能出门”）。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const errors = [];

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
  } catch (error) {
    errors.push({ name, error: error instanceof Error ? error.message : String(error) });
    results.push({ name, ok: false });
  }
}

function walkJs(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test') continue;
      walkJs(full, out);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      out.push(full);
    }
  }
  return out;
}

await check('AST 语法解析（node --check）', () => {
  const files = walkJs(root);
  for (const file of files) {
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${file} 语法错误：${r.stderr || r.stdout}`);
  }
  return `${files.length} 个文件通过`;
});

await check('package.json 清单完整', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const key of ['name', 'version', 'type', 'exports', 'dsh']) {
    if (!pkg[key]) throw new Error(`缺少 ${key}`);
  }
  if (pkg.type !== 'module') throw new Error('type 必须是 module');
  if (!pkg.engines || !pkg.engines.node) throw new Error('缺少 engines.node');
  if (!Array.isArray(pkg.os) || !pkg.os.includes('win32')) throw new Error('os 声明不完整');
  if (!pkg.dsh.bundle || !pkg.dsh.bundle.patch) throw new Error('缺少 dsh.bundle.patch');
  // 插件不再提供 dsh 设置页：dsh.client 必须不存在，避免又被挂上旧面板
  if (pkg.dsh.client) throw new Error('dsh.client 应已移除（控制台只在独立网页端）');
  for (const rel of ['index.js', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json']) {
    if (!existsSync(join(root, rel))) throw new Error(`缺少文件 ${rel}`);
  }
  if (existsSync(join(root, 'client.js'))) throw new Error('client.js 应已删除');
  return pkg.name + '@' + pkg.version;
});

await check('locale 元数据', () => {
  for (const lang of ['zh', 'en']) {
    const data = JSON.parse(readFileSync(join(root, 'locale', lang + '.json'), 'utf8'));
    if (!data.meta || !data.meta.title || !data.meta.description) throw new Error(`${lang} 缺少 meta.title / description`);
  }
  return 'zh/en 均完整';
});

await check('cordis.patch.yml 基本结构', () => {
  const text = readFileSync(join(root, 'cordis.patch.yml'), 'utf8');
  if (!/- insert:/u.test(text)) throw new Error('缺少 insert');
  if (!/id: qqbot-guard/u.test(text)) throw new Error('缺少 id: qqbot-guard');
  if (!/name: dsh-qqbot-guard/u.test(text)) throw new Error('缺少 name: dsh-qqbot-guard');
  return '通过';
});

await check('配置 Schema 与归一化', async () => {
  const { Config, normalizeSettings } = await import(pathToFileURL(join(root, 'lib', 'config.js')).href);
  if (!Config || typeof Config !== 'function') throw new Error('Config 不是 schemastery Schema');
  // v2.1.0 起官方 QQBot 凭据（AppID / AppSecret）已彻底移除，宿主配置只剩命名空间与数据目录
  const parsed = Config({ settingsNs: 'qqg-test', dataDir: '/tmp/qqg' });
  if (parsed.settingsNs !== 'qqg-test') throw new Error('Config 未保留 settingsNs');
  if (parsed.dataDir !== '/tmp/qqg') throw new Error('Config 未保留 dataDir');
  if (typeof Config({}).settingsNs !== 'string') throw new Error('Config 缺少 settingsNs 默认值');
  const json = Config.toJSON();
  const top = json.refs && json.refs[json.uid];
  if (!top || top.type !== 'object') throw new Error('Config 必须是 object schema');
  const r = normalizeSettings({
    moderation: { action: 'kick', muteSeconds: 999999999, keywords: ['a', 'a', 3] },
    join: { welcome: { variants: ['x'] } },
    napcat: { wsUrl: '127.0.0.1:3001' },
  });
  if (r.value.moderation.action !== 'kick') throw new Error('action 未保留');
  if (r.value.moderation.muteSeconds > 30 * 24 * 3600) throw new Error('muteSeconds 未限幅');
  if (r.value.moderation.keywords.length !== 1) throw new Error('keywords 未去重/过滤');
  if (r.value.napcat.wsUrl !== 'ws://127.0.0.1:3001') throw new Error('napcat.wsUrl 未自动补协议');
  if ('appId' in r.value || 'appSecret' in r.value) throw new Error('已移除的官方凭据字段仍在设置里');
  return '通过';
});

await check('响应信封 Schema', async () => {
  const { ok, fail, assertEnvelope } = await import(pathToFileURL(join(root, 'lib', 'envelope.js')).href);
  assertEnvelope(ok({ test: true }));
  assertEnvelope(fail('E', '错误'));
  return '通过';
});

await check('违规规则引擎', async () => {
  const { matchRules, decideAction } = await import(pathToFileURL(join(root, 'lib', 'moderation.js')).href);
  const moderation = {
    keywords: ['坏话'], regexes: [], detectLinks: false, linkWhitelist: [],
    spam: { enabled: false }, action: 'warn', escalation: { enabled: true, violations: 3, action: 'kick' },
  };
  const hits = matchRules('你在说坏话', moderation);
  if (!hits.length) throw new Error('关键词未命中');
  if (decideAction(hits, 2, moderation).action !== 'kick') throw new Error('升级动作未生效');
  return '通过';
});

await check('跨平台兼容性自检', async () => {
  const { checkCompat, probeNetwork } = await import(pathToFileURL(join(root, 'lib', 'compat.js')).href);
  const dir = mkdtempSync(join(tmpdir(), 'qqg-validate-'));
  try {
    const c = checkCompat({ dataDir: dir, webAvailable: true });
    if (!c.checks || c.checks.length < 8) throw new Error('兼容性检查项过少');
    for (const id of ['node', 'platform', 'arch', 'fetch', 'abort', 'dataDir', 'web']) {
      if (!c.checks.some((x) => x.id === id)) throw new Error('缺少检查项 ' + id);
    }
    if (typeof probeNetwork !== 'function') throw new Error('缺少网络探测函数');
    return `${c.platform}/${c.arch} · Node ${c.node} · 必检通过=${c.ok}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await check('网页控制台静态资源', () => {
  for (const rel of ['webpanel/index.html', 'webpanel/app.js', 'webpanel/style.css', 'webpanel/meteors.js']) {
    if (!existsSync(join(root, rel))) throw new Error(`缺少面板文件 ${rel}`);
  }
  const html = readFileSync(join(root, 'webpanel', 'index.html'), 'utf8');
  if (!html.includes('id="setup-form"')) throw new Error('缺少首次设置密码页面');
  if (!html.includes('/app.js')) throw new Error('index.html 未引入 app.js');
  if (!html.includes('/meteors.js')) throw new Error('index.html 未引入流星特效');
  const css = readFileSync(join(root, 'webpanel', 'style.css'), 'utf8');
  if (!css.includes('#meteors')) throw new Error('样式缺少流星画布定义');
  if (!css.includes('.tab::before')) throw new Error('样式缺少标签悬停高亮');
  const server = readFileSync(join(root, 'lib', 'webpanel.js'), 'utf8');
  if (!server.includes('meteors\\.js')) throw new Error('静态资源白名单未放行 meteors.js');
  return 'index.html + app.js + style.css + meteors.js';
});

await check('独立面板与密码', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (!pkg.files.includes('webpanel')) throw new Error('package.json files 未包含 webpanel');
  const auth = readFileSync(join(root, 'lib', 'auth.js'), 'utf8');
  if (!auth.includes('checkPasswordPolicy')) throw new Error('缺少密码策略校验');
  if (!auth.includes('setup({')) throw new Error('缺少首次初始化流程');
  if (auth.includes('DEFAULT_HASHES')) throw new Error('仍内置默认密码');
  if (auth.includes('operator')) throw new Error('仍残留双账户（operator）逻辑');
  if (auth.includes('xujianan1029') || /['"]Linux['"]/u.test(auth)) throw new Error('源码中出现明文密码');
  const panel = readFileSync(join(root, 'lib', 'webpanel.js'), 'utf8');
  if (!panel.includes("'/api/qqg/setup'")) throw new Error('缺少首次设置密码接口');
  if (panel.includes('operatorPassword')) throw new Error('面板仍接收双密码字段');
  return '单账户首次设密 + 字母数字策略';
});

for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  -> ' + r.detail : ''}`);
}
if (errors.length) {
  console.error('\n自检失败：');
  for (const e of errors) console.error(`- ${e.name}: ${e.error}`);
  process.exit(1);
}
console.log('\n全部自检通过。');
