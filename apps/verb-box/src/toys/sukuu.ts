// すくう: little balls drift in the water. Dip the scoop under them and lift it out to scoop them up;
// carry them over the bowl on the right and they drop in.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rand, rgba } from '../engine/lib';

interface Bead {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  where: 'water' | 'scoop' | 'drop' | 'bowl';
  ox: number; // offset inside the scoop
}

const COUNT = 14;

export const sukuu: ToyDef = {
  hint: 'くぐらせてすくう',
  create(c) {
    const pool = () => ({ x0: c.w * 0.06, x1: c.w * 0.62, water: c.h * 0.5, bottom: c.h * 0.8 });
    const bowl = () => {
      const w = Math.min(c.w * 0.28, c.s * 0.32);
      return { x0: c.w * 0.94 - w, x1: c.w * 0.94, top: c.h * 0.62, bottom: c.h * 0.78 };
    };
    // The bowl's inside: matches the curve it's drawn with (two quadratic curves meeting at the bottom middle).
    const bowlFloor = (x: number) => {
      const B = bowl();
      const half = (B.x1 - B.x0) / 2;
      const t = Math.sqrt(clamp(1 - Math.abs(x - (B.x0 + half)) / half, 0, 1));
      return B.bottom - (1 - t) ** 2 * (B.bottom - B.top);
    };
    const sw = () => c.s * 0.13; // scoop width
    let sx = c.w * 0.3;
    let sy = c.h * 0.38;
    let inBowl = 0;
    const beads: Bead[] = [];
    const add = () => {
      const P = pool();
      beads.push({ x: rand(P.x0 + 20, P.x1 - 20), y: P.water + rand(2, 6), vx: rand(-1, 1) * c.s * 0.05, vy: 0, r: c.s * rand(0.014, 0.02), where: 'water', ox: 0 });
    };
    for (let i = 0; i < COUNT; i++) add();
    let wasUnder = false;

    return {
      update(dt, p) {
        const P = pool();
        const B = bowl();
        if (p.down) {
          sx = damp(sx, clamp(p.x, c.w * 0.06, c.w * 0.94), 14, dt);
          sy = damp(sy, clamp(p.y, c.h * 0.3, P.bottom - 8), 14, dt);
        }
        const under = sy > P.water + 6 && sx > P.x0 && sx < P.x1;
        if (under && !wasUnder) c.sound.noise({ freq: 700, dur: 0.18, vol: 0.06, type: 'bandpass', q: 0.8 });
        // lifting out through the surface: everything floating over the scoop comes with it
        if (wasUnder && !under && sy <= P.water + 6) {
          let n = 0;
          for (const b of beads) if (b.where === 'water' && Math.abs(b.x - sx) < sw() / 2) {
            b.where = 'scoop';
            b.ox = clamp(b.x - sx, -sw() / 2 + b.r, sw() / 2 - b.r);
            n++;
          }
          c.sound.noise({ freq: 1000, dur: 0.25, vol: 0.07, type: 'bandpass', q: 0.7 });
          if (n) [0, 3, 7].slice(0, Math.min(3, n)).forEach((s, i) => c.sound.tone({ freq: 520 * 2 ** (s / 12), dur: 0.2, vol: 0.06, delay: i * 0.05 }));
        }
        wasUnder = under;
        const overBowl = sx > B.x0 && sx < B.x1 && sy < B.top;
        for (const b of beads) {
          if (b.where === 'water') {
            // drift and bob; pushed aside by the scoop under the water
            b.vx += Math.sin(c.t * 0.7 + b.r * 300) * c.s * 0.02 * dt;
            if (under && Math.abs(b.x - sx) < sw() * 0.7) b.vx += Math.sign(b.x - sx || 1) * c.s * 0.3 * dt;
            b.vx *= Math.exp(-0.8 * dt);
            b.x += b.vx * dt;
            if (b.x < P.x0 + b.r) { b.x = P.x0 + b.r; b.vx = Math.abs(b.vx); }
            if (b.x > P.x1 - b.r) { b.x = P.x1 - b.r; b.vx = -Math.abs(b.vx); }
            b.y = P.water + Math.sin(c.t * 2 + b.x * 0.05) * 1.5;
          } else if (b.where === 'scoop') {
            b.x = sx + b.ox;
            b.y = sy - b.r - 2;
            if (overBowl) {
              b.where = 'drop';
              b.vx = rand(-1, 1) * 30;
              b.x = clamp(b.x, B.x0 + b.r + 4, B.x1 - b.r - 4);
              b.vy = 0;
            } else if (sy > P.water + 6 && sx > P.x0 && sx < P.x1) {
              b.where = 'water';
            }
          } else {
            // 'drop' and 'bowl': little balls falling into the bowl, rolling down its curve and piling up
            b.vy += c.s * 3 * dt;
            b.vx *= Math.exp(-1.5 * dt);
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            const mid = (B.x0 + B.x1) / 2;
            const half = (B.x1 - B.x0) / 2;
            b.x = clamp(b.x, B.x0 + b.r + 2, B.x1 - b.r - 2);
            const fl = bowlFloor(b.x) - b.r;
            if (b.y > fl) {
              b.y = fl;
              if (b.where === 'drop') {
                b.where = 'bowl';
                inBowl++;
                c.sound.tone({ freq: 1200 + Math.random() * 600, dur: 0.06, vol: 0.06, type: 'triangle' });
              }
              // roll down toward the middle
              b.vx += -Math.sign(b.x - mid) * Math.min(1, Math.abs(b.x - mid) / half) * c.s * 2 * dt;
              b.vy = Math.min(0, b.vy) * 0.2;
              b.vx *= 0.96;
            }
          }
        }
        // balls in the bowl rest on each other
        const inside = beads.filter((b) => b.where === 'bowl' || b.where === 'drop');
        for (let it = 0; it < 3; it++) {
          for (let i = 0; i < inside.length; i++) for (let j = i + 1; j < inside.length; j++) {
            const a = inside[i];
            const b = inside[j];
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
              a.vx += rv * nx * 0.5;
              a.vy += rv * ny * 0.5;
              b.vx -= rv * nx * 0.5;
              b.vy -= rv * ny * 0.5;
              // landing on another ball counts as arriving in the bowl
              for (const q of [a, b]) if (q.where === 'drop') {
                q.where = 'bowl';
                inBowl++;
                c.sound.tone({ freq: 1500 + Math.random() * 700, dur: 0.05, vol: 0.05, type: 'triangle' });
              }
            }
          }
          for (const b of inside) {
            b.x = clamp(b.x, B.x0 + b.r + 2, B.x1 - b.r - 2);
            b.y = Math.min(b.y, bowlFloor(b.x) - b.r);
          }
        }
        // keep the pool topped up
        const swimming = beads.filter((b) => b.where === 'water' || b.where === 'scoop' || b.where === 'drop').length;
        if (swimming < COUNT && Math.random() < dt * 0.6) add();
        // when the bowl is full, it empties
        if (inBowl > 24) {
          for (let i = beads.length - 1; i >= 0; i--) if (beads[i].where === 'bowl') beads.splice(i, 1);
          inBowl = 0;
          c.sound.tone({ freq: 400, to: 700, dur: 0.3, vol: 0.05 });
        }
      },
      draw(g) {
        const P = pool();
        const B = bowl();
        // pool
        g.fillStyle = rgba('#7a7a7c', 0.45);
        g.fillRect(P.x0, P.water, P.x1 - P.x0, P.bottom - P.water);
        g.strokeStyle = rgba('#f0f0ec', 0.6);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(P.x0, P.water - c.s * 0.06);
        g.lineTo(P.x0, P.bottom);
        g.lineTo(P.x1, P.bottom);
        g.lineTo(P.x1, P.water - c.s * 0.06);
        g.stroke();
        g.strokeStyle = rgba('#f0f0ec', 0.5);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(P.x0, P.water);
        g.lineTo(P.x1, P.water);
        g.stroke();
        // bowl
        g.strokeStyle = rgba('#f0f0ec', 0.8);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(B.x0, B.top);
        g.quadraticCurveTo(B.x0, B.bottom, (B.x0 + B.x1) / 2, B.bottom);
        g.quadraticCurveTo(B.x1, B.bottom, B.x1, B.top);
        g.stroke();
        g.fillStyle = rgba('#e4e4e0', 0.5);
        g.font = '600 14px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'bottom';
        g.fillText(`${inBowl}`, (B.x0 + B.x1) / 2, B.top - 6);
        // beads
        for (const b of beads) {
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
        // scoop: a shallow dish with a handle
        const w = sw();
        g.strokeStyle = '#141416';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(sx + w / 2, sy - 2);
        g.lineTo(sx + w / 2 + c.s * 0.08, sy - c.s * 0.12);
        g.stroke();
        g.strokeStyle = '#e8e8e4';
        g.lineWidth = 3;
        g.stroke();
        g.fillStyle = '#e8e8e4';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(sx - w / 2, sy - 4);
        g.quadraticCurveTo(sx, sy + 10, sx + w / 2, sy - 4);
        g.lineTo(sx + w / 2, sy);
        g.quadraticCurveTo(sx, sy + 14, sx - w / 2, sy);
        g.closePath();
        g.fill();
        g.stroke();
      },
    };
  },
};
