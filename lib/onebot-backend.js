/**
 * 协议端进程管理：让插件自己拉起 OneBot 后端（NapCat / 其它实现），
 * 这样不需要用户先手动打开 QQ。
 *
 * 真正“不依赖 QQ 客户端”的后端是 NapCat.Shell（无头、自带运行时）或
 * 纯协议端（Lagrange 等）；本模块只负责启动命令与可达性探测。
 */
import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';

/** 把 ws://host:port[/path] 拆成 { host, port }；解析失败返回 null */
export function wsTarget(url) {
  const raw = String(url || '').trim();
  const m = /^wss?:\/\/(\[[^\]]+\]|[^/:]+)(?::(\d+))?/iu.exec(raw);
  if (!m) return null;
  return { host: m[1].replace(/^\[|\]$/gu, ''), port: Number(m[2]) || 80 };
}

/** 探测 TCP 端口是否可连（协议端是否已经起来） */
export function probeTcp(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch { /* ignore */ }
      clearTimeout(timer);
      resolve(value);
    };
    const socket = connect({ host, port });
    const timer = setTimeout(() => done(false), Math.max(200, Number(timeoutMs) || 800));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
  });
}

/** 取启动命令里的第一个 token（去掉首尾引号），例如 `"C:\a b\lagrange.bat" -q 1` → `C:\a b\lagrange.bat` */
export function firstCommandToken(command) {
  const raw = String(command || '').trim();
  if (!raw) return '';
  const match = /^"([^"]+)"|^'([^']+)'|^(\S+)/u.exec(raw);
  if (!match) return '';
  return match[1] || match[2] || match[3] || '';
}

/**
 * 检查启动命令是否可执行。
 * 关键：宿主进程的 cwd 通常是 dsh 安装目录，不是协议端目录，
 * 所以「相对路径」几乎必然找不到文件；这里提前识别并给出可读原因，
 * 而不是让 cmd 打一行「不是内部或外部命令」就退出（任务管理器里什么都看不到）。
 */
export function inspectCommand(command, cwd = '') {
  const raw = String(command || '').trim();
  if (!raw) return { ok: false, code: 'EMPTY', path: '', cwd: '', message: '未填写启动命令' };
  const token = firstCommandToken(raw);
  if (!token) return { ok: false, code: 'EMPTY', path: '', cwd: '', message: '启动命令为空' };
  const looksLikeFile = /[\\/]/u.test(token) || /\.(exe|bat|cmd|ps1|sh|jar)$/iu.test(token);
  // schtasks / start "" / systemctl 这类系统命令交给 shell 处理，不做文件校验
  if (!looksLikeFile) return { ok: true, code: 'SYSTEM', path: token, cwd: '' };
  if (!isAbsolute(token)) {
    const full = join(cwd || process.cwd(), token);
    if (!existsSync(full)) {
      return {
        ok: false, code: 'RELATIVE',
        path: full, cwd: cwd || process.cwd(),
        message: `启动命令是相对路径，且在该目录下找不到：${full}。请填绝对路径，例如 C:\\Lagrange\\Lagrange.OneBot.exe`,
      };
    }
    return { ok: true, code: 'FILE', path: full, cwd: dirname(full) };
  }
  if (!existsSync(token)) {
    return {
      ok: false, code: 'MISSING',
      path: token, cwd: dirname(token),
      message: `启动命令指向的文件不存在：${token}`,
    };
  }
  return { ok: true, code: 'FILE', path: token, cwd: dirname(token) };
}

