import { useLayoutEffect, useRef, type RefObject } from 'react';
import Matter from 'matter-js';
import type { Bucket } from '../domain/tasks';

const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = Matter;

const STEP = 1000 / 60;
const GROUND_GAP = 16; // the pile rests a little above the bottom edge
// Matter.js has no continuous collision detection: a card falling faster than its own
// height per step can pass straight through another. Cap the speed below that.
const MAX_SPEED = 14;

// Collision categories. Every card always collides with every other card and the
// world. Each tray has two sets of bodies: an open-top box (TRAY) that holds its own
// cards, and a solid block (BLOCK) the size of the frame that keeps every other
// card out, so nothing can wander in and lift the tray's cards out. A held card
// ignores both so it can be lifted out of or dropped into any tray.
// `group: 0` must always be set: Matter treats two filters with equal non-zero
// (including undefined) groups as "never collide".
const WORLD = 0x1;
const CARD = 0x2;
const TRAY: Record<'today' | 'later', number> = { today: 0x10, later: 0x20 };
const BLOCK: Record<'today' | 'later', number> = { today: 0x40, later: 0x80 };
const filterFor = (bucket: Bucket) => ({
  group: 0,
  category: CARD,
  mask: WORLD | CARD | (bucket === 'today' ? TRAY.today | BLOCK.later
    : bucket === 'later' ? TRAY.later | BLOCK.today
    : BLOCK.today | BLOCK.later),
});
const heldFilter = () => ({ group: 0, category: CARD, mask: WORLD | CARD });

export interface PileItem { id: string; bucket: Bucket }
export type Zones = Record<'today' | 'later', RefObject<HTMLElement>>;

interface Entry { body: Matter.Body; el: HTMLElement; w: number; h: number; bucket: Bucket }
interface Sim {
  engine: Matter.Engine;
  box: HTMLElement;
  bodies: Map<string, Entry>;
  statics: Matter.Body[];
  trays: Record<'today' | 'later', DOMRect | null>;
  /** Container width and floor line as of the last build; 0 before the first. */
  width: number;
  floor: number;
  /** Re-reads the tray frames and carries their cards along. */
  rebuild: () => void;
}

/** Where a card sits relative to what holds it: a fraction across, and pixels up from the bottom. */
interface Anchor { across: number; up: number }

/**
 * Task cards are DOM elements driven by Matter.js bodies. Unsorted cards pile up
 * on the floor; TODAY / LATER are open trays that hold their own cards. Dropping a
 * grabbed card over a tray sorts it; dropping it anywhere else unsorts it.
 * The simulation only exists while the task screen is open.
 */
