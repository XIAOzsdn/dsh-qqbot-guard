/**
 * 连接管理：一条 QQ WebSocket 连接，只订阅群事件。
 * 不含任何会话/模型逻辑；所有业务处理都是事件驱动 + 有上限的内存缓存。
 */
import { readFileSync, writeFileSync, rmSync, statSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { LIMITS } from './defaults.js';
import { resolveBackendConfig, spawnBackend, probeTcp, wsTarget, extractConsoleQr, extractConsoleQrHtml, tailConsoleOutput, inspectCommand, findQrImageFile, findRunningProcessDir, findRunningProcess, firstCommandToken, candidateWsUrls, parseLagrangeConfig, searchBackendCommand, readOneBot11Config } from './onebot-backend.js';
import { NapCatClient } from './napcat-client.js';
import { NapCatTransport } from './napcat-transport.js';
import { NapCatWebUi } from './napcat-webui.js';
import { Moderation } from './moderation.js';
import { handleJoinRequest, handleMemberAdd, handleQuizAnswer, tickQuizzes } from './join.js';
import { publishAnnouncement, tickAnnouncements } from './announcements.js';
import { extractMentionUids } from './natural.js';

export class BotManager {
  /**
   * @param {{store: import('./store.js').Store, logger: any, watchJoinRequests: boolean}} deps
   */
  constructor(deps) {
    this.store = deps.store;
    this.logger = deps.logger || console;
    // v2.1.0 起只使用普通 QQ 账号（NapCat / OneBot）；官方 QQBot 服务已移除
    this.appId = '';
    this.watchJoinRequests = !!deps.watchJoinRequests;
    this.getDirectory = deps.getDirectory;
    this.transportMode = 'napcat';
    this.client = undefined;
    this.napcatTransport = undefined;
    this.napcatClient = undefined;
    this.ai = deps.ai;
    this.moderation = new Moderation({
      store: this.store, getClient: () => this.client, logger: this.logger, ai: this.ai,
      getDirectory: deps.getDirectory,
      getScheduler: deps.getScheduler,
      saveSettings: deps.saveSettings,
      requestRecharge: deps.requestRecharge,
      rechargeReply: deps.rechargeReply,
      sendAnnouncement: (item) => publishAnnouncement({
        store: this.store,
        client: this.client,
        id: item?.id,
        directory: this.getDirectory?.(),
      }),
      notifyTrustedAbuse: deps.notifyTrustedAbuse,
      restartService: deps.restartService,
    });
    this.bot = undefined;
    this.state = 'disconnected';
    this.lastError = '';
    this.connectedAt = 0;
    this.startedAt = Date.now();
    this.degraded = false;
    this.usedExtraIntent = false;
    this.reconnectTimer = undefined;
    this.reconnectDelay = LIMITS.reconnectMinMs;
    this.schedulerTimer = undefined;
    this.groupRefresh = new Map();
    this.userRefresh = new Map();
    this.backendSpawnedAt = 0;
    /** 保活巡检定时器与连续失败计数 */
    this.healthTimer = undefined;
    this.healthFails = 0;
    /** 静默重登冷却时间戳 */
    this.reloginAt = 0;
    /** 自动拉起协议端：进程句柄 / 已尝试次数 / 是否已提示过达到上限 */
    this.backendChild = undefined;
    this.spawnAttempts = 0;
    this.spawnCapNotified = false;
    this.ensurePromise = undefined;
    this.pidBlockLoggedAt = 0;
    this.noCommandNotified = false;
    /** 协议端控制台输出缓存与最近一次抓到的登录二维码（Lagrange 等无 WebUI 协议端用） */
    this.backendOutput = '';
    this.backendQr = '';
    this.backendQrHtml = '';
    this.backendQrAt = 0;
    /** 最近一次拉起的诊断信息（面板直接展示，肉眼可见协议端到底起没起） */
    this.backendLastError = '';
    this.backendLastPid = 0;
    this.backendLastExit = null;
    this.backendLastAt = 0;
    this.backendLastSource = '';
    /** 本次拉起的启动时间、连续秒退次数（秒退 2 次即停止自动拉起，避免反复闪退） */
    this.backendSpawnAt = 0;
    this.backendFastExits = 0;
    this.crashLoopNotified = false;
    /** 手动启动的协议端进程目录探测缓存（避免每次点扫码都起一次 PowerShell） */
    this.qrProcDir = '';
    this.qrProcDirAt = 0;
    /** 最近一次实际连上的 WS 地址（可能经过自动探测修正）与上次失败原因 */
    this.activeWsUrl = '';
    /** 手动连接锁定的地址与 token（自动重连沿用） */
    this.manualLock = undefined;
    this.activeToken = '';
    this.lastConnectError = '';
    this.nextReconnectAt = 0;
    /** 进程探测缓存（按进程名判断协议端是否运行，短 TTL 避免频繁起 PowerShell） */
    this.procCache = { key: '', at: 0, result: null };
    /** 最近一次「进程 + 连接」状态结论（面板展示用） */
    this.backendStateMessage = '';
    this.stopping = false;
  }

  configured() {
    const cfg = this.store?.settings?.napcat || {};
    return !!(cfg.enabled && resolveBackendConfig(cfg).wsUrl);
  }

  /** 启动连接（失败自动退避重连，绝不抛给调用方） */
  async start() {
    if (!this.configured()) {
      this.state = 'unconfigured';
      return false;
    }
    if (this.bot || this.state === 'connecting') return true;
    this.stopping = false;
    // 连不上也要巡检：协议端没登录 QQ 时 WS 根本不会起来，此时同样需要自动重登
    this.startHealthLoop();
    this.state = 'connecting';
    this.lastError = '';
    this.nextReconnectAt = 0;
    try {
      await this.startOnce();
      this.lastConnectError = '';
      return true;
    } catch (error) {
      const text = errorText(error);
      this.lastConnectError = text;
      // 失败的 NapCat 传输层要关掉，避免它自己的重连与 BotManager 的重连叠加
      try { this.napcatTransport?.close(); } catch { /* ignore */ }
      this.napcatTransport = undefined;
      // 入群申请 intent 未授权时，降级为普通群事件再试一次，避免整条连接不可用。
      if (this.watchJoinRequests && /4914|4915|intent/iu.test(text)) {
        this.watchJoinRequests = false;
        this.degraded = true;
        this.logger.warn?.('[qqbot-guard] 入群申请 intent 未授权，降级为普通群事件后重试');
        try {
          await this.startOnce();
          return true;
        } catch (error2) {
          this.state = 'error';
          this.lastError = errorText(error2);
          try {
            const st = await this.describeBackendState(this.store?.settings?.napcat || {}, { ttlMs: 5_000 });
            if (!st.connected) this.lastError = st.message;
          } catch { /* 保留原始错误 */ }
          this.scheduleReconnect();
          return false;
        }
      }
      this.state = 'error';
      // 按「进程是否运行」给出统一提示：有进程但连不上 → 检查配置；没进程 → 先启动协议端
      try {
        const st = await this.describeBackendState(this.store?.settings?.napcat || {}, { ttlMs: 5_000 });
        this.lastError = st.connected ? text : st.message;
        this.logger.warn?.(`[qqbot-guard] 连接失败：${this.lastError}（原始错误：${text}）`);
      } catch {
        this.lastError = text;
        this.logger.warn?.(`[qqbot-guard] 连接失败：${this.lastError}`);
      }
      this.scheduleReconnect();
      return false;
    }
  }

  /** 只保留 QQ 普通账号（NapCat / OneBot）通路；官方 QQBot 已移除 */
  async startOnce() {
    return this.startNapcat();
  }


  /**
   * 检查本机候选地址里有没有协议端在监听（按优先级返回第一个可连的地址）。
   * 「用户填的地址」排第一；填错或用了旧默认端口时还能靠常见端口兜底。
   */
  async anyBackendListening(cfg) {
    const backend = resolveBackendConfig(cfg || {});
    const urls = candidateWsUrls(cfg || {});
    if (backend.id === 'lagrange') {
      const info = this.readLagrangeAppSettings(cfg || {}, backend);
      if (info?.port) {
        const u = `ws://127.0.0.1:${info.port}`;
        if (!urls.includes(u)) urls.unshift(u);
      }
    } else {
      const info = this.readOneBot11Settings(cfg || {}, backend);
      if (info?.port) {
        const u = `ws://127.0.0.1:${info.port}`;
        if (!urls.includes(u)) urls.unshift(u);
      }
    }
    for (const url of urls) {
      const t = wsTarget(url);
      if (t && await probeTcp(t.host, t.port, 500)) return url;
    }
    return '';
  }

  /** 读协议端自己的 OneBot v11 配置（LLBot / NapCat），拿实际正向 WS 端口与 token */
  readOneBot11Settings(cfg, backend) {
    const dirs = [];
    const probe = inspectCommand(backend?.startCommand || '');
    if (probe.ok && probe.cwd) dirs.push(probe.cwd);
    if (this.qrProcDir) dirs.push(this.qrProcDir);
    return readOneBot11Config(dirs);
  }

  /** 运行中协议端进程目录（按进程名反查，60 秒缓存，避免反复起 PowerShell） */
  async ensureProcDir(names) {
    const now = Date.now();
    if (this.qrProcDirAt && now - this.qrProcDirAt <= 60_000) return this.qrProcDir;
    const dir = await findRunningProcessDir((names || []).filter(Boolean));
    this.qrProcDirAt = now;
    this.qrProcDir = dir || '';
    return this.qrProcDir;
  }

  /** 读 Lagrange.OneBot 的 appsettings.json（可执行文件目录 / 运行中进程目录），拿实际 WS 端口与开关 */
  readLagrangeAppSettings(cfg, backend) {
    const dirs = [];
    const probe = inspectCommand(backend?.startCommand || '');
    if (probe.ok && probe.cwd) dirs.push(probe.cwd);
    if (this.qrProcDir) dirs.push(this.qrProcDir);
    for (const dir of dirs) {
      const file = join(dir, 'appsettings.json');
      try {
        const parsed = parseLagrangeConfig(readFileSync(file, 'utf8'));
        if (parsed) return { ...parsed, file };
      } catch { /* 继续找下一个目录 */ }
    }
    return null;
  }

  /**
   * 自动识别协议端启动命令：优先取运行中进程的真实路径，其次扫描常见安装目录。
   * 找不到返回空命令，调用方据此提示用户手动填写。
   */
  async detectStartCommand(cfg) {
    const backend = resolveBackendConfig(cfg || {});
    const proc = await this.probeBackendProcess(cfg || {}, { ttlMs: 2_000 });
    if (proc?.path && /\.(exe|bat|cmd|ps1)$/iu.test(proc.path)) return { command: proc.path, source: 'process' };
    const found = searchBackendCommand(backend.id);
    return found ? { command: found, source: 'scan' } : { command: '', source: '' };
  }

  /** 协议端进程名候选（启动命令里的可执行文件名 + 各协议端常见进程名） */
  backendProcessNames(backend) {
    const exeName = firstCommandToken(backend?.startCommand || '').split(/[\\/]/u).pop().replace(/\.exe$/iu, '');
    const defaults = {
      lagrange: ['Lagrange.OneBot'],
      napcat: ['napcat.node', 'NapCatWinBootMain', 'napcat'],
      llonebot: ['llbot', 'LLBot', 'LLOneBot', 'LuckyLilliaBot', 'LiteLoaderQQNT'],
      gocqhttp: ['gocqhttp'],
    }[backend?.id] || [];
    return [...new Set([exeName, ...defaults].filter(Boolean))];
  }

  /**
   * 按进程名判断协议端是否在运行（不依赖端口，端口配置错误也能识别进程）。
   * 结果为「是否运行 + PID + 进程名 + 路径」，短 TTL 缓存。
   */
  async probeBackendProcess(cfg, options = {}) {
    if (this.backendChildAlive()) {
      return { running: true, pid: this.backendChild.pid || 0, name: 'plugin-spawned', path: '', dir: '' };
    }
    const backend = resolveBackendConfig(cfg || {});
    const names = this.backendProcessNames(backend);
    if (!names.length) return { running: false, pid: 0, name: '', path: '', dir: '' };
    const key = `${backend.id}|${names.join(',')}`;
    const now = Date.now();
    const ttl = Math.max(1_000, Number(options.ttlMs) || 8_000);
    const cached = this.procCache;
    if (cached && cached.key === key && cached.result && now - cached.at < ttl) return cached.result;
    const result = await findRunningProcess(names);
    this.procCache = { key, at: now, result };
    return result;
  }

  /**
   * 基于「进程 + OneBot 连接」给出状态结论（专业术语，面板与错误提示统一使用）：
   * - connected：进程运行中且 WebSocket 已连接
   * - running-not-connected：检测到协议端进程，但连接未建立 → 检查配置
   * - not-running：未检测到协议端进程 → 提示启动
   * - unknown：自定义协议端（无已知进程名）→ 不做进程检测，只提示手动连接
   */
  async describeBackendState(cfg, options = {}) {
    const backend = resolveBackendConfig(cfg || {});
    const proc = await this.probeBackendProcess(cfg, options);
    const connected = !!this.napcatTransport?.connected;
    // 端口是否已经有人在听：用来区分「协议端没起」和「起了但握手失败」
    const target = wsTarget(backend.wsUrl);
    const portOpen = !!(target && await probeTcp(target.host, target.port, 400));
    // 自定义类型（或没有已知进程名）不做进程检测，避免误报「未运行」
    const noProcProbe = backend.id === 'custom' || !this.backendProcessNames(backend).length;
    let state = 'not-running';
    let message = '协议端进程未运行，请启动后重试。';
    if (connected) {
      state = 'connected';
      message = '协议端进程运行中，OneBot WebSocket 连接已建立。';
    } else if (proc.running) {
      state = 'running-not-connected';
      message = '协议端进程运行中，但 OneBot WebSocket 连接失败，请检查配置是否正确。';
    } else if (portOpen) {
      state = 'running-not-connected';
      message = `端口 ${target.port} 已监听，但 OneBot 握手未成功：多为 Token 与协议端不一致，或该端口不是正向 WebSocket 服务。请到「连接细节」核对 Token 后点「手动连接」。`;
    } else if (noProcProbe) {
      state = 'unknown';
      message = '自定义协议端不做进程检测：请直接确认协议端已在运行，再点「手动连接」。';
    }
    this.backendStateMessage = message;
    return {
      state,
      message,
      connected,
      portOpen,
      wsUrl: backend.wsUrl || '',
      processRunning: !!proc.running,
      processPid: Number(proc.pid) || 0,
      processName: proc.name || '',
      processPath: proc.path || '',
    };
  }

  /**
   * 解析「真正能连上的」协议端地址：
   * ① 面板填的地址（或该协议端预设）排第一；
   * ② Lagrange 的 appsettings.json 里写的实际端口会提前；
   * ③ 其余常见端口（Lagrange 8080/8081、NapCat 3001/3000、go-cqhttp 6700/6701）兜底；
   * 先 TCP 探测，第一个通的就用；都不通则沿用面板地址（让报错信息指向用户填的那个）。
   */
  async resolveLiveBackend(cfg) {
    const backend = resolveBackendConfig(cfg || {});
    // 完全手动模式：地址与 token 一律以设置为准，不做任何探测与自动纠正
    if (cfg?.manualMode) {
      return {
        ...backend, wsUrl: backend.wsUrl, token: backend.token || '',
        switched: false, originalWsUrl: backend.wsUrl, candidates: [backend.wsUrl], manual: true,
      };
    }
    // 手动连接成功后锁定该地址：后续自动重连沿用，不被自动探测改写
    if (this.manualLock?.url) {
      const lockTarget = wsTarget(this.manualLock.url);
      if (lockTarget && await probeTcp(lockTarget.host, lockTarget.port, 500)) {
        return {
          ...backend, wsUrl: this.manualLock.url, token: this.manualLock.token || backend.token || '',
          switched: false, originalWsUrl: this.manualLock.url, candidates: [this.manualLock.url], manual: true,
        };
      }
    }
    let fileInfo = backend.id === 'lagrange'
      ? this.readLagrangeAppSettings(cfg, backend)
      : this.readOneBot11Settings(cfg, backend);
    // 没填启动命令时，按运行中协议端进程路径反查它的配置文件
    if (!fileInfo) {
      await this.ensureProcDir(this.backendProcessNames(backend));
      fileInfo = backend.id === 'lagrange'
        ? this.readLagrangeAppSettings(cfg, backend)
        : this.readOneBot11Settings(cfg, backend);
    }
    const configured = backend.wsUrl;
    const list = [];
    const push = (url) => {
      const u = String(url || '').trim();
      if (u && !list.includes(u)) list.push(u);
    };
    if (fileInfo?.port) push(`ws://127.0.0.1:${fileInfo.port}`);
    for (const url of candidateWsUrls(cfg || {})) push(url);
    let chosen = configured;
    let hit = false;
    for (const url of list) {
      const t = wsTarget(url);
      if (t && await probeTcp(t.host, t.port, 500)) { chosen = url; hit = true; break; }
    }
    // 跨协议端兜底：选中的协议端没在监听，但本机另一类协议端在跑（升级后沿用旧配置的典型场景）
    let chosenBackendId = backend.id;
    if (!hit) {
      const others = [
        ['llonebot', 'ws://127.0.0.1:3001'], ['napcat', 'ws://127.0.0.1:3001'],
        ['gocqhttp', 'ws://127.0.0.1:6700'], ['lagrange', 'ws://127.0.0.1:8081'],
      ].filter(([id]) => id !== backend.id);
      for (const [id, url] of others) {
        const t = wsTarget(url);
        if (t && await probeTcp(t.host, t.port, 500)) {
          chosen = url;
          chosenBackendId = id;
          hit = true;
          break;
        }
      }
    }
    const switched = chosen !== configured;
    const token = String(cfg?.token || fileInfo?.token || '').trim();
    return {
      ...backend, id: chosenBackendId, wsUrl: chosen, token, switched,
      originalWsUrl: configured, appSettings: fileInfo, candidates: list,
      switchedBackend: chosenBackendId !== backend.id,
    };
  }

  /** 探测到的实际地址与设置不一致时写回设置，面板显示与真实情况一致 */
  persistWsUrl(backend) {
    const id = backend.id;
    try {
      const next = JSON.parse(JSON.stringify(this.store?.settings || {}));
      next.napcat = next.napcat || {};
      // 跨协议端命中（例如仍配着 Lagrange，但本机实际在跑 LLOneBot）时连协议端类型一起纠正
      if (backend.switchedBackend) next.napcat.backend = id;
      next.napcat.wsUrlByBackend = { ...(next.napcat.wsUrlByBackend || {}), [id]: backend.wsUrl };
      next.napcat.wsUrl = backend.wsUrl;
      if (typeof this.store?.saveSettings === 'function') this.store.saveSettings(next);
      this.store?.appendAudit?.({
        kind: 'system', action: 'config',
        detail: backend.switchedBackend
          ? `检测到本机运行的是 ${backend.label}（${backend.wsUrl}），已自动切换协议端类型并写回设置`
          : `协议端实际监听 ${backend.wsUrl}，已自动写回设置（原为 ${backend.originalWsUrl || '-'}）`,
        ok: true, confidence: 1,
      });
    } catch { /* 写回失败不影响连接 */ }
  }

  /**
   * NapCat 模式：用普通 QQ 账号（协议端）收发与管理。
   * 事件是 OneBot v11；这里转成内部统一的 mCtx 后走同一套业务逻辑。
   */
  async startNapcat() {
    const cfg = this.store?.settings?.napcat || {};
    await this.ensureBackend(cfg);
    const backend = await this.resolveLiveBackend(cfg);
    this.activeWsUrl = backend.wsUrl;
    this.activeToken = backend.token;
    if (backend.switched) {
      this.logger.info?.(`[qqbot-guard] 协议端实际地址为 ${backend.wsUrl}（面板填的是 ${backend.originalWsUrl || '-'}），自动改用前者`);
      this.persistWsUrl(backend);
    }
    this.attachTransport({ wsUrl: backend.wsUrl, token: backend.token, label: backend.label, cfg });
    await this.napcatTransport.connect();
    await this.napcatClient.identify();
    this.startScheduler();
    return true;
  }

  /** 按给定地址建立传输层与客户端（自动连接与手动连接共用） */
  attachTransport({ wsUrl, token, label, cfg }) {
    this.napcatTransport = new NapCatTransport({
      url: wsUrl,
      token,
      logger: this.logger,
      timeoutMs: Math.max(2000, Number(cfg?.timeoutMs) || 5000),
      onState: (state) => {
        if (state === 'online') {
          this.state = 'online';
          this.connectedAt = Date.now();
          this.reconnectDelay = LIMITS.reconnectMinMs;
          this.lastConnectError = '';
          this.nextReconnectAt = 0;
          // 连上了说明协议端正常，重置自动拉起计数
          this.spawnAttempts = 0;
          this.spawnCapNotified = false;
          this.backendQr = '';
          this.backendQrAt = 0;
          this.startScheduler();
          this.startHealthLoop();
          this.logger.info?.(`[qqbot-guard] ${label || '协议端'} 已连接（${wsUrl}，QQ 账号 ${this.napcatClient?.selfId || '识别中'}）`);
        } else if (state === 'connecting') {
          this.state = 'connecting';
        } else if (state === 'offline') {
          this.state = 'disconnected';
          this.healthFails = 0;
        }
      },
    });
    this.napcatClient = new NapCatClient({ transport: this.napcatTransport, logger: this.logger });
    this.client = this.napcatClient;
    this.napcatTransport.onEvent((event) => {
      void this.onNapcatEvent(event).catch((error) => {
        this.logger.warn?.('[qqbot-guard] NapCat 事件处理异常：' + errorText(error));
      });
    });
    return this.napcatTransport;
  }

  /**
   * 手动连接：直接用面板填写的地址与 token 建连，不做自动探测与自动纠正。
   * 自动连接仍是主路径；手动连接只在自动连不上时兜底，成功后自动重连会沿用该地址。
   */
  async manualConnect({ wsUrl, host, port, path, token } = {}) {
    const cfg = this.store?.settings?.napcat || {};
    // 支持「主机 + 端口 + 路径」分开填写，也支持完整地址
    const built = host || port
      ? `ws://${String(host || '127.0.0.1').trim()}:${Number(port) || 3001}${String(path || '').trim()}`
      : '';
    const target = String(wsUrl ?? built ?? cfg.wsUrl ?? '').trim();
    if (!target) return { ok: false, message: '未填写 WebSocket 地址。' };
    const t = wsTarget(target);
    if (!t) return { ok: false, message: `WebSocket 地址格式无效：${target}` };
    const open = await probeTcp(t.host, t.port, 1500);
    if (!open) {
      return { ok: false, message: `端口不可连：${t.host}:${t.port}。请确认协议端已启动，且已启用正向 WebSocket（服务端）并监听该端口。`, wsUrl: target };
    }
    this.stopping = false;
    try { this.napcatTransport?.close(); } catch { /* ignore */ }
    this.napcatTransport = undefined;
    const tk = String(token ?? cfg.token ?? '');
    this.manualLock = { url: target, token: tk };
    this.state = 'connecting';
    this.attachTransport({ wsUrl: target, token: tk, label: '手动连接', cfg });
    try {
      await this.napcatTransport.connect();
      await this.napcatClient.identify();
      this.startScheduler();
      this.startHealthLoop();
      this.lastConnectError = '';
      this.store?.appendAudit?.({ kind: 'system', action: 'config', detail: `手动连接协议端 ${target}`, ok: true, confidence: 1 });
      return { ok: true, message: `已手动连接 ${target}`, wsUrl: target };
    } catch (error) {
      const text = errorText(error);
      this.lastConnectError = text;
      this.state = 'error';
      this.store?.appendAudit?.({ kind: 'system', action: 'config', detail: `手动连接协议端 ${target} 失败：${text}`, ok: false, confidence: 1 });
      return { ok: false, message: `连接失败：${text}`, wsUrl: target };
    }
  }

  /**
   * 协议端不在线时由插件自己拉起（不需要用户先手动开 QQ）。
   * 支持 NapCat.Shell 无头版、计划任务、以及任何返回 OneBot WS 的后端。
   */
  async ensureBackend(cfg) {
    if (!cfg?.autoStart) return;
    // 串行化：并发调用共用同一次拉起，避免同时 spawn 多个进程
    if (this.ensurePromise) return this.ensurePromise;
    this.ensurePromise = this.runEnsureBackend(cfg).finally(() => { this.ensurePromise = undefined; });
    return this.ensurePromise;
  }

  async runEnsureBackend(cfg) {
    // 关键：自己拉起的进程还活着，就绝不重复拉起（NapCat 未登录时端口长期不通，曾因此刷出几十个进程）
    if (this.backendChildAlive()) return;
    const backend = resolveBackendConfig(cfg);
    const target = wsTarget(backend.wsUrl);
    if (!target) return;
    // 目标端口已经有人在听（用户自己开的 LLBot / 自定义实例 / 上次拉起的进程）：绝不重复拉起。
    // 否则第二个实例会「启动后 1 秒自行退出（code 0）」，白白消耗每天 5 次的自动启动预算。
    if (await probeTcp(target.host, target.port, 500)) {
      this.spawnAttempts = 0;
      return;
    }
    // 任何候选端口（含本机常见端口）通了都算协议端已在运行，绝不再拉第二个
    if (await this.anyBackendListening(cfg)) {
      this.spawnAttempts = 0;
      return;
    }
    // 再按 appsettings.json / 运行中进程目录确认一次（用户手动启动在自定义端口的情况）
    if (backend.id === 'lagrange') {
      const live = await this.resolveLiveBackend(cfg);
      const lt = wsTarget(live.wsUrl);
      if (lt && await probeTcp(lt.host, lt.port, 500)) {
        this.spawnAttempts = 0;
        return;
      }
    }
    // 跨插件重启的防重：上次拉起的进程仍活着就不再拉起
    const alivePid = this.readBackendPid();
    if (alivePid) {
      const nowTs = Date.now();
      if (!this.pidBlockLoggedAt || nowTs - this.pidBlockLoggedAt > 10 * 60_000) {
        this.pidBlockLoggedAt = nowTs;
        this.logger.warn?.(`[qqbot-guard] 协议端进程（pid ${alivePid}）仍在运行但端口未通，跳过自动拉起`);
      }
      return;
    }
    // 没配启动命令就直接放弃（不消耗预算、不刷日志）
    if (!backend.startCommand) {
      if (!this.noCommandNotified) {
        this.noCommandNotified = true;
        this.logger.warn?.('[qqbot-guard] 已开启协议端自动启动，但未填写启动命令，跳过');
      }
      return;
    }
    // 启动命令本身不可用（相对路径 / 文件不存在）时立刻报错，不要静默返回
    const probe = inspectCommand(backend.startCommand);
    if (!probe.ok) {
      if (this.backendLastError !== probe.message) {
        this.backendLastError = probe.message;
        this.backendLastAt = Date.now();
        this.logger.warn?.(`[qqbot-guard] 协议端启动命令不可用：${probe.message}`);
        this.store?.appendAudit?.({
          kind: 'system', action: 'backend-spawn',
          detail: probe.message, ok: false, code: 'BACKEND_COMMAND_BAD', confidence: 1,
        });
      }
      return;
    }
    // 全局拉起预算（持久化到磁盘，跨宿主重启同样有效）：**每天**最多 maxAutoStarts 次
    const maxStarts = Math.max(0, Number(cfg.maxAutoStarts ?? 5));
    const budget = this.readSpawnBudget();
    if (maxStarts === 0 || budget.count >= maxStarts) {
      if (!this.spawnCapNotified) {
        this.spawnCapNotified = true;
        this.store?.appendAudit?.({
          kind: 'system', action: 'backend-spawn',
          detail: `今日已自动拉起协议端 ${budget.count} 次（上限 ${maxStarts} 次），今天不再自动拉起，请手动检查协议端与 QQ 登录状态`,
          ok: false, code: 'BACKEND_SPAWN_CAP', confidence: 1,
        });
      }
      return;
    }
    // 连续秒退熔断：签名服务缺失这类必然失败的场景不再反复拉起
    if (this.backendFastExits >= 2) {
      if (!this.crashLoopNotified) {
        this.crashLoopNotified = true;
        this.store?.appendAudit?.({
          kind: 'system', action: 'backend-spawn',
          detail: '协议端连续 2 次启动后数秒自行退出，已暂停自动拉起；请先修复协议端配置（签名服务 / 登录状态）',
          ok: false, code: 'BACKEND_CRASH_LOOP', confidence: 1,
        });
        this.logger.warn?.('[qqbot-guard] 协议端连续秒退两次，暂停自动拉起，请检查签名服务与登录状态');
      }
      return;
    }
    // 指数退避：第 2 次起冷却翻倍，最多 15 分钟
    const base = Math.max(30_000, Number(cfg.restartCooldownMs) || 120_000);
    const backoff = Math.min(base * 2 ** Math.max(0, this.spawnAttempts - 1), 15 * 60_000);
    const now = Date.now();
    if (this.backendSpawnedAt && now - this.backendSpawnedAt < backoff) return;
    this.backendSpawnedAt = now;
    this.spawnAttempts += 1;
    this.bumpSpawnBudget();
    const result = spawnBackend(backend.startCommand || '', {
      onOutput: (chunk) => this.captureBackendOutput(chunk),
      onError: (text) => {
        this.backendLastError = `进程启动失败：${text}`;
        this.backendLastAt = Date.now();
        this.logger.warn?.(`[qqbot-guard] 协议端进程启动失败：${text}`);
      },
    });
    this.backendLastAt = Date.now();
    this.backendLastSource = 'auto';
    this.backendLastPid = result.ok ? Number(result.pid) || 0 : 0;
    this.backendLastError = result.ok ? '' : String(result.error || '拉起失败');
    this.logger.info?.(`[qqbot-guard] 协议端未运行，尝试自动启动（第 ${this.spawnAttempts} 次）：${result.ok ? `pid ${result.pid}` : result.error}｜命令 ${backend.startCommand}｜目录 ${result.cwd || '-'}`);
    this.store?.appendAudit?.({
      kind: 'system', action: 'backend-spawn',
      detail: result.ok ? `已拉起协议端进程 pid ${result.pid}（第 ${this.spawnAttempts} 次）` : `拉起协议端失败：${result.error}`,
      ok: result.ok, code: result.ok ? 'BACKEND_SPAWNED' : 'BACKEND_SPAWN_FAILED', confidence: 1,
    });
    if (!result.ok) return;
    this.backendChild = result.child;
    this.writeBackendPid(result.pid);
    const child = result.child;
    this.backendSpawnAt = Date.now();
    const onExit = (code) => this.handleBackendExit(child, code);
    child.once('exit', onExit);
    child.once('error', onExit);
    // 等协议端就绪（最多约 25 秒），连上后由调用方继续
    for (let i = 0; i < 25; i += 1) {
      await new Promise((resolve) => { const t = setTimeout(resolve, 1000); if (t.unref) t.unref(); });
      if (await this.anyBackendListening(cfg)) {
        this.logger.info?.('[qqbot-guard] 协议端已就绪');
        this.backendLastError = '';
        this.backendFastExits = 0;
        this.crashLoopNotified = false;
        return;
      }
    }
    // 25 秒还没通：把控制台最后几行记下来，面板能直接看出卡在哪
    const tail = tailConsoleOutput(this.backendOutput, 10);
    const ports = candidateWsUrls(cfg).map((u) => (wsTarget(u) || {}).port).filter(Boolean);
    this.backendLastError = tail
      ? `协议端已启动但端口（${ports.join('/')}）25 秒内未监听：${tail.split('\n').slice(-3).join(' ')}`
      : `协议端进程已启动（pid ${result.pid}），但端口（${ports.join('/')}）25 秒内未监听；请确认协议端配置里的正向 WebSocket 已启用且端口在这些端口之内`;
  }

  /**
   * 协议端进程退出：秒退时给出可执行的结论（签名服务缺失 / 配置缺失），并累计熔断计数。
   * 只做诊断与记录，不抛异常、不重复拉起。
   */
  handleBackendExit(child, code) {
    if (this.backendChild === child) this.backendChild = undefined;
    this.clearBackendPid(child?.pid);
    const exitCode = typeof code === 'number' ? code : (code?.code ?? null);
    this.backendLastExit = exitCode;
    this.backendLastAt = Date.now();
    const lived = this.backendSpawnAt ? Date.now() - this.backendSpawnAt : 0;
    const tail = tailConsoleOutput(this.backendOutput, 12);
    const signIssue = /MagicSigner|SignServer|QSign|sign(?:ature)? (?:may be )?fail|签名/iu.test(tail);
    if (lived && lived < 60_000) {
      this.backendFastExits += 1;
      const seconds = Math.max(1, Math.round(lived / 1000));
      if (signIssue) {
        this.backendLastError = `协议端启动后 ${seconds} 秒自行退出（code ${exitCode ?? '未知'}）：控制台报告签名服务不可用（MagicSigner is not available）。Lagrange 官方 V1 OneBot 分支已停止维护且中央 SignServer 已终止，登录须由自建或第三方 SignServer 提供签名；请在 appsettings.json 配置 SignServerUrl，或切换至 LLOneBot。`;
      } else {
        const last = tail ? `；控制台最后输出：${tail.split('\n').slice(-5).join(' / ')}` : '';
        this.backendLastError = `协议端启动后 ${seconds} 秒自行退出（code ${exitCode ?? '未知'}）${last}。请检查协议端 appsettings.json 与登录状态。`;
      }
      this.logger.warn?.(`[qqbot-guard] 协议端秒退（${seconds}s，code ${exitCode ?? '未知'}）：${this.backendLastError}`);
      return;
    }
    if (exitCode) {
      this.backendLastError = `协议端进程已退出（code ${exitCode}）${tail ? '：' + tail.split('\n').slice(-3).join(' ') : ''}`;
      this.logger.warn?.(`[qqbot-guard] 协议端进程已退出（code ${exitCode}）`);
    }
  }

  /** 自己拉起的协议端进程是否仍在运行 */
  backendChildAlive() {    const child = this.backendChild;
    if (!child) return false;
    if (child.killed) return false;
    if (child.exitCode !== null && child.exitCode !== undefined) return false;
    return true;
  }

  /** 收集协议端控制台输出，并实时提取二维码（Lagrange 的登录二维码只出现在控制台） */
  captureBackendOutput(chunk) {
    const text = String(chunk || '');
    this.backendOutput = (this.backendOutput + text).slice(-60000);
    this.appendBackendConsole(text);
    const html = extractConsoleQrHtml(this.backendOutput);
    if (html) {
      this.backendQrHtml = html;
      this.backendQrAt = Date.now();
      return;
    }
    const qr = extractConsoleQr(this.backendOutput);
    if (qr) {
      this.backendQr = qr;
      this.backendQrAt = Date.now();
    }
  }

  /** 协议端控制台日志落盘：宿主重启后还能回看它到底打印了什么 */
  backendConsoleFile() {
    const dir = this.store?.dir;
    return dir ? join(dir, 'backend-console.log') : '';
  }

  appendBackendConsole(text) {
    const file = this.backendConsoleFile();
    if (!file || !text) return;
    try {
      mkdirSync(this.store.dir, { recursive: true });
      // 超过 256KB 就截断重写，避免长期运行把磁盘写爆
      let size = 0;
      try { size = statSync(file).size; } catch { size = 0; }
      if (size > 256 * 1024) writeFileSync(file, '', 'utf8');
      appendFileSync(file, text, 'utf8');
    } catch { /* ignore */ }
  }

  /**
   * 手动拉起协议端（面板按钮用）。
   * 不受 autoStart 开关限制、不消耗「每天自动拉起」预算 —— 用户点了就是要起。
   */
  async manualStartBackend(cfg) {
    const backend = resolveBackendConfig(cfg || {});
    const target = wsTarget(backend.wsUrl);
    const base = { backend: backend.id, label: backend.label, wsUrl: backend.wsUrl, startCommand: backend.startCommand };
    if (!backend.startCommand) {
      return { ...base, ok: false, code: 'NO_COMMAND', error: '未配置启动命令，请填写协议端可执行文件的绝对路径。' };
    }
    const probe = inspectCommand(backend.startCommand);
    if (!probe.ok) return { ...base, ok: false, code: probe.code, error: probe.message };
    if (this.backendChildAlive()) {
      return { ...base, ok: true, already: true, pid: this.backendChild.pid, message: `协议端进程已在运行（PID ${this.backendChild.pid}），无需重复启动。` };
    }
    const alivePid = this.readBackendPid();
    if (alivePid) return { ...base, ok: true, already: true, pid: alivePid, message: `协议端进程已在运行（PID ${alivePid}），无需重复启动。` };
    const proc = await this.probeBackendProcess(cfg, { ttlMs: 2_000 });
    if (proc.running) {
      return { ...base, ok: true, already: true, pid: proc.pid || 0, message: `协议端进程已在运行（PID ${proc.pid || '未知'}），无需重复启动。` };
    }
    const listening = await this.anyBackendListening(cfg);
    if (listening) {
      return { ...base, ok: true, already: true, portOpen: true, wsUrl: listening, message: `协议端已在运行（${listening} 可连接），无需重复启动。` };
    }
    const result = spawnBackend(backend.startCommand, {
      onOutput: (chunk) => this.captureBackendOutput(chunk),
      onError: (text) => {
        this.backendLastError = `进程启动失败：${text}`;
        this.backendLastAt = Date.now();
      },
    });
    this.backendLastAt = Date.now();
    this.backendLastSource = 'manual';
    this.backendLastPid = result.ok ? Number(result.pid) || 0 : 0;
    this.backendLastError = result.ok ? '' : String(result.error || '拉起失败');
    this.store?.appendAudit?.({
      kind: 'system', action: 'backend-spawn',
      detail: result.ok ? `手动拉起协议端 pid ${result.pid}（${backend.label}）` : `手动拉起失败：${result.error}`,
      ok: result.ok, code: result.ok ? 'BACKEND_SPAWNED_MANUAL' : 'BACKEND_SPAWN_FAILED', confidence: 1,
    });
    if (!result.ok) return { ...base, ok: false, code: result.code || 'SPAWN_FAILED', error: result.error };
    this.backendChild = result.child;
    this.writeBackendPid(result.pid);
    const child = result.child;
    this.backendSpawnAt = Date.now();
    child.once('exit', (code) => this.handleBackendExit(child, code));
    child.once('error', (code) => this.handleBackendExit(child, code));
    return { ...base, ok: true, pid: result.pid, cwd: result.cwd || '', message: `协议端进程已启动（PID ${result.pid}），正在等待端口 ${target ? target.port : ''} 就绪。` };
  }

  /**
   * 协议端体检：把「到底有没有启动、为什么没启动」摊开给面板看。
   * probe=true 时顺带探测端口（有 800ms 开销）。
   */
  async backendDiagnostic(cfg, options = {}) {
    const conf = cfg || this.store?.settings?.napcat || {};
    const backend = resolveBackendConfig(conf);
    const probe = inspectCommand(backend.startCommand || '');
    const alivePid = this.readBackendPid();
    const budget = this.readSpawnBudget();
    const openUrl = options.probe ? await this.anyBackendListening(conf) : '';
    const portOpen = !!openUrl;
    const appSettings = backend.id === 'lagrange' ? this.readLagrangeAppSettings(conf, backend) : null;
    // 核心结论优先按「进程」判断：有进程但连不上 → 检查配置；无进程 → 启动协议端
    const stateInfo = await this.describeBackendState(conf);
    const reasons = [];
    if (!conf.autoStart) reasons.push('未启用协议端自动启动，插件不会主动拉起协议端进程。');
    if (!backend.startCommand) {
      reasons.push('未配置协议端启动命令，无法由插件拉起协议端。');
    } else if (!probe.ok) {
      reasons.push(probe.message);
    }
    const reason = reasons.join(' ');
    const warnings = [];
    if (backend.id === 'llonebot') {
      warnings.push(`当前协议端为 Lucky Lillia Bot（LLBot，原名 LLOneBot）：其 OneBot v11 能力需在 WebUI（默认 ${backend.webuiUrl || 'http://127.0.0.1:3080'}）中启用「WebSocket 服务端（正向）」，并把端口设为插件地址端口（当前 ${backend.wsUrl || '-'}），否则插件无法连接。`);
    }
    if (backend.id === 'lagrange') {
      warnings.push('当前协议端为 Lagrange.OneBot：官方 V1 OneBot 分支已停止维护（主线迁移至 V2 / Milky，中央 SignServer 已终止）。该实现仍可运行，但登录依赖自建或第三方 SignServer，否则进程将在启动后数秒因签名失败退出。');
    }
    if (appSettings) {
      const types = appSettings.implementationTypes || [];
      const hasForward = types.some((t) => /^forwardwebsocket$/iu.test(t)) || !!appSettings.forwardPort;
      const hasReverse = types.some((t) => /^reversewebsocket$/iu.test(t));
      if (appSettings.wsEnabled === false) {
        if (appSettings.outboundPort) {
          warnings.push(`协议端配置未启用正向 WebSocket（ForwardWebSocket）；${appSettings.outboundTypes.join(' / ')} 中配置的端口 ${appSettings.outboundPort} 是「对端」地址端口，并非 Lagrange 监听端口，无法用于连接。请在 Implementations 中启用 ForwardWebSocket。`);
        } else {
          warnings.push('协议端配置中正向 WebSocket 未启用（Enabled = false）。');
        }
      }
      if (hasForward && hasReverse) {
        warnings.push('协议端配置同时启用了 ForwardWebSocket 与 ReverseWebSocket；通常建议同一时间只启用其中一个。');
      }
      if (appSettings.port && backend.wsUrl && !String(backend.wsUrl).includes(`:${appSettings.port}`) && !openUrl) {
        warnings.push(`协议端配置的 ForwardWebSocket 端口为 ${appSettings.port}，当前设置指向 ${backend.wsUrl}；连接时将自动尝试 ${appSettings.port}。`);
      }
      if (appSettings.autoReconnect === false) {
        warnings.push('协议端配置 Account.AutoReconnect = false，连接中断后进程将退出；建议设为 true。');
      }
      if (appSettings.qrConsole === false) {
        warnings.push('协议端配置 QrCode.Console = false，控制台不输出登录二维码，仅支持读取 qrcode.png。');
      }
      if (!appSettings.signServerUrl) {
        warnings.push('协议端未配置签名服务（appsettings.json → SignServerUrl）；Lagrange 在缺少签名服务或已安装的 QQ NT 客户端时 MagicSigner 不可用，登录阶段会失败并在启动后数秒自行退出。');
      }
    }
    return {
      backend: backend.id,
      label: backend.label,
      wsUrl: backend.wsUrl,
      wsUrlActive: this.activeWsUrl || '',
      openUrl: openUrl || '',
      startCommand: backend.startCommand || '',
      autoStart: !!conf.autoStart,
      keepAlive: !!conf.keepAlive,
      cwd: probe.cwd || '',
      commandCode: probe.code || '',
      commandOk: !!probe.ok,
      commandPath: probe.path || '',
      childAlive: this.backendChildAlive(),
      childPid: this.backendChild?.pid || 0,
      pidFile: alivePid || 0,
      portOpen,
      state: stateInfo.state,
      stateMessage: stateInfo.message,
      processRunning: stateInfo.processRunning,
      processPid: stateInfo.processPid,
      processName: stateInfo.processName,
      processPath: stateInfo.processPath,
      wsConnected: !!stateInfo.connected,
      connectState: this.state,
      connectError: this.lastConnectError || '',
      nextReconnectAt: this.nextReconnectAt ? new Date(this.nextReconnectAt).toISOString() : '',
      budget: { date: budget.date, count: budget.count, max: Number(conf.maxAutoStarts ?? 5) },
      lastAt: this.backendLastAt ? new Date(this.backendLastAt).toISOString() : '',
      lastPid: this.backendLastPid || 0,
      lastExit: this.backendLastExit,
      lastSource: this.backendLastSource || '',
      fastExits: this.backendFastExits,
      lastError: this.backendLastError || '',
      appSettingsFile: appSettings?.file || '',
      appSettingsPort: appSettings?.port || 0,
      appSettingsAutoReconnect: appSettings?.autoReconnect ?? null,
      warnings,
      reason,
      tail: tailConsoleOutput(this.backendOutput, 15),
      qrCached: !!(this.backendQr || this.backendQrHtml),
    };
  }

  /**
   * 在协议端目录里找它自己保存的二维码图片（Lagrange 会写 qrcode.png）。
   * 两个来源：①「启动命令」可执行文件所在目录；② 手动启动时按进程路径反查到的目录。
   * 之前只认自己 spawn 出来的进程控制台，用户手动启动协议端时必然读不到。
   */
  async findFileQr(cfg) {
    const backend = resolveBackendConfig(cfg || {});
    const probe = inspectCommand(backend.startCommand || '');
    const localDirs = probe.ok && probe.cwd ? [probe.cwd, join(probe.cwd, 'data')] : [];
    let hit = findQrImageFile(localDirs);
    if (hit) return hit;
    const dir = await this.ensureProcDir(this.backendProcessNames(backend));
    if (!dir) return null;
    hit = findQrImageFile([dir, join(dir, 'data')]);
    return hit;
  }

  /**
   * 取协议端登录二维码，按「好拿的先拿」顺序：
   * 1. 插件自己拉起的协议端控制台输出（ANSI 二维码，带缓存 2 分钟）；
   * 2. 协议端自己保存的二维码图片（qrcode.png，手动启动也能读到）；
   * 3. 都没拿到时按需拉起协议端并等待等待窗口内出现二维码。
   */
  async fetchConsoleQr(cfg, waitMs = 25_000) {
    const total = Math.max(3_000, Number(waitMs) || 25_000);
    const startedAt = Date.now();
    const fresh = () => (this.backendQr || this.backendQrHtml) && Date.now() - this.backendQrAt < 120_000;
    const fromConsole = (cached) => ({ ok: true, qr: this.backendQr, html: this.backendQrHtml, dataUrl: '', cached, source: 'console' });
    const fromFile = (hit) => ({ ok: true, qr: '', html: '', dataUrl: hit.dataUrl, cached: false, source: 'file', qrPath: hit.path });

    if (fresh()) return fromConsole(true);
    const hit0 = await this.findFileQr(cfg);
    if (hit0) return fromFile(hit0);

    const backend = resolveBackendConfig(cfg || {});
    const listening0 = await this.anyBackendListening(cfg);
    const proc0 = await this.probeBackendProcess(cfg, { ttlMs: 5_000 });
    const running = this.backendChildAlive() || !!this.readBackendPid() || !!listening0 || !!proc0.running;

    if (!running) {
      if (!backend.startCommand) {
        return {
          ok: false,
          error: '协议端进程未运行，且未配置启动命令。请启动协议端后重试，或配置启动命令。',
          tail: '',
        };
      }
      const probe = inspectCommand(backend.startCommand);
      if (!probe.ok) return { ok: false, error: probe.message, tail: '' };
      await this.ensureBackend({ ...cfg, autoStart: true });
    }

    while (Date.now() - startedAt < total) {
      if (fresh()) return fromConsole(false);
      const hit = await this.findFileQr(cfg);
      if (hit) return fromFile(hit);
      await new Promise((resolve) => { const t = setTimeout(resolve, 600); if (t.unref) t.unref(); });
    }

    const listening = await this.anyBackendListening(cfg);
    const proc = await this.probeBackendProcess(cfg, { ttlMs: 2_000 });
    let error;
    if (proc.running || this.backendChildAlive()) {
      error = '协议端进程运行中，但未获取到登录二维码。请检查协议端配置是否正确，并确认协议端已处于登录等待状态后重试。';
    } else if (listening) {
      error = `协议端 WebSocket 端口可连接（${listening}），但未识别到协议端进程，且未获取到登录二维码。请检查协议端配置是否正确。`;
    } else {
      error = '协议端进程未运行，请启动后重试。';
    }
    return { ok: false, error, tail: tailConsoleOutput(this.backendOutput, 20) };
  }

  /** 协议端 PID 文件：跨插件重启也能识别“上次拉起的进程还活着” */
  backendPidFile() {
    const dir = this.store?.dir;
    return dir ? join(dir, 'backend.pid') : '';
  }

  /** 自动拉起预算文件：每天最多拉起 maxAutoStarts 次，跨宿主重启累计 */
  spawnBudgetFile() {
    const dir = this.store?.dir;
    return dir ? join(dir, 'backend-spawn.json') : '';
  }

  /** 本地日期 YYYY-MM-DD：预算按“自然日”重置 */
  todayKey() {
    return new Date().toLocaleDateString('sv-SE');
  }

  readSpawnBudget() {
    const file = this.spawnBudgetFile();
    const today = this.todayKey();
    if (!file) return { date: today, count: 0 };
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      if (raw?.date !== today) return { date: today, count: 0 };
      return { date: today, count: Math.max(0, Number(raw.count) || 0) };
    } catch {
      return { date: today, count: 0 };
    }
  }

  bumpSpawnBudget() {
    const file = this.spawnBudgetFile();
    if (!file) return;
    const budget = this.readSpawnBudget();
    try {
      writeFileSync(file, JSON.stringify({ date: budget.date, count: budget.count + 1 }), 'utf8');
    } catch { /* ignore */ }
  }

  readBackendPid() {
    const file = this.backendPidFile();
    if (!file) return 0;
    try {
      // 超过 6 小时的记录视为陈旧（PID 可能已被系统复用），清掉后允许重新拉起
      const age = Date.now() - statSync(file).mtimeMs;
      if (age > 6 * 3600_000) {
        rmSync(file, { force: true });
        return 0;
      }
      const pid = Number(readFileSync(file, 'utf8').trim());
      if (!Number.isFinite(pid) || pid <= 0) return 0;
      try {
        process.kill(pid, 0); // 只探测，不发信号
        return pid;
      } catch (error) {
        // Windows 下无权限探测会抛 EPERM，说明进程存在
        return error?.code === 'EPERM' ? pid : 0;
      }
    } catch {
      return 0;
    }
  }

  writeBackendPid(pid) {
    const file = this.backendPidFile();
    if (!file || !pid) return;
    try { writeFileSync(file, String(pid), 'utf8'); } catch { /* ignore */ }
  }

  clearBackendPid(pid) {
    const file = this.backendPidFile();
    if (!file) return;
    try {
      if (pid) {
        const current = Number(readFileSync(file, 'utf8').trim());
        if (current !== Number(pid)) return;
      }
      rmSync(file, { force: true });
    } catch { /* ignore */ }
  }

  /**
   * 保活巡检：定时向协议端要一次状态。
   * NapCat 等协议端偶尔会“连接还在但账号已掉线”，只靠 WS 的 close 事件发现不了，
   * 所以这里主动探测；连续失败就强制重连，必要时重新拉起协议端进程。
   */
  startHealthLoop() {
    const cfg = this.store?.settings?.napcat || {};
    this.stopHealthLoop();
    if (!cfg.keepAlive || !cfg.enabled) return;
    const interval = Math.max(15_000, Number(cfg.healthCheckMs) || 60_000);
    this.healthTimer = setInterval(() => { void this.tickHealth(); }, interval);
    if (typeof this.healthTimer.unref === 'function') this.healthTimer.unref();
  }

  stopHealthLoop() {
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = undefined;
    }
  }

  async tickHealth() {
    const cfg = this.store?.settings?.napcat || {};
    if (!cfg.keepAlive || !cfg.enabled) return;
    const transport = this.napcatTransport;
    const limit = Math.max(1, Number(cfg.healthFailLimit) || 2);
    // 未连接（协议端刚启动/还没起来）由重连循环负责，这里不再刷「登录态异常」假告警，
    // 只顺手补一次自动拉起，让「插件先启动、协议端后启动」也能尽快接上。
    if (!transport || !transport.connected) {
      this.healthFails = 0;
      if (cfg.autoStart) {
        try { await this.ensureBackend(cfg); } catch { /* ignore */ }
      }
      return;
    }
    try {
      await transport.call('get_status', {}, Math.max(3000, Number(cfg.timeoutMs) || 5000));
      this.healthFails = 0;
      return;
    } catch {
      this.healthFails += 1;
    }
    if (this.healthFails < limit) return;
    this.healthFails = 0;
    this.logger.warn?.('[qqbot-guard] 协议端登录态异常，强制重连');
    this.store?.appendAudit?.({
      kind: 'system',
      action: 'transport-health',
      detail: '协议端无响应（可能已掉线），已触发强制重连',
      ok: false,
      code: 'TRANSPORT_UNHEALTHY',
      confidence: 1,
    });
    try { transport?.forceReconnect?.(); } catch { /* ignore */ }
    // 自动处理：先把协议端进程拉起来，再尝试静默重登（都做冷却，避免反复触发）
    void (async () => {
      try {
        if (cfg.autoStart) await this.ensureBackend(cfg);
        await this.autoRelogin(cfg);
      } catch (error) {
        this.logger.warn?.(`[qqbot-guard] 掉线自动处理失败：${String(error?.message || error)}`);
      }
    })();
  }

  /**
   * 掉线后静默重登：调用协议端 WebUI 的“快速登录”，复用本地缓存凭据，免扫码。
   * 仅 NapCat / LLOneBot 这类带 WebUI 的协议端支持本方法；
   * Lagrange.OneBot 由自身 keystore 自动重登，这里直接跳过。
   */
  async autoRelogin(cfg) {
    if (!cfg?.autoRelogin) return false;
    const backend = resolveBackendConfig(cfg);
    if (!['napcat', 'llonebot'].includes(backend.id)) return false;
    const now = Date.now();
    const cooldown = Math.max(30_000, Number(cfg.restartCooldownMs) || 120_000);
    if (this.reloginAt && now - this.reloginAt < cooldown) return false;
    this.reloginAt = now;
    const ui = new NapCatWebUi({
      baseUrl: backend.webuiUrl,
      token: cfg.webuiToken,
      startCommand: backend.startCommand,
      logger: this.logger,
    });
    if (!ui.configured) {
      this.store?.appendAudit?.({
        kind: 'system', action: 'relogin',
        detail: `${backend.label}：未配置 WebUI 令牌，无法静默重登（${ui.reason}）`,
        ok: false, code: 'RELOGIN_NO_WEBUI', confidence: 1,
      });
      return false;
    }
    try {
      const list = await ui.quickList();
      const target = list.find((x) => x.quick) || list[0];
      if (!target) throw new Error('协议端没有可快速登录的账号，需要手动扫码');
      await ui.quickLogin(target.uin);
      this.store?.appendAudit?.({
        kind: 'system', action: 'relogin',
        detail: `${backend.label}：已用缓存凭据静默重登 QQ ${target.uin}`,
        ok: true, code: 'RELOGIN_OK', confidence: 1,
      });
      this.logger.info?.(`[qqbot-guard] ${backend.label} 已静默重登 QQ ${target.uin}`);
      return true;
    } catch (error) {
      const detail = String(error?.message || error);
      this.store?.appendAudit?.({
        kind: 'system', action: 'relogin',
        detail: `${backend.label} 静默重登失败：${detail}`,
        ok: false, code: 'RELOGIN_FAILED', confidence: 1,
      });
      this.logger.warn?.(`[qqbot-guard] ${backend.label} 静默重登失败：${detail}`);
      return false;
    }
  }

  /** OneBot 事件 → 内部事件（群消息 / 入群 / 入群申请 / 生命周期） */  async onNapcatEvent(event) {
    const type = String(event?.post_type || '');
    if (type === 'message' && event.message_type === 'group') {
      await this.onNapcatMessage(event);
      return;
    }
    if (type === 'notice' && event.notice_type === 'group_increase') {
      const gid = String(event.group_id || '');
      const uid = String(event.user_id || '');
      if (!gid || !uid) return;
      this.store.upsertGroup(gid, {});
      this.maybeRefreshGroup(gid);
      await handleMemberAdd({
        group_openid: gid,
        member_openid: uid,
        username: String(event.sender?.nickname || event.sender?.card || ''),
      }, { store: this.store, getClient: () => this.client, appId: '', ai: this.ai });
      return;
    }
    if (type === 'request' && event.request_type === 'group') {
      const gid = String(event.group_id || '');
      const uid = String(event.user_id || '');
      const flag = String(event.flag || '');
      if (!gid || !uid) return;
      if (this.napcatClient) {
        // 保留 OneBot 的 sub_type（add / invite），审批时原样回传；不记录会被默认成 add
        this.napcatClient.joinRequests.push({
          flag,
          uid,
          gid,
          subType: String(event.sub_type || 'add'),
          nickname: String(event.sender?.nickname || ''),
          comment: String(event.comment || ''),
        });
      }
      await handleJoinRequest({
        group_openid: gid,
        member_openid: uid,
        username: String(event.sender?.nickname || event.comment || ''),
        join_request_id: flag,
        apply_source: flag,
      }, { store: this.store, getClient: () => this.client, ai: this.ai });
      return;
    }
    if (type === 'meta_event' && event.meta_event_type === 'lifecycle') {
      this.state = 'online';
      this.connectedAt = Date.now();
    }
  }

  /** 把 OneBot 群消息转成内部 mCtx（与官方 SDK 的消息对象同形） */
  async onNapcatMessage(event) {
    const botQQ = String(this.napcatClient?.selfId || '');
    const segments = Array.isArray(event?.message) ? event.message : [];
    let text = '';
    let mentioned = false;
    const mentions = [];
    const attachments = [];
    for (const segment of segments) {
      const segType = String(segment?.type || '');
      if (segType === 'text') {
        text += String(segment.data?.text || '');
      } else if (segType === 'at') {
        const qq = String(segment.data?.qq || '');
        text += `<qqbot-at-user id="${qq}" />`;
        if (qq === botQQ) {
          mentioned = true;
          mentions.push({ id: qq, is_you: true });
        } else if (qq && qq !== 'all') {
          mentions.push({ id: qq, is_you: false });
        }
      } else if (segType === 'image') {
        text += '[图片]';
        const url = String(segment.data?.url || segment.data?.file || '');
        if (/^https?:\/\//iu.test(url)) attachments.push({ content_type: 'image/png', url });
      } else if (segType === 'face') {
        text += '[表情]';
      } else if (segType === 'mface') {
        text += '[表情]';
      }
    }
    const mCtx = {
      message: {
        kind: 'group',
        groupOpenid: String(event.group_id || ''),
        senderId: String(event.user_id || ''),
        senderName: String(event.sender?.card || event.sender?.nickname || ''),
        content: text,
        messageId: String(event.message_id || ''),
        rawEventType: 'GROUP_MESSAGE',
        mentions,
        attachments,
      },
      state: { mention: { wasMentioned: mentioned } },
    };
    await this.onMessage(mCtx);
  }

  scheduleReconnect() {
    if (this.stopping || this.reconnectTimer) return;
    const delay = Math.min(LIMITS.reconnectMaxMs, this.reconnectDelay);
    this.reconnectDelay = Math.min(LIMITS.reconnectMaxMs, Math.round(delay * 1.8));
    this.nextReconnectAt = Date.now() + delay;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.nextReconnectAt = 0;
      if (this.stopping) return;
      this.state = 'disconnected';
      void this.start();
    }, delay);
    if (this.reconnectTimer.unref) this.reconnectTimer.unref();
  }

  startScheduler() {
    if (this.schedulerTimer) return;
    const run = async () => {
      try {
        await tickAnnouncements({ store: this.store, client: this.client, directory: this.getDirectory?.() });
      } catch (error) {
        this.logger.warn?.('[qqbot-guard] 公告调度异常：' + errorText(error));
      }
      try {
        await tickQuizzes({ store: this.store, getClient: () => this.client, logger: this.logger });
      } catch (error) {
        this.logger.warn?.('[qqbot-guard] 答题调度异常：' + errorText(error));
      }
    };
    void run();
    this.schedulerTimer = setInterval(() => { void run(); }, LIMITS.schedulerTickMs);
    if (this.schedulerTimer.unref) this.schedulerTimer.unref();
  }

  async stop() {
    this.stopping = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = undefined;
    }
    this.stopHealthLoop();
    const bot = this.bot;
    this.bot = undefined;
    this.state = 'disconnected';
    this.connectedAt = 0;
    try { this.napcatTransport?.close(); } catch { /* ignore */ }
    this.napcatTransport = undefined;
    try { bot?.stop?.(); } catch { /* ignore */ }
  }

  /** 消息：记录台账 + 入群答题 + 违规防护 */
  async onMessage(mCtx) {
    const msg = mCtx?.message;
    if (!msg || msg.kind !== 'group') {
      const type = String(msg?.rawEventType || '');
      if (/GROUP/iu.test(type)) {
        this.store.appendAudit({
          kind: 'system', action: 'message-ignored',
          detail: `群事件 ${type} 未被识别为群消息（kind=${msg?.kind || '空'}）`,
          ok: false, code: 'KIND_MISMATCH', confidence: 1,
        });
      }
      return;
    }
    const gid = String(msg.groupOpenid || '').trim();
    const uid = String(msg.senderId || '').trim();
    if (!gid || !uid) {
      // 事件到了却缺字段：写审计，避免表现为“完全没反应”却查不到原因
      this.store.appendAudit({
        kind: 'system', action: 'message-dropped',
        detail: `群消息缺少 ${!gid ? 'groupOpenid' : 'member_openid'}（事件 ${msg.rawEventType || '未知'}）`,
        ok: false, code: 'MESSAGE_DROPPED', confidence: 1,
      });
      return;
    }
    const text = String(msg.content || '');
    const attachments = Array.isArray(msg.attachments) ? msg.attachments : [];
    const maxImages = Math.max(1, Math.min(
      LIMITS.aiImageMaxCount,
      Number(this.store.settings.ai?.vision?.maxImages) || 3,
    ));
    const images = attachments
      .filter((a) => /^image\//iu.test(String(a?.content_type || '')) && a?.url)
      .slice(0, maxImages)
      .map((a) => ({ url: String(a.url), contentType: String(a.content_type) }));
    const hasImage = images.length > 0 || /<(?:img|image)\b|\[图片\]/iu.test(text);
    const hasCard = /<qqbot-card|<json-card|<contact|<qqbot-contact/iu.test(text);
    // mentionGate 的判定结果最权威（SDK 已适配平台事件类型与 is_you 等字段）
    const mentioned = mCtx?.state?.mention?.wasMentioned === true;
    const mentionsBot = detectMentionsBot(msg, this.appId, mentioned);
    // 被 @ 的成员 openid：踢人/禁言时用它定位，比昵称可靠。
    // ⚠️ @机器人 的标签里可能是机器人 openid 而不是 AppID，只按 appId 过滤会把它当目标，
    // 导致“@机器人 禁言 1 分钟 <openid>”去禁机器人。这里以 SDK 的 mentions 为准，
    // 把所有 is_you 的 id（openid / AppID）都加入排除集，再解析正文标签兜底。
    const botIds = new Set();
    if (this.appId) botIds.add(String(this.appId));
    const sdkMentionUids = [];
    if (Array.isArray(msg.mentions)) {
      for (const item of msg.mentions) {
        if (!item) continue;
        const ids = [item.id, item.openid, item.user_openid, item.userOpenid, item.uid]
          .filter(Boolean)
          .map(String);
        if (item.is_you === true) {
          for (const id of ids) botIds.add(id);
          continue;
        }
        for (const id of ids) sdkMentionUids.push(id);
      }
    }
    const mentionUids = [...new Set([
      ...sdkMentionUids,
      ...extractMentionUids(text, this.appId).filter((id) => !botIds.has(String(id))),
    ])];
    this.store.upsertMember(gid, uid, {
      countMessage: true,
      ...(msg.senderName ? { name: String(msg.senderName) } : {}),
    });
    this.store.upsertGroup(gid, {});
    this.maybeRefreshGroup(gid);
    this.maybeRefreshUser(gid, uid);

    const quiz = await handleQuizAnswer({
      gid, uid, name: msg.senderName || '', text, msgId: msg.messageId,
    }, { store: this.store, getClient: () => this.client, logger: this.logger, ai: this.ai });
    if (quiz.handled) return;

    try {
      await this.moderation.handleMessage({
        gid,
        uid,
        name: this.store.state.members[gid + '|' + uid]?.name || '',
        text,
        msgId: msg.messageId,
        hasImage,
        hasCard,
        images,
        mentionsBot,
        mentionUids,
      });
    } catch (error) {
      this.store.appendAudit({
        kind: 'system', action: 'message-error', groupId: gid, userId: uid,
        userName: msg.senderName || '',
        detail: `消息处理异常：${errorText(error)}`,
        ok: false, code: 'MESSAGE_ERROR', confidence: 1,
      });
      throw error;
    }
  }

  /** 原始事件：入群申请 / 新成员 / 机器人加群 */
  async onRawEvent(rawCtx) {
    const type = String(rawCtx?.eventType || '');
    const data = rawCtx?.data || {};
    if (type === 'GROUP_JOIN_REQUEST') {
      const r = await handleJoinRequest(data, { store: this.store, getClient: () => this.client, ai: this.ai });
      if (r.handled) this.logger.info?.(`[qqbot-guard] 入群申请：${r.decision} ${r.reason || ''}`);
      return;
    }
    if (type === 'GROUP_MEMBER_ADD') {
      const gid = String(data.group_openid || '');
      if (gid) {
        this.store.upsertGroup(gid, {});
        this.maybeRefreshGroup(gid);
      }
      await handleMemberAdd(data, {
        store: this.store,
        getClient: () => this.client,
        appId: this.appId,
        ai: this.ai,
      });
      return;
    }
    if (type === 'GROUP_ADD_ROBOT') {
      const gid = String(data.group_openid || '');
      if (gid) {
        this.store.upsertGroup(gid, {});
        await this.refreshGroupInfo(gid);
        this.store.appendAudit({
          kind: 'group', action: 'add', groupId: gid,
          detail: 'QQ 账号被加入群聊', confidence: 1,
        });
      }
      return;
    }
    if (type === 'GROUP_DEL_ROBOT') {
      const gid = String(data.group_openid || '');
      if (gid) {
        const name = this.store.state.groups[gid]?.name || '';
        this.store.removeGroup(gid);
        this.store.appendAudit({ kind: 'group', action: 'remove', groupId: gid, groupName: name, detail: 'QQ 账号被移出群聊', confidence: 1 });
      }
    }
  }

  maybeRefreshGroup(gid) {
    const ttl = Number(this.store.settings.groupInfoTtlMs || LIMITS.schedulerTickMs);
    const last = this.groupRefresh.get(gid) || 0;
    if (Date.now() - last < ttl) return;
    this.groupRefresh.set(gid, Date.now());
    if (this.groupRefresh.size > LIMITS.members) this.groupRefresh.clear();
    void this.refreshGroupInfo(gid);
  }

  async refreshGroupInfo(gid) {
    if (!this.client) return;
    const r = await this.client.getGroupInfo(gid);
    if (!r.ok) return;
    const name = String(r.data?.group_name || this.store.state.groups[gid]?.name || '');
    // OneBot v11 的 get_group_info 返回 member_count；官方 Bot 时代叫 group_member_num。
    // 只有取到正数才写回，避免把 0 写成 undefined 覆盖掉已知人数。
    const raw = r.data?.member_count ?? r.data?.group_member_num;
    const count = Number(raw);
    const patch = { name };
    if (Number.isFinite(count) && count > 0) patch.memberCount = count;
    this.store.upsertGroup(gid, patch);
  }

  maybeRefreshUser(gid, uid) {
    const member = this.store.state.members[gid + '|' + uid];
    if (member?.name) return;
    const last = this.userRefresh.get(uid) || 0;
    if (Date.now() - last < LIMITS.schedulerTickMs * 10) return;
    this.userRefresh.set(uid, Date.now());
    if (this.userRefresh.size > LIMITS.members) this.userRefresh.clear();
    void (async () => {
      if (!this.client) return;
      const r = await this.client.getUserInfo(uid);
      if (r.ok && r.data?.username) this.store.upsertMember(gid, uid, { name: String(r.data.username) });
    })();
  }

  snapshot() {
    return {
      configured: this.configured(),
      state: this.state,
      selfId: String(this.napcatClient?.selfId || ''),
      connectedAt: this.connectedAt ? new Date(this.connectedAt).toISOString() : '',
      startedAt: new Date(this.startedAt).toISOString(),
      lastError: this.lastError,
      degraded: this.degraded,
      extraIntent: this.usedExtraIntent,
      uptimeMs: Date.now() - this.startedAt,
      api: this.client?.stats() || null,
      backend: {
        childAlive: this.backendChildAlive(),
        childPid: this.backendChild?.pid || 0,
        wsUrl: this.activeWsUrl || '',
        stateMessage: this.backendStateMessage || '',
        connectError: this.lastConnectError || '',
        nextReconnectAt: this.nextReconnectAt ? new Date(this.nextReconnectAt).toISOString() : '',
        lastError: this.backendLastError || '',
        lastExit: this.backendLastExit,
        lastAt: this.backendLastAt ? new Date(this.backendLastAt).toISOString() : '',
        lastSource: this.backendLastSource || '',
      },
    };
  }

  dispose() {
    void this.stop();
    this.moderation.reset();
    try { this.store.flush(); } catch { /* ignore */ }
  }
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/**
 * 是否 @ 了机器人。
 *
 * 判定优先级：
 * 1. SDK mentionGate 的 ctx.state.mention.wasMentioned（权威，已适配平台事件变更）
 * 2. 事件类型 GROUP_AT_MESSAGE_CREATE（平台只在真正 @ 时下发）
 * 3. mentions[].is_you === true（官方语义：mentions 不含机器人自身，不能用 id 比较；
 *    也不能只看 bot=true，否则多机器人同群会一起响应）
 * 4. 正文标签 <@!appId> / <@appId> / <qqbot-at-user id="appId">
 */
export function detectMentionsBot(msg, appId, sdkMentioned = false) {
  if (sdkMentioned) return true;
  if (/GROUP_AT_MESSAGE_CREATE/u.test(String(msg?.rawEventType || ''))) return true;
  if (Array.isArray(msg?.mentions) && msg.mentions.some((m) => m?.is_you === true)) return true;
  const text = String(msg?.content || '');
  const id = String(appId || '');
  if (!id) return false;
  const safeId = escapeRegExp(id);
  if (new RegExp(`<@!?${safeId}>`, 'u').test(text)) return true;
  return new RegExp(`<qqbot-at-user[^>]*id=["']?${safeId}["']?`, 'iu').test(text);
}
