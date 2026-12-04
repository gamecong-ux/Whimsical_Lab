// 挟む: tongs follow your finger. Press to close them; if a ball is between the tips, it's caught
// and comes along. Let go to open the tongs and drop it.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rand, rgba } from '../engine/lib';

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  caught: boolean;
}

export const hasamu: ToyDef = {
  hint: 'トングで挟む',
  create(c) {
    const floor = () => c.h * 0.78;
    const balls: Ball[] = Array.from({ length: 5 }, (_, i) => ({ x: c.w * (0.2 + i * 0.15), y: c.h * 0.78 - c.s * 0.03, vx: 0, vy: 0, r: c.s * rand(0.025, 0.04), caught: false }));
    let tx = c.w / 2;
    let ty = c.h * 0.45;
    let close = 0; // 0 = open, 1 = shut (or shut on a ball)
    let stop = 1; // how far it can close (less when a ball is in the way)
    let held: Ball | null = null;

    return {
      down() {
        // what's between the tips right now?
        held = null;
        let best = Infinity;
        for (const b of balls) {
          const d = Math.hypot(b.x - tx, b.y - ty);
          if (d < b.r + c.s * 0.04 && d < best) {
            best = d;
            held = b;
          }
        }
        if (held) {
          held.caught = true;
          stop = 1 - held.r / (c.s * 0.07);
          c.sound.tone({ freq: 700, dur: 0.05, vol: 0.08, type: 'triangle' });
        } else stop = 1;
        c.sound.noise({ freq: 2500, q: 4, dur: 0.03, vol: 0.05, type: 'bandpass', attack: 0.001 });
      },
      up() {
        if (held) {
          held.caught = false;
          held.vx = 0;
          held.vy = 0;
          held = null;
        }
        c.sound.noise({ freq: 1800, q: 4, dur: 0.03, vol: 0.04, type: 'bandpass', attack: 0.001 });
      },
      update(dt, p) {
        tx = damp(tx, clamp(p.x, c.w * 0.05, c.w * 0.95), 16, dt);
        // keep the hinge (one tong length above the tips) below the title
        ty = damp(ty, clamp(p.y, Math.max(c.h * 0.32, c.h * 0.27 + c.s * 0.26), floor() - 4), 16, dt);
        close = damp(close, p.down ? stop : 0, 18, dt);
        const g = c.s * 2.6;
        for (const b of balls) {
          if (b.caught) {
            b.vx = (tx - b.x) / Math.max(dt, 1e-3);
            b.vy = (ty - b.y) / Math.max(dt, 1e-3);
            b.x = tx;
            b.y = ty;
            continue;
          }
          b.vy += g * dt;
          b.vx *= Math.exp(-1 * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y > floor() - b.r) {
            if (b.vy > c.s * 0.4 && c.sound.throttle('hasamu-land', 50)) c.sound.tone({ freq: 400 + 3 / (b.r / c.s) * 10, dur: 0.06, vol: Math.min(0.12, b.vy / (c.s * 14)), type: 'triangle' });
            b.y = floor() - b.r;
            b.vy = -b.vy * 0.4;
            b.vx *= 0.85;
          }
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
          if (b.x > c.w - b.r) { b.x = c.w - b.r; b.vx = -Math.abs(b.vx); }
        }
        for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const o = a.r + b.r - d;
          if (o <= 0) continue;
          const wa = a.caught ? 0 : b.caught ? 1 : 0.5;
          a.x -= (dx / d) * o * wa;
          a.y -= (dy / d) * o * wa;
          b.x += (dx / d) * o * (1 - wa);
          b.y += (dy / d) * o * (1 - wa);
        }
      },
      draw(g) {
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(0, floor(), c.w, 1);
        for (const b of balls) {
          const bg = g.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(1, '#9a9a96');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, TAU);
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 1.5;
          g.stroke();
        }
        // tongs: two arms from a hinge above, tips meet at (tx, ty)
        const L = c.s * 0.26;
        const gap = c.s * 0.07 * (1 - close);
        const hx = tx;
        const hy = ty - L;
        for (const s of [-1, 1]) {
          const tipX = tx + s * gap;
          g.strokeStyle = '#141416';
          g.lineWidth = 8;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(hx + s * 3, hy);
          g.lineTo(tipX, ty - c.s * 0.03);
          g.lineTo(tipX - s * c.s * 0.01, ty + c.s * 0.01);
          g.stroke();
          g.strokeStyle = '#d2d2cd';
          g.lineWidth = 4;
          g.stroke();
        }
        g.lineCap = 'butt';
        g.fillStyle = '#3a3a3d';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(hx, hy, 7, 0, TAU);
        g.fill();
        g.stroke();
      },
    };
  },
};
