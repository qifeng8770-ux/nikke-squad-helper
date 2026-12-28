import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

import { createApp } from '../server/index.js';
import { sliceScreenshotBuffer } from '../server/image-slicer.js';
import {
  buildVisionPrompt,
  createSemaphore,
  extractNikkeJsonDetailed,
  extractNikkeJsonFromText,
  parseApiKeys,
  resolveProviderConfig,
  resolveSafeBaseUrl,
} from '../server/vision-service.js';
import { createLiveStore } from '../server/live-store.js';
import { DEMO_BOXES } from '../shared/nikke-roster.js';

async function startTestServer(options = {}) {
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

async function createSolidPng(width, height, color = { r: 24, g: 36, b: 64 }) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: color,
    },
  })
    .png()
    .toBuffer();
}

test('image-slicer: 标准竖屏切 3 段（14% 重叠 <=1280px），高精度模式切 4 段（16% 重叠 <=1440px）', async () => {
  const tallPng = await createSolidPng(1600, 3400);

  const stdSlices = await sliceScreenshotBuffer(tallPng, { highAccuracy: false });
  assert.equal(stdSlices.length, 3);
  assert.equal(stdSlices[0].isPortraitSliced, true);
  assert.equal(stdSlices[0].mimeType, 'image/jpeg');
  assert.equal(stdSlices[0].highAccuracy, false);

  const expectedTopCrop = Math.round(3400 * 0.07);
  const expectedBottomEdge = 3400 - Math.round(3400 * 0.05);
  assert.equal(stdSlices[0].cropTop, expectedTopCrop);
  const stdLastEnd = stdSlices[2].cropTop + stdSlices[2].cropHeight;
  assert.ok(Math.abs(stdLastEnd - expectedBottomEdge) <= 2);

  for (let i = 0; i < stdSlices.length - 1; i += 1) {
    const overlapPx = stdSlices[i].cropTop + stdSlices[i].cropHeight - stdSlices[i + 1].cropTop;
    const overlapPct = overlapPx / stdSlices[i].cropHeight;
    assert.ok(overlapPct >= 0.12 && overlapPct <= 0.17, `std overlap=${overlapPct}`);
  }
  for (const s of stdSlices) {
    assert.equal(s.width, 1280);
    assert.ok(s.height <= 4000);
  }

  const hiSlices = await sliceScreenshotBuffer(tallPng, { highAccuracy: true });
  assert.equal(hiSlices.length, 4);
  assert.equal(hiSlices[0].highAccuracy, true);
  for (let i = 0; i < hiSlices.length - 1; i += 1) {
    const overlapPx = hiSlices[i].cropTop + hiSlices[i].cropHeight - hiSlices[i + 1].cropTop;
    const overlapPct = overlapPx / hiSlices[i].cropHeight;
    assert.ok(overlapPct >= 0.14 && overlapPct <= 0.19, `highAcc overlap=${overlapPct}`);
  }
  for (const s of hiSlices) {
    assert.equal(s.width, 1440);
    const meta = await sharp(s.buffer).metadata();
    assert.equal(meta.format, 'jpeg');
  }
});

test('image-slicer: 中等竖屏切为 2 段，横屏不切片且最长边 <= 1440px', async () => {
  const midPortrait = await createSolidPng(1000, 1500);
  const midSlices = await sliceScreenshotBuffer(midPortrait);
  assert.equal(midSlices.length, 2);
  assert.equal(midSlices[0].isPortraitSliced, true);

  const landscape = await createSolidPng(2560, 1440);
  const landSlices = await sliceScreenshotBuffer(landscape);
  assert.equal(landSlices.length, 1);
  assert.equal(landSlices[0].isPortraitSliced, false);
  assert.ok(Math.max(landSlices[0].width, landSlices[0].height) <= 1440);
});

test('image-slicer: 极小图、极端长宽比与超 4000 万像素返回带原图序号的 400 错误而非 500', async () => {
  const tinyPng = await createSolidPng(16, 16);
  await assert.rejects(
    () => sliceScreenshotBuffer(tinyPng, { sourceIndex: 0, originalIndex: 2 }),
    (err) => err.status === 400 && err.code === 'IMAGE_TOO_SMALL' && err.message.includes('第 3 张'),
  );

  const extremeTallPng = await createSolidPng(400, 5000);
  await assert.rejects(
    () => sliceScreenshotBuffer(extremeTallPng, { sourceIndex: 0 }),
    (err) => err.status === 400 && err.code === 'EXTREME_ASPECT_RATIO' && err.message.includes('第 1 张'),
  );

  // 7000x7000 = 49_000_000 > 40_000_000 像素保护
  const megaPng = await createSolidPng(7000, 7000);
  await assert.rejects(
    () => sliceScreenshotBuffer(megaPng, { originalIndex: 1 }),
    (err) => err.status === 400 && err.code === 'IMAGE_TOO_LARGE_DIMENSIONS' && err.message.includes('第 2 张'),
  );
});

