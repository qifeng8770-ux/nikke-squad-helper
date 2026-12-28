import test from 'node:test';
import assert from 'node:assert/strict';

import {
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
  getNikkeShortName,
  getEffectiveScores,
  mergeRosterPatch
} from '../shared/nikke-roster.js';
import { normalizeName, matchNikkeNames } from '../shared/name-matcher.js';
import {
  INTERCEPTION_BOSSES,
  META_TEMPLATES,
  SYNERGY_PACKS,
  validateSquadBurst,
  estimatePvpSpeed,
  buildAllModeSquads
} from '../shared/squad-engine.js';
import {
  EVENTS_UPDATED_AT,
  EVENTS_FEED,
  getEventsFeedForServer,
  mergeEventsOverlay
} from '../shared/events-feed.js';
import { mergeRosterPatchFilePayload, mergeWithPreviousSnapshot } from '../scripts/sync-live-feeds.mjs';

// ==================== 1. 角色库字段与双服完整性 ====================
test('角色库包含 >= 96 名 SSR、2026 国服实装进度与新角色字段完整合法', () => {
  assert.ok(NIKKE_ROSTER.length >= 96, `期望 >= 96 名 SSR，实际 ${NIKKE_ROSTER.length}`);
  assert.deepEqual(Object.keys(SERVERS), ['cn', 'global']);
  assert.deepEqual(ELEMENTS, ['fire', 'water', 'wind', 'electric', 'iron']);
  assert.deepEqual(MANUFACTURERS, ['elysion', 'missilis', 'tetra', 'pilgrim', 'abnormal']);
  assert.equal(Object.keys(ELEMENT_META).length, 5);
  assert.equal(Object.keys(MANUFACTURER_META).length, 5);
  assert.equal(Object.keys(WEAPON_META).length, 6);

  const ids = new Set();
  for (const n of NIKKE_ROSTER) {
    assert.ok(!ids.has(n.id), `重复角色 ID: ${n.id}`);
    ids.add(n.id);
    assert.ok(n.nameCn && n.nameGlobal, `${n.id} 缺少中英文名`);
    assert.ok(Array.isArray(n.aliases), `${n.id} aliases 需为数组`);
    assert.ok([1, 2, 3, 'all', '1or3'].includes(n.burst), `${n.id} burst 非法`);
    assert.ok([20, 40, 60].includes(n.burstCd), `${n.id} burstCd 非法`);
    assert.ok(WEAPON_META[n.weapon], `${n.id} weapon 非法`);
    assert.ok(ELEMENT_META[n.element], `${n.id} element 非法`);
    assert.ok(MANUFACTURER_META[n.manufacturer], `${n.id} manufacturer 非法`);
    assert.ok(Array.isArray(n.servers) && n.servers.length > 0, `${n.id} servers 不能为空`);
    assert.equal(typeof n.hasTreasure, 'boolean');
    assert.equal(typeof n.pvpCharge, 'number');
    assert.ok(n.buildHint && n.buildHint.skills && Array.isArray(n.buildHint.olLines) && n.buildHint.cube);
    for (const k of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
      assert.ok(typeof n.scores[k] === 'number' && n.scores[k] >= 0 && n.scores[k] <= 100);
    }
  }

  // 关键修正核实：浪漫女仆马斯特 burstCd = 40，新增莫莉 mori，国服 2026 实测角色已入 cn
  assert.equal(getNikkeById('mast-romantic-maid').burstCd, 40);
  const mori = getNikkeById('mori');
  assert.ok(mori && mori.manufacturer === 'missilis' && mori.element === 'wind' && mori.weapon === 'AR' && mori.burst === 2 && mori.burstCd === 20);
  assert.ok(mori.servers.includes('cn') && mori.servers.includes('global'));

  const cnConfirmed2026 = [
    'cinderella', 'little-mermaid', 'nayuta', 'grave', 'rapi-red-hood',
    'sakura-bloom-in-summer', 'rosanna-chic-ocean', 'quency-escape-queen', 'trony', 'mana',
    'mast-romantic-maid', 'anchor-innocent-maid', 'soda-twinkling-bunny', 'alice-wonderland-bunny',
    'rouge', 'maiden-ice-rose', 'phantom', 'zwei', 'ein', 'flora',
    'guillotine-winter-slayer', 'milk-blooming-bunny', 'ade-agent-bunny'
  ];
  for (const id of cnConfirmed2026) {
    const n = getNikkeById(id);
    assert.ok(n, `缺少角色 ${id}`);
    assert.ok(n.servers.includes('cn'), `${id} 应已列入国服 servers`);
  }

  // 新增国际服 2026 年底/2027 新年角色存在
  assert.ok(getNikkeById('dorothy-goddess'));
  assert.ok(getNikkeById('snow-white-heavy-arms'));
  assert.ok(getNikkeById('quiry-blind-rudolph'));

  // 双服示例 Box 各 28~34 名且严格归属本服
  for (const srv of ['cn', 'global']) {
    const box = DEMO_BOXES[srv];
    assert.ok(box.length >= 28 && box.length <= 34, `${srv} 示例 Box 数量 ${box.length} 不在 28~34`);
    assert.equal(new Set(box).size, box.length, `${srv} 示例 Box 不得有重复 ID`);
    for (const id of box) {
      const nikke = getNikkeById(id);
      assert.ok(nikke, `${srv} 示例 Box 角色 ${id} 不存在`);
      assert.ok(nikke.servers.includes(srv), `${srv} 示例 Box 包含非本服角色 ${id}`);
    }
  }

  const cnRoster = getRosterForServer('cn');
  const globalRoster = getRosterForServer('global');
  assert.ok(cnRoster.length >= 100, '国服已实装角色数应反映 2026 真实进度');
  assert.ok(globalRoster.length > cnRoster.length, '国际服角色数应多于国服');
  assert.ok(SYNERGY_PACKS.length >= 12);
});

