import { poseMeta } from './api.js';

let current = null;

function postToFrame(frame, type, extra = {}) {
  frame?.contentWindow?.postMessage({type, ...extra}, location.origin);
}

function disposeFrame(frame) {
  if (!frame) return;
  try { frame.contentWindow?.release?.(); }
  finally { frame.remove(); }
}

function pickAction(pose, animations = []) {
  const findBy = (patterns) => {
    for (const p of patterns) {
      const hit = animations.find((a) => p.test(a));
      if (hit) return hit;
    }
    return null;
  };
  if (pose === 'aim') return findBy([/^aim_fire$/i, /fire/i, /shot/i, /shoot/i, /charge/i, /action/i]);
  if (pose === 'cover') return findBy([/^cover_reload$/i, /reload/i, /^cover_hit$/i, /action/i]);
  return findBy([/^action$/i, /^talk_start$/i, /touch/i]);
}

function findTrackName(animations = [], target) {
  const low = String(target).toLowerCase();
  return animations.find((a) => String(a).toLowerCase() === low) || null;
}

function computeSharedViewport(coverBounds, aimBounds) {
  const list = [coverBounds, aimBounds].filter(
    (b) => b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.width > 0 && b.height > 0
  );
  if (!list.length) return null;
  const minX = Math.min(...list.map((b) => b.x));
  const minY = Math.min(...list.map((b) => b.y));
  const maxX = Math.max(...list.map((b) => b.x + b.width));
  const maxY = Math.max(...list.map((b) => b.y + b.height));
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    padLeft: '3%',
    padRight: '3%',
    padTop: '8%',
    padBottom: '3%',
  };
}

function clearCombatTimers(session) {
  if (!session) return;
  clearTimeout(session.transitionTimer);
  clearTimeout(session.pauseTimer);
  clearTimeout(session.revealTimer);
  session.transitionTimer = null;
  session.pauseTimer = null;
  session.revealTimer = null;
}

export function stopSpine(message = '') {
  if (!current) return;
  const session = current;
  current = null;
  clearTimeout(session.timeout);
  clearCombatTimers(session);
  session.request.abort();
  session.capture?.(null);
  session.container.classList.remove('playing');
  if (session.mode === 'combat') {
    disposeFrame(session.slots.cover?.frame);
    disposeFrame(session.slots.aim?.frame);
  } else {
    disposeFrame(session.frame);
  }
  session.update('off', message, {animations: [], mode: session.mode});
}

export async function startSpine(container, id, pose, update) {
  stopSpine();
  const frame = document.createElement('iframe');
  frame.title = '动态立绘';
  frame.tabIndex = -1;
  const request = new AbortController();
  const session = current = {mode: 'single', id, pose, frame, container, request, update, animations: []};
  update('loading', '', {animations: [], mode: 'single'});
  session.timeout = setTimeout(() => stopSpine('加载超时，请重试'), 60000);
  try {
    const meta = await poseMeta(id, pose, request.signal);
    if (session !== current) return;
    if (!meta.available || !['4.0', '4.1'].includes(meta.spineVersion)) {
      return stopSpine('此姿态暂不可用，请重试');
    }
    session.meta = meta;
    frame.src = '/spine-stage.html';
    container.append(frame);
  } catch {
    if (session === current) stopSpine('加载失败，请重试');
  }
}

/**
 * 官方原版战斗双态模式：
 * 预置掩体(cover) + 瞄准(aim)并锁定同一世界镜头，
 * 默认掩体待机，按住播放 to_aim 自然起身进入持续开火(aim_fire)并支持滑动瞄准(aim_x/aim_y)，
 * 松手播放 to_cover 自然缩回掩体并自动换弹(cover_reload)。
 */
