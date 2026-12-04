// 引き寄せる: iron balls on a table seen from above. Press and hold: your finger becomes a magnet
// and pulls them in; they click together around it. Let go and they roll to a stop.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, rand, rgba } from '../engine/lib';

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

const PULL = 0.9; // magnet strength
const COUNT = 26;

export const hikiyoseru: ToyDef = {
  hint: '押さえて引き寄せる',
  create(c) {
    const area = () => ({ x0: c.w * 0.06, x1: c.w * 0.94, y0: c.h * 0.32, y1: c.h * 0.78 });
    const balls: Ball[] = [];
    const A0 = area();
    for (let i = 0; i < COUNT; i++) balls.push({ x: rand(A0.x0 + 20, A0.x1 - 20), y: rand(A0.y0 + 20, A0.y1 - 20), vx: 0, vy: 0, r: c.s * rand(0.013, 0.022) });
    let power = 0;

    return {
      update(dt, p) {
        const A = area();
        power = clamp(power + (p.down ? dt * 4 : -dt * 6), 0, 1);
        for (const b of balls) {
          if (power > 0) {
            const dx = p.x - b.x;
            const dy = p.y - b.y;
            const d = Math.max(Math.hypot(dx, dy), c.s * 0.03);
            const f = (power * PULL * c.s * c.s * c.s * 0.02) / (d * d);
            const fc = Math.min(f, c.s * 8);
            b.vx += (dx / d) * fc * dt;
            b.vy += (dy / d) * fc * dt;
          }
          b.vx *= Math.exp(-(power > 0 ? 2.5 : 1.8) * dt);
          b.vy *= Math.exp(-(power > 0 ? 2.5 : 1.8) * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < A.x0 + b.r) { b.x = A.x0 + b.r; b.vx = Math.abs(b.vx) * 0.5; }
          if (b.x > A.x1 - b.r) { b.x = A.x1 - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
          if (b.y < A.y0 + b.r) { b.y = A.y0 + b.r; b.vy = Math.abs(b.vy) * 0.5; }
          if (b.y > A.y1 - b.r) { b.y = A.y1 - b.r; b.vy = -Math.abs(b.vy) * 0.5; }
        }
        let clicks = 0;
        for (let it = 0; it < 2; it++) {
          for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i];
            const b = balls[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 0.01;
            const o = a.r + b.r - d;
            if (o <= 0) continue;
            const nx = dx / d;
            const ny = dy / d;
            a.x -= nx * o * 0.5;
            a.y -= ny * o * 0.5;
            b.x += nx * o * 0.5;
            b.y += ny * o * 0.5;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) {
              a.vx += rv * nx * 0.6;
              a.vy += rv * ny * 0.6;
              b.vx -= rv * nx * 0.6;
              b.vy -= rv * ny * 0.6;
              if (-rv > c.s * 0.3) clicks++;
            }
          }
        }
        if (clicks && c.sound.throttle('hiki-click', 40)) c.sound.tone({ freq: 2200 + Math.random() * 1500, dur: 0.03, vol: Math.min(0.08, 0.02 + clicks * 0.01), type: 'triangle' });
        if (power > 0.5 && c.sound.throttle('hiki-hum', 200)) c.sound.tone({ freq: 110, dur: 0.22, vol: 0.02 * power, type: 'sine', attack: 0.05 });
      },
      draw(g) {
        const A = area();
        g.fillStyle = rgba('#e4e4e0', 0.04);
        g.fillRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
        g.strokeStyle = rgba('#e4e4e0', 0.15);
        g.lineWidth = 1;
        g.strokeRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
        for (const b of balls) {
          const bg = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.4, '#8e8e8a');
          bg.addColorStop(1, '#3a3a3d');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, TAU);
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 1;
          g.stroke();
        }
      },
    };
  },
};
