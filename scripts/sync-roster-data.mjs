#!/usr/bin/env node
/**
 * 胜利女神：妮姬（NIKKE）双服角色库完整性校验 & 外部百科同步脚手架
 *
 * 用法：
 *   node scripts/sync-roster-data.mjs --dry-run
 *   node scripts/sync-roster-data.mjs --dry-run --skip-network
 *
 * 功能：
 * 1. 校验 shared/nikke-roster.js 双服字段、评分、示例 Box 与协同体系完整性；
 * 2. 演示从 Prydwen（国际服）与 GameKee（国服）拉取元数据并生成差异 diff 报告；
 * 3. 网络不可达/超时/反爬拦截时优雅降级为本地基准校验，不崩溃、不污染业务文件。
 */

import {
  SERVERS,
  ELEMENTS,
  MANUFACTURERS,
  WEAPON_META,
  NIKKE_ROSTER,
  DEMO_BOXES,
  getNikkeById,
  getRosterForServer
} from '../shared/nikke-roster.js';
import { normalizeName } from '../shared/name-matcher.js';
import { SYNERGY_PACKS, buildAllModeSquads } from '../shared/squad-engine.js';
import { EVENTS_UPDATED_AT, getEventsFeedForServer } from '../shared/events-feed.js';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run') || !args.has('--apply');
const skipNetwork = args.has('--skip-network');

const VALID_BURSTS = new Set([1, 2, 3, 'all', '1or3']);
const VALID_CDS = new Set([20, 40, 60]);
const VALID_WEAPONS = new Set(Object.keys(WEAPON_META));
const VALID_ELEMENTS = new Set(ELEMENTS);
const VALID_MFRS = new Set(MANUFACTURERS);
const VALID_SERVERS = new Set(Object.keys(SERVERS));

