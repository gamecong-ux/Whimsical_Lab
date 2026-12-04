// 曲げる: wires standing up from a base. Grab one near the top and pull; it bends where you pull it
// and keeps the bend when you let go, with only a tiny spring back.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, rgba } from '../engine/lib';

const N = 16; // joints per wire
const GRAB_R = 0.06; // × c.s: how close to the tip knob you must press
const SPRING_BACK = 0.12;
const FOLLOW_STEPS = 30; // more steps = the tip keeps up with your finger more exactly
const MAX_JOINT = 0.9; // sharpest bend at any one joint (radians) // how much of the last bend springs back on release

interface Wire {
  u: number;
  ang: Float32Array; // bend at each joint (radians, relative)
  rest: Float32Array; // kept shape
}

export const mageru: ToyDef = {
  hint: 'つかんで曲げる',
  create(c) {
    const base = () => c.h * 0.78;
    const L = () => Math.min(c.h * 0.42, c.s * 0.55) / N;
    const wires: Wire[] = [0.3, 0.5, 0.7].map((u) => ({ u, ang: new Float32Array(N), rest: new Float32Array(N) }));
    let held: Wire | null = null;
    let tx = 0;
    let ty = 0;
    let creak = 0;

    const points = (w: Wire) => {
      const pts: { x: number; y: number }[] = [{ x: c.w * w.u, y: base() }];
      let a = -Math.PI / 2;
      for (let i = 0; i < N; i++) {
        a += w.ang[i];
        const q = pts[i];
        pts.push({ x: q.x + Math.cos(a) * L(), y: q.y + Math.sin(a) * L() });
      }
      return pts;
    };

    return {
      down(p) {
        // only the knob at the tip can be grabbed
        held = null;
        let best = GRAB_R * c.s;
        for (const w of wires) {
          const tip = points(w)[N];
          const d = Math.hypot(tip.x - p.x, tip.y - p.y);
          if (d < best) {
            best = d;
            held = w;
          }
        }
        tx = p.x;
        ty = p.y;
      },
      move(p) {
        tx = p.x;
        ty = p.y;
      },
      up() {
        if (held) {
          for (let i = 0; i < N; i++) held.ang[i] = held.rest[i] = held.ang[i] - (held.ang[i] - held.rest[i]) * SPRING_BACK;
          c.sound.tone({ freq: 420, to: 380, dur: 0.12, vol: 0.05, type: 'triangle' });
        }
        held = null;
      },
      update() {
        if (!held) return;
        // Bend toward the finger: nudge every joint (more near the base, where wire bends most)
        // in the direction that brings the tip closer. A few small steps of "follow the target".
        const w = held;
        let moved = 0;
        // Bring the tip onto the finger: turn each joint, tip to base, so the tip points at the finger
        // (recomputing the shape after every joint). Joints near the base turn a little less, like real wire.
        for (let it = 0; it < FOLLOW_STEPS; it++) {
          for (let i = N - 1; i >= 0; i--) {
            const pts = points(w);
            const tip = pts[N];
            const j = pts[i];
            const a1 = Math.atan2(tip.y - j.y, tip.x - j.x);
            const a2 = Math.atan2(ty - j.y, tx - j.x);
            let d = a2 - a1;
            while (d > Math.PI) d -= TAU;
            while (d < -Math.PI) d += TAU;
            const before = w.ang[i];
            w.ang[i] = clamp(w.ang[i] + d * (0.35 + 0.35 * (i / N)), -MAX_JOINT, MAX_JOINT);
            moved += Math.abs(w.ang[i] - before);
          }
          const tip = points(w)[N];
          if (Math.hypot(tip.x - tx, tip.y - ty) < 0.5) break;
        }
        creak += moved;
        if (creak > 0.8 && c.sound.throttle('mageru-creak', 70)) {
          creak = 0;
          c.sound.noise({ freq: 900 + Math.random() * 600, q: 6, dur: 0.05, vol: 0.05, type: 'bandpass', attack: 0.005 });
        }
      },
      draw(g) {
        g.fillStyle = '#141416';
        g.fillRect(c.w * 0.18, base(), c.w * 0.64, 12);
        g.fillStyle = '#3a3a3d';
        g.fillRect(c.w * 0.18 + 2, base() + 2, c.w * 0.64 - 4, 8);
        for (const w of wires) {
          const pts = points(w);
          g.lineJoin = 'round';
          g.lineCap = 'round';
          g.strokeStyle = '#141416';
          g.lineWidth = 9;
          g.beginPath();
          pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.stroke();
          g.strokeStyle = w === held ? '#ffffff' : '#c8c8c4';
          g.lineWidth = 5;
          g.stroke();
          g.strokeStyle = rgba('#ffffff', 0.6);
          g.lineWidth = 1.5;
          g.stroke();
          g.fillStyle = '#e8e8e4';
          g.beginPath();
          g.arc(pts[N].x, pts[N].y, 6, 0, TAU);
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.stroke();
        }
        g.lineCap = 'butt';
      },
    };
  },
};
