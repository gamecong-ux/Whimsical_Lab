// 混ぜる: stir the bowl; white and black swirl into each other. The more evenly mixed it gets,
// the softer the bowl glows, with a chime at each step.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, note, rand, rgba } from '../engine/lib';

const COUNT = 1400;
const GRID = 10; // mixing is measured on a GRID × GRID map of the bowl
const PRESSURE = 6; // how strongly crowded liquid spreads back out

export const mazeru: ToyDef = {
  hint: 'かき回して混ぜる',
  create(c) {
    const R = () => Math.min(c.w * 0.4, c.h * 0.3, c.s * 0.36);
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.55;
    // Positions are kept in bowl units (-1..1) so a resize doesn't spill anything.
    const px = new Float32Array(COUNT);
    const py = new Float32Array(COUNT);
    const vx = new Float32Array(COUNT);
    const vy = new Float32Array(COUNT);
    const white = new Uint8Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      // white on the left half, black on the right half
      let x = 0;
      let y = 0;
      do {
        x = rand(-1, 1);
        y = rand(-1, 1);
      } while (x * x + y * y > 0.92);
      px[i] = x;
      py[i] = y;
      white[i] = x < 0 ? 1 : 0;
    }
    let mix = 0;
    let level = 0;
    let lx = 0;
    let ly = 0;

    return {
      down(p) {
        lx = (p.x - cx()) / R();
        ly = (p.y - cy()) / R();
      },
      update(dt, p) {
        const r = R();
        const ux = (p.x - cx()) / r;
        const uy = (p.y - cy()) / r;
        if (p.down && ux * ux + uy * uy < 1.3) {
          // Liquid near the spoon follows it.
          const svx = (ux - lx) / Math.max(dt, 1e-4);
          const svy = (uy - ly) / Math.max(dt, 1e-4);
          const reach = 0.28;
          for (let i = 0; i < COUNT; i++) {
            const dx = px[i] - ux;
            const dy = py[i] - uy;
            const d2 = dx * dx + dy * dy;
            if (d2 > reach * reach * 4) continue;
            const k = Math.exp(-d2 / (reach * reach)) * 0.25;
            vx[i] += (clamp(svx, -4, 4) - vx[i]) * k;
            vy[i] += (clamp(svy, -4, 4) - vy[i]) * k;
          }
          const sp = Math.hypot(svx, svy);
          if (sp > 0.5 && c.sound.throttle('mazeru-swish', 110)) {
            c.sound.noise({ freq: 350 + Math.min(500, sp * 60), q: 1, dur: 0.15, vol: Math.min(0.07, sp * 0.008), type: 'lowpass', attack: 0.03 });
          }
        }
        lx = ux;
        ly = uy;
        // Pressure: liquid flows from crowded parts of the bowl toward emptier ones.
        const PG = 14;
        const dens = new Float32Array(PG * PG);
        const pcell = (v: number) => clamp(((v + 1) / 2) * PG - 0.5, 0, PG - 1.001);
        for (let i = 0; i < COUNT; i++) {
          const gx = pcell(px[i]);
          const gy = pcell(py[i]);
          const ix = Math.floor(gx);
          const iy = Math.floor(gy);
          const fx = gx - ix;
          const fy = gy - iy;
          dens[iy * PG + ix] += (1 - fx) * (1 - fy);
          dens[iy * PG + ix + 1] += fx * (1 - fy);
          dens[(iy + 1) * PG + ix] += (1 - fx) * fy;
          dens[(iy + 1) * PG + ix + 1] += fx * fy;
        }
        const rest = COUNT / ((Math.PI * 0.92) / (2 / PG) ** 2);
        const at = (ix: number, iy: number) => {
          // Outside the bowl counts as "full" so the wall pushes back.
          const ux = ((ix + 0.5) / PG) * 2 - 1;
          const uy = ((iy + 0.5) / PG) * 2 - 1;
          if (ix < 0 || iy < 0 || ix >= PG || iy >= PG || ux * ux + uy * uy > 0.96) return rest;
          return dens[iy * PG + ix];
        };
        for (let i = 0; i < COUNT; i++) {
          const ix = Math.round(pcell(px[i]));
          const iy = Math.round(pcell(py[i]));
          const gxp = (at(ix + 1, iy) - at(ix - 1, iy)) / rest;
          const gyp = (at(ix, iy + 1) - at(ix, iy - 1)) / rest;
          vx[i] -= gxp * PRESSURE * dt;
          vy[i] -= gyp * PRESSURE * dt;
        }
        const f = Math.exp(-1.6 * dt);
        for (let i = 0; i < COUNT; i++) {
          vx[i] *= f;
          vy[i] *= f;
          px[i] += vx[i] * dt;
          py[i] += vy[i] * dt;
          const d = Math.hypot(px[i], py[i]);
          if (d > 0.96) {
            // Slide along the bowl wall instead of bouncing.
            const nx = px[i] / d;
            const ny = py[i] / d;
            px[i] = nx * 0.96;
            py[i] = ny * 0.96;
            const vn = vx[i] * nx + vy[i] * ny;
            if (vn > 0) {
              vx[i] -= vn * nx;
              vy[i] -= vn * ny;
            }
          }
        }
        // Keep the liquid spread out: grains that crowd too close push apart (a cheap "can't be squeezed").
        const d0 = Math.sqrt((Math.PI * 0.92) / COUNT) * 0.95;
        const cells = Math.ceil(2 / d0);
        const head = new Int32Array(cells * cells).fill(-1);
        const nextI = new Int32Array(COUNT);
        const cellOf = (v: number) => clamp(Math.floor(((v + 1) / 2) * cells), 0, cells - 1);
        for (let i = 0; i < COUNT; i++) {
          const k = cellOf(py[i]) * cells + cellOf(px[i]);
          nextI[i] = head[k];
          head[k] = i;
        }
        for (let i = 0; i < COUNT; i++) {
          const ci = cellOf(px[i]);
          const cj = cellOf(py[i]);
          for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
              const ni = ci + di;
              const nj = cj + dj;
              if (ni < 0 || nj < 0 || ni >= cells || nj >= cells) continue;
              for (let j = head[nj * cells + ni]; j !== -1; j = nextI[j]) {
                if (j <= i) continue;
                const dx = px[j] - px[i];
                const dy = py[j] - py[i];
                const d = Math.hypot(dx, dy);
                if (d >= d0 || d === 0) continue;
                const push = ((d0 - d) / d) * 0.25;
                px[i] -= dx * push;
                py[i] -= dy * push;
                px[j] += dx * push;
                py[j] += dy * push;
              }
            }
          }
        }
        // How mixed: in each part of the bowl, how close the white share is to half.
        const tot = new Uint16Array(GRID * GRID);
        const wh = new Uint16Array(GRID * GRID);
        for (let i = 0; i < COUNT; i++) {
          const gi = clamp(Math.floor(((px[i] + 1) / 2) * GRID), 0, GRID - 1);
          const gj = clamp(Math.floor(((py[i] + 1) / 2) * GRID), 0, GRID - 1);
          tot[gj * GRID + gi]++;
          wh[gj * GRID + gi] += white[i];
        }
        let score = 0;
        let n = 0;
        for (let k = 0; k < GRID * GRID; k++) {
          if (tot[k] < 6) continue;
          score += 1 - Math.abs(wh[k] / tot[k] - 0.5) * 2;
          n++;
        }
        mix = n ? score / n : 0;
        const lv = mix > 0.85 ? 3 : mix > 0.7 ? 2 : mix > 0.5 ? 1 : 0;
        if (lv > level) [0, 2, 4].slice(0, lv).forEach((k, i) => c.sound.tone({ freq: note(5 + lv * 2 + k, 220), dur: 0.9, vol: 0.06, delay: i * 0.08 }));
        level = Math.max(level, lv);
      },
      draw(g) {
        const r = R();
        const x0 = cx();
        const y0 = cy();
        if (mix > 0.5) {
          g.globalCompositeOperation = 'lighter';
          glow(g, x0, y0, r * 1.6, COLORS.warm, (mix - 0.5) * 0.4);
          g.globalCompositeOperation = 'source-over';
        }
        // bowl
        g.fillStyle = '#6a6a6c';
        g.beginPath();
        g.arc(x0, y0, r, 0, TAU);
        g.fill();
        for (let i = 0; i < COUNT; i++) {
          g.fillStyle = white[i] ? '#f2f2ee' : '#1c1c1e';
          g.fillRect(x0 + px[i] * r - 3, y0 + py[i] * r - 3, 6, 6);
        }
        g.strokeStyle = '#141416';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x0, y0, r, 0, TAU);
        g.stroke();
        g.strokeStyle = rgba('#e4e4e0', 0.35);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x0, y0, r + 4, 0, TAU);
        g.stroke();
      },
    };
  },
};
