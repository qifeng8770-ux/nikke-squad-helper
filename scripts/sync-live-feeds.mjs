#!/usr/bin/env node
/**
 * 胜利女神：妮姬（NIKKE）双源版本情报 & 角色增量补丁自动采集脚本
 *
 * 用法：
 *   node scripts/sync-live-feeds.mjs --check
 *   node scripts/sync-live-feeds.mjs --source cn --dry-run
 *   node scripts/sync-live-feeds.mjs --source global --dry-run
 *   node scripts/sync-live-feeds.mjs --source cn       # 仅读写 data/live-events-cn.json（供 tx-bj 每日定时同步）
 *   node scripts/sync-live-feeds.mjs --source global   # 仅读写 data/live-events-global.json 与 data/roster-patches.json（供 GitHub Actions）
 *
 * 安全铁律：
 * - 国服与国际服拆分为独立文件（live-events-cn.json / live-events-global.json），互不覆盖；
 * - 写 data/roster-patches.json 完整保留原有 patches / updates / upsert / add / candidateNikkes，未知 CD 新角色只入 candidateNikkes；
 * - 任何网络失败、空数组响应或非法 JSON 绝不覆盖已有有效快照、绝不虚构 updatedAt；
 * - 支持逗号分隔多 Key（ZHIPU_API_KEY="k1,k2"）自动解析首个有效 Key。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NIKKE_ROSTER,
  mergeRosterPatch
} from '../shared/nikke-roster.js';
import { normalizeName } from '../shared/name-matcher.js';
import {
  EVENTS_UPDATED_AT,
  getEventsFeedForServer,
  mergeEventsOverlay
} from '../shared/events-feed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LIVE_EVENTS_CN_PATH = path.join(DATA_DIR, 'live-events-cn.json');
const LIVE_EVENTS_GLOBAL_PATH = path.join(DATA_DIR, 'live-events-global.json');
const LIVE_EVENTS_LEGACY_PATH = path.join(DATA_DIR, 'live-events.json');
const ROSTER_PATCHES_PATH = path.join(DATA_DIR, 'roster-patches.json');

function parseCliArgs(argv) {
  let source = 'all';
  let dryRun = false;
  let checkOnly = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') dryRun = true;
    else if (a === '--check') checkOnly = true;
    else if (a === '--source' && argv[i + 1]) {
      source = argv[i + 1];
      i += 1;
    } else if (a.startsWith('--source=')) {
      source = a.slice('--source='.length);
    }
  }
  if (!['cn', 'global', 'all'].includes(source)) {
    throw new Error(`非法 --source 参数：${source}（仅支持 cn | global | all）`);
  }
  return { source, dryRun, checkOnly };
}

function getFirstValidApiKey(rawEnvVal) {
  return (
    String(rawEnvVal || '')
      .split(',')
      .map((k) => k.trim())
      .find(Boolean) || ''
  );
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return { exists: false, data: null, error: null };
    const raw = fs.readFileSync(filePath, 'utf8');
    return { exists: true, data: JSON.parse(raw), error: null };
  } catch (err) {
    return { exists: true, data: null, error: err?.message || 'JSON 解析失败' };
  }
}

function writeJsonAtomic(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function todayIsoDate(now = new Date()) {
  // 统一按北京时间（UTC+8）输出 YYYY-MM-DD，避免 05:30 定时同步落在前一天 UTC 日期
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function stripHtmlToText(html, maxLen = 6000) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function extractJsonObject(text) {
  const s = String(text || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function fetchText(url, timeoutMs = 5000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-live-sync/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchJson(url, timeoutMs = 5000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-live-sync/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** 判断模型提炼出的活动对象是否包含实质有效新增内容（空数组一律拒收） */
function hasSubstantiveEventsPayload(parsed, server) {
  if (!parsed || typeof parsed !== 'object') return false;
  const actCount = Array.isArray(parsed.activities)
    ? parsed.activities.filter((a) => a && typeof a.title === 'string' && a.title.trim()).length
    : 0;
  const nkCount = Array.isArray(parsed.upcomingNikkes)
    ? parsed.upcomingNikkes.filter((n) => n && typeof n.nameCn === 'string' && n.nameCn.trim()).length
    : 0;
  const codeCount =
    server === 'global' && Array.isArray(parsed.giftCodes)
      ? parsed.giftCodes.filter((g) => g && typeof g.code === 'string' && g.code.trim()).length
      : 0;
  return actCount > 0 || nkCount > 0 || codeCount > 0;
}

