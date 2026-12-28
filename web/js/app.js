/**
 * NIKKE 指挥官终端 · 前端主应用控制器
 * - 零底层模型/厂商名暴露给普通用户
 * - 4-Tab 分区导航（配队 / 图鉴 / 活动 / 军师），各 Tab 独立记忆滚动位置
 * - 最多 20 张选图、3 张/批流式合并、热更新角色不丢、显式 overrideIds、防误操作二次确认
 * - 唯一权威配队引擎：/shared/squad-engine.js
 */

import * as rosterModule from '/shared/nikke-roster.js';
import { buildAllModeSquads, INTERCEPTION_BOSSES } from '/shared/squad-engine.js';
import { getEventsFeedForServer } from '/shared/events-feed.js';
import {
  fetchAssetManifest,
  fetchHealth,
  fetchRoster,
  fetchEvents,
  recognizeScreenshots,
  fetchAiAdvice,
} from '/js/api.js';
import { generateSquadPosterDataUrl, triggerPosterDownload } from '/js/poster.js';
import { initLounge } from './lounge.js';
let lounge;

const {
  SERVERS,
  ELEMENTS,
  ELEMENT_META,
  MANUFACTURERS,
  MANUFACTURER_META,
  WEAPON_META,
  NIKKE_ROSTER,
  DEMO_BOXES,
  getRosterForServer,
  getNikkeById,
} = rosterModule;

const STORAGE_KEYS = {
  SERVER: 'nikke_helper_server',
  BOX_CN: 'nikke_helper_box_cn',
  BOX_GLOBAL: 'nikke_helper_box_global',
  CUSTOM_API: 'nikke_helper_custom_api',
};

const MAX_UPLOAD_FILES = 20;
const MAX_SINGLE_FILE_BYTES = 12 * 1024 * 1024;
const BATCH_SIZE = 2;

const MODE_LABELS = {
  campaign: '主线推图',
  interception: '拦截战',
  soloRaid: '个突 5队',
  unionRaid: '联盟 3刀',
  pvp: '竞技场 PVP',
  tower: '企业塔 4塔',
};

const AI_PLACEHOLDER_HTML =
  '<div class="ai-placeholder"><p>点击上方快捷问题或输入自定义问题，我将结合你当前的 <strong>Box 阵容</strong>、<strong>爆裂循环</strong>与<strong>国服/国际服环境</strong>给出可直接落地的配队和养成建议。</p></div>';

const LIMIT_BREAK_OPTIONS = [
  { value: 0, label: '0破', badge: '' },
  { value: 1, label: '1破', badge: '★1' },
  { value: 2, label: '2破', badge: '★2' },
  { value: 3, label: '3破', badge: '★3' },
  { value: 4, label: '核+1', badge: '+1' },
  { value: 5, label: '核+2', badge: '+2' },
  { value: 6, label: '核+3', badge: '+3' },
  { value: 7, label: '核+4', badge: '+4' },
  { value: 8, label: '核+5', badge: '+5' },
  { value: 9, label: '核+6', badge: '+6' },
  { value: 10, label: '满核(核+7)', badge: '满核' },
];

const FALLBACK_SHORT_NAMES = {
  'scarlet-black-shadow': '暗影红莲',
  'd-killer-wife': '杀手妻子',
  'anis-sparkling-summer': '夏日阿妮斯',
  'rapi-red-hood': '帽毗',
  'snow-white-innocent-days': '幼白雪',
  'snow-white-heavy-arms': '重装白雪',
  'ludmilla-winter-owner': '冬日鲁德米拉',
  'privaty-unkind-maid': '女仆普丽瓦蒂',
  'mast-romantic-maid': '女仆马斯特',
  'anchor-innocent-maid': '女仆安克',
  'soda-twinkling-bunny': '兔女郎索达',
  'alice-wonderland-bunny': '兔女郎爱丽丝',
  'maiden-ice-rose': '冰梅登',
  'guillotine-winter-slayer': '寒冬吉萝婷',
  'rosanna-chic-ocean': '泳装罗珊娜',
  'sakura-bloom-in-summer': '夏日樱花',
  'mary-bay-goddess': '泳装梅里',
  'helm-aquamarine': '泳装海伦',
  'dorothy-goddess': '女神桃乐丝',
  'milk-blooming-bunny': '兔米尔克',
  'ade-agent-bunny': '兔爱德',
  'quiry-blind-rudolph': '驯鹿基里',
  'quency-escape-queen': '逃生坎西',
  'mihara-bonding-chain': '锁链米哈拉',
};

const state = {
  server: 'cn',
  activeTab: 'squads',
  tabScrollY: { squads: 0, box: 0, events: 0, advisor: 0 },
  // 保留原始 localStorage 快照，待 /api/roster 热加载后完整恢复新角色与练度，不提前抹除
  rawBoxes: { cn: null, global: null },
  boxes: {
    cn: { ownedIds: [], treasureIds: [], limitBreaks: {}, overrideIds: [], updatedAt: 0 },
    global: { ownedIds: [], treasureIds: [], limitBreaks: {}, overrideIds: [], updatedAt: 0 },
  },
  customApi: { provider: 'auto', apiKey: '', model: '' },
  health: null,
  assetManifest: null,
  liveRoster: [...NIKKE_ROSTER],
  liveRosterMap: new Map(NIKKE_ROSTER.map((n) => [n.id, n])),
  selectedFiles: [],
  highAccuracy: false,
  isRecognizing: false,
  isAskingAi: false,
  recognizeReqSeq: 0,
  recognizeAbortController: null,
  adviceReqSeq: 0,
  eventsReqSeq: 0,
  rosterReqSeq: 0,
  posterReqSeq: 0,
  liveEventsCache: { cn: null, global: null },
  uploadCollapsed: false,
  batchEditMode: false,
  batchSortOrderIds: [],
  missingExpanded: false,
  priorityExpanded: false,
  newlyMatchedIds: new Set(),
  boxSearch: '',
  boxQuickFilter: 'all',
  boxMfgFilter: 'all',
  activeMode: 'campaign',
  bossElement: 'all',
  interceptionBoss: 'all',
  squadResult: null,
  toastTimer: null,
  pendingConfirmAction: null,
};

const dom = {};

/* ==========================================================================
   工具函数（短名解析、安全转义、单条覆盖 Toast、本地真图 0 裂图）
   ========================================================================== */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getShortName(nikkeOrId) {
  const nikke = typeof nikkeOrId === 'string' ? resolveNikkeById(nikkeOrId) : nikkeOrId;
  if (!nikke) return typeof nikkeOrId === 'string' ? nikkeOrId : '';
  if (typeof rosterModule.getNikkeShortName === 'function') {
    return rosterModule.getNikkeShortName(nikke);
  }
  if (nikke.id && FALLBACK_SHORT_NAMES[nikke.id]) {
    return FALLBACK_SHORT_NAMES[nikke.id];
  }
  const full = String(nikke.nameCn || nikke.nameGlobal || '');
  if (full.includes('：')) {
    const parts = full.split('：');
    return parts[1]?.length <= 5 ? parts[1] : parts[0];
  }
  return full;
}

function getServerMeta(server) {
  return (
    SERVERS?.[server] || {
      id: server,
      name: server === 'cn' ? '国服 · 新的希望' : '国际服 · NIKKE',
      shortName: server === 'cn' ? '国服' : '国际服',
    }
  );
}

function getElementMeta(elId) {
  return ELEMENT_META?.[elId] || { id: elId, name: elId || '通用', color: '#64748B' };
}

function getMfgMeta(mfgId) {
  const m = MANUFACTURER_META?.[mfgId];
  if (!m) {
    return { id: mfgId, name: String(mfgId || ''), shortName: String(mfgId || '').slice(0, 2), color: '#475569' };
  }
  return {
    id: mfgId,
    name: m.name || m.label || String(mfgId),
    shortName: m.shortName || m.short || (m.name ? m.name.slice(0, 2) : String(mfgId)),
    color: m.color || '#475569',
  };
}

function getWeaponMeta(weaponId) {
  const w = WEAPON_META?.[weaponId];
  if (!w) {
    return { id: weaponId, name: String(weaponId || ''), shortName: String(weaponId || '') };
  }
  return {
    id: weaponId,
    name: w.name || w.label || String(weaponId),
    shortName: w.shortName || w.short || String(weaponId),
  };
}

function formatBurstInfo(burstRole, fallbackBurst) {
  const raw = burstRole ?? fallbackBurst ?? '';
  const s = String(raw).trim();
  if (s.includes('重进') || /re-?enter/i.test(s)) {
    return { label: 'B1↻', cls: 'burst-pill--1' };
  }
  const upper = s.toUpperCase();
  if (upper === '1' || upper === 'B1') return { label: 'B1', cls: 'burst-pill--1' };
  if (upper === '2' || upper === 'B2') return { label: 'B2', cls: 'burst-pill--2' };
  if (upper === '3' || upper === 'B3') return { label: 'B3', cls: 'burst-pill--3' };
  if (upper === 'ALL') return { label: 'ALL', cls: 'burst-pill--flex' };
  if (s.toLowerCase() === '1or3') return { label: 'B1/3', cls: 'burst-pill--flex' };
  return { label: upper || 'FLEX', cls: 'burst-pill--flex' };
}

function matchesBurstFilter(nikke, filter) {
  const b = String(nikke.burst).toLowerCase();
  if (filter === 'b1') return b === '1' || b === 'all' || b === '1or3';
  if (filter === 'b2') return b === '2' || b === 'all';
  if (filter === 'b3') return b === '3' || b === 'all' || b === '1or3';
  return true;
}

function getNikkeAvatarUrl(id) {
  if (!id) return null;
  if (state.assetManifest?.nikkes) {
    return state.assetManifest.nikkes[id] || null;
  }
  return null;
}

function getEventBannerUrl(activity, server = state.server) {
  const eventsMap = state.assetManifest?.events || {};
  const validUrls = new Set(Object.values(eventsMap));

  if (activity?.bannerImage && (validUrls.size === 0 || validUrls.has(activity.bannerImage))) {
    return activity.bannerImage;
  }
  if (activity?.id && eventsMap[activity.id]) {
    return eventsMap[activity.id];
  }

  const hay = `${activity?.id || ''} ${activity?.title || ''}`.toLowerCase();
  if (hay.includes('冰龙') || hay.includes('dragon')) return eventsMap['cn-ice-dragon'] || null;
  if (hay.includes('兔') || hay.includes('bunny')) return eventsMap['cn-bunny'] || null;
  if (hay.includes('fairy') || hay.includes('女神') || hay.includes('2027 新年大版本')) {
    return eventsMap['global-fairytale'] || null;
  }
  if (hay.includes('步步高') || hay.includes('step')) return eventsMap['global-stepup'] || null;
  if (hay.includes('冬日') || hay.includes('驯鹿') || hay.includes('winter')) {
    return eventsMap['global-winter'] || eventsMap['cn-ice-dragon'] || null;
  }
  if (hay.includes('生日') || hay.includes('birthday')) return eventsMap['global-birthday'] || null;
  if (hay.includes('新年') || hay.includes('元旦')) {
    return server === 'cn' ? eventsMap['cn-newyear'] || null : eventsMap['global-fairytale'] || null;
  }
  const fallbackKey = server === 'cn' ? 'cn-ice-dragon' : 'global-fairytale';
  return eventsMap[fallbackKey] || Object.values(eventsMap)[0] || null;
}

function getHeroBannerUrl(server) {
  const eventsMap = state.assetManifest?.events || {};
  return server === 'cn'
    ? eventsMap['cn-ice-dragon'] || eventsMap['cn-newyear'] || Object.values(eventsMap)[0] || null
    : eventsMap['global-fairytale'] || eventsMap['global-stepup'] || Object.values(eventsMap)[0] || null;
}

function renderPortraitMediaHtml(nikkeOrId, fallbackName = '?', elColor = '#475569') {
  const id = typeof nikkeOrId === 'string' ? nikkeOrId : nikkeOrId?.id;
  const name = typeof nikkeOrId === 'string' ? fallbackName : getShortName(nikkeOrId) || fallbackName;
  const color = typeof nikkeOrId === 'string' ? elColor : getElementMeta(nikkeOrId?.element).color;
  const monogram = escapeHtml(String(name || '?').slice(0, 1));
  const avatarUrl = getNikkeAvatarUrl(id);

  if (!avatarUrl) {
    return `<div class="portrait-fallback" style="--el-color:${escapeHtml(color)}">${monogram}</div>`;
  }
  return `
    <div class="portrait-fallback is-hidden" style="--el-color:${escapeHtml(color)}">${monogram}</div>
    <img class="portrait-img" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" data-fallback-img="1" />
  `;
}

function resolveNikkeById(id) {
  return state.liveRosterMap.get(id) || getNikkeById(id) || null;
}

function getServerLiveRoster(server) {
  const srv = server === 'global' ? 'global' : 'cn';
  if (Array.isArray(state.liveRoster) && state.liveRoster.length > 0) {
    return state.liveRoster.filter((n) => Array.isArray(n.servers) && n.servers.includes(srv));
  }
  return getRosterForServer(srv);
}

function mergeServerRosterIntoLive(server, incomingRoster) {
  if (!Array.isArray(incomingRoster) || incomingRoster.length === 0) return false;
  const srv = server === 'global' ? 'global' : 'cn';
  const nextMap = new Map(state.liveRoster.map((n) => [n.id, n]));
  for (const item of incomingRoster) {
    if (!item?.id) continue;
    const prev = nextMap.get(item.id);
    if (prev) {
      const mergedServers = Array.from(
        new Set([
          ...(Array.isArray(prev.servers) ? prev.servers : []),
          ...(Array.isArray(item.servers) ? item.servers : [srv]),
        ])
      );
      nextMap.set(item.id, { ...prev, ...item, servers: mergedServers });
    } else {
      const itemServers = Array.isArray(item.servers) && item.servers.length > 0 ? item.servers : [srv];
      nextMap.set(item.id, { ...item, servers: itemServers });
    }
  }
  state.liveRoster = Array.from(nextMap.values());
  state.liveRosterMap = nextMap;
  return true;
}

function formatLimitBreakBadge(lb) {
  const v = Math.max(0, Math.min(10, Math.round(Number(lb) || 0)));
  return LIMIT_BREAK_OPTIONS[v]?.badge || '';
}

