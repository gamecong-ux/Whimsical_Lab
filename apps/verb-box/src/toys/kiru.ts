// 切る: swipe straight across the loaf to slice it; every piece the cut crosses splits in two and
// the halves slide apart. When it's all in small pieces, a new loaf is put down.
import type { ToyDef } from '../engine/types';
import { clamp, rgba } from '../engine/lib';
import { clipHalfPlane, polygonArea, type Vec } from '../engine/geom';

interface Piece {
  pts: Vec[];
  ox: number; // slide offset, eased back toward 0 movement
  oy: number;
  vx: number;
  vy: number;
}

const MIN_SWIPE = 0.12; // × c.s: shorter swipes don't cut
const MAX_PIECES = 36;

export const kiru: ToyDef = {
  hint: 'なぞって切る',
  create(c) {
    let pieces: Piece[] = [];
    const loaf = () => {
      const w = Math.min(c.w * 0.7, c.s * 0.9);
      const h = c.s * 0.26;
      const x0 = c.w / 2 - w / 2;
      const y0 = c.h * 0.56 - h / 2;
      pieces = [{ pts: [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + h }, { x: x0, y: y0 + h }], ox: 0, oy: 0, vx: 0, vy: 0 }];
    };
    loaf();
    let sx = 0;
    let sy = 0;
    let trail: { x: number; y: number }[] = [];
    let slash: { a: Vec; b: Vec; t: number } | null = null;
    let wait = 0;

    const cut = (a: Vec, b: Vec) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < MIN_SWIPE * c.s) return;
      const n = { x: -dy / len, y: dx / len };
      const out: Piece[] = [];
      let cuts = 0;
      for (const pc of pieces) {
        const pts = pc.pts.map((q) => ({ x: q.x + pc.ox, y: q.y + pc.oy }));
        // only pieces the swipe line actually passes through
        const sides = pts.map((q) => (q.x - a.x) * n.x + (q.y - a.y) * n.y);
        const along = pts.map((q) => ((q.x - a.x) * dx + (q.y - a.y) * dy) / (len * len));
        const crosses = Math.min(...sides) < 0 && Math.max(...sides) > 0 && Math.max(...along) > 0 && Math.min(...along) < 1;
        if (!crosses) {
          out.push(pc);
          continue;
        }
        const A = clipHalfPlane(pts, a, n, 1);
        const B = clipHalfPlane(pts, a, n, -1);
        if (A.length < 3 || B.length < 3 || Math.abs(polygonArea(A)) < 20 || Math.abs(polygonArea(B)) < 20) {
          out.push(pc);
          continue;
        }
        cuts++;
        const push = c.s * 0.25;
        out.push({ pts: A, ox: 0, oy: 0, vx: n.x * push, vy: n.y * push });
        out.push({ pts: B, ox: 0, oy: 0, vx: -n.x * push, vy: -n.y * push });
      }
      pieces = out;
      if (cuts) {
        slash = { a, b, t: 1 };
        c.sound.noise({ freq: 3500, to: 1500, q: 1.5, dur: 0.12, vol: 0.12, type: 'bandpass', attack: 0.002 });
        c.sound.tone({ freq: 160, to: 90, dur: 0.08, vol: 0.06 + cuts * 0.01 });
      } else c.sound.noise({ freq: 5000, dur: 0.08, vol: 0.03, type: 'highpass', attack: 0.01 });
    };

    return {
      down(p) {
        sx = p.x;
        sy = p.y;
        trail = [{ x: p.x, y: p.y }];
      },
      move(p) {
        if (p.down) trail.push({ x: p.x, y: p.y });
        if (trail.length > 30) trail.shift();
      },
      up(p) {
        cut({ x: sx, y: sy }, { x: p.x, y: p.y });
        trail = [];
      },
      update(dt) {
        for (const pc of pieces) {
          pc.ox += pc.vx * dt;
          pc.oy += pc.vy * dt;
          pc.vx *= Math.exp(-8 * dt);
          pc.vy *= Math.exp(-8 * dt);
        }
        if (slash) slash.t = Math.max(0, slash.t - dt * 3);
        if (pieces.length >= MAX_PIECES) {
          wait += dt;
          if (wait > 1.5) {
            wait = 0;
            loaf();
            c.sound.tone({ freq: 300, to: 200, dur: 0.15, vol: 0.06 });
          }
        }
      },
      draw(g) {
        // board
        const bw = Math.min(c.w * 0.86, c.s * 1.1);
        g.fillStyle = '#141416';
        g.fillRect(c.w / 2 - bw / 2 - 2, c.h * 0.56 - c.s * 0.22 - 2, bw + 4, c.s * 0.44 + 4);
        g.fillStyle = '#2e2e31';
        g.fillRect(c.w / 2 - bw / 2, c.h * 0.56 - c.s * 0.22, bw, c.s * 0.44);
        for (const pc of pieces) {
          g.beginPath();
          pc.pts.forEach((q, i) => (i ? g.lineTo(q.x + pc.ox, q.y + pc.oy) : g.moveTo(q.x + pc.ox, q.y + pc.oy)));
          g.closePath();
          g.fillStyle = '#d6d6d1';
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.lineJoin = 'round';
          g.stroke();
          // crumb dots so the inside reads as soft bread
          const cx = pc.pts.reduce((s, q) => s + q.x, 0) / pc.pts.length + pc.ox;
          const cy = pc.pts.reduce((s, q) => s + q.y, 0) / pc.pts.length + pc.oy;
          g.fillStyle = rgba('#8e8e8a', 0.6);
          const area = Math.abs(polygonArea(pc.pts));
          const dots = clamp(Math.floor(area / 900), 0, 8);
          for (let k = 0; k < dots; k++) g.fillRect(cx + Math.sin(k * 2.3 + area) * Math.sqrt(area) * 0.25, cy + Math.cos(k * 1.7 + area) * Math.sqrt(area) * 0.2, 2, 2);
        }
        // the swipe trail and the flash of the cut
        if (trail.length > 1) {
          g.strokeStyle = rgba('#ffffff', 0.4);
          g.lineWidth = 2;
          g.beginPath();
          trail.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.stroke();
        }
        if (slash && slash.t > 0) {
          g.strokeStyle = rgba('#ffffff', slash.t);
          g.lineWidth = 3 * slash.t;
          g.beginPath();
          g.moveTo(slash.a.x, slash.a.y);
          g.lineTo(slash.b.x, slash.b.y);
          g.stroke();
        }
      },
    };
  },
};
