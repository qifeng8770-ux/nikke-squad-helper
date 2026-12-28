/**
 * 胜利女神：妮姬（NIKKE）六大玩法硬规则配队引擎（唯一权威实现）
 * 支持：
 * - 真实 20s 爆裂循环校验（黑白兔/露姬 777 减 CD 60s->20s、蒂亚 2-1-2 重进 B1、小红帽有限短轴/全阶、拉毗：小红帽 1or3）
 * - PVP 发车速度估算（2RL ~ 4RL+）与蒂亚重进 B1 自动左置校验
 * - 突破星级（limitBreaks 0~10）温和练度权重 + 权威作业模板匹配与平替提示
 * - 异常拦截 5 大 Boss 专属特化（克拉肯/茵迪维利亚/收割者/乌尔特拉/镜面容器）
 * - 六大玩法全自动配队（主线推图、拦截战、单人突袭 5 队严格互斥、联盟突袭 3 刀严格互斥、竞技场新手+特竞 3 队严格互斥、四大企业塔）
 * 纯标准 ESM，零 Node 专属依赖，供浏览器前端与 Node 后端直接复用。
 */

import {
  ELEMENT_META,
  MANUFACTURER_META,
  NIKKE_ROSTER,
  getNikkeById,
  getEffectiveScores
} from './nikke-roster.js';

/** 异常拦截 5 大 Boss（+ 全能通用）专属特化配置 */
export const INTERCEPTION_BOSSES = [
  {
    id: 'all',
    nameCn: '全能通用 Boss',
    weakElement: 'all',
    mechanicTag: '综合高伤',
    summary: '通用高上限 Boss 攻坚阵'
  },
  {
    id: 'kraken',
    nameCn: '克拉肯',
    weakElement: 'wind',
    mechanicTag: '风压持续高伤',
    summary: '风压弱点，核心优先黑莲/小美人鱼/明日香等风压与核心破触手输出'
  },
  {
    id: 'indivilia',
    nameCn: '茵迪维利亚',
    weakElement: 'fire',
    mechanicTag: '燃烧破部位/清弹',
    summary: '燃烧弱点，优先拉毗：小红帽/爱丽丝/神罚/明日香等燃烧与穿透输出'
  },
  {
    id: 'harvester',
    nameCn: '收割者',
    weakElement: 'water',
    mechanicTag: '水冷爆发/清召唤',
    summary: '水冷弱点，优先冬装鲁德米拉/吉萝婷：寒冬杀手/桃乐丝：女神/双女仆等水冷强队'
  },
  {
    id: 'ultra',
    nameCn: '乌尔特拉',
    weakElement: 'iron',
    mechanicTag: '铁甲穿透/清毒盾',
    summary: '铁甲弱点，优先小红帽/拉普拉斯/麦斯威尔/皇冠等铁甲穿透与护盾生存'
  },
  {
    id: 'mirror_container',
    nameCn: '镜面容器',
    weakElement: 'electric',
    mechanicTag: '电击单发破玻璃鞋',
    summary: '电击弱点，优先灰姑娘/露姬/梅登：冰玫瑰/泳装阿妮斯/红莲/爱因等电击与单发高伤'
  }
];

const BOSS_PREFERRED_IDS = {
  kraken: new Set(['scarlet-black-shadow', 'little-mermaid', 'asuka-wille', 'rei-tentative-name', 'sakura-bloom-in-summer', 'mana', 'nayuta']),
  indivilia: new Set(['rapi-red-hood', 'alice', 'modernia', 'asuka', 'mihara-bonding-chain', 'grave', 'd-killer-wife']),
  harvester: new Set(['ludmilla-winter-owner', 'guillotine-winter-slayer', 'dorothy-goddess', 'dorothy', 'dorothy-serendipity', 'mast-romantic-maid', 'anchor-innocent-maid', 'quency-escape-queen', 'helm', 'emilia', 'rem', 'bready']),
  ultra: new Set(['red-hood', 'laplace', 'maxwell', 'snow-white', 'snow-white-heavy-arms', 'crown', 'liter', 'milk-blooming-bunny', 'ade', 'cocoa']),
  mirror_container: new Set(['cinderella', 'rouge', 'maiden-ice-rose', 'anis-sparkling-summer', 'scarlet', 'ein', 'exia', 'naga', 'trina'])
};

