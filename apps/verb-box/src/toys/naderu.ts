// なでる: stroke the fluffy creature; its fur follows your hand and it starts to purr.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, circle, clamp, dist, glow, lerp, rand, rgba } from '../engine/lib';

interface Hair {
  bx: number; // base, relative to centre (in units of R)
  by: number;
  rx: number; // rest direction
  ry: number;
  dx: number; // current direction
  dy: number;
  len: number;
}

export const naderu: ToyDef = {
  hint: 'なぞってなでる',
  create(c) {
    const hairs: Hair[] = [];
    for (let i = 0; i < 520; i++) {
      const a = rand(0, TAU);
      const rr = Math.sqrt(Math.random()) * 0.97;
      const ra = a + rand(-0.4, 0.4);
      hairs.push({ bx: Math.cos(a) * rr, by: Math.sin(a) * rr, rx: Math.cos(ra), ry: Math.sin(ra), dx: Math.cos(ra), dy: Math.sin(ra), len: rand(0.17, 0.26) });
    }
    hairs.sort((a, b) => Math.hypot(b.bx, b.by) - Math.hypot(a.bx, a.by)); // outer first, inner on top
    let happy = 0;
    let blink = 3;
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.56;
    const R = () => c.s * 0.22;

    return {
      update(dt, p, c2) {
        const speed = Math.hypot(p.vx, p.vy);
        const r = R();
        const breathe = 1 + 0.015 * Math.sin(c2.t * 2);
        let stroking = false;
        if (p.down && speed > c.s * 0.05 && dist(p.x, p.y, cx(), cy()) < r * 1.25) {
          stroking = true;
          const ux = p.vx / speed;
          const uy = p.vy / speed;
          const reach = c.s * 0.09;
          for (const h of hairs) {
            const d = dist(p.x, p.y, cx() + h.bx * r * breathe, cy() + h.by * r * breathe);
            if (d > reach) continue;
            const f = (1 - d / reach) * 0.5;
            h.dx += ux * f;
            h.dy += uy * f;
            const l = Math.hypot(h.dx, h.dy) || 1;
            h.dx /= l;
            h.dy /= l;
          }
          happy = clamp(happy + dt * clamp(speed / (c.s * 2.5), 0.2, 1) * 0.7, 0, 1);
        }
        if (!stroking) happy = Math.max(0, happy - dt * 0.12);
        for (const h of hairs) {
          h.dx = lerp(h.dx, h.rx, dt * 0.25);
          h.dy = lerp(h.dy, h.ry, dt * 0.25);
          const l = Math.hypot(h.dx, h.dy) || 1;
          h.dx /= l;
          h.dy /= l;
        }
        if (stroking && c.sound.throttle('naderu-purr', 150)) {
          c.sound.tone({ freq: 48 + happy * 14, dur: 0.17, type: 'triangle', vol: 0.06 + happy * 0.14, attack: 0.04 });
          c.sound.noise({ freq: 180, q: 1.2, dur: 0.14, vol: 0.03 + happy * 0.05, type: 'lowpass', attack: 0.04 });
          c.sound.noise({ freq: 5000, dur: 0.05, vol: 0.012, type: 'highpass' });
        }
        if (happy > 0.85 && c.sound.throttle('naderu-chirp', 2600)) {
          c.sound.tone({ freq: 660, to: 990, dur: 0.18, vol: 0.06 });
          c.sound.tone({ freq: 880, to: 1320, dur: 0.14, vol: 0.05, delay: 0.16 });
        }
        blink -= dt;
        if (blink < -0.14) blink = rand(2, 5);
      },
      draw(g, c2) {
        const x0 = cx();
        const y0 = cy();
        const r = R() * (1 + 0.015 * Math.sin(c2.t * 2));
        g.globalCompositeOperation = 'lighter';
        glow(g, x0, y0, r * 2.2, COLORS.warm, 0.05 + happy * 0.18);
        glow(g, x0, y0, r * 1.5, COLORS.teal, 0.2);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = rgba('#1c1c1e', 0.85);
        circle(g, x0, y0, r * 0.95);
        g.fill();
        g.lineCap = 'round';
        const layers: [number, string, number][] = [
          [0, COLORS.teal, 0.35],
          [1, '#f0f0ec', 0.5],
        ];
        for (const [layer, color, alpha] of layers) {
          g.strokeStyle = rgba(color, alpha);
          g.lineWidth = layer ? 1 : 2;
          g.beginPath();
          for (let i = layer; i < hairs.length; i += 2) {
            const h = hairs[i];
            const bx = x0 + h.bx * r;
            const by = y0 + h.by * r;
            g.moveTo(bx, by);
            g.lineTo(bx + h.dx * h.len * r, by + h.dy * h.len * r);
          }
          g.stroke();
        }
        // Face: closes its eyes when happy.
        const ex = r * 0.3;
        const ey = y0 - r * 0.05;
        // Eyes are bright so they read against the fur.
        g.globalCompositeOperation = 'lighter';
        for (const s of [-1, 1]) glow(g, x0 + s * ex, ey, r * 0.2, COLORS.text, 0.25);
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = '#ffffff';
        g.fillStyle = '#ffffff';
        g.lineWidth = Math.max(2.5, r * 0.04);
        g.lineCap = 'round';
        for (const s of [-1, 1]) {
          const x = x0 + s * ex;
          if (happy > 0.45) {
            g.beginPath();
            g.arc(x, ey + r * 0.04, r * 0.08, Math.PI * 1.15, Math.PI * 1.85);
            g.stroke();
          } else if (blink < 0) {
            g.fillRect(x - r * 0.07, ey - 1.5, r * 0.14, 3);
          } else {
            circle(g, x, ey, r * 0.065);
            g.fill();
          }
        }
        if (happy > 0.2) {
          g.globalCompositeOperation = 'lighter';
          for (const s of [-1, 1]) glow(g, x0 + s * r * 0.48, y0 + r * 0.14, r * 0.16, COLORS.pink, happy * 0.4);
        }
      },
    };
  },
};
