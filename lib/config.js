/** Cordis 配置 schema 与“面板设置”的合并 / 校验 / 兜底逻辑。 */
import Schema from '@deepseek-ai/schemastery';
import { DEFAULT_SETTINGS } from './defaults.js';
import { KEYWORD_LIMIT, normalizeKeywords, reviewWeeksOf } from './natural-keywords.js';

/**
 * dsh 宿主读取的最小配置。其余业务设置保存在插件自己的数据目录里，
 * 由 Web 面板读写（这样改规则不需要重新加载插件）。
 */
export const Config = Schema.object({
  settingsNs: Schema.string().default('qqbot-guard').description('设置命名空间（多实例隔离用）'),
  dataDir: Schema.string().default('').description('数据目录（留空则使用 DSH_HOME/qqbot-guard/<profile>/<ns>）'),
});

/** 深合并一层（对象递归，数组整体替换；与面板语义一致）。 */
export function mergeSettings(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch === undefined ? base : patch;
  if (!base || typeof base !== 'object' || Array.isArray(base)) base = {};
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const current = out[key];
    if (isPlain(value) && isPlain(current)) out[key] = mergeSettings(current, value);
    else out[key] = value;
  }
  return out;
}

function isPlain(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function str(v, fallback, maxLen = 2000) {
  if (typeof v !== 'string') return fallback;
  return v.slice(0, maxLen);
}

function bool(v, fallback) {
  return typeof v === 'boolean' ? v : fallback;
}

function int(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function num(v, fallback, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function strList(v, fallback, maxItems = 500, maxLen = 200) {
  if (!Array.isArray(v)) return fallback;
  const seen = new Set();
  const out = [];
  for (const raw of v) {
    if (typeof raw !== 'string') continue;
    const s = raw.trim().slice(0, maxLen);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function enumOf(v, fallback, allowed) {
  return allowed.includes(v) ? v : fallback;
}

/** 信任成员列表：[{uid, name, note}] */
function trustedList(v, fallback) {
  if (!Array.isArray(v)) return fallback;
  const seen = new Set();
  const out = [];
  for (const raw of v) {
    const item = isPlain(raw) ? raw : {};
    const uid = String(item.uid || '').trim().slice(0, 128);
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    out.push({
      uid,
      name: String(item.name || '').trim().slice(0, 100),
      note: String(item.note || '').trim().slice(0, 200),
    });
    if (out.length >= 500) break;
  }
  return out;
}

/** 入群答题题目：[{q, a}] */
function questionList(v, fallback) {
  if (!Array.isArray(v)) return fallback;
  const out = [];
  for (const raw of v) {
    const item = isPlain(raw) ? raw : {};
    const q = String(item.q || '').trim().slice(0, 500);
    const a = String(item.a || '').trim().slice(0, 200);
    if (!q || !a) continue;
    out.push({ q, a });
    if (out.length >= 50) break;
  }
  return out;
}

/** 协议端维度的字符串映射（如 wsUrlByBackend / startCommandByBackend） */
function textMap(input, template) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const key of Object.keys(template || {})) {
    out[key] = typeof src[key] === 'string' ? src[key].trim() : '';
  }
  return out;
}

/** 官方群 openid -> QQ 群号（只保留纯数字的 5-12 位群号） */
function groupMapOf(v, fallback) {
  if (!isPlain(v)) return fallback;
  const out = {};
  let count = 0;
  for (const [gid, qq] of Object.entries(v)) {
    const id = String(gid || '').trim().slice(0, 128);
    const num = String(qq ?? '').trim();
    if (!id || !/^\d{5,12}$/u.test(num)) continue;
    out[id] = num;
    count += 1;
    if (count >= 500) break;
  }
  return out;
}

/** 按群覆盖：只保留显式写了的字段，并按全局默认值归一化 */
function normalizeGroupOverride(raw) {
  const src = isPlain(raw) ? raw : {};
  const out = {};
  const modFull = normalizeSettings({ moderation: src.moderation }).value.moderation;
  if (isPlain(src.moderation)) {
    const picked = pickNormalized(src.moderation, modFull);
    if (Object.keys(picked).length) out.moderation = picked;
  }
  const joinFull = normalizeSettings({ join: src.join }).value.join;
  if (isPlain(src.join)) {
    const picked = pickNormalized(src.join, joinFull);
    if (Object.keys(picked).length) out.join = picked;
  }
  return out;
}

/** 只保留用户显式写了的字段（值已归一化），避免“设为默认值”被误判成继承 */
function pickNormalized(raw, full) {
  if (!isPlain(raw) || !isPlain(full)) return full;
  const out = {};
  for (const key of Object.keys(raw)) {
    if (full[key] === undefined) continue;
    out[key] = isPlain(raw[key]) && isPlain(full[key]) ? pickNormalized(raw[key], full[key]) : full[key];
  }
  return out;
}

function normalizeGroups(raw) {
  if (!isPlain(raw)) return {};
  const out = {};
  let count = 0;
  for (const [gid, value] of Object.entries(raw)) {
    const id = String(gid || '').trim().slice(0, 128);
    if (!id) continue;
    const normalized = normalizeGroupOverride(value);
    if (Object.keys(normalized).length) out[id] = normalized;
    count += 1;
    if (count >= 500) break;
  }
  return out;
}

/** 取某群生效的违规防护配置（全局 + 群覆盖） */
export function effectiveModeration(settings, gid) {
  const base = settings?.moderation || DEFAULT_SETTINGS.moderation;
  const override = gid && settings?.groups?.[gid]?.moderation;
  return override ? mergeSettings(base, override) : base;
}

/** 取某群生效的入群配置（全局 + 群覆盖） */
export function effectiveJoin(settings, gid) {
  const base = settings?.join || DEFAULT_SETTINGS.join;
  const override = gid && settings?.groups?.[gid]?.join;
  return override ? mergeSettings(base, override) : base;
}

/**
 * 推断协议端类型：显式填写优先；老配置没有 backend 时按 WS 端口推断。
 * Lagrange 正向 WS 默认 8081（8080 为反向 WS，仅作为历史配置兼容一并归入 Lagrange）。
 */
export function inferBackendId(raw, wsUrl, fallback) {
  const explicit = String(raw ?? '').trim().toLowerCase();
  if (['lagrange', 'napcat', 'llonebot', 'gocqhttp', 'custom'].includes(explicit)) return explicit;
  const port = (/:(\d+)(?:[/?]|$)/u.exec(String(wsUrl || '')) || [])[1] || '';
  if (port === '8081' || port === '8080') return 'lagrange';
  if (port === '3001') return 'napcat';
  if (port === '6700') return 'gocqhttp';
  return fallback;
}

/**
 * 用默认值作为模板，把任意输入校正成合法设置。
 * 非法字段不会让整个设置失效：会被替换为默认值，并收集到 errors 里返回给面板。
 * @param {unknown} input
 * @returns {{value: typeof DEFAULT_SETTINGS, errors: string[]}}
 */
export function normalizeSettings(input) {
  const errors = [];
  const src = isPlain(input) ? input : {};
  const d = DEFAULT_SETTINGS;
  const m = isPlain(src.moderation) ? src.moderation : {};
  const spam = isPlain(m.spam) ? m.spam : {};
  const esc = isPlain(m.escalation) ? m.escalation : {};
  const fuzzy = isPlain(m.fuzzy) ? m.fuzzy : {};
  const media = isPlain(m.media) ? m.media : {};
  const black = isPlain(m.blacklist) ? m.blacklist : {};
  const join = isPlain(src.join) ? src.join : {};
  const welcome = isPlain(join.welcome) ? join.welcome : {};
  const obs = isPlain(join.observation) ? join.observation : {};
  const quiz = isPlain(join.quiz) ? join.quiz : {};
  const cmd = isPlain(src.commands) ? src.commands : {};
  const nat = isPlain(src.natural) ? src.natural : {};
  const guest = isPlain(src.guest) ? src.guest : {};
  const panel = isPlain(src.panel) ? src.panel : {};
  const ai = isPlain(src.ai) ? src.ai : {};
  const aiMod = isPlain(ai.moderation) ? ai.moderation : {};
  const aiJoin = isPlain(ai.join) ? ai.join : {};
  const aiSchedule = isPlain(aiJoin.schedule) ? aiJoin.schedule : {};
  const aiVision = isPlain(ai.vision) ? ai.vision : {};
  const aiQuiz = isPlain(ai.quiz) ? ai.quiz : {};
  const ann = isPlain(src.announcements) ? src.announcements : {};
  const ui = isPlain(src.ui) ? src.ui : {};
  const napcat = isPlain(src.napcat) ? src.napcat : {};

  // 允许只填 127.0.0.1:3001，自动补 ws://；其它协议直接判无效
  let napcatWsUrl = str(napcat.wsUrl, d.napcat.wsUrl, 400).trim();
  if (napcatWsUrl && !/^wss?:\/\//iu.test(napcatWsUrl)) {
    napcatWsUrl = /^[a-z][a-z0-9+.-]*:\/\//iu.test(napcatWsUrl) ? '' : 'ws://' + napcatWsUrl.replace(/^\/+/u, '');
  }
  if (napcat.wsUrl !== undefined && String(napcat.wsUrl).trim() && !napcatWsUrl) {
    errors.push('napcat.wsUrl 必须是 ws:// 或 wss:// 地址');
  }

  // 协议端 WebUI：允许只填 127.0.0.1:6099，自动补 http://
  let napcatWebuiUrl = str(napcat.webuiUrl, d.napcat.webuiUrl, 400).trim();
  if (napcatWebuiUrl && !/^https?:\/\//iu.test(napcatWebuiUrl)) {
    napcatWebuiUrl = /^[a-z][a-z0-9+.-]*:\/\//iu.test(napcatWebuiUrl) ? '' : 'http://' + napcatWebuiUrl.replace(/^\/+/u, '');
  }
  if (napcatWebuiUrl && !/^https?:\/\//iu.test(napcatWebuiUrl)) {
    errors.push('napcat.webuiUrl 必须是 http:// 或 https:// 地址');
    napcatWebuiUrl = '';
  }

  // 协议端类型：显式填写优先；老配置没有 backend 时按 WS 端口推断
  const backendId = enumOf(inferBackendId(napcat.backend, napcatWsUrl, d.napcat.backend), d.napcat.backend, ['llonebot', 'napcat', 'gocqhttp', 'custom', 'lagrange']);
  // WebUI 地址不预设：留空即由插件实时读取协议端自己的 webui.json（端口 + 令牌），只有用户显式填写才覆盖

  const value = {
    language: enumOf(src.language, d.language || '', ['', 'zh-CN', 'en']),
    autoConnect: bool(src.autoConnect, d.autoConnect),
    watchJoinRequests: bool(src.watchJoinRequests, d.watchJoinRequests),
    groupInfoTtlMs: int(src.groupInfoTtlMs, d.groupInfoTtlMs, 60_000, 24 * 3600_000),
    moderation: {
      enabled: bool(m.enabled, d.moderation.enabled),
      action: enumOf(m.action, d.moderation.action, ['warn', 'mute', 'kick']),
      muteSeconds: int(m.muteSeconds, d.moderation.muteSeconds, 0, 30 * 24 * 3600),
      cooldownSec: int(m.cooldownSec, d.moderation.cooldownSec, 0, 24 * 3600),
      warnTemplate: str(m.warnTemplate, d.moderation.warnTemplate),
      keywords: strList(m.keywords, d.moderation.keywords),
      regexes: strList(m.regexes, d.moderation.regexes, 100, 500),
      detectLinks: bool(m.detectLinks, d.moderation.detectLinks),
      linkWhitelist: strList(m.linkWhitelist, d.moderation.linkWhitelist, 100, 100),
      spam: {
        enabled: bool(spam.enabled, d.moderation.spam.enabled),
        windowSec: int(spam.windowSec, d.moderation.spam.windowSec, 1, 600),
        maxMessages: int(spam.maxMessages, d.moderation.spam.maxMessages, 2, 100),
      },
      escalation: {
        enabled: bool(esc.enabled, d.moderation.escalation.enabled),
        violations: int(esc.violations, d.moderation.escalation.violations, 1, 100),
        windowHours: int(esc.windowHours, d.moderation.escalation.windowHours, 1, 720),
        action: enumOf(esc.action, d.moderation.escalation.action, ['warn', 'mute', 'kick']),
      },
      exemptGroups: strList(m.exemptGroups, d.moderation.exemptGroups, 500, 64),
      trustedUsers: trustedList(m.trustedUsers, d.moderation.trustedUsers),
      fuzzy: {
        enabled: bool(fuzzy.enabled, d.moderation.fuzzy.enabled),
        extras: strList(fuzzy.extras, d.moderation.fuzzy.extras, 200, 200),
      },
      media: {
        detectImages: bool(media.detectImages, d.moderation.media.detectImages),
        detectCards: bool(media.detectCards, d.moderation.media.detectCards),
        adKeywords: strList(media.adKeywords, d.moderation.media.adKeywords, 200, 50),
      },
      blacklist: {
        enabled: bool(black.enabled, d.moderation.blacklist.enabled),
        threshold: int(black.threshold, d.moderation.blacklist.threshold, 1, 100),
        windowDays: int(black.windowDays, d.moderation.blacklist.windowDays, 1, 365),
        addToGroupBlacklist: bool(black.addToGroupBlacklist, d.moderation.blacklist.addToGroupBlacklist),
      },
    },
    join: {
      autoApprove: bool(join.autoApprove, d.join.autoApprove),
      autoDeclineRisk: bool(join.autoDeclineRisk, d.join.autoDeclineRisk),
      approveKeywords: strList(join.approveKeywords, d.join.approveKeywords, 100, 100),
      declineKeywords: strList(join.declineKeywords, d.join.declineKeywords, 100, 100),
      rejectReason: str(join.rejectReason, d.join.rejectReason, 200).trim(),
      welcome: {
        enabled: bool(welcome.enabled, d.join.welcome.enabled),
        template: str(welcome.template, d.join.welcome.template),
        variants: strList(welcome.variants, d.join.welcome.variants, 20, 2000),
        seedSalt: str(welcome.seedSalt, d.join.welcome.seedSalt, 100),
      },
      observation: {
        enabled: bool(obs.enabled, d.join.observation.enabled),
        minutes: int(obs.minutes, d.join.observation.minutes, 0, 1440),
        action: enumOf(obs.action, d.join.observation.action, ['warn', 'mute', 'kick']),
        blockLinks: bool(obs.blockLinks, d.join.observation.blockLinks),
        blockImages: bool(obs.blockImages, d.join.observation.blockImages),
      },
      quiz: {
        enabled: bool(quiz.enabled, d.join.quiz.enabled),
        timeoutSec: int(quiz.timeoutSec, d.join.quiz.timeoutSec, 30, 3600),
        maxAttempts: int(quiz.maxAttempts, d.join.quiz.maxAttempts, 1, 20),
        action: enumOf(quiz.action, d.join.quiz.action, ['warn', 'mute', 'kick']),
        askBeforeWelcome: bool(quiz.askBeforeWelcome, d.join.quiz.askBeforeWelcome),
        questions: questionList(quiz.questions, d.join.quiz.questions),
      },
    },
    announcements: {
      enabled: bool(ann.enabled, d.announcements.enabled),
      defaultTargets: strList(ann.defaultTargets, d.announcements.defaultTargets, 500, 64),
    },
    commands: {
      enabled: bool(cmd.enabled, d.commands.enabled),
      naturalEnabled: bool(cmd.naturalEnabled, d.commands.naturalEnabled),
      followUpSec: int(cmd.followUpSec, d.commands.followUpSec, 0, 600),
      restartConfirmSec: int(cmd.restartConfirmSec, d.commands.restartConfirmSec, 0, 300),
      prefix: str(cmd.prefix, d.commands.prefix, 3) || '/',
      allowUsers: strList(cmd.allowUsers, d.commands.allowUsers, 500, 128),
      ruleText: str(cmd.ruleText, d.commands.ruleText, 2000),
    },
    natural: {
      aiFirst: bool(nat.aiFirst, d.natural.aiFirst),
      keywords: normalizeKeywords(nat.keywords ?? d.natural.keywords, int(nat.keywordLimit, d.natural.keywordLimit, 1, KEYWORD_LIMIT)),
      keywordLimit: int(nat.keywordLimit, d.natural.keywordLimit, 1, KEYWORD_LIMIT),
      reviewWeeks: reviewWeeksOf(nat),
      weeklyCommands: int(nat.weeklyCommands, d.natural.weeklyCommands, 1, 5000),
      notifyUid: str(nat.notifyUid, d.natural.notifyUid, 128).trim(),
    },
    guest: {
      enabled: bool(guest.enabled, d.guest.enabled),
      aiEnabled: bool(guest.aiEnabled, d.guest.aiEnabled),
      perMinute: int(guest.perMinute, d.guest.perMinute, 1, 120),
      cooldownSec: int(guest.cooldownSec, d.guest.cooldownSec, 0, 3600),
      maxInputChars: int(guest.maxInputChars, d.guest.maxInputChars, 20, 2000),
      replyMaxChars: int(guest.replyMaxChars, d.guest.replyMaxChars, 20, 1000),
      maxTokens: int(guest.maxTokens, d.guest.maxTokens, 16, 1000),
      timeoutMs: int(guest.timeoutMs, d.guest.timeoutMs, 1000, 30_000),
      abuseWindowHours: int(guest.abuseWindowHours, d.guest.abuseWindowHours, 1, 720),
      muteSeconds: int(guest.muteSeconds, d.guest.muteSeconds, 0, 86_400),
      emotionalMuteSeconds: int(guest.emotionalMuteSeconds, d.guest.emotionalMuteSeconds, 0, 86_400),
      emotionalMuteText: str(guest.emotionalMuteText, d.guest.emotionalMuteText, 300),
      persona: str(guest.persona, d.guest.persona, 500).trim(),
      stickers: strList(guest.stickers, d.guest.stickers, 500, 20),
      stickerChance: int(guest.stickerChance, d.guest.stickerChance, 0, 100),
      emojis: strList(guest.emojis, d.guest.emojis, 12, 20),
      guardKeywords: strList(guest.guardKeywords, d.guest.guardKeywords, 200, 50),
      warnText: str(guest.warnText, d.guest.warnText, 300),
      muteText: str(guest.muteText, d.guest.muteText, 300),
      disabledText: str(guest.disabledText, d.guest.disabledText, 300),
      aiOffText: str(guest.aiOffText, d.guest.aiOffText, 300),
      fallbackText: str(guest.fallbackText, d.guest.fallbackText, 200),
      limitText: str(guest.limitText, d.guest.limitText, 200),
    },
    napcat: {
      enabled: bool(napcat.enabled, d.napcat.enabled),
      /** 协议端类型（统一 OneBot v11）：llonebot（默认）/ napcat / gocqhttp / custom / lagrange */
      backend: backendId,
      /** 保活：定时探测登录态，假死/掉线自动重连并拉起协议端 */
      keepAlive: bool(napcat.keepAlive, d.napcat.keepAlive),
      /** 掉线后用协议端 WebUI 的快速登录静默重登（免扫码） */
      autoRelogin: bool(napcat.autoRelogin, d.napcat.autoRelogin),
      healthCheckMs: int(napcat.healthCheckMs, d.napcat.healthCheckMs, 15_000, 30 * 60_000),
      healthFailLimit: int(napcat.healthFailLimit, d.napcat.healthFailLimit, 1, 10),
      restartCooldownMs: int(napcat.restartCooldownMs, d.napcat.restartCooldownMs, 30_000, 3600_000),
      /** 每天最多自动拉起协议端次数（跨宿主重启累计），0 表示完全禁止自动拉起 */
      maxAutoStarts: int(napcat.maxAutoStarts, d.napcat.maxAutoStarts, 0, 20),
      /** 每个协议端各自的地址/启动命令：选谁就只连谁、只拉谁 */
      wsUrlByBackend: textMap(napcat.wsUrlByBackend, d.napcat.wsUrlByBackend),
      startCommandByBackend: textMap(napcat.startCommandByBackend, d.napcat.startCommandByBackend),
      wsUrl: napcatWsUrl,
      token: str(napcat.token, d.napcat.token, 500).trim(),
      autoDetect: bool(napcat.autoDetect, d.napcat.autoDetect),
      /** 完全手动模式：连接参数全部以手填为准，不做自动探测/纠正/联动 */
      manualMode: bool(napcat.manualMode, false),
      autoSync: bool(napcat.autoSync, d.napcat.autoSync),
      noCache: bool(napcat.noCache, d.napcat.noCache),
      cacheTtlMs: int(napcat.cacheTtlMs, d.napcat.cacheTtlMs, 0, 24 * 3600_000),
      timeoutMs: int(napcat.timeoutMs, d.napcat.timeoutMs, 1000, 15_000),
      /** 连不上时由插件自己拉起协议端（不需要用户先开 QQ） */
      autoStart: bool(napcat.autoStart, d.napcat.autoStart),
      /** 启动命令，例如：schtasks /run /TN "NapCat QQ Bot" 或 C:\NapCat\run-napcat.cmd */
      startCommand: str(napcat.startCommand, d.napcat.startCommand, 800).trim(),
      /** 协议端 WebUI 地址：面板用它读登录状态、扫码登录 */
      webuiUrl: napcatWebuiUrl,
      /** 协议端 WebUI 令牌；留空则按 startCommand 自动读 webui.json */
      webuiToken: str(napcat.webuiToken, d.napcat.webuiToken, 200).trim(),
      /** 完全手动模式下的手填参数：面板据此拼 wsUrl / webuiUrl 与启动命令，后端不做自动纠正 */
      wsHost: str(napcat.wsHost, d.napcat.wsHost, 200).trim(),
      wsPort: int(napcat.wsPort, d.napcat.wsPort, 0, 65_535),
      wsPath: str(napcat.wsPath, d.napcat.wsPath, 200).trim(),
      startArgs: str(napcat.startArgs, d.napcat.startArgs, 300).trim(),
      webuiHost: str(napcat.webuiHost, d.napcat.webuiHost, 200).trim(),
      webuiPort: int(napcat.webuiPort, d.napcat.webuiPort, 0, 65_535),
      groupMap: groupMapOf(napcat.groupMap, d.napcat.groupMap),
    },
    panel: {
      enabled: bool(panel.enabled, d.panel.enabled),
      host: str(panel.host, d.panel.host, 100).trim() || d.panel.host,
      port: int(panel.port, d.panel.port, 0, 65535),
      notifyName: str(panel.notifyName, d.panel.notifyName, 100).trim(),
      notifyOpenid: str(panel.notifyOpenid, d.panel.notifyOpenid, 128).trim(),
      trustProxy: bool(panel.trustProxy, d.panel.trustProxy),
    },
    ai: {
      master: bool(ai.master, d.ai.master),
      enabled: bool(ai.enabled, d.ai.enabled),
      provider: enumOf(ai.provider, d.ai.provider, ['dsh', 'openai']),
      baseUrl: str(ai.baseUrl, d.ai.baseUrl, 400).trim().replace(/\/+$/u, ''),
      apiKey: str(ai.apiKey, d.ai.apiKey, 500).trim(),
      model: str(ai.model, d.ai.model, 200).trim(),
      timeoutMs: int(ai.timeoutMs, d.ai.timeoutMs, 1000, 60_000),
      maxTokens: int(ai.maxTokens, d.ai.maxTokens, 32, 2000),
      minConfidence: num(ai.minConfidence, d.ai.minConfidence, 0, 1),
      vision: {
        enabled: bool(aiVision.enabled, d.ai.vision.enabled),
        maxImages: int(aiVision.maxImages, d.ai.vision.maxImages, 1, 5),
        maxBytes: int(aiVision.maxBytes, d.ai.vision.maxBytes, 64 * 1024, 8 * 1024 * 1024),
      },
      moderation: {
        enabled: bool(aiMod.enabled, d.ai.moderation.enabled),
        mode: enumOf(aiMod.mode, d.ai.moderation.mode, ['suggest', 'auto']),
        analyzeImages: bool(aiMod.analyzeImages, d.ai.moderation.analyzeImages),
        minChars: int(aiMod.minChars, d.ai.moderation.minChars, 1, 200),
        maxPerMinute: int(aiMod.maxPerMinute, d.ai.moderation.maxPerMinute, 1, 600),
      },
      join: {
        enabled: bool(aiJoin.enabled, d.ai.join.enabled),
        mode: enumOf(aiJoin.mode, d.ai.join.mode, ['suggest', 'auto']),
        schedule: {
          mode: enumOf(aiSchedule.mode, d.ai.join.schedule.mode, ['always', 'day', 'night', 'active']),
          dayStart: int(aiSchedule.dayStart, d.ai.join.schedule.dayStart, 0, 23),
          dayEnd: int(aiSchedule.dayEnd, d.ai.join.schedule.dayEnd, 1, 24),
          idleMinutes: int(aiSchedule.idleMinutes, d.ai.join.schedule.idleMinutes, 1, 1440),
        },
      },
      quiz: {
        enabled: bool(aiQuiz.enabled, d.ai.quiz.enabled),
        mode: enumOf(aiQuiz.mode, d.ai.quiz.mode, ['mixed', 'arithmetic', 'daily']),
        judge: bool(aiQuiz.judge, d.ai.quiz.judge),
        switchAfterFails: int(aiQuiz.switchAfterFails, d.ai.quiz.switchAfterFails, 1, 10),
        allowChange: bool(aiQuiz.allowChange, d.ai.quiz.allowChange),
        maxSwitches: int(aiQuiz.maxSwitches, d.ai.quiz.maxSwitches, 0, 10),
      },
    },
    groups: normalizeGroups(src.groups),
    ui: {
      notice: str(ui.notice, d.ui.notice, 1000),
    },
  };

  // 正则先编译一遍：坏正则会在这里被剔除，避免运行期反复抛错。
  const goodRegex = [];
  for (const pattern of value.moderation.regexes) {
    try {
      new RegExp(pattern, 'iu');
      goodRegex.push(pattern);
    } catch {
      errors.push(`正则无效，已忽略：${pattern}`);
    }
  }
  value.moderation.regexes = goodRegex;

  return { value, errors };
}

/** 读取配置时的安全兜底：任何异常都退回默认值。 */
export function safeNormalize(input) {
  try {
    const r = normalizeSettings(input);
    return r.value;
  } catch {
    return normalizeSettings({}).value;
  }
}
