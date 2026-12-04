// 砕く: tap the rock to crack it in two; tap the pieces to break them smaller and smaller,
// until they crumble to sand. When it's all sand, a new rock drops in.
import type { ToyDef } from '../engine/types';
import { TAU, rand, rgba } from '../engine/lib';
import { clipHalfPlane, polygonArea, type Vec } from '../engine/geom';

interface Piece {
  pts: Vec[]; // relative to (x, y)
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  shade: number;
}

interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rest: boolean;
}

const MIN_AREA = 0.0016; // × c.s²: smaller than this crumbles to sand

export const kudaku: ToyDef = {
  hint: 'たたいて砕く',
  create(c) {
    const floor = () => c.h * 0.8;
    let pieces: Piece[] = [];
    const grains: Grain[] = [];
    let wait = 0;
    const newRock = () => {
      const r = c.s * 0.17;
      const pts: Vec[] = [];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.2, 0.2);
        pts.push({ x: Math.cos(a) * r * rand(0.8, 1.1), y: Math.sin(a) * r * rand(0.7, 0.95) });
      }
      pieces = [{ pts, x: c.w / 2, y: c.h * 0.3, vx: 0, vy: 0, a: 0, va: 0, shade: 0.6 }];
    };
    newRock();
    const world = (pc: Piece) => {
      const co = Math.cos(pc.a);
      const si = Math.sin(pc.a);
      return pc.pts.map((q) => ({ x: pc.x + q.x * co - q.y * si, y: pc.y + q.x * si + q.y * co }));
    };
    const inside = (pts: Vec[], x: number, y: number) => {
      let ins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if (pts[i].y > y !== pts[j].y > y && x < ((pts[j].x - pts[i].x) * (y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x) ins = !ins;
      }
      return ins;
    };
    const crumble = (pc: Piece) => {
      for (let i = 0; i < 14; i++) grains.push({ x: pc.x + rand(-6, 6), y: pc.y + rand(-6, 6), vx: rand(-1, 1) * c.s * 0.4, vy: rand(-1, 0.2) * c.s * 0.5, rest: false });
    };

    return {
      down(p) {
        for (let i = pieces.length - 1; i >= 0; i--) {
          const pc = pieces[i];
          const w = world(pc);
          if (!inside(w, p.x, p.y)) continue;
          pieces.splice(i, 1);
          // Split along a line through the tap at a random angle; work in the world frame, then re-centre.
          const ang = rand(0, Math.PI);
          const n = { x: Math.cos(ang), y: Math.sin(ang) };
          const m = { x: p.x, y: p.y };
          const parts = [clipHalfPlane(w, m, n, 1), clipHalfPlane(w, m, n, -1)];
          let made = 0;
          for (const part of parts) {
            if (part.length < 3) continue;
            const area = Math.abs(polygonArea(part));
            const cx = part.reduce((s, q) => s + q.x, 0) / part.length;
            const cy = part.reduce((s, q) => s + q.y, 0) / part.length;
            const np: Piece = { pts: part.map((q) => ({ x: q.x - cx, y: q.y - cy })), x: cx, y: cy, vx: (cx - p.x) * 4 + rand(-20, 20), vy: -c.s * rand(0.4, 0.8), a: 0, va: rand(-3, 3), shade: pc.shade + rand(-0.1, 0.1) };
            if (area < MIN_AREA * c.s * c.s) crumble(np);
            else {
              pieces.push(np);
              made++;
            }
          }
          const size = Math.sqrt(Math.abs(polygonArea(w))) / c.s;
          c.sound.noise({ freq: 300 + (1 - size) * 2500, q: 0.9, dur: 0.15, vol: 0.2, type: 'bandpass', attack: 0.001 });
          c.sound.tone({ freq: 90 + (1 - size) * 300, to: 50, dur: 0.12, vol: 0.14 });
          if (!made) c.sound.noise({ freq: 5000, dur: 0.3, vol: 0.05, type: 'highpass' });
          return;
        }
      },
      update(dt) {
        const fy = floor();
        const g = c.s * 2.6;
        for (const pc of pieces) {
          pc.vy += g * dt;
          pc.x += pc.vx * dt;
          pc.y += pc.vy * dt;
          pc.a += pc.va * dt;
          const w = world(pc);
          const low = Math.max(...w.map((q) => q.y));
          if (low > fy - 1) {
            // Resting on its lowest corner: the centre tips it over until it lies on a flat side.
            const lowPt = w.reduce((m, q) => (q.y > m.y ? q : m), w[0]);
            pc.va += ((pc.x - lowPt.x) / c.s) * 60 * dt;
            pc.va *= Math.exp(-4 * dt);
          }
          if (low > fy) {
            pc.y -= low - fy;
            if (pc.vy > c.s * 0.5 && c.sound.throttle('kudaku-land', 50)) c.sound.tone({ freq: 120, to: 70, dur: 0.1, vol: Math.min(0.15, pc.vy / (c.s * 12)) });
            pc.vy = -pc.vy * 0.25;
            pc.vx *= 0.6;
            pc.va *= 0.5;
            if (Math.abs(pc.vy) < c.s * 0.1) pc.va *= 0.8;
          }
          const minX = Math.min(...w.map((q) => q.x));
          const maxX = Math.max(...w.map((q) => q.x));
          if (minX < 0) { pc.x -= minX; pc.vx = Math.abs(pc.vx) * 0.5; }
          if (maxX > c.w) { pc.x -= maxX - c.w; pc.vx = -Math.abs(pc.vx) * 0.5; }
        }
        for (const gr of grains) {
          if (gr.rest) continue;
          gr.vy += g * dt;
          gr.x += gr.vx * dt;
          gr.y += gr.vy * dt;
          if (gr.y > fy - 2) {
            gr.y = fy - 2 - Math.random() * 3;
            gr.rest = true;
          }
        }
        if (grains.length > 1500) grains.splice(0, grains.length - 1500);
        if (!pieces.length) {
          wait += dt;
          if (wait > 1.2) {
            wait = 0;
            grains.length = 0;
            newRock();
            c.sound.tone({ freq: 200, to: 120, dur: 0.2, vol: 0.1 });
          }
        }
      },
      draw(g) {
        const fy = floor();
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(0, fy, c.w, 1);
        g.fillStyle = '#b4b4b0';
        for (const gr of grains) g.fillRect(gr.x - 1.5, gr.y - 1.5, 3, 3);
        for (const pc of pieces) {
          const w = world(pc);
          g.beginPath();
          w.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.closePath();
          const v = Math.round(100 + pc.shade * 120);
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.lineJoin = 'round';
          g.stroke();
          // a lighter top edge so it reads as solid
          g.strokeStyle = rgba('#ffffff', 0.25);
          g.lineWidth = 1;
          g.beginPath();
          const top = w.reduce((m, q) => Math.min(m, q.y), Infinity);
          w.forEach((q, i) => {
            if (q.y < top + 6) (i ? g.lineTo(q.x, q.y + 2) : g.moveTo(q.x, q.y + 2));
          });
          g.stroke();
        }
      },
    };
  },
};