/** 后台拉起协议端；stdout/stderr 走管道，便于抓取控制台里的登录二维码 */
export function spawnBackend(command, hooks = {}) {
  const info = inspectCommand(command, hooks.cwd || '');
  if (!info.ok) return { ok: false, error: info.message, code: info.code, cwd: info.cwd };
  try {
    const child = spawn(String(command).trim(), {
      shell: true,
      detached: true,
      // stdin 保持打开：部分协议端（Lagrange / NapCat）的控制台交互在 stdin 立即 EOF 时会自行退出
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      // 工作目录跟着可执行文件走：Lagrange 要读同目录的 appsettings.json，
      // 用宿主 cwd 会让它找不到配置、直接退出
      cwd: info.cwd || hooks.cwd || process.cwd(),
    });
    const feed = (chunk) => {
      const text = String(chunk || '');
      if (typeof hooks.onOutput === 'function') {
        try { hooks.onOutput(text); } catch { /* ignore */ }
      }
    };
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', feed);
    child.stderr?.on('data', feed);
    // 宿主退出后管道断裂会抛 EPIPE，不接住会把整个进程带走
    child.stdin?.on('error', () => { /* ignore */ });
    child.stdout?.on('error', () => { /* ignore */ });
    child.stderr?.on('error', () => { /* ignore */ });
    child.once('error', (error) => {
      if (typeof hooks.onError === 'function') {
        try { hooks.onError(String(error?.message || error)); } catch { /* ignore */ }
      }
    });
    child.unref();
    return { ok: true, pid: child.pid, child, cwd: info.cwd, resolved: info.path };
  } catch (error) {
    return { ok: false, error: String(error?.message || error), cwd: info.cwd };
  }
}

/** 协议端自己保存登录二维码时常用的文件名（Lagrange.OneBot 写 qrcode.png 到程序目录） */
export const QR_FILE_NAMES = Object.freeze(['qrcode.png', 'qrcode.jpg', 'qrcode.jpeg', 'qrcode.bmp', 'qr.png', 'qr.jpg']);

/** 按文件头判断图片类型；不是常见图片返回空串 */
export function sniffImageMime(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
  if (b.length < 4) return '';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  return '';
}

/**
 * 在候选目录里找协议端自己保存的登录二维码图片。
 * 只认「新鲜」的图片（默认 3 分钟内），避免把过期二维码当可用；
 * 校验文件头，避免把普通文本或损坏文件当图片发给前端。
 */
export function findQrImageFile(dirs, options = {}) {
  const maxAgeMs = Math.max(5_000, Number(options.maxAgeMs) || 180_000);
  const maxBytes = Math.max(10_000, Number(options.maxBytes) || 2 * 1024 * 1024);
  const now = Date.now();
  const seen = new Set();
  for (const dir of dirs || []) {
    const base = String(dir || '').trim();
    if (!base || seen.has(base)) continue;
    seen.add(base);
    for (const name of QR_FILE_NAMES) {
      const file = join(base, name);
      try {
        const st = statSync(file);
        if (!st.isFile() || st.size < 100 || st.size > maxBytes) continue;
        const age = now - st.mtimeMs;
        if (age < -5_000 || age > maxAgeMs) continue;
        const buf = readFileSync(file);
        const mime = sniffImageMime(buf);
        if (!mime) continue;
        return {
          ok: true,
          path: file,
          mime,
          size: st.size,
          mtimeMs: st.mtimeMs,
          ageMs: Math.max(0, age),
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        };
      } catch { /* 不存在或不可读，看下一个 */ }
    }
  }
  return null;
}

/**
 * 查询协议端进程是否在运行（按进程名，不依赖端口）。
 * Windows 用 PowerShell 读进程表；Linux / macOS 用 ps。
 * 返回 { running, pid, name, path, dir }，任何异常都按「未运行」处理，绝不抛出。
 */
export function findRunningProcess(names, options = {}) {
  const list = (names || []).map((n) => String(n || '').trim()).filter(Boolean);
  const empty = { running: false, pid: 0, name: '', path: '', dir: '' };
  if (!list.length) return Promise.resolve(empty);
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    const fromLine = (stdout) => {
      const lines = String(stdout || '').split(/\r?\n/u).map((s) => s.trim()).filter(Boolean);
      for (const line of lines) {
        const parts = line.split('|');
        if (parts.length < 2) continue;
        const pid = Number(parts[0]);
        if (!Number.isFinite(pid) || pid <= 0) continue;
        const name = String(parts[1] || '').trim();
        const exePath = String(parts[2] || '').trim();
        return { running: true, pid, name, path: exePath, dir: exePath ? dirname(exePath) : '' };
      }
      return empty;
    };
    try {
      if (process.platform === 'win32') {
        const quoted = list.map((n) => `'${n.replace(/'/gu, "''")}'`).join(',');
        // 不强制要求 Path 可读：高权限进程的 Path 可能为空
        const script = `$n=@(${quoted}); $p=Get-Process -Name $n -ErrorAction SilentlyContinue | Select-Object -First 1; if ($p) { Write-Output ("{0}|{1}|{2}" -f $p.Id, $p.ProcessName, $p.Path) }`;
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
          timeout: Math.max(1500, Number(options.timeoutMs) || 4000),
          windowsHide: true,
        }, (error, stdout) => {
          if (error) { done(empty); return; }
          done(fromLine(stdout));
        });
      } else {
        execFile('ps', ['-A', '-o', 'pid=,args='], {
          timeout: Math.max(1500, Number(options.timeoutMs) || 4000),
        }, (error, stdout) => {
          if (error) { done(empty); return; }
          const wanted = new Set(list.map((n) => n.toLowerCase()));
          for (const raw of String(stdout || '').split(/\r?\n/u)) {
            const m = /^\s*(\d+)\s+(.+)$/u.exec(raw);
            if (!m) continue;
            const first = (m[2].split(/\s+/u)[0] || '');
            const base = first.split('/').pop().replace(/\.exe$/iu, '').toLowerCase();
            if (!wanted.has(base)) continue;
            const exePath = first.startsWith('/') ? first : '';
            done({ running: true, pid: Number(m[1]), name: base, path: exePath, dir: exePath ? dirname(exePath) : '' });
            return;
          }
          done(empty);
        });
      }
    } catch { done(empty); }
  });
}

