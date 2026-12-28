import net from 'node:net';
import { getRosterForServer } from '../shared/nikke-roster.js';

export const SUPPORTED_PROVIDERS = ['zhipu', 'modelscope', 'siliconflow', 'qwen', 'gemini'];

const OFFICIAL_ENDPOINTS = {
  zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  modelscope: 'https://api-inference.modelscope.cn/v1/chat/completions',
  siliconflow: 'https://api.siliconflow.cn/v1/chat/completions',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};

const AUTH_ERROR_MESSAGE = 'API Key 无效或无权限，请检查 Key 配置。';

// 进程级按通道轮询游标（仅保存下标，绝不缓存/打印 Key）
const roundRobinCursor = new Map();

// 进程级全局并发信号量池（按 provider + limit 隔离）
const providerSemaphores = new Map();

// 主模型过载/不可用后的短期熔断冷却（仅对存在 fallbackModel 的默认生产请求生效）
const MODEL_FALLBACK_COOLDOWN_MS = 5 * 60 * 1000;
const modelFallbackCooldown = new Map();

function getModelCooldownKey(config) {
  return `${config?.provider || ''}:${config?.model || ''}`;
}

function isPrimaryModelCooledDown(config, fetchImpl) {
  if (fetchImpl !== globalThis.fetch) return false;
  if (!config?.fallbackModel || config.fallbackModel === config.model) return false;
  const key = getModelCooldownKey(config);
  const until = modelFallbackCooldown.get(key);
  if (!until) return false;
  if (Date.now() >= until) {
    modelFallbackCooldown.delete(key);
    return false;
  }
  return true;
}

function markPrimaryModelCooldown(config, fetchImpl) {
  if (fetchImpl !== globalThis.fetch) return;
  if (!config?.fallbackModel || config.fallbackModel === config.model) return;
  const key = getModelCooldownKey(config);
  if (modelFallbackCooldown.size >= 64) {
    const oldest = modelFallbackCooldown.keys().next().value;
    if (oldest !== undefined) modelFallbackCooldown.delete(oldest);
  }
  modelFallbackCooldown.set(key, Date.now() + MODEL_FALLBACK_COOLDOWN_MS);
}

/**
 * 轻量异步并发信号量（进程级全局闸门）。
 */
export function createSemaphore(maxConcurrency = 2) {
  const limit = Math.max(1, Number(maxConcurrency) || 1);
  let active = 0;
  let peakActive = 0;
  const queue = [];

  return {
    async acquire() {
      if (active < limit) {
        active += 1;
        if (active > peakActive) peakActive = active;
        return;
      }
      await new Promise((resolve) => queue.push(resolve));
      active += 1;
      if (active > peakActive) peakActive = active;
    },
    release() {
      active = Math.max(0, active - 1);
      const next = queue.shift();
      if (next) next();
    },
    async run(fn) {
      await this.acquire();
      try {
        return await fn();
      } finally {
        this.release();
      }
    },
    get stats() {
      return { active, queued: queue.length, limit, peakActive };
    },
  };
}

function getProviderSemaphore(provider, env = process.env) {
  let limit;
  if (provider === 'zhipu') {
    limit = Math.max(1, Number(env.ZHIPU_CONCURRENCY || 2));
  } else {
    limit = Math.max(1, Number(env.VISION_CONCURRENCY || 3));
  }
  const key = `${provider}:${limit}`;
  let sem = providerSemaphores.get(key);
  if (!sem) {
    sem = createSemaphore(limit);
    providerSemaphores.set(key, sem);
  }
  return sem;
}

/**
 * 解析逗号分隔的多 API Key 列表（自动去空白与空项）。
 */