function buildLimitBreakOptionsHtml(selectedVal) {
  const current = Math.max(0, Math.min(10, Math.round(Number(selectedVal) || 0)));
  return LIMIT_BREAK_OPTIONS.map(
    (opt) =>
      `<option value="${opt.value}" ${opt.value === current ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
  ).join('');
}

function renderSafeMarkdown(markdown) {
  const safe = escapeHtml(markdown || '').replace(/\r\n/g, '\n');
  const lines = safe.split('\n');
  const out = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const formatInline = (text) =>
    text
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      closeLists();
      const level = Math.min(4, headingMatch[1].length + 1);
      out.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
      continue;
    }
    const quoteMatch = line.match(/^&gt;\s?(.*)$/);
    if (quoteMatch) {
      closeLists();
      out.push(`<blockquote>${formatInline(quoteMatch[1])}</blockquote>`);
      continue;
    }
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }
    closeLists();
    out.push(`<p>${formatInline(line)}</p>`);
  }

  closeLists();
  return `<div class="md-content">${out.join('')}</div>`;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

/**
 * 单条覆盖制 Toast：同时最多 1 条、1.7s 自动消失、切服清空
 */
function clearToast() {
  if (state.toastTimer) {
    window.clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  if (dom.toastContainer) {
    dom.toastContainer.innerHTML = '';
  }
}

function showToast(message, type = 'default') {
  clearToast();
  const el = document.createElement('div');
  el.className = `toast ${type === 'ok' ? 'is-ok' : type === 'warn' ? 'is-warn' : ''}`;
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  state.toastTimer = window.setTimeout(() => {
    clearToast();
  }, 1700);
}

function openConfirmDialog({ title = '请确认操作', message, okLabel = '确定', onConfirm }) {
  state.pendingConfirmAction = typeof onConfirm === 'function' ? onConfirm : null;
  dom.modalConfirmTitle.textContent = title;
  dom.modalConfirmMessage.textContent = message;
  dom.btnConfirmOk.textContent = okLabel;
  openModal('modal-confirm');
}

/* ==========================================================================
   本地存储（双服隔离 + 热更新角色不丢失 + 仅认可显式 overrideIds）
   ========================================================================== */

function getBoxStorageKey(server) {
  return server === 'global' ? STORAGE_KEYS.BOX_GLOBAL : STORAGE_KEYS.BOX_CN;
}

/**
 * 仅认可本地显式保存的 overrideIds，绝不自动将历史未知跨服角色提升为 overrideIds
 */
function sanitizeServerBox(raw) {
  const ownedIds = Array.isArray(raw?.ownedIds)
    ? [...new Set(raw.ownedIds.filter((id) => Boolean(resolveNikkeById(id))))]
    : [];
  const ownedSet = new Set(ownedIds);
  const treasureIds = Array.isArray(raw?.treasureIds)
    ? [
        ...new Set(
          raw.treasureIds.filter((id) => {
            if (!ownedSet.has(id)) return false;
            const n = resolveNikkeById(id);
            return Boolean(n?.hasTreasure);
          })
        ),
      ]
    : [];
  const limitBreaks = {};
  if (raw?.limitBreaks && typeof raw.limitBreaks === 'object') {
    for (const [id, val] of Object.entries(raw.limitBreaks)) {
      if (!ownedSet.has(id)) continue;
      const num = Math.max(0, Math.min(10, Math.round(Number(val) || 0)));
      if (num > 0) limitBreaks[id] = num;
    }
  }
  const overrideIds = Array.isArray(raw?.overrideIds)
    ? [...new Set(raw.overrideIds.filter((id) => ownedSet.has(id) && Boolean(resolveNikkeById(id))))]
    : [];
  return {
    ownedIds,
    treasureIds,
    limitBreaks,
    overrideIds,
    updatedAt: Number(raw?.updatedAt) || 0,
  };
}

function loadFromStorage() {
  try {
    const savedServer = localStorage.getItem(STORAGE_KEYS.SERVER);
    state.server = savedServer === 'global' ? 'global' : 'cn';
  } catch {
    state.server = 'cn';
  }

  for (const srv of ['cn', 'global']) {
    try {
      const rawText = localStorage.getItem(getBoxStorageKey(srv));
      if (rawText) {
        const parsed = JSON.parse(rawText);
        // 保留原始快照，不写回覆盖 localStorage，等 /api/roster 热加载后完整恢复新角色与星级
        state.rawBoxes[srv] = parsed;
        state.boxes[srv] = sanitizeServerBox(parsed);
      } else {
        state.rawBoxes[srv] = null;
        state.boxes[srv] = { ownedIds: [], treasureIds: [], limitBreaks: {}, overrideIds: [], updatedAt: 0 };
      }
    } catch {
      state.rawBoxes[srv] = null;
      state.boxes[srv] = { ownedIds: [], treasureIds: [], limitBreaks: {}, overrideIds: [], updatedAt: 0 };
    }
  }

  try {
    const rawApi = localStorage.getItem(STORAGE_KEYS.CUSTOM_API);
    if (rawApi) {
      const parsed = JSON.parse(rawApi);
      state.customApi = {
        provider: parsed.provider || 'auto',
        apiKey: parsed.apiKey || '',
        model: parsed.model || '',
      };
    }
  } catch {
    state.customApi = { provider: 'auto', apiKey: '', model: '' };
  }
}

function saveServerChoice() {
  try {
    localStorage.setItem(STORAGE_KEYS.SERVER, state.server);
  } catch {
    // 忽略
  }
}

function saveBoxForServer(targetServer, box) {
  const srv = targetServer === 'global' ? 'global' : 'cn';
  if (!box) return;
  box.updatedAt = Date.now();
  state.boxes[srv] = box;
  state.rawBoxes[srv] = null; // 用户已主动保存，新状态即为权威
  try {
    localStorage.setItem(getBoxStorageKey(srv), JSON.stringify(box));
  } catch {
    // 忽略
  }
}

function saveCurrentBox() {
  saveBoxForServer(state.server, state.boxes[state.server]);
}

function saveCustomApi() {
  try {
    const hasAny =
      Boolean(state.customApi.apiKey?.trim()) ||
      Boolean(state.customApi.model?.trim()) ||
      (state.customApi.provider && state.customApi.provider !== 'auto');
    if (hasAny) {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_API,
        JSON.stringify({
          provider: state.customApi.provider || 'auto',
          apiKey: state.customApi.apiKey || '',
          model: state.customApi.model || '',
        })
      );
    } else {
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_API);
    }
  } catch {
    // 忽略
  }
}

function getCurrentBox() {
  return state.boxes[state.server];
}

function resetAiAdvisorDisplay() {
  state.isAskingAi = false;
  if (dom.btnAskAi) dom.btnAskAi.disabled = false;
  if (dom.aiSpinner) dom.aiSpinner.classList.add('is-hidden');
  if (dom.btnAskAiText) dom.btnAskAiText.textContent = '获取战术建议';
  if (dom.aiModePill) dom.aiModePill.classList.add('is-hidden');
  if (dom.aiAdviceOutput) dom.aiAdviceOutput.innerHTML = AI_PLACEHOLDER_HTML;
}

function hideBatchProgress() {
  if (dom.batchProgress) dom.batchProgress.classList.add('is-hidden');
  if (dom.batchProgressFill) dom.batchProgressFill.style.width = '0%';
}

function updateBatchProgress(text, pct) {
  if (!dom.batchProgress) return;
  dom.batchProgress.classList.remove('is-hidden');
  dom.batchProgressText.textContent = text;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  dom.batchProgressPct.textContent = `${clamped}%`;
  dom.batchProgressFill.style.width = `${clamped}%`;
}

function cancelPendingRecognize() {
  state.recognizeReqSeq += 1;
  if (state.recognizeAbortController) {
    try { state.recognizeAbortController.abort(); } catch { /* ignore */ }
    state.recognizeAbortController = null;
  }
  state.isRecognizing = false;
  if (dom.btnRecognize) dom.btnRecognize.disabled = false;
  if (dom.recognizeSpinner) dom.recognizeSpinner.classList.add('is-hidden');
  if (dom.btnRecognizeText) dom.btnRecognizeText.textContent = '开始识别我的妮姬';
  hideBatchProgress();
}

function invalidatePendingRequests({ clearRecognizeBanner = false } = {}) {
  cancelPendingRecognize();
  state.adviceReqSeq += 1;
  state.posterReqSeq += 1;
  if (clearRecognizeBanner && dom.recognizeResult) {
    dom.recognizeResult.classList.add('is-hidden');
    dom.recognizeResult.innerHTML = '';
  }

  resetAiAdvisorDisplay();
}

/* ==========================================================================
   4-Tab 导航（独立保存滚动位置，重点击当前 Tab 才回顶）
   ========================================================================== */

function setUploadCollapsed(collapsed) {
  state.uploadCollapsed = Boolean(collapsed);
  if (dom.sectionUpload) dom.sectionUpload.classList.toggle('is-collapsed', state.uploadCollapsed);
  if (dom.uploadCardBody) dom.uploadCardBody.classList.toggle('is-hidden', state.uploadCollapsed);
  if (dom.btnToggleUploadCard) {
    dom.btnToggleUploadCard.setAttribute('aria-expanded', String(!state.uploadCollapsed));
    dom.btnToggleUploadCard.textContent = state.uploadCollapsed ? '展开' : '收起';
  }
}

function setActiveTab(tabId, opts = {}) {
  const validTabs = ['squads', 'box', 'events', 'advisor'];
  const target = validTabs.includes(tabId) ? tabId : 'squads';

  // 重复点击当前已选中 Tab 时平滑回顶
  if (target === state.activeTab) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  // 保存离开 Tab 的滚动位置
  state.tabScrollY[state.activeTab] = window.scrollY || 0;
  state.activeTab = target;
  lounge?.stop();

  // 移动端切到图鉴且已有角色、无待传截图时，默认收成 1 行极简条让 4 列真头像置顶
  if (
    target === 'box' &&
    !opts.keepUploadOpen &&
    window.innerWidth <= 768 &&
    getCurrentBox().ownedIds.length > 0 &&
    state.selectedFiles.length === 0 &&
    !state.isRecognizing
  ) {
    setUploadCollapsed(true);
  }

  dom.navTabs.forEach((btn) => {
    const active = btn.dataset.tab === target;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  validTabs.forEach((id) => {
    const el = document.getElementById(`tab-${id}`);
    if (!el) return;
    el.classList.toggle('is-active', id === target);
    el.classList.toggle('is-hidden', id !== target);
  });

  const savedY = state.tabScrollY[target] || 0;
  window.scrollTo({ top: savedY, behavior: 'instant' });
}

function recomputeAndRender() {
  const box = getCurrentBox();
  state.squadResult = buildAllModeSquads({
    ownedIds: box.ownedIds,
    server: state.server,
    treasureIds: box.treasureIds,
    limitBreaks: box.limitBreaks || {},
    bossElement: state.bossElement,
    interceptionBoss: state.interceptionBoss,
    overrideIds: box.overrideIds || [],
    roster: state.liveRoster,
  });

  renderServerChrome();
  renderSquadsBoard();
  renderBoxSummaryAndGrid();
  renderEventsGallery();
  renderDiagnosisPanel();
}

function renderServerChrome() {
  document.documentElement.setAttribute('data-server', state.server);
  const serverMeta = getServerMeta(state.server);
  const box = getCurrentBox();

  dom.serverBtns.forEach((btn) => {
    const active = btn.dataset.server === state.server;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  dom.headerOwnedCount.textContent = String(box.ownedIds.length);
  dom.uploadServerLabel.textContent = serverMeta.name;
}

function renderVisionStatus() {
  const customKey = Boolean(state.customApi.apiKey?.trim());
  const providers = state.health?.providers || {};
  const anyServerConfigured = Object.values(providers).some((p) => p?.configured);

  dom.visionStatusDot.classList.remove('is-loading', 'is-ready', 'is-warn');

  if (customKey) {
    dom.visionStatusDot.classList.add('is-ready');
    dom.btnOpenSettings.title = '自定义识图服务已就绪 · 点击打开设置';
  } else if (anyServerConfigured) {
    dom.visionStatusDot.classList.add('is-ready');
    dom.btnOpenSettings.title = '识图服务在线 · 点击打开设置';
  } else {
    dom.visionStatusDot.classList.add('is-warn');
    dom.btnOpenSettings.title = '尚未配置识图 Key · 点击打开设置';
  }

  if (dom.settingsProviderList) {
    const okCount = Object.values(providers).filter((p) => p?.configured).length;
    dom.settingsProviderList.innerHTML = `
      <div class="provider-row">
        <span>截图识图服务</span>
        <span class="provider-badge ${okCount > 0 || customKey ? 'is-ok' : 'is-off'}">${
          customKey ? '已启用个人配置' : okCount > 0 ? `已就绪（${okCount} 条可用通道）` : '尚未配置'
        }</span>
      </div>
      <div class="provider-row">
        <span>战术军师顾问</span>
        <span class="provider-badge is-ok">${okCount > 0 || customKey ? '云端 + 本地战术建议在线' : '本地战术建议在线'}</span>
      </div>
    `;
  }
}

/* ==========================================================================
   TAB 1：配队（4:5 干净真头像 + 下方短名 + B1↻ + 可展开详情）
   ========================================================================== */

function initInterceptionBossChips() {
  const bosses = Array.isArray(INTERCEPTION_BOSSES) ? INTERCEPTION_BOSSES : [];
  dom.interceptionBossChips.innerHTML = bosses
    .map((boss) => {
      const elMeta =
        boss.weakElement && boss.weakElement !== 'all'
          ? getElementMeta(boss.weakElement)
          : { name: '通用', color: '#141B29' };
      const label =
        boss.weakElement && boss.weakElement !== 'all' ? `${boss.nameCn} · ${elMeta.name}` : boss.nameCn;
      return `
        <button
          type="button"
          class="el-chip ${state.interceptionBoss === boss.id ? 'is-active' : ''}"
          data-boss-id="${escapeHtml(boss.id)}"
          style="--chip-color:${escapeHtml(elMeta.color)}"
        >
          <span class="el-dot"></span>
          <span>${escapeHtml(label)}</span>
        </button>
      `;
    })
    .join('');
}

function initBossElementChips() {
  const items = [
    { id: 'all', name: '全部', color: '#141B29' },
    ...ELEMENTS.map((elId) => {
      const m = getElementMeta(elId);
      return { id: elId, name: m.name, color: m.color };
    }),
  ];
  dom.bossElementChips.innerHTML = items
    .map(
      (item) => `
      <button
        type="button"
        class="el-chip ${state.bossElement === item.id ? 'is-active' : ''}"
        data-boss-el="${escapeHtml(item.id)}"
        style="--chip-color:${escapeHtml(item.color)}"
      >
        <span class="el-dot"></span>
        <span>${escapeHtml(item.name)}</span>
      </button>
    `
    )
    .join('');
}

function renderTeamCardHtml(team, indexNum, treasureSet, limitBreaks = {}) {
  const members = Array.isArray(team.members) ? team.members : [];
  const isShortBurst = team.sustainType === 'short-burst';
  const isInvalidBurst = team.valid === false || team.sustainType === 'invalid';
  const cycleBadgeClass = isShortBurst ? 'is-warn' : isInvalidBurst ? 'is-bad' : 'is-ok';
  const cycleText = isShortBurst
    ? '40s 有限短轴（仅限前两轮爆发）'
    : isInvalidBurst
      ? `循环警告 · ${team.pattern || '待补齐'}`
      : `${team.cycleSeconds || 20}s 不断档`;
  const synergies = Array.isArray(team.synergies) ? team.synergies : [];
  const warnings = Array.isArray(team.warnings) ? team.warnings : [];
  const showElementDot = state.activeMode === 'interception';
  const idxText = String(indexNum).padStart(2, '0');

  const slotsHtml = [];
  for (let i = 0; i < 5; i++) {
    const m = members[i];
    const nikke = m ? resolveNikkeById(m.id) : null;
    const slotNumStr = String(m?.slot || i + 1).padStart(2, '0');

    if (!nikke) {
      slotsHtml.push(`
        <div class="stage-slot">
          <span class="stage-slot-num">${slotNumStr}</span>
          <div class="stage-portrait stage-portrait--empty">空位</div>
          <span class="stage-slot-name" style="color:var(--text-faint);">待补位</span>
        </div>
      `);
      continue;
    }

    const el = getElementMeta(nikke.element);
    const burst = formatBurstInfo(m.burstRole, nikke.burst);
    const hasTreasureActive = nikke.hasTreasure && treasureSet.has(nikke.id);
    const lbBadge = formatLimitBreakBadge(limitBreaks[nikke.id]);
    const shortName = getShortName(nikke);

    slotsHtml.push(`
      <button
        type="button"
        class="stage-slot"
        data-open-nikke="${escapeHtml(nikke.id)}"
        title="点击查看 ${escapeHtml(nikke.nameCn)} 养成详情"
      >
        <span class="stage-slot-num">${slotNumStr}</span>
        <div class="stage-portrait">
          ${renderPortraitMediaHtml(nikke)}
          <div class="portrait-top-bar">
            <span class="burst-pill ${burst.cls}">${escapeHtml(burst.label)}</span>
            <span class="portrait-top-right">
              ${hasTreasureActive ? '<span class="portrait-star" title="已开珍藏品">★</span>' : ''}
              ${
                showElementDot
                  ? `<span class="portrait-el-dot" style="--el-color:${escapeHtml(el.color)}" title="${escapeHtml(
                      el.name
                    )}"></span>`
                  : ''
              }
            </span>
          </div>
          ${lbBadge ? `<span class="portrait-lb-corner">${escapeHtml(lbBadge)}</span>` : ''}
        </div>
        <span class="stage-slot-name">${escapeHtml(shortName)}</span>
      </button>
    `);
  }

  // 队尾 1 句关键操作（警告优先），点击 › 展开完整协同与平替说明
  const leadIsWarn = warnings.length > 0;
  const leadLine = leadIsWarn
    ? `⚠ ${warnings[0]}`
    : team.templateSubstituteNote
      ? `平替：${team.templateSubstituteNote}`
      : team.manualTip || '标准自动轴或按需手操充能';

  return `
    <article class="team-card">
      <div class="team-card-head">
        <div class="team-title-group">
          <span class="team-idx">${escapeHtml(idxText)}</span>
          <h3 class="team-name">${escapeHtml(team.name || '推荐阵容')}</h3>
          ${
            team.templateMatched
              ? `<span class="template-badge">★ 权威作业 · ${escapeHtml(team.templateMatched)}</span>`
              : ''
          }
        </div>
        <div class="team-badges">
          ${team.pvpSpeed?.rlText ? `<span class="speed-badge">${escapeHtml(team.pvpSpeed.rlText)} 发车</span>` : ''}
          <span class="cycle-badge ${cycleBadgeClass}">${escapeHtml(cycleText)}</span>
          ${
            typeof team.score === 'number'
              ? `<span class="score-badge">综合评分 ${Math.round(team.score)}</span>`
              : ''
          }
        </div>
      </div>

      <div class="portrait-stage">${slotsHtml.join('')}</div>

      <div class="team-tactical-bar">
        <button type="button" class="team-tip-summary" data-toggle-team-detail="1" aria-expanded="false">
          <span class="team-tip-main ${leadIsWarn ? 'is-warn' : ''}">${escapeHtml(leadLine)}</span>
          <span class="team-tip-arrow" aria-hidden="true">›</span>
        </button>
        <div class="team-detail-drawer is-hidden">
          ${
            synergies.length > 0
              ? `<div class="synergy-chips">${synergies
                  .map((s) => `<span class="synergy-chip">${escapeHtml(s)}</span>`)
                  .join('')}</div>`
              : ''
          }
          ${
            team.templateSubstituteNote
              ? `<div class="substitute-line">平替方案：${escapeHtml(team.templateSubstituteNote)}</div>`
              : ''
          }
          ${team.manualTip ? `<div>手操要点：${escapeHtml(team.manualTip)}</div>` : ''}
          ${warnings.map((w) => `<div class="warning-line">⚠ ${escapeHtml(w)}</div>`).join('')}
        </div>
      </div>
    </article>
  `;
}

function renderSquadsBoard() {
  const result = state.squadResult;
  const box = getCurrentBox();
  const treasureSet = new Set(box.treasureIds);
  const limitBreaks = box.limitBreaks || {};

  dom.modeTabs.querySelectorAll('.mode-tab').forEach((btn) => {
    const active = btn.dataset.mode === state.activeMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const isInterception = state.activeMode === 'interception';
  dom.bossElementBar.classList.toggle('is-hidden', !isInterception);
  dom.interceptionBossChips.querySelectorAll('.el-chip').forEach((chip) => {
    chip.classList.toggle('is-active', chip.dataset.bossId === state.interceptionBoss);
  });
  dom.bossElementChips.querySelectorAll('.el-chip').forEach((chip) => {
    chip.classList.toggle('is-active', chip.dataset.bossEl === state.bossElement);
  });

  const activeBossMeta =
    result?.modes?.interception?.bossMeta ||
    (Array.isArray(INTERCEPTION_BOSSES)
      ? INTERCEPTION_BOSSES.find((b) => b.id === state.interceptionBoss)
      : null);
  if (isInterception && activeBossMeta && activeBossMeta.id !== 'all') {
    dom.interceptionBossSummary.classList.remove('is-hidden');
    dom.interceptionBossSummary.textContent = `${activeBossMeta.nameCn} · ${activeBossMeta.mechanicTag || '专属攻坚'}`;
  } else {
    dom.interceptionBossSummary.classList.add('is-hidden');
  }

  // 空 Box 大气活动视觉引导卡
  if (box.ownedIds.length === 0) {
    dom.modeInlineStatus.classList.add('is-hidden');
    dom.modeMetaBar.classList.add('is-hidden');
    const heroBgUrl = getHeroBannerUrl(state.server);
    dom.squadsContainer.innerHTML = `
      <div class="hero-empty-card">
        ${
          heroBgUrl
            ? `<img class="hero-empty-bg" src="${escapeHtml(heroBgUrl)}" alt="官方活动视觉" data-fallback-img="1" />`
            : ''
        }
        <div class="hero-empty-scrim"></div>
        <div class="hero-empty-content">
          <span class="hero-empty-badge">${escapeHtml(getServerMeta(state.server).name)}</span>
          <h2 class="hero-empty-title">上传截图，生成六大玩法配队</h2>
          <p class="hero-empty-desc">一次最多选 20 张妮姬列表截图，自动 3 张/批流式识图与星级回填；覆盖推图、异常拦截 5 大 Boss、个突 5 队与竞技场。</p>
          <div class="hero-empty-actions">
            <button type="button" class="btn btn-primary btn-lg" data-empty-action="goto-upload">上传 Box 截图（最多 20 张）</button>
            <button type="button" class="btn btn-hero-glass btn-lg" data-empty-action="load-demo">加载示例 Box 立即预览</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const modeData = result?.modes?.[state.activeMode];
  const isMultiTeam = ['soloRaid', 'unionRaid', 'pvp'].includes(state.activeMode);
  const conflicts = modeData?.sharedConflictCount ?? 0;

  if (isMultiTeam && conflicts === 0) {
    dom.modeInlineStatus.classList.remove('is-hidden');
    dom.modeInlineStatus.textContent = '✓ 无重复';
  } else {
    dom.modeInlineStatus.classList.add('is-hidden');
  }

  const warnMsgs = [];
  if (isMultiTeam && conflicts > 0) warnMsgs.push(`检测到 ${conflicts} 处角色冲突`);
  if (modeData?.missingNotice) warnMsgs.push(modeData.missingNotice);
  if (warnMsgs.length > 0) {
    dom.modeMetaBar.classList.remove('is-hidden');
    dom.modeMetaBar.textContent = warnMsgs.join(' · ');
  } else {
    dom.modeMetaBar.classList.add('is-hidden');
  }

  const htmlParts = [];
  if (state.activeMode === 'pvp') {
    let seq = 1;
    if (modeData?.rookieTeam) {
      htmlParts.push('<div class="squad-group-title">新人竞技场</div>');
      htmlParts.push(renderTeamCardHtml(modeData.rookieTeam, seq++, treasureSet, limitBreaks));
    }
    const spTeams = Array.isArray(modeData?.spTeams) ? modeData.spTeams : [];
    if (spTeams.length > 0) {
      htmlParts.push(`<div class="squad-group-title">特殊竞技场 · ${spTeams.length} 队</div>`);
      spTeams.forEach((team) => {
        htmlParts.push(renderTeamCardHtml(team, seq++, treasureSet, limitBreaks));
      });
    }
  } else if (state.activeMode === 'tower') {
    const towers = modeData?.towers || {};
    ['elysion', 'missilis', 'tetra', 'pilgrim'].forEach((mfgKey, idx) => {
      const entry = towers[mfgKey];
      const mfgMeta = getMfgMeta(mfgKey);
      const team = entry && Array.isArray(entry.members) ? entry : entry?.team || entry?.teams?.[0] || null;
      if (team && Array.isArray(team.members) && team.members.length > 0) {
        htmlParts.push(
          renderTeamCardHtml({ ...team, name: team.name || `${mfgMeta.name}企业塔` }, idx + 1, treasureSet, limitBreaks)
        );
      } else {
        htmlParts.push(`
          <article class="team-card">
            <div class="team-card-head">
              <div class="team-title-group">
                <span class="team-idx">0${idx + 1}</span>
                <h3 class="team-name">${escapeHtml(mfgMeta.name)}企业塔</h3>
              </div>
              <span class="cycle-badge is-bad">暂未凑齐可用队员</span>
            </div>
          </article>
        `);
      }
    });
  } else {
    const teams = Array.isArray(modeData?.teams) ? modeData.teams : [];
    teams.forEach((team, idx) => {
      htmlParts.push(renderTeamCardHtml(team, idx + 1, treasureSet, limitBreaks));
    });
  }

  dom.squadsContainer.innerHTML =
    htmlParts.length > 0
      ? htmlParts.join('')
      : `<div class="panel"><p class="section-sub" style="margin:0;">当前角色尚不足以组成「${escapeHtml(
          MODE_LABELS[state.activeMode] || state.activeMode
        )}」阵容，请前往「图鉴」补充更多妮姬。</p></div>`;
}

/* ==========================================================================
   TAB 2：20 张分批识图 & 浏览/批量勾选分离图鉴墙
   ========================================================================== */

function renderFilePreviews() {
  const count = state.selectedFiles.length;
  dom.fileCountChip.textContent = `${count} / ${MAX_UPLOAD_FILES}`;
  dom.btnClearFiles.classList.toggle('is-hidden', count === 0);
  dom.filePreviewGrid.classList.toggle('is-hidden', count === 0);

  if (count === 0) {
    dom.filePreviewGrid.innerHTML = '';
    return;
  }

  dom.filePreviewGrid.innerHTML = state.selectedFiles
    .map(
      (item, idx) => `
      <div class="preview-item">
        <img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}" />
        <button type="button" class="preview-remove" data-remove-file="${idx}" aria-label="移除截图">×</button>
      </div>
    `
    )
    .join('');
}

function addFiles(fileList) {
  if (state.isRecognizing) {
    showToast('正在识图中，请等待完成或点击清空取消', 'warn');
    return;
  }
  const incoming = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
  if (incoming.length === 0) {
    showToast('请选择图片格式文件（PNG / JPG / WEBP）', 'warn');
    return;
  }

  const oversized = incoming.filter((f) => f.size > MAX_SINGLE_FILE_BYTES);
  const validSized = incoming.filter((f) => f.size <= MAX_SINGLE_FILE_BYTES);
  if (validSized.length === 0) {
    showToast('单张截图超过 12MB 上限，请压缩后再试', 'warn');
    return;
  }

  const remaining = MAX_UPLOAD_FILES - state.selectedFiles.length;
  if (remaining <= 0) {
    showToast(`单次最多选择 ${MAX_UPLOAD_FILES} 张截图`, 'warn');
    return;
  }

  const accepted = validSized.slice(0, remaining);
  accepted.forEach((file) => {
    state.selectedFiles.push({
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    });
  });

  if (oversized.length > 0) {
    showToast(`已跳过 ${oversized.length} 张超过 12MB 的图片，其余 ${accepted.length} 张已加入`, 'warn');
  } else if (validSized.length > remaining) {
    showToast(`已添加前 ${remaining} 张（上限 ${MAX_UPLOAD_FILES} 张）`, 'warn');
  }
  if (accepted.length > 0 && state.uploadCollapsed) {
    setUploadCollapsed(false);
  }
  renderFilePreviews();
}

function removeFileAt(index) {
  if (state.isRecognizing) {
    showToast('正在识图中，请等待完成或点击清空取消', 'warn');
    return;
  }
  const removed = state.selectedFiles.splice(index, 1)[0];
  if (removed?.url) URL.revokeObjectURL(removed.url);
  renderFilePreviews();
}

function clearAllFiles() {
  const wasRecognizing = state.isRecognizing;
  if (wasRecognizing) {
    cancelPendingRecognize();
  }
  state.selectedFiles.forEach((item) => {
    if (item.url) URL.revokeObjectURL(item.url);
  });
  state.selectedFiles = [];
  if (dom.fileInput) dom.fileInput.value = '';
  renderFilePreviews();
  if (wasRecognizing) {
    showToast('已取消当前识图并清空待传截图', 'warn');
  }
}

function remapBatchImageIndices(text, batchOffset) {
  if (!text || batchOffset <= 0) return String(text || '');
  return String(text).replace(/(第\s*|图片\s*|图\s*)(\d+)(\s*张)?/g, (m, prefix, numStr, suffix = '') => {
    const n = Number(numStr);
    if (!Number.isFinite(n) || n <= 0 || n > BATCH_SIZE) return m;
    return `${prefix}${batchOffset + n}${suffix}`;
  });
}

function showRecognizeResult({ type, title, detailsHtml, actionsHtml = '' }) {
  dom.recognizeResult.className = `result-banner is-${type}`;
  dom.recognizeResult.innerHTML = `
    <div class="result-banner-head">${escapeHtml(title)}</div>
    ${detailsHtml ? `<div class="result-banner-details">${detailsHtml}</div>` : ''}
    ${actionsHtml ? `<div class="result-banner-actions">${actionsHtml}</div>` : ''}
  `;
}

/**
 * 统一汇总渲染函数：完整处理全部完成与中途批次失败（保留已入库数、跨服补录按钮、失败警告与剩余张数）
 */
function renderBatchRecognizeSummary({
  requestServer,
  totalFiles,
  processedFiles,
  completedBatches,
  totalBatches,
  totalSlices,
  totalFailedSlices,
  totalElapsedMs,
  aggMatchedIds,
  aggNewlyAddedIds,
  aggDuplicateHits,
  aggLbUpdatedIds,
  aggTreasureAutoIds,
  aggSliceWarnings,
  aggUnmatched,
  aggCrossIgnored,
  aggCrossMatchesMap,
  abortError = null,
}) {
  const targetBox = state.boxes[requestServer];
  const remainingFiles = Math.max(0, totalFiles - processedFiles);
  const elapsedSec = `${(totalElapsedMs / 1000).toFixed(1)}s`;
  const extraFillNotes = [];
  if (aggLbUpdatedIds.size > 0) extraFillNotes.push(`自动回填 ${aggLbUpdatedIds.size} 位星级`);
  if (aggTreasureAutoIds.size > 0) extraFillNotes.push(`自动点亮 ${aggTreasureAutoIds.size} 位珍藏`);
  const extraSuffix = extraFillNotes.length > 0 ? ` · ${extraFillNotes.join('、')}` : '';

  const detailLines = [
    `已处理 <strong>${processedFiles} / ${totalFiles}</strong> 张截图（${completedBatches}/${totalBatches} 批 · ${escapeHtml(
      elapsedSec
    )}）`,
    `累计命中 <strong>${aggMatchedIds.size}</strong> 位妮姬（本次新增 <strong>${aggNewlyAddedIds.size}</strong> 位，去重 ${aggDuplicateHits} 次${escapeHtml(
      extraSuffix
    )}）。`,
  ];

  if (abortError) {
    detailLines.push(
      `<div class="slice-warn-box">⚠ ${escapeHtml(abortError)}${
        remainingFiles > 0 ? `（仍有 ${remainingFiles} 张截图未处理，此前已识别角色已安全保存）` : ''
      }</div>`
    );
  }

  if (totalFailedSlices > 0) {
    const warnDetail =
      aggSliceWarnings.length > 0 ? `（${escapeHtml(aggSliceWarnings.slice(0, 2).join('；'))}）` : '';
    detailLines.push(
      `<div class="slice-warn-box">⚠ 有 ${totalFailedSlices} 处区域识别失败，建议补拍或下方手动核对${warnDetail}</div>`
    );
  }

  const uniqueCross = Array.from(aggCrossMatchesMap.values());
  if (uniqueCross.length > 0) {
    const ownedNow = new Set(targetBox.ownedIds);
    const chipsHtml = uniqueCross
      .map((cm) => {
        const already = ownedNow.has(cm.id);
        const label = publicText(cm.nameCn || cm.nameGlobal || cm.rawName || cm.id);
        return `<button type="button" class="cross-add-btn ${already ? 'is-added' : ''}" data-force-add-id="${escapeHtml(
          cm.id
        )}" data-force-add-server="${escapeHtml(requestServer)}" ${already ? 'disabled' : ''}>${
          already ? `✓ 已加入 ${escapeHtml(label)}` : `+ ${escapeHtml(label)}（仍加入本服 Box）`
        }</button>`;
      })
      .join('');
    const addAllBtn =
      uniqueCross.length > 1
        ? `<button type="button" class="cross-add-btn cross-add-btn--all" data-force-add-all="${escapeHtml(
            uniqueCross.map((c) => c.id).join(',')
          )}" data-force-add-server="${escapeHtml(requestServer)}">+ 全部仍加入本服 Box</button>`
        : '';
    detailLines.push(
      `<div class="cross-server-box">
        <div class="cross-server-title">检测到 ${uniqueCross.length} 位暂未标记本服实装的妮姬（若本服已实装可一键补录）：</div>
        <div class="cross-server-chips">${chipsHtml}${addAllBtn}</div>
      </div>`
    );
  } else if (aggCrossIgnored.size > 0) {
    const list = Array.from(aggCrossIgnored);
    detailLines.push(
      `跨服忽略：${escapeHtml(list.slice(0, 8).join('、'))}${list.length > 8 ? ` 等 ${list.length} 项` : ''}`
    );
  }

  if (aggUnmatched.size > 0) {
    const list = Array.from(aggUnmatched);
    detailLines.push(
      `未匹配文本：${escapeHtml(list.slice(0, 8).join('、'))}${list.length > 8 ? ` 等 ${list.length} 项` : ''}`
    );
  }

  const bannerType = abortError ? 'error' : totalFailedSlices > 0 ? 'warning' : 'success';
  const title = abortError
    ? `分批识图中途中断（已入库 ${aggMatchedIds.size} 位，剩余 ${remainingFiles} 张未处理）`
    : totalFailedSlices > 0
      ? `分批识图完成（部分区域识别失败）· 共命中 ${aggMatchedIds.size} 位`
      : `识图完成！已同步 ${aggMatchedIds.size} 位妮姬到${getServerMeta(requestServer).shortName} Box`;

  showRecognizeResult({
    type: bannerType,
    title,
    detailsHtml: detailLines.join('<br />'),
    actionsHtml:
      aggMatchedIds.size > 0
        ? `<button type="button" class="btn btn-primary btn-sm" data-result-action="goto-squads">立即查看推荐配队</button>`
        : `<button type="button" class="btn btn-outline btn-sm" data-result-action="open-settings">检查识图设置</button>`,
  });
}

async function handleRecognize() {
  if (state.isRecognizing) return;
  if (state.selectedFiles.length === 0) {
    showToast('请先选择 1~20 张妮姬列表截图', 'warn');
    dom.dropzone.focus();
    return;
  }

  const requestServer = state.server;
  const reqSeq = ++state.recognizeReqSeq;
  const abortController = new AbortController();
  state.recognizeAbortController = abortController;
  const allFiles = state.selectedFiles.map((f) => f.file);
  const accuracyMode = state.highAccuracy ? 'high' : 'standard';

  const batches = [];
  for (let i = 0; i < allFiles.length; i += BATCH_SIZE) {
    batches.push({ files: allFiles.slice(i, i + BATCH_SIZE), offset: i });
  }
  const totalBatches = batches.length;

  state.isRecognizing = true;
  dom.btnRecognize.disabled = true;
  dom.recognizeSpinner.classList.remove('is-hidden');
  dom.btnRecognizeText.textContent = totalBatches > 1 ? `分批识图中 (1/${totalBatches})...` : '正在识图中...';
  dom.recognizeResult.classList.add('is-hidden');

  const aggMatchedIds = new Set();
  const aggNewlyAddedIds = new Set();
  const aggLbUpdatedIds = new Set();
  const aggTreasureAutoIds = new Set();
  const aggUnmatched = new Set();
  const aggCrossIgnored = new Set();
  const aggCrossMatchesMap = new Map();
  const aggSliceWarnings = [];
  let totalSlices = 0;
  let totalFailedSlices = 0;
  let aggDuplicateHits = 0;
  let totalElapsedMs = 0;
  let processedFiles = 0;
  let completedBatches = 0;

  updateBatchProgress(`正在识别第 1/${totalBatches} 批（共 ${allFiles.length} 张）...`, 8);

  try {
    for (let b = 0; b < totalBatches; b++) {
      if (reqSeq !== state.recognizeReqSeq || requestServer !== state.server) return;

      const batchNum = b + 1;
      const batch = batches[b];
      dom.btnRecognizeText.textContent =
        totalBatches > 1 ? `分批识图中 (${batchNum}/${totalBatches})...` : '正在识图中...';
      updateBatchProgress(
        `正在识别第 ${batchNum}/${totalBatches} 批 · 已累计命中 ${aggMatchedIds.size} 位`,
        Math.max(10, Math.round((b / totalBatches) * 92))
      );

      const res = await recognizeScreenshots({
        files: batch.files,
        server: requestServer,
        provider: state.customApi.provider || 'auto',
        accuracy: accuracyMode,
        customConfig: state.customApi,
        signal: abortController.signal,
      });

      if (reqSeq !== state.recognizeReqSeq || requestServer !== state.server) return;

      if (!res.ok) {
        hideBatchProgress();
        if (res.code === 'NO_API_KEY' && completedBatches === 0) {
          showRecognizeResult({
            type: 'warning',
            title: '识图服务尚未配置',
            detailsHtml: escapeHtml(
              '请前往右上角设置完成识图服务配置，或先加载示例 Box 体验全玩法配队。'
            ),
            actionsHtml: `
              <button type="button" class="btn btn-primary btn-sm" data-result-action="open-settings">打开设置</button>
              <button type="button" class="btn btn-outline btn-sm" data-result-action="load-demo">先加载示例 Box</button>
            `,
          });
          return;
        }

        const reason = res.httpStatus === 429 ? '请求频繁，请稍后重试'
          : res.code === 'NO_API_KEY' ? '请检查服务设置' : '识别失败，请稍后重试';
        const errText = `第 ${batchNum}/${totalBatches} 批${reason}`;
        renderBatchRecognizeSummary({
          requestServer,
          totalFiles: allFiles.length,
          processedFiles,
          completedBatches,
          totalBatches,
          totalSlices,
          totalFailedSlices,
          totalElapsedMs,
          aggMatchedIds,
          aggNewlyAddedIds,
          aggDuplicateHits,
          aggLbUpdatedIds,
          aggTreasureAutoIds,
          aggSliceWarnings,
          aggUnmatched,
          aggCrossIgnored,
          aggCrossMatchesMap,
          abortError: errText,
        });
        return;
      }

      processedFiles += batch.files.length;
      completedBatches += 1;
      totalSlices += Number(res.sliceCount) || 0;
      totalFailedSlices += Number(res.failedSlices) || 0;
      aggDuplicateHits += Number(res.duplicatesRemoved) || 0;
      totalElapsedMs += Number(res.elapsedMs) || 0;

      if (Array.isArray(res.sliceWarnings)) {
        res.sliceWarnings.forEach((w) => aggSliceWarnings.push(remapBatchImageIndices(publicText(w), batch.offset)));
      }
      if (Array.isArray(res.unmatched)) res.unmatched.forEach((u) => aggUnmatched.add(publicText(u)));
      if (Array.isArray(res.crossServerIgnored)) res.crossServerIgnored.forEach((c) => aggCrossIgnored.add(publicText(c)));
      if (Array.isArray(res.crossServerMatches)) {
        res.crossServerMatches.forEach((cm) => {
          if (cm?.id && !aggCrossMatchesMap.has(cm.id)) aggCrossMatchesMap.set(cm.id, cm);
        });
      }

      const matched = Array.isArray(res.matched) ? res.matched : [];
      const targetBox = state.boxes[requestServer];
      if (!targetBox.limitBreaks || typeof targetBox.limitBreaks !== 'object') targetBox.limitBreaks = {};
      const prevSet = new Set(targetBox.ownedIds);
      const treasureSet = new Set(targetBox.treasureIds);

      for (const item of matched) {
        if (!item?.id) continue;
        if (aggMatchedIds.has(item.id)) {
          aggDuplicateHits += 1;
        } else {
          aggMatchedIds.add(item.id);
        }
        if (!prevSet.has(item.id)) {
          prevSet.add(item.id);
          aggNewlyAddedIds.add(item.id);
        }
        if (item.limitBreak !== null && item.limitBreak !== undefined) {
          const parsedLb = Math.max(0, Math.min(10, Math.round(Number(item.limitBreak))));
          if (!Number.isNaN(parsedLb) && parsedLb > 0) {
            const prevLb = Number(targetBox.limitBreaks[item.id]) || 0;
            if (parsedLb > prevLb) {
              targetBox.limitBreaks[item.id] = parsedLb;
              aggLbUpdatedIds.add(item.id);
            }
          }
        }
        if (item.hasTreasure === true) {
          const nikke = resolveNikkeById(item.id);
          if (nikke?.hasTreasure && !treasureSet.has(item.id)) {
            treasureSet.add(item.id);
            aggTreasureAutoIds.add(item.id);
          }
        }
      }

      targetBox.ownedIds = Array.from(prevSet);
      targetBox.treasureIds = Array.from(treasureSet);
      saveBoxForServer(requestServer, targetBox);
      state.newlyMatchedIds = new Set(aggNewlyAddedIds);
      recomputeAndRender();

      updateBatchProgress(
        batchNum < totalBatches
          ? `已完成 ${batchNum}/${totalBatches} 批 · 已累计命中 ${aggMatchedIds.size} 位`
          : `全部 ${totalBatches} 批完成 · 共命中 ${aggMatchedIds.size} 位`,
        Math.round((batchNum / totalBatches) * 100)
      );
    }

    if (reqSeq !== state.recognizeReqSeq || requestServer !== state.server) return;

    renderBatchRecognizeSummary({
      requestServer,
      totalFiles: allFiles.length,
      processedFiles,
      completedBatches,
      totalBatches,
      totalSlices,
      totalFailedSlices,
      totalElapsedMs,
      aggMatchedIds,
      aggNewlyAddedIds,
      aggDuplicateHits,
      aggLbUpdatedIds,
      aggTreasureAutoIds,
      aggSliceWarnings,
      aggUnmatched,
      aggCrossIgnored,
      aggCrossMatchesMap,
    });
    showToast(`识图完成，新增 ${aggNewlyAddedIds.size} 位妮姬`, totalFailedSlices > 0 ? 'warn' : 'ok');
  } catch (err) {
    if (reqSeq !== state.recognizeReqSeq || requestServer !== state.server) return;
    hideBatchProgress();
    renderBatchRecognizeSummary({
      requestServer,
      totalFiles: allFiles.length,
      processedFiles,
      completedBatches,
      totalBatches,
      totalSlices,
      totalFailedSlices,
      totalElapsedMs,
      aggMatchedIds,
      aggNewlyAddedIds,
      aggDuplicateHits,
      aggLbUpdatedIds,
      aggTreasureAutoIds,
      aggSliceWarnings,
      aggUnmatched,
      aggCrossIgnored,
      aggCrossMatchesMap,
      abortError: '网络连接异常，请稍后重试',
    });
  } finally {
    if (reqSeq === state.recognizeReqSeq) {
      state.isRecognizing = false;
      state.recognizeAbortController = null;
      dom.btnRecognize.disabled = false;
      dom.recognizeSpinner.classList.add('is-hidden');
      dom.btnRecognizeText.textContent = '开始识别我的妮姬';
    }
  }
}

function forceAddCrossServerIds(ids, targetServer) {
  const srv = targetServer === 'global' ? 'global' : 'cn';
  if (srv !== state.server) return;
  const box = state.boxes[srv];
  if (!Array.isArray(box.overrideIds)) box.overrideIds = [];
  const ownedSet = new Set(box.ownedIds);
  const overrideSet = new Set(box.overrideIds);
  let addedCount = 0;

  for (const id of ids) {
    const nikke = resolveNikkeById(id);
    if (!nikke) continue;
    const wasOwned = ownedSet.has(id);
    const wasOverride = overrideSet.has(id);
    if (!wasOwned) {
      ownedSet.add(id);
      state.newlyMatchedIds.add(id);
    }
    if (!Array.isArray(nikke.servers) || !nikke.servers.includes(srv)) {
      overrideSet.add(id);
    }
    if (!wasOwned || !wasOverride) addedCount += 1;
  }

  if (addedCount > 0) {
    box.ownedIds = Array.from(ownedSet);
    box.overrideIds = Array.from(overrideSet);
    saveBoxForServer(srv, box);
    recomputeAndRender();
    showToast(`已补录 ${addedCount} 位妮姬`, 'ok');
  }
}

function initManufacturerFilterChips() {
  const chips = [
    `<button type="button" class="filter-chip is-active" data-mfg="all">全部企业</button>`,
    ...MANUFACTURERS.map((mfgId) => {
      const m = getMfgMeta(mfgId);
      return `<button type="button" class="filter-chip" data-mfg="${escapeHtml(mfgId)}">${escapeHtml(m.name)}</button>`;
    }),
  ];
  dom.boxMfgFilters.innerHTML = chips.join('');
}

function computeSortedBoxRoster() {
  const baseRoster = getServerLiveRoster(state.server);
  const box = getCurrentBox();
  const ownedSet = new Set(box.ownedIds);
  const overrideSet = new Set(Array.isArray(box.overrideIds) ? box.overrideIds : []);
  const baseIdSet = new Set(baseRoster.map((n) => n.id));
  const extraOverrides = [];
  for (const id of overrideSet) {
    if (baseIdSet.has(id)) continue;
    const nikke = resolveNikkeById(id);
    if (nikke) extraOverrides.push(nikke);
  }
  const combined = [...extraOverrides, ...baseRoster];

  if (state.batchEditMode && state.batchSortOrderIds.length > 0) {
    const orderMap = new Map(state.batchSortOrderIds.map((id, i) => [id, i]));
    combined.sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
  } else {
    combined.sort((a, b) => {
      const aNew = state.newlyMatchedIds.has(a.id) ? 1 : 0;
      const bNew = state.newlyMatchedIds.has(b.id) ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;
      const aOwned = ownedSet.has(a.id) ? 1 : 0;
      const bOwned = ownedSet.has(b.id) ? 1 : 0;
      if (aOwned !== bOwned) return bOwned - aOwned;
      return (b.scores?.campaign || 0) + (b.scores?.raid || 0) - ((a.scores?.campaign || 0) + (a.scores?.raid || 0));
    });
  }

  return { roster: combined, baseIdSet };
}

function setBatchEditMode(enabled) {
  state.batchEditMode = Boolean(enabled);
  if (state.batchEditMode) {
    // 进入批量勾选态时冻结当前排序，防止点选时卡片乱跳
    const { roster } = computeSortedBoxRoster();
    state.batchSortOrderIds = roster.map((n) => n.id);
  } else {
    state.batchSortOrderIds = [];
  }
  dom.btnBatchEdit.setAttribute('aria-pressed', String(state.batchEditMode));
  dom.btnBatchEdit.className = state.batchEditMode ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  dom.btnBatchEdit.textContent = state.batchEditMode ? '完成' : '批量勾选';
  dom.batchModeBanner.classList.toggle('is-hidden', !state.batchEditMode);
  renderBoxSummaryAndGrid();
}

function renderBoxSummaryAndGrid() {
  const { roster, baseIdSet } = computeSortedBoxRoster();
  const box = getCurrentBox();
  const ownedSet = new Set(box.ownedIds);
  const treasureSet = new Set(box.treasureIds);
  const overrideSet = new Set(Array.isArray(box.overrideIds) ? box.overrideIds : []);
  const limitBreaks = box.limitBreaks || {};

  dom.boxRosterTotal.textContent = String(roster.length);
  dom.boxOwnedTotal.textContent = String(box.ownedIds.length);
  dom.boxTreasureTotal.textContent = String(box.treasureIds.length);

  if (state.newlyMatchedIds.size > 0) {
    dom.boxNewBadge.textContent = `新增 ${state.newlyMatchedIds.size}`;
    dom.boxNewBadge.classList.remove('is-hidden');
  } else {
    dom.boxNewBadge.classList.add('is-hidden');
  }

  const keyword = state.boxSearch.trim().toLowerCase();
  const filtered = roster.filter((n) => {
    if (state.boxQuickFilter === 'owned' && !ownedSet.has(n.id)) return false;
    if (state.boxQuickFilter === 'treasure' && !n.hasTreasure) return false;
    if (['b1', 'b2', 'b3'].includes(state.boxQuickFilter) && !matchesBurstFilter(n, state.boxQuickFilter)) {
      return false;
    }
    if (state.boxMfgFilter !== 'all' && n.manufacturer !== state.boxMfgFilter) return false;

    if (keyword) {
      const hay = [n.nameCn, getShortName(n), n.nameGlobal, n.id, ...(Array.isArray(n.aliases) ? n.aliases : [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    dom.boxGrid.innerHTML = `<p class="section-sub" style="grid-column:1/-1;text-align:center;padding:20px 0;">没有匹配到符合条件的妮姬。</p>`;
    return;
  }

  // 纯净真头像图鉴墙：彻底砍掉卡片上的 <select> 下拉和小 i 按钮
  dom.boxGrid.innerHTML = filtered
    .map((n) => {
      const isOwned = ownedSet.has(n.id);
      const isNew = state.newlyMatchedIds.has(n.id);
      const isOverride = overrideSet.has(n.id) && !baseIdSet.has(n.id);
      const isTreasureOn = isOwned && n.hasTreasure && treasureSet.has(n.id);
      const lbBadge = isOwned ? formatLimitBreakBadge(limitBreaks[n.id]) : '';
      const burst = formatBurstInfo(null, n.burst);
      const shortName = getShortName(n);

      return `
        <button
          type="button"
          class="box-portrait-card ${isOwned ? 'is-owned' : ''} ${isNew ? 'is-newly-matched' : ''}"
          data-box-card="${escapeHtml(n.id)}"
          aria-pressed="${isOwned}"
          title="${escapeHtml(state.batchEditMode ? `点击切换 ${n.nameCn} 拥有状态` : `点击查看/编辑 ${n.nameCn}`)}"
        >
          <div class="box-portrait-frame">
            ${renderPortraitMediaHtml(n)}
            <div class="portrait-top-bar">
              <span style="display:inline-flex;align-items:center;gap:3px;">
                <span class="burst-pill ${burst.cls}">${escapeHtml(burst.label)}</span>
                ${isOverride ? '<span class="override-pill">补录</span>' : ''}
              </span>
              ${
                state.batchEditMode
                  ? `<span class="box-check-badge" aria-hidden="true">✓</span>`
                  : isTreasureOn
                    ? '<span class="portrait-star" title="已开珍藏品">★</span>'
                    : ''
              }
            </div>
            ${lbBadge ? `<span class="portrait-lb-corner">${escapeHtml(lbBadge)}</span>` : ''}
          </div>
          <span class="box-card-name">${escapeHtml(shortName)}</span>
        </button>
      `;
    })
    .join('');
}

function toggleOwned(nikkeId) {
  const box = getCurrentBox();
  if (!box.limitBreaks || typeof box.limitBreaks !== 'object') box.limitBreaks = {};
  if (!Array.isArray(box.overrideIds)) box.overrideIds = [];
  const idx = box.ownedIds.indexOf(nikkeId);
  if (idx >= 0) {
    box.ownedIds.splice(idx, 1);
    box.treasureIds = box.treasureIds.filter((id) => id !== nikkeId);
    box.overrideIds = box.overrideIds.filter((id) => id !== nikkeId);
    delete box.limitBreaks[nikkeId];
    state.newlyMatchedIds.delete(nikkeId);
  } else {
    box.ownedIds.push(nikkeId);
  }
  saveCurrentBox();
  recomputeAndRender();
}

function setLimitBreak(nikkeId, value) {
  const box = getCurrentBox();
  if (!box.ownedIds.includes(nikkeId)) return;
  if (!box.limitBreaks || typeof box.limitBreaks !== 'object') box.limitBreaks = {};
  const clamped = Math.max(0, Math.min(10, Math.round(Number(value) || 0)));
  if (clamped <= 0) {
    delete box.limitBreaks[nikkeId];
  } else {
    box.limitBreaks[nikkeId] = clamped;
  }
  saveCurrentBox();
  recomputeAndRender();
}

function toggleTreasure(nikkeId) {
  const box = getCurrentBox();
  if (!box.ownedIds.includes(nikkeId)) return;
  const idx = box.treasureIds.indexOf(nikkeId);
  if (idx >= 0) {
    box.treasureIds.splice(idx, 1);
  } else {
    box.treasureIds.push(nikkeId);
  }
  saveCurrentBox();
  recomputeAndRender();
}

function executeLoadDemoBox() {
  invalidatePendingRequests({ clearRecognizeBanner: true });
  const demoIds = DEMO_BOXES?.[state.server] || [];
  const box = {
    ownedIds: [...demoIds],
    treasureIds: [],
    limitBreaks: {},
    overrideIds: [],
    updatedAt: Date.now(),
  };
  state.newlyMatchedIds.clear();
  if (state.batchEditMode) setBatchEditMode(false);
  saveBoxForServer(state.server, box);
  recomputeAndRender();
  showToast(`已加载${getServerMeta(state.server).shortName}示例 Box（${box.ownedIds.length} 位）`, 'ok');
}

function requestLoadDemoBox() {
  const box = getCurrentBox();
  if (box.ownedIds.length > 0) {
    openConfirmDialog({
      title: '覆盖当前 Box？',
      message: `当前「${getServerMeta(state.server).name}」已录入 ${box.ownedIds.length} 位妮姬，加载示例 Box 将覆盖现有角色与练度数据，确定继续吗？`,
      okLabel: '覆盖加载示例',
      onConfirm: executeLoadDemoBox,
    });
  } else {
    executeLoadDemoBox();
  }
}

function executeClearCurrentServerBox() {
  invalidatePendingRequests({ clearRecognizeBanner: true });
  const box = { ownedIds: [], treasureIds: [], limitBreaks: {}, overrideIds: [], updatedAt: Date.now() };
  state.newlyMatchedIds.clear();
  if (state.batchEditMode) setBatchEditMode(false);
  saveBoxForServer(state.server, box);
  recomputeAndRender();
  showToast(`已清空${getServerMeta(state.server).shortName} Box`);
}

function requestClearCurrentServerBox() {
  const box = getCurrentBox();
  if (box.ownedIds.length === 0) {
    showToast('当前服务器 Box 已经是空的');
    return;
  }
  openConfirmDialog({
    title: '清空当前服 Box？',
    message: `当前「${getServerMeta(state.server).name}」已录入 ${box.ownedIds.length} 位妮姬，清空后无法恢复（另一服数据不受影响），确定清空吗？`,
    okLabel: '确认清空',
    onConfirm: executeClearCurrentServerBox,
  });
}

/* ==========================================================================
   TAB 3：活动（主推 62/38 Hero + 12% 轻遮罩 CG + 4 项精简上新 + 原位复制 CDK）
   ========================================================================== */

function getActivityStatusInfo(status) {
  if (status === 'live') return { label: '进行中', cls: 'event-status-badge--live' };
  if (status === 'ending_soon') return { label: '即将结束', cls: 'event-status-badge--ending_soon' };
  return { label: '即将开启', cls: 'event-status-badge--upcoming' };
}

function getPullAdviceClass(advice) {
  const s = String(advice || '');
  if (s.includes('必抽') || s.includes('金票') || s.includes('必冲')) return 'pull-advice-pill--must';
  if (s.includes('补强') || s.includes('按Box')) return 'pull-advice-pill--box';
  return 'pull-advice-pill--skip';
}

function updateEventsPager() {
  const grid = dom.eventsActivitiesList;
  const total = grid?.children?.length || 0;
  if (total <= 1 || window.innerWidth > 768) {
    dom.eventsPagerPill.classList.add('is-hidden');
    return;
  }
  const cardWidth = grid.children[0]?.getBoundingClientRect().width || 320;
  const current = Math.min(total, Math.max(1, Math.round(grid.scrollLeft / (cardWidth + 10)) + 1));
  dom.eventsPagerPill.textContent = `${current} / ${total}`;
  dom.eventsPagerPill.classList.remove('is-hidden');
}

function renderEventsGallery() {
  const feed = state.liveEventsCache[state.server] || getEventsFeedForServer(state.server);
  if (!feed) return;

  const activities = Array.isArray(feed.activities) ? feed.activities : [];
  const upcoming = Array.isArray(feed.upcomingNikkes) ? feed.upcomingNikkes : [];
  const giftCodes = Array.isArray(feed.giftCodes) ? feed.giftCodes : [];

  dom.eventsHeadline.textContent = feed.headline || `${getServerMeta(state.server).name} 版本活动与上新速览`;
  dom.eventsUpdatedChip.textContent = `更新：${feed.updatedAt || '--'}`;
  dom.eventsNikkeCount.textContent = `${upcoming.length} 位`;

  dom.eventsActivitiesList.innerHTML = activities
    .map((act, idx) => {
      const st = getActivityStatusInfo(act.status);
      const highlights = Array.isArray(act.highlights) ? act.highlights.slice(0, 2) : [];
      const bannerUrl = getEventBannerUrl(act, state.server);
      const isHero = idx === 0 && activities.length > 1;
      return `
        <article class="event-cg-card ${isHero ? 'event-cg-card--hero' : ''}">
          <div class="event-cg-media">
            ${
              bannerUrl
                ? `<img class="event-cg-img" src="${escapeHtml(bannerUrl)}" alt="${escapeHtml(
                    act.title
                  )}" loading="lazy" decoding="async" data-fallback-img="1" />`
                : ''
            }
            <div class="event-cg-scrim"></div>
            <div class="event-cg-overlay">
              <span class="event-status-badge ${st.cls}">${escapeHtml(st.label)}</span>
              ${act.period ? `<span class="event-cg-period">${escapeHtml(act.period)}</span>` : ''}
            </div>
          </div>
          <div class="event-cg-body">
            <h3 class="event-cg-title">${escapeHtml(act.title)}</h3>
            ${act.summary ? `<p class="event-cg-summary">${escapeHtml(act.summary)}</p>` : ''}
            ${
              highlights.length > 0
                ? `<div class="event-highlights">${highlights
                    .map((h) => `<span class="highlight-pill">${escapeHtml(h)}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  updateEventsPager();

  // 上新妮姬卡片：仅常驻 头像、短名、卡池时间、抽取建议 4 项
  dom.eventsUpcomingList.innerHTML = upcoming
    .map((u) => {
      const adviceCls = getPullAdviceClass(u.pullAdvice);
      const targetId = u.rosterId || u.id;
      const nikkeObj = targetId ? resolveNikkeById(targetId) : null;
      const inRoster = Boolean(nikkeObj);
      const displayName = nikkeObj ? getShortName(nikkeObj) : u.nameCn;
      const elMeta = u.element ? getElementMeta(u.element) : nikkeObj ? getElementMeta(nikkeObj.element) : null;

      return `
        <article
          class="upcoming-card ${inRoster ? 'upcoming-card--clickable' : ''}"
          ${inRoster ? `data-open-nikke="${escapeHtml(nikkeObj.id)}" role="button" tabindex="0"` : ''}
        >
          <div class="upcoming-thumb">
            ${renderPortraitMediaHtml(nikkeObj || targetId, displayName, elMeta?.color || '#475569')}
          </div>
          <span class="upcoming-name">${escapeHtml(displayName)}</span>
          ${u.period ? `<span class="upcoming-period">${escapeHtml(u.period)}</span>` : ''}
          ${
            u.pullAdvice
              ? `<span class="pull-advice-pill ${adviceCls}">${escapeHtml(u.pullAdvice)}</span>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  const copyableCodes = giftCodes.filter((g) => g && g.code && String(g.code).trim());
  if (copyableCodes.length > 0) {
    dom.eventsGiftcodes.innerHTML = `
      <div class="sub-section-head">
        <h3 class="sub-section-title">限时礼包码 CDK</h3>
        <span class="count-chip">${copyableCodes.length} 组</span>
      </div>
      <div class="cdk-grid">
        ${copyableCodes
          .map(
            (g) => `
            <div class="cdk-card">
              <div>
                <div class="cdk-code">${escapeHtml(g.code)}</div>
                <div class="cdk-reward">${escapeHtml(g.reward || g.note || '限时兑换福利')}</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-copy-code="${escapeHtml(g.code)}">复制</button>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  } else {
    const noteText =
      giftCodes.find((g) => g?.note)?.note ||
      '国服礼包码请留意游戏内公告与 TapTap 官方动态（国服与国际服 CDK 不通用）。';
    dom.eventsGiftcodes.innerHTML = `
      <div class="sub-section-head" style="margin-bottom:6px;">
        <h3 class="sub-section-title">福利礼包码说明</h3>
      </div>
      <p class="cdk-note-only">${escapeHtml(noteText)}</p>
    `;
  }
}

/* ==========================================================================
   TAB 4：军师（提问前置 + 下方默认 2 位可展开诊断）
   ========================================================================== */

function renderDiagnosisPanel() {
  const diag = state.squadResult?.diagnosis || { missingKeyTargets: [], upgradePriority: [] };
  const missing = Array.isArray(diag.missingKeyTargets) ? diag.missingKeyTargets : [];
  const priorities = Array.isArray(diag.upgradePriority) ? diag.upgradePriority : [];

  if (missing.length === 0) {
    dom.btnExpandMissing.classList.add('is-hidden');
    dom.diagnosisMissing.innerHTML = '<p class="section-sub">录入 Box 后，这里将展示最值得用金票补齐的核心目标。</p>';
  } else {
    const limit = state.missingExpanded ? missing.length : 2;
    if (missing.length > 2) {
      dom.btnExpandMissing.classList.remove('is-hidden');
      dom.btnExpandMissing.textContent = state.missingExpanded ? '收起' : `查看全部 ${missing.length} 位`;
    } else {
      dom.btnExpandMissing.classList.add('is-hidden');
    }
    dom.diagnosisMissing.innerHTML = missing
      .slice(0, limit)
      .map((item) => {
        const nikke = resolveNikkeById(item.id);
        return `
          <div class="diag-portrait-card" data-open-nikke="${escapeHtml(item.id)}" role="button" tabindex="0">
            <div class="diag-thumb">${renderPortraitMediaHtml(nikke || item.id, item.nameCn)}</div>
            <div class="diag-info">
              <div class="diag-title-row">
                <span>${escapeHtml(nikke ? getShortName(nikke) : item.nameCn || item.id)}</span>
                ${
                  item.unlocksSynergy
                    ? `<span class="highlight-pill">激活：${escapeHtml(item.unlocksSynergy)}</span>`
                    : ''
                }
              </div>
              <p class="diag-reason">${escapeHtml(item.reason || '补齐后显著提升核心队伍上限')}</p>
            </div>
          </div>
        `;
      })
      .join('');
  }

  if (priorities.length === 0) {
    dom.btnExpandPriority.classList.add('is-hidden');
    dom.diagnosisPriority.innerHTML = '<p class="section-sub">录入 Box 后，这里将按 T0 → T2 排出优先培养名单。</p>';
  } else {
    const limit = state.priorityExpanded ? priorities.length : 2;
    if (priorities.length > 2) {
      dom.btnExpandPriority.classList.remove('is-hidden');
      dom.btnExpandPriority.textContent = state.priorityExpanded ? '收起' : `查看全部 ${priorities.length} 位`;
    } else {
      dom.btnExpandPriority.classList.add('is-hidden');
    }
    dom.diagnosisPriority.innerHTML = priorities
      .slice(0, limit)
      .map((item) => {
        const nikke = resolveNikkeById(item.id);
        const tier = item.tier || 'T1';
        const olText = Array.isArray(item.olLines) && item.olLines.length > 0 ? item.olLines.slice(0, 2).join(' / ') : '';
        return `
          <div class="diag-portrait-card" data-open-nikke="${escapeHtml(item.id)}" role="button" tabindex="0">
            <div class="diag-thumb">${renderPortraitMediaHtml(nikke || item.id, item.nameCn)}</div>
            <div class="diag-info">
              <div class="diag-title-row">
                <span class="tier-pill tier-pill--${escapeHtml(tier)}">${escapeHtml(tier)}</span>
                <span>${escapeHtml(nikke ? getShortName(nikke) : item.nameCn || item.id)}</span>
                ${item.skills ? `<span class="highlight-pill">${escapeHtml(item.skills)}</span>` : ''}
              </div>
              <p class="diag-reason">${escapeHtml(
                [olText ? `T10：${olText}` : '', item.reason || ''].filter(Boolean).join(' · ')
              )}</p>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

async function handleAskAi(questionText) {
  if (state.isAskingAi) return;
  const requestServer = state.server;
  const box = state.boxes[requestServer];
  if (box.ownedIds.length === 0) {
    showToast('请先录入妮姬或加载示例 Box', 'warn');
    return;
  }

  const question = (questionText || dom.aiQuestionInput.value || '').trim();
  if (!question) {
    showToast('请输入问题或点击快捷提问', 'warn');
    dom.aiQuestionInput.focus();
    return;
  }

  const reqSeq = ++state.adviceReqSeq;
  const ownedIdsSnapshot = [...box.ownedIds];
  const treasureIdsSnapshot = [...box.treasureIds];
  const limitBreaksSnapshot = { ...(box.limitBreaks || {}) };
  const overrideIdsSnapshot = [...(box.overrideIds || [])];
  const focusModeSnapshot = state.activeMode;
  const bossElementSnapshot = state.bossElement;
  const interceptionBossSnapshot = state.interceptionBoss;

  dom.aiQuestionInput.value = question;
  state.isAskingAi = true;
  dom.btnAskAi.disabled = true;
  dom.aiSpinner.classList.remove('is-hidden');
  dom.btnAskAiText.textContent = '分析中...';
  dom.aiAdviceOutput.innerHTML = '<div class="ai-placeholder"><p>正在结合当前 Box 与六大玩法排阵生成建议...</p></div>';

  try {
    const res = await fetchAiAdvice({
      server: requestServer,
      ownedIds: ownedIdsSnapshot,
      treasureIds: treasureIdsSnapshot,
      limitBreaks: limitBreaksSnapshot,
      overrideIds: overrideIdsSnapshot,
      focusMode: focusModeSnapshot,
      question,
      provider: state.customApi.provider || 'auto',
      bossElement: bossElementSnapshot,
      interceptionBoss: interceptionBossSnapshot,
      customConfig: state.customApi,
    });

    if (reqSeq !== state.adviceReqSeq || requestServer !== state.server) return;

    if (!res.ok) {
      dom.aiAdviceOutput.innerHTML = `<div class="ai-placeholder"><p>获取建议失败：${escapeHtml(
        '请稍后重试'
      )}</p></div>`;
      return;
    }

    const isFallback = res.mode === 'rule-fallback' || res.provider === 'local-engine';
    dom.aiModePill.textContent = isFallback ? '基础战术建议' : '云端军师点评';
    dom.aiModePill.classList.remove('is-hidden');
    dom.aiAdviceOutput.innerHTML = renderSafeMarkdown(publicText(res.adviceMarkdown || '暂无点评内容。'));
  } catch (err) {
    if (reqSeq !== state.adviceReqSeq || requestServer !== state.server) return;
    dom.aiAdviceOutput.innerHTML = `<div class="ai-placeholder"><p>请求异常：${escapeHtml(
      '请确认服务在线'
    )}</p></div>`;
  } finally {
    if (reqSeq === state.adviceReqSeq) {
      state.isAskingAi = false;
      dom.btnAskAi.disabled = false;
      dom.aiSpinner.classList.add('is-hidden');
      dom.btnAskAiText.textContent = '获取战术建议';
    }
  }
}

/* ==========================================================================
   统一分享菜单：复制纯文本 & 导出 1080px 防串服大字号海报
   ========================================================================== */

function closeShareMenu() {
  if (dom.sharePopover) dom.sharePopover.classList.add('is-hidden');
  if (dom.btnShareMenu) dom.btnShareMenu.setAttribute('aria-expanded', 'false');
}

function buildPlainTextForCurrentMode() {
  const result = state.squadResult;
  const modeData = result?.modes?.[state.activeMode];
  const serverMeta = getServerMeta(state.server);
  const modeTitle = modeData?.title || MODE_LABELS[state.activeMode] || state.activeMode;

  const lines = [`【NIKKE 指挥官终端】${serverMeta.name} · ${modeTitle}`, `已录 ${result?.ownedCount ?? 0} 位妮姬`, ''];

  const appendTeam = (team, prefix) => {
    if (!team || !Array.isArray(team.members)) return;
    const names = team.members
      .map((m) => {
        const n = resolveNikkeById(m.id);
        const burst = formatBurstInfo(m.burstRole, n?.burst).label;
        return `${m.slot}号位 ${n ? getShortName(n) : m.id}(${burst})`;
      })
      .join(' / ');
    lines.push(`${prefix} ${team.name || ''}${team.pattern ? ` [${team.pattern}]` : ''}`);
    lines.push(`  站位：${names}`);
    if (team.pvpSpeed?.rlText) lines.push(`  充能：${team.pvpSpeed.rlText}`);
    if (team.manualTip) lines.push(`  手操：${team.manualTip}`);
    lines.push('');
  };

  if (state.activeMode === 'pvp') {
    if (modeData?.rookieTeam) appendTeam(modeData.rookieTeam, '[新人竞技场]');
    (modeData?.spTeams || []).forEach((t, i) => appendTeam(t, `[特殊竞技场 ${i + 1}队]`));
  } else if (state.activeMode === 'tower') {
    const towers = modeData?.towers || {};
    ['elysion', 'missilis', 'tetra', 'pilgrim'].forEach((k) => {
      const entry = towers[k];
      const team = entry && Array.isArray(entry.members) ? entry : entry?.team || entry?.teams?.[0];
      if (team) appendTeam(team, `[${getMfgMeta(k).name}塔]`);
    });
  } else {
    (modeData?.teams || []).forEach((t, i) => appendTeam(t, `[第${i + 1}队]`));
  }

  return lines.join('\n').trim();
}

async function handleCopyPlainText() {
  closeShareMenu();
  const box = getCurrentBox();
  if (box.ownedIds.length === 0) {
    showToast('请先录入妮姬或加载示例 Box', 'warn');
    return;
  }
  try {
    await copyTextToClipboard(buildPlainTextForCurrentMode());
    showToast('已复制当前玩法配队文字', 'ok');
  } catch {
    showToast('复制失败，请尝试导出海报图', 'warn');
  }
}

async function handleExportPoster() {
  closeShareMenu();
  const requestServer = state.server;
  const box = state.boxes[requestServer];
  if (box.ownedIds.length === 0) {
    showToast('请先录入妮姬或加载示例 Box 再导出海报', 'warn');
    return;
  }

  const reqSeq = ++state.posterReqSeq;
  const squadSnapshot = state.squadResult;
  const modeSnapshot = state.activeMode;
  const bossElSnapshot = state.bossElement;
  const bossIdSnapshot = state.interceptionBoss;

  showToast('正在绘制高清配队海报...');
  try {
    const poster = await generateSquadPosterDataUrl({
      squadResult: squadSnapshot,
      activeMode: modeSnapshot,
      server: requestServer,
      treasureIds: [...box.treasureIds],
      limitBreaks: { ...(box.limitBreaks || {}) },
      bossElement: bossElSnapshot,
      interceptionBoss: bossIdSnapshot,
      roster: state.liveRoster,
      assetManifest: state.assetManifest,
    });

    // 切服或清空后丢弃过期海报
    if (reqSeq !== state.posterReqSeq || requestServer !== state.server) return;

    dom.posterPreviewImg.src = poster.dataUrl;
    dom.btnDownloadPosterLink.href = poster.dataUrl;
    dom.btnDownloadPosterLink.download = poster.filename;
    dom.posterMetaText.textContent = `尺寸 ${poster.width} × ${poster.height}px · 共 ${poster.teamCount} 支队伍`;

    triggerPosterDownload(poster.dataUrl, poster.filename);
    openModal('modal-poster');
    showToast('高清配队海报已生成', 'ok');
  } catch (err) {
    if (reqSeq !== state.posterReqSeq || requestServer !== state.server) return;
    showToast(`海报生成失败：${err?.message || 'Canvas 不可用'}`, 'warn');
  }
}

/* ==========================================================================
   模态框：角色养成详情卡（移动端 88dvh 底部抽屉，头尾固定中间滚动）
   ========================================================================== */

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('is-hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('is-hidden');
  if (id === 'modal-confirm') state.pendingConfirmAction = null;
  const anyOpen = document.querySelector('.modal-backdrop:not(.is-hidden)');
  if (!anyOpen) document.body.style.overflow = '';
}

function openNikkeBuildModal(nikkeId) {
  const nikke = resolveNikkeById(nikkeId);
  if (!nikke) return;

  const box = getCurrentBox();
  const isOwned = box.ownedIds.includes(nikke.id);
  const isTreasureOn = box.treasureIds.includes(nikke.id);
  const lbVal = isOwned ? Number(box.limitBreaks?.[nikke.id]) || 0 : 0;
  const el = getElementMeta(nikke.element);
  const mfg = getMfgMeta(nikke.manufacturer);
  const weapon = getWeaponMeta(nikke.weapon);
  const burst = formatBurstInfo(null, nikke.burst);
  const scores =
    state.server === 'cn' && nikke.cnScores ? { ...nikke.scores, ...nikke.cnScores } : nikke.scores || {};
  const build = nikke.buildHint || {};
  const olLines = Array.isArray(build.olLines) ? build.olLines : [];

  dom.modalNikkeHead.innerHTML = `
    <div class="modal-portrait">${renderPortraitMediaHtml(nikke)}</div>
    <div>
      <h3 class="modal-title" id="modal-nikke-title">
        ${escapeHtml(nikke.nameCn)}
        <span class="burst-pill ${burst.cls}" style="vertical-align:middle;margin-left:6px;">${escapeHtml(
          burst.label
        )}</span>
      </h3>
      <p class="modal-sub">
        ${escapeHtml(mfg.name)} · ${escapeHtml(weapon.name)} · ${escapeHtml(el.name)} · CD ${escapeHtml(
          nikke.burstCd || 20
        )}s
      </p>
    </div>
  `;

  dom.modalNikkeBody.innerHTML = `
    <div class="tools"><button id="inspect-nikke">全屏鉴赏</button></div>
    <div class="build-section">
      <div class="build-kv-grid">
        <div class="build-kv">
          <div class="build-kv-label">推荐技能加点</div>
          <div class="build-kv-val">${escapeHtml(build.skills || '7 / 7 / 7')}</div>
        </div>
        <div class="build-kv">
          <div class="build-kv-label">推荐魔方</div>
          <div class="build-kv-val">${escapeHtml(build.cube || '换弹魔方 / 补弹魔方')}</div>
        </div>
      </div>
    </div>

    <div class="build-section">
      <h4 class="build-section-title">T10 词条优先级</h4>
      <div class="build-chips">
        ${
          olLines.length > 0
            ? olLines.map((line) => `<span class="highlight-pill">${escapeHtml(line)}</span>`).join('')
            : '<span class="highlight-pill">优越代码 / 攻击力 / 装弹数</span>'
        }
      </div>
    </div>

    ${
      nikke.hasTreasure
        ? `<div class="build-section">
            <h4 class="build-section-title">珍藏品说明</h4>
            <div class="build-note-box build-note-box--treasure">⭐ ${escapeHtml(
              nikke.treasureNote || '开启珍藏品后显著提升核心机制与倍率。'
            )}</div>
          </div>`
        : ''
    }

    ${
      nikke.cnBuffNote
        ? `<div class="build-section">
            <h4 class="build-section-title">国服《新的希望》特调</h4>
            <div class="build-note-box build-note-box--cn">${escapeHtml(nikke.cnBuffNote)}</div>
          </div>`
        : ''
    }

    <div class="build-section" style="margin-bottom:0;">
      <h4 class="build-section-title">${escapeHtml(getServerMeta(state.server).shortName)}各玩法综合评分</h4>
      <div class="score-bars">
        <div class="score-bar-cell"><div class="score-bar-name">推图</div><div class="score-bar-num">${escapeHtml(
          scores.campaign ?? '-'
        )}</div></div>
        <div class="score-bar-cell"><div class="score-bar-name">拦截</div><div class="score-bar-num">${escapeHtml(
          scores.boss ?? '-'
        )}</div></div>
        <div class="score-bar-cell"><div class="score-bar-name">突袭</div><div class="score-bar-num">${escapeHtml(
          scores.raid ?? '-'
        )}</div></div>
        <div class="score-bar-cell"><div class="score-bar-name">PVP</div><div class="score-bar-num">${escapeHtml(
          scores.pvp ?? '-'
        )}</div></div>
        <div class="score-bar-cell"><div class="score-bar-name">企业塔</div><div class="score-bar-num">${escapeHtml(
          scores.tower ?? '-'
        )}</div></div>
      </div>
    </div>
  `;

  dom.modalNikkeFooter.innerHTML = `
    <div class="modal-footer-right">
      <button type="button" class="btn ${isOwned ? 'btn-outline' : 'btn-primary'} btn-sm" data-modal-toggle-owned="${escapeHtml(
        nikke.id
      )}">${isOwned ? '移出 Box' : '加入 Box'}</button>
      ${
        isOwned
          ? `<div class="modal-lb-stepper" aria-label="调整突破与核心强化等级">
              <button type="button" class="lb-step-btn" data-modal-step-lb="${escapeHtml(nikke.id)}" data-delta="-1" ${
                lbVal <= 0 ? 'disabled' : ''
              } aria-label="降低 1 档">−</button>
              <select
                class="lb-select ${lbVal >= 10 ? 'is-max' : lbVal >= 3 ? 'is-high' : ''}"
                data-modal-set-lb="${escapeHtml(nikke.id)}"
                aria-label="选择突破与核心强化等级"
              >${buildLimitBreakOptionsHtml(lbVal)}</select>
              <button type="button" class="lb-step-btn" data-modal-step-lb="${escapeHtml(nikke.id)}" data-delta="1" ${
                lbVal >= 10 ? 'disabled' : ''
              } aria-label="提高 1 档">+</button>
            </div>`
          : ''
      }
      ${
        nikke.hasTreasure && isOwned
          ? `<button type="button" class="btn btn-accent-soft btn-sm" data-modal-toggle-treasure="${escapeHtml(
              nikke.id
            )}">${isTreasureOn ? '⭐ 已开珍藏' : '☆ 珍藏'}</button>`
          : ''
      }
    </div>
  `;

  document.getElementById('inspect-nikke').onclick = () => lounge.inspect(nikke);
  openModal('modal-nikke');
}

function publicText(text) {
  const privateNames = [state.customApi.model];
  for (const [id, info] of Object.entries(state.health?.providers || {})) {
    privateNames.push(id, info.model, info.label);
  }
  let clean = String(text);
  for (const value of privateNames.filter(Boolean)) clean = clean.replaceAll(value, '服务');
  return clean.replace(/智谱|魔搭|硅基流动|通义千问|阿里云|谷歌|(?:google|openai|glm|modelscope|zhipu|siliconflow|qwen|gemini|deepseek|gpt)[\w.-]*/gi, '服务');
}

function openSettingsModal() {
  dom.settingProvider.value = Object.keys(channels).find(k => channels[k] === state.customApi.provider) || 'auto';
  dom.settingApiKey.value = state.customApi.apiKey || '';
  dom.settingModel.value = state.customApi.model || '';
  dom.settingApiKey.type = 'password';
  dom.btnToggleKeyVis.textContent = '显示';
  renderVisionStatus();
  openModal('modal-settings');
}

/* ==========================================================================
   后台热加载（角色池恢复原始快照 + 活动情报 + 服务状态）
   ========================================================================== */

async function refreshLiveRosterForServer(targetServer) {
  const srv = targetServer === 'global' ? 'global' : 'cn';
  const reqSeq = ++state.rosterReqSeq;
  try {
    const res = await fetchRoster(srv);
    if (!res?.ok || !Array.isArray(res.roster)) return;
    if (reqSeq !== state.rosterReqSeq || srv !== state.server) return;
    if (mergeServerRosterIntoLive(srv, res.roster)) {
      // 基于完整热更新 liveRoster 重新从原始快照恢复角色与星级，防止刷新丢新角色
      if (state.rawBoxes[srv]) {
        state.boxes[srv] = sanitizeServerBox(state.rawBoxes[srv]);
      }
      recomputeAndRender();
      lounge?.render();
    }
  } catch {
    // 离线沿用静态基准
  }
}

async function refreshLiveEventsForServer(targetServer) {
  const srv = targetServer === 'global' ? 'global' : 'cn';
  const reqSeq = ++state.eventsReqSeq;
  try {
    const res = await fetchEvents(srv);
    if (!res?.ok) return;
    if (reqSeq !== state.eventsReqSeq || srv !== state.server) return;
    state.liveEventsCache[srv] = {
      server: res.server || srv,
      updatedAt: res.updatedAt,
      headline: res.headline,
      activities: Array.isArray(res.activities) ? res.activities : [],
      upcomingNikkes: Array.isArray(res.upcomingNikkes) ? res.upcomingNikkes : [],
      giftCodes: Array.isArray(res.giftCodes) ? res.giftCodes : [],
    };
    renderEventsGallery();
  } catch {
    // 离线沿用静态基准
  }
}

// 自定义 Key 绑定固定的请求标识，不能根据健康检查的返回顺序路由。
const channels = {auto:'auto', a:'zhipu', b:'qwen', c:'gemini'};
async function initHealthCheck() {
  try {
    state.health = await fetchHealth();
  } catch {
    state.health = null;
  }
  renderVisionStatus();
}

/* ==========================================================================
   DOM 缓存、全局事件与初始化
   ========================================================================== */

function cacheDom() {
  dom.serverBtns = Array.from(document.querySelectorAll('.server-pill'));
  dom.navTabs = Array.from(document.querySelectorAll('.nav-tab'));
  dom.headerOwnedCount = document.getElementById('header-owned-count');
  dom.btnOwnedPill = document.getElementById('btn-owned-pill');
  dom.visionStatusDot = document.getElementById('vision-status-dot');
  dom.btnOpenSettings = document.getElementById('btn-open-settings');

  dom.modeTabs = document.getElementById('mode-tabs');
  dom.modeInlineStatus = document.getElementById('mode-inline-status');
  dom.btnShareMenu = document.getElementById('btn-share-menu');
  dom.sharePopover = document.getElementById('share-popover');
  dom.btnCopySquads = document.getElementById('btn-copy-squads');
  dom.btnExportPoster = document.getElementById('btn-export-poster');
  dom.bossElementBar = document.getElementById('boss-element-bar');
  dom.interceptionBossChips = document.getElementById('interception-boss-chips');
  dom.interceptionBossSummary = document.getElementById('interception-boss-summary');
  dom.bossElementChips = document.getElementById('boss-element-chips');
  dom.modeMetaBar = document.getElementById('mode-meta-bar');
  dom.squadsContainer = document.getElementById('squads-container');

  dom.uploadServerLabel = document.getElementById('upload-server-label');
  dom.sectionUpload = document.getElementById('section-upload');
  dom.uploadCardBody = document.getElementById('upload-card-body');
  dom.btnToggleUploadCard = document.getElementById('btn-toggle-upload-card');
  dom.btnQuickPickFiles = document.getElementById('btn-quick-pick-files');
  dom.fileCountChip = document.getElementById('file-count-chip');
  dom.dropzone = document.getElementById('dropzone');
  dom.fileInput = document.getElementById('file-input');
  dom.filePreviewGrid = document.getElementById('file-preview-grid');
  dom.toggleHighAccuracy = document.getElementById('toggle-high-accuracy');
  dom.batchProgress = document.getElementById('batch-progress');
  dom.batchProgressText = document.getElementById('batch-progress-text');
  dom.batchProgressPct = document.getElementById('batch-progress-pct');
  dom.batchProgressFill = document.getElementById('batch-progress-fill');
  dom.btnRecognize = document.getElementById('btn-recognize');
  dom.recognizeSpinner = document.getElementById('recognize-spinner');
  dom.btnRecognizeText = document.getElementById('btn-recognize-text');
  dom.btnLoadDemo = document.getElementById('btn-load-demo');
  dom.btnClearFiles = document.getElementById('btn-clear-files');
  dom.btnClearBox = document.getElementById('btn-clear-box');
  dom.recognizeResult = document.getElementById('recognize-result');

  dom.boxRosterTotal = document.getElementById('box-roster-total');
  dom.boxOwnedTotal = document.getElementById('box-owned-total');
  dom.boxTreasureTotal = document.getElementById('box-treasure-total');
  dom.boxNewBadge = document.getElementById('box-new-badge');
  dom.btnBatchEdit = document.getElementById('btn-batch-edit');
  dom.batchModeBanner = document.getElementById('batch-mode-banner');
  dom.btnBatchDone = document.getElementById('btn-batch-done');
  dom.boxSearch = document.getElementById('box-search');
  dom.btnClearSearch = document.getElementById('btn-clear-search');
  dom.boxQuickFilters = document.getElementById('box-quick-filters');
  dom.boxMfgFilters = document.getElementById('box-mfg-filters');
  dom.boxGrid = document.getElementById('box-grid');

  dom.eventsHeadline = document.getElementById('events-headline');
  dom.eventsUpdatedChip = document.getElementById('events-updated-chip');
  dom.eventsNikkeCount = document.getElementById('events-nikke-count');
  dom.eventsActivitiesList = document.getElementById('events-activities-list');
  dom.eventsPagerPill = document.getElementById('events-pager-pill');
  dom.eventsUpcomingList = document.getElementById('events-upcoming-list');
  dom.eventsGiftcodes = document.getElementById('events-giftcodes');

  dom.diagnosisMissing = document.getElementById('diagnosis-missing');
  dom.diagnosisPriority = document.getElementById('diagnosis-priority');
  dom.btnExpandMissing = document.getElementById('btn-expand-missing');
  dom.btnExpandPriority = document.getElementById('btn-expand-priority');
  dom.aiModePill = document.getElementById('ai-mode-pill');
  dom.aiQuickPrompts = document.getElementById('ai-quick-prompts');
  dom.aiForm = document.getElementById('ai-form');
  dom.aiQuestionInput = document.getElementById('ai-question-input');
  dom.btnAskAi = document.getElementById('btn-ask-ai');
  dom.aiSpinner = document.getElementById('ai-spinner');
  dom.btnAskAiText = document.getElementById('btn-ask-ai-text');
  dom.aiAdviceOutput = document.getElementById('ai-advice-output');

  dom.modalNikkeHead = document.getElementById('modal-nikke-head');
  dom.modalNikkeBody = document.getElementById('modal-nikke-body');
  dom.modalNikkeFooter = document.getElementById('modal-nikke-footer');
  dom.settingsProviderList = document.getElementById('settings-provider-list');
  dom.settingsForm = document.getElementById('settings-form');
  dom.settingProvider = document.getElementById('setting-provider');
  dom.settingApiKey = document.getElementById('setting-apikey');
  dom.settingModel = document.getElementById('setting-model');
  dom.btnToggleKeyVis = document.getElementById('btn-toggle-key-vis');
  dom.btnClearCustomApi = document.getElementById('btn-clear-custom-api');

  dom.posterPreviewImg = document.getElementById('poster-preview-img');
  dom.btnDownloadPosterLink = document.getElementById('btn-download-poster-link');
  dom.posterMetaText = document.getElementById('poster-meta-text');
  dom.modalConfirmTitle = document.getElementById('modal-confirm-title');
  dom.modalConfirmMessage = document.getElementById('modal-confirm-message');
  dom.btnConfirmOk = document.getElementById('btn-confirm-ok');
  dom.toastContainer = document.getElementById('toast-container');
}

function bindEvents() {
  // 全局图片 0 裂图捕获
  document.addEventListener(
    'error',
    (e) => {
      const target = e.target;
      if (target && target.tagName === 'IMG' && target.dataset.fallbackImg === '1') {
        const parent = target.parentElement;
        target.remove();
        const fb = parent?.querySelector('.portrait-fallback');
        if (fb) fb.classList.remove('is-hidden');
      }
    },
    true
  );

  dom.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  // 双服切换：中止未完结异步请求、清空旧待传截图、清空旧 Toast、刷新热数据
  dom.serverBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.server;
      if (!next || next === state.server) return;
      invalidatePendingRequests({ clearRecognizeBanner: true });
      clearAllFiles();
      clearToast();
      if (state.batchEditMode) setBatchEditMode(false);
      state.server = next;
      lounge?.restore();
      state.newlyMatchedIds.clear();
      saveServerChoice();
      recomputeAndRender();
      refreshLiveRosterForServer(next);
      refreshLiveEventsForServer(next);
      showToast(`已切换至「${getServerMeta(next).shortName}」`);
    });
  });

  dom.btnOwnedPill.addEventListener('click', () => setActiveTab('box'));
  dom.btnOpenSettings.addEventListener('click', openSettingsModal);

  // 分享弹出菜单
  dom.btnShareMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = dom.sharePopover.classList.toggle('is-hidden');
    dom.btnShareMenu.setAttribute('aria-expanded', String(!isHidden));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.share-menu-wrap')) closeShareMenu();
  });

  dom.btnCopySquads.addEventListener('click', handleCopyPlainText);
  dom.btnExportPoster.addEventListener('click', handleExportPoster);

  // TAB 1：六大玩法与异常拦截 Boss
  dom.modeTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-mode]');
    if (!tab) return;
    state.activeMode = tab.dataset.mode;
    renderSquadsBoard();
  });

  dom.interceptionBossChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-boss-id]');
    if (!chip) return;
    const bossId = chip.dataset.bossId;
    const boss = Array.isArray(INTERCEPTION_BOSSES)
      ? INTERCEPTION_BOSSES.find((b) => b.id === bossId)
      : null;
    state.interceptionBoss = bossId || 'all';
    state.bossElement = boss?.weakElement || 'all';
    recomputeAndRender();
  });

  dom.bossElementChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-boss-el]');
    if (!chip) return;
    const nextEl = chip.dataset.bossEl;
    state.bossElement = nextEl;
    const currentBoss = Array.isArray(INTERCEPTION_BOSSES)
      ? INTERCEPTION_BOSSES.find((b) => b.id === state.interceptionBoss)
      : null;
    if (currentBoss && currentBoss.id !== 'all' && currentBoss.weakElement !== nextEl) {
      state.interceptionBoss = 'all';
    }
    recomputeAndRender();
  });

  dom.squadsContainer.addEventListener('click', (e) => {
    const detailBtn = e.target.closest('[data-toggle-team-detail]');
    if (detailBtn) {
      const card = detailBtn.closest('.team-card');
      const drawer = card?.querySelector('.team-detail-drawer');
      if (card && drawer) {
        const opening = drawer.classList.toggle('is-hidden') === false;
        card.classList.toggle('is-detail-open', opening);
        detailBtn.setAttribute('aria-expanded', String(opening));
      }
      return;
    }
    const nikkeBtn = e.target.closest('[data-open-nikke]');
    if (nikkeBtn) {
      openNikkeBuildModal(nikkeBtn.dataset.openNikke);
      return;
    }
    const emptyBtn = e.target.closest('[data-empty-action]');
    if (emptyBtn) {
      if (emptyBtn.dataset.emptyAction === 'goto-upload') {
        setUploadCollapsed(false);
        setActiveTab('box', { keepUploadOpen: true });
      }
      if (emptyBtn.dataset.emptyAction === 'load-demo') requestLoadDemoBox();
    }
  });

  // TAB 2：上传与批量勾选图鉴
  dom.btnToggleUploadCard.addEventListener('click', () => setUploadCollapsed(!state.uploadCollapsed));
  if (dom.btnQuickPickFiles) {
    dom.btnQuickPickFiles.addEventListener('click', () => dom.fileInput.click());
  }
  dom.dropzone.addEventListener('click', () => dom.fileInput.click());
  dom.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dom.fileInput.click();
    }
  });
  dom.fileInput.addEventListener('change', (e) => {
    addFiles(e.target.files);
    dom.fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropzone.classList.remove('is-dragover');
    });
  });
  dom.dropzone.addEventListener('drop', (e) => addFiles(e.dataTransfer?.files));

  dom.filePreviewGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-file]');
    if (btn) removeFileAt(Number(btn.dataset.removeFile));
  });

  dom.toggleHighAccuracy.addEventListener('change', () => {
    state.highAccuracy = Boolean(dom.toggleHighAccuracy.checked);
    showToast(state.highAccuracy ? '已开启高精度识图模式' : '已切回标准识图模式');
  });

  dom.btnRecognize.addEventListener('click', handleRecognize);
  dom.btnLoadDemo.addEventListener('click', requestLoadDemoBox);
  dom.btnClearFiles.addEventListener('click', clearAllFiles);
  dom.btnClearBox.addEventListener('click', requestClearCurrentServerBox);

  dom.recognizeResult.addEventListener('click', (e) => {
    const forceOneBtn = e.target.closest('[data-force-add-id]');
    if (forceOneBtn && !forceOneBtn.disabled) {
      const id = forceOneBtn.dataset.forceAddId;
      const srv = forceOneBtn.dataset.forceAddServer || state.server;
      forceAddCrossServerIds([id], srv);
      const nikke = resolveNikkeById(id);
      forceOneBtn.disabled = true;
      forceOneBtn.classList.add('is-added');
      forceOneBtn.textContent = `✓ 已加入 ${nikke ? getShortName(nikke) : id}`;
      return;
    }

    const forceAllBtn = e.target.closest('[data-force-add-all]');
    if (forceAllBtn && !forceAllBtn.disabled) {
      const ids = String(forceAllBtn.dataset.forceAddAll || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const srv = forceAllBtn.dataset.forceAddServer || state.server;
      forceAddCrossServerIds(ids, srv);
      forceAllBtn.disabled = true;
      forceAllBtn.classList.add('is-added');
      forceAllBtn.textContent = '✓ 已全部加入本服 Box';
      dom.recognizeResult.querySelectorAll('[data-force-add-id]').forEach((btn) => {
        const id = btn.dataset.forceAddId;
        const nikke = resolveNikkeById(id);
        btn.disabled = true;
        btn.classList.add('is-added');
        btn.textContent = `✓ 已加入 ${nikke ? getShortName(nikke) : id}`;
      });
      return;
    }

    const btn = e.target.closest('[data-result-action]');
    if (!btn) return;
    if (btn.dataset.resultAction === 'open-settings') openSettingsModal();
    if (btn.dataset.resultAction === 'load-demo') requestLoadDemoBox();
    if (btn.dataset.resultAction === 'goto-squads') setActiveTab('squads');
  });

  dom.btnBatchEdit.addEventListener('click', () => setBatchEditMode(!state.batchEditMode));
  dom.btnBatchDone.addEventListener('click', () => setBatchEditMode(false));

  dom.boxSearch.addEventListener('input', () => {
    state.boxSearch = dom.boxSearch.value;
    dom.btnClearSearch.classList.toggle('is-hidden', !state.boxSearch);
    renderBoxSummaryAndGrid();
  });
  dom.btnClearSearch.addEventListener('click', () => {
    dom.boxSearch.value = '';
    state.boxSearch = '';
    dom.btnClearSearch.classList.add('is-hidden');
    renderBoxSummaryAndGrid();
    dom.boxSearch.focus();
  });

  dom.boxQuickFilters.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    state.boxQuickFilter = chip.dataset.filter;
    dom.boxQuickFilters.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    renderBoxSummaryAndGrid();
  });

  dom.boxMfgFilters.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-mfg]');
    if (!chip) return;
    state.boxMfgFilter = chip.dataset.mfg;
    dom.boxMfgFilters.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    renderBoxSummaryAndGrid();
  });

  // 浏览态点头像开详情抽屉 / 批量勾选态点卡片秒切换拥有且排序冻结
  dom.boxGrid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-box-card]');
    if (!card) return;
    const id = card.dataset.boxCard;
    if (state.batchEditMode) {
      toggleOwned(id);
    } else {
      openNikkeBuildModal(id);
    }
  });

  // TAB 3：活动横滑分页提示 + 上新点击 + CDK 原位复制反馈（不弹全局 Toast）
  dom.eventsActivitiesList.addEventListener('scroll', updateEventsPager, { passive: true });
  window.addEventListener('resize', updateEventsPager, { passive: true });

  dom.eventsUpcomingList.addEventListener('click', (e) => {
    const card = e.target.closest('[data-open-nikke]');
    if (card) openNikkeBuildModal(card.dataset.openNikke);
  });

  dom.eventsGiftcodes.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy-code]');
    if (!btn) return;
    const code = btn.dataset.copyCode;
    if (!code) return;
    try {
      await copyTextToClipboard(code);
      btn.textContent = '✓ 已复制';
      btn.classList.add('btn-copied');
      window.setTimeout(() => {
        if (btn.isConnected) {
          btn.textContent = '复制';
          btn.classList.remove('btn-copied');
        }
      }, 1500);
    } catch {
      showToast('复制失败，请手动复制', 'warn');
    }
  });

  // TAB 4：军师与诊断展开
  dom.btnExpandMissing.addEventListener('click', () => {
    state.missingExpanded = !state.missingExpanded;
    renderDiagnosisPanel();
  });
  dom.btnExpandPriority.addEventListener('click', () => {
    state.priorityExpanded = !state.priorityExpanded;
    renderDiagnosisPanel();
  });

  [dom.diagnosisMissing, dom.diagnosisPriority].forEach((container) => {
    container.addEventListener('click', (e) => {
      const item = e.target.closest('[data-open-nikke]');
      if (item) openNikkeBuildModal(item.dataset.openNikke);
    });
  });

  dom.aiQuickPrompts.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-question]');
    if (btn) handleAskAi(btn.dataset.question);
  });

  dom.aiForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAskAi(dom.aiQuestionInput.value);
  });

  // 养成抽屉底部固定操作栏
  dom.modalNikkeFooter.addEventListener('click', (e) => {
    const ownedBtn = e.target.closest('[data-modal-toggle-owned]');
    if (ownedBtn) {
      const id = ownedBtn.dataset.modalToggleOwned;
      toggleOwned(id);
      openNikkeBuildModal(id);
      return;
    }
    const stepBtn = e.target.closest('[data-modal-step-lb]');
    if (stepBtn && !stepBtn.disabled) {
      const id = stepBtn.dataset.modalStepLb;
      const delta = Number(stepBtn.dataset.delta) || 0;
      const cur = Number(getCurrentBox().limitBreaks?.[id]) || 0;
      setLimitBreak(id, cur + delta);
      openNikkeBuildModal(id);
      return;
    }
    const treasureBtn = e.target.closest('[data-modal-toggle-treasure]');
    if (treasureBtn) {
      const id = treasureBtn.dataset.modalToggleTreasure;
      toggleTreasure(id);
      openNikkeBuildModal(id);
    }
  });

  dom.modalNikkeFooter.addEventListener('change', (e) => {
    const lbSelect = e.target.closest('[data-modal-set-lb]');
    if (!lbSelect) return;
    const id = lbSelect.dataset.modalSetLb;
    setLimitBreak(id, Number(lbSelect.value));
    openNikkeBuildModal(id);
  });

  // 设置模态框
  dom.btnToggleKeyVis.addEventListener('click', () => {
    const isPwd = dom.settingApiKey.type === 'password';
    dom.settingApiKey.type = isPwd ? 'text' : 'password';
    dom.btnToggleKeyVis.textContent = isPwd ? '隐藏' : '显示';
  });

  dom.settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.customApi = {
      provider: channels[dom.settingProvider.value] || state.customApi.provider || 'auto',
      apiKey: dom.settingApiKey.value.trim(),
      model: dom.settingModel.value.trim(),
    };
    saveCustomApi();
    renderVisionStatus();
    closeModal('modal-settings');
    showToast('本地配置已保存', 'ok');
  });

  dom.btnClearCustomApi.addEventListener('click', () => {
    state.customApi = { provider: 'auto', apiKey: '', model: '' };
    saveCustomApi();
    dom.settingProvider.value = 'auto';
    dom.settingApiKey.value = '';
    dom.settingModel.value = '';
    renderVisionStatus();
    showToast('已清除自定义 Key');
  });

  // 二次确认弹窗
  dom.btnConfirmOk.addEventListener('click', () => {
    const fn = state.pendingConfirmAction;
    closeModal('modal-confirm');
    if (typeof fn === 'function') fn();
  });

  // 通用关闭弹窗
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) closeModal(e.target.id);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      closeShareMenu();
      document.querySelectorAll('.modal-backdrop:not(.is-hidden)').forEach((el) => closeModal(el.id));
    }
  });
}

async function bootstrap() {
  cacheDom();
  loadFromStorage();
  initManufacturerFilterChips();
  initInterceptionBossChips();
  initBossElementChips();
  bindEvents();

  if (window.innerWidth <= 768 && getCurrentBox().ownedIds.length > 0) {
    setUploadCollapsed(true);
  }

  state.assetManifest = await fetchAssetManifest();
  lounge = initLounge({ state, box:getCurrentBox, resolve:resolveNikkeById, avatar:getNikkeAvatarUrl, toast:showToast });
  recomputeAndRender();

  initHealthCheck();
  refreshLiveRosterForServer(state.server);
  refreshLiveEventsForServer(state.server);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
