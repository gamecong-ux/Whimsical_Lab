// The play screen: one full-screen canvas running one toy, plus a few buttons on top.
import type { Ctx, Pointer, Toy, ToyDef } from './engine/types';
import { Sound } from './engine/sound';
import { clamp, damp, lerp } from './engine/lib';
import type { Verb } from './data/verbs';

export const sound = new Sound();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface PlayNav {
  prev: Verb;
  next: Verb;
}

const WHEEL_STEP = 60; // how much scrolling (px) moves to the next toy
const WHEEL_COOLDOWN_MS = 450; // pause after a switch
const WHEEL_IDLE_MS = 250; // scrolling stopped this long: start counting again
// Kept outside the play screen, because each switch builds a new one and the pause must carry over.
let wheelAcc = 0;
let wheelLast = 0;
let wheelLock = 0;

export function showPlay(root: HTMLElement, verb: Verb, def: ToyDef, nav: PlayNav): () => void {
  root.replaceChildren();
  const stage = el('div', 'stage');
  const canvas = el('canvas', 'stage-canvas');

  const top = el('div', 'stage-top');
  const back = el('a', 'btn-block nav', '← 一覧');
  back.href = '#/';
  const tools = el('div', 'stage-tools');
  const muteBtn = el('button', 'btn-block');
  const resetBtn = el('button', 'btn-block', 'やり直す');
  const syncMute = () => {
    muteBtn.textContent = sound.muted ? '音 OFF' : '音 ON';
    muteBtn.setAttribute('aria-pressed', String(!sound.muted));
  };
  syncMute();
  tools.append(muteBtn, resetBtn);
  top.append(back, tools);

  const title = el('div', 'stage-title block');
  title.append(el('span', 'label-bar', `${verb.major}・${verb.minor}`), el('h1', 'stage-verb', verb.label));

  const bottom = el('div', 'stage-bottom');
  const prev = el('a', 'btn-block nav', `‹ ${nav.prev.label}`);
  prev.href = `#/${encodeURIComponent(nav.prev.id)}`;
  const next = el('a', 'btn-block nav', `${nav.next.label} ›`);
  next.href = `#/${encodeURIComponent(nav.next.id)}`;
  bottom.append(prev, el('p', 'stage-hint block', def.hint), next);

  stage.append(canvas, title, top, bottom);
  root.append(stage);

  const g = canvas.getContext('2d')!;
  const ctx: Ctx = { w: 1, h: 1, s: 1, dpr: 1, t: 0, sound };
  const pointer: Pointer = { x: 0, y: 0, vx: 0, vy: 0, down: false, kind: 'mouse' };

  const measure = () => {
    const r = stage.getBoundingClientRect();
    ctx.w = Math.max(1, r.width);
    ctx.h = Math.max(1, r.height);
    ctx.s = Math.min(ctx.w, ctx.h);
    ctx.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(ctx.w * ctx.dpr);
    canvas.height = Math.round(ctx.h * ctx.dpr);
  };
  measure();
  pointer.x = ctx.w / 2;
  pointer.y = ctx.h / 2;

  let toy: Toy = def.create(ctx);
  const reset = () => {
    ctx.t = 0;
    toy = def.create(ctx);
  };

  // ---- pointer: only the first finger counts, so every toy is a one-finger toy ----
  let active: number | null = null;
  let lastT = 0;
  let lastMove = 0;
  const setPos = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const dtm = (e.timeStamp - lastT) / 1000;
    if (dtm > 0.001 && dtm < 0.2) {
      const cap = ctx.s * 14;
      pointer.vx = lerp(pointer.vx, clamp((x - pointer.x) / dtm, -cap, cap), 0.55);
      pointer.vy = lerp(pointer.vy, clamp((y - pointer.y) / dtm, -cap, cap), 0.55);
    }
    pointer.x = x;
    pointer.y = y;
    pointer.kind = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
    lastT = e.timeStamp;
    lastMove = performance.now();
  };
  const onDown = (e: PointerEvent) => {
    if (active !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    active = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture is only a convenience (keeps the drag when the finger leaves the canvas).
    }
    sound.unlock();
    pointer.vx = pointer.vy = 0;
    lastT = e.timeStamp;
    setPos(e);
    pointer.vx = pointer.vy = 0;
    pointer.down = true;
    toy.down?.(pointer, ctx);
  };
  const onMove = (e: PointerEvent) => {
    if (active !== null ? e.pointerId !== active : e.pointerType !== 'mouse') return;
    setPos(e);
    toy.move?.(pointer, ctx);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    setPos(e);
    pointer.down = false;
    toy.up?.(pointer, ctx);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  muteBtn.addEventListener('click', () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    syncMute();
  });
  resetBtn.addEventListener('click', reset);

  // Mouse wheel: down = next toy, up = previous. Small scrolls add up, and after a switch there is a
  // short pause so one flick of a trackpad doesn't skip several toys.
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    e.preventDefault();
    const now = performance.now();
    if (now < wheelLock) return;
    if (now - wheelLast > WHEEL_IDLE_MS) wheelAcc = 0;
    wheelLast = now;
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    if (Math.abs(wheelAcc) < WHEEL_STEP) return;
    const to = wheelAcc > 0 ? nav.next : nav.prev;
    wheelAcc = 0;
    wheelLock = now + WHEEL_COOLDOWN_MS;
    location.hash = `#/${encodeURIComponent(to.id)}`;
  };
  window.addEventListener('wheel', onWheel, { passive: false });

  const ro = new ResizeObserver(() => {
    measure();
    toy.resize?.(ctx);
  });
  ro.observe(stage);

  // ---- loop ----
  let raf = 0;
  let prevT = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(1 / 30, Math.max(0, (now - prevT) / 1000));
    prevT = now;
    ctx.t += dt;
    if (now - lastMove > 60) {
      pointer.vx = damp(pointer.vx, 0, 18, dt);
      pointer.vy = damp(pointer.vy, 0, 18, dt);
    }
    toy.update(dt, pointer, ctx);
    g.setTransform(ctx.dpr, 0, 0, ctx.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, ctx.w, ctx.h);
    g.save();
    toy.draw(g, ctx);
    g.restore();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('wheel', onWheel);
  };
}
