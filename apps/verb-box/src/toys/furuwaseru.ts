// 震わせる: stretched strings across the screen. Sweep across them (or tap one) to make them vibrate and ring.
import type { ToyDef } from '../engine/types';
import { clamp, note, rgba } from '../engine/lib';

interface Str {
  amp: number; // current vibration size (px)
  phase: number;
  freq: number; // how fast it visibly wobbles
  pitch: number;
}

const COUNT = 6;

export const furuwaseru: ToyDef = {
  hint: 'なぞって震わせる',
  create(c) {
    const strs: Str[] = Array.from({ length: COUNT }, (_, i) => ({
      amp: 0, phase: 0, freq: 16 + i * 3, pitch: note(i + 5, 110),
    }));
    const x0 = () => c.w * 0.1;
    const x1 = () => c.w * 0.9;
    const yOf = (i: number) => c.h * (0.3 + (i * 0.44) / (COUNT - 1));
    let lastY = 0;
    let lastX = 0;

    const pluck = (i: number, speed: number) => {
      const s = strs[i];
      const k = clamp(speed / (c.s * 4), 0.25, 1);
      s.amp = Math.max(s.amp, c.s * 0.035 * k);
      c.sound.tone({ freq: s.pitch, dur: 1.4, vol: 0.06 + 0.1 * k, type: 'triangle', attack: 0.004 });
      c.sound.tone({ freq: s.pitch * 2, dur: 0.6, vol: 0.025 * k, type: 'sine', attack: 0.004 });
    };

    return {
      down(p) {
        lastX = p.x;
        lastY = p.y;
        if (p.x < x0() || p.x > x1()) return;
        for (let i = 0; i < COUNT; i++) if (Math.abs(p.y - yOf(i)) < c.s * 0.025) pluck(i, c.s * 1.5);
      },
      move(p) {
        if (!p.down) return;
        // Every string the finger crossed since the last move gets plucked.
        const speed = Math.hypot(p.vx, p.vy);
        for (let i = 0; i < COUNT; i++) {
          const y = yOf(i);
          const crossed = (lastY - y) * (p.y - y) < 0;
          const mx = (lastX + p.x) / 2;
          if (crossed && mx > x0() && mx < x1()) pluck(i, speed);
        }
        lastX = p.x;
        lastY = p.y;
      },
      update(dt) {
        for (const s of strs) {
          s.phase += s.freq * dt * Math.PI * 2;
          s.amp *= Math.exp(-1.6 * dt); // rings out smoothly
        }
      },
      draw(g) {
        const a = x0();
        const b = x1();
        const L = b - a;
        // pegs
        for (let i = 0; i < COUNT; i++) {
          const y = yOf(i);
          g.fillStyle = '#3a3a3d';
          g.fillRect(a - 10, y - 6, 8, 12);
          g.fillRect(b + 2, y - 6, 8, 12);
        }
        for (let i = 0; i < COUNT; i++) {
          const s = strs[i];
          const y = yOf(i);
          const glowA = clamp(s.amp / (c.s * 0.03), 0, 1);
          // A vibrating string shows as a blurred band: draw a few positions of the swing.
          const passes = s.amp > 0.5 ? 3 : 1;
          for (let k = 0; k < passes; k++) {
            const ph = s.phase + (k * Math.PI * 2) / 3;
            g.strokeStyle = rgba('#f0f0ec', passes > 1 ? 0.35 + 0.25 * glowA : 0.75);
            g.lineWidth = 1 + i * 0.35;
            g.beginPath();
            for (let n = 0; n <= 40; n++) {
              const t = n / 40;
              const off = s.amp * Math.sin(Math.PI * t) * Math.sin(ph) + s.amp * 0.3 * Math.sin(2 * Math.PI * t) * Math.sin(ph * 2.1);
              const x = a + L * t;
              if (n === 0) g.moveTo(x, y + off);
              else g.lineTo(x, y + off);
            }
            g.stroke();
          }
        }
      },
    };
  },
};
