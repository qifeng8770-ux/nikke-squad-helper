import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import express from 'express';
import sharp from 'sharp';

import { createSemaphore } from './vision-service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const UPSTREAM_BASES = [
  'https://cdn.jsdelivr.net/gh/Nikke-db/Nikke-db.github.io@main/',
  'https://gcore.jsdelivr.net/gh/Nikke-db/Nikke-db.github.io@main/',
];
const VALID_POSES = new Set(['idle', 'aim', 'cover']);
const SAFE_ID_RE = /^[a-z0-9-]+$/i;
const SAFE_FOLDER_RE = /^[a-zA-Z0-9_-]+$/;
const SAFE_L2D_FILE_RE = /^[a-zA-Z0-9._-]+\.(skel|atlas|png)$/;
const SAFE_GALLERY_FILE_RE = /^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/;

const UPSTREAM_TIMEOUT_MS = 20_000;
const QUEUE_TIMEOUT_MS = 15_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25MB
const MAX_UPSTREAM_FETCH = 4;
const MAX_UPSTREAM_QUEUE = 32;
const NEGATIVE_CACHE_TTL_MS = 60_000;
const NEGATIVE_CACHE_MAX_ENTRIES = 512;
const LRU_MIN_INTERVAL_MS = 60_000;
const STALE_TMP_MAX_AGE_MS = 60 * 60 * 1000;
const SHARP_MAX_INPUT_PIXELS = 40_000_000;

/**
 * 从 Spine .atlas 文本中解析该姿态真实引用的 PNG 贴图文件名集合（只接受安全单段文件名）。
 */
export function parseAtlasTextureFiles(atlasText) {
  const textures = new Set();
  if (typeof atlasText !== 'string' || !atlasText) return textures;
  const lines = atlasText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.includes(':')) continue;
    if (/^[a-zA-Z0-9._-]+\.png$/i.test(line) && !line.includes('..')) {
      textures.add(line);
    }
  }
  return textures;
}

/**
 * 清理因异常中断/OOM 遗留的陈旧 .tmp 临时文件（仅清理超过 maxAgeMs 的文件，绝不误删正在下载的文件）。
 */
export function cleanupStaleTmpFiles(dir, maxAgeMs = STALE_TMP_MAX_AGE_MS, nowMs = Date.now()) {
  let removed = 0;
  function walk(current) {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile() && ent.name.endsWith('.tmp')) {
        try {
          const st = fs.statSync(full);
          if (nowMs - st.mtimeMs >= maxAgeMs) {
            fs.unlinkSync(full);
            removed += 1;
          }
        } catch {
          // 忽略并发已被清理文件
        }
      }
    }
  }
  walk(dir);
  return removed;
}

/**
 * 有界并发闸门：支持最大排队数、排队超时与客户端断连 AbortSignal 自动移出队列。
 */
function createBoundedGate(maxConcurrency, maxQueue, queueTimeoutMs) {
  let active = 0;
  const waiters = [];

  function release() {
    active = Math.max(0, active - 1);
    while (waiters.length > 0 && active < maxConcurrency) {
      const next = waiters.shift();
      if (next.settled) continue;
      next.settled = true;
      clearTimeout(next.timer);
      next.cleanupAbort?.();
      active += 1;
      next.resolve();
      return;
    }
  }

  async function acquire(signal) {
    if (signal?.aborted) {
      throw Object.assign(new Error('客户端已断开连接'), { status: 499, code: 'CLIENT_ABORTED' });
    }
    if (active < maxConcurrency) {
      active += 1;
      return;
    }
    if (waiters.length >= maxQueue) {
      throw Object.assign(new Error('视觉资产拉取队列繁忙，请稍后重试'), {
        status: 503,
        code: 'ASSET_QUEUE_FULL',
      });
    }

    await new Promise((resolve, reject) => {
      const entry = { settled: false, resolve, reject, timer: null, cleanupAbort: null };

      const failEntry = (err) => {
        if (entry.settled) return;
        entry.settled = true;
        clearTimeout(entry.timer);
        entry.cleanupAbort?.();
        const idx = waiters.indexOf(entry);
        if (idx >= 0) waiters.splice(idx, 1);
        reject(err);
      };

      entry.timer = setTimeout(() => {
        failEntry(
          Object.assign(new Error('视觉资产等待超时，请稍后重试'), {
            status: 503,
            code: 'ASSET_QUEUE_TIMEOUT',
          }),
        );
      }, queueTimeoutMs);
      if (typeof entry.timer.unref === 'function') entry.timer.unref();

      if (signal) {
        const onAbort = () =>
          failEntry(
            Object.assign(new Error('客户端已断开连接'), { status: 499, code: 'CLIENT_ABORTED' }),
          );
        signal.addEventListener('abort', onAbort, { once: true });
        entry.cleanupAbort = () => signal.removeEventListener('abort', onAbort);
      }

      waiters.push(entry);
    });
  }

  return {
    async run(fn, signal) {
      await acquire(signal);
      try {
        return await fn();
      } finally {
        release();
      }
    },
    getStats() {
      return { active, queued: waiters.length };
    },
  };
}

