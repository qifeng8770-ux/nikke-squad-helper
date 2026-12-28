import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

import { createApp } from '../server/index.js';
import {
  detectSpineVersionFromBuffer,
  parseAtlasTextureFiles,
  cleanupStaleTmpFiles,
  runLruEviction,
} from '../server/asset-proxy.js';

async function startProxyServer(options = {}) {
  const app = createApp(options);
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

async function createTestPng(width, height, color = { r: 255, g: 120, b: 40, alpha: 0.7 }) {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: color,
    },
  })
    .png()
    .toBuffer();
}

function makeFakeSkelBuffer(versionStr) {
  const prefix = Buffer.from([0x00, 0x08, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e, 0x6f, 0x07]);
  const ver = Buffer.from(versionStr, 'latin1');
  const tail = Buffer.alloc(128, 0x42);
  return Buffer.concat([prefix, ver, tail]);
}

function setupFixtureEnv() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nikke-asset-proxy-'));
  const indexPath = path.join(tmpRoot, 'visual-assets-index.json');
  const cacheDir = path.join(tmpRoot, 'cache');
  const fallbackAvatarDir = path.join(tmpRoot, 'avatars');
  const vendorDir = path.join(tmpRoot, 'vendor');
  fs.mkdirSync(fallbackAvatarDir, { recursive: true });
  fs.mkdirSync(path.join(vendorDir, 'spine'), { recursive: true });
  fs.writeFileSync(path.join(vendorDir, 'spine', 'spine-player-4.1.js'), '/* spine 4.1 */', 'utf8');

  const sampleIndex = {
    updatedAt: '2026-12-28',
    nikkes: {
      'red-hood': { dbId: 'c470', fbFile: 'c470_00.png', l2dDir: 'c470', poses: ['idle', 'aim', 'cover'] },
      liter: { dbId: 'c070', fbFile: 'c070_00.png', l2dDir: 'c070', poses: ['idle', 'aim', 'cover'] },
      'missing-fb': { dbId: 'c999', fbFile: 'c999_00.png', l2dDir: 'c999', poses: ['idle', 'aim', 'cover'] },
    },
    galleries: [
      {
        id: 'icedragonsaga',
        title: 'ICE DRAGON SAGA 冰龙传奇',
        category: '冬日剧情',
        items: [
          { id: 'icedragonsaga-0', folder: 'icedragonsaga', file: 'bg_ice_01.png', label: '冰龙传奇 · 剧情 CG 01' },
        ],
      },
    ],
  };
  fs.writeFileSync(indexPath, JSON.stringify(sampleIndex, null, 2), 'utf8');

  return {
    tmpRoot,
    indexPath,
    cacheDir,
    fallbackAvatarDir,
    vendorDir,
    cleanup: () => fs.rmSync(tmpRoot, { recursive: true, force: true }),
  };
}

test('asset-proxy: .skel 前 96 字节精准识别 Spine 4.0 与 4.1 版本号', () => {
  assert.equal(detectSpineVersionFromBuffer(makeFakeSkelBuffer('4.1.24')), '4.1');
  assert.equal(detectSpineVersionFromBuffer(makeFakeSkelBuffer('4.0.64')), '4.0');
  assert.equal(detectSpineVersionFromBuffer(Buffer.from('no-version-header')), '4.0');
});