// ==================== 2. 模糊匹配、截断别名、SR/通用词/残缺异格防误判 ====================
test('模糊匹配支持截断别名与繁简容错，严禁 SR/通用词/残缺异格误判，并输出 crossServerMatches', () => {
  assert.equal(normalizeName('紅蓮：暗影 Lv.200 +3'), '红莲暗影');
  assert.equal(normalizeName('Scarlet: Black Shadow'), 'scarletblackshadow');
  assert.equal(normalizeName('拉毗：小紅帽 SSR'), '拉毗小红帽');

  // 真机国服截断名 & 别名命中测试
  const cnTruncRes = matchNikkeNames(
    [
      '天真的女仆',
      '浪漫的女仆',
      '浪漫的少女',
      '闪亮兔女',
      '娜·高雅海',
      '樱花',
      '莫莉',
      '红莲',
      '红莲：暗影',
      '白雪公主',
      '白雪公主：纯真年代',
      '小红帽',
      '拉毗：小红帽',
      '帽毗', // 与 拉毗：小红帽 重复去重
      'Modenia'
    ],
    'cn'
  );
  const cnMatchedIds = new Set(cnTruncRes.matched.map((x) => x.id));
  assert.ok(cnMatchedIds.has('anchor-innocent-maid'), '天真的女仆应命中安克：纯真女仆');
  assert.ok(cnMatchedIds.has('mast-romantic-maid'), '浪漫的女仆/少女应命中马斯特：浪漫女仆');
  assert.ok(cnMatchedIds.has('soda-twinkling-bunny'), '闪亮兔女应命中索达：闪亮兔女郎');
  assert.ok(cnMatchedIds.has('rosanna-chic-ocean'), '娜·高雅海应命中罗珊娜：高雅海洋');
  assert.ok(cnMatchedIds.has('sakura'), '樱花应命中本体樱花');
  assert.ok(cnMatchedIds.has('mori'), '莫莉应命中 mori');
  assert.ok(cnMatchedIds.has('scarlet') && cnMatchedIds.has('scarlet-black-shadow'));
  assert.ok(cnMatchedIds.has('snow-white') && cnMatchedIds.has('snow-white-innocent-days'));
  assert.ok(cnMatchedIds.has('red-hood') && cnMatchedIds.has('rapi-red-hood'));
  assert.ok(cnMatchedIds.has('modernia'));
  assert.ok(cnTruncRes.duplicatesRemoved >= 2);

  // 反例：普通 SR 基础名、纯类别通用词、残缺异格绝不能误匹配入库
  const guardRes = matchNikkeNames(
    [
      '拉毗', 'SR 拉毗', '阿妮斯', 'SR阿妮斯', '尼恩', '米哈拉', 'Rapi', 'Anis',
      '女仆', '泳装', '夏日', '冬日', '兔女郎', '圣诞', '白',
      '红莲暗', '红莲影', '海伦海', '梅里海',
      '完全乱码XYZ999'
    ],
    'global'
  );
  assert.equal(
    guardRes.matched.length,
    0,
    `SR 基础名/纯通用词/残缺异格均不得误命中 SSR，实际命中: ${JSON.stringify(guardRes.matched)}`
  );
  assert.ok(guardRes.unmatched.includes('拉毗'));
  assert.ok(guardRes.unmatched.includes('阿妮斯'));
  assert.ok(guardRes.unmatched.includes('女仆'));
  assert.ok(guardRes.unmatched.includes('红莲暗'));
  assert.ok(guardRes.unmatched.includes('红莲影'));
  assert.ok(guardRes.unmatched.includes('海伦海'));
  assert.ok(guardRes.unmatched.includes('梅里海'));

  // 国服跨服结构化输出 crossServerMatches + 兼容 crossServerIgnored
  const crossRes = matchNikkeNames(
    [{ rawName: '皇冠', level: 220 }, { rawName: 'Crown', level: 240 }, '桃乐丝：女神', '丽塔'],
    'cn'
  );
  assert.deepEqual(crossRes.matched.map((x) => x.id), ['liter']);
  assert.ok(crossRes.crossServerIgnored.some((s) => s.includes('皇冠')));
  assert.ok(crossRes.crossServerIgnored.some((s) => s.includes('桃乐丝：女神')));
  assert.equal(crossRes.crossServerMatches.length, 2);
  assert.deepEqual(
    crossRes.crossServerMatches.map((x) => x.id),
    ['crown', 'dorothy-goddess']
  );
  assert.equal(crossRes.crossServerMatches[0].rawName, '皇冠');
  assert.equal(crossRes.duplicatesRemoved, 1);
});

// ==================== 3. 布兰儿 777 减 CD（诺亚尔/露姬）与单挂反例拦截 ====================
test('布兰儿搭档诺亚尔或露姬均可降为 20s 不断档，单挂布兰儿触发 60s CD 反例拦截', () => {
  const withNoir = validateSquadBurst(['liter', 'blanc', 'noir', 'modernia', 'scarlet']);
  assert.equal(withNoir.valid, true);
  assert.equal(withNoir.sustainType, 'continuous');
  assert.equal(withNoir.cycleSeconds, 20);
  assert.equal(withNoir.issues.length, 0);

  const withRouge = validateSquadBurst(['rouge', 'blanc', 'cinderella', 'modernia', 'alice']);
  assert.equal(withRouge.valid, true, '露姬（777 部队）同队时布兰儿 CD 应降为 20s');
  assert.equal(withRouge.sustainType, 'continuous');
  assert.equal(withRouge.cycleSeconds, 20);
  assert.equal(withRouge.issues.length, 0);

  // 反例：单挂布兰儿既无诺亚尔也无露姬
  const soloBlanc = validateSquadBurst(['liter', 'blanc', 'modernia', 'scarlet', 'alice']);
  assert.equal(soloBlanc.valid, false);
  assert.equal(soloBlanc.sustainType, 'invalid');
  assert.equal(soloBlanc.cycleSeconds, 60);
  assert.ok(soloBlanc.issues.some((msg) => msg.includes('布兰儿') && msg.includes('60s')));

  // 浪漫女仆马斯特修正为 40s B2：单挂 40s 断档，搭档纯真女仆安克构成 20s 不断档
  const soloMaidMast = validateSquadBurst(['liter', 'mast-romantic-maid', 'modernia', 'scarlet', 'alice']);
  assert.equal(soloMaidMast.valid, false, '40s 马斯特：浪漫女仆单独做 B2 应判为断档');
  assert.equal(soloMaidMast.cycleSeconds, 40);

  const maidDuo = validateSquadBurst(['liter', 'mast-romantic-maid', 'anchor-innocent-maid', 'modernia', 'alice']);
  assert.equal(maidDuo.valid, true, '双女仆（双 40s B2）应构成 20s 不断档循环');
  assert.equal(maidDuo.sustainType, 'continuous');
  assert.equal(maidDuo.cycleSeconds, 20);
});

