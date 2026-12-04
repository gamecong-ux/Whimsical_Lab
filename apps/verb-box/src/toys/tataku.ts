// 叩く: a set of drums, big to small. Tap them; the skin dents and rings, the big ones boom low, the small ones snap.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, glow, rgba } from '../engine/lib';

interface Drum {
  u: number; // centre x as a fraction of the width
  v: number; // centre y as a fraction of the height
  k: number; // size, × c.s
  freq: number;
  hit: number; // 1 right after a hit
  hx: number; // where it was hit, relative to the centre (−1..1)
  hy: number;
  rings: { r: number; a: number }[];
}

export const tataku: ToyDef = {
  hint: 'リズムよく叩く',
  create(c) {
    const drums: Drum[] = [
      { u: 0.3, v: 0.64, k: 0.17, freq: 70, hit: 0, hx: 0, hy: 0, rings: [] },
      { u: 0.72, v: 0.66, k: 0.13, freq: 110, hit: 0, hx: 0, hy: 0, rings: [] },
      { u: 0.24, v: 0.4, k: 0.1, freq: 170, hit: 0, hx: 0, hy: 0, rings: [] },
      { u: 0.52, v: 0.42, k: 0.085, freq: 240, hit: 0, hx: 0, hy: 0, rings: [] },
      { u: 0.78, v: 0.4, k: 0.07, freq: 330, hit: 0, hx: 0, hy: 0, rings: [] },
    ];
    const R = (d: Drum) => Math.min(c.s * d.k, c.w * d.k * 0.9);
    const pos = (d: Drum) => ({ x: c.w * d.u, y: c.h * d.v });

    return {
      down(p) {
        for (const d of drums) {
          const { x, y } = pos(d);
          const r = R(d);
          const dd = Math.hypot(p.x - x, p.y - y);
          if (dd > r) continue;
          d.hit = 1;
          d.hx = (p.x - x) / r;
          d.hy = (p.y - y) / r;
          d.rings.push({ r: dd, a: 1 });
          // The middle sounds deep and full; the edge sounds higher and thinner.
          const edge = dd / r;
          c.sound.tone({ freq: d.freq * (1 + edge * 0.3) * 1.6, to: d.freq * (1 + edge * 0.3), dur: 0.25 + d.k * 2, vol: 0.22 * (1 - edge * 0.4) });
          c.sound.noise({ freq: 400 + d.freq * 6 + edge * 2000, q: 1.2, dur: 0.06 + edge * 0.06, vol: 0.08 + edge * 0.06, type: 'bandpass', attack: 0.001 });
          return;
        }
      },
      update(dt) {
        for (const d of drums) {
          d.hit = Math.max(0, d.hit - dt * 5);
          for (let i = d.rings.length - 1; i >= 0; i--) {
            const r = d.rings[i];
            r.r += c.s * 0.5 * dt;
            r.a -= dt * 2.2;
            if (r.a <= 0) d.rings.splice(i, 1);
          }
        }
      },
      draw(g) {
        for (const d of drums) {
          const { x, y } = pos(d);
          const r = R(d);
          const depth = r * 0.45;
          if (d.hit > 0) {
            g.globalCompositeOperation = 'lighter';
            glow(g, x, y, r * 2, COLORS.warm, d.hit * 0.3);
            g.globalCompositeOperation = 'source-over';
          }
          // shell (seen slightly from above)
          g.fillStyle = '#141416';
          g.fillRect(x - r - 2, y, r * 2 + 4, depth + 2);
          g.beginPath();
          g.ellipse(x, y + depth, r + 2, r * 0.35 + 2, 0, 0, Math.PI);
          g.fill();
          g.fillStyle = '#3a3a3d';
          g.fillRect(x - r, y, r * 2, depth);
          g.beginPath();
          g.ellipse(x, y + depth, r, r * 0.35, 0, 0, Math.PI);
          g.fill();
          g.strokeStyle = '#505054';
          g.lineWidth = 2;
          for (let k = -2; k <= 2; k++) {
            g.beginPath();
            g.moveTo(x + k * r * 0.4, y + 2);
            g.lineTo(x + k * r * 0.4 + r * 0.2, y + depth);
            g.stroke();
          }
          // skin: dents toward where it was hit
          const dent = d.hit * r * 0.08;
          const sg = g.createRadialGradient(x + d.hx * r * 0.5, y + d.hy * r * 0.17, 1, x, y, r);
          sg.addColorStop(0, d.hit > 0 ? '#c8c8c4' : '#f0f0ec');
          sg.addColorStop(1, '#d6d6d1');
          g.fillStyle = '#141416';
          g.beginPath();
          g.ellipse(x, y, r + 2, r * 0.35 + 2, 0, 0, TAU);
          g.fill();
          g.fillStyle = sg;
          g.beginPath();
          g.ellipse(x, y + dent * 0.3, r, r * 0.35, 0, 0, TAU);
          g.fill();
          // rings travelling out on the skin
          for (const rr of d.rings) {
            if (rr.r > r) continue;
            g.strokeStyle = rgba('#141416', rr.a * 0.4);
            g.lineWidth = 1.5;
            g.beginPath();
            g.ellipse(x + d.hx * r * (1 - rr.r / r) * 0.6, y + d.hy * r * 0.35 * (1 - rr.r / r) * 0.6, rr.r, rr.r * 0.35, 0, 0, TAU);
            g.stroke();
          }
        }
      },
    };
  },
};