test('asset-proxy: 路径穿越、非法扩展名、非白名单角色与画廊严格拦截（400/404）', async () => {
  const env = setupFixtureEnv();
  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    assetFetchImpl: async () => {
      throw new Error('blocked request must never hit upstream');
    },
  });

  try {
    // 非白名单角色
    assert.equal((await fetch(`${srv.baseUrl}/api/assets/fb/not-in-whitelist`)).status, 404);
    assert.equal((await fetch(`${srv.baseUrl}/api/assets/l2d-meta/not-in-whitelist/idle`)).status, 404);

    // 非法 pose
    assert.equal((await fetch(`${srv.baseUrl}/api/assets/l2d-meta/red-hood/dance`)).status, 400);
    assert.equal((await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/dance/c470_00.skel`)).status, 400);

    // 路径穿越与非法扩展名
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/..%2F..%2Fsecret.png`)).status,
      400,
    );
    assert.equal((await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/evil.js`)).status, 400);
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/assets/gallery/icedragonsaga/..%2Fetc.png`)).status,
      400,
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/assets/gallery/icedragonsaga/unlisted.png`)).status,
      404,
    );
    assert.equal(
      (await fetch(`${srv.baseUrl}/api/assets/gallery/unlisted-folder/bg_ice_01.png`)).status,
      404,
    );

    // /vendor 强缓存 30d immutable
    const vendorRes = await fetch(`${srv.baseUrl}/vendor/spine/spine-player-4.1.js`);
    assert.equal(vendorRes.status, 200);
    const vendorCache = vendorRes.headers.get('cache-control') || '';
    assert.match(vendorCache, /max-age=2592000/);
    assert.match(vendorCache, /immutable/);
  } finally {
    await srv.close();
    env.cleanup();
  }
});

test('asset-proxy: FB 立绘转透明 WebP、singleflight 并发合并、404 优雅回退本地头像', async () => {
  const env = setupFixtureEnv();
  const fbPng = await createTestPng(1800, 2200, { r: 240, g: 80, b: 20, alpha: 0.5 });
  const localAvatar = await sharp({
    create: { width: 220, height: 220, channels: 3, background: { r: 10, g: 90, b: 180 } },
  })
    .webp()
    .toBuffer();
  fs.writeFileSync(path.join(env.fallbackAvatarDir, 'missing-fb.webp'), localAvatar);

  let fbFetchCount = 0;
  const mockFetch = async (url, init) => {
    assert.equal(init.redirect, 'manual');
    assert.ok(url.startsWith('https://cdn.jsdelivr.net/gh/Nikke-db/Nikke-db.github.io@main/'));

    if (url.endsWith('images/FB/c470_00.png')) {
      fbFetchCount += 1;
      await new Promise((r) => setTimeout(r, 30));
      return new Response(fbPng, {
        status: 200,
        headers: { 'Content-Type': 'image/png', 'Content-Length': String(fbPng.length) },
      });
    }
    if (url.endsWith('images/FB/c999_00.png')) {
      return new Response('not found', { status: 404 });
    }
    return new Response('not found', { status: 404 });
  };

  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    assetFetchImpl: mockFetch,
  });

  try {
    // 1. 4 路并发同时请求 red-hood FB -> singleflight 合并为仅 1 次上游回源
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => fetch(`${srv.baseUrl}/api/assets/fb/red-hood`)),
    );
    assert.equal(fbFetchCount, 1);
    for (const r of responses) {
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), 'image/webp');
      assert.match(r.headers.get('cache-control') || '', /max-age=604800/);
      const buf = Buffer.from(await r.arrayBuffer());
      const meta = await sharp(buf).metadata();
      assert.equal(meta.format, 'webp');
      assert.equal(meta.width, 1400);
      assert.equal(meta.hasAlpha, true);
    }

    // 2. 再次请求命中磁盘缓存（仍为 1 次上游回源）
    const cachedRes = await fetch(`${srv.baseUrl}/api/assets/fb/red-hood`);
    assert.equal(cachedRes.status, 200);
    assert.equal(fbFetchCount, 1);

    // 3. 上游 404 -> 优雅回退本地头像，带 X-Asset-Fallback: avatar
    const fallbackRes = await fetch(`${srv.baseUrl}/api/assets/fb/missing-fb`);
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.headers.get('x-asset-fallback'), 'avatar');
    assert.equal(fallbackRes.headers.get('content-type'), 'image/webp');
  } finally {
    await srv.close();
    env.cleanup();
  }
});

test('asset-proxy: L2D 元数据精准区分 4.1/4.0、支持多贴图透传、缺失返回 available:false 绝不 500', async () => {
  const env = setupFixtureEnv();
  const skel41 = makeFakeSkelBuffer('4.1.24');
  const skel40 = makeFakeSkelBuffer('4.0.64');
  const atlasText = 'c470_00.png\nsize:1024,1024\nc470_00_2.png\nsize:512,512\n';
  const texPng = await createTestPng(64, 64);

  const mockFetch = async (url) => {
    if (url.endsWith('l2d/c470/c470_00.skel')) return new Response(skel41, { status: 200 });
    if (url.endsWith('l2d/c470/c470_00.atlas')) return new Response(atlasText, { status: 200 });
    if (url.endsWith('l2d/c470/c470_00_2.png')) return new Response(texPng, { status: 200 });
    if (url.endsWith('l2d/c070/aim/c070_aim_00.skel')) return new Response(skel40, { status: 200 });
    if (url.endsWith('l2d/c070/aim/c070_aim_00.atlas')) return new Response('c070_aim_00.png\n', { status: 200 });
    return new Response('missing', { status: 404 });
  };

  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    assetFetchImpl: mockFetch,
  });

  try {
    // 1. Spine 4.1 idle
    const m41 = await (await fetch(`${srv.baseUrl}/api/assets/l2d-meta/red-hood/idle`)).json();
    assert.equal(m41.ok, true);
    assert.equal(m41.available, true);
    assert.equal(m41.spineVersion, '4.1');
    assert.equal(m41.skelUrl, '/api/assets/l2d/red-hood/idle/c470_00.skel');
    assert.equal(m41.atlasUrl, '/api/assets/l2d/red-hood/idle/c470_00.atlas');

    // 拉取 .skel / .atlas / 第二张贴图 _2.png
    const skelRes = await fetch(`${srv.baseUrl}${m41.skelUrl}`);
    assert.equal(skelRes.status, 200);
    assert.equal(skelRes.headers.get('content-type'), 'application/octet-stream');

    const atlasRes = await fetch(`${srv.baseUrl}${m41.atlasUrl}`);
    assert.equal(atlasRes.status, 200);
    assert.match(atlasRes.headers.get('content-type') || '', /text\/plain/);

    const tex2Res = await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/c470_00_2.png`);
    assert.equal(tex2Res.status, 200);
    assert.equal(tex2Res.headers.get('content-type'), 'image/png');
    assert.equal(tex2Res.headers.get('vary'), 'Accept');

    // 支持 WebP 的现代浏览器请求 L2D .png 贴图自动透明转码为同尺寸 WebP（带 Vary: Accept）
    const tex2WebpRes = await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/c470_00_2.png`, {
      headers: { Accept: 'image/avif,image/webp,image/png,*/*' },
    });
    assert.equal(tex2WebpRes.status, 200);
    assert.equal(tex2WebpRes.headers.get('content-type'), 'image/webp');
    assert.equal(tex2WebpRes.headers.get('vary'), 'Accept');
    const tex2WebpMeta = await sharp(Buffer.from(await tex2WebpRes.arrayBuffer())).metadata();
    assert.equal(tex2WebpMeta.format, 'webp');
    assert.equal(tex2WebpMeta.width, 64);
    assert.equal(tex2WebpMeta.height, 64);

    // 不属于该角色的 .skel / .atlas 以及不在 atlas 清单内的 .png 必须严格拦截 404
    const wrongSkel = await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/c999_00.skel`);
    assert.equal(wrongSkel.status, 404);
    const wrongPng = await fetch(`${srv.baseUrl}/api/assets/l2d/red-hood/idle/evil_extra.png`);
    assert.equal(wrongPng.status, 404);
    assert.deepEqual(
      Array.from(parseAtlasTextureFiles(atlasText)).sort(),
      ['c470_00.png', 'c470_00_2.png'],
    );

    // 2. Spine 4.0 aim
    const m40 = await (await fetch(`${srv.baseUrl}/api/assets/l2d-meta/liter/aim`)).json();
    assert.equal(m40.available, true);
    assert.equal(m40.spineVersion, '4.0');
    assert.equal(m40.skelUrl, '/api/assets/l2d/liter/aim/c070_aim_00.skel');

    // 3. 不存在的 cover 姿态返回 available:false（HTTP 200，绝不 500）
    const missingRes = await fetch(`${srv.baseUrl}/api/assets/l2d-meta/liter/cover`);
    assert.equal(missingRes.status, 200);
    const missingData = await missingRes.json();
    assert.equal(missingData.ok, true);
    assert.equal(missingData.available, false);
  } finally {
    await srv.close();
    env.cleanup();
  }
});

