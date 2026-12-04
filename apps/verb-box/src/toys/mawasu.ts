// 回す: drag around the disc to spin it; let go and it keeps turning.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, circle, glow, rand, rgba } from '../engine/lib';

const NOTCHES = 16;

export const mawasu: ToyDef = {
  hint: '円を描いて回す',
  create(c) {
    let angle = 0;
    let omega = 0;
    let grabbing = false;
    let lastA = 0;
    let acc = 0;
    let notch = 0;
    const sparks: { x: number; y: number; vx: number; vy: number; a: number }[] = [];
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.55;
    const R = () => c.s * 0.3;
    const at = (x: number, y: number) => Math.atan2(y - cy(), x - cx());

    return {
      down(p) {
        grabbing = true;
        lastA = at(p.x, p.y);
        acc = 0;
      },
      move(p) {
        if (!grabbing) return;
        const a = at(p.x, p.y);
        let d = a - lastA;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        lastA = a;
        // Near the centre the angle jumps around; damp it there.
        const near = Math.min(1, Math.hypot(p.x - cx(), p.y - cy()) / (R() * 0.25));
        acc += d * near;
      },
      up() {
        grabbing = false;
      },
      update(dt) {
        if (grabbing) {
          angle += acc;
          if (dt > 0) omega += (acc / dt - omega) * 0.35;
          acc = 0;
          omega *= Math.exp(-3 * dt);
        } else {
          angle += omega * dt;
          omega *= Math.exp(-0.32 * dt);
        }
        const n = Math.floor(angle / (TAU / NOTCHES));
        if (n !== notch) {
          notch = n;
          const sp = Math.abs(omega);
          if (c.sound.throttle('mawasu-tick', 28)) {
            c.sound.tone({ freq: 520 + Math.min(sp, 30) * 40, dur: 0.04, type: 'triangle', vol: Math.min(0.09, 0.03 + sp * 0.004) });
          }
        }
        if (Math.abs(omega) > 7) {
          const a = rand(0, TAU);
          const r = R();
          const x = cx() + Math.cos(a) * r;
          const y = cy() + Math.sin(a) * r;
          const tv = omega * r * 0.25;
          sparks.push({ x, y, vx: -Math.sin(a) * tv, vy: Math.cos(a) * tv, a: 1 });
        }
        for (const s of sparks) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.a -= dt * 1.6;
        }
        while (sparks.length && sparks[0].a <= 0) sparks.shift();
      },
      draw(g) {
        const x0 = cx();
        const y0 = cy();
        const r = R();
        const sp = Math.min(1, Math.abs(omega) / 20);
        g.globalCompositeOperation = 'lighter';
        glow(g, x0, y0, r * 1.6, COLORS.violet, 0.12 + sp * 0.25);
        for (const s of sparks) glow(g, s.x, s.y, c.s * 0.012, COLORS.violet, s.a * 0.8);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = rgba('#1e1e20', 0.7);
        circle(g, x0, y0, r);
        g.fill();
        g.lineWidth = 1.5;
        for (const rr of [1, 0.72, 0.3]) {
          g.strokeStyle = rgba(COLORS.violet, rr === 1 ? 0.8 : 0.3);
          circle(g, x0, y0, r * rr);
          g.stroke();
        }
        // Spokes with ghost copies when spinning fast (motion blur).
        const ghosts = Math.abs(omega) > 2 ? 5 : 1;
        for (let k = 0; k < ghosts; k++) {
          const a0 = angle - omega * 0.008 * k;
          const alpha = k === 0 ? 0.75 : 0.25 / k;
          g.strokeStyle = rgba(COLORS.text, alpha);
          g.beginPath();
          for (let i = 0; i < NOTCHES; i++) {
            const a = a0 + (i * TAU) / NOTCHES;
            const inner = i % 4 === 0 ? 0.3 : 0.72;
            g.moveTo(x0 + Math.cos(a) * r * inner, y0 + Math.sin(a) * r * inner);
            g.lineTo(x0 + Math.cos(a) * r * 0.94, y0 + Math.sin(a) * r * 0.94);
          }
          g.stroke();
          const mx = x0 + Math.cos(a0) * r * 0.86;
          const my = y0 + Math.sin(a0) * r * 0.86;
          g.fillStyle = rgba(COLORS.warm, k === 0 ? 1 : alpha);
          circle(g, mx, my, r * 0.05);
          g.fill();
        }
        g.globalCompositeOperation = 'lighter';
        glow(g, x0 + Math.cos(angle) * r * 0.86, y0 + Math.sin(angle) * r * 0.86, r * 0.25, COLORS.warm, 0.4);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = rgba(COLORS.text, 0.85);
        circle(g, x0, y0, r * 0.06);
        g.fill();
      },
    };
  },
};