// ==================== 4. 蒂亚 2-1-2 校验 + PVP 强制左置 + 双 40s B1 标记 ====================
test('蒂亚 2-1-2 校验、PVP 强制左置与双 40s B1 均标为 B1', () => {
  const validJK = validateSquadBurst(['tia', 'liter', 'naga', 'red-hood', 'modernia']);
  assert.equal(validJK.valid, true);
  assert.equal(validJK.sustainType, 'continuous');
  assert.equal(validJK.pattern, '2-1-2');
  assert.equal(validJK.cycleSeconds, 20);

  const soloTia = validateSquadBurst(['tia', 'naga', 'modernia', 'scarlet', 'alice']);
  assert.equal(soloTia.valid, false);
  assert.equal(soloTia.sustainType, 'invalid');
  assert.ok(soloTia.issues.some((msg) => msg.includes('蒂亚') && msg.includes('2-1-2')));

  // PVP 中包含蒂亚与另一名推进型 B1（如豺狼）时，蒂亚必须严格位于推进型 B1 左侧
  const pvpWithTia = buildAllModeSquads({
    ownedIds: ['tia', 'jackal', 'naga', 'scarlet', 'anis-sparkling-summer'],
    server: 'cn'
  });
  const pvpMembers = pvpWithTia.modes.pvp.rookieTeam.members;
  const tiaIdx = pvpMembers.findIndex((m) => m.id === 'tia');
  const jackalIdx = pvpMembers.findIndex((m) => m.id === 'jackal');
  assert.ok(tiaIdx !== -1 && jackalIdx !== -1);
  assert.ok(tiaIdx < jackalIdx, `PVP 中蒂亚(${tiaIdx})必须排在推进型 B1 豺狼(${jackalIdx})左侧`);

  // 双 40s B1（诺伊斯 + 艾玛）轮换时，两名 B1 的 burstRole 均标为 'B1'
  const dual40B1 = buildAllModeSquads({
    ownedIds: ['noise', 'emma', 'naga', 'modernia', 'alice'],
    server: 'cn'
  });
  const campMembers = dual40B1.modes.campaign.teams[0].members;
  const noiseMember = campMembers.find((m) => m.id === 'noise');
  const emmaMember = campMembers.find((m) => m.id === 'emma');
  assert.equal(dual40B1.modes.campaign.teams[0].valid, true);
  assert.equal(noiseMember.burstRole, 'B1');
  assert.equal(emmaMember.burstRole, 'B1');
});

// ==================== 5. 拉毗：小红帽（1or3）与小红帽有限短轴（short-burst） ====================
test('拉毗：小红帽遇 40s B1（诺伊斯）固定打 B3 不误判不断档；小红帽独撑 B1/B2 标为 short-burst', () => {
  // 反例：诺伊斯（40s B1）+ 拉毗：小红帽 -> 拉毗固定为 B3，整队 B1 为 40s 断档（绝不能误判 20s valid）
  const noiseAndRapi = validateSquadBurst(['noise', 'crown', 'rapi-red-hood', 'modernia', 'alice']);
  assert.equal(noiseAndRapi.valid, false, '诺伊斯(40s B1) + 拉毗：小红帽不应误判为 20s 不断档');
  assert.equal(noiseAndRapi.sustainType, 'invalid');
  assert.ok(noiseAndRapi.burstSlots.b3.includes('rapi-red-hood'), '存在常规推进型 B1 诺伊斯时拉毗应固定为 B3');
  assert.ok(!noiseAndRapi.burstSlots.b1.includes('rapi-red-hood'));

  // 无其他常规推进型 B1（含仅搭蒂亚重进 B1 或搭小红帽全阶）-> 拉毗顶替 20s B1
  const rapiSoloB1 = validateSquadBurst(['rapi-red-hood', 'crown', 'modernia', 'scarlet-black-shadow', 'alice']);
  assert.equal(rapiSoloB1.valid, true);
  assert.equal(rapiSoloB1.sustainType, 'continuous');
  assert.equal(rapiSoloB1.cycleSeconds, 20);
  assert.ok(rapiSoloB1.burstSlots.b1.includes('rapi-red-hood'));

  const tiaAndRapi = validateSquadBurst(['tia', 'rapi-red-hood', 'naga', 'modernia', 'alice']);
  assert.equal(tiaAndRapi.valid, true);
  assert.equal(tiaAndRapi.sustainType, 'continuous');
  assert.equal(tiaAndRapi.pattern, '2-1-2');
  assert.ok(tiaAndRapi.burstSlots.b1.includes('rapi-red-hood'));

  // 小红帽独撑唯一 B1 / 唯一 B2 -> 标为 short-burst（有限短轴）
  const rhSoloB1 = validateSquadBurst(['red-hood', 'crown', 'modernia', 'scarlet', 'alice']);
  assert.equal(rhSoloB1.valid, true);
  assert.equal(rhSoloB1.sustainType, 'short-burst');
  assert.equal(rhSoloB1.cycleSeconds, 40);
  assert.ok(rhSoloB1.burstSlots.b1.includes('red-hood'));

  const rhSoloB2 = validateSquadBurst(['liter', 'red-hood', 'modernia', 'scarlet', 'alice']);
  assert.equal(rhSoloB2.valid, true);
  assert.equal(rhSoloB2.sustainType, 'short-burst');
  assert.equal(rhSoloB2.cycleSeconds, 40);
  assert.ok(rhSoloB2.burstSlots.b2.includes('red-hood'));
});

