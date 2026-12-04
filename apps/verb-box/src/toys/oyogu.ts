// 泳ぐ: a fish made of a chain of segments. Touch somewhere and it swims there, wiggling its tail
// harder the faster it goes. Left alone, it wanders.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, rand, rgba } from '../engine/lib';

const SEG = 14;
const SPEED = 0.55; // top speed, × c.s per second

export const oyogu: ToyDef = {
  hint: 'さわった方へ泳ぐ',
  create(c) {
    const xs = new Float32Array(SEG);
    const ys = new Float32Array(SEG);
    for (let i = 0; i < SEG; i++) {
      xs[i] = c.w / 2 - i * 6;
      ys[i] = c.h * 0.55;
    }
    let heading = 0;
    let speed = 0;
    let wig = 0;
    let tx = c.w / 2;
    let ty = c.h * 0.55;
    let wander = 0;
    const bubbles: { x: number; y: number; r: number; life: number }[] = [];
    const seg = () => c.s * 0.022;
    const area = () => ({ x0: c.w * 0.06, x1: c.w * 0.94, y0: c.h * 0.32, y1: c.h * 0.78 });

    return {
      down(p) {
        c.sound.tone({ freq: 500, to: 700, dur: 0.08, vol: 0.04 });
        tx = p.x;
        ty = p.y;
      },
      update(dt, p) {
        const A = area();
        if (p.down) {
          tx = clamp(p.x, A.x0, A.x1);
          ty = clamp(p.y, A.y0, A.y1);
        } else {
          wander -= dt;
          if (wander <= 0) {
            tx = rand(A.x0, A.x1);
            ty = rand(A.y0, A.y1);
            wander = rand(2, 4);
          }
        }
        const dx = tx - xs[0];
        const dy = ty - ys[0];
        const d = Math.hypot(dx, dy);
        // turn toward the target, a little at a time
        let want = Math.atan2(dy, dx) - heading;
        while (want > Math.PI) want -= TAU;
        while (want < -Math.PI) want += TAU;
        heading += clamp(want, -1, 1) * dt * 4;
        const target = (p.down ? 1 : 0.4) * c.s * SPEED * clamp(d / (c.s * 0.15), 0, 1);
        speed += (target - speed) * Math.min(1, dt * 3);
        wig += dt * (4 + (speed / c.s) * 25);
        // the wiggle swings the head a little, which is what pushes it along
        const sw = Math.sin(wig) * 0.25 * clamp(speed / (c.s * 0.2), 0.2, 1);
        xs[0] += Math.cos(heading + sw) * speed * dt;
        ys[0] += Math.sin(heading + sw) * speed * dt;
        xs[0] = clamp(xs[0], A.x0, A.x1);
        ys[0] = clamp(ys[0], A.y0, A.y1);
        const L = seg();
        for (let i = 1; i < SEG; i++) {
          const ax = xs[i] - xs[i - 1];
          const ay = ys[i] - ys[i - 1];
          const al = Math.hypot(ax, ay) || 1;
          xs[i] = xs[i - 1] + (ax / al) * L;
          ys[i] = ys[i - 1] + (ay / al) * L;
        }
        if (speed > c.s * 0.25 && Math.random() < dt * 4) bubbles.push({ x: xs[0], y: ys[0], r: rand(2, 4), life: 1 });
        if (speed > c.s * 0.3 && c.sound.throttle('oyogu-swish', 260)) c.sound.noise({ freq: 400, q: 1, dur: 0.18, vol: 0.03, type: 'lowpass', attack: 0.05 });
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i];
          b.y -= c.s * 0.12 * dt;
          b.x += Math.sin(b.life * 10) * 0.3;
          b.life -= dt * 0.6;
          if (b.life <= 0 || b.y < A.y0) bubbles.splice(i, 1);
        }
      },
      draw(g) {
        const L = seg();
        g.globalCompositeOperation = 'lighter';
        glow(g, xs[3], ys[3], c.s * 0.22, COLORS.teal, 0.12);
        g.globalCompositeOperation = 'source-over';
        // body: circles that taper toward the tail, outlined first then filled
        const rad = (i: number) => L * (1.6 * Math.sin(((i + 1.5) / (SEG + 1)) * Math.PI) + 0.25);
        for (const pass of [0, 1]) {
          for (let i = SEG - 1; i >= 0; i--) {
            const r = rad(i) + (pass ? 0 : 2);
            g.fillStyle = pass ? `rgb(${230 - i * 6},${230 - i * 6},${226 - i * 6})` : '#141416';
            g.beginPath();
            g.arc(xs[i], ys[i], r, 0, TAU);
            g.fill();
          }
        }
        // tail fin
        const t = SEG - 1;
        const ang = Math.atan2(ys[t] - ys[t - 1], xs[t] - xs[t - 1]);
        const fl = L * 2.6;
        const spread = 0.6 + Math.sin(wig) * 0.25;
        g.fillStyle = '#d2d2cd';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(xs[t], ys[t]);
        g.lineTo(xs[t] + Math.cos(ang - spread) * fl, ys[t] + Math.sin(ang - spread) * fl);
        g.lineTo(xs[t] + Math.cos(ang + spread) * fl, ys[t] + Math.sin(ang + spread) * fl);
        g.closePath();
        g.fill();
        g.stroke();
        // eye
        const ha = Math.atan2(ys[0] - ys[1], xs[0] - xs[1]);
        g.fillStyle = '#141416';
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(xs[0] + Math.cos(ha + s * 1.1) * L * 0.9, ys[0] + Math.sin(ha + s * 1.1) * L * 0.9, Math.max(1.5, L * 0.22), 0, TAU);
          g.fill();
        }
        g.strokeStyle = rgba('#e4e4e0', 0.5);
        g.lineWidth = 1;
        for (const b of bubbles) {
          g.globalAlpha = b.life;
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, TAU);
          g.stroke();
        }
        g.globalAlpha = 1;
      },
    };
  },
};
