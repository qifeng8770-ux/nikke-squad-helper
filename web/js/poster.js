/**
 * NIKKE 指挥官终端 · 1080px 大字号真头像 Canvas 战术配队分享图生成器
 * - 头像加载带 4s 超时降级，绝不卡死导出
 * - 角色名 32px（优雅短名）、爆裂角标 22px（B1↻）、队名 36px、战术提示 28px、突破 22px
 * - 按实际文本换行行数动态计算每张队卡高度，零裁切；警告优先于普通手操展示
 */

import * as rosterModule from '/shared/nikke-roster.js';

const { SERVERS, ELEMENT_META, MANUFACTURER_META, getNikkeById } = rosterModule;

const FONT_SANS =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO =
  '"SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace';

const BURST_COLORS = {
  1: '#10B981',
  B1: '#10B981',
  'B1↻': '#10B981',
  2: '#2563EB',
  B2: '#2563EB',
  3: '#E11D48',
  B3: '#E11D48',
  all: '#D97706',
  ALL: '#D97706',
  '1or3': '#D97706',
  'B1/3': '#D97706',
};

const FALLBACK_SHORT_NAMES = {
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
  'milk-blooming-bunny': '兔米尔克',
  'ade-agent-bunny': '兔爱德',
  'quiry-blind-rudolph': '驯鹿基里',
  'quency-escape-queen': '逃生坎西',
  'mihara-bonding-chain': '锁链米哈拉',
};

function getShortName(nikke) {
  if (!nikke) return '';
  if (typeof rosterModule.getNikkeShortName === 'function') {
    return rosterModule.getNikkeShortName(nikke);
  }
  if (nikke.id && FALLBACK_SHORT_NAMES[nikke.id]) {
    return FALLBACK_SHORT_NAMES[nikke.id];
  }
  const full = String(nikke.nameCn || nikke.nameGlobal || '');
  if (full.includes('：')) {
    const parts = full.split('：');
    return parts[1]?.length <= 5 ? parts[1] : parts[0];
  }
  return full;
}

function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatBurstLabel(burstRole, fallbackBurst) {
  const raw = burstRole ?? fallbackBurst ?? '';
  const str = String(raw).trim();
  if (!str) return 'FLEX';
  if (str.includes('重进') || /re-?enter/i.test(str)) return 'B1↻';
  if (/^b[123]$/i.test(str)) return str.toUpperCase();
  if (str === '1' || str === '2' || str === '3') return `B${str}`;
  if (str.toLowerCase() === 'all') return 'ALL';
  if (str.toLowerCase() === '1or3') return 'B1/3';
  return str.toUpperCase().slice(0, 5);
}

function getBurstColor(label) {
  return BURST_COLORS[label] || '#97A7BD';
}