// ==================== 6. 多队互斥 + 稀缺 B2/B1 跨队保护 + 拦截战弱点口径 ====================
test('15 人紧缺 Box 联盟 3 刀绝不因皇冠+娜迦导致末队缺 B2；拦截战弱点口径直接加权同属性', () => {
  // 恰好 3 名 B1、3 名 B2（含皇冠+娜迦）、9 名 B3 的 15 人紧缺 Box
  const tight15 = [
    'liter', 'd-killer-wife', 'dorothy',
    'crown', 'naga', 'centi',
    'red-hood', 'scarlet-black-shadow', 'modernia', 'scarlet', 'alice', 'maxwell', 'cinderella', 'ein', 'laplace'
  ];
  const unionTight = buildAllModeSquads({ ownedIds: tight15, server: 'global' });
  const teams = unionTight.modes.unionRaid.teams;
  assert.equal(teams.length, 3);
  assert.equal(unionTight.modes.unionRaid.sharedConflictCount, 0);
  for (const t of teams) {
    assert.equal(t.valid, true, `紧缺 15 人 Box 联盟每一刀都应合法不断档，${t.name} 失败: ${t.warnings.join('|')}`);
    assert.equal(t.sustainType, 'continuous');
  }

  // 拦截战弱点口径统一：选 bossElement='fire'（燃烧弱点）直接给火属性输出加权，文案不再反转为水冷
  const fireWeakBox = ['liter', 'naga', 'modernia', 'alice', 'asuka', 'ludmilla-winter-owner', 'quency-escape-queen'];
  const fireRes = buildAllModeSquads({
    ownedIds: fireWeakBox,
    server: 'global',
    bossElement: 'fire'
  });
  assert.equal(fireRes.modes.interception.bossElement, 'fire');
  assert.ok(fireRes.modes.interception.subtitle.includes('优先选用燃烧属性输出'));
  const fireTeamMembers = fireRes.modes.interception.teams[0].members.map((m) => getNikkeById(m.id));
  const fireCount = fireTeamMembers.filter((n) => n.element === 'fire').length;
  assert.ok(fireCount >= 3, `选择燃烧弱点应优先编入燃烧输出，实际仅 ${fireCount} 名火属性`);
});

// ==================== 7. 示例 Box 全模式互斥 + 珍藏品诊断与手操提示对齐 ====================
test('双服示例 Box 多队 0 冲突；未开珍藏品海伦不宣称立即激活，诺亚尔/海伦打 B3 时提示对齐', () => {
  for (const srv of ['cn', 'global']) {
    const res = buildAllModeSquads({
      ownedIds: DEMO_BOXES[srv],
      server: srv,
      treasureIds: ['helm', 'laplace']
    });
    assert.equal(res.modes.soloRaid.teams.length, 5);
    assert.equal(res.modes.soloRaid.sharedConflictCount, 0);
    assert.equal(res.modes.unionRaid.teams.length, 3);
    assert.equal(res.modes.unionRaid.sharedConflictCount, 0);
    assert.equal(res.modes.pvp.spTeams.length, 3);
    assert.equal(res.modes.pvp.sharedConflictCount, 0);
  }

  // 未开珍藏品海伦 + 缺皇冠：缺卡诊断不得宣称“立即可激活”
  const noTreasureDiag = buildAllModeSquads({
    ownedIds: ['helm', 'liter', 'naga', 'modernia', 'alice'],
    server: 'global',
    treasureIds: []
  });
  const crownHint = noTreasureDiag.diagnosis.missingKeyTargets.find((x) => x.id === 'crown');
  assert.ok(crownHint, '拥有海伦且缺皇冠时应推荐皇冠');
  assert.ok(!crownHint.reason.includes('立即可激活'), `海伦未开珍藏品时不得宣称立即可激活，实际: ${crownHint.reason}`);
  assert.ok(crownHint.reason.includes('珍藏品'));

  // 诺亚尔在 2-B3 队（如 1-2-2）承担 B3 时，手操提示不得叫她坐 5 号位轴外
  const noirActiveB3 = buildAllModeSquads({
    ownedIds: ['liter', 'blanc', 'naga', 'noir', 'modernia'],
    server: 'cn'
  });
  const team = noirActiveB3.modes.campaign.teams[0];
  const noirSlot = team.members.find((m) => m.id === 'noir');
  assert.equal(noirSlot.burstRole, 'B3');
  assert.ok(!team.manualTip.includes('轴外位'), `诺亚尔承担 B3 时提示不应称其坐轴外位，实际: ${team.manualTip}`);

  // 珍藏海伦在 2-B3 队承担 B3 时，手操提示不得叫她坐轴外位
  const helmActiveB3 = buildAllModeSquads({
    ownedIds: ['liter', 'crown', 'naga', 'helm', 'modernia'],
    server: 'global',
    treasureIds: ['helm']
  });
  const hTeam = helmActiveB3.modes.campaign.teams[0];
  const hSlot = hTeam.members.find((m) => m.id === 'helm');
  assert.equal(hSlot.burstRole, 'B3');
  assert.ok(!hTeam.manualTip.includes('坐 5 号轴外位') && !hTeam.manualTip.includes('号轴外位'));
});

