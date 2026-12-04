// 撒く: swing your hand to scatter seeds; where they land, little sprouts grow.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, clamp, easeOut, glow, note, pick, rand, randInt, rgba } from '../engine/lib';

interface Seed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}
interface Sprout {
  x: number;
  grow: number;
  h: number;
  ph: number;
  color: string;
}

export const maku: ToyDef = {
  hint: '振って撒く',
  create(c) {
    const seeds: Seed[] = [];
    const sprouts: Sprout[] = [];
    let acc = 0;
    const ground = () => c.h * 0.8;

    const emit = (x: number, y: number, vx: number, vy: number) => {
      if (seeds.length > 500) return;
      seeds.push({
        x: x + rand(-3, 3), y: y + rand(-3, 3),
        vx: vx * 0.55 + rand(-0.35, 0.35) * c.s, vy: vy * 0.55 + rand(-0.7, -0.05) * c.s,
        color: pick(PALETTE),
      });
    };

    return {
      down(p) {
        for (let i = 0; i < 10; i++) emit(p.x, p.y, p.vx, p.vy);
        c.sound.noise({ freq: 4500, dur: 0.12, vol: 0.05, type: 'highpass' });
      },
      update(dt, p) {
        if (p.down && p.y < ground()) {
          const speed = Math.hypot(p.vx, p.vy) / c.s;
          acc += dt * (25 + clamp(speed, 0, 6) * 55);
          while (acc >= 1) {
            acc -= 1;
            emit(p.x, p.y, p.vx, p.vy);
          }
          if (speed > 0.4 && c.sound.throttle('maku-rustle', 90)) {
            c.sound.noise({ freq: 5000, q: 0.7, dur: 0.08, vol: 0.02 + Math.min(0.05, speed * 0.01), type: 'highpass' });
          }
        }
        const gy = ground();
        for (let i = seeds.length - 1; i >= 0; i--) {
          const s = seeds[i];
          s.vy += c.s * 2 * dt;
          s.vx *= Math.exp(-0.7 * dt);
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.x < 0 || s.x > c.w) s.vx *= -0.5;
          if (s.y >= gy) {
            seeds.splice(i, 1);
            sprouts.push({ x: clamp(s.x, 0, c.w), grow: 0, h: c.s * rand(0.015, 0.075), ph: rand(0, 6), color: s.color });
            if (sprouts.length > 450) sprouts.shift();
            if (c.sound.throttle('maku-tick', 32)) c.sound.tone({ freq: note(randInt(8, 16), 220), dur: 0.22, vol: 0.035 });
          }
        }
        for (const sp of sprouts) sp.grow = Math.min(1, sp.grow + dt / 2.8);
      },
      draw(g, c2) {
        const gy = ground();
        const lg = g.createLinearGradient(0, gy, 0, c.h);
        lg.addColorStop(0, rgba(COLORS.warm, 0.1));
        lg.addColorStop(1, rgba(COLORS.warm, 0));
        g.fillStyle = lg;
        g.fillRect(0, gy, c.w, c.h - gy);
        g.fillStyle = rgba(COLORS.text, 0.3);
        g.fillRect(0, gy, c.w, 1);
        g.lineCap = 'round';
        g.lineWidth = 1.2;
        for (const sp of sprouts) {
          const hh = sp.h * easeOut(sp.grow);
          const tx = sp.x + Math.sin(c2.t * 1.4 + sp.ph) * hh * 0.18;
          g.strokeStyle = rgba(COLORS.teal, 0.55);
          g.beginPath();
          g.moveTo(sp.x, gy);
          g.quadraticCurveTo(sp.x, gy - hh * 0.6, tx, gy - hh);
          g.stroke();
          if (sp.grow >= 1) {
            g.fillStyle = rgba(sp.color, 0.9);
            g.beginPath();
            g.arc(tx, gy - hh, 1.8, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.globalCompositeOperation = 'lighter';
        for (const sp of sprouts) {
          if (sp.grow < 1) continue;
          const hh = sp.h;
          glow(g, sp.x + Math.sin(c2.t * 1.4 + sp.ph) * hh * 0.18, gy - hh, c.s * 0.012, sp.color, 0.35);
        }
        for (const s of seeds) {
          g.fillStyle = rgba(s.color, 0.95);
          g.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
          glow(g, s.x, s.y, c.s * 0.01, s.color, 0.3);
        }
      },
    };
  },
};
