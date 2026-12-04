// 突く: a field of dots on a soft, springy surface. Poke it and a dent appears; ripples spread out and bounce around.
import type { ToyDef } from '../engine/types';
import { clamp } from '../engine/lib';

const GX = 34;
const GY = 22;
const WAVE = 0.45; // ripple speed (0..0.5 keeps it stable)
const DAMPING = 0.992;
const POKE = 6; // how deep a poke dents the surface

export const tsuku: ToyDef = {
  hint: '指で突く',
  create(c) {
    let cur = new Float32Array(GX * GY);
    let prev = new Float32Array(GX * GY);
    const geo = () => {
      const w = Math.min(c.w * 0.9, c.s * 1.3);
      const h = c.h * 0.46;
      return { x0: c.w / 2 - w / 2, y0: c.h * 0.31, w, h };
    };
    let pressing = false;
    let px = 0;
    let py = 0;

    const poke = (x: number, y: number, depth: number) => {
      const G = geo();
      const fi = ((x - G.x0) / G.w) * (GX - 1);
      const fj = ((y - G.y0) / G.h) * (GY - 1);
      for (let j = Math.floor(fj) - 2; j <= Math.ceil(fj) + 2; j++) for (let i = Math.floor(fi) - 2; i <= Math.ceil(fi) + 2; i++) {
        if (i < 1 || j < 1 || i >= GX - 1 || j >= GY - 1) continue;
        const d2 = (i - fi) ** 2 + (j - fj) ** 2;
        cur[j * GX + i] -= depth * Math.exp(-d2 / 1.5);
      }
    };

    return {
      down(p) {
        const G = geo();
        if (p.x < G.x0 || p.x > G.x0 + G.w || p.y < G.y0 || p.y > G.y0 + G.h) return;
        pressing = true;
        px = p.x;
        py = p.y;
        poke(p.x, p.y, POKE);
        c.sound.tone({ freq: 160, to: 90, dur: 0.18, vol: 0.16 });
        c.sound.noise({ freq: 600, dur: 0.05, vol: 0.06, type: 'lowpass', attack: 0.002 });
      },
      move(p) {
        if (pressing) {
          px = p.x;
          py = p.y;
        }
      },
      up() {
        if (pressing) c.sound.tone({ freq: 120, to: 220, dur: 0.12, vol: 0.06 });
        pressing = false;
      },
      update(dt) {
        const steps = clamp(Math.round(dt * 120), 1, 4);
        for (let s = 0; s < steps; s++) {
          if (pressing) {
            // holding: the finger keeps the dent pinned down
            const G = geo();
            const i = clamp(Math.round(((px - G.x0) / G.w) * (GX - 1)), 1, GX - 2);
            const j = clamp(Math.round(((py - G.y0) / G.h) * (GY - 1)), 1, GY - 2);
            cur[j * GX + i] = Math.min(cur[j * GX + i], -POKE * 0.7);
          }
          const next = prev;
          for (let j = 1; j < GY - 1; j++) for (let i = 1; i < GX - 1; i++) {
            const k = j * GX + i;
            const lap = cur[k - 1] + cur[k + 1] + cur[k - GX] + cur[k + GX] - 4 * cur[k];
            next[k] = (2 * cur[k] - prev[k] + WAVE * lap) * DAMPING;
          }
          prev = cur;
          cur = next;
        }
      },
      draw(g) {
        const G = geo();
        const amp = c.s * 0.012;
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const v = cur[j * GX + i];
            const x = G.x0 + (G.w * i) / (GX - 1);
            const y = G.y0 + (G.h * j) / (GY - 1) - v * amp;
            const b = clamp(0.5 + v * 0.18, 0.08, 1);
            const sz = clamp(3 + v * 0.7, 1, 8);
            const lv = Math.round(b * 240);
            g.fillStyle = `rgb(${lv},${lv},${lv - 4})`;
            g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
          }
        }
      },
    };
  },
};