// ==================== 8. 双服隔离、零角色边界与版本情报 events-feed ====================
test('双服隔离、零角色边界安全降级及双服版本情报 events-feed 契约完整', () => {
  // 国服过滤仅国际服角色（crown / asuka）
  const cnFiltered = buildAllModeSquads({
    ownedIds: ['crown', 'asuka', 'liter', 'naga', 'red-hood', 'modernia', 'alice'],
    server: 'cn'
  });
  assert.equal(cnFiltered.ownedCount, 5);
  assert.ok(cnFiltered.diagnosis.missingKeyTargets.every((t) => getNikkeById(t.id).servers.includes('cn')));

  // 空 Box / 极少角色不崩溃
  const emptyRes = buildAllModeSquads({ ownedIds: [], server: 'cn' });
  assert.equal(emptyRes.ownedCount, 0);
  assert.equal(emptyRes.modes.pvp.rookieTeam, null);
  assert.equal(emptyRes.modes.tower.towers.pilgrim.sustainType, 'invalid');
  assert.ok(emptyRes.diagnosis.missingKeyTargets.length > 0);

  // PVP 速度估算
  const fastPvp = estimatePvpSpeed(['scarlet', 'noah', 'anis-sparkling-summer', 'centi', 'jackal']);
  const slowPvp = estimatePvpSpeed(['liter', 'diesel', 'modernia', 'guillotine', 'neon-blue-ocean']);
  assert.ok(['2RL', '2.5RL'].includes(fastPvp.rlText));
  assert.ok(['3.5RL', '4RL+'].includes(slowPvp.rlText));

  // 版本情报 events-feed 双服契约校验
  assert.equal(EVENTS_UPDATED_AT, '2026-12-28');
  assert.ok(EVENTS_FEED.cn && EVENTS_FEED.global);

  const cnFeed = getEventsFeedForServer('cn');
  assert.equal(cnFeed.server, 'cn');
  assert.equal(cnFeed.updatedAt, '2026-12-28');
  assert.ok(cnFeed.activities.some((a) => a.title.includes('冰龙传奇') && a.status === 'live'));
  assert.ok(cnFeed.activities.every((a) => typeof a.bannerImage === 'string' && a.bannerImage.startsWith('/assets/events/')));
  assert.ok(cnFeed.upcomingNikkes.some((n) => n.nameCn.includes('梅登：冰玫瑰') && n.rosterId === 'maiden-ice-rose'));
  assert.ok(cnFeed.upcomingNikkes.some((n) => n.nameCn.includes('吉萝婷：寒冬杀手') && n.rosterId === 'guillotine-winter-slayer'));
  assert.ok(cnFeed.upcomingNikkes.some((n) => n.nameCn.includes('米尔克：花漾兔女郎') && n.status === 'ending_soon' && n.rosterId === 'milk-blooming-bunny'));
  assert.ok(Array.isArray(cnFeed.giftCodes));

  const globalFeed = getEventsFeedForServer('global');
  assert.equal(globalFeed.server, 'global');
  assert.equal(globalFeed.updatedAt, '2026-12-28');
  assert.ok(globalFeed.activities.some((a) => a.title.includes("FAIRY TALE'S END")));
  assert.ok(globalFeed.activities.some((a) => a.title.includes('Step-Up')));
  assert.ok(globalFeed.activities.every((a) => typeof a.bannerImage === 'string' && a.bannerImage.startsWith('/assets/events/')));
  assert.ok(globalFeed.upcomingNikkes.some((n) => n.nameCn === '桃乐丝：女神' && n.pullAdvice === '必抽/金票推荐' && n.rosterId === 'dorothy-goddess'));
  assert.ok(globalFeed.upcomingNikkes.some((n) => n.nameCn === '白雪公主：重装武装' && n.status === 'rerun' && n.rosterId === 'snow-white-heavy-arms'));
  const codes = globalFeed.giftCodes.map((g) => g.code);
  for (const expected of ['DOROTHY2027GIFT', 'MATIS2027GIFT', 'EDEN2027GIFT', 'COUNTERS2027GIFT', 'GODDESS2027GIFT']) {
    assert.ok(codes.includes(expected), `国际服缺少直播礼包码 ${expected}`);
  }
});

// ==================== 9. 视觉多特征交叉锁人 & limitBreak/hasTreasure 规范化 ====================
test('视觉多特征交叉锁人精准消歧截断名与同名异格，无特征时仍严格拦截 SR/单字/类别词', () => {
  const crossRes = matchNikkeNames(
    [
      { rawName: '白', burst: 3, element: 'iron', limitBreak: 10, hasTreasure: false },
      { rawName: '白', burst: 2, element: 'wind', limitBreak: 3 },
      { rawName: '樱', burst: 1, element: 'fire', limitBreak: 0 },
      { rawName: '樱', burst: 3, element: 'wind', limitBreak: 2 },
      { rawName: '红莲', burst: 3, element: 'wind', limitBreak: 7 },
      { rawName: '红莲', burst: 3, element: 'electric', limitBreak: 3 },
      { rawName: '红莲暗', burst: 3, element: 'wind', limitBreak: 10 }, // 与上方黑莲去重并保留更高 limitBreak=10
      { rawName: '海伦', burst: 3, element: 'water', limitBreak: 12, hasTreasure: true } // 超过 10 自动截断为 10
    ],
    'cn'
  );

  const byId = new Map(crossRes.matched.map((x) => [x.id, x]));
  assert.ok(byId.has('snow-white'), '{白, B3, iron} 应锁定 snow-white');
  assert.ok(byId.has('blanc'), '{白, B2, wind} 应锁定 blanc');
  assert.ok(byId.has('sakura'), '{樱, B1, fire} 应锁定 sakura');
  assert.ok(byId.has('sakura-bloom-in-summer'), '{樱, B3, wind} 应锁定 sakura-bloom-in-summer');
  assert.ok(byId.has('scarlet-black-shadow'), '{红莲, B3, wind} 应锁定 scarlet-black-shadow');
  assert.ok(byId.has('scarlet'), '{红莲, B3, electric} 应锁定 scarlet');
  assert.equal(byId.get('scarlet-black-shadow').limitBreak, 10, '重复命中应保留更高的突破星级');
  assert.equal(byId.get('helm').limitBreak, 10, 'limitBreak 应归一化至 0~10');
  assert.equal(byId.get('helm').hasTreasure, true, 'hasTreasure 布尔值应原样保留');
  assert.equal(byId.get('snow-white').hasTreasure, false);
  assert.equal(byId.get('blanc').hasTreasure, null);

  // 无辅助特征时继续严格拦截普通 SR、单字 '白' / '樱' 和纯类别词
  const strictBlock = matchNikkeNames(['拉毗', '阿妮斯', '白', '樱', '女仆', '泳装'], 'global');
  assert.equal(strictBlock.matched.length, 0);
  assert.equal(strictBlock.unmatched.length, 6);
});

