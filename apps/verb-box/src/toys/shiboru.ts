// 絞る: a wet towel hangs from a bar. Drag sideways to twist it; the tighter it twists, the more water drips out.
// Let go and it slowly untwists. When it's dry, it soaks itself again after a while.
import type { ToyDef } from '../engine/types';
import { clamp, rand, rgba } from '../engine/lib';

interface Drip {
  x: number;
  y: number;
  vy: number;
}

const TWIST_PER_PX = 0.02; // turns per px of drag
const MAX_TWIST = 4; // half-turns
const SQUEEZE = 0.22; // how much water one half-turn of new twist pushes out

export const shiboru: ToyDef = {
  hint: 'ねじって絞る',
  create(c) {
    const cx = () => c.w / 2;
    const top = () => c.h * 0.31;
    const len = () => c.h * 0.36;
    const tw = () => c.s * 0.18;
    let twist = 0; // half-turns
    let maxReached = 0; // deepest twist so far this squeeze (water only comes out on new twist)
    let water = 1;
    let held = false;
    let lastX = 0;
    let dry = 0;
    let puddle = 0;
    const drips: Drip[] = [];

    return {
      down(p) {
        held = true;
        lastX = p.x;
      },
      move(p) {
        if (!held) return;
        twist = clamp(twist + (p.x - lastX) * TWIST_PER_PX, -MAX_TWIST, MAX_TWIST);
        lastX = p.x;
      },
      up() {
        held = false;
      },
      update(dt) {
        if (!held) twist *= Math.exp(-0.8 * dt);
        const t = Math.abs(twist);
        if (t > maxReached) {
          const out = Math.min(water, (t - maxReached) * SQUEEZE * water * 1.5);
          water -= out;
          maxReached = t;
          const n = Math.round(out * 120);
          const narrow = tw() * (1 - Math.min(0.6, t * 0.15));
          for (let i = 0; i < n; i++) drips.push({ x: cx() + rand(-narrow / 2, narrow / 2), y: top() + len() * rand(0.3, 1), vy: rand(0, 40) });
          if (out > 0.003 && c.sound.throttle('shiboru-squeeze', 70)) c.sound.noise({ freq: 500 + t * 200, q: 2, dur: 0.1, vol: Math.min(0.12, out * 4), type: 'bandpass', attack: 0.01 });
        }
        if (!held) maxReached = Math.min(maxReached, t);
        // a slow drip while still wet
        if (water > 0.2 && Math.random() < dt * water * 2) drips.push({ x: cx() + rand(-1, 1) * tw() * 0.3, y: top() + len(), vy: 0 });
        for (let i = drips.length - 1; i >= 0; i--) {
          const d = drips[i];
          d.vy += c.s * 2.5 * dt;
          d.y += d.vy * dt;
          if (d.y > c.h * 0.8) {
            drips.splice(i, 1);
            puddle = Math.min(1, puddle + 0.004);
            if (c.sound.throttle('shiboru-drip', 45)) c.sound.tone({ freq: 1400 + Math.random() * 800, to: 700, dur: 0.05, vol: 0.04 });
          }
        }
        puddle = Math.max(0, puddle - dt * 0.02);
        // dry: soak again after a pause
        if (water < 0.05 && !held) dry += dt;
        else dry = 0;
        if (dry > 2.5) {
          water = 1;
          maxReached = 0;
          c.sound.noise({ freq: 600, to: 300, dur: 0.5, vol: 0.06, type: 'lowpass', attack: 0.1 });
        }
      },
      draw(g) {
        const x = cx();
        const y0 = top();
        const L = len();
        const w = tw();
        const t = twist;
        // puddle
        if (puddle > 0.01) {
          g.fillStyle = rgba('#9a9a96', 0.4 * Math.min(1, puddle * 2));
          g.beginPath();
          g.ellipse(x, c.h * 0.8, c.s * (0.08 + puddle * 0.18), c.s * (0.01 + puddle * 0.02), 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(0, c.h * 0.8, c.w, 1);
        // bar
        g.fillStyle = '#141416';
        g.fillRect(x - w * 1.1, y0 - 8, w * 2.2, 10);
        g.fillStyle = '#d2d2cd';
        g.fillRect(x - w * 1.1 + 2, y0 - 6, w * 2.2 - 4, 6);
        // towel: narrows in the middle as it twists; stripes wrap around it
        const steps = 24;
        const half = (k: number) => {
          const s = Math.sin(k * Math.PI);
          return (w / 2) * (1 - Math.min(0.62, Math.abs(t) * 0.16) * s);
        };
        const wet = 0.55 + 0.45 * water;
        const v = Math.round(240 - wet * 70);
        g.fillStyle = `rgb(${v},${v},${v - 4})`;
        g.beginPath();
        for (let i = 0; i <= steps; i++) g.lineTo(x - half(i / steps), y0 + (L * i) / steps);
        for (let i = steps; i >= 0; i--) g.lineTo(x + half(i / steps), y0 + (L * i) / steps);
        g.closePath();
        g.fill();
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.stroke();
        // twist lines
        g.strokeStyle = rgba('#141416', 0.35);
        g.lineWidth = 1.5;
        const lines = 8;
        for (let k = 0; k < lines; k++) {
          g.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const ph = (k / lines) * Math.PI * 2 + t * Math.PI * Math.sin(u * Math.PI);
            const s = Math.sin(ph);
            if (Math.cos(ph) < 0) {
              g.moveTo(x + half(u) * s, y0 + L * u);
              continue;
            }
            g.lineTo(x + half(u) * s, y0 + L * u);
          }
          g.stroke();
        }
        // drips
        g.fillStyle = rgba('#e4e4e0', 0.85);
        for (const d of drips) g.fillRect(d.x - 1.5, d.y - 3, 3, 6);
      },
    };
  },
};