export function parseApiKeys(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return [];
  return rawValue
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

/**
 * 按通道轮询分发单个 Key（单通道支持逗号分隔多 Key）。
 */
export function pickRoundRobinKey(provider, keys) {
  if (!Array.isArray(keys) || keys.length === 0) return '';
  if (keys.length === 1) return keys[0];
  const current = roundRobinCursor.get(provider) || 0;
  const selected = keys[current % keys.length];
  roundRobinCursor.set(provider, (current + 1) % 1_000_000);
  return selected;
}

export function getProviderDefinitions(env = process.env) {
  return {
    zhipu: {
      id: 'zhipu',
      label: '智谱 GLM-4V-Flash（免费直连）',
      free: true,
      envKeyName: 'ZHIPU_API_KEY',
      visionModel: (env.ZHIPU_VISION_MODEL || 'glm-4v-flash').trim(),
      highAccuracyVisionModel: (env.ZHIPU_HIGH_ACCURACY_MODEL || 'glm-4.6v-flash').trim(),
      textModel: (env.ZHIPU_TEXT_MODEL || 'glm-4-flash').trim(),
      baseUrl: (env.ZHIPU_BASE_URL || OFFICIAL_ENDPOINTS.zhipu).trim(),
    },
    modelscope: {
      id: 'modelscope',
      label: '魔搭社区 Qwen2.5-VL（免费直连）',
      free: true,
      envKeyName: 'MODELSCOPE_API_KEY',
      visionModel: (env.MODELSCOPE_VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct').trim(),
      highAccuracyVisionModel: (env.MODELSCOPE_VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct').trim(),
      textModel: (env.MODELSCOPE_TEXT_MODEL || 'Qwen/Qwen2.5-72B-Instruct').trim(),
      baseUrl: (env.MODELSCOPE_BASE_URL || OFFICIAL_ENDPOINTS.modelscope).trim(),
    },
    siliconflow: {
      id: 'siliconflow',
      label: '硅基流动 Qwen-VL（国内直连）',
      free: true,
      envKeyName: 'SILICONFLOW_API_KEY',
      visionModel: (env.SILICONFLOW_VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct').trim(),
      highAccuracyVisionModel: (env.SILICONFLOW_VISION_MODEL || 'Qwen/Qwen2.5-VL-7B-Instruct').trim(),
      textModel: (env.SILICONFLOW_TEXT_MODEL || 'Qwen/Qwen2.5-7B-Instruct').trim(),
      baseUrl: (env.SILICONFLOW_BASE_URL || OFFICIAL_ENDPOINTS.siliconflow).trim(),
    },
    qwen: {
      id: 'qwen',
      label: '阿里云通义千问 Qwen-VL',
      free: false,
      envKeyName: 'QWEN_API_KEY',
      visionModel: (env.QWEN_VISION_MODEL || 'qwen2.5-vl-7b-instruct').trim(),
      highAccuracyVisionModel: (env.QWEN_VISION_MODEL || 'qwen2.5-vl-7b-instruct').trim(),
      textModel: (env.QWEN_TEXT_MODEL || 'qwen-plus').trim(),
      baseUrl: (env.QWEN_BASE_URL || OFFICIAL_ENDPOINTS.qwen).trim(),
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini Flash',
      free: true,
      envKeyName: 'GEMINI_API_KEY',
      visionModel: (env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite').trim(),
      highAccuracyVisionModel: (env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite').trim(),
      textModel: (env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite').trim(),
      baseUrl: (env.GEMINI_BASE_URL || OFFICIAL_ENDPOINTS.gemini).trim(),
    },
  };
}

/**
 * 供 GET /api/health 使用的模型状态摘要（绝不返回任何 Key 值）。
 */
export function getProvidersStatus(env = process.env) {
  const defs = getProviderDefinitions(env);
  const providers = {};
  const configuredIds = [];

  for (const id of SUPPORTED_PROVIDERS) {
    const def = defs[id];
    const keys = parseApiKeys(env[def.envKeyName]);
    const configured = keys.length > 0;
    if (configured) configuredIds.push(id);
    providers[id] = {
      configured,
      keyCount: keys.length,
      model: def.visionModel,
      free: def.free,
      label: def.label,
    };
  }

  const preferred = (env.DEFAULT_VISION_PROVIDER || 'auto').trim().toLowerCase();
  let defaultProvider = 'zhipu';
  if (SUPPORTED_PROVIDERS.includes(preferred) && providers[preferred]?.configured) {
    defaultProvider = preferred;
  } else if (configuredIds.length > 0) {
    defaultProvider = configuredIds[0];
  }

  return {
    defaultProvider,
    providers,
    demoMode: configuredIds.length === 0,
  };
}

export function extractCustomHeaders(headers = {}) {
  const read = (name) => {
    const v = headers[name] ?? headers[name.toLowerCase()];
    return typeof v === 'string' ? v.trim() : '';
  };
  return {
    apiKey: read('x-custom-api-key'),
    provider: read('x-custom-provider').toLowerCase(),
    model: read('x-custom-model'),
    baseUrl: read('x-custom-base-url'),
  };
}

function isPrivateOrLoopbackIPv4(ip) {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedHostname(rawHostname) {
  const host = String(rawHostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  if (host.split('.').every((seg) => /^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(seg))) {
    const ipVer = net.isIP(host);
    if (ipVer === 0) return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return isPrivateOrLoopbackIPv4(host);
  }
  if (ipVersion === 6) {
    if (host === '::' || host === '::1' || host === '0:0:0:0:0:0:0:1') return true;
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true;
    const mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) return isPrivateOrLoopbackIPv4(mapped[1]);
    if (host.startsWith('::ffff:')) return true;
    return false;
  }

  return false;
}

/**
 * 严格校验客户端自定义 Base URL，防止 SSRF 访问本机/内网服务。
 * 默认忽略 x-custom-base-url；仅当 ALLOW_CUSTOM_BASE_URL=true 时放行且强制公网 HTTPS。
 */
export function resolveSafeBaseUrl(customBaseUrl, officialFallback, env = process.env) {
  const allowCustom = String(env.ALLOW_CUSTOM_BASE_URL || '').trim().toLowerCase() === 'true';
  if (!allowCustom || !customBaseUrl) {
    return officialFallback.replace(/\/+$/, '');
  }

  const trimmed = String(customBaseUrl).trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw Object.assign(new Error('自定义接口地址格式无效，仅允许公网 HTTPS 地址。'), {
      status: 400,
      code: 'INVALID_BASE_URL',
    });
  }

  if (parsed.protocol !== 'https:') {
    throw Object.assign(new Error('自定义接口地址必须使用 https:// 协议。'), {
      status: 400,
      code: 'INVALID_BASE_URL',
    });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('自定义接口地址不允许包含认证信息。'), {
      status: 400,
      code: 'INVALID_BASE_URL',
    });
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw Object.assign(new Error('自定义接口地址禁止指向本机或内网地址。'), {
      status: 400,
      code: 'SSRF_BLOCKED',
    });
  }

  return trimmed.replace(/\/+$/, '');
}

/**
 * 解析有序的可用通道候选列表（供 requestedProvider === 'auto' 时遇 429/持续失败自动降级备用通道）。
 */
export function resolveProviderCandidates({
  requestedProvider = 'auto',
  customHeaders = {},
  env = process.env,
  purpose = 'vision',
  accuracy = 'standard',
} = {}) {
  const defs = getProviderDefinitions(env);
  const reqProvider = String(requestedProvider || 'auto').trim().toLowerCase();
  const isHighAcc = String(accuracy || 'standard').trim().toLowerCase() === 'high';
  const custom = extractCustomHeaders(customHeaders);

  const selectVisionModel = (def, explicitModel = '') => {
    if (explicitModel) {
      return { model: explicitModel, fallbackModel: null };
    }
    if (isHighAcc && def.id === 'zhipu' && def.highAccuracyVisionModel) {
      return {
        model: def.highAccuracyVisionModel,
        fallbackModel:
          def.highAccuracyVisionModel !== def.visionModel ? def.visionModel : null,
      };
    }
    return { model: def.visionModel, fallbackModel: null };
  };

  if (custom.apiKey) {
    const customKeys = parseApiKeys(custom.apiKey);
    if (customKeys.length === 0) return [];
    const chosenProvider = SUPPORTED_PROVIDERS.includes(custom.provider)
      ? custom.provider
      : SUPPORTED_PROVIDERS.includes(reqProvider)
        ? reqProvider
        : 'zhipu';
    const def = defs[chosenProvider];
    const baseUrl = resolveSafeBaseUrl(custom.baseUrl, def.baseUrl, env);
    if (purpose === 'vision') {
      const { model, fallbackModel } = selectVisionModel(def, custom.model);
      return [
        {
          provider: chosenProvider,
          apiKey: pickRoundRobinKey(`custom:${chosenProvider}`, customKeys),
          apiKeys: customKeys,
          model,
          fallbackModel,
          baseUrl,
          source: 'custom',
        },
      ];
    }
    const textModel =
      custom.model && !/4v|vl|4\.6v/i.test(custom.model) ? custom.model : def.textModel;
    return [
      {
        provider: chosenProvider,
        apiKey: pickRoundRobinKey(`custom:${chosenProvider}`, customKeys),
        apiKeys: customKeys,
        model: textModel,
        fallbackModel: null,
        baseUrl,
        source: 'custom',
      },
    ];
  }

  const pickById = (id) => {
    const def = defs[id];
    if (!def) return null;
    const keys = parseApiKeys(env[def.envKeyName]);
    if (keys.length === 0) return null;
    const apiKey = pickRoundRobinKey(id, keys);
    if (purpose === 'vision') {
      const { model, fallbackModel } = selectVisionModel(def, '');
      return {
        provider: id,
        apiKey,
        apiKeys: keys,
        model,
        fallbackModel,
        baseUrl: def.baseUrl.replace(/\/+$/, ''),
        source: 'env',
      };
    }
    return {
      provider: id,
      apiKey,
      apiKeys: keys,
      model: def.textModel,
      fallbackModel: null,
      baseUrl: def.baseUrl.replace(/\/+$/, ''),
      source: 'env',
    };
  };

  if (SUPPORTED_PROVIDERS.includes(reqProvider)) {
    const exact = pickById(reqProvider);
    return exact ? [exact] : [];
  }

  const status = getProvidersStatus(env);
  const ordered = [
    status.defaultProvider,
    ...SUPPORTED_PROVIDERS.filter((p) => p !== status.defaultProvider),
  ];

  const candidates = [];
  for (const id of ordered) {
    const cfg = pickById(id);
    if (cfg) candidates.push(cfg);
  }
  return candidates;
}

/**
 * 解析当前请求首选的单个视觉或文本模型配置。
 */
export function resolveProviderConfig(options = {}) {
  const candidates = resolveProviderCandidates(options);
  return candidates[0] || null;
}

/**
 * 构造紧凑高精度识图 Prompt：
 * - 适配 glm-4v-flash 的 1024 output token 硬上限：要求单行紧凑 JSON 且省略 null/0/false 字段，单卡仅 ~20 tokens（单片可稳装 30+ 角色不截断）；
 * - 不灌入上百名全量名单，避免轻量视觉模型照抄白名单产生幻觉并显著降低首字延迟（名称消歧与纠错由本地 name-matcher 权威完成）。
 */
export function buildVisionPrompt(server = 'cn', _options = {}) {
  const serverTitle = server === 'global' ? '国际服（NIKKE）' : '国服（胜利女神：新的希望）';

  return [
    `识别这张《胜利女神：妮姬》${serverTitle}角色列表截图中真实出现的每一位妮姬卡片。`,
    '严禁猜测或编造未在图中出现的角色；若图中没有任何角色卡片，直接输出 []。',
    '输出要求：仅输出单行紧凑 JSON 数组，禁止换行缩进、禁止 Markdown 代码块、禁止任何解释文字。',
    '示例：[{"rawName":"红莲：暗影","burst":3,"element":"wind","weapon":"RL","limitBreak":3,"core":2,"hasTreasure":true}]',
    '字段规范（看不清或无该标识的字段直接省略不写，绝不输出 null、0 或 false）：',
    '- rawName：卡片底部文字原样抄录（被截断也如实抄录）；',
    '- burst：左上角爆裂阶段 1/2/3；',
    '- element：fire/water/wind/electric/iron；',
    '- weapon：AR/SMG/SG/SR/RL/MG；',
    '- limitBreak：可见突破星级 1~3 或总档位 4~10；core：可见核心强化 1~7；',
    '- hasTreasure：仅在明确看到珍藏品星标时输出 true。',
    '请从上到下、从左到右逐个输出图中所有完整或半截角色卡，不要遗漏底部行；同名异格请尽量提取 burst/element/weapon 以便区分。',
  ].join('\n');
}

/**
 * 为轻量 9B 视觉模型（glm-4v-flash）构造极简高召回纯名称 OCR Prompt：
 * 专注逐格抄录每张妮姬卡片底部的真实文字，不让小模型瞎猜 14px 小角标，避免 JSON 变形、1024 截断与角标冲突误杀。
 */
function buildLiteVisionPrompt(server = 'cn') {
  const serverTitle = server === 'global' ? '国际服（NIKKE，常见繁体中文或英文名）' : '国服（胜利女神：新的希望）';
  return [
    `请逐行（从上到下、从左到右）抄录这张《胜利女神：妮姬》${serverTitle}角色列表截图中，每一张妮姬头像卡片底部显示的角色名称文字。`,
    '重要要求：',
    '1. 忽略顶部导航栏、筛选/排序按钮、战力数字和等级数字，只抄录每张角色卡片下方的名字（即使名字被截断或带冒号副标题，也原样抄录）。',
    '2. 仅输出一个单行 JSON 字符串数组，不要换行、不要解释、不要 Markdown 代码块。示例：["拉毗：小红帽","红莲：暗影","皇冠","灰姑娘"]',
    '3. 若图片中没有任何角色卡片，严格输出 []。严禁编造图中没有的角色。',
  ].join('\n');
}

function isLiteVisionModel(config) {
  return config?.provider === 'zhipu' && /^glm-4v-flash$/i.test(String(config?.model || '').trim());
}

function normalizeBurstField(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val === 1 || val === 2 || val === 3) return val;
  const s = String(val).trim().toUpperCase();
  if (s === '1' || s === 'I' || s === 'B1' || s === 'Ⅰ') return 1;
  if (s === '2' || s === 'II' || s === 'B2' || s === 'Ⅱ') return 2;
  if (s === '3' || s === 'III' || s === 'B3' || s === 'Ⅲ') return 3;
  return null;
}

function normalizeElementField(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim().toLowerCase();
  if (['fire', '燃烧', '火', '燃', '灼热'].includes(s)) return 'fire';
  if (['water', '水冷', '水', '冰'].includes(s)) return 'water';
  if (['wind', '风压', '风'].includes(s)) return 'wind';
  if (['electric', '电击', '电', '雷'].includes(s)) return 'electric';
  if (['iron', '铁甲', '铁', '钢'].includes(s)) return 'iron';
  return null;
}

function normalizeWeaponField(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim().toUpperCase();
  if (['AR', 'SMG', 'SG', 'SR', 'RL', 'MG'].includes(s)) return s;
  if (s === '步枪' || s === '突击步枪') return 'AR';
  if (s === '冲锋枪') return 'SMG';
  if (s === '霰弹枪') return 'SG';
  if (s === '狙击步枪' || s === '狙击枪') return 'SR';
  if (s === '发射器' || s === '火箭筒') return 'RL';
  if (s === '机枪') return 'MG';
  return null;
}

function parseDirectLimitBreak(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const r = Math.round(val);
    return r >= 0 && r <= 10 ? r : null;
  }
  const s = String(val).trim().toUpperCase();
  if (s === '满核' || s === 'MAX' || s === 'CORE+7' || s === '+7') return 10;
  if (s === 'MLB' || s === '满破') return 3;
  const coreMatch = s.match(/(?:CORE|\+|核\s*\+?)\s*([1-7])/i);
  if (coreMatch) return 3 + Number(coreMatch[1]);
  const n = Number(s.replace(/[^\d.-]/g, ''));
  if (Number.isFinite(n)) {
    const r = Math.round(n);
    return r >= 0 && r <= 10 ? r : null;
  }
  return null;
}

function parseSeparateCore(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const r = Math.round(val);
    if (r >= 1 && r <= 7) return 3 + r;
    if (r === 0) return 0;
    return null;
  }
  const s = String(val).trim().toUpperCase();
  if (s === 'MAX' || s === '满核') return 10;
  const coreMatch = s.match(/(?:CORE|\+|核\s*\+?)?\s*([0-7])/i);
  if (coreMatch) {
    const c = Number(coreMatch[1]);
    return c >= 1 ? 3 + c : 0;
  }
  return null;
}

function resolveCombinedLimitBreak(item) {
  const directLb = parseDirectLimitBreak(item.limitBreak ?? item.lb ?? item.stars);
  const separateCoreLb = parseSeparateCore(item.core);

  if (separateCoreLb !== null && separateCoreLb >= 4) {
    return directLb !== null ? Math.max(directLb, separateCoreLb) : separateCoreLb;
  }
  if (directLb !== null) return directLb;
  if (separateCoreLb === 0) return 0;
  return null;
}

function normalizeHasTreasureField(val) {
  if (typeof val === 'boolean') return val;
  if (val === 'true' || val === '1' || val === 1) return true;
  if (val === 'false' || val === '0' || val === 0) return false;
  return null;
}

function normalizeExtractedItem(item) {
  if (typeof item === 'string') {
    const rawName = item.trim();
    return rawName
      ? {
          rawName,
          burst: null,
          element: null,
          weapon: null,
          level: null,
          limitBreak: null,
          hasTreasure: null,
        }
      : null;
  }
  if (!item || typeof item !== 'object') return null;

  const rawName = String(
    item.rawName ?? item.n ?? item.name ?? item.nikke ?? item.character ?? item.nameCn ?? '',
  ).trim();
  if (!rawName) return null;

  const parseLevel = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(String(val).replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  };

  return {
    rawName,
    burst: normalizeBurstField(item.burst ?? item.b ?? item.burstStage),
    element: normalizeElementField(item.element ?? item.e ?? item.code),
    weapon: normalizeWeaponField(item.weapon ?? item.w),
    level: parseLevel(item.level ?? item.lv),
    limitBreak: resolveCombinedLimitBreak(item),
    hasTreasure: normalizeHasTreasureField(item.hasTreasure ?? item.t ?? item.treasure ?? item.favoriteItem),
  };
}

/**
 * 健壮的 JSON 提取器（带 parseValid 语义）：
 * - 合法 JSON 空数组 [] -> { items: [], parseValid: true }
 * - 合法 JSON 角色数组/包裹对象 -> { items: [...], parseValid: true }
 * - 截断残缺文本恢复 -> { items: [...], parseValid: false }
 * - 空响应/拒答/非合法 JSON -> { items: [], parseValid: false }
 */
export function extractNikkeJsonDetailed(text) {
  if (!text || typeof text !== 'string' || !text.trim()) {
    return { items: [], parseValid: false };
  }

  const candidates = [];
  const trimmed = text.trim();

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match;
  while ((match = fenceRegex.exec(trimmed)) !== null) {
    if (match[1]) candidates.push(match[1].trim());
  }

  candidates.push(trimmed);

  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(trimmed.slice(firstBracket, lastBracket + 1));
  }

  for (const candidate of candidates) {
    for (const attemptText of [candidate, candidate.replace(/,\s*([\]}])/g, '$1')]) {
      try {
        const parsed = JSON.parse(attemptText);
        if (Array.isArray(parsed)) {
          const items = parsed.map(normalizeExtractedItem).filter(Boolean);
          if (parsed.length > 0 && items.length === 0) {
            return { items: [], parseValid: false };
          }
          return { items, parseValid: true };
        }
        if (parsed && typeof parsed === 'object') {
          const nested =
            parsed.items || parsed.characters || parsed.nikkes || parsed.results || parsed.data;
          if (Array.isArray(nested)) {
            const items = nested.map(normalizeExtractedItem).filter(Boolean);
            if (nested.length > 0 && items.length === 0) {
              return { items: [], parseValid: false };
            }
            return { items, parseValid: true };
          }
          const single = normalizeExtractedItem(parsed);
          if (single) return { items: [single], parseValid: true };
        }
      } catch {
        // 继续尝试下一个候选或残缺提取
      }
    }
  }

  const recovered = [];
  const objRegex = /\{[^{}]*"(?:rawName|n|name|nikke|character|nameCn)"[^{}]*\}/g;
  let objMatch;
  while ((objMatch = objRegex.exec(trimmed)) !== null) {
    try {
      const parsed = JSON.parse(objMatch[0]);
      const normalized = normalizeExtractedItem(parsed);
      if (normalized) recovered.push(normalized);
    } catch {
      // 忽略损坏片段
    }
  }
  // 截断的纯字符串数组恢复（例如 ["皇冠","红莲：暗影","未完）
  if (recovered.length === 0 && firstBracket !== -1) {
    const afterBracket = trimmed.slice(firstBracket);
    if (/^\[\s*"/.test(afterBracket)) {
      const strRegex = /"([^"\\\r\n]{1,40})"/g;
      let sm;
      while ((sm = strRegex.exec(afterBracket)) !== null) {
        const normalized = normalizeExtractedItem(sm[1]);
        if (normalized) recovered.push(normalized);
      }
    }
  }
  return { items: recovered, parseValid: false };
}