/**
 * 找正在运行的协议端进程所在目录（按进程名反查）。
 * 用户手动启动协议端时，插件拿不到它所在的目录，只能按进程名反查。
 */
export async function findRunningProcessDir(names, options = {}) {
  const hit = await findRunningProcess(names, options);
  return hit.dir || '';
}

/** 去掉 ANSI 颜色控制符，便于把控制台二维码按字符渲染 */
export function stripAnsi(text) {
  return String(text || '').replace(/\u001B\[[0-9;?]*[a-zA-Z]/gu, '');
}

/**
 * 把一行带 ANSI 颜色的终端输出转成 HTML 片段（只保留黑白两色）。
 * 终端二维码常见做法是「背景色 + 空格」，必须按颜色还原，否则 strip 完就是空白。
 */
export function ansiLineToHtml(rawLine) {
  const line = String(rawLine || '');
  let i = 0;
  let color = '';
  let colored = false;
  let buf = '';
  let html = '';
  const flush = () => {
    if (!buf) return;
    const safe = buf.replace(/[&<>]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    html += color ? `<span style="background:${color}">${safe}</span>` : safe;
    buf = '';
  };
  while (i < line.length) {
    if (line[i] === '\u001B' && line[i + 1] === '[') {
      const end = line.indexOf('m', i);
      if (end === -1) break;
      const codes = line.slice(i + 2, end).split(';').filter(Boolean).map(Number);
      flush();
      for (const code of codes) {
        if (code === 40 || code === 100 || code === 30 || code === 90) { color = '#000'; colored = true; }
        else if (code === 47 || code === 107 || code === 37 || code === 97) { color = '#fff'; colored = true; }
        else if (code === 0 || code === 39 || code === 49 || code === 22) color = '';
      }
      i = end + 1;
      continue;
    }
    buf += line[i];
    i += 1;
  }
  flush();
  return { html, colored, plain: stripAnsi(line) };
}

/**
 * 从原始控制台输出里提取「彩色二维码」，返回可直接渲染的 HTML。
 * 支持两种：① ANSI 背景色 + 空格；② 直接用 █ ▀ ▄ 等块字符。
 */
export function extractConsoleQrHtml(raw) {
  const text = String(raw || '').replace(/\r/gu, '');
  const lines = text.split('\n');
  const groups = [];
  let current = [];
  for (const rawLine of lines) {
    const info = ansiLineToHtml(rawLine);
    const plain = info.plain;
    const blocks = (plain.match(/[█▀▄▐▌░▒]/gu) || []).length;
    const isQrLine = (info.colored && plain.length >= 30)
      || (blocks >= 10 && plain.trim().length >= 20);
    if (isQrLine) {
      current.push(info.colored ? info.html : plain.replace(/[&<>]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]));
    } else if (current.length) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length) groups.push(current);
  const usable = groups.filter((g) => g.length >= 10);
  if (!usable.length) return '';
  return usable[usable.length - 1].join('\n');
}

/** 纯文本二维码（块字符版）提取，用于不支持颜色的场景 */
export function extractConsoleQr(text) {
  const clean = stripAnsi(text).replace(/\r/gu, '');
  const lines = clean.split('\n').map((line) => line.replace(/\s+$/u, ''));
  const blocks = [];
  let current = [];
  for (const line of lines) {
    const wide = (line.match(/[█▀▄▐▌░▒]/gu) || []).length;
    if (wide >= 10 && line.trim().length >= 20) current.push(line);
    else if (current.length) { blocks.push(current); current = []; }
  }
  if (current.length) blocks.push(current);
  const usable = blocks.filter((b) => b.length >= 8);
  if (!usable.length) return '';
  return usable[usable.length - 1].join('\n');
}

/** 协议端最近输出（用于抓不到二维码时排障） */
export function tailConsoleOutput(raw, lines = 20) {
  const clean = stripAnsi(String(raw || '').replace(/\r/gu, ''));
  return clean.split('\n').filter((l) => l.trim()).slice(-lines).join('\n');
}

/**
 * 协议端预设（都实现 OneBot v11，插件侧无需改代码）。
 * 端口取各项目的常见默认值，用户可在面板里覆盖。
 * 顺序即面板下拉顺序：LLOneBot 为默认；Lagrange.OneBot 因官方停止 OneBot 版本维护，排在最末。
 */
export const BACKENDS = {
  llonebot: {
    id: 'llonebot',
    label: 'Lucky Lillia Bot（LLBot，原名 LLOneBot）',
    note: 'WebUI 默认 3080；OneBot v11 需在 WebUI 启用「WebSocket 服务端（正向）」，端口与插件地址一致（常见 3001）（默认）',
    wsUrl: 'ws://127.0.0.1:3001',
    webuiUrl: 'http://127.0.0.1:3080',
  },
  napcat: {
    id: 'napcat',
    label: 'NapCat',
    note: 'QQNT 插件/无头版，正向 WS 默认 3001，需 quickLogin 缓存才能免扫码',
    wsUrl: 'ws://127.0.0.1:3001',
    webuiUrl: 'http://127.0.0.1:6099',
  },
  gocqhttp: {
    id: 'gocqhttp',
    label: 'go-cqhttp',
    note: '老牌实现，已停止维护',
    wsUrl: 'ws://127.0.0.1:6700',
    webuiUrl: '',
  },
  custom: {
    id: 'custom',
    label: '自定义 OneBot v11',
    note: '任意兼容 OneBot v11 的协议端',
    wsUrl: '',
    webuiUrl: '',
  },
  lagrange: {
    id: 'lagrange',
    label: 'Lagrange.OneBot（V1 OneBot 分支停止维护）',
    note: '官方 V1 OneBot 分支已停止维护，主线迁移至 V2 / Milky，中央 SignServer 终止服务；该实现仍可运行，但登录依赖自建或第三方签名服务（SignServer），部署与运维成本较高',
    // 常见配置模板里 ForwardWebSocket（正向 WebSocket）使用 8081；
    // 实际端口以协议端 appsettings.json → Implementations → ForwardWebSocket 为准。
    // 注意：ReverseWebSocket / HttpPost 的 Port 是「对端」地址端口，不是 Lagrange 监听端口，不能拿来连接。
    wsUrl: 'ws://127.0.0.1:8081',
    webuiUrl: '',
  },
};

export const BACKEND_IDS = Object.keys(BACKENDS);

/**
 * 各协议端在本机的常见「正向 WebSocket」端口（第一个为常见默认；后面的用于自动探测）。
 * Lagrange 侧只有 ForwardWebSocket / Http 是它自己监听的端口；ReverseWebSocket / HttpPost
 * 配置里的端口是对端（框架/服务）地址，不是 Lagrange 端口，不能当作候选。
 */
export const BACKEND_PORTS = Object.freeze({
  lagrange: [8081],
  napcat: [3001, 3000],
  llonebot: [3001, 3000],
  gocqhttp: [6700, 6701],
  custom: [],
});

/** 取协议端预设；未知 id 回退 LLOneBot（默认） */
export function resolveBackendProfile(id) {
  return BACKENDS[String(id || '').trim().toLowerCase()] || BACKENDS.llonebot;
}

/**
 * 读取协议端自己的 OneBot v11 配置（LLBot / LLOneBot / NapCat 布局），取出正向 WS 端口与 token。
 * 用于「不写死端口」：协议端把端口改成什么，插件就连什么。
 */
export function readOneBot11Config(dirs) {
  const rels = [join('data', 'config'), join('bin', 'llbot', 'data', 'config'), 'config', ''];
  for (const base of (dirs || []).filter(Boolean)) {
    for (const rel of rels) {
      const dir = rel ? join(base, rel) : base;
      let names = [];
      try { names = readdirSync(dir).filter((n) => /^onebot11.*\.json$/iu.test(n)); } catch { continue; }
      for (const name of names) {
        let json = null;
        try { json = JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { continue; }
        const servers = json?.network?.websocketServers || json?.network?.websocketServer;
        const list = Array.isArray(servers) ? servers : (servers ? [servers] : []);
        const flat = list.find((s) => Number(s?.port) > 0 && s?.enable !== false);
        const port = Number(flat?.port) || Number(json?.wsPort) || 0;
        const enabled = flat ? true : json?.enableWs !== false;
        if (port > 0 && enabled) {
          return { port, token: String(flat?.token || json?.token || '').trim(), file: join(dir, name) };
        }
      }
    }
  }
  return null;
}

/** 各协议端可执行文件常见文件名（用于自动搜索「启动命令」） */export const BACKEND_EXE_NAMES = Object.freeze({
  llonebot: ['llbot.exe', 'LLBot.exe', 'LLOneBot.exe', 'llbot.bat', 'LLOneBot.bat'],
  napcat: ['napcat.bat', 'NapCatWinBootMain.exe', 'napcat.exe', 'launcher.bat'],
  lagrange: ['Lagrange.OneBot.exe', 'Lagrange.OneBot'],
  gocqhttp: ['gocqhttp.exe', 'go-cqhttp.exe'],
  custom: [],
});

/**
 * 自动搜索协议端可执行文件，返回绝对路径（找不到返回空串）。
 * 只做有限深度的目录扫描：常见安装根目录 + 其下 2 层子目录，跳过系统与缓存目录。
 */
export function searchBackendCommand(id) {
  const key = String(id || '').trim().toLowerCase();
  const names = BACKEND_EXE_NAMES[key] || [];
  if (!names.length) return '';
  const lowerNames = names.map((n) => n.toLowerCase());
  const local = process.env.LOCALAPPDATA;
  const home = homedir();
  const roots = [];
  const add = (p) => { if (p && !roots.includes(p)) roots.push(p); };
  add(local && join(local, 'Programs'));
  add(home);
  add('C:\\');
  add('D:\\');
  // 1) 常见安装位置先精确命中（快，不遍历目录）
  const dirHints = {
    llonebot: ['LLBot', 'LLOneBot', 'llbot', 'llonebot'],
    napcat: ['napcat', 'NapCat'],
    lagrange: ['Lagrange', 'Lagrange.OneBot', 'Lagrange-OneBot'],
    gocqhttp: ['gocqhttp', 'go-cqhttp'],
  }[key] || [];
  const bases = [local && join(local, 'Programs'), local, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], home, 'C:\\', 'D:\\'].filter(Boolean);
  for (const base of bases) {
    for (const hint of dirHints) {
      for (const name of names) {
        const file = join(base, hint, name);
        if (existsSync(file)) return file;
      }
    }
  }
  // 2) 兜底：在根目录下浅层扫描（跳过系统与缓存目录）
  const skip = /^(windows|windows\.old|users|node_modules|appdata|programdata|recycle\.bin|\$recycle\.bin|perflogs|system volume information)$/iu;
  const walk = (dir, depth) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return ''; }
    for (const entry of entries) {
      if (entry.isFile() && lowerNames.includes(entry.name.toLowerCase())) return join(dir, entry.name);
    }
    if (depth <= 0) return '';
    for (const entry of entries) {
      if (!entry.isDirectory() || skip.test(entry.name) || entry.name.startsWith('.')) continue;
      const found = walk(join(dir, entry.name), depth - 1);
      if (found) return found;
    }
    return '';
  };
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const found = walk(root, 2);
    if (found) return found;
  }
  return '';
}

