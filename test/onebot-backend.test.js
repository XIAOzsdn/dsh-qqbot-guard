import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BACKENDS, resolveBackendConfig, resolveBackendProfile, probeTcp, spawnBackend, wsTarget, extractConsoleQr, stripAnsi, extractConsoleQrHtml, ansiLineToHtml, inspectCommand, firstCommandToken, findQrImageFile, sniffImageMime, candidateWsUrls, parseLagrangeConfig, findRunningProcess, searchBackendCommand, readOneBot11Config } from '../lib/onebot-backend.js';
import { inferBackendId, normalizeSettings } from '../lib/config.js';
import { BotManager } from '../lib/bot.js';

test('wsTarget 解析 ws/wss 地址', () => {
  assert.deepEqual(wsTarget('ws://127.0.0.1:3001'), { host: '127.0.0.1', port: 3001 });
  assert.deepEqual(wsTarget('wss://example.com/onebot'), { host: 'example.com', port: 80 });
  assert.deepEqual(wsTarget('ws://[::1]:3001'), { host: '::1', port: 3001 });
  assert.equal(wsTarget('not-a-url'), null);
  assert.equal(wsTarget(''), null);
});

test('probeTcp：监听中的端口可连，未监听返回 false', async () => {
  const server = createServer(() => {});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    assert.equal(await probeTcp('127.0.0.1', port, 1000), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(await probeTcp('127.0.0.1', port, 300), false);
});

test('spawnBackend：空命令返回错误，不抛异常', () => {
  const r = spawnBackend('');
  assert.equal(r.ok, false);
  assert.match(r.error, /启动命令/);
});

test('inspectCommand：区分系统命令 / 绝对路径 / 相对路径 / 不存在的文件', () => {
  // schtasks 这类系统命令交给 shell，不做文件校验
  assert.equal(inspectCommand('schtasks /run /TN "Lagrange"').code, 'SYSTEM');
  // 相对路径在宿主 cwd（不是协议端目录）下几乎必然找不到，必须给出可读原因
  const rel = inspectCommand('Lagrange.OneBot.exe');
  assert.equal(rel.ok, false);
  assert.equal(rel.code, 'RELATIVE');
  assert.match(rel.message, /绝对路径/u);
  // 绝对路径但文件不存在
  const missing = inspectCommand('C:\\definitely-not-here\\Lagrange.OneBot.exe');
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'MISSING');
  // 绝对路径且真实存在：工作目录跟着可执行文件走
  const dir = mkdtempSync(join(tmpdir(), 'qqg-cmd-'));
  const file = join(dir, 'run.bat');
  writeFileSync(file, '@echo off\n', 'utf8');
  try {
    const hit = inspectCommand(`"${file}" -q 1`);
    assert.equal(hit.ok, true);
    assert.equal(hit.cwd, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('firstCommandToken：去掉引号只取第一个 token', () => {
  assert.equal(firstCommandToken('"C:\\a b\\run.bat" -q 1'), 'C:\\a b\\run.bat');
  assert.equal(firstCommandToken("'./x.sh' --flag"), './x.sh');
  assert.equal(firstCommandToken('  napcat.bat  '), 'napcat.bat');
  assert.equal(firstCommandToken(''), '');
});

test('candidateWsUrls：本机候选使用正向 WebSocket 端口，不把反向 8080 当候选', () => {
  const local = candidateWsUrls({ backend: 'lagrange', wsUrlByBackend: { lagrange: 'ws://127.0.0.1:8081' } });
  assert.deepEqual(local, ['ws://127.0.0.1:8081'], 'Lagrange 正向 WS 默认 8081');
  const customLocal = candidateWsUrls({ backend: 'lagrange', wsUrlByBackend: { lagrange: 'ws://127.0.0.1:9999' } });
  assert.equal(customLocal[0], 'ws://127.0.0.1:9999', '用户填的地址排第一');
  assert.ok(customLocal.includes('ws://127.0.0.1:8081'), '补上正向 WS 默认端口 8081');
  assert.ok(!customLocal.includes('ws://127.0.0.1:8080'), '反向 WebSocket 8080 不应作为正向候选');
  const remote = candidateWsUrls({ backend: 'lagrange', wsUrlByBackend: { lagrange: 'ws://10.0.0.9:9000' } });
  assert.deepEqual(remote, ['ws://10.0.0.9:9000'], '远程地址只保留用户填的');
  assert.deepEqual(candidateWsUrls({ backend: 'napcat', wsUrlByBackend: { napcat: 'ws://127.0.0.1:3001' } }),
    ['ws://127.0.0.1:3001', 'ws://127.0.0.1:3000']);
});

test('parseLagrangeConfig：新版 Implementations 布局按 ForwardWebSocket 取端口', () => {
  const cfg = parseLagrangeConfig(JSON.stringify({
    Implementations: [
      { Type: 'ReverseWebSocket', Host: '127.0.0.1', Port: 9000, Suffix: '/onebot/v11/ws', Token: 'r' },
      { Type: 'ForwardWebSocket', Host: '127.0.0.1', Port: 8081, Token: 'f' },
      { Type: 'HttpPost', Host: '127.0.0.1', Port: 9001 },
      { Type: 'Http', Host: '127.0.0.1', Port: 8083 },
    ],
  }));
  assert.equal(cfg.port, 8081, '必须取 ForwardWebSocket 的端口');
  assert.equal(cfg.token, 'f');
  assert.equal(cfg.forwardPort, 8081);
  assert.equal(cfg.httpPort, 8083, 'Http 也是 Lagrange 监听端口，单独记录');
  assert.equal(cfg.outboundPort, 9000, 'ReverseWebSocket / HttpPost 的端口是对端地址，只作诊断，不采用');
  assert.deepEqual(cfg.outboundTypes, ['ReverseWebSocket', 'HttpPost']);
  assert.equal(cfg.wsEnabled, true);
  assert.deepEqual(cfg.implementationTypes, ['ReverseWebSocket', 'ForwardWebSocket', 'HttpPost', 'Http']);

  // 只启用了反向 WebSocket / HttpPost：正向 WS 未启用，且它们的端口不能当作 Lagrange 端口
  const reverseOnly = parseLagrangeConfig({
    Implementations: [{ Type: 'ReverseWebSocket', Port: 9000 }, { Type: 'HttpPost', Port: 9002 }],
  });
  assert.equal(reverseOnly.wsEnabled, false);
  assert.equal(reverseOnly.port, 0, '对端端口不能作为插件连接端口');
  assert.equal(reverseOnly.outboundPort, 9000);
});

test('parseLagrangeConfig：兼容旧版 WebSocket 对象与 Servers 数组布局', () => {
  const modern = parseLagrangeConfig(JSON.stringify({
    Account: { Uin: 123456, AutoReconnect: false },
    WebSocket: { Enabled: true, Host: '0.0.0.0', Port: 8080, Token: 'tk' },
    QrCode: { Console: false },
  }));
  assert.equal(modern.port, 8080);
  assert.equal(modern.token, 'tk');
  assert.equal(modern.autoReconnect, false);
  assert.equal(modern.qrConsole, false);
  assert.equal(modern.wsEnabled, true);

  const legacy = parseLagrangeConfig({
    Servers: [{ Host: '0.0.0.0', Port: 9000, EnableWebSocket: true, Token: 'old' }],
    Account: { AutoReconnect: true },
  });
  assert.equal(legacy.port, 9000);
  assert.equal(legacy.token, 'old');
  assert.equal(legacy.autoReconnect, true);

  // WS 被显式关闭时能识别出来
  const off = parseLagrangeConfig({ WebSocket: { Enabled: false, Port: 8080 } });
  assert.equal(off.wsEnabled, false);
  assert.equal(parseLagrangeConfig('not json'), null);
});

test('parseLagrangeConfig：读取签名服务地址（缺失时为空串，用于秒退诊断）', () => {
  const withSign = parseLagrangeConfig({ SignServerUrl: 'http://127.0.0.1:8080', Implementations: [] });
  assert.equal(withSign.signServerUrl, 'http://127.0.0.1:8080');
  const noSign = parseLagrangeConfig({ Implementations: [] });
  assert.equal(noSign.signServerUrl, '', '未配置签名服务时为空串，诊断据此提示 MagicSigner 不可用');
});

test('sniffImageMime：按文件头识别图片类型，非图片返回空串', () => {
  assert.equal(sniffImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), 'image/png');
  assert.equal(sniffImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffImageMime(Buffer.from('BMxxxx')), 'image/bmp');
  assert.equal(sniffImageMime(Buffer.from('not image')), '');
  assert.equal(sniffImageMime(Buffer.alloc(0)), '');
});

test('findQrImageFile：只认新鲜且是图片的 qrcode.png', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-qrfile-'));
  try {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(200, 7),
    ]);
    writeFileSync(join(dir, 'qrcode.png'), png);
    const hit = findQrImageFile([dir]);
    assert.ok(hit, '应找到 qrcode.png');
    assert.equal(hit.mime, 'image/png');
    assert.match(hit.dataUrl, /^data:image\/png;base64,/u);

    // 过期的图片不算可用
    const old = new Date(Date.now() - 10 * 60_000);
    utimesSync(join(dir, 'qrcode.png'), old, old);
    assert.equal(findQrImageFile([dir]), null, '过期二维码应被拒绝');

    // 同名但不是图片的文件也不算
    rmSync(join(dir, 'qrcode.png'));
    writeFileSync(join(dir, 'qrcode.png'), 'this is not an image '.repeat(20), 'utf8');
    assert.equal(findQrImageFile([dir]), null, '非图片内容应被拒绝');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('协议端预设：默认 LLOneBot，Lagrange 排最后，未知 id 回退 LLOneBot', () => {
  assert.equal(resolveBackendProfile('lagrange').id, 'lagrange');
  assert.equal(resolveBackendProfile('napcat').webuiUrl, 'http://127.0.0.1:6099');
  assert.equal(resolveBackendProfile('llonebot').id, 'llonebot');
  assert.equal(resolveBackendProfile('gocqhttp').wsUrl, 'ws://127.0.0.1:6700');
  // 空值 / 未知值都回退默认 LLOneBot
  assert.equal(resolveBackendProfile('').id, 'llonebot');
  assert.equal(resolveBackendProfile('whatever').id, 'llonebot');
  assert.ok(Object.keys(BACKENDS).includes('custom'));
  // 下拉顺序：LLOneBot 在首位，Lagrange 在末位（官方已停止 OneBot 版本维护）
  const ids = Object.keys(BACKENDS);
  assert.equal(ids[0], 'llonebot');
  assert.equal(ids[ids.length - 1], 'lagrange');
  assert.match(BACKENDS.lagrange.label, /停止维护/u);
});

test('readOneBot11Config：按协议端自身配置读取正向 WS 端口与 token', () => {
  const base = mkdtempSync(join(tmpdir(), 'qqg-11-'));
  try {
    const dir = join(base, 'data', 'config');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'onebot11_123456.json'), JSON.stringify({ enableWs: true, wsPort: 4321, token: 'tk' }));
    const found = readOneBot11Config([base]);
    assert.equal(found.port, 4321);
    assert.equal(found.token, 'tk');
    // NapCat 嵌套结构
    const base2 = mkdtempSync(join(tmpdir(), 'qqg-11-'));
    const dir2 = join(base2, 'config');
    mkdirSync(dir2, { recursive: true });
    writeFileSync(join(dir2, 'onebot11_1.json'), JSON.stringify({ network: { websocketServers: [{ port: 5555, token: 'a', enable: true }] } }));
    assert.equal(readOneBot11Config([base2]).port, 5555);
    assert.equal(readOneBot11Config([join(base, 'nope')]), null);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('searchBackendCommand：自动搜索协议端可执行文件，未知类型返回空串且不抛异常', () => {
  assert.equal(searchBackendCommand('custom'), '');
  assert.equal(searchBackendCommand(''), '');
  for (const id of ['llonebot', 'napcat', 'gocqhttp', 'lagrange']) {
    const found = searchBackendCommand(id);
    assert.equal(typeof found, 'string');
    if (found) assert.match(found, /\.(exe|bat)$/iu, '命中时必须是可执行文件或批处理');
  }
});

test('WebUI 地址不做预设：留空即由插件实时读取协议端 webui.json', () => {
  assert.equal(normalizeSettings({ napcat: { backend: 'llonebot', webuiUrl: '' } }).value.napcat.webuiUrl, '');
  assert.equal(normalizeSettings({ napcat: { backend: 'napcat', webuiUrl: '' } }).value.napcat.webuiUrl, '');
  assert.equal(normalizeSettings({ napcat: { backend: 'lagrange', webuiUrl: '' } }).value.napcat.webuiUrl, '');
  assert.equal(normalizeSettings({ napcat: { backend: 'llonebot', webuiUrl: 'http://192.168.1.5:3080' } }).value.napcat.webuiUrl, 'http://192.168.1.5:3080', '用户显式填写的地址保留');
  // 只填 127.0.0.1:3080 时自动补 http://
  assert.equal(normalizeSettings({ napcat: { backend: 'llonebot', webuiUrl: '127.0.0.1:3080' } }).value.napcat.webuiUrl, 'http://127.0.0.1:3080');
});

test('resolveBackendConfig：用户填写优先，留空用预设', () => {
  const lagrange = resolveBackendConfig({ backend: 'lagrange', wsUrl: '' });
  assert.equal(lagrange.wsUrl, 'ws://127.0.0.1:8081');
  const napcat = resolveBackendConfig({ backend: 'napcat', wsUrl: '' });
  assert.equal(napcat.wsUrl, 'ws://127.0.0.1:3001');
  assert.equal(napcat.webuiUrl, 'http://127.0.0.1:6099');
  const custom = resolveBackendConfig({ backend: 'custom', wsUrl: 'ws://10.0.0.2:9000', startCommand: 'run.bat' });
  assert.equal(custom.wsUrl, 'ws://10.0.0.2:9000');
  assert.equal(custom.startCommand, 'run.bat');
});

test('老配置按端口推断协议端（避免 NapCat 被误判成默认 Lagrange）', () => {
  assert.equal(inferBackendId(undefined, 'ws://127.0.0.1:3001', 'lagrange'), 'napcat');
  assert.equal(inferBackendId('', 'ws://127.0.0.1:8080', 'lagrange'), 'lagrange');
  assert.equal(inferBackendId('', 'ws://127.0.0.1:8081/onebot', 'lagrange'), 'lagrange');
  assert.equal(inferBackendId('', 'ws://127.0.0.1:6700', 'lagrange'), 'gocqhttp');
  assert.equal(inferBackendId('', '', 'lagrange'), 'lagrange');
  // 显式填写优先于端口推断
  assert.equal(inferBackendId('llonebot', 'ws://127.0.0.1:8081', 'lagrange'), 'llonebot');
  // 走完整归一化：老配置只有 wsUrl 时也能推断出 napcat
  const out = normalizeSettings({ napcat: { enabled: true, wsUrl: 'ws://127.0.0.1:3001' } });
  assert.equal(out.value.napcat.backend, 'napcat');
  assert.equal(out.errors.filter((e) => !e.includes('已忽略')).length, 0);
});

/* ---------------- 自动拉起协议端的防重复（v1.7.5 修复进程雪崩） ---------------- */

test('ANSI 背景色二维码：按颜色还原成 HTML', () => {
  // 模拟终端：白底空格 + 黑底空格交替，共 40 个空格（满足最小宽度）
  const line = '\u001B[47m' + ' '.repeat(20) + '\u001B[40m' + ' '.repeat(20) + '\u001B[0m';
  assert.equal(ansiLineToHtml(line).colored, true);
  const block = Array.from({ length: 12 }, () => line).join('\n');
  const html = extractConsoleQrHtml(block);
  assert.ok(html.includes('background:#fff'), '应保留白色块');
  assert.ok(html.includes('background:#000'), '应保留黑色块');
  assert.equal(html.split('\n').length, 12);
  // 纯文字输出不应误判
  assert.equal(extractConsoleQrHtml('普通日志输出，没有任何二维码内容'), '');
});

test('控制台二维码：去 ANSI 与块提取', () => {
  assert.equal(stripAnsi('\u001B[32m你好\u001B[0m'), '你好');
  const row = '█▀▀▀▀▀█ ▄▄▄ █▀▀▀▀▀█ ▄ █';
  const block = Array.from({ length: 10 }, () => row).join('\n');
  const qr = extractConsoleQr(`启动中...\n${block}\n请扫码\n`);
  assert.equal(qr, block);
  assert.equal(extractConsoleQr('没有任何图形的内容'), '');
  // 少于 8 行不算二维码
  assert.equal(extractConsoleQr(`${row}\n${row}`), '');
});

test('协议端隔离：选 Lagrange 不会沿用 NapCat 的地址和启动命令', () => {
  const lagrange = resolveBackendConfig({
    backend: 'lagrange',
    wsUrl: 'ws://127.0.0.1:3001',
    startCommand: 'C:\\napcat\\napcat.bat -q 123',
  });
  assert.equal(lagrange.wsUrl, 'ws://127.0.0.1:8081');
  assert.equal(lagrange.startCommand, '');

  const napcat = resolveBackendConfig({
    backend: 'napcat', wsUrl: '', startCommand: 'C:\\napcat\\napcat.bat -q 123',
  });
  assert.equal(napcat.wsUrl, 'ws://127.0.0.1:3001');
  assert.equal(napcat.startCommand, 'C:\\napcat\\napcat.bat -q 123');

  const mapped = resolveBackendConfig({
    backend: 'gocqhttp',
    wsUrlByBackend: { gocqhttp: 'ws://127.0.0.1:6701' },
    startCommandByBackend: { gocqhttp: 'C:\\gocq\\gocqhttp.exe' },
  });
  assert.equal(mapped.wsUrl, 'ws://127.0.0.1:6701');
  assert.equal(mapped.startCommand, 'C:\\gocq\\gocqhttp.exe');
});
test('resolveLiveBackend：能直接识别已在运行的本机协议端地址', async () => {
  const server = createServer(() => {});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const dir = mkdtempSync(join(tmpdir(), 'qqg-live-'));
  try {
    const { bot } = makeTestBot(dir);
    const cfg = {
      backend: 'lagrange', enabled: true,
      wsUrlByBackend: { lagrange: `ws://127.0.0.1:${port}` },
      wsUrl: `ws://127.0.0.1:${port}`,
      startCommandByBackend: { lagrange: '' }, startCommand: '',
    };
    const resolved = await bot.resolveLiveBackend(cfg);
    assert.equal(resolved.wsUrl, `ws://127.0.0.1:${port}`);
    assert.equal(resolved.switched, false);
    assert.equal(await bot.anyBackendListening(cfg), `ws://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('findRunningProcess：按进程名识别运行中的进程，不依赖端口', async () => {
  const hit = await findRunningProcess(['node']);
  assert.equal(hit.running, true);
  assert.ok(hit.pid > 0, '应返回 PID');
  const miss = await findRunningProcess(['qqg-definitely-no-such-process']);
  assert.equal(miss.running, false);
  assert.equal(miss.pid, 0);
});

test('describeBackendState：进程运行中未连接提示检查配置；无进程提示启动协议端', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-state-'));
  try {
    const { bot } = makeTestBot(dir);
    // 场景 1：有进程（用当前子进程句柄模拟）但未连接
    bot.napcatTransport = undefined;
    bot.backendChild = { pid: process.pid, exitCode: null, killed: false };
    const running = await bot.describeBackendState(bot.store.settings.napcat);
    assert.equal(running.state, 'running-not-connected');
    assert.equal(running.processRunning, true);
    assert.match(running.message, /协议端进程运行中/u);
    assert.match(running.message, /检查配置/u);

    // 场景 2：没有进程（用不存在的进程名，结果确定）
    bot.backendChild = undefined;
    bot.procCache = { key: '', at: 0, result: null };
    const cfg = {
      backend: 'custom', enabled: true,
      wsUrl: 'ws://127.0.0.1:9',
      startCommand: 'C:\\qqg-no-such-backend.exe',
      startCommandByBackend: { custom: 'C:\\qqg-no-such-backend.exe' },
    };
    const none = await bot.describeBackendState(cfg);
    // 自定义协议端没有已知进程名，不做进程检测：不再谎报「进程未运行」，改为提示确认协议端已在运行
    assert.equal(none.state, 'unknown');
    assert.equal(none.processRunning, false);
    assert.match(none.message, /自定义协议端/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fetchConsoleQr：协议端未运行且无启动命令时给出专业提示', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-noqr-'));
  try {
    const { bot } = makeTestBot(dir);
    const cfg = { backend: 'custom', enabled: true, wsUrl: 'ws://127.0.0.1:9', startCommand: '', startCommandByBackend: { custom: '' } };
    const r = await bot.fetchConsoleQr(cfg, 3_000);
    assert.equal(r.ok, false);
    assert.equal(r.error, '协议端进程未运行，且未配置启动命令。请启动协议端后重试，或配置启动命令。');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tickHealth：协议端尚未连上时不刷「登录态异常」审计（等重连循环即可）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-health-'));
  try {
    const audits = [];
    const { bot } = makeTestBot(dir, audits);
    bot.store.settings.napcat.keepAlive = true;
    bot.store.settings.napcat.enabled = true;
    bot.store.settings.napcat.autoStart = false;
    bot.healthFails = 99;
    await bot.tickHealth();
    assert.equal(audits.length, 0, '未连接时不应写 TRANSPORT_UNHEALTHY 假告警');
    assert.equal(bot.healthFails, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeTestBot(dir, audits = []) {
  const store = {
    dir,
    settings: normalizeSettings({}).value,
    appendAudit: (e) => audits.push(e),
    saveSettings() {},
    snapshot: () => ({ groups: [], counters: {}, groupCount: 0, memberCount: 0, pendingCount: 0 }),
    listPending: () => [], readAudit: () => [], listBlacklist: () => [], listQuizzes: () => [],
  };
  const logger = { info() {}, warn() {}, error() {} };
  return { bot: new BotManager({ store, logger, watchJoinRequests: false, ai: null }), audits };
}

test('协议端进程存活判断', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-alive-'));
  const { bot } = makeTestBot(dir);
  bot.backendChild = { pid: 1, exitCode: null, killed: false };
  assert.equal(bot.backendChildAlive(), true);
  bot.backendChild = { pid: 1, exitCode: 0, killed: false };
  assert.equal(bot.backendChildAlive(), false);
  bot.backendChild = undefined;
  assert.equal(bot.backendChildAlive(), false);
  rmSync(dir, { recursive: true, force: true });
});

test('PID 文件：记录、探测存活、按 pid 清理', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-pid-'));
  const { bot } = makeTestBot(dir);
  writeFileSync(join(dir, 'backend.pid'), String(process.pid));
  assert.equal(bot.readBackendPid(), process.pid);
  // pid 不匹配时不清（避免误删别人写的记录）
  bot.clearBackendPid(process.pid + 1);
  assert.equal(bot.readBackendPid(), process.pid);
  bot.clearBackendPid(process.pid);
  assert.equal(bot.readBackendPid(), 0);
  rmSync(dir, { recursive: true, force: true });
});

test('自动拉起：达到每小时预算上限后不再 spawn，并写审计', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-cap-'));
  const { bot, audits } = makeTestBot(dir);
  writeFileSync(join(dir, 'backend-spawn.json'), JSON.stringify({ date: new Date().toLocaleDateString('sv-SE'), count: 5 }));
  await bot.ensureBackend({
    enabled: true, autoStart: true, backend: 'lagrange',
    startCommandByBackend: { lagrange: 'echo x' },
    wsUrlByBackend: { lagrange: 'ws://127.0.0.1:1' }, maxAutoStarts: 3,
  });
  assert.equal(bot.spawnAttempts, 0, '超出预算不应继续拉起');
  assert.ok(audits.some((a) => a.code === 'BACKEND_SPAWN_CAP'));
  rmSync(dir, { recursive: true, force: true });
});

test('自动拉起：未配置启动命令时不消耗预算', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-nocmd-'));
  const { bot } = makeTestBot(dir);
  await bot.ensureBackend({
    enabled: true, autoStart: true, backend: 'lagrange',
    wsUrl: 'ws://127.0.0.1:1', maxAutoStarts: 3,
  });
  assert.equal(bot.spawnAttempts, 0);
  assert.equal(bot.readSpawnBudget().count, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('自动拉起：PID 存活时跳过 spawn（跨插件重启防重）', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qqg-skip-'));
  const { bot } = makeTestBot(dir);
  writeFileSync(join(dir, 'backend.pid'), String(process.pid));
  await bot.ensureBackend({
    enabled: true, autoStart: true, backend: 'lagrange',
    wsUrl: 'ws://127.0.0.1:1', maxAutoStarts: 3,
  });
  assert.equal(bot.spawnAttempts, 0, '已有存活进程时不应拉起');
  rmSync(dir, { recursive: true, force: true });
});