/**
 * 兼容旧导出的数组版 JSON 提取器。
 */
export function extractNikkeJsonFromText(text) {
  return extractNikkeJsonDetailed(text).items;
}

function sanitizeErrorMessage(message) {
  return String(message || '模型接口调用失败')
    .replace(/key=[^&\s"']+/gi, 'key=***')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
}

function isRetryableError(err) {
  if (!err) return false;
  if (err.code === 'VISION_TIMEOUT' || err.name === 'AbortError' || err.name === 'TimeoutError') {
    return true;
  }
  if (err.status === 429 || (err.status >= 500 && err.status < 600)) return true;
  if (!err.status) return true;
  return false;
}

function shouldFallbackModel(err, config) {
  if (!config?.fallbackModel || config.fallbackModel === config.model) return false;
  if (!err) return false;
  if (err.code === 'INVALID_API_KEY' || err.status === 401 || err.status === 403) return false;
  if (err.status === 400 || err.status === 404 || err.status === 429 || err.status >= 500) return true;
  return /model|模型|不存在|not found|unsupported|invalid/i.test(String(err.message || ''));
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(
  buildRequest,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = 45000,
    maxRetries = 1,
    retryBaseMs = 800,
    retry429DelaysMs = [1200, 2500],
  } = {},
) {
  let lastError;
  const maxAttempts = Math.max(maxRetries, retry429DelaysMs.length);
  for (let attempt = 0; attempt <= maxAttempts; attempt += 1) {
    const { url, init } = buildRequest(attempt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('REQUEST_TIMEOUT')), timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();

    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });

      const rawText = await response.text();
      let payload = null;
      try {
        payload = rawText ? JSON.parse(rawText) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw Object.assign(new Error(AUTH_ERROR_MESSAGE), {
            status: response.status,
            code: 'INVALID_API_KEY',
          });
        }
        const apiMsg =
          payload?.error?.message ||
          payload?.message ||
          rawText.slice(0, 200) ||
          `HTTP ${response.status}`;
        throw Object.assign(new Error(sanitizeErrorMessage(apiMsg)), {
          status: response.status,
          code: response.status === 429 ? 'VISION_RATE_LIMITED' : 'VISION_UPSTREAM_ERROR',
        });
      }

      return payload;
    } catch (err) {
      const isTimeout =
        controller.signal.aborted || err?.name === 'AbortError' || err?.name === 'TimeoutError';
      const wrapped = isTimeout
        ? Object.assign(new Error('视觉模型请求超时，请稍后重试或减少单次上传张数。'), {
            status: 504,
            code: 'VISION_TIMEOUT',
            name: 'AbortError',
          })
        : err?.code === 'INVALID_API_KEY'
          ? Object.assign(new Error(AUTH_ERROR_MESSAGE), {
              status: err.status || 401,
              code: 'INVALID_API_KEY',
            })
          : Object.assign(new Error(sanitizeErrorMessage(err?.message)), {
              status: err?.status,
              code: err?.code || 'VISION_NETWORK_ERROR',
              name: err?.name,
            });
      lastError = wrapped;

      const is429 = wrapped.status === 429;
      const allowedRetries = is429 ? retry429DelaysMs.length : maxRetries;
      if (attempt < allowedRetries && isRetryableError(wrapped)) {
        const backoffMs = is429
          ? retry429DelaysMs[attempt] ?? retryBaseMs * Math.pow(2, attempt)
          : Math.max(0, retryBaseMs) * Math.pow(2, attempt);
        if (backoffMs > 0) await sleep(backoffMs);
        continue;
      }
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

function extractOpenAiContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('\n');
  }
  return null;
}

