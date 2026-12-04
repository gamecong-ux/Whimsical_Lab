// 転がる: hold and move left/right to tilt the board; the balls roll downhill and bump into each other.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, damp, glow, rgba } from '../engine/lib';

interface Ball {
  s: number; // position along the board (px from the middle)
  v: number;
  r: number;
  spin: number;
}

const MAX_TILT = 0.32; // radians

export const korogaru: ToyDef = {
  hint: '傾けると転がる',
  create(c) {
    let tilt = 0;
    let target = 0;
    const balls: Ball[] = [0.03, 0.045, 0.06].map((k, i) => ({ s: (i - 1) * c.s * 0.25, v: 0, r: c.s * k, spin: 0 }));
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.6;
    const L = () => Math.min(c.w * 0.44, c.s * 0.75);

    return {
      down(p) {
        target = clamp((p.x - cx()) / L(), -1, 1) * MAX_TILT;
      },
      move(p) {
        if (p.down) target = clamp((p.x - cx()) / L(), -1, 1) * MAX_TILT;
      },
      up() {
        target = 0;
      },
      update(dt) {
        tilt = damp(tilt, target, 6, dt);
        const g = c.s * 2.4;
        const half = L();
        const sub = 4;
        for (let k = 0; k < sub; k++) {
          const h = dt / sub;
          for (const b of balls) {
            // Rolling ball: 5/7 of gravity along the slope, a little rolling friction.
            b.v += g * Math.sin(tilt) * (5 / 7) * h;
            b.v *= Math.exp(-0.35 * h);
            b.s += b.v * h;
            const lim = half - b.r - c.s * 0.02;
            if (Math.abs(b.s) > lim) {
              b.s = Math.sign(b.s) * lim;
              if (Math.abs(b.v) > c.s * 0.15 && c.sound.throttle('koro-wall', 60)) {
                c.sound.tone({ freq: 160 + 2400 / (b.r + 10), dur: 0.12, vol: Math.min(0.14, Math.abs(b.v) / (c.s * 10)), type: 'triangle' });
              }
              b.v = -b.v * 0.45;
            }
          }
          // Balls bump along the board (1D collisions, heavier = bigger).
          balls.sort((a, b) => a.s - b.s);
          for (let i = 0; i + 1 < balls.length; i++) {
            const a = balls[i];
            const b = balls[i + 1];
            const gap = b.s - a.s - (a.r + b.r);
            if (gap >= 0) continue;
            const ma = a.r * a.r;
            const mb = b.r * b.r;
            a.s += gap * (mb / (ma + mb));
            b.s -= gap * (ma / (ma + mb));
            const rv = b.v - a.v;
            if (rv < 0) {
              const j = (-(1 + 0.5) * rv) / (1 / ma + 1 / mb);
              a.v -= j / ma;
              b.v += j / mb;
              if (-rv > c.s * 0.1 && c.sound.throttle('koro-hit', 50)) {
                c.sound.tone({ freq: 700 + Math.random() * 300, dur: 0.06, vol: Math.min(0.1, -rv / (c.s * 8)), type: 'triangle' });
              }
            }
          }
        }
        for (const b of balls) b.spin += (b.v / b.r) * dt;
        const fast = balls.reduce((m, b) => Math.max(m, Math.abs(b.v)), 0) / c.s;
        if (fast > 0.08 && c.sound.throttle('koro-roll', 110)) {
          c.sound.noise({ freq: 180 + fast * 300, q: 1.2, dur: 0.14, vol: Math.min(0.06, fast * 0.05), type: 'lowpass', attack: 0.03 });
        }
      },
      draw(g) {
        const half = L();
        const th = c.s * 0.035;
        g.save();
        g.translate(cx(), cy());
        g.rotate(tilt);
        // pivot
        g.fillStyle = '#232325';
        g.beginPath();
        g.moveTo(0, th);
        g.lineTo(-c.s * 0.05, th + c.s * 0.09);
        g.lineTo(c.s * 0.05, th + c.s * 0.09);
        g.closePath();
        g.save();
        g.rotate(-tilt);
        g.fill();
        g.restore();
        // board: a long block
        g.fillStyle = '#141416';
        g.fillRect(-half, 0, half * 2, th);
        g.fillStyle = '#3a3a3d';
        g.fillRect(-half + 2, 2, half * 2 - 4, th - 4);
        g.fillStyle = '#505054';
        g.fillRect(-half + 2, 2, half * 2 - 4, 3);
        g.fillStyle = '#e4e4e0';
        g.fillRect(-half - 4, -c.s * 0.04, 6, c.s * 0.04 + th);
        g.fillRect(half - 2, -c.s * 0.04, 6, c.s * 0.04 + th);
        // balls
        for (const b of balls) {
          g.save();
          g.translate(b.s, -b.r);
          g.globalCompositeOperation = 'lighter';
          glow(g, 0, 0, b.r * 2.4, COLORS.warm, 0.12);
          g.globalCompositeOperation = 'source-over';
          g.rotate(b.spin);
          const bg = g.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(1, '#9a9a96');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(0, 0, b.r, 0, TAU);
          g.fill();
          // a stripe so you can see it roll
          g.strokeStyle = rgba('#141416', 0.7);
          g.lineWidth = Math.max(1.5, b.r * 0.12);
          g.beginPath();
          g.moveTo(-b.r * 0.8, 0);
          g.lineTo(b.r * 0.8, 0);
          g.stroke();
          g.restore();
        }
        g.restore();
      },
    };
  },
};
