// 穴を開ける: a sheet of paper with light behind it. Tap to punch a hole; light shines through
// and the punched-out dot falls away. Fill it with holes and a fresh sheet slides in.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, rand, rgba } from '../engine/lib';

interface Hole {
  u: number; // position on the sheet (0..1)
  v: number;
  r: number; // × c.s
  t: number; // age, for the flash
}

interface Chad {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
}

const MAX_HOLES = 60;

export const anaakeru: ToyDef = {
  hint: 'たたいて穴を開ける',
  create(c) {
    const sheet = () => {
      const w = Math.min(c.w * 0.8, c.s * 0.95);
      const h = c.h * 0.42;
      return { x0: c.w / 2 - w / 2, y0: c.h * 0.33, w, h };
    };
    let holes: Hole[] = [];
    const chads: Chad[] = [];
    let slide = 1; // 1 = in place, <1 = new sheet sliding in

    return {
      down(p) {
        const S = sheet();
        if (slide < 1) return;
        const u = (p.x - S.x0) / S.w;
        const v = (p.y - S.y0) / S.h;
        if (u < 0 || v < 0 || u > 1 || v > 1) return;
        // already a hole here: nothing left to punch
        const hit = holes.some((h) => Math.hypot((h.u - u) * S.w, (h.v - v) * S.h) < h.r * c.s);
        if (hit) {
          c.sound.noise({ freq: 600, dur: 0.04, vol: 0.04, type: 'lowpass', attack: 0.002 });
          return;
        }
        const r = rand(0.018, 0.03);
        holes.push({ u, v, r, t: 0 });
        chads.push({ x: p.x, y: p.y, vx: rand(-1, 1) * c.s * 0.2, vy: -c.s * 0.2, r: r * c.s, a: 0 });
        c.sound.noise({ freq: 1800, dur: 0.05, vol: 0.12, type: 'bandpass', q: 1.2, attack: 0.001 });
        c.sound.tone({ freq: 220, to: 120, dur: 0.06, vol: 0.08, type: 'square' });
        if (holes.length >= MAX_HOLES) slide = 0;
      },
      update(dt) {
        for (const h of holes) h.t += dt;
        for (let i = chads.length - 1; i >= 0; i--) {
          const d = chads[i];
          d.vy += c.s * 2.5 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.a += dt * 8;
          if (d.y > c.h * 0.8) chads.splice(i, 1);
        }
        if (slide < 1) {
          slide = Math.min(1, slide + dt * 1.2);
          if (slide > 0.5 && holes.length) {
            holes = [];
            c.sound.noise({ freq: 800, to: 400, dur: 0.4, vol: 0.06, type: 'lowpass', attack: 0.05 });
          }
        }
      },
      draw(g) {
        const S = sheet();
        // light behind the sheet: only seen through the holes
        const ox = slide < 1 ? (slide < 0.5 ? -slide * 2 : (1 - slide) * 2) * c.w : 0;
        g.save();
        g.translate(ox, 0);
        g.fillStyle = '#141416';
        g.fillRect(S.x0 - 3, S.y0 - 3, S.w + 6, S.h + 6);
        g.fillStyle = '#4a4a4d';
        g.fillRect(S.x0, S.y0, S.w, S.h);
        // faint paper texture lines
        g.strokeStyle = rgba('#e4e4e0', 0.05);
        g.lineWidth = 1;
        for (let y = S.y0 + 10; y < S.y0 + S.h; y += 14) {
          g.beginPath();
          g.moveTo(S.x0, y);
          g.lineTo(S.x0 + S.w, y);
          g.stroke();
        }
        for (const h of holes) {
          const x = S.x0 + h.u * S.w;
          const y = S.y0 + h.v * S.h;
          const r = h.r * c.s;
          // light pouring through: a bright core and a soft halo
          const flash = clamp(1 - h.t * 2, 0, 1);
          const lg = g.createRadialGradient(x, y, 0, x, y, r * (2.5 + flash * 2));
          lg.addColorStop(0, rgba('#ffffff', 0.5 + flash * 0.4));
          lg.addColorStop(1, rgba('#ffffff', 0));
          g.fillStyle = lg;
          g.beginPath();
          g.arc(x, y, r * (2.5 + flash * 2), 0, TAU);
          g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(x, y, r, 0, TAU);
          g.fill();
        }
        g.restore();
        // punched-out dots tumbling down
        for (const d of chads) {
          g.fillStyle = '#4a4a4d';
          g.strokeStyle = '#141416';
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(d.x, d.y, d.r, d.r * Math.abs(Math.cos(d.a)) + 0.5, 0, 0, TAU);
          g.fill();
          g.stroke();
        }
      },
    };
  },
};
