const SEGMENTS = 12;
const TAU = Math.PI * 2;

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

  update(dt: number, w: number, h: number, px: number, py: number) {
    this.t += dt;
    this.scale += (this.targetScale - this.scale) * Math.min(1, dt * 1.5);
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

  draw(ctx: CanvasRenderingContext2D, rgb: number[]) {
    const n = SEGMENTS;
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    const amp = this.size * 0.06 * (0.6 + Math.min(1, this.speed / 60));
    let tail = { x: 0, y: 0, nx: 0, ny: 0, tx: 0, ty: 0 };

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
      const x = p.x + nx * sway, y = p.y + ny * sway;
      const width = this.size * 0.11 * (0.45 + 0.55 * Math.sin(Math.PI * Math.pow(t, 0.55))) * (1 - t * 0.75);
      left.push([x + nx * width, y + ny * width]);
      right.push([x - nx * width, y - ny * width]);
      if (i === n - 1) tail = { x, y, nx, ny, tx, ty };
    }

    const alpha = (0.25 + this.depth * 0.4) * this.opacity;
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();

    // Tail fin
    const fin = this.size * 0.2;
    const flap = Math.sin(this.phase - n * 0.55) * 0.35;
    const bx = tail.x - tail.tx * fin, by = tail.y - tail.ty * fin;
    ctx.fillStyle = `rgba(${rgb},${alpha * 0.6})`;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.quadraticCurveTo(bx + tail.nx * fin * (0.7 + flap), by + tail.ny * fin * (0.7 + flap), bx + tail.nx * fin * 0.8, by + tail.ny * fin * 0.8);
    ctx.lineTo(bx - tail.nx * fin * 0.1, by - tail.ny * fin * 0.1);
    ctx.lineTo(bx - tail.nx * fin * 0.8, by - tail.ny * fin * 0.8);
    ctx.quadraticCurveTo(bx - tail.nx * fin * (0.7 - flap), by - tail.ny * fin * (0.7 - flap), tail.x, tail.y);
    ctx.fill();

    // Pectoral fins
    const k = 3;
    const p = this.spine[k], q = this.spine[k + 1];
    const a = Math.atan2(p.y - q.y, p.x - q.x);
    const beat = 0.6 + Math.sin(this.phase * 0.7) * 0.25;
    ctx.fillStyle = `rgba(${rgb},${alpha * 0.45})`;
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.ellipse(
        (left[k][0] + right[k][0]) / 2 + Math.cos(a + side * 1.9) * this.size * 0.1,
        (left[k][1] + right[k][1]) / 2 + Math.sin(a + side * 1.9) * this.size * 0.1,
        this.size * 0.09, this.size * 0.03, a + side * beat * 2.2, 0, TAU,
      );
      ctx.fill();
    }
  }
}

export function createFish(w: number, h: number, depth = Math.random(), size = 38 + depth * 40): Fish {
  return new Fish(w * (0.2 + Math.random() * 0.6), h * (0.2 + Math.random() * 0.6), size, depth);
}