test('vision-service: 多特征 Prompt（含 weapon）与 core:7 -> 10 分开解析及 parseValid 区分空数组与拒答', () => {
  const prompt = buildVisionPrompt('cn');
  assert.match(prompt, /burst/);
  assert.match(prompt, /element/);
  assert.match(prompt, /weapon/);
  assert.match(prompt, /limitBreak/);
  assert.match(prompt, /core/);
  assert.match(prompt, /hasTreasure/);

  const fenced =
    '识别如下：\n```json\n[{"rawName":"白","burst":"III","element":"铁甲","weapon":"SR","core":7,"hasTreasure":true,"level":200},{"rawName":"红莲","burst":3,"element":"wind","weapon":"RL","limitBreak":3,"core":2,"hasTreasure":false}]\n```';
  const d1 = extractNikkeJsonDetailed(fenced);
  assert.equal(d1.parseValid, true);
  assert.equal(d1.items.length, 2);
  assert.equal(d1.items[0].rawName, '白');
  assert.equal(d1.items[0].burst, 3);
  assert.equal(d1.items[0].element, 'iron');
  assert.equal(d1.items[0].weapon, 'SR');
  assert.equal(d1.items[0].limitBreak, 10); // core: 7 -> 3 + 7 = 10
  assert.equal(d1.items[0].hasTreasure, true);
  assert.equal(d1.items[1].weapon, 'RL');
  assert.equal(d1.items[1].limitBreak, 5); // core: 2 -> 3 + 2 = 5

  // 合法 JSON 空数组 [] -> parseValid: true
  const dEmpty = extractNikkeJsonDetailed('[]');
  assert.equal(dEmpty.parseValid, true);
  assert.deepEqual(dEmpty.items, []);

  // 拒答非 JSON 文本 -> parseValid: false
  const dRefusal = extractNikkeJsonDetailed('抱歉，我无法识别这张截图中的内容。');
  assert.equal(dRefusal.parseValid, false);
  assert.deepEqual(dRefusal.items, []);

  // 残缺截断 JSON 恢复 -> 提取对象但 parseValid: false（不进共享缓存）
  const truncated =
    '[{"rawName":"皇冠","burst":2,"element":"iron","level":220,"limitBreak":2},{"rawName":"未完';
  const dTrunc = extractNikkeJsonDetailed(truncated);
  assert.equal(dTrunc.parseValid, false);
  assert.equal(dTrunc.items.length, 1);
  assert.equal(extractNikkeJsonFromText(truncated).length, 1);
});

test('vision-service: SSRF 防护默认忽略 x-custom-base-url，开启开关后拦截 http/localhost/私网 IP', () => {
  const cfgDefault = resolveProviderConfig({
    requestedProvider: 'zhipu',
    customHeaders: {
      'x-custom-api-key': 'sk-test-key',
      'x-custom-provider': 'zhipu',
      'x-custom-base-url': 'http://127.0.0.1:8080/admin',
    },
    env: {},
    purpose: 'vision',
  });
  assert.equal(cfgDefault.baseUrl, 'https://open.bigmodel.cn/api/paas/v4/chat/completions');
  assert.equal(cfgDefault.model, 'glm-4v-flash');

  const msCfg = resolveProviderConfig({
    requestedProvider: 'modelscope',
    env: { MODELSCOPE_API_KEY: 'ms-key-1, ms-key-2' },
    purpose: 'vision',
  });
  assert.equal(msCfg.baseUrl, 'https://api-inference.modelscope.cn/v1/chat/completions');
  assert.deepEqual(parseApiKeys('ms-key-1, ms-key-2'), ['ms-key-1', 'ms-key-2']);

  const envAllow = { ALLOW_CUSTOM_BASE_URL: 'true' };
  const blockedUrls = [
    'http://api.example.com/v1',
    'https://localhost/v1',
    'https://127.0.0.1:3880/api',
    'https://10.0.0.5/v1',
    'https://172.16.0.1/v1',
    'https://192.168.1.1/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/v1',
    'https://2130706433/v1',
    'https://user:pass@api.example.com/v1',
  ];
  for (const badUrl of blockedUrls) {
    assert.throws(
      () => resolveSafeBaseUrl(badUrl, 'https://open.bigmodel.cn/api/paas/v4/chat/completions', envAllow),
      (err) => err.status === 400 && (err.code === 'SSRF_BLOCKED' || err.code === 'INVALID_BASE_URL'),
      `expected blocked: ${badUrl}`,
    );
  }
});

test('vision-service: 全局并发信号量严格控流（峰值并发不超过上限）', async () => {
  const sem = createSemaphore(2);
  let active = 0;
  let maxObserved = 0;

  await Promise.all(
    Array.from({ length: 6 }, () =>
      sem.run(async () => {
        active += 1;
        if (active > maxObserved) maxObserved = active;
        await new Promise((r) => setTimeout(r, 15));
        active -= 1;
      }),
    ),
  );

  assert.equal(maxObserved, 2);
  assert.equal(sem.stats.active, 0);
  assert.equal(sem.stats.peakActive, 2);
});

