/**
 * 胜利女神：妮姬（NIKKE）角色名规范化与多级模糊匹配器
 * 支持：
 * - 精确匹配 -> 别名匹配 -> 视觉多特征交叉锁人（爆裂/属性/武器消歧） -> 规范化包含匹配 -> Levenshtein 编辑距离匹配
 * - 支持传入热加载角色库 options.roster（WeakMap 索引缓存），热更新新角色与国服实装状态即时生效
 * - 严格防护：普通 SR 基础名拦截、纯类别通用词拦截、残缺异格防错落本体、多特征严重冲突拦截、双服跨服隔离
 * 纯标准 ESM，零 Node 专属依赖。
 */

import { NIKKE_ROSTER } from './nikke-roster.js';

/** 常见繁体字 -> 简体字映射（全面覆盖国际服繁中截图 OCR 常用字） */
const TRAD_TO_SIMP = {
  麗: '丽', 紅: '红', 蓮: '莲', 樂: '乐', 絲: '丝', 亞: '亚', 蘭: '兰', 兒: '儿',
  諾: '诺', 爾: '尔', 魯: '鲁', 麥: '麦', 愛: '爱', 長: '长', 髮: '发', 餅: '饼',
  乾: '干', 瑪: '玛', 罰: '罚', 櫻: '樱', 羅: '罗', 純: '纯', 裝: '装', 聖: '圣',
  誕: '诞', 僕: '仆', 閃: '闪', 殺: '杀', 絆: '绊', 鎖: '锁', 鏈: '链', 魚: '鱼',
  維: '维', 綸: '纶', 貝: '贝', 楊: '杨', 烏: '乌', 澤: '泽', 萊: '莱', 凱: '凯',
  達: '达', 華: '华', 銀: '银', 薩: '萨', 優: '优', 綻: '绽', 灣: '湾', 藍: '蓝',
  寶: '宝', 蘿: '萝', 龍: '龙', 驚: '惊', 蹟: '迹', 衝: '冲', 擊: '击', 潔: '洁',
  鐘: '钟', 鳴: '鸣', 絨: '绒', 綾: '绫', 霧: '雾', 鴉: '鸦', 劍: '剑', 國: '国',
  戰: '战', 護: '护', 雙: '双', 陰: '阴', 陽: '阳', 稱: '称', 暫: '暂', 禮: '礼',
  購: '购', 夥: '伙', 傑: '杰', 納: '纳', 馬: '马', 倫: '伦', 賽: '赛', 羈: '羁',
  盜: '盗', 壓: '压', 彈: '弹', 熱: '热', 燒: '烧', 電: '电', 風: '风', 鐵: '铁',
  貓: '猫', 獵: '猎', 槍: '枪', 砲: '炮', 機: '机', 醫: '医', 夢: '梦', 歡: '欢',
  輝: '辉', 綠: '绿', 黃: '黄', 雲: '云', 靈: '灵', 獨: '独', 獸: '兽', 絕: '绝',
  溫: '温', 飾: '饰', 畫: '画', 鏡: '镜', 燈: '灯', 煙: '烟', 島: '岛', 園: '园',
  衛: '卫', 隊: '队', 員: '员', 師: '师', 騎: '骑', 俠: '侠', 賊: '贼', 婦: '妇',
  媽: '妈', 孫: '孙', 爺: '爷', 親: '亲', 侶: '侣', 戀: '恋', 傷: '伤', 淚: '泪',
  懼: '惧', 亂: '乱', 靜: '静', 寧: '宁', 穩: '稳', 順: '顺', 榮: '荣', 譽: '誉',
  嚴: '严', 莊: '庄', 肅: '肃', 誠: '诚', 實: '实', 虛: '虚', 偽: '伪', 惡: '恶',
  殘: '残', 驕: '骄', 艷: '艳', 嬌: '娇', 軟: '软', 凍: '冻', 濕: '湿', 髒: '脏',
  雜: '杂', 簡: '简', 單: '单', 複: '复', 對: '对', 隻: '只', 個: '个', 條: '条',
  張: '张', 塊: '块', 顆: '颗', 組: '组', 場: '场', 詞: '词', 詩: '诗', 書: '书',
  飛: '飞', 躍: '跃', 動: '动', 處: '处', 滅: '灭', 興: '兴', 勝: '胜', 負: '负',
  贏: '赢', 輸: '输', 業: '业', 績: '绩', 勞: '劳', 辦: '办', 導: '导', 領: '领',
  統: '统', 帥: '帅', 將: '将', 軍: '军', 營: '营', 壘: '垒', 陣: '阵', 鋒: '锋',
  艦: '舰', 車: '车', 輛: '辆', 鑽: '钻', 礦: '矿', 鋼: '钢', 銅: '铜', 鎮: '镇',
  鄉: '乡', 曉: '晓', 確: '确', 準: '准', 備: '备', 結: '结', 終: '终', 啟: '启',
  閉: '闭', 進: '进', 關: '关', 開: '开', 遠: '远', 邊: '边', 內: '内', 後: '后',
  東: '东', 聲: '声', 響: '响', 氣: '气', 態: '态', 體: '体', 線: '线', 點: '点',
  間: '间', 時: '时', 來: '来', 從: '从', 與: '与', 為: '为', 無: '无', 蒼: '苍',
  嵐: '岚', 鈴: '铃', 凜: '凛', 緋: '绯', 楓: '枫', 薔: '蔷', 綺: '绮', 繪: '绘',
  織: '织', 縛: '缚', 縫: '缝', 縮: '缩', 總: '总', 繼: '继', 續: '续', 紀: '纪',
  紙: '纸', 紋: '纹', 細: '细', 經: '经', 綁: '绑', 綜: '综', 網: '网', 緊: '紧',
  緒: '绪', 練: '练', 繞: '绕', 絢: '绚', 馴: '驯'
};