function fitText(ctx, text, maxWidth) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let cut = str.length;
  while (cut > 1 && ctx.measureText(`${str.slice(0, cut)}…`).width > maxWidth) {
    cut -= 1;
  }
  return `${str.slice(0, cut)}…`;
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const str = String(text || '').trim();
  if (!str) return [];
  const lines = [];
  let current = '';
  for (const ch of str) {
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = ch;
      if (lines.length === maxLines - 1) {
        const consumed = lines.join('').length;
        lines.push(fitText(ctx, str.slice(consumed), maxWidth));
        return lines;
      }
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatLbShort(lb) {
  const v = Number(lb) || 0;
  if (v <= 0) return '';
  if (v >= 10) return '满核';
  if (v <= 3) return `★${v}`;
  return `+${v - 3}`;
}

function getElementMeta(elKey) {
  return ELEMENT_META?.[elKey] || { name: '通用', color: '#97A7BD' };
}

function drawPill(ctx, x, y, text, { bg, fg, border = null, font = `700 20px ${FONT_SANS}`, height = 38, padX = 15 }) {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = Math.ceil(tw + padX * 2);
  drawRoundRect(ctx, x, y, w, height, height / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, y + height / 2 + 1);
  return w;
}

function loadImageSafe(url, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      finish(null);
    }, timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawImageCoverTop(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const targetRatio = w / h;
  const imgRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = 0;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function extractPosterTeams(squadResult, activeMode) {
  const modes = squadResult?.modes || {};
  const modeData = modes[activeMode];
  if (!modeData) return { title: '战术配队单', subtitle: '', teams: [] };

  if (activeMode === 'pvp') {
    const list = [];
    if (modeData.rookieTeam) list.push({ ...modeData.rookieTeam });
    if (Array.isArray(modeData.spTeams)) {
      modeData.spTeams.forEach((t) => {
        if (t) list.push({ ...t });
      });
    }
    return {
      title: modeData.title || '竞技场 PVP 配队',
      subtitle: modeData.subtitle || '新人竞技场 + 特殊竞技场 3 队零撞人',
      teams: list,
    };
  }

  if (activeMode === 'tower') {
    const towers = modeData.towers || {};
    const order = ['elysion', 'missilis', 'tetra', 'pilgrim'];
    const list = [];
    for (const key of order) {
      const item = towers[key];
      if (!item) continue;
      const team = Array.isArray(item.members) ? item : item.team || item.teams?.[0] || null;
      if (team && Array.isArray(team.members) && team.members.length > 0) {
        const mfgName = MANUFACTURER_META?.[key]?.name || key;
        list.push({ ...team, name: team.name || `${mfgName}企业塔` });
      }
    }
    return {
      title: modeData.title || '企业塔 4 塔配队',
      subtitle: modeData.subtitle || '四大企业塔推荐阵容',
      teams: list,
    };
  }

  return {
    title: modeData.title || '战术配队单',
    subtitle: modeData.subtitle || '',
    teams: Array.isArray(modeData.teams) ? modeData.teams : [],
  };
}

/**
 * 异步生成 1080px 宽大字号真头像配队海报 PNG DataURL
 */
export async function generateSquadPosterDataUrl({
  squadResult,
  activeMode = 'campaign',
  server = 'cn',
  treasureIds = [],
  limitBreaks = {},
  bossElement = 'all',
  interceptionBoss = 'all',
  roster = null,
  assetManifest = null,
}) {
  const W = 1080;
  const PADDING = 40;
  const CARD_W = W - PADDING * 2;
  const HEADER_H = 196;
  const FOOTER_H = 72;
  const TEAM_GAP = 26;
  const SLOT_IMG_H = 228;
  const SLOT_NAME_H = 44;
  const TEXT_MAX_W = CARD_W - 48;

  const rosterMap = Array.isArray(roster) ? new Map(roster.map((n) => [n.id, n])) : null;
  const lookupNikke = (id) => rosterMap?.get(id) || getNikkeById(id);
  const treasureSet = new Set(treasureIds || []);
  const lbMap = limitBreaks && typeof limitBreaks === 'object' ? limitBreaks : {};
  const { title, teams } = extractPosterTeams(squadResult, activeMode);

  // 并发预加载所有队员本地头像（每张 4s 超时降级）
  const uniqueIds = new Set();
  teams.forEach((t) => {
    (t.members || []).forEach((m) => {
      if (m?.id) uniqueIds.add(m.id);
    });
  });

  const avatarMap = new Map();
  await Promise.all(
    Array.from(uniqueIds).map(async (id) => {
      const url = assetManifest?.nikkes
        ? assetManifest.nikkes[id] || null
        : `/assets/nikkes/${encodeURIComponent(id)}.webp`;
      const img = await loadImageSafe(url, 4000);
      if (img) avatarMap.set(id, img);
    })
  );

  const serverInfo = SERVERS?.[server] || {
    name: server === 'cn' ? '国服 · 新的希望' : '国际服 · NIKKE',
    shortName: server === 'cn' ? '国服' : '国际服',
  };
  const serverAccent = server === 'cn' ? '#E11D48' : '#2563EB';

  // 先创建离屏测量上下文，精确计算每张队伍卡所需高度（防文本裁切）
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = 10;
  measureCanvas.height = 10;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('当前浏览器不支持 Canvas 2D 绘图，无法生成配队海报。');
  }

  const teamLayouts = teams.map((team) => {
    // 警告优先于普通手操显示
    const primaryNote =
      team.warnings && team.warnings.length > 0
        ? { isWarn: true, text: `注意：${team.warnings[0]}` }
        : { isWarn: false, text: team.manualTip || '标准自动轴或按需手操充能' };

    mctx.font = `600 28px ${FONT_SANS}`;
    const noteLines = wrapTextLines(mctx, primaryNote.text, TEXT_MAX_W, 3);
    const subLines = team.templateSubstituteNote
      ? wrapTextLines(mctx, `平替：${team.templateSubstituteNote}`, TEXT_MAX_W, 2)
      : [];

    const hasMetaRow = Boolean(team.templateMatched || team.pvpSpeed?.rlText);
    const headerBlockH = hasMetaRow ? 114 : 76;
    const footerBlockH =
      20 +
      noteLines.length * 36 +
      (subLines.length > 0 ? 12 + subLines.length * 34 : 0) +
      22;
    const cardH = headerBlockH + SLOT_IMG_H + SLOT_NAME_H + footerBlockH;

    return { team, primaryNote, noteLines, subLines, headerBlockH, cardH };
  });

  const bodyHeight =
    teamLayouts.length > 0
      ? teamLayouts.reduce((sum, item) => sum + item.cardH, 0) + (teamLayouts.length - 1) * TEAM_GAP
      : 220;
  const H = HEADER_H + 28 + bodyHeight + 28 + FOOTER_H;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持 Canvas 2D 绘图，无法生成配队海报。');
  }

  // 1. 深海军蓝底色
  ctx.fillStyle = '#0B1019';
  ctx.fillRect(0, 0, W, H);

  // 2. 顶部标题栏
  ctx.fillStyle = '#151E2C';
  ctx.fillRect(0, 0, W, HEADER_H);

  ctx.strokeStyle = 'rgba(255,255,255,.075)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, HEADER_H);
  ctx.lineTo(W, HEADER_H);
  ctx.stroke();

  // Brand Logo
  drawRoundRect(ctx, PADDING, 34, 56, 56, 14);
  ctx.fillStyle = '#E6C58D';
  ctx.fill();
  ctx.fillStyle = '#241A0E';
  ctx.font = `800 32px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', PADDING + 28, 64);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F3F5F8';
  ctx.font = `800 38px ${FONT_SANS}`;
  ctx.fillText(fitText(ctx, `NIKKE 指挥官终端 · ${title}`, W - PADDING * 2 - 76), PADDING + 74, 62);

  // Header 标签行
  let pillX = PADDING;
  const pillY = 122;
  pillX +=
    drawPill(ctx, pillX, pillY, serverInfo.name, {
      bg: serverAccent,
      fg: '#FFFFFF',
      font: `700 22px ${FONT_SANS}`,
      height: 42,
      padX: 18,
    }) + 14;

  pillX +=
    drawPill(ctx, pillX, pillY, `已录 ${squadResult?.ownedCount ?? 0} 位`, {
      bg: '#372E24',
      fg: '#E6C58D',
      border: '#FDBA74',
      font: `700 22px ${FONT_SANS}`,
      height: 42,
      padX: 16,
    }) + 14;

  if (activeMode === 'interception') {
    const bossMeta = squadResult?.modes?.interception?.bossMeta;
    if (bossMeta && bossMeta.id && bossMeta.id !== 'all') {
      pillX +=
        drawPill(ctx, pillX, pillY, bossMeta.nameCn, {
          bg: '#372E24',
          fg: '#E6C58D',
          border: '#FDE68A',
          font: `700 22px ${FONT_SANS}`,
          height: 42,
          padX: 16,
        }) + 14;
    } else if (interceptionBoss && interceptionBoss !== 'all') {
      pillX +=
        drawPill(ctx, pillX, pillY, interceptionBoss, {
          bg: '#372E24',
          fg: '#E6C58D',
          border: '#FDE68A',
          font: `700 22px ${FONT_SANS}`,
          height: 42,
          padX: 16,
        }) + 14;
    }
    if (bossElement && bossElement !== 'all') {
      const elMeta = getElementMeta(bossElement);
      drawPill(ctx, pillX, pillY, `${elMeta.name}弱点`, {
        bg: '#FFFFFF',
        fg: elMeta.color,
        border: elMeta.color,
        font: `700 22px ${FONT_SANS}`,
        height: 42,
        padX: 16,
      });
    }
  } else if (activeMode === 'soloRaid' || activeMode === 'unionRaid' || activeMode === 'pvp') {
    drawPill(ctx, pillX, pillY, '✓ 多队无重复', {
      bg: '#143832',
      fg: '#69D6AF',
      border: '#A7F3D0',
      font: `700 21px ${FONT_SANS}`,
      height: 42,
      padX: 16,
    });
  }

  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  ctx.fillStyle = '#97A7BD';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(stamp, W - PADDING, 144);

  // 3. 队伍卡片列表
  let cursorY = HEADER_H + 28;
  if (teamLayouts.length === 0) {
    drawRoundRect(ctx, PADDING, cursorY, CARD_W, 200, 18);
    ctx.fillStyle = '#151E2C';
    ctx.fill();
    ctx.fillStyle = '#C0C9D7';
    ctx.font = `700 28px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('当前玩法暂无可用完整配队，请先录入更多妮姬', W / 2, cursorY + 102);
  } else {
    teamLayouts.forEach(({ team, primaryNote, noteLines, subLines, headerBlockH, cardH }, idx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.05)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      drawRoundRect(ctx, PADDING, cursorY, CARD_W, cardH, 18);
      ctx.fillStyle = '#151E2C';
      ctx.fill();
      ctx.restore();

      drawRoundRect(ctx, PADDING, cursorY, CARD_W, cardH, 18);
      ctx.strokeStyle = 'rgba(255,255,255,.075)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 第一行：序号 + 36px 队伍大标题 + 右侧循环状态与评分
      const row1Y = cursorY + 40;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      const idxStr = String(idx + 1).padStart(2, '0');
      ctx.fillStyle = '#E6C58D';
      ctx.font = `800 32px ${FONT_MONO}`;
      ctx.fillText(idxStr, PADDING + 24, row1Y);

      ctx.fillStyle = '#F3F5F8';
      ctx.font = `800 36px ${FONT_SANS}`;
      const displayName = team.name || `推荐阵容 ${idx + 1}`;
      ctx.fillText(fitText(ctx, displayName, 430), PADDING + 74, row1Y);

      // 右侧核心徽章
      let rightCursor = PADDING + CARD_W - 24;
      if (typeof team.score === 'number') {
        const scoreLabel = `综合评分 ${Math.round(team.score)}`;
        ctx.font = `800 20px ${FONT_SANS}`;
        const sw = Math.ceil(ctx.measureText(scoreLabel).width + 28);
        rightCursor -= sw;
        drawPill(ctx, rightCursor, row1Y - 19, scoreLabel, {
          bg: '#372E24',
          fg: '#E6C58D',
          border: '#FED7AA',
          font: `800 20px ${FONT_SANS}`,
          height: 38,
          padX: 14,
        });
        rightCursor -= 10;
      }

      const isShortBurst = team.sustainType === 'short-burst';
      const isInvalidBurst = team.valid === false || team.sustainType === 'invalid';
      const cycleText = isShortBurst
        ? '40s 有限短轴'
        : isInvalidBurst
          ? `循环警告`
          : `${team.cycleSeconds || 20}s 不断档`;
      const cycleStyle = isShortBurst
        ? { bg: '#372E24', fg: '#E6C58D', border: '#FDE68A' }
        : isInvalidBurst
          ? { bg: '#402534', fg: '#FF8793', border: '#FECACA' }
          : { bg: '#143832', fg: '#69D6AF', border: '#A7F3D0' };
      ctx.font = `700 20px ${FONT_SANS}`;
      const cw = Math.ceil(ctx.measureText(cycleText).width + 28);
      rightCursor -= cw;
      drawPill(ctx, rightCursor, row1Y - 19, cycleText, {
        ...cycleStyle,
        font: `700 20px ${FONT_SANS}`,
        height: 38,
        padX: 14,
      });

      // 第二行（可选）：权威作业金标 / PVP 发车轴
      if (headerBlockH > 80) {
        let metaX = PADDING + 24;
        const metaY = cursorY + 72;
        if (team.templateMatched) {
          metaX +=
            drawPill(ctx, metaX, metaY, `★ 权威作业 · ${team.templateMatched}`, {
              bg: '#372E24',
              fg: '#E6C58D',
              border: '#F59E0B',
              font: `800 20px ${FONT_SANS}`,
              height: 34,
              padX: 14,
            }) + 12;
        }
        if (team.pvpSpeed?.rlText) {
          drawPill(ctx, metaX, metaY, `${team.pvpSpeed.rlText} 发车`, {
            bg: '#1D2939',
            fg: '#A8C9FF',
            border: '#BFDBFE',
            font: `800 20px ${FONT_SANS}`,
            height: 34,
            padX: 14,
          });
        }
      }

      // 5 列真头像（干净无底部黑遮罩，角色名 32px 独立置于头像正下方）
      const slotTop = cursorY + headerBlockH;
      const slotGap = 14;
      const innerW = CARD_W - 48;
      const slotW = (innerW - slotGap * 4) / 5;
      const members = Array.isArray(team.members) ? team.members : [];

      for (let s = 0; s < 5; s++) {
        const sx = PADDING + 24 + s * (slotW + slotGap);
        const m = members[s];
        const nikke = m ? lookupNikke(m.id) : null;
        const elMeta = getElementMeta(nikke?.element);

        if (!nikke) {
          drawRoundRect(ctx, sx, slotTop, slotW, SLOT_IMG_H, 12);
          ctx.fillStyle = '#1D2939';
          ctx.fill();
          ctx.fillStyle = '#94A3B8';
          ctx.font = `700 22px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.fillText(`0${s + 1} 空位`, sx + slotW / 2, slotTop + SLOT_IMG_H / 2);
          continue;
        }

        const portrait = avatarMap.get(nikke.id);
        ctx.save();
        drawRoundRect(ctx, sx, slotTop, slotW, SLOT_IMG_H, 12);
        ctx.clip();

        if (portrait) {
          drawImageCoverTop(ctx, portrait, sx, slotTop, slotW, SLOT_IMG_H);
        } else {
          const fbGrad = ctx.createLinearGradient(sx, slotTop, sx + slotW, slotTop + SLOT_IMG_H);
          fbGrad.addColorStop(0, '#334155');
          fbGrad.addColorStop(1, elMeta.color);
          ctx.fillStyle = fbGrad;
          ctx.fillRect(sx, slotTop, slotW, SLOT_IMG_H);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.font = `800 58px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.fillText(getShortName(nikke).slice(0, 1), sx + slotW / 2, slotTop + SLOT_IMG_H * 0.5);
        }

        // 左上角 22px 爆裂角标（B1↻ 不换行）
        const burstLabel = formatBurstLabel(m?.burstRole, nikke.burst);
        const burstColor = getBurstColor(burstLabel);
        ctx.font = `800 22px ${FONT_MONO}`;
        const bw = Math.max(54, Math.ceil(ctx.measureText(burstLabel).width + 18));
        drawRoundRect(ctx, sx + 8, slotTop + 8, bw, 32, 8);
        ctx.fillStyle = burstColor;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.fillText(burstLabel, sx + 8 + bw / 2, slotTop + 25);

        // 右上角：拦截战显示属性点 + 珍藏星标
        if (activeMode === 'interception') {
          ctx.beginPath();
          ctx.arc(sx + slotW - 18, slotTop + 22, 9, 0, Math.PI * 2);
          ctx.fillStyle = elMeta.color;
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();
        }
        if (nikke.hasTreasure && treasureSet.has(nikke.id)) {
          ctx.fillStyle = '#FDE047';
          ctx.font = `800 24px ${FONT_SANS}`;
          ctx.textAlign = 'right';
          ctx.fillText('★', sx + slotW - (activeMode === 'interception' ? 34 : 10), slotTop + 24);
        }

        // 右下角 22px 突破徽章（如有）
        const lbShort = formatLbShort(lbMap[nikke.id]);
        if (lbShort) {
          ctx.font = `800 22px ${FONT_SANS}`;
          const lw = Math.ceil(ctx.measureText(lbShort).width + 16);
          drawRoundRect(ctx, sx + slotW - lw - 8, slotTop + SLOT_IMG_H - 38, lw, 30, 8);
          ctx.fillStyle = 'rgba(20, 27, 41, 0.84)';
          ctx.fill();
          ctx.fillStyle = '#FDE047';
          ctx.textAlign = 'center';
          ctx.fillText(lbShort, sx + slotW - lw / 2 - 8, slotTop + SLOT_IMG_H - 22);
        }

        ctx.restore();

        // 肖像轻描边
        drawRoundRect(ctx, sx, slotTop, slotW, SLOT_IMG_H, 12);
        ctx.strokeStyle = 'rgba(20, 27, 41, 0.1)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 头像正下方独立 30px 深色大号短名（居中不遮立绘）
        ctx.fillStyle = '#F3F5F8';
        ctx.font = `800 32px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(fitText(ctx, getShortName(nikke), slotW + 4), sx + slotW / 2, slotTop + SLOT_IMG_H + 26);
      }

      // 底部 26px 大字号战术文字（警告优先于普通手操，多行动态完整绘制不裁切）
      let noteY = slotTop + SLOT_IMG_H + SLOT_NAME_H + 22;
      ctx.textAlign = 'left';
      ctx.font = `600 28px ${FONT_SANS}`;
      ctx.fillStyle = primaryNote.isWarn ? '#E6C58D' : '#C0C9D7';
      noteLines.forEach((line) => {
        ctx.fillText(line, PADDING + 24, noteY);
        noteY += 36;
      });

      if (subLines.length > 0) {
        noteY += 6;
        ctx.font = `700 24px ${FONT_SANS}`;
        ctx.fillStyle = '#A8C9FF';
        subLines.forEach((line) => {
          ctx.fillText(line, PADDING + 24, noteY);
          noteY += 34;
        });
      }

      cursorY += cardH + TEAM_GAP;
    });
  }

  // 4. 极简底部品牌注脚（无冗余英文装饰字）
  const footY = H - FOOTER_H;
  ctx.strokeStyle = 'rgba(255,255,255,.075)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PADDING, footY);
  ctx.lineTo(W - PADDING, footY);
  ctx.stroke();

  ctx.fillStyle = '#C0C9D7';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NIKKE 指挥官终端 · 支持《胜利女神：新的希望》国服 & 国际服', W / 2, footY + 36);

  const dataUrl = canvas.toDataURL('image/png');
  const filename = `nikke-${server}-${activeMode}-${stamp.replace(/-/g, '')}.png`;

  return {
    dataUrl,
    width: W,
    height: H,
    filename,
    teamCount: teams.length,
  };
}

export function triggerPosterDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename || 'nikke-squad-poster.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
