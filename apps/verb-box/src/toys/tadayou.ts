// 漂う: jellyfish drift in slow water. Move your finger through the water to stir up a current;
// they get carried along, pulse their bells, and settle back to drifting.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, glow, rand, rgba } from '../engine/lib';

interface Jelly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  pulse: number; // extra pulsing after being pushed
}

const CURRENT = 0.35; // how much your stirring moves them

export const tadayou: ToyDef = {
  hint: 'ふれると漂う',
  create(c) {
    const area = () => ({ x0: c.w * 0.05, x1: c.w * 0.95, y0: c.h * 0.32, y1: c.h * 0.78 });
    const jellies: Jelly[] = Array.from({ length: 6 }, (_, i) => ({ x: c.w * (0.15 + i * 0.14), y: c.h * rand(0.4, 0.7), vx: 0, vy: 0, r: c.s * rand(0.035, 0.06), phase: rand(0, TAU), pulse: 0 }));
    const motes = Array.from({ length: 40 }, () => ({ x: rand(0, 1), y: rand(0, 1), z: rand(0.3, 1) }));

    return {
      update(dt, p) {
        const A = area();
        for (const j of jellies) {
          if (p.down) {
            const dx = j.x - p.x;
            const dy = j.y - p.y;
            const d = Math.hypot(dx, dy);
            const reach = c.s * 0.22;
            if (d < reach) {
              const k = (1 - d / reach) * CURRENT * dt * 8;
              j.vx += p.vx * k * 0.3;
              j.vy += p.vy * k * 0.3;
              const before = j.pulse;
              j.pulse = Math.min(1, j.pulse + k * 0.6);
              if (before < 0.3 && j.pulse >= 0.3) c.sound.tone({ freq: 300 + (0.06 - j.r / c.s) * 6000, dur: 0.6, vol: 0.04, attack: 0.05 });
            }
          }
          // each pulse gives a gentle push upward; otherwise they sink very slowly
          j.phase += dt * (1.2 + j.pulse * 3);
          const beat = Math.max(0, Math.sin(j.phase));
          j.vy += (-beat * c.s * 0.12 + c.s * 0.04) * dt;
          j.vx += Math.sin(c.t * 0.3 + j.r * 100) * c.s * 0.01 * dt;
          j.vx *= Math.exp(-0.8 * dt);
          j.vy *= Math.exp(-0.8 * dt);
          j.x += j.vx * dt;
          j.y += j.vy * dt;
          j.pulse = Math.max(0, j.pulse - dt * 0.3);
          if (j.x < A.x0 + j.r) { j.x = A.x0 + j.r; j.vx = Math.abs(j.vx) * 0.5; }
          if (j.x > A.x1 - j.r) { j.x = A.x1 - j.r; j.vx = -Math.abs(j.vx) * 0.5; }
          if (j.y < A.y0 + j.r) { j.y = A.y0 + j.r; j.vy = Math.abs(j.vy) * 0.5; }
          if (j.y > A.y1 - j.r) { j.y = A.y1 - j.r; j.vy = -Math.abs(j.vy) * 0.5; }
        }
        // drifting specks show the current
        for (const m of motes) {
          m.y -= dt * 0.01 * m.z;
          if (p.down) {
            const mx = m.x * c.w;
            const my = A.y0 + m.y * (A.y1 - A.y0);
            if (Math.hypot(mx - p.x, my - p.y) < c.s * 0.2) {
              m.x += (p.vx / c.w) * dt * 0.4;
              m.y += (p.vy / (A.y1 - A.y0)) * dt * 0.4;
            }
          }
          if (m.y < 0) m.y += 1;
          if (m.y > 1) m.y -= 1;
          m.x = ((m.x % 1) + 1) % 1;
        }
      },
      draw(g) {
        const A = area();
        for (const m of motes) {
          g.fillStyle = rgba('#e4e4e0', 0.15 * m.z);
          g.fillRect(m.x * c.w, A.y0 + m.y * (A.y1 - A.y0), 2, 2);
        }
        for (const j of jellies) {
          const squeeze = Math.max(0, Math.sin(j.phase));
          const w = j.r * (1 - squeeze * 0.18);
          const h = j.r * (0.8 + squeeze * 0.15);
          g.globalCompositeOperation = 'lighter';
          glow(g, j.x, j.y, j.r * 2.6, COLORS.warm, 0.08 + j.pulse * 0.2);
          g.globalCompositeOperation = 'source-over';
          // tentacles trail behind the motion
          g.strokeStyle = rgba('#e4e4e0', 0.5);
          g.lineWidth = 1.2;
          for (let k = -2; k <= 2; k++) {
            g.beginPath();
            const bx = j.x + (k * w) / 2.6;
            g.moveTo(bx, j.y);
            for (let s = 1; s <= 8; s++) {
              const y = j.y + s * j.r * 0.22;
              const x = bx - j.vx * s * 0.02 + Math.sin(j.phase * 1.5 + s * 0.7 + k) * j.r * 0.12;
              g.lineTo(x, y);
            }
            g.stroke();
          }
          // bell
          g.beginPath();
          g.ellipse(j.x, j.y, w, h, 0, Math.PI, TAU);
          g.quadraticCurveTo(j.x, j.y + h * 0.25, j.x - w, j.y);
          const bg = g.createRadialGradient(j.x, j.y - h * 0.5, 1, j.x, j.y, j.r * 1.2);
          bg.addColorStop(0, rgba('#ffffff', 0.85));
          bg.addColorStop(1, rgba('#b6b6b1', 0.55));
          g.fillStyle = bg;
          g.fill();
          g.strokeStyle = rgba('#141416', 0.7);
          g.lineWidth = 1.5;
          g.stroke();
        }
      },
    };
  },
};
