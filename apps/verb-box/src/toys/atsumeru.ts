// 集める: sweep through the scattered grains like a broom; they slide along and bunch up into a pile.
// The tighter the pile, the brighter it glows, with a chime each time it gets tighter.
import type { ToyDef } from '../engine/types';
import { COLORS, clamp, glow, note, rand, rgba } from '../engine/lib';

interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  v: number; // shade
}

const COUNT = 240;

export const atsumeru: ToyDef = {
  hint: 'なぞって集める',
  create(c) {
    const area = () => ({ x0: c.w * 0.06, y0: c.h * 0.24, x1: c.w * 0.94, y1: c.h * 0.8 });
    const grains: Grain[] = [];
    const scatter = () => {
      const a = area();
      grains.length = 0;
      for (let i = 0; i < COUNT; i++) grains.push({ x: rand(a.x0, a.x1), y: rand(a.y0, a.y1), vx: 0, vy: 0, v: rand(150, 240) });
    };
    scatter();
    let lx = 0;
    let ly = 0;
    let tight = 0; // 0..1: how gathered they are
    let level = 0; // chime level reached
    const R = () => c.s * 0.08;

    return {
      resize() {
        scatter();
        level = 0;
      },
      down(p) {
        lx = p.x;
        ly = p.y;
      },
      update(dt, p) {
        const a = area();
        if (p.down) {
          // The broom: grains near the finger's path get carried along with it.
          const r = R();
          let pushed = 0;
          for (const g of grains) {
            const sx = p.x - lx;
            const sy = p.y - ly;
            const L2 = sx * sx + sy * sy || 1;
            const t = clamp(((g.x - lx) * sx + (g.y - ly) * sy) / L2, 0, 1);
            const d = Math.hypot(g.x - (lx + sx * t), g.y - (ly + sy * t));
            if (d < r) {
              const k = 1 - d / r;
              g.vx += (p.vx - g.vx) * k * 0.5;
              g.vy += (p.vy - g.vy) * k * 0.5;
              pushed++;
            }
          }
          const sp = Math.hypot(p.vx, p.vy) / c.s;
          if (pushed > 3 && sp > 0.2 && c.sound.throttle('atsu-sweep', 80)) {
            c.sound.noise({ freq: 3000 + Math.min(3000, pushed * 30), q: 0.6, dur: 0.1, vol: Math.min(0.08, 0.01 + pushed * 0.001 * sp), type: 'highpass' });
          }
        }
        lx = p.x;
        ly = p.y;
        // Grains slide and stop (friction), and keep a little room between each other so a pile forms.
        const minD = c.s * 0.011;
        for (let i = 0; i < grains.length; i++) {
          const g = grains[i];
          for (let j = i + 1; j < grains.length; j++) {
            const o = grains[j];
            const dx = o.x - g.x;
            const dy = o.y - g.y;
            if (Math.abs(dx) > minD || Math.abs(dy) > minD) continue;
            const d = Math.hypot(dx, dy) || 0.01;
            if (d < minD) {
              const push = (minD - d) * 0.5;
              g.x -= (dx / d) * push;
              g.y -= (dy / d) * push;
              o.x += (dx / d) * push;
              o.y += (dy / d) * push;
            }
          }
        }
        for (const g of grains) {
          const f = Math.exp(-5 * dt);
          g.vx *= f;
          g.vy *= f;
          g.x = clamp(g.x + g.vx * dt, a.x0, a.x1);
          g.y = clamp(g.y + g.vy * dt, a.y0, a.y1);
        }
        // How gathered: share of grains near their middle.
        let mx = 0;
        let my = 0;
        for (const g of grains) {
          mx += g.x;
          my += g.y;
        }
        mx /= grains.length;
        my /= grains.length;
        let near = 0;
        for (const g of grains) if (Math.hypot(g.x - mx, g.y - my) < c.s * 0.13) near++;
        tight = near / grains.length;
        const lv = tight > 0.9 ? 3 : tight > 0.7 ? 2 : tight > 0.45 ? 1 : 0;
        if (lv > level) {
          [0, 2, 4].slice(0, lv).forEach((k, i) => c.sound.tone({ freq: note(6 + lv * 2 + k, 220), dur: 0.8, vol: 0.07, delay: i * 0.09 }));
        }
        level = Math.max(level, lv);
        if (tight < 0.3) level = 0;
      },
      draw(g, c2) {
        const a = area();
        g.strokeStyle = 'rgba(228,228,224,0.12)';
        g.setLineDash([4, 6]);
        g.strokeRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
        g.setLineDash([]);
        if (tight > 0.3) {
          let mx = 0;
          let my = 0;
          for (const gr of grains) {
            mx += gr.x;
            my += gr.y;
          }
          g.globalCompositeOperation = 'lighter';
          glow(g, mx / grains.length, my / grains.length, c.s * 0.25, COLORS.warm, (tight - 0.3) * 0.5 + 0.03 * Math.sin(c2.t * 3));
          g.globalCompositeOperation = 'source-over';
        }
        for (const gr of grains) {
          g.fillStyle = `rgb(${gr.v},${gr.v},${gr.v - 4})`;
          g.fillRect(gr.x - 2, gr.y - 2, 4, 4);
        }
        if (c2.t < 0.1) return;
        // The broom's reach around the finger.
        g.strokeStyle = rgba(COLORS.text, 0.25);
        g.lineWidth = 1.5;
        g.setLineDash([4, 5]);
        g.beginPath();
        g.arc(lx, ly, R(), 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      },
    };
  },
};
