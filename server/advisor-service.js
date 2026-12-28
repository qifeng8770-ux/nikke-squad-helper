import {
  ELEMENTS,
  ELEMENT_META,
  NIKKE_ROSTER,
  SERVERS,
  getNikkeById,
  getRosterForServer,
} from '../shared/nikke-roster.js';
import { buildAllModeSquads } from '../shared/squad-engine.js';
import { callTextModel, resolveProviderConfig } from './vision-service.js';

function sanitizeLimitBreaks(rawLimitBreaks, validOwnedSet) {
  if (rawLimitBreaks === undefined || rawLimitBreaks === null) return {};
  if (typeof rawLimitBreaks !== 'object' || Array.isArray(rawLimitBreaks)) {
    throw Object.assign(new Error('参数 limitBreaks 必须为对象映射（{ [id]: 0..10 }）。'), {
      status: 400,
      code: 'INVALID_PARAMS',
    });
  }
  const clean = {};
  for (const [id, val] of Object.entries(rawLimitBreaks)) {
    if (validOwnedSet && !validOwnedSet.has(id)) continue;
    const n = Number(val);
    if (Number.isFinite(n)) {
      clean[id] = Math.max(0, Math.min(10, Math.round(n)));
    }
  }
  return clean;
}

function formatTeamLine(team, lookupNikke) {
  if (!team || !Array.isArray(team.members)) return '';
  const names = team.members
    .map((m) => {
      const nikke = lookupNikke(m.id);
      const name = nikke ? nikke.nameCn : m.id;
      return `${m.slot}号位 ${name}(${m.burstRole || '轴'})`;
    })
    .join(' / ');
  const tpl = team.templateMatched ? `｜权威作业：${team.templateMatched}` : '';
  const syn = team.synergies?.length ? `｜体系：${team.synergies.join('、')}` : '';
  const cycle = team.pattern ? `｜${team.pattern}` : '';
  return `- **${team.name}**${cycle}${tpl}${syn}：${names}`;
}

function summarizeSquadsForPrompt(squadsResult, treasureIds, bossElement, lookupNikke) {
  const { modes, diagnosis } = squadsResult;
  const lines = [];

  if (modes?.campaign?.teams?.length) {
    lines.push('【主线推图】');
    for (const t of modes.campaign.teams.slice(0, 2)) lines.push(formatTeamLine(t, lookupNikke));
  }
  if (modes?.interception?.teams?.length) {
    const bossMeta = modes.interception.bossMeta;
    const bossLabel =
      bossMeta?.nameCn && bossMeta.id !== 'all'
        ? `（异常拦截：${bossMeta.nameCn} / ${bossMeta.mechanicTag || ''}）`
        : bossElement && bossElement !== 'all' && ELEMENT_META[bossElement]
          ? `（Boss 弱点：${ELEMENT_META[bossElement].name}）`
          : '';
    lines.push(`【拦截战${bossLabel}】`);
    for (const t of modes.interception.teams.slice(0, 2)) lines.push(formatTeamLine(t, lookupNikke));
  }
  if (modes?.soloRaid?.teams?.length) {
    lines.push(`【单人突袭（共 ${modes.soloRaid.teams.length} 队，0 重复）】`);
    for (const t of modes.soloRaid.teams) lines.push(formatTeamLine(t, lookupNikke));
  }
  if (modes?.unionRaid?.teams?.length) {
    lines.push(`【联盟突袭（共 ${modes.unionRaid.teams.length} 刀，0 重复）】`);
    for (const t of modes.unionRaid.teams) lines.push(formatTeamLine(t, lookupNikke));
  }
  if (modes?.pvp?.rookieTeam || modes?.pvp?.spTeams?.length) {
    lines.push('【竞技场 PVP】');
    if (modes.pvp.rookieTeam) lines.push(formatTeamLine(modes.pvp.rookieTeam, lookupNikke));
    for (const t of (modes.pvp.spTeams || []).slice(0, 3)) lines.push(formatTeamLine(t, lookupNikke));
  }

  if (treasureIds.length > 0) {
    const tNames = treasureIds.map((id) => lookupNikke(id)?.nameCn || id).join('、');
    lines.push(`【已开珍藏品】${tNames}`);
  }

  if (diagnosis?.missingKeyTargets?.length) {
    lines.push('【系统诊断：差 1 张卡激活核心体系】');
    for (const item of diagnosis.missingKeyTargets.slice(0, 5)) {
      lines.push(`- ${item.nameCn}：${item.reason}（可激活：${item.unlocksSynergy || '核心体系'}）`);
    }
  }

  if (diagnosis?.upgradePriority?.length) {
    lines.push('【系统诊断：培养优先级】');
    for (const item of diagnosis.upgradePriority.slice(0, 6)) {
      lines.push(
        `- [${item.tier}] ${item.nameCn}：技能 ${item.skills}，T10 词条 ${(item.olLines || []).join('/')}，魔方 ${item.cube}（${item.reason}）`,
      );
    }
  }

  return lines.join('\n');
}

