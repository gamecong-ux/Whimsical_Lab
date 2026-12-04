// 潰す: shelves of soft lumps laid out in rows and columns. Press down on one; it squashes
// flat under your finger, spreads out, and stays squashed for a while before slowly puffing back up.
import type { ToyDef } from '../engine/types';
import { clamp, rand, rgba } from '../engine/lib';

interface Lump {
  col: number;
  row: number;
  jx: number; // small sideways offset, as a fraction of the cell width
  k: number; // size factor (0.6..1)
  h: number; // current height as a fraction of resting (1 = round, MIN_H = flat)
  flat: boolean; // already made the "flat" sound
}

const COLS = 4;
const ROWS = 5;
const MIN_H = 0.16;
const RECOVER = 0.05; // per second: how fast a squashed lump puffs back up

export const tsubusu: ToyDef = {
  hint: '押して潰す',
  create(c) {
    const lumps: Lump[] = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        lumps.push({ col, row, jx: rand(-0.08, 0.08), k: rand(0.6, 1), h: 1, flat: false });
      }
    }
    const geo = () => {
      const top = c.h * 0.27;
      const bottom = c.h * 0.76;
      const rowH = (bottom - top) / ROWS;
      const areaW = Math.min(c.w * 0.92, c.s * 1.3);
      const cellW = areaW / COLS;
      const x0 = c.w / 2 - areaW / 2;
      // Biggest lump: tall enough to read, narrow enough that a flat one doesn't swallow its neighbours.
      const maxSize = Math.min(rowH * 0.8, cellW * 0.42);
      return { top, rowH, cellW, x0, maxSize };
    };
    const floor = (L: Lump) => {
      const g = geo();
      return g.top + g.rowH * (L.row + 1);
    };
    const cx = (L: Lump) => {
      const g = geo();
      return g.x0 + g.cellW * (L.col + 0.5 + L.jx);
    };
    const rest = (L: Lump) => geo().maxSize * L.k;
    // Squashing keeps the amount: lower means wider.
    const width = (L: Lump) => rest(L) * 1.25 * Math.pow(1 / L.h, 0.42);
    const height = (L: Lump) => rest(L) * L.h;
    let lastSquish = 0;

    // The lump under the finger: front rows (lower on screen) first.
    const hit = (x: number, y: number) => {
      for (let i = lumps.length - 1; i >= 0; i--) {
        const L = lumps[i];
        if (Math.abs(x - cx(L)) > width(L) / 2) continue;
        if (y > floor(L) + 6 || y < floor(L) - height(L) - 4) continue;
        return L;
      }
      return null;
    };

    const press = (x: number, y: number) => {
      const L = hit(x, y);
      if (!L) return;
      const nh = clamp((floor(L) - y) / rest(L), MIN_H, 1);
      if (nh >= L.h) return;
      lastSquish += L.h - nh;
      L.h = nh;
      if (lastSquish > 0.05 && c.sound.throttle('tsubu-squish', 60)) {
        lastSquish = 0;
        c.sound.noise({ freq: 250 + nh * 300 + (1 - L.k) * 300, q: 1.5, dur: 0.12, vol: 0.12, type: 'lowpass', attack: 0.01 });
      }
      if (nh <= MIN_H + 0.01 && !L.flat) {
        L.flat = true;
        c.sound.noise({ freq: 500, dur: 0.1, vol: 0.18, type: 'lowpass', attack: 0.001 });
        c.sound.tone({ freq: 90 + (1 - L.k) * 120, to: 55, dur: 0.2, vol: 0.18 });
      }
    };

    let held: Lump | null = null;
    return {
      down(p) {
        held = hit(p.x, p.y);
        press(p.x, p.y);
      },
      move(p) {
        if (p.down) {
          const L = hit(p.x, p.y);
          if (L) held = L;
          press(p.x, p.y);
        }
      },
      up() {
        held = null;
      },
      update(dt) {
        for (const L of lumps) {
          if (L !== held && L.h < 1) {
            L.h = Math.min(1, L.h + RECOVER * dt * (0.4 + L.h));
            if (L.h > MIN_H + 0.1) L.flat = false;
          }
        }
      },
      draw(g) {
        // shelves
        g.fillStyle = rgba('#e4e4e0', 0.3);
        const gm = geo();
        for (let row = 0; row < ROWS; row++) g.fillRect(gm.x0 - 8, gm.top + gm.rowH * (row + 1), gm.cellW * COLS + 16, 1);
        for (const L of lumps) {
          const w = width(L);
          const h = height(L);
          const x = cx(L);
          const fy = floor(L);
          // A dome that bulges at the sides as it flattens.
          const bulge = (1 - L.h) * 0.35;
          g.beginPath();
          g.moveTo(x - w / 2, fy);
          g.bezierCurveTo(x - w / 2 - w * bulge * 0.3, fy - h * 0.55, x - w * (0.32 - bulge * 0.2), fy - h, x, fy - h);
          g.bezierCurveTo(x + w * (0.32 - bulge * 0.2), fy - h, x + w / 2 + w * bulge * 0.3, fy - h * 0.55, x + w / 2, fy);
          g.closePath();
          const body = g.createLinearGradient(x - w / 2, fy - h, x + w / 2, fy);
          body.addColorStop(0, '#f4f4f0');
          body.addColorStop(1, '#8e8e8a');
          g.fillStyle = body;
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.stroke();
          // shine
          g.fillStyle = rgba('#ffffff', 0.5 * L.h);
          g.beginPath();
          g.ellipse(x - w * 0.18, fy - h * 0.7, w * 0.06, h * 0.12, -0.4, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
};
