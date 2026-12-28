/**
 * 胜利女神：妮姬（NIKKE）双服权威角色库
 * 覆盖：国服《胜利女神：新的希望》(cn) & 国际服《GODDESS OF VICTORY: NIKKE》(global)
 * 纯标准 ESM，零 Node 专属依赖，供浏览器端与 Node 服务端直接复用。
 */

export const SERVERS = {
  cn: { id: 'cn', name: '国服 · 新的希望', shortName: '国服' },
  global: { id: 'global', name: '国际服 · NIKKE', shortName: '国际服' }
};

export const ELEMENTS = ['fire', 'water', 'wind', 'electric', 'iron'];

export const ELEMENT_META = {
  fire: { id: 'fire', name: '燃烧', weakTo: 'water', color: '#EF4444' },
  water: { id: 'water', name: '水冷', weakTo: 'electric', color: '#3B82F6' },
  wind: { id: 'wind', name: '风压', weakTo: 'fire', color: '#10B981' },
  electric: { id: 'electric', name: '电击', weakTo: 'iron', color: '#8B5CF6' },
  iron: { id: 'iron', name: '铁甲', weakTo: 'wind', color: '#D97706' }
};

export const MANUFACTURERS = ['elysion', 'missilis', 'tetra', 'pilgrim', 'abnormal'];

export const MANUFACTURER_META = {
  elysion: { id: 'elysion', name: '极乐净土', shortName: '极乐', color: '#2563EB' },
  missilis: { id: 'missilis', name: '米西利斯', shortName: '米西', color: '#7C3AED' },
  tetra: { id: 'tetra', name: '泰特拉', shortName: '泰特拉', color: '#EC4899' },
  pilgrim: { id: 'pilgrim', name: '朝圣者', shortName: '朝圣', color: '#D97706' },
  abnormal: { id: 'abnormal', name: '反常', shortName: '反常', color: '#059669' }
};

export const WEAPON_META = {
  AR: { id: 'AR', name: '步枪', shortName: '步枪' },
  SMG: { id: 'SMG', name: '冲锋枪', shortName: '冲锋' },
  SG: { id: 'SG', name: '霰弹枪', shortName: '霰弹' },
  SR: { id: 'SR', name: '狙击步枪', shortName: '狙击' },
  RL: { id: 'RL', name: '发射器', shortName: '火箭' },
  MG: { id: 'MG', name: '机枪', shortName: '机枪' }
};

/**
 * 权威 SSR 妮姬角色数据（104 名常用与核心 SSR）
 * 严格遵循统一数据契约
 */