function extractGeminiContent(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  return parts.map((p) => p?.text || '').join('\n');
}

function resolveOpenAiEndpoint(baseUrl) {
  const trimmed = String(baseUrl || '').replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

function pickSliceApiKey(config) {
  if (Array.isArray(config.apiKeys) && config.apiKeys.length > 1) {
    return pickRoundRobinKey(`${config.source || 'env'}:${config.provider}`, config.apiKeys);
  }
  return config.apiKey;
}

async function invokeVisionOnce({
  slice,
  prompt,
  config,
  fetchImpl,
  timeoutMs,
  retryBaseMs,
  retry429DelaysMs,
}) {
  const dataUri = `data:${slice.mimeType};base64,${slice.base64}`;

  if (config.provider === 'gemini') {
    const endpoint = config.baseUrl.includes(':generateContent')
      ? config.baseUrl
      : `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;

    const bodyJson = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: slice.mimeType,
                data: slice.base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
      },
    });

    const payload = await fetchJsonWithRetry(
      () => {
        const activeKey = pickSliceApiKey(config);
        return {
          url: `${endpoint}${endpoint.includes('?') ? '&' : '?'}key=${encodeURIComponent(activeKey)}`,
          init: {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyJson,
          },
        };
      },
      { fetchImpl, timeoutMs, maxRetries: 1, retryBaseMs, retry429DelaysMs },
    );

    const text = extractGeminiContent(payload);
    if (text === null) {
      throw Object.assign(new Error('视觉模型返回空响应或缺失内容字段'), {
        status: 502,
        code: 'VISION_INVALID_RESPONSE',
      });
    }
    const parsed = extractNikkeJsonDetailed(text);
    if (!parsed.parseValid && parsed.items.length === 0) {
      throw Object.assign(new Error('视觉模型未返回合法 JSON 角色列表'), {
        status: 502,
        code: 'VISION_INVALID_RESPONSE',
      });
    }
    return parsed;
  }

  if (SUPPORTED_PROVIDERS.includes(config.provider)) {
    const endpoint = resolveOpenAiEndpoint(config.baseUrl);
    const maxTokens =
      config.provider === 'zhipu' && /4v-flash/i.test(String(config.model || '')) ? 1024 : 2048;
    const bodyJson = JSON.stringify({
      model: config.model,
      temperature: 0.1,
      max_tokens: maxTokens,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: { url: dataUri },
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
        },
      ],
    });

    const payload = await fetchJsonWithRetry(
      () => {
        const activeKey = pickSliceApiKey(config);
        return {
          url: endpoint,
          init: {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeKey}`,
            },
            body: bodyJson,
          },
        };
      },
      { fetchImpl, timeoutMs, maxRetries: 1, retryBaseMs, retry429DelaysMs },
    );

    const text = extractOpenAiContent(payload);
    if (text === null) {
      throw Object.assign(new Error('视觉模型返回空响应或缺失内容字段'), {
        status: 502,
        code: 'VISION_INVALID_RESPONSE',
      });
    }
    const parsed = extractNikkeJsonDetailed(text);
    if (!parsed.parseValid && parsed.items.length === 0) {
      throw Object.assign(new Error('视觉模型未返回合法 JSON 角色列表'), {
        status: 502,
        code: 'VISION_INVALID_RESPONSE',
      });
    }
    return parsed;
  }

  throw Object.assign(new Error(`不支持的视觉模型通道：${config.provider}`), {
    status: 400,
    code: 'UNSUPPORTED_PROVIDER',
  });
}