/**
 * 从 .skel 文件前 96 字节匹配 Spine 版本号（精准识别 '4.1' 或 '4.0'）。
 */
export function detectSpineVersionFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return '4.0';
  const head = buf.subarray(0, 96).toString('latin1');
  const match = head.match(/4\.(\d+)\.\d+/);
  if (match) {
    return `4.${match[1]}`;
  }
  return '4.0';
}

function readFirstBytes(filePath, length = 96) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(length);
    const bytesRead = fs.readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function getContentTypeByExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.skel') return 'application/octet-stream';
  if (ext === '.atlas') return 'text/plain; charset=utf-8';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
}

function assertInsideDir(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)
  ) {
    throw Object.assign(new Error('非法路径访问。'), { status: 400, code: 'INVALID_PATH' });
  }
  return resolvedTarget;
}

function createVisualIndexLoader(indexPath, logger = console) {
  let cachedSig = null;
  let cachedIndex = { updatedAt: null, nikkes: {}, galleries: [] };
  let cachedGallerySet = new Set();
  let lastWarnSig = null;

  return function getVisualIndex() {
    let stat;
    try {
      stat = fs.statSync(indexPath);
    } catch {
      cachedSig = null;
      cachedIndex = { updatedAt: null, nikkes: {}, galleries: [] };
      cachedGallerySet = new Set();
      return { index: cachedIndex, gallerySet: cachedGallerySet };
    }

    const sig = `${Math.floor(stat.mtimeMs)}:${stat.size}`;
    if (sig === cachedSig) {
      return { index: cachedIndex, gallerySet: cachedGallerySet };
    }

    try {
      const raw = fs.readFileSync(indexPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('visual-assets-index.json 必须为对象');
      }
      const nikkes =
        parsed.nikkes && typeof parsed.nikkes === 'object' && !Array.isArray(parsed.nikkes)
          ? parsed.nikkes
          : {};
      const galleries = Array.isArray(parsed.galleries) ? parsed.galleries : [];
      const gallerySet = new Set();
      for (const g of galleries) {
        if (!g || !Array.isArray(g.items)) continue;
        for (const item of g.items) {
          if (item && typeof item.folder === 'string' && typeof item.file === 'string') {
            gallerySet.add(`${item.folder}/${item.file}`);
          }
        }
      }

      cachedSig = sig;
      cachedIndex = {
        updatedAt: parsed.updatedAt || null,
        nikkes,
        galleries,
      };
      cachedGallerySet = gallerySet;
      lastWarnSig = null;
    } catch (err) {
      cachedSig = sig;
      if (lastWarnSig !== sig) {
        lastWarnSig = sig;
        logger.warn?.(`[asset-proxy] 读取 visual-assets-index.json 失败：${err?.message}`);
      }
    }

    return { index: cachedIndex, gallerySet: cachedGallerySet };
  };
}

function walkCacheFiles(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkCacheFiles(full, out);
    } else if (ent.isFile() && !ent.name.endsWith('.tmp')) {
      try {
        const st = fs.statSync(full);
        out.push({ filePath: full, size: st.size, mtimeMs: st.mtimeMs });
      } catch {
        // 忽略并发已被删文件
      }
    }
  }
  return out;
}

/**
 * 按文件 mtime 执行磁盘 LRU 淘汰，确保缓存总大小严格受控。
 */
export function runLruEviction(cacheDir, maxBytes) {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return { removed: 0, totalBytes: 0 };
  const files = walkCacheFiles(cacheDir);
  let totalBytes = files.reduce((acc, f) => acc + f.size, 0);
  if (totalBytes <= maxBytes) {
    return { removed: 0, totalBytes };
  }

  // 最旧 mtime 优先淘汰，直至低于上限（留 10% 余量避免频繁抖动）
  files.sort((a, b) => a.mtimeMs - b.mtimeMs);
  const targetBytes = Math.floor(maxBytes * 0.9);
  let removed = 0;

  for (const f of files) {
    if (totalBytes <= targetBytes) break;
    try {
      fs.unlinkSync(f.filePath);
      totalBytes -= f.size;
      removed += 1;
    } catch {
      // 忽略单文件删除竞争
    }
  }

  return { removed, totalBytes };
}

function touchMtimeThrottled(filePath) {
  try {
    const st = fs.statSync(filePath);
    const nowMs = Date.now();
    // 超过 60 秒才刷新 mtime，减少磁盘写放大
    if (nowMs - st.mtimeMs > 60_000) {
      const now = new Date(nowMs);
      fs.utimesSync(filePath, now, now);
    }
  } catch {
    // 非致命
  }
}

