// 折る: grab any point of the paper and drag; the paper folds along the line halfway between where
// you grabbed and where your finger is. Let go and the fold stays, so you can keep folding.
import type { ToyDef } from '../engine/types';
import { clamp } from '../engine/lib';
import { clipHalfPlane, polygonArea, reflect, type Vec } from '../engine/geom';

interface Layer {
  pts: Vec[]; // in paper units (0..1 across the original sheet)
  back: boolean; // showing the back side
}

const MAX_LAYERS = 64;

export const oru: ToyDef = {
  hint: 'つかんで折る',
  create(c) {
    let layers: Layer[] = [{ pts: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], back: false }];
    let grab: Vec | null = null; // in paper units
    let cur: Vec = { x: 0, y: 0 };
    let moved = 0;

    const sheet = () => {
      const S = Math.min(c.w * 0.6, c.h * 0.46);
      return { x0: c.w / 2 - S / 2, y0: c.h * 0.56 - S / 2, S };
    };
    const toUnit = (x: number, y: number): Vec => {
      const { x0, y0, S } = sheet();
      return { x: (x - x0) / S, y: (y - y0) / S };
    };
    const inside = (poly: Vec[], p: Vec) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    // Fold every layer along the line halfway between C and P; the C side flips over onto the top.
    const fold = (C: Vec, P: Vec): Layer[] | null => {
      const len = Math.hypot(P.x - C.x, P.y - C.y);
      if (len < 0.01) return null;
      const n = { x: (P.x - C.x) / len, y: (P.y - C.y) / len };
      const M = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
      const stay: Layer[] = [];
      const flip: Layer[] = [];
      for (const L of layers) {
        const keep = clipHalfPlane(L.pts, M, n, 1);
        if (keep.length > 2 && polygonArea(keep) > 1e-5) stay.push({ pts: keep, back: L.back });
        const turn = clipHalfPlane(L.pts, M, n, -1).map((q) => reflect(q, M, n));
        if (turn.length > 2 && polygonArea(turn) > 1e-5) flip.push({ pts: turn, back: !L.back });
      }
      if (!flip.length) return null;
      return [...stay, ...flip.reverse()];
    };

    return {
      down(p) {
        const u = toUnit(p.x, p.y);
        if (!layers.some((L) => inside(L.pts, u))) return;
        grab = u;
        cur = u;
        moved = 0;
      },
      move(p) {
        if (!grab) return;
        const u = toUnit(p.x, p.y);
        moved += Math.hypot(u.x - cur.x, u.y - cur.y);
        cur = u;
        if (moved > 0.04 && c.sound.throttle('oru-rustle', 70)) {
          moved = 0;
          c.sound.noise({ freq: 2600, q: 0.7, dur: 0.07, vol: 0.05, type: 'highpass' });
        }
      },
      up() {
        if (!grab) return;
        const next = fold(grab, cur);
        grab = null;
        if (!next) return;
        if (next.length > MAX_LAYERS) {
          // Too thick to fold any more.
          c.sound.tone({ freq: 160, to: 120, dur: 0.15, vol: 0.06, type: 'square' });
          return;
        }
        layers = next;
        c.sound.noise({ freq: 1200, q: 0.8, dur: 0.12, vol: 0.12, attack: 0.002 });
        c.sound.tone({ freq: 240, to: 170, dur: 0.12, vol: 0.06, type: 'triangle' });
      },
      update() {},
      draw(g) {
        const { x0, y0, S } = sheet();
        const preview = grab ? fold(grab, cur) : null;
        const shown = preview && preview.length <= MAX_LAYERS ? preview : layers;
        // Faint outline of the original sheet, so you can see how small it has become.
        g.strokeStyle = 'rgba(228,228,224,0.12)';
        g.setLineDash([4, 6]);
        g.strokeRect(x0, y0, S, S);
        g.setLineDash([]);
        const path = (L: Layer) => {
          g.beginPath();
          L.pts.forEach((q, i) => (i ? g.lineTo(x0 + q.x * S, y0 + q.y * S) : g.moveTo(x0 + q.x * S, y0 + q.y * S)));
          g.closePath();
        };
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.45)';
        g.shadowBlur = 18;
        g.shadowOffsetY = 6;
        for (const L of shown) {
          path(L);
          g.fillStyle = '#000';
          g.fill();
        }
        g.restore();
        shown.forEach((L, i) => {
          path(L);
          // Front is white, back is a grey (like coloured origami paper); later layers sit a touch brighter.
          const lift = clamp(i / Math.max(1, shown.length - 1), 0, 1) * 6;
          const v = (L.back ? 178 : 234) + lift;
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.fill();
          g.strokeStyle = 'rgba(20,20,22,0.85)';
          g.lineWidth = 1.5;
          g.lineJoin = 'round';
          g.stroke();
        });
        if (grab) {
          g.fillStyle = 'rgba(255,255,255,0.8)';
          g.beginPath();
          g.arc(x0 + cur.x * S, y0 + cur.y * S, 4, 0, Math.PI * 2);
          g.fill();
        }
      },
    };
  },
};