async function invokeVisionWithInvalidRetry({
  slice,
  prompt,
  config,
  fetchImpl,
  timeoutMs,
  retryBaseMs,
  retry429DelaysMs,
}) {
  try {
    return await invokeVisionOnce({
      slice,
      prompt,
      config,
      fetchImpl,
      timeoutMs,
      retryBaseMs,
      retry429DelaysMs,
    });
  } catch (err) {
    // 顶部切片偶发返回非 JSON 文本时自动补重试 1 次（仅对真实默认网络或可恢复格式异常）
    if (err?.code === 'VISION_INVALID_RESPONSE' && fetchImpl === globalThis.fetch) {
      return invokeVisionOnce({
        slice,
        prompt,
        config,
        fetchImpl,
        timeoutMs,
        retryBaseMs,
        retry429DelaysMs,
      });
    }
    throw err;
  }
}

async function callSingleSliceVision({
  slice,
  prompt,
  litePrompt = null,
  config,
  env,
  semaphore,
  fetchImpl,
  timeoutMs,
  retryBaseMs,
  retry429DelaysMs,
}) {
  const gate = semaphore || getProviderSemaphore(config.provider, env);
  const pickPrompt = (cfg) => (litePrompt && isLiteVisionModel(cfg) ? litePrompt : prompt);

  return gate.run(async () => {
    const hasFallback = Boolean(config?.fallbackModel && config.fallbackModel !== config.model);
    // 若高精度主模型近期刚返回过载/不可用，5 分钟内直接走备用模型避免每切片白等
    if (hasFallback && isPrimaryModelCooledDown(config, fetchImpl)) {
      const fallbackCfg = { ...config, model: config.fallbackModel, fallbackModel: null };
      const { items, parseValid } = await invokeVisionWithInvalidRetry({
        slice,
        prompt: pickPrompt(fallbackCfg),
        config: fallbackCfg,
        fetchImpl,
        timeoutMs,
        retryBaseMs,
        retry429DelaysMs,
      });
      return {
        items,
        parseValid,
        usedModel: fallbackCfg.model,
        usedProvider: fallbackCfg.provider,
      };
    }

    try {
      const { items, parseValid } = await invokeVisionWithInvalidRetry({
        slice,
        prompt: pickPrompt(config),
        config,
        fetchImpl,
        timeoutMs,
        retryBaseMs,
        // 有备用模型时遇到 429 不在过载主模型上苦等重试，立刻快速切换至备用模型
        retry429DelaysMs: hasFallback ? [] : retry429DelaysMs,
      });
      return { items, parseValid, usedModel: config.model, usedProvider: config.provider };
    } catch (err) {
      if (shouldFallbackModel(err, config)) {
        if (err.status === 429 || err.status >= 500 || err.status === 404) {
          markPrimaryModelCooldown(config, fetchImpl);
        }
        const fallbackCfg = { ...config, model: config.fallbackModel, fallbackModel: null };
        const { items, parseValid } = await invokeVisionWithInvalidRetry({
          slice,
          prompt: pickPrompt(fallbackCfg),
          config: fallbackCfg,
          fetchImpl,
          timeoutMs,
          retryBaseMs,
          retry429DelaysMs,
        });
        return {
          items,
          parseValid,
          usedModel: fallbackCfg.model,
          usedProvider: fallbackCfg.provider,
        };
      }
      throw err;
    }
  });
}