export const NIKKE_ROSTER = [
  // ==================== 朝圣者 / 超标准核心 (Pilgrim & Overspec) ====================
  {
    id: 'crown',
    nameCn: '皇冠',
    nameGlobal: 'Crown',
    aliases: ['国王', '王冠', '皇冠王', '克劳恩'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'shield', 'taunt', 'sustain', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 99, boss: 99, raid: 99, pvp: 78, tower: 99 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['装弹数', '攻击力', '优越代码'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'rapi-red-hood',
    nameCn: '拉毗：小红帽',
    nameGlobal: 'Rapi: Red Hood',
    aliases: ['帽毗', '红帽拉毗', '超标准拉毗', '拉毗小红帽', '小红帽拉毗', 'rapi rh', 'rapiredhood'],
    burst: '1or3',
    burstCd: 20,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'cdr', 'buffer', 'flex-burst'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 99, boss: 99, raid: 99, pvp: 82, tower: 99 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方 / 战术巨熊'
    }
  },
  {
    id: 'little-mermaid',
    nameCn: '小美人鱼',
    nameGlobal: 'Little Mermaid',
    aliases: ['塞壬', '美人鱼', '人鱼', 'Siren', '小人鱼'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'wind',
    manufacturer: 'pilgrim',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['cdr', 'buffer', 'sub-dps', 'focus-fire'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 99, boss: 98, raid: 99, pvp: 84, tower: 99 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['装弹数', '攻击力', '优越代码'],
      cube: '补弹魔方 / 充能魔方'
    }
  },
  {
    id: 'cinderella',
    nameCn: '灰姑娘',
    nameGlobal: 'Cinderella',
    aliases: ['阿纳奇奥尔', '安娜', '玻璃鞋', '水晶鞋', 'Anachiro'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'pilgrim',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'boss-killer', 'electric-core'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 95, boss: 99, raid: 99, pvp: 92, tower: 98 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数', '暴击率'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },
  {
    id: 'red-hood',
    nameCn: '小红帽',
    nameGlobal: 'Red Hood',
    aliases: ['红帽', '大红帽', 'RH', '小红帽本体'],
    burst: 'all',
    burstCd: 40,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服保留全阶段爆裂机制并优化蓄力倍率曲线，开荒与跨战力推图依旧是全服第一梯队核心。',
    roles: ['dps', 'pierce', 'buffer', 'flex-burst', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 76,
    scores: { campaign: 98, boss: 97, raid: 97, pvp: 88, tower: 99 },
    cnScores: { campaign: 99, boss: 98, raid: 98, pvp: 90, tower: 99 },
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'scarlet-black-shadow',
    nameCn: '红莲：暗影',
    nameGlobal: 'Scarlet: Black Shadow',
    aliases: ['黑莲', '暗影红莲', '暗莲', 'SBS', '黑红莲', '红莲暗影'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'wind',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'distributed-dmg', 'boss-killer', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 98, boss: 98, raid: 99, pvp: 84, tower: 98 },
    cnScores: { campaign: 99, boss: 99, raid: 99, pvp: 85, tower: 99 },
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'modernia',
    nameCn: '神罚',
    nameGlobal: 'Modernia',
    aliases: ['玛丽安', '莫德尼亚', '摩托', '机枪神'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服主线推图清杂与拦截战常青树，无须复杂手操即可提供极稳长轴火力。',
    roles: ['dps', 'aoe', 'off-burst-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 42,
    scores: { campaign: 96, boss: 92, raid: 92, pvp: 60, tower: 96 },
    cnScores: { campaign: 98, boss: 94, raid: 94, pvp: 62, tower: 97 },
    buildHint: {
      skills: '10/10/7',
      olLines: ['攻击力', '装弹数', '优越代码', '命中率'],
      cube: '补弹魔方 / 命中魔方'
    }
  },
  {
    id: 'grave',
    nameCn: '格拉维',
    nameGlobal: 'Grave',
    aliases: ['坟墓', '棺材姐', '格雷夫', '面具姐'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'fire',
    manufacturer: 'pilgrim',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'pierce-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 60,
    scores: { campaign: 93, boss: 96, raid: 97, pvp: 70, tower: 95 },
    cnScores: null,
    buildHint: {
      skills: '7/10/10',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'dorothy',
    nameCn: '桃乐丝',
    nameGlobal: 'Dorothy',
    aliases: ['桃子', 'doro', '多萝西', '桃乐西'],
    burst: 1,
    burstCd: 20,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服核心特调加强：提高烙印引爆倍率并优化末弹减 CD 触发手感，水冷攻坚与朝圣塔优先级大增。',
    roles: ['cdr', 'sub-dps', 'parts-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 86, boss: 90, raid: 91, pvp: 66, tower: 92 },
    cnScores: { campaign: 93, boss: 95, raid: 95, pvp: 72, tower: 96 },
    buildHint: {
      skills: '10/7/10',
      olLines: ['攻击力', '优越代码', '暴击率（切忌洗装弹）'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'scarlet',
    nameCn: '红莲',
    nameGlobal: 'Scarlet',
    aliases: ['酒鬼', '剑圣', '原皮红莲', '老红莲', '刀妹'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服前期开荒与竞技场反伤核爆双料王牌，配豺狼依旧是 PVP 最强先手组合之一。',
    roles: ['dps', 'aoe', 'pvp-reflect', 'pvp-nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 91, boss: 89, raid: 90, pvp: 98, tower: 94 },
    cnScores: { campaign: 95, boss: 92, raid: 93, pvp: 99, tower: 96 },
    buildHint: {
      skills: '10/4/10',
      olLines: ['装弹数', '攻击力', '优越代码'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'snow-white',
    nameCn: '白雪公主',
    nameGlobal: 'Snow White',
    aliases: ['白雪', '大白雪', '七矮人', '一炮超人'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服特调优化一炮蓄力速度与基础倍率，搭配拐核秒杀多判定 Boss 表现更稳。',
    roles: ['dps', 'pierce', 'boss-killer', 'nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 83, boss: 92, raid: 93, pvp: 58, tower: 90 },
    cnScores: { campaign: 89, boss: 95, raid: 96, pvp: 64, tower: 94 },
    buildHint: {
      skills: '4/7/10',
      olLines: ['攻击力', '优越代码', '暴击率', '蓄力伤害'],
      cube: '换弹魔方 / 蓄伤魔方'
    }
  },
  {
    id: 'snow-white-innocent-days',
    nameCn: '白雪公主：纯真年代',
    nameGlobal: 'Snow White: Innocent Days',
    aliases: ['幼白雪', '小白雪', '纯真白雪', '白雪纯真', '白雪公主纯真年代', 'smol white'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'aoe', 'off-burst-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 55,
    scores: { campaign: 82, boss: 76, raid: 78, pvp: 60, tower: 84 },
    cnScores: { campaign: 85, boss: 79, raid: 81, pvp: 62, tower: 87 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'rapunzel',
    nameCn: '长发公主',
    nameGlobal: 'Rapunzel',
    aliases: ['长发', '修女', '复活奶', '色修女'],
    burst: 1,
    burstCd: 60,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'resurrect', 'pvp-battery', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 84,
    scores: { campaign: 85, boss: 82, raid: 80, pvp: 91, tower: 88 },
    cnScores: { campaign: 88, boss: 85, raid: 82, pvp: 92, tower: 91 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['蓄力速度', '最大体力', '防御力'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'noah',
    nameCn: '诺雅',
    nameGlobal: 'Noah',
    aliases: ['小屁孩', '雌小鬼', '无敌盾', '诺亚'],
    burst: 2,
    burstCd: 40,
    weapon: 'RL',
    element: 'wind',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'invuln', 'pvp-tank', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 86,
    scores: { campaign: 76, boss: 80, raid: 78, pvp: 98, tower: 86 },
    cnScores: { campaign: 78, boss: 82, raid: 80, pvp: 98, tower: 89 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['防御力', '最大体力', '蓄力速度'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'mihara-bonding-chain',
    nameCn: '米哈拉：羁绊锁链',
    nameGlobal: 'Mihara: Bonding Chain',
    aliases: ['超标准米哈拉', '羁绊米哈拉', '锁链米哈拉', '米哈拉羁绊锁链'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'sustained-dmg', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 48,
    scores: { campaign: 92, boss: 96, raid: 97, pvp: 64, tower: 96 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'harran',
    nameCn: '哈兰',
    nameGlobal: 'Harran',
    aliases: ['乌鸦女', '病毒姐', '哈兰姐'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'electric',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '国服前中期推图清小怪手感流畅，朝圣塔前期好用的替代爆发位。',
    roles: ['dps', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 76, boss: 70, raid: 70, pvp: 66, tower: 80 },
    cnScores: { campaign: 83, boss: 75, raid: 74, pvp: 70, tower: 85 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '蓄力速度', '优越代码'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'isabel',
    nameCn: '伊莎贝尔',
    nameGlobal: 'Isabel',
    aliases: ['病娇', '伊莎', '飞天女'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'pilgrim',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 62,
    scores: { campaign: 66, boss: 72, raid: 72, pvp: 56, tower: 74 },
    cnScores: { campaign: 70, boss: 75, raid: 75, pvp: 58, tower: 78 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'nihilister',
    nameCn: '尼希利斯塔',
    nameGlobal: 'Nihilister',
    aliases: ['火龙', '龙妈', '尼希'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['sub-dps', 'pierce'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 70,
    scores: { campaign: 72, boss: 74, raid: 73, pvp: 68, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '4/4/7',
      olLines: ['攻击力', '蓄力速度', '装弹数'],
      cube: '蓄速魔方'
    }
  },

  // ==================== 核心辅助与铁三角 (B1/B2 Meta Staples) ====================
  {
    id: 'liter',
    nameCn: '丽塔',
    nameGlobal: 'Liter',
    aliases: ['老太婆', '奶狗', '工程萝莉', '丽塔奶奶', '莉塔'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服开荒与长线绝对第一 B1：减 CD + 掩体修复 + 高额全队攻刃三位一体。',
    roles: ['cdr', 'buffer', 'cover-repair'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 48,
    scores: { campaign: 97, boss: 97, raid: 97, pvp: 66, tower: 99 },
    cnScores: { campaign: 99, boss: 99, raid: 99, pvp: 70, tower: 99 },
    buildHint: {
      skills: '10/4/10',
      olLines: ['装弹数', '防御力', '最大体力'],
      cube: '充能魔方 / 补弹魔方'
    }
  },
  {
    id: 'd-killer-wife',
    nameCn: 'D：杀手妻子',
    nameGlobal: 'D: Killer Wife',
    aliases: ['杀妻D', '黑D', '妻子D', '人妻D', 'DKW', '杀手妻子', 'D杀手妻子'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['cdr', 'buffer', 'pierce-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 93, boss: 95, raid: 96, pvp: 66, tower: 98 },
    cnScores: { campaign: 95, boss: 96, raid: 97, pvp: 68, tower: 98 },
    buildHint: {
      skills: '7/10/7',
      olLines: ['装弹数', '蓄力速度', '攻击力'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'rouge',
    nameCn: '露姬',
    nameGlobal: 'Rouge',
    aliases: ['兔女郎荷官', '红桃', '发牌员', '鲁日'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['cdr', 'buffer', 'hp-buffer', 'electric-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 66,
    scores: { campaign: 92, boss: 96, raid: 97, pvp: 72, tower: 97 },
    cnScores: null,
    buildHint: {
      skills: '10/10/7',
      olLines: ['最大体力', '蓄力速度', '装弹数'],
      cube: '活力魔方 / 蓄速魔方'
    }
  },
  {
    id: 'naga',
    nameCn: '娜迦',
    nameGlobal: 'Naga',
    aliases: ['黑JK', '黑皮JK', '娜嘉', '那迦'],
    burst: 2,
    burstCd: 20,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服黑白 JK 体系核心副手，兼具高频治疗、掩体回复与核心增伤。',
    roles: ['buffer', 'healer', 'cover-repair', 'core-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 62,
    scores: { campaign: 97, boss: 98, raid: 98, pvp: 68, tower: 98 },
    cnScores: { campaign: 98, boss: 98, raid: 98, pvp: 70, tower: 99 },
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方 / 换弹魔方'
    }
  },
  {
    id: 'tia',
    nameCn: '蒂亚',
    nameGlobal: 'Tia',
    aliases: ['白JK', '龙妹JK', '甜食JK', '提亚'],
    burst: 1,
    burstCd: 40,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服黑白 JK 爆裂启动器：开启 B1 后重进 B1，必须与 20s B1 组成 2-1-2 合法循环。',
    roles: ['buffer', 'shield', 'taunt', 're-enter-b1'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 94, boss: 95, raid: 95, pvp: 74, tower: 96 },
    cnScores: { campaign: 96, boss: 96, raid: 96, pvp: 76, tower: 97 },
    buildHint: {
      skills: '10/4/4',
      olLines: ['蓄力速度', '最大体力', '防御力'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'blanc',
    nameCn: '布兰儿',
    nameGlobal: 'Blanc',
    aliases: ['白兔', '白兔女郎', '布兰克', '布兰'],
    burst: 2,
    burstCd: 60,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服黑白兔核心：同队编入诺亚尔时爆裂 CD 从 60s 降至 20s，提供不屈保命、全队易伤与高额持续奶。',
    roles: ['buffer', 'healer', 'shield', 'indomitability'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 94, boss: 94, raid: 95, pvp: 92, tower: 97 },
    cnScores: { campaign: 96, boss: 96, raid: 96, pvp: 93, tower: 98 },
    buildHint: {
      skills: '4/7/10',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方 / 补弹魔方'
    }
  },
  {
    id: 'noir',
    nameCn: '诺亚尔',
    nameGlobal: 'Noir',
    aliases: ['黑兔', '黑兔女郎', '诺雅尔', '诺艾尔'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服黑白兔必带拼图：常驻攻击与最大装弹光环，并解锁布兰儿 20s 爆裂循环。',
    roles: ['buffer', 'sub-dps', 'ammo-buffer', 'off-burst-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 92, boss: 91, raid: 92, pvp: 82, tower: 95 },
    cnScores: { campaign: 95, boss: 94, raid: 94, pvp: 84, tower: 97 },
    buildHint: {
      skills: '10/9/4',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方 / 命中魔方'
    }
  },
  {
    id: 'mast-romantic-maid',
    nameCn: '马斯特：浪漫女仆',
    nameGlobal: 'Mast: Romantic Maid',
    aliases: ['女仆马斯特', '女仆海盗', '浪漫女仆马斯特', '黑女仆', '浪漫的女仆', '浪漫的少女', '浪漫女仆'],
    burst: 2,
    burstCd: 40,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'distributed-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 93, boss: 96, raid: 97, pvp: 66, tower: 97 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'anchor-innocent-maid',
    nameCn: '安克：纯真女仆',
    nameGlobal: 'Anchor: Innocent Maid',
    aliases: ['女仆安克', '小海星女仆', '纯真女仆安克', '白女仆', '天真的女仆', '纯真女仆', '天真女仆'],
    burst: 2,
    burstCd: 40,
    weapon: 'RL',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['healer', 'buffer', 'distributed-buffer', 'cleanse'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 90, boss: 95, raid: 96, pvp: 72, tower: 95 },
    cnScores: null,
    buildHint: {
      skills: '7/10/10',
      olLines: ['最大体力', '蓄力速度', '装弹数'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'helm',
    nameCn: '海伦',
    nameGlobal: 'Helm',
    aliases: ['海伦娜', '舰长', '原皮海伦', '珍藏海伦'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服强化全队吸血与暴击收益，且开放珍藏品后跃升全玩法顶级充能+轴外治疗+增伤辅 C。',
    roles: ['healer', 'sub-dps', 'buffer', 'pvp-battery'],
    hasTreasure: true,
    treasureNote: '珍藏品 3 阶质变：极大加快爆裂充能速度、高频轴外回血完美触发皇冠被动，并大幅提高全队伤害加成。',
    pvpCharge: 72,
    scores: { campaign: 84, boss: 85, raid: 85, pvp: 78, tower: 88 },
    cnScores: { campaign: 89, boss: 90, raid: 90, pvp: 82, tower: 92 },
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '蓄力速度', '装弹数'],
      cube: '充能魔方 / 蓄速魔方'
    }
  },
  {
    id: 'alice',
    nameCn: '爱丽丝',
    nameGlobal: 'Alice',
    aliases: ['兔狙', '粉毛狙', '手操战神', '原皮爱丽丝'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服养成上限最高的常驻主 C 之一，洗出 2 条蓄速 + 装弹后配合手操速射输出爆炸。',
    roles: ['dps', 'pierce', 'charge-buffer', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 95, boss: 97, raid: 98, pvp: 82, tower: 98 },
    cnScores: { campaign: 97, boss: 98, raid: 98, pvp: 84, tower: 98 },
    buildHint: {
      skills: '10/4/10',
      olLines: ['蓄力速度(>=2条)', '装弹数(>=2条)', '攻击力', '优越代码'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'maxwell',
    nameCn: '麦斯威尔',
    nameGlobal: 'Maxwell',
    aliases: ['麦斯', '白大褂', '穿甲狙', '麦姐'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'buffer', 'pierce', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 88, boss: 93, raid: 94, pvp: 70, tower: 94 },
    cnScores: { campaign: 91, boss: 95, raid: 95, pvp: 72, tower: 95 },
    buildHint: {
      skills: '10/1/10',
      olLines: ['攻击力', '优越代码', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'anis-sparkling-summer',
    nameCn: '阿妮斯：闪耀夏日',
    nameGlobal: 'Anis: Sparkling Summer',
    aliases: ['泳装阿妮斯', '水阿妮斯', '水阿', '夏阿', '泳阿', '阿妮斯闪耀夏日'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'electric-buffer', 'pvp-battery', 'pvp-nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 90,
    scores: { campaign: 91, boss: 93, raid: 95, pvp: 96, tower: 95 },
    cnScores: { campaign: 94, boss: 95, raid: 96, pvp: 97, tower: 96 },
    buildHint: {
      skills: '10/10/9',
      olLines: ['优越代码', '攻击力', '命中率（切忌洗装弹）'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'ludmilla-winter-owner',
    nameCn: '鲁德米拉：冬日之主',
    nameGlobal: 'Ludmilla: Winter Owner',
    aliases: ['冬装鲁德米拉', '冬鲁', '温泉鲁德米拉', '温鲁', '冬米拉', '鲁德米拉冬日之主'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'debuff', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 46,
    scores: { campaign: 90, boss: 94, raid: 95, pvp: 60, tower: 94 },
    cnScores: { campaign: 93, boss: 96, raid: 96, pvp: 62, tower: 95 },
    buildHint: {
      skills: '10/7/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'ein',
    nameCn: '艾因',
    nameGlobal: 'Ein',
    aliases: ['浮游炮', '眼镜娘', '爱因'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'true-dmg', 'boss-killer', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 70,
    scores: { campaign: 94, boss: 95, raid: 96, pvp: 78, tower: 97 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'maiden-ice-rose',
    nameCn: '梅登：冰玫瑰',
    nameGlobal: 'Maiden: Ice Rose',
    aliases: ['冰梅登', '冬梅登', '圣诞梅登', '冰玫瑰梅登', '梅登冰玫瑰'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'electric-buffer', 'mp-nuke', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 90, boss: 95, raid: 96, pvp: 82, tower: 96 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'quency-escape-queen',
    nameCn: '坎西：逃生女王',
    nameGlobal: 'Quency: Escape Queen',
    aliases: ['怪盗坎西', '逃生坎西', '泳装坎西', '新坎西', '坎西逃生女王'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'distributed-dmg', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 54,
    scores: { campaign: 90, boss: 95, raid: 96, pvp: 64, tower: 95 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'phantom',
    nameCn: '幻影',
    nameGlobal: 'Phantom',
    aliases: ['怪盗幻影', '图书管理员', '范托姆'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'distributed-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 86, boss: 91, raid: 92, pvp: 62, tower: 92 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'mana',
    nameCn: '玛娜',
    nameGlobal: 'Mana',
    aliases: ['研究员', '蓝发姐', '马娜'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'healer', 'charge-buffer', 'resurrect'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 88, boss: 91, raid: 93, pvp: 78, tower: 92 },
    cnScores: null,
    buildHint: {
      skills: '7/10/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'flora',
    nameCn: '芙罗拉',
    nameGlobal: 'Flora',
    aliases: ['花店姐', '花匠', '佛罗拉'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['healer', 'shield', 'true-dmg-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 78, boss: 82, raid: 84, pvp: 62, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方'
    }
  },

  // ==================== PVP 核心 & 通用功能辅 ====================
  {
    id: 'jackal',
    nameCn: '豺狼',
    nameGlobal: 'Jackal',
    aliases: ['疯狗', '充电宝', '竞技场之神', '杰克尔'],
    burst: 1,
    burstCd: 20,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服竞技场第一真神：全游戏最快爆裂充能 + 伤害分摊，绑定红莲可秒杀一切慢速队。',
    roles: ['pvp-battery', 'dmg-share', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 98,
    scores: { campaign: 68, boss: 66, raid: 66, pvp: 99, tower: 74 },
    cnScores: { campaign: 70, boss: 68, raid: 68, pvp: 99, tower: 76 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['防御力', '最大体力', '蓄力速度'],
      cube: '充能魔方'
    }
  },
  {
    id: 'centi',
    nameCn: '桑迪',
    nameGlobal: 'Centi',
    aliases: ['工地妹', '护盾妹', '森蒂', '充电盾'],
    burst: 2,
    burstCd: 20,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服开荒万金油手操速充 B2，自带高频护盾，PVP 也是顶级 2RL 充能手。',
    roles: ['shield', 'pvp-battery', 'fast-charge'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 92,
    scores: { campaign: 88, boss: 84, raid: 82, pvp: 95, tower: 90 },
    cnScores: { campaign: 92, boss: 87, raid: 85, pvp: 96, tower: 92 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '蓄力速度', '防御力'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'biscuit',
    nameCn: '饼干',
    nameGlobal: 'Biscuit',
    aliases: ['小狗', '牧羊犬', '比斯吉', '防型无敌'],
    burst: 2,
    burstCd: 40,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['invuln', 'healer', 'cover-repair', 'pvp-tank', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 84,
    scores: { campaign: 76, boss: 82, raid: 82, pvp: 97, tower: 82 },
    cnScores: { campaign: 78, boss: 84, raid: 84, pvp: 97, tower: 84 },
    buildHint: {
      skills: '4/7/7',
      olLines: ['最大体力', '防御力', '蓄力速度'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'noise',
    nameCn: '诺伊斯',
    nameGlobal: 'Noise',
    aliases: ['歌姬', '嘲讽奶', '扭屁股', '诺伊丝'],
    burst: 1,
    burstCd: 40,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'taunt', 'pvp-tank', 'pvp-battery', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 82,
    scores: { campaign: 80, boss: 85, raid: 83, pvp: 95, tower: 86 },
    cnScores: { campaign: 84, boss: 88, raid: 85, pvp: 96, tower: 88 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '蓄力速度', '防御力'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'moran',
    nameCn: '牡丹',
    nameGlobal: 'Moran',
    aliases: ['大姐头', '黑帮老大', '墨兰'],
    burst: 1,
    burstCd: 40,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'pvp-tank', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 60,
    scores: { campaign: 68, boss: 70, raid: 68, pvp: 92, tower: 74 },
    cnScores: { campaign: 70, boss: 72, raid: 70, pvp: 93, tower: 76 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'rosanna',
    nameCn: '罗珊娜',
    nameGlobal: 'Rosanna',
    aliases: ['黑手党', '罗萨娜', '原皮罗珊娜', '破防姐'],
    burst: 1,
    burstCd: 40,
    weapon: 'MG',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['pvp-assassin', 'dispel', 'stealth'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 64, boss: 64, raid: 64, pvp: 92, tower: 70 },
    cnScores: { campaign: 66, boss: 66, raid: 66, pvp: 93, tower: 72 },
    buildHint: {
      skills: '4/4/10',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'bay',
    nameCn: '贝伊',
    nameGlobal: 'Bay',
    aliases: ['啦啦队', '拉拉队', '分摊盾'],
    burst: 2,
    burstCd: 40,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dmg-share', 'pvp-tank', 'pvp-battery', 'shield'],
    hasTreasure: true,
    treasureNote: '珍藏品强化分摊减伤与护盾厚度，大幅提升竞技场防守与反手容错。',
    pvpCharge: 85,
    scores: { campaign: 70, boss: 72, raid: 72, pvp: 91, tower: 76 },
    cnScores: { campaign: 72, boss: 74, raid: 74, pvp: 92, tower: 78 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '蓄力速度'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'anne-miracle-fairy',
    nameCn: '安妮：奇迹仙女',
    nameGlobal: 'Anne: Miracle Fairy',
    aliases: ['圣诞安妮', '安妮奇迹仙女', '奇迹安妮', '冬安妮', '复活萝莉'],
    burst: 2,
    burstCd: 60,
    weapon: 'RL',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['resurrect', 'buffer', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 82,
    scores: { campaign: 72, boss: 78, raid: 80, pvp: 92, tower: 76 },
    cnScores: { campaign: 74, boss: 80, raid: 82, pvp: 93, tower: 78 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['最大体力', '防御力', '蓄力速度'],
      cube: '充能魔方'
    }
  },
  {
    id: 'poli',
    nameCn: '波莉',
    nameGlobal: 'Poli',
    aliases: ['警犬', '小狗警察', '波利'],
    burst: 2,
    burstCd: 40,
    weapon: 'SG',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['shield', 'buffer', 'pvp-tank'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 70,
    scores: { campaign: 76, boss: 80, raid: 80, pvp: 84, tower: 84 },
    cnScores: { campaign: 80, boss: 83, raid: 83, pvp: 86, tower: 87 },
    buildHint: {
      skills: '4/7/7',
      olLines: ['最大体力', '防御力', '攻击力'],
      cube: '活力魔方 / 换弹魔方'
    }
  },

  // ==================== 霰弹 / 特殊体系 & 主流输出 ====================
  {
    id: 'tove',
    nameCn: '托比',
    nameGlobal: 'Tove',
    aliases: ['野外生存', '霰弹拐', '托夫'],
    burst: 1,
    burstCd: 20,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['sg-buffer', 'buffer'],
    hasTreasure: true,
    treasureNote: '珍藏品大幅降低叠层看脸程度，让霰弹队攻速与攻刃全程稳定覆盖。',
    pvpCharge: 58,
    scores: { campaign: 78, boss: 88, raid: 92, pvp: 60, tower: 86 },
    cnScores: { campaign: 80, boss: 90, raid: 93, pvp: 62, tower: 88 },
    buildHint: {
      skills: '9/7/7',
      olLines: ['装弹数', '攻击力', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'leona',
    nameCn: '蕾欧娜',
    nameGlobal: 'Leona',
    aliases: ['狮子姐', '驯兽师', '雷欧娜'],
    burst: 2,
    burstCd: 20,
    weapon: 'SG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['sg-buffer', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 76, boss: 86, raid: 90, pvp: 62, tower: 84 },
    cnScores: { campaign: 78, boss: 88, raid: 91, pvp: 64, tower: 86 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'drake',
    nameCn: '德雷克',
    nameGlobal: 'Drake',
    aliases: ['反派', '中二霰弹', '恶棍'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服提升全队攻击光环与自身近战爆发，且拥有珍藏品，后期进霰弹队依旧强力。',
    roles: ['dps', 'sg-dps', 'buffer', 'off-burst-dps', 'pvp-battery'],
    hasTreasure: true,
    treasureNote: '珍藏品显著强化霰弹全队增伤与自身火力，成为个突霰弹队顶级副 C。',
    pvpCharge: 78,
    scores: { campaign: 84, boss: 86, raid: 88, pvp: 86, tower: 88 },
    cnScores: { campaign: 88, boss: 89, raid: 91, pvp: 88, tower: 91 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'soda-twinkling-bunny',
    nameCn: '索达：闪亮兔女郎',
    nameGlobal: 'Soda: Twinkling Bunny',
    aliases: ['兔女郎索达', '兔索达', '闪亮兔女郎索达', '索达闪亮兔女郎', '闪亮兔女', '闪亮兔女郎'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 72,
    scores: { campaign: 84, boss: 92, raid: 95, pvp: 74, tower: 92 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'alice-wonderland-bunny',
    nameCn: '爱丽丝：仙境兔女郎',
    nameGlobal: 'Alice: Wonderland Bunny',
    aliases: ['兔女郎爱丽丝', '兔爱丽丝', '白兔爱丽丝', '爱丽丝仙境兔女郎'],
    burst: 1,
    burstCd: 40,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['healer', 'sg-buffer', 're-enter-b1'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 80, boss: 88, raid: 91, pvp: 64, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'privaty-unkind-maid',
    nameCn: '普丽瓦蒂：不友善的女仆',
    nameGlobal: 'Privaty: Unkind Maid',
    aliases: ['女仆普丽瓦蒂', '女仆初音', '黑丝初音', '霰弹初音', '普丽瓦蒂女仆'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 72,
    scores: { campaign: 87, boss: 90, raid: 92, pvp: 80, tower: 93 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '命中率'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'sugar',
    nameCn: '舒格',
    nameGlobal: 'Sugar',
    aliases: ['糖妹', '机车妹', '摩托妹'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 76,
    scores: { campaign: 78, boss: 84, raid: 84, pvp: 82, tower: 84 },
    cnScores: { campaign: 82, boss: 87, raid: 86, pvp: 84, tower: 87 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'laplace',
    nameCn: '拉普拉斯',
    nameGlobal: 'Laplace',
    aliases: ['窗之破坏者', '英雄', '激光炮', '拉普'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服铁甲穿透与米西塔顶梁柱，开珍藏品后真实伤害与爆发系数质变。',
    roles: ['dps', 'pierce', 'true-dmg', 'pvp-battery'],
    hasTreasure: true,
    treasureNote: '珍藏品将激光炮升级为高额真实伤害并强化穿透与充能，铁甲个突与米西塔 T0。',
    pvpCharge: 84,
    scores: { campaign: 84, boss: 86, raid: 86, pvp: 84, tower: 90 },
    cnScores: { campaign: 87, boss: 89, raid: 89, pvp: 86, tower: 92 },
    buildHint: {
      skills: '7/7/10',
      olLines: ['攻击力', '优越代码', '蓄力速度', '装弹数'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },
  {
    id: 'privaty',
    nameCn: '普丽瓦蒂',
    nameGlobal: 'Privaty',
    aliases: ['初音', '蓝毛', '原皮初音', '减弹拐'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服新手必送强力辅 C，换弹加速与末弹体系核心（完美契合桃乐丝、泳装阿妮斯）。',
    roles: ['buffer', 'sub-dps', 'stun', 'reload-buffer', 'off-burst-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 86, boss: 85, raid: 87, pvp: 84, tower: 90 },
    cnScores: { campaign: 90, boss: 88, raid: 90, pvp: 86, tower: 92 },
    buildHint: {
      skills: '10/4/4',
      olLines: ['攻击力', '优越代码', '暴击率'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'volume',
    nameCn: '沃纶姆',
    nameGlobal: 'Volume',
    aliases: ['屁股姐', '黑皮DJ', '沃伦姆', '减CD大姐'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服稀缺 20s 减 CD B1，个突 5 队与泰特拉企业塔常驻拼图。',
    roles: ['cdr', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 83, boss: 86, raid: 88, pvp: 60, tower: 90 },
    cnScores: { campaign: 87, boss: 89, raid: 91, pvp: 62, tower: 93 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['装弹数', '攻击力', '最大体力'],
      cube: '充能魔方 / 补弹魔方'
    }
  },
  {
    id: 'pepper',
    nameCn: '佩珀',
    nameGlobal: 'Pepper',
    aliases: ['辣椒', '霰弹奶', '手操奶', '佩帕'],
    burst: 1,
    burstCd: 20,
    weapon: 'SG',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '国服开荒优质 20s 奶妈，配合普丽瓦蒂减弹容手操单发点射奶量极高。',
    roles: ['healer', 'sustain', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 72,
    scores: { campaign: 82, boss: 82, raid: 82, pvp: 78, tower: 86 },
    cnScores: { campaign: 86, boss: 85, raid: 84, pvp: 80, tower: 89 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '优越代码（切忌洗装弹）'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'mast',
    nameCn: '马斯特',
    nameGlobal: 'Mast',
    aliases: ['海盗妹', '原皮马斯特', '暴击拐'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'crit-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 76, boss: 84, raid: 86, pvp: 60, tower: 86 },
    cnScores: { campaign: 80, boss: 86, raid: 88, pvp: 62, tower: 89 },
    buildHint: {
      skills: '4/7/7',
      olLines: ['最大体力', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'ludmilla',
    nameCn: '鲁德米拉',
    nameGlobal: 'Ludmilla',
    aliases: ['原皮鲁德米拉', '女王', '白毛女王', '冰女王'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服重做特调大幅加强：修复并强化嘲讽减伤与破防易伤，成为国服高难抗伤与水冷实用 B1。',
    roles: ['taunt', 'debuff', 'sustain', 'pvp-tank'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 72, boss: 74, raid: 74, pvp: 68, tower: 78 },
    cnScores: { campaign: 85, boss: 86, raid: 85, pvp: 78, tower: 88 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'viper',
    nameCn: '毒蛇',
    nameGlobal: 'Viper',
    aliases: ['粉毛蛇', '蛇女', '维帕'],
    burst: 2,
    burstCd: 20,
    weapon: 'SG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['sub-dps', 'debuff', 'sg-dps', 'pvp-battery'],
    hasTreasure: true,
    treasureNote: '珍藏品解锁爆裂重进 B2 并大幅提升水冷输出，成为水冷与霰弹队强力增伤副手。',
    pvpCharge: 74,
    scores: { campaign: 76, boss: 80, raid: 82, pvp: 76, tower: 82 },
    cnScores: { campaign: 80, boss: 83, raid: 85, pvp: 78, tower: 85 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'marciana',
    nameCn: '玛律恰那',
    nameGlobal: 'Marciana',
    aliases: ['老师', '露脐老师', '玛律恰娜', 'B2奶', '马尔恰那'],
    burst: 2,
    burstCd: 20,
    weapon: 'SG',
    element: 'iron',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服极乐塔与个突高压 Boss 救命 B2 奶，单卡撑起整队生存。',
    roles: ['healer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 84, boss: 88, raid: 90, pvp: 68, tower: 92 },
    cnScores: { campaign: 88, boss: 91, raid: 92, pvp: 70, tower: 94 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '最大体力', '防御力（切忌洗装弹）'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'rosanna-chic-ocean',
    nameCn: '罗珊娜：高雅海洋',
    nameGlobal: 'Rosanna: Chic Ocean',
    aliases: ['罗珊娜：优雅海洋', '泳装罗珊娜', '水罗珊娜', '夏罗珊娜', '泳罗', '罗珊娜优雅海洋', '罗珊娜高雅海洋', '娜·高雅海', '高雅海洋', '高雅海'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'parts-buffer', 'sustained-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 82, boss: 92, raid: 94, pvp: 64, tower: 88 },
    cnScores: null,
    buildHint: {
      skills: '7/10/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'sakura-bloom-in-summer',
    nameCn: '樱花：夏日绽放',
    nameGlobal: 'Sakura: Bloom in Summer',
    aliases: ['泳装樱花', '水樱花', '夏樱花', '泳樱', '樱花夏日绽放'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'parts-dmg', 'sustained-dmg', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 86, boss: 94, raid: 95, pvp: 66, tower: 92 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'mary-bay-goddess',
    nameCn: '梅里：海湾女神',
    nameGlobal: 'Mary: Bay Goddess',
    aliases: ['泳装梅里', '水梅里', '夏梅里', '泳梅', '梅里海湾女神'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'water-buffer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 78, boss: 84, raid: 86, pvp: 64, tower: 84 },
    cnScores: { campaign: 82, boss: 87, raid: 88, pvp: 66, tower: 87 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['最大体力', '蓄力速度', '攻击力'],
      cube: '蓄速魔方 / 活力魔方'
    }
  },
  {
    id: 'helm-aquamarine',
    nameCn: '海伦：海蓝宝石',
    nameGlobal: 'Helm: Aquamarine',
    aliases: ['泳装海伦', '水海伦', '夏海伦', '泳海伦', '海伦海蓝宝石'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服极乐净土稀有 20s 减 CD B2，电击弱点 Boss 攻坚与个突拼图非常实用。',
    roles: ['cdr', 'debuff', 'electric-counter'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 80, boss: 88, raid: 90, pvp: 62, tower: 88 },
    cnScores: { campaign: 84, boss: 90, raid: 92, pvp: 64, tower: 91 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'guillotine',
    nameCn: '吉萝婷',
    nameGlobal: 'Guillotine',
    aliases: ['中二病', '眼罩机枪', '吉罗婷', '压血机枪'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服优化压血增伤曲线与容错率，是极乐净土企业塔与电击弱点主力机枪手。',
    roles: ['dps', 'sustained-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 44,
    scores: { campaign: 80, boss: 85, raid: 86, pvp: 56, tower: 88 },
    cnScores: { campaign: 85, boss: 89, raid: 89, pvp: 58, tower: 91 },
    buildHint: {
      skills: '7/10/7',
      olLines: ['装弹数', '优越代码', '攻击力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'vesti',
    nameCn: '贝斯蒂',
    nameGlobal: 'Vesti',
    aliases: ['小可怜', '多发火箭', '威斯蒂'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'pvp-battery', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 88,
    scores: { campaign: 76, boss: 76, raid: 76, pvp: 86, tower: 84 },
    cnScores: { campaign: 80, boss: 79, raid: 79, pvp: 87, tower: 87 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['蓄力速度', '攻击力', '优越代码'],
      cube: '充能魔方 / 蓄速魔方'
    }
  },
  {
    id: 'diesel',
    nameCn: '迪塞尔',
    nameGlobal: 'Diesel',
    aliases: ['草莓糖', '列车长', '机枪盾'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'wind',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服强化嘲讽承伤与无限弹药回血手感，开荒抗点名和极乐塔表现稳健。',
    roles: ['taunt', 'sustain', 'ammo-buffer'],
    hasTreasure: true,
    treasureNote: '珍藏品强化全队增伤与护盾自愈，大幅改善机枪持续作战能力。',
    pvpCharge: 46,
    scores: { campaign: 74, boss: 78, raid: 78, pvp: 66, tower: 82 },
    cnScores: { campaign: 82, boss: 84, raid: 83, pvp: 72, tower: 87 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '补弹魔方 / 活力魔方'
    }
  },
  {
    id: 'yulha',
    nameCn: '尤尔夏',
    nameGlobal: 'Yulha',
    aliases: ['鲨鱼牙', '加班姐', '白雪拐', '尤哈'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'nuke-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 72, boss: 84, raid: 86, pvp: 66, tower: 78 },
    cnScores: { campaign: 75, boss: 86, raid: 88, pvp: 68, tower: 80 },
    buildHint: {
      skills: '4/10/4',
      olLines: ['攻击力', '蓄力速度', '装弹数'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'miranda',
    nameCn: '米兰达',
    nameGlobal: 'Miranda',
    aliases: ['小警察', '天然呆警察', '白雪爆伤拐'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'crit-buffer'],
    hasTreasure: true,
    treasureNote: '珍藏品提供超高暴击与暴击伤害加成，让白雪公主等单发核爆队伤害翻倍。',
    pvpCharge: 50,
    scores: { campaign: 75, boss: 82, raid: 84, pvp: 54, tower: 84 },
    cnScores: { campaign: 79, boss: 85, raid: 86, pvp: 56, tower: 87 },
    buildHint: {
      skills: '4/7/10',
      olLines: ['装弹数', '最大体力', '防御力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'emma',
    nameCn: '艾玛',
    nameGlobal: 'Emma',
    aliases: ['厨娘', '大奶机枪', '受击奶'],
    burst: 1,
    burstCd: 40,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'pvp-tank', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 54,
    scores: { campaign: 72, boss: 72, raid: 70, pvp: 84, tower: 78 },
    cnScores: { campaign: 76, boss: 75, raid: 73, pvp: 86, tower: 81 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'mary',
    nameCn: '梅里',
    nameGlobal: 'Mary',
    aliases: ['医生', '眯眯眼医生', '原皮梅里'],
    burst: 1,
    burstCd: 40,
    weapon: 'SG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 68, boss: 70, raid: 68, pvp: 64, tower: 74 },
    cnScores: { campaign: 72, boss: 73, raid: 71, pvp: 66, tower: 77 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'sakura',
    nameCn: '樱花',
    nameGlobal: 'Sakura',
    aliases: ['原皮樱花', '黑道大姐', '减风伤'],
    burst: 1,
    burstCd: 40,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['def-buffer', 'wind-counter'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 60,
    scores: { campaign: 70, boss: 78, raid: 78, pvp: 60, tower: 76 },
    cnScores: { campaign: 74, boss: 82, raid: 81, pvp: 62, tower: 80 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['蓄力速度', '最大体力', '防御力'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'exia',
    nameCn: '艾克希亚',
    nameGlobal: 'Exia',
    aliases: ['网瘾少女', '黑客', '宅女狙', '艾克西亚'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['electric-buffer', 'debuff', 'sub-dps'],
    hasTreasure: true,
    treasureNote: '珍藏品 3 阶跃升电击队顶级辅助，提供巨额全队攻击与电击易伤，个突电击队必带。',
    pvpCharge: 62,
    scores: { campaign: 72, boss: 78, raid: 82, pvp: 58, tower: 78 },
    cnScores: { campaign: 75, boss: 81, raid: 84, pvp: 60, tower: 81 },
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '蓄力速度（切忌洗装弹）'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'frima',
    nameCn: '芙莉姆',
    nameGlobal: 'Frima',
    aliases: ['懒鬼', '睡觉狙', '芙利姆', '真伤拐'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['debuff', 'true-dmg-buffer', 'hp-buffer'],
    hasTreasure: true,
    treasureNote: '珍藏品新增高额真实伤害易伤，成为拉普拉斯/艾因真伤体系核心 B1。',
    pvpCharge: 62,
    scores: { campaign: 70, boss: 76, raid: 78, pvp: 56, tower: 76 },
    cnScores: { campaign: 72, boss: 78, raid: 80, pvp: 58, tower: 78 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['蓄力速度', '最大体力', '攻击力'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'trony',
    nameCn: '特罗妮',
    nameGlobal: 'Trony',
    aliases: ['足控少女', '宅妹', '特洛妮'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'sustained-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 66,
    scores: { campaign: 74, boss: 78, raid: 78, pvp: 62, tower: 80 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '优越代码', '蓄力速度'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'zwei',
    nameCn: '茨瓦伊',
    nameGlobal: 'Zwei',
    aliases: ['二号学生', '茨瓦依', '贯穿拐'],
    burst: 1,
    burstCd: 20,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'pierce-buffer', 'cover-repair'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 78, boss: 82, raid: 84, pvp: 60, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '最大体力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'crow',
    nameCn: '克拉乌',
    nameGlobal: 'Crow',
    aliases: ['克劳', '反社会', '乌鸦'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['debuff', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 44,
    scores: { campaign: 58, boss: 60, raid: 58, pvp: 54, tower: 64 },
    cnScores: { campaign: 60, boss: 62, raid: 60, pvp: 55, tower: 66 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'yan',
    nameCn: '杨',
    nameGlobal: 'Yan',
    aliases: ['老板娘', '富婆', '聚怪火箭'],
    burst: 1,
    burstCd: 20,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'crowd-control', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 74, boss: 74, raid: 74, pvp: 78, tower: 78 },
    cnScores: { campaign: 77, boss: 76, raid: 76, pvp: 80, tower: 81 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['蓄力速度', '最大体力', '防御力'],
      cube: '充能魔方'
    }
  },
  {
    id: 'folkwang',
    nameCn: '富克旺',
    nameGlobal: 'Folkwang',
    aliases: ['汗妹', '运动妹', '福克旺'],
    burst: 2,
    burstCd: 40,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['shield', 'healer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 72, boss: 74, raid: 72, pvp: 72, tower: 76 },
    cnScores: { campaign: 75, boss: 77, raid: 75, pvp: 74, tower: 79 },
    buildHint: {
      skills: '4/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },

  // ==================== 其余主流 SSR 补充（确保全企业/全玩法/全联动覆盖） ====================
  {
    id: 'dolla',
    nameCn: '朵拉',
    nameGlobal: 'Dolla',
    aliases: ['多拉', '黑市商人', 'B2减CD'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服开服稀缺 B2 减 CD 辅助，个突凑齐 5 支减 CD 循环队的关键拼图。',
    roles: ['cdr', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 83, boss: 87, raid: 89, pvp: 60, tower: 88 },
    cnScores: { campaign: 87, boss: 90, raid: 92, pvp: 62, tower: 91 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['蓄力速度', '攻击力', '装弹数'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'rupee',
    nameCn: '露菲',
    nameGlobal: 'Rupee',
    aliases: ['网红', '辣妹', '露妃', '铁甲B2'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '国服开荒高性价比输出型 20s B2，前期推图与泰特拉塔非常好用。',
    roles: ['sub-dps', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 82, boss: 84, raid: 84, pvp: 60, tower: 88 },
    cnScores: { campaign: 87, boss: 88, raid: 87, pvp: 64, tower: 91 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'novel',
    nameCn: '诺薇儿',
    nameGlobal: 'Novel',
    aliases: ['侦探', '小侦探', '易伤B2', '诺维尔'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['debuff', 'buffer', 'boss-support'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 76, boss: 88, raid: 90, pvp: 56, tower: 84 },
    cnScores: { campaign: 80, boss: 90, raid: 92, pvp: 58, tower: 87 },
    buildHint: {
      skills: '4/4/10',
      olLines: ['装弹数', '攻击力', '最大体力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'admi',
    nameCn: '艾德米',
    nameGlobal: 'Admi',
    aliases: ['换弹拐', '猫耳萝莉', '爱德米'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['reload-buffer', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 76, boss: 80, raid: 82, pvp: 60, tower: 80 },
    cnScores: { campaign: 80, boss: 83, raid: 84, pvp: 62, tower: 83 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['蓄力速度', '攻击力', '装弹数'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'guilty',
    nameCn: '吉尔提',
    nameGlobal: 'Guilty',
    aliases: ['力大砖飞', '捆绑姐', '复制攻击'],
    burst: 2,
    burstCd: 20,
    weapon: 'SG',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['sub-dps', 'sg-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 66,
    scores: { campaign: 80, boss: 86, raid: 87, pvp: 66, tower: 86 },
    cnScores: { campaign: 84, boss: 88, raid: 89, pvp: 68, tower: 89 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'quency',
    nameCn: '坎西',
    nameGlobal: 'Quency',
    aliases: ['原皮坎西', '越狱妹', '解放坎西'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'hp-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 72, boss: 76, raid: 76, pvp: 60, tower: 78 },
    cnScores: { campaign: 75, boss: 78, raid: 78, pvp: 62, tower: 80 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'sin',
    nameCn: '辛',
    nameGlobal: 'Sin',
    aliases: ['面罩姐', '解放辛', '嘲讽辛'],
    burst: 2,
    burstCd: 40,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'pvp-tank'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 64, boss: 64, raid: 62, pvp: 72, tower: 70 },
    cnScores: { campaign: 66, boss: 66, raid: 64, pvp: 74, tower: 72 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['最大体力', '防御力'],
      cube: '活力魔方'
    }
  },
  {
    id: 'brid',
    nameCn: '布丽德',
    nameGlobal: 'Brid',
    aliases: ['白衬衫', '列车员', '满血炮'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '国服放宽满血触发门槛并上调爆裂倍率，水冷推图与极乐塔前中期实用。',
    roles: ['dps', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 72, boss: 76, raid: 76, pvp: 56, tower: 80 },
    cnScores: { campaign: 80, boss: 83, raid: 82, pvp: 60, tower: 86 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'soline',
    nameCn: '索林',
    nameGlobal: 'Soline',
    aliases: ['双枪萝莉', '列车萝莉', '满血双枪'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'iron',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'sustained-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 50,
    scores: { campaign: 74, boss: 80, raid: 80, pvp: 56, tower: 84 },
    cnScores: { campaign: 78, boss: 83, raid: 83, pvp: 58, tower: 87 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'maiden',
    nameCn: '梅登',
    nameGlobal: 'Maiden',
    aliases: ['原皮梅登', '口罩姐', '游戏宅霰弹'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps', 'taunt', 'pvp-nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 74, boss: 78, raid: 78, pvp: 82, tower: 82 },
    cnScores: { campaign: 78, boss: 81, raid: 80, pvp: 84, tower: 85 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'd',
    nameCn: 'D',
    nameGlobal: 'D',
    aliases: ['原皮D', '斧头姐', '速爆D'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'wind',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'parts-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 70, boss: 78, raid: 76, pvp: 56, tower: 78 },
    cnScores: { campaign: 73, boss: 80, raid: 78, pvp: 58, tower: 80 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'eunhwa',
    nameCn: '银华',
    nameGlobal: 'Eunhwa',
    aliases: ['额头姐', '冰山狙', '恩华'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['debuff', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 62,
    scores: { campaign: 66, boss: 70, raid: 70, pvp: 58, tower: 74 },
    cnScores: { campaign: 70, boss: 73, raid: 73, pvp: 60, tower: 78 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['攻击力', '蓄力速度'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'signal',
    nameCn: '西格娜',
    nameGlobal: 'Signal',
    aliases: ['信号妹', '通信兵', '希格娜'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'fire',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['debuff', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 50,
    scores: { campaign: 66, boss: 68, raid: 68, pvp: 54, tower: 74 },
    cnScores: { campaign: 70, boss: 71, raid: 71, pvp: 56, tower: 77 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['最大体力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'epinel',
    nameCn: '艾菲涅尔',
    nameGlobal: 'Epinel',
    aliases: ['滑板妹', '艾菲', '清杂滑板'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 54,
    scores: { campaign: 78, boss: 70, raid: 70, pvp: 60, tower: 84 },
    cnScores: { campaign: 82, boss: 73, raid: 73, pvp: 62, tower: 87 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'yuni',
    nameCn: '尤妮',
    nameGlobal: 'Yuni',
    aliases: ['粉毛抖S', '蓄速盾', '尤尼'],
    burst: 2,
    burstCd: 20,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['pvp-battery', 'charge-buffer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 82,
    scores: { campaign: 68, boss: 68, raid: 66, pvp: 82, tower: 74 },
    cnScores: { campaign: 70, boss: 70, raid: 68, pvp: 84, tower: 76 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['蓄力速度', '最大体力', '防御力'],
      cube: '充能魔方'
    }
  },
  {
    id: 'julia',
    nameCn: '尤莉亚',
    nameGlobal: 'Julia',
    aliases: ['小提琴', '提琴手', '朱莉亚'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'missilis',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'crit-dps'],
    hasTreasure: true,
    treasureNote: '珍藏品大幅提升暴击与末弹爆发伤害，补足铁甲中后排输出。',
    pvpCharge: 54,
    scores: { campaign: 68, boss: 72, raid: 72, pvp: 54, tower: 74 },
    cnScores: { campaign: 71, boss: 75, raid: 75, pvp: 56, tower: 77 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '优越代码', '暴击伤害'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'elegg',
    nameCn: '伊莱格',
    nameGlobal: 'Elegg',
    aliases: ['炸弹妹', '布姆妹', 'BOOM妹', '开局充能'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'distributed-buffer', 'fast-start'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 50,
    scores: { campaign: 80, boss: 88, raid: 90, pvp: 60, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/4',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'kilo',
    nameCn: '基洛',
    nameGlobal: 'Kilo',
    aliases: ['机甲妹', '塔洛斯', '送的机甲'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'missilis',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'shield', 'aoe'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 46,
    scores: { campaign: 76, boss: 74, raid: 74, pvp: 68, tower: 80 },
    cnScores: null,
    buildHint: {
      skills: '4/7/7',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '活力魔方'
    }
  },
  {
    id: 'milk',
    nameCn: '米尔克',
    nameGlobal: 'Milk',
    aliases: ['牛奶', '拳击妹', '暴躁奶'],
    burst: 1,
    burstCd: 40,
    weapon: 'SR',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['buffer', 'healer'],
    hasTreasure: true,
    treasureNote: '珍藏品改善爆裂循环并提升全队攻刃与续航，成为泰特拉实用增伤奶。',
    pvpCharge: 64,
    scores: { campaign: 70, boss: 74, raid: 74, pvp: 60, tower: 76 },
    cnScores: { campaign: 73, boss: 77, raid: 77, pvp: 62, tower: 79 },
    buildHint: {
      skills: '7/4/7',
      olLines: ['攻击力', '蓄力速度', '最大体力'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'soda',
    nameCn: '索达',
    nameGlobal: 'Soda',
    aliases: ['原皮索达', '女仆索达', '火奶机枪'],
    burst: 1,
    burstCd: 20,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'fire-buffer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 46,
    scores: { campaign: 74, boss: 76, raid: 76, pvp: 56, tower: 80 },
    cnScores: { campaign: 77, boss: 79, raid: 78, pvp: 58, tower: 82 },
    buildHint: {
      skills: '7/7/4',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'cocoa',
    nameCn: '可可',
    nameGlobal: 'Cocoa',
    aliases: ['番茄酱', '雨伞萝莉', '净化女仆'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['cleanse', 'cover-repair', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 70, boss: 78, raid: 78, pvp: 70, tower: 76 },
    cnScores: { campaign: 72, boss: 80, raid: 80, pvp: 72, tower: 78 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '蓄力速度', '防御力'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'aria',
    nameCn: '阿莉亚',
    nameGlobal: 'Aria',
    aliases: ['黑皮歌姬', '暴击机枪', '阿里亚'],
    burst: 2,
    burstCd: 40,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['shield', 'crit-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 46,
    scores: { campaign: 70, boss: 74, raid: 74, pvp: 58, tower: 76 },
    cnScores: { campaign: 74, boss: 77, raid: 76, pvp: 60, tower: 79 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['装弹数', '攻击力', '最大体力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'nero',
    nameCn: '尼罗',
    nameGlobal: 'Nero',
    aliases: ['猫娘', '坦猫', '内罗'],
    burst: 2,
    burstCd: 40,
    weapon: 'SMG',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'pvp-tank', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 68, boss: 68, raid: 66, pvp: 86, tower: 74 },
    cnScores: { campaign: 70, boss: 70, raid: 68, pvp: 87, tower: 76 },
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'ade',
    nameCn: '艾德',
    nameGlobal: 'Ade',
    aliases: ['女仆长', '眼镜女仆', '阿德'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['cleanse', 'buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 72, boss: 78, raid: 80, pvp: 60, tower: 78 },
    cnScores: null,
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'clay',
    nameCn: '克雷伊',
    nameGlobal: 'Clay',
    aliases: ['黄毛拉拉队', '克莱'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'true-dmg-buffer', 'cleanse'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 54,
    scores: { campaign: 72, boss: 80, raid: 82, pvp: 60, tower: 78 },
    cnScores: null,
    buildHint: {
      skills: '7/7/4',
      olLines: ['攻击力', '装弹数', '最大体力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'bready',
    nameCn: '布蕾德',
    nameGlobal: 'Bready',
    aliases: ['面包妹', '味觉妹', '布雷迪'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'distributed-dmg', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 86, boss: 93, raid: 95, pvp: 66, tower: 92 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'trina',
    nameCn: '特里娜',
    nameGlobal: 'Trina',
    aliases: ['树精灵', '电击专拐', '特丽娜'],
    burst: 2,
    burstCd: 20,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'missilis',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['healer', 'electric-buffer', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 84,
    scores: { campaign: 80, boss: 88, raid: 91, pvp: 88, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/10',
      olLines: ['最大体力', '蓄力速度', '装弹数'],
      cube: '充能魔方 / 活力魔方'
    }
  },
  {
    id: 'rupee-winter-shopper',
    nameCn: '露菲：冬日购物狂',
    nameGlobal: 'Rupee: Winter Shopper',
    aliases: ['圣诞露菲', '冬露菲', '冬日露菲', '露菲冬日购物狂'],
    burst: 1,
    burstCd: 20,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'shield', 're-enter-b1'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 70, boss: 74, raid: 74, pvp: 68, tower: 76 },
    cnScores: { campaign: 74, boss: 77, raid: 76, pvp: 70, tower: 79 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'mica-snow-buddy',
    nameCn: '米卡：雪地伙伴',
    nameGlobal: 'Mica: Snow Buddy',
    aliases: ['冬米卡', '温泉米卡', '圣诞米卡', '米卡雪地伙伴'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['cleanse', 'def-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 70, boss: 76, raid: 78, pvp: 60, tower: 78 },
    cnScores: { campaign: 72, boss: 78, raid: 80, pvp: 62, tower: 80 },
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方'
    }
  },
  {
    id: 'neon-blue-ocean',
    nameCn: '尼恩：蓝色海洋',
    nameGlobal: 'Neon: Blue Ocean',
    aliases: ['泳装尼恩', '水尼恩', '夏尼恩', '水枪尼恩'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['dps', 'fire-counter'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 44,
    scores: { campaign: 66, boss: 70, raid: 70, pvp: 50, tower: 74 },
    cnScores: { campaign: 69, boss: 73, raid: 73, pvp: 52, tower: 77 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'guillotine-winter-slayer',
    nameCn: '吉萝婷：寒冬杀手',
    nameGlobal: 'Guillotine: Winter Slayer',
    aliases: ['吉萝婷：冬日屠龙者', '寒冬杀手', '冬吉萝婷', '圣诞吉萝婷', '勇者吉萝婷', '吉萝婷冬日屠龙者', '吉萝婷寒冬杀手'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'water',
    manufacturer: 'elysion',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'water-buffer', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 80, boss: 88, raid: 90, pvp: 60, tower: 88 },
    cnScores: null,
    buildHint: {
      skills: '7/10/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'rumani',
    nameCn: '鲁玛尼',
    nameGlobal: 'Rumani',
    aliases: ['健身教练', '轮椅姐', '鲁马尼'],
    burst: 1,
    burstCd: 20,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['taunt', 'pvp-battery', 'hp-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 88,
    scores: { campaign: 70, boss: 72, raid: 72, pvp: 90, tower: 78 },
    cnScores: null,
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '蓄力速度', '防御力'],
      cube: '充能魔方'
    }
  },
  {
    id: 'crust',
    nameCn: '克鲁斯特',
    nameGlobal: 'Crust',
    aliases: ['厨师萝莉', '小厨娘', '克拉斯'],
    burst: 2,
    burstCd: 20,
    weapon: 'RL',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'distributed-buffer', 'sustained-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 72,
    scores: { campaign: 78, boss: 86, raid: 89, pvp: 66, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '蓄力速度', '攻击力'],
      cube: '充能魔方 / 补弹魔方'
    }
  },
  {
    id: 'arcana',
    nameCn: '阿尔卡纳',
    nameGlobal: 'Arcana',
    aliases: ['塔罗牌', '占卜师', '阿卡纳'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'electric-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 76, boss: 84, raid: 86, pvp: 60, tower: 85 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'cecil',
    nameCn: '赛西尔',
    nameGlobal: 'Cecil',
    aliases: ['伊甸园科学家', '赛西莉', '塞西尔'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'cdr', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 80, boss: 84, raid: 85, pvp: 64, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['蓄力速度', '攻击力', '装弹数'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'k',
    nameCn: 'K',
    nameGlobal: 'K',
    aliases: ['白发特工', 'D的搭档', '电击K'],
    burst: 3,
    burstCd: 40,
    weapon: 'SMG',
    element: 'electric',
    manufacturer: 'elysion',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'crit-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 56,
    scores: { campaign: 78, boss: 84, raid: 85, pvp: 64, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['优越代码', '攻击力', '暴击伤害'],
      cube: '换弹魔方'
    }
  },
  {
    id: 'raven',
    nameCn: '渡鸦',
    nameGlobal: 'Raven',
    aliases: ['雷文', '剑星渡鸦'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'iron',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'sustained-dmg', 'parts-dmg'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 84, boss: 91, raid: 93, pvp: 74, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '蓄力速度'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'eve',
    nameCn: '伊芙',
    nameGlobal: 'Eve',
    aliases: ['剑星女主', '伊娃剑星', 'EVE'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'iron',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'crit-dps', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 86, boss: 92, raid: 94, pvp: 72, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '暴击率', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'dorothy-serendipity',
    nameCn: '桃乐丝：奇遇夏日',
    nameGlobal: 'Dorothy: Serendipity',
    aliases: ['泳装桃乐丝', '水桃', '夏桃', '泳桃'],
    burst: 3,
    burstCd: 40,
    weapon: 'SG',
    element: 'water',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'sg-dps', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 92, boss: 96, raid: 97, pvp: 78, tower: 96 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '换弹魔方 / 补弹魔方'
    }
  },
  {
    id: 'elegg-boom-and-shock',
    nameCn: '伊莱格：爆燃冲击',
    nameGlobal: 'Elegg: Boom and Shock',
    aliases: ['泳装伊莱格', '水伊莱格', '泳装炸弹妹'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'missilis',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'water-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 84, boss: 90, raid: 92, pvp: 62, tower: 90 },
    cnScores: null,
    buildHint: {
      skills: '7/10/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'rapunzel-pure-grace',
    nameCn: '长发公主：纯洁恩典',
    nameGlobal: 'Rapunzel: Pure Grace',
    aliases: ['幼长发', '小长发', '纯洁长发', '长发公主纯洁恩典'],
    burst: 1,
    burstCd: 20,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['shield', 'sustain', 'cover-repair'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 76, boss: 78, raid: 78, pvp: 74, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '蓄力速度', '防御力'],
      cube: '活力魔方'
    }
  },
  {
    id: 'chime',
    nameCn: '钟鸣',
    nameGlobal: 'Chime',
    aliases: ['皇冠副官', '小敲钟', '恰姆'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'shield'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 54,
    scores: { campaign: 78, boss: 82, raid: 84, pvp: 62, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'nayuta',
    nameCn: '那由他',
    nameGlobal: 'Nayuta',
    aliases: ['娜由塔', '禅师朝圣', '僧侣朝圣'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'wind',
    manufacturer: 'pilgrim',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'healer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 92, boss: 94, raid: 95, pvp: 76, tower: 95 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '蓄力速度'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'liberalio',
    nameCn: '利贝雷利奥',
    nameGlobal: 'Liberalio',
    aliases: ['水母', '海蜇', '利贝'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'water',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'aoe', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 93, boss: 95, raid: 96, pvp: 84, tower: 96 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '补弹魔方 / 蓄速魔方'
    }
  },
  {
    id: 'velvet',
    nameCn: '丝绒',
    nameGlobal: 'Velvet',
    aliases: ['女仆丝绒', '薇尔薇特'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'fire',
    manufacturer: 'tetra',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'fire-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 78, boss: 84, raid: 86, pvp: 62, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '优越代码'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'ade-agent-bunny',
    nameCn: '艾德：兔女郎特工',
    nameGlobal: 'Ade: Agent Bunny',
    aliases: ['兔女郎艾德', '兔艾德', '特工兔艾德'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['buffer', 'pierce-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 80, boss: 86, raid: 88, pvp: 64, tower: 86 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '蓄力速度', '装弹数'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'milk-blooming-bunny',
    nameCn: '米尔克：花漾兔女郎',
    nameGlobal: 'Milk: Blooming Bunny',
    aliases: ['兔女郎米尔克', '花漾兔女郎', '花漾米尔克', '兔米尔克', '米尔克花漾兔女郎'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'tetra',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['dps', 'pierce', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 68,
    scores: { campaign: 84, boss: 90, raid: 92, pvp: 68, tower: 90 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '装弹数'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },
  {
    id: 'quiry-blind-rudolph',
    nameCn: '基里：盲眼驯鹿',
    nameGlobal: 'Quiry: Blind Rudolph',
    aliases: ['圣诞基里', '冬基里', '盲眼驯鹿', '驯鹿基里', '基里盲眼驯鹿'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'wind',
    manufacturer: 'elysion',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['healer', 'buffer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 76, boss: 80, raid: 82, pvp: 62, tower: 84 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '装弹数', '攻击力'],
      cube: '补弹魔方 / 活力魔方'
    }
  },
  {
    id: 'dorothy-goddess',
    nameCn: '桃乐丝：女神',
    nameGlobal: 'Dorothy: Goddess',
    aliases: ['女神桃乐丝', '女神桃', '新年桃乐丝', '桃乐丝女神'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'cdr', 'water-buffer', 'sustain'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 66,
    scores: { campaign: 97, boss: 98, raid: 99, pvp: 84, tower: 99 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方 / 换弹魔方'
    }
  },
  {
    id: 'snow-white-heavy-arms',
    nameCn: '白雪公主：重装武装',
    nameGlobal: 'Snow White: Heavy Arms',
    aliases: ['重装白雪', '武装白雪', '白雪重装', '白雪公主重装武装'],
    burst: 3,
    burstCd: 40,
    weapon: 'SR',
    element: 'iron',
    manufacturer: 'pilgrim',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'pierce', 'boss-killer', 'nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 72,
    scores: { campaign: 91, boss: 96, raid: 97, pvp: 74, tower: 95 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['优越代码', '攻击力', '蓄力速度', '蓄力伤害'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },

  // ==================== 反常联动角色 (Abnormal Collab SSRs) ====================
  {
    id: 'asuka',
    nameCn: '明日香',
    nameGlobal: 'Asuka Shikinami Langley',
    aliases: ['阿斯卡', '式波明日香', '火阿斯卡', '原皮明日香', 'EVA明日香'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'fire',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'pierce', 'fire-buffer', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 60,
    scores: { campaign: 94, boss: 97, raid: 98, pvp: 72, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'asuka-wille',
    nameCn: '明日香：WILLE',
    nameGlobal: 'Asuka: WILLE',
    aliases: ['风阿斯卡', '二期明日香', '风明日香', '阿斯卡WILLE'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'wind',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'wind-core', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 50,
    scores: { campaign: 94, boss: 97, raid: 98, pvp: 68, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/10/10',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'rei-ayanami',
    nameCn: '绫波丽',
    nameGlobal: 'Rei Ayanami',
    aliases: ['零号机', '绫波零', '火丽', '原皮绫波丽'],
    burst: 3,
    burstCd: 40,
    weapon: 'MG',
    element: 'fire',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'fire-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 48,
    scores: { campaign: 88, boss: 93, raid: 95, pvp: 64, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/10/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'rei-tentative-name',
    nameCn: '绫波丽（暂称）',
    nameGlobal: 'Rei Ayanami (Tentative Name)',
    aliases: ['黑丽', '风丽', '暂称绫波丽', '二期绫波丽'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'wind-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 89, boss: 94, raid: 96, pvp: 66, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/10/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'mari',
    nameCn: '真希波',
    nameGlobal: 'Mari Makinami Illustrious',
    aliases: ['眼镜EVA', '玛丽', '真希波玛丽'],
    burst: 2,
    burstCd: 20,
    weapon: 'SR',
    element: 'electric',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['buffer', 'pierce-buffer', 'shield'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 66,
    scores: { campaign: 88, boss: 94, raid: 96, pvp: 68, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['攻击力', '装弹数', '蓄力速度'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },
  {
    id: '2b',
    nameCn: '2B',
    nameGlobal: '2B',
    aliases: ['寄叶二号B型', '尼尔2B', '二逼'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'fire',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'hp-scaler', 'pvp-tank'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 64,
    scores: { campaign: 82, boss: 86, raid: 86, pvp: 82, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '7/10/10',
      olLines: ['最大体力', '优越代码', '暴击率'],
      cube: '活力魔方'
    }
  },
  {
    id: 'a2',
    nameCn: 'A2',
    nameGlobal: 'A2',
    aliases: ['寄叶A型二号', '尼尔A2', '大剑A2'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'aoe', 'parts-dmg', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 84,
    scores: { campaign: 86, boss: 85, raid: 86, pvp: 84, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['攻击力', '装弹数', '蓄力速度'],
      cube: '蓄速魔方 / 补弹魔方'
    }
  },
  {
    id: 'emilia',
    nameCn: '艾米莉亚',
    nameGlobal: 'Emilia',
    aliases: ['EMT', '爱蜜莉雅', '艾蜜莉雅', 'RE0女主'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'water',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'aoe', 'pvp-battery', 'pvp-nuke'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 92,
    scores: { campaign: 88, boss: 90, raid: 92, pvp: 96, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '10/7/10',
      olLines: ['蓄力速度', '优越代码', '攻击力', '装弹数'],
      cube: '充能魔方 / 蓄速魔方'
    }
  },
  {
    id: 'rem',
    nameCn: '雷姆',
    nameGlobal: 'Rem',
    aliases: ['蕾姆', '蓝毛女仆', 'RE0雷姆', '机枪奶B2'],
    burst: 2,
    burstCd: 20,
    weapon: 'MG',
    element: 'water',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['healer', 'rl-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 48,
    scores: { campaign: 85, boss: 91, raid: 93, pvp: 64, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '7/10/10',
      olLines: ['攻击力', '优越代码', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'power',
    nameCn: '帕瓦',
    nameGlobal: 'Power',
    aliases: ['血魔', '电锯人帕瓦'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'fire',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 80,
    scores: { campaign: 74, boss: 78, raid: 78, pvp: 80, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '4/7/7',
      olLines: ['攻击力', '蓄力速度', '优越代码'],
      cube: '蓄速魔方'
    }
  },
  {
    id: 'makima',
    nameCn: '玛奇玛',
    nameGlobal: 'Makima',
    aliases: ['坏女人', '电锯人玛奇玛', '不屈坦'],
    burst: 2,
    burstCd: 20,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['taunt', 'indomitability', 'pvp-tank'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 70, boss: 72, raid: 70, pvp: 88, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '4/7/4',
      olLines: ['最大体力', '防御力'],
      cube: '活力魔方'
    }
  },

  // ==================== 补充高人气常驻 SSR（满足双服全图鉴深度） ====================
  {
    id: 'ada-wong',
    nameCn: '艾达',
    nameGlobal: 'Ada Wong',
    aliases: ['艾达王', '生化艾达'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'electric',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'electric-buffer', 'sub-dps'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 74,
    scores: { campaign: 82, boss: 88, raid: 90, pvp: 72, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['优越代码', '攻击力', '蓄力速度'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'jill-valentine',
    nameCn: '吉尔',
    nameGlobal: 'Jill Valentine',
    aliases: ['吉尔瓦伦丁', '生化吉尔'],
    burst: 3,
    burstCd: 40,
    weapon: 'AR',
    element: 'electric',
    manufacturer: 'abnormal',
    servers: ['global'],
    cnBuffNote: '',
    roles: ['dps', 'boss-killer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 60,
    scores: { campaign: 80, boss: 86, raid: 88, pvp: 66, tower: 70 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['优越代码', '攻击力', '装弹数'],
      cube: '补弹魔方'
    }
  },
  {
    id: 'quiry',
    nameCn: '基里',
    nameGlobal: 'Quiry',
    aliases: ['近视警察', '盲人警察', '奇里'],
    burst: 3,
    burstCd: 40,
    weapon: 'RL',
    element: 'wind',
    manufacturer: 'elysion',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['healer', 'pvp-battery'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 78,
    scores: { campaign: 66, boss: 68, raid: 66, pvp: 74, tower: 74 },
    cnScores: { campaign: 68, boss: 70, raid: 68, pvp: 76, tower: 76 },
    buildHint: {
      skills: '4/4/7',
      olLines: ['最大体力', '蓄力速度'],
      cube: '充能魔方'
    }
  },
  {
    id: 'mori',
    nameCn: '莫莉',
    nameGlobal: 'Mori',
    aliases: ['莫丽', '莫利', '钻头妹', '护盾莫莉'],
    burst: 2,
    burstCd: 20,
    weapon: 'AR',
    element: 'wind',
    manufacturer: 'missilis',
    servers: ['global', 'cn'],
    cnBuffNote: '',
    roles: ['shield', 'taunt', 'sustain', 'def-buffer'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 58,
    scores: { campaign: 76, boss: 78, raid: 78, pvp: 72, tower: 82 },
    cnScores: null,
    buildHint: {
      skills: '7/7/7',
      olLines: ['最大体力', '防御力', '装弹数'],
      cube: '活力魔方 / 补弹魔方'
    }
  },
  {
    id: 'rei',
    nameCn: '莱伊',
    nameGlobal: 'Rei',
    aliases: ['企鹅萝莉', '企鹅妹', '纳鲁'],
    burst: 1,
    burstCd: 20,
    weapon: 'SMG',
    element: 'water',
    manufacturer: 'tetra',
    servers: ['cn', 'global'],
    cnBuffNote: '',
    roles: ['taunt', 'shield'],
    hasTreasure: false,
    treasureNote: '',
    pvpCharge: 52,
    scores: { campaign: 62, boss: 62, raid: 60, pvp: 62, tower: 68 },
    cnScores: { campaign: 64, boss: 64, raid: 62, pvp: 64, tower: 70 },
    buildHint: {
      skills: '4/4/4',
      olLines: ['最大体力', '防御力'],
      cube: '活力魔方'
    }
  }
];

const NIKKE_BY_ID = new Map(NIKKE_ROSTER.map((n) => [n.id, n]));

const VALID_SERVER_SET = new Set(Object.keys(SERVERS));
const VALID_BURST_SET = new Set([1, 2, 3, 'all', '1or3']);
const VALID_CD_SET = new Set([20, 40, 60]);
const VALID_WEAPON_SET = new Set(Object.keys(WEAPON_META));
const VALID_ELEMENT_SET = new Set(ELEMENTS);
const VALID_MFR_SET = new Set(MANUFACTURERS);

function cloneNikke(n) {
  return {
    ...n,
    aliases: [...(n.aliases || [])],
    servers: [...(n.servers || [])],
    roles: [...(n.roles || [])],
    scores: { ...(n.scores || {}) },
    cnScores: n.cnScores ? { ...n.cnScores } : null,
    buildHint: n.buildHint
      ? { ...n.buildHint, olLines: [...(n.buildHint.olLines || [])] }
      : { skills: '7/7/7', olLines: ['攻击力', '优越代码'], cube: '补弹魔方' }
  };
}

function unionStrings(baseArr, extraArr, allowSet = null) {
  const out = [];
  const seen = new Set();
  for (const item of [...(baseArr || []), ...(extraArr || [])]) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const val = item.trim();
    if (allowSet && !allowSet.has(val)) continue;
    if (!seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

/**
 * 只读合并热加载角色增量补丁（绝不修改原 NIKKE_ROSTER 数组）
 * 支持新增 SSR 角色，或给已有角色追加 servers / aliases / roles / cnScores / scores 等字段。
 * @param {object|Array|null} patch
 * @returns {Array<object>}
 */
export function mergeRosterPatch(patch) {
  const cloned = NIKKE_ROSTER.map(cloneNikke);
  if (!patch || typeof patch !== 'object') return cloned;

  const entries = Array.isArray(patch)
    ? patch
    : [
        ...(Array.isArray(patch.patches) ? patch.patches : []),
        ...(Array.isArray(patch.updates) ? patch.updates : []),
        ...(Array.isArray(patch.upsert) ? patch.upsert : []),
        ...(Array.isArray(patch.add) ? patch.add : [])
      ];

  if (entries.length === 0) return cloned;

  const byId = new Map(cloned.map((n) => [n.id, n]));

  for (const item of entries) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) continue;
    const id = item.id.trim();
    const existing = byId.get(id);

    if (existing) {
      if (typeof item.nameCn === 'string' && item.nameCn.trim()) existing.nameCn = item.nameCn.trim();
      if (typeof item.nameGlobal === 'string' && item.nameGlobal.trim()) existing.nameGlobal = item.nameGlobal.trim();
      if (Array.isArray(item.aliases)) existing.aliases = unionStrings(existing.aliases, item.aliases);
      if (Array.isArray(item.servers)) {
        const mergedSrv = unionStrings(existing.servers, item.servers, VALID_SERVER_SET);
        if (mergedSrv.length > 0) existing.servers = mergedSrv;
      }
      if (Array.isArray(item.roles)) existing.roles = unionStrings(existing.roles, item.roles);
      if (VALID_BURST_SET.has(item.burst)) existing.burst = item.burst;
      if (VALID_CD_SET.has(item.burstCd)) existing.burstCd = item.burstCd;
      if (VALID_WEAPON_SET.has(item.weapon)) existing.weapon = item.weapon;
      if (VALID_ELEMENT_SET.has(item.element)) existing.element = item.element;
      if (VALID_MFR_SET.has(item.manufacturer)) existing.manufacturer = item.manufacturer;
      if (typeof item.cnBuffNote === 'string') existing.cnBuffNote = item.cnBuffNote;
      if (typeof item.hasTreasure === 'boolean') existing.hasTreasure = item.hasTreasure;
      if (typeof item.treasureNote === 'string') existing.treasureNote = item.treasureNote;
      if (typeof item.pvpCharge === 'number' && item.pvpCharge >= 0 && item.pvpCharge <= 100) {
        existing.pvpCharge = item.pvpCharge;
      }
      if (item.scores && typeof item.scores === 'object') {
        for (const k of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
          if (typeof item.scores[k] === 'number' && item.scores[k] >= 0 && item.scores[k] <= 100) {
            existing.scores[k] = item.scores[k];
          }
        }
      }
      if (item.cnScores && typeof item.cnScores === 'object') {
        const nextCn = existing.cnScores ? { ...existing.cnScores } : {};
        for (const k of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
          if (typeof item.cnScores[k] === 'number' && item.cnScores[k] >= 0 && item.cnScores[k] <= 100) {
            nextCn[k] = item.cnScores[k];
          }
        }
        existing.cnScores = Object.keys(nextCn).length > 0 ? nextCn : existing.cnScores;
      }
      if (item.buildHint && typeof item.buildHint === 'object') {
        existing.buildHint = {
          skills: typeof item.buildHint.skills === 'string' && item.buildHint.skills ? item.buildHint.skills : existing.buildHint.skills,
          olLines: Array.isArray(item.buildHint.olLines) && item.buildHint.olLines.length > 0 ? [...item.buildHint.olLines] : existing.buildHint.olLines,
          cube: typeof item.buildHint.cube === 'string' && item.buildHint.cube ? item.buildHint.cube : existing.buildHint.cube
        };
      }
    } else {
      // 新增角色必须具备核心必填字段
      if (
        !item.nameCn ||
        !item.nameGlobal ||
        !VALID_BURST_SET.has(item.burst) ||
        !VALID_WEAPON_SET.has(item.weapon) ||
        !VALID_ELEMENT_SET.has(item.element) ||
        !VALID_MFR_SET.has(item.manufacturer)
      ) {
        continue;
      }
      const servers = unionStrings([], Array.isArray(item.servers) ? item.servers : ['global'], VALID_SERVER_SET);
      const baseScores = { campaign: 78, boss: 78, raid: 78, pvp: 68, tower: 78 };
      if (item.scores && typeof item.scores === 'object') {
        for (const k of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
          if (typeof item.scores[k] === 'number' && item.scores[k] >= 0 && item.scores[k] <= 100) {
            baseScores[k] = item.scores[k];
          }
        }
      }
      const created = {
        id,
        nameCn: String(item.nameCn).trim(),
        nameGlobal: String(item.nameGlobal).trim(),
        aliases: unionStrings([], item.aliases),
        burst: item.burst,
        burstCd: VALID_CD_SET.has(item.burstCd) ? item.burstCd : item.burst === 3 ? 40 : 20,
        weapon: item.weapon,
        element: item.element,
        manufacturer: item.manufacturer,
        servers: servers.length > 0 ? servers : ['global'],
        cnBuffNote: typeof item.cnBuffNote === 'string' ? item.cnBuffNote : '',
        roles: unionStrings([], item.roles),
        hasTreasure: Boolean(item.hasTreasure),
        treasureNote: typeof item.treasureNote === 'string' ? item.treasureNote : '',
        pvpCharge: typeof item.pvpCharge === 'number' && item.pvpCharge >= 0 && item.pvpCharge <= 100 ? item.pvpCharge : 58,
        scores: baseScores,
        cnScores: item.cnScores && typeof item.cnScores === 'object' ? { ...item.cnScores } : null,
        buildHint: {
          skills: item.buildHint?.skills || '7/7/7',
          olLines: Array.isArray(item.buildHint?.olLines) && item.buildHint.olLines.length > 0 ? [...item.buildHint.olLines] : ['攻击力', '优越代码'],
          cube: item.buildHint?.cube || '补弹魔方'
        }
      };
      cloned.push(created);
      byId.set(id, created);
    }
  }

  return cloned;
}

/**
 * 获取指定区服已实装的角色全表
 * @param {'cn'|'global'} server
 */
export function getRosterForServer(server = 'cn') {
  const srv = server === 'global' ? 'global' : 'cn';
  return NIKKE_ROSTER.filter((n) => n.servers.includes(srv));
}

/**
 * 按 ID 精确查询角色
 * @param {string} id
 */
export function getNikkeById(id) {
  if (!id || typeof id !== 'string') return null;
  return NIKKE_BY_ID.get(id) || null;
}

/** 优雅角色短名映射（供配队 5 人真头像舞台与 1080px Canvas 海报共用，避免窄卡截断） */
const SHORT_NAME_MAP = {
  'scarlet-black-shadow': '暗影红莲',
  'd-killer-wife': '杀手妻子',
  'anis-sparkling-summer': '夏日阿妮斯',
  'rapi-red-hood': '帽毗',
  'snow-white-innocent-days': '幼白雪',
  'snow-white-heavy-arms': '重装白雪',
  'ludmilla-winter-owner': '冬日鲁德米拉',
  'privaty-unkind-maid': '女仆普丽瓦蒂',
  'mast-romantic-maid': '女仆马斯特',
  'anchor-innocent-maid': '女仆安克',
  'soda-twinkling-bunny': '兔女郎索达',
  'alice-wonderland-bunny': '兔女郎爱丽丝',
  'maiden-ice-rose': '冰梅登',
  'guillotine-winter-slayer': '寒冬吉萝婷',
  'rosanna-chic-ocean': '泳装罗珊娜',
  'sakura-bloom-in-summer': '夏日樱花',
  'mary-bay-goddess': '泳装梅里',
  'helm-aquamarine': '泳装海伦',
  'dorothy-goddess': '女神桃乐丝',
  'dorothy-serendipity': '泳装桃乐丝',
  'milk-blooming-bunny': '兔米尔克',
  'ade-agent-bunny': '兔爱德',
  'quiry-blind-rudolph': '驯鹿基里',
  'quency-escape-queen': '逃生坎西',
  'mihara-bonding-chain': '锁链米哈拉',
  'anne-miracle-fairy': '圣诞安妮',
  'rupee-winter-shopper': '圣诞露菲',
  'mica-snow-buddy': '冬日米卡',
  'neon-blue-ocean': '泳装尼恩',
  'elegg-boom-and-shock': '泳装伊莱格',
  'rapunzel-pure-grace': '幼长发',
  'asuka-wille': '风明日香',
  'rei-tentative-name': '暂称绫波丽'
};

/**
 * 获取角色优雅短名（支持传入角色对象或角色 ID）
 * @param {object|string} nikkeOrId
 * @returns {string}
 */
export function getNikkeShortName(nikkeOrId) {
  if (!nikkeOrId) return '';
  const nikke = typeof nikkeOrId === 'string' ? getNikkeById(nikkeOrId) : nikkeOrId;
  const id = typeof nikkeOrId === 'string' ? nikkeOrId : nikke?.id;
  if (id && SHORT_NAME_MAP[id]) return SHORT_NAME_MAP[id];

  const rawName = (nikke?.nameCn || (typeof nikkeOrId === 'string' ? nikkeOrId : '')).trim();
  if (!rawName) return '';

  // 带冒号的未收录异格：若副标题简洁（<= 5 字）优先取副标题，否则精炼组合
  const colonIdx = rawName.search(/[：:]/);
  if (colonIdx > 0) {
    const base = rawName.slice(0, colonIdx).trim();
    const sub = rawName.slice(colonIdx + 1).trim();
    if (sub && sub.length <= 5) return sub;
    if (base && sub) return `${sub.slice(0, 2)}${base}`;
  }
  const parenIdx = rawName.search(/[（(]/);
  if (parenIdx > 0 && rawName.length > 6) {
    return rawName.slice(0, parenIdx).trim();
  }
  return rawName;
}

/**
 * 计算某角色在指定区服、是否开启珍藏品时的有效评分
 * @param {object} nikke
 * @param {'cn'|'global'} server
 * @param {boolean} hasTreasure
 */
export function getEffectiveScores(nikke, server = 'cn', hasTreasure = false) {
  if (!nikke || !nikke.scores) {
    return { campaign: 0, boss: 0, raid: 0, pvp: 0, tower: 0 };
  }
  const effective = { ...nikke.scores };
  if (server === 'cn' && nikke.cnScores && typeof nikke.cnScores === 'object') {
    for (const key of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
      if (typeof nikke.cnScores[key] === 'number') {
        effective[key] = nikke.cnScores[key];
      }
    }
  }
  if (hasTreasure && nikke.hasTreasure) {
    const treasureBonuses = {
      helm: { campaign: 12, boss: 13, raid: 13, pvp: 10, tower: 11 },
      laplace: { campaign: 9, boss: 12, raid: 12, pvp: 5, tower: 9 },
      exia: { campaign: 6, boss: 12, raid: 14, pvp: 4, tower: 9 },
      drake: { campaign: 7, boss: 9, raid: 10, pvp: 5, tower: 8 },
      miranda: { campaign: 7, boss: 11, raid: 12, pvp: 4, tower: 9 },
      tove: { campaign: 6, boss: 7, raid: 6, pvp: 4, tower: 6 },
      viper: { campaign: 7, boss: 9, raid: 10, pvp: 5, tower: 8 },
      diesel: { campaign: 7, boss: 8, raid: 8, pvp: 6, tower: 8 },
      frima: { campaign: 6, boss: 10, raid: 11, pvp: 4, tower: 8 },
      bay: { campaign: 5, boss: 6, raid: 6, pvp: 6, tower: 6 },
      milk: { campaign: 6, boss: 8, raid: 9, pvp: 5, tower: 7 },
      julia: { campaign: 7, boss: 9, raid: 9, pvp: 5, tower: 8 }
    };
    const bonus = treasureBonuses[nikke.id] || { campaign: 6, boss: 8, raid: 8, pvp: 5, tower: 7 };
    for (const key of ['campaign', 'boss', 'raid', 'pvp', 'tower']) {
      effective[key] = Math.min(99, effective[key] + bonus[key]);
    }
  }
  return effective;
}

/**
 * 双服典型玩家示例 Box（各自 30~33 名角色，全部严格归属对应区服）
 * 覆盖个突 5 队、联盟 3 刀、PVP 3 队与 4 大企业塔
 */
export const DEMO_BOXES = {
  cn: [
    // B1 核心 (7)
    'liter',
    'dorothy',
    'd-killer-wife',
    'tia',
    'volume',
    'jackal',
    'noise',
    'pepper',
    'tove',
    // B2 核心 (8)
    'naga',
    'blanc',
    'centi',
    'marciana',
    'biscuit',
    'noah',
    'dolla',
    'rupee',
    'helm-aquamarine',
    // B3 / 全阶核心 (15)
    'red-hood',
    'scarlet-black-shadow',
    'modernia',
    'scarlet',
    'alice',
    'maxwell',
    'noir',
    'anis-sparkling-summer',
    'ludmilla-winter-owner',
    'helm',
    'privaty',
    'laplace',
    'drake',
    'snow-white',
    'guillotine'
  ],
  global: [
    // B1 / 可变阶核心 (9)
    'little-mermaid',
    'rapi-red-hood',
    'liter',
    'rouge',
    'd-killer-wife',
    'tia',
    'jackal',
    'noise',
    'tove',
    // B2 核心 (9)
    'crown',
    'grave',
    'naga',
    'blanc',
    'mast-romantic-maid',
    'anchor-innocent-maid',
    'centi',
    'biscuit',
    'noah',
    // B3 / 全阶核心 (16)
    'cinderella',
    'red-hood',
    'scarlet-black-shadow',
    'modernia',
    'scarlet',
    'alice',
    'asuka',
    'ein',
    'noir',
    'anis-sparkling-summer',
    'helm',
    'maiden-ice-rose',
    'quency-escape-queen',
    'emilia',
    'privaty-unkind-maid',
    'laplace'
  ]
};