/** 常见普通 SR 妮姬基础名：绝不允许误映射到 SSR */
const SR_BASE_NAMES = new Set([
  '拉毗', '阿妮斯', '尼恩', '米哈拉', '安克', '米卡', '贝洛塔', '德尔塔', '艾瑟儿', '安妮', 'n102',
  'rapi', 'anis', 'neon', 'mihara', 'anchor', 'mica', 'belorta', 'delta', 'ether', 'anne'
]);

/** 纯类别通用词：无特征辅助时禁止自动匹配到任何具体角色 */
const GENERIC_CATEGORY_WORDS = new Set([
  '女仆', '泳装', '夏日', '冬日', '冬装', '兔女郎', '圣诞', '白', '黑', '红', '蓝',
  '水', '火', '风', '电', '铁', '暗影', '纯真', '海洋', '女神', '女王', '公主',
  '少女', '兔', '猫', '龙', '枪', '炮', '盾', '奶', '新', '原皮', '超标准',
  'maid', 'summer', 'winter', 'bunny', 'christmas', 'white', 'black', 'shadow',
  'queen', 'princess', 'ocean', 'goddess', 'innocent', 'romantic', 'sparkling'
]);

/** 允许在提供视觉多特征（burst/element/weapon）时进行交叉消歧的单字/超短截断词 */
const SINGLE_CHAR_DISAMBIG_ALLOW = new Set(['白', '樱', '红', '梅', '海', '桃', '爱', '露', '玛', '鲁', '诺', '布', '普', '索', '罗', '吉', '坎', '艾', '基', '米']);

/** 异格/皮肤关键词：用于防混淆，避免异格角色被误匹配到本体或反向误匹配 */
const VARIANT_MARKERS = [
  '暗影', '黑莲', '暗莲', '纯真', '幼白', '小白', '泳装', '水阿', '水海', '水梅', '水桃',
  '冬装', '冬日', '温泉', '圣诞', '奇迹', '女仆', '兔女郎', '兔索', '兔爱', '兔艾',
  '冰玫瑰', '冰梅', '逃生', '怪盗', '杀手', '妻子', '羁绊', '锁链', '拉毗', '帽毗',
  '优雅海洋', '高雅海洋', '高雅海', '夏日绽放', '海湾女神', '海蓝宝石', '闪耀夏日',
  '蓝色海洋', '屠龙者', '雪地伙伴', '购物狂', '奇遇夏日', '爆燃冲击', '纯洁恩典',
  '幼长发', '暂称', '黑丽', '风阿', '风丽', '天真', '浪漫', '闪亮兔', '寒冬', '花漾',
  '盲眼', '驯鹿', '重装', '武装', '女神桃', 'wille', 'shadow', 'innocent', 'summer',
  'winter', 'maid', 'bunny', 'ice', 'escape', 'killer', 'bonding', 'ocean', 'bloom',
  'blooming', 'goddess', 'aquamarine', 'sparkling', 'miracle', 'slayer', 'serendipity',
  'grace', 'tentative', 'shopper', 'rudolph', 'heavy'
];