async function runWithConcurrency(items, concurrency, worker) {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  const results = new Array(items.length);
  let cursor = 0;

  const workers = Array.from({ length: limit }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  });

  await Promise.all(workers);
  return results;
}

function summarizeSliceOutcomes(slices, outcomes) {
  const rawItems = [];
  const sliceWarnings = [];
  const bySourceIndex = new Map();
  let failedSlices = 0;
  let succeededCount = 0;
  const errors = [];

  for (let idx = 0; idx < slices.length; idx += 1) {
    const slice = slices[idx];
    const outcome = outcomes[idx];
    const srcIdx = slice?.sourceIndex ?? 0;
    const displayImgNo = (slice?.originalIndex ?? srcIdx) + 1;

    if (!bySourceIndex.has(srcIdx)) {
      bySourceIndex.set(srcIdx, {
        rawItems: [],
        sliceCount: 0,
        failedSlices: 0,
        parseValid: true,
        sliceWarnings: [],
        providers: new Set(),
        models: new Set(),
      });
    }
    const bucket = bySourceIndex.get(srcIdx);
    bucket.sliceCount += 1;

    if (outcome?.ok) {
      succeededCount += 1;
      rawItems.push(...outcome.items);
      bucket.rawItems.push(...outcome.items);
      if (!outcome.parseValid) bucket.parseValid = false;
      if (outcome.usedProvider) bucket.providers.add(outcome.usedProvider);
      if (outcome.usedModel) bucket.models.add(outcome.usedModel);
    } else {
      failedSlices += 1;
      bucket.failedSlices += 1;
      bucket.parseValid = false;
      const err = outcome?.error || new Error('切片识别失败');
      errors.push(err);
      const segNo = (slice?.sliceIndex ?? idx) + 1;
      const totalSeg = slice?.totalSlices ?? 1;
      const reason =
        err?.code === 'INVALID_API_KEY'
          ? AUTH_ERROR_MESSAGE
          : sanitizeErrorMessage(err?.message);
      const warning = `第 ${displayImgNo} 张截图（切片 ${segNo}/${totalSeg}）识别失败：${reason}`;
      sliceWarnings.push(warning);
      bucket.sliceWarnings.push(warning);
    }
  }

  return { rawItems, failedSlices, succeededCount, sliceWarnings, bySourceIndex, errors };
}

