/**
 * 胜利女神：妮姬（NIKKE）双服版本情报数据源（活动摘要 & 当期/即将上新妮姬 & 限时礼包码）
 * 数据基准日：2026-12-28
 * 纯标准 ESM，零 Node 专属依赖，供浏览器前端与 Node 后端共享。
 */

export const EVENTS_UPDATED_AT = '2026-12-28';

export const EVENTS_FEED = {
  cn: {
    server: 'cn',
    updatedAt: EVENTS_UPDATED_AT,
    headline: '国服冬日大版本「ICE DRAGON SAGA 冰龙传奇」火热进行中，元旦新年重磅卡池在即（国服礼包码请留意游戏内公告/TapTap 官方动态，与国际服 CDK 不通用）',
    activities: [
      {
        id: 'cn-ice-dragon-saga',
        title: '「ICE DRAGON SAGA 冰龙传奇」冬日大型版本',
        status: 'live',
        period: '2026-12-16 ~ 2027-01-13',
        bannerImage: '/assets/events/cn-ice-dragon.webp',
        summary: '勇者吉萝婷与梅登冬日主题大型剧情活动，开放限定迷你游戏、困难关卡与冬日专属活动商店。',
        highlights: [
          '活动商店优先搬空高级招募券、普通招募券与核心尘埃箱',
          '剧情困难模式解锁后记得每天买满额外入场票刷红球',
          '梅登：冰玫瑰与吉萝婷：寒冬杀手双冬日限定同步 UP'
        ]
      },
      {
        id: 'cn-bunny-banner-ending',
        title: '兔女郎特殊招募收官提醒',
        status: 'ending_soon',
        period: '至 2026-12-29 23:59 截止',
        bannerImage: '/assets/events/cn-bunny.webp',
        summary: '「米尔克：花漾兔女郎」特殊招募即将结束，想补铁甲穿透狙击或图鉴的指挥官请抓紧最后窗口。',
        highlights: [
          '卡池将于 12 月 29 日 23:59 关闭，黄金积分券可按需保底',
          '非刚需玩家建议保留金票与钻石留给元旦新年重磅卡池'
        ]
      },
      {
        id: 'cn-newyear-2027-preview',
        title: '2027 元旦 / 新年版本前瞻预告',
        status: 'upcoming',
        period: '2027-01 上旬开启',
        bannerImage: '/assets/events/cn-newyear.webp',
        summary: '1 月初预计接档新年主题大型活动与重磅超标准 / 朝圣者级限定卡池，同步伴随新年签到与自选福利。',
        highlights: [
          '强烈建议提前预留至少 200 张黄金积分券应对 1% 概率大池',
          '国服礼包码请留意游戏内公告与 TapTap 官方动态（国服与国际服 CDK 不通用）'
        ]
      }
    ],
    upcomingNikkes: [
      {
        id: 'maiden-ice-rose',
        rosterId: 'maiden-ice-rose',
        nameCn: '梅登：冰玫瑰',
        nameGlobal: 'Maiden: Ice Rose',
        status: 'live',
        period: '至 2027-01-06',
        burst: 3,
        weapon: 'RL',
        element: 'electric',
        manufacturer: 'elysion',
        roleText: '防御型 · 电击体系核心辅C',
        pullAdvice: '必抽/金票推荐',
        summary: '极乐净土顶级电击主副 C，兼具电击队增益与超高爆发倍率，个突电击弱点与极乐塔刚需。'
      },
      {
        id: 'guillotine-winter-slayer',
        rosterId: 'guillotine-winter-slayer',
        nameCn: '吉萝婷：寒冬杀手',
        nameGlobal: 'Guillotine: Winter Slayer',
        status: 'live',
        period: '至 2027-01-13',
        burst: 3,
        weapon: 'AR',
        element: 'water',
        manufacturer: 'elysion',
        roleText: '火力型 · 水冷增伤主C',
        pullAdvice: '按Box补强',
        summary: '水冷属性稳定输出与水冷队增伤核心，极乐净土水冷攻坚优秀拼图，缺水冷 C 推荐入手。'
      },
      {
        id: 'milk-blooming-bunny',
        rosterId: 'milk-blooming-bunny',
        nameCn: '米尔克：花漾兔女郎',
        nameGlobal: 'Milk: Blooming Bunny',
        status: 'ending_soon',
        period: '至 2026-12-29',
        burst: 3,
        weapon: 'SR',
        element: 'iron',
        manufacturer: 'tetra',
        roleText: '火力型 · 铁甲穿透狙击',
        pullAdvice: '按Box补强',
        summary: '泰特拉铁甲穿透型狙击 C，对铁甲弱点多判定 Boss 表现亮眼；卡池即将收官，按铁甲 Box 缺口决定。'
      },
      {
        id: 'cn-newyear-2027-tba',
        rosterId: null,
        nameCn: '2027 新年重磅新妮姬（即将揭晓）',
        nameGlobal: '2027 New Year Special Nikke (TBA)',
        status: 'upcoming',
        period: '2027-01 上旬',
        burst: '待公布',
        weapon: '待公布',
        element: '待公布',
        manufacturer: 'pilgrim',
        roleText: '预计朝圣者 / 超标准级主核',
        pullAdvice: '必抽/金票推荐',
        summary: '元旦档历来是全年含金量最高的人权卡窗口，建议优先保留 200 黄金积分券直接兑换。'
      }
    ],
    giftCodes: []
  },

  global: {
    server: 'global',
    updatedAt: EVENTS_UPDATED_AT,
    headline: '国际服 2027 新年大版本《FAIRY TALE\'S END》12/31 震撼上线，「桃乐丝：女神」即将降临，12/27 直播 5 组限时礼包码速领！',
    activities: [
      {
        id: 'global-fairy-tales-end',
        title: '2027 新年大版本《FAIRY TALE\'S END》',
        status: 'upcoming',
        period: '2026-12-31 更新开启',
        bannerImage: '/assets/events/global-fairytale.webp',
        summary: '女神部队回归方舟全语音新年大型剧情活动，伴随新年签到、邮件福利与全新单人突袭赛季。',
        highlights: [
          '全语音大型剧情活动，推进女神部队与方舟核心主线',
          '版本更新登录与活动商店赠送大量高级招募券与养成素材'
        ]
      },
      {
        id: 'global-newyear-step-up',
        title: '2027 新年步步高招募（Step-Up）',
        status: 'upcoming',
        period: '2027-01-01 开启',
        bannerImage: '/assets/events/global-stepup.webp',
        summary: '新年高性价比阶梯招募，拉满全阶段仅需 6,600 钻即可额外入手「2027 SSR 自选箱」。',
        highlights: [
          '总计 6,600 钻稳拿 1 个 SSR 自选箱（不含朝圣/限定），新手与缺体系拼图必抽',
          '自选箱优先补齐丽塔、娜迦、蒂亚、布兰儿、诺亚尔、露姬、爱丽丝等关键体系卡'
        ]
      },
      {
        id: 'global-winter-ending',
        title: '冬日限定收官提醒',
        status: 'ending_soon',
        period: '至 2026-12-31 截止',
        bannerImage: '/assets/events/global-winter.webp',
        summary: '冬日限定角色「基里：盲眼驯鹿」卡池将于 12 月 31 日关闭，非收集党建议留钻给新年朝圣池。',
        highlights: [
          '冬日活动商店与通行证奖励请在维护前全部兑换完毕',
          '12/31 更新后立即无缝衔接新年版本卡池'
        ]
      },
      {
        id: 'global-counters-birthday',
        title: '反击部队生日祝福 & 主线第二季预告',
        status: 'upcoming',
        period: '2027-01-01 起',
        bannerImage: '/assets/events/global-birthday.webp',
        summary: '指挥官档案登记生日即可领取反击部队专属语音礼物，同时官方已正式预告主线第二季全新篇章。',
        highlights: [
          '1 月 1 日起可在个人档案设置生日领取专属祝福语音与纪念品',
          '主线第二季新章节与新系统前瞻已在新年直播中揭晓'
        ]
      }
    ],
    upcomingNikkes: [
      {
        id: 'dorothy-goddess',
        rosterId: 'dorothy-goddess',
        nameCn: '桃乐丝：女神',
        nameGlobal: 'Dorothy: Goddess',
        status: 'upcoming',
        period: '2027-01-01 ~ 2027-01-22',
        burst: 2,
        weapon: 'SMG',
        element: 'water',
        manufacturer: 'pilgrim',
        roleText: '支援型 · 水冷朝圣者核心',
        pullAdvice: '必抽/金票推荐',
        summary: '12/27 新年直播重磅公布！朝圣者 1% 池爆裂 II 支援核心，强烈建议直接 200 金票兑换至少本体。'
      },
      {
        id: 'snow-white-heavy-arms',
        rosterId: 'snow-white-heavy-arms',
        nameCn: '白雪公主：重装武装',
        nameGlobal: 'Snow White: Heavy Arms',
        status: 'rerun',
        period: '2027-01-01 新年限定复刻',
        burst: 3,
        weapon: 'SR',
        element: 'iron',
        manufacturer: 'pilgrim',
        roleText: '火力型 · 铁甲重装核爆',
        pullAdvice: '按Box补强',
        summary: '新年限定朝圣复刻，高倍率铁甲穿透蓄力爆发主 C，缺铁甲突袭主力或高练度追求者可补。'
      },
      {
        id: 'rapi-red-hood',
        rosterId: 'rapi-red-hood',
        nameCn: '新年朝圣者 / 超标准特招（拉毗：小红帽 / 红莲：暗影等）',
        nameGlobal: 'New Year Pilgrim / Overspec Pick-Up',
        status: 'upcoming',
        period: '2027-01-01 开启',
        burst: '1or3',
        weapon: 'MG',
        element: 'fire',
        manufacturer: 'elysion',
        roleText: '顶级朝圣 / 超标准主核复刻',
        pullAdvice: '必抽/金票推荐',
        summary: '拉毗：小红帽与红莲：暗影均为全玩法 T0 天花板，尚未拥有本体的指挥官优先级极高。'
      },
      {
        id: 'quiry-blind-rudolph',
        rosterId: 'quiry-blind-rudolph',
        nameCn: '基里：盲眼驯鹿',
        nameGlobal: 'Quiry: Blind Rudolph',
        status: 'ending_soon',
        period: '至 2026-12-31',
        burst: 2,
        weapon: 'MG',
        element: 'wind',
        manufacturer: 'elysion',
        roleText: '支援型 · 冬日限定风压',
        pullAdvice: 'XP/省钻观望',
        summary: '冬日限定风压机枪辅助，实用性偏对策与图鉴收藏，新年大池前夕建议普通玩家省钻观望。'
      }
    ],
    giftCodes: [
      { code: 'DOROTHY2027GIFT', reward: '高级招募券 ×2 等直播奖励', note: '2026-12-27 新年直播限时码，尽快兑换' },
      { code: 'MATIS2027GIFT', reward: '高级招募券 ×2 等直播奖励', note: '2026-12-27 新年直播限时码，尽快兑换' },
      { code: 'EDEN2027GIFT', reward: '高级招募券 ×2 等直播奖励', note: '2026-12-27 新年直播限时码，尽快兑换' },
      { code: 'COUNTERS2027GIFT', reward: '高级招募券 ×2 等直播奖励', note: '2026-12-27 新年直播限时码，尽快兑换' },
      { code: 'GODDESS2027GIFT', reward: '高级招募券 ×2 等直播奖励', note: '2026-12-27 新年直播限时码，尽快兑换' }
    ]
  }
};