export async function startCombatSpine(container, id, update) {
  stopSpine();
  const request = new AbortController();
  const session = current = {
    mode: 'combat',
    id,
    container,
    request,
    update,
    activePose: 'cover',
    firing: false,
    paused: false,
    needsResetOnResume: false,
    transitionToken: 0,
    transitionTimer: null,
    pauseTimer: null,
    revealTimer: null,
    slots: { cover: null, aim: null },
  };
  update('loading', '', {mode: 'combat', hasCover: false, hasAim: false});
  session.timeout = setTimeout(() => {
    if (session === current && !session.ready) stopSpine('战斗姿态加载超时，请重试');
  }, 60000);

  try {
    const [coverMeta, aimMeta] = await Promise.all([
      poseMeta(id, 'cover', request.signal).catch(() => ({available: false})),
      poseMeta(id, 'aim', request.signal).catch(() => ({available: false})),
    ]);
    if (session !== current) return;

    const validCover = coverMeta?.available && ['4.0', '4.1'].includes(coverMeta.spineVersion);
    const validAim = aimMeta?.available && ['4.0', '4.1'].includes(aimMeta.spineVersion);
    if (!validCover && !validAim) {
      return stopSpine('该角色战斗骨骼暂不可用');
    }

    const mountSlot = (poseName, meta) => {
      const frame = document.createElement('iframe');
      frame.title = poseName === 'aim' ? '战斗瞄准' : '掩体待机';
      frame.tabIndex = -1;
      frame.dataset.combatPose = poseName;
      frame.classList.add('combat-layer');
      const slot = {
        pose: poseName,
        meta,
        frame,
        ready: false,
        failed: false,
        animations: [],
        actionTrack: null,
        idleTrack: null,
        toAimTrack: null,
        toCoverTrack: null,
        toAimMs: 200,
        toCoverMs: 200,
        hasAimControl: false,
        bounds: null,
      };
      session.slots[poseName] = slot;
      frame.src = '/spine-stage.html';
      container.append(frame);
      return slot;
    };

    if (validCover) mountSlot('cover', coverMeta);
    if (validAim) mountSlot('aim', aimMeta);
    session.activePose = validCover ? 'cover' : 'aim';
  } catch {
    if (session === current) stopSpine('战斗姿态加载失败，请重试');
  }
}

function syncCombatVisibility(session) {
  if (!session || session.mode !== 'combat') return;
  const active = session.activePose;
  for (const poseName of ['cover', 'aim']) {
    const slot = session.slots[poseName];
    if (!slot?.frame) continue;
    const isVisible = poseName === active && slot.ready;
    slot.frame.classList.toggle('is-layer-visible', isVisible);
  }
}

function finalizeCombatIfReady(session) {
  const cover = session.slots.cover;
  const aim = session.slots.aim;
  const coverDone = !cover || cover.ready || cover.failed;
  const aimDone = !aim || aim.ready || aim.failed;

  // 等双套骨骼全部就绪（或其中一套失败）后再统一锁定同一世界镜头，杜绝首帧跳变与放大
  if (!coverDone || !aimDone || session.ready) return;

  if (!cover?.ready && !aim?.ready) {
    stopSpine('该角色战斗动态加载失败，请重试');
    return;
  }

  if (!session.slots[session.activePose]?.ready) {
    session.activePose = cover?.ready ? 'cover' : 'aim';
  }

  const sharedViewport = computeSharedViewport(cover?.bounds, aim?.bounds);
  if (sharedViewport) {
    if (cover?.ready) {
      postToFrame(cover.frame, 'setViewport', {viewport: sharedViewport});
      postToFrame(cover.frame, 'wake', {play: true});
    }
    if (aim?.ready) {
      postToFrame(aim.frame, 'setViewport', {viewport: sharedViewport});
      postToFrame(aim.frame, 'wake', {play: true});
    }
  }

  // 让两套 Canvas 在统一镜头下渲染 1~2 帧后再展示，随后让隐藏层休眠彻底停止 WebGL 绘制
  session.revealTimer = setTimeout(() => {
    if (session !== current || session.ready) return;
    clearTimeout(session.timeout);
    session.ready = true;
    const hiddenPose = session.activePose === 'cover' ? 'aim' : 'cover';
    if (session.slots[hiddenPose]?.ready) {
      postToFrame(session.slots[hiddenPose].frame, 'sleep');
    }
    session.container.classList.add('playing');
    syncCombatVisibility(session);
    session.update('playing', '', {
      mode: 'combat',
      hasCover: Boolean(cover?.ready),
      hasAim: Boolean(aim?.ready),
      hasAimControl: Boolean(aim?.hasAimControl),
      activePose: session.activePose,
    });
  }, 45);
}

function getTransitionTiming(primaryMs, secondaryMs) {
  const dur = Math.max(120, Math.min(600, Math.round(Math.min(primaryMs || 200, secondaryMs || 200))));
  return {
    swapMs: Math.max(55, Math.round(dur * 0.5)),
    sleepMs: dur + 35,
  };
}