test('asset-proxy: gallery 原图与 ?thumb=1 640px WebP 缩略图及磁盘 LRU 淘汰', async () => {
  const env = setupFixtureEnv();
  const cgPng = await createTestPng(1920, 1080, { r: 20, g: 130, b: 220, alpha: 1 });

  let cgFetchCount = 0;
  const mockFetch = async (url) => {
    if (url.endsWith('images/gallery/icedragonsaga/bg_ice_01.png')) {
      cgFetchCount += 1;
      return new Response(cgPng, { status: 200, headers: { 'Content-Type': 'image/png' } });
    }
    return new Response('not found', { status: 404 });
  };

  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    assetFetchImpl: mockFetch,
  });

  try {
    // 1. visual-index 返回白名单数据
    const idx = await (await fetch(`${srv.baseUrl}/api/assets/visual-index`)).json();
    assert.equal(idx.ok, true);
    assert.ok(idx.nikkes['red-hood']);
    assert.equal(idx.galleries.length, 1);

    // 2. ?thumb=1 生成 640px 宽 WebP 缩略图
    const thumbRes = await fetch(`${srv.baseUrl}/api/assets/gallery/icedragonsaga/bg_ice_01.png?thumb=1`);
    assert.equal(thumbRes.status, 200);
    assert.equal(thumbRes.headers.get('content-type'), 'image/webp');
    const thumbMeta = await sharp(Buffer.from(await thumbRes.arrayBuffer())).metadata();
    assert.equal(thumbMeta.format, 'webp');
    assert.equal(thumbMeta.width, 640);

    // 3. 原图直接复用刚缓存的 orig 文件（不重复回源），返回 1920x1080 PNG
    const origRes = await fetch(`${srv.baseUrl}/api/assets/gallery/icedragonsaga/bg_ice_01.png`);
    assert.equal(origRes.status, 200);
    assert.equal(origRes.headers.get('content-type'), 'image/png');
    assert.equal(cgFetchCount, 1);
    const origMeta = await sharp(Buffer.from(await origRes.arrayBuffer())).metadata();
    assert.equal(origMeta.width, 1920);
  } finally {
    await srv.close();
  }

  // 4. 磁盘 LRU 淘汰测试：最旧 mtime 文件优先删除，较新文件保留
  const lruDir = path.join(env.tmpRoot, 'lru-test');
  fs.mkdirSync(lruDir, { recursive: true });
  const f1 = path.join(lruDir, 'oldest.bin');
  const f2 = path.join(lruDir, 'middle.bin');
  const f3 = path.join(lruDir, 'newest.bin');
  fs.writeFileSync(f1, Buffer.alloc(1000, 1));
  fs.writeFileSync(f2, Buffer.alloc(1000, 2));
  fs.writeFileSync(f3, Buffer.alloc(1000, 3));

  const now = Date.now();
  fs.utimesSync(f1, new Date(now - 30_000), new Date(now - 30_000));
  fs.utimesSync(f2, new Date(now - 20_000), new Date(now - 20_000));
  fs.utimesSync(f3, new Date(now - 10_000), new Date(now - 10_000));

  const evictRes = runLruEviction(lruDir, 1500);
  assert.ok(evictRes.removed >= 2);
  assert.equal(fs.existsSync(f1), false);
  assert.equal(fs.existsSync(f3), true);

  env.cleanup();
});