// ==================== 10. 练度权重 + 权威作业模板 + 异常拦截 5 大 Boss 专属特化 ====================
test('异常拦截 5 大 Boss 专属特化、limitBreaks 温和练度权重与权威作业模板命中/平替提示', () => {
  // INTERCEPTION_BOSSES 完整导出 6 项（all + 5 大异常拦截 Boss）
  assert.equal(INTERCEPTION_BOSSES.length, 6);
  assert.deepEqual(
    INTERCEPTION_BOSSES.map((b) => b.id),
    ['all', 'kraken', 'indivilia', 'harvester', 'ultra', 'mirror_container']
  );
  assert.ok(META_TEMPLATES.length >= 8, '权威作业模板应不少于 8 套');

  // 异常拦截：镜面容器（电击弱点）联动 bossMeta 与电击输出加权
  const mirrorRes = buildAllModeSquads({
    ownedIds: DEMO_BOXES.global,
    server: 'global',
    interceptionBoss: 'mirror_container'
  });
  assert.equal(mirrorRes.modes.interception.bossElement, 'electric');
  assert.equal(mirrorRes.modes.interception.bossMeta.id, 'mirror_container');
  assert.equal(mirrorRes.modes.interception.bossMeta.nameCn, '镜面容器');
  const mirrorMembers = mirrorRes.modes.interception.teams[0].members.map((m) => m.id);
  assert.ok(mirrorMembers.includes('cinderella'), '镜面容器电击弱点应优先选入灰姑娘');

  // 异常拦截：克拉肯（风压弱点）
  const krakenRes = buildAllModeSquads({
    ownedIds: DEMO_BOXES.global,
    server: 'global',
    interceptionBoss: 'kraken'
  });
  assert.equal(krakenRes.modes.interception.bossElement, 'wind');
  assert.equal(krakenRes.modes.interception.bossMeta.nameCn, '克拉肯');
  assert.ok(
    krakenRes.modes.interception.teams[0].members.some((m) => m.id === 'scarlet-black-shadow'),
    '克拉肯风压弱点应优先选入红莲：暗影'
  );

  // 完整命中权威作业模板：皇冠超核队（小美人鱼 + 皇冠 + 拉毗：小红帽 + 红莲：暗影 + 珍藏海伦）
  const exactTplRes = buildAllModeSquads({
    ownedIds: ['little-mermaid', 'crown', 'rapi-red-hood', 'scarlet-black-shadow', 'helm'],
    server: 'global',
    treasureIds: ['helm']
  });
  assert.equal(exactTplRes.modes.campaign.teams[0].templateMatched, '皇冠超核队');
  assert.equal(exactTplRes.modes.campaign.teams[0].templateSubstituteNote, null);

  // 缺 1 人平替命中权威作业模板：用 爱丽丝 替代 小红帽 命中「黑白兔贯通队」
  const subTplRes = buildAllModeSquads({
    ownedIds: ['liter', 'blanc', 'modernia', 'alice', 'noir'],
    server: 'cn'
  });
  assert.equal(subTplRes.modes.campaign.teams[0].templateMatched, null);
  assert.ok(
    subTplRes.modes.campaign.teams[0].templateSubstituteNote &&
      subTplRes.modes.campaign.teams[0].templateSubstituteNote.includes('黑白兔贯通队') &&
      subTplRes.modes.campaign.teams[0].templateSubstituteNote.includes('平替：用 神罚 替代 小红帽'),
    `期望精确平替提示，实际: ${subTplRes.modes.campaign.teams[0].templateSubstituteNote}`
  );

  // limitBreaks 温和练度权重：同梯度满核优先，绝不让弱卡满核反超 T0 人权
  const lbCompare = buildAllModeSquads({
    ownedIds: ['liter', 'naga', 'scarlet-black-shadow', 'red-hood', 'crow', 'alice'],
    server: 'cn',
    limitBreaks: { crow: 10, alice: 10, 'red-hood': 0, 'scarlet-black-shadow': 0 }
  });
  const lbIds = lbCompare.modes.campaign.teams[0].members.map((m) => m.id);
  assert.ok(!lbIds.includes('crow'), '满核弱卡克拉乌绝不能反超 T0 人权卡');
  assert.ok(lbIds.includes('alice') && lbIds.includes('scarlet-black-shadow'));
});

