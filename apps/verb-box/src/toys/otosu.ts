// 落とす: pick up a block, lift it and let go; it drops, thuds on whatever is below and kicks up dust.
import type { ToyDef } from '../engine/types';
import { clamp, drawBlock, rand } from '../engine/lib';

interface Block {
  x: number; // top-left
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  tone: 'white' | 'dark';
  squash: number;
}
interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
}

export const otosu: ToyDef = {
  hint: '持ち上げて落とす',
  create(c) {
    const floor = () => c.h * 0.8;
    const blocks: Block[] = [];
    const sizes = [0.1, 0.075, 0.12, 0.085, 0.065];
    sizes.forEach((k, i) => {
      const w = c.s * k;
      const x = c.w * (0.18 + i * 0.16) - w / 2;
      blocks.push({ x, y: floor() - w, w, h: w, vx: 0, vy: 0, tone: i % 2 ? 'dark' : 'white', squash: 0 });
    });
    const dust: Dust[] = [];
    let held: Block | null = null;
    let ox = 0;
    let oy = 0;
    let shake = 0;

    return {
      resize() {
        for (const b of blocks) {
          b.x = clamp(b.x, 0, c.w - b.w);
          b.y = Math.min(b.y, floor() - b.h);
        }
      },
      down(p) {
        for (let i = blocks.length - 1; i >= 0; i--) {
          const b = blocks[i];
          const pad = c.s * 0.02;
          if (p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad) {
            held = b;
            ox = b.x - p.x;
            oy = b.y - p.y;
            blocks.splice(i, 1);
            blocks.push(b); // draw on top
            c.sound.tone({ freq: 240, to: 320, dur: 0.06, vol: 0.05, type: 'triangle' });
            return;
          }
        }
      },
      move(p) {
        if (!held) return;
        held.x = clamp(p.x + ox, 0, c.w - held.w);
        held.y = Math.min(p.y + oy, floor() - held.h);
      },
      up(p) {
        if (!held) return;
        held.vx = clamp(p.vx * 0.5, -c.s * 2, c.s * 2);
        held.vy = clamp(p.vy * 0.5, -c.s * 2, c.s * 2);
        held = null;
      },
      update(dt) {
        const g = c.s * 3.2;
        // Settle from the bottom up so a block lands on the one under it.
        const order = blocks.filter((b) => b !== held).sort((a, b) => b.y + b.h - (a.y + a.h));
        for (const b of order) {
          const prevBottom = b.y + b.h;
          b.vy += g * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < 0) { b.x = 0; b.vx = -b.vx * 0.4; }
          if (b.x + b.w > c.w) { b.x = c.w - b.w; b.vx = -b.vx * 0.4; }
          let support = floor();
          for (const o of blocks) {
            if (o === b || o === held) continue;
            const overlap = Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x);
            if (overlap > 2 && o.y >= prevBottom - 2 && o.y < support) support = o.y;
          }
          if (b.y + b.h >= support) {
            b.y = support - b.h;
            if (b.vy > c.s * 0.35) {
              const k = clamp(b.vy / (c.s * 3), 0, 1);
              b.squash = 0.25 * k;
              shake = Math.max(shake, 6 * k);
              c.sound.tone({ freq: 160 - k * 70, to: 50, dur: 0.25, vol: 0.08 + 0.32 * k * (b.w / (c.s * 0.1)) });
              c.sound.noise({ freq: 300, dur: 0.12, vol: 0.15 * k, type: 'lowpass', attack: 0.002 });
              for (let i = 0; i < 6 + 20 * k; i++) {
                dust.push({ x: b.x + rand(0, b.w), y: support, vx: rand(-1, 1) * c.s * (0.3 + k), vy: -rand(0.1, 0.6) * c.s * k, a: 1 });
              }
              b.vy = b.vy > c.s * 1.2 ? -b.vy * 0.18 : 0;
            } else {
              b.vy = 0;
            }
            b.vx *= Math.exp(-12 * dt); // friction while resting
          }
        }
        for (const b of blocks) b.squash = Math.max(0, b.squash - dt * 1.6);
        shake = Math.max(0, shake - dt * 30);
        for (const d of dust) {
          d.vy += c.s * 1.5 * dt;
          d.vx *= Math.exp(-3 * dt);
          d.x += d.vx * dt;
          d.y = Math.min(floor(), d.y + d.vy * dt);
          d.a -= dt * 1.4;
        }
        for (let i = dust.length - 1; i >= 0; i--) if (dust[i].a <= 0) dust.splice(i, 1);
      },
      draw(g) {
        g.save();
        if (shake > 0) g.translate(rand(-1, 1) * shake, rand(-1, 1) * shake);
        g.fillStyle = 'rgba(228,228,224,0.3)';
        g.fillRect(0, floor(), c.w, 1);
        for (const b of blocks) {
          if (b === held) {
            g.fillStyle = 'rgba(0,0,0,0.35)';
            const k = clamp(1 - (floor() - b.y - b.h) / (c.h * 0.6), 0.2, 1);
            g.beginPath();
            g.ellipse(b.x + b.w / 2, floor() + 2, (b.w / 2) * k, 4 * k, 0, 0, Math.PI * 2);
            g.fill();
          }
          const sq = b.squash;
          const w = b.w * (1 + sq);
          const h = b.h * (1 - sq);
          drawBlock(g, b.x - (w - b.w) / 2, b.y + (b.h - h), w, h, b.tone, 4);
        }
        for (const d of dust) {
          g.fillStyle = `rgba(200,200,196,${d.a * 0.8})`;
          g.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
        }
        g.restore();
      },
    };
  },
};
