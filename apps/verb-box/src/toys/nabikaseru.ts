// なびかせる: ribbons stream in the wind; swipe through them to send a gust.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, dist, rgba } from '../engine/lib';

interface Pt {
  x: number;
  y: number;
  px: number;
  py: number;
}

const N = 24;

export const nabikaseru: ToyDef = {
  hint: 'なぞってなびかせる',
  create(c) {
    let ribbons: { pts: Pt[]; color: string; ay: number; ph: number }[] = [];
    const poleX = () => c.w * (c.w > c.h ? 0.18 : 0.1);
    const seg = () => (Math.min(c.w * 0.75, c.s * 1.25)) / N;
    const build = () => {
      ribbons = [];
      const count = 7;
      for (let k = 0; k < count; k++) {
        const ay = c.h * 0.3 + (c.h * 0.36 * k) / (count - 1);
        const pts: Pt[] = [];
        for (let i = 0; i < N; i++) {
          const x = poleX() + i * seg();
          pts.push({ x, y: ay, px: x, py: ay });
        }
        ribbons.push({ pts, color: PALETTE[k % PALETTE.length], ay, ph: k * 0.9 });
      }
    };
    build();

    return {
      resize() {
        build();
      },
      update(dt, p, c2) {
        const active = p.down || p.kind === 'mouse';
        const speed = Math.hypot(p.vx, p.vy);
        const R = c.s * 0.2;
        const sub = 2;
        const h = dt / sub;
        let gust = 0;
        for (let s = 0; s < sub; s++) {
          for (const rb of ribbons) {
            const pts = rb.pts;
            for (let i = 1; i < N; i++) {
              const q = pts[i];
              const t = c2.t;
              const wind = c.s * (2.6 + 1.2 * Math.sin(t * 0.8 + i * 0.18 + rb.ph) + 0.6 * Math.sin(t * 2.3 + i * 0.5));
              const lift = c.s * 0.9 * Math.sin(t * 1.7 + i * 0.35 + rb.ph);
              const ax = wind;
              const ay = c.s * 0.5 + lift;
              const vx = (q.x - q.px) * 0.97;
              const vy = (q.y - q.py) * 0.97;
              q.px = q.x;
              q.py = q.y;
              q.x += vx + ax * h * h;
              q.y += vy + ay * h * h;
              if (active && speed > 10) {
                const d = dist(q.x, q.y, p.x, p.y);
                if (d < R) {
                  const f = (1 - d / R) * 0.3;
                  const cap = c.s * 6;
                  q.px -= Math.max(-cap, Math.min(cap, p.vx)) * h * f;
                  q.py -= Math.max(-cap, Math.min(cap, p.vy)) * h * f;
                  gust = Math.max(gust, f * speed);
                }
              }
            }
            pts[0].x = pts[0].px = poleX();
            pts[0].y = pts[0].py = rb.ay;
            const L = seg();
            for (let it = 0; it < 6; it++) {
              // Soft bending: keep every other point roughly apart so the ribbon curves instead of kinking.
              for (let i = 0; i + 2 < N; i++) {
                const a = pts[i];
                const b = pts[i + 2];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy) || 0.001;
                const min = L * 1.6;
                if (d >= min) continue;
                const k = ((min - d) / d) * 0.25;
                if (i > 0) {
                  a.x -= dx * k;
                  a.y -= dy * k;
                }
                b.x += dx * k;
                b.y += dy * k;
              }
              for (let i = 0; i + 1 < N; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy) || 0.001;
                const diff = (d - L) / d;
                if (i === 0) {
                  b.x -= dx * diff;
                  b.y -= dy * diff;
                } else {
                  a.x += dx * diff * 0.5;
                  a.y += dy * diff * 0.5;
                  b.x -= dx * diff * 0.5;
                  b.y -= dy * diff * 0.5;
                }
              }
            }
          }
        }
        if (gust > c.s * 0.6 && c.sound.throttle('nabiku', 150)) {
          const v = Math.min(1, gust / (c.s * 4));
          c.sound.noise({ freq: 500 + v * 900, to: 300, q: 0.8, dur: 0.35, vol: 0.06 + v * 0.12, attack: 0.04 });
        }
      },
      draw(g) {
        g.fillStyle = rgba(COLORS.text, 0.5);
        g.fillRect(poleX() - 1.5, c.h * 0.22, 3, c.h * 0.56);
        g.globalCompositeOperation = 'lighter';
        for (const rb of ribbons) {
          const pts = rb.pts;
          const left: [number, number][] = [];
          const right: [number, number][] = [];
          for (let i = 0; i < N; i++) {
            const a = pts[Math.max(0, i - 1)];
            const b = pts[Math.min(N - 1, i + 1)];
            let nx = -(b.y - a.y);
            let ny = b.x - a.x;
            const l = Math.hypot(nx, ny) || 1;
            nx /= l;
            ny /= l;
            const w = c.s * 0.02 * (1 - (i / N) * 0.75);
            left.push([pts[i].x + nx * w, pts[i].y + ny * w]);
            right.push([pts[i].x - nx * w, pts[i].y - ny * w]);
          }
          const lg = g.createLinearGradient(pts[0].x, 0, pts[N - 1].x, 0);
          lg.addColorStop(0, rgba(rb.color, 0.55));
          lg.addColorStop(1, rgba(rb.color, 0.05));
          g.fillStyle = lg;
          g.beginPath();
          g.moveTo(left[0][0], left[0][1]);
          for (const [x, y] of left) g.lineTo(x, y);
          for (let i = N - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
          g.closePath();
          g.fill();
          g.strokeStyle = rgba(rb.color, 0.5);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].y);
          for (const q of pts) g.lineTo(q.x, q.y);
          g.stroke();
        }
      },
    };
  },
};