export function combatHoldFireStart(nx = 0.5, ny = 0.5) {
  if (!current || current.mode !== 'combat' || !current.ready) return false;
  const session = current;
  const aim = session.slots.aim;
  const cover = session.slots.cover;
  clearCombatTimers(session);
  const token = ++session.transitionToken;

  if (aim?.ready) {
    session.firing = true;
    const fireTrack = aim.actionTrack || aim.idleTrack;
    const canSmoothRise = Boolean(cover?.ready && cover.toAimTrack && aim.toAimTrack && session.activePose === 'cover');

    if (canSmoothRise) {
      const {swapMs, sleepMs} = getTransitionTiming(cover.toAimMs, aim.toAimMs);
      postToFrame(cover.frame, 'wake', {play: true});
      postToFrame(cover.frame, 'sequence', {
        steps: [{name: cover.toAimTrack, loop: false, mix: 0.04}],
      });
      postToFrame(aim.frame, 'wake', {play: true});
      postToFrame(aim.frame, 'sequence', {
        aimActive: true,
        aimX: nx,
        aimY: ny,
        aimInstant: false,
        steps: [
          {name: aim.toAimTrack, loop: false, mix: 0},
          ...(fireTrack ? [{name: fireTrack, loop: true, mix: 0.06}] : []),
        ],
      });
      // 在 to_aim 真实时长中段平滑交叉淡入，起身完整衔接开火
      session.transitionTimer = setTimeout(() => {
        if (session !== current || session.transitionToken !== token) return;
        session.activePose = 'aim';
        syncCombatVisibility(session);
      }, swapMs);
      session.pauseTimer = setTimeout(() => {
        if (session !== current || session.transitionToken !== token) return;
        postToFrame(cover.frame, 'sleep');
      }, sleepMs);
    } else {
      session.activePose = 'aim';
      syncCombatVisibility(session);
      if (cover?.ready) postToFrame(cover.frame, 'sleep');
      postToFrame(aim.frame, 'wake', {play: true});
      postToFrame(aim.frame, 'sequence', {
        aimActive: true,
        aimX: nx,
        aimY: ny,
        aimInstant: false,
        steps: fireTrack ? [{name: fireTrack, loop: true, mix: 0.06}] : [],
      });
    }
    return 'firing';
  }
  if (cover?.ready && cover.actionTrack) {
    postToFrame(cover.frame, 'wake', {play: true});
    postToFrame(cover.frame, 'trigger', {name: cover.actionTrack});
    return 'reload';
  }
  return false;
}

export function combatAimMove(nx, ny) {
  if (!current || current.mode !== 'combat' || !current.ready || !current.firing) return;
  const aim = current.slots.aim;
  if (!aim?.ready) return;
  postToFrame(aim.frame, 'aimTarget', {x: nx, y: ny, active: true});
}

export function combatHoldFireEnd() {
  if (!current || current.mode !== 'combat' || !current.ready || !current.firing) return false;
  const session = current;
  session.firing = false;
  clearCombatTimers(session);
  const token = ++session.transitionToken;
  const aim = session.slots.aim;
  const cover = session.slots.cover;

  if (aim?.ready) {
    postToFrame(aim.frame, 'aimTarget', {x: 0.5, y: 0.5, active: false});
  }

  if (cover?.ready) {
    const canSmoothDuck = Boolean(aim?.ready && aim.toCoverTrack && cover.toCoverTrack && session.activePose === 'aim');
    const coverTail = [
      ...(cover.actionTrack ? [{name: cover.actionTrack, loop: false, mix: 0.06}] : []),
      ...(cover.idleTrack ? [{name: cover.idleTrack, loop: true, mix: 0.14}] : []),
    ];

    if (canSmoothDuck) {
      const {swapMs, sleepMs} = getTransitionTiming(aim.toCoverMs, cover.toCoverMs);
      postToFrame(aim.frame, 'wake', {play: true});
      postToFrame(aim.frame, 'sequence', {
        aimActive: false,
        aimX: 0.5,
        aimY: 0.5,
        steps: [{name: aim.toCoverTrack, loop: false, mix: 0.05}],
      });
      postToFrame(cover.frame, 'wake', {play: true});
      postToFrame(cover.frame, 'sequence', {
        steps: [{name: cover.toCoverTrack, loop: false, mix: 0}, ...coverTail],
      });
      session.transitionTimer = setTimeout(() => {
        if (session !== current || session.transitionToken !== token) return;
        session.activePose = 'cover';
        syncCombatVisibility(session);
      }, swapMs);
      session.pauseTimer = setTimeout(() => {
        if (session !== current || session.transitionToken !== token) return;
        postToFrame(aim.frame, 'sleep');
      }, sleepMs);
    } else {
      session.activePose = 'cover';
      syncCombatVisibility(session);
      if (aim?.ready) postToFrame(aim.frame, 'sleep');
      postToFrame(cover.frame, 'wake', {play: true});
      postToFrame(cover.frame, 'sequence', {steps: coverTail});
    }
    return cover.actionTrack ? 'reload' : 'cover';
  }

  if (aim?.ready && aim.idleTrack) {
    postToFrame(aim.frame, 'sequence', {
      aimActive: false,
      aimX: 0.5,
      aimY: 0.5,
      steps: [{name: aim.idleTrack, loop: true, mix: 0.1}],
    });
  }
  return 'aim-idle';
}

