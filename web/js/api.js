/**
 * 妮姬双服配队终端 · HTTP API 封装
 * 严格遵循与服务端 server/index.js 约定的路由、FormData 字段名与自定义请求头。
 */

function buildCustomHeaders(customConfig) {
  const headers = {};
  if (!customConfig || !customConfig.apiKey || !String(customConfig.apiKey).trim()) {
    return headers;
  }
  headers['x-custom-api-key'] = String(customConfig.apiKey).trim();
  if (customConfig.provider && customConfig.provider !== 'auto') {
    headers['x-custom-provider'] = String(customConfig.provider).trim();
  }
  if (customConfig.model && String(customConfig.model).trim()) {
    headers['x-custom-model'] = String(customConfig.model).trim();
  }
  if (customConfig.baseUrl && String(customConfig.baseUrl).trim()) {
    headers['x-custom-base-url'] = String(customConfig.baseUrl).trim();
  }
  return headers;
}

async function safeParseJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, message: text.slice(0, 200) };
  }
}

/**
 * GET /assets/asset-manifest.json
 * 获取本地 WebP 真实妮姬头像与官方活动横幅清单（0 外链、0 裂图）
 */
export async function fetchAssetManifest() {
  try {
    const response = await fetch('/assets/asset-manifest.json', {
      method: 'GET',
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = await safeParseJson(response);
    if (data && typeof data === 'object' && data.nikkes) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * GET /api/health
 */
export async function fetchHealth() {
  const response = await fetch('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await safeParseJson(response);
  return {
    httpStatus: response.status,
    ...data,
  };
}

/**
 * GET /api/roster?server=cn|global
 * 获取服务端热加载的最新双服权威角色库（合并 data/roster-patches.json 后）
 */
export async function fetchRoster(server = 'cn') {
  const srv = server === 'global' ? 'global' : 'cn';
  const response = await fetch(`/api/roster?server=${encodeURIComponent(srv)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await safeParseJson(response);
  return {
    httpStatus: response.status,
    ok: Boolean(response.ok && data.ok !== false),
    ...data,
  };
}

/**
 * GET /api/events?server=cn|global
 * 获取服务端热加载的最新双服活动摘要、即将上新妮姬与限时礼包码
 */
export async function fetchEvents(server = 'cn') {
  const srv = server === 'global' ? 'global' : 'cn';
  const response = await fetch(`/api/events?server=${encodeURIComponent(srv)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await safeParseJson(response);
  return {
    httpStatus: response.status,
    ok: Boolean(response.ok && data.ok !== false),
    ...data,
  };
}

/**
 * POST /api/recognize
 * FormData 字段：images, server, provider, accuracy
 * 自定义头：x-custom-api-key, x-custom-provider, x-custom-model, x-custom-base-url
 */
export async function recognizeScreenshots({
  files,
  server = 'cn',
  provider = 'auto',
  accuracy = 'standard',
  customConfig = null,
  signal = undefined,
}) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('images', file);
  }
  formData.append('server', server);
  formData.append('provider', provider || 'auto');
  formData.append('accuracy', accuracy === 'high' ? 'high' : 'standard');

  const headers = buildCustomHeaders(customConfig);

  const response = await fetch('/api/recognize', {
    method: 'POST',
    headers,
    body: formData,
    signal,
  });

  const data = await safeParseJson(response);
  return {
    httpStatus: response.status,
    ok: Boolean(response.ok && data.ok !== false),
    ...data,
  };
}

/**
 * POST /api/ai-advice
 */
export async function fetchAiAdvice({
  server = 'cn',
  ownedIds = [],
  treasureIds = [],
  limitBreaks = {},
  overrideIds = [],
  focusMode = 'campaign',
  question = '',
  provider = 'auto',
  bossElement = 'all',
  interceptionBoss = 'all',
  customConfig = null,
}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...buildCustomHeaders(customConfig),
  };

  const response = await fetch('/api/ai-advice', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      server,
      ownedIds,
      treasureIds,
      limitBreaks: limitBreaks && typeof limitBreaks === 'object' ? limitBreaks : {},
      overrideIds: Array.isArray(overrideIds) ? overrideIds : [],
      focusMode,
      question,
      provider: provider || 'auto',
      bossElement: bossElement || 'all',
      interceptionBoss: interceptionBoss || 'all',
    }),
  });

  const data = await safeParseJson(response);
  return {
    httpStatus: response.status,
    ok: Boolean(response.ok && data.ok !== false),
    ...data,
  };
}

async function visualJson(path, signal) {
  const response = await fetch('/api/assets/' + path, { signal });
  if (!response.ok) throw new Error('素材暂不可用');
  const data = await response.json();
  if (!data.ok) throw new Error('素材暂不可用');
  return data;
}

export const visualIndex = () => visualJson('visual-index');
export const poseMeta = (id, pose, signal) =>
  visualJson('l2d-meta/' + encodeURIComponent(id) + '/' + pose + '?v=pma', signal);
export const fullBody = id => '/api/assets/fb/' + encodeURIComponent(id) + '?v=2';
export const galleryImage = ({folder, file}, thumb = false) =>
  '/api/assets/gallery/' + encodeURIComponent(folder) + '/' + encodeURIComponent(file) + (thumb ? '?thumb=1' : '');