/** 使用免费智谱 glm-4-flash 将公开公告正文提炼为结构化活动与上新 JSON */
async function distillEventsWithZhipu(server, rawText) {
  const apiKey = getFirstValidApiKey(process.env.ZHIPU_API_KEY);
  if (!apiKey || !rawText || rawText.length < 80) return null;

  const model = process.env.ZHIPU_TEXT_MODEL || 'glm-4-flash';
  const prompt = `你是《胜利女神：妮姬》版本情报整理员。请从下方${server === 'cn' ? '国服《胜利女神：新的希望》' : '国际服 NIKKE'}公开页面文本中，仅提取明确出现的当前活动、即将上新妮姬与有效礼包码（没有就留空数组，严禁编造）。\n只输出合法 JSON 对象，字段结构：\n{"headline":"一句话摘要","activities":[{"id":"唯一id","title":"活动标题","status":"live|upcoming|ending_soon","period":"时间","summary":"摘要","highlights":["要点"]}],"upcomingNikkes":[{"id":"id","nameCn":"中文名","nameGlobal":"英文名","status":"live|upcoming|rerun|ending_soon","period":"时间","burst":3,"weapon":"AR","element":"fire","manufacturer":"pilgrim","roleText":"定位","pullAdvice":"必抽/金票推荐|按Box补强|XP/省钻观望","summary":"简评"}],"giftCodes":[{"code":"CDK","reward":"奖励","note":"备注"}]}\n\n原文节选：\n${rawText}`;

  const res = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [{ role: 'user', content: prompt }]
    }),
    signal: AbortSignal.timeout(20000)
  });

  if (!res.ok) {
    throw new Error(`Zhipu HTTP ${res.status}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return extractJsonObject(content);
}

/**
 * 按字段增量合并新采集情报到「上一份有效快照」：
 * 若本次只采到部分字段（例如新 CDK 但 activities/upcomingNikkes 为空），沿用旧快照的活动与上新列表，绝不倒退回静态基线。
 */
export function mergeWithPreviousSnapshot(server, prevSnapshot, incomingOverlay, updatedDate = todayIsoDate()) {
  const srv = server === 'global' ? 'global' : 'cn';
  const prevBase = mergeEventsOverlay(srv, prevSnapshot);
  if (!incomingOverlay || typeof incomingOverlay !== 'object') {
    return prevBase;
  }

  const incomingMerged = mergeEventsOverlay(srv, { ...incomingOverlay, updatedAt: updatedDate });
  const hasNewHeadline = typeof incomingOverlay.headline === 'string' && incomingOverlay.headline.trim().length > 0;
  const hasNewActivities =
    Array.isArray(incomingOverlay.activities) &&
    incomingOverlay.activities.some((a) => a && typeof a.title === 'string' && a.title.trim());
  const hasNewUpcoming =
    Array.isArray(incomingOverlay.upcomingNikkes) &&
    incomingOverlay.upcomingNikkes.some((n) => n && typeof n.nameCn === 'string' && n.nameCn.trim());
  const hasNewCodes =
    Array.isArray(incomingOverlay.giftCodes) &&
    incomingOverlay.giftCodes.some((g) => g && typeof g.code === 'string' && g.code.trim());

  if (!hasNewHeadline && !hasNewActivities && !hasNewUpcoming && !hasNewCodes) {
    return prevBase;
  }

  return {
    server: srv,
    updatedAt: updatedDate,
    headline: hasNewHeadline ? incomingMerged.headline : prevBase.headline,
    activities: hasNewActivities ? incomingMerged.activities : prevBase.activities,
    upcomingNikkes: hasNewUpcoming ? incomingMerged.upcomingNikkes : prevBase.upcomingNikkes,
    giftCodes: hasNewCodes ? incomingMerged.giftCodes : prevBase.giftCodes
  };
}

/** 国服源采集（面向 tx-bj，仅更新 data/live-events-cn.json） */
async function collectCnSource(prevCnSnapshot = null) {
  const sources = [
    { name: 'GameKee 国服维基', url: 'https://nikke.gamekee.com/' },
    { name: '国服官网', url: 'https://nikke.qq.com/' }
  ];
  const snippets = [];

  for (const src of sources) {
    try {
      const html = await fetchText(src.url, 5000);
      const text = stripHtmlToText(html, 3000);
      if (text.length >= 60) {
        snippets.push(`[${src.name}] ${text}`);
      }
    } catch (err) {
      console.log(`  [cn] ${src.name} 抓取降级：${err?.message || 'timeout'}`);
    }
  }

  if (snippets.length === 0) {
    return { ok: false, reason: '国服公开源均不可达或无有效内容，保留现有 live-events-cn.json 不覆盖' };
  }

  const combinedText = snippets.join('\n\n');
  if (!getFirstValidApiKey(process.env.ZHIPU_API_KEY)) {
    return {
      ok: false,
      reason: `已抓取国服公开文本（${combinedText.length} 字），未配置 ZHIPU_API_KEY 跳过提炼，保留现有快照`
    };
  }

  try {
    const parsed = await distillEventsWithZhipu('cn', combinedText);
    if (!hasSubstantiveEventsPayload(parsed, 'cn')) {
      return { ok: false, reason: 'glm-4-flash 返回空活动/空上新数组，判定无有效新增，绝不覆盖快照也不更新 updatedAt' };
    }
    const merged = mergeWithPreviousSnapshot('cn', prevCnSnapshot, parsed, todayIsoDate());
    return { ok: true, cnOverlay: merged };
  } catch (err) {
    return { ok: false, reason: `glm-4-flash 提炼失败（${err?.message || 'error'}），保留现有快照` };
  }
}

/** 国际服源采集（支持 tx-bj 国内直连中文国际服情报 + 海外 Prydwen 可选补充，免梯子免 GitHub 单机更新） */
async function collectGlobalSource(prevGlobalSnapshot = null) {
  const result = { ok: false, globalOverlay: null, candidateNikkes: [], notes: [] };
  const knownGlobalNames = new Set(NIKKE_ROSTER.map((n) => normalizeName(n.nameGlobal)));

  // 1. 国内直连中文国际服公开资讯（GameKee 国际服公开词条更新接口，无需梯子即可在 tx-bj 运行）
  const directSnippets = [];
  try {
    const gkRes = await fetch('https://www.gamekee.com/v1/wiki/entry', {
      headers: {
        'game-alias': 'nikke',
        'user-agent': 'nikke-squad-helper-live-sync/1.0'
      },
      signal: AbortSignal.timeout(5000)
    });
    if (gkRes.ok) {
      const gkJson = await gkRes.json();
      const updates = Array.isArray(gkJson?.data?.new_update_list) ? gkJson.data.new_update_list : [];
      const lines = updates
        .slice(0, 30)
        .map((item) => [item?.title, item?.summary || item?.desc].filter(Boolean).join(' - '))
        .filter((s) => s.length >= 4);
      if (lines.length > 0) {
        directSnippets.push(`[GameKee 国际服最新动态]\n${lines.join('\n')}`);
      }
    }
  } catch (err) {
    result.notes.push(`GameKee 国际服接口抓取降级：${err?.message || 'timeout'}`);
  }

  if (directSnippets.length > 0) {
    const combinedDirect = directSnippets.join('\n\n').slice(0, 4500);
    if (getFirstValidApiKey(process.env.ZHIPU_API_KEY)) {
      try {
        const parsed = await distillEventsWithZhipu('global', combinedDirect);
        if (hasSubstantiveEventsPayload(parsed, 'global')) {
          result.globalOverlay = mergeWithPreviousSnapshot('global', prevGlobalSnapshot, parsed, todayIsoDate());
          result.ok = true;
          result.notes.push(`国内直连 GameKee + glm-4-flash 成功提炼国际服活动/CDK（活动 ${result.globalOverlay.activities.length} 条）`);
        } else {
          result.notes.push('国内直连提炼返回空数组，保留现有 live-events-global.json 不覆盖');
        }
      } catch (err) {
        result.notes.push(`国内直连 glm-4-flash 提炼降级：${err?.message || 'error'}`);
      }
    } else {
      result.notes.push(`国内直连已抓取 GameKee 国际服最新动态（${combinedDirect.length} 字），未配置 ZHIPU_API_KEY 跳过提炼，保留现有快照`);
    }
  } else {
    result.notes.push('国内直连 GameKee 未返回有效动态，跳过国际服活动覆写');
  }

  // 2. 海外可选补充：探测 Prydwen 国际服 SSR 角色增量（未知 CD 角色先写入 candidateNikkes，绝不瞎猜 20s 直入配队池）
  try {
    const data = await fetchJson('https://www.prydwen.gg/page-data/nikke/characters/page-data.json', 5000);
    const nodes = data?.result?.data?.allContentfulNikkeCharacter?.nodes || [];
    const ssrNodes = nodes.filter((x) => String(x?.rarity || '').toUpperCase() === 'SSR');
    const elemMap = { fire: 'fire', water: 'water', wind: 'wind', electric: 'electric', iron: 'iron' };
    const mfrMap = { elysion: 'elysion', missilis: 'missilis', tetra: 'tetra', pilgrim: 'pilgrim', abnormal: 'abnormal' };

    for (const item of ssrNodes) {
      const nameGlobal = String(item?.name || '').trim();
      const norm = normalizeName(nameGlobal);
      if (!norm || knownGlobalNames.has(norm)) continue;
      const burstNum = Number(item?.burstType);
      const element = elemMap[String(item?.element || '').toLowerCase()] || null;
      const manufacturer = mfrMap[String(item?.manufacturer || '').toLowerCase()] || null;
      const weapon = String(item?.weapon || '').toUpperCase();
      const slug = String(item?.slug || nameGlobal)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!slug) continue;
      result.candidateNikkes.push({
        id: slug,
        nameGlobal,
        burst: [1, 2, 3].includes(burstNum) ? burstNum : null,
        burstCd: null,
        weapon: ['AR', 'SMG', 'SG', 'SR', 'RL', 'MG'].includes(weapon) ? weapon : null,
        element,
        manufacturer,
        discoveredAt: todayIsoDate(),
        source: 'prydwen'
      });
    }
    if (result.candidateNikkes.length > 0) {
      result.ok = true;
      result.notes.push(`Prydwen 发现 ${result.candidateNikkes.length} 名新 SSR，已记入 candidateNikkes 候选队列（不自动猜测 CD 注入配队池）`);
    } else {
      result.notes.push(`Prydwen 角色库连通正常（共 ${ssrNodes.length} 名 SSR），无新增候选`);
    }
  } catch (err) {
    result.notes.push(`Prydwen 海外补充拉取降级：${err?.message || 'timeout'}`);
  }

  // 3. 若国内直连未产出新国际服活动，再尝试 Prydwen 海外活动页作为备选
  if (!result.globalOverlay) {
    try {
      const html = await fetchText('https://www.prydwen.gg/nikke/', 5000);
      const text = stripHtmlToText(html, 4000);
      if (text.length >= 100 && getFirstValidApiKey(process.env.ZHIPU_API_KEY)) {
        const parsed = await distillEventsWithZhipu('global', text);
        if (hasSubstantiveEventsPayload(parsed, 'global')) {
          result.globalOverlay = mergeWithPreviousSnapshot('global', prevGlobalSnapshot, parsed, todayIsoDate());
          result.ok = true;
          result.notes.push('Prydwen 海外国际服活动与礼包码提炼成功');
        }
      }
    } catch (err) {
      result.notes.push(`海外活动页备选探测降级：${err?.message || 'timeout'}`);
    }
  }

  return result;
}

/** 保留既有补丁文件所有字段（patches/updates/upsert/add/candidateNikkes）并安全追加新候选 */
export function mergeRosterPatchFilePayload(existingPayload, newCandidates, updatedDate) {
  const base = existingPayload && typeof existingPayload === 'object' ? { ...existingPayload } : {};
  const patches = Array.isArray(base.patches) ? [...base.patches] : [];
  const updates = Array.isArray(base.updates) ? [...base.updates] : [];
  const upsert = Array.isArray(base.upsert) ? [...base.upsert] : [];
  const add = Array.isArray(base.add) ? [...base.add] : [];
  const candidateNikkes = Array.isArray(base.candidateNikkes) ? [...base.candidateNikkes] : [];

  const knownIds = new Set([
    ...patches.map((x) => x?.id),
    ...updates.map((x) => x?.id),
    ...upsert.map((x) => x?.id),
    ...add.map((x) => x?.id),
    ...candidateNikkes.map((x) => x?.id)
  ].filter(Boolean));

  let addedCount = 0;
  for (const cand of Array.isArray(newCandidates) ? newCandidates : []) {
    if (!cand?.id || knownIds.has(cand.id)) continue;
    candidateNikkes.push(cand);
    knownIds.add(cand.id);
    addedCount += 1;
  }

  const next = {
    ...base,
    updatedAt: addedCount > 0 ? updatedDate : base.updatedAt || EVENTS_UPDATED_AT,
    patches,
    updates,
    upsert,
    add,
    candidateNikkes
  };

  return { payload: next, addedCount };
}

function summarizeServerOverlay(srv, splitRes, legacyRes) {
  const sourceRes = splitRes.exists ? splitRes : legacyRes;
  const rawOverlay = sourceRes.data
    ? sourceRes.data[srv] && typeof sourceRes.data[srv] === 'object'
      ? sourceRes.data[srv]
      : !sourceRes.data.cn && !sourceRes.data.global
        ? sourceRes.data
        : null
    : null;

  const rawActCount = Array.isArray(rawOverlay?.activities) ? rawOverlay.activities.length : 0;
  const rawNkCount = Array.isArray(rawOverlay?.upcomingNikkes) ? rawOverlay.upcomingNikkes.length : 0;
  const rawCodeCount = Array.isArray(rawOverlay?.giftCodes) ? rawOverlay.giftCodes.length : 0;

  const merged = mergeEventsOverlay(srv, sourceRes.data);
  const fallbackActCount = rawActCount === 0 ? merged.activities.length : 0;
  const fallbackNkCount = rawNkCount === 0 ? merged.upcomingNikkes.length : 0;

  return {
    fileLabel: splitRes.exists ? path.basename(srv === 'cn' ? LIVE_EVENTS_CN_PATH : LIVE_EVENTS_GLOBAL_PATH) : legacyRes.exists ? 'live-events.json(兼容)' : '无增量文件',
    rawActCount,
    rawNkCount,
    rawCodeCount,
    fallbackActCount,
    fallbackNkCount,
    merged,
    updatedAt: merged.updatedAt
  };
}

function runCheckMode() {
  console.log('=== NIKKE 热加载数据源完整性自检 [--check] ===');
  const errors = [];

  const cnRes = readJsonSafe(LIVE_EVENTS_CN_PATH);
  const glRes = readJsonSafe(LIVE_EVENTS_GLOBAL_PATH);
  const legacyRes = readJsonSafe(LIVE_EVENTS_LEGACY_PATH);
  const patchRes = readJsonSafe(ROSTER_PATCHES_PATH);

  if (cnRes.exists && cnRes.error) errors.push(`data/live-events-cn.json 解析失败：${cnRes.error}`);
  if (glRes.exists && glRes.error) errors.push(`data/live-events-global.json 解析失败：${glRes.error}`);
  if (legacyRes.exists && legacyRes.error) errors.push(`data/live-events.json 解析失败：${legacyRes.error}`);
  if (patchRes.exists && patchRes.error) errors.push(`data/roster-patches.json 解析失败：${patchRes.error}`);

  const cnInfo = summarizeServerOverlay('cn', cnRes, legacyRes);
  const glInfo = summarizeServerOverlay('global', glRes, legacyRes);
  const mergedRoster = mergeRosterPatch(patchRes.data);

  if (!cnInfo.merged.activities.length || !cnInfo.merged.upcomingNikkes.length) {
    errors.push('合并后的国服活动或上新列表为空');
  }
  if (!glInfo.merged.activities.length || !glInfo.merged.upcomingNikkes.length) {
    errors.push('合并后的国际服活动或上新列表为空');
  }
  if (mergedRoster.length < NIKKE_ROSTER.length) {
    errors.push('合并后的角色库数量异常减少');
  }

  const pData = patchRes.data || {};
  const rawPatchCounts = {
    patches: Array.isArray(pData.patches) ? pData.patches.length : 0,
    updates: Array.isArray(pData.updates) ? pData.updates.length : 0,
    upsert: Array.isArray(pData.upsert) ? pData.upsert.length : 0,
    add: Array.isArray(pData.add) ? pData.add.length : 0,
    candidates: Array.isArray(pData.candidateNikkes) ? pData.candidateNikkes.length : 0
  };

  console.log(`- 内建基准日: ${EVENTS_UPDATED_AT}`);
  console.log(
    `- 国服 [${cnInfo.fileLabel}] | 原始增量: ${cnInfo.rawActCount} 活动/${cnInfo.rawNkCount} UP | 回退内建: ${cnInfo.fallbackActCount} 活动/${cnInfo.fallbackNkCount} UP | 真实 updatedAt: ${cnInfo.updatedAt}`
  );
  console.log(
    `- 国际服 [${glInfo.fileLabel}] | 原始增量: ${glInfo.rawActCount} 活动/${glInfo.rawNkCount} UP/${glInfo.rawCodeCount} CDK | 回退内建: ${glInfo.fallbackActCount} 活动/${glInfo.fallbackNkCount} UP | 真实 updatedAt: ${glInfo.updatedAt}`
  );
  console.log(
    `- 角色补丁 [roster-patches.json] | patches=${rawPatchCounts.patches}, updates=${rawPatchCounts.updates}, upsert=${rawPatchCounts.upsert}, add=${rawPatchCounts.add}, candidateNikkes=${rawPatchCounts.candidates} | 生效总角色: ${mergedRoster.length} 名 | updatedAt: ${pData.updatedAt || EVENTS_UPDATED_AT}`
  );

  if (errors.length > 0) {
    for (const e of errors) console.error(`  x ${e}`);
    process.exitCode = 1;
    return;
  }
  console.log('\n[自检通过] 0 错误，双区服独立热加载与回退链路正常。');
}

async function main() {
  const { source, dryRun, checkOnly } = parseCliArgs(process.argv.slice(2));
  if (checkOnly) {
    runCheckMode();
    return;
  }

  console.log(`=== NIKKE 双源自动采集 [source=${source}, dryRun=${dryRun}] ===`);

  if (source === 'cn' || source === 'all') {
    const prevCn = readJsonSafe(LIVE_EVENTS_CN_PATH).data;
    const cnRes = await collectCnSource(prevCn);
    if (cnRes.ok && cnRes.cnOverlay) {
      if (dryRun) {
        console.log(`  [cn][DRY-RUN] 采集到 ${cnRes.cnOverlay.activities.length} 活动 / ${cnRes.cnOverlay.upcomingNikkes.length} UP，未写入 live-events-cn.json`);
      } else {
        writeJsonAtomic(LIVE_EVENTS_CN_PATH, cnRes.cnOverlay);
        console.log(`  [cn][已原子写入] ${LIVE_EVENTS_CN_PATH}`);
      }
    } else {
      console.log(`  [cn] ${cnRes.reason}`);
    }
  }

  if (source === 'global' || source === 'all') {
    const prevGl = readJsonSafe(LIVE_EVENTS_GLOBAL_PATH).data;
    const glRes = await collectGlobalSource(prevGl);
    for (const note of glRes.notes) console.log(`  [global] ${note}`);

    if (glRes.globalOverlay) {
      if (dryRun) {
        console.log(`  [global][DRY-RUN] 采集到国际服新活动/CDK，未写入 live-events-global.json`);
      } else {
        writeJsonAtomic(LIVE_EVENTS_GLOBAL_PATH, glRes.globalOverlay);
        console.log(`  [global][已原子写入] ${LIVE_EVENTS_GLOBAL_PATH}`);
      }
    } else {
      console.log('  [global] 无新增有效活动数据，未覆盖 data/live-events-global.json');
    }

    if (glRes.candidateNikkes.length > 0) {
      const existingPatchRes = readJsonSafe(ROSTER_PATCHES_PATH);
      if (existingPatchRes.exists && existingPatchRes.error) {
        console.error(
          `  [global][严重错误] 已有 data/roster-patches.json 解析失败（${existingPatchRes.error}），禁止覆写以防丢失历史 updates！`
        );
        process.exitCode = 1;
        return;
      }
      const { payload, addedCount } = mergeRosterPatchFilePayload(
        existingPatchRes.data,
        glRes.candidateNikkes,
        todayIsoDate()
      );
      if (addedCount > 0) {
        if (dryRun) {
          console.log(`  [global][DRY-RUN] 发现 ${addedCount} 名新候选角色，未写入 roster-patches.json`);
        } else {
          mergeRosterPatch(payload);
          writeJsonAtomic(ROSTER_PATCHES_PATH, payload);
          console.log(`  [global][已原子写入] ${ROSTER_PATCHES_PATH}（新增 ${addedCount} 候选，保留原有 updates/patches）`);
        }
      } else {
        console.log('  [global] 候选角色均已记录，未覆盖 data/roster-patches.json');
      }
    } else {
      console.log('  [global] 无新增候选角色，未覆盖 data/roster-patches.json');
    }
  }
}

const isDirectExec = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExec) {
  main().catch((err) => {
    console.error('双源采集脚本异常（未覆盖任何已有数据文件）:', err?.message || err);
    process.exitCode = 1;
  });
}
