import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';

import {
  SERVERS,
  ELEMENTS,
  ELEMENT_META,
  MANUFACTURERS,
  MANUFACTURER_META,
  WEAPON_META,
  NIKKE_ROSTER,
  DEMO_BOXES,
  getNikkeById,
} from '../shared/nikke-roster.js';
import { matchNikkeNames } from '../shared/name-matcher.js';
import { buildAllModeSquads } from '../shared/squad-engine.js';
import { createLiveStore } from './live-store.js';
import { createAssetProxyRouter } from './asset-proxy.js';
import { sliceScreenshots } from './image-slicer.js';
import {
  createSemaphore,
  getProvidersStatus,
  resolveProviderCandidates,
  recognizeSlicesWithFallback,
} from './vision-service.js';
import { generateAiAdvice } from './advisor-service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * 零依赖轻量 .env 加载器（仅填充尚未存在于 targetEnv 的键，绝不覆盖外部注入变量）。
 */
export function loadDotEnv(envPath = path.join(ROOT_DIR, '.env'), targetEnv = process.env) {
  if (!fs.existsSync(envPath)) return;
  try {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in targetEnv)) {
        targetEnv[key] = value;
      }
    }
  } catch {
    // 忽略 .env 读取异常，允许纯环境变量模式运行
  }
}

function normalizeServer(value) {
  return String(value || 'cn').trim().toLowerCase() === 'global' ? 'global' : 'cn';
}

function normalizeAccuracy(value) {
  return String(value || 'standard').trim().toLowerCase() === 'high' ? 'high' : 'standard';
}

function sanitizeLimitBreaksMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, val] of Object.entries(raw)) {
    const n = Number(val);
    if (typeof id === 'string' && Number.isFinite(n)) {
      out[id] = Math.max(0, Math.min(10, Math.round(n)));
    }
  }
  return out;
}

function createMemoryRateLimiter({ windowMs = 60_000, max = 20, maxEntries = 5000 } = {}) {
  const hits = new Map();

  const evictExpired = (now) => {
    for (const [ip, record] of hits.entries()) {
      if (now >= record.resetAt) hits.delete(ip);
    }
  };

  const cleanup = setInterval(() => {
    evictExpired(Date.now());
  }, windowMs);
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const record = hits.get(ip);

    if (!record || now >= record.resetAt) {
      if (record) hits.delete(ip);
      if (hits.size >= maxEntries) {
        evictExpired(now);
        while (hits.size >= maxEntries) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey === undefined) break;
          hits.delete(oldestKey);
        }
      }
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        message: `请求过于频繁，请 ${retryAfterSec} 秒后再试（每分钟最多 ${max} 次）。`,
      });
    }

    record.count += 1;
    return next();
  };
}

/**
 * 截图 SHA-256 纯内存识图结果缓存（绝不存储原图，仅存 { rawItems, sliceCount, failedSlices, provider, model }）。
 * 缓存键包含 sha256 + server + accuracy + actualProvider + actualModel + rosterVersion；
 * 自定义 Key 请求绝不读写此共享缓存。
 */
function createRecognizeCache({ ttlMs = 30 * 60 * 1000, maxEntries = 200 } = {}) {
  const store = new Map();

  const evictExpired = (now) => {
    for (const [k, entry] of store.entries()) {
      if (now >= entry.expiresAt) store.delete(k);
    }
  };

  const cleanup = setInterval(() => {
    evictExpired(Date.now());
  }, Math.min(ttlMs, 5 * 60 * 1000));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return {
    get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (Date.now() >= entry.expiresAt) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    set(key, value) {
      const now = Date.now();
      if (store.has(key)) store.delete(key);
      if (store.size >= maxEntries) {
        evictExpired(now);
        while (store.size >= maxEntries) {
          const oldest = store.keys().next().value;
          if (oldest === undefined) break;
          store.delete(oldest);
        }
      }
      store.set(key, {
        value: {
          rawItems: value.rawItems,
          sliceCount: value.sliceCount,
          failedSlices: value.failedSlices,
          provider: value.provider,
          model: value.model,
        },
        expiresAt: now + ttlMs,
      });
    },
  };
}