/**
 * 无 API Key 或模型调用异常时的本地高质量规则引擎降级点评。
 */
export function buildRuleFallbackAdvice({
  server = 'cn',
  ownedIds = [],
  treasureIds = [],
  focusMode = 'general',
  bossElement = 'all',
  interceptionBoss = 'all',
  question = '',
  squadsResult,
  lookupNikke = getNikkeById,
}) {
  const serverInfo = SERVERS[server] || SERVERS.cn;
  const count = ownedIds.length;

  if (count === 0) {
    return [
      `### 指挥官诊断（${serverInfo.name} · 本地规则顾问）`,
      '',
      '当前尚未录入本服有效妮姬，建议先点击页面上的 **「一键加载本服示例 Box」** 或上传 1~6 张角色列表截图完成识别。',
      '',
      '录入后我可以结合你的真实 Box 给出：',
      '- 主线推图、异常拦截 5 大 Boss、个突 5 队、联盟 3 刀、PVP 的具体手操与轴位调整建议',
      '- 技能书、T10 词条（装弹/优越/攻击/蓄速）与魔方投入顺序',
      '- 金票/自选箱最值得优先补齐的关键体系拼图',
    ].join('\n');
  }

  const { modes, diagnosis } = squadsResult;
  const sections = [];
  const q = String(question || '').trim();

  sections.push(`### 指挥官战术诊断（${serverInfo.name} · 规则引擎权威点评）`);
  if (q) {
    sections.push(`> 针对你的提问：「${q}」`);
  }

  const campaignTop = modes?.campaign?.teams?.[0];
  const interceptionTop = modes?.interception?.teams?.[0];
  const bossMeta = modes?.interception?.bossMeta;
  const soloTeams = modes?.soloRaid?.teams || [];
  const spTeams = modes?.pvp?.spTeams || [];

  sections.push('#### 一、当前主力阵型与手操要点');
  if (campaignTop) {
    sections.push(formatTeamLine(campaignTop, lookupNikke));
    if (campaignTop.templateSubstituteNote) {
      sections.push(`- **作业平替说明**：${campaignTop.templateSubstituteNote}`);
    }
    if (campaignTop.manualTip) {
      sections.push(`- **主线手操要点**：${campaignTop.manualTip}`);
    }
    if (campaignTop.warnings?.length) {
      sections.push(`- **循环提醒**：${campaignTop.warnings.join('；')}`);
    }
  }
  if (interceptionTop) {
    const elemTag =
      bossMeta && bossMeta.id && bossMeta.id !== 'all'
        ? `（异常拦截：${bossMeta.nameCn} · ${bossMeta.mechanicTag || ''}）`
        : bossElement && bossElement !== 'all' && ELEMENT_META[bossElement]
          ? `（针对 ${ELEMENT_META[bossElement].name} 弱点）`
          : '';
    sections.push(`${formatTeamLine(interceptionTop, lookupNikke)}${elemTag}`);
    if (bossMeta && bossMeta.id && bossMeta.id !== 'all' && bossMeta.summary) {
      sections.push(`- **${bossMeta.nameCn} 专属机制**：${bossMeta.summary}`);
    }
    if (interceptionTop.manualTip) {
      sections.push(`- **Boss 攻坚要点**：${interceptionTop.manualTip}`);
    }
  }

  if (focusMode === 'soloRaid' || /个突|5队|五队|突袭/.test(q)) {
    sections.push(`- **单人突袭排刀状态**：当前已自动编排 **${soloTeams.length} 队**（0 角色重复）。`);
    if (soloTeams.length < 5) {
      sections.push(
        `  - 距离满编 5 队还差 ${5 - soloTeams.length} 队，优先补齐 20s 减 CD 爆裂 I（如丽塔、D：杀手妻子、桃乐丝、露姬等）和优质爆裂 II 拐。`,
      );
    } else {
      sections.push('  - 已具备完整 5 队框架，建议把高练度减 CD 轴和优越代码主 C 拆给前 3 队保底分数，4~5 队靠补刀轴吃机制。');
    }
  } else if (focusMode === 'pvp' || /竞技场|pvp|特竞|发车/i.test(q)) {
    const rookie = modes?.pvp?.rookieTeam;
    if (rookie) {
      const speedText = rookie.pvpSpeed?.rlText ? `（估算发车轴：${rookie.pvpSpeed.rlText}）` : '';
      sections.push(
        `- **新人竞技场防守/进攻主队**${speedText}：${formatTeamLine(rookie, lookupNikke).replace(/^- /, '')}`,
      );
    }
    sections.push(
      `- **特殊竞技场 3 队**：已编排 ${spTeams.length} 队，实战采用「田忌赛马」拿 2 胜，1 号位优先留给承伤/反伤/嘲讽位防爆死。`,
    );
  } else if (interceptionBoss && interceptionBoss !== 'all' && bossMeta?.nameCn) {
    sections.push(`- **当前聚焦 Boss**：已锁定 **${bossMeta.nameCn}**，配队已自动切换其专属弱点与机制加权。`);
  }

  const cnBuffed =
    server === 'cn'
      ? ownedIds
          .map((id) => lookupNikke(id))
          .filter((n) => n && n.cnBuffNote)
          .slice(0, 4)
      : [];

  if (cnBuffed.length > 0) {
    sections.push('');
    sections.push('#### 二、国服特调红利提示');
    for (const n of cnBuffed) {
      sections.push(`- **${n.nameCn}**：${n.cnBuffNote}`);
    }
  }

  const priorities = diagnosis?.upgradePriority || [];
  sections.push('');
  sections.push(`#### ${cnBuffed.length > 0 ? '三' : '二'}、技能书与 T10 词条投入优先级`);
  if (priorities.length > 0) {
    for (const item of priorities.slice(0, 5)) {
      const ol = item.olLines?.length ? item.olLines.join(' > ') : '攻击力 > 优越代码';
      sections.push(
        `- **${item.tier} · ${item.nameCn}**：技能推荐 \`${item.skills || '7/7/7'}\`｜T10 词条优先 **${ol}**｜魔方：${item.cube || '换弹魔方'}（${item.reason}）`,
      );
    }
  } else {
    sections.push('- 优先把主力队 20s B1 拐和核心 B3 主 C 拉到 `7/7/7` 及以上，再为大核洗优越代码与攻击力词条。');
  }

  const treasureCandidates = ownedIds
    .map((id) => lookupNikke(id))
    .filter((n) => n && n.hasTreasure && !treasureIds.includes(n.id))
    .slice(0, 3);
  if (treasureCandidates.length > 0) {
    sections.push(
      `- **珍藏品未激活提醒**：你已拥有 ${treasureCandidates.map((n) => `**${n.nameCn}**`).join('、')}，开启珍藏品后强度会有质变，建议在 Box 卡片中点亮「⭐已开珍藏品」实时重算配队。`,
    );
  }

  const missingTargets = diagnosis?.missingKeyTargets || [];
  sections.push('');
  sections.push(`#### ${cnBuffed.length > 0 ? '四' : '三'}、金票 / 自选 / 抽卡补强建议`);
  if (missingTargets.length > 0) {
    for (const target of missingTargets.slice(0, 4)) {
      sections.push(
        `- **优先补齐 ${target.nameCn}**：${target.reason}${target.unlocksSynergy ? `（补齐后直接激活 **${target.unlocksSynergy}**）` : ''}`,
      );
    }
  } else {
    sections.push('- 你的核心双人体系拼图已经很完整，金票建议留给朝圣者 / 超标准限定大核或版本新主 C。');
  }

  sections.push('');
  sections.push(
    '> 提示：当前为**本地权威规则引擎**生成的点评（未消耗任何 API 额度）；如需 AI 指挥官针对具体关卡机制深度追问，可在右上角配置免费的智谱 API Key。',
  );

  return sections.join('\n');
}

