// 滑る: flick the pucks on the ice; they glide a long way, knock into each other and the rink walls.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, rgba } from '../engine/lib';

interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  trail: { x: number; y: number }[];
}

const FRICTION = 0.25; // per second: ice barely slows them down

export const suberu: ToyDef = {
  hint: 'はじくと滑る',
  create(c) {
    const rink = () => {
      const w = Math.min(c.w * 0.9, c.s * 1.2);
      const h = c.h * 0.48;
      return { x0: c.w / 2 - w / 2, x1: c.w / 2 + w / 2, y0: c.h * 0.3, y1: c.h * 0.3 + h };
    };
    const pucks: Puck[] = [-1, 0, 1].map((k, i) => ({ x: c.w / 2 + k * c.s * 0.2, y: c.h * 0.54, vx: 0, vy: 0, r: c.s * (0.04 + i * 0.008), trail: [] }));
    let held: Puck | null = null;
    let hist: { x: number; y: number; t: number }[] = [];

    return {
      down(p) {
        held = null;
        for (const q of pucks) if (Math.hypot(p.x - q.x, p.y - q.y) < q.r * 1.6) held = q;
        if (held) {
          held.vx = 0;
          held.vy = 0;
          hist = [{ x: p.x, y: p.y, t: c.t }];
        }
      },
      move(p) {
        if (!held) return;
        const R = rink();
        held.x = clamp(p.x, R.x0 + held.r, R.x1 - held.r);
        held.y = clamp(p.y, R.y0 + held.r, R.y1 - held.r);
        hist.push({ x: p.x, y: p.y, t: c.t });
        while (hist.length > 2 && c.t - hist[0].t > 0.08) hist.shift();
      },
      up() {
        if (held && hist.length > 1) {
          const a = hist[0];
          const b = hist[hist.length - 1];
          const dt = Math.max(0.016, b.t - a.t);
          const cap = c.s * 4;
          held.vx = clamp((b.x - a.x) / dt, -cap, cap);
          held.vy = clamp((b.y - a.y) / dt, -cap, cap);
          if (Math.hypot(held.vx, held.vy) > c.s * 0.3) c.sound.noise({ freq: 3000, dur: 0.08, vol: 0.05, type: 'highpass' });
        }
        held = null;
      },
      update(dt) {
        const R = rink();
        const f = Math.exp(-FRICTION * dt);
        for (const q of pucks) {
          if (q !== held) {
            q.vx *= f;
            q.vy *= f;
            q.x += q.vx * dt;
            q.y += q.vy * dt;
          }
          // walls
          const hit = (v: number) => {
            if (Math.abs(v) > c.s * 0.2 && c.sound.throttle('suberu-wall', 50)) c.sound.tone({ freq: 220, to: 150, dur: 0.1, vol: Math.min(0.15, Math.abs(v) / (c.s * 12)), type: 'triangle' });
          };
          if (q.x < R.x0 + q.r) { q.x = R.x0 + q.r; hit(q.vx); q.vx = Math.abs(q.vx) * 0.8; }
          if (q.x > R.x1 - q.r) { q.x = R.x1 - q.r; hit(q.vx); q.vx = -Math.abs(q.vx) * 0.8; }
          if (q.y < R.y0 + q.r) { q.y = R.y0 + q.r; hit(q.vy); q.vy = Math.abs(q.vy) * 0.8; }
          if (q.y > R.y1 - q.r) { q.y = R.y1 - q.r; hit(q.vy); q.vy = -Math.abs(q.vy) * 0.8; }
          const sp = Math.hypot(q.vx, q.vy);
          if (sp > c.s * 0.05) q.trail.push({ x: q.x, y: q.y });
          if (q.trail.length > 40 || (sp <= c.s * 0.05 && q.trail.length)) q.trail.shift();
        }
        // puck-to-puck
        for (let i = 0; i < pucks.length; i++) {
          for (let j = i + 1; j < pucks.length; j++) {
            const a = pucks[i];
            const b = pucks[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            const over = a.r + b.r - d;
            if (over <= 0) continue;
            const nx = dx / d;
            const ny = dy / d;
            const ma = a === held ? 1e6 : a.r * a.r;
            const mb = b === held ? 1e6 : b.r * b.r;
            a.x -= nx * over * (mb / (ma + mb));
            a.y -= ny * over * (mb / (ma + mb));
            b.x += nx * over * (ma / (ma + mb));
            b.y += ny * over * (ma / (ma + mb));
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) {
              const jj = (-(1.9) * rv) / (1 / ma + 1 / mb);
              a.vx -= (jj / ma) * nx;
              a.vy -= (jj / ma) * ny;
              b.vx += (jj / mb) * nx;
              b.vy += (jj / mb) * ny;
              if (-rv > c.s * 0.1 && c.sound.throttle('suberu-hit', 40)) c.sound.tone({ freq: 900, dur: 0.05, vol: Math.min(0.14, -rv / (c.s * 10)), type: 'square' });
            }
          }
        }
        const fast = pucks.reduce((m, q) => Math.max(m, Math.hypot(q.vx, q.vy)), 0) / c.s;
        if (fast > 0.1 && c.sound.throttle('suberu-glide', 120)) c.sound.noise({ freq: 5000, q: 0.7, dur: 0.15, vol: Math.min(0.025, fast * 0.012), type: 'highpass', attack: 0.04 });
      },
      draw(g) {
        const R = rink();
        // ice
        const ice = g.createLinearGradient(R.x0, R.y0, R.x1, R.y1);
        ice.addColorStop(0, '#4a4a4d');
        ice.addColorStop(1, '#2e2e31');
        g.fillStyle = ice;
        g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
        g.strokeStyle = rgba('#e4e4e0', 0.12);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo((R.x0 + R.x1) / 2, R.y0);
        g.lineTo((R.x0 + R.x1) / 2, R.y1);
        g.stroke();
        g.beginPath();
        g.arc((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, c.s * 0.1, 0, TAU);
        g.stroke();
        g.strokeStyle = '#141416';
        g.lineWidth = 4;
        g.strokeRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
        // trails: scratches in the ice
        for (const q of pucks) {
          g.strokeStyle = rgba('#ffffff', 0.18);
          g.lineWidth = 2;
          g.beginPath();
          q.trail.forEach((t, i) => (i ? g.lineTo(t.x, t.y) : g.moveTo(t.x, t.y)));
          g.stroke();
        }
        for (const q of pucks) {
          g.globalCompositeOperation = 'lighter';
          glow(g, q.x, q.y, q.r * 2.2, COLORS.warm, q === held ? 0.2 : 0.08);
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#141416';
          g.beginPath();
          g.arc(q.x, q.y + 3, q.r, 0, TAU);
          g.fill();
          const pg = g.createRadialGradient(q.x - q.r * 0.3, q.y - q.r * 0.3, q.r * 0.1, q.x, q.y, q.r);
          pg.addColorStop(0, '#ffffff');
          pg.addColorStop(1, '#a8a8a4');
          g.fillStyle = pg;
          g.beginPath();
          g.arc(q.x, q.y, q.r, 0, TAU);
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.stroke();
        }
      },
    };
  },
};
