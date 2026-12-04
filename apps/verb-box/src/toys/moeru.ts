// 燃える: a row of candles. Touch a wick to light it; the flame flickers and the candle slowly burns down.
// A lit flame next to an unlit wick will catch it after a moment. Swipe fast across a flame to blow it out.
import type { ToyDef } from '../engine/types';
import { COLORS, clamp, glow, rand, rgba } from '../engine/lib';

interface Candle {
  u: number;
  h: number; // remaining height, × c.s
  lit: number; // 0 = out, 1 = burning (eases in)
  on: boolean;
  catchT: number; // time spent next to a lit neighbour
  smoke: number;
}

const BURN = 0.006; // height lost per second while lit
const SPREAD_TIME = 2.5; // seconds before a neighbour catches

export const moeru: ToyDef = {
  hint: 'さわると燃える',
  create(c) {
    const base = () => c.h * 0.78;
    const make = (): Candle[] => [0.18, 0.34, 0.5, 0.66, 0.82].map((u) => ({ u, h: rand(0.16, 0.26), lit: 0, on: false, catchT: 0, smoke: 0 }));
    let candles = make();
    const wick = (k: Candle) => ({ x: c.w * k.u, y: base() - k.h * c.s });
    const light = (k: Candle) => {
      if (k.on || k.h <= 0.02) return;
      k.on = true;
      c.sound.noise({ freq: 1500, to: 600, dur: 0.25, vol: 0.08, type: 'bandpass', q: 0.8, attack: 0.01 });
      c.sound.tone({ freq: 160, dur: 0.3, vol: 0.04, attack: 0.05 });
    };

    return {
      down(p) {
        for (const k of candles) {
          const W = wick(k);
          if (Math.abs(p.x - W.x) < c.s * 0.06 && p.y < base() && p.y > W.y - c.s * 0.1) light(k);
        }
      },
      update(dt, p) {
        for (const k of candles) {
          const W = wick(k);
          // blow out: a quick swipe right over the flame
          if (k.on && p.down && Math.hypot(p.vx, p.vy) > c.s * 2.5 && Math.abs(p.x - W.x) < c.s * 0.08 && Math.abs(p.y - (W.y - c.s * 0.04)) < c.s * 0.08) {
            k.on = false;
            k.smoke = 1;
            c.sound.noise({ freq: 700, dur: 0.3, vol: 0.06, type: 'lowpass', attack: 0.02 });
          }
          k.lit = clamp(k.lit + (k.on ? dt * 3 : -dt * 6), 0, 1);
          if (k.on) {
            k.h = Math.max(0, k.h - BURN * dt);
            if (k.h <= 0.02) {
              k.on = false;
              k.smoke = 1;
            }
          }
          k.smoke = Math.max(0, k.smoke - dt * 0.4);
        }
        // flames reach over to the next wick
        candles.forEach((k, i) => {
          const near = [candles[i - 1], candles[i + 1]].some((n) => n && n.on && n.lit > 0.9);
          k.catchT = !k.on && near ? k.catchT + dt : 0;
          if (k.catchT > SPREAD_TIME) light(k);
        });
        if (candles.some((k) => k.on) && c.sound.throttle('moeru-crackle', 180)) c.sound.noise({ freq: 2000 + Math.random() * 2000, q: 3, dur: 0.02, vol: 0.015 * candles.filter((k) => k.on).length, type: 'bandpass', attack: 0.001 });
        if (candles.every((k) => k.h <= 0.02)) candles = make();
      },
      draw(g) {
        const by = base();
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(c.w * 0.08, by, c.w * 0.84, 1);
        for (const k of candles) {
          const W = wick(k);
          const cw = c.s * 0.06;
          if (k.lit > 0) {
            g.globalCompositeOperation = 'lighter';
            glow(g, W.x, W.y - c.s * 0.03, c.s * 0.25, COLORS.warm, 0.18 * k.lit);
            g.globalCompositeOperation = 'source-over';
          }
          // wax
          const wg = g.createLinearGradient(W.x - cw / 2, 0, W.x + cw / 2, 0);
          wg.addColorStop(0, '#f4f4f0');
          wg.addColorStop(1, '#a8a8a4');
          g.fillStyle = '#141416';
          g.fillRect(W.x - cw / 2 - 2, W.y - 2, cw + 4, by - W.y + 2);
          g.fillStyle = wg;
          g.fillRect(W.x - cw / 2, W.y, cw, by - W.y);
          // wick
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(W.x, W.y);
          g.lineTo(W.x, W.y - c.s * 0.015);
          g.stroke();
          // flame: a teardrop that flickers
          if (k.lit > 0) {
            const fh = c.s * 0.07 * k.lit * (0.9 + Math.sin(c.t * 17 + k.u * 30) * 0.06 + Math.sin(c.t * 7.3 + k.u * 11) * 0.05);
            const fw = c.s * 0.022 * k.lit;
            const sway = Math.sin(c.t * 3 + k.u * 9) * fw * 0.3;
            const fy = W.y - c.s * 0.012;
            g.beginPath();
            g.moveTo(W.x, fy);
            g.bezierCurveTo(W.x - fw, fy, W.x - fw * 0.8, fy - fh * 0.6, W.x + sway, fy - fh);
            g.bezierCurveTo(W.x + fw * 0.8, fy - fh * 0.6, W.x + fw, fy, W.x, fy);
            const fg = g.createLinearGradient(0, fy, 0, fy - fh);
            fg.addColorStop(0, '#ffffff');
            fg.addColorStop(1, rgba('#e4e4e0', 0.4));
            g.fillStyle = fg;
            g.fill();
          }
          // smoke after going out
          if (k.smoke > 0) {
            g.strokeStyle = rgba('#e4e4e0', 0.3 * k.smoke);
            g.lineWidth = 1.5;
            g.beginPath();
            for (let s = 0; s < 12; s++) {
              const y = W.y - s * c.s * 0.012 - (1 - k.smoke) * c.s * 0.05;
              const x = W.x + Math.sin(s * 0.8 + c.t * 3) * s * 0.8;
              s ? g.lineTo(x, y) : g.moveTo(x, y);
            }
            g.stroke();
          }
        }
      },
    };
  },
};