test('live-store: 双服独立活动文件 0 重启热生效、损坏回退，且热更新角色贯通 /api/recognize 与 /api/squads', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nikke-live-store-'));
  const cnEventsPath = path.join(tmpDir, 'live-events-cn.json');
  const globalEventsPath = path.join(tmpDir, 'live-events-global.json');
  const rosterPath = path.join(tmpDir, 'roster-patches.json');
  const warnings = [];
  const logger = { warn: (msg) => warnings.push(msg) };

  try {
    fs.writeFileSync(
      cnEventsPath,
      JSON.stringify({
        server: 'cn',
        updatedAt: '2026-12-28',
        headline: '国服基准头条',
        activities: [],
        upcomingNikkes: [],
        giftCodes: [],
      }),
      'utf8',
    );
    fs.writeFileSync(
      globalEventsPath,
      JSON.stringify({
        server: 'global',
        updatedAt: '2026-12-28',
        headline: '国际服基准头条',
        activities: [],
        upcomingNikkes: [],
        giftCodes: [],
      }),
      'utf8',
    );
    fs.writeFileSync(
      rosterPath,
      JSON.stringify({ updatedAt: '2026-12-28', patches: [], updates: [] }),
      'utf8',
    );

    let mockFetchCalls = 0;
    const mockFetch = async () => {
      mockFetchCalls += 1;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify([
                  { rawName: '热更新丽塔测试外号', burst: 1, element: 'iron', limitBreak: 3 },
                ]),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const liveStore = createLiveStore({ dataDir: tmpDir, logger });
    const srv = await startTestServer({
      env: { ZHIPU_API_KEY: 'live-test-key' },
      liveStore,
      fetchImpl: mockFetch,
    });
    try {
      const rCn1 = await (await fetch(`${srv.baseUrl}/api/events?server=cn`)).json();
      const rGl1 = await (await fetch(`${srv.baseUrl}/api/events?server=global`)).json();
      assert.equal(rCn1.headline, '国服基准头条');
      assert.equal(rGl1.headline, '国际服基准头条');

      // 1. 仅热更新国服文件，国际服不受影响
      await new Promise((r) => setTimeout(r, 20));
      fs.writeFileSync(
        cnEventsPath,
        JSON.stringify({
          server: 'cn',
          updatedAt: '2027-01-01',
          headline: '热更新：国服 2027 元旦版',
          activities: [
            {
              id: 'hot-cn-2027',
              title: '国服新年特别活动',
              status: 'live',
              period: '2027-01-01 ~ 2027-01-20',
              summary: '独立文件热加载验证',
              highlights: ['登录送 10 连'],
            },
          ],
          upcomingNikkes: [],
          giftCodes: [],
        }),
        'utf8',
      );

      const rCn2 = await (await fetch(`${srv.baseUrl}/api/events?server=cn`)).json();
      const rGl2 = await (await fetch(`${srv.baseUrl}/api/events?server=global`)).json();
      assert.equal(rCn2.headline, '热更新：国服 2027 元旦版');
      assert.equal(rGl2.headline, '国际服基准头条');

      // 2. 先用基准 roster 识图一次写入缓存，再热更新 roster-patches.json（rosterVersion 变化 -> 自动失效缓存且命中新别名！）
      const img = await createSolidPng(800, 600);
      const form1 = new FormData();
      form1.append('server', 'cn');
      form1.append('images', new Blob([img], { type: 'image/png' }), 'hot.png');
      const rec1 = await (await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: form1 })).json();
      assert.equal(rec1.matched.some((m) => m.id === 'liter'), false);
      assert.equal(mockFetchCalls, 1);

      await new Promise((r) => setTimeout(r, 20));
      fs.writeFileSync(
        rosterPath,
        JSON.stringify({
          updatedAt: '2027-01-01',
          patches: [
            {
              id: 'liter',
              aliases: ['热更新丽塔测试外号'],
            },
            {
              id: 'dorothy-goddess',
              servers: ['global', 'cn'],
            },
          ],
        }),
        'utf8',
      );

      // rosterVersion 变更后必须穿透缓存重新识别，且通过热更新 liveRoster 命中 'liter'
      const form2 = new FormData();
      form2.append('server', 'cn');
      form2.append('images', new Blob([img], { type: 'image/png' }), 'hot.png');
      const rec2 = await (await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: form2 })).json();
      assert.equal(mockFetchCalls, 2);
      assert.equal(rec2.cacheHits, 0);
      assert.ok(rec2.matched.some((m) => m.id === 'liter'));

      // /api/squads 也能直接使用热更新加入国服的 dorothy-goddess
      const sqRes = await (
        await fetch(`${srv.baseUrl}/api/squads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            server: 'cn',
            ownedIds: ['liter', 'dorothy-goddess', 'red-hood', 'scarlet-black-shadow', 'alice'],
          }),
        })
      ).json();
      assert.equal(sqRes.ok, true);
      assert.ok(
        sqRes.modes.campaign.teams[0].members.some((m) => m.id === 'dorothy-goddess'),
        'hot-patched nikke should participate in /api/squads',
      );

      // 3. 损坏 JSON -> 优雅回退内建不崩溃
      await new Promise((r) => setTimeout(r, 20));
      fs.writeFileSync(cnEventsPath, '{corrupted json!!!', 'utf8');
      fs.writeFileSync(rosterPath, 'not-valid-json', 'utf8');

      const rCnFallback = await (await fetch(`${srv.baseUrl}/api/events?server=cn`)).json();
      assert.equal(rCnFallback.ok, true);
      assert.ok(Array.isArray(rCnFallback.activities) && rCnFallback.activities.length >= 1);

      const rosterFallback = await (await fetch(`${srv.baseUrl}/api/roster?server=cn`)).json();
      assert.equal(rosterFallback.ok, true);
      assert.ok(rosterFallback.count >= 80);
      assert.ok(warnings.length >= 2);
    } finally {
      await srv.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP API: POST /api/recognize 缓存按模型隔离、自定义 Key 绝不读写共享缓存、混合缓存保留原图序号', async () => {
  let callCount = 0;
  const mockFetch = async (url, init) => {
    callCount += 1;
    const body = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify([
                {
                  rawName: body.model === 'glm-4.6v-flash' ? '小红帽' : '丽塔',
                  burst: body.model === 'glm-4.6v-flash' ? 3 : 1,
                  element: 'iron',
                  limitBreak: 3,
                },
              ]),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const srv = await startTestServer({
    env: { ZHIPU_API_KEY: 'server-env-key' },
    fetchImpl: mockFetch,
  });

  try {
    const imgA = await createSolidPng(800, 600, { r: 10, g: 20, b: 30 });

    // 1. 服务端默认标准模型 glm-4v-flash 写入共享缓存
    const f1 = new FormData();
    f1.append('server', 'cn');
    f1.append('accuracy', 'standard');
    f1.append('images', new Blob([imgA], { type: 'image/png' }), 'a.png');
    const r1 = await (await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f1 })).json();
    assert.equal(r1.model, 'glm-4v-flash');
    assert.equal(r1.cacheHits, 0);
    assert.equal(callCount, 1);

    // 2. 同图 + 标准模式再次请求 -> 命中共享缓存（0 调用）
    const f2 = new FormData();
    f2.append('server', 'cn');
    f2.append('accuracy', 'standard');
    f2.append('images', new Blob([imgA], { type: 'image/png' }), 'a.png');
    const r2 = await (await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f2 })).json();
    assert.equal(r2.cacheHits, 1);
    assert.equal(callCount, 1);

    // 3. 同图切换高精度模式（glm-4.6v-flash）-> 缓存键含 model/accuracy，绝不串模型缓存
    const f3 = new FormData();
    f3.append('server', 'cn');
    f3.append('accuracy', 'high');
    f3.append('images', new Blob([imgA], { type: 'image/png' }), 'a.png');
    const r3 = await (await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f3 })).json();
    assert.equal(r3.model, 'glm-4.6v-flash');
    assert.equal(r3.cacheHits, 0);
    assert.equal(callCount, 2);

    // 4. 同图使用自定义 Key 请求 -> 绝不读取共享缓存，也绝不污染共享缓存
    const fCustom = new FormData();
    fCustom.append('server', 'cn');
    fCustom.append('accuracy', 'standard');
    fCustom.append('images', new Blob([imgA], { type: 'image/png' }), 'a.png');
    const rCustom = await (
      await fetch(`${srv.baseUrl}/api/recognize`, {
        method: 'POST',
        headers: { 'x-custom-api-key': 'user-personal-key', 'x-custom-provider': 'zhipu' },
        body: fCustom,
      })
    ).json();
    assert.equal(rCustom.cacheHits, 0);
    assert.equal(callCount, 3);

    // 5. 混合缓存命中（第 1 张 imgA 命中缓存，第 2 张为极小非法图）-> 报错准确报告“第 2 张”而非“第 1 张”
    const tinyBadImg = await createSolidPng(16, 16);
    const fMixed = new FormData();
    fMixed.append('server', 'cn');
    fMixed.append('accuracy', 'standard');
    fMixed.append('images', new Blob([imgA], { type: 'image/png' }), 'cached-first.png');
    fMixed.append('images', new Blob([tinyBadImg], { type: 'image/png' }), 'bad-second.png');
    const resMixed = await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: fMixed });
    assert.equal(resMixed.status, 400);
    const dataMixed = await resMixed.json();
    assert.match(dataMixed.message, /第 2 张/);
  } finally {
    await srv.close();
  }
});

test('HTTP API: POST /api/recognize 无效 200 空对象 `{}` 计失败且绝不缓存，合法 `[]` 正常成功', async () => {
  let step = 0;
  const mockFetch = async () => {
    step += 1;
    if (step === 1) {
      // 返回 HTTP 200 但缺失 choices[0].message.content
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: '[]' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const srv = await startTestServer({
    env: { ZHIPU_API_KEY: 'key-invalid-200' },
    fetchImpl: mockFetch,
    visionRetryBaseMs: 5,
  });

  try {
    const img = await createSolidPng(800, 600, { r: 90, g: 90, b: 90 });

    // 第 1 次：无效 200 {} -> 返回 502 VISION_INVALID_RESPONSE（绝不当成 0 命中成功、绝不缓存）
    const f1 = new FormData();
    f1.append('server', 'cn');
    f1.append('images', new Blob([img], { type: 'image/png' }), 'empty200.png');
    const r1 = await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f1 });
    assert.equal(r1.status, 502);
    const d1 = await r1.json();
    assert.equal(d1.ok, false);
    assert.equal(d1.code, 'VISION_INVALID_RESPONSE');

    // 第 2 次：同图再次请求（未命中错误缓存），上游返回合法 JSON 空数组 [] -> 200 成功
    const f2 = new FormData();
    f2.append('server', 'cn');
    f2.append('images', new Blob([img], { type: 'image/png' }), 'empty200.png');
    const r2 = await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f2 });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.ok, true);
    assert.equal(d2.failedSlices, 0);
    assert.deepEqual(d2.matched, []);
  } finally {
    await srv.close();
  }
});

test('HTTP API: POST /api/recognize 多 Key 重试自动换 Key，且部分切片 429 仅把失败子集转交 ModelScope 补救合并', async () => {
  // 1. 多 Key 重试切换：key-429 总是返回 429，重试切换到 key-ok 直接成功
  const seenKeys = [];
  const keySwitchFetch = async (url, init) => {
    const auth = init.headers.Authorization;
    seenKeys.push(auth);
    if (auth === 'Bearer key-429') {
      return new Response(JSON.stringify({ error: { message: 'rate limit' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify([{ rawName: '丽塔', burst: 1, element: 'iron' }]) } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const srvKeySwitch = await startTestServer({
    env: { ZHIPU_API_KEY: 'key-429,key-ok' },
    fetchImpl: keySwitchFetch,
    visionRetryBaseMs: 5,
    visionRetry429DelaysMs: [5, 5],
  });
  try {
    const img = await createSolidPng(800, 600, { r: 1, g: 2, b: 3 });
    const f = new FormData();
    f.append('server', 'cn');
    f.append('provider', 'zhipu');
    f.append('images', new Blob([img], { type: 'image/png' }), 'key-switch.png');
    const res = await fetch(`${srvKeySwitch.baseUrl}/api/recognize`, { method: 'POST', body: f });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.matched.some((m) => m.id === 'liter'));
    assert.ok(seenKeys.includes('Bearer key-ok'));
  } finally {
    await srvKeySwitch.close();
  }

  // 2. 部分 429 切片子集补救：竖屏 3 切片中，片 0/2 在智谱成功，片 1 在智谱始终 429 -> 仅片 1 转交 ModelScope 补齐
  let zhipuCalls = 0;
  let msCalls = 0;
  const partial429Fetch = async (url) => {
    if (url.includes('open.bigmodel.cn')) {
      zhipuCalls += 1;
      // 第 1 次成功返回丽塔，第 2/3/4 次（片 1 含 2 次 429 重试）均 429，第 5 次（片 2）成功返回娜迦
      if (zhipuCalls === 1) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '丽塔' }]) } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (zhipuCalls >= 2 && zhipuCalls <= 4) {
        return new Response(JSON.stringify({ error: { message: '429 busy' } }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '娜迦' }]) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('api-inference.modelscope.cn')) {
      msCalls += 1;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '小红帽' }]) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response('unexpected', { status: 500 });
  };

  const srvPartial = await startTestServer({
    env: {
      ZHIPU_API_KEY: 'zp-only',
      MODELSCOPE_API_KEY: 'ms-backup',
      VISION_CONCURRENCY: '1',
      ZHIPU_CONCURRENCY: '1',
    },
    fetchImpl: partial429Fetch,
    visionRetryBaseMs: 5,
    visionRetry429DelaysMs: [5, 5],
  });
  try {
    const tallPng = await createSolidPng(1080, 2340, { r: 30, g: 40, b: 50 }); // 3 slices
    const f = new FormData();
    f.append('server', 'cn');
    f.append('provider', 'auto');
    f.append('images', new Blob([tallPng], { type: 'image/png' }), 'partial429.png');

    const res = await fetch(`${srvPartial.baseUrl}/api/recognize`, { method: 'POST', body: f });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.failedSlices, 0);
    assert.equal(msCalls, 1, 'only the 1 failed slice should be retried on backup provider');
    assert.deepEqual(data.providersUsed, ['zhipu', 'modelscope']);
    const ids = data.matched.map((m) => m.id);
    assert.ok(ids.includes('liter'));
    assert.ok(ids.includes('naga'));
    assert.ok(ids.includes('red-hood'));
  } finally {
    await srvPartial.close();
  }
});

test('HTTP API: POST /api/recognize 无 Key 返回 400 NO_API_KEY，非法文件类型拦截，401 脱敏与 504 响应体超时', async () => {
  const srvNoKey = await startTestServer({ env: {} });
  try {
    const pngBuf = await createSolidPng(800, 1200);
    const formNoKey = new FormData();
    formNoKey.append('server', 'cn');
    formNoKey.append('images', new Blob([pngBuf], { type: 'image/png' }), 'box.png');
    const resNoKey = await fetch(`${srvNoKey.baseUrl}/api/recognize`, { method: 'POST', body: formNoKey });
    assert.equal(resNoKey.status, 400);
    assert.equal((await resNoKey.json()).code, 'NO_API_KEY');

    const formBad = new FormData();
    formBad.append('server', 'cn');
    formBad.append('images', new Blob(['plain text'], { type: 'text/plain' }), 'a.txt');
    const resBad = await fetch(`${srvNoKey.baseUrl}/api/recognize`, {
      method: 'POST',
      headers: { 'x-custom-api-key': 'secret-key-no-leak' },
      body: formBad,
    });
    assert.equal(resBad.status, 400);
    const badData = await resBad.json();
    assert.equal(badData.code, 'INVALID_FILE_TYPE');
    assert.ok(!JSON.stringify(badData).includes('secret-key-no-leak'));
  } finally {
    await srvNoKey.close();
  }

  // 401 严格脱敏
  const srvAuth = await startTestServer({
    env: { ZHIPU_API_KEY: 'invalid-key' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { message: 'INTERNAL_SECRET_TRACE_XYZ' } }), { status: 401 }),
  });
  try {
    const img = await createSolidPng(800, 600);
    const f = new FormData();
    f.append('server', 'cn');
    f.append('images', new Blob([img], { type: 'image/png' }), 'ok.png');
    const res = await fetch(`${srvAuth.baseUrl}/api/recognize`, { method: 'POST', body: f });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.code, 'INVALID_API_KEY');
    assert.equal(data.message, 'API Key 无效或无权限，请检查 Key 配置。');
    assert.ok(!JSON.stringify(data).includes('INTERNAL_SECRET_TRACE_XYZ'));
  } finally {
    await srvAuth.close();
  }

  // 响应体卡死超时 -> 504
  const stalledBodyFetch = async (url, init) => ({
    ok: true,
    status: 200,
    text: () =>
      new Promise((resolve, reject) => {
        if (init.signal?.aborted) {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          return;
        }
        init.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('body read aborted'), { name: 'AbortError' }));
        });
      }),
  });
  const srvTimeout = await startTestServer({
    env: { ZHIPU_API_KEY: 'dummy-key' },
    fetchImpl: stalledBodyFetch,
    visionTimeoutMs: 60,
    visionRetryBaseMs: 5,
  });
  try {
    const img = await createSolidPng(800, 600);
    const f = new FormData();
    f.append('server', 'cn');
    f.append('images', new Blob([img], { type: 'image/png' }), 'stall.png');
    const res = await fetch(`${srvTimeout.baseUrl}/api/recognize`, { method: 'POST', body: f });
    assert.equal(res.status, 504);
    const data = await res.json();
    assert.equal(data.code, 'VISION_TIMEOUT');
    assert.match(data.message, /超时/);
  } finally {
    await srvTimeout.close();
  }
});

test('HTTP API: POST /api/squads 与 /api/ai-advice 透传 overrideIds、limitBreaks 与 interceptionBoss', async () => {
  const srv = await startTestServer({ env: {} });
  try {
    // 国服跨服补录 dorothy-goddess：带 overrideIds 时允许参战
    const sqRes = await fetch(`${srv.baseUrl}/api/squads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'cn',
        ownedIds: ['liter', 'dorothy-goddess', 'red-hood', 'scarlet-black-shadow', 'alice'],
        overrideIds: ['dorothy-goddess'],
        treasureIds: [],
        interceptionBoss: 'kraken',
        limitBreaks: { 'scarlet-black-shadow': 10 },
      }),
    });
    assert.equal(sqRes.status, 200);
    const sqData = await sqRes.json();
    assert.equal(sqData.ok, true);
    assert.equal(sqData.modes.interception.bossMeta?.id, 'kraken');
    assert.ok(
      sqData.modes.campaign.teams[0].members.some((m) => m.id === 'dorothy-goddess'),
      'overrideIds should allow cross-server nikke in /api/squads',
    );

    // /api/ai-advice 透传 overrideIds + interceptionBoss + 参数错误返回 400
    const badRes = await fetch(`${srv.baseUrl}/api/ai-advice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ server: 'cn', ownedIds: DEMO_BOXES.cn, overrideIds: 'not-array' }),
    });
    assert.equal(badRes.status, 400);
    assert.equal((await badRes.json()).code, 'INVALID_PARAMS');

    const advRes = await fetch(`${srv.baseUrl}/api/ai-advice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'cn',
        ownedIds: ['liter', 'dorothy-goddess', 'red-hood', 'scarlet-black-shadow', 'alice'],
        overrideIds: ['dorothy-goddess'],
        limitBreaks: { 'scarlet-black-shadow': 10 },
        focusMode: 'interception',
        interceptionBoss: 'kraken',
        question: '克拉肯怎么配队？',
      }),
    });
    assert.equal(advRes.status, 200);
    const advData = await advRes.json();
    assert.equal(advData.ok, true);
    assert.equal(advData.mode, 'rule-fallback');
    assert.match(advData.adviceMarkdown, /克拉肯/);
    assert.match(advData.adviceMarkdown, /桃乐丝：女神/);
  } finally {
    await srv.close();
  }
});