const ELEMENT_ALIAS_MAP = {
  fire: 'fire', 燃烧: 'fire', 火: 'fire', 灼热: 'fire',
  water: 'water', 水冷: 'water', 水: 'water',
  wind: 'wind', 风压: 'wind', 风: 'wind',
  electric: 'electric', 电击: 'electric', 电: 'electric', 雷: 'electric',
  iron: 'iron', 铁甲: 'iron', 铁: 'iron'
};

const WEAPON_ALIAS_MAP = {
  ar: 'AR', 步枪: 'AR',
  smg: 'SMG', 冲锋枪: 'SMG', 冲锋: 'SMG',
  sg: 'SG', 霰弹枪: 'SG', 霰弹: 'SG',
  sr: 'SR', 狙击步枪: 'SR', 狙击: 'SR',
  rl: 'RL', 发射器: 'RL', 火箭: 'RL',
  mg: 'MG', 机枪: 'MG'
};

/**
 * 规范化角色名称字符串
 * @param {string} str
 * @returns {string}
 */
export function normalizeName(str) {
  if (str === null || str === undefined) return '';
  let s = String(str).normalize('NFKC').trim().toLowerCase();
  if (!s) return '';

  let converted = '';
  for (const ch of s) {
    converted += TRAD_TO_SIMP[ch] || ch;
  }
  s = converted;

  s = s.replace(/\blv\.?\s*\d{1,3}\b/gi, ' ');
  s = s.replace(/\b(ssr|sr|r|max|core)\b/gi, ' ');
  s = s.replace(/[\+\*]\s*\d{1,2}\b/g, ' ');
  s = s.replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  return s;
}

function normalizeBurstFeature(val) {
  if (val === 1 || val === 2 || val === 3) return val;
  if (typeof val === 'string') {
    const t = val.trim().toUpperCase();
    if (t === '1' || t === 'I' || t === 'B1') return 1;
    if (t === '2' || t === 'II' || t === 'B2') return 2;
    if (t === '3' || t === 'III' || t === 'B3') return 3;
  }
  return null;
}

function normalizeElementFeature(val) {
  if (!val || typeof val !== 'string') return null;
  return ELEMENT_ALIAS_MAP[val.trim().toLowerCase()] || null;
}

function normalizeWeaponFeature(val) {
  if (!val || typeof val !== 'string') return null;
  return WEAPON_ALIAS_MAP[val.trim().toLowerCase()] || null;
}

function normalizeLimitBreak(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(10, Math.round(num)));
}

function normalizeHasTreasure(val) {
  return typeof val === 'boolean' ? val : null;
}

function countFeatureContradictions(nikke, features) {
  if (!features) return 0;
  let contradictions = 0;
  if (features.burst !== null) {
    const b = nikke.burst;
    const ok =
      b === features.burst ||
      b === 'all' ||
      (b === '1or3' && (features.burst === 1 || features.burst === 3));
    if (!ok) contradictions += 1;
  }
  if (features.element !== null && nikke.element !== features.element) contradictions += 1;
  if (features.weapon !== null && nikke.weapon !== features.weapon) contradictions += 1;
  return contradictions;
}

function nikkeMatchesFeatures(nikke, features) {
  return countFeatureContradictions(nikke, features) === 0;
}

function countProvidedFeatures(features) {
  if (!features) return 0;
  return (features.burst !== null ? 1 : 0) + (features.element !== null ? 1 : 0) + (features.weapon !== null ? 1 : 0);
}

function hasExplicitLowRarityTag(rawStr) {
  const s = String(rawStr || '').normalize('NFKC').trim();
  return /(?:^|[\s\[\(【（])(?:sr|r)(?:$|[\s\]\)】）]|(?=[\u4e00-\u9fff]))/i.test(s) && !/\bssr\b/i.test(s);
}

function extractVariantMarkers(normStr) {
  const hits = new Set();
  for (const m of VARIANT_MARKERS) {
    if (normStr.includes(m)) hits.add(m);
  }
  return hits;
}

function isVariantNikke(nikke) {
  return (
    nikke.nameCn.includes('：') ||
    nikke.nameCn.includes('（') ||
    nikke.nameGlobal.includes(':') ||
    nikke.nameGlobal.includes('(')
  );
}

