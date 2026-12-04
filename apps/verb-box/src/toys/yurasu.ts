// 揺らす: brush through the hanging chimes to set them swinging and ringing.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, clamp, glow, note, rand, rgba } from '../engine/lib';

interface Chime {
  x: number;
  L: number; // string + tube length (to the tube's end)
  tl: number; // tube length
  th: number;
  om: number;
  touching: boolean;
  ring: number;
  color: string;
  freq: number;
}

export const yurasu: ToyDef = {
  hint: 'なぞって揺らす',
  create(c) {
    const chimes: Chime[] = [];
    const layout = () => {
      const n = chimes.length || 7;
      const span = Math.min(c.w * 0.74, c.s * 1.1);
      for (let i = 0; i < n; i++) {
        const ch: Chime = chimes[i] ?? {
          x: 0, L: 0, tl: 0, th: rand(-0.05, 0.05), om: 0, touching: false, ring: 0,
          color: PALETTE[i % PALETTE.length], freq: note(n - 1 - i + 3, 440),
        };
        ch.x = c.w / 2 - span / 2 + (span * i) / (n - 1);
        ch.tl = c.s * (0.26 - i * 0.018);
        ch.L = c.h * 0.2 + ch.tl + c.s * 0.04 * Math.sin(i * 1.7);
        chimes[i] = ch;
      }
    };
    layout();
    const pivotY = () => c.h * 0.28;

    const ring = (ch: Chime, v: number) => {
      ch.ring = Math.min(1, ch.ring + v);
      c.sound.tone({ freq: ch.freq, dur: 1.8, vol: 0.12 * v, attack: 0.002 });
      c.sound.tone({ freq: ch.freq * 2.76, dur: 0.6, vol: 0.04 * v, attack: 0.002 });
    };

    return {
      resize() {
        layout();
      },
      update(dt, p) {
        const active = p.down || p.kind === 'mouse';
        const py = pivotY();
        for (const ch of chimes) {
          const g = c.s * 3;
          const lc = ch.L - ch.tl / 2;
          ch.om += (-(g / lc) * Math.sin(ch.th)) * dt;
          ch.om *= Math.exp(-0.22 * dt);
          ch.th += ch.om * dt;
          ch.ring *= Math.exp(-1.4 * dt);
          // Distance from the pointer to the tube segment.
          const sx = Math.sin(ch.th);
          const cy = Math.cos(ch.th);
          const ax = ch.x + sx * (ch.L - ch.tl);
          const ay = py + cy * (ch.L - ch.tl);
          const bx = ch.x + sx * ch.L;
          const by = py + cy * ch.L;
          const t = clamp(((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
          const d = Math.hypot(p.x - (ax + (bx - ax) * t), p.y - (ay + (by - ay) * t));
          const hit = active && d < c.s * 0.04;
          if (hit) {
            const vt = p.vx * cy - p.vy * sx; // pointer speed along the swing direction
            const reach = ch.L - ch.tl + ch.tl * t;
            ch.om += (vt / reach - ch.om) * 0.25;
            if (!ch.touching && Math.abs(vt) > c.s * 0.15) ring(ch, clamp(Math.abs(vt) / (c.s * 3), 0.25, 1));
          }
          ch.touching = hit;
        }
        // Neighbouring tubes knock into each other.
        for (let i = 0; i + 1 < chimes.length; i++) {
          const a = chimes[i];
          const b = chimes[i + 1];
          const ex = (ch: Chime) => ch.x + Math.sin(ch.th) * (ch.L - ch.tl / 2);
          if (ex(b) - ex(a) < c.s * 0.025 && a.om - b.om > 0.2) {
            const rv = a.om - b.om;
            [a.om, b.om] = [b.om * 0.9, a.om * 0.9];
            if (c.sound.throttle(`yurasu-${i}`, 120)) {
              ring(a, clamp(rv / 4, 0.15, 0.7));
              ring(b, clamp(rv / 4, 0.15, 0.7));
            }
          }
        }
      },
      draw(g) {
        const py = pivotY();
        const span = Math.min(c.w * 0.8, c.s * 1.2);
        g.fillStyle = rgba(COLORS.text, 0.4);
        g.fillRect(c.w / 2 - span / 2, py - 2, span, 2);
        for (const ch of chimes) {
          const sx = Math.sin(ch.th);
          const cy = Math.cos(ch.th);
          const ax = ch.x + sx * (ch.L - ch.tl);
          const ay = py + cy * (ch.L - ch.tl);
          g.strokeStyle = rgba(COLORS.text, 0.25);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(ch.x, py);
          g.lineTo(ax, ay);
          g.stroke();
          const mx = ch.x + sx * (ch.L - ch.tl / 2);
          const my = py + cy * (ch.L - ch.tl / 2);
          g.globalCompositeOperation = 'lighter';
          glow(g, mx, my, ch.tl * (0.7 + ch.ring), ch.color, 0.08 + ch.ring * 0.4);
          g.globalCompositeOperation = 'source-over';
          g.save();
          g.translate(ax, ay);
          g.rotate(-ch.th);
          const wdt = c.s * 0.022;
          const lg = g.createLinearGradient(-wdt / 2, 0, wdt / 2, 0);
          lg.addColorStop(0, rgba(ch.color, 0.25));
          lg.addColorStop(0.35, rgba('#ffffff', 0.55 + ch.ring * 0.4));
          lg.addColorStop(1, rgba(ch.color, 0.35));
          g.fillStyle = lg;
          g.fillRect(-wdt / 2, 0, wdt, ch.tl);
          g.restore();
        }
      },
    };
  },
};