export function usePhysicsPile(
  container: RefObject<HTMLElement>,
  items: PileItem[],
  active: boolean,
  zones: Zones,
  onDrop: (id: string, bucket: Bucket) => void,
  /** Changes whenever a tray has been moved on screen. */
  trayLayout: string,
) {
  const sim = useRef<Sim | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const key = items.map((i) => `${i.id}:${i.bucket}`).join('|');

  // World lifetime. Declared first so it exists before the sync effect below runs.
  useLayoutEffect(() => {
    const box = container.current;
    if (!active || !box) return;
    const engine = Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.1;
    const s: Sim = {
      engine, box, bodies: new Map(), statics: [], trays: { today: null, later: null }, width: 0, floor: 0, rebuild: () => {},
    };
    sim.current = s;

    // Rebuilt whenever the container resizes or a tray is moved. The trays and floor move with the layout,
    // so every card is carried along to the same spot in whatever holds it; otherwise
    // the new walls would leave sorted cards outside their tray.
    const buildStatics = () => {
      const w = box.clientWidth, h = box.clientHeight, t = 200;
      // Only a resize moves the floor, so only then do unsorted cards need carrying.
      // When just a tray is dragged, they stay put and the moving tray pushes them aside.
      const resized = s.width > 0 && (w !== s.width || h - GROUND_GAP !== s.floor);
      const anchors = new Map<string, Anchor>();
      if (s.width > 0) {
        for (const [id, e] of s.bodies) if (resized || e.bucket !== 'inbox') anchors.set(id, anchorOf(s, e));
      }

      Composite.remove(engine.world, s.statics);
      s.width = w;
      s.floor = h - GROUND_GAP;
      const world = { isStatic: true, friction: 0.8, collisionFilter: { group: 0, category: WORLD, mask: 0xffff } };
      s.statics = [
        Bodies.rectangle(w / 2, h - GROUND_GAP + t / 2, w + t * 2, t, world),
        Bodies.rectangle(-t / 2, h / 2 - h, t, h * 4, world),
        Bodies.rectangle(w + t / 2, h / 2 - h, t, h * 4, world),
      ];
      const origin = box.getBoundingClientRect();
      for (const name of ['today', 'later'] as const) {
        const el = zones[name].current;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const rect = new DOMRect(r.left - origin.left, r.top - origin.top, r.width, r.height);
        s.trays[name] = rect;
        // An open-top box: floor and two side walls just outside the visible frame.
        // The walls reach well above the frame so a full tray stacks upward instead of
        // spilling onto the floor, where its cards would overlap the unsorted pile.
        const tray = { isStatic: true, friction: 0.8, collisionFilter: { group: 0, category: TRAY[name], mask: CARD } };
        const th = 20, wallH = rect.height * 4;
        const block = { isStatic: true, friction: 0.8, collisionFilter: { group: 0, category: BLOCK[name], mask: CARD } };
        s.statics.push(
          Bodies.rectangle(rect.x + rect.width / 2, rect.bottom + th / 2, rect.width + th * 2, th, tray),
          Bodies.rectangle(rect.x - th / 2, rect.bottom - wallH / 2, th, wallH, tray),
          Bodies.rectangle(rect.right + th / 2, rect.bottom - wallH / 2, th, wallH, tray),
          Bodies.rectangle(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width, rect.height, block),
        );
      }
      Composite.add(engine.world, s.statics);
      for (const [id, entry] of s.bodies) {
        fitWidth(s, entry);
        const cw = entry.el.offsetWidth, ch = entry.el.offsetHeight;
        if (Math.abs(cw - entry.w) > 1 || Math.abs(ch - entry.h) > 1) replaceBody(s, id, cw, ch);
        const anchor = anchors.get(id);
        if (anchor) placeAt(s, entry, anchor);
      }
      wakeAll(s);
    };
    s.rebuild = buildStatics;
    buildStatics();
    const ro = new ResizeObserver(buildStatics);
    ro.observe(box);

    // A tray's drop area is its frame plus everything stacked in it, so setting a card
    // on top of a tall stack sorts it there too instead of letting it fall through.
    const trayAt = (p: { x: number; y: number }, except?: string): 'today' | 'later' | null => {
      for (const name of ['today', 'later'] as const) {
        const r = s.trays[name];
        if (!r || p.x < r.left || p.x > r.right || p.y > r.bottom) continue;
        let top = r.top;
        for (const [id, b] of s.bodies) {
          if (id !== except && b.bucket === name) top = Math.min(top, b.body.bounds.min.y);
        }
        if (p.y >= top - 40) return name;
      }
      return null;
    };
    let lit: 'today' | 'later' | null = null;
    const highlight = (name: 'today' | 'later' | null) => {
      if (name === lit) return;
      lit = name;
      for (const n of ['today', 'later'] as const) zones[n].current?.classList.toggle('over', n === name);
    };

    // Grabbing a card pins it to the pointer with a springy constraint, so it
    // moves exactly under the finger.
    let grab: { constraint: Matter.Constraint; pointerId: number; id: string } | null = null;
    const local = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (grab || target.closest('button, input, textarea, .editing')) return;
      const id = target.closest<HTMLElement>('[data-pile-id]')?.dataset.pileId;
      const entry = id && s.bodies.get(id);
      if (!id || !entry) return;
      const p = local(e);
      const constraint = Constraint.create({
        pointA: p,
        bodyB: entry.body,
        pointB: { x: p.x - entry.body.position.x, y: p.y - entry.body.position.y },
        stiffness: 0.2,
        damping: 0.1,
        length: 0,
      });
      Composite.add(engine.world, constraint);
      entry.body.collisionFilter = heldFilter();
      wakeAll(s);
      grab = { constraint, pointerId: e.pointerId, id };
      try { target.setPointerCapture(e.pointerId); } catch { /* pointer already gone; window listeners still track it */ }
    };
    const onMove = (e: PointerEvent) => {
      if (!grab || e.pointerId !== grab.pointerId) return;
      grab.constraint.pointA = local(e);
      // Matter only wakes sleepers it collides with, so cards that were resting on the
      // grabbed one would otherwise hang in mid-air once it is pulled out from under them.
      wakeAll(s);
      highlight(trayAt(grab.constraint.pointA, grab.id));
    };
    const onUp = (e: PointerEvent) => {
      if (!grab || e.pointerId !== grab.pointerId) return;
      Composite.remove(engine.world, grab.constraint);
      const entry = s.bodies.get(grab.id);
      const bucket: Bucket = trayAt(local(e), grab.id) ?? 'inbox';
      if (entry) {
        entry.bucket = bucket;
        applyBucket(entry.body, bucket);
        fitWidth(s, entry);
      }
      wakeAll(s);
      highlight(null);
      drop.current(grab.id, bucket);
      grab = null;
    };
    box.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    let raf = 0, last = performance.now(), acc = 0, frame = 0;
    const tick = (now: number) => {
      acc += Math.min(now - last, 100);
      last = now;
      while (acc >= STEP) {
        const held = grab?.constraint.bodyB;
        for (const { body, bucket } of s.bodies.values()) {
          if (body.isSleeping) continue;
          if (body === held) continue; // the held card follows the pointer freely
          // In TODAY, cards ease back to upright so titles stay readable. Elsewhere they tumble freely.
          if (bucket === 'today') settleUpright(body);
          if (body.speed > MAX_SPEED) {
            const k = MAX_SPEED / body.speed;
            Body.setVelocity(body, { x: body.velocity.x * k, y: body.velocity.y * k });
          }
        }
        Engine.update(engine, STEP);
        acc -= STEP;
      }
      // Cards change size when edited; swap in a body of the new size every so often.
      if (++frame % 20 === 0) for (const [id, b] of s.bodies) {
        const w = b.el.offsetWidth, h = b.el.offsetHeight;
        if (Math.abs(w - b.w) > 1 || Math.abs(h - b.h) > 1) replaceBody(s, id, w, h);
      }
      for (const b of s.bodies.values()) if (!b.body.isSleeping) place(b);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      box.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      highlight(null);
      Composite.clear(engine.world, false);
      Engine.clear(engine);
      sim.current = null;
    };
  }, [container, active, zones]);

  // Add bodies for new cards, drop bodies for removed ones, follow bucket changes.
  useLayoutEffect(() => {
    const s = sim.current;
    if (!s) return;
    const present = new Map(items.map((i) => [i.id, i.bucket]));
    let changed = false;
    for (const [id, b] of s.bodies) {
      const bucket = present.get(id);
      if (bucket === undefined) {
        Composite.remove(s.engine.world, b.body);
        s.bodies.delete(id);
        changed = true;
      } else if (bucket !== b.bucket) {
        // Changed elsewhere (e.g. the 4 a.m. reset or undo): let it fall where it now belongs.
        b.bucket = bucket;
        applyBucket(b.body, bucket);
        fitWidth(s, b);
        changed = true;
      }
    }
    if (changed) wakeAll(s);

    const width = s.box.clientWidth;
    let stagger = 0;
    for (const { id, bucket } of items) {
      if (s.bodies.has(id)) continue;
      const el = s.box.querySelector<HTMLElement>(`[data-pile-id="${CSS.escape(id)}"]`);
      if (!el) continue;
      const tray = bucket === 'inbox' ? null : s.trays[bucket];
      el.style.maxWidth = tray ? `${tray.width - 12}px` : '';
      const w = el.offsetWidth, h = el.offsetHeight;
      // Sorted cards drop in above their tray; unsorted ones near the middle (±6% of the width).
      const x = tray
        ? tray.left + w / 2 + 8 + Math.random() * Math.max(0, tray.width - w - 16)
        : width / 2 + (Math.random() * 2 - 1) * width * 0.06;
      const y = -h - stagger++ * 70;
      const body = makeBody(x, y, w, h, (Math.random() - 0.5) * 0.25, bucket);
      Composite.add(s.engine.world, body);
      const entry = { body, el, w, h, bucket };
      s.bodies.set(id, entry);
      place(entry);
    }
  }, [key, active]);

  // A tray was dragged to a new spot: its frame is already in place, so carry its cards there.
  useLayoutEffect(() => { sim.current?.rebuild(); }, [trayLayout]);
}

