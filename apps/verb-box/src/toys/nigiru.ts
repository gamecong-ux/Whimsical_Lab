// 握る: a squishy ball. Press and hold on it to squeeze; it bulges out between your fingers.
// Let go and it springs back with a wobble.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, rgba } from '../engine/lib';

const SQUEEZE_SPEED = 2.2; // how fast holding squeezes it (per second)
const SPRING = 90;
const DAMP_K = 7;

export const nigiru: ToyDef = {
  hint: '押さえて握る',
  create(c) {
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.56;
    const R = () => c.s * 0.19;
    let sq = 0; // 0 = round, 1 = squeezed tight
    let v = 0;
    let held = false;
    let ang = 0; // which way the fingers press (from where you pressed)
    let creak = 0;

    return {
      down(p) {
        if (Math.hypot(p.x - cx(), p.y - cy()) < R() * 1.2) {
          held = true;
          ang = Math.atan2(p.y - cy(), p.x - cx());
          c.sound.noise({ freq: 400, dur: 0.08, vol: 0.08, type: 'lowpass', attack: 0.01 });
        }
      },
      up() {
        if (held && sq > 0.3) c.sound.tone({ freq: 200, to: 480, dur: 0.18, vol: 0.08, type: 'sine' });
        held = false;
      },
      update(dt) {
        if (held) {
          const before = sq;
          sq = Math.min(1, sq + SQUEEZE_SPEED * dt * (1 - sq * 0.6));
          v = 0;
          creak += sq - before;
          if (creak > 0.06) {
            creak = 0;
            c.sound.noise({ freq: 600 + sq * 900, q: 3, dur: 0.06, vol: 0.06, type: 'bandpass', attack: 0.01 });
          }
        } else {
          v += (-sq * SPRING - v * DAMP_K) * dt;
          sq += v * dt;
          sq = clamp(sq, -0.35, 1);
        }
      },
      draw(g) {
        const r = R();
        const x = cx();
        const y = cy();
        g.globalCompositeOperation = 'lighter';
        glow(g, x, y, r * 2.2, COLORS.warm, 0.08 + Math.max(0, sq) * 0.18);
        g.globalCompositeOperation = 'source-over';
        // Shape: pinched along the press direction, bulging in lumps between the "fingers".
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        g.beginPath();
        const N = 64;
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * TAU;
          const pinch = 1 - sq * 0.38 * Math.abs(Math.cos(a)) ** 1.5;
          const bulge = 1 + sq * 0.3 * Math.abs(Math.sin(a)) ** 2 + sq * 0.07 * Math.max(0, Math.cos(a * 4 + Math.PI)) * Math.abs(Math.sin(a));
          const rr = r * pinch * bulge;
          i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
        const bg = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.2);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(1, '#8e8e8a');
        g.fillStyle = bg;
        g.fill();
        g.strokeStyle = '#141416';
        g.lineWidth = 2.5;
        g.stroke();
        // finger marks while squeezing
        if (sq > 0.05) {
          g.strokeStyle = rgba('#141416', 0.35 * sq);
          g.lineWidth = 2;
          for (const side of [-1, 1]) for (let f = -1; f <= 1; f++) {
            const fx = side * r * (1 - sq * 0.36) * 0.9;
            g.beginPath();
            g.moveTo(fx, f * r * 0.22 - r * 0.06);
            g.lineTo(fx - side * r * 0.08 * sq, f * r * 0.22 + r * 0.06);
            g.stroke();
          }
        }
        g.restore();
      },
    };
  },
};
