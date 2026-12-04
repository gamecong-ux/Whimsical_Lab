// 散らす: a heap of little flakes. Sweep through it and they scatter, spinning, then drift to rest.
// Tap 「寄せる」 to pile them up again.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, drawBlock, rand } from '../engine/lib';

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  size: number;
  tone: number;
}

const COUNT = 260;
const FRICTION = 2.4;

export const chirasu: ToyDef = {
  hint: 'なぞって散らす',
  create(c) {
    const area = () => ({ x0: c.w * 0.05, x1: c.w * 0.95, y0: c.h * 0.3, y1: c.h * 0.8 });
    const flakes: Flake[] = [];
    const pile = () => {
      flakes.length = 0;
      for (let i = 0; i < COUNT; i++) {
        const r = Math.sqrt(Math.random()) * c.s * 0.12;
        const a = rand(0, TAU);
        flakes.push({ x: c.w / 2 + Math.cos(a) * r, y: c.h * 0.56 + Math.sin(a) * r * 0.8, vx: 0, vy: 0, a: rand(0, TAU), va: 0, size: c.s * rand(0.012, 0.022), tone: Math.random() });
      }
    };
    pile();
    let gather = 0; // >0 while flakes are being pulled back into a heap
    const btn = () => ({ x: c.w - 96 - 12, y: c.h * 0.8 - 48, w: 96, h: 44 });

    return {
      down(p) {
        const b = btn();
        if (p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) {
          gather = 1.2;
          c.sound.noise({ freq: 700, to: 300, dur: 0.5, vol: 0.06, type: 'lowpass', attack: 0.05 });
          return;
        }
      },
      update(dt, p) {
        const A = area();
        if (p.down && gather <= 0) {
          // flakes near the swept line get kicked along it, with a little spread
          const reach = c.s * 0.07;
          const sp = Math.hypot(p.vx, p.vy);
          let hits = 0;
          if (sp > c.s * 0.2) {
            for (const f of flakes) {
              const dx = f.x - p.x;
              const dy = f.y - p.y;
              const d = Math.hypot(dx, dy);
              if (d > reach) continue;
              const k = 1 - d / reach;
              f.vx += (p.vx * 0.9 + (dx / (d || 1)) * sp * 0.3) * k * rand(0.5, 1.1);
              f.vy += (p.vy * 0.9 + (dy / (d || 1)) * sp * 0.3) * k * rand(0.5, 1.1);
              f.va += rand(-1, 1) * sp * 0.02 * k;
              hits++;
            }
          }
          if (hits > 2 && c.sound.throttle('chirasu', 80)) c.sound.noise({ freq: 2000 + Math.random() * 1500, q: 0.8, dur: 0.12, vol: Math.min(0.08, hits * 0.004), type: 'bandpass', attack: 0.01 });
        }
        if (gather > 0) {
          gather -= dt;
          for (const f of flakes) {
            f.vx += (c.w / 2 - f.x) * 6 * dt + rand(-1, 1) * c.s * 0.05;
            f.vy += (c.h * 0.56 - f.y) * 6 * dt + rand(-1, 1) * c.s * 0.05;
          }
        }
        const fr = Math.exp(-FRICTION * dt);
        for (const f of flakes) {
          f.vx *= fr;
          f.vy *= fr;
          f.va *= Math.exp(-1.5 * dt);
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.a += f.va * dt;
          if (f.x < A.x0) { f.x = A.x0; f.vx = Math.abs(f.vx) * 0.4; }
          if (f.x > A.x1) { f.x = A.x1; f.vx = -Math.abs(f.vx) * 0.4; }
          if (f.y < A.y0) { f.y = A.y0; f.vy = Math.abs(f.vy) * 0.4; }
          if (f.y > A.y1) { f.y = A.y1; f.vy = -Math.abs(f.vy) * 0.4; }
        }
      },
      draw(g) {
        for (const f of flakes) {
          g.save();
          g.translate(f.x, f.y);
          g.rotate(f.a);
          // tumbling: the flake looks thinner when it spins
          const flat = clamp(0.35 + 0.65 * Math.abs(Math.cos(f.a * 1.7)), 0.2, 1);
          const v = Math.round(110 + f.tone * 140);
          g.fillStyle = '#141416';
          g.fillRect(-f.size / 2 - 1, (-f.size * flat) / 2 - 1, f.size + 2, f.size * flat + 2);
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.fillRect(-f.size / 2, (-f.size * flat) / 2, f.size, f.size * flat);
          g.restore();
        }
        const b = btn();
        drawBlock(g, b.x, b.y, b.w, b.h, 'dark');
        g.fillStyle = '#e8e8e4';
        g.font = '600 16px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('寄せる', b.x + b.w / 2, b.y + b.h / 2 + 1);
      },
    };
  },
};