/**
 * 获取指定区服的版本活动摘要、当期/上新妮姬与限时礼包码
 * @param {'cn'|'global'} server
 */
export function getEventsFeedForServer(server = 'cn') {
  const srv = server === 'global' ? 'global' : 'cn';
  const feed = EVENTS_FEED[srv];
  return {
    server: feed.server,
    updatedAt: feed.updatedAt,
    headline: feed.headline,
    activities: feed.activities.map((a) => ({ ...a, highlights: [...a.highlights] })),
    upcomingNikkes: feed.upcomingNikkes.map((n) => ({ ...n })),
    giftCodes: feed.giftCodes.map((g) => ({ ...g }))
  };
}

const VALID_ACTIVITY_STATUS = new Set(['live', 'upcoming', 'ending_soon']);
const VALID_NIKKE_STATUS = new Set(['upcoming', 'live', 'rerun', 'ending_soon']);
const VALID_PULL_ADVICE = new Set(['必抽/金票推荐', '按Box补强', 'XP/省钻观望']);

function sanitizeActivities(list, baseActivities = []) {
  if (!Array.isArray(list)) return null;
  const baseById = new Map(baseActivities.map((a) => [a.id, a]));
  const cleaned = list
    .filter((a) => a && typeof a === 'object' && typeof a.title === 'string' && a.title.trim())
    .map((a, idx) => {
      const id = typeof a.id === 'string' && a.id.trim() ? a.id.trim() : `live-act-${idx + 1}`;
      const fallbackBanner = baseById.get(id)?.bannerImage || baseActivities[idx % Math.max(1, baseActivities.length)]?.bannerImage || null;
      return {
        id,
        title: a.title.trim(),
        status: VALID_ACTIVITY_STATUS.has(a.status) ? a.status : 'live',
        period: typeof a.period === 'string' ? a.period.trim() : '进行中',
        bannerImage: typeof a.bannerImage === 'string' && a.bannerImage.trim() ? a.bannerImage.trim() : fallbackBanner,
        summary: typeof a.summary === 'string' ? a.summary.trim() : '',
        highlights: Array.isArray(a.highlights)
          ? a.highlights.filter((h) => typeof h === 'string' && h.trim()).map((h) => h.trim())
          : []
      };
    });
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizeUpcomingNikkes(list, baseNikkes = []) {
  if (!Array.isArray(list)) return null;
  const baseById = new Map(baseNikkes.map((n) => [n.id, n]));
  const cleaned = list
    .filter((n) => n && typeof n === 'object' && typeof n.nameCn === 'string' && n.nameCn.trim())
    .map((n, idx) => {
      const id = typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `live-nikke-${idx + 1}`;
      const rosterId =
        n.rosterId === null
          ? null
          : typeof n.rosterId === 'string' && n.rosterId.trim()
            ? n.rosterId.trim()
            : baseById.get(id)?.rosterId ?? id;
      return {
        id,
        rosterId,
        nameCn: n.nameCn.trim(),
        nameGlobal: typeof n.nameGlobal === 'string' && n.nameGlobal.trim() ? n.nameGlobal.trim() : n.nameCn.trim(),
        status: VALID_NIKKE_STATUS.has(n.status) ? n.status : 'upcoming',
        period: typeof n.period === 'string' ? n.period.trim() : '即将公布',
        burst: n.burst ?? '待公布',
        weapon: n.weapon ?? '待公布',
        element: n.element ?? '待公布',
        manufacturer: n.manufacturer ?? 'pilgrim',
        roleText: typeof n.roleText === 'string' ? n.roleText.trim() : '当期重点妮姬',
        pullAdvice: VALID_PULL_ADVICE.has(n.pullAdvice) ? n.pullAdvice : '按Box补强',
        summary: typeof n.summary === 'string' ? n.summary.trim() : ''
      };
    });
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizeGiftCodes(list) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const cleaned = [];
  for (const g of list) {
    if (!g || typeof g !== 'object' || typeof g.code !== 'string' || !g.code.trim()) continue;
    const code = g.code.trim().toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    cleaned.push({
      code,
      reward: typeof g.reward === 'string' && g.reward.trim() ? g.reward.trim() : '限时兑换奖励',
      note: typeof g.note === 'string' ? g.note.trim() : '限时有效，请尽快兑换'
    });
  }
  return cleaned;
}

/**
 * 合并服务端热加载的活动/上新/CDK 覆盖层；缺失或非法字段优雅回退内建基准，绝不破坏原数据
 * @param {'cn'|'global'} server
 * @param {object|null} overlay 支持整包 { updatedAt, cn, global } 或单服覆盖对象
 */
export function mergeEventsOverlay(server = 'cn', overlay = null) {
  const srv = server === 'global' ? 'global' : 'cn';
  const base = getEventsFeedForServer(srv);
  if (!overlay || typeof overlay !== 'object') return base;

  const srvOverlay =
    overlay[srv] && typeof overlay[srv] === 'object'
      ? overlay[srv]
      : !overlay.cn && !overlay.global
        ? overlay
        : null;

  if (!srvOverlay) {
    if (typeof overlay.updatedAt === 'string' && overlay.updatedAt.trim()) {
      return { ...base, updatedAt: overlay.updatedAt.trim() };
    }
    return base;
  }

  const validHeadline = typeof srvOverlay.headline === 'string' && srvOverlay.headline.trim() ? srvOverlay.headline.trim() : null;
  const validActivities = sanitizeActivities(srvOverlay.activities, base.activities);
  const validUpcoming = sanitizeUpcomingNikkes(srvOverlay.upcomingNikkes, base.upcomingNikkes);
  const parsedCodes = sanitizeGiftCodes(srvOverlay.giftCodes);
  const hasRealCodesOverride = parsedCodes !== null && parsedCodes.length > 0;

  // 若覆盖层未提供任何实质有效字段，直接完整回退内建基准（绝不采信空壳日期）
  const hasAnyValidContent = Boolean(validHeadline || validActivities || validUpcoming || hasRealCodesOverride);
  const updatedAt = hasAnyValidContent
    ? (typeof srvOverlay.updatedAt === 'string' && srvOverlay.updatedAt.trim()) ||
      (typeof overlay.updatedAt === 'string' && overlay.updatedAt.trim()) ||
      base.updatedAt
    : base.updatedAt;
  const headline = validHeadline || base.headline;
  const activities = validActivities || base.activities;
  const upcomingNikkes = validUpcoming || base.upcomingNikkes;
  const giftCodes =
    parsedCodes !== null && (parsedCodes.length > 0 || (srv === 'cn' && hasAnyValidContent))
      ? parsedCodes
      : base.giftCodes;

  return {
    server: srv,
    updatedAt,
    headline,
    activities,
    upcomingNikkes,
    giftCodes
  };
}
