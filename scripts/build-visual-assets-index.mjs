#!/usr/bin/env node
/**
 * 胜利女神：妮姬（NIKKE）视觉资产白名单索引构建脚本
 *
 * 功能：
 * 1. 复用 147/147 全量 Nikke-db 角色 dbId 映射表，生成全部 SSR 的 dbId / fbFile / l2dDir / poses；
 * 2. 拉取 16 个精选官方高清剧情 CG 目录的真实文件清单，按剧情分镜去重精选最多 4 张高分辨率大图；
 * 3. 原子写入 data/visual-assets-index.json 供同源磁盘缓存代理与 Spine 2D 动态鉴赏使用。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NIKKE_ROSTER } from '../shared/nikke-roster.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'visual-assets-index.json');

const L2D_JSON_URL = 'https://cdn.jsdelivr.net/gh/Nikke-db/nikke-db-vue@main/src/utils/json/l2d.json';
const GITHUB_GALLERY_API = 'https://api.github.com/repos/Nikke-db/Nikke-db.github.io/contents/images/gallery';

/** 与 fetch-nikke-assets.mjs 保持一致的精确基础角色 dbId 映射（确保 FB 与 L2D 目录一致） */
const MANUAL_BASE_DB_ID = {
  asuka: 'c830',
  'rei-tentative-name': 'c834',
  mari: 'c832',
  'ada-wong': 'c840',
  'jill-valentine': 'c841',
  'dorothy-goddess': 'c474',
  'snow-white-heavy-arms': 'c471',
  'quiry-blind-rudolph': 'c034',
  naga: 'c450',
  chime: 'c331'
};

/** 16 个精选官方高清剧情 CG 目录配置 */
const GALLERY_SPECS = [
  { id: 'icedragonsaga', title: 'ICE DRAGON SAGA 冰龙传奇', shortTitle: '冰龙传奇', category: '冬日剧情' },
  { id: 'goddessfall', title: '女神陨落', shortTitle: '女神陨落', category: '朝圣者' },
  { id: 'overzone', title: 'OVER ZONE', shortTitle: 'OVER ZONE', category: '女神部队' },
  { id: 'lastkingdom', title: '最后的王国', shortTitle: '最后的王国', category: '皇冠' },
  { id: 'oldtales', title: '尘封往事', shortTitle: '尘封往事', category: '灰姑娘' },
  { id: 'redash', title: 'RED ASH', shortTitle: 'RED ASH', category: '小红帽' },
  { id: 'footstepwalkrun', title: '脚步、漫步、奔跑', shortTitle: '脚步漫步奔跑', category: '拉毗' },
  { id: 'goldencoinrush', title: '金币大冲刺', shortTitle: '金币大冲刺', category: '兔女郎' },
  { id: 'brandnewyear', title: '全新一年', shortTitle: '全新一年', category: '新年庆典' },
  { id: 'snowfalloasis', title: '飘雪绿洲', shortTitle: '飘雪绿洲', category: '冬日温泉' },
  { id: 'miraclesnow', title: '奇迹雪', shortTitle: '奇迹雪', category: '圣诞经典' },
  { id: 'beautyfullshot', title: '绝美定格', shortTitle: '绝美定格', category: '夏日海滨' },
  { id: 'bluewaterisland', title: '蔚蓝水岛', shortTitle: '蔚蓝水岛', category: '夏日泳装' },
  { id: 'unbreakablesphere', title: '不破之球', shortTitle: '不破之球', category: '周年剧情' },
  { id: 'darkhero', title: '暗黑英雄', shortTitle: '暗黑英雄', category: '电子纪元' },
  { id: 'arkguardian', title: '方舟守护者', shortTitle: '方舟守护者', category: '特别剧情' }
];

