// 剥がす: grab the sticker near a corner and pull; it peels back. Peel far enough and it comes off
// and falls away, and a new sticker appears. Let go early and it sticks back down.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, easeOut, rgba } from '../engine/lib';
import { clipHalfPlane, reflect, type Vec } from '../engine/geom';

// How far the grabbed corner must travel along the diagonal (1 = to the opposite corner) before it comes off.
// The fold sits halfway between, so 2 would be peeled completely; 1.8 leaves only a sliver stuck.
const PEEL_OFF = 1.8;
const GAIN = 1.8; // the corner moves this much faster than your finger, so a full peel fits on screen
const LIFT_SQUEEZE = 0.55; // how long the lifted flap looks (1 = lying flat)

export const hagasu: ToyDef = {
  hint: '角をつかんで剥がす',
  create(c) {
    let C: Vec | null = null; // grabbed corner
    let P: Vec = { x: 0, y: 0 };
    let start: Vec = { x: 0, y: 0 };
    let held = false;
    let back = false; // easing back after an early release
    let falling: { t: number; vx: number; vr: number } | null = null;
    let appear = 1;
    let motif = 0;
    let moved = 0;

    const rect = () => {
      const S = Math.min(c.w * 0.5, c.h * 0.4);
      return { x0: c.w / 2 - S / 2, y0: c.h * 0.56 - S / 2, S };
    };
    const corners = (): Vec[] => {
      const { x0, y0, S } = rect();
      return [{ x: x0, y: y0 }, { x: x0 + S, y: y0 }, { x: x0 + S, y: y0 + S }, { x: x0, y: y0 + S }];
    };
    const progress = () => {
      if (!C) return 0;
      const cs = corners();
      const i = cs.findIndex((q) => q.x === C!.x && q.y === C!.y);
      const D = cs[(i + 2) % 4];
      const dx = D.x - C.x;
      const dy = D.y - C.y;
      return ((P.x - C.x) * dx + (P.y - C.y) * dy) / (dx * dx + dy * dy);
    };

    const drawMotif = (g: CanvasRenderingContext2D) => {
      const { x0, y0, S } = rect();
      const cx = x0 + S / 2;
      const cy = y0 + S / 2;
      g.fillStyle = '#e8e8e4';
      g.fillRect(x0, y0, S, S);
      g.fillStyle = '#2a2a2c';
      g.strokeStyle = '#2a2a2c';
      g.lineWidth = S * 0.05;
      const k = motif % 4;
      g.beginPath();
      if (k === 0) {
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 ? S * 0.14 : S * 0.32;
          if (i) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
      } else if (k === 1) {
        g.arc(cx, cy, S * 0.28, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(cx, cy, S * 0.1, 0, TAU);
        g.fill();
      } else if (k === 2) {
        g.moveTo(cx, cy - S * 0.3);
        g.lineTo(cx + S * 0.3, cy + S * 0.24);
        g.lineTo(cx - S * 0.3, cy + S * 0.24);
        g.closePath();
        g.fill();
      } else {
        g.fillRect(cx - S * 0.26, cy - S * 0.07, S * 0.52, S * 0.14);
        g.fillRect(cx - S * 0.07, cy - S * 0.26, S * 0.14, S * 0.52);
      }
      g.strokeStyle = 'rgba(20,20,22,0.9)';
      g.lineWidth = 2;
      g.strokeRect(x0 + 1, y0 + 1, S - 2, S - 2);
    };

    return {
      down(p) {
        if (falling || appear < 1) return;
        const { x0, y0, S } = rect();
        const pad = c.s * 0.05;
        if (p.x < x0 - pad || p.x > x0 + S + pad || p.y < y0 - pad || p.y > y0 + S + pad) return;
        let best = corners()[0];
        for (const q of corners()) if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y)) best = q;
        if (!back || !C) {
          C = best;
          P = { ...best };
        }
        start = { x: p.x - (P.x - C.x) / GAIN, y: p.y - (P.y - C.y) / GAIN };
        held = true;
        back = false;
      },
      move(p) {
        if (!held || !C) return;
        const np = { x: C.x + (p.x - start.x) * GAIN, y: C.y + (p.y - start.y) * GAIN };
        moved += Math.hypot(np.x - P.x, np.y - P.y);
        P = np;
        if (moved > c.s * 0.012 && c.sound.throttle('hagasu-peel', 45)) {
          moved = 0;
          c.sound.noise({ freq: 1800 + Math.random() * 1500, q: 2, dur: 0.05, vol: 0.06, type: 'bandpass', attack: 0.002 });
        }
        if (progress() > PEEL_OFF) {
          held = false;
          falling = { t: 0, vx: (P.x - C.x) * 0.4, vr: P.x > C.x ? 2 : -2 };
          // coming off: just a soft, airy release instead of a sharp snap
          c.sound.noise({ freq: 900, to: 500, q: 0.7, dur: 0.35, vol: 0.035, type: 'lowpass', attack: 0.06 });
        }
      },
      up() {
        if (!held) return;
        held = false;
        back = true;
      },
      update(dt) {
        if (back && C) {
          P = { x: damp(P.x, C.x, 8, dt), y: damp(P.y, C.y, 8, dt) };
          if (Math.hypot(P.x - C.x, P.y - C.y) < 0.5) {
            back = false;
            C = null;
            c.sound.tone({ freq: 200, to: 150, dur: 0.08, vol: 0.04 });
          }
        }
        if (falling) {
          falling.t += dt;
          if (falling.t > 1.1) {
            falling = null;
            C = null;
            motif++;
            appear = 0;
          }
        }
        if (appear < 1) appear = Math.min(1, appear + dt * 2.5);
      },
      draw(g) {
        const { x0, y0, S } = rect();
        // The surface where the sticker sits: a faint sticky mark.
        g.fillStyle = 'rgba(228,228,224,0.06)';
        g.fillRect(x0, y0, S, S);
        g.strokeStyle = 'rgba(228,228,224,0.18)';
        g.setLineDash([3, 5]);
        g.strokeRect(x0 + 0.5, y0 + 0.5, S - 1, S - 1);
        g.setLineDash([]);

        if (falling) {
          const t = falling.t;
          g.save();
          g.globalAlpha = clamp(1 - t / 1.1, 0, 1);
          g.translate(x0 + S / 2 + falling.vx * t, y0 + S / 2 + c.s * 1.6 * t * t);
          g.rotate(falling.vr * t);
          g.scale(1 - t * 0.2, 1 - t * 0.2);
          g.translate(-(x0 + S / 2), -(y0 + S / 2));
          drawMotif(g);
          g.restore();
          return;
        }
        if (appear < 1) {
          const k = easeOut(appear);
          g.save();
          g.globalAlpha = k;
          g.translate(x0 + S / 2, y0 + S / 2);
          g.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
          g.translate(-(x0 + S / 2), -(y0 + S / 2));
          drawMotif(g);
          g.restore();
          return;
        }
        if (!C || Math.hypot(P.x - C.x, P.y - C.y) < 0.5) {
          drawMotif(g);
          return;
        }
        const len = Math.hypot(P.x - C.x, P.y - C.y);
        const n = { x: (P.x - C.x) / len, y: (P.y - C.y) / len };
        const M = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
        const poly = corners();
        const stuck = clipHalfPlane(poly, M, n, 1);
        // The peeled part is lifted toward you, so it looks shorter than it is: squeeze it toward the fold line.
        const flap = clipHalfPlane(poly, M, n, -1).map((q) => {
          const r = reflect(q, M, n);
          const d = (r.x - M.x) * n.x + (r.y - M.y) * n.y;
          return { x: r.x - n.x * d * (1 - LIFT_SQUEEZE), y: r.y - n.y * d * (1 - LIFT_SQUEEZE) };
        });
        const path = (pts: Vec[]) => {
          g.beginPath();
          pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.closePath();
        };
        if (stuck.length > 2) {
          g.save();
          path(stuck);
          g.clip();
          drawMotif(g);
          g.restore();
        }
        if (flap.length > 2) {
          // The peeled part shows its sticky grey back, lifted with a shadow.
          g.save();
          g.shadowColor = 'rgba(0,0,0,0.5)';
          g.shadowBlur = 14;
          g.shadowOffsetY = 4;
          path(flap);
          const gr = g.createLinearGradient(M.x, M.y, M.x + n.x * len * 0.5 * LIFT_SQUEEZE, M.y + n.y * len * 0.5 * LIFT_SQUEEZE);
          gr.addColorStop(0, '#9a9a96');
          gr.addColorStop(1, '#c8c8c4');
          g.fillStyle = gr;
          g.fill();
          g.restore();
          g.strokeStyle = rgba('#141416', 0.8);
          g.lineWidth = 1.5;
          path(flap);
          g.stroke();
        }
      },
    };
  },
};