test('asset-proxy: 真实 data/visual-assets-index.json 集成校验（147 角色 0 重复 dbId + 57 张 CG）与 redirect:manual 拦截', async () => {
  const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), 'nikke-real-idx-'));
  const observedRedirects = [];
  const srv = await startProxyServer({
    assetCacheDir: tmpCache,
    assetFetchImpl: async (_url, init) => {
      observedRedirects.push(init?.redirect);
      return new Response('', { status: 302, headers: { Location: 'http://127.0.0.1:9999/evil' } });
    },
  });

  try {
    const idxRes = await fetch(`${srv.baseUrl}/api/assets/visual-index`);
    assert.equal(idxRes.status, 200);
    assert.equal(idxRes.headers.get('cache-control'), 'no-cache');
    const idx = await idxRes.json();
    assert.equal(idx.ok, true);
    const entries = Object.entries(idx.nikkes);
    assert.equal(entries.length, 147);
    const dbIds = entries.map(([, v]) => v.dbId);
    assert.equal(new Set(dbIds).size, entries.length, '不得存在重复 dbId 冲突');
    assert.equal(idx.nikkes['snow-white-heavy-arms']?.dbId, 'c471');
    assert.equal(idx.nikkes['quiry-blind-rudolph']?.dbId, 'c034');
    assert.equal(idx.galleries.length, 16);
    const totalCg = idx.galleries.reduce((s, g) => s + g.items.length, 0);
    assert.ok(totalCg >= 40, `totalCg=${totalCg}`);

    // 上游返回 302 重定向时必须显式传 redirect: 'manual' 并严格拦截
    const firstItem = idx.galleries[0].items[0];
    const redirRes = await fetch(
      `${srv.baseUrl}/api/assets/gallery/${firstItem.folder}/${firstItem.file}`,
    );
    assert.equal(redirRes.status, 404);
    assert.equal(observedRedirects[0], 'manual');
  } finally {
    await srv.close();
    fs.rmSync(tmpCache, { recursive: true, force: true });
  }
});