// ==================== 11. 热加载只读合并（mergeRosterPatch & mergeEventsOverlay） ====================
test('mergeRosterPatch 与 mergeEventsOverlay 只读合并、不修改原数据且损坏输入优雅回退', () => {
  const origLen = NIKKE_ROSTER.length;
  const origCrownServers = [...getNikkeById('crown').servers];

  const patched = mergeRosterPatch({
    patches: [
      { id: 'crown', servers: ['cn'], aliases: ['热更皇冠'], cnScores: { campaign: 99 } },
      {
        id: 'test-hotfix-nikke',
        nameCn: '测试热更妮姬',
        nameGlobal: 'Test Hotfix Nikke',
        burst: 3,
        burstCd: 40,
        weapon: 'AR',
        element: 'fire',
        manufacturer: 'elysion',
        servers: ['global', 'cn']
      }
    ]
  });

  // 不破坏原数组与原角色对象
  assert.equal(NIKKE_ROSTER.length, origLen);
  assert.deepEqual(getNikkeById('crown').servers, origCrownServers);
  assert.equal(patched.length, origLen + 1);
  const patchedCrown = patched.find((n) => n.id === 'crown');
  assert.ok(patchedCrown.servers.includes('cn') && patchedCrown.aliases.includes('热更皇冠'));
  assert.ok(patched.some((n) => n.id === 'test-hotfix-nikke'));

  // mergeEventsOverlay：正常覆盖 + 缺字段优雅回退内建基准
  const mergedGlobal = mergeEventsOverlay('global', {
    updatedAt: '2026-12-29',
    global: {
      headline: '热更新测试头条',
      giftCodes: [{ code: 'HOTFIX2027', reward: '招募券 ×5', note: '热更测试码' }]
    }
  });
  assert.equal(mergedGlobal.updatedAt, '2026-12-29');
  assert.equal(mergedGlobal.headline, '热更新测试头条');
  assert.equal(mergedGlobal.giftCodes[0].code, 'HOTFIX2027');
  assert.ok(mergedGlobal.activities.length > 0, '缺失 activities 应回退内建基准');
  assert.ok(mergedGlobal.upcomingNikkes.length > 0, '缺失 upcomingNikkes 应回退内建基准');
  assert.notEqual(EVENTS_FEED.global.headline, '热更新测试头条', '严禁修改原 EVENTS_FEED');

  // 传入损坏/空覆盖层时完整回退内建基准不崩溃且不采信空壳日期
  const fallbackCn = mergeEventsOverlay('cn', { updatedAt: '2099-01-01', cn: { activities: [], upcomingNikkes: 'bad' } });
  assert.equal(fallbackCn.server, 'cn');
  assert.equal(fallbackCn.updatedAt, EVENTS_UPDATED_AT, '空壳覆盖层不得篡改 updatedAt');
  assert.ok(fallbackCn.activities.length > 0);
  assert.ok(fallbackCn.upcomingNikkes.length > 0);
});

// ==================== 12. Codex 增量复审反例回归：热加载贯通、多特征冲突、跨服补录、模板严检、特竞10人2队与补丁保留 ====================
test('热加载 roster 贯通、多特征严重冲突拦截与跨服 overrideIds 参战', () => {
  // 1. 热加载新角色同时在 matchNikkeNames 与 buildAllModeSquads 生效
  const hotRoster = mergeRosterPatch({
    patches: [
      {
        id: 'hot-new-pilgrim',
        nameCn: '热更测试朝圣',
        nameGlobal: 'Hot New Pilgrim',
        aliases: ['热更朝圣'],
        burst: 3,
        burstCd: 40,
        weapon: 'RL',
        element: 'fire',
        manufacturer: 'pilgrim',
        servers: ['global', 'cn'],
        scores: { campaign: 99, boss: 99, raid: 99, pvp: 95, tower: 99 }
      }
    ]
  });

  const hotMatch = matchNikkeNames(['热更朝圣'], 'cn', { roster: hotRoster });
  assert.deepEqual(hotMatch.matched.map((x) => x.id), ['hot-new-pilgrim']);

  const hotSquad = buildAllModeSquads({
    ownedIds: ['liter', 'naga', 'red-hood', 'modernia', 'hot-new-pilgrim'],
    server: 'cn',
    roster: hotRoster
  });
  assert.equal(hotSquad.ownedCount, 5);
  assert.ok(hotSquad.modes.campaign.teams[0].members.some((m) => m.id === 'hot-new-pilgrim'));

  // 2. 多特征严重冲突拦截：提供 >= 2 项视觉特征均与角色冲突且无唯一消歧候选 -> 绝不返回 1.0，归入 unmatched
  const conflictRes = matchNikkeNames(
    [
      { rawName: '丽塔', burst: 3, element: 'fire', weapon: 'RL' },
      { rawName: '桑迪', burst: 1, element: 'water', weapon: 'MG' }
    ],
    'cn'
  );
  assert.equal(conflictRes.matched.length, 0, '多特征严重冲突绝不能错误匹配入库');
  assert.equal(conflictRes.unmatched.length, 2);
  assert.ok(conflictRes.unmatched.every((u) => u.includes('冲突')));

  // 3. 跨服补录 overrideIds 参战：皇冠在 overrideIds 中允许国服参战，未补录的明日香仍被拦截
  const overrideRes = buildAllModeSquads({
    ownedIds: ['crown', 'asuka', 'liter', 'naga', 'red-hood', 'modernia', 'alice'],
    overrideIds: ['crown'],
    server: 'cn'
  });
  assert.equal(overrideRes.ownedCount, 6, '仅补录的皇冠应放行，未补录的明日香仍过滤');
  const campIds = overrideRes.modes.campaign.teams[0].members.map((m) => m.id);
  assert.ok(campIds.includes('crown'), '跨服补录的皇冠应直接参与国服配队');
  assert.ok(!campIds.includes('asuka'));
  assert.ok(overrideRes.modes.tower.towers.pilgrim.members.some((m) => m.id === 'crown'));
});