function makeBody(x: number, y: number, w: number, h: number, angle: number, bucket: Bucket) {
  const body = Bodies.rectangle(x, y, w, h, {
    angle,
    chamfer: { radius: 8 },
    friction: 0.6,
    frictionStatic: 1,
    frictionAir: 0.015,
    restitution: 0.12,
    density: 0.002,
  });
  body.plugin.baseInertia = body.inertia;
  applyBucket(body, bucket);
  return body;
}

/**
 * A buoyancy-like pull toward upright. The angle is wrapped first: a card that
 * tumbled outside may have turned several times, and pulling against the raw
 * angle would spin it back through every one of those turns. Fast spins are
 * braked hard and the pull itself is capped, so it rights itself calmly.
 */
function settleUpright(body: Matter.Body) {
  const tilt = Math.atan2(Math.sin(body.angle), Math.cos(body.angle)); // (-π, π]
  if (tilt !== body.angle) Body.setAngle(body, tilt);
  let spin = body.angularVelocity;
  spin *= Math.abs(spin) > 0.05 ? 0.8 : 0.92;
  spin -= Math.max(-0.006, Math.min(0.006, tilt * 0.004));
  if (Math.abs(tilt) > 0.005 || Math.abs(spin) > 0.0005) Body.setAngularVelocity(body, spin);
}

