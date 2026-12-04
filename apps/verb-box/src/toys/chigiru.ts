// ちぎる: pinch the dough and pull a piece away until it tears off.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, circle, clamp, dist, glow, rgba } from '../engine/lib';

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  sq: number;
  sv: number;
  age: number;
}

const DOUGH = '#e6e6e2';

export const chigiru: ToyDef = {
  hint: 'つまんでちぎる',
  create(c) {
    const R0 = () => c.s * 0.17;
    let R = R0();
    let wob = 0;
    let wv = 0;
    let grab: { x: number; y: number; r: number } | null = null;
    let back: { x: number; y: number; r: number } | null = null;
    const pieces: Piece[] = [];
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.46;
    const floor = () => c.h * 0.8;
    const limit = () => R + (grab ? grab.r : 0) * 2.4;

    const neck = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
      const d = dist(x, y, cx(), cy());
      if (d < 1) return;
      const ux = (x - cx()) / d;
      const uy = (y - cy()) / d;
      const qx = -uy;
      const qy = ux;
      const t = clamp((d - R * 0.6) / (limit() - R * 0.6), 0, 1);
      const w1 = r * 0.95;
      const wn = r * 0.75 * (1 - t) ** 1.3 + 0.6;
      const ax = cx() + ux * R * 0.7;
      const ay = cy() + uy * R * 0.7;
      const mx = (ax + x) / 2;
      const my = (ay + y) / 2;
      g.beginPath();
      g.moveTo(ax + qx * w1 * 1.3, ay + qy * w1 * 1.3);
      g.quadraticCurveTo(mx + qx * wn, my + qy * wn, x + qx * r * 0.8, y + qy * r * 0.8);
      g.lineTo(x - qx * r * 0.8, y - qy * r * 0.8);
      g.quadraticCurveTo(mx - qx * wn, my - qy * wn, ax - qx * w1 * 1.3, ay - qy * w1 * 1.3);
      g.closePath();
      g.fill();
    };

    return {
      down(p) {
        if (dist(p.x, p.y, cx(), cy()) > R * 1.05 || R < R0() * 0.45) return;
        grab = { x: p.x, y: p.y, r: R * 0.36 };
        back = null;
        c.sound.tone({ freq: 160, to: 120, dur: 0.1, vol: 0.06, type: 'triangle' });
      },
      move(p) {
        if (!grab) return;
        grab.x = p.x;
        grab.y = p.y;
        const d = dist(p.x, p.y, cx(), cy());
        if (c.sound.throttle('chigiru-pull', 90)) {
          const t = clamp(d / limit(), 0, 1);
          c.sound.tone({ freq: 90 + t * 170, dur: 0.1, vol: 0.03, type: 'triangle', attack: 0.03 });
        }
        if (d > limit()) {
          pieces.push({ x: grab.x, y: grab.y, vx: p.vx * 0.4, vy: p.vy * 0.4, r: grab.r, sq: 1, sv: 3, age: 0 });
          R = Math.sqrt(Math.max(R * R - grab.r * grab.r, (R0() * 0.3) ** 2));
          wv = 4;
          grab = null;
          c.sound.noise({ freq: 1900, q: 1.5, dur: 0.07, vol: 0.3, attack: 0.001 });
          c.sound.tone({ freq: 520, to: 180, dur: 0.12, vol: 0.14 });
          if (pieces.length > 16) pieces.shift();
        }
      },
      up() {
        if (grab) {
          back = grab;
          grab = null;
          c.sound.tone({ freq: 220, to: 120, dur: 0.15, vol: 0.06 });
        }
      },
      update(dt) {
        if (!grab) R += (R0() - R) * dt * 0.12;
        wv += -wob * 160 * dt;
        wv *= Math.exp(-5 * dt);
        wob += wv * dt;
        if (back) {
          back.x += (cx() - back.x) * Math.min(1, dt * 10);
          back.y += (cy() - back.y) * Math.min(1, dt * 10);
          if (dist(back.x, back.y, cx(), cy()) < R * 0.4) back = null;
        }
        const fl = floor();
        for (const q of pieces) {
          q.age += dt;
          q.vy += c.s * 2.6 * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.sv += (1 - q.sq) * 260 * dt;
          q.sv *= Math.exp(-8 * dt);
          q.sq += q.sv * dt;
          if (q.y > fl - q.r) {
            q.y = fl - q.r;
            if (q.vy > c.s * 0.3) {
              const imp = Math.min(1, q.vy / (c.s * 2.5));
              q.sq = 1 - 0.35 * imp;
              q.sv = 0;
              c.sound.tone({ freq: 170, to: 80, dur: 0.12, vol: 0.05 + imp * 0.12 });
            }
            q.vy *= -0.25;
            q.vx *= Math.exp(-6 * dt);
          }
          if (q.x < q.r) { q.x = q.r; q.vx = Math.abs(q.vx) * 0.4; }
          if (q.x > c.w - q.r) { q.x = c.w - q.r; q.vx = -Math.abs(q.vx) * 0.4; }
        }
        for (let i = 0; i < pieces.length; i++) {
          for (let j = i + 1; j < pieces.length; j++) {
            const a = pieces[i];
            const b = pieces[j];
            const d = dist(a.x, a.y, b.x, b.y) || 0.01;
            const min = a.r + b.r;
            if (d >= min) continue;
            const nx = (b.x - a.x) / d;
            const ny = (b.y - a.y) / d;
            const ov = (min - d) / 2;
            a.x -= nx * ov;
            a.y -= ny * ov;
            b.x += nx * ov;
            b.y += ny * ov;
          }
        }
      },
      draw(g, c2) {
        g.globalCompositeOperation = 'lighter';
        glow(g, cx(), cy(), R * 2.2, COLORS.pink, 0.14);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = rgba('#000000', 0.35);
        g.fillRect(0, floor(), c.w, 1);
        const fill = (x: number, y: number, r: number) => {
          const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.3);
          gr.addColorStop(0, '#ffffff');
          gr.addColorStop(0.5, DOUGH);
          gr.addColorStop(1, '#9a9a96');
          return gr;
        };
        for (const q of pieces) {
          g.save();
          g.translate(q.x, q.y + q.r);
          g.scale(1 / Math.sqrt(q.sq), q.sq);
          g.fillStyle = fill(0, -q.r, q.r);
          circle(g, 0, -q.r, q.r);
          g.fill();
          g.restore();
        }
        g.fillStyle = fill(cx(), cy(), R);
        const tear = grab ?? back;
        if (tear) {
          neck(g, tear.x, tear.y, tear.r);
          circle(g, tear.x, tear.y, tear.r);
          g.fill();
        }
        g.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * TAU;
          const rr = R * (1 + wob * 0.06 * Math.sin(a * 3 + c2.t * 4) + 0.012 * Math.sin(a * 5 + c2.t));
          const x = cx() + Math.cos(a) * rr;
          const y = cy() + Math.sin(a) * rr;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.closePath();
        g.fill();
      },
    };
  },
};
