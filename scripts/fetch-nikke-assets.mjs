#!/usr/bin/env node
/**
 * 胜利女神：妮姬（NIKKE）全量官方高清角色头像 & 活动 CG 横幅本地化拉取脚本
 *
 * 安全铁律：
 * - 新图片先写 .tmp 并经 sharp(tmp).metadata() 校验解码成功后再原子 rename 替换正式 .webp；
 * - 增量模式校验已有 WebP 的 RIFF...WEBP 魔数头，保留已有有效清单条目（补丁读取失败不丢头像）；
 * - 先完成全部完整性校验，全部通过后再原子替换 web/assets/asset-manifest.json（绝不先覆写再报错）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NIKKE_ROSTER, mergeRosterPatch } from '../shared/nikke-roster.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT_DIR, 'web', 'assets');
const NIKKES_DIR = path.join(ASSETS_DIR, 'nikkes');
const EVENTS_DIR = path.join(ASSETS_DIR, 'events');
const MANIFEST_PATH = path.join(ASSETS_DIR, 'asset-manifest.json');

const L2D_JSON_URL = 'https://cdn.jsdelivr.net/gh/Nikke-db/nikke-db-vue@main/src/utils/json/l2d.json';
const PROFILES_JSON_URL = 'https://cdn.jsdelivr.net/gh/Nikke-db/nikke-db-vue@main/src/utils/json/characterProfiles.json';
const DB_CDN_BASE = 'https://cdn.jsdelivr.net/gh/Nikke-db/Nikke-db.github.io@main';

const MANUAL_DB_ID_MAP = {
  asuka: ['c830'],
  'rei-tentative-name': ['c834'],
  mari: ['c832'],
  'ada-wong': ['c840'],
  'jill-valentine': ['c841'],
  'dorothy-goddess': ['c474', 'c233'],
  'snow-white-heavy-arms': ['c471'],
  'quiry-blind-rudolph': ['c034'],
  naga: ['c450', 'c450_01', 'c450_02'],
  chime: ['c331', 'c331_01']
};

const EVENT_BANNERS = [
  {
    key: 'cn-ice-dragon',
    candidates: [
      'images/gallery/icedragonsaga/EventScene_icedragonsaga_05_1.png',
      'images/gallery/icedragonsaga/EventScene_icedragonsaga_02_1.png',
      'images/gallery/icedragonsaga/EventScene_icedragonsaga_01.png'
    ]
  },
  {
    key: 'cn-bunny',
    candidates: [
      'images/gallery/goldencoinrush/EventScene_GoldenCoinRush_01_1.png',
      'images/gallery/coinrushshowdown/EventScene_coinrushshowdown_02.webp'
    ]
  },
  {
    key: 'cn-newyear',
    candidates: [
      'images/gallery/brandnewyear/EventScene_BrandNewYear_01.png',
      'images/gallery/footstepwalkrun/EventScene_footstepwalkrun_02_2.png'
    ]
  },
  {
    key: 'global-fairytale',
    candidates: [
      'images/gallery/goddessfall/EventScene_goddessfall_04.webp',
      'images/gallery/goddessfall/EventScene_goddessfall_03.webp',
      'images/gallery/overzone/EventScene_OverZone_02.png'
    ]
  },
  {
    key: 'global-stepup',
    candidates: [
      'images/gallery/lastkingdom/EventScene_lastkingdom_03.png',
      'images/gallery/lastkingdom/EventScene_lastkingdom_01_3.png',
      'images/gallery/oldtales/EventScene_oldtales_02_2.png'
    ]
  },
  {
    key: 'global-winter',
    candidates: [
      'images/gallery/snowfalloasis/EventScene_snowfalloasis_01_1.png',
      'images/gallery/miraclesnow/EventScene_MiracleSnow_01.png'
    ]
  },
  {
    key: 'global-birthday',
    candidates: [
      'images/gallery/unbreakablesphere/EventScene_unbreakablesphere_01_1.png',
      'images/gallery/whitememory/whitememory_03.png'
    ]
  }
];

function normKey(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** 校验文件存在、体积合理且具备合法 WebP 魔数头（RIFF....WEBP） */
function isValidWebpFile(filePath, minBytes = 512) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < minBytes) return false;
    const fd = fs.openSync(filePath, 'r');
    try {
      const header = Buffer.alloc(12);
      const bytesRead = fs.readSync(fd, header, 0, 12, 0);
      if (bytesRead < 12) return false;
      return (
        header.subarray(0, 4).toString('ascii') === 'RIFF' &&
        header.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

/** 将 sharp 管线先输出到 .tmp 并经 sharp(tmp).metadata() 校验后再原子 rename 替换目标文件 */
async function writeValidatedWebpAtomic(pipeline, outFile) {
  const tmpFile = `${outFile}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 6)}`;
  try {
    await pipeline.webp({ quality: 82 }).toFile(tmpFile);
    const meta = await sharp(tmpFile).metadata();
    if (!meta || meta.format !== 'webp' || !meta.width || !meta.height) {
      throw new Error('WebP 元数据校验失败');
    }
    if (!isValidWebpFile(tmpFile, 512)) {
      throw new Error('WebP 魔数头校验失败');
    }
    fs.renameSync(tmpFile, outFile);
    return true;
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function readExistingManifestSafe() {
  try {
    if (!fs.existsSync(MANIFEST_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // ignore corrupt old manifest
  }
  return null;
}

function writeJsonAtomic(filePath, payload) {
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

async function fetchBuffer(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-assets/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) return null;
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function fetchJson(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-assets/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function resolveDbIdsForNikke(nikke, l2dByNorm, l2dChars) {
  const candidates = [];
  const pushUnique = (id) => {
    if (id && /^c\d+(_\d+)?$/.test(id) && !candidates.includes(id)) candidates.push(id);
  };

  if (MANUAL_DB_ID_MAP[nikke.id]) {
    for (const id of MANUAL_DB_ID_MAP[nikke.id]) pushUnique(id);
  }

  const k = normKey(nikke.nameGlobal);
  if (l2dByNorm.has(k)) {
    for (const item of l2dByNorm.get(k)) pushUnique(item.id);
  }

  for (const al of nikke.aliases || []) {
    if (/^[a-z0-9\s:().-]+$/i.test(al)) {
      const ak = normKey(al);
      if (l2dByNorm.has(ak)) {
        for (const item of l2dByNorm.get(ak)) pushUnique(item.id);
      }
    }
  }

  if (candidates.length === 0) {
    const firstWord = normKey(nikke.nameGlobal.split(/[:(]/)[0]);
    if (firstWord && l2dByNorm.has(firstWord)) {
      for (const item of l2dByNorm.get(firstWord)) pushUnique(item.id);
    } else if (firstWord.length >= 4) {
      const fuzzy = l2dChars.find((x) => !x.id.startsWith('c9') && normKey(x.name) === firstWord);
      if (fuzzy) pushUnique(fuzzy.id);
    }
  }

  return candidates;
}

async function fetchOneNikkePortrait(nikke, dbIds, force = false) {
  const outFile = path.join(NIKKES_DIR, `${nikke.id}.webp`);
  if (!force && isValidWebpFile(outFile, 512)) {
    return { ok: true, cached: true };
  }

  for (const dbId of dbIds) {
    const urls = [
      { url: `${DB_CDN_BASE}/images/sprite/si_${dbId}_00_s.png`, isFullBody: false },
      { url: `${DB_CDN_BASE}/images/sprite/si_${dbId}_00.png`, isFullBody: false },
      { url: `${DB_CDN_BASE}/images/FB/${dbId}_00.png`, isFullBody: true }
    ];

    for (const item of urls) {
      const buf = await fetchBuffer(item.url, 15000).catch(() => null);
      if (!buf || buf.length < 1024) continue;
      try {
        let pipeline = sharp(buf);
        if (item.isFullBody) {
          const meta = await pipeline.metadata();
          if (meta.width && meta.height && meta.height > meta.width * 1.1) {
            const cropSize = Math.min(meta.width, Math.round(meta.height * 0.45));
            const left = Math.max(0, Math.round((meta.width - cropSize) / 2));
            pipeline = sharp(buf).extract({ left, top: 0, width: cropSize, height: cropSize });
          }
        }
        pipeline = pipeline.resize(220, 220, { fit: 'cover', position: 'top' });
        await writeValidatedWebpAtomic(pipeline, outFile);
        return { ok: true, dbId, source: item.isFullBody ? 'FB' : 'sprite' };
      } catch {
        // 损坏图片继续试下一候选项
      }
    }
  }
  return { ok: false };
}

async function fetchOneEventBanner(cfg, force = false) {
  const outFile = path.join(EVENTS_DIR, `${cfg.key}.webp`);
  if (!force && isValidWebpFile(outFile, 2048)) {
    return { ok: true, rel: 'cached' };
  }
  for (const rel of cfg.candidates) {
    const buf = await fetchBuffer(`${DB_CDN_BASE}/${rel}`, 20000).catch(() => null);
    if (!buf || buf.length < 4096) continue;
    try {
      const pipeline = sharp(buf).resize(960, 420, { fit: 'cover', position: 'attention' });
      await writeValidatedWebpAtomic(pipeline, outFile);
      return { ok: true, rel };
    } catch {
      // 尝试下一候选 CG
    }
  }
  return { ok: false };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const cliArgs = new Set(process.argv.slice(2));
  const force = cliArgs.has('--force');
  const incremental = cliArgs.has('--incremental');

  fs.mkdirSync(NIKKES_DIR, { recursive: true });
  fs.mkdirSync(EVENTS_DIR, { recursive: true });

  const oldManifest = readExistingManifestSafe();

  let effectiveRoster = NIKKE_ROSTER;
  const patchPath = path.join(ROOT_DIR, 'data', 'roster-patches.json');
  try {
    if (fs.existsSync(patchPath)) {
      const patchData = JSON.parse(fs.readFileSync(patchPath, 'utf8'));
      effectiveRoster = mergeRosterPatch(patchData);
    }
  } catch (err) {
    console.warn(`[warn] 读取 data/roster-patches.json 失败（${err?.message}），将保留已有 manifest 中的合法条目`);
    effectiveRoster = NIKKE_ROSTER;
  }

  console.log(`=== 拉取 NIKKE 官方高清头像 & 活动 CG 横幅 [${incremental ? 'incremental' : force ? 'force' : 'default'}] ===`);
  const [l2d, profiles] = await Promise.all([
    fetchJson(L2D_JSON_URL),
    fetchJson(PROFILES_JSON_URL).catch(() => ({}))
  ]);

  const l2dChars = (Array.isArray(l2d) ? l2d : []).filter((x) => x && /^c\d+(_\d+)?$/.test(x.id));
  l2dChars.sort((a, b) => {
    const aNpc = a.id.startsWith('c9') ? 1 : 0;
    const bNpc = b.id.startsWith('c9') ? 1 : 0;
    const aSkin = a.id.includes('_') ? 1 : 0;
    const bSkin = b.id.includes('_') ? 1 : 0;
    return aNpc - bNpc || aSkin - bSkin || a.id.localeCompare(b.id);
  });

  const l2dByNorm = new Map();
  for (const e of l2dChars) {
    const k = normKey(e.name);
    if (!k) continue;
    if (!l2dByNorm.has(k)) l2dByNorm.set(k, []);
    l2dByNorm.get(k).push(e);
  }
  console.log(`- 已加载 Nikke-db 映射：${l2dChars.length} 条立绘索引，${Object.keys(profiles || {}).length} 条档案索引`);

  // 先继承旧 manifest 中仍存在且通过 WebP 魔数头校验的合法条目（确保补丁读取异常也不丢头像）
  const nikkeManifest = {};
  const eventManifest = {};
  if (oldManifest && !force) {
    for (const [id, relUrl] of Object.entries(oldManifest.nikkes || {})) {
      const f = path.join(NIKKES_DIR, `${id}.webp`);
      if (typeof relUrl === 'string' && isValidWebpFile(f, 512)) {
        nikkeManifest[id] = relUrl;
      }
    }
    for (const [key, relUrl] of Object.entries(oldManifest.events || {})) {
      const f = path.join(EVENTS_DIR, `${key}.webp`);
      if (typeof relUrl === 'string' && isValidWebpFile(f, 2048)) {
        eventManifest[key] = relUrl;
      }
    }
  }

  // 1. 并发拉取全量 SSR 妮姬真头像
  const missed = [];
  await runPool(effectiveRoster, 12, async (nikke) => {
    const dbIds = resolveDbIdsForNikke(nikke, l2dByNorm, l2dChars);
    const res = await fetchOneNikkePortrait(nikke, dbIds, force);
    if (res.ok) {
      nikkeManifest[nikke.id] = `/assets/nikkes/${nikke.id}.webp`;
    } else if (!nikkeManifest[nikke.id]) {
      missed.push(`${nikke.id}(${nikke.nameCn}/${nikke.nameGlobal})`);
    }
  });

  // 2. 并发拉取 7 张官方活动 CG 横幅
  const missedEvents = [];
  await runPool(EVENT_BANNERS, 4, async (cfg) => {
    const res = await fetchOneEventBanner(cfg, force);
    if (res.ok) {
      eventManifest[cfg.key] = `/assets/events/${cfg.key}.webp`;
      console.log(`  [CG] ${cfg.key}.webp <= ${res.rel}`);
    } else if (!eventManifest[cfg.key]) {
      missedEvents.push(cfg.key);
    }
  });

  // 3. 写入 manifest 前先完成全量完整性与 WebP 魔数头校验
  const invalidFiles = [];
  for (const id of Object.keys(nikkeManifest)) {
    if (!isValidWebpFile(path.join(NIKKES_DIR, `${id}.webp`), 512)) {
      invalidFiles.push(`nikkes/${id}.webp`);
    }
  }
  for (const key of Object.keys(eventManifest)) {
    if (!isValidWebpFile(path.join(EVENTS_DIR, `${key}.webp`), 2048)) {
      invalidFiles.push(`events/${key}.webp`);
    }
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    nikkes: nikkeManifest,
    events: eventManifest,
    stats: {
      totalRoster: effectiveRoster.length,
      matchedNikkes: Object.keys(nikkeManifest).length,
      eventBanners: Object.keys(eventManifest).length
    }
  };

  console.log(`\n=== 拉取汇总 ===`);
  console.log(`- 真实妮姬头像: ${manifest.stats.matchedNikkes} / ${manifest.stats.totalRoster}`);
  console.log(`- 官方活动横幅: ${manifest.stats.eventBanners} / ${EVENT_BANNERS.length}`);
  if (missed.length > 0) console.log(`- 未命中角色 (${missed.length}): ${missed.join(', ')}`);
  if (missedEvents.length > 0) console.log(`- 未命中活动图: ${missedEvents.join(', ')}`);

  if (
    invalidFiles.length > 0 ||
    manifest.stats.matchedNikkes < 120 ||
    manifest.stats.eventBanners < EVENT_BANNERS.length
  ) {
    console.error(`[校验未通过] 拒绝覆写 asset-manifest.json（invalidFiles=${invalidFiles.length}）`);
    process.exitCode = 1;
    return;
  }

  writeJsonAtomic(MANIFEST_PATH, manifest);
  console.log(`- 清单校验通过并已原子替换: ${MANIFEST_PATH}`);
}

main().catch((err) => {
  console.error('素材拉取失败（未覆写 asset-manifest.json）:', err);
  process.exitCode = 1;
});