/** Collision rules and how readily the card rotates both follow its bucket. */
function applyBucket(body: Matter.Body, bucket: Bucket) {
  body.collisionFilter = filterFor(bucket);
  // In TODAY, heavier rotational inertia keeps cards from ending up on edge or upside down.
  Body.setInertia(body, body.plugin.baseInertia * (bucket === 'today' ? 8 : 1));
}

function replaceBody(s: Sim, id: string, w: number, h: number) {
  const old = s.bodies.get(id)!;
  const body = makeBody(old.body.position.x, old.body.position.y - (h - old.h) / 2, w, h, old.body.angle, old.bucket);
  Composite.remove(s.engine.world, old.body);
  Composite.add(s.engine.world, body);
  // Mutate in place: event handlers may hold this entry.
  Object.assign(old, { body, w, h });
  wakeAll(s);
}

/** The span a card lives in: its tray, or the whole floor for unsorted cards. */
function holder(s: Sim, bucket: Bucket) {
  const tray = bucket === 'inbox' ? null : s.trays[bucket];
  return tray ? { left: tray.left, width: tray.width, bottom: tray.bottom } : { left: 0, width: s.width, bottom: s.floor };
}

function anchorOf(s: Sim, e: Entry): Anchor {
  const hold = holder(s, e.bucket);
  return { across: (e.body.position.x - hold.left) / hold.width, up: hold.bottom - e.body.position.y };
}

/** Puts a card back at its anchor in the current layout, always inside its holder and above its floor. */
function placeAt(s: Sim, e: Entry, a: Anchor) {
  const hold = holder(s, e.bucket);
  const half = e.w / 2 + 2;
  let x = hold.left + a.across * hold.width;
  x = hold.width > half * 2 ? Math.min(hold.left + hold.width - half, Math.max(hold.left + half, x)) : hold.left + hold.width / 2;
  let y = Math.min(hold.bottom - a.up, hold.bottom - e.h / 2);
  // An unsorted card that would land inside a tray's block goes on top of it instead.
  // (Cards below or beside the tray are left alone.)
  if (e.bucket === 'inbox') {
    for (const tray of [s.trays.today, s.trays.later]) {
      if (tray && x + e.w / 2 > tray.left && x - e.w / 2 < tray.right
        && y + e.h / 2 > tray.top && y - e.h / 2 < tray.bottom) {
        y = Math.min(y, tray.top - e.h / 2 - 2);
      }
    }
  }
  Body.setPosition(e.body, { x, y });
  Body.setVelocity(e.body, { x: 0, y: 0 });
  Body.setAngularVelocity(e.body, 0);
  place(e);
}

function wakeAll(s: Sim) {
  for (const { body } of s.bodies.values()) Sleeping.set(body, false);
}

/** A sorted card is never wider than its tray, so it can't hang over the edge and fall out. */
function fitWidth(s: Sim, entry: Entry) {
  const tray = entry.bucket === 'inbox' ? null : s.trays[entry.bucket];
  entry.el.style.maxWidth = tray ? `${tray.width - 12}px` : '';
  // The size check in the tick loop swaps in a body of the new size.
}

function place({ body, el, w, h }: Entry) {
  el.style.transform = `translate(${body.position.x - w / 2}px, ${body.position.y - h / 2}px) rotate(${body.angle}rad)`;
}