function streamCachedFile(res, filePath, { contentType, cacheControl, extraHeaders = {} }) {
  touchMtimeThrottled(filePath);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', cacheControl);
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ ok: false, code: 'STREAM_ERROR', message: '读取缓存资源失败。' });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

/**
 * 构建同源白名单视觉资产磁盘 LRU 缓存代理路由。
 */
export function createAssetProxyRouter(options = {}) {
  const envObj = options.env || process.env;
  const indexPath = options.indexPath || path.join(ROOT_DIR, 'data', 'visual-assets-index.json');
  const cacheDir =
    options.cacheDir ||
    envObj.VISUAL_CACHE_DIR ||
    (envObj.CACHE_DIRECTORY ? path.join(envObj.CACHE_DIRECTORY, 'visual-assets') : null) ||
    path.join(ROOT_DIR, '.cache', 'visual-assets');
  const fallbackAvatarDir =
    options.fallbackAvatarDir || path.join(ROOT_DIR, 'web', 'assets', 'nikkes');
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number(options.timeoutMs) || UPSTREAM_TIMEOUT_MS;
  const queueTimeoutMs = Number(options.queueTimeoutMs) || QUEUE_TIMEOUT_MS;
  const maxFileBytes = Number(options.maxFileBytes) || MAX_FILE_BYTES;
  const maxCacheBytes =
    Number(options.maxCacheBytes) ||
    Math.max(10, Number(envObj.VISUAL_CACHE_MAX_MB) || 1500) *
      1024 *
      1024;
  const logger = options.logger || console;

  // 启动时确保缓存目录可写并清理遗留超过 1 小时的异常 .tmp 文件
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.accessSync(cacheDir, fs.constants.R_OK | fs.constants.W_OK);
    const cleaned = cleanupStaleTmpFiles(cacheDir, STALE_TMP_MAX_AGE_MS);
    if (cleaned > 0) {
      logger.info?.(`[asset-proxy] 已清理 ${cleaned} 个遗留临时缓存文件`);
    }
  } catch (err) {
    logger.error?.(
      `[asset-proxy] 缓存目录不可写 (${cacheDir}): ${err?.message || err}。请检查权限或设置 VISUAL_CACHE_DIR / systemd CacheDirectory。`,
    );
  }

  const getVisualIndex = createVisualIndexLoader(indexPath, logger);
  const upstreamGate = createBoundedGate(
    Math.max(1, Number(options.maxUpstreamFetch) || MAX_UPSTREAM_FETCH),
    Math.max(1, Number(options.maxUpstreamQueue) || MAX_UPSTREAM_QUEUE),
    queueTimeoutMs,
  );
  // 2GB 低内存服务器防尖峰：视觉资产 Sharp 转码限制独立并发为 1
  const sharpGate = createSemaphore(Math.max(1, Number(options.maxSharpConcurrency) || 1));
  const singleflightMap = new Map();
  const negativeCache = new Map();
  const atlasTexturesCache = new Map();
  let evicting = false;
  let lastEvictAt = 0;

  function scheduleLruEviction() {
    const now = Date.now();
    if (evicting || now - lastEvictAt < LRU_MIN_INTERVAL_MS) return;
    evicting = true;
    lastEvictAt = now;
    setImmediate(() => {
      try {
        runLruEviction(cacheDir, maxCacheBytes);
      } finally {
        evicting = false;
      }
    });
  }

  function isNegativelyCached(key) {
    const expiresAt = negativeCache.get(key);
    if (!expiresAt) return false;
    if (Date.now() > expiresAt) {
      negativeCache.delete(key);
      return false;
    }
    return true;
  }

  function markNegativeCache(key) {
    if (negativeCache.size >= NEGATIVE_CACHE_MAX_ENTRIES) {
      const oldestKey = negativeCache.keys().next().value;
      if (oldestKey !== undefined) negativeCache.delete(oldestKey);
    }
    negativeCache.set(key, Date.now() + NEGATIVE_CACHE_TTL_MS);
  }

  function createRequestAbortSignal(res) {
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) {
        controller.abort(new Error('CLIENT_ABORTED'));
      }
    };
    res.on('close', onClose);
    return {
      signal: controller.signal,
      dispose: () => res.off('close', onClose),
    };
  }

  function runSingleflight(key, fn, callerSignal) {
    if (callerSignal?.aborted) {
      return Promise.reject(
        Object.assign(new Error('客户端已断开连接'), { status: 499, code: 'CLIENT_ABORTED' }),
      );
    }

    let entry = singleflightMap.get(key);
    if (!entry) {
      const controller = new AbortController();
      const waiters = new Set();
      entry = { controller, waiters, promise: null };
      entry.promise = Promise.resolve()
        .then(() => fn(controller.signal))
        .finally(() => {
          if (singleflightMap.get(key) === entry) {
            singleflightMap.delete(key);
          }
        });
      // 防止最后一个等待者已退出后共享任务 reject 触发 UnhandledRejection
      entry.promise.catch(() => {});
      singleflightMap.set(key, entry);
    }

    const waiterToken = Symbol('waiter');
    entry.waiters.add(waiterToken);

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        entry.waiters.delete(waiterToken);
        callerSignal?.removeEventListener('abort', onCallerAbort);
      };
      const onCallerAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        // 仅当最后一个等待者也断开时才取消底层共享下载，且同步摘除 Map 避免立刻重试复用已取消任务
        if (entry.waiters.size === 0) {
          if (singleflightMap.get(key) === entry) {
            singleflightMap.delete(key);
          }
          entry.controller.abort(new Error('CLIENT_ABORTED'));
        }
        reject(Object.assign(new Error('客户端已断开连接'), { status: 499, code: 'CLIENT_ABORTED' }));
      };

      if (callerSignal) {
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }

      entry.promise.then(
        (val) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(val);
        },
        (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        },
      );
    });
  }

  function makeTmpPath(targetPath, tag = 'dl') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const rand = crypto.randomBytes(6).toString('hex');
    return `${targetPath}.${tag}.${process.pid}.${rand}.tmp`;
  }

  async function downloadUpstreamToFile(relativeUpstreamPath, destTmpPath, signal) {
    const encodedPath = relativeUpstreamPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');

    return upstreamGate.run(async () => {
      let lastErr = null;
      for (let i = 0; i < UPSTREAM_BASES.length; i += 1) {
        const url = `${UPSTREAM_BASES[i]}${encodedPath}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('UPSTREAM_TIMEOUT')), timeoutMs);
        if (typeof timer.unref === 'function') timer.unref();
        const onCallerAbort = () => controller.abort(new Error('CLIENT_ABORTED'));
        signal?.addEventListener('abort', onCallerAbort, { once: true });

        try {
          if (signal?.aborted) {
            throw Object.assign(new Error('客户端已断开连接'), { status: 499, code: 'CLIENT_ABORTED' });
          }
          // 禁用跟随重定向（防跨域名 SSRF 重定向）；若主镜像返回 3xx/5xx，仅切至白名单固定镜像重试
          const response = await fetchImpl(url, {
            method: 'GET',
            redirect: 'manual',
            headers: { 'user-agent': 'Mozilla/5.0 (compatible; NikkeHelper/1.0)' },
            signal: controller.signal,
          });

          if (response.status >= 300 && response.status < 400) {
            lastErr = Object.assign(new Error('上游返回非预期重定向，已拦截'), {
              status: 502,
              code: 'UPSTREAM_REDIRECT_BLOCKED',
            });
            continue;
          }

          if (!response.ok) {
            lastErr = Object.assign(new Error(`上游资源不可用（HTTP ${response.status}）`), {
              status: response.status === 404 ? 404 : 502,
              code: 'UPSTREAM_UNAVAILABLE',
            });
            if (response.status === 404) throw lastErr;
            continue;
          }

          const rawLen = response.headers.get('content-length');
          if (rawLen !== null) {
            const parsedLen = Number(rawLen);
            if (Number.isFinite(parsedLen) && parsedLen > maxFileBytes) {
              throw Object.assign(new Error('上游资源超过 25MB 单文件上限'), {
                status: 502,
                code: 'UPSTREAM_FILE_TOO_LARGE',
              });
            }
          }

          fs.mkdirSync(path.dirname(destTmpPath), { recursive: true });

          if (!response.body) {
            const buf = Buffer.from(await response.arrayBuffer());
            if (buf.length > maxFileBytes) {
              throw Object.assign(new Error('上游资源超过 25MB 单文件上限'), {
                status: 502,
                code: 'UPSTREAM_FILE_TOO_LARGE',
              });
            }
            fs.writeFileSync(destTmpPath, buf);
            return;
          }

          // 纯流式落盘 + 字节计数，绝不将大文件驻留 Node 内存
          let writtenBytes = 0;
          const nodeReadable = Readable.fromWeb(response.body);
          const ws = fs.createWriteStream(destTmpPath);

          nodeReadable.on('data', (chunk) => {
            writtenBytes += chunk.length;
            if (writtenBytes > maxFileBytes) {
              controller.abort(new Error('UPSTREAM_FILE_TOO_LARGE'));
              nodeReadable.destroy(
                Object.assign(new Error('上游资源超过 25MB 单文件上限'), {
                  status: 502,
                  code: 'UPSTREAM_FILE_TOO_LARGE',
                }),
              );
            }
          });

          await pipeline(nodeReadable, ws);
          if (writtenBytes === 0) {
            throw Object.assign(new Error('上游返回空文件'), {
              status: 502,
              code: 'UPSTREAM_EMPTY',
            });
          }
          return;
        } catch (err) {
          try {
            if (fs.existsSync(destTmpPath)) fs.unlinkSync(destTmpPath);
          } catch {
            // ignore
          }
          if (
            signal?.aborted ||
            err?.code === 'CLIENT_ABORTED' ||
            err?.code === 'UPSTREAM_FILE_TOO_LARGE' ||
            err?.status === 404
          ) {
            throw err;
          }
          lastErr = err;
        } finally {
          clearTimeout(timer);
          signal?.removeEventListener('abort', onCallerAbort);
        }
      }
      throw lastErr || Object.assign(new Error('上游资源不可用'), { status: 502, code: 'UPSTREAM_UNAVAILABLE' });
    }, signal);
  }

  async function ensureRawCachedFile(cacheKey, relativeUpstreamPath, targetPath, signal) {
    assertInsideDir(cacheDir, targetPath);
    if (fs.existsSync(targetPath)) return targetPath;
    if (isNegativelyCached(cacheKey)) {
      throw Object.assign(new Error('上游资源暂不可用（负缓存命中）'), {
        status: 404,
        code: 'ASSET_UNAVAILABLE',
      });
    }

    return runSingleflight(
      cacheKey,
      async (sharedSignal) => {
        if (fs.existsSync(targetPath)) return targetPath;
        const tmpPath = makeTmpPath(targetPath, 'raw');
        try {
          await downloadUpstreamToFile(relativeUpstreamPath, tmpPath, sharedSignal);
          fs.renameSync(tmpPath, targetPath);
          negativeCache.delete(cacheKey);
          scheduleLruEviction();
          return targetPath;
        } catch (err) {
          try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
          } catch {
            // ignore
          }
          if (err?.status === 404) {
            markNegativeCache(cacheKey);
          }
          throw err;
        }
      },
      signal,
    );
  }

  async function getAllowedAtlasTextures(id, dbId, pose, signal) {
    const cacheKey = `${id}:${pose}`;
    const posePrefix = pose === 'idle' ? '' : `${pose}/`;
    const fileStem = pose === 'idle' ? `${dbId}_00` : `${dbId}_${pose}_00`;
    const atlasFile = `${fileStem}.atlas`;
    const atlasPath = assertInsideDir(cacheDir, path.join(cacheDir, 'l2d', id, pose, atlasFile));

    if (!fs.existsSync(atlasPath)) {
      await ensureRawCachedFile(
        `l2d:${id}:${pose}:${atlasFile}`,
        `l2d/${dbId}/${posePrefix}${atlasFile}`,
        atlasPath,
        signal,
      );
    }

    const st = fs.statSync(atlasPath);
    const sig = `${Math.floor(st.mtimeMs)}:${st.size}`;
    const cached = atlasTexturesCache.get(cacheKey);
    if (cached && cached.sig === sig) {
      return cached.textures;
    }

    const text = fs.readFileSync(atlasPath, 'utf8');
    const textures = parseAtlasTextureFiles(text);
    if (atlasTexturesCache.size >= 512) {
      const oldest = atlasTexturesCache.keys().next().value;
      if (oldest !== undefined) atlasTexturesCache.delete(oldest);
    }
    atlasTexturesCache.set(cacheKey, { sig, textures });
    return textures;
  }

  function resolveNikkeEntry(id) {
    if (!id || !SAFE_ID_RE.test(id) || id.includes('..')) {
      return { error: { status: 400, code: 'INVALID_ID', message: '角色 ID 格式无效。' } };
    }
    const { index } = getVisualIndex();
    if (!Object.prototype.hasOwnProperty.call(index.nikkes, id)) {
      return { error: { status: 404, code: 'NOT_FOUND', message: '未在视觉索引中找到该角色。' } };
    }
    const entry = index.nikkes[id];
    if (!entry || typeof entry.dbId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(entry.dbId)) {
      return { error: { status: 404, code: 'NOT_FOUND', message: '该角色暂无可用视觉资产映射。' } };
    }
    return { entry };
  }

  const router = express.Router();

  // 1. GET /api/assets/visual-index
  router.get('/visual-index', (req, res) => {
    const { index } = getVisualIndex();
    res.setHeader('Cache-Control', 'no-cache');
    res.json({
      ok: true,
      ...index,
    });
  });

  // 2. GET /api/assets/fb/:id — 高清透明底立绘 WebP（失败回退本地头像，0 裂图）
  router.get('/fb/:id', async (req, res) => {
    const { id } = req.params;
    const { entry, error } = resolveNikkeEntry(id);
    if (error) {
      return res.status(error.status).json({ ok: false, code: error.code, message: error.message });
    }

    // 磁盘缓存键包含 dbId，角色映射修正后自动失效旧缓存
    const fbCacheKey = `fb:${id}:${entry.dbId}`;
    const targetPath = assertInsideDir(cacheDir, path.join(cacheDir, 'fb', `${id}_${entry.dbId}.webp`));
    if (fs.existsSync(targetPath)) {
      return streamCachedFile(res, targetPath, {
        contentType: 'image/webp',
        cacheControl: 'public, max-age=604800, immutable',
      });
    }

    const reqAbort = createRequestAbortSignal(res);
    try {
      if (isNegativelyCached(fbCacheKey)) {
        throw Object.assign(new Error('角色高清立绘暂不可用（负缓存命中）'), {
          status: 404,
          code: 'ASSET_UNAVAILABLE',
        });
      }

      await runSingleflight(
        fbCacheKey,
        async (sharedSignal) => {
          if (fs.existsSync(targetPath)) return targetPath;
          const rawTmp = makeTmpPath(targetPath, 'src');
          const webpTmp = makeTmpPath(targetPath, 'webp');
          try {
            const fbFile =
              typeof entry.fbFile === 'string' && /^[a-zA-Z0-9._-]+\.(png|webp|jpg)$/.test(entry.fbFile)
                ? entry.fbFile
                : `${entry.dbId}_00.png`;
            await downloadUpstreamToFile(`images/FB/${fbFile}`, rawTmp, sharedSignal);
            await sharpGate.run(async () => {
              await sharp(rawTmp, { failOn: 'none', limitInputPixels: SHARP_MAX_INPUT_PIXELS })
                .resize({ width: 1400, withoutEnlargement: true })
                .webp({ quality: 86, alphaQuality: 90 })
                .toFile(webpTmp);
            });
            fs.renameSync(webpTmp, targetPath);
            negativeCache.delete(fbCacheKey);
            scheduleLruEviction();
            return targetPath;
          } catch (err) {
            if (err?.status === 404) {
              markNegativeCache(fbCacheKey);
            }
            throw err;
          } finally {
            for (const p of [rawTmp, webpTmp]) {
              try {
                if (fs.existsSync(p)) fs.unlinkSync(p);
              } catch {
                // ignore
              }
            }
          }
        },
        reqAbort.signal,
      );

      if (res.writableEnded || reqAbort.signal.aborted) return;
      return streamCachedFile(res, targetPath, {
        contentType: 'image/webp',
        cacheControl: 'public, max-age=604800, immutable',
      });
    } catch (err) {
      if (res.writableEnded || reqAbort.signal.aborted) return;
      if (err?.code === 'ASSET_QUEUE_FULL' || err?.code === 'ASSET_QUEUE_TIMEOUT') {
        return res.status(503).json({ ok: false, code: err.code, message: err.message });
      }
      // 上游 404/不可达时优雅回退本地 web/assets/nikkes/${id}.webp
      const fallbackPath = assertInsideDir(
        fallbackAvatarDir,
        path.join(fallbackAvatarDir, `${id}.webp`),
      );
      if (fs.existsSync(fallbackPath)) {
        return streamCachedFile(res, fallbackPath, {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=3600',
          extraHeaders: { 'X-Asset-Fallback': 'avatar' },
        });
      }
      return res.status(404).json({
        ok: false,
        code: 'ASSET_UNAVAILABLE',
        message: '角色立绘暂不可用。',
      });
    } finally {
      reqAbort.dispose();
    }
  });

  // 3. GET /api/assets/l2d-meta/:id/:pose — 拉取并缓存 .skel/.atlas，精准解析 Spine 4.0 / 4.1
  router.get('/l2d-meta/:id/:pose', async (req, res) => {
    const { id, pose } = req.params;
    if (!VALID_POSES.has(pose)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_POSE',
        message: 'pose 仅支持 idle、aim 或 cover。',
      });
    }

    const { entry, error } = resolveNikkeEntry(id);
    if (error) {
      return res.status(error.status).json({ ok: false, code: error.code, message: error.message });
    }

    const dbId = entry.dbId;
    const posePrefix = pose === 'idle' ? '' : `${pose}/`;
    const fileStem = pose === 'idle' ? `${dbId}_00` : `${dbId}_${pose}_00`;
    const skelFile = `${fileStem}.skel`;
    const atlasFile = `${fileStem}.atlas`;

    const skelCachePath = assertInsideDir(
      cacheDir,
      path.join(cacheDir, 'l2d', id, pose, skelFile),
    );
    const atlasCachePath = assertInsideDir(
      cacheDir,
      path.join(cacheDir, 'l2d', id, pose, atlasFile),
    );

    const reqAbort = createRequestAbortSignal(res);
    try {
      await Promise.all([
        ensureRawCachedFile(
          `l2d:${id}:${pose}:${skelFile}`,
          `l2d/${dbId}/${posePrefix}${skelFile}`,
          skelCachePath,
          reqAbort.signal,
        ),
        ensureRawCachedFile(
          `l2d:${id}:${pose}:${atlasFile}`,
          `l2d/${dbId}/${posePrefix}${atlasFile}`,
          atlasCachePath,
          reqAbort.signal,
        ),
      ]);

      if (res.writableEnded || reqAbort.signal.aborted) return;
      const headBuf = readFirstBytes(skelCachePath, 96);
      const spineVersion = detectSpineVersionFromBuffer(headBuf);

      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.json({
        ok: true,
        id,
        dbId,
        pose,
        available: true,
        spineVersion,
        skelUrl: `/api/assets/l2d/${encodeURIComponent(id)}/${pose}/${encodeURIComponent(skelFile)}`,
        atlasUrl: `/api/assets/l2d/${encodeURIComponent(id)}/${pose}/${encodeURIComponent(atlasFile)}`,
      });
    } catch (err) {
      if (res.writableEnded || reqAbort.signal.aborted) return;
      if (err?.code === 'ASSET_QUEUE_FULL' || err?.code === 'ASSET_QUEUE_TIMEOUT') {
        return res.status(503).json({ ok: false, code: err.code, message: err.message });
      }
      return res.json({
        ok: true,
        id,
        dbId,
        pose,
        available: false,
      });
    } finally {
      reqAbort.dispose();
    }
  });

  // 4. GET /api/assets/l2d/:id/:pose/:file — 流式缓存代理预期 .skel / .atlas 与已解析 atlas 白名单内 .png 贴图
  router.get('/l2d/:id/:pose/:file', async (req, res) => {
    const { id, pose, file } = req.params;
    if (!VALID_POSES.has(pose)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_POSE',
        message: 'pose 仅支持 idle、aim 或 cover。',
      });
    }
    if (!file || file.includes('..') || !SAFE_L2D_FILE_RE.test(file)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_FILE',
        message: 'L2D 文件名格式不合法。',
      });
    }

    const { entry, error } = resolveNikkeEntry(id);
    if (error) {
      return res.status(error.status).json({ ok: false, code: error.code, message: error.message });
    }

    const dbId = entry.dbId;
    const posePrefix = pose === 'idle' ? '' : `${pose}/`;
    const fileStem = pose === 'idle' ? `${dbId}_00` : `${dbId}_${pose}_00`;
    const expectedSkel = `${fileStem}.skel`;
    const expectedAtlas = `${fileStem}.atlas`;
    const ext = path.extname(file).toLowerCase();

    if ((ext === '.skel' && file !== expectedSkel) || (ext === '.atlas' && file !== expectedAtlas)) {
      return res.status(404).json({
        ok: false,
        code: 'ASSET_NOT_ALLOWED',
        message: '请求的文件不属于该角色此姿态。',
      });
    }

    const reqAbort = createRequestAbortSignal(res);
    try {
      if (ext === '.png') {
        const allowedTextures = await getAllowedAtlasTextures(id, dbId, pose, reqAbort.signal);
        if (!allowedTextures.has(file)) {
          return res.status(404).json({
            ok: false,
            code: 'ASSET_NOT_IN_ATLAS',
            message: '请求的贴图不在该角色图集清单中。',
          });
        }
      }

      const targetPath = assertInsideDir(cacheDir, path.join(cacheDir, 'l2d', id, pose, file));
      const acceptHeader = String(req.headers.accept || '').toLowerCase();
      const wantsWebpTexture = ext === '.png' && acceptHeader.includes('image/webp');

      // 现代浏览器加载 Spine 2048×2048 贴图时自动转同尺寸透明 WebP（体积缩减 ~75%，0 UV 偏移，适配 5Mbps 出口）
      if (wantsWebpTexture) {
        const webpPath = assertInsideDir(cacheDir, `${targetPath}.webp`);
        if (!fs.existsSync(webpPath)) {
          const webpKey = `l2d-webp:${id}:${pose}:${file}`;
          if (isNegativelyCached(`l2d:${id}:${pose}:${file}`)) {
            throw Object.assign(new Error('上游资源暂不可用（负缓存命中）'), {
              status: 404,
              code: 'ASSET_UNAVAILABLE',
            });
          }
          await runSingleflight(
            webpKey,
            async (sharedSignal) => {
              if (fs.existsSync(webpPath)) return webpPath;
              const srcTmp = fs.existsSync(targetPath) ? null : makeTmpPath(webpPath, 'srcpng');
              const webpTmp = makeTmpPath(webpPath, 'webp');
              try {
                const sourceInput = srcTmp
                  ? (await downloadUpstreamToFile(`l2d/${dbId}/${posePrefix}${file}`, srcTmp, sharedSignal), srcTmp)
                  : targetPath;
                await sharpGate.run(async () => {
                  await sharp(sourceInput, { failOn: 'none', limitInputPixels: SHARP_MAX_INPUT_PIXELS })
                    .webp({ quality: 84, alphaQuality: 96 })
                    .toFile(webpTmp);
                });
                fs.renameSync(webpTmp, webpPath);
                negativeCache.delete(`l2d:${id}:${pose}:${file}`);
                scheduleLruEviction();
                return webpPath;
              } catch (err) {
                if (err?.status === 404) {
                  markNegativeCache(`l2d:${id}:${pose}:${file}`);
                }
                throw err;
              } finally {
                for (const p of [srcTmp, webpTmp]) {
                  if (!p) continue;
                  try {
                    if (fs.existsSync(p)) fs.unlinkSync(p);
                  } catch {
                    // ignore
                  }
                }
              }
            },
            reqAbort.signal,
          );
        }
        if (res.writableEnded || reqAbort.signal.aborted) return;
        return streamCachedFile(res, webpPath, {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=604800, immutable',
          extraHeaders: { Vary: 'Accept' },
        });
      }

      await ensureRawCachedFile(
        `l2d:${id}:${pose}:${file}`,
        `l2d/${dbId}/${posePrefix}${file}`,
        targetPath,
        reqAbort.signal,
      );
      if (res.writableEnded || reqAbort.signal.aborted) return;
      return streamCachedFile(res, targetPath, {
        contentType: getContentTypeByExt(file),
        cacheControl: 'public, max-age=604800, immutable',
        extraHeaders: ext === '.png' ? { Vary: 'Accept' } : {},
      });
    } catch (err) {
      if (res.writableEnded || reqAbort.signal.aborted) return;
      if (err?.code === 'ASSET_QUEUE_FULL' || err?.code === 'ASSET_QUEUE_TIMEOUT') {
        return res.status(503).json({ ok: false, code: err.code, message: err.message });
      }
      return res.status(404).json({
        ok: false,
        code: 'ASSET_UNAVAILABLE',
        message: 'L2D 资产暂不可用。',
      });
    } finally {
      reqAbort.dispose();
    }
  });

  // 5. GET /api/assets/gallery/:folder/:file — 白名单官方剧情 CG 原图与 ?thumb=1 缩略图
  router.get('/gallery/:folder/:file', async (req, res) => {
    const { folder, file } = req.params;
    if (
      !folder ||
      !file ||
      folder.includes('..') ||
      file.includes('..') ||
      !SAFE_FOLDER_RE.test(folder) ||
      !SAFE_GALLERY_FILE_RE.test(file)
    ) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_FILE',
        message: '画廊目录或文件名格式不合法。',
      });
    }

    const { gallerySet } = getVisualIndex();
    if (!gallerySet.has(`${folder}/${file}`)) {
      return res.status(404).json({
        ok: false,
        code: 'NOT_FOUND',
        message: '该画廊图片不在白名单索引中。',
      });
    }

    const origPath = assertInsideDir(
      cacheDir,
      path.join(cacheDir, 'gallery', 'orig', folder, file),
    );
    const wantThumb = String(req.query.thumb || '') === '1';

    const reqAbort = createRequestAbortSignal(res);
    try {
      if (wantThumb) {
        const thumbPath = assertInsideDir(
          cacheDir,
          path.join(cacheDir, 'gallery', 'thumb', folder, `${file}.webp`),
        );
        if (!fs.existsSync(thumbPath)) {
          await runSingleflight(
            `gallery-thumb:${folder}/${file}`,
            async (sharedSignal) => {
              if (fs.existsSync(thumbPath)) return thumbPath;
              await ensureRawCachedFile(
                `gallery-orig:${folder}/${file}`,
                `images/gallery/${folder}/${file}`,
                origPath,
                sharedSignal,
              );
              const tmpThumb = makeTmpPath(thumbPath, 'thumb');
              try {
                await sharpGate.run(async () => {
                  await sharp(origPath, { failOn: 'none', limitInputPixels: SHARP_MAX_INPUT_PIXELS })
                    .resize({ width: 640, withoutEnlargement: true })
                    .webp({ quality: 82 })
                    .toFile(tmpThumb);
                });
                fs.renameSync(tmpThumb, thumbPath);
                scheduleLruEviction();
                return thumbPath;
              } catch (err) {
                try {
                  if (fs.existsSync(tmpThumb)) fs.unlinkSync(tmpThumb);
                } catch {
                  // ignore
                }
                throw err;
              }
            },
            reqAbort.signal,
          );
        }
        if (res.writableEnded || reqAbort.signal.aborted) return;
        return streamCachedFile(res, thumbPath, {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=604800, immutable',
        });
      }

      await ensureRawCachedFile(
        `gallery-orig:${folder}/${file}`,
        `images/gallery/${folder}/${file}`,
        origPath,
        reqAbort.signal,
      );
      if (res.writableEnded || reqAbort.signal.aborted) return;
      return streamCachedFile(res, origPath, {
        contentType: getContentTypeByExt(file),
        cacheControl: 'public, max-age=604800, immutable',
      });
    } catch (err) {
      if (res.writableEnded || reqAbort.signal.aborted) return;
      if (err?.code === 'ASSET_QUEUE_FULL' || err?.code === 'ASSET_QUEUE_TIMEOUT') {
        return res.status(503).json({ ok: false, code: err.code, message: err.message });
      }
      return res.status(404).json({
        ok: false,
        code: 'ASSET_UNAVAILABLE',
        message: '官方剧情 CG 暂不可用。',
      });
    } finally {
      reqAbort.dispose();
    }
  });

  return router;
}
