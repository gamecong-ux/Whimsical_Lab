const SEGMENTS = 12;
const TAU = Math.PI * 2;
const PECTORAL = 3; // spine index the pectoral fins hang from
/** Frames of body shape kept, so loose particles can trail where the fish was. */
const HISTORY = 60;

/** One spine point with its sway applied: centre, unit normal and half-width. */
interface Rib { x: number; y: number; nx: number; ny: number; w: number }

/**
 * A grain of the fish, positioned relative to the body so it bends with it.
 * Body grains sit between ribs i and i+1 (at `fr`), `v` across the width (-1..1);
 * fin grains sit inside one pectoral fin's ellipse (`u`, `v`); tail grains (fin 2) sit in the\n * tail fin, `u` from its root (0) to its trailing edge (1), `v` across it (-1..1).
 * `edge` (0 centre .. 1 rim) decides when it comes loose: the rim goes first.
 */
interface Grain {
  fin: 0 | 1 | -1 | 2; i: number; fr: number; u: number; v: number; edge: number;
  dir: number; reach: number; phase: number; lag: number; twinkle: number; size: number; alpha: number;
}

const bodyWidth = (t: number) => 0.11 * (0.45 + 0.55 * Math.sin(Math.PI * Math.pow(t, 0.55))) * (1 - t * 0.75);

function makeGrains(): Grain[] {
  const grains: Grain[] = [];
  const extra = () => ({
    dir: Math.random() * TAU, reach: 0.25 + Math.random() * 0.75, phase: Math.random() * TAU,
    lag: Math.random(), twinkle: 0.8 + Math.random() * 1.6,
  });
  // Body: denser where it is wider.
  while (grains.length < 760) {
    const at = Math.random() * (SEGMENTS - 1), t = at / (SEGMENTS - 1);
    if (Math.random() >= (bodyWidth(t) / 0.11) * 1.6) continue;
    const v = Math.random() * 2 - 1, i = Math.floor(at);
    grains.push({ fin: 0, i, fr: at - i, u: 0, v, edge: Math.abs(v), size: 1.3 + Math.random() * 1.2, alpha: 1, ...extra() });
  }
  for (let j = 0; j < 80; j++) {
    const u = Math.random() * 2 - 1, v = (Math.random() * 2 - 1) * Math.sqrt(1 - u * u);
    grains.push({ fin: j % 2 ? 1 : -1, i: PECTORAL, fr: 0, u, v, edge: 1, size: 1 + Math.random() * 0.8, alpha: 0.5, ...extra() });
  }
  // Tail fin: denser toward its trailing edge, which is wider.
  for (let j = 0; j < 220; j++) {
    grains.push({ fin: 2, i: SEGMENTS - 1, fr: 0, u: Math.sqrt(Math.random()), v: Math.random() * 2 - 1, edge: 1, size: 1.1 + Math.random(), alpha: 0.65, ...extra() });
  }
  return grains;
}

const angleDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/**
 * A fish is a chain of spine points that follow the head, so turns bend the body
 * naturally. Swimming is a wander heading plus wall and pointer avoidance; speed
 * eases toward a target so it accelerates and glides instead of moving linearly.
 */
export class Fish {
  spine: { x: number; y: number }[];
  angle = Math.random() * TAU;
  speed = 20;
  targetSpeed = 25;
  phase = Math.random() * TAU;
  t = Math.random() * 100;
  seedA = Math.random() * 10;
  seedB = Math.random() * 10;
  nextCruise = 2 + Math.random() * 4;
  flee: { angle: number; time: number } | null = null;
  /** Growth multiplier; eases toward `targetScale` over a couple of seconds. */
  scale = 1;
  targetScale = 1;
  /** 0..1, for fading a newborn in and a dead fish out. */
  opacity = 1;
  /** Set when the fish dies: it stops swimming, sinks and fades. */
  dying = false;
  /**
   * 0 = one whole fish, 1 = scattered into drifting grains (days since it was last tapped).
   * Eases toward `targetScatter`: slowly apart, quickly back together.
   */
  scatter = 0;
  targetScatter = 0;
  private readonly grains = makeGrains();
  private history: Rib[][] = [];
  private body: Rib[] = [];