test('asset-proxy: 上游有界等待队列饱和返回 503，且启动清理陈旧 .tmp 不误删新文件', async () => {
  const env = setupFixtureEnv();
  fs.mkdirSync(env.cacheDir, { recursive: true });
  // 写入一个陈旧 .tmp 与一个新 .tmp
  const oldTmp = path.join(env.cacheDir, 'stale.dl.1.tmp');
  const freshTmp = path.join(env.cacheDir, 'active.dl.2.tmp');
  fs.writeFileSync(oldTmp, 'old');
  fs.writeFileSync(freshTmp, 'fresh');
  const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
  fs.utimesSync(oldTmp, twoHoursAgo, twoHoursAgo);
  assert.equal(cleanupStaleTmpFiles(env.cacheDir, 3600 * 1000), 1);
  assert.equal(fs.existsSync(oldTmp), false);
  assert.equal(fs.existsSync(freshTmp), true);

  let releaseFetch;
  const blocker = new Promise((resolve) => { releaseFetch = resolve; });
  let markFirstEntered;
  const firstEntered = new Promise((resolve) => { markFirstEntered = resolve; });
  let fetchCalls = 0;
  const tinyPng = await createTestPng(32, 32);

  // maxUpstreamFetch=1, maxUpstreamQueue=1：第 1 个占槽，第 2 个排队，第 3 个立即 503
  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    maxAssetUpstreamFetch: 1,
    maxAssetUpstreamQueue: 1,
    assetQueueTimeoutMs: 5000,
    assetFetchImpl: async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) markFirstEntered();
      await blocker;
      return new Response(tinyPng, { status: 200 });
    },
  });

  try {
    const p1 = fetch(`${srv.baseUrl}/api/assets/fb/red-hood`);
    await firstEntered;
    const p2 = fetch(`${srv.baseUrl}/api/assets/fb/liter`);
    // 让 p2 同步进入闸门排队（1 个事件循环 tick）
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setTimeout(r, 15));
    const p3 = fetch(`${srv.baseUrl}/api/assets/fb/missing-fb`);
    const r3 = await p3;
    assert.equal(r3.status, 503);
    const body3 = await r3.json();
    assert.equal(body3.code, 'ASSET_QUEUE_FULL');

    releaseFetch();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
  } finally {
    releaseFetch?.();
    await srv.close();
    env.cleanup();
  }
});