test('HTTP API: 内存限流中间件超限时返回 429 RATE_LIMITED，且带容量上限保护', async () => {
  const srv = await startTestServer({ env: {}, rateLimitMax: 2, rateLimitMaxEntries: 2 });
  try {
    const payload = JSON.stringify({ server: 'cn', ownedIds: [] });
    const reqInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    };
    const r1 = await fetch(`${srv.baseUrl}/api/ai-advice`, reqInit);
    const r2 = await fetch(`${srv.baseUrl}/api/ai-advice`, reqInit);
    const r3 = await fetch(`${srv.baseUrl}/api/ai-advice`, reqInit);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.equal((await r3.json()).code, 'RATE_LIMITED');
  } finally {
    await srv.close();
  }
});

test('HTTP API: /api/recognize 单次放宽至最多 12 张、默认限流放宽至 45/分、/assets 强缓存与 manifest no-cache', async () => {
  const tmpAssets = fs.mkdtempSync(path.join(os.tmpdir(), 'nikke-assets-test-'));
  try {
    fs.mkdirSync(path.join(tmpAssets, 'nikkes'), { recursive: true });
    fs.writeFileSync(path.join(tmpAssets, 'nikkes', 'liter.webp'), Buffer.from('RIFF0000WEBP'));
    fs.writeFileSync(
      path.join(tmpAssets, 'asset-manifest.json'),
      JSON.stringify({ generatedAt: '2026-12-28', nikkes: { liter: '/assets/nikkes/liter.webp' } }),
    );

    const mockFetch = async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '丽塔' }]) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const srv = await startTestServer({
      env: { ZHIPU_API_KEY: 'batch-12-key' },
      fetchImpl: mockFetch,
      assetsDir: tmpAssets,
    });

    try {
      // 1. /assets 静态图强缓存 7d immutable，asset-manifest.json 为 no-cache
      const imgRes = await fetch(`${srv.baseUrl}/assets/nikkes/liter.webp`);
      assert.equal(imgRes.status, 200);
      const imgCache = imgRes.headers.get('cache-control') || '';
      assert.match(imgCache, /max-age=604800/);
      assert.match(imgCache, /immutable/);

      const manifestRes = await fetch(`${srv.baseUrl}/assets/asset-manifest.json`);
      assert.equal(manifestRes.status, 200);
      assert.equal(manifestRes.headers.get('cache-control'), 'no-cache');

      // 2. 单次上传 8 张图片（超过旧 6 张上限，在 12 张内）正常通过
      const png8 = await createSolidPng(400, 300, { r: 12, g: 34, b: 56 });
      const f8 = new FormData();
      f8.append('server', 'cn');
      for (let i = 0; i < 8; i += 1) {
        f8.append('images', new Blob([png8], { type: 'image/png' }), `img-${i}.png`);
      }
      const res8 = await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f8 });
      assert.equal(res8.status, 200);
      const d8 = await res8.json();
      assert.equal(d8.ok, true);
      assert.equal(d8.imageCount, 8);

      // 3. 单次上传 13 张图片 -> 400 TOO_MANY_FILES（提示 12 张）
      const f13 = new FormData();
      f13.append('server', 'cn');
      for (let i = 0; i < 13; i += 1) {
        f13.append('images', new Blob([png8], { type: 'image/png' }), `over-${i}.png`);
      }
      const res13 = await fetch(`${srv.baseUrl}/api/recognize`, { method: 'POST', body: f13 });
      assert.equal(res13.status, 400);
      const d13 = await res13.json();
      assert.equal(d13.code, 'TOO_MANY_FILES');
      assert.match(d13.message, /12/);

      // 4. 默认限流放宽至 45/分（连续 22 次不触发 429）
      for (let i = 0; i < 22; i += 1) {
        const r = await fetch(`${srv.baseUrl}/api/ai-advice`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ server: 'cn', ownedIds: [] }),
        });
        assert.equal(r.status, 200, `request #${i + 1} should not be rate limited under 45/min`);
      }
    } finally {
      await srv.close();
    }
  } finally {
    fs.rmSync(tmpAssets, { recursive: true, force: true });
  }
});

