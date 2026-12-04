// 伸ばす: grab the soft blob and pull; it stretches, and snaps back with a wobble.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, dist, glow, rgba } from '../engine/lib';

const N = 32;

export const nobasu: ToyDef = {
  hint: 'つかんで伸ばす',
  create(c) {
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.56;
    const R = () => c.s * 0.15;
    const pts = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * TAU;
      return { x: cx() + Math.cos(a) * R(), y: cy() + Math.sin(a) * R(), vx: 0, vy: 0 };
    });
    let grab = -1;
    let ox = 0;
    let oy = 0;
    let gx = 0;
    let gy = 0;
    let stretch = 0;

    return {
      down(p) {
        if (dist(p.x, p.y, cx(), cy()) > R() * 1.6) return;
        // Grab the edge point in the direction of the press.
        const a = Math.atan2(p.y - cy(), p.x - cx());
        grab = ((Math.round((a / TAU) * N) % N) + N) % N;
        ox = pts[grab].x - p.x;
        oy = pts[grab].y - p.y;
        gx = p.x + ox;
        gy = p.y + oy;
        c.sound.tone({ freq: 180, to: 240, dur: 0.08, vol: 0.06, type: 'triangle' });
      },
      move(p) {
        if (grab < 0) return;
        let x = p.x + ox - cx();
        let y = p.y + oy - cy();
        const l = Math.hypot(x, y);
        const max = R() * 3.6;
        if (l > max) {
          x *= max / l;
          y *= max / l;
        }
        gx = cx() + x;
        gy = cy() + y;
      },
      up() {
        if (grab < 0) return;
        grab = -1;
        const v = clamp(stretch, 0, 1);
        c.sound.tone({ freq: 140 + v * 160, to: 90, dur: 0.35, vol: 0.08 + v * 0.18, type: 'sine' });
        c.sound.tone({ freq: 260 + v * 200, to: 520 + v * 300, dur: 0.12, vol: 0.05 + v * 0.06, type: 'triangle', delay: 0.05 });
      },
      update(dt) {
        const sub = 6;
        const h = dt / sub;
        const r = R();
        for (let s = 0; s < sub; s++) {
          for (let i = 0; i < N; i++) {
            const q = pts[i];
            if (i === grab) {
              q.vx = (gx - q.x) / h;
              q.vy = (gy - q.y) / h;
              q.x = gx;
              q.y = gy;
              continue;
            }
            const a = (i / N) * TAU;
            const rx = cx() + Math.cos(a) * r;
            const ry = cy() + Math.sin(a) * r;
            const pr = pts[(i + N - 1) % N];
            const nx = pts[(i + 1) % N];
            const ax = 28 * (rx - q.x) + 420 * ((pr.x + nx.x) / 2 - q.x);
            const ay = 28 * (ry - q.y) + 420 * ((pr.y + nx.y) / 2 - q.y);
            q.vx = (q.vx + ax * h) * Math.exp(-3.2 * h);
            q.vy = (q.vy + ay * h) * Math.exp(-3.2 * h);
            q.x += q.vx * h;
            q.y += q.vy * h;
          }
        }
        const prev = stretch;
        stretch = grab >= 0 ? (dist(gx, gy, cx(), cy()) / r - 1) / 2.6 : 0;
        if (grab >= 0 && Math.abs(stretch - prev) > 0.004 && c.sound.throttle('nobasu-creak', 70)) {
          c.sound.tone({ freq: 110 + clamp(stretch, 0, 1) * 260, dur: 0.09, vol: 0.035, type: 'triangle', attack: 0.02 });
        }
      },
      draw(g) {
        const r = R();
        g.globalCompositeOperation = 'lighter';
        glow(g, cx(), cy(), r * 2.6, COLORS.teal, 0.14 + clamp(stretch, 0, 1) * 0.12);
        if (grab >= 0) glow(g, gx, gy, r * 0.8, COLORS.text, 0.15);
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        const mid = (i: number) => {
          const a = pts[i % N];
          const b = pts[(i + 1) % N];
          return [(a.x + b.x) / 2, (a.y + b.y) / 2];
        };
        const [sx, sy] = mid(N - 1);
        g.moveTo(sx, sy);
        for (let i = 0; i < N; i++) {
          const [mx, my] = mid(i);
          g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        g.closePath();
        const fill = g.createRadialGradient(cx() - r * 0.35, cy() - r * 0.4, r * 0.1, cx(), cy(), r * 2);
        fill.addColorStop(0, '#f8f8f4');
        fill.addColorStop(0.35, rgba(COLORS.teal, 0.9));
        fill.addColorStop(1, rgba('#4e4e51', 0.9));
        g.fillStyle = fill;
        g.fill();
        g.strokeStyle = rgba('#f8f8f4', 0.5);
        g.lineWidth = 1.5;
        g.stroke();
      },
    };
  },
};
