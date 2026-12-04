// 広げる: a folding fan. Grab its top rib and sweep it around; the fan spreads open rib by rib.
// Sweep back to close it. It stays where you leave it.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rgba } from '../engine/lib';

const RIBS = 12;
const MAX_SPREAD = Math.PI * 0.9; // fully open, about 160°

export const hirogeru: ToyDef = {
  hint: 'なぞって広げる',
  create(c) {
    const pivot = () => ({ x: c.w / 2, y: c.h * 0.76 });
    const len = () => Math.min(c.h * 0.4, c.s * 0.55);
    // the fan closes to the left; spread measured clockwise from there
    const base = -Math.PI + (Math.PI - MAX_SPREAD) / 2;
    let spread = 0.12;
    let target = spread;
    let held = false;
    let lastRib = 0;

    return {
      down(p) {
        const P = pivot();
        if (Math.hypot(p.x - P.x, p.y - P.y) < len() * 1.15 && p.y < P.y + 20) held = true;
      },
      move(p) {
        if (!held) return;
        const P = pivot();
        let a = Math.atan2(p.y - P.y, p.x - P.x) - base;
        if (a < -Math.PI / 2) a += TAU;
        target = clamp(a, 0.12, MAX_SPREAD);
      },
      up() {
        held = false;
      },
      update(dt) {
        spread = damp(spread, target, 14, dt);
        // a soft click each time another rib comes out
        const rib = Math.round((spread / MAX_SPREAD) * (RIBS - 1));
        if (rib !== lastRib) {
          c.sound.noise({ freq: 2000 + rib * 120, q: 5, dur: 0.025, vol: 0.05, type: 'bandpass', attack: 0.001 });
          if (rib === RIBS - 1) c.sound.noise({ freq: 600, to: 300, dur: 0.2, vol: 0.06, type: 'lowpass', attack: 0.01 });
          lastRib = rib;
        }
      },
      draw(g) {
        const P = pivot();
        const L = len();
        const inner = L * 0.3;
        const step = spread / (RIBS - 1);
        // paper: alternating light and dark pleats between the ribs
        for (let i = 0; i < RIBS - 1; i++) {
          const a0 = base + i * step;
          const a1 = base + (i + 1) * step;
          const v = i % 2 ? 210 : 236;
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.beginPath();
          g.arc(P.x, P.y, L, a0, a1);
          g.arc(P.x, P.y, inner, a1, a0, true);
          g.closePath();
          g.fill();
        }
        // a simple wave pattern across the paper
        g.strokeStyle = rgba('#141416', 0.3);
        g.lineWidth = 1.5;
        for (const rr of [0.55, 0.75]) {
          g.beginPath();
          for (let k = 0; k <= 40; k++) {
            const a = base + (spread * k) / 40;
            const r = L * rr + Math.sin(k * 0.9) * L * 0.03;
            const x = P.x + Math.cos(a) * r;
            const y = P.y + Math.sin(a) * r;
            k ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(P.x, P.y, L, base, base + spread);
        g.stroke();
        // ribs
        for (let i = 0; i < RIBS; i++) {
          const a = base + i * step;
          g.strokeStyle = '#141416';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(P.x, P.y);
          g.lineTo(P.x + Math.cos(a) * L, P.y + Math.sin(a) * L);
          g.stroke();
          g.strokeStyle = i === RIBS - 1 ? '#ffffff' : '#7a7a7c';
          g.lineWidth = 2;
          g.stroke();
        }
        // pivot pin
        g.fillStyle = '#e8e8e4';
        g.strokeStyle = '#141416';
        g.beginPath();
        g.arc(P.x, P.y, 6, 0, TAU);
        g.fill();
        g.stroke();
        // grab hint on the moving rib
        const ea = base + spread;
        g.fillStyle = held ? '#ffffff' : rgba('#ffffff', 0.6);
        g.beginPath();
        g.arc(P.x + Math.cos(ea) * L, P.y + Math.sin(ea) * L, 7, 0, TAU);
        g.fill();
      },
    };
  },
};