test('HTTP API: [{}] 非空全无效数组判失败不缓存，混合模型/通道补救跳过共享缓存，前置准入拦截 413 与 503', async () => {
  // 1. extractNikkeJsonDetailed 直接校验 [{}] -> parseValid: false
  const invalidArr = extractNikkeJsonDetailed('[{}]');
  assert.equal(invalidArr.parseValid, false);
  assert.deepEqual(invalidArr.items, []);

  // 2. HTTP /api/recognize 遇到 [{}] 返回 502 VISION_INVALID_RESPONSE 且绝不写入缓存
  let invalidStep = 0;
  const srvInvalidArr = await startTestServer({
    env: { ZHIPU_API_KEY: 'key-invalid-arr' },
    fetchImpl: async () => {
      invalidStep += 1;
      const content = invalidStep === 1 ? '[{}]' : JSON.stringify([{ rawName: '丽塔' }]);
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  try {
    const img = await createSolidPng(800, 600, { r: 77, g: 88, b: 99 });
    const f1 = new FormData();
    f1.append('server', 'cn');
    f1.append('images', new Blob([img], { type: 'image/png' }), 'bad-arr.png');
    const r1 = await fetch(`${srvInvalidArr.baseUrl}/api/recognize`, { method: 'POST', body: f1 });
    assert.equal(r1.status, 502);
    assert.equal((await r1.json()).code, 'VISION_INVALID_RESPONSE');

    const f2 = new FormData();
    f2.append('server', 'cn');
    f2.append('images', new Blob([img], { type: 'image/png' }), 'bad-arr.png');
    const r2 = await fetch(`${srvInvalidArr.baseUrl}/api/recognize`, { method: 'POST', body: f2 });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.cacheHits, 0);
    assert.ok(d2.matched.some((m) => m.id === 'liter'));
  } finally {
    await srvInvalidArr.close();
  }

  // 3. 单图切片涉及混合模型（片 0 glm-4.6v-flash 成功，片 1 回退 glm-4v-flash 成功）-> 跳过共享缓存
  let mixedCalls = 0;
  const srvMixed = await startTestServer({
    env: { ZHIPU_API_KEY: 'key-mixed-model', VISION_CONCURRENCY: '1', ZHIPU_CONCURRENCY: '1' },
    fetchImpl: async (url, init) => {
      mixedCalls += 1;
      const parsed = JSON.parse(init.body);
      // 仅对第 2 次请求（片 1 的 glm-4.6v-flash）返回 400 触发回退 glm-4v-flash
      if (mixedCalls === 2 && parsed.model === 'glm-4.6v-flash') {
        return new Response(JSON.stringify({ error: { message: 'model unsupported for slice' } }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '小红帽' }]) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
    visionRetryBaseMs: 5,
  });
  try {
    const tall = await createSolidPng(1080, 2340, { r: 22, g: 33, b: 44 });
    const fA = new FormData();
    fA.append('server', 'cn');
    fA.append('accuracy', 'high');
    fA.append('images', new Blob([tall], { type: 'image/png' }), 'mixed.png');
    const rA = await (await fetch(`${srvMixed.baseUrl}/api/recognize`, { method: 'POST', body: fA })).json();
    assert.equal(rA.ok, true);
    assert.equal(rA.failedSlices, 0);

    // 再次传同一张图 -> 因前一次属于混合模型补救未写共享缓存，应 cacheHits === 0
    const callsBeforeB = mixedCalls;
    const fB = new FormData();
    fB.append('server', 'cn');
    fB.append('accuracy', 'high');
    fB.append('images', new Blob([tall], { type: 'image/png' }), 'mixed.png');
    const rB = await (await fetch(`${srvMixed.baseUrl}/api/recognize`, { method: 'POST', body: fB })).json();
    assert.equal(rB.ok, true);
    assert.equal(rB.cacheHits, 0);
    assert.ok(mixedCalls > callsBeforeB);
  } finally {
    await srvMixed.close();
  }

  // 4. Multer 前置准入控制：超大 Content-Length 返回 413，超载排队返回 503 且结束后可靠释放名额
  let releaseFirst;
  const holdPromise = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let enteredUpstream = false;

  const srvGate = await startTestServer({
    env: { ZHIPU_API_KEY: 'gate-key' },
    maxInflightUploads: 1,
    maxUploadQueue: 0,
    maxUploadBodyBytes: 2048,
    fetchImpl: async () => {
      enteredUpstream = true;
      await holdPromise;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify([{ rawName: '丽塔' }]) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  try {
    // 4a. 超大请求体在进入 Multer 前即被拦截返回 413
    const bigRes = await fetch(`${srvGate.baseUrl}/api/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: Buffer.alloc(3000, 1),
    });
    assert.equal(bigRes.status, 413);
    assert.equal((await bigRes.json()).code, 'PAYLOAD_TOO_LARGE');

    // 4b. 并发超载立即返回 503 SERVER_BUSY
    const smallPng = await createSolidPng(100, 100, { r: 5, g: 5, b: 5 });
    const mkForm = () => {
      const f = new FormData();
      f.append('server', 'cn');
      f.append('images', new Blob([smallPng], { type: 'image/png' }), 's.png');
      return f;
    };

    const req1Promise = fetch(`${srvGate.baseUrl}/api/recognize`, { method: 'POST', body: mkForm() });
    // 等待 req1 进入上游确保占住 inflight 槽位
    for (let i = 0; i < 40 && !enteredUpstream; i += 1) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.equal(enteredUpstream, true);

    const req2Res = await fetch(`${srvGate.baseUrl}/api/recognize`, { method: 'POST', body: mkForm() });
    assert.equal(req2Res.status, 503);
    assert.equal((await req2Res.json()).code, 'SERVER_BUSY');

    // 放行 req1 后槽位正确释放，req3 可正常返回 200
    releaseFirst();
    const req1Res = await req1Promise;
    assert.equal(req1Res.status, 200);

    const req3Res = await fetch(`${srvGate.baseUrl}/api/recognize`, { method: 'POST', body: mkForm() });
    assert.equal(req3Res.status, 200);
  } finally {
    releaseFirst();
    await srvGate.close();
  }
});