function validateLocalData() {
  const errors = [];
  const warnings = [];
  const seenIds = new Set();

  if (NIKKE_ROSTER.length < 96) {
    errors.push(`角色库数量不足 96 名，当前仅 ${NIKKE_ROSTER.length} 名`);
  }

  for (const n of NIKKE_ROSTER) {
    if (!n.id || typeof n.id !== 'string') {
      errors.push(`存在非法角色 ID: ${JSON.stringify(n)}`);
      continue;
    }
    if (seenIds.has(n.id)) {
      errors.push(`存在重复角色 ID: ${n.id}`);
    }
    seenIds.add(n.id);

    if (!n.nameCn || !n.nameGlobal) errors.push(`${n.id} 缺少中/英文名`);
    if (!Array.isArray(n.aliases)) errors.push(`${n.id} aliases 必须是数组`);
    if (!VALID_BURSTS.has(n.burst)) errors.push(`${n.id} burst 非法: ${n.burst}`);
    if (!VALID_CDS.has(n.burstCd)) errors.push(`${n.id} burstCd 非法: ${n.burstCd}`);
    if (!VALID_WEAPONS.has(n.weapon)) errors.push(`${n.id} weapon 非法: ${n.weapon}`);
    if (!VALID_ELEMENTS.has(n.element)) errors.push(`${n.id} element 非法: ${n.element}`);
    if (!VALID_MFRS.has(n.manufacturer)) errors.push(`${n.id} manufacturer 非法: ${n.manufacturer}`);
    if (!Array.isArray(n.servers) || n.servers.length === 0 || n.servers.some((s) => !VALID_SERVERS.has(s))) {
      errors.push(`${n.id} servers 非法: ${JSON.stringify(n.servers)}`);
    }
    if (typeof n.hasTreasure !== 'boolean') errors.push(`${n.id} hasTreasure 必须是布尔值`);
    if (typeof n.pvpCharge !== 'number' || n.pvpCharge < 0 || n.pvpCharge > 100) {
      errors.push(`${n.id} pvpCharge 超出 0~100 范围: ${n.pvpCharge}`);
    }
    for (const k of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
      const v = n.scores?.[k];
      if (typeof v !== 'number' || v < 0 || v > 100) {
        errors.push(`${n.id} scores.${k} 非法: ${v}`);
      }
    }
    if (n.cnScores !== null && typeof n.cnScores !== 'object') {
      errors.push(`${n.id} cnScores 必须为 object 或 null`);
    }
    if (!n.buildHint || !n.buildHint.skills || !Array.isArray(n.buildHint.olLines) || !n.buildHint.cube) {
      errors.push(`${n.id} buildHint 缺少必填字段`);
    }
    if (n.cnScores && !n.servers.includes('cn')) {
      warnings.push(`${n.id} 含 cnScores 但未列入国服 servers`);
    }
  }

  // 校验双服 DEMO_BOXES
  for (const srv of ['cn', 'global']) {
    const box = DEMO_BOXES[srv];
    if (!Array.isArray(box) || box.length < 28 || box.length > 34) {
      errors.push(`DEMO_BOXES.${srv} 数量应在 28~34 之间，当前为 ${box?.length}`);
      continue;
    }
    const boxSet = new Set();
    for (const id of box) {
      if (boxSet.has(id)) errors.push(`DEMO_BOXES.${srv} 包含重复角色: ${id}`);
      boxSet.add(id);
      const n = getNikkeById(id);
      if (!n) {
        errors.push(`DEMO_BOXES.${srv} 引用不存在的角色: ${id}`);
      } else if (!n.servers.includes(srv)) {
        errors.push(`DEMO_BOXES.${srv} 引用了非本服实装角色: ${id} (${n.nameCn})`);
      }
    }

    // 校验示例 Box 配队互斥性
    const squads = buildAllModeSquads({ ownedIds: box, server: srv });
    if (squads.modes.soloRaid.sharedConflictCount !== 0) {
      errors.push(`${srv} 示例 Box 单人突袭存在队员冲突`);
    }
    if (squads.modes.unionRaid.sharedConflictCount !== 0) {
      errors.push(`${srv} 示例 Box 联盟突袭存在队员冲突`);
    }
    if (squads.modes.pvp.sharedConflictCount !== 0) {
      errors.push(`${srv} 示例 Box 特竞 3 队存在队员冲突`);
    }
  }

  // 校验 SYNERGY_PACKS
  for (const pack of SYNERGY_PACKS) {
    for (const id of pack.members) {
      if (!getNikkeById(id)) {
        errors.push(`SYNERGY_PACKS[${pack.id}] 引用不存在的角色: ${id}`);
      }
    }
  }

  // 校验双服 events-feed 数据完整性
  const validActStatuses = new Set(['live', 'upcoming', 'ending_soon']);
  const validNikkeStatuses = new Set(['upcoming', 'live', 'rerun', 'ending_soon']);
  const validAdvice = new Set(['必抽/金票推荐', '按Box补强', 'XP/省钻观望']);
  if (!EVENTS_UPDATED_AT || !/^\d{4}-\d{2}-\d{2}$/.test(EVENTS_UPDATED_AT)) {
    errors.push(`EVENTS_UPDATED_AT 格式非法: ${EVENTS_UPDATED_AT}`);
  }
  for (const srv of ['cn', 'global']) {
    const feed = getEventsFeedForServer(srv);
    if (!feed || feed.server !== srv || !feed.headline) {
      errors.push(`events-feed.${srv} 缺少基础字段`);
      continue;
    }
    if (!Array.isArray(feed.activities) || feed.activities.length === 0) {
      errors.push(`events-feed.${srv}.activities 不能为空`);
    } else {
      for (const act of feed.activities) {
        if (!act.id || !act.title || !validActStatuses.has(act.status) || !Array.isArray(act.highlights)) {
          errors.push(`events-feed.${srv}.activities[${act.id}] 字段不合法`);
        }
      }
    }
    if (!Array.isArray(feed.upcomingNikkes) || feed.upcomingNikkes.length === 0) {
      errors.push(`events-feed.${srv}.upcomingNikkes 不能为空`);
    } else {
      for (const nk of feed.upcomingNikkes) {
        if (!nk.id || !nk.nameCn || !validNikkeStatuses.has(nk.status) || !validAdvice.has(nk.pullAdvice)) {
          errors.push(`events-feed.${srv}.upcomingNikkes[${nk.id}] 字段不合法`);
        }
      }
    }
    if (!Array.isArray(feed.giftCodes)) {
      errors.push(`events-feed.${srv}.giftCodes 需为数组`);
    }
  }

  return { errors, warnings };
}

async function fetchJsonSafe(url, timeoutMs = 3000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-sync/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchTextSafe(url, timeoutMs = 3000) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'nikke-squad-helper-sync/1.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.text();
}