  constructor(x: number, y: number, readonly baseSize: number, readonly depth: number) {
    this.spine = Array.from({ length: SEGMENTS }, (_, i) => ({
      x: x - Math.cos(this.angle) * this.seg * i,
      y: y - Math.sin(this.angle) * this.seg * i,
    }));
  }

  get size() { return this.baseSize * this.scale; }
  get seg() { return this.size / SEGMENTS; }

  startle(x: number, y: number, strength: number) {
    if (this.dying) return;
    const head = this.spine[0];
    const dx = head.x - x, dy = head.y - y;
    const reach = 80 + 140 * strength;
    if (dx * dx + dy * dy > reach * reach) return;
    this.flee = { angle: Math.atan2(dy, dx), time: 0.4 + strength * 0.8 };
    this.targetSpeed = 60 + 110 * strength;
  }

  /** True when (x, y) is on the fish, generously, and more so the further it has scattered. */
  hits(x: number, y: number) {
    return this.body.some((r) => Math.hypot(x - r.x, y - r.y) < r.w + 24 + this.scatter * 90);
  }

  update(dt: number, w: number, h: number, px: number, py: number) {
    this.t += dt;
    this.scale += (this.targetScale - this.scale) * Math.min(1, dt * 1.5);
    this.scatter += (this.targetScatter - this.scatter) * Math.min(1, dt * (this.targetScatter < this.scatter ? 3 : 1.2));
    const head = this.spine[0];

    if (this.dying) {
      // Drift down slowly, tail still, fading away.
      this.speed *= 1 - Math.min(1, dt * 1.5);
      head.y += 18 * dt;
      head.x += Math.cos(this.angle) * this.speed * dt;
      this.opacity = Math.max(0, this.opacity - dt / 3.5);
      this.followSpine();
      return;
    }
    if (this.opacity < 1) this.opacity = Math.min(1, this.opacity + dt / 2);

    // Gentle wander from two slow sine waves.
    let desired = this.angle + (Math.sin(this.t * 0.31 + this.seedA) * 0.7 + Math.sin(this.t * 0.73 + this.seedB) * 0.4) * 0.35;
    let turnRate = 0.9;

    // Keep away from the walls, steering toward the middle.
    const margin = Math.min(120, Math.min(w, h) * 0.18);
    if (head.x < margin || head.x > w - margin || head.y < margin || head.y > h - margin) {
      desired = Math.atan2(h / 2 - head.y, w / 2 - head.x);
      turnRate = 1.6;
    }

    // Keep a little distance from the cursor.
    const dx = head.x - px, dy = head.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 < 110 * 110) {
      desired = Math.atan2(dy, dx);
      turnRate = 2.4;
      this.targetSpeed = Math.max(this.targetSpeed, 55);
    }

    if (this.flee) {
      desired = this.flee.angle;
      turnRate = 4;
      this.flee.time -= dt;
      if (this.flee.time <= 0) this.flee = null;
    }

    this.angle += Math.max(-1, Math.min(1, angleDiff(this.angle, desired))) * turnRate * dt;

