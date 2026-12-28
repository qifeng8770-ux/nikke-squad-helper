import { visualIndex, fullBody, galleryImage } from './api.js';
import {
  startSpine,
  startCombatSpine,
  stopSpine,
  pauseSpine,
  captureSpine,
  triggerSpineAction,
  combatHoldFireStart,
  combatAimMove,
  combatHoldFireEnd,
} from './spine-host.js';
import { drag, openStudio } from './wallpaper-studio.js';

const $ = id => document.getElementById(id);
const viewer = $('viewer'), lobby = $('lobby'), picker = $('picker');
const art = $('view-art'), lobbyArt = $('lobby-art');
const name = n => n.nameCn || n.nameGlobal || n.id;

export function initLounge({state, box, resolve, avatar, toast}) {
  const key = () => 'nikke_helper_lobby_' + state.server;
  let settings, subject, mode = 'idle', dx = 0, dy = 0, zoomScale = 1;
  let motion = 'off', viewing = 'off';
  let statusFlashTimer = null;
  let combatInfo = {hasCover: false, hasAim: false};
  let idleActionTrack = null;
  let isHoldingCombatFire = false;

  const moreBtn = $('view-more-btn');
  const moreSheet = $('view-more-sheet');
  const viewBottom = $('view-bottom');
  const viewDockZoom = $('view-dock-zoom');
  const zoomValEl = $('view-zoom-val');
  const panEl = $('pan');
  const reticleEl = $('combat-reticle');

  function setMoreOpen(open) {
    if (!moreSheet || !moreBtn) return;
    moreSheet.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
  }

  function flashViewStatus(text, ms = 1800) {
    clearTimeout(statusFlashTimer);
    $('view-status').textContent = text;
    if (ms > 0 && text) {
      statusFlashTimer = setTimeout(() => {
        if (viewing !== 'loading' && !isHoldingCombatFire) {
          $('view-status').textContent = '';
        }
      }, ms);
    }
  }

  function paint(node, n) {
    const img = node.querySelector('img');
    img.alt = name(n);
    img.onerror = () => {
      img.onerror = null;
      if (avatar(n.id)) img.src = avatar(n.id);
    };
    img.onload = () => node.classList.toggle('avatar-only', img.naturalHeight <= 480);
    img.src = fullBody(n.id);
  }

  function render() {
    const n = resolve(settings.id) || resolve('dorothy') || state.liveRoster[0];
    lobby.classList.toggle('compact', !!settings.compact);
    if (settings.compact) lobbyArt.style.translate = '';
    $('compact').textContent = settings.compact ? '大厅模式' : '战术模式';
    $('lobby-name').textContent = name(n);
    if (lobby.dataset.id !== n.id) {
      lobby.dataset.id = n.id;
      paint(lobbyArt, n);
    }
  }

  function change(patch) {
    if (!viewer.open) stopSpine();
    settings = {...settings, ...patch};
    try { localStorage.setItem(key(), JSON.stringify(settings)); }
    catch { toast('当前浏览器无法保存大厅偏好'); }
    render();
  }

  function restore() {
    stopSpine();
    settings = {};
    try { settings = JSON.parse(localStorage.getItem(key())) || {}; }
    catch { /* 无法读取时使用默认大厅 */ }
    render();
  }
  restore();

  $('compact').onclick = () => change({compact: !settings.compact});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  lobby.onpointermove = e => {
    if (reduced.matches || settings.compact || e.pointerType !== 'mouse') return;
    const rect = lobby.getBoundingClientRect();
    lobbyArt.style.translate = ((e.clientX - rect.left) / rect.width - .5) * 12 + 'px ' +
      ((e.clientY - rect.top) / rect.height - .5) * 6 + 'px';
  };
  lobby.onpointerleave = () => { lobbyArt.style.translate = ''; };

  function updateLobby(status, message) {
    motion = status;
    $('motion').textContent = {loading: '取消加载', playing: 'Ⅱ 暂停', paused: '▶ 继续', off: '▶ 动态'}[status];
    if (message) toast(message, 'warn');
  }

  function toggle(status, start) {
    if (status === 'off') start();
    else if (status === 'loading') stopSpine();
    else pauseSpine(status === 'playing');
  }

  $('motion').onclick = () => toggle(motion, () => startSpine(lobbyArt, lobby.dataset.id, 'idle', updateLobby));
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && motion !== 'off') stopSpine();
  }, {rootMargin: matchMedia('(max-width:768px)').matches ? '-52px 0px -64px' : '-64px 0px 0px'}).observe(lobby);

  function candidates() {
    const owned = new Set(box().ownedIds);
    const q = $('lookup').value.trim().toLowerCase();
    const list = $('candidates');
    list.replaceChildren();
    for (const n of state.liveRoster) {
      if ($('scope').selectedIndex && !owned.has(n.id)) continue;
      if (![name(n), n.nameGlobal, n.id, ...(n.aliases || [])].join(' ').toLowerCase().includes(q)) continue;
      const b = document.createElement('button');
      b.setAttribute('aria-pressed', String(lobby.dataset.id === n.id));
      if (avatar(n.id)) {
        const img = new Image();
        img.loading = 'lazy';
        img.src = avatar(n.id);
        img.alt = '';
        b.append(img);
      }
      b.append(name(n));
      b.onclick = () => { change({id: n.id}); picker.close(); };
      list.append(b);
    }
    if (!list.childElementCount) list.textContent = '没有符合条件的角色';
  }

  $('choose').onclick = () => {
    stopSpine();
    $('scope').selectedIndex = 0;
    $('lookup').value = '';
    candidates();
    picker.showModal();
  };
  $('scope').onchange = $('lookup').oninput = candidates;
  document.querySelectorAll('[data-dismiss]').forEach(b => b.onclick = () => b.closest('dialog').close());

  function clampZoom(v) {
    return Math.min(3, Math.max(0.6, Number(v) || 1));
  }
  function position() {
    art.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + zoomScale + ')';
    if ($('zoom')) $('zoom').value = zoomScale.toFixed(2);
    if (zoomValEl) zoomValEl.textContent = zoomScale.toFixed(1) + '×';
  }
  function setZoom(next) {
    zoomScale = clampZoom(next);
    position();
  }
  function center() {
    dx = dy = 0;
    zoomScale = 1;
    position();
  }
  $('zoom').oninput = () => setZoom($('zoom').value);
  $('recenter').onclick = () => { center(); setMoreOpen(false); };
  $('view-dock-reset')?.addEventListener('click', () => { center(); flashViewStatus('已复位构图', 900); });

  // PC 端鼠标滚轮平滑缩放
  panEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom(zoomScale + step);
  }, {passive: false});

  function syncScene(idx) {
    viewer.dataset.scene = String(idx);
    if ($('scene')) $('scene').selectedIndex = idx;
    const pills = $('view-scene-pills');
    if (pills) {
      pills.querySelectorAll('[data-scene-idx]').forEach(b => {
        b.setAttribute('aria-pressed', String(Number(b.dataset.sceneIdx) === idx));
      });
    }
  }
  $('scene').onchange = () => syncScene($('scene').selectedIndex);
  $('view-scene-pills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scene-idx]');
    if (!btn) return;
    syncScene(Number(btn.dataset.sceneIdx));
  });

  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setMoreOpen(moreSheet.hidden);
  });

  $('view-clean-btn')?.addEventListener('click', () => {
    setMoreOpen(false);
    viewer.classList.add('clean');
    toast('纯享模式：轻点画面恢复界面');
  });

  // 战斗姿态原版手感 + 手机端双指捏合缩放（Pinch-to-Zoom）
  const activePointers = new Map();
  let pinchState = null;
  let suppressTapAfterPinch = false;
  let suppressTapTimer = null;
  let singleTapTimer = null;
  let lastTapAt = 0;

  function resetGestureState() {
    activePointers.clear();
    pinchState = null;
    suppressTapAfterPinch = false;
    lastTapAt = 0;
    clearTimeout(suppressTapTimer);
    clearTimeout(singleTapTimer);
    suppressTapTimer = null;
    singleTapTimer = null;
  }

  function pointerToAim(clientX, clientY) {
    const rect = panEl.getBoundingClientRect();
    const nx = rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0.5;
    const ny = rect.height > 0 ? Math.min(1, Math.max(0, 1 - (clientY - rect.top) / rect.height)) : 0.5;
    if (reticleEl) {
      reticleEl.style.left = (clientX - rect.left) + 'px';
      reticleEl.style.top = (clientY - rect.top) + 'px';
    }
    return {nx, ny};
  }

  function releaseCombatHold(silent = false) {
    if (!isHoldingCombatFire) return;
    isHoldingCombatFire = false;
    panEl.classList.remove('is-combat-firing');
    const endState = combatHoldFireEnd();
    if (silent) {
      flashViewStatus('', 0);
    } else if (endState === 'reload') {
      flashViewStatus('缩回掩体 · 换弹中', 1300);
    } else {
      flashViewStatus('', 0);
    }
  }

  function getTwoPointersMetrics() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    const [a, b] = pts;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    return { dist, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  panEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!moreSheet.hidden) {
      setMoreOpen(false);
      return;
    }
    activePointers.set(e.pointerId, {x: e.clientX, y: e.clientY});

    // 双指进入捏合缩放：立即中止开火避免误触发
    if (activePointers.size >= 2) {
      releaseCombatHold(true);
      suppressTapAfterPinch = true;
      const m = getTwoPointersMetrics();
      if (m && m.dist > 6) {
        pinchState = { startDist: m.dist, startZoom: zoomScale, lastCx: m.cx, lastCy: m.cy };
      }
      return;
    }

    if (mode === 'combat' && viewing === 'playing') {
      if (viewer.classList.contains('clean')) {
        viewer.classList.remove('clean');
        return;
      }
      const {nx, ny} = pointerToAim(e.clientX, e.clientY);
      const started = combatHoldFireStart(nx, ny);
      if (started === 'firing') {
        isHoldingCombatFire = true;
        panEl.classList.add('is-combat-firing');
        flashViewStatus('持续开火中 · 滑动调整瞄准方向', 0);
      } else if (started === 'reload') {
        flashViewStatus('掩体换弹', 1200);
      }
    }
  });

  panEl.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (activePointers.size >= 2 && pinchState) {
      const m = getTwoPointersMetrics();
      if (!m || m.dist <= 6) return;
      dx += m.cx - pinchState.lastCx;
      dy += m.cy - pinchState.lastCy;
      pinchState.lastCx = m.cx;
      pinchState.lastCy = m.cy;
      zoomScale = clampZoom(pinchState.startZoom * (m.dist / pinchState.startDist));
      position();
      return;
    }
    if (isHoldingCombatFire && activePointers.size === 1) {
      const {nx, ny} = pointerToAim(e.clientX, e.clientY);
      combatAimMove(nx, ny);
    }
  });

  function onPointerEnd(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      pinchState = null;
    }
    if (activePointers.size === 0) {
      releaseCombatHold();
      if (suppressTapAfterPinch) {
        clearTimeout(suppressTapTimer);
        suppressTapTimer = setTimeout(() => { suppressTapAfterPinch = false; }, 120);
      }
    }
  }
  panEl.addEventListener('pointerup', onPointerEnd);
  panEl.addEventListener('pointercancel', onPointerEnd);
  panEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') onPointerEnd(e);
  });

  // 非战斗长按态下支持自由拖拽构图、双击复位、大厅轻点触发互动
  drag(
    panEl,
    (x, y) => {
      if (pinchState || activePointers.size >= 2) return;
      if (mode === 'combat' && viewing === 'playing') return;
      setMoreOpen(false);
      dx += x;
      dy += y;
      position();
    },
    () => {
      if (suppressTapAfterPinch) return;
      if (!moreSheet.hidden) {
        setMoreOpen(false);
        return;
      }
      if (viewer.classList.contains('clean')) {
        clearTimeout(singleTapTimer);
        viewer.classList.remove('clean');
        return;
      }
      if (mode === 'combat' && viewing === 'playing') {
        return;
      }
      const now = Date.now();
      if (now - lastTapAt < 260) {
        lastTapAt = 0;
        clearTimeout(singleTapTimer);
        center();
        flashViewStatus('已复位构图', 1000);
        return;
      }
      lastTapAt = now;
      if (mode === 'idle' && viewing === 'playing' && idleActionTrack) {
        triggerSpineAction(idleActionTrack);
        flashViewStatus('触发角色互动', 1100);
      } else {
        clearTimeout(singleTapTimer);
        singleTapTimer = setTimeout(() => {
          singleTapTimer = null;
          if (viewer.open && !(mode === 'combat' && viewing === 'playing')) {
            viewer.classList.toggle('clean');
          }
        }, 260);
      }
    }
  );

  function updatePinState() {
    const isCurrent = subject && !subject.file && lobby.dataset.id === subject.id;
    $('pin').classList.toggle('is-pinned', Boolean(isCurrent));
    $('pin').setAttribute('aria-pressed', String(Boolean(isCurrent)));
    $('pin').title = isCurrent ? '已是当前大厅看板' : '设为大厅看板';
  }

  function updateView(status, message, info = {}) {
    viewing = status;
    isHoldingCombatFire = false;
    panEl.classList.remove('is-combat-firing');
    panEl.classList.toggle('is-combat-ready', mode === 'combat' && status === 'playing');

    if (info.mode === 'combat') {
      combatInfo = {hasCover: Boolean(info.hasCover), hasAim: Boolean(info.hasAim)};
    } else if (status === 'playing') {
      idleActionTrack = info.actionTrack || null;
    } else {
      idleActionTrack = null;
    }

    $('play').textContent = {off: '▶ 开启动态', playing: 'Ⅱ 暂停动态', paused: '▶ 继续播放', loading: '取消加载'}[status];

    if (message) {
      flashViewStatus(message, 2600);
    } else if (status === 'loading') {
      flashViewStatus(mode === 'combat' ? '正在载入掩体与瞄准姿态…' : '正在载入动态立绘…', 0);
    } else if (status === 'playing') {
      if (mode === 'combat') {
        if (combatInfo.hasCover && combatInfo.hasAim) {
          flashViewStatus('按住画面起身开火并拖动瞄准 · 松手回掩体换弹', 3000);
        } else if (combatInfo.hasAim) {
          flashViewStatus('按住拖动瞄准开火 · 松手停火', 2400);
        } else if (combatInfo.hasCover) {
          flashViewStatus('点击画面触发掩体换弹', 2200);
        }
      } else if (idleActionTrack) {
        flashViewStatus('轻点角色触发互动动作', 2000);
      } else {
        flashViewStatus('', 0);
      }
    } else {
      flashViewStatus('', 0);
    }

    for (const b of $('poses').querySelectorAll('[data-pose]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pose === mode));
    }
  }

  function activate(nextMode) {
    resetGestureState();
    releaseCombatHold(true);
    mode = nextMode === 'combat' ? 'combat' : 'idle';
    setMoreOpen(false);
    center();
    if (mode === 'combat') {
      startCombatSpine(art, subject.id, updateView);
    } else {
      startSpine(art, subject.id, 'idle', updateView);
    }
  }

  $('play').onclick = () => {
    setMoreOpen(false);
    toggle(viewing, () => activate(mode));
  };

  $('poses').onclick = e => {
    const btn = e.target.closest('[data-pose]');
    if (!btn) return;
    const next = btn.dataset.pose;
    if (next === mode && viewing === 'playing') return;
    activate(next);
  };

  function inspect(item, animate = true) {
    stopSpine();
    setMoreOpen(false);
    subject = item;
    mode = 'idle';
    viewer.classList.remove('clean');
    const isGallery = Boolean(item.file);
    $('pin').hidden = isGallery;
    const poseSeg = $('poses')?.querySelector('.pose-segment');
    if (poseSeg) poseSeg.hidden = isGallery;
    const zoomSep = viewDockZoom?.querySelector('.view-dock-sep');
    if (zoomSep) zoomSep.hidden = isGallery;
    if (viewBottom) viewBottom.hidden = isGallery && window.innerWidth <= 768;
    $('play').hidden = isGallery;
    $('view-name').textContent = item.label || name(item);
    updatePinState();
    updateView('off');
    const img = art.querySelector('img');
    if (isGallery) {
      img.alt = item.label;
      img.onerror = () => flashViewStatus('高清原图暂不可用', 2400);
      img.src = galleryImage(item);
    } else {
      paint(art, item);
    }
    center();
    viewer.showModal();
    if (animate && !isGallery) activate('idle');
  }

  viewer.onclose = () => {
    resetGestureState();
    releaseCombatHold(true);
    setMoreOpen(false);
    stopSpine();
    const img = art.querySelector('img');
    img.onerror = null;
    img.removeAttribute('src');
  };

  $('inspect').onclick = () => inspect(resolve(lobby.dataset.id), true);
  $('pin').onclick = () => {
    if (!subject || subject.file) return;
    change({id: subject.id});
    updatePinState();
    toast(`已将 ${name(subject)} 设为大厅看板`, 'ok');
  };

  async function make(item, sourceContainer = null) {
    if (!item) return;
    setMoreOpen(false);
    // 剧情 CG 直接打开原图，绝不误截大厅或鉴赏中的动态角色帧
    if (item.file) {
      openStudio(galleryImage(item), item.label || '官方剧情 CG', true);
      return;
    }
    const capture = captureSpine(item.id, sourceContainer);
    if (capture) {
      const blob = await capture;
      if (!blob) return;
      openStudio(blob, name(item) + ' · 动态取帧');
    } else {
      stopSpine();
      openStudio(fullBody(item.id), item.label || name(item), false);
    }
  }
  $('make').onclick = () => make(subject, art);
  $('wall').onclick = () => make(resolve(lobby.dataset.id), lobbyArt);

  visualIndex().then(({galleries}) => {
    const select = $('story'), list = $('stills');
    const all = galleries.flatMap(g => g.items);
    select.options[0].textContent = '全部剧情 · ' + all.length + ' 张';
    for (const g of galleries) select.add(new Option(g.title, g.id));
    select.onchange = () => {
      list.replaceChildren();
      for (const item of galleries[select.selectedIndex - 1]?.items || all) {
        const card = document.createElement('article');
        const preview = document.createElement('button'), img = new Image();
        img.loading = 'lazy';
        img.src = galleryImage(item, true);
        img.alt = '';
        img.onerror = () => { img.hidden = true; };
        preview.append(img, item.label);
        preview.onclick = () => inspect(item);
        const edit = document.createElement('button');
        edit.textContent = '制作壁纸';
        edit.onclick = () => make(item);
        card.append(preview, edit);
        list.append(card);
      }
    };
    select.onchange();
  }).catch(() => { $('stills').textContent = '图库暂不可用，请刷新重试'; });

  return {restore, render, inspect, stop: stopSpine};
}