async function probeRemoteSources() {
  const localGlobalNames = new Set(NIKKE_ROSTER.map((n) => normalizeName(n.nameGlobal)));
  const localCnNames = new Set(getRosterForServer('cn').map((n) => normalizeName(n.nameCn)));

  const report = {
    prydwen: { status: 'skipped', fetchedCount: 0, missingInLocal: [] },
    gamekee: { status: 'skipped', fetchedCount: 0, note: '' }
  };

  if (skipNetwork) {
    return report;
  }

  // 1. 尝试拉取 Prydwen 国际服角色索引
  try {
    const data = await fetchJsonSafe('https://www.prydwen.gg/page-data/nikke/characters/page-data.json', 3000);
    const nodes = data?.result?.data?.allContentfulNikkeCharacter?.nodes || [];
    const ssrNodes = nodes.filter((x) => String(x?.rarity || '').toUpperCase() === 'SSR');
    const missing = [];
    for (const item of ssrNodes) {
      const norm = normalizeName(item?.name || '');
      if (norm && !localGlobalNames.has(norm)) {
        missing.push(item.name);
      }
    }
    report.prydwen = {
      status: 'ok',
      fetchedCount: ssrNodes.length,
      missingInLocal: missing.slice(0, 15)
    };
  } catch (err) {
    report.prydwen = {
      status: 'degraded',
      fetchedCount: 0,
      missingInLocal: [],
      note: `Prydwen 网络拉取失败（${err?.message || 'timeout'}），已优雅降级为本地基准模式`
    };
  }

  // 2. 尝试探测 GameKee 国服百科可达性
  try {
    const html = await fetchTextSafe('https://nikke.gamekee.com/', 3000);
    let hits = 0;
    for (const cnName of localCnNames) {
      if (cnName.length >= 2 && html.includes(cnName)) hits += 1;
    }
    report.gamekee = {
      status: 'ok',
      fetchedCount: hits,
      note: `GameKee 首页连通正常，首页命中 ${hits} 名本地国服角色关键词`
    };
  } catch (err) {
    report.gamekee = {
      status: 'degraded',
      fetchedCount: 0,
      note: `GameKee 网络探测受限（${err?.message || 'timeout'}），已优雅降级为本地基准模式`
    };
  }

  return report;
}

async function main() {
  const modeLabel = isDryRun ? 'DRY-RUN（只读校验与 Diff 预览）' : 'APPLY';
  console.log(`=== NIKKE 双服角色库同步脚手架 [${modeLabel}] ===`);

  const cnRoster = getRosterForServer('cn');
  const globalRoster = getRosterForServer('global');
  const cnBuffed = NIKKE_ROSTER.filter((n) => n.cnBuffNote);
  const treasures = NIKKE_ROSTER.filter((n) => n.hasTreasure);

  console.log(`- 本地权威角色总数: ${NIKKE_ROSTER.length} 名 SSR`);
  console.log(`- 国服已实装: ${cnRoster.length} 名 | 国际服已实装: ${globalRoster.length} 名`);
  console.log(`- 国服特调/强化说明: ${cnBuffed.length} 名 | 开放珍藏品: ${treasures.length} 名`);
  console.log(`- 示例 Box 规模: 国服 ${DEMO_BOXES.cn.length} 名 | 国际服 ${DEMO_BOXES.global.length} 名`);
  const cnFeed = getEventsFeedForServer('cn');
  const glFeed = getEventsFeedForServer('global');
  console.log(`- 版本情报基准日: ${EVENTS_UPDATED_AT}（国服 ${cnFeed.activities.length} 活动/${cnFeed.upcomingNikkes.length} UP | 国际服 ${glFeed.activities.length} 活动/${glFeed.upcomingNikkes.length} UP/${glFeed.giftCodes.length} CDK）`);

  const { errors, warnings } = validateLocalData();
  if (warnings.length > 0) {
    console.log(`\n[警告 ${warnings.length} 条]`);
    for (const w of warnings) console.log(`  ! ${w}`);
  }

  if (errors.length > 0) {
    console.error(`\n[校验失败 ${errors.length} 条]`);
    for (const e of errors) console.error(`  x ${e}`);
    process.exitCode = 1;
    return;
  }
  console.log('\n[本地完整性校验] 全部通过 (0 错误)');

  const remote = await probeRemoteSources();
  console.log('\n[外部数据源 Diff 探测]');
  if (remote.prydwen.status === 'ok') {
    console.log(`  - Prydwen (国际服): 拉取 ${remote.prydwen.fetchedCount} 名 SSR，本地未收录示例(${remote.prydwen.missingInLocal.length}): ${remote.prydwen.missingInLocal.join(', ') || '无'}`);
  } else {
    console.log(`  - Prydwen (国际服): ${remote.prydwen.note || '已跳过网络探测'}`);
  }
  if (remote.gamekee.status === 'ok') {
    console.log(`  - GameKee (国服): ${remote.gamekee.note}`);
  } else {
    console.log(`  - GameKee (国服): ${remote.gamekee.note || '已跳过网络探测'}`);
  }

  console.log('\n同步脚手架执行完毕（未修改任何本地文件）。');
}

main().catch((err) => {
  console.error('同步脚手架发生未预期异常:', err);
  process.exitCode = 1;
});
