// 押す: press and slide to push the floating discs around.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, circle, damp, glow, rand, rgba } from '../engine/lib';

interface Disc {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
}

export const osu: ToyDef = {
  hint: '動かして押す',
  create(c) {
    const discs: Disc[] = [];
    for (let i = 0; i < 10; i++) {
      const r = c.s * rand(0.035, 0.08);
      discs.push({ x: rand(r, c.w - r), y: rand(c.h * 0.3, c.h * 0.85), vx: 0, vy: 0, r, color: PALETTE[i % PALETTE.length] });
    }
    const hand = { x: 0, y: 0, vx: 0, vy: 0, on: false, a: 0 };
    const touching = new Set<Disc>();
    const HR = () => c.s * 0.055;

    function step(dt: number) {
      for (const d of discs) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const f = Math.exp(-2.4 * dt);
        d.vx *= f;
        d.vy *= f;
        const bounce = (v: number) => {
          if (Math.abs(v) > c.s * 0.5 && c.sound.throttle('osu-wall', 50)) {
            c.sound.tone({ freq: 140 + 4000 / (d.r + 10), dur: 0.1, vol: Math.min(0.12, Math.abs(v) / (c.s * 30)) });
          }
          return -v * 0.45;
        };
        if (d.x < d.r) { d.x = d.r; if (d.vx < 0) d.vx = bounce(d.vx); }
        if (d.x > c.w - d.r) { d.x = c.w - d.r; if (d.vx > 0) d.vx = bounce(d.vx); }
        if (d.y < d.r) { d.y = d.r; if (d.vy < 0) d.vy = bounce(d.vy); }
        if (d.y > c.h - d.r) { d.y = c.h - d.r; if (d.vy > 0) d.vy = bounce(d.vy); }
      }
      for (let i = 0; i < discs.length; i++) {
        for (let j = i + 1; j < discs.length; j++) {
          const a = discs[i];
          const b = discs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dd = Math.hypot(dx, dy);
          const min = a.r + b.r;
          if (dd >= min || dd === 0) continue;
          const nx = dx / dd;
          const ny = dy / dd;
          const ma = a.r * a.r;
          const mb = b.r * b.r;
          const ov = min - dd;
          a.x -= nx * ov * (mb / (ma + mb));
          a.y -= ny * ov * (mb / (ma + mb));
          b.x += nx * ov * (ma / (ma + mb));
          b.y += ny * ov * (ma / (ma + mb));
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) {
            const j2 = (-(1 + 0.35) * rv) / (1 / ma + 1 / mb);
            a.vx -= (j2 / ma) * nx;
            a.vy -= (j2 / ma) * ny;
            b.vx += (j2 / mb) * nx;
            b.vy += (j2 / mb) * ny;
            if (-rv > c.s * 0.35 && c.sound.throttle('osu-hit', 45)) {
              c.sound.tone({ freq: 600 + Math.random() * 300, dur: 0.06, type: 'triangle', vol: Math.min(0.1, -rv / (c.s * 25)) });
            }
          }
        }
      }
      if (!hand.on) {
        touching.clear();
        return;
      }
      for (const d of discs) {
        const dx = d.x - hand.x;
        const dy = d.y - hand.y;
        const dd = Math.hypot(dx, dy) || 0.001;
        const min = d.r + HR();
        if (dd < min) {
          const nx = dx / dd;
          const ny = dy / dd;
          d.x = hand.x + nx * min;
          d.y = hand.y + ny * min;
          const vn = d.vx * nx + d.vy * ny;
          const hn = hand.vx * nx + hand.vy * ny;
          if (vn < hn) {
            d.vx += nx * (hn - vn);
            d.vy += ny * (hn - vn);
          }
          if (!touching.has(d)) {
            touching.add(d);
            c.sound.tone({ freq: 90 + 3000 / (d.r + 8), to: 70 + 2400 / (d.r + 8), dur: 0.18, vol: 0.1 });
          }
        } else if (dd > min * 1.08) {
          touching.delete(d);
        }
      }
    }

    return {
      update(dt, p) {
        hand.x = p.x;
        hand.y = p.y;
        hand.vx = p.vx;
        hand.vy = p.vy;
        hand.on = p.down;
        hand.a = damp(hand.a, p.down ? 1 : 0, 12, dt);
        for (let i = 0; i < 4; i++) step(dt / 4);
      },
      draw(g) {
        g.globalCompositeOperation = 'lighter';
        for (const d of discs) glow(g, d.x, d.y, d.r * 2.4, d.color, 0.16);
        glow(g, hand.x, hand.y, HR() * 3, COLORS.text, 0.12 * hand.a);
        g.globalCompositeOperation = 'source-over';
        for (const d of discs) {
          g.fillStyle = rgba(d.color, 0.16);
          circle(g, d.x, d.y, d.r);
          g.fill();
          g.strokeStyle = rgba(d.color, 0.85);
          g.lineWidth = 1.5;
          g.stroke();
          g.fillStyle = rgba(d.color, 0.9);
          circle(g, d.x, d.y, d.r * 0.14);
          g.fill();
        }
        // The push range is always shown (dashed while not pressing), same size as what actually pushes.
        g.lineWidth = 1.5;
        if (hand.a < 0.99) g.setLineDash([4, 5]);
        g.strokeStyle = rgba(COLORS.text, 0.3 + 0.35 * hand.a);
        circle(g, hand.x, hand.y, HR());
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = rgba(COLORS.text, 0.05 + 0.08 * hand.a);
        g.fill();
        g.fillStyle = rgba(COLORS.text, 0.5 + 0.4 * hand.a);
        circle(g, hand.x, hand.y, 2);
        g.fill();
      },
    };
  },
};
