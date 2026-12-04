// 裏返す: a board of tiles, white on one side and dark on the other. Touch or drag across them to flip each one over.
import type { ToyDef } from '../engine/types';
import { clamp, drawBlock, note } from '../engine/lib';

interface Tile {
  side: 0 | 1; // 0 = white up, 1 = dark up
  flip: number; // 0..1 progress of the current flip (1 = done)
}

const COLS = 6;
const ROWS = 6;
const FLIP_TIME = 0.28; // seconds per flip

export const uragaesu: ToyDef = {
  hint: 'さわって裏返す',
  create(c) {
    const tiles: Tile[] = Array.from({ length: COLS * ROWS }, () => ({ side: 0, flip: 1 }));
    const geo = () => {
      const size = Math.floor(Math.min(c.w * 0.86, c.h * 0.48, c.s * 0.9) / COLS);
      const x0 = c.w / 2 - (size * COLS) / 2;
      const y0 = c.h * 0.54 - (size * ROWS) / 2;
      return { size, x0, y0 };
    };
    let last = -1;

    const at = (x: number, y: number) => {
      const { size, x0, y0 } = geo();
      const i = Math.floor((x - x0) / size);
      const j = Math.floor((y - y0) / size);
      if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return -1;
      return j * COLS + i;
    };
    const flip = (k: number) => {
      if (k < 0 || k === last) return;
      last = k;
      const t = tiles[k];
      if (t.flip < 0.6) return;
      t.side = t.side ? 0 : 1;
      t.flip = 0;
      const whites = tiles.filter((q) => q.side === 0).length;
      c.sound.tone({ freq: note(clamp(Math.floor((whites / tiles.length) * 12), 0, 12), 330), dur: 0.08, vol: 0.08, type: 'triangle' });
      c.sound.noise({ freq: 3000, dur: 0.03, vol: 0.04, type: 'highpass' });
      if (whites === 0 || whites === tiles.length) [0, 4, 7, 12].forEach((s, i) => c.sound.tone({ freq: note(s, 330), dur: 0.5, vol: 0.06, delay: 0.15 + i * 0.07 }));
    };

    return {
      down(p) {
        last = -1;
        flip(at(p.x, p.y));
      },
      move(p) {
        if (p.down) flip(at(p.x, p.y));
      },
      up() {
        last = -1;
      },
      update(dt) {
        for (const t of tiles) t.flip = Math.min(1, t.flip + dt / FLIP_TIME);
      },
      draw(g) {
        const { size, x0, y0 } = geo();
        g.fillStyle = '#141416';
        g.fillRect(x0 - 4, y0 - 4, size * COLS + 8, size * ROWS + 8);
        for (let j = 0; j < ROWS; j++) {
          for (let i = 0; i < COLS; i++) {
            const t = tiles[j * COLS + i];
            // Turning over: squeeze to an edge, show the other face, open back up. A small hop in the middle.
            const a = t.flip * Math.PI;
            const sx = Math.abs(Math.cos(a));
            const showing = t.flip < 0.5 ? (t.side ? 0 : 1) : t.side;
            const lift = Math.sin(a) * size * 0.12;
            const w = (size - 4) * Math.max(0.04, sx);
            const cx = x0 + i * size + size / 2;
            const cy = y0 + j * size + size / 2 - lift;
            drawBlock(g, cx - w / 2, cy - (size - 4) / 2, w, size - 4, showing ? 'dark' : 'white', Math.max(2, size * 0.07 * sx));
          }
        }
      },
    };
  },
};