function getBaseNameCnNorm(nikke) {
  const sep = nikke.nameCn.indexOf('：');
  if (sep > 0) return normalizeName(nikke.nameCn.slice(0, sep));
  const paren = nikke.nameCn.indexOf('（');
  if (paren > 0) return normalizeName(nikke.nameCn.slice(0, paren));
  return normalizeName(nikke.nameCn);
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function buildSearchIndex(roster) {
  const exactMap = new Map();
  const aliasMap = new Map();
  const entries = [];
  const basesWithVariants = new Map();
  const familyByBase = new Map();

  for (const nikke of roster) {
    if (!nikke || !nikke.id || !nikke.nameCn) continue;
    const baseKey = getBaseNameCnNorm(nikke);
    if (baseKey) {
      if (!familyByBase.has(baseKey)) familyByBase.set(baseKey, []);
      familyByBase.get(baseKey).push(nikke);
    }
    const sepIdx = nikke.nameCn.indexOf('：');
    if (sepIdx > 0) {
      const bKey = normalizeName(nikke.nameCn.slice(0, sepIdx));
      const fullKey = normalizeName(nikke.nameCn);
      if (bKey && fullKey) {
        if (!basesWithVariants.has(bKey)) basesWithVariants.set(bKey, []);
        basesWithVariants.get(bKey).push(fullKey);
      }
    }
  }

  for (const nikke of roster) {
    if (!nikke || !nikke.id || !nikke.nameCn) continue;
    const variant = isVariantNikke(nikke);
    const primaryKeys = [normalizeName(nikke.nameCn), normalizeName(nikke.nameGlobal)].filter(Boolean);
    for (const k of primaryKeys) {
      if (!exactMap.has(k)) exactMap.set(k, nikke);
      entries.push({ key: k, nikke, isPrimary: true, isVariant: variant });
    }
    for (const alias of nikke.aliases || []) {
      const ak = normalizeName(alias);
      if (!ak || SR_BASE_NAMES.has(ak) || GENERIC_CATEGORY_WORDS.has(ak)) continue;
      if (!aliasMap.has(ak) && !exactMap.has(ak)) aliasMap.set(ak, nikke);
      entries.push({ key: ak, nikke, isPrimary: false, isVariant: variant });
    }
  }

  entries.sort((a, b) => b.key.length - a.key.length);
  return { exactMap, aliasMap, entries, basesWithVariants, familyByBase, roster };
}

/** 按传入 roster 引用缓存索引（WeakMap 防内存泄漏且热更新换新数组自动重建） */
const INDEX_CACHE = new WeakMap();

function getSearchIndex(roster) {
  const effective = Array.isArray(roster) && roster.length > 0 ? roster : NIKKE_ROSTER;
  let cached = INDEX_CACHE.get(effective);
  if (!cached) {
    cached = buildSearchIndex(effective);
    INDEX_CACHE.set(effective, cached);
  }
  return cached;
}

function isTruncatedVariantOfBase(norm, index) {
  for (const [baseKey, variantFullKeys] of index.basesWithVariants.entries()) {
    if (norm.length <= baseKey.length || !norm.startsWith(baseKey)) continue;
    const suffix = norm.slice(baseKey.length);
    if (suffix.length >= 1) {
      const matchesAnyVariantTail = variantFullKeys.some((vf) => {
        const tail = vf.slice(baseKey.length);
        return tail && [...suffix].some((ch) => tail.includes(ch));
      });
      if (matchesAnyVariantTail || suffix.length === 1) {
        return { baseKey, suffix };
      }
    }
  }
  return null;
}

function crossDisambiguateWithFeatures(norm, features, truncVariant, index) {
  const featCount = countProvidedFeatures(features);
  if (featCount === 0) return null;

  if (truncVariant) {
    const family = index.familyByBase.get(truncVariant.baseKey) || [];
    const matchedVariants = family.filter((n) => {
      if (!isVariantNikke(n)) return false;
      if (!nikkeMatchesFeatures(n, features)) return false;
      const tail = normalizeName(n.nameCn).slice(truncVariant.baseKey.length);
      return tail && [...truncVariant.suffix].some((ch) => tail.includes(ch));
    });
    if (matchedVariants.length === 1) {
      return { nikke: matchedVariants[0], matchType: 'feature-cross', confidence: 0.93 };
    }
    return null;
  }

  if (index.familyByBase.has(norm)) {
    const family = index.familyByBase.get(norm);
    const matching = family.filter((n) => nikkeMatchesFeatures(n, features));
    if (matching.length === 1) {
      return { nikke: matching[0], matchType: 'feature-cross', confidence: 0.95 };
    }
    const baseOnly = matching.filter((n) => !isVariantNikke(n));
    if (baseOnly.length === 1) {
      return { nikke: baseOnly[0], matchType: 'feature-cross', confidence: 0.92 };
    }
  }

  if (featCount >= 2 && (norm.length >= 2 || SINGLE_CHAR_DISAMBIG_ALLOW.has(norm))) {
    const primaryHits = [];
    const aliasHits = [];
    const seenPrimary = new Set();
    const seenAlias = new Set();

    for (const n of index.roster) {
      if (!nikkeMatchesFeatures(n, features)) continue;
      const cnNorm = normalizeName(n.nameCn);
      if (cnNorm.startsWith(norm)) {
        if (!seenPrimary.has(n.id)) {
          seenPrimary.add(n.id);
          primaryHits.push(n);
        }
        continue;
      }
      const aliasStartHit = (n.aliases || []).some((al) => {
        const ak = normalizeName(al);
        return ak && ak.startsWith(norm);
      });
      if (aliasStartHit && !seenAlias.has(n.id)) {
        seenAlias.add(n.id);
        aliasHits.push(n);
      }
    }

    const pickUnique = (list) => {
      if (list.length === 1) return list[0];
      if (list.length > 1) {
        const bases = new Set(list.map(getBaseNameCnNorm));
        if (bases.size === 1) {
          const baseUnit = list.find((n) => !isVariantNikke(n));
          if (baseUnit) return baseUnit;
        }
      }
      return null;
    };

    const pWin = pickUnique(primaryHits);
    if (pWin) {
      return { nikke: pWin, matchType: 'feature-cross', confidence: 0.91 };
    }
    if (primaryHits.length === 0) {
      const aWin = pickUnique(aliasHits);
      if (aWin) {
        return { nikke: aWin, matchType: 'feature-cross', confidence: 0.89 };
      }
    }
  }

  return null;
}

/**
 * 匹配单条输入到最可能的角色（跨全服生效角色库）
 */
function resolveSingleName(rawName, features, index) {
  if (hasExplicitLowRarityTag(rawName)) return null;

  const norm = normalizeName(rawName);
  if (!norm) return null;

  const featCount = countProvidedFeatures(features);

  if (SR_BASE_NAMES.has(norm)) {
    return null;
  }

  if (GENERIC_CATEGORY_WORDS.has(norm)) {
    if (featCount >= 2 && SINGLE_CHAR_DISAMBIG_ALLOW.has(norm)) {
      return crossDisambiguateWithFeatures(norm, features, null, index);
    }
    return null;
  }

  // 1. 精确规范化匹配（含多特征冲突拦截）
  if (index.exactMap.has(norm)) {
    const exactNikke = index.exactMap.get(norm);
    const contradictions = countFeatureContradictions(exactNikke, features);
    if (contradictions > 0) {
      const crossed = crossDisambiguateWithFeatures(norm, features, null, index);
      if (crossed) return crossed;
      // 严重冲突拦截：仅在提供全部 3 项视觉特征且 3 项全部矛盾且无唯一消歧候选时拦截，避免轻量模型猜错 1~2 个小图标误杀准确角色名
      if (featCount >= 3 && contradictions >= 3) {
        return { conflict: true, reason: '视觉特征冲突' };
      }
      return { nikke: exactNikke, matchType: 'exact', confidence: 0.85 };
    }
    return { nikke: exactNikke, matchType: 'exact', confidence: 1.0 };
  }

  // 2. 别名精确匹配（含多特征冲突拦截）
  if (index.aliasMap.has(norm)) {
    const aliasNikke = index.aliasMap.get(norm);
    const contradictions = countFeatureContradictions(aliasNikke, features);
    if (contradictions > 0) {
      const crossed = crossDisambiguateWithFeatures(norm, features, null, index);
      if (crossed) return crossed;
      if (featCount >= 3 && contradictions >= 3) {
        return { conflict: true, reason: '视觉特征冲突' };
      }
      return { nikke: aliasNikke, matchType: 'alias', confidence: 0.82 };
    }
    return { nikke: aliasNikke, matchType: 'alias', confidence: 0.96 };
  }

  // 残缺异格（如 '红莲暗' / '海伦海' / '梅里海'）
  const truncVariant = isTruncatedVariantOfBase(norm, index);
  if (truncVariant) {
    if (featCount > 0) {
      const crossed = crossDisambiguateWithFeatures(norm, features, truncVariant, index);
      if (crossed) return crossed;
    }
    if (truncVariant.suffix.length <= 1) {
      return null;
    }
  }

  if (norm.length === 1) {
    if (featCount >= 2) {
      return crossDisambiguateWithFeatures(norm, features, null, index);
    }
    return null;
  }

  const inputMarkers = extractVariantMarkers(norm);
  const inputHasVariantMarker = inputMarkers.size > 0 || Boolean(truncVariant);

  // 3. 规范化子串 / 包含匹配
  let bestSub = null;
  for (const entry of index.entries) {
    const { key, nikke, isPrimary, isVariant } = entry;
    if (key.length < 2 || norm.length < 2) continue;

    if (inputHasVariantMarker && !isVariant) continue;
    if (!inputHasVariantMarker && isVariant && !norm.includes(key)) continue;

    const contradictions = countFeatureContradictions(nikke, features);
    if (featCount >= 3 && contradictions >= 3) continue;

    let score = 0;
    if (norm.includes(key)) {
      const coverage = key.length / norm.length;
      if (key.length >= 3 || coverage >= 0.65) {
        score = 0.78 + coverage * 0.16 + (isPrimary ? 0.02 : 0) + (isVariant ? 0.02 : 0);
      }
    } else if (key.includes(norm)) {
      const coverage = norm.length / key.length;
      if (norm.length >= 3 && coverage >= 0.55) {
        score = 0.74 + coverage * 0.16 + (isPrimary ? 0.02 : 0);
      }
    }

    if (score > 0) {
      const featBonus = featCount > 0 ? (contradictions === 0 ? 0.08 : -0.15) : 0;
      const weighted = score + featBonus + Math.min(0.05, key.length * 0.004);
      if (!bestSub || weighted > bestSub.weighted) {
        bestSub = { nikke, matchType: 'substring', confidence: Math.min(0.93, score), weighted };
      }
    }
  }
  if (bestSub) {
    return { nikke: bestSub.nikke, matchType: 'substring', confidence: bestSub.confidence };
  }

  // 4. Levenshtein 编辑距离模糊匹配
  if (norm.length < 2) return null;

  let bestFuzzy = null;
  for (const entry of index.entries) {
    const { key, nikke, isPrimary, isVariant } = entry;
    if (key.length < 2) continue;
    if (key.length === 2 && norm.length !== 2) continue;

    if (inputHasVariantMarker && !isVariant) continue;
    if (!inputHasVariantMarker && isVariant && key.length - norm.length >= 2) continue;

    const contradictions = countFeatureContradictions(nikke, features);
    if (featCount >= 3 && contradictions >= 3) continue;

    const maxLen = Math.max(norm.length, key.length);
    if (Math.abs(norm.length - key.length) > Math.max(2, Math.floor(maxLen * 0.35))) continue;

    const dist = levenshtein(norm, key);
    const maxDist = maxLen <= 3 ? 1 : maxLen <= 6 ? 1 : maxLen <= 10 ? 2 : 3;
    if (dist > maxDist) continue;

    const similarity = 1 - dist / maxLen;
    const minSim = maxLen <= 2 ? 0.99 : maxLen === 3 ? 0.65 : 0.7;
    if (similarity < minSim) continue;

    const featBonus = featCount > 0 ? (contradictions === 0 ? 0.08 : -0.12) : 0;
    const rankScore = similarity + featBonus;
    const conf = Math.max(0.65, Math.min(0.88, similarity * 0.92 + (isPrimary ? 0.02 : 0)));
    if (!bestFuzzy || rankScore > bestFuzzy.rankScore || (rankScore === bestFuzzy.rankScore && key.length > bestFuzzy.keyLen)) {
      bestFuzzy = { nikke, matchType: 'fuzzy', confidence: conf, rankScore, keyLen: key.length };
    }
  }

  if (bestFuzzy) {
    return { nikke: bestFuzzy.nikke, matchType: 'fuzzy', confidence: bestFuzzy.confidence };
  }

  if (featCount >= 2) {
    return crossDisambiguateWithFeatures(norm, features, null, index);
  }

  return null;
}

/**
 * 批量匹配识图/手工输入的妮姬名称，支持热加载角色库、视觉多特征交叉锁人与冲突拦截、双服隔离与自动去重
 * @param {Array<string | { rawName?: string, name?: string, burst?: number|string|null, element?: string|null, weapon?: string|null, level?: number|null, limitBreak?: number|null, hasTreasure?: boolean|null, confidence?: number }>} rawItems
 * @param {'cn'|'global'} server
 * @param {{ roster?: Array<object> }} options
 */
export function matchNikkeNames(rawItems, server = 'cn', options = {}) {
  const srv = server === 'global' ? 'global' : 'cn';
  const items = Array.isArray(rawItems) ? rawItems : [];
  const index = getSearchIndex(options?.roster);

  const matchedMap = new Map();
  const crossServerIds = new Set();
  const crossServerIgnored = [];
  const crossServerMatches = [];
  const unmatchedSet = new Set();
  const unmatched = [];
  let duplicatesRemoved = 0;

  for (const entry of items) {
    const isObj = entry && typeof entry === 'object';
    const rawName = String(isObj ? (entry.rawName ?? entry.name ?? '') : (entry ?? '')).trim();
    if (!rawName) continue;

    const inputConf = isObj && typeof entry.confidence === 'number' ? entry.confidence : 1.0;
    const level = isObj && typeof entry.level === 'number' && Number.isFinite(entry.level) ? entry.level : null;
    const limitBreak = isObj ? normalizeLimitBreak(entry.limitBreak) : null;
    const hasTreasure = isObj ? normalizeHasTreasure(entry.hasTreasure) : null;
    const features = isObj
      ? {
          burst: normalizeBurstFeature(entry.burst),
          element: normalizeElementFeature(entry.element),
          weapon: normalizeWeaponFeature(entry.weapon)
        }
      : null;

    const resolved = resolveSingleName(rawName, features, index);
    if (!resolved || resolved.conflict) {
      const label = resolved?.conflict ? `${rawName}（${resolved.reason}）` : rawName;
      if (!unmatchedSet.has(label)) {
        unmatchedSet.add(label);
        unmatched.push(label);
      }
      continue;
    }

    const { nikke, matchType, confidence } = resolved;

    if (!Array.isArray(nikke.servers) || !nikke.servers.includes(srv)) {
      if (crossServerIds.has(nikke.id)) {
        duplicatesRemoved += 1;
      } else {
        crossServerIds.add(nikke.id);
        const label =
          normalizeName(rawName) === normalizeName(nikke.nameCn)
            ? nikke.nameCn
            : `${nikke.nameCn} (${rawName})`;
        crossServerIgnored.push(label);
        crossServerMatches.push({
          id: nikke.id,
          nameCn: nikke.nameCn,
          nameGlobal: nikke.nameGlobal,
          rawName
        });
      }
      continue;
    }

    const combinedConf = Number(Math.max(0.5, Math.min(1, confidence * Math.min(1, Math.max(0.5, inputConf)))).toFixed(2));

    if (matchedMap.has(nikke.id)) {
      duplicatesRemoved += 1;
      const existing = matchedMap.get(nikke.id);
      if (combinedConf > existing.confidence) {
        existing.confidence = combinedConf;
        existing.matchType = matchType;
        existing.rawName = rawName;
      }
      if (level !== null && (existing.level === null || level > existing.level)) {
        existing.level = level;
      }
      if (limitBreak !== null && (existing.limitBreak === null || limitBreak > existing.limitBreak)) {
        existing.limitBreak = limitBreak;
      }
      if (hasTreasure === true) {
        existing.hasTreasure = true;
      } else if (hasTreasure === false && existing.hasTreasure === null) {
        existing.hasTreasure = false;
      }
    } else {
      matchedMap.set(nikke.id, {
        id: nikke.id,
        nameCn: nikke.nameCn,
        nameGlobal: nikke.nameGlobal,
        rawName,
        confidence: combinedConf,
        matchType,
        level,
        limitBreak,
        hasTreasure
      });
    }
  }

  return {
    matched: Array.from(matchedMap.values()),
    unmatched,
    crossServerIgnored,
    crossServerMatches,
    duplicatesRemoved
  };
}