/**
 * AI 指挥官顾问入口：
 * 1. 按热加载角色库 + 显式补录 overrideIds 过滤有效角色集，完整透传 roster/overrideIds/limitBreaks/interceptionBoss；
 * 2. 参数错误抛出 400 供路由统一处理；有可用模型 Key 时调用文本大模型；
 * 3. 无 Key 或上游模型失败时自动优雅降级为本地规则引擎，绝不触发未捕获异常或返回 500。
 */
export async function generateAiAdvice({
  server = 'cn',
  ownedIds = [],
  treasureIds = [],
  overrideIds = [],
  limitBreaks = {},
  focusMode = 'general',
  bossElement = 'all',
  interceptionBoss = 'all',
  provider = 'auto',
  question = '',
  customHeaders = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  liveStore = null,
} = {}) {
  if (ownedIds !== undefined && !Array.isArray(ownedIds)) {
    throw Object.assign(new Error('参数 ownedIds 必须为字符串数组。'), {
      status: 400,
      code: 'INVALID_PARAMS',
    });
  }
  if (treasureIds !== undefined && !Array.isArray(treasureIds)) {
    throw Object.assign(new Error('参数 treasureIds 必须为字符串数组。'), {
      status: 400,
      code: 'INVALID_PARAMS',
    });
  }
  if (overrideIds !== undefined && !Array.isArray(overrideIds)) {
    throw Object.assign(new Error('参数 overrideIds 必须为字符串数组。'), {
      status: 400,
      code: 'INVALID_PARAMS',
    });
  }

  const safeServer = server === 'global' ? 'global' : 'cn';
  const rawBoss = String(bossElement || 'all').trim().toLowerCase();
  const safeBossElement = ELEMENTS.includes(rawBoss) ? rawBoss : 'all';
  const safeInterceptionBoss =
    typeof interceptionBoss === 'string' && interceptionBoss.trim()
      ? interceptionBoss.trim().toLowerCase()
      : 'all';

  const allLiveRoster = liveStore ? liveStore.getAllRoster() : NIKKE_ROSTER;
  const serverRoster = liveStore ? liveStore.getRoster(safeServer) : getRosterForServer(safeServer);
  const lookupNikke = liveStore ? (id) => liveStore.getNikkeById(id) : getNikkeById;

  const allIdSet = new Set(allLiveRoster.map((n) => n.id));
  const serverIdSet = new Set(serverRoster.map((n) => n.id));

  const safeOverrideIds = Array.from(
    new Set((overrideIds || []).filter((x) => typeof x === 'string' && allIdSet.has(x))),
  );
  const overrideSet = new Set(safeOverrideIds);

  const safeOwned = Array.from(
    new Set(
      (ownedIds || []).filter(
        (x) => typeof x === 'string' && (serverIdSet.has(x) || overrideSet.has(x)),
      ),
    ),
  );
  const ownedSet = new Set(safeOwned);
  const safeTreasures = Array.from(
    new Set((treasureIds || []).filter((x) => typeof x === 'string' && ownedSet.has(x))),
  );
  const safeLimitBreaks = sanitizeLimitBreaks(limitBreaks, ownedSet);

  const squadsResult = buildAllModeSquads({
    ownedIds: safeOwned,
    server: safeServer,
    treasureIds: safeTreasures,
    bossElement: safeBossElement,
    limitBreaks: safeLimitBreaks,
    interceptionBoss: safeInterceptionBoss,
    overrideIds: safeOverrideIds,
    roster: allLiveRoster,
  });

  let config = null;
  try {
    config = resolveProviderConfig({
      requestedProvider: provider || 'auto',
      customHeaders,
      env,
      purpose: 'text',
    });
  } catch (err) {
    if (err?.status === 400) {
      throw err;
    }
    config = null;
  }

  if (!config || safeOwned.length === 0) {
    return {
      ok: true,
      mode: 'rule-fallback',
      provider: 'local-engine',
      model: 'rule-engine-v1',
      adviceMarkdown: buildRuleFallbackAdvice({
        server: safeServer,
        ownedIds: safeOwned,
        treasureIds: safeTreasures,
        focusMode,
        bossElement: safeBossElement,
        interceptionBoss: safeInterceptionBoss,
        question,
        squadsResult,
        lookupNikke,
      }),
    };
  }

  const serverInfo = SERVERS[safeServer] || SERVERS.cn;
  const ownedNames = safeOwned
    .map((id) => {
      const name = lookupNikke(id)?.nameCn;
      if (!name) return null;
      const lb = safeLimitBreaks[id];
      return lb !== undefined && lb > 0 ? `${name}(${lb >= 10 ? '满核' : `${lb}破`})` : name;
    })
    .filter(Boolean)
    .join('、');

  const bossMeta = squadsResult?.modes?.interception?.bossMeta;

  const systemPrompt = [
    `你是《胜利女神：妮姬》（${serverInfo.name}）资深高难配队指挥官顾问。`,
    '你必须严格基于下方系统已算出的「权威配队结果」和玩家当前「实际拥有的 Box」给建议，严禁把玩家未拥有的角色塞进当前阵容里充数。',
    '输出要求：使用清晰简洁的简体中文 Markdown，包含三部分：① 针对玩家问题与主力阵型的手操/轴位建议；② 技能加点、T10 词条与魔方投入优先级；③ 金票/自选/抽卡补强建议。控制在 450~700 字以内，务实有干货。',
  ].join('\n');

  const userPrompt = [
    `当前区服：${serverInfo.name}`,
    `关注玩法：${focusMode || '综合'}`,
    bossMeta?.nameCn && bossMeta.id !== 'all'
      ? `当前异常拦截目标 Boss：${bossMeta.nameCn}（${bossMeta.mechanicTag || ''}）`
      : safeBossElement !== 'all' && ELEMENT_META[safeBossElement]
        ? `当前拦截战 Boss 弱点属性：${ELEMENT_META[safeBossElement].name}`
        : '',
    `玩家提问：${question ? String(question).trim() : '请综合点评我当前的配队、资源投入顺序和最缺的关键角色。'}`,
    `当前本服有效已拥有角色（${safeOwned.length} 名）：${ownedNames}`,
    '',
    '=== 系统权威配队计算结果 ===',
    summarizeSquadsForPrompt(squadsResult, safeTreasures, safeBossElement, lookupNikke),
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const adviceMarkdown = await callTextModel({
      systemPrompt,
      userPrompt,
      config,
      fetchImpl,
      timeoutMs: Number(env.ADVISOR_TIMEOUT_MS) || 35000,
    });

    if (adviceMarkdown && adviceMarkdown.trim().length > 20) {
      return {
        ok: true,
        mode: 'llm',
        provider: config.provider,
        model: config.model,
        adviceMarkdown: adviceMarkdown.trim(),
      };
    }
  } catch {
    // 静默优雅降级到本地规则引擎，绝不向前端抛 500，且不记录任何 Key
  }

  return {
    ok: true,
    mode: 'rule-fallback',
    provider: 'local-engine',
    model: 'rule-engine-v1',
    adviceMarkdown: buildRuleFallbackAdvice({
      server: safeServer,
      ownedIds: safeOwned,
      treasureIds: safeTreasures,
      focusMode,
      bossElement: safeBossElement,
      interceptionBoss: safeInterceptionBoss,
      question,
      squadsResult,
      lookupNikke,
    }),
  };
}
