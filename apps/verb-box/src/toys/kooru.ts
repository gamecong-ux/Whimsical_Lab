// 凍る: touch the water and frost crystals grow out from that spot, branching like snowflakes.
// Drag to start more; the surface slowly freezes over.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, glow, offscreen, rand, rgba } from '../engine/lib';

interface Branch {
  x: number;
  y: number;
  a: number; // direction
  len: number;
  max: number;
  depth: number;
  next: number; // length at which it sprouts side branches
  id: number;
}

const CELL = 6; // px, for "is this spot already frozen"

export const kooru: ToyDef = {
  hint: 'さわると凍る',
  create(c) {
    let ice: { cv: HTMLCanvasElement; g: CanvasRenderingContext2D } | null = null;
    let built = '';
    let occ: Int32Array = new Int32Array(0);
    let gw = 0;
    let gh = 0;
    let branches: Branch[] = [];
    let nextId = 1;
    let seedT = 0;
    let shine = 0;
    // Segments grown this frame, painted onto the ice canvas in draw() (the canvas only exists when drawing).
    let pending: { x0: number; y0: number; x1: number; y1: number; w: number }[] = [];
    const area = () => ({ x0: c.w * 0.06, y0: c.h * 0.24, x1: c.w * 0.94, y1: c.h * 0.8 });
    const speed = () => c.s * 0.22;

    const build = () => {
      ice = null;
      built = `${c.w}x${c.h}x${c.dpr}`;
      pending = [];
      gw = Math.ceil(c.w / CELL);
      gh = Math.ceil(c.h / CELL);
      occ = new Int32Array(gw * gh);
      branches = [];
    };
    const seed = (x: number, y: number) => {
      const a0 = rand(0, TAU);
      for (let k = 0; k < 6; k++) {
        branches.push({ x, y, a: a0 + (k * TAU) / 6, len: 0, max: c.s * rand(0.1, 0.2), depth: 0, next: c.s * rand(0.02, 0.04), id: nextId++ });
      }
    };
    const inArea = (x: number, y: number) => {
      const a = area();
      return x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1;
    };

    return {
      resize() {
        if (`${c.w}x${c.h}x${c.dpr}` !== built) build();
      },
      down(p) {
        if (!built) build();
        if (!inArea(p.x, p.y)) return;
        seed(p.x, p.y);
        shine = 1;
        c.sound.tone({ freq: 1800, to: 2600, dur: 0.35, vol: 0.05, type: 'sine' });
        c.sound.noise({ freq: 6000, dur: 0.2, vol: 0.04, type: 'highpass' });
      },
      update(dt, p) {
        if (!built) build();
        seedT -= dt;
        if (p.down && seedT <= 0 && inArea(p.x, p.y) && Math.hypot(p.vx, p.vy) > c.s * 0.2) {
          seedT = 0.12;
          seed(p.x, p.y);
        }
        shine = Math.max(0, shine - dt * 2);
        const step = speed() * dt;
        const born: Branch[] = [];
        let grew = 0;
        for (const b of branches) {
          const nx = b.x + Math.cos(b.a) * step;
          const ny = b.y + Math.sin(b.a) * step;
          // Stop at the edge, or where another crystal already froze the water.
          const ci = Math.floor(nx / CELL);
          const cj = Math.floor(ny / CELL);
          const k = cj * gw + ci;
          const taken = ci >= 0 && cj >= 0 && ci < gw && cj < gh ? occ[k] : -1;
          if (!inArea(nx, ny) || (taken !== 0 && taken !== b.id && b.len > CELL * 1.5)) {
            b.len = b.max;
            continue;
          }
          if (taken === 0) occ[k] = b.id;
          pending.push({ x0: b.x, y0: b.y, x1: nx, y1: ny, w: Math.max(0.8, 2.2 - b.depth * 0.6) });
          b.x = nx;
          b.y = ny;
          b.len += step;
          grew++;
          if (b.len >= b.next && b.depth < 3) {
            b.next += c.s * rand(0.025, 0.05);
            const side = b.max * (0.35 + Math.random() * 0.25) * (1 - b.depth * 0.15);
            for (const s of [-1, 1]) {
              if (Math.random() < 0.8) born.push({ x: b.x, y: b.y, a: b.a + (s * Math.PI) / 3, len: 0, max: side, depth: b.depth + 1, next: c.s * 0.02, id: b.id });
            }
          }
        }
        branches = branches.filter((b) => b.len < b.max).concat(born);
        if (branches.length > 900) branches.splice(0, branches.length - 900);
        if (grew > 0 && c.sound.throttle('kooru-crackle', 55)) {
          c.sound.noise({ freq: rand(5000, 8000), q: 3, dur: 0.03, vol: Math.min(0.06, 0.008 + grew * 0.0008), type: 'bandpass', attack: 0.001 });
        }
      },
      draw(g, c2) {
        if (!ice) ice = offscreen(c.w, c.h, c.dpr);
        // frost: a soft wide stroke, then the bright crystal line
        const ig = ice.g;
        ig.lineCap = 'round';
        for (const sgm of pending) {
          ig.strokeStyle = 'rgba(230,230,226,0.09)';
          ig.lineWidth = sgm.w * 7;
          ig.beginPath();
          ig.moveTo(sgm.x0, sgm.y0);
          ig.lineTo(sgm.x1, sgm.y1);
          ig.stroke();
          ig.strokeStyle = 'rgba(248,248,244,0.85)';
          ig.lineWidth = sgm.w;
          ig.beginPath();
          ig.moveTo(sgm.x0, sgm.y0);
          ig.lineTo(sgm.x1, sgm.y1);
          ig.stroke();
        }
        pending = [];
        const a = area();
        // the water: dark, with slow faint ripples
        g.fillStyle = '#1e1e20';
        g.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
        g.save();
        g.beginPath();
        g.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
        g.clip();
        g.strokeStyle = 'rgba(228,228,224,0.05)';
        g.lineWidth = 1;
        for (let y = a.y0 + 12; y < a.y1; y += 18) {
          g.beginPath();
          for (let x = a.x0; x <= a.x1; x += 12) {
            const yy = y + Math.sin(x * 0.03 + c2.t * 0.8 + y) * 2;
            if (x === a.x0) g.moveTo(x, yy);
            else g.lineTo(x, yy);
          }
          g.stroke();
        }
        g.restore();
        g.drawImage(ice.cv, 0, 0, c.w, c.h);
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.strokeRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
        // growing tips sparkle
        g.globalCompositeOperation = 'lighter';
        for (const b of branches) if (b.depth === 0) glow(g, b.x, b.y, c.s * 0.015, COLORS.warm, 0.5);
        g.globalCompositeOperation = 'source-over';
        if (shine > 0) {
          g.fillStyle = rgba('#ffffff', 0.04 * shine);
          g.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
        }
      },
    };
  },
};
