import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NIKKE_ROSTER,
  getNikkeById,
  getRosterForServer,
  mergeRosterPatch,
} from '../shared/nikke-roster.js';
import {
  getEventsFeedForServer,
  mergeEventsOverlay,
} from '../shared/events-feed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');

function createJsonFileCache(filePath, { label, logger = console } = {}) {
  let cachedSig = null;
  let cachedData = null;
  let lastWarnSig = null;

  return {
    read() {
      let stat;
      try {
        stat = fs.statSync(filePath);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          cachedSig = null;
          cachedData = null;
          return { data: null, mtimeMs: 0, size: 0, sig: 'absent', fallback: true, exists: false };
        }
        const errSig = `stat:${err?.code || err?.message}`;
        if (lastWarnSig !== errSig) {
          lastWarnSig = errSig;
          logger.warn?.(`[live-store] 无法读取 ${label} 状态，已回退内建默认值。`);
        }
        return { data: null, mtimeMs: 0, size: 0, sig: 'error', fallback: true, exists: false };
      }

      const sig = `${Math.floor(stat.mtimeMs)}:${stat.size}`;
      if (sig === cachedSig) {
        return {
          data: cachedData,
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          sig,
          fallback: cachedData === null,
          exists: true,
        };
      }

      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('JSON 根节点必须为对象');
        }
        cachedSig = sig;
        cachedData = parsed;
        lastWarnSig = null;
        return {
          data: cachedData,
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          sig,
          fallback: false,
          exists: true,
        };
      } catch (err) {
        cachedSig = sig;
        cachedData = null;
        if (lastWarnSig !== sig) {
          lastWarnSig = sig;
          logger.warn?.(
            `[live-store] ${label} JSON 解析失败（${err?.message || '格式损坏'}），已自动回退内建基准数据。`,
          );
        }
        return {
          data: null,
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          sig: `invalid:${sig}`,
          fallback: true,
          exists: true,
        };
      }
    },
  };
}

/**
 * 创建只读热加载 JSON 存储实例（通过 fs.statSync().mtimeMs + size 实现 0 重启毫秒级热生效）。
 * - 优先读取按区服拆分的 data/live-events-cn.json 与 data/live-events-global.json，
 *   文件缺失时兼容回退旧 data/live-events.json 与内建基准数据；
 * - 输出 rosterVersion 指纹用于识图缓存隔离，角色补丁热更新后自动失效旧缓存。
 */
export function createLiveStore(options = {}) {
  const dataDir = options.dataDir || DEFAULT_DATA_DIR;
  const cnEventsPath = options.cnEventsPath || path.join(dataDir, 'live-events-cn.json');
  const globalEventsPath = options.globalEventsPath || path.join(dataDir, 'live-events-global.json');
  const legacyEventsPath = options.eventsPath || path.join(dataDir, 'live-events.json');
  const rosterPatchPath = options.rosterPatchPath || path.join(dataDir, 'roster-patches.json');
  const logger = options.logger || console;

  const cnEventsCache = createJsonFileCache(cnEventsPath, { label: 'live-events-cn.json', logger });
  const globalEventsCache = createJsonFileCache(globalEventsPath, {
    label: 'live-events-global.json',
    logger,
  });
  const legacyEventsCache = createJsonFileCache(legacyEventsPath, {
    label: 'live-events.json',
    logger,
  });
  const rosterCache = createJsonFileCache(rosterPatchPath, {
    label: 'roster-patches.json',
    logger,
  });

  let lastRosterSig = 'builtin';
  let lastRosterMerged = NIKKE_ROSTER;
  let lastRosterById = null;

  function ensureMergedRoster() {
    const readRes = rosterCache.read();
    if (readRes.fallback || !readRes.data) {
      if (lastRosterSig !== 'builtin') {
        lastRosterSig = 'builtin';
        lastRosterMerged = NIKKE_ROSTER;
        lastRosterById = null;
      }
      return { roster: lastRosterMerged, version: 'builtin' };
    }

    if (readRes.sig === lastRosterSig && Array.isArray(lastRosterMerged)) {
      return { roster: lastRosterMerged, version: lastRosterSig };
    }

    try {
      const merged = mergeRosterPatch(readRes.data);
      if (Array.isArray(merged) && merged.length >= NIKKE_ROSTER.length) {
        lastRosterMerged = merged;
        lastRosterSig = readRes.sig;
        lastRosterById = null;
        return { roster: lastRosterMerged, version: lastRosterSig };
      }
    } catch (err) {
      logger.warn?.(
        `[live-store] 合并 roster-patches.json 失败（${err?.message || '未知错误'}），已回退内建角色库。`,
      );
    }

    lastRosterMerged = NIKKE_ROSTER;
    lastRosterSig = 'builtin';
    lastRosterById = null;
    return { roster: lastRosterMerged, version: 'builtin' };
  }

  return {
    getEvents(server = 'cn') {
      const safeServer = server === 'global' ? 'global' : 'cn';
      const primaryCache = safeServer === 'global' ? globalEventsCache : cnEventsCache;
      const primary = primaryCache.read();

      if (!primary.fallback && primary.data) {
        try {
          return mergeEventsOverlay(safeServer, primary.data);
        } catch (err) {
          logger.warn?.(
            `[live-store] 合并 live-events-${safeServer}.json 失败（${err?.message || '未知错误'}），已回退内建活动情报。`,
          );
          return getEventsFeedForServer(safeServer);
        }
      }

      // 若独立区服文件不存在（而非存在但损坏），兼容回退旧 live-events.json
      if (!primary.exists) {
        const legacy = legacyEventsCache.read();
        if (!legacy.fallback && legacy.data) {
          try {
            return mergeEventsOverlay(safeServer, legacy.data);
          } catch {
            // 回退内建
          }
        }
      }

      return getEventsFeedForServer(safeServer);
    },

    getAllRoster() {
      return ensureMergedRoster().roster;
    },

    getRoster(server = 'cn') {
      const safeServer = server === 'global' ? 'global' : 'cn';
      const { roster: all } = ensureMergedRoster();
      if (all === NIKKE_ROSTER) {
        return getRosterForServer(safeServer);
      }
      return all.filter((n) => Array.isArray(n.servers) && n.servers.includes(safeServer));
    },

    getNikkeById(id) {
      const { roster: all } = ensureMergedRoster();
      if (all === NIKKE_ROSTER) {
        return getNikkeById(id);
      }
      if (!lastRosterById) {
        lastRosterById = new Map(all.map((n) => [n.id, n]));
      }
      return lastRosterById.get(id) || null;
    },

    getRosterVersion() {
      return ensureMergedRoster().version;
    },

    getMeta() {
      const cnEv = cnEventsCache.read();
      const glEv = globalEventsCache.read();
      const rp = rosterCache.read();
      const { version } = ensureMergedRoster();
      return {
        cnEventsUpdatedAt: cnEv.data?.updatedAt || null,
        globalEventsUpdatedAt: glEv.data?.updatedAt || null,
        eventsUpdatedAt: cnEv.data?.updatedAt || glEv.data?.updatedAt || null,
        eventsFallback: cnEv.fallback && glEv.fallback,
        rosterUpdatedAt: rp.data?.updatedAt || null,
        rosterVersion: version,
        rosterFallback: rp.fallback,
      };
    },
  };
}

export const defaultLiveStore = createLiveStore();
