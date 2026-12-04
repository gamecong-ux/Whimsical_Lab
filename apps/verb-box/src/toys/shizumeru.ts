// 沈める: floating blocks bob on the water. Grab one and push it under (or drag it around); let go and it
// shoots back up with a splash. Blocks push each other aside instead of overlapping.
import type { ToyDef } from '../engine/types';
import { clamp, drawBlock, rgba } from '../engine/lib';

interface Float {
  x: number;
  y: number; // centre
  vx: number;
  vy: number;
  size: number;
  tone: 'white' | 'dark';
  tilt: number;
  vt: number;
}

const N = 60; // water surface points
const BUOY = 3.2; // how hard the water pushes a sunk block back up

export const shizumeru: ToyDef = {
  hint: 'つかんで沈める',
  create(c) {
    const tank = () => {
      const w = Math.min(c.w * 0.9, c.s * 1.2);
      return { x0: c.w / 2 - w / 2, x1: c.w / 2 + w / 2, water: c.h * 0.42, bottom: c.h * 0.8 };
    };
    const hgt = new Float32Array(N); // surface offset, px
    const vel = new Float32Array(N);
    const floats: Float[] = [0.3, 0.55, 0.78].map((u, i) => {
      const T = tank();
      const size = c.s * (0.09 + i * 0.015);
      return { x: T.x0 + (T.x1 - T.x0) * u, y: T.water, vx: 0, vy: 0, size, tone: i === 1 ? 'dark' : 'white', tilt: 0, vt: 0 };
    });
    let held: Float | null = null;
    let offX = 0;
    let offY = 0;
    let lastX = 0;
    let lastT = 0;

    const splash = (x: number, amount: number) => {
      const T = tank();
      const i = Math.round(((x - T.x0) / (T.x1 - T.x0)) * (N - 1));
      for (let k = -3; k <= 3; k++) {
        const j = i + k;
        if (j >= 0 && j < N) vel[j] += amount * Math.exp(-(k * k) / 4);
      }
    };

    return {
      down(p) {
        held = null;
        for (const f of floats) if (Math.abs(p.x - f.x) < f.size * 0.7 && Math.abs(p.y - f.y) < f.size * 0.7) held = f;
        if (held) {
          offX = held.x - p.x;
          offY = held.y - p.y;
          lastX = held.x;
          lastT = c.t;
          held.vx = 0;
        }
      },
      move(p) {
        if (!held) return;
        const T = tank();
        held.y = clamp(p.y + offY, T.water - held.size, T.bottom - held.size / 2);
        held.x = clamp(p.x + offX, T.x0 + held.size / 2, T.x1 - held.size / 2);
        const dtm = c.t - lastT;
        if (dtm > 0) held.vx = (held.x - lastX) / dtm;
        lastX = held.x;
        lastT = c.t;
      },
      up() {
        if (held) {
          const T = tank();
          if (held.y > T.water + held.size * 0.4) c.sound.tone({ freq: 180, to: 420, dur: 0.25, vol: 0.06, type: 'sine' });
        }
        held = null;
      },
      update(dt) {
        const T = tank();
        const g = c.s * 2.4;
        for (const f of floats) {
          if (f === held) {
            f.vy = 0;
            // dragging through the surface pushes the water along
            if (Math.abs(f.y - T.water) < f.size * 0.6) {
              const i = Math.round(((f.x - T.x0) / (T.x1 - T.x0)) * (N - 1));
              const ahead = clamp(i + Math.sign(f.vx) * 3, 0, N - 1);
              vel[ahead] -= Math.abs(f.vx) * 0.004 * dt * 60;
            }
            continue;
          }
          // sideways glide, slowed by the water
          f.x += f.vx * dt;
          f.vx *= Math.exp(-(f.y + f.size / 2 > T.water ? 2.2 : 0.6) * dt);
          if (f.x < T.x0 + f.size / 2) { f.x = T.x0 + f.size / 2; f.vx = Math.abs(f.vx) * 0.4; }
          if (f.x > T.x1 - f.size / 2) { f.x = T.x1 - f.size / 2; f.vx = -Math.abs(f.vx) * 0.4; }
          f.vt += f.vx * 0.0004 * dt * 60;
          // How deep it sits: rest when about 40% is under.
          const sub = clamp((f.y + f.size / 2 - T.water) / f.size, 0, 1);
          const before = f.y;
          // Gravity down, water pushes up in proportion to how much is under (floats at 1/BUOY under).
          f.vy += (g - sub * g * BUOY) * dt;
          f.vy *= Math.exp(-(sub > 0 ? 2.5 : 0.3) * dt);
          f.y += f.vy * dt;
          f.y = Math.min(f.y, T.bottom - f.size / 2);
          // crossing the surface makes waves
          const wasUnder = before - f.size / 2 > T.water;
          const isUnder = f.y - f.size / 2 > T.water;
          if (wasUnder && !isUnder && f.vy < -c.s * 0.3) {
            splash(f.x, f.vy * 0.15);
            c.sound.noise({ freq: 900, dur: 0.25, vol: Math.min(0.15, -f.vy / (c.s * 12)), type: 'bandpass', q: 0.8, attack: 0.005 });
          }
          f.vt += (-f.tilt * 30 - f.vt * 4) * dt;
          f.tilt += f.vt * dt;
        }
        // Blocks don't overlap: push apart along the shallower overlap. The one in your hand doesn't budge.
        for (let it = 0; it < 3; it++) {
          for (let a = 0; a < floats.length; a++) for (let b = a + 1; b < floats.length; b++) {
            const A = floats[a];
            const B = floats[b];
            const ox = (A.size + B.size) / 2 - Math.abs(B.x - A.x);
            const oy = (A.size + B.size) / 2 - Math.abs(B.y - A.y);
            if (ox <= 0 || oy <= 0) continue;
            const wa = A === held ? 0 : B === held ? 1 : 0.5;
            const wb = 1 - wa;
            if (ox < oy) {
              const sx = Math.sign(B.x - A.x) || 1;
              A.x -= sx * ox * wa;
              B.x += sx * ox * wb;
              const rv = B.vx - A.vx;
              if (rv * sx < 0) {
                A.vx += rv * wa;
                B.vx -= rv * wb;
              }
            } else {
              const sy = Math.sign(B.y - A.y) || 1;
              A.y -= sy * oy * wa;
              B.y += sy * oy * wb;
              // the upper one can't keep moving down into the lower one, and vice versa
              if (A !== held) A.vy = sy > 0 ? Math.min(A.vy, 0) : Math.max(A.vy, 0);
              if (B !== held) B.vy = sy > 0 ? Math.max(B.vy, 0) : Math.min(B.vy, 0);
              // a block trapped under another slides out sideways so it can come up
              const side = Math.sign(B.x - A.x) || 1;
              if (A !== held) A.vx -= side * c.s * 0.8 * dt;
              if (B !== held) B.vx += side * c.s * 0.8 * dt;
            }
            if (Math.max(Math.abs(A.vx), Math.abs(B.vx)) > c.s * 0.2 && c.sound.throttle('shizumeru-knock', 80)) c.sound.tone({ freq: 260, to: 180, dur: 0.08, vol: 0.08, type: 'triangle' });
          }
        }
        for (const f of floats) {
          // block pushing the surface around
          const i = Math.round(((f.x - T.x0) / (T.x1 - T.x0)) * (N - 1));
          if (i >= 0 && i < N) vel[i] += f.vy * 0.02 * dt * 60 * (Math.abs(f.y - T.water) < f.size ? 1 : 0);
        }
        // ripples: springy surface
        for (let k = 0; k < 2; k++) {
          for (let i = 0; i < N; i++) {
            const l = hgt[Math.max(0, i - 1)];
            const r = hgt[Math.min(N - 1, i + 1)];
            vel[i] += ((l + r) / 2 - hgt[i]) * 60 * dt - hgt[i] * 8 * dt;
            vel[i] *= Math.exp(-1.2 * dt);
          }
          for (let i = 0; i < N; i++) hgt[i] += vel[i] * dt * 4;
        }
        for (const f of floats) {
          const i = clamp(Math.round(((f.x - T.x0) / (T.x1 - T.x0)) * (N - 1)), 1, N - 2);
          f.vt += (hgt[i + 1] - hgt[i - 1]) * 0.02 * dt * 60;
        }
      },
      draw(g) {
        const T = tank();
        const surf = (i: number) => T.water + hgt[i];
        // water body
        g.beginPath();
        g.moveTo(T.x0, T.bottom);
        for (let i = 0; i < N; i++) g.lineTo(T.x0 + ((T.x1 - T.x0) * i) / (N - 1), surf(i));
        g.lineTo(T.x1, T.bottom);
        g.closePath();
        const wg = g.createLinearGradient(0, T.water, 0, T.bottom);
        wg.addColorStop(0, rgba('#9a9a96', 0.55));
        wg.addColorStop(1, rgba('#4a4a4d', 0.55));
        // blocks under the water are drawn first, then the water over them, then the surface line
        for (const f of floats) {
          g.save();
          g.translate(f.x, f.y);
          g.rotate(f.tilt);
          drawBlock(g, -f.size / 2, -f.size / 2, f.size, f.size, f.tone, Math.max(3, f.size * 0.08));
          g.restore();
        }
        g.fillStyle = wg;
        g.fill();
        g.strokeStyle = rgba('#f0f0ec', 0.8);
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < N; i++) {
          const x = T.x0 + ((T.x1 - T.x0) * i) / (N - 1);
          i ? g.lineTo(x, surf(i)) : g.moveTo(x, surf(i));
        }
        g.stroke();
        // tank walls
        g.strokeStyle = rgba('#f0f0ec', 0.6);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(T.x0, T.water - c.s * 0.14);
        g.lineTo(T.x0, T.bottom);
        g.lineTo(T.x1, T.bottom);
        g.lineTo(T.x1, T.water - c.s * 0.14);
        g.stroke();
      },
    };
  },
};
