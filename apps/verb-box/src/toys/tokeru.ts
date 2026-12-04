// 溶ける: ice cubes on a tray. Hold your finger on one and it melts: it shrinks, rounds off and leaves a puddle.
// When everything has melted, the tray freezes over again.
import type { ToyDef } from '../engine/types';
import { COLORS, clamp, glow, rand, rgba } from '../engine/lib';

interface Cube {
  u: number;
  k: number; // size, × c.s
  ice: number; // 1 = whole, 0 = gone
  puddle: number;
  drips: number;
}

const MELT = 0.45; // per second under your finger
const AMBIENT = 0.004; // per second on its own

export const tokeru: ToyDef = {
  hint: 'さわると溶ける',
  create(c) {
    const floor = () => c.h * 0.74;
    const make = (): Cube[] => [0.2, 0.4, 0.6, 0.8].map((u) => ({ u, k: rand(0.1, 0.14), ice: 1, puddle: 0, drips: 0 }));
    let cubes = make();
    let gone = 0;
    let refreeze = 0;
    const size = (q: Cube) => Math.min(c.s * q.k, c.w * 0.17) * Math.pow(q.ice, 0.5);

    return {
      update(dt, p) {
        const fy = floor();
        for (const q of cubes) {
          if (q.ice <= 0) continue;
          const s = size(q);
          const x = c.w * q.u;
          const touching = p.down && Math.abs(p.x - x) < s * 0.7 + 8 && p.y > fy - s - 12 && p.y < fy + 8;
          const melt = (touching ? MELT : AMBIENT) * dt;
          const before = q.ice;
          q.ice = Math.max(0, q.ice - melt);
          q.puddle = Math.min(1.4, q.puddle + (before - q.ice) * 1.2);
          if (touching) {
            q.drips += dt;
            if (q.drips > 0.18) {
              q.drips = 0;
              c.sound.tone({ freq: 1500 + Math.random() * 900, to: 900, dur: 0.05, vol: 0.04 });
            }
            if (c.sound.throttle('tokeru-fizz', 140)) c.sound.noise({ freq: 4500, q: 0.7, dur: 0.15, vol: 0.02, type: 'highpass', attack: 0.04 });
          }
          if (before > 0 && q.ice <= 0) c.sound.tone({ freq: 700, to: 1100, dur: 0.25, vol: 0.06, type: 'sine' });
        }
        gone = cubes.filter((q) => q.ice <= 0).length;
        if (gone === cubes.length) {
          refreeze += dt;
          for (const q of cubes) q.puddle = Math.max(0, q.puddle - dt * 0.3);
          if (refreeze > 2.5) {
            refreeze = 0;
            cubes = make();
            [12, 7, 4, 0].forEach((s, i) => c.sound.tone({ freq: 440 * 2 ** (s / 12), dur: 0.3, vol: 0.05, delay: i * 0.06 }));
          }
        }
      },
      draw(g) {
        const fy = floor();
        // tray
        const tx0 = c.w * 0.08;
        const tx1 = c.w * 0.92;
        g.fillStyle = '#141416';
        g.fillRect(tx0 - 2, fy - 2, tx1 - tx0 + 4, 14);
        g.fillStyle = '#3a3a3d';
        g.fillRect(tx0, fy, tx1 - tx0, 10);
        for (const q of cubes) {
          const x = c.w * q.u;
          // puddle
          if (q.puddle > 0.01) {
            g.fillStyle = rgba('#b6b6b1', 0.45);
            g.beginPath();
            g.ellipse(x, fy, c.s * 0.05 + q.puddle * c.s * 0.07, 3 + q.puddle * 3, 0, 0, Math.PI * 2);
            g.fill();
          }
          if (q.ice <= 0) continue;
          const s = size(q);
          const round = clamp(1 - q.ice, 0, 1) * s * 0.45 + 3; // corners soften as it melts
          const top = fy - s * (0.6 + 0.4 * q.ice);
          g.globalCompositeOperation = 'lighter';
          glow(g, x, top + s * 0.4, s * 1.4, COLORS.teal, 0.08);
          g.globalCompositeOperation = 'source-over';
          g.beginPath();
          g.roundRect(x - s / 2, top, s, fy - top, round);
          const ig = g.createLinearGradient(x - s / 2, top, x + s / 2, fy);
          ig.addColorStop(0, rgba('#ffffff', 0.9));
          ig.addColorStop(1, rgba('#a8a8a4', 0.75));
          g.fillStyle = ig;
          g.fill();
          g.strokeStyle = rgba('#141416', 0.9);
          g.lineWidth = 2;
          g.stroke();
          // inner frost line
          g.strokeStyle = rgba('#ffffff', 0.6);
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x - s * 0.3, top + s * 0.15);
          g.lineTo(x - s * 0.3, top + s * 0.45);
          g.stroke();
          // wet sheen running down while melting
          if (q.ice < 1) {
            g.fillStyle = rgba('#e4e4e0', 0.3);
            g.fillRect(x + s * 0.2, top + 4, 2, (fy - top) * 0.7);
          }
        }
      },
    };
  },
};
