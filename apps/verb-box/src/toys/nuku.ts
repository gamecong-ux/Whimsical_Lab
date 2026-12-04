// 抜く: radishes planted in the soil. Grab the leaves and pull up; the leaves stretch, the root holds…
// then it pops out and tumbles onto the ground. When they're all out, new ones sprout.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rand, rgba } from '../engine/lib';

interface Radish {
  u: number;
  size: number; // × c.s
  hold: number; // how hard it holds (pull distance, × c.s)
  state: 'planted' | 'flying' | 'lying';
  pull: number; // current stretch, px
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  grow: number;
}

export const nuku: ToyDef = {
  hint: '引っぱって抜く',
  create(c) {
    const soil = () => c.h * 0.62;
    const ground = () => c.h * 0.78;
    const make = (): Radish[] => [0.2, 0.4, 0.6, 0.8].map((u) => ({ u, size: rand(0.05, 0.075), hold: rand(0.08, 0.16), state: 'planted', pull: 0, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, grow: 0 }));
    let radishes = make();
    let held: Radish | null = null;
    let startY = 0;
    let wait = 0;

    return {
      down(p) {
        held = null;
        for (const r of radishes) {
          if (r.state !== 'planted' || r.grow < 1) continue;
          const x = c.w * r.u;
          if (Math.abs(p.x - x) < c.s * 0.07 && p.y < soil() + 10 && p.y > soil() - c.s * 0.2) {
            held = r;
            startY = p.y;
          }
        }
      },
      move(p) {
        if (!held) return;
        held.pull = Math.max(0, startY - p.y);
        if (c.sound.throttle('nuku-strain', 120) && held.pull > 6) c.sound.noise({ freq: 200 + held.pull * 3, q: 3, dur: 0.1, vol: 0.04, type: 'bandpass', attack: 0.02 });
        if (held.pull > held.hold * c.s) {
          // out it comes!
          held.state = 'flying';
          held.x = c.w * held.u;
          held.y = soil() - held.size * c.s * 0.5;
          held.vx = rand(-1, 1) * c.s * 0.4;
          held.vy = -c.s * 1.2;
          held.va = rand(-6, 6);
          held.pull = 0;
          c.sound.tone({ freq: 220, to: 600, dur: 0.12, vol: 0.12, type: 'sine' });
          c.sound.noise({ freq: 400, dur: 0.15, vol: 0.12, type: 'lowpass', attack: 0.002 });
          held = null;
        }
      },
      up() {
        if (held) c.sound.tone({ freq: 200, to: 140, dur: 0.1, vol: 0.05 });
        held = null;
      },
      update(dt) {
        for (const r of radishes) {
          r.grow = Math.min(1, r.grow + dt * 1.5);
          if (r.state === 'planted' && r !== held) r.pull = damp(r.pull, 0, 14, dt);
          if (r.state === 'flying') {
            r.vy += c.s * 2.8 * dt;
            r.x += r.vx * dt;
            r.y += r.vy * dt;
            r.a += r.va * dt;
            if (r.y > soil() - r.size * c.s * 0.4 && r.vy > 0) {
              r.y = soil() - r.size * c.s * 0.4;
              c.sound.tone({ freq: 160, to: 100, dur: 0.1, vol: 0.1 });
              if (r.vy < c.s * 0.5) {
                r.state = 'lying';
                r.a = Math.PI / 2 * Math.sign(r.va || 1);
              } else {
                r.vy = -r.vy * 0.3;
                r.vx *= 0.6;
              }
            }
            r.x = clamp(r.x, 20, c.w - 20);
          }
        }
        if (radishes.every((r) => r.state !== 'planted')) {
          wait += dt;
          if (wait > 2) {
            wait = 0;
            radishes = make();
            c.sound.tone({ freq: 500, to: 700, dur: 0.2, vol: 0.04 });
          }
        }
      },
      draw(g) {
        const sy = soil();
        // radish body and leaves, at (x, y) = top of the root, rotated by a
        const drawRadish = (r: Radish, x: number, y: number, a: number, stretch: number, buried: boolean) => {
          const s = r.size * c.s * (0.4 + 0.6 * r.grow);
          g.save();
          g.translate(x, y);
          g.rotate(a);
          // leaves
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          for (const k of [-1, 0, 1]) {
            g.fillStyle = '#7a7a7c';
            g.beginPath();
            g.ellipse(k * s * 0.3, -s * 0.5 - stretch * 0.5, s * 0.18, s * 0.55 + stretch * 0.5, k * 0.35, 0, TAU);
            g.fill();
            g.stroke();
          }
          if (!buried) {
            g.beginPath();
            g.moveTo(-s * 0.45, 0);
            g.quadraticCurveTo(-s * 0.5, s * 0.9, 0, s * 1.4);
            g.quadraticCurveTo(s * 0.5, s * 0.9, s * 0.45, 0);
            g.closePath();
            const bg = g.createLinearGradient(-s * 0.5, 0, s * 0.5, s);
            bg.addColorStop(0, '#ffffff');
            bg.addColorStop(1, '#a8a8a4');
            g.fillStyle = bg;
            g.fill();
            g.stroke();
          }
          g.restore();
        };
        for (const r of radishes) {
          if (r.state !== 'planted') continue;
          // a little of the top peeks out and rises as you pull
          const x = c.w * r.u;
          const lift = Math.min(r.pull * 0.25, r.size * c.s * 0.4);
          const s = r.size * c.s * (0.4 + 0.6 * r.grow);
          g.fillStyle = '#e8e8e4';
          g.beginPath();
          g.ellipse(x, sy - lift + s * 0.1, s * 0.45, s * 0.3, 0, Math.PI, TAU);
          g.fill();
          drawRadish(r, x, sy - lift, Math.sin(c.t * 30) * Math.min(0.08, r.pull * 0.002), Math.max(0, r.pull - lift), true);
        }
        // soil
        const sg = g.createLinearGradient(0, sy, 0, ground());
        sg.addColorStop(0, '#3a3a3d');
        sg.addColorStop(1, '#232325');
        g.fillStyle = sg;
        g.fillRect(c.w * 0.08, sy, c.w * 0.84, ground() - sy);
        g.strokeStyle = rgba('#e4e4e0', 0.25);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(c.w * 0.08, sy);
        g.lineTo(c.w * 0.92, sy);
        g.stroke();
        for (const r of radishes) if (r.state !== 'planted') drawRadish(r, r.x, r.y, r.a, 0, false);
      },
    };
  },
};
