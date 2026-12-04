// くすぐる: a soft round creature. Rub back and forth on it quickly; it squirms, squints and giggles.
// The more you keep at it, the more it laughs. Leave it alone and it calms down.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, damp, glow, note, rand, rgba } from '../engine/lib';

const TICKLE_GAIN = 0.006; // how fast rubbing builds up the giggles
const CALM = 0.35; // per second

export const kusuguru: ToyDef = {
  hint: 'こすってくすぐる',
  create(c) {
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.56;
    const R = () => c.s * 0.2;
    let tickle = 0; // 0..1
    let squirm = 0;
    let lean = 0;
    let blink = 0;
    let nextBlink = 2;
    let gig = 0;

    return {
      update(dt, p) {
        const on = p.down && Math.hypot(p.x - cx(), p.y - cy()) < R() * 1.15;
        if (on) {
          const sp = Math.hypot(p.vx, p.vy) / c.s;
          tickle = clamp(tickle + sp * TICKLE_GAIN * 60 * dt * 0.5, 0, 1);
          lean = damp(lean, clamp(-(p.x - cx()) / R(), -1, 1) * 0.4, 6, dt);
        } else {
          tickle = Math.max(0, tickle - CALM * dt);
          lean = damp(lean, 0, 3, dt);
        }
        squirm += dt * (6 + tickle * 18);
        // giggles: little rising runs, faster as it gets more ticklish
        gig -= dt;
        if (tickle > 0.15 && gig <= 0) {
          const n = 2 + Math.floor(tickle * 4);
          const base = rand(7, 10) + tickle * 4;
          for (let i = 0; i < n; i++) c.sound.tone({ freq: note(Math.round(base + (i % 2 ? 2 : 0) + i * 0.5), 220), dur: 0.07, vol: 0.05 + tickle * 0.04, type: 'triangle', delay: i * (0.09 - tickle * 0.03) });
          gig = 0.9 - tickle * 0.5 + rand(0, 0.3);
        }
        nextBlink -= dt;
        if (nextBlink <= 0) {
          blink = 1;
          nextBlink = rand(2, 4);
        }
        blink = Math.max(0, blink - dt * 7);
      },
      draw(g) {
        const r = R();
        const x = cx() + Math.sin(squirm * 1.3) * tickle * r * 0.08;
        const y = cy();
        g.globalCompositeOperation = 'lighter';
        glow(g, x, y, r * 2, COLORS.warm, 0.06 + tickle * 0.25);
        g.globalCompositeOperation = 'source-over';
        // body: a wobbly blob
        g.save();
        g.translate(x, y);
        g.rotate(lean * 0.3);
        g.beginPath();
        const pts = 40;
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * TAU;
          const wob = 1 + Math.sin(a * 3 + squirm) * 0.03 * (1 + tickle * 3) + Math.sin(a * 5 - squirm * 1.7) * 0.02 * tickle;
          const sx = 1 + tickle * 0.06 * Math.sin(squirm * 2);
          const px = Math.cos(a) * r * wob * sx;
          const py = Math.sin(a) * r * wob * (2 - sx) * 0.92;
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.closePath();
        const bg = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(1, '#9e9e9a');
        g.fillStyle = bg;
        g.fill();
        g.strokeStyle = '#141416';
        g.lineWidth = 2.5;
        g.stroke();
        // face
        const ex = r * 0.32;
        const ey = -r * 0.12;
        g.strokeStyle = '#141416';
        g.fillStyle = '#141416';
        g.lineWidth = Math.max(2, r * 0.05);
        g.lineCap = 'round';
        for (const s of [-1, 1]) {
          if (tickle > 0.2) {
            // squinting: ^ ^
            g.beginPath();
            g.moveTo(s * ex - r * 0.08, ey + r * 0.03);
            g.lineTo(s * ex, ey - r * 0.05);
            g.lineTo(s * ex + r * 0.08, ey + r * 0.03);
            g.stroke();
          } else {
            g.beginPath();
            g.ellipse(s * ex, ey, r * 0.05, r * 0.07 * (1 - blink * 0.9), 0, 0, TAU);
            g.fill();
          }
        }
        // mouth opens as it laughs
        const open = tickle * (0.6 + 0.4 * Math.abs(Math.sin(squirm * 2.5)));
        g.beginPath();
        g.ellipse(0, r * 0.22, r * (0.1 + open * 0.08), r * (0.02 + open * 0.12), 0, 0, TAU);
        g.fill();
        // blush
        g.fillStyle = rgba('#141416', 0.12 * tickle);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(s * r * 0.55, r * 0.1, r * 0.12, r * 0.06, 0, 0, TAU);
          g.fill();
        }
        g.restore();
        g.lineCap = 'butt';
      },
    };
  },
};