    this.nextCruise -= dt;
    if (this.nextCruise <= 0 && !this.flee) {
      this.targetSpeed = 14 + Math.random() * 30;
      this.nextCruise = 3 + Math.random() * 5;
    }
    // Accelerate quickly, decelerate slowly (glide).
    const ease = this.targetSpeed > this.speed ? 3 : 0.6;
    this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * ease);
    if (!this.flee && this.targetSpeed > 45) this.targetSpeed += (30 - this.targetSpeed) * Math.min(1, dt * 0.8);

    this.phase += dt * (2.2 + this.speed * 0.09);

    head.x += Math.cos(this.angle) * this.speed * dt;
    head.y += Math.sin(this.angle) * this.speed * dt;
    head.x = Math.max(-40, Math.min(w + 40, head.x));
    head.y = Math.max(-40, Math.min(h + 40, head.y));

    this.followSpine();
  }

  private followSpine() {
    const seg = this.seg;
    for (let i = 1; i < SEGMENTS; i++) {
      const p = this.spine[i], q = this.spine[i - 1];
      const a = Math.atan2(p.y - q.y, p.x - q.x);
      p.x = q.x + Math.cos(a) * seg;
      p.y = q.y + Math.sin(a) * seg;
    }
  }

  /** The body for this frame: each spine point with the swimming sway applied. */
  private ribs(): Rib[] {
    const n = SEGMENTS;
    const amp = this.size * 0.06 * (0.6 + Math.min(1, this.speed / 60));
    const ribs: Rib[] = [];
    for (let i = 0; i < n; i++) {
      const p = this.spine[i];
      const q = this.spine[Math.max(0, i - 1)], r = this.spine[Math.min(n - 1, i + 1)];
      let tx = q.x - r.x, ty = q.y - r.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx;
      const t = i / (n - 1);
      // Undulation travels toward the tail and grows along the body.
      const sway = Math.sin(this.phase - i * 0.55) * amp * t * t;
      ribs.push({ x: p.x + nx * sway, y: p.y + ny * sway, nx, ny, w: this.size * bodyWidth(t) });
    }
    return ribs;
  }

  /** Centre, angle and tilt of one pectoral fin (side 1 or -1). */
  private finPose(ribs: Rib[], side: number) {
    const p = this.spine[PECTORAL], q = this.spine[PECTORAL + 1], c = ribs[PECTORAL];
    const a = Math.atan2(p.y - q.y, p.x - q.x);
    const beat = 0.6 + Math.sin(this.phase * 0.7) * 0.25;
    return {
      x: c.x + Math.cos(a + side * 1.9) * this.size * 0.1,
      y: c.y + Math.sin(a + side * 1.9) * this.size * 0.1,
      rot: a + side * beat * 2.2,
    };
  }

  /** A point in the tail fin behind the last rib: `along` 0 root .. 1 trailing edge, `side` -1..1. */
  private tailPoint(ribs: Rib[], along: number, side: number) {
    const r = ribs[SEGMENTS - 1], fin = this.size * 0.2;
    const tx = r.ny, ty = -r.nx; // toward the head
    const flap = Math.sin(this.phase - SEGMENTS * 0.55) * 0.35;
    const back = fin * along * (1 - 0.15 * Math.abs(side));
    const across = fin * 0.8 * along * side + fin * flap * along * along;
    return { x: r.x - tx * back + r.nx * across, y: r.y - ty * back + r.ny * across };
  }

  /**
   * Draws the fish as one whole shape that, as `scatter` grows, fades while its grains
   * come loose (rim first), drift outward, trail behind where it swam and shimmer.
   * At 0 only the plain shape is drawn, so a whole fish costs nothing extra.
   */
  draw(ctx: CanvasRenderingContext2D, rgb: number[]) {
    const ribs = this.ribs();
    this.body = ribs;
    const e = this.scatter;
    const alpha = (0.25 + this.depth * 0.4) * this.opacity;

    const whole = Math.max(0, 1 - e * 1.25);
    if (whole > 0.005) {
      ctx.fillStyle = `rgba(${rgb},${alpha * whole})`;
      ctx.beginPath();
      for (let i = 0; i < SEGMENTS; i++) {
        const r = ribs[i];
        ctx[i ? 'lineTo' : 'moveTo'](r.x + r.nx * r.w, r.y + r.ny * r.w);
      }
      for (let i = SEGMENTS - 1; i >= 0; i--) {
        const r = ribs[i];
        ctx.lineTo(r.x - r.nx * r.w, r.y - r.ny * r.w);
      }
      ctx.closePath();
      ctx.fill();
      // Tail fin: two flapping lobes with a shallow notch between them.
      const tip = (side: number) => this.tailPoint(ribs, 1, side), root = ribs[SEGMENTS - 1];
      const curve = (side: number) => this.tailPoint(ribs, 0.75, side * 0.9);
      const notch = this.tailPoint(ribs, 0.85, 0);
      ctx.fillStyle = `rgba(${rgb},${alpha * 0.6 * whole})`;
      ctx.beginPath();
      ctx.moveTo(root.x, root.y);
      const c1 = curve(1), t1 = tip(1), t2 = tip(-1), c2 = curve(-1);
      ctx.quadraticCurveTo(c1.x, c1.y, t1.x, t1.y);
      ctx.lineTo(notch.x, notch.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.quadraticCurveTo(c2.x, c2.y, root.x, root.y);
      ctx.fill();
      ctx.fillStyle = `rgba(${rgb},${alpha * 0.45 * whole})`;
      for (const side of [1, -1]) {
        const f = this.finPose(ribs, side);
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, this.size * 0.09, this.size * 0.03, f.rot, 0, TAU);
        ctx.fill();
      }
    }

    if (e <= 0.004) {
      this.history.length = 0;
      return;
    }
    this.history.unshift(ribs);
    if (this.history.length > HISTORY) this.history.pop();

    const spread = Math.pow(e, 1.4);
    const k = this.size / 96; // distances were tuned on a 96px fish
    const grainAlpha = (0.25 + this.depth * 0.4) / 0.59 * this.opacity * (0.7 - e * 0.3);
    ctx.fillStyle = `rgb(${rgb})`;
    for (const g of this.grains) {
      const loose = Math.min(1, Math.max(0, e * 1.6 - (1 - g.edge) * 0.6));
      if (loose <= 0) continue;
      const s = spread * loose;
      const past = this.history[Math.min(this.history.length - 1, Math.floor(g.lag * s * 55))];
      let x: number, y: number;
      if (g.fin === 0) {
        const a = past[g.i], b = past[g.i + 1], f = g.fr;
        const w = a.w + (b.w - a.w) * f;
        x = a.x + (b.x - a.x) * f + (a.nx + (b.nx - a.nx) * f) * w * g.v;
        y = a.y + (b.y - a.y) * f + (a.ny + (b.ny - a.ny) * f) * w * g.v;
      } else if (g.fin === 2) {
        ({ x, y } = this.tailPoint(past, g.u, g.v));
      } else {
        const p = this.finPose(past, g.fin as 1 | -1), ex = g.u * this.size * 0.09, ey = g.v * this.size * 0.03;
        x = p.x + ex * Math.cos(p.rot) - ey * Math.sin(p.rot);
        y = p.y + ex * Math.sin(p.rot) + ey * Math.cos(p.rot);
      }
      const reach = s * 150 * g.reach * k, jitter = s * 12 * k;
      x += Math.cos(g.dir) * reach + Math.sin(this.t * 0.9 * g.twinkle + g.phase) * jitter;
      y += Math.sin(g.dir) * reach + Math.cos(this.t * 0.7 * g.twinkle + g.phase) * jitter - s * g.lag * 18 * k;
      const shimmer = 1 - 0.15 * e * (1 + Math.sin(this.t * 2.4 * g.twinkle + g.phase * 3)) / 2;
      ctx.globalAlpha = Math.max(0.05, grainAlpha * g.alpha * shimmer * Math.min(1, loose * 2));
      const z = g.size * (1 + e * 0.6) * Math.max(0.6, k);
      ctx.fillRect(x - z / 2, y - z / 2, z, z);
    }
    ctx.globalAlpha = 1;
  }
}

export function createFish(w: number, h: number, depth = Math.random(), size = 38 + depth * 40): Fish {
  return new Fish(w * (0.2 + Math.random() * 0.6), h * (0.2 + Math.random() * 0.6), size, depth);
}