function buildCacheKey({ sha256, server, accuracy, provider, model, rosterVersion }) {
  return `${sha256}:${server}:${accuracy}:${provider}:${model}:${rosterVersion}`;
}

/**
 * Multer 前置上传准入控制中间件：
 * - 提前拦截超大 Content-Length 返回 413，绝不让巨型请求进入 memoryStorage()；
 * - 限制在途上传与识图总并发（默认 3）及排队上限（默认 6），超载立即返回 503；
 * - 通过 res finish/close 与排队期间断连清理，保证绝不泄漏准入名额。
 */
function createUploadAdmissionGate({
  maxInflight = 3,
  maxQueue = 6,
  maxBodyBytes = 64 * 1024 * 1024,
} = {}) {
  const inflightLimit = Math.max(1, Number(maxInflight) || 3);
  const queueLimit = Math.max(0, Number(maxQueue) ?? 6);
  const bodyLimit = Math.max(1024, Number(maxBodyBytes) || 64 * 1024 * 1024);

  let inflight = 0;
  const queue = [];

  const dispatchNext = () => {
    while (inflight < inflightLimit && queue.length > 0) {
      const entry = queue.shift();
      if (!entry || entry.cancelled) continue;
      entry.grant();
      return;
    }
  };

  return function uploadAdmissionGate(req, res, next) {
    const rawLen = req.headers['content-length'];
    if (rawLen !== undefined) {
      const contentLength = Number(rawLen);
      if (Number.isFinite(contentLength) && contentLength > bodyLimit) {
        return res.status(413).json({
          ok: false,
          code: 'PAYLOAD_TOO_LARGE',
          message: '单次上传请求体积过大，请减少单批截图数量或压缩后重试。',
        });
      }
    }

    const enterInflight = () => {
      inflight += 1;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        inflight = Math.max(0, inflight - 1);
        dispatchNext();
      };
      res.once('finish', release);
      res.once('close', release);
      next();
    };

    if (inflight < inflightLimit) {
      return enterInflight();
    }

    if (queue.length >= queueLimit) {
      return res.status(503).json({
        ok: false,
        code: 'SERVER_BUSY',
        message: '当前识图人数较多，请稍等几秒再试。',
      });
    }

    const entry = {
      cancelled: false,
      grant() {
        res.off('close', onQueuedClose);
        enterInflight();
      },
    };

    const onQueuedClose = () => {
      entry.cancelled = true;
      const idx = queue.indexOf(entry);
      if (idx !== -1) queue.splice(idx, 1);
    };

    res.once('close', onQueuedClose);
    queue.push(entry);
    return undefined;
  };
}

