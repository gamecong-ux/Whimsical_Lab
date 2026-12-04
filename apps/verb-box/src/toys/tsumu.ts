// 積む: move the block over a column and let go to drop it; blocks stack up.
// Fill a whole row and it flashes and clears, and everything above drops down.
import type { ToyDef } from '../engine/types';
import { clamp, damp, drawBlock, note } from '../engine/lib';

interface Cell {
  tone: 'white' | 'dark';
  off: number; // drawn this many px higher, easing down to 0 (for drops after a clear)
  squash: number;
}

const COLS = 8;

export const tsumu: ToyDef = {
  hint: '動かして積む',
  create(c) {
    const geo = () => {
      const cell = Math.floor(Math.min(c.w * 0.8, c.s * 0.9) / COLS);
      const x0 = Math.round(c.w / 2 - (cell * COLS) / 2);
      const bottom = Math.round(c.h * 0.8);
      // Leave room above for the waiting block, below the title.
      const rows = Math.max(4, Math.floor((bottom - c.h * 0.3 - cell * 1.2) / cell));
      return { cell, rows, x0, bottom, top: bottom - rows * cell };
    };
    // grid[col] = stack of cells from the bottom up
    let grid: Cell[][] = Array.from({ length: COLS }, () => []);
    let col = Math.floor(COLS / 2);
    let tone: 'white' | 'dark' = 'white';
    let falling: { col: number; y: number; vy: number; tone: 'white' | 'dark' } | null = null;
    let clearing: number[] = []; // row indexes flashing
    let clearT = 0;
    let wait = 0; // pause before the next block
    let reject = 0;
    let queued: number | null = null; // a drop asked for while the last block was still falling

    const colAt = (x: number) => {
      const { cell, x0 } = geo();
      return clamp(Math.floor((x - x0) / cell), 0, COLS - 1);
    };
    const drop = () => {
      if (falling || wait > 0 || clearing.length) {
        queued = col;
        return;
      }
      if (grid[col].length >= geo().rows) {
        reject = 1;
        c.sound.tone({ freq: 140, to: 110, dur: 0.15, vol: 0.07, type: 'square' });
        return;
      }
      const { top, cell } = geo();
      falling = { col, y: top - cell * 1.15, vy: 0, tone };
    };

    return {
      down(p) {
        col = colAt(p.x);
      },
      move(p) {
        col = colAt(p.x);
      },
      up() {
        drop();
      },
      update(dt) {
        const { cell, rows, bottom } = geo();
        if (falling) {
          falling.vy += c.s * 14 * dt;
          falling.y += falling.vy * dt;
          const h = grid[falling.col].length;
          const land = bottom - (h + 1) * cell;
          if (falling.y >= land) {
            grid[falling.col].push({ tone: falling.tone, off: 0, squash: 0.25 });
            c.sound.tone({ freq: 150, to: 70, dur: 0.15, vol: 0.18 });
            c.sound.noise({ freq: 400, dur: 0.05, vol: 0.08, type: 'lowpass', attack: 0.001 });
            falling = null;
            tone = tone === 'white' ? 'dark' : 'white';
            wait = 0.08;
            // Full rows?
            const full: number[] = [];
            for (let r = 0; r < rows; r++) if (grid.every((st) => st.length > r)) full.push(r);
            if (full.length) {
              clearing = full;
              clearT = 0.3;
              full.forEach((_, i) => [0, 2, 4].forEach((k, j) => c.sound.tone({ freq: note(8 + i * 2 + k, 220), dur: 0.5, vol: 0.06, delay: j * 0.05 + i * 0.1 })));
              c.sound.noise({ freq: 3000, dur: 0.3, vol: 0.06, type: 'highpass' });
            }
          }
        }
        if (clearing.length) {
          clearT -= dt;
          if (clearT <= 0) {
            // Remove the rows; blocks above fall into place smoothly.
            grid = grid.map((st) => {
              const kept: Cell[] = [];
              st.forEach((cl, r) => {
                if (clearing.includes(r)) return;
                const fall = st.slice(0, r).filter((_, rr) => clearing.includes(rr)).length;
                kept.push({ ...cl, off: cl.off + fall * cell });
              });
              return kept;
            });
            clearing = [];
          }
        }
        wait = Math.max(0, wait - dt);
        if (queued !== null && !falling && wait <= 0 && !clearing.length) {
          const keep = col;
          col = queued;
          queued = null;
          drop();
          col = keep;
        }
        reject = Math.max(0, reject - dt * 3);
        for (const st of grid) for (const cl of st) {
          cl.off = damp(cl.off, 0, 10, dt);
          cl.squash = Math.max(0, cl.squash - dt * 2);
        }
      },
      draw(g) {
        const { cell, rows, x0, bottom, top } = geo();
        // well: empty cells
        for (let cI = 0; cI < COLS; cI++) {
          for (let r = 0; r < rows; r++) {
            g.fillStyle = '#242426';
            g.fillRect(x0 + cI * cell + 1, bottom - (r + 1) * cell + 1, cell - 2, cell - 2);
          }
        }
        // guide for the chosen column
        g.fillStyle = reject > 0 ? `rgba(255,255,255,${0.12 * reject})` : 'rgba(255,255,255,0.05)';
        g.fillRect(x0 + col * cell, top, cell, rows * cell);
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.strokeRect(x0 - 1, top - 1, cell * COLS + 2, rows * cell + 2);
        for (let cI = 0; cI < COLS; cI++) {
          grid[cI].forEach((cl, r) => {
            const flash = clearing.includes(r);
            const y = bottom - (r + 1) * cell - cl.off;
            const sq = cl.squash;
            const hh = cell * (1 - sq * 0.3);
            drawBlock(g, x0 + cI * cell - (cell * sq * 0.15) / 2, y + (cell - hh), cell * (1 + sq * 0.15), hh, flash ? 'white' : cl.tone, Math.max(3, cell * 0.08));
            if (flash) {
              g.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(clearT * 40)})`;
              g.fillRect(x0 + cI * cell, y, cell, cell);
            }
          });
        }
        // the block waiting above, or falling
        if (falling) {
          drawBlock(g, x0 + falling.col * cell, falling.y, cell, cell, falling.tone, Math.max(3, cell * 0.08));
        } else if (wait <= 0 && !clearing.length) {
          drawBlock(g, x0 + col * cell, top - cell * 1.15, cell, cell, tone, Math.max(3, cell * 0.08));
        }
      },
    };
  },
};