/**
 * 给定配置，返回按优先级排列的「本机候选 WS 地址」：
 * 用户当前填的地址排第一；若它是本机地址，再补上该协议端常见「正向 WebSocket」端口。
 * 反向 WebSocket / HttpPost 的端口属于对端，不在候选里。
 */
export function candidateWsUrls(cfg = {}) {
  const backend = resolveBackendConfig(cfg);
  const out = [];
  const push = (url) => {
    const u = String(url || '').trim();
    if (u && !out.includes(u)) out.push(u);
  };
  push(backend.wsUrl);
  const m = /^wss?:\/\/(\[[^\]]+\]|[^/:]+)(?::(\d+))?/iu.exec(backend.wsUrl || '');
  if (!m) return out;
  const host = m[1].replace(/^\[|\]$/gu, '');
  if (!/^(127\.0\.0\.1|localhost|::1)$/iu.test(host)) return out;
  for (const port of BACKEND_PORTS[backend.id] || []) push(`ws://127.0.0.1:${port}`);
  return out;
}

/**
 * 解析 Lagrange.OneBot 的 appsettings.json：
 * 新版按 Implementations[] 的 Type 区分服务：
 * - ForwardWebSocket / Http：Lagrange 作为服务端「监听」端口（其 Port 才是 Lagrange 的端口）；
 * - ReverseWebSocket / HttpPost：Lagrange 作为客户端「外连 / 外推」，其 Port 是「对端」的地址端口，
 *   并不是 Lagrange 监听的端口，不能当作连接目标。
 * 插件需要连的是 ForwardWebSocket（正向 WebSocket），只从它读取端口与 Token。
 * 旧版布局为 WebSocket 对象或 Servers[]。
 */