function normKey(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function fetchJson(url, timeoutMs = 15000) {
  const headers = {
    'user-agent': 'nikke-squad-helper-visual-index/1.0',
    accept: 'application/json'
  };
  if (process.env.GITHUB_TOKEN && url.includes('api.github.com')) {
    headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function writeJsonAtomic(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/** 仅匹配标准基础角色编号（不含皮肤后缀 _01，优先非 NPC c9xxx） */
function resolveBaseDbId(nikke, l2dByNorm, l2dChars) {
  if (MANUAL_BASE_DB_ID[nikke.id]) return MANUAL_BASE_DB_ID[nikke.id];

  const k = normKey(nikke.nameGlobal);
  if (l2dByNorm.has(k)) {
    return l2dByNorm.get(k)[0].id;
  }

  for (const al of nikke.aliases || []) {
    if (/^[a-z0-9\s:().-]+$/i.test(al)) {
      const ak = normKey(al);
      if (l2dByNorm.has(ak)) return l2dByNorm.get(ak)[0].id;
    }
  }

  const firstWord = normKey(nikke.nameGlobal.split(/[:(]/)[0]);
  if (firstWord && l2dByNorm.has(firstWord)) {
    return l2dByNorm.get(firstWord)[0].id;
  }
  if (firstWord.length >= 4) {
    const found = l2dChars.find((x) => !x.id.startsWith('c9') && normKey(x.name) === firstWord);
    if (found) return found.id;
  }
  return null;
}

/**
 * 提取剧情分镜组键：
 * 例如 EventScene_icedragonsaga_02_1.png 与 EventScene_icedragonsaga_02_2.png 归为同一分镜组，
 * 优先各分镜组选最大/最清晰的一张，避免 4 张都是同一幕换表情。
 */
function getSceneGroupKey(fileName) {
  const stem = fileName.replace(/\.(png|jpg|jpeg|webp)$/i, '');
  // 去掉末尾的 _1 / _2 / _a 等表情差分后缀，保留两位主分镜编号
  const m = stem.match(/^(.+?_\d{2})(?:_[\da-z]+)?$/i);
  return m ? m[1].toLowerCase() : stem.toLowerCase();
}

function isLikelyUiFragment(fileName, sizeBytes) {
  if (/^(icon|thumb|ui_|logo|btn_|frame_|badge_|title_)/i.test(fileName)) return true;
  if (/_(icon|thumb|small|mini|mask)\./i.test(fileName)) return true;
  if (typeof sizeBytes === 'number' && sizeBytes > 0 && sizeBytes < 70 * 1024) return true;
  return false;
}

async function fetchGalleryItems(spec) {
  try {
    const list = await fetchJson(`${GITHUB_GALLERY_API}/${spec.id}`, 12000);
    if (!Array.isArray(list)) return [];

    const images = list.filter(
      (item) =>
        item &&
        item.type === 'file' &&
        typeof item.name === 'string' &&
        /^[a-zA-Z0-9._-]+\.(png|jpg|webp)$/i.test(item.name)
    );

    if (images.length === 0) return [];

    // 过滤明显 UI 碎图（若全目录都被滤光则放宽体积阈值）
    let highRes = images.filter((x) => !isLikelyUiFragment(x.name, x.size));
    if (highRes.length === 0) highRes = images;

    // 按分镜组去重，每组选文件体积最大的 1 张
    const bestByGroup = new Map();
    for (const img of highRes) {
      const gKey = getSceneGroupKey(img.name);
      const prev = bestByGroup.get(gKey);
      if (!prev || (img.size || 0) > (prev.size || 0)) {
        bestByGroup.set(gKey, img);
      }
    }

    // 取最多 4 张代表性高分辨率剧情 CG（优先体积大且按文件名自然序展示）
    let selected = Array.from(bestByGroup.values())
      .sort((a, b) => (b.size || 0) - (a.size || 0))
      .slice(0, 4)
      .sort((a, b) => a.name.localeCompare(b.name));

    // 若不同分镜不足 4 张但原目录有其他高分辨率图，再补齐到最多 4 张
    if (selected.length < 4 && highRes.length > selected.length) {
      const chosenNames = new Set(selected.map((x) => x.name));
      const extras = highRes
        .filter((x) => !chosenNames.has(x.name))
        .sort((a, b) => (b.size || 0) - (a.size || 0))
        .slice(0, 4 - selected.length);
      selected = [...selected, ...extras].sort((a, b) => a.name.localeCompare(b.name));
    }

    return selected.map((img, idx) => ({
      id: `${spec.id}-${idx}`,
      folder: spec.id,
      file: img.name,
      label: `${spec.shortTitle} · 剧情 CG ${String(idx + 1).padStart(2, '0')}`
    }));
  } catch (err) {
    console.warn(`  [warn] 目录 gallery/${spec.id} 拉取失败：${err?.message || 'error'}`);
    return [];
  }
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
  console.log('=== 构建 NIKKE 视觉资产白名单索引 (data/visual-assets-index.json) ===');

  const l2d = await fetchJson(L2D_JSON_URL, 15000);
  const l2dChars = (Array.isArray(l2d) ? l2d : []).filter((x) => x && /^c\d+$/.test(x.id));
  l2dChars.sort((a, b) => {
    const aNpc = a.id.startsWith('c9') ? 1 : 0;
    const bNpc = b.id.startsWith('c9') ? 1 : 0;
    return aNpc - bNpc || a.id.localeCompare(b.id);
  });

  const l2dByNorm = new Map();
  for (const e of l2dChars) {
    const k = normKey(e.name);
    if (!k) continue;
    if (!l2dByNorm.has(k)) l2dByNorm.set(k, []);
    l2dByNorm.get(k).push(e);
  }

  // 1. 构建全量 147 名 SSR 角色视觉映射，并严格检查重复 dbId 冲突
  const nikkes = {};
  const missedNikkes = [];
  const dbIdOwners = new Map();
  const duplicateDbIds = [];
  for (const n of NIKKE_ROSTER) {
    const dbId = resolveBaseDbId(n, l2dByNorm, l2dChars);
    if (!dbId) {
      missedNikkes.push(`${n.id}(${n.nameGlobal})`);
      continue;
    }
    if (dbIdOwners.has(dbId)) {
      duplicateDbIds.push(`${dbId}: ${dbIdOwners.get(dbId)} <-> ${n.id}`);
    } else {
      dbIdOwners.set(dbId, n.id);
    }
    nikkes[n.id] = {
      dbId,
      fbFile: `${dbId}_00.png`,
      l2dDir: dbId,
      poses: ['idle', 'aim', 'cover']
    };
  }

  // 2. 并发拉取 16 个精选官方 CG 目录
  const galleryResults = await runPool(GALLERY_SPECS, 4, async (spec) => {
    const items = await fetchGalleryItems(spec);
    return {
      id: spec.id,
      title: spec.title,
      category: spec.category,
      items
    };
  });

  const galleries = galleryResults.filter((g) => g.items.length > 0);
  const totalCgCount = galleries.reduce((sum, g) => sum + g.items.length, 0);

  const payload = {
    updatedAt: '2026-12-28',
    nikkes,
    galleries
  };

  console.log(`- 角色视觉映射: ${Object.keys(nikkes).length} / ${NIKKE_ROSTER.length}`);
  console.log(`- 剧情 CG 画廊: ${galleries.length} / ${GALLERY_SPECS.length} 目录，共 ${totalCgCount} 张真实官方 CG`);
  for (const g of galleries) {
    console.log(`  · ${g.id} (${g.title}): ${g.items.length} 张 -> ${g.items.map((x) => x.file).join(', ')}`);
  }
  if (missedNikkes.length > 0) {
    console.error(`- 缺失角色映射 (${missedNikkes.length}): ${missedNikkes.join(', ')}`);
  }
  if (duplicateDbIds.length > 0) {
    console.error(`- 重复 dbId 冲突 (${duplicateDbIds.length}): ${duplicateDbIds.join('; ')}`);
  }

  if (Object.keys(nikkes).length < NIKKE_ROSTER.length || duplicateDbIds.length > 0 || totalCgCount < 40) {
    console.error('[校验未通过] 拒绝写入 data/visual-assets-index.json');
    process.exitCode = 1;
    return;
  }

  writeJsonAtomic(OUTPUT_PATH, payload);
  console.log(`\n[成功] 已原子写入 ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error('构建视觉资产索引失败:', err);
  process.exitCode = 1;
});