/**
 * 对多个切片执行并发识图（受进程级全局并发信号量控流、支持 429 指数退避、多 Key 重试切换与模型自动回退）。
 */
export async function recognizeSlices({
  slices,
  server = 'cn',
  config,
  env = process.env,
  semaphore = null,
  rosterOverride = null,
  fetchImpl = globalThis.fetch,
  concurrency = 3,
  timeoutMs = 45000,
  retryBaseMs = 800,
  retry429DelaysMs = [1200, 2500],
}) {
  const prompt = buildVisionPrompt(server, { rosterOverride });
  const litePrompt = buildLiteVisionPrompt(server);
  let effectiveModel = config.model;

  const outcomes = await runWithConcurrency(slices, concurrency, async (slice) => {
    try {
      const res = await callSingleSliceVision({
        slice,
        prompt,
        litePrompt,
        config,
        env,
        semaphore,
        fetchImpl,
        timeoutMs,
        retryBaseMs,
        retry429DelaysMs,
      });
      if (res.usedModel) effectiveModel = res.usedModel;
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, items: [], parseValid: false, error: err };
    }
  });

  const summary = summarizeSliceOutcomes(slices, outcomes);

  if (summary.succeededCount === 0 && summary.errors.length > 0) {
    const first = summary.errors[0];
    if (first.code === 'INVALID_API_KEY' || first.status === 401 || first.status === 403) {
      throw Object.assign(new Error(AUTH_ERROR_MESSAGE), {
        status: first.status === 403 ? 403 : 401,
        code: 'INVALID_API_KEY',
      });
    }
    throw Object.assign(
      new Error(`视觉模型识图失败：${sanitizeErrorMessage(first.message)}`),
      {
        status: first.status === 504 ? 504 : first.status === 429 ? 429 : 502,
        code: first.code || 'VISION_API_ERROR',
      },
    );
  }

  return {
    rawItems: summary.rawItems,
    failedSlices: summary.failedSlices,
    sliceWarnings: summary.sliceWarnings,
    effectiveModel,
    bySourceIndex: summary.bySourceIndex,
  };
}