test('权威作业模板严检（珍藏品与核心协同）+ 特竞 10 人 2 队均合法 + 补丁保留 updates', () => {
  // 1. 皇冠超核队未开海伦珍藏品时绝不标 templateMatched
  const noHelmTreasure = buildAllModeSquads({
    ownedIds: ['little-mermaid', 'crown', 'rapi-red-hood', 'scarlet-black-shadow', 'helm'],
    server: 'global',
    treasureIds: []
  });
  assert.equal(noHelmTreasure.modes.campaign.teams[0].templateMatched, null, '未开海伦珍藏品不得标为皇冠超核队');

  const withHelmTreasure = buildAllModeSquads({
    ownedIds: ['little-mermaid', 'crown', 'rapi-red-hood', 'scarlet-black-shadow', 'helm'],
    server: 'global',
    treasureIds: ['helm']
  });
  assert.equal(withHelmTreasure.modes.campaign.teams[0].templateMatched, '皇冠超核队');

  // 2. 缺诺亚尔（布兰儿 60s 断轴且黑白兔核心失活）绝不标黑白兔平替
  const brokenBlanc = buildAllModeSquads({
    ownedIds: ['liter', 'blanc', 'red-hood', 'alice', 'modernia'],
    server: 'cn'
  });
  assert.equal(brokenBlanc.modes.campaign.teams[0].valid, false);
  assert.equal(brokenBlanc.modes.campaign.teams[0].templateMatched, null);
  assert.equal(brokenBlanc.modes.campaign.teams[0].templateSubstituteNote, null, '缺诺亚尔断轴绝不能标黑白兔平替');

  // 3. 特竞 10 人 Box（含双 40s B1 诺伊斯+牡丹 与 20s B1 豺狼）必须拆出 2 支均合法不断档的互斥特竞队伍
  const sp10 = ['jackal', 'naga', 'alice', 'scarlet', 'modernia', 'centi', 'noise', 'moran', 'privaty', 'emilia'];
  const spRes = buildAllModeSquads({ ownedIds: sp10, server: 'global' });
  assert.equal(spRes.modes.pvp.spTeams.length, 2);
  assert.equal(spRes.modes.pvp.sharedConflictCount, 0);
  for (const t of spRes.modes.pvp.spTeams) {
    assert.equal(t.valid, true, `特竞 10 人 Box 每一队都应合法，${t.name} 异常: ${t.warnings.join('|')}`);
    assert.equal(t.sustainType, 'continuous');
  }

  // 4. roster-patches 写回时完整保留已有 updates/patches 且未知 CD 新角色只入 candidateNikkes
  const existingPatchFile = {
    updatedAt: '2026-12-28',
    patches: [{ id: 'crown', aliases: ['王'] }],
    updates: [{ id: 'mori', servers: ['cn'] }],
    upsert: [],
    add: [],
    candidateNikkes: []
  };
  const { payload, addedCount } = mergeRosterPatchFilePayload(
    existingPatchFile,
    [{ id: 'unknown-new-ssr', nameGlobal: 'Unknown New SSR', burst: 2, burstCd: null, source: 'prydwen' }],
    '2026-12-29'
  );
  assert.equal(addedCount, 1);
  assert.deepEqual(payload.updates, existingPatchFile.updates, '必须保留原有 updates 字段');
  assert.deepEqual(payload.patches, existingPatchFile.patches, '必须保留原有 patches 字段');
  assert.equal(payload.candidateNikkes.length, 1);
  assert.equal(payload.candidateNikkes[0].burstCd, null);
});

// ==================== 13. 优雅短名映射与部分采集快照按字段保底合并 ====================
test('getNikkeShortName 精准映射主要长名异格，mergeWithPreviousSnapshot 部分采集不倒退回静态基线', () => {
  const cases = [
    ['scarlet-black-shadow', '暗影红莲'],
    ['d-killer-wife', '杀手妻子'],
    ['anis-sparkling-summer', '夏日阿妮斯'],
    ['rapi-red-hood', '帽毗'],
    ['snow-white-innocent-days', '幼白雪'],
    ['snow-white-heavy-arms', '重装白雪'],
    ['ludmilla-winter-owner', '冬日鲁德米拉'],
    ['privaty-unkind-maid', '女仆普丽瓦蒂'],
    ['mast-romantic-maid', '女仆马斯特'],
    ['anchor-innocent-maid', '女仆安克'],
    ['soda-twinkling-bunny', '兔女郎索达'],
    ['alice-wonderland-bunny', '兔女郎爱丽丝'],
    ['maiden-ice-rose', '冰梅登'],
    ['guillotine-winter-slayer', '寒冬吉萝婷'],
    ['rosanna-chic-ocean', '泳装罗珊娜'],
    ['sakura-bloom-in-summer', '夏日樱花'],
    ['mary-bay-goddess', '泳装梅里'],
    ['helm-aquamarine', '泳装海伦'],
    ['dorothy-goddess', '女神桃乐丝'],
    ['milk-blooming-bunny', '兔米尔克'],
    ['ade-agent-bunny', '兔爱德'],
    ['quiry-blind-rudolph', '驯鹿基里'],
    ['quency-escape-queen', '逃生坎西'],
    ['mihara-bonding-chain', '锁链米哈拉'],
    ['liter', '丽塔'],
    ['crown', '皇冠']
  ];
  for (const [id, expected] of cases) {
    assert.equal(getNikkeShortName(id), expected, `ID ${id} 短名不符`);
    assert.equal(getNikkeShortName(getNikkeById(id)), expected, `对象 ${id} 短名不符`);
  }

  // 未收录自定义长名自动优雅精炼
  assert.equal(getNikkeShortName({ id: 'custom-alt', nameCn: '丽塔：泳装派对' }), '泳装派对');

  // 部分采集保底合并：仅采到新 CDK，activities 与 upcomingNikkes 为空时必须沿用上一份有效快照而非退回静态基线
  const prevSnapshot = {
    updatedAt: '2026-12-29',
    headline: '上一份线上快照头条',
    activities: [
      { id: 'live-prev-1', title: '线上最新活动快照', status: 'live', period: '2026-12-29', summary: '线上活动', highlights: [] }
    ],
    upcomingNikkes: [
      { id: 'live-nk-1', rosterId: 'crown', nameCn: '线上新卡快照', status: 'upcoming', period: '2027-01', pullAdvice: '必抽/金票推荐', summary: '新卡' }
    ],
    giftCodes: [{ code: 'OLD2027', reward: '旧码', note: '旧' }]
  };
  const merged = mergeWithPreviousSnapshot(
    'global',
    prevSnapshot,
    { activities: [], upcomingNikkes: [], giftCodes: [{ code: 'NEWCDK2027', reward: '招募券 ×3', note: '新码' }] },
    '2026-12-30'
  );
  assert.equal(merged.updatedAt, '2026-12-30');
  assert.equal(merged.headline, '上一份线上快照头条', '未采集到新 headline 时应沿用旧快照');
  assert.equal(merged.activities[0].title, '线上最新活动快照', '空 activities 时绝不能倒退回静态基线');
  assert.equal(merged.upcomingNikkes[0].nameCn, '线上新卡快照', '空 upcomingNikkes 时绝不能倒退回静态基线');
  assert.equal(merged.giftCodes[0].code, 'NEWCDK2027', '新采集到的 CDK 应生效');
});
