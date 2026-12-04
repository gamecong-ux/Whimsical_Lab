// 育つ: a seed in a pot. Hold above it to water it; the water soaks in and the plant grows a little at a time —
// a sprout, then a stem with leaves, then a flower.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, note, rand, rgba } from '../engine/lib';

interface Drop {
  x: number;
  y: number;
  vy: number;
}

const GROW_PER_WATER = 0.9; // how much each sip of water grows it
const STAGES = [0.08, 0.3, 0.55, 0.8, 1]; // sprout, leaves, more leaves, bud, flower

export const sodatsu: ToyDef = {
  hint: '水をあげると育つ',
  create(c) {
    const pot = () => ({ x: c.w / 2, top: c.h * 0.66, bottom: c.h * 0.78, w: c.s * 0.22 });
    let growth = 0;
    let soak = 0; // water in the soil, used up as the plant grows
    let stage = 0;
    const drops: Drop[] = [];

    return {
      update(dt, p) {
        const P = pot();
        if (p.down && p.y < P.top && Math.random() < dt * 30) drops.push({ x: p.x + rand(-6, 6), y: p.y, vy: rand(0, 30) });
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy += c.s * 2.4 * dt;
          d.y += d.vy * dt;
          if (d.y > P.top) {
            drops.splice(i, 1);
            if (Math.abs(d.x - P.x) < P.w / 2) {
              soak = Math.min(1, soak + 0.02);
              if (c.sound.throttle('sodatsu-drip', 70)) c.sound.tone({ freq: 1500 + Math.random() * 500, to: 900, dur: 0.04, vol: 0.03 });
            }
          }
        }
        // growth uses up the water in the soil
        if (soak > 0 && growth < 1) {
          const g = Math.min(soak, dt * 0.25);
          soak -= g;
          growth = Math.min(1, growth + g * GROW_PER_WATER * 0.4);
        } else soak = Math.max(0, soak - dt * 0.02);
        const st = STAGES.findIndex((s) => growth < s);
        const now = st === -1 ? STAGES.length : st;
        if (now > stage) {
          stage = now;
          [0, 4, 7].forEach((k, i) => c.sound.tone({ freq: note(k + stage * 2, 330), dur: 0.6, vol: 0.05, delay: i * 0.08 }));
        }
      },
      draw(g) {
        const P = pot();
        // plant
        const stemH = Math.min(c.s * 0.3, c.h * 0.26) * clamp(growth / 0.8, 0, 1);
        const sway = Math.sin(c.t * 1.3) * 0.04;
        const topX = P.x + Math.sin(sway) * stemH;
        const topY = P.top - Math.cos(sway) * stemH;
        if (growth > 0.01) {
          g.strokeStyle = '#141416';
          g.lineWidth = 7;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(P.x, P.top);
          g.quadraticCurveTo(P.x, P.top - stemH * 0.5, topX, topY);
          g.stroke();
          g.strokeStyle = '#8e8e8a';
          g.lineWidth = 4;
          g.stroke();
          g.lineCap = 'butt';
          // leaves appear in pairs as it grows
          const pairs = Math.floor(clamp((growth - 0.1) / 0.6, 0, 1) * 4 + 0.001);
          for (let i = 0; i < pairs; i++) {
            const k = (i + 1) / 5;
            const lx = P.x + (topX - P.x) * k * k;
            const ly = P.top - stemH * k;
            const size = c.s * 0.05 * (1 - i * 0.12) * clamp((growth - 0.1 - i * 0.15) / 0.15, 0.3, 1);
            for (const s of [-1, 1]) {
              g.save();
              g.translate(lx, ly);
              g.rotate(s * (0.9 + Math.sin(c.t * 1.5 + i) * 0.06));
              g.beginPath();
              g.ellipse(0, -size, size * 0.4, size, 0, 0, TAU);
              g.fillStyle = '#b4b4b0';
              g.fill();
              g.strokeStyle = '#141416';
              g.lineWidth = 1.5;
              g.stroke();
              g.restore();
            }
          }
          // bud, then flower
          if (growth > 0.8) {
            const f = clamp((growth - 0.8) / 0.2, 0, 1);
            if (f > 0.9) {
              g.globalCompositeOperation = 'lighter';
              glow(g, topX, topY, c.s * 0.18, COLORS.warm, 0.2);
              g.globalCompositeOperation = 'source-over';
            }
            const pr = c.s * (0.02 + f * 0.045);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU + c.t * 0.1;
              g.fillStyle = '#f0f0ec';
              g.strokeStyle = '#141416';
              g.lineWidth = 1.5;
              g.beginPath();
              g.ellipse(topX + Math.cos(a) * pr * 0.7 * f, topY + Math.sin(a) * pr * 0.7 * f, pr * 0.55, pr * 0.35 + pr * 0.2 * (1 - f), a, 0, TAU);
              g.fill();
              g.stroke();
            }
            g.fillStyle = '#6a6a6c';
            g.beginPath();
            g.arc(topX, topY, pr * 0.3, 0, TAU);
            g.fill();
          }
        } else {
          // the seed
          g.fillStyle = '#b4b4b0';
          g.beginPath();
          g.ellipse(P.x, P.top - 3, 5, 3.5, 0.3, 0, TAU);
          g.fill();
        }
        // pot
        g.fillStyle = '#141416';
        g.beginPath();
        g.moveTo(P.x - P.w / 2 - 3, P.top - 3);
        g.lineTo(P.x + P.w / 2 + 3, P.top - 3);
        g.lineTo(P.x + P.w * 0.38 + 3, P.bottom + 2);
        g.lineTo(P.x - P.w * 0.38 - 3, P.bottom + 2);
        g.closePath();
        g.fill();
        g.fillStyle = '#3a3a3d';
        g.beginPath();
        g.moveTo(P.x - P.w / 2, P.top);
        g.lineTo(P.x + P.w / 2, P.top);
        g.lineTo(P.x + P.w * 0.38, P.bottom);
        g.lineTo(P.x - P.w * 0.38, P.bottom);
        g.closePath();
        g.fill();
        // wet soil darkens the rim
        g.fillStyle = rgba('#141416', 0.2 + soak * 0.5);
        g.fillRect(P.x - P.w / 2, P.top, P.w, 4);
        g.fillStyle = rgba('#e4e4e0', 0.85);
        for (const d of drops) g.fillRect(d.x - 1.2, d.y - 2, 2.4, 4);
      },
    };
  },
};