/**
 * 带多通道自动降级与「部分 429 切片子集补救」的并发识图入口：
 * - auto 模式下，保留主通道已成功识别的切片，仅把重试后仍失败的切片子集转交下一已配置备用通道补齐合并；
 * - 若所有候选通道均 0 切片成功，则抛出脱敏错误。
 */
export async function recognizeSlicesWithFallback({
  slices,
  server = 'cn',
  candidates,
  env = process.env,
  rosterOverride = null,
  fetchImpl = globalThis.fetch,
  concurrency = 3,
  timeoutMs = 45000,
  retryBaseMs = 800,
  retry429DelaysMs = [1200, 2500],
}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw Object.assign(new Error('没有可用的视觉模型通道。'), {
      status: 400,
      code: 'NO_API_KEY',
    });
  }

  const prompt = buildVisionPrompt(server, { rosterOverride });
  const litePrompt = buildLiteVisionPrompt(server);
  const outcomes = new Array(slices.length).fill(null);
  let pendingIndices = slices.map((_, idx) => idx);
  const providersUsed = [];
  let primarySucceededProvider = null;
  let primarySucceededModel = null;

  for (let cIdx = 0; cIdx < candidates.length && pendingIndices.length > 0; cIdx += 1) {
    const candidate = candidates[cIdx];
    const batchResults = await runWithConcurrency(pendingIndices, concurrency, async (slicePos) => {
      try {
        const res = await callSingleSliceVision({
          slice: slices[slicePos],
          prompt,
          litePrompt,
          config: candidate,
          env,
          fetchImpl,
          timeoutMs,
          retryBaseMs,
          retry429DelaysMs,
        });
        return { slicePos, ok: true, ...res };
      } catch (err) {
        return { slicePos, ok: false, items: [], parseValid: false, error: err };
      }
    });

    const nextPending = [];
    let anySucceededInCandidate = false;
    for (const r of batchResults) {
      if (r.ok) {
        anySucceededInCandidate = true;
        outcomes[r.slicePos] = r;
        if (!primarySucceededProvider) {
          primarySucceededProvider = r.usedProvider || candidate.provider;
          primarySucceededModel = r.usedModel || candidate.model;
        }
      } else {
        outcomes[r.slicePos] = r;
        nextPending.push(r.slicePos);
      }
    }

    if (anySucceededInCandidate && !providersUsed.includes(candidate.provider)) {
      providersUsed.push(candidate.provider);
    }

    pendingIndices = nextPending;
  }

  const summary = summarizeSliceOutcomes(slices, outcomes);

  if (summary.succeededCount === 0 && summary.errors.length > 0) {
    const first = summary.errors[0];
    if (first.code === 'INVALID_API_KEY' || first.status === 401 || first.status === 403) {
      throw Object.assign(new Error(AUTH_ERROR_MESSAGE), {
        status: first.status === 403 ? 403 : 401,
        code: 'INVALID_API_KEY',
      });
    }
    throw Object.assign(
      new Error(`视觉模型识图失败：${sanitizeErrorMessage(first.message)}`),
      {
        status: first.status === 504 ? 504 : first.status === 429 ? 429 : 502,
        code: first.code || 'VISION_API_ERROR',
      },
    );
  }

  return {
    rawItems: summary.rawItems,
    failedSlices: summary.failedSlices,
    sliceWarnings: summary.sliceWarnings,
    bySourceIndex: summary.bySourceIndex,
    provider: primarySucceededProvider || candidates[0].provider,
    model: primarySucceededModel || candidates[0].model,
    providersUsed,
    usedFallbackProvider:
      providersUsed.length > 1 || (providersUsed.length === 1 && providersUsed[0] !== candidates[0].provider),
  };
}

/**
 * 统一文本模型调用助手（供 AI 指挥官顾问复用）。
 */
export async function callTextModel({
  systemPrompt,
  userPrompt,
  config,
  fetchImpl = globalThis.fetch,
  timeoutMs = 35000,
  retryBaseMs = 800,
}) {
  if (config.provider === 'gemini') {
    const endpoint = config.baseUrl.includes(':generateContent')
      ? config.baseUrl
      : `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;

    const bodyJson = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.4 },
    });

    const payload = await fetchJsonWithRetry(
      () => {
        const activeKey = pickSliceApiKey(config);
        return {
          url: `${endpoint}${endpoint.includes('?') ? '&' : '?'}key=${encodeURIComponent(activeKey)}`,
          init: {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyJson,
          },
        };
      },
      { fetchImpl, timeoutMs, maxRetries: 1, retryBaseMs },
    );
    return (extractGeminiContent(payload) || '').trim();
  }

  if (SUPPORTED_PROVIDERS.includes(config.provider)) {
    const endpoint = resolveOpenAiEndpoint(config.baseUrl);
    const bodyJson = JSON.stringify({
      model: config.model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const payload = await fetchJsonWithRetry(
      () => {
        const activeKey = pickSliceApiKey(config);
        return {
          url: endpoint,
          init: {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeKey}`,
            },
            body: bodyJson,
          },
        };
      },
      { fetchImpl, timeoutMs, maxRetries: 1, retryBaseMs },
    );
    return (extractOpenAiContent(payload) || '').trim();
  }

  throw new Error(`Unsupported text provider: ${config.provider}`);
}