/** 权威作业模板（10 套社区公认高胜率/高分作业，含珍藏品与核心协同严检前置） */
export const META_TEMPLATES = [
  {
    id: 'crown-hypercore',
    name: '皇冠超核队',
    members: ['little-mermaid', 'crown', 'rapi-red-hood', 'scarlet-black-shadow', 'helm'],
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: ['helm'],
    requiredCoreMembers: ['crown', 'helm'],
    note: '小美人鱼 + 皇冠 + 珍藏海伦 + 双天花板主 C，当前全能最高上限作业'
  },
  {
    id: 'crown-naga-core',
    name: '皇冠娜迦双拐队',
    members: ['liter', 'crown', 'red-hood', 'modernia', 'naga'],
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['crown', 'naga'],
    note: '经典皇冠 + 娜迦攻守双拐通解，稳定触发受治疗攻刃'
  },
  {
    id: 'rouge-cinderella-electric',
    name: '露姬灰姑娘电击队',
    members: ['rouge', 'crown', 'cinderella', 'maiden-ice-rose', 'anis-sparkling-summer'],
    modes: ['interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['rouge', 'cinderella'],
    note: '露姬提血减 CD + 灰姑娘电击核爆 + 冰梅登/泳装阿妮斯电击双增伤'
  },
  {
    id: 'maid-water-distributed',
    name: '双女仆水冷分布伤队',
    members: ['little-mermaid', 'mast-romantic-maid', 'anchor-innocent-maid', 'quency-escape-queen', 'scarlet-black-shadow'],
    modes: ['interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['mast-romantic-maid', 'anchor-innocent-maid'],
    note: '浪漫马斯特 + 纯真安克双 40s 交替循环，极致放大分布伤害输出'
  },
  {
    id: 'blanc-noir-pierce',
    name: '黑白兔贯通队',
    members: ['liter', 'blanc', 'red-hood', 'alice', 'noir'],
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['blanc', 'noir'],
    note: '丽塔 + 黑白兔 20s 不屈续航配红帽/爱丽丝双穿透主 C'
  },
  {
    id: 'tia-naga-jk',
    name: '黑白 JK 推图/Boss 队',
    members: ['tia', 'liter', 'naga', 'scarlet-black-shadow', 'red-hood'],
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['tia', 'naga'],
    note: '蒂亚 1 号位 2-1-2 重进循环，护盾核心暴伤拉满越战上限'
  },
  {
    id: 'bunny-soda-sg',
    name: '兔索达霰弹队',
    members: ['tove', 'leona', 'soda-twinkling-bunny', 'drake', 'alice-wonderland-bunny'],
    modes: ['interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['tove', 'leona'],
    note: '托比攻速 + 蕾欧娜弹丸 + 兔索达/德雷克近战霰弹极致爆发'
  },
  {
    id: 'dorothy-water-lastbullet',
    name: '桃乐丝末弹水冷队',
    members: ['dorothy', 'marciana', 'ludmilla-winter-owner', 'privaty', 'helm'],
    modes: ['interception', 'soloRaid', 'unionRaid'],
    requiredTreasures: [],
    requiredCoreMembers: ['dorothy', 'privaty'],
    note: '普丽瓦蒂减弹容加速桃乐丝烙印循环，兼顾水冷持续爆发与续航'
  },
  {
    id: 'scarlet-jackal-pvp',
    name: '红莲豺狼 PVP 反伤核爆',
    members: ['scarlet', 'centi', 'anis-sparkling-summer', 'emilia', 'jackal'],
    modes: ['pvp'],
    requiredTreasures: [],
    requiredCoreMembers: ['scarlet', 'jackal'],
    note: '1 号位红莲吃豺狼分摊高频反伤，2RL 极速先手一刀清场'
  },
  {
    id: 'noah-biscuit-pvp',
    name: '诺雅饼干 PVP 不屈核爆',
    members: ['noah', 'biscuit', 'scarlet', 'anis-sparkling-summer', 'jackal'],
    modes: ['pvp'],
    requiredTreasures: [],
    requiredCoreMembers: ['noah', 'biscuit'],
    note: '诺雅 + 饼干无敌龟壳硬吃敌方核爆，高速充能反手收割'
  }
];

/** 核心协同体系包定义 */
export const SYNERGY_PACKS = [
  {
    id: 'crown-helm-treasure',
    name: '皇冠 + 珍藏海伦（顶配通解）',
    members: ['crown', 'helm'],
    requiresTreasure: ['helm'],
    bonus: 34,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '珍藏品海伦轴外充能与高频回血稳定触发皇冠攻刃被动，且不占主爆裂位'
  },
  {
    id: 'crown-naga',
    name: '皇冠 + 娜迦（攻守双拐）',
    members: ['crown', 'naga'],
    bonus: 30,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '娜迦持续治疗触发皇冠被动高额攻刃，同时补足掩体回复与核心增伤'
  },
  {
    id: 'blanc-noir',
    name: '黑白兔（布兰儿 + 诺亚尔）',
    members: ['blanc', 'noir'],
    bonus: 28,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid', 'pvp', 'tower'],
    reason: '双兔同队使布兰儿爆裂 CD 从 60s 降至 20s，附带不屈保命、全队易伤与持续回血'
  },
  {
    id: 'blanc-rouge',
    name: '777 兔队（布兰儿 + 露姬）',
    members: ['blanc', 'rouge'],
    bonus: 26,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid', 'pvp', 'tower'],
    reason: '露姬同属 777 部队，可使布兰儿爆裂 CD 从 60s 降至 20s，同时提供减 CD 与最大生命加成'
  },
  {
    id: 'tia-naga',
    name: '黑白 JK（蒂亚 + 娜迦 2-1-2）',
    members: ['tia', 'naga'],
    bonus: 27,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid', 'tower'],
    reason: '蒂亚护盾触发娜迦全额核心暴伤加成，需搭配 1 名 20s B1 构成 2-1-2 爆裂循环'
  },
  {
    id: 'maid-duo',
    name: '双女仆（浪漫马斯特 + 纯真安克）',
    members: ['mast-romantic-maid', 'anchor-innocent-maid'],
    bonus: 26,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid', 'tower'],
    reason: '双 40s 女仆交替构成 20s 爆裂 II，拉满分布伤害与暴击增伤，同时提供净化与全队强力续航'
  },
  {
    id: 'cinderella-rouge',
    name: '灰姑娘 + 露姬（电击生命核爆）',
    members: ['cinderella', 'rouge'],
    bonus: 26,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '露姬提高最大生命上限并减 CD，完美放大灰姑娘基于血量的爆发输出'
  },
  {
    id: 'cinderella-anis-ss',
    name: '灰姑娘 + 泳装阿妮斯（电击双核）',
    members: ['cinderella', 'anis-sparkling-summer'],
    bonus: 20,
    modes: ['interception', 'soloRaid', 'unionRaid', 'pvp'],
    reason: '泳装阿妮斯提供高额电击属性增伤与换弹加速，与灰姑娘组成电击主力'
  },
  {
    id: 'sbs-alice',
    name: '黑莲 + 爱丽丝（蓄速斩击核）',
    members: ['scarlet-black-shadow', 'alice'],
    bonus: 24,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '爱丽丝 1 技能高额蓄力速度拐大幅提升红莲：暗影爆裂期全屏斩击频率'
  },
  {
    id: 'little-mermaid-rapi',
    name: '小美人鱼 + 拉毗：小红帽（机枪集火）',
    members: ['little-mermaid', 'rapi-red-hood'],
    bonus: 24,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '小美人鱼高频泡泡与减 CD 完美匹配拉毗：小红帽超高射速弹幕'
  },
  {
    id: 'grave-pierce',
    name: '格拉维 + 穿透主 C',
    members: ['grave', 'red-hood'],
    bonus: 20,
    modes: ['interception', 'soloRaid', 'unionRaid', 'tower'],
    reason: '格拉维高额穿透伤害增益直接放大红帽/爱丽丝/明日香等穿透主 C 爆发'
  },
  {
    id: 'sg-tove-leona',
    name: '霰弹铁三角（托比 + 蕾欧娜）',
    members: ['tove', 'leona'],
    bonus: 24,
    modes: ['interception', 'soloRaid', 'unionRaid'],
    reason: '托比攻速攻刃 + 蕾欧娜额外弹丸，激活德雷克/兔索达/女仆初音霰弹核爆'
  },
  {
    id: 'dorothy-privaty',
    name: '桃乐丝 + 普丽瓦蒂（末弹循环）',
    members: ['dorothy', 'privaty'],
    bonus: 18,
    modes: ['campaign', 'interception', 'soloRaid', 'unionRaid'],
    reason: '普丽瓦蒂减半弹容并提速换弹，大幅加快桃乐丝末弹减 CD 与高频烙印触发'
  },
  {
    id: 'pvp-jackal-scarlet',
    name: '豺狼 + 红莲（竞技场反伤核爆）',
    members: ['jackal', 'scarlet'],
    bonus: 34,
    modes: ['pvp'],
    reason: '豺狼全游第一充能 + 伤害分摊高频触发红莲受击反伤，2RL~2.5RL 瞬间清场'
  },
  {
    id: 'pvp-biscuit-noah',
    name: '饼干 + 诺雅（竞技场无敌龟壳）',
    members: ['biscuit', 'noah'],
    bonus: 32,
    modes: ['pvp'],
    reason: '饼干给防御型套无敌 + 诺雅全队无敌盾，完美克制红莲与核爆速攻队'
  },
  {
    id: 'pvp-noise-biscuit',
    name: '诺伊斯 + 饼干（高血嘲讽反打）',
    members: ['noise', 'biscuit'],
    bonus: 22,
    modes: ['pvp'],
    reason: '诺伊斯高频嘲讽抬血配合饼干防御型无敌，稳健吃下敌方第一波爆发'
  }
];

/** 唯一权威判定：布兰儿是否与 777 部队搭档（诺亚尔或露姬）同队以激活 60s -> 20s 减 CD */
function hasBlancCdPartner(idSet) {
  return idSet.has('noir') || idSet.has('rouge');
}

/** 唯一权威计算：获取角色在当前队伍集合下的有效爆裂冷却 */
function getEffectiveBurstCd(nikke, idSet) {
  if (!nikke) return 60;
  if (nikke.id === 'blanc') {
    return hasBlancCdPartner(idSet) ? 20 : 60;
  }
  return nikke.burstCd;
}

/** 计算突破/核心强化（0~10）的温和练度加权（0 ~ +6 分，同梯度优先高破，绝不越级反超 T0） */
function getLimitBreakBonus(id, limitBreaks) {
  if (!limitBreaks || typeof limitBreaks !== 'object') return 0;
  const raw = limitBreaks[id];
  if (raw === undefined || raw === null) return 0;
  const lb = Math.max(0, Math.min(10, Math.floor(Number(raw) || 0)));
  if (lb <= 0) return 0;
  if (lb <= 3) return Number((lb * 0.85).toFixed(2)); // 3破 -> +2.55
  return Number(Math.min(6, 2.55 + (lb - 3) * 0.493).toFixed(2)); // 满核(10) -> +6.0
}

function resolveMember(item, lookupFn = null) {
  if (!item) return null;
  if (typeof item === 'string') return (lookupFn ? lookupFn(item) : null) || getNikkeById(item);
  if (typeof item === 'object' && item.id) {
    return (lookupFn ? lookupFn(item.id) : null) || getNikkeById(item.id) || item;
  }
  return null;
}

function isReEnterB1(nikke) {
  return nikke.burst === 1 && Array.isArray(nikke.roles) && nikke.roles.includes('re-enter-b1');
}

function isStage20sCovered(slotList) {
  if (!slotList.length) return false;
  if (slotList.some((x) => x.effectiveCd <= 20)) return true;
  if (slotList.filter((x) => x.effectiveCd <= 40).length >= 2) return true;
  return false;
}

/**
 * 真实校验 20s 爆裂循环不断档
 * @param {Array<object|string>} rawMembers
 * @returns {{ valid: boolean, sustainType: 'continuous'|'short-burst'|'invalid', pattern: string, cycleSeconds: number, issues: string[], burstSlots: { b1: string[], b2: string[], b3: string[] } }}
 */
export function validateSquadBurst(rawMembers, lookupFn = null) {
  const inputList = Array.isArray(rawMembers) ? rawMembers : [];
  const members = [];
  const seen = new Set();
  const issues = [];

  for (const item of inputList) {
    const n = resolveMember(item, lookupFn);
    if (!n) continue;
    if (seen.has(n.id)) {
      issues.push(`队伍中存在重复角色：${n.nameCn}`);
      continue;
    }
    seen.add(n.id);
    members.push(n);
  }

  if (members.length === 0) {
    return {
      valid: false,
      sustainType: 'invalid',
      pattern: '0-0-0',
      cycleSeconds: 0,
      issues: ['队伍为空，无法构成爆裂循环'],
      burstSlots: { b1: [], b2: [], b3: [] }
    };
  }

  const hasBlanc = seen.has('blanc');
  const blancReduced = hasBlancCdPartner(seen);
  const hasTia = seen.has('tia');

  const reEnterB1 = members.filter((m) => isReEnterB1(m));
  const b1Advancing = members
    .filter((m) => m.burst === 1 && !isReEnterB1(m))
    .map((m) => ({ nikke: m, effectiveCd: m.burstCd, flex: false }));

  const b2List = members
    .filter((m) => m.burst === 2)
    .map((m) => ({
      nikke: m,
      effectiveCd: getEffectiveBurstCd(m, seen),
      flex: false
    }));

  const b3List = members
    .filter((m) => m.burst === 3)
    .map((m) => ({ nikke: m, effectiveCd: m.burstCd, flex: false }));

  // 规则 ④：拉毗：小红帽（burst: '1or3'）
  // 只要队内存在其他常规推进型 B1（含 20s 与 40s B1，不含蒂亚等重进 B1、不含全阶小红帽），拉毗：小红帽即固定为 B3；否则顶替 20s B1
  const rapiUnits = members.filter((m) => m.burst === '1or3');
  for (const rapi of rapiUnits) {
    const hasOtherAdvancingB1 = b1Advancing.length > 0;
    if (!hasOtherAdvancingB1) {
      b1Advancing.push({ nikke: rapi, effectiveCd: 20, flex: true });
    } else {
      b3List.push({ nikke: rapi, effectiveCd: 40, flex: true });
    }
  }

  // 规则 ③：小红帽（burst: 'all'）可灵活充当任意阶位
  const allBurstUnits = members.filter((m) => m.burst === 'all');
  for (const rh of allBurstUnits) {
    if (b1Advancing.length === 0) {
      b1Advancing.push({ nikke: rh, effectiveCd: 40, flex: true });
    } else if (b2List.length === 0) {
      b2List.push({ nikke: rh, effectiveCd: 40, flex: true });
    } else if (!isStage20sCovered(b1Advancing) && isStage20sCovered(b3List)) {
      b1Advancing.push({ nikke: rh, effectiveCd: 40, flex: true });
    } else if (!isStage20sCovered(b2List) && b2List.some((x) => x.effectiveCd <= 40) && b3List.length >= 2) {
      b2List.push({ nikke: rh, effectiveCd: 40, flex: true });
    } else {
      b3List.push({ nikke: rh, effectiveCd: 40, flex: true });
    }
  }

  const b1Ids = [...reEnterB1.map((m) => m.id), ...b1Advancing.map((x) => x.nikke.id)];
  const b2Ids = b2List.map((x) => x.nikke.id);
  const b3Ids = b3List.map((x) => x.nikke.id);
  const pattern = `${b1Ids.length}-${b2Ids.length}-${b3Ids.length}`;

  const computeStageCycle = (list) => {
    if (list.length === 0) return Infinity;
    if (list.some((x) => x.effectiveCd <= 20)) return 20;
    if (list.filter((x) => x.effectiveCd <= 40).length >= 2) return 20;
    return Math.min(...list.map((x) => x.effectiveCd));
  };

  const b1Cycle = computeStageCycle(b1Advancing);
  const b2Cycle = computeStageCycle(b2List);
  const b3Cycle = computeStageCycle(b3List);

  let valid = issues.length === 0;
  let isShortBurst = false;

  const b1SoloRedHood = b1Advancing.length === 1 && b1Advancing[0].nikke.burst === 'all';
  if (b1Advancing.length === 0) {
    valid = false;
    if (hasTia) {
      issues.push('蒂亚开启爆裂 I 后会重置回爆裂 I，必须再搭配 1 名 20s 爆裂 I 组成 2-1-2 循环才能推进到爆裂 II');
    } else if (reEnterB1.length > 0) {
      issues.push(`${reEnterB1[0].nameCn} 为重进爆裂 I 机制，必须再搭配 1 名常规 20s 爆裂 I`);
    } else {
      issues.push('缺少爆裂 I 角色，无法启动爆裂循环');
    }
  } else if (b1Cycle > 20) {
    if (b1SoloRedHood) {
      isShortBurst = true;
      issues.push('小红帽独撑唯一爆裂 I：属于有限短轴（前两轮可借免费重置连发，长线第 3 轮起为 40s 冷却）');
    } else {
      valid = false;
      issues.push(`爆裂 I 冷却为 ${b1Cycle}s，20s 循环将断档（请换入 20s 爆裂 I 或编入 2 名 40s 爆裂 I）`);
    }
  }

  const b2SoloRedHood = b2List.length === 1 && b2List[0].nikke.burst === 'all';
  if (b2List.length === 0) {
    valid = false;
    issues.push('缺少爆裂 II 角色，无法衔接爆裂阶段');
  } else if (hasBlanc && !blancReduced) {
    if (b2Cycle > 20) {
      valid = false;
      issues.push('布兰儿未搭档诺亚尔或露姬时爆裂 II 冷却为 60s，无法维持 20s 不断档循环（请补诺亚尔/露姬或更换 20s 爆裂 II）');
    } else {
      issues.push('布兰儿单挂时自身冷却仍为 60s，建议补诺亚尔或露姬解锁 20s 减 CD，或仅由队内另一名 20s 爆裂 II 主开爆裂');
    }
  } else if (b2Cycle > 20) {
    if (b2SoloRedHood) {
      isShortBurst = true;
      issues.push('小红帽独撑唯一爆裂 II：属于有限短轴（前两轮可借免费重置连发，长线第 3 轮起为 40s 冷却）');
    } else {
      valid = false;
      issues.push(`爆裂 II 冷却为 ${b2Cycle}s，20s 循环将断档（需 1 名 20s 爆裂 II 或 2 名 40s 爆裂 II）`);
    }
  }

  if (b3List.length === 0) {
    valid = false;
    issues.push('缺少爆裂 III 主 C，无法进入全爆裂输出');
  } else if (b3Cycle > 20) {
    valid = false;
    issues.push(`爆裂 III 仅有单名 ${b3Cycle}s 角色，第二轮爆裂会卡 CD（至少需要 2 名爆裂 III 轮换）`);
  }

  const cycleSeconds =
    !Number.isFinite(b1Cycle) || !Number.isFinite(b2Cycle) || !Number.isFinite(b3Cycle)
      ? 0
      : Math.max(b1Cycle, b2Cycle, b3Cycle);

  const sustainType = !valid ? 'invalid' : isShortBurst ? 'short-burst' : 'continuous';

  return {
    valid,
    sustainType,
    pattern,
    cycleSeconds,
    issues,
    burstSlots: { b1: b1Ids, b2: b2Ids, b3: b3Ids }
  };
}

/**
 * 估算竞技场 PVP 发车轴速度
 * @param {Array<object|string>} rawMembers
 * @returns {{ rlText: '2RL'|'2.5RL'|'3RL'|'3.5RL'|'4RL+', totalChargeScore: number, summary: string }}
 */
export function estimatePvpSpeed(rawMembers, lookupFn = null) {
  const members = (Array.isArray(rawMembers) ? rawMembers : [])
    .map((m) => resolveMember(m, lookupFn))
    .filter(Boolean);

  if (members.length === 0) {
    return {
      rlText: '4RL+',
      totalChargeScore: 0,
      summary: '暂无队员，无法估算竞技场充能发车轴'
    };
  }

  let totalChargeScore = 0;
  let rlCount = 0;
  let sgCount = 0;
  for (const m of members) {
    totalChargeScore += typeof m.pvpCharge === 'number' ? m.pvpCharge : 55;
    if (m.weapon === 'RL') rlCount += 1;
    if (m.weapon === 'SG') sgCount += 1;
  }

  const ids = new Set(members.map((m) => m.id));
  if (ids.has('jackal')) totalChargeScore += 22;
  if (ids.has('centi')) totalChargeScore += 10;
  if (ids.has('anis-sparkling-summer')) totalChargeScore += 8;
  if (ids.has('emilia')) totalChargeScore += 8;
  if (rlCount >= 3) totalChargeScore += 12;
  else if (rlCount + sgCount >= 4) totalChargeScore += 8;

  let rlText = '4RL+';
  let summary = '4RL+ 偏慢发车，容易被速攻队先手秒杀，建议补入豺狼/桑迪/火箭筒提速';
  if (totalChargeScore >= 400) {
    rlText = '2RL';
    summary = '2RL 极速抢先发车，先手核爆或抢开无敌的压制力拉满';
  } else if (totalChargeScore >= 355) {
    rlText = '2.5RL';
    summary = '2.5RL 快速发车，兼顾先手节奏与核爆/反打质量';
  } else if (totalChargeScore >= 305) {
    rlText = '3RL';
    summary = '3RL 标准稳健发车，适合诺雅/饼干/诺伊斯体系反手扛伤反打';
  } else if (totalChargeScore >= 255) {
    rlText = '3.5RL';
    summary = '3.5RL 中慢速发车，建议微调 1 名火箭筒/霰弹充能手以免丢先手';
  }

  return { rlText, totalChargeScore: Math.round(totalChargeScore), summary };
}

// ==================== 内部评分、模板匹配、选队与站位编排工具 ====================

function getMemberModeScore(nikke, { server, treasureSet, mode, bossElement, interceptionBoss, limitBreaks }) {
  const hasTreasure = treasureSet.has(nikke.id);
  const eff = getEffectiveScores(nikke, server, hasTreasure);
  let score = 0;

  if (mode === 'campaign') score = eff.campaign;
  else if (mode === 'interception') score = eff.boss;
  else if (mode === 'soloRaid') score = eff.raid;
  else if (mode === 'unionRaid') score = eff.raid * 0.55 + eff.boss * 0.45;
  else if (mode === 'pvp') score = eff.pvp;
  else if (mode === 'tower') score = eff.tower;
  else score = eff.campaign;

  // 突破星级温和练度加权（0 ~ +6 分）
  score += getLimitBreakBonus(nikke.id, limitBreaks);

  // 拦截战弱点口径统一：bossElement 即「Boss 弱点属性（我方克制属性）」，直接加权同属性我方妮姬
  if (mode === 'interception') {
    if (bossElement && bossElement !== 'all' && ELEMENT_META[bossElement]) {
      if (nikke.element === bossElement) {
        const isDps = nikke.roles.includes('dps') || nikke.burst === 3 || nikke.burst === 'all';
        score += isDps ? 13 : 6;
      }
    }
    // 异常拦截 5 大 Boss 专属机制加权
    if (interceptionBoss && interceptionBoss !== 'all' && BOSS_PREFERRED_IDS[interceptionBoss]) {
      if (BOSS_PREFERRED_IDS[interceptionBoss].has(nikke.id)) {
        score += 5;
      }
    }
  }

  return score;
}

function getTriggeredSynergies(members, { mode, treasureSet }) {
  const ids = new Set(members.map((m) => m.id));
  const matched = [];
  for (const pack of SYNERGY_PACKS) {
    if (!pack.modes.includes(mode)) continue;
    if (!pack.members.every((id) => ids.has(id))) continue;
    if (pack.requiresTreasure && !pack.requiresTreasure.every((id) => treasureSet.has(id))) continue;
    matched.push(pack);
  }
  const hasCrownHelm = matched.some((p) => p.id === 'crown-helm-treasure');
  if (hasCrownHelm) {
    return matched.filter((p) => p.id !== 'crown-naga');
  }
  return matched;
}

/** 获取角色在某次爆裂分析中的归属阶位（'b1' | 'b2' | 'b3' | null） */
function getBurstStageOfId(burst, id) {
  if (!burst?.burstSlots) return null;
  if (burst.burstSlots.b1.includes(id)) return 'b1';
  if (burst.burstSlots.b2.includes(id)) return 'b2';
  if (burst.burstSlots.b3.includes(id)) return 'b3';
  return null;
}

/**
 * 权威作业模板严检：
 * - 完整命中（5/5）：必须队伍合法且满足模板 requiredTreasures；
 * - 缺 1 人平替（4/5）：必须当前队伍合法（valid && sustainType !== 'invalid'）、满足模板 requiredTreasures 与 requiredCoreMembers，
 *   且替补成员能覆盖缺失成员对应的爆裂职责，绝不把断轴或失活核心体系的队伍标成可平替。
 */
function matchMetaTemplate(members, mode, burst, treasureSet, lookupFn) {
  if (!Array.isArray(members) || members.length !== 5) {
    return { templateMatched: null, templateSubstituteNote: null };
  }
  if (!burst || !burst.valid || burst.sustainType === 'invalid') {
    return { templateMatched: null, templateSubstituteNote: null };
  }

  const teamIds = new Set(members.map((m) => m.id));
  let bestSub = null;

  for (const tpl of META_TEMPLATES) {
    if (!tpl.modes.includes(mode)) continue;
    const reqTreasures = tpl.requiredTreasures || [];
    const treasuresOk = reqTreasures.every((tid) => treasureSet.has(tid));
    const missing = tpl.members.filter((id) => !teamIds.has(id));

    if (missing.length === 0) {
      if (!treasuresOk) continue;
      return { templateMatched: tpl.name, templateSubstituteNote: null };
    }

    if (missing.length === 1 && !bestSub) {
      if (!treasuresOk) continue;
      const reqCore = tpl.requiredCoreMembers || [];
      if (!reqCore.every((cid) => teamIds.has(cid))) continue;

      const tplSet = new Set(tpl.members);
      const substitute = members.find((m) => !tplSet.has(m.id));
      const missingId = missing[0];
      const missingNikke = lookupFn ? lookupFn(missingId) : getNikkeById(missingId);
      if (!substitute || !missingNikke) continue;

      // 校验替补角色确实覆盖缺失角色的爆裂职责
      const tplBurst = validateSquadBurst(tpl.members, lookupFn);
      const missingStage = getBurstStageOfId(tplBurst, missingId);
      const subStage = getBurstStageOfId(burst, substitute.id);
      if (missingStage && subStage && missingStage !== subStage) continue;

      bestSub = `接近「${tpl.name}」 · 平替：用 ${substitute.nameCn} 替代 ${missingNikke.nameCn}`;
    }
  }

  return { templateMatched: null, templateSubstituteNote: bestSub };
}

/** 评估一支候选队伍的综合得分 */
function evaluateCandidateTeam(members, ctx) {
  const { mode, treasureSet, reserveB1, reserveB2, reserveRapiAsB1, reserve40B1, reserve40B2, lookupNikke } = ctx;
  const burst = validateSquadBurst(members, lookupNikke);
  const ids = new Set(members.map((m) => m.id));
  const blancReduced = hasBlancCdPartner(ids);

  let total = 0;
  for (const m of members) {
    total += getMemberModeScore(m, ctx);
  }

  if (burst.sustainType === 'continuous') {
    total += 170;
  } else if (burst.sustainType === 'short-burst') {
    total += mode === 'soloRaid' || mode === 'unionRaid' ? 40 : 65;
  } else {
    total -= 180;
  }

  const synergies = getTriggeredSynergies(members, ctx);
  for (const s of synergies) {
    total += s.bonus;
  }

  if (ids.has('tove') && ids.has('leona')) {
    const sgDpsCount = members.filter((m) => m.weapon === 'SG' && m.burst === 3).length;
    total += Math.min(2, sgDpsCount) * 10;
  }

  // 多队稀缺 B1/B2 保护（同时适用于个突 5 队、联盟 3 刀与特竞 3 队，避免前队透支导致末队断轴）
  const adv20B1Count = members.filter(
    (m) =>
      (m.burst === 1 && !isReEnterB1(m) && m.burstCd <= 20) ||
      (m.burst === '1or3' && burst.burstSlots.b1.includes(m.id))
  ).length;
  const adv40B1Count = members.filter(
    (m) => m.burst === 1 && !isReEnterB1(m) && m.burstCd === 40
  ).length;
  if (adv20B1Count >= 2) {
    total -= reserveB1 ? 80 : 14;
  }
  if (reserve40B1 && adv20B1Count >= 1 && adv40B1Count >= 1) {
    total -= 80;
  }
  if (reserveRapiAsB1 && ids.has('rapi-red-hood') && burst.burstSlots.b3.includes('rapi-red-hood')) {
    total -= 65;
  }

  const eff20B2Count = members.filter(
    (m) => m.burst === 2 && getEffectiveBurstCd(m, ids) <= 20
  ).length;
  const eff40B2Count = members.filter(
    (m) => m.burst === 2 && m.id !== 'blanc' && m.burstCd === 40
  ).length;
  if (eff20B2Count >= 2) {
    if (reserveB2) {
      total -= 80;
    } else if (mode !== 'pvp') {
      const isPairedB2Synergy = ids.has('crown') && ids.has('naga');
      if (!isPairedB2Synergy) total -= 12;
    }
  }
  if (reserve40B2 && eff20B2Count >= 1 && eff40B2Count >= 1) {
    total -= 80;
  }

  if (mode !== 'pvp') {
    const hasCdr =
      members.some((m) => m.roles.includes('cdr')) ||
      (ids.has('helm') && treasureSet.has('helm'));
    if (hasCdr) total += 18;

    const hasSustain = members.some(
      (m) => m.roles.includes('healer') || m.roles.includes('shield') || m.roles.includes('sustain')
    );
    if (hasSustain && (mode === 'campaign' || mode === 'interception' || mode === 'tower')) {
      total += 12;
    }
  } else {
    const pvpSpeed = estimatePvpSpeed(members, lookupNikke);
    if (pvpSpeed.rlText === '2RL') total += 28;
    else if (pvpSpeed.rlText === '2.5RL') total += 20;
    else if (pvpSpeed.rlText === '3RL') total += 10;
    else if (pvpSpeed.rlText === '4RL+') total -= 16;

    const hasFrontline = members.some(
      (m) =>
        m.roles.includes('pvp-tank') ||
        m.roles.includes('pvp-reflect') ||
        m.roles.includes('invuln') ||
        m.roles.includes('indomitability') ||
        m.roles.includes('taunt')
    );
    if (hasFrontline) total += 14;
  }

  if (ids.has('blanc') && !blancReduced) total -= 75;
  if (ids.has('tia') && !burst.valid) total -= 75;
  if (ctx.preserveBlancPartner && !ids.has('blanc') && (ids.has('noir') || ids.has('rouge'))) {
    total -= 26;
  }

  return { total, burst, synergies };
}

/** 站位后置不变量校验：强制重进 B1（如蒂亚）始终排在所有常规推进 B1 的左侧 */
function enforceReEnterB1Order(ordered, byId) {
  const result = [...ordered];
  const isAdvB1 = (item) => {
    const n = byId.get(item.id);
    if (!n) return false;
    return item.burstRole === 'B1' && !isReEnterB1(n);
  };
  const isReEnterItem = (item) => {
    const n = byId.get(item.id);
    return Boolean(n && isReEnterB1(n));
  };

  let firstAdvIdx = result.findIndex(isAdvB1);
  if (firstAdvIdx !== -1) {
    for (let i = result.length - 1; i > firstAdvIdx; i--) {
      if (isReEnterItem(result[i])) {
        const [moved] = result.splice(i, 1);
        moved.burstRole = 'B1(重进)';
        if (!moved.note.includes('左侧')) {
          moved.note = '重进B1强制左置，确保先于推进型B1触发';
        }
        result.splice(firstAdvIdx, 0, moved);
        firstAdvIdx += 1;
      }
    }
  }
  return result.map((item, idx) => ({ ...item, slot: idx + 1 }));
}

/** 按真实战斗站位逻辑排列 1~5 号位 */
function arrangeTeamSlots(members, burst, ctx) {
  const { mode, treasureSet } = ctx;
  const byId = new Map(members.map((m) => [m.id, m]));
  const ids = new Set(members.map((m) => m.id));
  const ordered = [];
  const placed = new Set();

  const pushUnit = (nikke, burstRole, note) => {
    if (!nikke || placed.has(nikke.id)) return;
    placed.add(nikke.id);
    ordered.push({ id: nikke.id, burstRole, note });
  };

  if (mode === 'pvp') {
    const tankScore = (m) => {
      if (m.id === 'scarlet' && ids.has('jackal')) return 120;
      if (m.id === 'noah') return 112;
      if (m.id === 'noise') return 108;
      if (m.id === 'moran') return 106;
      if (m.id === 'nero' || m.id === 'makima') return 102;
      if (m.id === 'bay') return 100;
      if (m.id === 'blanc') return 96;
      if (m.id === 'biscuit') return 94;
      if (m.roles.includes('pvp-tank') || m.roles.includes('taunt')) return 90;
      if (m.roles.includes('shield') || m.roles.includes('healer')) return 70;
      return 40;
    };

    const roleOf = (m) => {
      if (isReEnterB1(m)) return 'B1(重进)';
      if (burst.burstSlots.b1.includes(m.id)) return 'B1';
      if (burst.burstSlots.b2.includes(m.id)) return 'B2';
      return 'B3';
    };

    const sortedForPos1 = [...members].sort((a, b) => tankScore(b) - tankScore(a));
    const p1 = sortedForPos1[0];
    pushUnit(
      p1,
      roleOf(p1),
      p1.id === 'scarlet' && ids.has('jackal')
        ? '1号位受击反伤核（配豺狼分摊）'
        : isReEnterB1(p1)
          ? '1号位嘲讽承伤+重进B1（位于主B1左侧）'
          : '1号位承伤/先手抗压位'
    );

    const remaining = members.filter((m) => !placed.has(m.id));
    const batteryRank = (m) => {
      if (m.id === 'jackal') return 120;
      if (m.id === 'centi') return 108;
      if (m.id === 'anis-sparkling-summer') return 102;
      if (m.id === 'rapunzel') return 98;
      if (m.id === 'emilia') return 96;
      return m.pvpCharge || 50;
    };
    const nonReEnterRem = remaining.filter((m) => !isReEnterB1(m));
    const p5Candidate =
      remaining.length >= 2 && nonReEnterRem.length >= 1
        ? [...nonReEnterRem].sort((a, b) => batteryRank(b) - batteryRank(a))[0]
        : null;

    const middle = remaining
      .filter((m) => !p5Candidate || m.id !== p5Candidate.id)
      .sort((a, b) => {
        const order = { 'B1(重进)': 0, B1: 1, B2: 2, B3: 3 };
        return (
          (order[roleOf(a)] ?? 4) - (order[roleOf(b)] ?? 4) ||
          getMemberModeScore(b, ctx) - getMemberModeScore(a, ctx)
        );
      });

    for (const m of middle) {
      const r = roleOf(m);
      const note =
        r === 'B1(重进)'
          ? '重进B1强制左置，确保先于推进型B1触发'
          : r === 'B3'
            ? '中排核爆输出位'
            : r === 'B2'
              ? '中排无敌/增益保核位'
              : '中排爆裂启动与辅助位';
      pushUnit(m, r, note);
    }

    if (p5Candidate) {
      pushUnit(
        p5Candidate,
        roleOf(p5Candidate),
        p5Candidate.id === 'jackal'
          ? '5号位极速充能+分摊支点'
          : '5号位高速充能/后排锚点'
      );
    }
  } else {
    const b1List = burst.burstSlots.b1.map((id) => byId.get(id)).filter(Boolean);
    const b2List = burst.burstSlots.b2.map((id) => byId.get(id)).filter(Boolean);
    const b3List = burst.burstSlots.b3.map((id) => byId.get(id)).filter(Boolean);

    const reEnters = b1List.filter((m) => isReEnterB1(m));
    const advB1s = b1List
      .filter((m) => !isReEnterB1(m))
      .sort((a, b) => {
        const cdrA = a.roles.includes('cdr') ? 1 : 0;
        const cdrB = b.roles.includes('cdr') ? 1 : 0;
        return cdrB - cdrA || a.burstCd - b.burstCd || getMemberModeScore(b, ctx) - getMemberModeScore(a, ctx);
      });

    const has20sAdvB1 = advB1s.some((m) => m.burst === '1or3' || m.burstCd <= 20);
    const activeB1Count = has20sAdvB1 ? 1 : Math.min(2, advB1s.length);

    for (const m of reEnters) {
      pushUnit(m, 'B1(重进)', '1号位开启后重进B1，必须放主B1左侧');
    }
    advB1s.forEach((m, idx) => {
      const isMainB1 = idx < activeB1Count;
      const role = isMainB1 ? 'B1' : '轴外';
      const note =
        m.burst === '1or3'
          ? '队内无其他常规B1，自动顶替20s爆裂I'
          : m.burst === 'all'
            ? '全阶灵活顶替爆裂I位'
            : !has20sAdvB1 && isMainB1
              ? '双40s爆裂I主轴轮换位'
              : idx === 0
                ? m.roles.includes('cdr')
                  ? '主轴减CD爆裂I'
                  : '主轴爆裂I启动位'
                : '替补爆裂I/功能辅助';
      pushUnit(m, role, note);
    });

    const blancReduced = hasBlancCdPartner(ids);
    const b2Priority = (m) => {
      if (m.id === 'crown') return 120;
      if (m.id === 'blanc' && blancReduced) return 112;
      if (m.id === 'mast-romantic-maid') return 108;
      if (m.id === 'grave') return 106;
      if (m.id === 'naga' && ids.has('crown')) return 40;
      return (getEffectiveBurstCd(m, ids) <= 20 ? 90 : 70) + getMemberModeScore(m, ctx) * 0.1;
    };
    const sortedB2 = [...b2List].sort((a, b) => b2Priority(b) - b2Priority(a));
    const has20sB2 = sortedB2.some((m) => getEffectiveBurstCd(m, ids) <= 20);
    const mainB2Count = has20sB2 ? 1 : Math.min(2, sortedB2.length);
    const activeB2s = sortedB2.slice(0, mainB2Count);
    const offBurstB2s = sortedB2.slice(mainB2Count);

    activeB2s.forEach((m) => {
      const note =
        m.id === 'blanc' && blancReduced
          ? ids.has('noir')
            ? '黑白兔20s爆裂II主轴（不屈+增伤）'
            : '777联动20s爆裂II主轴（露姬减CD+不屈）'
          : m.id === 'crown'
            ? '核心攻守爆裂II主轴'
            : m.burst === 'all'
              ? '全阶灵活顶替爆裂II'
              : !has20sB2
                ? '双40s爆裂II主轴轮换位'
                : '主轴爆裂II增益/生存位';
      pushUnit(m, 'B2', note);
    });

    const offBurstPref = (m) => {
      if (m.id === 'helm' && treasureSet.has('helm')) return -30;
      if (m.id === 'noir') return -25;
      if (m.id === 'privaty') return -20;
      if (m.id === 'modernia' && b3List.length >= 3) return -15;
      if (m.roles.includes('off-burst-dps')) return -10;
      return 0;
    };
    const sortedB3 = [...b3List].sort(
      (a, b) => (getMemberModeScore(b, ctx) + offBurstPref(b)) - (getMemberModeScore(a, ctx) + offBurstPref(a))
    );
    const activeB3s = sortedB3.slice(0, 2);
    const offBurstB3s = sortedB3.slice(2);

    activeB3s.forEach((m, idx) => {
      const note = idx === 0 ? '第一主轴爆裂III主C' : '第二主轴爆裂III轮换C';
      pushUnit(m, 'B3', note);
    });

    for (const m of offBurstB2s) {
      const note =
        m.id === 'naga' && ids.has('crown')
          ? '轴外治疗触发皇冠被动+核心拐'
          : '轴外爆裂II功能辅助位';
      pushUnit(m, '轴外', note);
    }

    for (const m of offBurstB3s) {
      const note =
        m.id === 'noir'
          ? '轴外常驻攻刃/装弹+解锁白兔20s CD'
          : m.id === 'helm' && treasureSet.has('helm')
            ? '珍藏品轴外极速充能+全队回血拐'
            : '轴外常驻输出/光环副C';
      pushUnit(m, '轴外', note);
    }

    for (const m of members) {
      pushUnit(m, '轴外', '补位成员');
    }
  }

  return enforceReEnterB1Order(ordered, byId);
}

function generateManualTip(members, arrangedMembers, burst, synergies, ctx) {
  const ids = new Set(members.map((m) => m.id));
  const slotById = new Map(arrangedMembers.map((m) => [m.id, m]));
  const tips = [];

  if (ctx.mode === 'pvp') {
    const speed = estimatePvpSpeed(members);
    if (ids.has('jackal') && ids.has('scarlet')) {
      tips.push('红莲放 1 号位吃满敌方普攻+豺狼分摊高频反伤，抢在敌方无敌前完成清场');
    } else if (ids.has('biscuit') && ids.has('noah')) {
      tips.push('诺雅 1 号位吃饼干防御型无敌并在 2.5~3RL 开全体无敌，硬扛敌方核爆后反手收割');
    } else {
      tips.push(`当前估算 ${speed.rlText} 发车，1 号位优先承伤防爆破，可按对手核爆轴微调充能魔方`);
    }
    if (ids.has('tia')) {
      tips.push('蒂亚已左置于主 B1 左侧，确保自动释放先手重进 B1');
    }
    return tips.join('；');
  }

  if (burst.sustainType === 'short-burst') {
    tips.push('当前为小红帽有限短轴（仅限前两轮爆发），长线作战建议补齐 20s B1/B2');
  }
  if (ids.has('crown') && ids.has('naga')) {
    tips.push('自动战斗下皇冠配娜迦可稳定触发受治疗攻刃，高压关可手操将皇冠调至最左优先吃满血单奶');
  }
  if (ids.has('tia') && ids.has('naga')) {
    tips.push('自动爆裂请保持蒂亚在最左侧（1 号位），确保按「蒂亚 B1 → 20s B1 → 娜迦 B2 → B3」的 2-1-2 顺序释放');
  }
  if (ids.has('blanc') && ids.has('noir')) {
    const noirSlot = slotById.get('noir');
    if (noirSlot && noirSlot.burstRole === '轴外') {
      tips.push(`黑白兔已激活 20s 爆裂循环，诺亚尔坐 ${noirSlot.slot} 号轴外位即可提供常驻攻刃与装弹光环`);
    } else {
      tips.push('黑白兔已激活 20s 爆裂循环，诺亚尔当前兼任主轴 B3 轮换输出并提供常驻攻刃与装弹光环');
    }
  } else if (ids.has('blanc') && ids.has('rouge')) {
    tips.push('777 联动（布兰儿 + 露姬）已将白兔爆裂 CD 降至 20s，兼顾减 CD、最大生命加成与不屈续航');
  }
  if (ids.has('alice')) {
    tips.push('手操爱丽丝爆裂期速射点放可大幅提升充能与总伤');
  }
  if (ids.has('red-hood') && burst.sustainType !== 'short-burst') {
    tips.push('Boss 斩杀期可手操小红帽连开 B1→B3 吃满自身超高攻刃打瞬时爆发');
  }
  if (ids.has('rapi-red-hood') && burst.burstSlots.b1.includes('rapi-red-hood')) {
    tips.push('拉毗：小红帽当前兼任 20s 爆裂 I 兼副输出，无缝补齐团队减 CD 与循环');
  }
  if (ids.has('helm') && ctx.treasureSet.has('helm')) {
    const helmSlot = slotById.get('helm');
    if (helmSlot && helmSlot.burstRole === '轴外') {
      tips.push(`珍藏品海伦坐 ${helmSlot.slot} 号轴外位即可极速充能并高频回血，高压点名时可切手操开海伦 B3 瞬间抬满全队血线`);
    } else {
      tips.push('珍藏品海伦当前兼任主轴 B3 轮换输出，开爆裂即可提供全队高额吸血与伤害增益');
    }
  }
  if (tips.length === 0) {
    if (synergies.length > 0) {
      tips.push(`核心联动「${synergies[0].name}」已激活，开局手操发射器/狙击速充进首轮爆裂即可`);
    } else {
      tips.push('按 1→5 号位自动左优先释放爆裂，手操队内狙击/发射器角色可显著加快首轮充能速度');
    }
  }
  return tips.slice(0, 2).join('；');
}

/** 从候选池中搜索综合分最高的一支队伍 */
function assembleBestTeam(pool, ctx) {
  if (!pool || pool.length === 0) return null;

  const sortedPool = [...pool].sort((a, b) => getMemberModeScore(b, ctx) - getMemberModeScore(a, ctx));

  if (sortedPool.length <= 5) {
    const picked = sortedPool.slice(0, 5);
    const evaluated = evaluateCandidateTeam(picked, ctx);
    const warnings = [...evaluated.burst.issues];
    if (picked.length < 5) {
      warnings.push(`当前可用妮姬仅 ${picked.length} 名，建议继续扩充 Box 凑齐 5 人满编`);
    }
    const members = arrangeTeamSlots(picked, evaluated.burst, ctx);
    const tplMatch = matchMetaTemplate(picked, ctx.mode, evaluated.burst, ctx.treasureSet, ctx.lookupNikke);
    const avgScore = Math.round(
      picked.reduce((sum, m) => sum + getMemberModeScore(m, ctx), 0) / Math.max(1, picked.length)
    );
    return {
      rawMembers: picked,
      score: Math.min(100, avgScore),
      valid: evaluated.burst.valid,
      sustainType: evaluated.burst.sustainType,
      pattern: evaluated.burst.pattern,
      cycleSeconds: evaluated.burst.cycleSeconds,
      members,
      synergies: evaluated.synergies.map((s) => s.name),
      manualTip: generateManualTip(picked, members, evaluated.burst, evaluated.synergies, ctx),
      pvpSpeed: ctx.mode === 'pvp' ? estimatePvpSpeed(picked, ctx.lookupNikke) : null,
      warnings,
      templateMatched: tplMatch.templateMatched,
      templateSubstituteNote: tplMatch.templateSubstituteNote
    };
  }

  const byId = new Map(sortedPool.map((m) => [m.id, m]));
  const poolIdSet = new Set(sortedPool.map((m) => m.id));
  const poolHasBlancPartner = hasBlancCdPartner(poolIdSet);

  const b1Adv20 = sortedPool.filter((m) => (m.burst === 1 && !isReEnterB1(m) && m.burstCd <= 20) || m.burst === '1or3');
  const b1Adv40 = sortedPool.filter((m) => m.burst === 1 && !isReEnterB1(m) && m.burstCd > 20);
  const b2Eff20 = sortedPool.filter((m) => m.burst === 2 && getEffectiveBurstCd(m, poolIdSet) <= 20);
  const b2Eff40 = sortedPool.filter((m) => m.burst === 2 && m.id !== 'blanc' && m.burstCd === 40);
  const b3All = sortedPool.filter((m) => m.burst === 3 || m.burst === 'all' || m.burst === '1or3');

  const candidates = [];
  const seenKeys = new Set();

  const registerCandidate = (team) => {
    if (!team || team.length !== 5) return;
    const unique = [];
    const s = new Set();
    for (const m of team) {
      if (!m || s.has(m.id)) return;
      s.add(m.id);
      unique.push(m);
    }
    const key = unique
      .map((m) => m.id)
      .sort()
      .join('|');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    candidates.push(unique);
  };

  const completeSeed = (seedMembers) => {
    const team = [...seedMembers];
    const used = new Set(team.map((m) => m.id));

    const tryAdd = (list, count = 1) => {
      let added = 0;
      for (const m of list) {
        if (added >= count || team.length >= 5) break;
        if (used.has(m.id)) continue;
        if (m.id === 'blanc' && !hasBlancCdPartner(used) && !poolHasBlancPartner) continue;
        if (m.id === 'blanc' && !hasBlancCdPartner(used) && team.length >= 4) continue;
        if (m.id === 'tia' && !team.some((x) => (x.burst === 1 && !isReEnterB1(x)) || x.burst === '1or3')) continue;
        used.add(m.id);
        team.push(m);
        added += 1;
        if (m.id === 'blanc' && !hasBlancCdPartner(used) && team.length < 5) {
          const partner = byId.get('noir') || byId.get('rouge');
          if (partner && !used.has(partner.id)) {
            used.add(partner.id);
            team.push(partner);
          }
        }
      }
    };

    const hasAdvB1 = () =>
      team.some(
        (m) =>
          (m.burst === 1 && !isReEnterB1(m)) ||
          m.burst === '1or3' ||
          (m.burst === 'all' && b1Adv20.length === 0)
      );
    const hasValidB2 = () => {
      const b2s = team.filter((m) => m.burst === 2);
      if (b2s.some((m) => getEffectiveBurstCd(m, used) <= 20)) return true;
      if (b2s.filter((m) => m.id !== 'blanc' && m.burstCd <= 40).length >= 2) return true;
      return false;
    };
    const countB3 = () => {
      const hasRegularAdvB1 = team.some((x) => x.burst === 1 && !isReEnterB1(x));
      return team.filter((m) => m.burst === 3 || m.burst === 'all' || (m.burst === '1or3' && hasRegularAdvB1)).length;
    };

    if (!hasAdvB1()) {
      if (b1Adv20.length > 0) tryAdd(b1Adv20, 1);
      else if (b1Adv40.length >= 2) tryAdd(b1Adv40, 2);
      else if (byId.has('red-hood') && !used.has('red-hood')) tryAdd([byId.get('red-hood')], 1);
      else tryAdd(b1Adv40, 1);
    }

    if (!hasValidB2()) {
      if (b2Eff20.length > 0) tryAdd(b2Eff20, 1);
      else if (b2Eff40.length >= 2) tryAdd(b2Eff40, 2);
      else if (byId.has('red-hood') && !used.has('red-hood')) tryAdd([byId.get('red-hood')], 1);
      else tryAdd(b2Eff40, 1);
    }

    const neededB3 = Math.max(0, 2 - countB3());
    if (neededB3 > 0) {
      tryAdd(b3All, neededB3);
    }

    if (team.length < 5) {
      if (ctx.mode === 'pvp') {
        const pvpFillers = [...sortedPool].sort(
          (a, b) => (getMemberModeScore(b, ctx) + b.pvpCharge * 0.4) - (getMemberModeScore(a, ctx) + a.pvpCharge * 0.4)
        );
        // 稀缺 B1/B2 保留时，PVP 补位优先填 B3 避免提前抽走另一队的稀缺 B1/B2
        if (ctx.reserveB1 || ctx.reserveB2 || ctx.reserve40B1 || ctx.reserve40B2) {
          tryAdd(pvpFillers.filter((m) => m.burst === 3), 5 - team.length);
        }
        tryAdd(pvpFillers, 5 - team.length);
      } else {
        tryAdd(b3All, 5 - team.length);
        tryAdd(sortedPool, 5 - team.length);
      }
    }

    for (const m of sortedPool) {
      if (team.length >= 5) break;
      if (!used.has(m.id)) {
        used.add(m.id);
        team.push(m);
      }
    }

    registerCandidate(team);
  };

  // 0. 权威作业模板种子（完整拥有或仅缺 1 人时自动纳入候选对比）
  for (const tpl of META_TEMPLATES) {
    if (!tpl.modes.includes(ctx.mode)) continue;
    const present = tpl.members.map((id) => byId.get(id)).filter(Boolean);
    if (present.length === 5) {
      registerCandidate(present);
    } else if (present.length === 4) {
      completeSeed(present);
    }
  }

  // 1. 协同体系种子
  for (const pack of SYNERGY_PACKS) {
    if (!pack.modes.includes(ctx.mode)) continue;
    if (!pack.members.every((id) => byId.has(id))) continue;
    if (pack.requiresTreasure && !pack.requiresTreasure.every((id) => ctx.treasureSet.has(id))) continue;
    const seed = pack.members.map((id) => byId.get(id));
    completeSeed(seed);
    for (const b1 of b1Adv20.slice(0, 3)) {
      if (!seed.some((x) => x.id === b1.id) && seed.length <= 3) {
        completeSeed([...seed, b1]);
      }
    }
    for (const b2 of b2Eff20.slice(0, 2)) {
      if (!seed.some((x) => x.id === b2.id) && seed.length <= 3) {
        completeSeed([...seed, b2]);
      }
    }
  }

  // 2. 标准 1-1-3 与 1-2-2 网格枚举
  const topB1 = (b1Adv20.length ? b1Adv20 : b1Adv40).slice(0, 5);
  const topB2 = (b2Eff20.length ? b2Eff20 : b2Eff40).slice(0, 5);
  const topB3 = b3All.slice(0, 6);

  for (const b1 of topB1) {
    for (const b2 of topB2) {
      if (b1.id === b2.id) continue;
      if (b2.id === 'blanc') {
        if (b1.id === 'rouge') {
          completeSeed([b1, b2]);
        } else if (byId.has('noir')) {
          completeSeed([b1, b2, byId.get('noir')]);
        }
      } else {
        completeSeed([b1, b2]);
      }
      for (const b3 of topB3.slice(0, 3)) {
        if (b3.id === b1.id || b3.id === b2.id) continue;
        if (b2.id === 'blanc' && b1.id !== 'rouge' && byId.has('noir') && b3.id !== 'noir') {
          completeSeed([b1, b2, byId.get('noir'), b3]);
        } else {
          completeSeed([b1, b2, b3]);
        }
      }
    }
  }

  // 3. 双 40s B2 与双 40s B1 种子
  if (b2Eff40.length >= 2) {
    for (let i = 0; i < Math.min(3, b2Eff40.length); i++) {
      for (let j = i + 1; j < Math.min(4, b2Eff40.length); j++) {
        completeSeed([b2Eff40[i], b2Eff40[j]]);
      }
    }
  }
  if (b1Adv40.length >= 2) {
    completeSeed([b1Adv40[0], b1Adv40[1]]);
  }

  // 4. PVP 专属高速发车种子
  if (ctx.mode === 'pvp') {
    const batteries = sortedPool.filter((m) => m.pvpCharge >= 80).slice(0, 4);
    for (const bat of batteries) {
      completeSeed([bat]);
    }
  }

  completeSeed([]);

  let best = null;
  for (const team of candidates) {
    const ev = evaluateCandidateTeam(team, ctx);
    if (!best || ev.total > best.ev.total) {
      best = { team, ev };
    }
  }

  const picked = best ? best.team : sortedPool.slice(0, 5);
  const ev = best ? best.ev : evaluateCandidateTeam(picked, ctx);
  const members = arrangeTeamSlots(picked, ev.burst, ctx);
  const tplMatch = matchMetaTemplate(picked, ctx.mode, ev.burst, ctx.treasureSet, ctx.lookupNikke);
  const baseAvg = picked.reduce((sum, m) => sum + getMemberModeScore(m, ctx), 0) / picked.length;
  const synergyLift = Math.min(6, ev.synergies.reduce((s, p) => s + p.bonus, 0) * 0.14);
  const finalScore = Math.max(
    10,
    Math.min(100, Math.round(baseAvg + synergyLift - (ev.burst.valid ? 0 : 18)))
  );

  return {
    rawMembers: picked,
    score: finalScore,
    valid: ev.burst.valid,
    sustainType: ev.burst.sustainType,
    pattern: ev.burst.pattern,
    cycleSeconds: ev.burst.cycleSeconds,
    members,
    synergies: ev.synergies.map((s) => s.name),
    manualTip: generateManualTip(picked, members, ev.burst, ev.synergies, ctx),
    pvpSpeed: ctx.mode === 'pvp' ? estimatePvpSpeed(picked, ctx.lookupNikke) : null,
    warnings: [...ev.burst.issues],
    templateMatched: tplMatch.templateMatched,
    templateSubstituteNote: tplMatch.templateSubstituteNote
  };
}

/** 构造严格互斥的多队阵容（单人突袭 5 队 / 联盟突袭 3 刀 / 特竞 3 队） */
function buildDisjointTeams(ownedNikkes, targetCount, labels, baseCtx) {
  const usedIds = new Set();
  const teams = [];

  for (let i = 0; i < targetCount; i++) {
    const available = ownedNikkes.filter((n) => !usedIds.has(n.id));
    if (available.length < 5) break;

    const remainingAfter = Math.min(targetCount - i - 1, Math.floor((available.length - 5) / 5));
    const availIds = new Set(available.map((n) => n.id));
    const pure20B1Count = available.filter((n) => n.burst === 1 && !isReEnterB1(n) && n.burstCd <= 20).length;
    const rapiAsB1Count = availIds.has('rapi-red-hood') ? 1 : 0;
    const pair40B1Count = Math.floor(available.filter((n) => n.burst === 1 && !isReEnterB1(n) && n.burstCd === 40).length / 2);
    const availB1Capacity = pure20B1Count + rapiAsB1Count + pair40B1Count;

    const eff20B2Count = available.filter((n) => n.burst === 2 && getEffectiveBurstCd(n, availIds) <= 20).length;
    const pair40B2Count = Math.floor(available.filter((n) => n.burst === 2 && n.id !== 'blanc' && n.burstCd === 40).length / 2);
    const availB2Capacity = eff20B2Count + pair40B2Count;

    const teamCtx = {
      ...baseCtx,
      reserveB1: remainingAfter > 0 && availB1Capacity <= remainingAfter + 1,
      reserve40B1: remainingAfter > 0 && pair40B1Count > 0 && availB1Capacity <= remainingAfter + 1,
      reserveRapiAsB1: remainingAfter > 0 && rapiAsB1Count > 0 && pure20B1Count + pair40B1Count <= remainingAfter,
      reserveB2: remainingAfter > 0 && availB2Capacity <= remainingAfter + 1,
      reserve40B2: remainingAfter > 0 && pair40B2Count > 0 && availB2Capacity <= remainingAfter + 1,
      preserveBlancPartner:
        remainingAfter > 0 &&
        availIds.has('blanc') &&
        ((availIds.has('noir') ? 1 : 0) + (availIds.has('rouge') ? 1 : 0) === 1)
    };

    const built = assembleBestTeam(available, teamCtx);
    if (!built) break;

    for (const m of built.rawMembers) {
      usedIds.add(m.id);
    }

    const label = labels[i] || { name: `第 ${i + 1} 队`, tag: '轮换队' };
    teams.push({
      name: label.name,
      tag: label.tag,
      score: built.score,
      valid: built.valid,
      sustainType: built.sustainType,
      pattern: built.pattern,
      cycleSeconds: built.cycleSeconds,
      members: built.members,
      synergies: built.synergies,
      manualTip: built.manualTip,
      pvpSpeed: built.pvpSpeed,
      warnings: built.warnings,
      templateMatched: built.templateMatched,
      templateSubstituteNote: built.templateSubstituteNote
    });
  }

  const checkSeen = new Set();
  let sharedConflictCount = 0;
  for (const t of teams) {
    for (const m of t.members) {
      if (checkSeen.has(m.id)) sharedConflictCount += 1;
      checkSeen.add(m.id);
    }
  }

  return { teams, sharedConflictCount };
}

/** 生成缺卡诊断与资源投入优先级 */
function buildDiagnosis(ownedNikkes, server, treasureSet, limitBreaks = {}, effectiveRoster = NIKKE_ROSTER, lookupNikke = getNikkeById) {
  const ownedSet = new Set(ownedNikkes.map((n) => n.id));
  const serverRoster = effectiveRoster.filter((n) => Array.isArray(n.servers) && n.servers.includes(server));
  const missingKeyTargets = [];
  const addedMissing = new Set();

  const pushMissing = (id, reason, unlocksSynergy) => {
    if (ownedSet.has(id) || addedMissing.has(id)) return;
    const n = lookupNikke(id);
    if (!n || !Array.isArray(n.servers) || !n.servers.includes(server)) return;
    addedMissing.add(id);
    missingKeyTargets.push({
      id: n.id,
      nameCn: n.nameCn,
      reason,
      unlocksSynergy
    });
  };

  for (const pack of SYNERGY_PACKS) {
    if (pack.members.length !== 2) continue;
    const [a, b] = pack.members;
    const na = lookupNikke(a);
    const nb = lookupNikke(b);
    if (!na || !nb || !na.servers.includes(server) || !nb.servers.includes(server)) continue;

    if ((pack.id === 'blanc-noir' || pack.id === 'blanc-rouge') && ownedSet.has('blanc') && hasBlancCdPartner(ownedSet)) {
      continue;
    }

    const reqTreasures = pack.requiresTreasure || [];
    const describeActivation = (ownedMember, missingMember) => {
      if (reqTreasures.length === 0) {
        return `已拥有 ${ownedMember.nameCn}，补齐 ${missingMember.nameCn} 立即可激活核心联动：${pack.reason}`;
      }
      const missingTreasureOwned = reqTreasures.filter((tid) => tid === ownedMember.id && !treasureSet.has(tid));
      const missingTreasureTarget = reqTreasures.filter((tid) => tid === missingMember.id);
      if (missingTreasureOwned.length > 0) {
        return `已拥有 ${ownedMember.nameCn}（尚未开启珍藏品），补齐 ${missingMember.nameCn} 并为 ${ownedMember.nameCn} 开启珍藏品后可激活核心联动：${pack.reason}`;
      }
      if (missingTreasureTarget.length > 0) {
        return `已拥有 ${ownedMember.nameCn}，补齐 ${missingMember.nameCn} 并开启其珍藏品后可激活核心联动：${pack.reason}`;
      }
      return `已拥有 ${ownedMember.nameCn}（已开珍藏品），补齐 ${missingMember.nameCn} 立即可激活核心联动：${pack.reason}`;
    };

    if (ownedSet.has(a) && !ownedSet.has(b)) {
      pushMissing(b, describeActivation(na, nb), pack.name);
    } else if (ownedSet.has(b) && !ownedSet.has(a)) {
      pushMissing(a, describeActivation(nb, na), pack.name);
    }
  }

  const metaPriorityIds =
    server === 'global'
      ? ['crown', 'little-mermaid', 'rapi-red-hood', 'cinderella', 'red-hood', 'scarlet-black-shadow', 'liter', 'naga', 'modernia', 'alice', 'grave', 'rouge', 'jackal']
      : ['little-mermaid', 'rapi-red-hood', 'cinderella', 'liter', 'red-hood', 'scarlet-black-shadow', 'modernia', 'naga', 'tia', 'blanc', 'noir', 'rouge', 'dorothy', 'alice', 'scarlet', 'helm', 'jackal'];

  for (const id of metaPriorityIds) {
    if (missingKeyTargets.length >= 6) break;
    const n = lookupNikke(id);
    if (!n || !Array.isArray(n.servers) || !n.servers.includes(server) || ownedSet.has(id)) continue;
    const note =
      server === 'cn' && n.cnBuffNote
        ? `国服版本核心人权：${n.cnBuffNote}`
        : `全玩法高泛用核心（推图 ${n.scores.campaign} / 突袭 ${n.scores.raid}），极大幅度提升多队上限`;
    pushMissing(id, note, '泛用人权核心');
  }

  const rankedOwned = ownedNikkes
    .map((n) => {
      const hasT = treasureSet.has(n.id);
      const eff = getEffectiveScores(n, server, hasT);
      const lbBoost = getLimitBreakBonus(n.id, limitBreaks) * 0.4;
      const composite = eff.campaign * 0.3 + eff.boss * 0.25 + eff.raid * 0.25 + eff.pvp * 0.1 + eff.tower * 0.1 + lbBoost;
      return { nikke: n, eff, composite, hasT };
    })
    .sort((a, b) => b.composite - a.composite)
    .slice(0, 10);

  const upgradePriority = rankedOwned.map(({ nikke, composite, hasT }) => {
    const tier = composite >= 92 ? 'T0' : composite >= 84 ? 'T1' : 'T2';
    let reason = '';
    if (hasT && nikke.hasTreasure) {
      reason = `已开启珍藏品：${nikke.treasureNote}`;
    } else if (server === 'cn' && nikke.cnBuffNote) {
      reason = nikke.cnBuffNote;
    } else if (nikke.hasTreasure) {
      reason = `多玩法主力，且开放珍藏品（${nikke.treasureNote}），建议优先投入珍藏品与技能书`;
    } else if (tier === 'T0') {
      reason = '全玩法绝对核心，技能书与 T10 企业装词条最高优先级拉满';
    } else if (tier === 'T1') {
      reason = '突袭/拦截/企业塔主力拼图，建议技能点至推荐档位并洗出核心词条';
    } else {
      reason = '特定玩法或过渡期实用角色，资源宽裕时补足关键技能即可';
    }

    return {
      id: nikke.id,
      nameCn: nikke.nameCn,
      tier,
      skills: nikke.buildHint.skills,
      olLines: [...nikke.buildHint.olLines],
      cube: nikke.buildHint.cube,
      reason
    };
  });

  if (missingKeyTargets.length === 0 && serverRoster.length > 0) {
    const fallback = serverRoster.find((n) => !ownedSet.has(n.id));
    if (fallback) {
      pushMissing(fallback.id, '进一步扩充 Box 深度以应对单人突袭 5 队与属性克制', '多队深度补强');
    }
  }

  return {
    missingKeyTargets: missingKeyTargets.slice(0, 6),
    upgradePriority
  };
}

/**
 * 唯一权威六大玩法全自动配队入口
 * @param {{ ownedIds?: string[], server?: 'cn'|'global', treasureIds?: string[], bossElement?: 'all'|'fire'|'water'|'wind'|'electric'|'iron', limitBreaks?: Record<string, number>, interceptionBoss?: string, overrideIds?: string[], roster?: Array<object>|null }} params
 */
export function buildAllModeSquads({
  ownedIds = [],
  server = 'cn',
  treasureIds = [],
  bossElement = 'all',
  limitBreaks = {},
  interceptionBoss = 'all',
  overrideIds = [],
  roster = null
} = {}) {
  const srv = server === 'global' ? 'global' : 'cn';
  const effectiveRoster = Array.isArray(roster) && roster.length > 0 ? roster : NIKKE_ROSTER;
  const rosterMap = new Map(effectiveRoster.map((n) => [n.id, n]));
  const lookupNikke = (id) => rosterMap.get(id) || getNikkeById(id);
  const overrideSet = new Set(Array.isArray(overrideIds) ? overrideIds.filter((x) => typeof x === 'string') : []);

  const bossMeta =
    INTERCEPTION_BOSSES.find((b) => b.id === interceptionBoss) || INTERCEPTION_BOSSES[0];
  const validBossElem =
    bossMeta.id !== 'all'
      ? bossMeta.weakElement
      : bossElement && ELEMENT_META[bossElement]
        ? bossElement
        : 'all';
  const treasureSet = new Set(Array.isArray(treasureIds) ? treasureIds : []);
  const safeLimitBreaks = limitBreaks && typeof limitBreaks === 'object' ? limitBreaks : {};

  const uniqueOwned = [];
  const seenOwned = new Set();
  for (const id of Array.isArray(ownedIds) ? ownedIds : []) {
    if (seenOwned.has(id)) continue;
    const n = lookupNikke(id);
    if (!n) continue;
    const inServer = Array.isArray(n.servers) && n.servers.includes(srv);
    if (!inServer && !overrideSet.has(id)) continue;
    seenOwned.add(id);
    uniqueOwned.push(n);
  }

  const ownedCount = uniqueOwned.length;
  const baseCtx = {
    server: srv,
    treasureSet,
    bossElement: validBossElem,
    interceptionBoss: bossMeta.id,
    limitBreaks: safeLimitBreaks,
    lookupNikke
  };

  // 1. 主线推图
  const campaignTeams = [];
  if (ownedCount > 0) {
    const mainCamp = assembleBestTeam(uniqueOwned, { ...baseCtx, mode: 'campaign' });
    if (mainCamp) {
      campaignTeams.push({
        name: '主线越战主力队',
        tag: '通解推图',
        score: mainCamp.score,
        valid: mainCamp.valid,
        sustainType: mainCamp.sustainType,
        pattern: mainCamp.pattern,
        cycleSeconds: mainCamp.cycleSeconds,
        members: mainCamp.members,
        synergies: mainCamp.synergies,
        manualTip: mainCamp.manualTip,
        pvpSpeed: null,
        warnings: mainCamp.warnings,
        templateMatched: mainCamp.templateMatched,
        templateSubstituteNote: mainCamp.templateSubstituteNote
      });

      if (ownedCount >= 10) {
        const mainCore = new Set(mainCamp.rawMembers.slice(0, 3).map((m) => m.id));
        const altPool = uniqueOwned.filter((m) => !mainCore.has(m.id));
        if (altPool.length >= 5) {
          const altCamp = assembleBestTeam(altPool, { ...baseCtx, mode: 'campaign' });
          if (altCamp && altCamp.valid) {
            campaignTeams.push({
              name: '清杂/生存备选变阵',
              tag: '备选方案',
              score: altCamp.score,
              valid: altCamp.valid,
              sustainType: altCamp.sustainType,
              pattern: altCamp.pattern,
              cycleSeconds: altCamp.cycleSeconds,
              members: altCamp.members,
              synergies: altCamp.synergies,
              manualTip: altCamp.manualTip,
              pvpSpeed: null,
              warnings: altCamp.warnings,
              templateMatched: altCamp.templateMatched,
              templateSubstituteNote: altCamp.templateSubstituteNote
            });
          }
        }
      }
    }
  }

  // 2. 拦截战（异常拦截 5 大 Boss 专属特化 + 弱点属性直接加权）
  const interceptionTeams = [];
  const bossElemLabel =
    bossMeta.id !== 'all'
      ? `异常拦截 · ${bossMeta.nameCn}（${bossMeta.mechanicTag}，优先${ELEMENT_META[bossMeta.weakElement].name}属性输出）`
      : validBossElem === 'all'
        ? '全属性通用'
        : `Boss 弱点属性：${ELEMENT_META[validBossElem].name}（优先选用${ELEMENT_META[validBossElem].name}属性输出）`;
  if (ownedCount > 0) {
    const mainBoss = assembleBestTeam(uniqueOwned, { ...baseCtx, mode: 'interception' });
    if (mainBoss) {
      interceptionTeams.push({
        name:
          bossMeta.id !== 'all'
            ? `${bossMeta.nameCn}特攻攻坚队`
            : validBossElem === 'all'
              ? '拦截战主力攻坚队'
              : `${ELEMENT_META[validBossElem].name}弱点特攻队`,
        tag:
          bossMeta.id !== 'all'
            ? bossMeta.mechanicTag
            : validBossElem === 'all'
              ? '通用攻坚'
              : `${ELEMENT_META[validBossElem].name}克制输出`,
        score: mainBoss.score,
        valid: mainBoss.valid,
        sustainType: mainBoss.sustainType,
        pattern: mainBoss.pattern,
        cycleSeconds: mainBoss.cycleSeconds,
        members: mainBoss.members,
        synergies: mainBoss.synergies,
        manualTip: mainBoss.manualTip,
        pvpSpeed: null,
        warnings: mainBoss.warnings,
        templateMatched: mainBoss.templateMatched,
        templateSubstituteNote: mainBoss.templateSubstituteNote
      });
    }
  }

  // 3. 单人突袭 5 队（严格互斥，0 重复）
  const soloLabels = [
    { name: '一队 · 核心王牌', tag: '主力 1 队' },
    { name: '二队 · 强势体系', tag: '主力 2 队' },
    { name: '三队 · 稳定爆发', tag: '核心 3 队' },
    { name: '四队 · 机制补位', tag: '补伤 4 队' },
    { name: '五队 · 残局收尾', tag: '收尾 5 队' }
  ];
  const soloRes = buildDisjointTeams(uniqueOwned, 5, soloLabels, { ...baseCtx, mode: 'soloRaid' });
  const soloMissingNotice =
    soloRes.teams.length < 5
      ? `当前 Box 共可组建 ${soloRes.teams.length} 支满编互斥队伍，还需至少 ${Math.max(0, 25 - ownedCount)} 名角色（及配套 20s B1/B2）方可凑齐单人突袭 5 队`
      : '';

  // 4. 联盟突袭 3 刀（严格互斥，0 重复）
  const unionLabels = [
    { name: '第一刀 · 斩杀主力', tag: '主刀 1' },
    { name: '第二刀 · 核心体系', tag: '主刀 2' },
    { name: '第三刀 · 稳定收割', tag: '收尾 3' }
  ];
  const unionRes = buildDisjointTeams(uniqueOwned, 3, unionLabels, { ...baseCtx, mode: 'unionRaid' });
  const unionMissingNotice =
    unionRes.teams.length < 3
      ? `当前 Box 共可组建 ${unionRes.teams.length} 刀满编互斥队伍，凑齐联盟突袭 3 刀至少需要 15 名角色`
      : '';

  // 5. 竞技场 PVP（新手竞技场 1 队 + 特殊竞技场 3 队严格互斥）
  let rookieTeam = null;
  if (ownedCount > 0) {
    const rBuilt = assembleBestTeam(uniqueOwned, { ...baseCtx, mode: 'pvp' });
    if (rBuilt) {
      rookieTeam = {
        name: '新手竞技场 · 最强防守/进攻队',
        tag: rBuilt.pvpSpeed ? `${rBuilt.pvpSpeed.rlText} 发车` : 'PVP 主力',
        score: rBuilt.score,
        valid: rBuilt.valid,
        sustainType: rBuilt.sustainType,
        pattern: rBuilt.pattern,
        cycleSeconds: rBuilt.cycleSeconds,
        members: rBuilt.members,
        synergies: rBuilt.synergies,
        manualTip: rBuilt.manualTip,
        pvpSpeed: rBuilt.pvpSpeed,
        warnings: rBuilt.warnings,
        templateMatched: rBuilt.templateMatched,
        templateSubstituteNote: rBuilt.templateSubstituteNote
      };
    }
  }
  const spLabels = [
    { name: '特竞一队 · 极速先手', tag: 'SP 1 队' },
    { name: '特竞二队 · 防守反打', tag: 'SP 2 队' },
    { name: '特竞三队 · 奇袭收割', tag: 'SP 3 队' }
  ];
  const spRes = buildDisjointTeams(uniqueOwned, 3, spLabels, { ...baseCtx, mode: 'pvp' });

  // 6. 四大企业塔
  const towers = {};
  for (const mfrId of ['elysion', 'missilis', 'tetra', 'pilgrim']) {
    const mfrMeta = MANUFACTURER_META[mfrId];
    const mfrPool = uniqueOwned.filter((n) => n.manufacturer === mfrId);
    if (mfrPool.length === 0) {
      towers[mfrId] = {
        name: `${mfrMeta.name}企业塔`,
        tag: mfrMeta.shortName,
        score: 0,
        valid: false,
        sustainType: 'invalid',
        pattern: '0-0-0',
        cycleSeconds: 0,
        members: [],
        synergies: [],
        manualTip: `暂未录入${mfrMeta.name} SSR 妮姬，无法编队爬塔`,
        pvpSpeed: null,
        warnings: [`当前 Box 暂无${mfrMeta.name}角色`],
        templateMatched: null,
        templateSubstituteNote: null
      };
    } else {
      const built = assembleBestTeam(mfrPool, { ...baseCtx, mode: 'tower' });
      towers[mfrId] = {
        name: `${mfrMeta.name}企业塔`,
        tag: `${mfrMeta.shortName} (${mfrPool.length}人可选)`,
        score: built.score,
        valid: built.valid,
        sustainType: built.sustainType,
        pattern: built.pattern,
        cycleSeconds: built.cycleSeconds,
        members: built.members,
        synergies: built.synergies,
        manualTip: built.manualTip,
        pvpSpeed: null,
        warnings: built.warnings,
        templateMatched: built.templateMatched,
        templateSubstituteNote: built.templateSubstituteNote
      };
    }
  }

  const diagnosis = buildDiagnosis(uniqueOwned, srv, treasureSet, safeLimitBreaks, effectiveRoster, lookupNikke);

  return {
    server: srv,
    ownedCount,
    modes: {
      campaign: {
        title: '主线推图',
        subtitle: '自动左优先爆裂排阵，兼顾跨战力清杂与持续续航',
        teams: campaignTeams
      },
      interception: {
        title: '拦截战',
        subtitle: `针对异常拦截/特殊拦截 Boss 输出攻坚 · ${bossElemLabel}`,
        bossElement: validBossElem,
        bossMeta: { ...bossMeta },
        teams: interceptionTeams
      },
      soloRaid: {
        title: '单人突袭 5 队',
        subtitle: '5 支队伍严格互斥（0 重复妮姬），优先保证每队 20s 不断档',
        teams: soloRes.teams,
        sharedConflictCount: soloRes.sharedConflictCount,
        missingNotice: soloMissingNotice
      },
      unionRaid: {
        title: '联盟突袭 3 刀',
        subtitle: '3 刀高爆阵容严格互斥（0 重复妮姬），追求短轴高伤斩杀',
        teams: unionRes.teams,
        sharedConflictCount: unionRes.sharedConflictCount,
        missingNotice: unionMissingNotice
      },
      pvp: {
        title: '竞技场 PVP',
        subtitle: '1 号位优先承伤/反伤位，自动估算 2RL~4RL+ 发车轴，特竞 3 队严格互斥',
        rookieTeam,
        spTeams: spRes.teams,
        sharedConflictCount: spRes.sharedConflictCount
      },
      tower: {
        title: '企业塔 4 塔',
        subtitle: '按极乐净土 / 米西利斯 / 泰特拉 / 朝圣者分别配出最优爬塔阵容',
        towers
      }
    },
    diagnosis
  };
}