export function createApp(options = {}) {
  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const rateLimitMax =
    Number(options.rateLimitMax ?? env.RATE_LIMIT_MAX_PER_MIN ?? env.RATE_LIMIT_MAX) || 45;
  const rateLimitMaxEntries = Number(options.rateLimitMaxEntries) || 5000;
  const visionTimeoutMs = Number(options.visionTimeoutMs ?? env.VISION_TIMEOUT_MS) || 45000;
  const visionRetryBaseMs = options.visionRetryBaseMs ?? 800;
  const visionRetry429DelaysMs = options.visionRetry429DelaysMs ?? [1200, 2500];
  const liveStore =
    options.liveStore ||
    createLiveStore({
      dataDir: options.dataDir,
      logger: options.logger,
    });
  const recognizeCache = createRecognizeCache({
    ttlMs: Number(options.recognizeCacheTtlMs ?? 30 * 60 * 1000),
    maxEntries: Number(options.recognizeCacheMax ?? 200),
  });
  // Sharp 解码整批任务并发门控（默认最多同时解码 2 批，保护 512MB 内存上限）
  const decodeGate = createSemaphore(
    Math.max(1, Number(options.maxDecodeBatches ?? env.MAX_DECODE_BATCHES) || 2),
  );
  // Multer 前置上传准入控制（防巨型请求与高并发撑爆 512MB 内存）
  const uploadAdmissionGate = createUploadAdmissionGate({
    maxInflight: options.maxInflightUploads ?? env.MAX_INFLIGHT_UPLOADS ?? 3,
    maxQueue: options.maxUploadQueue ?? env.MAX_UPLOAD_QUEUE ?? 6,
    maxBodyBytes: options.maxUploadBodyBytes ?? env.MAX_UPLOAD_BODY_BYTES ?? 64 * 1024 * 1024,
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  const assetsDir = options.assetsDir || path.join(ROOT_DIR, 'web', 'assets');
  const vendorDir = options.vendorDir || path.join(ROOT_DIR, 'web', 'vendor');
  app.use(
    '/vendor',
    express.static(vendorDir, {
      etag: true,
      maxAge: '30d',
      immutable: true,
    }),
  );
  app.use(
    '/assets',
    express.static(assetsDir, {
      etag: true,
      maxAge: '7d',
      immutable: true,
      setHeaders(res, filePath) {
        if (path.basename(filePath) === 'asset-manifest.json') {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.use('/shared', express.static(path.join(ROOT_DIR, 'shared'), { etag: true }));
  app.use('/', express.static(path.join(ROOT_DIR, 'web'), { etag: true }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: 12,
      fileSize: 12 * 1024 * 1024,
    },
    fileFilter(req, file, cb) {
      if (file?.mimetype && file.mimetype.toLowerCase().startsWith('image/')) {
        cb(null, true);
      } else {
        cb(
          Object.assign(new Error('仅支持上传图片文件（PNG / JPG / WebP）。'), {
            status: 400,
            code: 'INVALID_FILE_TYPE',
          }),
        );
      }
    },
  });

  const aiRateLimiter = createMemoryRateLimiter({
    windowMs: 60_000,
    max: rateLimitMax,
    maxEntries: rateLimitMaxEntries,
  });

  // 1. 健康检查与视觉模型通道状态
  app.get('/api/health', (req, res) => {
    const status = getProvidersStatus(env);
    res.json({
      ok: true,
      version: '1.0.0',
      defaultProvider: status.defaultProvider,
      providers: status.providers,
      demoMode: status.demoMode,
    });
  });

  // 2. 双服权威角色库与元数据（接入只读热加载补丁）
  app.get('/api/roster', (req, res) => {
    const server = normalizeServer(req.query.server);
    const roster = liveStore.getRoster(server);
    const meta = liveStore.getMeta();
    res.json({
      ok: true,
      server,
      count: roster.length,
      roster,
      demoBoxIds: DEMO_BOXES[server] || [],
      updatedAt: meta.rosterUpdatedAt,
      rosterVersion: meta.rosterVersion,
      elements: ELEMENT_META,
      manufacturers: MANUFACTURER_META,
      weapons: WEAPON_META,
      servers: SERVERS,
    });
  });

  // 2.5 双服活动摘要与即将上新妮姬情报（0 重启热加载独立区服 JSON）
  app.get('/api/events', (req, res) => {
    const server = normalizeServer(req.query.server);
    const feed = liveStore.getEvents(server);
    res.json({
      ok: true,
      ...feed,
    });
  });

  // 2.6 同源白名单视觉资产磁盘 LRU 缓存代理（FB 立绘 / Spine L2D / 官方剧情 CG）
  app.use(
    '/api/assets',
    createAssetProxyRouter({
      env,
      fetchImpl: options.assetFetchImpl || fetchImpl,
      indexPath: options.visualIndexPath,
      cacheDir: options.assetCacheDir,
      fallbackAvatarDir: options.fallbackAvatarDir || path.join(assetsDir, 'nikkes'),
      maxCacheBytes: options.maxAssetCacheBytes,
      timeoutMs: options.assetTimeoutMs,
      maxUpstreamFetch: options.maxAssetUpstreamFetch,
      maxUpstreamQueue: options.maxAssetUpstreamQueue,
      queueTimeoutMs: options.assetQueueTimeoutMs,
      logger: options.logger,
    }),
  );

  // 3. 前置准入控制 + 截图智能切块 + 隔离 SHA-256 缓存 + 多特征视觉识别 + 部分 429 备用补救
  app.post(
    '/api/recognize',
    aiRateLimiter,
    uploadAdmissionGate,
    upload.array('images', 12),
    async (req, res, next) => {
    const startedAt = Date.now();
    try {
      const server = normalizeServer(req.body?.server);
      const requestedProvider = String(req.body?.provider || 'auto').trim().toLowerCase();
      const accuracy = normalizeAccuracy(req.body?.accuracy);

      const candidates = resolveProviderCandidates({
        requestedProvider,
        customHeaders: req.headers,
        env,
        purpose: 'vision',
        accuracy,
      });

      if (candidates.length === 0) {
        return res.status(400).json({
          ok: false,
          code: 'NO_API_KEY',
          message:
            '尚未配置视觉模型 API Key，请先在右上角填写免费智谱 API Key，或使用「加载示例 Box」体验全部配队功能。',
        });
      }

      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length === 0) {
        return res.status(400).json({
          ok: false,
          code: 'NO_IMAGES',
          message: '请至少上传 1 张妮姬列表截图。',
        });
      }

      const isCustomKeyRequest = candidates[0].source === 'custom';
      const rosterVersion = liveStore.getRosterVersion();
      const primaryCandidate = candidates[0];

      const allRawItems = [];
      let totalSliceCount = 0;
      let totalFailedSlices = 0;
      const allSliceWarnings = [];
      let cacheHits = 0;
      let resolvedProvider = primaryCandidate.provider;
      let resolvedModel = primaryCandidate.model;
      const providersUsedSet = new Set();

      const uncachedEntries = [];

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

        // 自定义 Key 请求绝不读写共享缓存
        let hit = null;
        if (!isCustomKeyRequest) {
          const lookupKey = buildCacheKey({
            sha256,
            server,
            accuracy,
            provider: primaryCandidate.provider,
            model: primaryCandidate.model,
            rosterVersion,
          });
          hit = recognizeCache.get(lookupKey);
        }

        if (hit) {
          cacheHits += 1;
          allRawItems.push(...hit.rawItems);
          totalSliceCount += hit.sliceCount;
          totalFailedSlices += hit.failedSlices;
          if (hit.provider) {
            resolvedProvider = hit.provider;
            providersUsedSet.add(hit.provider);
          }
          if (hit.model) resolvedModel = hit.model;
        } else {
          uncachedEntries.push({
            buffer: file.buffer,
            originalIndex: i,
            sha256,
          });
        }
      }

      if (uncachedEntries.length > 0) {
        const slices = await decodeGate.run(() =>
          sliceScreenshots(uncachedEntries, { highAccuracy: accuracy === 'high' }),
        );
        const concurrency = Math.max(1, Math.min(6, Number(env.VISION_CONCURRENCY) || 3));
        const liveServerRoster = liveStore.getRoster(server);

        const visionResult = await recognizeSlicesWithFallback({
          slices,
          server,
          candidates,
          env,
          rosterOverride: liveServerRoster,
          fetchImpl,
          concurrency,
          timeoutMs: visionTimeoutMs,
          retryBaseMs: visionRetryBaseMs,
          retry429DelaysMs: visionRetry429DelaysMs,
        });

        resolvedProvider = visionResult.provider;
        resolvedModel = visionResult.model;
        for (const p of visionResult.providersUsed || []) providersUsedSet.add(p);
        totalSliceCount += slices.length;
        totalFailedSlices += visionResult.failedSlices;
        allSliceWarnings.push(...visionResult.sliceWarnings);
        allRawItems.push(...visionResult.rawItems);

        // 仅在非自定义 Key、failedSlices === 0、parseValid === true 且单一通道/单一模型时写入共享缓存
        if (!isCustomKeyRequest && visionResult.bySourceIndex) {
          for (let idx = 0; idx < uncachedEntries.length; idx += 1) {
            const bucket = visionResult.bySourceIndex.get(idx);
            if (
              bucket &&
              bucket.failedSlices === 0 &&
              bucket.parseValid === true &&
              bucket.providers.size <= 1 &&
              bucket.models.size <= 1
            ) {
              const bucketProvider =
                bucket.providers.size === 1 ? [...bucket.providers][0] : resolvedProvider;
              const bucketModel =
                bucket.models.size === 1 ? [...bucket.models][0] : resolvedModel;
              const writeKey = buildCacheKey({
                sha256: uncachedEntries[idx].sha256,
                server,
                accuracy,
                provider: bucketProvider,
                model: bucketModel,
                rosterVersion,
              });
              recognizeCache.set(writeKey, {
                rawItems: bucket.rawItems,
                sliceCount: bucket.sliceCount,
                failedSlices: 0,
                provider: bucketProvider,
                model: bucketModel,
              });
            }
          }
        }
      }

      const allLiveRoster = liveStore.getAllRoster();
      const matchResult = matchNikkeNames(allRawItems, server, { roster: allLiveRoster });
      const elapsedMs = Date.now() - startedAt;

      console.log(
        `[recognize] server=${server} acc=${accuracy} imgs=${files.length} slices=${totalSliceCount} failed=${totalFailedSlices} raw=${allRawItems.length} matched=${matchResult.matched.length} unmatched=${matchResult.unmatched.length} model=${resolvedModel} ms=${elapsedMs}${
          matchResult.unmatched.length > 0
            ? ` unmatchedSample="${matchResult.unmatched.slice(0, 8).join('|').slice(0, 120)}"`
            : ''
        }${allSliceWarnings.length > 0 ? ` warn="${allSliceWarnings[0].slice(0, 80)}"` : ''}`,
      );

      return res.json({
        ok: true,
        provider: resolvedProvider,
        model: resolvedModel,
        providersUsed: providersUsedSet.size > 0 ? [...providersUsedSet] : [resolvedProvider],
        accuracy,
        server,
        imageCount: files.length,
        sliceCount: totalSliceCount,
        failedSlices: totalFailedSlices,
        sliceWarnings: allSliceWarnings,
        cacheHits,
        elapsedMs,
        matched: matchResult.matched,
        unmatched: matchResult.unmatched,
        crossServerIgnored: matchResult.crossServerIgnored,
        crossServerMatches: Array.isArray(matchResult.crossServerMatches)
          ? matchResult.crossServerMatches
          : [],
        duplicatesRemoved: matchResult.duplicatesRemoved,
      });
    } catch (err) {
      return next(err);
    }
  });

  // 4. 六大玩法权威配队计算（贯通热加载 liveRoster、overrideIds、limitBreaks 与 interceptionBoss）
  app.post('/api/squads', (req, res, next) => {
    try {
      const body = req.body || {};
      const server = normalizeServer(body.server);
      const ownedIds = Array.isArray(body.ownedIds)
        ? body.ownedIds.filter((id) => typeof id === 'string')
        : [];
      const treasureIds = Array.isArray(body.treasureIds)
        ? body.treasureIds.filter((id) => typeof id === 'string')
        : [];
      const overrideIds = Array.isArray(body.overrideIds)
        ? body.overrideIds.filter((id) => typeof id === 'string')
        : [];
      const rawBossElement = String(body.bossElement || 'all').trim().toLowerCase();
      const bossElement = ELEMENTS.includes(rawBossElement) ? rawBossElement : 'all';
      const limitBreaks = sanitizeLimitBreaksMap(body.limitBreaks);
      const interceptionBoss =
        typeof body.interceptionBoss === 'string' && body.interceptionBoss.trim()
          ? body.interceptionBoss.trim().toLowerCase()
          : 'all';

      const allLiveRoster = liveStore.getAllRoster();

      const result = buildAllModeSquads({
        server,
        ownedIds,
        treasureIds,
        overrideIds,
        bossElement,
        limitBreaks,
        interceptionBoss,
        roster: allLiveRoster,
      });

      return res.json({
        ok: true,
        ...result,
      });
    } catch (err) {
      return next(err);
    }
  });

  // 5. AI 指挥官顾问（参数错误返回 400，透传 overrideIds/provider/bossElement/limitBreaks/interceptionBoss 与热加载 liveStore）
  app.post('/api/ai-advice', aiRateLimiter, async (req, res, next) => {
    try {
      const body = req.body || {};
      const server = normalizeServer(body.server);
      const focusMode = typeof body.focusMode === 'string' ? body.focusMode.trim() : 'general';
      const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
      const provider = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : 'auto';
      const rawBossElement = String(body.bossElement || 'all').trim().toLowerCase();
      const bossElement = ELEMENTS.includes(rawBossElement) ? rawBossElement : 'all';
      const interceptionBoss =
        typeof body.interceptionBoss === 'string' && body.interceptionBoss.trim()
          ? body.interceptionBoss.trim().toLowerCase()
          : 'all';

      const result = await generateAiAdvice({
        server,
        ownedIds: body.ownedIds,
        treasureIds: body.treasureIds,
        overrideIds: body.overrideIds,
        limitBreaks: body.limitBreaks,
        focusMode,
        bossElement,
        interceptionBoss,
        provider,
        question,
        customHeaders: req.headers,
        env,
        fetchImpl,
        liveStore,
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // API 404 兜底
  app.use('/api', (req, res) => {
    res.status(404).json({
      ok: false,
      code: 'NOT_FOUND',
      message: `接口不存在：${req.method} ${req.originalUrl}`,
    });
  });

  // 统一错误处理中间件（严禁泄露任何 Key 或敏感请求头）
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const codeMap = {
        LIMIT_FILE_SIZE: { status: 400, code: 'FILE_TOO_LARGE', message: '单张截图大小不能超过 12MB。' },
        LIMIT_FILE_COUNT: { status: 400, code: 'TOO_MANY_FILES', message: '单次最多上传 12 张截图。' },
        LIMIT_UNEXPECTED_FILE: {
          status: 400,
          code: 'TOO_MANY_FILES',
          message: '上传字段需为 images，且单次最多 12 张截图。',
        },
      };
      const mapped = codeMap[err.code] || {
        status: 400,
        code: 'UPLOAD_ERROR',
        message: '图片上传解析失败，请重试。',
      };
      return res.status(mapped.status).json({ ok: false, code: mapped.code, message: mapped.message });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_JSON',
        message: '请求体 JSON 格式不正确。',
      });
    }

    if (/unexpected end of form|request aborted/i.test(String(err?.message || ''))) {
      return res.status(400).json({
        ok: false,
        code: 'UPLOAD_ABORTED',
        message: '图片上传中途断开，请重试。',
      });
    }

    const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    const code = err?.code || (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');
    const SAFE_UPSTREAM_CODES = new Set([
      'VISION_TIMEOUT',
      'VISION_API_ERROR',
      'VISION_UPSTREAM_ERROR',
      'VISION_NETWORK_ERROR',
      'VISION_RATE_LIMITED',
      'VISION_INVALID_RESPONSE',
    ]);
    const safeMessage =
      status >= 500 && !SAFE_UPSTREAM_CODES.has(code)
        ? '服务器处理请求时出现异常，请稍后重试。'
        : String(err?.message || '请求参数有误。');

    if (status >= 500) {
      const sanitizedDetail = String(err?.message || '')
        .replace(/key=[^&\s"']+/gi, 'key=***')
        .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***')
        .slice(0, 180);
      console.error(`[server] ${req.method} ${req.path} -> ${status} ${code} (${err?.name || 'Error'}: ${sanitizedDetail})`);
    }

    return res.status(status).json({
      ok: false,
      code,
      message: safeMessage,
    });
  });

  app.locals.metaSummary = {
    rosterCount: NIKKE_ROSTER.length,
    manufacturerCount: MANUFACTURERS.length,
    hasLookup: typeof getNikkeById === 'function',
  };

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  loadDotEnv();
  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT) || 3880;
  const app = createApp();
  app.listen(port, host, () => {
    const status = getProvidersStatus(process.env);
    console.log(
      `[nikke-helper] listening on http://${host}:${port} (defaultProvider=${status.defaultProvider}, demoMode=${status.demoMode})`,
    );
  });
}