export function combatTriggerReload() {
  if (!current || current.mode !== 'combat' || !current.ready) return false;
  const cover = current.slots.cover;
  const aim = current.slots.aim;
  if (!cover?.ready || !cover.actionTrack) return false;
  clearCombatTimers(current);
  current.transitionToken += 1;
  current.firing = false;
  current.activePose = 'cover';
  syncCombatVisibility(current);
  if (aim?.ready) postToFrame(aim.frame, 'sleep');
  postToFrame(cover.frame, 'wake', {play: true});
  postToFrame(cover.frame, 'trigger', {name: cover.actionTrack});
  return true;
}

export function pauseSpine(paused) {
  if (!current?.ready) return;
  if (current.mode === 'combat') {
    current.paused = Boolean(paused);
    if (paused) {
      // 冻结过渡定时器与长按状态；保留当前帧供壁纸取帧，但标记恢复时回到稳定待机姿态（避免无人按住持续开火）
      clearCombatTimers(current);
      current.transitionToken += 1;
      current.firing = false;
      current.needsResetOnResume = true;
      const hiddenPose = current.activePose === 'cover' ? 'aim' : 'cover';
      if (current.slots[hiddenPose]?.ready) {
        postToFrame(current.slots[hiddenPose].frame, 'sleep');
      }
      const activeSlot = current.slots[current.activePose];
      if (activeSlot?.ready) {
        postToFrame(activeSlot.frame, 'pause');
      }
    } else {
      const activeSlot = current.slots[current.activePose];
      if (activeSlot?.ready) {
        if (current.needsResetOnResume && activeSlot.idleTrack) {
          current.needsResetOnResume = false;
          postToFrame(activeSlot.frame, 'sequence', {
            aimActive: false,
            aimX: 0.5,
            aimY: 0.5,
            aimInstant: true,
            steps: [{name: activeSlot.idleTrack, loop: true, mix: 0.08}],
          });
        } else {
          postToFrame(activeSlot.frame, 'wake', {play: true});
        }
      }
    }
    current.update(paused ? 'paused' : 'playing', '', {
      mode: 'combat',
      hasCover: Boolean(current.slots.cover?.ready),
      hasAim: Boolean(current.slots.aim?.ready),
      hasAimControl: Boolean(current.slots.aim?.hasAimControl),
      activePose: current.activePose,
    });
    return;
  }
  postToFrame(current.frame, paused ? 'pause' : 'play');
  current.update(paused ? 'paused' : 'playing', '', {
    animations: current.animations,
    actionTrack: current.actionTrack,
    mode: 'single',
  });
}

export function triggerSpineAction(name) {
  if (!current?.ready || current.mode !== 'single') return false;
  const track = name || current.actionTrack;
  if (!track) return false;
  postToFrame(current.frame, 'trigger', {name: track});
  return true;
}

export function captureSpine(expectedId = null, expectedContainer = null) {
  if (!current?.ready) return null;
  if (expectedId && current.id !== expectedId) return null;
  if (expectedContainer && current.container !== expectedContainer) return null;
  if (!current.pending) {
    const targetFrame =
      current.mode === 'combat'
        ? current.slots[current.activePose]?.frame
        : current.frame;
    if (!targetFrame) return null;
    pauseSpine(true);
    current.pending = new Promise(resolve => { current.capture = resolve; });
    postToFrame(targetFrame, 'capture');
  }
  return current.pending;
}