export function parseLagrangeConfig(raw) {
  const src = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!src || typeof src !== 'object') return null;
  const out = {
    port: 0, token: '', wsEnabled: null, autoReconnect: null, qrConsole: null, uin: '',
    forwardPort: 0, httpPort: 0, outboundPort: 0, outboundTypes: [], implementationTypes: [],
    signServerUrl: '',
  };
  const readPort = (obj) => {
    const p = Number(obj?.Port ?? obj?.port);
    return Number.isInteger(p) && p > 0 && p <= 65535 ? p : 0;
  };
  const readToken = (obj) => String(obj?.Token ?? obj?.token ?? obj?.AccessToken ?? obj?.accessToken ?? '').trim();

  // 新版：Implementations 数组，按 Type 识别服务
  const impls = Array.isArray(src.Implementations) ? src.Implementations
    : (Array.isArray(src.implementations) ? src.implementations : null);
  if (impls) {
    for (const item of impls) {
      if (!item || typeof item !== 'object') continue;
      const type = String(item.Type ?? item.type ?? '').trim();
      if (!type) continue;
      out.implementationTypes.push(type);
      const lower = type.toLowerCase();
      const enabled = item.Enabled !== false && item.enable !== false;
      const port = readPort(item);
      if (lower === 'forwardwebsocket' || lower === 'forward_websocket' || lower === 'forwardws') {
        out.forwardPort = port;
        if (enabled && port) {
          // 正向 WebSocket 是 Lagrange 监听的端口，插件作为客户端连接它
          out.port = port;
          out.token = readToken(item);
          out.wsEnabled = true;
        } else if (!enabled) {
          out.wsEnabled = false;
        }
      } else if (lower === 'reversewebsocket' || lower === 'reverse_websocket' || lower === 'reversews'
        || lower === 'httppost' || lower === 'http_post') {
        // 反向 WebSocket / HttpPost：Port 是「对端」的地址端口，仅记录用于诊断，绝不作为连接目标
        if (port && !out.outboundPort) out.outboundPort = port;
        out.outboundTypes.push(type);
      } else if (lower === 'http' || lower === 'httpapi') {
        // Http 与 ForwardWebSocket 一样是 Lagrange 自己监听的端口（这里只记录，插件不走 HTTP）
        if (port) out.httpPort = port;
      }
    }
    // Implementations 里只有反向 / HTTP POST 而没有启用 ForwardWebSocket 时，正向 WS 不可用
    if (!out.forwardPort && out.wsEnabled === null) out.wsEnabled = false;
  }

  // 旧版布局：WebSocket 对象 / Servers[]
  if (!out.port) {
    const legacy = [];
    if (src.WebSocket && typeof src.WebSocket === 'object') legacy.push({ obj: src.WebSocket, isWrap: true });
    if (src.websocket && typeof src.websocket === 'object') legacy.push({ obj: src.websocket, isWrap: true });
    if (Array.isArray(src.Servers)) {
      for (const s of src.Servers) {
        if (!s || typeof s !== 'object') continue;
        if (s.EnableWebSocket === false || s.enableWebSocket === false) {
          if (out.wsEnabled === null) out.wsEnabled = false;
          continue;
        }
        legacy.push({ obj: s, isWrap: false });
      }
    }
    for (const { obj, isWrap } of legacy) {
      const port = readPort(obj);
      if (!port) continue;
      if (isWrap && obj.Enabled === false) {
        if (out.wsEnabled === null) out.wsEnabled = false;
        continue;
      }
      out.port = port;
      out.token = readToken(obj);
      if (out.wsEnabled === null) out.wsEnabled = true;
      break;
    }
  }

  const acc = src.Account || src.account;
  if (acc && typeof acc === 'object') {
    const ar = acc.AutoReconnect ?? acc.autoReconnect;
    if (typeof ar === 'boolean') out.autoReconnect = ar;
    const uin = acc.Uin ?? acc.uin;
    if (uin) out.uin = String(uin);
  }
  const core = src.Core || src.core;
  if (out.autoReconnect === null && core && typeof core === 'object') {
    const ar = core.AutoReconnect ?? core.autoReconnect;
    if (typeof ar === 'boolean') out.autoReconnect = ar;
  }
  const qr = src.QrCode || src.qrcode;
  if (qr && typeof qr === 'object') {
    const v = qr.Console ?? qr.console;
    if (typeof v === 'boolean') out.qrConsole = v;
  }
  // Lagrange 1.7.x 的签名服务地址：为空时 MagicSigner 不可用，登录阶段失败后进程会自行退出
  out.signServerUrl = String(src.SignServerUrl ?? src.signServerUrl ?? '').trim();
  return out;
}