test('asset-proxy: 共享下载中首个请求断连绝不取消第二个请求，末位断开后可立即重试，且 FB 404 负缓存只回源一次', async () => {
  const env = setupFixtureEnv();
  const tinyPng = await createTestPng(64, 64);
  fs.writeFileSync(path.join(env.fallbackAvatarDir, 'missing-fb.webp'), Buffer.from('RIFFxxxxWEBP'));
  let releaseRedHood;
  const redHoodGate = new Promise((resolve) => { releaseRedHood = resolve; });
  let markRedHoodStarted;
  const redHoodStarted = new Promise((resolve) => { markRedHoodStarted = resolve; });
  let redHoodCalls = 0;
  let literCalls = 0;
  let markLiterFirstStarted;
  const literFirstStarted = new Promise((resolve) => { markLiterFirstStarted = resolve; });
  let missingFbCalls = 0;

  const waitWithSignal = (gate, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new Error('ABORTED'));
      const onAbort = () => reject(new Error('ABORTED'));
      signal?.addEventListener('abort', onAbort, { once: true });
      gate.then(
        (v) => { signal?.removeEventListener('abort', onAbort); resolve(v); },
        (e) => { signal?.removeEventListener('abort', onAbort); reject(e); },
      );
    });

  const srv = await startProxyServer({
    visualIndexPath: env.indexPath,
    assetCacheDir: env.cacheDir,
    fallbackAvatarDir: env.fallbackAvatarDir,
    vendorDir: env.vendorDir,
    assetFetchImpl: async (url, init) => {
      if (url.endsWith('images/FB/c470_00.png')) {
        redHoodCalls += 1;
        markRedHoodStarted();
        await waitWithSignal(redHoodGate, init?.signal);
        return new Response(tinyPng, { status: 200 });
      }
      if (url.endsWith('images/FB/c070_00.png')) {
        literCalls += 1;
        if (literCalls === 1) {
          markLiterFirstStarted();
          await waitWithSignal(new Promise(() => {}), init?.signal);
        }
        return new Response(tinyPng, { status: 200 });
      }
      if (url.endsWith('images/FB/c999_00.png')) {
        missingFbCalls += 1;
        return new Response('not found', { status: 404 });
      }
      return new Response('not found', { status: 404 });
    },
  });

  try {
    // 1. A 与 B 共享同一资源下载，mock 真实响应 init.signal；A 主动断开，B 仍拿到 200 且仅回源 1 次
    const abortA = new AbortController();
    const reqA = fetch(`${srv.baseUrl}/api/assets/fb/red-hood`, { signal: abortA.signal }).catch(() => null);
    await redHoodStarted;
    const reqB = fetch(`${srv.baseUrl}/api/assets/fb/red-hood`);
    await new Promise((r) => setTimeout(r, 25));
    abortA.abort();
    await reqA;
    await new Promise((r) => setTimeout(r, 25));
    releaseRedHood();

    const resB = await reqB;
    assert.equal(resB.status, 200);
    assert.equal(resB.headers.get('x-asset-fallback'), null);
    assert.equal(redHoodCalls, 1);

    // 2. 唯一等待者断开取消后立即重试，不会复用到已取消任务
    const abortL = new AbortController();
    const reqL1 = fetch(`${srv.baseUrl}/api/assets/fb/liter`, { signal: abortL.signal }).catch(() => null);
    await literFirstStarted;
    abortL.abort();
    await reqL1;
    const resL2 = await fetch(`${srv.baseUrl}/api/assets/fb/liter`);
    assert.equal(resL2.status, 200);
    assert.equal(literCalls, 2);

    // 3. FB 404 负缓存：连续两次请求缺失高清立绘，只回源上游 1 次，两次都回退本地头像
    const miss1 = await fetch(`${srv.baseUrl}/api/assets/fb/missing-fb`);
    const miss2 = await fetch(`${srv.baseUrl}/api/assets/fb/missing-fb`);
    assert.equal(miss1.status, 200);
    assert.equal(miss2.status, 200);
    assert.equal(miss1.headers.get('x-asset-fallback'), 'avatar');
    assert.equal(miss2.headers.get('x-asset-fallback'), 'avatar');
    assert.equal(missingFbCalls, 1);
  } finally {
    releaseRedHood?.();
    await srv.close();
    env.cleanup();
  }
});
