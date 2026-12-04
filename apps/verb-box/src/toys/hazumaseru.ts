// 弾ませる: tap the ball (from below works best) to bounce it up; keep it in the air as long as you can.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, note, rand, rgba } from '../engine/lib';

export const hazumaseru: ToyDef = {
  hint: 'たたいて弾ませる',
  create(c) {
    const R = () => c.s * 0.05;
    const floor = () => c.h * 0.8;
    let x = c.w / 2;
    let y = c.h * 0.45;
    let vx = 0;
    let vy = 0;
    let spin = 0;
    let count = 0;
    let best = 0;
    let pop = 0; // count bump animation
    const rings: { x: number; y: number; a: number }[] = [];

    return {
      down(p) {
        const r = R();
        if (Math.hypot(p.x - x, p.y - y) > r * 3) return;
        // Hit it away from where you tapped, always upward.
        const dx = x - p.x;
        vx = clamp(vx * 0.3 + dx * 5, -c.s * 1.2, c.s * 1.2);
        vy = -c.s * (1.25 + rand(0, 0.12));
        spin += dx * 0.05;
        count++;
        best = Math.max(best, count);
        pop = 1;
        rings.push({ x: p.x, y: p.y, a: 1 });
        c.sound.tone({ freq: note(5 + (count % 10), 220), dur: 0.18, vol: 0.12, type: 'triangle' });
        c.sound.noise({ freq: 900, dur: 0.05, vol: 0.08, type: 'bandpass', attack: 0.001 });
      },
      update(dt) {
        const r = R();
        vy += c.s * 2.6 * dt;
        vx *= Math.exp(-0.3 * dt);
        x += vx * dt;
        y += vy * dt;
        spin += (vx / r) * dt * 0.5;
        if (x < r) { x = r; vx = -vx * 0.7; }
        if (x > c.w - r) { x = c.w - r; vx = -vx * 0.7; }
        if (y < r) { y = r; vy = Math.abs(vy) * 0.5; }
        if (y > floor() - r) {
          y = floor() - r;
          if (vy > c.s * 0.25) {
            // Touching the floor ends the streak (the ball still bounces).
            if (count > 0) c.sound.tone({ freq: 220, to: 140, dur: 0.25, vol: 0.06 });
            count = 0;
            c.sound.tone({ freq: 120, to: 70, dur: 0.15, vol: clamp(vy / (c.s * 8), 0.02, 0.2) });
          }
          vy = vy > c.s * 0.25 ? -vy * 0.62 : 0;
          vx *= 0.9;
        }
        pop = Math.max(0, pop - dt * 4);
        for (const g of rings) g.a -= dt * 2.5;
        while (rings.length && rings[0].a <= 0) rings.shift();
      },
      draw(g) {
        const r = R();
        const fy = floor();
        g.fillStyle = rgba(COLORS.text, 0.3);
        g.fillRect(0, fy, c.w, 1);
        // shadow
        const k = clamp(1 - (fy - y) / (c.h * 0.7), 0.15, 1);
        g.fillStyle = rgba('#000000', 0.4 * k);
        g.beginPath();
        g.ellipse(x, fy + 2, r * 1.1 * k, r * 0.2 * k, 0, 0, TAU);
        g.fill();
        // streak counter: big, faint, behind the ball
        if (count > 0 || best > 0) {
          g.textAlign = 'center';
          g.fillStyle = rgba(COLORS.text, count > 0 ? 0.22 + 0.3 * pop : 0.1);
          g.font = `800 ${Math.round(c.s * (0.16 + 0.03 * pop))}px system-ui, sans-serif`;
          g.fillText(String(count), c.w / 2, c.h * 0.42);
          g.font = `700 12px system-ui, sans-serif`;
          g.fillStyle = rgba(COLORS.text, 0.4);
          g.fillText(`BEST ${best}`, c.w / 2, c.h * 0.42 + 22);
        }
        for (const ring of rings) {
          g.strokeStyle = rgba('#ffffff', ring.a * 0.5);
          g.lineWidth = 2;
          g.beginPath();
          g.arc(ring.x, ring.y, r * (1.5 + (1 - ring.a) * 2), 0, TAU);
          g.stroke();
        }
        g.globalCompositeOperation = 'lighter';
        glow(g, x, y, r * 2.6, COLORS.warm, 0.18);
        g.globalCompositeOperation = 'source-over';
        g.save();
        g.translate(x, y);
        g.rotate(spin);
        const bg = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(1, '#a0a09c');
        g.fillStyle = bg;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.fill();
        g.strokeStyle = rgba('#141416', 0.6);
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, r * 0.62, -0.9, 0.9);
        g.stroke();
        g.beginPath();
        g.arc(0, 0, r * 0.62, Math.PI - 0.9, Math.PI + 0.9);
        g.stroke();
        g.restore();
      },
    };
  },
};