function safeJson(text) {
  try { return JSON.parse(String(text)); } catch { return null; }
}

/**
 * 合并用户配置与协议端预设（严格按所选协议端取值）：
 * - 优先用 wsUrlByBackend / startCommandByBackend 里该协议端自己的值；
 * - 旧版单值 wsUrl / startCommand 只在「端口/命令确实属于该协议端」时沿用；
 * - 否则回落到该协议端预设端口，绝不会拿 NapCat 的地址或命令去连 Lagrange。
 */
export function resolveBackendConfig(cfg = {}) {
  const profile = resolveBackendProfile(cfg.backend);
  const id = profile.id;
  const mapUrl = String((cfg.wsUrlByBackend && cfg.wsUrlByBackend[id]) || '').trim();
  const mapCmd = String((cfg.startCommandByBackend && cfg.startCommandByBackend[id]) || '').trim();
  const legacyUrl = String(cfg.wsUrl || '').trim();
  const legacyCmd = String(cfg.startCommand || '').trim();

  let wsUrl = mapUrl;
  if (!wsUrl) {
    wsUrl = legacyUrl && (id === 'custom' || legacyBelongs(legacyUrl, id))
      ? legacyUrl
      : profile.wsUrl;
  }

  let startCommand = mapCmd;
  if (!startCommand && legacyCmd && (id === 'custom' || commandBelongs(legacyCmd, id))) {
    startCommand = legacyCmd;
  }

  return {
    ...profile,
    wsUrl,
    webuiUrl: String(cfg.webuiUrl || profile.webuiUrl || '').trim(),
    startCommand,
  };
}

function portOf(url) {
  const match = /:(\d+)(?:[/?]|$)/u.exec(String(url || ''));
  return match ? match[1] : '';
}

/** 旧版地址的端口是否属于该协议端（Lagrange 同时兼容旧默认 8081 与新默认 8080） */
function legacyBelongs(url, id) {
  const port = portOf(url);
  if (!port) return false;
  if (id === 'lagrange') return port === '8080' || port === '8081';
  if (id === 'napcat' || id === 'llonebot') return port === '3001';
  if (id === 'gocqhttp') return port === '6700';
  return false;
}

/** 旧版启动命令是否属于该协议端（按关键字判断，避免拿 NapCat 命令去启 Lagrange） */
function commandBelongs(command, id) {
  const text = String(command || '').toLowerCase();
  if (!text) return false;
  if (id === 'lagrange') return text.includes('lagrange');
  if (id === 'napcat' || id === 'llonebot') return text.includes('napcat') || text.includes('llonebot');
  if (id === 'gocqhttp') return text.includes('gocq') || text.includes('cqhttp');
  return false;
}