window.addEventListener('message', ({origin, source, data}) => {
  if (!current || origin !== location.origin) return;

  if (current.mode === 'single') {
    if (source !== current.frame.contentWindow) return;
    if (data.type === 'ready') source.postMessage({type: 'load', meta: current.meta}, origin);
    if (data.type === 'failed') stopSpine('动态加载失败，请重试');
    if (data.type === 'playing') {
      clearTimeout(current.timeout);
      current.ready = true;
      current.animations = Array.isArray(data.animations) ? data.animations : [];
      current.actionTrack = pickAction(current.pose, current.animations);
      current.container.classList.add('playing');
      current.update('playing', '', {
        mode: 'single',
        animations: current.animations,
        actionTrack: current.actionTrack,
        animation: data.animation,
      });
    }
    if (data.type === 'frame') {
      current.capture?.(data.blob);
      current.pending = current.capture = null;
    }
    return;
  }

  // combat 双态模式消息路由
  const matchedSlot = ['cover', 'aim']
    .map(p => current.slots[p])
    .find(s => s?.frame?.contentWindow === source);
  if (!matchedSlot) return;

  if (data.type === 'ready') {
    source.postMessage({type: 'load', meta: matchedSlot.meta}, origin);
  } else if (data.type === 'failed') {
    matchedSlot.ready = false;
    matchedSlot.failed = true;
    disposeFrame(matchedSlot.frame);
    matchedSlot.frame = null;
    if (current.pending) {
      current.capture?.(null);
      current.pending = current.capture = null;
    }
    if (!current.ready) {
      finalizeCombatIfReady(current);
      return;
    }
    // 运行中单层 WebGL 丢失：自动降级到剩余可用层并继承暂停状态，两层都失效则安全退出
    clearCombatTimers(current);
    current.transitionToken += 1;
    current.firing = false;
    const otherPose = matchedSlot.pose === 'cover' ? 'aim' : 'cover';
    const other = current.slots[otherPose];
    if (other?.ready) {
      current.activePose = otherPose;
      syncCombatVisibility(current);
      if (current.paused) {
        current.needsResetOnResume = true;
        postToFrame(other.frame, 'wake', {play: false});
      } else if (other.idleTrack) {
        postToFrame(other.frame, 'sequence', {
          aimActive: false,
          aimX: 0.5,
          aimY: 0.5,
          aimInstant: true,
          steps: [{name: other.idleTrack, loop: true, mix: 0.08}],
        });
      } else {
        postToFrame(other.frame, 'wake', {play: true});
      }
      current.update(current.paused ? 'paused' : 'playing', '部分战斗姿态渲染异常，已自动切换至可用姿态', {
        mode: 'combat',
        hasCover: Boolean(current.slots.cover?.ready),
        hasAim: Boolean(current.slots.aim?.ready),
        hasAimControl: Boolean(current.slots.aim?.hasAimControl),
        activePose: current.activePose,
      });
    } else {
      stopSpine('战斗动态渲染中断，请重试');
    }
  } else if (data.type === 'playing') {
    matchedSlot.ready = true;
    matchedSlot.animations = Array.isArray(data.animations) ? data.animations : [];
    matchedSlot.actionTrack = pickAction(matchedSlot.pose, matchedSlot.animations);
    matchedSlot.idleTrack = data.animation || null;
    matchedSlot.toAimTrack = findTrackName(matchedSlot.animations, 'to_aim');
    matchedSlot.toCoverTrack = findTrackName(matchedSlot.animations, 'to_cover');
    const durations = data.durations && typeof data.durations === 'object' ? data.durations : {};
    if (matchedSlot.toAimTrack && durations[matchedSlot.toAimTrack.toLowerCase()] > 0) {
      matchedSlot.toAimMs = Math.round(durations[matchedSlot.toAimTrack.toLowerCase()] * 1000);
    }
    if (matchedSlot.toCoverTrack && durations[matchedSlot.toCoverTrack.toLowerCase()] > 0) {
      matchedSlot.toCoverMs = Math.round(durations[matchedSlot.toCoverTrack.toLowerCase()] * 1000);
    }
    matchedSlot.hasAimControl = Boolean(data.hasAimControl);
    matchedSlot.bounds = data.bounds || null;
    finalizeCombatIfReady(current);
  } else if (data.type === 'frame') {
    current.capture?.(data.blob);
    current.pending = current.capture = null;
  }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpine(); });
window.addEventListener('pagehide', () => stopSpine());
