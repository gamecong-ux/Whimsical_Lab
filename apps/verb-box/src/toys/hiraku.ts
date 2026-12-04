// 開く: a flower bud. Hold it and the petals open, layer by layer; at full bloom it glows and sheds a little pollen.
// Let go and it slowly closes back into a bud.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, note, rand, rgba } from '../engine/lib';

const OPEN_SPEED = 0.6; // per second while held
const CLOSE_SPEED = 0.25;

export const hiraku: ToyDef = {
  hint: '押さえると開く',
  create(c) {
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.55;
    const R = () => c.s * 0.2;
    let open = 0;
    let held = false;
    let rung = 0;
    const pollen: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

    return {
      down(p) {
        if (Math.hypot(p.x - cx(), p.y - cy()) < R() * 1.2) held = true;
      },
      up() {
        held = false;
      },
      update(dt) {
        open = held ? Math.min(1, open + OPEN_SPEED * dt * (1.2 - open * 0.5)) : Math.max(0, open - CLOSE_SPEED * dt);
        // a note as each ring of petals opens
        const ring = Math.floor(open * 3.999);
        if (ring > rung) {
          c.sound.tone({ freq: note(4 + ring * 3, 330), dur: 0.7, vol: 0.05, attack: 0.04 });
          rung = ring;
        } else if (ring < rung) rung = ring;
        if (open > 0.97 && Math.random() < dt * 8) {
          const a = rand(0, TAU);
          pollen.push({ x: cx() + Math.cos(a) * R() * 0.15, y: cy() + Math.sin(a) * R() * 0.15, vx: Math.cos(a) * 20, vy: -rand(10, 30), life: 1 });
        }
        for (let i = pollen.length - 1; i >= 0; i--) {
          const q = pollen[i];
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.life -= dt * 0.5;
          if (q.life <= 0) pollen.splice(i, 1);
        }
      },
      draw(g) {
        const x = cx();
        const y = cy();
        const r = R();
        g.globalCompositeOperation = 'lighter';
        glow(g, x, y, r * 2, COLORS.warm, 0.05 + open * 0.25);
        g.globalCompositeOperation = 'source-over';
        // stem
        g.strokeStyle = '#141416';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, c.h * 0.8);
        g.stroke();
        g.strokeStyle = '#6a6a6c';
        g.lineWidth = 4;
        g.stroke();
        // petals: three rings, outer first. Each ring opens in its own part of the range.
        const rings = [
          { n: 8, len: 1, w: 0.36, off: 0, from: 0 },
          { n: 8, len: 0.8, w: 0.32, off: TAU / 16, from: 0.25 },
          { n: 6, len: 0.55, w: 0.3, off: 0.2, from: 0.5 },
        ];
        for (const rg of rings) {
          const k = clamp((open - rg.from) / 0.5, 0, 1);
          const e = k * k * (3 - 2 * k);
          for (let i = 0; i < rg.n; i++) {
            const a = rg.off + (i / rg.n) * TAU;
            // closed: petals stand up (short, pointing toward the middle); open: lie flat and long
            const len = r * rg.len * (0.35 + 0.65 * e);
            const wid = r * rg.w * (0.6 + 0.4 * e);
            const tilt = (1 - e) * 0.55;
            g.save();
            g.translate(x, y);
            g.rotate(a + tilt * Math.sin(i));
            g.beginPath();
            g.moveTo(0, 0);
            g.bezierCurveTo(wid, -len * 0.3, wid * 0.8, -len * 0.9, 0, -len);
            g.bezierCurveTo(-wid * 0.8, -len * 0.9, -wid, -len * 0.3, 0, 0);
            const pg = g.createLinearGradient(0, 0, 0, -len);
            const v = 200 + Math.round(e * 40);
            pg.addColorStop(0, '#8e8e8a');
            pg.addColorStop(1, `rgb(${v},${v},${v - 4})`);
            g.fillStyle = pg;
            g.fill();
            g.strokeStyle = '#141416';
            g.lineWidth = 1.5;
            g.stroke();
            g.restore();
          }
        }
        // centre
        g.fillStyle = '#e8e8e4';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, r * (0.08 + open * 0.08), 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = rgba('#ffffff', 0.8);
        for (const q of pollen) {
          g.globalAlpha = q.life;
          g.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
        }
        g.globalAlpha = 1;
      },
    };
  },
};
